package com.attendance.attendanceapp.ui.screens.student

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.outlined.FilterListOff
import androidx.compose.material.icons.outlined.History
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.domain.model.AttendanceReportState
import com.attendance.attendanceapp.domain.model.AttendanceStatus
import com.attendance.attendanceapp.ui.screens.common.*
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults
import com.attendance.attendanceapp.ui.theme.SuccessGreen
import com.attendance.attendanceapp.ui.theme.WarningAmber
import java.text.DateFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AttendanceHistoryScreen(
    viewModel: StudentViewModel,
    initialTab: Int = 0,
    onNavigateBack: () -> Unit
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography

    var history by rememberSaveable { mutableStateOf(initialTab == 1) }
    var selectedReportCourseId by rememberSaveable { mutableStateOf<String?>(null) }
    var period by rememberSaveable { mutableStateOf("") }
    var showStartDatePicker by remember { mutableStateOf(false) }
    var showEndDatePicker by remember { mutableStateOf(false) }

    val loader = if (history) viewModel.reportLoader else viewModel.courseReportLoader
    val state by (if (history) viewModel.attendanceReport else viewModel.courseReport).collectAsState()
    val studentCourses by viewModel.studentCourses.collectAsState()
    val historyFilter by viewModel.historyFilter.collectAsState()
    val dateRangeError by viewModel.dateRangeError.collectAsState()
    val filteredHistory by viewModel.filteredHistory.collectAsState()
    val isRefreshing by viewModel.isRefreshing.collectAsState()

    val report = (state as? AttendanceReportState.Ready)?.report
    val dateFormat = remember { SimpleDateFormat("MMM dd, yyyy", Locale.getDefault()) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background)
            .statusBarsPadding()
    ) {
        AttendifyTopBar(
            title = androidx.compose.ui.res.stringResource(com.attendance.attendanceapp.R.string.attendance_records_title),
            onBackClick = onNavigateBack
        )

        TabRow(
            selectedTabIndex = if (history) 1 else 0,
            containerColor = colors.surface,
            contentColor = colors.primary
        ) {
            Tab(
                selected = !history,
                onClick = { history = false },
                text = { Text("Course report") }
            )
            Tab(
                selected = history,
                onClick = { history = true },
                text = { Text("Detailed history") }
            )
        }

        PullToRefreshBox(
            isRefreshing = isRefreshing,
            onRefresh = {
                loader.refresh()
                viewModel.refreshAll()
            },
            modifier = Modifier.fillMaxSize()
        ) {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(spacing.medium),
                verticalArrangement = Arrangement.spacedBy(spacing.medium)
            ) {
                if (history) {
                    item {
                        AttendifyCard(backgroundColor = colors.surface) {
                            Column(
                                modifier = Modifier.padding(spacing.medium),
                                verticalArrangement = Arrangement.spacedBy(spacing.small)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "Filters",
                                        style = typography.titleSmall,
                                        color = colors.onSurface
                                    )
                                    if (historyFilter.isActive) {
                                        TextButton(onClick = viewModel::clearHistoryFilters) {
                                            Text("Clear filters")
                                        }
                                    }
                                }

                                // Course filter chips
                                if (studentCourses.isNotEmpty()) {
                                    Text(
                                        text = "Course",
                                        style = typography.labelMedium,
                                        color = colors.onSurfaceVariant
                                    )
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .horizontalScroll(rememberScrollState()),
                                        horizontalArrangement = Arrangement.spacedBy(spacing.small)
                                    ) {
                                        FilterChip(
                                            selected = historyFilter.courseQuery == null,
                                            onClick = { viewModel.setCourseFilter(null) },
                                            label = { Text("All") }
                                        )
                                        studentCourses.forEach { course ->
                                            val selected = historyFilter.courseQuery.equals(course.name, ignoreCase = true)
                                            FilterChip(
                                                selected = selected,
                                                onClick = {
                                                    viewModel.setCourseFilter(if (selected) null else course.name)
                                                },
                                                label = { Text(course.name) }
                                            )
                                        }
                                    }
                                }

                                // Status filter chips
                                Text(
                                    text = "Status",
                                    style = typography.labelMedium,
                                    color = colors.onSurfaceVariant
                                )
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .horizontalScroll(rememberScrollState()),
                                    horizontalArrangement = Arrangement.spacedBy(spacing.small)
                                ) {
                                    FilterChip(
                                        selected = historyFilter.status == null,
                                        onClick = { viewModel.setStatusFilter(null) },
                                        label = { Text("All") }
                                    )
                                    AttendanceStatus.entries.forEach { status ->
                                        val selected = historyFilter.status == status
                                        FilterChip(
                                            selected = selected,
                                            onClick = {
                                                viewModel.setStatusFilter(if (selected) null else status)
                                            },
                                            label = { Text(status.name) }
                                        )
                                    }
                                }

                                // Date range filter buttons
                                Text(
                                    text = "Date range",
                                    style = typography.labelMedium,
                                    color = colors.onSurfaceVariant
                                )
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(spacing.small)
                                ) {
                                    OutlinedButton(
                                        onClick = { showStartDatePicker = true },
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Icon(
                                            Icons.Default.DateRange,
                                            contentDescription = null,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Spacer(modifier = Modifier.width(spacing.extraSmall))
                                        Text(
                                            text = historyFilter.startDateMillis?.let { dateFormat.format(Date(it)) }
                                                ?: "Start date",
                                            maxLines = 1
                                        )
                                    }
                                    OutlinedButton(
                                        onClick = { showEndDatePicker = true },
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Icon(
                                            Icons.Default.DateRange,
                                            contentDescription = null,
                                            modifier = Modifier.size(16.dp)
                                        )
                                        Spacer(modifier = Modifier.width(spacing.extraSmall))
                                        Text(
                                            text = historyFilter.endDateMillis?.let { dateFormat.format(Date(it)) }
                                                ?: "End date",
                                            maxLines = 1
                                        )
                                    }
                                }

                                dateRangeError?.let { errorMsg ->
                                    AttendifyFeedbackBanner(message = errorMsg, isError = true)
                                }
                            }
                        }
                    }
                } else {
                    item {
                        AttendifyCard(backgroundColor = colors.surface) {
                            Column(
                                modifier = Modifier.padding(spacing.medium),
                                verticalArrangement = Arrangement.spacedBy(spacing.small)
                            ) {
                                Text(
                                    text = "Course & Period Filter",
                                    style = typography.titleSmall,
                                    color = colors.onSurface
                                )
                                if (studentCourses.isNotEmpty()) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .horizontalScroll(rememberScrollState()),
                                        horizontalArrangement = Arrangement.spacedBy(spacing.small)
                                    ) {
                                        FilterChip(
                                            selected = selectedReportCourseId == null,
                                            onClick = {
                                                selectedReportCourseId = null
                                                loader.select(null, period.trim().ifBlank { null })
                                            },
                                            label = { Text("All courses") }
                                        )
                                        studentCourses.forEach { course ->
                                            val selected = selectedReportCourseId == course.id
                                            FilterChip(
                                                selected = selected,
                                                onClick = {
                                                    val next = if (selected) null else course.id
                                                    selectedReportCourseId = next
                                                    loader.select(next, period.trim().ifBlank { null })
                                                },
                                                label = { Text(course.name) }
                                            )
                                        }
                                    }
                                }
                                OutlinedTextField(
                                    value = period,
                                    onValueChange = { period = it.take(128) },
                                    label = { Text("Academic period ID (optional)") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(spacing.small)) {
                                    Button(
                                        onClick = {
                                            loader.select(selectedReportCourseId, period.trim().ifBlank { null })
                                        }
                                    ) {
                                        Text("Apply filters")
                                    }
                                    TextButton(
                                        onClick = {
                                            selectedReportCourseId = null
                                            period = ""
                                            loader.select(null, null)
                                        }
                                    ) {
                                        Text("Clear")
                                    }
                                }
                            }
                        }
                    }
                }

                // Loading / Unavailable States
                when (val currentState = state) {
                    AttendanceReportState.Loading -> {
                        item {
                            AttendifyLoadingIndicator(
                                message = androidx.compose.ui.res.stringResource(com.attendance.attendanceapp.R.string.loading_attendance_records),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = spacing.large)
                            )
                        }
                    }
                    is AttendanceReportState.Unavailable -> {
                        item {
                            AttendifyFeedbackBanner(message = currentState.message, isError = true)
                            Spacer(modifier = Modifier.height(spacing.small))
                            Button(onClick = loader::refresh) {
                                Text(androidx.compose.ui.res.stringResource(com.attendance.attendanceapp.R.string.action_retry))
                            }
                        }
                    }
                    is AttendanceReportState.Ready -> Unit
                }

                if (report != null && history) {
                    item {
                        Text(
                            text = androidx.compose.ui.res.pluralStringResource(
                                com.attendance.attendanceapp.R.plurals.history_records_count,
                                report.history.size,
                                filteredHistory.size,
                                report.history.size
                            ),
                            style = typography.labelMedium,
                            color = colors.onSurfaceVariant
                        )
                    }

                    if (report.history.isEmpty()) {
                        item {
                            AttendifyEmptyState(
                                title = "No recorded attendance",
                                message = "Your attendance records will appear here after you check in to a session.",
                                icon = Icons.Outlined.History
                            )
                        }
                    } else if (filteredHistory.isEmpty() && dateRangeError == null) {
                        item {
                            AttendifyEmptyState(
                                title = "No matching records",
                                message = "Try adjusting or clearing your course, status, or date filters.",
                                icon = Icons.Outlined.FilterListOff
                            )
                            Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                                TextButton(onClick = viewModel::clearHistoryFilters) {
                                    Text("Clear all filters")
                                }
                            }
                        }
                    } else {
                        items(filteredHistory, key = { "${it.sessionId}_${it.timestamp}" }) { row ->
                            val statusColor = when (row.status) {
                                AttendanceStatus.Present -> SuccessGreen
                                AttendanceStatus.Permission -> WarningAmber
                                AttendanceStatus.Absent -> colors.error
                            }
                            AttendanceLogItem(
                                title = row.courseName ?: "Historical session",
                                status = row.status.name,
                                time = DateFormat.getDateTimeInstance().format(Date(row.timestamp)),
                                statusColor = statusColor
                            )
                        }
                    }
                } else if (report != null) {
                    item {
                        AttendifyCard(backgroundColor = colors.primaryContainer) {
                            Column(modifier = Modifier.padding(spacing.medium)) {
                                TotalsSummary(report.totals)
                            }
                        }
                    }
                    if (report.rows.isEmpty()) {
                        item {
                            AttendifyEmptyState(
                                title = "No course report rows",
                                message = "No verified course attendance summaries match the current filter.",
                                icon = Icons.Outlined.History
                            )
                        }
                    } else {
                        items(report.rows) { row ->
                            AttendifyCard(backgroundColor = colors.surface) {
                                Column(
                                    modifier = Modifier.padding(spacing.medium),
                                    verticalArrangement = Arrangement.spacedBy(spacing.extraSmall)
                                ) {
                                    Text(
                                        text = row.courseName ?: "Historical session",
                                        style = typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = colors.onSurface
                                    )
                                    (row.periodName ?: row.periodId)?.let {
                                        Text(
                                            text = it,
                                            style = typography.bodySmall,
                                            color = colors.onSurfaceVariant
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(spacing.extraSmall))
                                    TotalsSummary(row.totals)
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showStartDatePicker) {
        val pickerState = rememberDatePickerState(initialSelectedDateMillis = historyFilter.startDateMillis)
        DatePickerDialog(
            onDismissRequest = { showStartDatePicker = false },
            confirmButton = {
                TextButton(onClick = {
                    viewModel.setDateRange(pickerState.selectedDateMillis, historyFilter.endDateMillis)
                    showStartDatePicker = false
                }) { Text("Select") }
            },
            dismissButton = {
                TextButton(onClick = { showStartDatePicker = false }) { Text("Cancel") }
            }
        ) {
            DatePicker(state = pickerState)
        }
    }

    if (showEndDatePicker) {
        val pickerState = rememberDatePickerState(initialSelectedDateMillis = historyFilter.endDateMillis)
        DatePickerDialog(
            onDismissRequest = { showEndDatePicker = false },
            confirmButton = {
                TextButton(onClick = {
                    viewModel.setDateRange(historyFilter.startDateMillis, pickerState.selectedDateMillis)
                    showEndDatePicker = false
                }) { Text("Select") }
            },
            dismissButton = {
                TextButton(onClick = { showEndDatePicker = false }) { Text("Cancel") }
            }
        ) {
            DatePicker(state = pickerState)
        }
    }
}
