package com.attendance.attendanceapp.ui.screens.common

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DoneAll
import androidx.compose.material.icons.outlined.NotificationsOff
import androidx.compose.material3.*
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.R
import com.attendance.attendanceapp.domain.model.Notification
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NotificationScreen(
    viewModel: NotificationViewModel,
    onNavigateBack: () -> Unit
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    val uiState by viewModel.uiState.collectAsState()
    val notifications by viewModel.notifications.collectAsState()
    val readError by viewModel.error.collectAsState()
    val isRefreshing by viewModel.isRefreshing.collectAsState()

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background)
            .statusBarsPadding()
    ) {
        AttendifyTopBar(
            title = stringResource(R.string.notifications_title),
            onBackClick = onNavigateBack,
            actions = {
                if (notifications.any { !it.isRead }) {
                    IconButton(onClick = { viewModel.markAllAsRead() }) {
                        Icon(
                            imageVector = Icons.Default.DoneAll,
                            contentDescription = stringResource(R.string.notifications_mark_all_read),
                            tint = colors.primary
                        )
                    }
                }
            }
        )

        readError?.let { message ->
            Box(modifier = Modifier.padding(horizontal = spacing.medium, vertical = spacing.small)) {
                AttendifyFeedbackBanner(message = message, isError = true)
            }
        }

        PullToRefreshBox(
            isRefreshing = isRefreshing,
            onRefresh = viewModel::refresh,
            modifier = Modifier.fillMaxSize()
        ) {
            when (val state = uiState) {
                NotificationUiState.Loading -> {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        AttendifyLoadingIndicator(message = stringResource(R.string.notifications_loading))
                    }
                }
                is NotificationUiState.Error -> {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(spacing.medium),
                        contentAlignment = Alignment.Center
                    ) {
                        AttendifyErrorState(
                            message = state.message,
                            onRetry = viewModel::refresh
                        )
                    }
                }
                is NotificationUiState.Ready -> {
                    if (state.notifications.isEmpty()) {
                        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            AttendifyEmptyState(
                                title = stringResource(R.string.notifications_empty_title),
                                message = stringResource(R.string.notifications_empty_message),
                                icon = Icons.Outlined.NotificationsOff
                            )
                        }
                    } else {
                        LazyColumn(
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(spacing.medium),
                            verticalArrangement = Arrangement.spacedBy(spacing.small)
                        ) {
                            items(state.notifications, key = { it.id }) { notification ->
                                NotificationItem(
                                    notification = notification,
                                    onMarkAsRead = { viewModel.markAsRead(notification.id) }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun NotificationItem(
    notification: Notification,
    onMarkAsRead: () -> Unit
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography
    val sdf = SimpleDateFormat("MMM dd, HH:mm", Locale.getDefault())
    val stateLabel = stringResource(
        if (notification.isRead) R.string.notifications_state_read
        else R.string.notifications_state_unread
    )

    AttendifyCard(
        modifier = Modifier
            .semantics(mergeDescendants = true) { stateDescription = stateLabel }
            .then(
                if (!notification.isRead) {
                    Modifier.clickable(role = Role.Button, onClick = onMarkAsRead)
                } else {
                    Modifier
                }
            ),
        backgroundColor = if (notification.isRead) colors.surface else colors.primaryContainer.copy(alpha = 0.45f)
    ) {
        Row(
            modifier = Modifier.padding(spacing.medium),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (!notification.isRead) {
                Box(
                    modifier = Modifier
                        .padding(end = spacing.small)
                        .size(8.dp)
                        .clip(CircleShape)
                        .background(colors.primary)
                )
            } else {
                Spacer(modifier = Modifier.width(spacing.medium))
            }

            Column(modifier = Modifier.weight(1f)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = notification.title,
                        style = typography.titleSmall,
                        fontWeight = if (notification.isRead) FontWeight.Medium else FontWeight.Bold,
                        color = colors.onSurface,
                        modifier = Modifier.weight(1f)
                    )
                    Spacer(modifier = Modifier.width(spacing.small))
                    Text(
                        text = sdf.format(Date(notification.createdAt)),
                        style = typography.labelSmall,
                        color = colors.onSurfaceVariant
                    )
                }

                Spacer(modifier = Modifier.height(spacing.extraSmall))

                Text(
                    text = notification.message,
                    style = typography.bodyMedium,
                    color = if (notification.isRead) colors.onSurfaceVariant else colors.onSurface,
                    maxLines = 4,
                    overflow = TextOverflow.Ellipsis
                )
            }

            if (!notification.isRead) {
                IconButton(onClick = onMarkAsRead) {
                    Icon(
                        imageVector = Icons.Default.CheckCircle,
                        contentDescription = stringResource(R.string.notifications_mark_read),
                        tint = colors.primary,
                        modifier = Modifier.size(22.dp)
                    )
                }
            }
        }
    }
}
