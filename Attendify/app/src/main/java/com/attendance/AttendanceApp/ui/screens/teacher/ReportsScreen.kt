package com.attendance.attendanceapp.ui.screens.teacher

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import com.attendance.attendanceapp.ui.screens.common.AttendanceReportContent
import com.attendance.attendanceapp.ui.screens.common.AttendifyTopBar

@Composable
fun TeacherReportsScreen(
    viewModel: TeacherViewModel,
    onNavigateToAttendance: (String) -> Unit,
    onNavigateBack: () -> Unit
) {
    val report by viewModel.attendanceReport.collectAsState()
    var sessions by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        AttendifyTopBar(title = "Attendance Reports", onBackClick = onNavigateBack)
        TabRow(selectedTabIndex = if (sessions) 1 else 0) {
            Tab(!sessions, { sessions = false }, text = { Text("Students") })
            Tab(sessions, { sessions = true }, text = { Text("Sessions") })
        }
        AttendanceReportContent(report, viewModel.reportLoader, sessions, onNavigateToAttendance)
    }
}
