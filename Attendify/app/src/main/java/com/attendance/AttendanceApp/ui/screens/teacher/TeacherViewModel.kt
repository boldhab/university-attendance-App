package com.attendance.attendanceapp.ui.screens.teacher

import android.os.SystemClock
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.attendance.attendanceapp.domain.model.*
import com.attendance.attendanceapp.domain.repository.AcademicRepository
import com.attendance.attendanceapp.domain.repository.AttendanceRepository
import com.attendance.attendanceapp.domain.repository.NotificationRepository
import com.attendance.attendanceapp.domain.repository.UserRepository
import com.attendance.attendanceapp.domain.usecase.TeacherAcademicHelper
import com.attendance.attendanceapp.ui.screens.common.ReportLoader
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.channels.ReceiveChannel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import java.io.IOException
import java.util.TimeZone
import java.util.UUID

@OptIn(ExperimentalCoroutinesApi::class)
class TeacherViewModel(
    val academicRepository: AcademicRepository,
    val userRepository: UserRepository,
    val attendanceRepository: AttendanceRepository,
    val notificationRepository: NotificationRepository,
    private val nowProvider: () -> Long = { System.currentTimeMillis() },
    private val timeZone: TimeZone = TimeZone.getDefault(),
    private val scopeOverride: CoroutineScope? = null
) : ViewModel() {

    private val vmScope: CoroutineScope
        get() = scopeOverride ?: viewModelScope

    private val _uiState = mutableStateOf<TeacherUiState>(TeacherUiState.Idle)
    val uiState: State<TeacherUiState> = _uiState

    private val authUid: StateFlow<String?> = userRepository.observeAuthUid()
        .stateIn(vmScope, SharingStarted.Eagerly, null)

    private val academicRefreshTrigger = MutableStateFlow(0)
    private val sessionRefresh = MutableStateFlow(0)

    private val _isRefreshing = MutableStateFlow(false)
    val isRefreshing: StateFlow<Boolean> = _isRefreshing.asStateFlow()

    private val _refreshError = MutableStateFlow<String?>(null)
    val refreshError: StateFlow<String?> = _refreshError.asStateFlow()

    private val _isAcademicLoading = MutableStateFlow(true)
    val isAcademicLoading: StateFlow<Boolean> = _isAcademicLoading.asStateFlow()

    val currentUser: StateFlow<User?> = authUid.flatMapLatest { uid ->
        if (uid.isNullOrBlank()) flowOf(null) else userRepository.getUserById(uid)
    }.stateIn(vmScope, SharingStarted.WhileSubscribed(5000), null)

    val reportLoader = ReportLoader(attendanceRepository)
    val attendanceReport = authUid.flatMapLatest { uid ->
        if (uid.isNullOrBlank()) flowOf(AttendanceReportState.Unavailable("Sign in to view attendance reports."))
        else reportLoader.reports
    }.stateIn(
        vmScope, SharingStarted.WhileSubscribed(replayExpirationMillis = 0), AttendanceReportState.Loading
    )

    val departments: StateFlow<List<Department>> = academicRefreshTrigger
        .flatMapLatest { academicRepository.getAllDepartments() }
        .stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val courses: StateFlow<List<Course>> = combine(authUid, academicRefreshTrigger) { uid, _ -> uid }
        .flatMapLatest { uid ->
            if (uid.isNullOrBlank()) flowOf(emptyList())
            else academicRepository.getAllCourses()
        }.stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val scheduleSyncError = academicRepository.scheduleSyncError

    val teacherSchedules: StateFlow<List<Schedule>> = combine(authUid, academicRefreshTrigger) { uid, _ -> uid }
        .flatMapLatest { uid ->
            if (uid.isNullOrBlank()) {
                _isAcademicLoading.value = false
                flowOf(emptyList())
            } else {
                _isAcademicLoading.value = true
                academicRepository.getSchedulesByTeacher(uid)
                    .onEach { _isAcademicLoading.value = false }
            }
        }.stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val assignedCourses: StateFlow<List<Course>> = combine(teacherSchedules, courses) { schedules, courseList ->
        val assignedIds = schedules.map { it.courseId }.toSet()
        courseList.filter { it.id in assignedIds }.distinctBy { it.id }
    }.stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val schedulesWithDetails: StateFlow<List<ScheduleWithDetails>> = combine(
        teacherSchedules,
        courses,
        departments
    ) { schedules, courseList, deptList ->
        schedules.map { schedule ->
            ScheduleWithDetails(
                schedule = schedule,
                courseName = courseList.find { it.id == schedule.courseId }?.name ?: schedule.courseId,
                deptName = deptList.find { it.id == schedule.departmentId }?.name ?: schedule.departmentId
            )
        }
    }.stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val todayClassSummary: StateFlow<TeacherAcademicHelper.TodayClassesSummary> = schedulesWithDetails
        .map { schedules -> TeacherAcademicHelper.partitionTodayClasses(schedules, nowProvider(), timeZone) }
        .stateIn(
            vmScope,
            SharingStarted.WhileSubscribed(5000),
            TeacherAcademicHelper.TodayClassesSummary(emptyList(), emptyList(), null, emptyList())
        )

    val todaySchedules: StateFlow<List<ScheduleWithDetails>> = todayClassSummary
        .map { it.ongoingOrUpcoming + it.completed }
        .stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val weeklySchedule: StateFlow<List<TeacherAcademicHelper.DayScheduleGroup>> = schedulesWithDetails
        .map { schedules -> TeacherAcademicHelper.groupWeeklySchedule(schedules, nowProvider(), timeZone) }
        .stateIn(vmScope, SharingStarted.WhileSubscribed(5000), emptyList())

    val liveSessions = observeSessions(null)
        .stateIn(vmScope, SharingStarted.WhileSubscribed(replayExpirationMillis = 0), TeacherSessions.Loading)

    fun observeSessions(sessionId: String?): Flow<TeacherSessions> =
        combine(authUid, sessionRefresh) { uid, _ -> uid }.flatMapLatest<String?, TeacherSessions> { uid ->
            if (uid.isNullOrBlank()) {
                flowOf<TeacherSessions>(TeacherSessions.Failed("Sign in as a teacher."))
            } else {
                flow<TeacherSessions> {
                    while (true) {
                        val result: TeacherSessions = try {
                            requireCurrentTeacher()
                            TeacherSessions.Loaded(attendanceRepository.getSessionState(sessionId))
                        } catch (cancelled: CancellationException) {
                            throw cancelled
                        } catch (error: Exception) {
                            TeacherSessions.Failed(sessionError(error))
                        }
                        emit(result)
                        delay(10_000)
                    }
                }
            }
        }

    fun refreshSessions() {
        sessionRefresh.update { it + 1 }
    }

    fun refreshAll() {
        if (_isRefreshing.value) return
        vmScope.launch {
            _isRefreshing.value = true
            _refreshError.value = null
            try {
                val activeUid = authUid.value ?: userRepository.observeAuthUid().first()
                if (activeUid.isNullOrBlank()) {
                    _refreshError.value = "Sign in as a teacher to refresh."
                } else {
                    sessionRefresh.update { it + 1 }
                    reportLoader.refresh()
                    academicRefreshTrigger.update { it + 1 }
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                _refreshError.value = sessionError(error)
            } finally {
                _isRefreshing.value = false
            }
        }
    }

    fun observeCredential(sessionId: String, refreshes: ReceiveChannel<Int>): Flow<TeacherCredential> =
        observeTeacherCredential(refreshes, SystemClock::elapsedRealtime) { expectedGeneration ->
            requireCurrentTeacher()
            attendanceRepository.getDisplayCredential(sessionId, expectedGeneration)
        }

    suspend fun createProjection(sessionId: String): ProjectorPairing {
        requireCurrentTeacher()
        return attendanceRepository.createProjection(sessionId)
    }

    suspend fun revokeProjection(sessionId: String) {
        requireCurrentTeacher()
        attendanceRepository.revokeProjection(sessionId)
    }

    private var pendingStart: SessionStartAttempt? = null

    fun startSession(scheduleId: String, durationMinutes: Int = 15, maxStudents: Int = 0) {
        if (_uiState.value is TeacherUiState.Loading) return
        val attempt = pendingStart?.takeIf { it.matches(scheduleId, durationMinutes, maxStudents) }
            ?: SessionStartAttempt(scheduleId, durationMinutes, maxStudents, UUID.randomUUID().toString())
        pendingStart = attempt
        changeSession {
            val result = attendanceRepository.startSession(scheduleId, attempt.requestId, durationMinutes, maxStudents)
            pendingStart = null
            TeacherUiState.Success("Session loaded", result.session.id)
        }
    }

    fun stopSession(sessionId: String) {
        if (_uiState.value is TeacherUiState.Loading) return
        changeSession {
            val result = attendanceRepository.closeSession(sessionId)
            TeacherUiState.Finished(sessionId, checkNotNull(result.session.status))
        }
    }

    private fun changeSession(operation: suspend () -> TeacherUiState) {
        val activeUid = authUid.value
        if (activeUid.isNullOrBlank()) {
            _uiState.value = TeacherUiState.Error("Sign in as a teacher.")
            return
        }
        _uiState.value = TeacherUiState.Loading
        vmScope.launch {
            try {
                requireCurrentTeacher()
                val nextState = operation()
                if (authUid.value == activeUid) {
                    _uiState.value = nextState
                    sessionRefresh.update { it + 1 }
                    reportLoader.refresh()
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                if (authUid.value == activeUid) {
                    _uiState.value = TeacherUiState.Error(sessionError(error))
                }
            }
        }
    }

    private fun requireCurrentTeacher() {
        check(!authUid.value.isNullOrBlank()) {
            "Sign in as a teacher."
        }
    }

    private fun sessionError(error: Exception): String = when (error) {
        is IOException -> "Could not reach the session service. Check your connection and retry."
        is IllegalStateException -> error.message ?: "The session is unavailable."
        else -> "Unable to load or update the session."
    }

    fun getCourseNameByScheduleIdFlow(scheduleId: String): Flow<String> {
        return combine(teacherSchedules, courses) { schedules, courseList ->
            val schedule = schedules.find { it.scheduleId == scheduleId }
            val courseId = schedule?.courseId ?: ""
            courseList.find { it.id == courseId }?.name ?: courseId.ifEmpty { "Unknown Course" }
        }
    }

    fun getCourseNameByScheduleId(scheduleId: String): String {
        val schedule = teacherSchedules.value.find { it.scheduleId == scheduleId }
        val courseId = schedule?.courseId ?: return "Unknown Course"
        return courses.value.find { it.id == courseId }?.name ?: courseId
    }

    fun getCourseName(courseId: String): String {
        return courses.value.find { it.id == courseId }?.name ?: courseId
    }

    fun getDeptName(deptId: String): String {
        return departments.value.find { it.id == deptId }?.name ?: deptId
    }

    fun getDeptNameByScheduleId(scheduleId: String): String {
        val schedule = teacherSchedules.value.find { it.scheduleId == scheduleId }
        return if (schedule != null) getDeptName(schedule.departmentId) else scheduleId
    }

    fun resetState() {
        _uiState.value = TeacherUiState.Idle
    }

    init {
        checkNewSchedules()
        vmScope.launch {
            authUid.drop(1).collect {
                pendingStart = null
                _uiState.value = TeacherUiState.Idle
                _isRefreshing.value = false
                _refreshError.value = null
                reportLoader.reset()
                sessionRefresh.update { it + 1 }
                academicRefreshTrigger.update { it + 1 }
            }
        }
    }

    private fun checkNewSchedules() {
        vmScope.launch {
            try {
                combine(authUid, teacherSchedules) { uid, schedules -> uid to schedules }
                    .collectLatest { (uid, schedules) ->
                        if (!uid.isNullOrBlank() && schedules.isNotEmpty()) {
                            val notificationId = "COURSE_ASSIGNED_$uid"
                            val existing = notificationRepository.getNotificationsByUser(uid).first()
                            val alreadyNotified = existing.any { it.id == notificationId || it.title == "New Course Assigned" }

                            if (!alreadyNotified) {
                                notificationRepository.insertNotification(
                                    Notification(
                                        id = notificationId,
                                        userId = uid,
                                        title = "New Course Assigned",
                                        message = "You have ${schedules.size} courses assigned for the current semester.",
                                        type = "info",
                                        isRead = false,
                                        createdAt = System.currentTimeMillis()
                                    )
                                )
                            }
                        }
                    }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                android.util.Log.w("TeacherVM", "Schedule notification unavailable")
            }
        }
    }
}

data class ScheduleWithDetails(
    val schedule: Schedule,
    val courseName: String,
    val deptName: String
)

data class JoinedStudent(val name: String, val id: String, val time: String)

sealed class TeacherUiState {
    object Idle : TeacherUiState()
    object Loading : TeacherUiState()
    data class Success(val message: String, val sessionId: String = "") : TeacherUiState()
    data class Error(val message: String) : TeacherUiState()
    data class Finished(val sessionId: String, val status: SessionStatus) : TeacherUiState()
}

sealed interface TeacherSessions {
    data object Loading : TeacherSessions
    data class Loaded(val sessions: List<TimedSession>) : TeacherSessions
    data class Failed(val message: String) : TeacherSessions
}

internal data class SessionStartAttempt(
    val scheduleId: String,
    val durationMinutes: Int,
    val maxStudents: Int,
    val requestId: String
) {
    fun matches(scheduleId: String, durationMinutes: Int, maxStudents: Int): Boolean =
        this.scheduleId == scheduleId && this.durationMinutes == durationMinutes && this.maxStudents == maxStudents
}
