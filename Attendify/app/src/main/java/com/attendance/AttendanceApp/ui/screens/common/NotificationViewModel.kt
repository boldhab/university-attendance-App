package com.attendance.attendanceapp.ui.screens.common

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.attendance.attendanceapp.domain.model.Notification
import com.attendance.attendanceapp.domain.repository.NotificationRepository
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch

@OptIn(ExperimentalCoroutinesApi::class)
class NotificationViewModel(
    private val notificationRepository: NotificationRepository,
    private val userRepository: com.attendance.attendanceapp.domain.repository.UserRepository
) : ViewModel() {

    internal val notificationsFlow: Flow<List<Notification>> = userRepository.observeAuthUid().flatMapLatest { uid ->
        if (uid.isNullOrBlank()) {
            flowOf(emptyList())
        } else {
            userRepository.getUserById(uid).map { it?.role?.name.orEmpty() }
                .distinctUntilChanged().flatMapLatest { role ->
                    notificationRepository.getNotificationsByUser(uid, role)
                }.onStart { emit(emptyList()) }
        }
    }

    val notifications: StateFlow<List<Notification>> = notificationsFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(replayExpirationMillis = 0), emptyList())

    val unreadCount: StateFlow<Int> = notifications.map { notices -> notices.count { !it.isRead } }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(replayExpirationMillis = 0), 0)

    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error.asStateFlow()

    fun markAsRead(id: String) = markRead(listOf(id))

    fun markAllAsRead() = markRead(notifications.value.filterNot { it.isRead }.map { it.id })

    private fun markRead(ids: List<String>) {
        viewModelScope.launch {
            _error.value = null
            try {
                ids.forEach { notificationRepository.markAsRead(it) }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                _error.value = "Unable to mark notifications as read. Check your access and connection."
            }
        }
    }
}
