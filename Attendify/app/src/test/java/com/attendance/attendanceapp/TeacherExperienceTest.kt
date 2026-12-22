package com.attendance.attendanceapp

import com.attendance.attendanceapp.domain.model.*
import com.attendance.attendanceapp.domain.repository.AcademicRepository
import com.attendance.attendanceapp.domain.repository.AttendanceRepository
import com.attendance.attendanceapp.domain.repository.NotificationRepository
import com.attendance.attendanceapp.domain.repository.UserRepository
import com.attendance.attendanceapp.domain.usecase.TeacherAcademicHelper
import com.attendance.attendanceapp.ui.screens.teacher.ScheduleWithDetails
import com.attendance.attendanceapp.ui.screens.teacher.TeacherSessions
import com.attendance.attendanceapp.ui.screens.teacher.TeacherUiState
import com.attendance.attendanceapp.ui.screens.teacher.TeacherViewModel
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test
import java.util.Calendar
import java.util.TimeZone

class TeacherExperienceTest {

    private val utc = TimeZone.getTimeZone("UTC")

    private fun utcMillis(year: Int, monthZeroBased: Int, day: Int, hour: Int = 10, minute: Int = 0): Long {
        return Calendar.getInstance(utc).apply {
            set(year, monthZeroBased, day, hour, minute, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis
    }

    private fun detailed(
        id: String,
        courseId: String,
        courseName: String,
        day: String,
        start: String,
        end: String
    ) = ScheduleWithDetails(
        schedule = Schedule(id, courseId, "t1", "dept-cs", "2", "1", day, start, end),
        courseName = courseName,
        deptName = "Computer Science"
    )

    @Test
    fun teacherSchedulePartitionAndWeeklyGroupingSortAndHighlightToday() {
        val monday11am = utcMillis(2026, Calendar.DECEMBER, 21, 11, 0)
        val list = listOf(
            detailed("s1", "c1", "Algorithms", "Monday", "14:00", "15:30"),
            detailed("s2", "c2", "Databases", "Mon", "09:00", "10:30"),
            detailed("s3", "c3", "Networks", "Wed", "10:00", "11:30")
        )

        val today = TeacherAcademicHelper.partitionTodayClasses(list, monday11am, utc)
        assertEquals(listOf("s1"), today.ongoingOrUpcoming.map { it.schedule.scheduleId })
        assertEquals(listOf("s2"), today.completed.map { it.schedule.scheduleId })

        val monday4pm = utcMillis(2026, Calendar.DECEMBER, 21, 16, 0)
        val afterClasses = TeacherAcademicHelper.partitionTodayClasses(list, monday4pm, utc)
        assertTrue(afterClasses.ongoingOrUpcoming.isEmpty())
        assertEquals("Wednesday", afterClasses.nextDayName)
        assertEquals(listOf("s3"), afterClasses.nextDayClasses.map { it.schedule.scheduleId })

        val weekly = TeacherAcademicHelper.groupWeeklySchedule(list, monday11am, utc)
        assertEquals(2, weekly.size)
        assertEquals("Monday", weekly[0].dayName)
        assertTrue(weekly[0].isToday)
        assertEquals(listOf("s2", "s1"), weekly[0].schedules.map { it.schedule.scheduleId })
        assertEquals("Wednesday", weekly[1].dayName)
        assertFalse(weekly[1].isToday)
    }

    @Test
    fun memberFilteringAndSessionDateFilteringWorkCorrectly() {
        val members = listOf(
            ReportMember("Amina Ali", "Present", "Present"),
            ReportMember("Bilal Omar", "Absent", null),
            ReportMember("Chidi Eze", "excluded", "Permission"),
            ReportMember("Dana Noor", "unresolved", null)
        )

        assertEquals(1, TeacherAcademicHelper.filterMembers(members, "amina", null).size)
        assertEquals(1, TeacherAcademicHelper.filterMembers(members, "", "Absent").size)
        assertEquals(1, TeacherAcademicHelper.filterMembers(members, "", "Pending").size)
        assertEquals(1, TeacherAcademicHelper.filterMembers(members, "", "Unverified").size)

        val dec10 = utcMillis(2026, Calendar.DECEMBER, 10, 9, 0)
        val dec18 = utcMillis(2026, Calendar.DECEMBER, 18, 12, 0)
        val totals = ReportTotals(1, 1, 0, 0, 0, 0, 100.0, false)
        val sessions = listOf(
            SessionReport("ses1", "Algorithms", dec10, "finalized", 1, totals, emptyList()),
            SessionReport("ses2", "Databases", dec18, "finalized", 1, totals, emptyList())
        )

        val filtered = TeacherAcademicHelper.filterSessionsByDate(sessions, dec18, dec18, utc)
        assertEquals(listOf("ses2"), filtered.map { it.id })
        assertTrue(TeacherAcademicHelper.filterSessionsByDate(sessions, dec18, dec10, utc).isEmpty())
    }

    @Test
    fun teacherViewModelScopesDataPreventsDuplicateSessionActionsAndResetsOnAccountSwitch() {
        runBlocking {
            val uidFlow = MutableStateFlow<String?>("t-1")
            val startDeferred = CompletableDeferred<TimedSession>()
            var startCalls = 0
            var closeCalls = 0

            val fakeUserRepo = object : UserRepository {
                override fun getUserById(id: String): Flow<User?> =
                    flowOf(User(id, "Prof $id", "$id@uni.edu", Role.teacher, UserStatus.active))
                override suspend fun getUserByEmail(email: String): User? = null
                override fun getAllUsers(): Flow<List<User>> = flowOf(emptyList())
                override suspend fun insertUser(user: User): String = user.id
                override suspend fun updateUser(user: User) {}
                override suspend fun approveStudent(user: User) {}
                override suspend fun deactivateAccount(user: User) {}
                override fun getAllStudentProfiles(): Flow<List<Student>> = flowOf(emptyList())
                override fun getStudentByUserId(userId: String): Flow<Student?> = flowOf(null)
                override fun getTeacherByUserId(userId: String): Flow<Teacher?> =
                    flowOf(Teacher("T-$userId", userId, "dept-cs", "Systems"))
                override suspend fun updateStudent(student: Student) {}
                override suspend fun updateTeacher(teacher: Teacher) {}
                override fun observeAuthUid(): Flow<String?> = uidFlow
                override suspend fun signIn(email: String, password: String): Result<User> = error("unused")
                override suspend fun signUp(user: User, password: String, student: Student?): Result<User> = error("unused")
                override suspend fun signOut() {}
                override suspend fun getCurrentUser(): User? = null
                override fun getUsersByRole(role: Role): Flow<List<User>> = flowOf(emptyList())
                override suspend fun sendPasswordResetEmail(email: String): Result<Unit> = Result.success(Unit)
                override suspend fun reauthenticate(password: String): Result<Unit> = Result.success(Unit)
                override suspend fun updatePassword(newPassword: String): Result<Unit> = Result.success(Unit)
            }

            val fakeAcademicRepo = object : AcademicRepository {
                override val scheduleSyncError: StateFlow<String?> = MutableStateFlow(null)
                override suspend fun getAcademicRelationships(): List<AcademicRelationship> = emptyList()
                override fun getAllDepartments(): Flow<List<Department>> = flowOf(listOf(Department("dept-cs", "Computer Science")))
                override fun getDepartmentById(id: String): Flow<Department?> = flowOf(null)
                override suspend fun insertDepartment(department: Department): String = ""
                override suspend fun deleteDepartment(id: String) {}
                override fun getAllCourses(): Flow<List<Course>> = flowOf(
                    listOf(
                        Course("c1", "Algorithms", "dept-cs", "2", "1"),
                        Course("c2", "Other Teacher Course", "dept-cs", "2", "1")
                    )
                )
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
                    if (teacherId == "t-1") flowOf(listOf(Schedule("sch1", "c1", "t-1", "dept-cs", "2", "1", "Monday", "10:00", "11:30")))
                    else flowOf(listOf(Schedule("sch2", "c2", "t-2", "dept-cs", "2", "1", "Tuesday", "10:00", "11:30")))
                override fun getScheduleById(id: String): Flow<Schedule?> = flowOf(null)
                override suspend fun insertSchedule(schedule: Schedule): String = ""
                override suspend fun deleteSchedule(id: String) {}
            }

            val fakeAttendanceRepo = object : AttendanceRepository {
                override suspend fun readReport(filter: ReportFilter): AttendanceReportState =
                    AttendanceReportState.Ready(
                        AttendanceReport(ReportTotals(1, 1, 0, 0, 0, 0, 100.0, false), emptyList(), emptyList(), emptyList())
                    )
                override suspend fun startSession(scheduleId: String, requestId: String, durationMinutes: Int, maxStudents: Int): TimedSession {
                    startCalls++
                    return startDeferred.await()
                }
                override suspend fun closeSession(sessionId: String): TimedSession {
                    closeCalls++
                    return TimedSession(
                        Session(sessionId, "sch1", "", 1000L, false, 15, 0, "t-1", 2000L, SessionStatus.closed, "c1", 3),
                        1500L,
                        100L
                    )
                }
                override suspend fun getSessionState(sessionId: String?): List<TimedSession> = emptyList()
                override suspend fun getDisplayCredential(sessionId: String, expectedGeneration: Int?): TimedCredential = error("unused")
                override suspend fun createProjection(sessionId: String): ProjectorPairing = error("unused")
                override suspend fun revokeProjection(sessionId: String) {}
                override fun getAttendanceByStudent(studentUid: String): Flow<List<Attendance>> = flowOf(emptyList())
                override suspend fun submitAttendance(code: AttendanceCode, method: AttendanceMethod): AttendanceResult = AttendanceResult.InvalidRequest
            }

            val fakeNotifRepo = object : NotificationRepository {
                override fun getNotificationsByUser(userId: String, role: String): Flow<List<Notification>> = flowOf(emptyList())
                override fun getUnreadCount(userId: String, role: String): Flow<Int> = flowOf(0)
                override suspend fun insertNotification(notification: Notification) {}
                override suspend fun markAsRead(id: String) {}
            }

            val testScope = CoroutineScope(SupervisorJob() + Dispatchers.Unconfined)
            try {
                val vm = TeacherViewModel(
                    academicRepository = fakeAcademicRepo,
                    userRepository = fakeUserRepo,
                    attendanceRepository = fakeAttendanceRepo,
                    notificationRepository = fakeNotifRepo,
                    nowProvider = { utcMillis(2026, Calendar.DECEMBER, 21, 9, 0) },
                    timeZone = utc,
                    scopeOverride = testScope
                )

                val assigned = vm.assignedCourses.first { it.isNotEmpty() }
                assertEquals(listOf("c1"), assigned.map { it.id })

                // Duplicate startSession prevented while Loading
                vm.startSession("sch1", 15, 0)
                vm.startSession("sch1", 15, 0)
                assertEquals(1, startCalls)
                assertTrue(vm.uiState.value is TeacherUiState.Loading)

                startDeferred.complete(
                    TimedSession(
                        Session("ses-1", "sch1", "", 1000L, true, 15, 0, "t-1", 2000L, SessionStatus.active, "c1", 0),
                        1000L,
                        100L
                    )
                )
                assertTrue(vm.uiState.value is TeacherUiState.Success)

                vm.stopSession("ses-1")
                assertEquals(1, closeCalls)
                assertEquals(TeacherUiState.Finished("ses-1", SessionStatus.closed), vm.uiState.value)

                // Account switch resets state and isolates schedules
                uidFlow.value = "t-2"
                val assigned2 = vm.assignedCourses.first { it.any { c -> c.id == "c2" } }
                assertEquals(listOf("c2"), assigned2.map { it.id })
                assertEquals(TeacherUiState.Idle, vm.uiState.value)

                vm.refreshAll()
                assertFalse(vm.isRefreshing.value)
            } finally {
                testScope.cancel()
            }
        }
    }
}
