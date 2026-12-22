package com.attendance.attendanceapp.ui.screens.teacher

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import com.attendance.attendanceapp.ui.screens.auth.AuthDropdownField
import com.attendance.attendanceapp.ui.screens.common.*
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults

@Composable
fun StartSessionScreen(
    viewModel: TeacherViewModel,
    onNavigateBack: () -> Unit,
    onSessionStarted: (String) -> Unit
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography

    val allSchedules by viewModel.schedulesWithDetails.collectAsState()
    val isAcademicLoading by viewModel.isAcademicLoading.collectAsState()
    val scheduleError by viewModel.scheduleSyncError.collectAsState()
    val uiState by viewModel.uiState

    var selectedScheduleId by rememberSaveable { mutableStateOf("") }
    var scheduleExpanded by remember { mutableStateOf(false) }
    var durationMinutes by rememberSaveable { mutableFloatStateOf(15f) }
    var maxStudents by rememberSaveable { mutableFloatStateOf(0f) }

    val scheduleOptions = allSchedules.map {
        "${it.courseName} (${it.schedule.dayOfWeek} · ${it.schedule.startTime})"
    }
    val selectedSchedule = allSchedules.find { it.schedule.scheduleId == selectedScheduleId }

    LaunchedEffect(uiState) {
        val current = uiState
        if (current is TeacherUiState.Success && current.sessionId.isNotEmpty()) {
            onSessionStarted(current.sessionId)
            viewModel.resetState()
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background)
            .statusBarsPadding()
    ) {
        AttendifyTopBar(
            title = androidx.compose.ui.res.stringResource(com.attendance.attendanceapp.R.string.start_attendance_title),
            onBackClick = onNavigateBack
        )

        AttendifySurface {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState()),
                horizontalAlignment = Alignment.Start
            ) {
                Text(
                    text = "Start Session",
                    style = typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                    color = colors.onSurface
                )
                Text(
                    text = "Select an assigned schedule and duration to generate an authoritative QR session.",
                    style = typography.bodyMedium,
                    color = colors.onSurfaceVariant,
                    modifier = Modifier.padding(top = spacing.extraSmall, bottom = spacing.large)
                )

                scheduleError?.let { errorMsg ->
                    AttendifyFeedbackBanner(message = errorMsg, isError = true)
                    Spacer(modifier = Modifier.height(spacing.small))
                }

                when {
                    isAcademicLoading && allSchedules.isEmpty() -> {
                        AttendifyLoadingIndicator(
                            message = "Loading your assigned schedules…",
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = spacing.extraLarge)
                        )
                    }
                    allSchedules.isEmpty() -> {
                        AttendifyEmptyState(
                            title = "No assigned schedules",
                            message = "Only courses assigned to your teaching schedule can start attendance sessions.",
                            icon = Icons.Outlined.Event
                        )
                    }
                    else -> {
                        AuthDropdownField(
                            label = "Select Assigned Schedule",
                            selectedOption = selectedSchedule?.let {
                                "${it.courseName} (${it.schedule.dayOfWeek} · ${it.schedule.startTime})"
                            } ?: "",
                            expanded = scheduleExpanded,
                            onExpandedChange = { scheduleExpanded = it },
                            options = scheduleOptions,
                            onOptionSelected = { label ->
                                selectedScheduleId = allSchedules.find {
                                    "${it.courseName} (${it.schedule.dayOfWeek} · ${it.schedule.startTime})" == label
                                }?.schedule?.scheduleId ?: ""
                            },
                            leadingIcon = Icons.Outlined.Event
                        )

                        if (selectedSchedule != null) {
                            Spacer(modifier = Modifier.height(spacing.medium))
                            AttendifyCard(backgroundColor = colors.primaryContainer.copy(alpha = 0.4f)) {
                                Column(modifier = Modifier.padding(spacing.medium)) {
                                    Text(
                                        text = selectedSchedule.courseName,
                                        style = typography.titleSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = colors.onSurface
                                    )
                                    Text(
                                        text = "${selectedSchedule.deptName} · Year ${selectedSchedule.schedule.year} · Sem ${selectedSchedule.schedule.semester}",
                                        style = typography.bodySmall,
                                        color = colors.onSurfaceVariant
                                    )
                                    Text(
                                        text = "${selectedSchedule.schedule.dayOfWeek} · ${selectedSchedule.schedule.startTime} - ${selectedSchedule.schedule.endTime}",
                                        style = typography.labelMedium,
                                        color = colors.primary
                                    )
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(spacing.large))

                        Text(
                            text = "Session Duration: ${durationMinutes.toInt()} minutes",
                            style = typography.titleSmall,
                            fontWeight = FontWeight.Medium,
                            color = colors.onSurface
                        )
                        Slider(
                            value = durationMinutes,
                            onValueChange = { durationMinutes = it },
                            valueRange = 1f..120f,
                            steps = 118
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("1m", style = typography.labelSmall, color = colors.onSurfaceVariant)
                            Text("120m", style = typography.labelSmall, color = colors.onSurfaceVariant)
                        }

                        Spacer(modifier = Modifier.height(spacing.large))

                        Text(
                            text = "Max Students (0 = No Limit): ${maxStudents.toInt()}",
                            style = typography.titleSmall,
                            fontWeight = FontWeight.Medium,
                            color = colors.onSurface
                        )
                        Slider(
                            value = maxStudents,
                            onValueChange = { maxStudents = it },
                            valueRange = 0f..200f,
                            steps = 199
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("No Limit", style = typography.labelSmall, color = colors.onSurfaceVariant)
                            Text("200", style = typography.labelSmall, color = colors.onSurfaceVariant)
                        }

                        Spacer(modifier = Modifier.height(spacing.large))

                        if (uiState is TeacherUiState.Error) {
                            AttendifyFeedbackBanner(
                                message = (uiState as TeacherUiState.Error).message,
                                isError = true
                            )
                            Spacer(modifier = Modifier.height(spacing.medium))
                        }

                        AttendifyButton(
                            text = "Generate QR Code",
                            isLoading = uiState is TeacherUiState.Loading,
                            enabled = selectedScheduleId.isNotEmpty() && uiState !is TeacherUiState.Loading,
                            onClick = {
                                viewModel.startSession(
                                    scheduleId = selectedScheduleId,
                                    durationMinutes = durationMinutes.toInt(),
                                    maxStudents = maxStudents.toInt()
                                )
                            }
                        )
                    }
                }
            }
        }
    }
}
