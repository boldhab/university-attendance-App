package com.attendance.attendanceapp

import com.attendance.attendanceapp.domain.model.Role
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.domain.model.UserStatus
import com.attendance.attendanceapp.ui.navigation.Screen
import com.attendance.attendanceapp.ui.navigation.accountDestination
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NavigationRoutesTest {

    @Test
    fun allDefinedRoutesAreNonBlankAndUnique() {
        val routes = Screen.allDefinedRoutes().map { it.route }
        assertTrue(routes.isNotEmpty())
        assertTrue(routes.all { it.isNotBlank() })
        assertEquals(routes.size, routes.toSet().size)
    }

    @Test
    fun parameterizedRoutesBuildExpectedDestinations() {
        assertEquals("qr_display/sess-42", Screen.QrDisplay.createRoute("sess-42"))
        assertEquals("attendance_list/sess-42", Screen.AttendanceList.createRoute("sess-42"))
    }

    @Test
    fun activeUsersRouteToRoleSpecificDestinations() {
        val student = User("u1", "Student", "s@test.edu", Role.student, UserStatus.active)
        val teacher = User("u2", "Teacher", "t@test.edu", Role.teacher, UserStatus.active)
        val admin = User("u3", "Admin", "a@test.edu", Role.admin, UserStatus.active)

        assertEquals(Screen.StudentGraph.route, student.accountDestination())
        assertEquals(Screen.TeacherGraph.route, teacher.accountDestination())
        assertEquals(Screen.AdminWebNotice.route, admin.accountDestination())
    }

    @Test
    fun pendingAndInactiveAccountsNeverReachAuthenticatedDashboardsOrVerify() {
        for (role in Role.entries) {
            val pending = User("u", "User", "u@test.edu", role, UserStatus.pending)
            val inactive = User("u", "User", "u@test.edu", role, UserStatus.inactive)

            assertEquals(Screen.PendingApproval.route, pending.accountDestination())
            assertEquals(Screen.Login.route, inactive.accountDestination())
            assertFalse(pending.accountDestination() == Screen.Verify.route)
            assertFalse(inactive.accountDestination() == Screen.Verify.route)
        }
    }
}
