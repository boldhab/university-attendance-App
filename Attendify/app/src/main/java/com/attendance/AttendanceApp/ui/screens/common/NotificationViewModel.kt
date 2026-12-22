package com.attendance.attendanceapp.ui.screens.common

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.attendance.attendanceapp.domain.model.Notification
import com.attendance.attendanceapp.domain.repository.NotificationRepository
import com.attendance.attendanceapp.domain.repository.UserRepository
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch

sealed interface NotificationUiState {
    data object Loading : NotificationUiState
    data class Ready(val notifications: List<Notification>) : NotificationUiState
    data class Error(val message: String) : NotificationUiState
}

@OptIn(ExperimentalCoroutinesApi::class)
class NotificationViewModel(
    private val notificationRepository: NotificationRepository,
    private val userRepository: UserRepository,
    private val scopeOverride: CoroutineScope? = null
) : ViewModel() {

    private val vmScope: CoroutineScope
        get() = scopeOverride ?: viewModelScope

    private val refreshTrigger = MutableStateFlow(0)
    private val _isRefreshing = MutableStateFlow(false)
    val isRefreshing: StateFlow<Boolean> = _isRefreshing.asStateFlow()

    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error.asStateFlow()

    private val rawUiState: Flow<NotificationUiState> = combine(
        userRepository.observeAuthUid().onEach {
            _error.value = null
            _isRefreshing.value = false
        },
        refreshTrigger
    ) { uid, _ -> uid }
        .flatMapLatest { uid ->
            if (uid.isNullOrBlank()) {
                flowOf<NotificationUiState>(NotificationUiState.Ready(emptyList()))
            } else {
                userRepository.getUserById(uid)
                    .map { it?.role?.name.orEmpty() }
                    .distinctUntilChanged()
                    .flatMapLatest { role ->
                        notificationRepository.getNotificationsByUser(uid, role)
                            .map<List<Notification>, NotificationUiState> { list ->
                                NotificationUiState.Ready(list.sortedByDescending { it.createdAt })
                            }
                            .onStart { emit(NotificationUiState.Loading) }
                            .catch {
                                emit(NotificationUiState.Error("Unable to load notifications. Pull to refresh or retry."))
                            }
                    }
            }
        }

    val uiState: StateFlow<NotificationUiState> = rawUiState
        .stateIn(vmScope, SharingStarted.WhileSubscribed(replayExpirationMillis = 0), NotificationUiState.Loading)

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
        .stateIn(vmScope, SharingStarted.WhileSubscribed(replayExpirationMillis = 0), emptyList())

    val unreadCount: StateFlow<Int> = uiState
        .map { state ->
            when (state) {
                is NotificationUiState.Ready -> state.notifications.count { !it.isRead }
                else -> 0
            }
        }
        .stateIn(vmScope, SharingStarted.WhileSubscribed(replayExpirationMillis = 0), 0)

    fun refresh() {
        if (_isRefreshing.value) return
        vmScope.launch {
            _isRefreshing.value = true
            _error.value = null
            try {
                refreshTrigger.update { it + 1 }
            } finally {
                _isRefreshing.value = false
            }
        }
    }

    fun markAsRead(id: String) = markRead(listOf(id))

    fun markAllAsRead() = markRead(notifications.value.filterNot { it.isRead }.map { it.id })

    private fun markRead(ids: List<String>) {
        if (ids.isEmpty()) return
        vmScope.launch {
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
