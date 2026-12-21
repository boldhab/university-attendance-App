package com.attendance.attendanceapp.domain.model

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

enum class AttendanceMethod(val wireValue: String) { QR("qr"), MANUAL("manual") }

class AttendanceCode private constructor(val sessionId: String, val credential: String, val generation: Int?) {
    companion object {
        private const val session = "([A-Za-z0-9][A-Za-z0-9_-]{0,127})"
        private const val secret = "([A-Za-z0-9_-]{32})"
        private val rotating = Regex("ATTENDIFY2\\.$session\\.([1-9][0-9]{0,9})\\.$secret")
        private val legacy = Regex("ATTENDIFY1\\.$session\\.$secret")

        fun parse(raw: String): AttendanceCode? {
            val value = raw.trim()
            rotating.matchEntire(value)?.let {
                val (id, number, token) = it.destructured
                val generation = number.toIntOrNull() ?: return null
                return AttendanceCode(id, "v2.$generation.$token", generation)
            }
            val (id, token) = legacy.matchEntire(value)?.destructured ?: return null
            return AttendanceCode(id, token, null)
        }

        fun display(sessionId: String, credential: String): String = "ATTENDIFY1.$sessionId.$credential"
    }
}

data class AttendanceReceipt(
    val id: String, val sessionId: String, val studentUid: String, val courseId: String, val timestamp: Long
)

sealed interface AttendanceResult {
    data object Ready : AttendanceResult
    data object Scanning : AttendanceResult
    data object Submitting : AttendanceResult
    data class Confirmed(val receipt: AttendanceReceipt) : AttendanceResult
    data class AlreadyRecorded(val receipt: AttendanceReceipt) : AttendanceResult
    data class Authorization(val message: String) : AttendanceResult
    data object InvalidRequest : AttendanceResult
    data object BackendUnavailable : AttendanceResult
    data class Rejected(val message: String) : AttendanceResult
    data object NetworkFailure : AttendanceResult
    data object ConfirmationUnavailable : AttendanceResult
}

class AttendanceSubmission(
    private val send: suspend (AttendanceCode, AttendanceMethod) -> AttendanceResult
) {
    private val mutableState = MutableStateFlow<AttendanceResult>(AttendanceResult.Ready)
    val state = mutableState.asStateFlow()
    private var pending: Pair<AttendanceCode, AttendanceMethod>? = null
    private var epoch = 0L

    fun scan() {
        mutableState.compareAndSet(AttendanceResult.Ready, AttendanceResult.Scanning)
    }

    fun reset() {
        val current = mutableState.value
        if (current != AttendanceResult.Submitting && mutableState.compareAndSet(current, AttendanceResult.Ready)) {
            pending = null
        }
    }

    fun resetForAccountChange() {
        epoch++
        pending = null
        mutableState.value = AttendanceResult.Ready
    }

    suspend fun submit(raw: String, method: AttendanceMethod) {
        val current = mutableState.value
        if (current != AttendanceResult.Ready && current != AttendanceResult.Scanning) return
        if (!mutableState.compareAndSet(current, AttendanceResult.Submitting)) return
        val code = AttendanceCode.parse(raw)
        if (code == null) {
            mutableState.value = AttendanceResult.InvalidRequest
            return
        }
        sendAttempt(code, method)
    }

    suspend fun retry() {
        val current = mutableState.value
        val (code, method) = pending ?: return
        if (current.isRetryable() && mutableState.compareAndSet(current, AttendanceResult.Submitting)) {
            sendAttempt(code, method)
        }
    }

    private suspend fun sendAttempt(code: AttendanceCode, method: AttendanceMethod) {
        val attemptEpoch = epoch
        try {
            val result = send(code, method)
            if (attemptEpoch != epoch) return
            pending = if (result.isRetryable()) code to method else null
            mutableState.value = result
        } catch (cancelled: CancellationException) {
            if (attemptEpoch == epoch) {
                pending = null
                mutableState.value = AttendanceResult.Ready
            }
            throw cancelled
        }
    }
}

fun AttendanceResult.isRetryable(): Boolean = this == AttendanceResult.ConfirmationUnavailable ||
    this == AttendanceResult.NetworkFailure || this == AttendanceResult.BackendUnavailable
