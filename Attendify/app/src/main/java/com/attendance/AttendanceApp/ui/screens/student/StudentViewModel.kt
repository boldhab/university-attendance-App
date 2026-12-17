package com.attendance.attendanceapp.ui.screens.student

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.attendance.attendanceapp.domain.model.*
import com.attendance.attendanceapp.domain.repository.AcademicRepository
import com.attendance.attendanceapp.domain.repository.AttendanceRepository
import com.attendance.attendanceapp.domain.repository.UserRepository
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.*
import com.attendance.attendanceapp.ui.screens.common.ReportLoader
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.*

@OptIn(ExperimentalCoroutinesApi::class)
class StudentViewModel(
    private val academicRepository: AcademicRepository,
    private val userRepository: UserRepository,
    private val attendanceRepository: AttendanceRepository
) : ViewModel() {

    private val authUid: StateFlow<String?> = userRepository.observeAuthUid()
        .stateIn(viewModelScope, SharingStarted.Eagerly, null)

    private val submission = AttendanceSubmission { code, method ->
        val activeUid = authUid.value ?: userRepository.observeAuthUid().first()
        if (activeUid.isNullOrBlank()) {
            AttendanceResult.Authorization("Sign in again to submit attendance.")
        } else {
            val result = attendanceRepository.submitAttendance(code, method)
            if (authUid.value == activeUid && (result is AttendanceResult.Confirmed || result is AttendanceResult.AlreadyRecorded)) {
                reportLoader.refresh()
                courseReportLoader.refresh()
            }
            result
        }
    }
    val uiState = submission.state

    init {
        viewModelScope.launch {
            authUid.drop(1).collect {
                submission.resetForAccountChange()
                reportLoader.reset()
                courseReportLoader.reset()
            }
        }
    }

    val currentUser: StateFlow<User?> = authUid.flatMapLatest { uid ->
        if (uid.isNullOrBlank()) flowOf(null) else userRepository.getUserById(uid)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    val studentProfile: StateFlow<Student?> = authUid.flatMapLatest { uid ->
        if (uid.isNullOrBlank()) flowOf(null) else userRepository.getStudentByUserId(uid)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), null)

    val reportLoader = ReportLoader(attendanceRepository)
    val courseReportLoader = ReportLoader(attendanceRepository)
    val courseReport = authUid.flatMapLatest { uid ->
        if (uid.isNullOrBlank()) flowOf(AttendanceReportState.Unavailable("Sign in to view attendance reports."))
        else courseReportLoader.reports
    }.stateIn(
        viewModelScope, SharingStarted.WhileSubscribed(replayExpirationMillis = 0), AttendanceReportState.Loading
    )
    val attendanceReport = authUid.flatMapLatest { uid ->
        if (uid.isNullOrBlank()) flowOf(AttendanceReportState.Unavailable("Sign in to view attendance reports."))
        else reportLoader.reports
    }.stateIn(
        viewModelScope, SharingStarted.WhileSubscribed(replayExpirationMillis = 0), AttendanceReportState.Loading
    )

    // All schedules for the student's department and year/semester
    val scheduleSyncError = academicRepository.scheduleSyncError

    val studentSchedules: StateFlow<List<Schedule>> = combine(
        academicRepository.getAllSchedules(),
        academicRepository.getAllDepartments(),
        studentProfile
    ) { schedules, departments, profile ->
        com.attendance.attendanceapp.domain.usecase.AcademicCohortMatcher.filterSchedules(schedules, profile, departments)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    // A list of course IDs that are currently in the student's schedule
    val scheduledCourseIds: StateFlow<Set<String>> = studentSchedules.map { schedules ->
        schedules.map { it.courseId }.toSet()
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptySet())

    // All courses for the student's program (with schedule fallback)
    val studentCourses: StateFlow<List<Course>> = combine(
        academicRepository.getAllCourses(),
        academicRepository.getAllDepartments(),
        studentProfile,
        scheduledCourseIds
    ) { courses, departments, profile, scheduledIds ->
        com.attendance.attendanceapp.domain.usecase.AcademicCohortMatcher.filterCourses(
            courses, profile, departments, scheduledIds
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val todaySchedules: StateFlow<List<Schedule>> = studentSchedules.map { schedules ->
        val date = Date()
        val fullDay = SimpleDateFormat("EEEE", Locale.ENGLISH).format(date).trim()
        val shortDay = SimpleDateFormat("EEE", Locale.ENGLISH).format(date).trim()
        
        schedules.filter { 
            val dbDay = it.dayOfWeek.trim()
            dbDay.equals(fullDay, ignoreCase = true) || dbDay.equals(shortDay, ignoreCase = true)
        }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val courseNames: StateFlow<Map<String, String>> = academicRepository.getAllCourses()
        .map { list -> list.associate { it.id to it.name } }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyMap())

    fun markAttendance(code: String, method: AttendanceMethod) {
        viewModelScope.launch { submission.submit(code, method) }
    }

    fun startScanning() = submission.scan()

    fun getCourseName(courseId: String): String {
        return courseNames.value[courseId] ?: courseId
    }

    fun resetState() = submission.reset()

    fun retryAttendance() {
        viewModelScope.launch { submission.retry() }
    }
}
