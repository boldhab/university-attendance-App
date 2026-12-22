package com.attendance.attendanceapp.ui.screens.common

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.outlined.Assessment
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.domain.model.*
import com.attendance.attendanceapp.domain.usecase.StudentAcademicHelper
import com.attendance.attendanceapp.domain.usecase.TeacherAcademicHelper
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults
import java.io.IOException
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun ReportMessage(state: AttendanceReportState, retry: () -> Unit) {
    val spacing = AttendifyThemeDefaults.spacing
    when (state) {
        AttendanceReportState.Loading -> {
            AttendifyLoadingIndicator(
                message = "Loading attendance…",
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = spacing.medium)
            )
        }
        is AttendanceReportState.Unavailable -> {
            Column(verticalArrangement = Arrangement.spacedBy(spacing.small)) {
                AttendifyFeedbackBanner(message = state.message, isError = true)
                TextButton(onClick = retry) { Text("Retry") }
            }
        }
        is AttendanceReportState.Ready -> Unit
    }
}

@Composable
fun TotalsSummary(totals: ReportTotals) {
    Text(
        text = "Attendance rate: ${totals.rateLabel} · provisional",
        style = MaterialTheme.typography.titleMedium,
        fontWeight = FontWeight.Bold
    )
    Text(
        text = "${totals.eligibleSessionCount} resolved finalized · ${totals.presentCount} present · ${totals.absentCount} absent · ${totals.permissionCount} permission",
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant
    )
    if (totals.eligibleSessionCount == 0) {
        Text(
            text = "No verified finalized outcomes.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
    if (totals.incomplete) {
        Text(
            text = "Some historical eligibility or records could not be verified.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.error
        )
    }
}

private fun csv(vararg fields: String) = fields.joinToString(",") { value ->
    val safe = if (value.firstOrNull() in listOf('=', '+', '-', '@', '\t', '\r', '\n')) "'$value" else value
    "\"${safe.replace("\"", "\"\"")}\""
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AttendanceReportContent(
    state: AttendanceReportState,
    loader: ReportLoader,
    sessions: Boolean,
    onSessionOpen: ((String) -> Unit)? = null
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography

    val data = (state as? AttendanceReportState.Ready)?.report
    var course by rememberSaveable { mutableStateOf("") }
    var period by rememberSaveable { mutableStateOf("") }
    var startDateMillis by rememberSaveable { mutableStateOf<Long?>(null) }
    var endDateMillis by rememberSaveable { mutableStateOf<Long?>(null) }
    var showStartPicker by remember { mutableStateOf(false) }
    var showEndPicker by remember { mutableStateOf(false) }
    val dateError = remember(startDateMillis, endDateMillis) {
        StudentAcademicHelper.validateDateRange(startDateMillis, endDateMillis)
    }
    val dateFormat = remember { SimpleDateFormat("MMM dd, yyyy", Locale.getDefault()) }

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

    LazyColumn(
        contentPadding = PaddingValues(spacing.medium),
        verticalArrangement = Arrangement.spacedBy(spacing.medium)
    ) {
        item {
            AttendifyCard(backgroundColor = colors.surface) {
                Column(
                    modifier = Modifier.padding(spacing.medium),
                    verticalArrangement = Arrangement.spacedBy(spacing.small)
                ) {
                    OutlinedTextField(
                        value = course,
                        onValueChange = { course = it.take(128) },
                        label = { Text("Course ID") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = period,
                        onValueChange = { period = it.take(128) },
                        label = { Text("Academic period ID") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (sessions) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(spacing.small)
                        ) {
                            OutlinedButton(
                                onClick = { showStartPicker = true },
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Default.DateRange, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(startDateMillis?.let { dateFormat.format(Date(it)) } ?: "Start date")
                            }
                            OutlinedButton(
                                onClick = { showEndPicker = true },
                                modifier = Modifier.weight(1f)
                            ) {
                                Icon(Icons.Default.DateRange, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(modifier = Modifier.width(4.dp))
                                Text(endDateMillis?.let { dateFormat.format(Date(it)) } ?: "End date")
                            }
                        }
                        dateError?.let { AttendifyFeedbackBanner(message = it, isError = true) }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(spacing.small)) {
                        Button(onClick = { loader.select(course.trim().ifBlank { null }, period.trim().ifBlank { null }) }) {
                            Text("Apply filters")
                        }
                        TextButton(onClick = {
                            course = ""
                            period = ""
                            startDateMillis = null
                            endDateMillis = null
                            loader.select(null, null)
                        }) {
                            Text("Clear")
                        }
                    }
                }
            }
        }

        item { ReportMessage(state, loader::refresh) }

        if (data != null) {
            item {
                AttendifyCard(backgroundColor = colors.primaryContainer) {
                    Column(modifier = Modifier.padding(spacing.medium)) {
                        TotalsSummary(data.totals)
                    }
                }
            }
        }

        if (data != null && sessions) {
            val filteredSessions = TeacherAcademicHelper.filterSessionsByDate(
                data.sessions,
                startDateMillis,
                endDateMillis
            )
            if (filteredSessions.isEmpty()) {
                item {
                    AttendifyEmptyState(
                        title = "No sessions found",
                        message = "No sessions match the selected course, period, or date filters.",
                        icon = Icons.Outlined.Assessment
                    )
                }
            }
            items(filteredSessions, key = { it.id }) { session ->
                AttendifyCard(backgroundColor = colors.surface) {
                    Column(
                        modifier = Modifier.padding(spacing.medium),
                        verticalArrangement = Arrangement.spacedBy(spacing.extraSmall)
                    ) {
                        Text(
                            text = session.courseName ?: "Historical session",
                            style = typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = colors.onSurface
                        )
                        session.startedAt?.let {
                            Text(
                                text = DateFormat.getDateTimeInstance().format(Date(it)),
                                style = typography.bodySmall,
                                color = colors.onSurfaceVariant
                            )
                        }
                        Text(
                            text = "${session.lifecycle.replaceFirstChar { it.uppercase() }} · Recorded count ${session.attendanceCount ?: "N/A"}",
                            style = typography.bodySmall,
                            color = colors.onSurfaceVariant
                        )
                        Text(
                            text = "${session.totals.eligibleSessionCount} resolved finalized outcomes",
                            style = typography.bodySmall,
                            color = colors.onSurfaceVariant
                        )
                        if (session.totals.incomplete) {
                            Text(
                                text = "Incomplete historical data",
                                style = typography.labelSmall,
                                color = colors.error
                            )
                        }
                        if (onSessionOpen != null) {
                            TextButton(onClick = { onSessionOpen(session.id) }) {
                                Text("View session")
                            }
                        }
                    }
                }
            }
        } else if (data != null) {
            item {
                Row(horizontalArrangement = Arrangement.spacedBy(spacing.small)) {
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
                if (exportError) {
                    AttendifyFeedbackBanner(
                        message = "Could not save the report. Choose a destination and retry.",
                        isError = true
                    )
                }
                if (data.rows.isEmpty()) {
                    AttendifyEmptyState(
                        title = "No matching records",
                        message = "No verified reporting relationships match these filters.",
                        icon = Icons.Outlined.Assessment
                    )
                }
            }
            items(data.rows) { row ->
                AttendifyCard(backgroundColor = colors.surface) {
                    Column(
                        modifier = Modifier.padding(spacing.medium),
                        verticalArrangement = Arrangement.spacedBy(spacing.extraSmall)
                    ) {
                        Text(
                            text = row.studentName,
                            style = typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = colors.onSurface
                        )
                        Text(
                            text = listOfNotNull(row.courseName, row.periodName ?: row.periodId).joinToString(" · "),
                            style = typography.bodySmall,
                            color = colors.onSurfaceVariant
                        )
                        TotalsSummary(row.totals)
                    }
                }
            }
        }
    }

    if (showStartPicker) {
        val pickerState = rememberDatePickerState(initialSelectedDateMillis = startDateMillis)
        DatePickerDialog(
            onDismissRequest = { showStartPicker = false },
            confirmButton = {
                TextButton(onClick = {
                    startDateMillis = pickerState.selectedDateMillis
                    showStartPicker = false
                }) { Text("Select") }
            },
            dismissButton = {
                TextButton(onClick = { showStartPicker = false }) { Text("Cancel") }
            }
        ) { DatePicker(state = pickerState) }
    }

    if (showEndPicker) {
        val pickerState = rememberDatePickerState(initialSelectedDateMillis = endDateMillis)
        DatePickerDialog(
            onDismissRequest = { showEndPicker = false },
            confirmButton = {
                TextButton(onClick = {
                    endDateMillis = pickerState.selectedDateMillis
                    showEndPicker = false
                }) { Text("Select") }
            },
            dismissButton = {
                TextButton(onClick = { showEndPicker = false }) { Text("Cancel") }
            }
        ) { DatePicker(state = pickerState) }
    }
}
