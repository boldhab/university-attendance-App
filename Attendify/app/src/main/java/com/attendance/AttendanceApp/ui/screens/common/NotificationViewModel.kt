package com.attendance.attendanceapp.ui.screens.common

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.attendance.attendanceapp.domain.model.Notification
import com.attendance.attendanceapp.domain.repository.NotificationRepository
import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch

class NotificationViewModel(
    private val notificationRepository: NotificationRepository,
    private val userRepository: com.attendance.attendanceapp.domain.repository.UserRepository
) : ViewModel() {

    private val auth = FirebaseAuth.getInstance()
    private val currentUserId: String get() = auth.currentUser?.uid.orEmpty()
    private val accountIds = callbackFlow {
        val listener = FirebaseAuth.AuthStateListener { trySend(it.currentUser?.uid.orEmpty()) }
        auth.addAuthStateListener(listener)
        awaitClose { auth.removeAuthStateListener(listener) }
    }.distinctUntilChanged()

    val notifications: StateFlow<List<Notification>> = accountIds.flatMapLatest { uid ->
        if (uid.isEmpty()) {
            flowOf(emptyList())
        } else {
            userRepository.getUserById(uid).map { it?.role?.name.orEmpty() }
                .distinctUntilChanged().flatMapLatest { role ->
                    notificationRepository.getNotificationsByUser(uid, role)
                }.onStart { emit(emptyList()) }
        }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(replayExpirationMillis = 0), emptyList())

    val unreadCount: StateFlow<Int> = notifications.map { notices -> notices.count { !it.isRead } }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(replayExpirationMillis = 0), 0)

    fun markAsRead(id: String) {
        viewModelScope.launch {
            notificationRepository.markAsRead(id)
        }
    }

    fun deleteNotification(id: String) {
        viewModelScope.launch {
            notificationRepository.deleteNotification(id)
        }
    }

    fun addNotification(title: String, message: String, type: String = "info", targetUserId: String = currentUserId) {
        viewModelScope.launch {
            val notification = Notification(
                id = "",
                userId = targetUserId,
                title = title,
                message = message,
                type = type,
                isRead = false,
                createdAt = System.currentTimeMillis()
            )
            notificationRepository.insertNotification(notification)
        }
    }

    fun clearAll() {
        viewModelScope.launch {
            notificationRepository.clearAll(currentUserId)
        }
    }

    fun markAllAsRead() {
        viewModelScope.launch {
            notifications.value.forEach { notification ->
                if (!notification.isRead) {
                    notificationRepository.markAsRead(notification.id)
                }
            }
        }
    }
}
