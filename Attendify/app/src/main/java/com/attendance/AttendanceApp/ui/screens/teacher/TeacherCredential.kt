package com.attendance.attendanceapp.ui.screens.teacher

import com.attendance.attendanceapp.data.remote.AttendanceBackendRejection
import com.attendance.attendanceapp.domain.model.TimedCredential
import com.google.firebase.FirebaseNetworkException
import java.io.IOException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.channels.ReceiveChannel
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.withTimeoutOrNull

sealed interface TeacherCredential {
    data object Loading : TeacherCredential
    data object Refreshing : TeacherCredential
    data class Ready(val credential: TimedCredential) : TeacherCredential
    data class Retry(val message: String) : TeacherCredential
    data class Ended(val message: String) : TeacherCredential
}

internal fun observeTeacherCredential(
    refreshes: ReceiveChannel<Int>,
    elapsed: () -> Long,
    request: suspend (expectedGeneration: Int?) -> TimedCredential
) = flow {
    var expectedGeneration: Int? = null
    emit(TeacherCredential.Loading)
    while (true) {
        val result = try {
            TeacherCredential.Ready(request(expectedGeneration))
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: AttendanceBackendRejection) {
            when (error.code) {
                "session_closed" -> TeacherCredential.Ended("Session closed")
                "session_expired" -> TeacherCredential.Ended("Session expired")
                "service_unavailable", null -> TeacherCredential.Retry("Attendance service unavailable. Reconnecting…")
                else -> TeacherCredential.Ended("Attendance credentials unavailable. Verify session access.")
            }
        } catch (_: IOException) {
            TeacherCredential.Retry("Connection lost. Reconnecting…")
        } catch (_: FirebaseNetworkException) {
            TeacherCredential.Retry("Connection lost. Reconnecting…")
        } catch (_: Exception) {
            TeacherCredential.Ended("Attendance credentials unavailable.")
        }
        emit(result)
        if (result is TeacherCredential.Ended) return@flow
        if (result is TeacherCredential.Ready) expectedGeneration = null
        val wait = (result as? TeacherCredential.Ready)?.credential
            ?.refreshRemaining(elapsed())?.coerceAtLeast(150) ?: 5_000
        val requested = withTimeoutOrNull(wait) { refreshes.receive() }
        if (requested != null) {
            expectedGeneration = requested
            emit(TeacherCredential.Refreshing)
        }
    }
}
