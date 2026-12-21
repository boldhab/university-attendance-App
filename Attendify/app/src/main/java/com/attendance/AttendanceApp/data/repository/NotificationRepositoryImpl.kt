package com.attendance.attendanceapp.data.repository

import com.attendance.attendanceapp.BuildConfig
import com.attendance.attendanceapp.data.local.dao.NotificationDao
import com.attendance.attendanceapp.data.local.db.FirebaseManager
import com.attendance.attendanceapp.data.remote.demoDocuments
import com.attendance.attendanceapp.data.remote.dto.NotificationDto
import com.attendance.attendanceapp.data.mapper.toDomain
import com.attendance.attendanceapp.data.mapper.toEntity
import com.attendance.attendanceapp.domain.model.Notification
import com.attendance.attendanceapp.domain.repository.NotificationRepository
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.channelFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

class NotificationRepositoryImpl(
    private val notificationDao: NotificationDao
) : NotificationRepository {
    
    override fun getNotificationsByUser(userId: String, role: String): Flow<List<Notification>> = channelFlow {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            if (userId.isBlank() || FirebaseManager.currentUser?.uid != userId) {
                send(emptyList())
            } else {
                FirebaseManager.notificationsCollection.whereEqualTo("userId", userId).demoDocuments { doc ->
                    doc.toObject(NotificationDto::class.java)?.takeIf { it.userId == userId }
                        ?.copy(id = doc.id)?.toDomain()
                }.collect { send(it) }
            }
            return@channelFlow
        }
        val userIds = listOfNotNull(userId, if (role.isNotBlank()) "ROLE_$role" else null)
        
        // 1. Setup real-time listener from Firestore (only if we have valid IDs)
        val validUserIds = userIds.filter { it.isNotBlank() }
        val listenerRegistration = if (validUserIds.isNotEmpty()) {
            FirebaseManager.notificationsCollection
                .whereIn("userId", validUserIds)
                .addSnapshotListener { snapshot, error ->
                    if (error != null || snapshot == null) {
                        if (error != null) android.util.Log.w("NotificationRepo", "Failed to sync notifications", error)
                        return@addSnapshotListener
                    }
                    
                    launch(Dispatchers.IO) {
                        val dtos = snapshot.toObjects(com.attendance.attendanceapp.data.remote.dto.NotificationDto::class.java)
                        syncEntitiesToRoom(
                            remoteItems = dtos,
                            map = { it.toDomain().toEntity() },
                            keySelector = { it.id },
                            insertBatch = { notificationDao.insertAll(it) },
                            onItemSkipped = { android.util.Log.w("NotificationRepo", "Skipping invalid notification") },
                            onFailure = { e -> android.util.Log.e("NotificationRepo", "Failed to sync notifications", e) }
                        )
                    }
                }
        } else null

        // Emit from local DB
        launch {
            notificationDao.getNotificationsByUserIds(userIds).collect { entities ->
                send(entities.map { it.toDomain() })
            }
        }
        
        awaitClose { listenerRegistration?.remove() }
    }

    override fun getUnreadCount(userId: String, role: String): Flow<Int> {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            return getNotificationsByUser(userId, role).map { notices -> notices.count { !it.isRead } }
        }
        val userIds = listOfNotNull(userId, if (role.isNotBlank()) "ROLE_$role" else null)
        return notificationDao.getUnreadCountByUserIds(userIds)
    }

    override suspend fun insertNotification(notification: Notification) {
        error("Notification publishing requires the trusted notification service.")
    }

    override suspend fun markAsRead(id: String) {
        val uid = checkNotNull(FirebaseManager.currentUser?.uid) { "Sign in to manage notifications." }
        val notification = FirebaseManager.notificationsCollection.document(id)
        check(notification.get(com.google.firebase.firestore.Source.SERVER).await().getString("userId") == uid) {
            "You can only mark your own notifications as read."
        }
        notification.update("isRead", true).await()
    }
}
