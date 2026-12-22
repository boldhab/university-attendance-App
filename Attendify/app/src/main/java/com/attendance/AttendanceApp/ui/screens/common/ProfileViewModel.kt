package com.attendance.attendanceapp.ui.screens.common

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.attendance.attendanceapp.domain.model.Department
import com.attendance.attendanceapp.domain.model.Student
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.domain.repository.AcademicRepository
import com.attendance.attendanceapp.domain.repository.UserRepository
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

@OptIn(ExperimentalCoroutinesApi::class)
class ProfileViewModel(
    private val userRepository: UserRepository,
    private val academicRepository: AcademicRepository? = null
) : ViewModel() {

    private val authUid = userRepository.observeAuthUid()
        .onEach { _uiState.value = ProfileUiState.Idle }

    internal val currentUserFlow: Flow<User?> = authUid.flatMapLatest { uid ->
        if (uid.isNullOrBlank()) flowOf(null) else userRepository.getUserById(uid)
    }

    val currentUser: StateFlow<User?> = currentUserFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    val studentProfile: StateFlow<Student?> = authUid.flatMapLatest { uid ->
        if (uid.isNullOrBlank()) flowOf(null) else userRepository.getStudentByUserId(uid)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    val teacherProfile: StateFlow<com.attendance.attendanceapp.domain.model.Teacher?> = authUid.flatMapLatest { uid ->
        if (uid.isNullOrBlank()) flowOf(null) else userRepository.getTeacherByUserId(uid)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    val departments: StateFlow<List<Department>> = (academicRepository?.getAllDepartments() ?: flowOf(emptyList()))
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    private val _uiState = mutableStateOf<ProfileUiState>(ProfileUiState.Idle)
    val uiState: State<ProfileUiState> = _uiState

    fun updateProfile(user: User) {
        _uiState.value = ProfileUiState.Loading
        viewModelScope.launch {
            val activeUid = userRepository.observeAuthUid().first()
            if (activeUid.isNullOrBlank() || activeUid != user.id) {
                _uiState.value = ProfileUiState.Error("Sign in again to update your profile.")
                return@launch
            }
            try {
                userRepository.updateUser(user)
                if (userRepository.observeAuthUid().first() == activeUid) {
                    _uiState.value = ProfileUiState.Success("Profile updated successfully")
                }
            } catch (e: Exception) {
                if (userRepository.observeAuthUid().first() == activeUid) {
                    _uiState.value = ProfileUiState.Error(e.message ?: "Failed to update profile")
                }
            }
        }
    }

    fun changePassword(currentPassword: String, newPassword: String) {
        _uiState.value = ProfileUiState.Loading
        viewModelScope.launch {
            val activeUid = userRepository.observeAuthUid().first()
            if (activeUid.isNullOrBlank()) {
                _uiState.value = ProfileUiState.Error("Sign in again to change your password.")
                return@launch
            }
            // 1. Re-authenticate first
            val reauthResult = userRepository.reauthenticate(currentPassword)
            if (userRepository.observeAuthUid().first() != activeUid) return@launch
            reauthResult.onSuccess {
                // 2. If re-auth successful, update password
                val updateResult = userRepository.updatePassword(newPassword)
                if (userRepository.observeAuthUid().first() != activeUid) return@launch
                updateResult.onSuccess {
                    _uiState.value = ProfileUiState.Success("Password changed successfully")
                }.onFailure { error ->
                    _uiState.value = ProfileUiState.Error(error.message ?: "Failed to update password")
                }
            }.onFailure { _ ->
                _uiState.value = ProfileUiState.Error("Incorrect current password")
            }
        }
    }

    fun resetState() {
        _uiState.value = ProfileUiState.Idle
    }
}

sealed class ProfileUiState {
    object Idle : ProfileUiState()
    object Loading : ProfileUiState()
    data class Success(val message: String) : ProfileUiState()
    data class Error(val message: String) : ProfileUiState()
}
