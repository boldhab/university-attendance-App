package com.attendance.attendanceapp.domain.repository

import com.attendance.attendanceapp.domain.model.Attendance
import com.attendance.attendanceapp.domain.model.AttendanceCode
import com.attendance.attendanceapp.domain.model.AttendanceMethod
import com.attendance.attendanceapp.domain.model.AttendanceResult
import com.attendance.attendanceapp.domain.model.ProjectorPairing
import com.attendance.attendanceapp.domain.model.TimedCredential
import com.attendance.attendanceapp.domain.model.TimedSession
import com.attendance.attendanceapp.domain.model.AttendanceReportState
import com.attendance.attendanceapp.domain.model.ReportFilter
import kotlinx.coroutines.flow.Flow

interface AttendanceRepository {
    
    suspend fun readReport(filter: ReportFilter = ReportFilter()): AttendanceReportState

    // Sessions
    suspend fun startSession(scheduleId: String, requestId: String, durationMinutes: Int, maxStudents: Int): TimedSession
    suspend fun closeSession(sessionId: String): TimedSession
    suspend fun getSessionState(sessionId: String? = null): List<TimedSession>
    
    suspend fun getDisplayCredential(sessionId: String, expectedGeneration: Int? = null): TimedCredential
    suspend fun createProjection(sessionId: String): ProjectorPairing
    suspend fun revokeProjection(sessionId: String)

    // Attendance Records
    fun getAttendanceByStudent(studentUid: String): Flow<List<Attendance>>
    
    suspend fun submitAttendance(code: AttendanceCode, method: AttendanceMethod): AttendanceResult
}
