package com.attendance.attendanceapp.domain.model

data class AcademicPeriod(
    val id: String,
    val name: String,
    val startsAt: Long,
    val endsAt: Long,
    val status: String
)

data class AcademicRelationship(
    val id: String,
    val status: String,
    val department: Department,
    val course: Course,
    val period: AcademicPeriod,
    val section: Section?,
    val departmentStatus: String,
    val courseStatus: String,
    val sectionStatus: String?
) {
    fun permitsSchedule(schedule: Schedule): Boolean =
        status == "active" && period.status == "active" &&
            departmentStatus != "archived" && courseStatus != "archived" && sectionStatus != "archived" &&
            course.id == schedule.courseId && department.id == schedule.departmentId &&
            period.id == schedule.academicPeriodId && section?.id == schedule.sectionId
}
