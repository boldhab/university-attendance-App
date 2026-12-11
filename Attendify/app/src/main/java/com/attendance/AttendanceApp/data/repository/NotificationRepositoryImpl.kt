package com.attendance.attendanceapp.data.repository

import com.attendance.attendanceapp.BuildConfig
import com.attendance.attendanceapp.data.local.dao.NotificationDao
import com.attendance.attendanceapp.data.local.db.FirebaseManager
import com.attendance.attendanceapp.data.remote.demoDocuments
import com.attendance.attendanceapp.data.remote.dto.NotificationDto
import com.attendance.attendanceapp.data.mapper.toDomain
import com.attendance.attendanceapp.data.mapper.toEntity
import com.attendance.attendanceapp.data.mapper.toDto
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

    private val repositoryScope = CoroutineScope(Dispatchers.IO)
    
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
                    if (error != null || snapshot == null) return@addSnapshotListener
                    
                    repositoryScope.launch {
                        try {
                            val dtos = snapshot.toObjects(com.attendance.attendanceapp.data.remote.dto.NotificationDto::class.java)
                            dtos.forEach { dto ->
                                notificationDao.insertNotification(dto.toDomain().toEntity())
                            }
                        } catch (e: Exception) {
                            android.util.Log.e("NotificationRepo", "Failed to sync notifications", e)
                        }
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
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) return
        val id = if (notification.id.isEmpty()) java.util.UUID.randomUUID().toString() else notification.id
        val finalNotification = notification.copy(id = id)
        
        notificationDao.insertNotification(finalNotification.toEntity())
        
        try {
            FirebaseManager.notificationsCollection.document(id)
                .set(finalNotification.toDto())
                .await()
        } catch (e: Exception) {
            android.util.Log.e("NotificationRepo", "Failed to upload notification", e)
        }
    }

    override suspend fun markAsRead(id: String) {
        if (BuildConfig.EMULATOR_HOST.isEmpty()) notificationDao.markAsRead(id)
        try {
            FirebaseManager.notificationsCollection.document(id)
                .update("isRead", true).await()
        } catch (e: Exception) { }
    }

    override suspend fun deleteNotification(id: String) {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) return
        notificationDao.deleteNotificationById(id)
        try {
            FirebaseManager.notificationsCollection.document(id)
                .delete().await()
        } catch (e: Exception) { }
    }

    override suspend fun clearAll(userId: String) {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) return
        notificationDao.deleteAllNotifications(userId)
        // Note: For a true clearAll, we would need to delete all matching docs in Firestore too,
        // but for safety we'll just let it be a local clear for now.
    }
}
