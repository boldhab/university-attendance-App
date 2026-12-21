package com.attendance.attendanceapp.data.remote

import com.attendance.attendanceapp.domain.model.*
import org.json.JSONObject

internal fun JSONObject.attendanceReport(): AttendanceReport = AttendanceReport(
    getJSONObject("totals").reportTotals(),
    reportRows("rows") {
        AttendanceReportRow(optionalString("courseId"), optionalString("courseName"), optionalString("academicPeriodId"),
            optionalString("periodName"), getString("studentUid"), getString("name"), getJSONObject("totals").reportTotals())
    },
    reportRows("sessions") {
        SessionReport(getString("id"), optionalString("courseName"), if (isNull("startedAt")) null else getLong("startedAt"),
            getString("lifecycle"), if (isNull("attendanceCount")) null else getInt("attendanceCount"),
            getJSONObject("totals").reportTotals(), reportRows("members") { ReportMember(getString("name"), getString("outcome"), optionalString("recordedStatus")) })
    },
    reportRows("history") {
        ReportHistory(getString("sessionId"), getString("studentUid"), optionalString("courseName"),
            getLong("timestamp"), AttendanceStatus.valueOf(getString("status")))
    }
)

internal fun decodeReportTotals(
    policy: String, eligible: Int, present: Int, absent: Int, permission: Int,
    excluded: Int, unresolved: Int, percentage: Double?, defined: Boolean, incomplete: Boolean
): ReportTotals {
    require(policy == "attendance-v1-provisional" && listOf(eligible, present, absent, permission, excluded, unresolved).all { it >= 0 })
    require(eligible.toLong() == present.toLong() + absent + permission)
    require(defined == (percentage != null) && defined == (present > 0 || absent > 0) &&
        (percentage == null || percentage in 0.0..100.0))
    return ReportTotals(eligible, present, absent, permission, excluded, unresolved, percentage, incomplete)
}

private fun JSONObject.reportTotals() = decodeReportTotals(
    getString("policyVersion"), getInt("eligibleSessionCount"), getInt("presentCount"), getInt("absentCount"),
    getInt("permissionCount"), getInt("excludedSessionCount"), getInt("unresolvedSessionCount"),
    if (isNull("attendancePercentage")) null else getDouble("attendancePercentage"),
    getBoolean("percentageDefined"), getBoolean("incomplete")
)

private fun JSONObject.optionalString(name: String): String? = if (isNull(name)) null else getString(name)
private fun <T> JSONObject.reportRows(name: String, parse: JSONObject.() -> T): List<T> {
    val array = getJSONArray(name)
    return List(array.length()) { array.getJSONObject(it).parse() }
}
