package com.attendance.attendanceapp.ui.screens.teacher

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Group
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.domain.model.AttendanceReportState
import com.attendance.attendanceapp.domain.usecase.TeacherAcademicHelper
import com.attendance.attendanceapp.ui.screens.common.*
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults
import com.attendance.attendanceapp.ui.theme.SuccessGreen
import com.attendance.attendanceapp.ui.theme.WarningAmber

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AttendanceListScreen(
    viewModel: TeacherViewModel,
    sessionId: String,
    onNavigateBack: () -> Unit
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography

    val flow = remember(viewModel, sessionId) { viewModel.reportLoader.session(sessionId) }
    val state by flow.collectAsState(initial = AttendanceReportState.Loading)
    val report = (state as? AttendanceReportState.Ready)?.report?.sessions?.singleOrNull()
    val isRefreshing by viewModel.isRefreshing.collectAsState()

    var searchQuery by rememberSaveable { mutableStateOf("") }
    var outcomeFilter by rememberSaveable { mutableStateOf<String?>(null) }
    val filterOptions = listOf("Present", "Absent", "Permission", "Pending", "Unverified")

    val members = report?.members.orEmpty()
    val filteredMembers = remember(members, searchQuery, outcomeFilter) {
        TeacherAcademicHelper.filterMembers(members, searchQuery, outcomeFilter)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background)
            .statusBarsPadding()
    ) {
        AttendifyTopBar(
            title = androidx.compose.ui.res.stringResource(com.attendance.attendanceapp.R.string.session_attendance_title),
            onBackClick = onNavigateBack
        )

        PullToRefreshBox(
            isRefreshing = isRefreshing,
            onRefresh = {
                viewModel.reportLoader.refresh()
                viewModel.refreshAll()
            },
            modifier = Modifier.fillMaxSize()
        ) {
            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(spacing.medium),
                verticalArrangement = Arrangement.spacedBy(spacing.medium)
            ) {
                when (val currentState = state) {
                    AttendanceReportState.Loading -> {
                        item {
                            AttendifyLoadingIndicator(
                                message = "Loading session roster…",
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
                            Button(onClick = viewModel.reportLoader::refresh) {
                                Text(androidx.compose.ui.res.stringResource(com.attendance.attendanceapp.R.string.action_retry))
                            }
                        }
                    }
                    is AttendanceReportState.Ready -> Unit
                }

                if (report != null) {
                    item {
                        AttendifyCard(backgroundColor = colors.primaryContainer) {
                            Column(
                                modifier = Modifier.padding(spacing.medium),
                                verticalArrangement = Arrangement.spacedBy(spacing.extraSmall)
                            ) {
                                Text(
                                    text = report.courseName ?: androidx.compose.ui.res.stringResource(
                                        com.attendance.attendanceapp.R.string.attendance_session_title
                                    ),
                                    style = typography.titleMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = colors.onPrimaryContainer
                                )
                                Text(
                                    text = "Lifecycle: ${report.lifecycle.replaceFirstChar { it.uppercase() }} · Recorded count: ${report.attendanceCount ?: "N/A"}",
                                    style = typography.bodySmall,
                                    color = colors.onPrimaryContainer
                                )
                                if (report.lifecycle == "unfinished") {
                                    Text(
                                        text = "Session in progress. Final outcomes are pending.",
                                        style = typography.labelMedium,
                                        color = colors.onPrimaryContainer
                                    )
                                }
                                Spacer(modifier = Modifier.height(spacing.extraSmall))
                                TotalsSummary(report.totals)
                            }
                        }
                    }

                    item {
                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = MaterialTheme.shapes.small,
                            color = colors.surfaceVariant
                        ) {
                            Row(
                                modifier = Modifier.padding(spacing.small),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(spacing.small)
                            ) {
                                Icon(
                                    Icons.Outlined.Info,
                                    contentDescription = null,
                                    tint = colors.onSurfaceVariant,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = "Status edits are restricted to authorized administrative correction workflows to preserve audit integrity.",
                                    style = typography.bodySmall,
                                    color = colors.onSurfaceVariant
                                )
                            }
                        }
                    }

                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(spacing.small)) {
                            OutlinedTextField(
                                value = searchQuery,
                                onValueChange = { searchQuery = it.take(80) },
                                label = { Text("Search student") },
                                leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .horizontalScroll(rememberScrollState()),
                                horizontalArrangement = Arrangement.spacedBy(spacing.small)
                            ) {
                                FilterChip(
                                    selected = outcomeFilter == null,
                                    onClick = { outcomeFilter = null },
                                    label = { Text("All (${members.size})") }
                                )
                                filterOptions.forEach { option ->
                                    FilterChip(
                                        selected = outcomeFilter == option,
                                        onClick = {
                                            outcomeFilter = if (outcomeFilter == option) null else option
                                        },
                                        label = { Text(option) }
                                    )
                                }
                            }
                        }
                    }

                    if (members.isEmpty()) {
                        item {
                            AttendifyEmptyState(
                                title = "No verified roster",
                                message = "No enrolled or recorded students are available for this session.",
                                icon = Icons.Outlined.Group
                            )
                        }
                    } else if (filteredMembers.isEmpty()) {
                        item {
                            AttendifyEmptyState(
                                title = "No matching students",
                                message = "Try clearing the search or status filter.",
                                icon = Icons.Outlined.Search
                            )
                        }
                    } else {
                        items(filteredMembers) { student ->
                            val statusLabel = when (student.outcome) {
                                "excluded" -> student.recordedStatus?.let { "Recorded $it · pending finalization" }
                                    ?: "Pending finalization"
                                "unresolved" -> "Unverified"
                                else -> student.outcome
                            }
                            val statusColor = when {
                                student.outcome.equals("Present", ignoreCase = true) ||
                                    student.recordedStatus.equals("Present", ignoreCase = true) -> SuccessGreen
                                student.outcome.equals("Permission", ignoreCase = true) ||
                                    student.outcome == "excluded" -> WarningAmber
                                else -> colors.error
                            }
                            AttendifyCard(backgroundColor = colors.surface) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(spacing.medium),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = student.name,
                                        style = typography.titleSmall,
                                        color = colors.onSurface,
                                        modifier = Modifier.weight(1f)
                                    )
                                    Surface(
                                        shape = MaterialTheme.shapes.small,
                                        color = statusColor.copy(alpha = 0.12f)
                                    ) {
                                        Text(
                                            text = statusLabel,
                                            style = typography.labelMedium,
                                            fontWeight = FontWeight.Bold,
                                            color = statusColor,
                                            modifier = Modifier.padding(
                                                horizontal = spacing.small,
                                                vertical = spacing.extraSmall
                                            )
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
