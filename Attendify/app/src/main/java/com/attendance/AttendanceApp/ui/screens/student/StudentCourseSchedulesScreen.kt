package com.attendance.attendanceapp.ui.screens.student

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.School
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.domain.model.AttendanceReportState
import com.attendance.attendanceapp.ui.screens.common.AttendifyCard
import com.attendance.attendanceapp.ui.screens.common.AttendifyEmptyState
import com.attendance.attendanceapp.ui.screens.common.AttendifyFeedbackBanner
import com.attendance.attendanceapp.ui.screens.common.AttendifyLoadingIndicator
import com.attendance.attendanceapp.ui.screens.common.AttendifyTopBar
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StudentCourseSchedulesScreen(
    viewModel: StudentViewModel,
    onNavigateBack: () -> Unit
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography

    val scheduleError by viewModel.scheduleSyncError.collectAsState()
    val weeklySchedule by viewModel.weeklySchedule.collectAsState()
    val courses by viewModel.studentCourses.collectAsState()
    val courseNames by viewModel.courseNames.collectAsState()
    val departments by viewModel.departments.collectAsState()
    val courseReportState by viewModel.courseReport.collectAsState()
    val isAcademicLoading by viewModel.isAcademicLoading.collectAsState()
    val isRefreshing by viewModel.isRefreshing.collectAsState()

    val courseRates = remember(courseReportState) {
        val report = (courseReportState as? AttendanceReportState.Ready)?.report
        report?.rows
            ?.mapNotNull { row -> row.courseId?.let { it to row.totals.rateLabel } }
            ?.toMap()
            .orEmpty()
    }

    var selectedTab by rememberSaveable { mutableIntStateOf(0) }
    val tabs = listOf("My Courses", "Weekly Schedule")

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background)
            .statusBarsPadding()
    ) {
        AttendifyTopBar(
            title = androidx.compose.ui.res.stringResource(com.attendance.attendanceapp.R.string.courses_and_schedule_title),
            onBackClick = onNavigateBack
        )

        scheduleError?.let { errorMsg ->
            Column(modifier = Modifier.padding(horizontal = spacing.medium, vertical = spacing.small)) {
                AttendifyFeedbackBanner(message = errorMsg, isError = true)
                TextButton(onClick = viewModel::refreshAll) {
                    Text("Retry")
                }
            }
        }

        TabRow(
            selectedTabIndex = selectedTab,
            containerColor = colors.surface,
            contentColor = colors.primary
        ) {
            tabs.forEachIndexed { index, title ->
                Tab(
                    selected = selectedTab == index,
                    onClick = { selectedTab = index },
                    text = {
                        Text(
                            text = title,
                            fontWeight = if (selectedTab == index) FontWeight.Bold else FontWeight.Normal
                        )
                    }
                )
            }
        }

        PullToRefreshBox(
            isRefreshing = isRefreshing,
            onRefresh = viewModel::refreshAll,
            modifier = Modifier.fillMaxSize()
        ) {
            if (selectedTab == 0) {
                when {
                    isAcademicLoading && courses.isEmpty() -> {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            AttendifyLoadingIndicator(message = "Loading enrolled courses…")
                        }
                    }
                    courses.isEmpty() -> {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            AttendifyEmptyState(
                                title = "No enrolled courses",
                                message = "No courses were found for your current cohort or enrollment.",
                                icon = Icons.Outlined.School
                            )
                        }
                    }
                    else -> {
                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(spacing.medium),
                            verticalArrangement = Arrangement.spacedBy(spacing.medium)
                        ) {
                            items(courses, key = { it.id }) { course ->
                                val deptLabel = departments[course.departmentId] ?: course.departmentId
                                val rateLabel = courseRates[course.id]
                                ScheduleCard(
                                    title = course.name,
                                    subtitle = listOfNotNull(
                                        deptLabel.takeIf { it.isNotBlank() },
                                        "Year ${course.year}",
                                        "Sem ${course.semester}"
                                    ).joinToString(" · "),
                                    trailingLabel = rateLabel ?: "Course",
                                    badge = course.id
                                )
                            }
                        }
                    }
                }
            } else {
                when {
                    isAcademicLoading && weeklySchedule.isEmpty() -> {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            AttendifyLoadingIndicator(message = "Loading weekly schedule…")
                        }
                    }
                    weeklySchedule.isEmpty() -> {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            AttendifyEmptyState(
                                title = "No weekly schedule",
                                message = "No class timetable entries are assigned for your program yet.",
                                icon = Icons.Outlined.Event
                            )
                        }
                    }
                    else -> {
                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(spacing.medium),
                            verticalArrangement = Arrangement.spacedBy(spacing.small)
                        ) {
                            weeklySchedule.forEach { group ->
                                item(key = "header_${group.dayIndex}") {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(top = spacing.small, bottom = spacing.extraSmall),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(spacing.small)
                                    ) {
                                        Text(
                                            text = group.dayName,
                                            style = typography.titleMedium,
                                            fontWeight = FontWeight.Bold,
                                            color = if (group.isToday) colors.primary else colors.onBackground
                                        )
                                        if (group.isToday) {
                                            Surface(
                                                shape = MaterialTheme.shapes.small,
                                                color = colors.primaryContainer
                                            ) {
                                                Text(
                                                    text = "Today",
                                                    style = typography.labelSmall,
                                                    color = colors.onPrimaryContainer,
                                                    modifier = Modifier.padding(
                                                        horizontal = spacing.small,
                                                        vertical = 2.dp
                                                    )
                                                )
                                            }
                                        }
                                    }
                                }
                                items(group.schedules, key = { it.scheduleId }) { schedule ->
                                    ScheduleCard(
                                        title = courseNames[schedule.courseId] ?: schedule.courseId,
                                        subtitle = listOfNotNull(
                                            schedule.sectionId?.let { "Section $it" },
                                            "Year ${schedule.year}",
                                            "Sem ${schedule.semester}"
                                        ).joinToString(" · "),
                                        trailingLabel = "${schedule.startTime} - ${schedule.endTime}",
                                        highlighted = group.isToday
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

@Composable
fun ScheduleCard(
    title: String,
    subtitle: String,
    trailingLabel: String,
    badge: String? = null,
    highlighted: Boolean = false
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography

    AttendifyCard(
        backgroundColor = if (highlighted) colors.primaryContainer.copy(alpha = 0.35f) else colors.surface
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(spacing.medium),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                if (!badge.isNullOrBlank()) {
                    Text(
                        text = badge,
                        style = typography.labelSmall,
                        color = colors.primary
                    )
                }
                Text(
                    text = title,
                    style = typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = colors.onSurface
                )
                Spacer(modifier = Modifier.height(spacing.extraSmall))
                Text(
                    text = subtitle,
                    style = typography.bodySmall,
                    color = colors.onSurfaceVariant
                )
            }
            Spacer(modifier = Modifier.width(spacing.small))
            Text(
                text = trailingLabel,
                style = typography.labelLarge,
                fontWeight = FontWeight.Bold,
                color = colors.primary
            )
        }
    }
}
