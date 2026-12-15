package com.attendance.attendanceapp.data.remote

import com.attendance.attendanceapp.domain.model.AttendanceResult

internal fun attendanceFailure(code: String?): AttendanceResult = when (code) {
    "authentication_required", "invalid_authentication", "profile_required" ->
        AttendanceResult.Authorization("Sign in with your active student account.")
    "permission_denied", "student_role_required" -> AttendanceResult.Authorization("Only students can submit attendance.")
    "account_pending" -> AttendanceResult.Rejected("Your account is awaiting approval.")
    "account_inactive", "student_inactive" -> AttendanceResult.Rejected("Your student account is unavailable.")
    "service_unavailable" -> AttendanceResult.BackendUnavailable
    "invalid_input", "invalid_attendance_credential_format" -> AttendanceResult.InvalidRequest
    "invalid_attendance_credential" -> AttendanceResult.Rejected("The attendance code is invalid.")
    "attendance_credential_expired" -> AttendanceResult.Rejected("Attendance code expired. Scan the current code.")
    "attendance_credential_rotated" -> AttendanceResult.Rejected("Attendance code changed. Scan the current code.")
    "session_not_found", "session_unavailable" -> AttendanceResult.Rejected("This session is unavailable.")
    "session_closed" -> AttendanceResult.Rejected("The teacher closed this session.")
    "session_expired" -> AttendanceResult.Rejected("This session expired.")
    "enrollment_required", "enrollment_inactive" -> AttendanceResult.Rejected("An active course enrollment is required.")
    "academic_period_unavailable" -> AttendanceResult.Rejected("The academic period is unavailable.")
    "enrollment_section_mismatch" -> AttendanceResult.Rejected("Your section does not match this session.")
    "session_capacity_reached" -> AttendanceResult.Rejected("This session has reached capacity.")
    "legacy_session_unverified", "session_academic_scope_unavailable", "attendance_reconciliation_required" ->
        AttendanceResult.Rejected("Ask your teacher to verify this session before you submit attendance.")
    else -> AttendanceResult.ConfirmationUnavailable
}
