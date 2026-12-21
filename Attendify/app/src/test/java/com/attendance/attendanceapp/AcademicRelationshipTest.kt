package com.attendance.attendanceapp

import com.attendance.attendanceapp.data.mapper.toDomain
import com.attendance.attendanceapp.data.remote.dto.ScheduleDto
import com.attendance.attendanceapp.domain.model.AcademicPeriod
import com.attendance.attendanceapp.domain.model.AcademicRelationship
import com.attendance.attendanceapp.domain.model.Course
import com.attendance.attendanceapp.domain.model.Department
import com.attendance.attendanceapp.domain.model.Section
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AcademicRelationshipTest {
    private val course = Course("course", "Synthetic Course", "department", "4", "1")
    private val relationship = AcademicRelationship(
        "enrollment", "active", Department(course.departmentId, "Synthetic Department"), course,
        AcademicPeriod("period", "Synthetic period", 1, 10, "active"),
        Section("section", course.id, "A", course.year, course.semester), "active", "active", "active"
    )
    private val dto = ScheduleDto(
        scheduleId = "schedule", courseId = course.id, departmentId = course.departmentId,
        teacherId = "teacher", teacherUid = "teacher", academicPeriodId = "period", sectionId = "section"
    )

    @Test fun scopedFieldsSurviveScheduleMapping() {
        val schedule = dto.toDomain()
        assertEquals("period", schedule.academicPeriodId)
        assertEquals("section", schedule.sectionId)
        assertTrue(relationship.permitsSchedule(schedule))
    }

    @Test fun mismatchesAndHistoricalRelationshipsCannotAuthorizeDiscovery() {
        assertFalse(relationship.permitsSchedule(dto.copy(sectionId = "other").toDomain()))
        assertFalse(relationship.permitsSchedule(dto.copy(academicPeriodId = "other").toDomain()))
        assertFalse(relationship.copy(status = "withdrawn").permitsSchedule(dto.toDomain()))
        assertFalse(relationship.copy(courseStatus = "archived").permitsSchedule(dto.toDomain()))
        assertEquals(course, relationship.copy(courseStatus = "archived").course)
    }
}
