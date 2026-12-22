package com.attendance.attendanceapp.ui.screens.teacher

import android.os.SystemClock
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.core.graphics.set
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.attendance.attendanceapp.domain.model.ProjectorPairing
import com.attendance.attendanceapp.domain.model.SessionStatus
import com.attendance.attendanceapp.ui.screens.common.*
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults
import com.attendance.attendanceapp.ui.theme.SuccessGreen
import com.attendance.attendanceapp.ui.theme.WarningAmber
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale

@Composable
fun QRDisplayScreen(
    viewModel: TeacherViewModel,
    sessionId: String,
    onViewAttendanceList: (() -> Unit)? = null,
    onClose: () -> Unit
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography

    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val refreshes = remember(sessionId) { Channel<Int>(Channel.CONFLATED) }
    var state by remember(sessionId) { mutableStateOf<TeacherCredential>(TeacherCredential.Loading) }
    var sessionDeadline by remember(sessionId) { mutableStateOf<Long?>(null) }
    var pairing by remember(sessionId) { mutableStateOf<ProjectorPairing?>(null) }
    var projectionMessage by remember(sessionId) { mutableStateOf<String?>(null) }
    var projectionBusy by remember(sessionId) { mutableStateOf(false) }
    var projectionJob by remember(sessionId) { mutableStateOf<kotlinx.coroutines.Job?>(null) }
    var showCloseConfirmation by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val action by viewModel.uiState
    val closing = action is TeacherUiState.Loading
    val finished = (action as? TeacherUiState.Finished)?.takeIf { it.sessionId == sessionId }

    LaunchedEffect(viewModel, sessionId, lifecycle, closing, finished) {
        if (closing || finished != null) {
            state = TeacherCredential.Loading
            pairing = null
            projectionJob?.cancel()
            return@LaunchedEffect
        }
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            try {
                viewModel.observeCredential(sessionId, refreshes).collect {
                    if (it is TeacherCredential.Ready) {
                        val now = SystemClock.elapsedRealtime()
                        val deadline = now + it.credential.sessionRemaining(now)
                        sessionDeadline = minOf(sessionDeadline ?: deadline, deadline)
                    }
                    state = it
                }
            } finally {
                state = TeacherCredential.Loading
                sessionDeadline = null
                pairing = null
                projectionJob?.cancel()
                refreshes.tryReceive()
            }
        }
    }

    val credential = (state as? TeacherCredential.Ready)?.credential
    val elapsed by produceState(SystemClock.elapsedRealtime(), sessionDeadline, pairing) {
        do {
            value = SystemClock.elapsedRealtime()
            if (pairing?.let { value >= it.elapsedDeadline } == true) pairing = null
            delay(100)
        } while (sessionDeadline != null || pairing != null)
    }
    val now = maxOf(elapsed, SystemClock.elapsedRealtime())
    val remaining = sessionDeadline?.let { (it - now).coerceAtLeast(0) }
    val credentialRemaining = credential?.credentialRemaining(now) ?: 0
    val active = !closing && finished == null && state !is TeacherCredential.Ended &&
        (remaining == null || remaining > 0)
    val isRefreshing = state is TeacherCredential.Refreshing
    val canShowCode = active && credentialRemaining > 0 && credential?.isFresh(now) == true

    fun changeProjection(create: Boolean) {
        if (projectionBusy) return
        projectionBusy = true
        pairing = null
        projectionMessage = null
        projectionJob = scope.launch {
            try {
                if (create) pairing = viewModel.createProjection(sessionId)
                else {
                    viewModel.revokeProjection(sessionId)
                    projectionMessage = "Projector access revoked."
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                projectionMessage = "Projector access could not be updated. Retry to confirm."
            } finally {
                projectionBusy = false
            }
        }
    }

    val statusTitle = when {
        closing -> "Closing session…"
        finished?.status == SessionStatus.closed -> "Session closed"
        finished?.status == SessionStatus.expired -> "Session expired"
        state is TeacherCredential.Ended -> (state as TeacherCredential.Ended).message
        !active -> "Session expired"
        state is TeacherCredential.Loading -> "Loading session…"
        isRefreshing -> "Refreshing code…"
        state is TeacherCredential.Retry -> (state as TeacherCredential.Retry).message
        !canShowCode -> "Code expired. Checking for a new code…"
        else -> "Session active"
    }

    val statusColor = when {
        finished != null || state is TeacherCredential.Ended || !active -> colors.error
        state is TeacherCredential.Retry -> WarningAmber
        canShowCode -> SuccessGreen
        else -> colors.primary
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background)
            .statusBarsPadding()
    ) {
        AttendifyTopBar(
            title = androidx.compose.ui.res.stringResource(com.attendance.attendanceapp.R.string.attendance_session_title),
            onBackClick = onClose
        )

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(spacing.large),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(spacing.medium)
        ) {
            Surface(
                shape = MaterialTheme.shapes.small,
                color = statusColor.copy(alpha = 0.14f)
            ) {
                Text(
                    text = statusTitle,
                    style = typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = statusColor,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(horizontal = spacing.medium, vertical = spacing.small)
                )
            }

            (action as? TeacherUiState.Error)?.let {
                AttendifyFeedbackBanner(message = it.message, isError = true)
            }

            if (state is TeacherCredential.Loading || isRefreshing) {
                AttendifyLoadingIndicator(
                    message = if (isRefreshing) "Generating fresh QR credential…" else "Syncing authoritative session…",
                    modifier = Modifier.padding(vertical = spacing.large)
                )
            }

            if (canShowCode) {
                val payload = checkNotNull(credential).payload
                AttendifyCard(backgroundColor = colors.surface) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(spacing.large),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(spacing.medium)
                    ) {
                        Surface(
                            color = Color.White,
                            shape = MaterialTheme.shapes.medium
                        ) {
                            rememberQrBitmap(payload, 512)?.let { bitmap ->
                                Image(
                                    bitmap = bitmap,
                                    contentDescription = "Current attendance QR code",
                                    modifier = Modifier
                                        .padding(spacing.small)
                                        .size(212.dp)
                                )
                            }
                        }
                        SelectionContainer {
                            Text(
                                text = payload,
                                style = typography.bodySmall,
                                color = colors.onSurfaceVariant,
                                textAlign = TextAlign.Center
                            )
                        }
                    }
                }
            }

            if (active && remaining != null) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceEvenly
                ) {
                    SessionStatItem(
                        label = "Students joined",
                        value = credential?.attendanceCount?.toString() ?: "N/A",
                        icon = Icons.Default.Groups,
                        color = colors.primary
                    )
                    SessionStatItem(
                        label = "Session left",
                        value = formatRemaining(remaining),
                        icon = Icons.Default.Timer,
                        color = colors.primary
                    )
                    SessionStatItem(
                        label = "Code left",
                        value = if (canShowCode) formatRemaining(credentialRemaining) else "–",
                        icon = Icons.Default.QrCode,
                        color = colors.primary
                    )
                }

                OutlinedButton(
                    enabled = canShowCode && !isRefreshing && !closing,
                    onClick = {
                        credential?.let {
                            if (refreshes.trySend(it.generation).isSuccess) {
                                state = TeacherCredential.Refreshing
                            }
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(modifier = Modifier.width(spacing.small))
                    Text(if (isRefreshing) "Refreshing…" else "Refresh attendance code")
                }

                if (onViewAttendanceList != null) {
                    OutlinedButton(
                        enabled = !closing,
                        onClick = onViewAttendanceList,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Default.People, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(spacing.small))
                        Text("View Attendance List")
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(spacing.small)
                ) {
                    OutlinedButton(
                        enabled = canShowCode && !projectionBusy && !closing,
                        onClick = { changeProjection(true) },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Pair projector")
                    }
                    TextButton(
                        enabled = canShowCode && !projectionBusy && !closing,
                        onClick = { changeProjection(false) },
                        modifier = Modifier.weight(1f)
                    ) {
                        Text("Revoke projector")
                    }
                }

                pairing?.takeIf { now < it.elapsedDeadline }?.let {
                    AttendifyCard(backgroundColor = colors.primaryContainer) {
                        Column(
                            modifier = Modifier.padding(spacing.medium),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Text(
                                text = "Enter this one-time code on the classroom projector:",
                                style = typography.bodySmall,
                                color = colors.onPrimaryContainer
                            )
                            Spacer(modifier = Modifier.height(spacing.extraSmall))
                            SelectionContainer {
                                Text(
                                    text = it.code,
                                    style = typography.labelLarge,
                                    fontWeight = FontWeight.Bold,
                                    color = colors.onPrimaryContainer
                                )
                            }
                        }
                    }
                }

                projectionMessage?.let {
                    AttendifyFeedbackBanner(message = it, isError = it.contains("could not", ignoreCase = true))
                }
            }

            if (!active && onViewAttendanceList != null) {
                OutlinedButton(
                    onClick = onViewAttendanceList,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text("View Session Attendance Summary")
                }
            }

            AttendifyButton(
                text = if (active) "End Session" else "Back",
                isLoading = closing,
                enabled = !closing,
                containerColor = if (active) colors.error else colors.primary,
                onClick = {
                    if (active) showCloseConfirmation = true
                    else onClose()
                }
            )
        }
    }

    if (showCloseConfirmation) {
        AlertDialog(
            onDismissRequest = { showCloseConfirmation = false },
            title = { Text("Close Attendance Session?") },
            text = {
                Text("Students will no longer be able to scan or submit codes for this session. Recorded attendance will be preserved.")
            },
            confirmButton = {
                Button(
                    colors = ButtonDefaults.buttonColors(containerColor = colors.error),
                    onClick = {
                        showCloseConfirmation = false
                        viewModel.stopSession(sessionId)
                    }
                ) {
                    Text("End Session")
                }
            },
            dismissButton = {
                TextButton(onClick = { showCloseConfirmation = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}

private fun formatRemaining(millis: Long): String {
    val seconds = (millis + 999) / 1000
    return String.format(Locale.ROOT, "%02d:%02d", seconds / 60, seconds % 60)
}

@Composable
fun SessionStatItem(label: String, value: String, icon: ImageVector, color: Color) {
    val typography = MaterialTheme.typography
    val colors = MaterialTheme.colorScheme
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
            modifier = Modifier
                .size(48.dp)
                .clip(CircleShape)
                .background(color.copy(alpha = 0.12f)),
            contentAlignment = Alignment.Center
        ) {
            Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(24.dp))
        }
        Spacer(modifier = Modifier.height(8.dp))
        Text(text = value, style = typography.titleLarge, fontWeight = FontWeight.Bold, color = colors.onBackground)
        Text(text = label, style = typography.labelSmall, color = colors.onSurfaceVariant)
    }
}

@Composable
fun rememberQrBitmap(content: String, sizePx: Int): androidx.compose.ui.graphics.ImageBitmap? {
    return remember(content, sizePx) {
        if (content.isEmpty()) return@remember null
        try {
            val bitMatrix = com.google.zxing.qrcode.QRCodeWriter().encode(
                content,
                com.google.zxing.BarcodeFormat.QR_CODE,
                sizePx,
                sizePx
            )
            val width = bitMatrix.width
            val height = bitMatrix.height
            val bitmap = androidx.core.graphics.createBitmap(width, height)
            for (x in 0 until width) {
                for (y in 0 until height) {
                    bitmap[x, y] = if (bitMatrix.get(x, y)) android.graphics.Color.BLACK else android.graphics.Color.WHITE
                }
            }
            bitmap.asImageBitmap()
        } catch (e: Exception) {
            null
        }
    }
}
