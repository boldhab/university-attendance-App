package com.attendance.attendanceapp.ui.screens.teacher

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.CornerSize
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.*
import androidx.compose.material.icons.outlined.EventAvailable
import androidx.compose.material.icons.outlined.QrCode2
import androidx.compose.material.icons.outlined.School
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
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
import com.attendance.attendanceapp.ui.screens.common.*
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults
import com.attendance.attendanceapp.ui.theme.SuccessGreen
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TeacherDashboard(
    viewModel: TeacherViewModel,
    notificationViewModel: NotificationViewModel,
    onStartSession: () -> Unit,
    onViewLiveSession: (String) -> Unit,
    onNavigateToNotifications: () -> Unit,
    onViewReports: () -> Unit,
    onNavigateToSchedules: () -> Unit,
    onNavigateToProfile: () -> Unit,
    onLogout: () -> Unit
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography

    val currentUser by viewModel.currentUser.collectAsState()
    val todayClassSummary by viewModel.todayClassSummary.collectAsState()
    val assignedCourses by viewModel.assignedCourses.collectAsState()
    val liveSessions by viewModel.liveSessions.collectAsState()
    val reportState by viewModel.attendanceReport.collectAsState()
    val scheduleSyncError by viewModel.scheduleSyncError.collectAsState()
    val isAcademicLoading by viewModel.isAcademicLoading.collectAsState()
    val isRefreshing by viewModel.isRefreshing.collectAsState()
    val refreshError by viewModel.refreshError.collectAsState()

    val teacherName = currentUser?.name?.takeIf { it.isNotBlank() } ?: "Teacher"

    Scaffold(
        containerColor = colors.background,
        bottomBar = {
            AttendifyBottomNav(
                selectedRoute = "home",
                onRouteSelected = { route ->
                    when (route) {
                        "attendance" -> onStartSession()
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
                // Header
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = MaterialTheme.shapes.extraLarge.copy(
                        topStart = CornerSize(0.dp),
                        topEnd = CornerSize(0.dp)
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
                                    text = teacherName,
                                    color = colors.onPrimary,
                                    style = typography.headlineSmall,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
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
                                            text = pluralStringResource(
                                                R.plurals.assigned_courses_count,
                                                assignedCourses.size,
                                                assignedCourses.size
                                            ),
                                            color = colors.onPrimary,
                                            style = typography.labelSmall
                                        )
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

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            TeacherActionItem(Icons.Default.AddCircle, "New Session", onClick = onStartSession)
                            TeacherActionItem(Icons.Default.Schedule, "Schedules", onClick = onNavigateToSchedules)
                            TeacherActionItem(Icons.Default.Assessment, "Reports", onClick = onViewReports)
                            TeacherActionItem(Icons.Default.Person, "Profile", onClick = onNavigateToProfile)
                        }
                    }
                }

                Column(
                    modifier = Modifier.padding(spacing.medium),
                    verticalArrangement = Arrangement.spacedBy(spacing.medium)
                ) {
                    refreshError?.let { errorMsg ->
                        AttendifyFeedbackBanner(message = errorMsg, isError = true)
                    }

                    // Active Attendance Sessions
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Active Sessions",
                            style = typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = colors.onBackground
                        )
                        TextButton(onClick = viewModel::refreshSessions) {
                            Text("Refresh")
                        }
                    }

                    when (val live = liveSessions) {
                        TeacherSessions.Loading -> {
                            AttendifyLoadingIndicator(
                                message = "Checking active sessions…",
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = spacing.small)
                            )
                        }
                        is TeacherSessions.Failed -> {
                            AttendifyFeedbackBanner(message = live.message, isError = true)
                            TextButton(onClick = viewModel::refreshSessions) {
                                Text("Retry")
                            }
                        }
                        is TeacherSessions.Loaded -> {
                            if (live.sessions.isEmpty()) {
                                AttendifyCard(backgroundColor = colors.surface) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(spacing.medium),
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Icon(
                                            Icons.Outlined.QrCode2,
                                            contentDescription = null,
                                            tint = colors.primary,
                                            modifier = Modifier.size(32.dp)
                                        )
                                        Spacer(modifier = Modifier.width(spacing.medium))
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = "No active attendance session",
                                                style = typography.titleSmall,
                                                color = colors.onSurface
                                            )
                                            Text(
                                                text = "Start a session to display a rotating QR code.",
                                                style = typography.bodySmall,
                                                color = colors.onSurfaceVariant
                                            )
                                        }
                                        FilledTonalButton(onClick = onStartSession) {
                                            Text("Start")
                                        }
                                    }
                                }
                            } else {
                                live.sessions.forEach { timed ->
                                    val activeSession = timed.session
                                    val courseName by viewModel.getCourseNameByScheduleIdFlow(activeSession.scheduleId)
                                        .collectAsState(initial = "Loading Course…")
                                    AttendifyCard(backgroundColor = colors.primaryContainer) {
                                        Column(modifier = Modifier.padding(spacing.large)) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Row(verticalAlignment = Alignment.CenterVertically) {
                                                    Box(
                                                        modifier = Modifier
                                                            .size(8.dp)
                                                            .clip(CircleShape)
                                                            .background(SuccessGreen)
                                                    )
                                                    Spacer(modifier = Modifier.width(spacing.small))
                                                    Text(
                                                        text = "Ongoing Session · ${activeSession.status?.name?.replaceFirstChar { it.uppercase() } ?: "Active"}",
                                                        color = colors.onPrimaryContainer,
                                                        style = typography.labelLarge,
                                                        fontWeight = FontWeight.Bold
                                                    )
                                                }
                                                Surface(
                                                    shape = MaterialTheme.shapes.small,
                                                    color = colors.surface.copy(alpha = 0.8f)
                                                ) {
                                                    Text(
                                                        text = "${activeSession.attendanceCount ?: 0} joined",
                                                        style = typography.labelSmall,
                                                        color = colors.onSurface,
                                                        modifier = Modifier.padding(
                                                            horizontal = spacing.small,
                                                            vertical = 2.dp
                                                        )
                                                    )
                                                }
                                            }
                                            Spacer(modifier = Modifier.height(spacing.small))
                                            Text(
                                                text = courseName,
                                                style = typography.titleLarge,
                                                fontWeight = FontWeight.Bold,
                                                color = colors.onPrimaryContainer
                                            )
                                            Text(
                                                text = "Started: ${SimpleDateFormat("MMM dd, yyyy · hh:mm a", Locale.getDefault()).format(Date(activeSession.date))}",
                                                style = typography.bodySmall,
                                                color = colors.onPrimaryContainer.copy(alpha = 0.8f)
                                            )
                                            Spacer(modifier = Modifier.height(spacing.medium))
                                            AttendifyButton(
                                                text = "Open QR & Monitor",
                                                onClick = { onViewLiveSession(activeSession.id) }
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Attendance Overview Card
                    AttendifyCard(backgroundColor = colors.surface) {
                        Column(modifier = Modifier.padding(spacing.medium)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Attendance Overview · provisional",
                                    style = typography.titleSmall,
                                    color = colors.onSurface
                                )
                                TextButton(onClick = onViewReports) {
                                    Text("Full Reports")
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Icon(
                                        Icons.AutoMirrored.Filled.ArrowForward,
                                        contentDescription = null,
                                        modifier = Modifier.size(14.dp)
                                    )
                                }
                            }
                            when (val state = reportState) {
                                AttendanceReportState.Loading -> {
                                    AttendifyLoadingIndicator(
                                        message = stringResource(R.string.loading_attendance_summary),
                                        modifier = Modifier.fillMaxWidth().padding(vertical = spacing.small)
                                    )
                                }
                                is AttendanceReportState.Unavailable -> {
                                    AttendifyFeedbackBanner(message = state.message, isError = true)
                                    TextButton(onClick = viewModel.reportLoader::refresh) { Text(stringResource(R.string.action_retry)) }
                                }
                                is AttendanceReportState.Ready -> {
                                    val totals = state.report.totals
                                    Text(
                                        text = totals.rateLabel,
                                        style = typography.headlineMedium,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = colors.primary
                                    )
                                    Text(
                                        text = "${totals.eligibleSessionCount} finalized · ${totals.presentCount} present · ${totals.absentCount} absent · ${totals.permissionCount} excused",
                                        style = typography.bodySmall,
                                        color = colors.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }

                    // Assigned Courses
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Assigned Courses (${assignedCourses.size})",
                            style = typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = colors.onBackground
                        )
                        TextButton(onClick = onNavigateToSchedules) {
                            Text(stringResource(R.string.action_view_all))
                        }
                    }

                    if (isAcademicLoading && assignedCourses.isEmpty()) {
                        AttendifyLoadingIndicator(
                            message = "Loading assigned courses…",
                            modifier = Modifier.fillMaxWidth().padding(vertical = spacing.small)
                        )
                    } else if (assignedCourses.isEmpty()) {
                        AttendifyEmptyState(
                            title = "No assigned courses",
                            message = "Courses assigned to your teaching schedule will appear here.",
                            icon = Icons.Outlined.School
                        )
                    } else {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(spacing.medium)
                        ) {
                            assignedCourses.forEach { course ->
                                AttendifyCard(
                                    modifier = Modifier
                                        .width(200.dp)
                                        .clickable(onClick = onNavigateToSchedules),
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

                    // Today's & Upcoming Classes
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = if (todayClassSummary.ongoingOrUpcoming.isNotEmpty()) "Today's Classes" else "Upcoming Classes",
                            style = typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = colors.onBackground
                        )
                        TextButton(onClick = onNavigateToSchedules) {
                            Text("Weekly")
                        }
                    }

                    scheduleSyncError?.let { errorMsg ->
                        AttendifyFeedbackBanner(message = errorMsg, isError = true)
                        TextButton(onClick = viewModel::refreshAll) { Text(stringResource(R.string.action_retry)) }
                    }

                    if (isAcademicLoading && todayClassSummary.ongoingOrUpcoming.isEmpty() && todayClassSummary.nextDayClasses.isEmpty()) {
                        AttendifyLoadingIndicator(
                            message = "Loading schedule…",
                            modifier = Modifier.fillMaxWidth().padding(vertical = spacing.small)
                        )
                    } else if (todayClassSummary.ongoingOrUpcoming.isNotEmpty()) {
                        todayClassSummary.ongoingOrUpcoming.forEach { detailed ->
                            ScheduleItem(
                                title = detailed.courseName,
                                time = "${detailed.schedule.startTime} - ${detailed.schedule.endTime}",
                                room = "Year ${detailed.schedule.year} · ${detailed.deptName}",
                                onClick = onStartSession
                            )
                        }
                        if (todayClassSummary.completed.isNotEmpty()) {
                            Text(
                                text = pluralStringResource(
                                    R.plurals.completed_classes_today,
                                    todayClassSummary.completed.size,
                                    todayClassSummary.completed.size
                                ),
                                style = typography.bodySmall,
                                color = colors.onSurfaceVariant
                            )
                        }
                    } else if (todayClassSummary.nextDayClasses.isNotEmpty()) {
                        Text(
                            text = "No remaining classes today. Next scheduled: ${todayClassSummary.nextDayName}",
                            style = typography.bodySmall,
                            color = colors.onSurfaceVariant
                        )
                        todayClassSummary.nextDayClasses.forEach { detailed ->
                            ScheduleItem(
                                title = detailed.courseName,
                                time = "${detailed.schedule.dayOfWeek} · ${detailed.schedule.startTime} - ${detailed.schedule.endTime}",
                                room = "Year ${detailed.schedule.year} · ${detailed.deptName}",
                                onClick = onNavigateToSchedules
                            )
                        }
                    } else if (scheduleSyncError == null) {
                        AttendifyEmptyState(
                            title = "No classes scheduled",
                            message = "Your teaching timetable will appear here once assigned.",
                            icon = Icons.Outlined.EventAvailable
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun TeacherActionItem(icon: ImageVector, label: String, onClick: () -> Unit = {}) {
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
fun ScheduleItem(
    title: String,
    time: String,
    room: String,
    highlighted: Boolean = false,
    onClick: () -> Unit = {}
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    AttendifyCard(
        modifier = Modifier.clickable(onClick = onClick),
        backgroundColor = if (highlighted) colors.primaryContainer.copy(alpha = 0.35f) else colors.surface
    ) {
        Row(
            modifier = Modifier.padding(spacing.medium),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(MaterialTheme.shapes.medium)
                    .background(colors.primaryContainer),
                contentAlignment = Alignment.Center
            ) {
                Icon(Icons.Default.Event, contentDescription = null, tint = colors.onPrimaryContainer)
            }
            Spacer(modifier = Modifier.width(spacing.medium))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = colors.onSurface
                )
                Text(
                    text = "$time · $room",
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.onSurfaceVariant
                )
            }
            Icon(Icons.Default.ChevronRight, contentDescription = null, tint = colors.onSurfaceVariant)
        }
    }
}
