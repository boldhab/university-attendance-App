package com.attendance.attendanceapp.ui.screens.common

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.domain.model.*
import java.io.IOException

@Composable
fun ReportMessage(state: AttendanceReportState, retry: () -> Unit) {
    when (state) {
        AttendanceReportState.Loading -> Text("Loading attendance…")
        is AttendanceReportState.Unavailable -> {
            Text(state.message)
            TextButton(onClick = retry) { Text("Retry") }
        }
        is AttendanceReportState.Ready -> Unit
    }
}

@Composable
fun TotalsSummary(totals: ReportTotals) {
    Text("Attendance rate: ${totals.rateLabel} · provisional", style = MaterialTheme.typography.titleMedium)
    Text("${totals.eligibleSessionCount} resolved finalized · ${totals.presentCount} present · ${totals.absentCount} absent · ${totals.permissionCount} permission")
    if (totals.eligibleSessionCount == 0) Text("No verified finalized outcomes.")
    if (totals.incomplete) Text("Some historical eligibility or records could not be verified.")
}

private fun csv(vararg fields: String) = fields.joinToString(",") { value ->
    val safe = if (value.firstOrNull() in listOf('=', '+', '-', '@', '\t', '\r', '\n')) "'$value" else value
    "\"${safe.replace("\"", "\"\"")}\""
}

@Composable
fun AttendanceReportContent(
    state: AttendanceReportState,
    loader: ReportLoader,
    sessions: Boolean,
    onSessionOpen: ((String) -> Unit)? = null
) {
    val data = (state as? AttendanceReportState.Ready)?.report
    var course by rememberSaveable { mutableStateOf("") }
    var period by rememberSaveable { mutableStateOf("") }
    val context = LocalContext.current
    var csvContent by remember { mutableStateOf("") }
    var exportError by remember { mutableStateOf(false) }
    val export = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/csv")) { uri ->
        if (uri != null) exportError = try {
            val output = context.contentResolver.openOutputStream(uri) ?: throw IOException("No output")
            output.use { it.write(csvContent.toByteArray(Charsets.UTF_8)) }
            false
        } catch (_: IOException) { true } catch (_: SecurityException) { true }
        csvContent = ""
    }
    LazyColumn(contentPadding = PaddingValues(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedTextField(course, { course = it.take(128) }, label = { Text("Course ID") }, singleLine = true)
                OutlinedTextField(period, { period = it.take(128) }, label = { Text("Academic period ID") }, singleLine = true)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(onClick = { loader.select(course.trim().ifBlank { null }, period.trim().ifBlank { null }) }) { Text("Apply filters") }
                    TextButton(onClick = { course = ""; period = ""; loader.select(null, null) }) { Text("Clear") }
                }
                ReportMessage(state, loader::refresh)
                if (data != null) TotalsSummary(data.totals)
            }
        }
        if (data != null && sessions) {
            if (data.sessions.isEmpty()) item { Text("No sessions match these filters.") }
            items(data.sessions.sortedByDescending { it.startedAt }) { session ->
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp)) {
                        Text(session.courseName ?: "Historical session")
                        session.startedAt?.let {
                            Text(java.text.DateFormat.getDateTimeInstance().format(java.util.Date(it)))
                        }
                        Text("${session.lifecycle.replaceFirstChar { it.uppercase() }} · Recorded count ${session.attendanceCount ?: "N/A"}")
                        Text("${session.totals.eligibleSessionCount} resolved finalized outcomes")
                        if (session.totals.incomplete) Text("Incomplete historical data")
                        if (onSessionOpen != null) TextButton(onClick = { onSessionOpen(session.id) }) { Text("View session") }
                    }
                }
            }
        } else if (data != null) {
            item {
                Row {
                    TextButton(enabled = data.rows.isNotEmpty(), onClick = {
                        csvContent = buildString {
                            appendLine("Student,Course,Period,Eligible,Present,Absent,Permission,Rate,Incomplete")
                            data.rows.forEach { row ->
                                val totals = row.totals
                                appendLine(csv(row.studentName, row.courseName.orEmpty(), row.periodName ?: row.periodId.orEmpty(),
                                    totals.eligibleSessionCount.toString(), totals.presentCount.toString(),
                                    totals.absentCount.toString(), totals.permissionCount.toString(), totals.rateLabel, totals.incomplete.toString()))
                            }
                        }
                        export.launch("attendance-summary.csv")
                    }) { Text("Export summary") }
                    TextButton(enabled = data.history.isNotEmpty(), onClick = {
                        csvContent = buildString {
                            appendLine("Session,Course,Student UID,Recorded at (epoch ms),Stored status")
                            data.history.forEach { row -> appendLine(csv(row.sessionId, row.courseName.orEmpty(), row.studentUid,
                                row.timestamp.toString(), row.status.name)) }
                        }
                        export.launch("attendance-records.csv")
                    }) { Text("Export recorded history") }
                }
                if (exportError) Text("Could not save the report. Choose a destination and retry.")
                if (data.rows.isEmpty()) Text("No verified reporting relationships match these filters.")
            }
            items(data.rows) { row ->
                Card(modifier = Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(16.dp)) {
                        Text(row.studentName)
                        Text(listOfNotNull(row.courseName, row.periodName ?: row.periodId).joinToString(" · "))
                        TotalsSummary(row.totals)
                    }
                }
            }
        }
    }
}
