package com.attendance.attendanceapp.ui.screens.student

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.attendance.attendanceapp.domain.model.*
import com.attendance.attendanceapp.domain.repository.AcademicRepository
import com.attendance.attendanceapp.domain.repository.AttendanceRepository
import com.attendance.attendanceapp.domain.repository.UserRepository
import com.attendance.attendanceapp.domain.usecase.AcademicCohortMatcher
import com.attendance.attendanceapp.domain.usecase.StudentAcademicHelper
import com.attendance.attendanceapp.ui.screens.common.ReportLoader
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import java.util.TimeZone

@OptIn(ExperimentalCoroutinesApi::class)
class StudentViewModel(
    private val academicRepository: AcademicRepository,
    private val userRepository: UserRepository,
    private val attendanceRepository: AttendanceRepository,
    private val nowProvider: () -> Long = { System.currentTimeMillis() },
    private val timeZone: TimeZone = TimeZone.getDefault(),
    private val scopeOverride: CoroutineScope? = null
) : ViewModel() {

    private val vmScope: CoroutineScope
        get() = scopeOverride ?: viewModelScope

    private val authUid: StateFlow<String?> = userRepository.observeAuthUid()
        .stateIn(vmScope, SharingStarted.Eagerly, null)

    private val academicRefreshTrigger = MutableStateFlow(0)
    private val _isRefreshing = MutableStateFlow(false)
    val isRefreshing: StateFlow<Boolean> = _isRefreshing.asStateFlow()

    private val _refreshError = MutableStateFlow<String?>(null)
    val refreshError: StateFlow<String?> = _refreshError.asStateFlow()

    private val _isAcademicLoading = MutableStateFlow(true)
    val isAcademicLoading: StateFlow<Boolean> = _isAcademicLoading.asStateFlow()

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
        vmScope.launch {
            authUid.drop(1).collect {
                submission.resetForAccountChange()
                reportLoader.reset()
                courseReportLoader.reset()
                _historyFilter.value = StudentAcademicHelper.AttendanceHistoryFilter()
                _refreshError.value = null
                academicRefreshTrigger.update { it + 1 }
            }
        }
    }

    val currentUser: StateFlow<User?> = authUid.flatMapLatest { uid ->
        if (uid.isNullOrBlank()) flowOf(null) else userRepository.getUserById(uid)
    }.stateIn(vmScope, SharingStarted.WhileSubscribed(5000), null)

    val studentProfile: StateFlow<Student?> = authUid.flatMapLatest { uid ->
        if (uid.isNullOrBlank()) flowOf(null) else userRepository.getStudentByUserId(uid)
    }.stateIn(vmScope, SharingStarted.WhileSubscribed(5000), null)

    val departments: StateFlow<Map<String, String>> = academicRefreshTrigger.flatMapLatest {
        academicRepository.getAllDepartments()
    }.map { list -> list.associate { it.id to it.name } }
        .stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyMap())

    val reportLoader = ReportLoader(attendanceRepository)
    val courseReportLoader = ReportLoader(attendanceRepository)

    val courseReport = authUid.flatMapLatest { uid ->
        if (uid.isNullOrBlank()) flowOf(AttendanceReportState.Unavailable("Sign in to view attendance reports."))
        else courseReportLoader.reports
    }.stateIn(
        vmScope, SharingStarted.WhileSubscribed(replayExpirationMillis = 0), AttendanceReportState.Loading
    )

    val attendanceReport = authUid.flatMapLatest { uid ->
        if (uid.isNullOrBlank()) flowOf(AttendanceReportState.Unavailable("Sign in to view attendance reports."))
        else reportLoader.reports
    }.stateIn(
        vmScope, SharingStarted.WhileSubscribed(replayExpirationMillis = 0), AttendanceReportState.Loading
    )

    val attendanceWarning: StateFlow<StudentAcademicHelper.AttendanceWarning?> = attendanceReport
        .map { StudentAcademicHelper.evaluateAttendanceWarning(it) }
        .stateIn(vmScope, SharingStarted.WhileSubscribed(5000), null)

    val scheduleSyncError = academicRepository.scheduleSyncError

    private val rawSchedules: StateFlow<List<Schedule>> = combine(authUid, academicRefreshTrigger) { uid, _ -> uid }
        .flatMapLatest { uid ->
            if (uid.isNullOrBlank()) {
                _isAcademicLoading.value = false
                flowOf(emptyList())
            } else {
                _isAcademicLoading.value = true
                academicRepository.getAllSchedules()
                    .onEach { _isAcademicLoading.value = false }
            }
        }.stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyList())

    private val rawDepartmentsList: StateFlow<List<Department>> = academicRefreshTrigger
        .flatMapLatest { academicRepository.getAllDepartments() }
        .stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyList())

    private val rawCoursesList: StateFlow<List<Course>> = combine(authUid, academicRefreshTrigger) { uid, _ -> uid }
        .flatMapLatest { uid ->
            if (uid.isNullOrBlank()) flowOf(emptyList())
            else academicRepository.getAllCourses()
        }.stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val studentSchedules: StateFlow<List<Schedule>> = combine(
        rawSchedules,
        rawDepartmentsList,
        studentProfile
    ) { schedules, departments, profile ->
        AcademicCohortMatcher.filterSchedules(schedules, profile, departments)
    }.stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val scheduledCourseIds: StateFlow<Set<String>> = studentSchedules.map { schedules ->
        schedules.map { it.courseId }.toSet()
    }.stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptySet())

    val studentCourses: StateFlow<List<Course>> = combine(
        rawCoursesList,
        rawDepartmentsList,
        studentProfile,
        scheduledCourseIds
    ) { courses, departments, profile, scheduledIds ->
        AcademicCohortMatcher.filterCourses(courses, profile, departments, scheduledIds)
    }.stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val todayClasses: StateFlow<StudentAcademicHelper.TodayClassesSummary> = studentSchedules
        .map { schedules -> StudentAcademicHelper.partitionTodayClasses(schedules, nowProvider(), timeZone) }
        .stateIn(
            vmScope,
            SharingStarted.WhileSubscribed(5000),
            StudentAcademicHelper.TodayClassesSummary(emptyList(), emptyList(), null, emptyList())
        )

    val todaySchedules: StateFlow<List<Schedule>> = todayClasses
        .map { it.ongoingOrUpcoming + it.completed }
        .stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val weeklySchedule: StateFlow<List<StudentAcademicHelper.DayScheduleGroup>> = studentSchedules
        .map { schedules -> StudentAcademicHelper.groupWeeklySchedule(schedules, nowProvider(), timeZone) }
        .stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val courseNames: StateFlow<Map<String, String>> = rawCoursesList
        .map { list -> list.associate { it.id to it.name } }
        .stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyMap())

    private val _historyFilter = MutableStateFlow(StudentAcademicHelper.AttendanceHistoryFilter())
    val historyFilter: StateFlow<StudentAcademicHelper.AttendanceHistoryFilter> = _historyFilter.asStateFlow()

    val dateRangeError: StateFlow<String?> = historyFilter
        .map { StudentAcademicHelper.validateDateRange(it.startDateMillis, it.endDateMillis, timeZone) }
        .stateIn(vmScope, SharingStarted.WhileSubscribed(5000), null)

    val filteredHistory: StateFlow<List<ReportHistory>> = combine(
        attendanceReport,
        historyFilter
    ) { state, filter ->
        val history = (state as? AttendanceReportState.Ready)?.report?.history.orEmpty()
        StudentAcademicHelper.filterHistory(history, filter, timeZone)
    }.stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyList())

    fun setCourseFilter(courseQuery: String?) {
        _historyFilter.update { it.copy(courseQuery = courseQuery?.trim()?.ifBlank { null }) }
    }

    fun setStatusFilter(status: AttendanceStatus?) {
        _historyFilter.update { it.copy(status = status) }
    }

    fun setDateRange(startDateMillis: Long?, endDateMillis: Long?) {
        _historyFilter.update { it.copy(startDateMillis = startDateMillis, endDateMillis = endDateMillis) }
    }

    fun clearHistoryFilters() {
        _historyFilter.value = StudentAcademicHelper.AttendanceHistoryFilter()
    }

    fun refreshAll() {
        if (_isRefreshing.value) return
        vmScope.launch {
            _isRefreshing.value = true
            _refreshError.value = null
            try {
                val activeUid = authUid.value ?: userRepository.observeAuthUid().first()
                if (activeUid.isNullOrBlank()) {
                    _refreshError.value = "Sign in again to refresh student data."
                } else {
                    reportLoader.refresh()
                    courseReportLoader.refresh()
                    academicRefreshTrigger.update { it + 1 }
                }
            } catch (e: Exception) {
                _refreshError.value = e.message ?: "Unable to refresh student data."
            } finally {
                _isRefreshing.value = false
            }
        }
    }

    fun clearRefreshError() {
        _refreshError.value = null
    }

    fun markAttendance(code: String, method: AttendanceMethod) {
        vmScope.launch { submission.submit(code, method) }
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
