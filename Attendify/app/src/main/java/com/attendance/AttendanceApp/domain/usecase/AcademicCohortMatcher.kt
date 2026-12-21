package com.attendance.attendanceapp.domain.usecase

import com.attendance.attendanceapp.domain.model.Course
import com.attendance.attendanceapp.domain.model.Department
import com.attendance.attendanceapp.domain.model.Schedule
import com.attendance.attendanceapp.domain.model.Student

object AcademicCohortMatcher {

    fun matchesDepartment(
        targetDepartmentId: String,
        profileDepartmentId: String?,
        departments: List<Department>
    ): Boolean {
        val profileDept = profileDepartmentId?.trim().orEmpty()
        val targetDept = targetDepartmentId.trim()
        if (profileDept.isEmpty() || targetDept.isEmpty()) return false
        if (targetDept == profileDept) return true

        val targetDeptName = departments.find { it.id == targetDept }?.name
        val profileDeptName = departments.find { it.id == profileDept }?.name

        return targetDeptName?.equals(profileDept, ignoreCase = true) == true ||
            profileDeptName?.equals(targetDept, ignoreCase = true) == true ||
            (targetDeptName != null && profileDeptName != null && targetDeptName.equals(profileDeptName, ignoreCase = true)) ||
            (profileDept.length > 3 && targetDept.contains(profileDept, ignoreCase = true)) ||
            (targetDept.length > 3 && profileDept.contains(targetDept, ignoreCase = true))
    }

    fun matchesCohort(
        year: String,
        semester: String,
        departmentId: String,
        student: Student,
        departments: List<Department>
    ): Boolean {
        val normalizedProfileYear = student.year.filter { it.isDigit() }
        val normalizedTargetYear = year.filter { it.isDigit() }
        val yearMatch = normalizedTargetYear == normalizedProfileYear || year.trim() == student.year.trim()
        val semesterMatch = semester.trim() == student.semester.trim()
        return yearMatch && semesterMatch && matchesDepartment(departmentId, student.departmentId, departments)
    }

    fun filterSchedules(
        schedules: List<Schedule>,
        student: Student?,
        departments: List<Department>
    ): List<Schedule> = if (student == null) {
        emptyList()
    } else {
        schedules.filter { matchesCohort(it.year, it.semester, it.departmentId, student, departments) }
    }

    fun filterCourses(
        courses: List<Course>,
        student: Student?,
        departments: List<Department>,
        scheduledCourseIds: Set<String>
    ): List<Course> = if (student == null) {
        emptyList()
    } else {
        courses.filter { course ->
            scheduledCourseIds.contains(course.id) ||
                matchesCohort(course.year, course.semester, course.departmentId, student, departments)
        }
    }
}
