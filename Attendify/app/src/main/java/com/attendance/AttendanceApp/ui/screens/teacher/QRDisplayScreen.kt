package com.attendance.attendanceapp.ui.screens.teacher

import android.os.SystemClock
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.attendance.attendanceapp.ui.screens.common.AttendifyTopBar
import com.attendance.attendanceapp.domain.model.SessionStatus
import com.attendance.attendanceapp.domain.model.ProjectorPairing
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.Locale
import androidx.compose.ui.graphics.asImageBitmap

@Composable
fun QRDisplayScreen(
    viewModel: TeacherViewModel,
    sessionId: String,
    onClose: () -> Unit
) {
    val schoolColor = Color(0xFF006064)
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val refreshes = remember(sessionId) { Channel<Int>(Channel.CONFLATED) }
    var state by remember(sessionId) { mutableStateOf<TeacherCredential>(TeacherCredential.Loading) }
    var sessionDeadline by remember(sessionId) { mutableStateOf<Long?>(null) }
    var pairing by remember(sessionId) { mutableStateOf<ProjectorPairing?>(null) }
    var projectionMessage by remember(sessionId) { mutableStateOf<String?>(null) }
    var projectionBusy by remember(sessionId) { mutableStateOf(false) }
    var projectionJob by remember(sessionId) { mutableStateOf<kotlinx.coroutines.Job?>(null) }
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

    Column(
        modifier = Modifier.fillMaxSize().background(Color(0xFFF8F9FA)).statusBarsPadding()
    ) {
        AttendifyTopBar(title = "Attendance Session", onBackClick = onClose)
        Column(
            modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(24.dp)
        ) {
            Text(
                text = when {
                    closing -> "Closing session…"
                    finished?.status == SessionStatus.closed -> "Session closed"
                    finished?.status == SessionStatus.expired -> "Session expired"
                    state is TeacherCredential.Ended -> (state as TeacherCredential.Ended).message
                    !active -> "Session expired"
                    state is TeacherCredential.Loading -> "Loading session…"
                    state is TeacherCredential.Refreshing -> "Refreshing code…"
                    state is TeacherCredential.Retry -> (state as TeacherCredential.Retry).message
                    !canShowCode -> "Code expired. Checking for a new code…"
                    else -> "Session active"
                },
                fontSize = 24.sp,
                fontWeight = FontWeight.Bold
            )

            (action as? TeacherUiState.Error)?.let { Text(it.message, color = MaterialTheme.colorScheme.error) }

            if (canShowCode) {
                val payload = checkNotNull(credential).payload
                rememberQrBitmap(payload, 512)?.let { bitmap ->
                    Image(bitmap, contentDescription = "Current attendance QR code", modifier = Modifier.size(212.dp))
                }
                androidx.compose.foundation.text.selection.SelectionContainer {
                    Text(payload, fontSize = 14.sp, fontWeight = FontWeight.Medium)
                }
            }
            if (active && remaining != null) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                    SessionStatItem("Students joined", credential?.attendanceCount?.toString() ?: "N/A", Icons.Default.Groups, schoolColor)
                    SessionStatItem("Session left", formatRemaining(remaining), Icons.Default.Timer, schoolColor)
                    SessionStatItem("Code left", if (canShowCode) formatRemaining(credentialRemaining) else "–",
                        Icons.Default.QrCode, schoolColor)
                }
                OutlinedButton(enabled = canShowCode, onClick = {
                    credential?.let {
                        if (refreshes.trySend(it.generation).isSuccess) state = TeacherCredential.Refreshing
                    }
                }) {
                    Text("Refresh attendance code")
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(enabled = canShowCode && !projectionBusy, onClick = { changeProjection(true) }) { Text("Pair projector") }
                    TextButton(enabled = canShowCode && !projectionBusy, onClick = { changeProjection(false) }) { Text("Revoke projector") }
                }
                pairing?.takeIf { now < it.elapsedDeadline }?.let {
                    Text("Enter this one-time code on the classroom projector.")
                    androidx.compose.foundation.text.selection.SelectionContainer { Text(it.code) }
                }
                projectionMessage?.let { Text(it) }
            }

            Button(
                enabled = !closing,
                onClick = {
                    if (active) viewModel.stopSession(sessionId)
                    else onClose()
                },
                modifier = Modifier.fillMaxWidth().height(56.dp),
                shape = RoundedCornerShape(16.dp)
            ) {
                Text(if (active) "End Session" else "Back")
            }
        }
    }
}

private fun formatRemaining(millis: Long): String {
    val seconds = (millis + 999) / 1000
    return String.format(Locale.ROOT, "%02d:%02d", seconds / 60, seconds % 60)
}

@Composable
fun SessionStatItem(label: String, value: String, icon: ImageVector, color: Color) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
            modifier = Modifier
                .size(48.dp)
                .clip(CircleShape)
                .background(color.copy(alpha = 0.1f)),
            contentAlignment = Alignment.Center
        ) {
            Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(24.dp))
        }
        Spacer(modifier = Modifier.height(8.dp))
        Text(text = value, fontSize = 20.sp, fontWeight = FontWeight.Bold, color = Color.Black)
        Text(text = label, fontSize = 12.sp, color = Color.Gray)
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
            val bitmap = android.graphics.Bitmap.createBitmap(width, height, android.graphics.Bitmap.Config.ARGB_8888)
            for (x in 0 until width) {
                for (y in 0 until height) {
                    bitmap.setPixel(
                        x,
                        y,
                        if (bitMatrix.get(x, y)) android.graphics.Color.BLACK else android.graphics.Color.WHITE
                    )
                }
            }
            bitmap.asImageBitmap()
        } catch (e: Exception) {
            null
        }
    }
}

