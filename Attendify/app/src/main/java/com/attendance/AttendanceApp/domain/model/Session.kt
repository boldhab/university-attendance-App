package com.attendance.attendanceapp.domain.model

data class Session(
    val id: String,
    val scheduleId: String,
    val qrCode: String,
    val date: Long,
    val isActive: Boolean = true,
    val durationMinutes: Int = 15,
    val maxStudents: Int = 0, // 0 means no limit
    val teacherUid: String? = null,
    val expiresAt: Long? = null,
    val status: SessionStatus? = null,
    val courseId: String? = null,
    val attendanceCount: Int? = null
)

enum class SessionStatus { active, closed, expired }

data class TimedSession(
    val session: Session,
    val serverTime: Long,
    val elapsedTimeAtRequest: Long
) {
    fun remainingMillis(elapsedTime: Long): Long {
        if (session.status != SessionStatus.active) return 0
        return ((session.expiresAt ?: return 0) - serverTime -
            (elapsedTime - elapsedTimeAtRequest).coerceAtLeast(0)).coerceAtLeast(0)
    }
}
