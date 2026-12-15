package com.attendance.attendanceapp

import com.attendance.attendanceapp.data.remote.attendanceFailure
import com.attendance.attendanceapp.domain.model.AttendanceCode
import com.attendance.attendanceapp.domain.model.AttendanceMethod
import com.attendance.attendanceapp.domain.model.AttendanceResult
import com.attendance.attendanceapp.domain.model.AttendanceReceipt
import com.attendance.attendanceapp.domain.model.AttendanceSubmission
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AttendanceSubmissionTest {
    private val receipt = AttendanceReceipt("id", "session_123", "student", "course", 123L)
    private val code = "ATTENDIFY2.session_123.12.${"A".repeat(32)}"

    @Test fun parsesOnlyVersionedCodesAndNeverSendsMalformedInput() = runBlocking {
        val submission = AttendanceSubmission { _, _ -> error("Malformed input was sent") }
        assertEquals("session_123", AttendanceCode.parse(code)?.sessionId)
        assertEquals(12, AttendanceCode.parse(" $code ")?.generation)
        assertEquals("v2.12.${"A".repeat(32)}", AttendanceCode.parse(code)?.credential)
        assertNull(AttendanceCode.parse(code.replace("ATTENDIFY2", "ATTENDIFY9")))
        assertNull(AttendanceCode.parse(code.replace(".12.", ".01.")))
        assertNull(AttendanceCode.parse(code.replace(".12.", ".2147483648.")))
        val legacy = AttendanceCode.parse(AttendanceCode.display("session_123", "A".repeat(32)))
        assertEquals("A".repeat(32), legacy?.credential)
        assertNull(legacy?.generation)
        assertNull(AttendanceCode.parse("123456"))
        assertNull(AttendanceCode.parse("$code/trailing"))
        submission.scan()
        submission.submit("123456", AttendanceMethod.QR)
        assertEquals(AttendanceResult.InvalidRequest, submission.state.value)
    }

    @Test fun suppressesRepeatedCallbacksAndConfirmsOnlyAfterReceipt() = runBlocking {
        val started = CompletableDeferred<Unit>()
        val release = CompletableDeferred<Unit>()
        var calls = 0
        val submission = AttendanceSubmission { _, method ->
            assertEquals(AttendanceMethod.QR, method)
            calls++
            started.complete(Unit)
            release.await()
            AttendanceResult.Confirmed(receipt)
        }
        submission.scan()
        val processing = launch { submission.submit(code, AttendanceMethod.QR) }
        started.await()
        submission.submit(code, AttendanceMethod.QR)
        assertEquals(AttendanceResult.Submitting, submission.state.value)
        release.complete(Unit)
        processing.join()
        submission.submit(code, AttendanceMethod.QR)
        assertEquals(1, calls)
        assertEquals(AttendanceResult.Confirmed(receipt), submission.state.value)
    }

    @Test fun lostConfirmationCanRetryAndShowAnExistingReceipt() = runBlocking {
        val answers = ArrayDeque(listOf(AttendanceResult.ConfirmationUnavailable, AttendanceResult.AlreadyRecorded(receipt)))
        val submission = AttendanceSubmission { original, method ->
            assertEquals(AttendanceMethod.MANUAL, method)
            assertEquals(AttendanceCode.parse(code)?.credential, original.credential)
            answers.removeFirst()
        }
        submission.submit(code, AttendanceMethod.MANUAL)
        assertEquals(AttendanceResult.ConfirmationUnavailable, submission.state.value)
        submission.retry()
        assertEquals(AttendanceResult.AlreadyRecorded(receipt), submission.state.value)
    }

    @Test fun cancellationIsPropagatedAndRestoresReadyState() = runBlocking {
        val started = CompletableDeferred<Unit>()
        val release = CompletableDeferred<AttendanceResult>()
        val submission = AttendanceSubmission { _, _ ->
            started.complete(Unit)
            release.await()
        }
        val processing = launch { submission.submit(code, AttendanceMethod.QR) }
        started.await()
        processing.cancelAndJoin()
        assertTrue(processing.isCancelled)
        assertEquals(AttendanceResult.Ready, submission.state.value)
    }

    @Test fun permanentRejectionIsNeverRetried() = runBlocking {
        var calls = 0
        val rejection = AttendanceResult.Rejected("This session expired.")
        val submission = AttendanceSubmission { _, _ -> calls++; rejection }
        submission.submit(code, AttendanceMethod.QR)
        submission.retry()
        assertEquals(rejection, submission.state.value)
        assertEquals(1, calls)
    }

    @Test fun connectionFailureRequiresExplicitRetryUsingSameSessionAndMethod() = runBlocking {
        var calls = 0
        val submission = AttendanceSubmission { attempt, method ->
            assertEquals("session_123", attempt.sessionId)
            assertEquals(AttendanceMethod.QR, method)
            if (++calls == 1) AttendanceResult.NetworkFailure else AttendanceResult.AlreadyRecorded(receipt)
        }
        submission.submit(code, AttendanceMethod.QR)
        assertEquals(AttendanceResult.NetworkFailure, submission.state.value)
        assertEquals(1, calls)
        submission.retry()
        assertEquals(AttendanceResult.AlreadyRecorded(receipt), submission.state.value)
    }

    @Test fun backendRejectionsNeverMapToConfirmations() {
        for (code in listOf("account_pending", "invalid_attendance_credential",
            "session_closed", "session_expired", "enrollment_required", "session_capacity_reached",
            "attendance_credential_expired", "attendance_credential_rotated")) {
            assertTrue(attendanceFailure(code) is AttendanceResult.Rejected)
        }
        assertTrue(attendanceFailure("invalid_authentication") is AttendanceResult.Authorization)
        assertEquals(AttendanceResult.BackendUnavailable, attendanceFailure("service_unavailable"))
        assertEquals(AttendanceResult.ConfirmationUnavailable, attendanceFailure("attendance_retry_required"))
    }
}
