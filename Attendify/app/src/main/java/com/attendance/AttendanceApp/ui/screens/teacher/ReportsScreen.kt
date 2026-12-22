package com.attendance.attendanceapp.ui.screens.teacher

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import com.attendance.attendanceapp.ui.screens.common.AttendanceReportContent
import com.attendance.attendanceapp.ui.screens.common.AttendifyTopBar

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TeacherReportsScreen(
    viewModel: TeacherViewModel,
    onNavigateToAttendance: (String) -> Unit,
    onNavigateBack: () -> Unit
) {
    val colors = MaterialTheme.colorScheme
    val report by viewModel.attendanceReport.collectAsState()
    val isRefreshing by viewModel.isRefreshing.collectAsState()
    var sessions by rememberSaveable { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background)
            .statusBarsPadding()
    ) {
        AttendifyTopBar(
            title = androidx.compose.ui.res.stringResource(com.attendance.attendanceapp.R.string.attendance_reports_title),
            onBackClick = onNavigateBack
        )
        TabRow(
            selectedTabIndex = if (sessions) 1 else 0,
            containerColor = colors.surface,
            contentColor = colors.primary
        ) {
            Tab(!sessions, { sessions = false }, text = { Text("Students") })
            Tab(sessions, { sessions = true }, text = { Text("Sessions") })
        }
        PullToRefreshBox(
            isRefreshing = isRefreshing,
            onRefresh = {
                viewModel.reportLoader.refresh()
                viewModel.refreshAll()
            },
            modifier = Modifier.fillMaxSize()
        ) {
            AttendanceReportContent(report, viewModel.reportLoader, sessions, onNavigateToAttendance)
        }
    }
}
