package com.attendance.attendanceapp.domain.model

class TimedCredential(
    val payload: String,
    val generation: Int,
    private val serverTime: Long,
    private val requestElapsed: Long,
    private val credentialExpiresAt: Long,
    private val sessionExpiresAt: Long,
    private val nextRefreshAt: Long,
    val attendanceCount: Int?
) {
    init {
        require(generation > 0 && serverTime > 0 && requestElapsed >= 0)
        require(credentialExpiresAt - serverTime in 1..45_000 && credentialExpiresAt <= sessionExpiresAt)
        require(nextRefreshAt in (serverTime + 1)..credentialExpiresAt && nextRefreshAt - serverTime <= 5_000)
    }

    private fun remaining(deadline: Long, elapsed: Long): Long =
        if (elapsed < requestElapsed) 0 else (deadline - serverTime - (elapsed - requestElapsed)).coerceAtLeast(0)

    fun credentialRemaining(elapsed: Long) = remaining(credentialExpiresAt, elapsed)

    fun isFresh(elapsed: Long) = remaining(serverTime + 10_000, elapsed) > 0

    fun sessionRemaining(elapsed: Long) = remaining(sessionExpiresAt, elapsed)

    fun refreshRemaining(elapsed: Long) = remaining(nextRefreshAt, elapsed)
}

class ProjectorPairing(val code: String, val elapsedDeadline: Long)
