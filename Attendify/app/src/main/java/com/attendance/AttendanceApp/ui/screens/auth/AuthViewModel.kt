package com.attendance.attendanceapp.ui.screens.auth

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.attendance.attendanceapp.domain.model.Role
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.domain.repository.UserRepository
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

import com.attendance.attendanceapp.domain.model.Student

class AuthViewModel(
    private val userRepository: UserRepository,
    private val academicRepository: com.attendance.attendanceapp.domain.repository.AcademicRepository
) : ViewModel() {

    val departments = academicRepository.getAllDepartments()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    private val _authState = mutableStateOf<AuthState>(AuthState.Idle)
    val authState: State<AuthState> = _authState

    fun login(email: String, password: String) {
        _authState.value = AuthState.Loading
        viewModelScope.launch {
            val result = userRepository.signIn(email, password)
            result.onSuccess { user ->
                _authState.value = AuthState.Authenticated(user)
            }.onFailure { error ->
                _authState.value = AuthState.Error(error.message ?: "Login failed")
            }
        }
    }

    fun signUp(
        name: String,
        email: String,
        password: String,
        studentId: String,
        departmentId: String,
        year: String,
        semester: String
    ) {
        val user = User(id = "", name = name, email = email, role = Role.student)
        val student = Student(studentId, "", departmentId, year, semester)
        submitRegistration(user, password, student)
    }

    fun provisionTeacher(name: String, email: String, password: String) {
        val user = User(id = "", name = name, email = email, role = Role.teacher,
            status = com.attendance.attendanceapp.domain.model.UserStatus.active)
        submitRegistration(user, password, null)
    }

    private fun submitRegistration(user: User, password: String, student: Student?) {
        _authState.value = AuthState.Loading
        viewModelScope.launch {
            val result = userRepository.signUp(user, password, student)
            result.onSuccess { registeredUser ->
                _authState.value = AuthState.Authenticated(registeredUser)
            }.onFailure { error ->
                _authState.value = AuthState.Error(error.message ?: "Sign up failed")
            }
        }
    }

    fun sendPasswordResetEmail(email: String) {
        _authState.value = AuthState.Loading
        viewModelScope.launch {
            val result = userRepository.sendPasswordResetEmail(email)
            result.onSuccess {
                _authState.value = AuthState.PasswordResetSent
            }.onFailure { error ->
                _authState.value = AuthState.Error(error.message ?: "Failed to send reset email")
            }
        }
    }

    fun resetState() {
        _authState.value = AuthState.Idle
    }
}

sealed class AuthState {
    object Idle : AuthState()
    object Loading : AuthState()
    data class Authenticated(val user: User) : AuthState()
    object PasswordResetSent : AuthState()
    data class Error(val message: String) : AuthState()
}
