package com.attendance.attendanceapp.ui.navigation

import com.attendance.attendanceapp.domain.model.Role
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.domain.model.UserStatus

internal fun User.accountDestination(): String = when (status) {
    UserStatus.pending -> "pending_approval"
    UserStatus.inactive -> Screen.Login.route
    UserStatus.active -> when (role) {
        Role.admin -> "admin_graph"
        Role.teacher -> "teacher_graph"
        Role.student -> "student_graph"
    }
}
