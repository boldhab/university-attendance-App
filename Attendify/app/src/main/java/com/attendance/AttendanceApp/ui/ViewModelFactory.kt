package com.attendance.attendanceapp.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import com.attendance.attendanceapp.domain.repository.UserRepository
import com.attendance.attendanceapp.domain.repository.AcademicRepository
import com.attendance.attendanceapp.domain.repository.AttendanceRepository
import com.attendance.attendanceapp.ui.screens.auth.AuthViewModel
import com.attendance.attendanceapp.ui.screens.teacher.TeacherViewModel
import com.attendance.attendanceapp.ui.screens.student.StudentViewModel
import com.attendance.attendanceapp.ui.screens.common.ProfileViewModel
import com.attendance.attendanceapp.ui.screens.common.NotificationViewModel

class ViewModelFactory(
    private val userRepository: UserRepository,
    private val academicRepository: AcademicRepository,
    private val attendanceRepository: AttendanceRepository,
    private val notificationRepository: com.attendance.attendanceapp.domain.repository.NotificationRepository
) : ViewModelProvider.Factory {
    @Suppress("UNCHECKED_CAST")
    override fun <T : ViewModel> create(modelClass: Class<T>): T {
        return when (modelClass) {
            AuthViewModel::class.java -> {
                AuthViewModel(userRepository, academicRepository) as T
            }
            TeacherViewModel::class.java -> {
                TeacherViewModel(academicRepository, userRepository, attendanceRepository, notificationRepository) as T
            }
            StudentViewModel::class.java -> {
                StudentViewModel(academicRepository, userRepository, attendanceRepository) as T
            }
            ProfileViewModel::class.java -> {
                ProfileViewModel(userRepository, academicRepository) as T
            }
            NotificationViewModel::class.java -> {
                NotificationViewModel(notificationRepository, userRepository) as T
            }
            else -> throw IllegalArgumentException("Unknown ViewModel class: ${modelClass.name}")
        }
    }
}
