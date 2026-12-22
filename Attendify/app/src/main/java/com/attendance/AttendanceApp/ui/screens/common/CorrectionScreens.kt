package com.attendance.attendanceapp.ui.screens.common

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.HourglassEmpty
import androidx.compose.material.icons.outlined.Cancel
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import com.attendance.attendanceapp.data.repository.AttendanceCorrectionRequestItem
import com.attendance.attendanceapp.data.repository.CorrectionRequestStatus
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults

@Composable
fun CorrectionRequestsScreen(
    title: String,
    viewModel: CorrectionViewModel,
    isTeacherReviewer: Boolean,
    onNavigateBack: () -> Unit
) {
    val uiState by viewModel.uiState.collectAsState()
    val actionState by viewModel.actionState.collectAsState()
    val filter by viewModel.statusFilter.collectAsState()
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme

    var reviewingItem by remember { mutableStateOf<AttendanceCorrectionRequestItem?>(null) }
    var reviewDecision by remember { mutableStateOf("APPROVE") }
    var reviewReason by remember { mutableStateOf("") }

    LaunchedEffect(Unit) { viewModel.refresh() }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding()
    ) {
        AttendifyTopBar(title = title, onBackClick = onNavigateBack)

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = spacing.medium, vertical = spacing.small),
            horizontalArrangement = Arrangement.spacedBy(spacing.small)
        ) {
            listOf(null to "All", CorrectionRequestStatus.PENDING to "Pending", CorrectionRequestStatus.APPROVED to "Approved", CorrectionRequestStatus.REJECTED to "Rejected").forEach { (status, label) ->
                FilterChip(
                    selected = filter == status,
                    onClick = { viewModel.setStatusFilter(status) },
                    label = { Text(label) }
                )
            }
        }

        when (val action = actionState) {
            is CorrectionActionState.Success -> {
                AttendifyFeedbackBanner(
                    message = action.message,
                    isError = false,
                    modifier = Modifier.padding(horizontal = spacing.medium)
                )
            }
            is CorrectionActionState.Error -> {
                AttendifyFeedbackBanner(
                    message = action.message,
                    isError = true,
                    modifier = Modifier.padding(horizontal = spacing.medium)
                )
            }
            else -> Unit
        }

        when (val state = uiState) {
            CorrectionListUiState.Loading -> {
                AttendifyLoadingIndicator(
                    message = "Loading correction requests…",
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(spacing.large)
                )
            }
            is CorrectionListUiState.Error -> {
                AttendifyErrorState(
                    message = state.message,
                    modifier = Modifier.padding(spacing.medium),
                    onRetry = viewModel::refresh
                )
            }
            is CorrectionListUiState.Ready -> {
                if (state.requests.isEmpty()) {
                    AttendifyEmptyState(
                        title = "No correction requests",
                        message = "Submitted attendance correction requests will appear here.",
                        icon = Icons.Outlined.HourglassEmpty,
                        modifier = Modifier.padding(spacing.large)
                    )
                } else {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(spacing.medium),
                        verticalArrangement = Arrangement.spacedBy(spacing.medium)
                    ) {
                        items(state.requests, key = { it.requestId }) { item ->
                            val statusIcon = when (item.status) {
                                CorrectionRequestStatus.PENDING -> Icons.Outlined.HourglassEmpty
                                CorrectionRequestStatus.APPROVED -> Icons.Outlined.CheckCircle
                                CorrectionRequestStatus.REJECTED -> Icons.Outlined.Cancel
                            }
                            AttendifyCard(
                                modifier = Modifier.semantics {
                                    stateDescription = "Status: ${item.status.name}"
                                },
                                backgroundColor = colors.surface
                            ) {
                                Column(
                                    modifier = Modifier.padding(spacing.medium),
                                    verticalArrangement = Arrangement.spacedBy(spacing.extraSmall)
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(spacing.small)
                                    ) {
                                        Icon(statusIcon, contentDescription = item.status.name, tint = colors.primary)
                                        Text(
                                            text = "${item.originalStatus} → ${item.requestedStatus} (${item.status.name})",
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                    Text(
                                        text = "Session: ${item.sessionId}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.onSurfaceVariant
                                    )
                                    Text(
                                        text = "Reason: ${item.studentReason}",
                                        style = MaterialTheme.typography.bodyMedium
                                    )
                                    item.reviewReason?.let { r ->
                                        Text(
                                            text = "Review note: $r",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = colors.onSurfaceVariant
                                        )
                                    }
                                    if (isTeacherReviewer && item.status == CorrectionRequestStatus.PENDING) {
                                        Spacer(modifier = Modifier.height(spacing.small))
                                        Row(horizontalArrangement = Arrangement.spacedBy(spacing.small)) {
                                            Button(onClick = {
                                                reviewingItem = item
                                                reviewDecision = "APPROVE"
                                                reviewReason = ""
                                            }) {
                                                Text("Approve")
                                            }
                                            OutlinedButton(onClick = {
                                                reviewingItem = item
                                                reviewDecision = "REJECT"
                                                reviewReason = ""
                                            }) {
                                                Text("Reject")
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
    }

    reviewingItem?.let { item ->
        AlertDialog(
            onDismissRequest = { reviewingItem = null },
            title = { Text("${reviewDecision.lowercase().replaceFirstChar { it.uppercase() }} Correction") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(spacing.small)) {
                    Text("${item.originalStatus} → ${item.requestedStatus}")
                    OutlinedTextField(
                        value = reviewReason,
                        onValueChange = { reviewReason = it },
                        label = { Text("Review reason (min 5 chars)") },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    enabled = reviewReason.trim().length >= 5,
                    onClick = {
                        viewModel.reviewRequest(item.requestId, reviewDecision, reviewReason)
                        reviewingItem = null
                    }
                ) {
                    Text("Confirm")
                }
            },
            dismissButton = {
                TextButton(onClick = { reviewingItem = null }) {
                    Text("Cancel")
                }
            }
        )
    }
}
