package com.attendance.attendanceapp.ui.screens.teacher

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.domain.model.AttendanceReportState
import com.attendance.attendanceapp.ui.screens.common.AttendifyTopBar
import com.attendance.attendanceapp.ui.screens.common.ReportMessage
import com.attendance.attendanceapp.ui.screens.common.TotalsSummary

@Composable
fun AttendanceListScreen(viewModel: TeacherViewModel, sessionId: String, onNavigateBack: () -> Unit) {
    val flow = remember(viewModel, sessionId) { viewModel.reportLoader.session(sessionId) }
    val state by flow.collectAsState(initial = AttendanceReportState.Loading)
    val report = (state as? AttendanceReportState.Ready)?.report?.sessions?.singleOrNull()
    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        AttendifyTopBar(title = "Session Attendance", onBackClick = onNavigateBack)
        LazyColumn(contentPadding = PaddingValues(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            item {
                ReportMessage(state, viewModel.reportLoader::refresh)
                if (report != null) {
                    Text("Recorded count: ${report.attendanceCount ?: "N/A"}")
                    if (report.lifecycle == "unfinished") Text("Session in progress. Final outcomes are pending.")
                    TotalsSummary(report.totals)
                    if (report.members.isEmpty()) Text("No verified roster is available for this session.")
                }
            }
            items(report?.members.orEmpty()) { student ->
                Text("${student.name} · ${when (student.outcome) {
                    "excluded" -> student.recordedStatus?.let { "Recorded $it · pending finalization" } ?: "Pending finalization"
                    "unresolved" -> "Unverified"
                    else -> student.outcome
                }}")
            }
        }
    }
}
