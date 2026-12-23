package com.attendance.attendanceapp.data.repository

import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

enum class CorrectionRequestStatus {
    PENDING,
    APPROVED,
    REJECTED
}

data class AttendanceCorrectionRequestItem(
    val requestId: String,
    val studentUid: String,
    val sessionId: String,
    val recordId: String,
    val courseId: String?,
    val periodId: String?,
    val teacherUid: String?,
    val originalStatus: String,
    val requestedStatus: String,
    val studentReason: String,
    val status: CorrectionRequestStatus,
    val reviewerUid: String?,
    val reviewerRole: String?,
    val reviewReason: String?
)

interface CorrectionRepository {
    suspend fun submitCorrectionRequest(
        sessionId: String,
        requestedStatus: String,
        studentReason: String
    ): Result<String>

    suspend fun reviewCorrectionRequest(
        requestId: String,
        decision: String,
        reviewReason: String
    ): Result<String>

    suspend fun listCorrectionRequests(statusFilter: String? = null): Result<List<AttendanceCorrectionRequestItem>>
}

class CorrectionRepositoryImpl(
    private val auth: FirebaseAuth = FirebaseAuth.getInstance(),
    private val baseUrl: String = com.attendance.attendanceapp.BuildConfig.FUNCTIONS_BASE_URL
) : CorrectionRepository {

    override suspend fun submitCorrectionRequest(
        sessionId: String,
        requestedStatus: String,
        studentReason: String
    ): Result<String> = postJson(
        endpoint = "requestAttendanceCorrection",
        payload = JSONObject().apply {
            put("sessionId", sessionId)
            put("requestedStatus", requestedStatus)
            put("studentReason", studentReason)
        }
    ).map { it.optString("requestId", "") }

    override suspend fun reviewCorrectionRequest(
        requestId: String,
        decision: String,
        reviewReason: String
    ): Result<String> = postJson(
        endpoint = "reviewAttendanceCorrection",
        payload = JSONObject().apply {
            put("requestId", requestId)
            put("decision", decision)
            put("reviewReason", reviewReason)
        }
    ).map { it.optString("status", decision) }

    override suspend fun listCorrectionRequests(
        statusFilter: String?
    ): Result<List<AttendanceCorrectionRequestItem>> = postJson(
        endpoint = "listAttendanceCorrections",
        payload = JSONObject().apply {
            if (statusFilter != null) put("status", statusFilter)
        }
    ).map { json ->
        val arr = json.optJSONArray("requests") ?: JSONArray()
        buildList {
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val status = runCatching {
                    CorrectionRequestStatus.valueOf(obj.optString("status", "PENDING"))
                }.getOrDefault(CorrectionRequestStatus.PENDING)
                add(
                    AttendanceCorrectionRequestItem(
                        requestId = obj.optString("requestId"),
                        studentUid = obj.optString("studentUid"),
                        sessionId = obj.optString("sessionId"),
                        recordId = obj.optString("recordId"),
                        courseId = obj.optString("courseId").takeIf { it.isNotBlank() },
                        periodId = obj.optString("periodId").takeIf { it.isNotBlank() },
                        teacherUid = obj.optString("teacherUid").takeIf { it.isNotBlank() },
                        originalStatus = obj.optString("originalStatus"),
                        requestedStatus = obj.optString("requestedStatus"),
                        studentReason = obj.optString("studentReason"),
                        status = status,
                        reviewerUid = obj.optString("reviewerUid").takeIf { it.isNotBlank() },
                        reviewerRole = obj.optString("reviewerRole").takeIf { it.isNotBlank() },
                        reviewReason = obj.optString("reviewReason").takeIf { it.isNotBlank() }
                    )
                )
            }
        }
    }

    private suspend fun postJson(endpoint: String, payload: JSONObject): Result<JSONObject> =
        withContext(Dispatchers.IO) {
            runCatching {
                val user = auth.currentUser ?: error("Authentication required.")
                val token = user.getIdToken(false).await().token ?: error("Missing auth token.")
                val conn = (URL("$baseUrl/$endpoint").openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"
                    setRequestProperty("Content-Type", "application/json")
                    setRequestProperty("Authorization", "Bearer $token")
                    doOutput = true
                    connectTimeout = 10_000
                    readTimeout = 10_000
                }
                conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
                val code = conn.responseCode
                val body = (if (code in 200..299) conn.inputStream else conn.errorStream)
                    ?.bufferedReader()?.readText().orEmpty()
                val json = if (body.isNotBlank()) JSONObject(body) else JSONObject()
                if (code !in 200..299) {
                    error(json.optString("error", "Request failed ($code)"))
                }
                json
            }
        }
}
