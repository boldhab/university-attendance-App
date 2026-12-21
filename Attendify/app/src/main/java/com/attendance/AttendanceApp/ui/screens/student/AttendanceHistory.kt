package com.attendance.attendanceapp.ui.screens.student

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.domain.model.AttendanceReportState
import com.attendance.attendanceapp.ui.screens.common.AttendifyTopBar
import com.attendance.attendanceapp.ui.screens.common.ReportMessage
import com.attendance.attendanceapp.ui.screens.common.TotalsSummary
import java.text.DateFormat
import java.util.Date

@Composable
fun AttendanceHistoryScreen(viewModel: StudentViewModel, initialTab: Int = 0, onNavigateBack: () -> Unit) {
    var history by rememberSaveable { mutableStateOf(initialTab == 1) }
    var course by rememberSaveable { mutableStateOf("") }
    var period by rememberSaveable { mutableStateOf("") }
    val loader = if (history) viewModel.reportLoader else viewModel.courseReportLoader
    val state by (if (history) viewModel.attendanceReport else viewModel.courseReport).collectAsState()
    val report = (state as? AttendanceReportState.Ready)?.report
    Column(Modifier.fillMaxSize().statusBarsPadding()) {
        AttendifyTopBar(title = "Attendance Records", onBackClick = onNavigateBack)
        TabRow(selectedTabIndex = if (history) 1 else 0) {
            Tab(!history, { history = false }, text = { Text("Course report") })
            Tab(history, { history = true }, text = { Text("Detailed history") })
        }
        LazyColumn(contentPadding = PaddingValues(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            if (!history) item {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedTextField(course, { course = it.take(128) }, label = { Text("Course ID") }, singleLine = true)
                    OutlinedTextField(period, { period = it.take(128) }, label = { Text("Academic period ID") }, singleLine = true)
                    TextButton(onClick = { loader.select(course.trim().ifBlank { null }, period.trim().ifBlank { null }) }) {
                        Text("Apply filters")
                    }
                }
            }
            item { ReportMessage(state, loader::refresh) }
            if (report != null && history) {
                if (report.history.isEmpty()) item { Text("No recorded attendance.") }
                items(report.history) { row ->
                    Text("${row.courseName ?: "Historical session"} · ${row.status.name}")
                    Text(DateFormat.getDateTimeInstance().format(Date(row.timestamp)))
                }
            } else if (report != null) {
                item { TotalsSummary(report.totals) }
                items(report.rows) { row ->
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(16.dp)) {
                            Text(row.courseName ?: "Historical session")
                            (row.periodName ?: row.periodId)?.let { Text(it) }
                            TotalsSummary(row.totals)
                        }
                    }
                }
            }
        }
    }
}
