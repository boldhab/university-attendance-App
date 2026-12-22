package com.attendance.attendanceapp.ui.screens.student

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.EventAvailable
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.School
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.R
import com.attendance.attendanceapp.domain.model.AttendanceReportState
import com.attendance.attendanceapp.domain.model.AttendanceStatus
import com.attendance.attendanceapp.domain.usecase.StudentAcademicHelper
import com.attendance.attendanceapp.ui.screens.common.*
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults
import com.attendance.attendanceapp.ui.theme.SuccessGreen
import com.attendance.attendanceapp.ui.theme.WarningAmber
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun StudentDashboard(
    viewModel: StudentViewModel,
    notificationViewModel: NotificationViewModel,
    onNavigateToScan: () -> Unit,
    onNavigateToNotifications: () -> Unit,
    onNavigateToProfile: () -> Unit,
    onViewCourses: () -> Unit,
    onViewHistory: () -> Unit,
    onViewReports: () -> Unit,
    onLogout: () -> Unit
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography

    val currentUser by viewModel.currentUser.collectAsState()
    val profile by viewModel.studentProfile.collectAsState()
    val departments by viewModel.departments.collectAsState()
    val todayClasses by viewModel.todayClasses.collectAsState()
    val studentCourses by viewModel.studentCourses.collectAsState()
    val reportState by viewModel.attendanceReport.collectAsState()
    val warning by viewModel.attendanceWarning.collectAsState()
    val courseNames by viewModel.courseNames.collectAsState()
    val scheduleSyncError by viewModel.scheduleSyncError.collectAsState()
    val isAcademicLoading by viewModel.isAcademicLoading.collectAsState()
    val isRefreshing by viewModel.isRefreshing.collectAsState()
    val refreshError by viewModel.refreshError.collectAsState()

    val report = (reportState as? AttendanceReportState.Ready)?.report
    val attendanceHistory = report?.history.orEmpty()
    val studentName = currentUser?.name?.takeIf { it.isNotBlank() } ?: "Student"
    val departmentName = profile?.departmentId?.let { departments[it] ?: it }

    Scaffold(
        containerColor = colors.background,
        bottomBar = {
            AttendifyBottomNav(
                selectedRoute = "home",
                onRouteSelected = { route ->
                    when (route) {
                        "attendance" -> onNavigateToScan()
                        "reports" -> onViewReports()
                        "profile" -> onNavigateToProfile()
                    }
                }
            )
        }
    ) { paddingValues ->
        PullToRefreshBox(
            isRefreshing = isRefreshing,
            onRefresh = viewModel::refreshAll,
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
            ) {
                // Header Section
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = MaterialTheme.shapes.extraLarge.copy(
                        topStart = androidx.compose.foundation.shape.CornerSize(0.dp),
                        topEnd = androidx.compose.foundation.shape.CornerSize(0.dp)
                    ),
                    color = colors.primary
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = spacing.large, vertical = spacing.large)
                            .padding(top = spacing.small)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = stringResource(R.string.welcome_back),
                                    color = colors.onPrimary.copy(alpha = 0.85f),
                                    style = typography.bodyMedium
                                )
                                Text(
                                    text = studentName,
                                    color = colors.onPrimary,
                                    style = typography.headlineSmall,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                                if (profile != null) {
                                    val cohortParts = listOfNotNull(
                                        departmentName?.takeIf { it.isNotBlank() },
                                        "Year ${profile?.year}",
                                        "Sem ${profile?.semester}",
                                        profile?.studentId?.takeIf { it.isNotBlank() }?.let { "ID: $it" }
                                    )
                                    Surface(
                                        modifier = Modifier.padding(top = spacing.small),
                                        shape = MaterialTheme.shapes.small,
                                        color = colors.onPrimary.copy(alpha = 0.16f)
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(
                                                horizontal = spacing.small,
                                                vertical = spacing.extraSmall
                                            ),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Icon(
                                                Icons.Default.School,
                                                contentDescription = null,
                                                tint = colors.onPrimary,
                                                modifier = Modifier.size(14.dp)
                                            )
                                            Spacer(modifier = Modifier.width(spacing.extraSmall))
                                            Text(
                                                text = cohortParts.joinToString(" · "),
                                                color = colors.onPrimary,
                                                style = typography.labelSmall,
                                                maxLines = 2,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    }
                                }
                            }
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                NotificationBadgeIcon(
                                    viewModel = notificationViewModel,
                                    onClick = onNavigateToNotifications
                                )
                                Spacer(modifier = Modifier.width(spacing.small))
                                IconButton(
                                    onClick = onLogout,
                                    modifier = Modifier
                                        .clip(CircleShape)
                                        .background(colors.onPrimary.copy(alpha = 0.14f))
                                ) {
                                    Icon(
                                        Icons.AutoMirrored.Filled.Logout,
                                        contentDescription = stringResource(R.string.cd_logout),
                                        tint = colors.onPrimary
                                    )
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(spacing.large))

                        // Quick Action Row
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            DashboardActionItem(Icons.Default.QrCodeScanner, "Scan QR", onClick = onNavigateToScan)
                            DashboardActionItem(Icons.Default.History, "History", onClick = onViewHistory)
                            DashboardActionItem(Icons.Default.MenuBook, "Courses", onClick = onViewCourses)
                            DashboardActionItem(Icons.Default.CalendarMonth, "Schedule", onClick = onViewCourses)
                        }
                    }
                }

                Column(
                    modifier = Modifier.padding(spacing.medium),
                    verticalArrangement = Arrangement.spacedBy(spacing.medium)
                ) {
                    refreshError?.let { errorMsg ->
                        AttendifyFeedbackBanner(
                            message = errorMsg,
                            isError = true
                        )
                    }

                    // Prominent QR Attendance CTA
                    AttendifyCard(backgroundColor = colors.surface) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable(onClick = onNavigateToScan)
                                .padding(spacing.medium),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Surface(
                                shape = MaterialTheme.shapes.medium,
                                color = colors.primaryContainer,
                                modifier = Modifier.size(48.dp)
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        Icons.Default.QrCodeScanner,
                                        contentDescription = null,
                                        tint = colors.onPrimaryContainer
                                    )
                                }
                            }
                            Spacer(modifier = Modifier.width(spacing.medium))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = stringResource(R.string.mark_attendance_title),
                                    style = typography.titleMedium,
                                    color = colors.onSurface
                                )
                                Text(
                                    text = stringResource(R.string.mark_attendance_subtitle),
                                    style = typography.bodySmall,
                                    color = colors.onSurfaceVariant
                                )
                            }
                            FilledTonalButton(onClick = onNavigateToScan) {
                                Text(stringResource(R.string.scan_action))
                            }
                        }
                    }

                    // Attendance Overview Card
                    AttendifyCard(backgroundColor = colors.primaryContainer) {
                        Column(modifier = Modifier.padding(spacing.large)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = stringResource(R.string.overall_attendance_provisional),
                                    color = colors.onPrimaryContainer,
                                    style = typography.labelLarge,
                                    modifier = Modifier.weight(1f)
                                )
                                IconButton(onClick = viewModel::refreshAll) {
                                    Icon(
                                        Icons.Default.Refresh,
                                        contentDescription = stringResource(R.string.cd_refresh),
                                        tint = colors.onPrimaryContainer
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(spacing.small))

                            when (val state = reportState) {
                                AttendanceReportState.Loading -> {
                                    AttendifyLoadingIndicator(
                                        message = stringResource(R.string.loading_attendance_summary),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(vertical = spacing.small)
                                    )
                                }
                                is AttendanceReportState.Unavailable -> {
                                    AttendifyFeedbackBanner(
                                        message = state.message,
                                        isError = true
                                    )
                                    Spacer(modifier = Modifier.height(spacing.small))
                                    TextButton(onClick = viewModel.reportLoader::refresh) {
                                        Text("Retry")
                                    }
                                }
                                is AttendanceReportState.Ready -> {
                                    val totals = state.report.totals
                                    Text(
                                        text = totals.rateLabel,
                                        style = typography.displaySmall,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = colors.onPrimaryContainer
                                    )
                                    Spacer(modifier = Modifier.height(spacing.small))
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.spacedBy(spacing.small)
                                    ) {
                                        AttendanceStatPill("Present", totals.presentCount, Modifier.weight(1f))
                                        AttendanceStatPill("Absent", totals.absentCount, Modifier.weight(1f))
                                        AttendanceStatPill("Excused", totals.permissionCount, Modifier.weight(1f))
                                        AttendanceStatPill("Sessions", totals.eligibleSessionCount, Modifier.weight(1f))
                                    }

                                    when (val currentWarning = warning) {
                                        is StudentAcademicHelper.AttendanceWarning.LowAttendance -> {
                                            Spacer(modifier = Modifier.height(spacing.medium))
                                            AttendifyFeedbackBanner(
                                                message = String.format(
                                                    Locale.ROOT,
                                                    "Low attendance warning (%.1f%% provisional): %d absence(s) recorded.",
                                                    currentWarning.percentage,
                                                    currentWarning.absentCount
                                                ),
                                                isError = true
                                            )
                                        }
                                        StudentAcademicHelper.AttendanceWarning.IncompleteData -> {
                                            Spacer(modifier = Modifier.height(spacing.medium))
                                            Surface(
                                                shape = MaterialTheme.shapes.small,
                                                color = WarningAmber.copy(alpha = 0.14f),
                                                modifier = Modifier.fillMaxWidth()
                                            ) {
                                                Text(
                                                    text = "Some historical attendance could not be verified. Rate is provisional.",
                                                    style = typography.bodySmall,
                                                    color = colors.onPrimaryContainer,
                                                    modifier = Modifier.padding(spacing.small)
                                                )
                                            }
                                        }
                                        StudentAcademicHelper.AttendanceWarning.NoFinalizedSessions -> {
                                            Spacer(modifier = Modifier.height(spacing.small))
                                            Text(
                                                text = "No verified finalized sessions yet.",
                                                style = typography.bodySmall,
                                                color = colors.onPrimaryContainer.copy(alpha = 0.85f)
                                            )
                                        }
                                        null -> Unit
                                    }
                                }
                            }

                            Spacer(modifier = Modifier.height(spacing.medium))

                            Button(
                                onClick = onViewReports,
                                modifier = Modifier.fillMaxWidth(),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = colors.primary,
                                    contentColor = colors.onPrimary
                                ),
                                shape = MaterialTheme.shapes.medium
                            ) {
                                Text(stringResource(R.string.see_full_attendance_report))
                                Spacer(modifier = Modifier.width(spacing.small))
                                Icon(
                                    Icons.AutoMirrored.Filled.ArrowForward,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                        }
                    }

                    // Today's & Upcoming Classes
                    SectionHeader(
                        title = if (todayClasses.ongoingOrUpcoming.isNotEmpty()) "Today's Upcoming Classes" else "Upcoming Classes",
                        actionLabel = "Weekly",
                        onActionClick = onViewCourses
                    )

                    scheduleSyncError?.let { errorMsg ->
                        AttendifyFeedbackBanner(message = errorMsg, isError = true)
                        TextButton(onClick = viewModel::refreshAll) {
                            Text("Retry schedule sync")
                        }
                    }

                    if (isAcademicLoading && todayClasses.ongoingOrUpcoming.isEmpty() && todayClasses.nextDayClasses.isEmpty()) {
                        AttendifyLoadingIndicator(
                            message = "Loading classes…",
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = spacing.medium)
                        )
                    } else if (todayClasses.ongoingOrUpcoming.isNotEmpty()) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(spacing.medium)
                        ) {
                            todayClasses.ongoingOrUpcoming.forEach { schedule ->
                                ClassInfoCard(
                                    modifier = Modifier.width(220.dp),
                                    title = courseNames[schedule.courseId] ?: schedule.courseId,
                                    subtitle = schedule.sectionId?.let { "Section $it · Year ${schedule.year}" }
                                        ?: "Year ${schedule.year} · Sem ${schedule.semester}",
                                    time = "${schedule.startTime} - ${schedule.endTime}",
                                    badge = "Today"
                                )
                            }
                        }
                        if (todayClasses.completed.isNotEmpty()) {
                            Text(
                                text = pluralStringResource(
                                    R.plurals.completed_classes_today,
                                    todayClasses.completed.size,
                                    todayClasses.completed.size
                                ),
                                style = typography.bodySmall,
                                color = colors.onSurfaceVariant
                            )
                        }
                    } else if (todayClasses.nextDayClasses.isNotEmpty()) {
                        Text(
                            text = "No remaining classes today. Next scheduled: ${todayClasses.nextDayName}",
                            style = typography.bodySmall,
                            color = colors.onSurfaceVariant
                        )
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(spacing.medium)
                        ) {
                            todayClasses.nextDayClasses.forEach { schedule ->
                                ClassInfoCard(
                                    modifier = Modifier.width(220.dp),
                                    title = courseNames[schedule.courseId] ?: schedule.courseId,
                                    subtitle = "Year ${schedule.year} · Sem ${schedule.semester}",
                                    time = "${schedule.startTime} - ${schedule.endTime}",
                                    badge = todayClasses.nextDayName ?: "Upcoming"
                                )
                            }
                        }
                    } else if (scheduleSyncError == null) {
                        AttendifyEmptyState(
                            title = "No classes scheduled",
                            message = "Your upcoming classes will appear here once assigned.",
                            icon = Icons.Outlined.EventAvailable
                        )
                    }

                    // Enrolled Courses Summary
                    SectionHeader(
                        title = "Enrolled Courses (${studentCourses.size})",
                        actionLabel = stringResource(R.string.action_view_all),
                        onActionClick = onViewCourses
                    )

                    if (isAcademicLoading && studentCourses.isEmpty()) {
                        AttendifyLoadingIndicator(
                            message = "Loading courses…",
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = spacing.small)
                        )
                    } else if (studentCourses.isEmpty()) {
                        AttendifyEmptyState(
                            title = "No enrolled courses",
                            message = "Courses for your cohort or enrollment will appear here.",
                            icon = Icons.Outlined.School
                        )
                    } else {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(spacing.medium)
                        ) {
                            studentCourses.forEach { course ->
                                AttendifyCard(
                                    modifier = Modifier
                                        .width(200.dp)
                                        .clickable(onClick = onViewCourses),
                                    backgroundColor = colors.surface
                                ) {
                                    Column(modifier = Modifier.padding(spacing.medium)) {
                                        Text(
                                            text = course.name,
                                            style = typography.titleSmall,
                                            color = colors.onSurface,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Spacer(modifier = Modifier.height(spacing.extraSmall))
                                        Text(
                                            text = "Year ${course.year} · Sem ${course.semester}",
                                            style = typography.bodySmall,
                                            color = colors.onSurfaceVariant
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // Recent Attendance
                    SectionHeader(
                        title = "Recent Attendance",
                        actionLabel = stringResource(R.string.action_view_all),
                        onActionClick = onViewHistory
                    )

                    when (reportState) {
                        AttendanceReportState.Loading -> Unit
                        is AttendanceReportState.Unavailable -> {
                            Text(
                                text = "Recent attendance could not be loaded.",
                                style = typography.bodySmall,
                                color = colors.onSurfaceVariant
                            )
                        }
                        is AttendanceReportState.Ready -> {
                            if (attendanceHistory.isEmpty()) {
                                AttendifyEmptyState(
                                    title = "No attendance records yet",
                                    message = "Scan a session QR code to record your first attendance.",
                                    icon = Icons.Outlined.History
                                )
                            } else {
                                attendanceHistory.take(5).forEach { record ->
                                    val dateStr = SimpleDateFormat("MMM dd, hh:mm a", Locale.getDefault())
                                        .format(Date(record.timestamp))
                                    val courseName = record.courseName ?: "Historical session"
                                    val statusColor = when (record.status) {
                                        AttendanceStatus.Present -> SuccessGreen
                                        AttendanceStatus.Permission -> WarningAmber
                                        AttendanceStatus.Absent -> colors.error
                                    }
                                    AttendanceLogItem(
                                        title = courseName,
                                        status = record.status.name,
                                        time = dateStr,
                                        statusColor = statusColor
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
private fun SectionHeader(
    title: String,
    actionLabel: String,
    onActionClick: () -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = title,
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.onBackground,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.semantics { heading() }
        )
        TextButton(onClick = onActionClick) {
            Text(actionLabel)
        }
    }
}

@Composable
private fun AttendanceStatPill(
    label: String,
    count: Int,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier,
        shape = MaterialTheme.shapes.small,
        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.72f)
    ) {
        Column(
            modifier = Modifier.padding(vertical = 8.dp, horizontal = 4.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = count.toString(),
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
fun DashboardActionItem(icon: ImageVector, label: String, onClick: () -> Unit = {}) {
    val colors = MaterialTheme.colorScheme
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier.clickable(onClick = onClick)
    ) {
        Surface(
            modifier = Modifier.size(56.dp),
            shape = MaterialTheme.shapes.medium,
            color = colors.surface
        ) {
            Box(contentAlignment = Alignment.Center) {
                Icon(
                    imageVector = icon,
                    contentDescription = label,
                    modifier = Modifier.size(26.dp),
                    tint = colors.primary
                )
            }
        }
        Spacer(modifier = Modifier.height(6.dp))
        Text(
            text = label,
            color = colors.onPrimary,
            style = MaterialTheme.typography.labelMedium
        )
    }
}

@Composable
fun ClassInfoCard(
    modifier: Modifier,
    title: String,
    subtitle: String,
    time: String,
    badge: String? = null
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    AttendifyCard(modifier = modifier, backgroundColor = colors.surface) {
        Column(modifier = Modifier.padding(spacing.medium)) {
            if (!badge.isNullOrBlank()) {
                Surface(
                    shape = MaterialTheme.shapes.small,
                    color = colors.primaryContainer
                ) {
                    Text(
                        text = badge,
                        style = MaterialTheme.typography.labelSmall,
                        color = colors.onPrimaryContainer,
                        modifier = Modifier.padding(horizontal = spacing.small, vertical = 2.dp)
                    )
                }
                Spacer(modifier = Modifier.height(spacing.small))
            }
            Text(
                text = title,
                style = MaterialTheme.typography.titleSmall,
                color = colors.onSurface,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Spacer(modifier = Modifier.height(spacing.extraSmall))
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = colors.onSurfaceVariant
            )
            Spacer(modifier = Modifier.height(spacing.small))
            Text(
                text = time,
                style = MaterialTheme.typography.labelMedium,
                color = colors.primary,
                fontWeight = FontWeight.Bold
            )
        }
    }
}

@Composable
fun AttendanceLogItem(title: String, status: String, time: String, statusColor: Color) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    AttendifyCard(backgroundColor = colors.surface) {
        Row(
            modifier = Modifier.padding(spacing.medium),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(statusColor.copy(alpha = 0.12f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = when (status) {
                        "Present" -> Icons.Default.CheckCircle
                        "Permission" -> Icons.Default.Verified
                        else -> Icons.Default.Cancel
                    },
                    contentDescription = status,
                    tint = statusColor,
                    modifier = Modifier.size(22.dp)
                )
            }
            Spacer(modifier = Modifier.width(spacing.medium))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    color = colors.onSurface
                )
                Text(
                    text = time,
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.onSurfaceVariant
                )
            }
            Text(
                text = status,
                color = statusColor,
                style = MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.Bold
            )
        }
    }
}
