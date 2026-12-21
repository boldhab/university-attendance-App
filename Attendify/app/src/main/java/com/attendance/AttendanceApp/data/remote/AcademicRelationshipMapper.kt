package com.attendance.attendanceapp.data.remote

import com.attendance.attendanceapp.domain.model.AcademicPeriod
import com.attendance.attendanceapp.domain.model.AcademicRelationship
import com.attendance.attendanceapp.domain.model.Course
import com.attendance.attendanceapp.domain.model.Department
import com.attendance.attendanceapp.domain.model.Section
import org.json.JSONObject

internal fun JSONObject.toAcademicRelationship(): AcademicRelationship {
    val departmentData = getJSONObject("department")
    val courseData = getJSONObject("course")
    val periodData = getJSONObject("period")
    val sectionData = if (isNull("section")) null else getJSONObject("section")
    val department = Department(departmentData.getString("id"), departmentData.getString("name"))
    val course = Course(
        courseData.getString("id"), courseData.getString("name"), courseData.getString("departmentId"),
        courseData.getString("year"), courseData.getString("semester")
    )
    require(course.departmentId == department.id) { "Academic course department mismatch" }
    val period = AcademicPeriod(
        periodData.getString("id"), periodData.getString("name"), periodData.getLong("startsAt"),
        periodData.getLong("endsAt"), periodData.getString("status")
    )
    require(period.startsAt < period.endsAt) { "Academic period dates are invalid" }
    val section = sectionData?.let {
        Section(it.getString("id"), course.id, it.getString("name"), course.year, course.semester)
    }
    return AcademicRelationship(
        getString("id"), getString("status"), department, course, period, section,
        departmentData.getString("status"), courseData.getString("status"), sectionData?.getString("status")
    )
}
