package com.attendance.attendanceapp.ui.navigation

sealed class Screen(val route: String) {
    object Splash : Screen("splash")
    object Onboarding : Screen("onboarding")
    object Login : Screen("login")
    object Register : Screen("register")
    object ForgotPassword : Screen("forgot_password")
    object PendingApproval : Screen("pending_approval")

    // Reserved/unwired: VerifyScreen has a 4-digit OTP placeholder UI,
    // which is unsupported by the current Firebase Auth / backend contract.
    object Verify : Screen("verify")

    object StudentGraph : Screen("student_graph")
    object StudentDashboard : Screen("student_dashboard")
    object Scan : Screen("scan")
    object StudentCourses : Screen("student_schedules")
    object AttendanceHistory : Screen("student_history")
    object AttendanceReports : Screen("attendance_reports")

    object TeacherGraph : Screen("teacher_graph")
    object TeacherDashboard : Screen("teacher_dashboard")
    object StartSession : Screen("start_session")
    object TeacherReports : Screen("teacher_reports")
    object TeacherSchedules : Screen("teacher_schedules")
    object QrDisplay : Screen("qr_display/{sessionId}") {
        fun createRoute(sessionId: String): String = "qr_display/$sessionId"
    }
    object AttendanceList : Screen("attendance_list/{sessionId}") {
        fun createRoute(sessionId: String): String = "attendance_list/$sessionId"
    }

    object AdminWebNotice : Screen("admin_web_notice")
    object Profile : Screen("profile")
    object Notifications : Screen("notifications")
    object EditProfile : Screen("edit_profile")

    companion object {
        fun allDefinedRoutes(): List<Screen> = listOf(
            Splash,
            Onboarding,
            Login,
            Register,
            ForgotPassword,
            PendingApproval,
            Verify,
            StudentGraph,
            StudentDashboard,
            Scan,
            StudentCourses,
            AttendanceHistory,
            AttendanceReports,
            TeacherGraph,
            TeacherDashboard,
            StartSession,
            TeacherReports,
            TeacherSchedules,
            QrDisplay,
            AttendanceList,
            AdminWebNotice,
            Profile,
            Notifications,
            EditProfile
        )
    }
}
