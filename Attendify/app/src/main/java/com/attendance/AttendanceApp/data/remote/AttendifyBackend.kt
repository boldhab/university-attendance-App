package com.attendance.attendanceapp.data.remote

import com.attendance.attendanceapp.BuildConfig
import com.google.firebase.auth.FirebaseUser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

internal class AttendanceBackendRejection(val code: String?) : RuntimeException()

private val typedOperations = setOf("recordStudentAttendance", "readAttendanceReport",
    "attendanceDisplayCredential", "createAttendanceProjection", "revokeAttendanceProjection")

internal suspend fun callDemoBackend(
    operation: String,
    caller: FirebaseUser? = null,
    body: JSONObject? = null
): JSONObject {
    val host = BuildConfig.EMULATOR_HOST
    check(host.isNotEmpty()) { "Demo backend unavailable in this build" }
    val token = caller?.let { checkNotNull(it.getIdToken(false).await().token) }
    return withContext(Dispatchers.IO) {
        val endpoint = URL("http://$host:5001/demo-attendify/us-central1/$operation")
        val connection = endpoint.openConnection() as HttpURLConnection
        try {
            connection.requestMethod = if (body == null) "GET" else "POST"
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 5_000
            connection.readTimeout = 15_000
            if (token != null) connection.setRequestProperty("Authorization", "Bearer $token")
            if (body != null) {
                connection.setRequestProperty("Content-Type", "application/json")
                connection.doOutput = true
                connection.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
            val status = connection.responseCode
            if (operation in typedOperations && status != 200) {
                throw AttendanceBackendRejection(connection.backendError())
            }
            when (status) {
                200 -> JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
                400 -> when (connection.backendError()) {
                    "invalid_duration" -> error("Choose a duration from 1 to 120 minutes.")
                    "invalid_capacity" -> error("Choose a capacity from 0 to 200 students.")
                    else -> error("Check the submitted information.")
                }
                401, 403 -> when (connection.backendError()) {
                    "teaching_assignment_required" -> error("An active teaching assignment is required for this schedule.")
                    else -> error("Your account cannot perform this operation.")
                }
                404 -> error("The requested resource is unavailable.")
                409 -> when (connection.backendError()) {
                    "session_already_active" -> error("This schedule already has an active session.")
                    "session_request_conflict" -> error("This session request has already been used with different settings.")
                    "session_unavailable", "invalid_schedule_relationship", "invalid_schedule_time", "academic_period_unavailable" ->
                        error("The session or its schedule is unavailable.")
                    "academic_relationship_unavailable" -> error("The academic relationship is unavailable.")
                    "account_status_conflict", "student_not_approvable" ->
                        error("The account status has changed. Refresh and try again.")
                    else -> error("The account or student identifier is already in use.")
                }
                else -> error("The local backend is temporarily unavailable.")
            }
        } finally {
            connection.disconnect()
        }
    }
}

private fun HttpURLConnection.backendError(): String? =
    errorStream?.bufferedReader()?.use { runCatching { JSONObject(it.readText()).optString("error") }.getOrNull() }
