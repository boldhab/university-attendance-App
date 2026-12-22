package com.attendance.attendanceapp

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.attendance.attendanceapp.domain.model.*
import com.attendance.attendanceapp.domain.repository.AcademicRepository
import com.attendance.attendanceapp.domain.repository.AttendanceRepository
import com.attendance.attendanceapp.domain.repository.NotificationRepository
import com.attendance.attendanceapp.domain.repository.UserRepository
import com.attendance.attendanceapp.ui.screens.teacher.*
import com.attendance.attendanceapp.ui.theme.AttendifyTheme
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.flowOf
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.util.Calendar
import java.util.TimeZone

@RunWith(AndroidJUnit4::class)
class TeacherExperienceUiTest {

    @get:Rule
    val composeRule = createComposeRule()

    private val utc = TimeZone.getTimeZone("UTC")
    private val monday9am = Calendar.getInstance(utc).apply {
        set(2026, Calendar.DECEMBER, 21, 9, 0, 0)
        set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    private fun fakeUserRepo() = object : UserRepository {
        override fun getUserById(id: String): Flow<User?> =
            flowOf(User(id, "Dr. Tariq", "tariq@uni.edu", Role.teacher, UserStatus.active))
        override suspend fun getUserByEmail(email: String): User? = null
        override fun getAllUsers(): Flow<List<User>> = flowOf(emptyList())
        override suspend fun insertUser(user: User): String = user.id
        override suspend fun updateUser(user: User) {}
        override suspend fun approveStudent(user: User) {}
        override suspend fun deactivateAccount(user: User) {}
        override fun getAllStudentProfiles(): Flow<List<Student>> = flowOf(emptyList())
        override fun getStudentByUserId(userId: String): Flow<Student?> = flowOf(null)
        override fun getTeacherByUserId(userId: String): Flow<Teacher?> =
            flowOf(Teacher("T-01", "t-1", "dept-cs", "Algorithms"))
        override suspend fun updateStudent(student: Student) {}
        override suspend fun updateTeacher(teacher: Teacher) {}
        override fun observeAuthUid(): Flow<String?> = flowOf("t-1")
        override suspend fun signOut() {}
        override suspend fun signIn(email: String, password: String): Result<User> = error("unused")
        override suspend fun signUp(user: User, password: String, student: Student?): Result<User> = error("unused")
        override suspend fun getCurrentUser(): User? = null
        override fun getUsersByRole(role: Role): Flow<List<User>> = flowOf(emptyList())
        override suspend fun sendPasswordResetEmail(email: String): Result<Unit> = Result.success(Unit)
        override suspend fun reauthenticate(password: String): Result<Unit> = Result.success(Unit)
        override suspend fun updatePassword(newPassword: String): Result<Unit> = Result.success(Unit)
    }

    private fun fakeAcademicRepo() = object : AcademicRepository {
        override val scheduleSyncError: StateFlow<String?> = MutableStateFlow(null)
        override suspend fun getAcademicRelationships(): List<AcademicRelationship> = emptyList()
        override fun getAllDepartments(): Flow<List<Department>> = flowOf(listOf(Department("dept-cs", "Computer Science")))
        override fun getDepartmentById(id: String): Flow<Department?> = flowOf(null)
        override suspend fun insertDepartment(department: Department): String = ""
        override suspend fun deleteDepartment(id: String) {}
        override fun getAllCourses(): Flow<List<Course>> = flowOf(listOf(Course("c1", "Algorithms", "dept-cs", "2", "1")))
        override fun getCoursesByDepartment(departmentId: String): Flow<List<Course>> = flowOf(emptyList())
        override fun getCourseById(id: String): Flow<Course?> = flowOf(null)
        override suspend fun insertCourse(course: Course): String = ""
        override suspend fun deleteCourse(id: String) {}
        override fun getSectionsByCourse(courseId: String): Flow<List<Section>> = flowOf(emptyList())
        override suspend fun insertSection(section: Section): String = ""
        override suspend fun deleteSection(id: String) {}
        override fun getAllSchedules(): Flow<List<Schedule>> = flowOf(emptyList())
        override fun getSchedulesByCourse(courseId: String): Flow<List<Schedule>> = flowOf(emptyList())
        override fun getSchedulesByTeacher(teacherId: String): Flow<List<Schedule>> =
            flowOf(listOf(Schedule("sch1", "c1", "t-1", "dept-cs", "2", "1", "Monday", "10:00", "11:30")))
        override fun getScheduleById(id: String): Flow<Schedule?> = flowOf(null)
        override suspend fun insertSchedule(schedule: Schedule): String = ""
        override suspend fun deleteSchedule(id: String) {}
    }

    private fun fakeNotifRepo() = object : NotificationRepository {
        override fun getNotificationsByUser(userId: String, role: String): Flow<List<Notification>> = flowOf(emptyList())
        override fun getUnreadCount(userId: String, role: String): Flow<Int> = flowOf(0)
        override suspend fun insertNotification(notification: Notification) {}
        override suspend fun markAsRead(id: String) {}
    }

    private fun fakeAttendanceRepo(
        sessions: List<TimedSession> = emptyList(),
        reportSessions: List<SessionReport> = emptyList()
    ) = object : AttendanceRepository {
        var closedSessionId: String? = null
        override suspend fun readReport(filter: ReportFilter): AttendanceReportState =
            AttendanceReportState.Ready(
                AttendanceReport(
                    totals = ReportTotals(2, 1, 1, 0, 0, 0, 50.0, false),
                    rows = emptyList(),
                    sessions = reportSessions,
                    history = emptyList()
                )
            )
        override suspend fun startSession(scheduleId: String, requestId: String, durationMinutes: Int, maxStudents: Int): TimedSession =
            TimedSession(Session("ses-1", scheduleId, "", monday9am, true, durationMinutes, maxStudents, "t-1", monday9am + 600_000, SessionStatus.active, "c1", 0), monday9am, 0)
        override suspend fun closeSession(sessionId: String): TimedSession {
            closedSessionId = sessionId
            return TimedSession(Session(sessionId, "sch1", "", monday9am, false, 15, 0, "t-1", monday9am + 600_000, SessionStatus.closed, "c1", 1), monday9am, 0)
        }
        override suspend fun getSessionState(sessionId: String?): List<TimedSession> = sessions
        override suspend fun getDisplayCredential(sessionId: String, expectedGeneration: Int?): TimedCredential =
            TimedCredential("ATTENDIFY-QR1.$sessionId.1.abc", 1, monday9am, 0, 45_000L, 600_000L, 30_000L, 4)
        override suspend fun createProjection(sessionId: String): ProjectorPairing = error("unused")
        override suspend fun revokeProjection(sessionId: String) {}
        override fun getAttendanceByStudent(studentUid: String): Flow<List<Attendance>> = flowOf(emptyList())
        override suspend fun submitAttendance(code: AttendanceCode, method: AttendanceMethod): AttendanceResult = AttendanceResult.InvalidRequest
    }

    @Test
    fun teacherDashboardDisplaysIdentityLiveSessionOverviewAndCourses() {
        val activeSession = TimedSession(
            Session("ses-1", "sch1", "", monday9am, true, 15, 0, "t-1", monday9am + 600_000, SessionStatus.active, "c1", 5),
            monday9am,
            0
        )
        val userRepo = fakeUserRepo()
        val vm = TeacherViewModel(
            fakeAcademicRepo(),
            userRepo,
            fakeAttendanceRepo(sessions = listOf(activeSession)),
            fakeNotifRepo(),
            nowProvider = { monday9am },
            timeZone = utc
        )
        val notifVm = com.attendance.attendanceapp.ui.screens.common.NotificationViewModel(fakeNotifRepo(), userRepo)
        var openedSession: String? = null

        composeRule.setContent {
            AttendifyTheme {
                TeacherDashboard(
                    viewModel = vm,
                    notificationViewModel = notifVm,
                    onStartSession = {},
                    onViewLiveSession = { openedSession = it },
                    onNavigateToNotifications = {},
                    onViewReports = {},
                    onNavigateToSchedules = {},
                    onNavigateToProfile = {},
                    onLogout = {}
                )
            }
        }

        composeRule.onNodeWithText("Dr. Tariq").assertIsDisplayed()
        composeRule.onNodeWithText("50.0%").assertIsDisplayed()
        composeRule.onNodeWithText("5 joined").assertIsDisplayed()
        composeRule.onNodeWithText("Open QR & Monitor").performClick()
        assertEquals("ses-1", openedSession)
    }

    @Test
    fun attendanceListScreenFiltersRosterAndShowsAuditNotice() {
        val totals = ReportTotals(2, 1, 1, 0, 0, 0, 50.0, false)
        val sessionReport = SessionReport(
            id = "ses-1",
            courseName = "Algorithms",
            startedAt = monday9am,
            lifecycle = "finalized",
            attendanceCount = 2,
            totals = totals,
            members = listOf(
                ReportMember("Amina Ali", "Present", "Present"),
                ReportMember("Bilal Omar", "Absent", null)
            )
        )
        val vm = TeacherViewModel(
            fakeAcademicRepo(),
            fakeUserRepo(),
            fakeAttendanceRepo(reportSessions = listOf(sessionReport)),
            fakeNotifRepo(),
            nowProvider = { monday9am },
            timeZone = utc
        )

        composeRule.setContent {
            AttendifyTheme {
                AttendanceListScreen(viewModel = vm, sessionId = "ses-1", onNavigateBack = {})
            }
        }

        composeRule.onNodeWithText("Amina Ali").assertIsDisplayed()
        composeRule.onNodeWithText("Bilal Omar").assertIsDisplayed()
        composeRule.onNodeWithText("Absent").performClick()
        composeRule.onNodeWithText("Bilal Omar").assertIsDisplayed()
        composeRule.onNodeWithText("Amina Ali").assertDoesNotExist()
    }

    @Test
    fun teacherSchedulesScreenDisplaysWeeklyTodayBadgeAndAssignedCourses() {
        val vm = TeacherViewModel(
            fakeAcademicRepo(),
            fakeUserRepo(),
            fakeAttendanceRepo(),
            fakeNotifRepo(),
            nowProvider = { monday9am },
            timeZone = utc
        )

        composeRule.setContent {
            AttendifyTheme {
                TeacherSchedulesScreen(viewModel = vm, onNavigateBack = {})
            }
        }

        composeRule.onNodeWithText("Monday").assertIsDisplayed()
        composeRule.onNodeWithText("Today").assertIsDisplayed()
        composeRule.onNodeWithText("Assigned Courses").performClick()
        composeRule.onNodeWithText("Algorithms").assertIsDisplayed()
    }

    @Test
    fun startSessionScreenDisablesGenerateUntilScheduleSelected() {
        val vm = TeacherViewModel(
            fakeAcademicRepo(),
            fakeUserRepo(),
            fakeAttendanceRepo(),
            fakeNotifRepo(),
            nowProvider = { monday9am },
            timeZone = utc
        )

        composeRule.setContent {
            AttendifyTheme {
                StartSessionScreen(viewModel = vm, onNavigateBack = {}, onSessionStarted = {})
            }
        }

        composeRule.onNodeWithText("Generate QR Code").assertIsNotEnabled()
    }

    @Test
    fun qrDisplayScreenShowsCloseConfirmationDialog() {
        val activeSession = TimedSession(
            Session("ses-1", "sch1", "", monday9am, true, 15, 0, "t-1", monday9am + 600_000, SessionStatus.active, "c1", 4),
            monday9am,
            0
        )
        val repo = fakeAttendanceRepo(sessions = listOf(activeSession))
        val vm = TeacherViewModel(
            fakeAcademicRepo(),
            fakeUserRepo(),
            repo,
            fakeNotifRepo(),
            nowProvider = { monday9am },
            timeZone = utc
        )

        composeRule.setContent {
            AttendifyTheme {
                QRDisplayScreen(viewModel = vm, sessionId = "ses-1", onViewAttendanceList = {}, onClose = {})
            }
        }

        composeRule.onNodeWithText("End Session").performClick()
        composeRule.onNodeWithText("Close Attendance Session?").assertIsDisplayed()
        composeRule.onNodeWithText("Cancel").performClick()
        composeRule.onNodeWithText("Close Attendance Session?").assertDoesNotExist()
    }

    @Test
    fun studentQrScannerShowsManualEntryAndInvalidCodeFeedback() {
        val userRepo = object : UserRepository by fakeUserRepo() {
            override fun observeAuthUid(): Flow<String?> = flowOf("stu-1")
            override fun getUserById(id: String): Flow<User?> =
                flowOf(User(id, "Amina", "amina@uni.edu", Role.student, UserStatus.active))
            override fun getStudentByUserId(userId: String): Flow<Student?> =
                flowOf(Student("STU-1", userId, "dept-cs", "2", "1"))
        }
        val studentVm = com.attendance.attendanceapp.ui.screens.student.StudentViewModel(
            fakeAcademicRepo(),
            userRepo,
            fakeAttendanceRepo(),
            nowProvider = { monday9am },
            timeZone = utc
        )

        composeRule.setContent {
            AttendifyTheme {
                com.attendance.attendanceapp.ui.screens.student.QRScannerScreen(
                    viewModel = studentVm,
                    onClose = {}
                )
            }
        }

        composeRule.onNodeWithText("Enter code manually").performClick()
        composeRule.onNodeWithText("Manual Entry").assertIsDisplayed()
        composeRule.onNodeWithText("Full Attendify code").performTextInput("INVALID-CODE")
        composeRule.onNodeWithText("Submit").performClick()
        composeRule.onNodeWithText("Use a current Attendify QR or enter its full code.").assertIsDisplayed()
    }
}
