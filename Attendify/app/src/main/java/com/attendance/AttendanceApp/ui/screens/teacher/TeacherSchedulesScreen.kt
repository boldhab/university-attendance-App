package com.attendance.attendanceapp.ui.screens.teacher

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
import com.attendance.attendanceapp.ui.screens.common.*
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TeacherSchedulesScreen(
    viewModel: TeacherViewModel,
    onNavigateBack: () -> Unit
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography

    val scheduleError by viewModel.scheduleSyncError.collectAsState()
    val weeklySchedule by viewModel.weeklySchedule.collectAsState()
    val assignedCourses by viewModel.assignedCourses.collectAsState()
    val departments by viewModel.departments.collectAsState()
    val schedulesWithDetails by viewModel.schedulesWithDetails.collectAsState()
    val isAcademicLoading by viewModel.isAcademicLoading.collectAsState()
    val isRefreshing by viewModel.isRefreshing.collectAsState()

    var selectedTab by rememberSaveable { mutableIntStateOf(0) }
    val tabs = listOf("Weekly Schedule", "Assigned Courses")

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background)
            .statusBarsPadding()
    ) {
        AttendifyTopBar(title = "Courses & Schedules", onBackClick = onNavigateBack)

        scheduleError?.let { errorMsg ->
            Column(modifier = Modifier.padding(horizontal = spacing.medium, vertical = spacing.small)) {
                AttendifyFeedbackBanner(message = errorMsg, isError = true)
                TextButton(onClick = viewModel::refreshAll) { Text("Retry") }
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
                    isAcademicLoading && weeklySchedule.isEmpty() -> {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            AttendifyLoadingIndicator(message = "Loading teaching schedule…")
                        }
                    }
                    weeklySchedule.isEmpty() -> {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            AttendifyEmptyState(
                                title = "No teaching schedule",
                                message = "No class timetable entries are assigned to you yet.",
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
                                items(group.schedules, key = { it.schedule.scheduleId }) { detailed ->
                                    ScheduleItem(
                                        title = detailed.courseName,
                                        time = "${detailed.schedule.startTime} - ${detailed.schedule.endTime}",
                                        room = listOfNotNull(
                                            detailed.schedule.sectionId?.let { "Section $it" },
                                            "Year ${detailed.schedule.year}",
                                            detailed.deptName
                                        ).joinToString(" · "),
                                        highlighted = group.isToday
                                    )
                                }
                            }
                        }
                    }
                }
            } else {
                when {
                    isAcademicLoading && assignedCourses.isEmpty() -> {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            AttendifyLoadingIndicator(message = "Loading assigned courses…")
                        }
                    }
                    assignedCourses.isEmpty() -> {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            AttendifyEmptyState(
                                title = "No assigned courses",
                                message = "Courses assigned to your teaching schedule will appear here.",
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
                            items(assignedCourses, key = { it.id }) { course ->
                                val deptName = departments.find { it.id == course.departmentId }?.name ?: course.departmentId
                                val slotCount = schedulesWithDetails.count { it.schedule.courseId == course.id }
                                AttendifyCard(backgroundColor = colors.surface) {
                                    Column(modifier = Modifier.padding(spacing.medium)) {
                                        Text(
                                            text = course.id,
                                            style = typography.labelSmall,
                                            color = colors.primary
                                        )
                                        Text(
                                            text = course.name,
                                            style = typography.titleMedium,
                                            fontWeight = FontWeight.Bold,
                                            color = colors.onSurface
                                        )
                                        Spacer(modifier = Modifier.height(spacing.extraSmall))
                                        Text(
                                            text = "$deptName · Year ${course.year} · Sem ${course.semester} · $slotCount slot(s)/week",
                                            style = typography.bodySmall,
                                            color = colors.onSurfaceVariant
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
