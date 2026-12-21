package com.attendance.attendanceapp.ui.navigation

import com.attendance.attendanceapp.domain.model.Role
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.domain.model.UserStatus

internal fun User.accountDestination(): String = when (status) {
    UserStatus.pending -> Screen.PendingApproval.route
    UserStatus.inactive -> Screen.Login.route
    UserStatus.active -> when (role) {
        Role.admin -> Screen.AdminWebNotice.route
        Role.teacher -> Screen.TeacherGraph.route
        Role.student -> Screen.StudentGraph.route
    }
}
