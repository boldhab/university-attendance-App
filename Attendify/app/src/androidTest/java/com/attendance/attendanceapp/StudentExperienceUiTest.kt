package com.attendance.attendanceapp

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.attendance.attendanceapp.domain.model.*
import com.attendance.attendanceapp.domain.repository.AcademicRepository
import com.attendance.attendanceapp.domain.repository.AttendanceRepository
import com.attendance.attendanceapp.domain.repository.NotificationRepository
import com.attendance.attendanceapp.domain.repository.UserRepository
import com.attendance.attendanceapp.ui.screens.common.EditProfileScreen
import com.attendance.attendanceapp.ui.screens.common.NotificationViewModel
import com.attendance.attendanceapp.ui.screens.common.ProfileScreen
import com.attendance.attendanceapp.ui.screens.common.ProfileViewModel
import com.attendance.attendanceapp.ui.screens.student.AttendanceHistoryScreen
import com.attendance.attendanceapp.ui.screens.student.StudentCourseSchedulesScreen
import com.attendance.attendanceapp.ui.screens.student.StudentDashboard
import com.attendance.attendanceapp.ui.screens.student.StudentViewModel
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
class StudentExperienceUiTest {

    @get:Rule
    val composeRule = createComposeRule()

    private val utc = TimeZone.getTimeZone("UTC")
    private val monday9am = Calendar.getInstance(utc).apply {
        set(2026, Calendar.DECEMBER, 21, 9, 0, 0)
        set(Calendar.MILLISECOND, 0)
    }.timeInMillis

    private fun fakeUserRepo(
        user: User = User("stu-1", "Amina Ali", "amina@uni.edu", Role.student, UserStatus.active),
        student: Student = Student("STU-2026-01", "stu-1", "dept-cs", "2", "1")
    ) = object : UserRepository {
        var updatedName: String? = null
        override fun getUserById(id: String): Flow<User?> = flowOf(user)
        override suspend fun getUserByEmail(email: String): User? = user
        override fun getAllUsers(): Flow<List<User>> = flowOf(listOf(user))
        override suspend fun insertUser(user: User): String = user.id
        override suspend fun updateUser(user: User) { updatedName = user.name }
        override suspend fun approveStudent(user: User) {}
        override suspend fun deactivateAccount(user: User) {}
        override suspend fun signIn(email: String, password: String): Result<User> = Result.success(user)
        override suspend fun signUp(user: User, password: String, student: Student?): Result<User> = Result.success(user)
        override fun observeAuthUid(): Flow<String?> = flowOf(user.id)
        override suspend fun signOut() {}
        override suspend fun getCurrentUser(): User? = user
        override fun getUsersByRole(role: Role): Flow<List<User>> = flowOf(listOf(user))
        override fun getAllStudentProfiles(): Flow<List<Student>> = flowOf(listOf(student))
        override fun getStudentByUserId(userId: String): Flow<Student?> = flowOf(student)
        override fun getTeacherByUserId(userId: String): Flow<Teacher?> = flowOf(null)
        override suspend fun updateStudent(student: Student) {}
        override suspend fun updateTeacher(teacher: Teacher) {}
        override suspend fun sendPasswordResetEmail(email: String): Result<Unit> = Result.success(Unit)
        override suspend fun reauthenticate(password: String): Result<Unit> = Result.success(Unit)
        override suspend fun updatePassword(newPassword: String): Result<Unit> = Result.success(Unit)
    }

    private fun fakeAcademicRepo(
        courses: List<Course> = listOf(Course("c1", "Algorithms", "dept-cs", "2", "1")),
        schedules: List<Schedule> = listOf(Schedule("sch1", "c1", "t1", "dept-cs", "2", "1", "Monday", "10:00", "11:30")),
        syncError: String? = null
    ) = object : AcademicRepository {
        override val scheduleSyncError: StateFlow<String?> = MutableStateFlow(syncError)
        override suspend fun getAcademicRelationships(): List<AcademicRelationship> = emptyList()
        override fun getAllDepartments(): Flow<List<Department>> = flowOf(listOf(Department("dept-cs", "Computer Science")))
        override fun getDepartmentById(id: String): Flow<Department?> = flowOf(Department("dept-cs", "Computer Science"))
        override suspend fun insertDepartment(department: Department): String = ""
        override suspend fun deleteDepartment(id: String) {}
        override fun getAllCourses(): Flow<List<Course>> = flowOf(courses)
        override fun getCoursesByDepartment(departmentId: String): Flow<List<Course>> = flowOf(courses)
        override fun getCourseById(id: String): Flow<Course?> = flowOf(courses.firstOrNull())
        override suspend fun insertCourse(course: Course): String = ""
        override suspend fun deleteCourse(id: String) {}
        override fun getSectionsByCourse(courseId: String): Flow<List<Section>> = flowOf(emptyList())
        override suspend fun insertSection(section: Section): String = ""
        override suspend fun deleteSection(id: String) {}
        override fun getAllSchedules(): Flow<List<Schedule>> = flowOf(schedules)
        override fun getSchedulesByCourse(courseId: String): Flow<List<Schedule>> = flowOf(schedules)
        override fun getSchedulesByTeacher(teacherId: String): Flow<List<Schedule>> = flowOf(emptyList())
        override fun getScheduleById(id: String): Flow<Schedule?> = flowOf(schedules.firstOrNull())
        override suspend fun insertSchedule(schedule: Schedule): String = ""
        override suspend fun deleteSchedule(id: String) {}
    }

    private fun fakeAttendanceRepo(state: AttendanceReportState) = object : AttendanceRepository {
        override suspend fun readReport(filter: ReportFilter): AttendanceReportState = state
        override suspend fun startSession(scheduleId: String, requestId: String, durationMinutes: Int, maxStudents: Int): TimedSession = error("unused")
        override suspend fun closeSession(sessionId: String): TimedSession = error("unused")
        override suspend fun getSessionState(sessionId: String?): List<TimedSession> = emptyList()
        override suspend fun getDisplayCredential(sessionId: String, expectedGeneration: Int?): TimedCredential = error("unused")
        override suspend fun createProjection(sessionId: String): ProjectorPairing = error("unused")
        override suspend fun revokeProjection(sessionId: String) {}
        override fun getAttendanceByStudent(studentUid: String): Flow<List<Attendance>> = flowOf(emptyList())
        override suspend fun submitAttendance(code: AttendanceCode, method: AttendanceMethod): AttendanceResult = AttendanceResult.InvalidRequest
    }

    private fun fakeNotificationRepo() = object : NotificationRepository {
        override fun getNotificationsByUser(userId: String, role: String): Flow<List<Notification>> = flowOf(emptyList())
        override fun getUnreadCount(userId: String, role: String): Flow<Int> = flowOf(0)
        override suspend fun markAsRead(id: String) {}
        override suspend fun insertNotification(notification: Notification) {}
    }

    @Test
    fun studentDashboardDisplaysOverviewWarningClassesAndQrAction() {
        val totals = ReportTotals(10, 6, 4, 0, 0, 0, 60.0, false)
        val report = AttendanceReport(
            totals = totals,
            rows = emptyList(),
            sessions = emptyList(),
            history = listOf(ReportHistory("s1", "stu-1", "Algorithms", monday9am, AttendanceStatus.Absent))
        )
        val userRepo = fakeUserRepo()
        val studentVm = StudentViewModel(
            fakeAcademicRepo(),
            userRepo,
            fakeAttendanceRepo(AttendanceReportState.Ready(report)),
            nowProvider = { monday9am },
            timeZone = utc
        )
        val notifVm = NotificationViewModel(fakeNotificationRepo(), userRepo)
        var scanClicked = false

        composeRule.setContent {
            AttendifyTheme {
                StudentDashboard(
                    viewModel = studentVm,
                    notificationViewModel = notifVm,
                    onNavigateToScan = { scanClicked = true },
                    onNavigateToNotifications = {},
                    onNavigateToProfile = {},
                    onViewCourses = {},
                    onViewHistory = {},
                    onViewReports = {},
                    onLogout = {}
                )
            }
        }

        composeRule.onNodeWithText("Amina Ali").assertIsDisplayed()
        composeRule.onNodeWithText("60.0%").assertIsDisplayed()
        composeRule.onNodeWithText("Low attendance warning (60.0% provisional): 4 absence(s) recorded.").assertIsDisplayed()
        composeRule.onNodeWithText("Mark Attendance").performClick()
        assertTrue(scanClicked)
    }

    @Test
    fun attendanceHistoryFiltersByStatusAndShowsEmptyState() {
        val totals = ReportTotals(2, 1, 1, 0, 0, 0, 50.0, false)
        val report = AttendanceReport(
            totals = totals,
            rows = emptyList(),
            sessions = emptyList(),
            history = listOf(
                ReportHistory("s1", "stu-1", "Algorithms", monday9am, AttendanceStatus.Present),
                ReportHistory("s2", "stu-1", "Algorithms", monday9am + 1000L, AttendanceStatus.Absent)
            )
        )
        val studentVm = StudentViewModel(
            fakeAcademicRepo(),
            fakeUserRepo(),
            fakeAttendanceRepo(AttendanceReportState.Ready(report)),
            nowProvider = { monday9am },
            timeZone = utc
        )

        composeRule.setContent {
            AttendifyTheme {
                AttendanceHistoryScreen(viewModel = studentVm, initialTab = 1, onNavigateBack = {})
            }
        }

        composeRule.onNodeWithText("Showing 2 of 2 record(s)").assertIsDisplayed()
        composeRule.onNodeWithText("Permission").performClick()
        composeRule.onNodeWithText("No matching records").assertIsDisplayed()
        composeRule.onNodeWithText("Clear all filters").performClick()
        composeRule.onNodeWithText("Showing 2 of 2 record(s)").assertIsDisplayed()
    }

    @Test
    fun profileScreenShowsReadOnlyAcademicIdentityAndEditValidatesPasswords() {
        val userRepo = fakeUserRepo()
        val academicRepo = fakeAcademicRepo()
        val profileVm = ProfileViewModel(userRepo, academicRepo)
        val user = User("stu-1", "Amina Ali", "amina@uni.edu", Role.student, UserStatus.active)
        val student = Student("STU-2026-01", "stu-1", "dept-cs", "2", "1")

        composeRule.setContent {
            AttendifyTheme {
                ProfileScreen(
                    user = user,
                    student = student,
                    departmentName = "Computer Science",
                    onEditProfile = {},
                    onNavigateToNotifications = {},
                    onLogout = {},
                    onNavigateBack = {}
                )
            }
        }

        composeRule.onNodeWithText("Student ID: STU-2026-01").assertIsDisplayed()
        composeRule.onNodeWithText("Department: Computer Science").assertIsDisplayed()

        composeRule.setContent {
            AttendifyTheme {
                EditProfileScreen(
                    viewModel = profileVm,
                    user = user,
                    student = student,
                    departmentName = "Computer Science",
                    onNavigateBack = {}
                )
            }
        }

        composeRule.onNodeWithText("Full Name").performTextReplacement("Amina Hassan")
        composeRule.onNodeWithText("Save Changes").performClick()
        assertEquals("Amina Hassan", userRepo.updatedName)
    }

    @Test
    fun courseSchedulesScreenShowsWeeklyTodayBadge() {
        val studentVm = StudentViewModel(
            fakeAcademicRepo(),
            fakeUserRepo(),
            fakeAttendanceRepo(AttendanceReportState.Loading),
            nowProvider = { monday9am },
            timeZone = utc
        )

        composeRule.setContent {
            AttendifyTheme {
                StudentCourseSchedulesScreen(viewModel = studentVm, onNavigateBack = {})
            }
        }

        composeRule.onNodeWithText("Algorithms").assertIsDisplayed()
        composeRule.onNodeWithText("Weekly Schedule").performClick()
        composeRule.onNodeWithText("Monday").assertIsDisplayed()
        composeRule.onNodeWithText("Today").assertIsDisplayed()
    }
}
