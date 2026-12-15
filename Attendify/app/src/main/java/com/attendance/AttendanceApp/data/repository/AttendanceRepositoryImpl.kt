package com.attendance.attendanceapp.data.repository

import com.attendance.attendanceapp.BuildConfig
import com.attendance.attendanceapp.data.local.db.FirebaseManager
import com.attendance.attendanceapp.data.mapper.toDomain
import com.attendance.attendanceapp.data.remote.AttendanceBackendRejection
import com.attendance.attendanceapp.data.remote.attendanceFailure
import com.attendance.attendanceapp.data.remote.attendanceReport
import com.attendance.attendanceapp.domain.model.AttendanceReportState
import com.attendance.attendanceapp.domain.model.ReportFilter
import com.attendance.attendanceapp.data.remote.callDemoBackend
import com.attendance.attendanceapp.domain.model.AttendanceCode
import com.attendance.attendanceapp.domain.model.AttendanceMethod
import com.attendance.attendanceapp.domain.model.AttendanceResult
import com.attendance.attendanceapp.domain.model.AttendanceReceipt
import kotlinx.coroutines.CancellationException
import java.net.ConnectException
import java.net.NoRouteToHostException
import java.net.UnknownHostException
import com.google.firebase.firestore.DocumentSnapshot
import com.attendance.attendanceapp.data.remote.dto.AttendanceDto
import com.attendance.attendanceapp.domain.model.Attendance
import com.attendance.attendanceapp.domain.model.Session
import com.attendance.attendanceapp.domain.model.SessionStatus
import com.attendance.attendanceapp.domain.model.TimedSession
import com.attendance.attendanceapp.domain.model.ProjectorPairing
import com.attendance.attendanceapp.domain.model.TimedCredential
import android.os.SystemClock
import org.json.JSONObject
import com.attendance.attendanceapp.domain.repository.AttendanceRepository
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.tasks.await
import com.google.firebase.firestore.Source

class AttendanceRepositoryImpl : AttendanceRepository {

    override suspend fun readReport(filter: ReportFilter): AttendanceReportState {
        val caller = FirebaseManager.currentUser
            ?: return AttendanceReportState.Unavailable("Sign in to view attendance.")
        return try {
            val result = callDemoBackend("readAttendanceReport", caller, JSONObject()
                .put("courseId", filter.courseId ?: JSONObject.NULL)
                .put("periodId", filter.periodId ?: JSONObject.NULL)
                .put("sessionId", filter.sessionId ?: JSONObject.NULL))
            if (FirebaseManager.currentUser?.uid != caller.uid) {
                AttendanceReportState.Unavailable("Your account changed. Reopen the report.")
            } else AttendanceReportState.Ready(result.attendanceReport())
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: AttendanceBackendRejection) {
            val message = when (error.code) {
                "authentication_required", "invalid_authentication" -> "Sign in again to view attendance."
                "permission_denied", "profile_required", "report_scope_denied" -> "You cannot access this attendance report."
                "report_scope_too_large" -> "Choose a narrower course or period to load this report."
                "invalid_input" -> "Check the report filters."
                else -> "The attendance report is unavailable. Try again."
            }
            AttendanceReportState.Unavailable(message)
        } catch (_: com.google.firebase.FirebaseNetworkException) {
            AttendanceReportState.Unavailable("Could not reach the attendance service. Check your connection.")
        } catch (_: java.io.IOException) {
            AttendanceReportState.Unavailable("Could not reach the attendance service. Check your connection.")
        } catch (_: Exception) {
            android.util.Log.w("AttendanceRepo", "Attendance report could not be loaded")
            AttendanceReportState.Unavailable("The attendance report is unavailable. Try again.")
        }
    }

    override suspend fun startSession(
        scheduleId: String,
        requestId: String,
        durationMinutes: Int,
        maxStudents: Int
    ): TimedSession = sessionCommand(
        "startAttendanceSession",
        JSONObject().put("scheduleId", scheduleId).put("requestId", requestId)
            .put("durationMinutes", durationMinutes).put("maxStudents", maxStudents)
    ).single()

    override suspend fun closeSession(sessionId: String): TimedSession =
        sessionCommand("closeAttendanceSession", JSONObject().put("sessionId", sessionId)).single()

    override suspend fun getSessionState(sessionId: String?): List<TimedSession> =
        sessionCommand("attendanceSessionState", JSONObject().put("sessionId", sessionId ?: JSONObject.NULL))

    private suspend fun sessionCommand(operation: String, input: JSONObject): List<TimedSession> {
        val caller = checkNotNull(FirebaseManager.currentUser) { "Sign in as a teacher." }
        val elapsed = SystemClock.elapsedRealtime()
        val result = callDemoBackend(operation, caller, input)
        check(FirebaseManager.currentUser?.uid == caller.uid) { "Your account changed. Sign in again." }
        val serverTime = result.getLong("serverTime")
        val sessions = result.optJSONArray("sessions")
        val snapshots = if (sessions == null) listOf(result.getJSONObject("session"))
        else List(sessions.length(), sessions::getJSONObject)
        return snapshots.map { snapshot ->
            check(snapshot.getString("teacherUid") == caller.uid) { "The session is unavailable." }
            val status = SessionStatus.valueOf(snapshot.getString("status"))
            val startedAt = snapshot.getLong("startedAt")
            val expiresAt = snapshot.getLong("expiresAt")
            check(startedAt > 0 && expiresAt > startedAt) { "The session is unavailable." }
            val session = Session(
                id = snapshot.getString("sessionId"),
                scheduleId = snapshot.getString("scheduleId"),
                qrCode = "",
                date = startedAt,
                isActive = status == SessionStatus.active,
                durationMinutes = snapshot.getInt("durationMinutes"),
                maxStudents = snapshot.getInt("maxStudents"),
                teacherUid = caller.uid,
                expiresAt = expiresAt,
                status = status,
                courseId = snapshot.getString("courseId"),
                attendanceCount = if (snapshot.isNull("attendanceCount")) null else snapshot.getInt("attendanceCount")
            )
            TimedSession(session, serverTime, elapsed)
        }
    }

    override suspend fun getDisplayCredential(sessionId: String, expectedGeneration: Int?): TimedCredential {
        val elapsed = SystemClock.elapsedRealtime()
        val result = displayCommand("attendanceDisplayCredential", JSONObject()
            .put("sessionId", sessionId).put("expectedGeneration", expectedGeneration ?: JSONObject.NULL))
        val payload = result.getString("qrPayload")
        val generation = result.getInt("generation")
        val code = AttendanceCode.parse(payload)
        check(result.getString("sessionId") == sessionId && code?.sessionId == sessionId && code.generation == generation)
        return TimedCredential(payload, generation, result.getLong("serverTime"), elapsed,
            result.getLong("credentialExpiresAt"), result.getLong("sessionExpiresAt"),
            result.getLong("nextRefreshAt"),
            if (result.isNull("attendanceCount")) null else result.getInt("attendanceCount"))
    }

    override suspend fun createProjection(sessionId: String): ProjectorPairing {
        val elapsed = SystemClock.elapsedRealtime()
        val response = displayCommand("createAttendanceProjection", JSONObject().put("sessionId", sessionId))
        val code = response.getString("pairingCode")
        val lifetime = response.getLong("pairExpiresAt") - response.getLong("serverTime")
        check(code.matches(Regex("ATTENDIFY-PROJECT1\\.${Regex.escape(sessionId)}\\.[A-Za-z0-9_-]{32}")))
        check(lifetime in 1..120_000 && elapsed + lifetime > SystemClock.elapsedRealtime())
        return ProjectorPairing(code, elapsed + lifetime)
    }

    override suspend fun revokeProjection(sessionId: String) {
        check(displayCommand("revokeAttendanceProjection", JSONObject().put("sessionId", sessionId)).getBoolean("revoked"))
    }

    private suspend fun displayCommand(operation: String, body: JSONObject): JSONObject {
        val caller = checkNotNull(FirebaseManager.currentUser) { "Sign in as a teacher." }
        val response = callDemoBackend(operation, caller, body)
        check(FirebaseManager.currentUser?.uid == caller.uid) { "Your account changed. Sign in again." }
        return response
    }

    override fun getAttendanceByStudent(studentUid: String): Flow<List<Attendance>> = flow {
        check(studentUid.isNotBlank() && FirebaseManager.currentUser?.uid == studentUid) { "Sign in to view your attendance." }
        val snapshot = FirebaseManager.attendanceCollection.whereEqualTo("studentUid", studentUid)
            .get(Source.SERVER).await()
        check(FirebaseManager.currentUser?.uid == studentUid) { "Your account changed. Reopen attendance." }
        emit(snapshot.documents.mapNotNull(::attendanceFromDocument))
    }

    private fun attendanceFromDocument(doc: DocumentSnapshot): Attendance? {
        val dto = doc.toObject(AttendanceDto::class.java) ?: return null
        if (dto.id.isNotBlank() && dto.id != doc.id) return null
        return dto.copy(id = doc.id).toDomain()
    }

    override suspend fun submitAttendance(code: AttendanceCode, method: AttendanceMethod): AttendanceResult {
        if (BuildConfig.EMULATOR_HOST.isEmpty()) return AttendanceResult.ConfirmationUnavailable
        val caller = FirebaseManager.currentUser ?: return attendanceFailure("authentication_required")
        return try {
            val response = callDemoBackend(
                "recordStudentAttendance", caller,
                JSONObject().put("sessionId", code.sessionId).put("credential", code.credential).put("method", method.wireValue)
            )
            if (FirebaseManager.currentUser?.uid != caller.uid) return attendanceFailure("authentication_required")
            val receipt = response.getJSONObject("record")
            if (receipt.getString("studentUid") != caller.uid || receipt.getString("sessionId") != code.sessionId ||
                !receipt.getString("id").matches(Regex("[0-9a-f]{64}")) ||
                receipt.getString("status") != "Present" || receipt.getLong("timestamp") <= 0) {
                return AttendanceResult.ConfirmationUnavailable
            }
            val confirmed = AttendanceReceipt(receipt.getString("id"), code.sessionId, caller.uid,
                receipt.getString("courseId"), receipt.getLong("timestamp"))
            // Reporting refresh follows the committed receipt. Room is outside this decision.
            when (response.getString("result")) {
                "recorded" -> AttendanceResult.Confirmed(confirmed)
                "already_recorded" -> AttendanceResult.AlreadyRecorded(confirmed)
                else -> AttendanceResult.ConfirmationUnavailable
            }
        } catch (error: CancellationException) {
            throw error
        } catch (error: AttendanceBackendRejection) {
            if (FirebaseManager.currentUser?.uid != caller.uid) attendanceFailure("authentication_required")
            else attendanceFailure(error.code)
        } catch (_: com.google.firebase.FirebaseNetworkException) {
            AttendanceResult.NetworkFailure
        } catch (_: com.google.firebase.auth.FirebaseAuthInvalidUserException) {
            attendanceFailure("invalid_authentication")
        } catch (_: ConnectException) {
            AttendanceResult.NetworkFailure
        } catch (_: UnknownHostException) {
            AttendanceResult.NetworkFailure
        } catch (_: NoRouteToHostException) {
            AttendanceResult.NetworkFailure
        } catch (_: Exception) {
            AttendanceResult.ConfirmationUnavailable
        }
    }
}
