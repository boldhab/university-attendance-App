package com.attendance.attendanceapp

import com.attendance.attendanceapp.data.mapper.toDomain
import com.attendance.attendanceapp.data.mapper.toDto
import com.attendance.attendanceapp.data.mapper.toEntity
import com.attendance.attendanceapp.data.remote.dto.AttendanceDto
import com.attendance.attendanceapp.data.remote.dto.ScheduleDto
import com.attendance.attendanceapp.data.remote.dto.TeacherDto
import com.attendance.attendanceapp.domain.model.AttendanceStatus
import com.attendance.attendanceapp.domain.model.Student
import com.attendance.attendanceapp.domain.model.attendanceReferences
import com.attendance.attendanceapp.domain.model.latestBySession
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class AttendanceSchemaTest {
    private val student = Student("UNI-1", "uid-1", null, "1", "2")
    private val record = AttendanceDto("r1", "uid-1", "s1", "Permission", 10)

    @Test
    fun wireAndCacheRoundTripPreserveCanonicalIdentityAndStatus() {
        val attendance = record.toDomain()
        assertEquals(record, attendance.toEntity().toDomain().toDto())
        assertEquals(AttendanceStatus.Permission, attendance.status)
    }

    @Test
    fun invalidStatusAndMissingIdentityAreRejected() {
        assertThrows(IllegalArgumentException::class.java) { record.copy(status = "unknown").toDomain() }
        assertThrows(IllegalArgumentException::class.java) { record.copy(studentId = "").toDomain() }
    }

    @Test
    fun explicitAttendanceUidMustAgreeWithCompatibilityField() {
        assertEquals(record.toDomain(), record.copy(studentUid = "uid-1").toDomain())
        assertThrows(IllegalArgumentException::class.java) {
            record.copy(studentUid = "different-uid").toDomain()
        }
    }

    @Test
    fun scheduleAssignmentAndAcademicTeacherIdentifierStaySeparate() {
        val teacher = TeacherDto(teacherId = "STAFF-1", userId = "teacher-uid")
        val schedule = ScheduleDto(scheduleId = "schedule", teacherId = teacher.userId, teacherUid = teacher.userId)
        assertEquals(teacher, teacher.toDomain().toEntity().toDomain().toDto())
        assertEquals("teacher-uid", schedule.toDomain().teacherId)
        assertEquals(schedule.toDomain(), schedule.copy(teacherUid = null).toDomain())
        assertThrows(IllegalArgumentException::class.java) {
            schedule.copy(teacherUid = teacher.teacherId).toDomain()
        }
    }

    @Test
    fun legacyAliasIsUsedOnlyWithOneKnownOwner() {
        assertEquals(setOf("uid-1", "UNI-1"), listOf(student).attendanceReferences("uid-1"))
        val conflicting = student.copy(userId = "uid-2")
        assertEquals(setOf("uid-1"), listOf(student, conflicting).attendanceReferences("uid-1"))
    }

    @Test
    fun newestAttendancePerSessionWinsAcrossLegacyAndCanonicalReferences() {
        val older = record.copy(id = "old", studentId = "UNI-1", status = "Absent", timestamp = 2)
        assertEquals(listOf(record.toDomain()), listOf(older.toDomain(), record.toDomain()).latestBySession())
    }
    @Test
    fun universityIdentifierCollisionDoesNotAssignHistoryToTheOtherUser() {
        val profiles = listOf(
            Student("ACADEMIC-1", "firebase-1", null, "1", "1"),
            Student("firebase-1", "firebase-2", null, "1", "1"),
        )
        assertEquals(setOf("ACADEMIC-1"), profiles.attendanceReferences("firebase-1"))
        assertEquals(setOf("firebase-2"), profiles.attendanceReferences("firebase-2"))
    }
}
