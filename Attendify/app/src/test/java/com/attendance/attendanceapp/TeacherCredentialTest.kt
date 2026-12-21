package com.attendance.attendanceapp

import com.attendance.attendanceapp.data.remote.AttendanceBackendRejection
import com.attendance.attendanceapp.domain.model.TimedCredential
import com.attendance.attendanceapp.ui.screens.teacher.TeacherCredential
import com.attendance.attendanceapp.ui.screens.teacher.observeTeacherCredential
import java.io.IOException
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.Assert.*
import org.junit.Test

class TeacherCredentialTest {
    private fun credential(generation: Int, next: Long = 105_000) =
        TimedCredential("fixture", generation, 100_000, 12_000, 145_000, 160_000, next, 0)

    @Test fun keepsSeparateDeadlinesAndSubtractsRequestDelay() {
        val current = credential(1)
        assertEquals(59_000L, current.sessionRemaining(13_000))
        assertEquals(44_000L, current.credentialRemaining(13_000))
        assertEquals(4_000L, current.refreshRemaining(13_000))
        assertFalse(current.isFresh(22_000))
        assertEquals(0L, current.credentialRemaining(57_000))
        assertEquals(15_000L, current.sessionRemaining(57_000))
        assertEquals(0L, current.sessionRemaining(72_000))
        assertEquals(0L, current.credentialRemaining(11_999))
    }

    @Test fun automaticallyRetrievesAgainAndStopsOnExpiry() = runBlocking {
        var calls = 0
        val states = withTimeout(2_000) {
            observeTeacherCredential(Channel(Channel.CONFLATED), { 12_000 }) {
                assertNull(it)
                if (++calls == 1) credential(1, 100_001)
                else throw AttendanceBackendRejection("session_expired")
            }.toList()
        }
        assertTrue(states[0] is TeacherCredential.Loading)
        assertTrue(states[1] is TeacherCredential.Ready)
        assertEquals(TeacherCredential.Ended("Session expired"), states[2])
    }

    @Test fun conflatesManualRefreshAndKeepsCasAfterUncertainFailure() = runBlocking {
        val requests = Channel<Int>(Channel.CONFLATED)
        val called = mutableListOf<Int?>()
        val states = withTimeout(8_000) {
            observeTeacherCredential(requests, { 12_000 }) { expected ->
                called.add(expected)
                when (called.size) {
                    1 -> {
                        requests.trySend(1)
                        requests.trySend(1)
                        credential(1)
                    }
                    2 -> throw IOException("Synthetic failure")
                    3 -> credential(2, 100_001)
                    else -> throw AttendanceBackendRejection("session_closed")
                }
            }.toList()
        }
        assertEquals(listOf(null, 1, 1, null), called)
        assertTrue(states[2] is TeacherCredential.Refreshing)
        assertTrue(states[3] is TeacherCredential.Retry)
        assertEquals(2, (states[4] as TeacherCredential.Ready).credential.generation)
        assertEquals(TeacherCredential.Ended("Session closed"), states[5])
    }

    @Test fun cancellationDiscardsTheInFlightRefresh() = runBlocking {
        val started = CompletableDeferred<Unit>()
        val cancelled = CompletableDeferred<Unit>()
        val task = launch {
            observeTeacherCredential(Channel(Channel.CONFLATED), { 12_000 }) {
                started.complete(Unit)
                try { awaitCancellation() } finally { cancelled.complete(Unit) }
            }.collect { assertEquals(TeacherCredential.Loading, it) }
        }
        started.await()
        task.cancelAndJoin()
        assertTrue(cancelled.isCompleted)
    }
}
