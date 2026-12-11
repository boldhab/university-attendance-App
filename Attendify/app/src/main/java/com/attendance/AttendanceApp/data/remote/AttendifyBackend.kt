package com.attendance.attendanceapp.data.remote

import com.attendance.attendanceapp.BuildConfig
import com.google.firebase.auth.FirebaseUser
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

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
            when (connection.responseCode) {
                200 -> JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
                400 -> error("Check the submitted information.")
                401, 403 -> error("Your account cannot perform this operation.")
                409 -> error("The account or student identifier is already in use.")
                else -> error("The local backend is temporarily unavailable.")
            }
        } finally {
            connection.disconnect()
        }
    }
}
