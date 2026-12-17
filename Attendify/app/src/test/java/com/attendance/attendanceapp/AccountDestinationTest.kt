package com.attendance.attendanceapp

import com.attendance.attendanceapp.domain.model.Role
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.domain.model.UserStatus
import com.attendance.attendanceapp.ui.navigation.Screen
import com.attendance.attendanceapp.ui.navigation.accountDestination
import org.junit.Assert.assertEquals
import org.junit.Test

class AccountDestinationTest {
    @Test
    fun onlyActiveAccountsReachRoleDashboards() {
        for (role in Role.entries) {
            val user = User("fixture", "Fixture", "fixture@example.test", role, UserStatus.active)
            val expectedActive = if (role == Role.admin) Screen.AdminWebNotice.route else "${role.name}_graph"
            assertEquals(expectedActive, user.accountDestination())
            assertEquals("pending_approval", user.copy(status = UserStatus.pending).accountDestination())
            assertEquals(Screen.Login.route, user.copy(status = UserStatus.inactive).accountDestination())
        }
    }
}
