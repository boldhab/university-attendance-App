package com.attendance.attendanceapp.domain.model

import java.util.Locale

data class ReportTotals(
    val eligibleSessionCount: Int,
    val presentCount: Int,
    val absentCount: Int,
    val permissionCount: Int,
    val excludedSessionCount: Int,
    val unresolvedSessionCount: Int,
    val percentage: Double?,
    val incomplete: Boolean
) {
    val rateLabel: String get() = percentage?.let { String.format(Locale.ROOT, "%.1f%%", it) } ?: "N/A"
}

data class AttendanceReportRow(
    val courseId: String?,
    val courseName: String?,
    val periodId: String?,
    val periodName: String?,
    val studentUid: String,
    val studentName: String,
    val totals: ReportTotals
)

data class SessionReport(
    val id: String,
    val courseName: String?,
    val startedAt: Long?,
    val lifecycle: String,
    val attendanceCount: Int?,
    val totals: ReportTotals,
    val members: List<ReportMember>
)

data class ReportMember(val name: String, val outcome: String, val recordedStatus: String?)
data class ReportHistory(
    val sessionId: String,
    val studentUid: String,
    val courseName: String?,
    val timestamp: Long,
    val status: AttendanceStatus
)

data class AttendanceReport(
    val totals: ReportTotals,
    val rows: List<AttendanceReportRow>,
    val sessions: List<SessionReport>,
    val history: List<ReportHistory>
)

sealed interface AttendanceReportState {
    data object Loading : AttendanceReportState
    data class Ready(val report: AttendanceReport) : AttendanceReportState
    data class Unavailable(val message: String) : AttendanceReportState
}

data class ReportFilter(val courseId: String? = null, val periodId: String? = null, val sessionId: String? = null)
