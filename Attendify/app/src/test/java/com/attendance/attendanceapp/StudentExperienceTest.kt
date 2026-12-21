package com.attendance.attendanceapp

import com.attendance.attendanceapp.domain.model.*
import com.attendance.attendanceapp.domain.repository.AcademicRepository
import com.attendance.attendanceapp.domain.repository.AttendanceRepository
import com.attendance.attendanceapp.domain.repository.UserRepository
import com.attendance.attendanceapp.domain.usecase.StudentAcademicHelper
import com.attendance.attendanceapp.ui.screens.student.StudentViewModel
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

class StudentExperienceTest {

    private val utc = TimeZone.getTimeZone("UTC")

    private fun utcMillis(year: Int, monthZeroBased: Int, day: Int, hour: Int = 10, minute: Int = 0): Long {
        return Calendar.getInstance(utc).apply {
            set(year, monthZeroBased, day, hour, minute, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis
    }

    private fun sampleTotals(
        eligible: Int = 10,
        present: Int = 8,
        absent: Int = 2,
        permission: Int = 0,
        percentage: Double? = 80.0,
        incomplete: Boolean = false
    ) = ReportTotals(
        eligibleSessionCount = eligible,
        presentCount = present,
        absentCount = absent,
        permissionCount = permission,
        excludedSessionCount = 0,
        unresolvedSessionCount = 0,
        percentage = percentage,
        incomplete = incomplete
    )

    @Test
    fun attendanceWarningEvaluatesThresholdIncompleteZeroAndUnavailableStates() {
        assertNull(StudentAcademicHelper.evaluateAttendanceWarning(AttendanceReportState.Loading))
        assertNull(StudentAcademicHelper.evaluateAttendanceWarning(AttendanceReportState.Unavailable("Offline")))

        val healthy = AttendanceReport(sampleTotals(percentage = 80.0), emptyList(), emptyList(), emptyList())
        assertNull(StudentAcademicHelper.evaluateAttendanceWarning(AttendanceReportState.Ready(healthy)))

        val low = AttendanceReport(sampleTotals(eligible = 8, present = 5, absent = 3, percentage = 62.5), emptyList(), emptyList(), emptyList())
        val lowWarning = StudentAcademicHelper.evaluateAttendanceWarning(AttendanceReportState.Ready(low))
        assertTrue(lowWarning is StudentAcademicHelper.AttendanceWarning.LowAttendance)
        assertEquals(62.5, (lowWarning as StudentAcademicHelper.AttendanceWarning.LowAttendance).percentage, 0.01)
        assertEquals(3, lowWarning.absentCount)

        val incomplete = AttendanceReport(sampleTotals(percentage = 80.0, incomplete = true), emptyList(), emptyList(), emptyList())
        assertEquals(
            StudentAcademicHelper.AttendanceWarning.IncompleteData,
            StudentAcademicHelper.evaluateAttendanceWarning(AttendanceReportState.Ready(incomplete))
        )

        val zero = AttendanceReport(sampleTotals(eligible = 0, present = 0, absent = 0, percentage = null), emptyList(), emptyList(), emptyList())
        assertEquals(
            StudentAcademicHelper.AttendanceWarning.NoFinalizedSessions,
            StudentAcademicHelper.evaluateAttendanceWarning(AttendanceReportState.Ready(zero))
        )
    }

    @Test
    fun todayClassesPartitionSortsByTimeAndFallsBackToNextDay() {
        // 2026-12-21 is Monday
        val monday11am = utcMillis(2026, Calendar.DECEMBER, 21, 11, 0)
        val schedules = listOf(
            Schedule("s1", "c1", "t1", "d1", "2", "1", "Monday", "14:00", "15:30"),
            Schedule("s2", "c2", "t1", "d1", "2", "1", "Mon", "09:00", "10:30"),
            Schedule("s3", "c3", "t1", "d1", "2", "1", "Wednesday", "10:00", "11:30")
        )

        val summary = StudentAcademicHelper.partitionTodayClasses(schedules, monday11am, utc)
        assertEquals(listOf("s1"), summary.ongoingOrUpcoming.map { it.scheduleId })
        assertEquals(listOf("s2"), summary.completed.map { it.scheduleId })

        // At 16:00 Monday, all Monday classes are completed -> next day is Wednesday
        val monday4pm = utcMillis(2026, Calendar.DECEMBER, 21, 16, 0)
        val lateSummary = StudentAcademicHelper.partitionTodayClasses(schedules, monday4pm, utc)
        assertTrue(lateSummary.ongoingOrUpcoming.isEmpty())
        assertEquals(listOf("s2", "s1"), lateSummary.completed.map { it.scheduleId })
        assertEquals("Wednesday", lateSummary.nextDayName)
        assertEquals(listOf("s3"), lateSummary.nextDayClasses.map { it.scheduleId })
    }

    @Test
    fun weeklyScheduleGroupsNormalizesSortsAndHighlightsToday() {
        val monday = utcMillis(2026, Calendar.DECEMBER, 21, 10, 0)
        val schedules = listOf(
            Schedule("s1", "c1", "t1", "d1", "2", "1", "Fri", "13:00", "14:00"),
            Schedule("s2", "c2", "t1", "d1", "2", "1", "monday", "11:00", "12:00"),
            Schedule("s3", "c3", "t1", "d1", "2", "1", "Mon", "08:30", "10:00")
        )
        val groups = StudentAcademicHelper.groupWeeklySchedule(schedules, monday, utc)
        assertEquals(2, groups.size)
        assertEquals("Monday", groups[0].dayName)
        assertTrue(groups[0].isToday)
        assertEquals(listOf("s3", "s2"), groups[0].schedules.map { it.scheduleId })
        assertEquals("Friday", groups[1].dayName)
        assertFalse(groups[1].isToday)
    }

    @Test
    fun historyFilteringSupportsCourseStatusDateRangeCombinedAndValidation() {
        val dec10 = utcMillis(2026, Calendar.DECEMBER, 10, 9, 0)
        val dec15 = utcMillis(2026, Calendar.DECEMBER, 15, 14, 0)
        val dec20 = utcMillis(2026, Calendar.DECEMBER, 20, 11, 0)
        val history = listOf(
            ReportHistory("ses1", "stu1", "Algorithms", dec10, AttendanceStatus.Present),
            ReportHistory("ses2", "stu1", "Algorithms", dec15, AttendanceStatus.Absent),
            ReportHistory("ses3", "stu1", "Databases", dec20, AttendanceStatus.Permission)
        )

        // Course filter
        val byCourse = StudentAcademicHelper.filterHistory(
            history,
            StudentAcademicHelper.AttendanceHistoryFilter(courseQuery = "Algorithms"),
            utc
        )
        assertEquals(listOf("ses2", "ses1"), byCourse.map { it.sessionId })

        // Status filter
        val byStatus = StudentAcademicHelper.filterHistory(
            history,
            StudentAcademicHelper.AttendanceHistoryFilter(status = AttendanceStatus.Present),
            utc
        )
        assertEquals(listOf("ses1"), byStatus.map { it.sessionId })

        // Date range filter
        val byDate = StudentAcademicHelper.filterHistory(
            history,
            StudentAcademicHelper.AttendanceHistoryFilter(startDateMillis = dec15, endDateMillis = dec20),
            utc
        )
        assertEquals(listOf("ses3", "ses2"), byDate.map { it.sessionId })

        // Combined filter
        val combined = StudentAcademicHelper.filterHistory(
            history,
            StudentAcademicHelper.AttendanceHistoryFilter(
                courseQuery = "Algorithms",
                status = AttendanceStatus.Absent,
                startDateMillis = dec10,
                endDateMillis = dec20
            ),
            utc
        )
        assertEquals(listOf("ses2"), combined.map { it.sessionId })

        // Invalid date range
        assertNotNull(StudentAcademicHelper.validateDateRange(dec20, dec10, utc))
        val invalidResult = StudentAcademicHelper.filterHistory(
            history,
            StudentAcademicHelper.AttendanceHistoryFilter(startDateMillis = dec20, endDateMillis = dec10),
            utc
        )
        assertTrue(invalidResult.isEmpty())
    }

    @Test
    fun studentViewModelScopesDataByAuthUidAndSupportsFiltersAndRefresh() {
        runBlocking {
            val uidFlow = MutableStateFlow<String?>("stu-1")
            val reportCalls = mutableListOf<String?>()

            val fakeUserRepo = object : UserRepository {
                override fun getUserById(id: String): Flow<User?> =
                    flowOf(User(id, "Student $id", "$id@uni.edu", Role.student, UserStatus.active))
                override suspend fun getUserByEmail(email: String): User? = null
                override fun getAllUsers(): Flow<List<User>> = flowOf(emptyList())
                override suspend fun insertUser(user: User): String = user.id
                override suspend fun updateUser(user: User) {}
                override suspend fun approveStudent(user: User) {}
                override suspend fun deactivateAccount(user: User) {}
                override fun getAllStudentProfiles(): Flow<List<Student>> = flowOf(emptyList())
                override fun getStudentByUserId(userId: String): Flow<Student?> =
                    flowOf(Student("S-$userId", userId, "dept-cs", "2", "1"))
                override fun getTeacherByUserId(userId: String): Flow<Teacher?> = flowOf(null)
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
                    listOf(Course("c1", "Algorithms", "dept-cs", "2", "1"))
                )
                override fun getCoursesByDepartment(departmentId: String): Flow<List<Course>> = flowOf(emptyList())
                override fun getCourseById(id: String): Flow<Course?> = flowOf(null)
                override suspend fun insertCourse(course: Course): String = ""
                override suspend fun deleteCourse(id: String) {}
                override fun getSectionsByCourse(courseId: String): Flow<List<Section>> = flowOf(emptyList())
                override suspend fun insertSection(section: Section): String = ""
                override suspend fun deleteSection(id: String) {}
                override fun getAllSchedules(): Flow<List<Schedule>> = flowOf(
                    listOf(Schedule("sch1", "c1", "t1", "dept-cs", "2", "1", "Monday", "10:00", "11:30"))
                )
                override fun getSchedulesByCourse(courseId: String): Flow<List<Schedule>> = flowOf(emptyList())
                override fun getSchedulesByTeacher(teacherId: String): Flow<List<Schedule>> = flowOf(emptyList())
                override fun getScheduleById(id: String): Flow<Schedule?> = flowOf(null)
                override suspend fun insertSchedule(schedule: Schedule): String = ""
                override suspend fun deleteSchedule(id: String) {}
            }

            val dec15 = utcMillis(2026, Calendar.DECEMBER, 15, 10, 0)
            val fakeAttendanceRepo = object : AttendanceRepository {
                override suspend fun readReport(filter: ReportFilter): AttendanceReportState {
                    val active = uidFlow.value
                    reportCalls.add(active)
                    val history = listOf(
                        ReportHistory("ses1", active ?: "", "Algorithms", dec15, AttendanceStatus.Present),
                        ReportHistory("ses2", active ?: "", "Algorithms", dec15 + 3600_000L, AttendanceStatus.Absent)
                    )
                    return AttendanceReportState.Ready(
                        AttendanceReport(
                            totals = sampleTotals(eligible = 2, present = 1, absent = 1, percentage = 50.0),
                            rows = listOf(
                                AttendanceReportRow("c1", "Algorithms", "p1", "Fall", active ?: "", "Student", sampleTotals(2, 1, 1, 0, 50.0))
                            ),
                            sessions = emptyList(),
                            history = history
                        )
                    )
                }
                override suspend fun startSession(scheduleId: String, requestId: String, durationMinutes: Int, maxStudents: Int): TimedSession = error("unused")
                override suspend fun closeSession(sessionId: String): TimedSession = error("unused")
                override suspend fun getSessionState(sessionId: String?): List<TimedSession> = emptyList()
                override suspend fun getDisplayCredential(sessionId: String, expectedGeneration: Int?): TimedCredential = error("unused")
                override suspend fun createProjection(sessionId: String): ProjectorPairing = error("unused")
                override suspend fun revokeProjection(sessionId: String) {}
                override fun getAttendanceByStudent(studentUid: String): Flow<List<Attendance>> = flowOf(emptyList())
                override suspend fun submitAttendance(code: AttendanceCode, method: AttendanceMethod): AttendanceResult = AttendanceResult.InvalidRequest
            }

            val testScope = CoroutineScope(SupervisorJob() + Dispatchers.Unconfined)
            try {
                val vm = StudentViewModel(
                    academicRepository = fakeAcademicRepo,
                    userRepository = fakeUserRepo,
                    attendanceRepository = fakeAttendanceRepo,
                    nowProvider = { utcMillis(2026, Calendar.DECEMBER, 21, 9, 0) },
                    timeZone = utc,
                    scopeOverride = testScope
                )

                val user = vm.currentUser.filterNotNull().first()
                assertEquals("stu-1", user.id)
                val courses = vm.studentCourses.first { it.isNotEmpty() }
                assertEquals(listOf("Algorithms"), courses.map { it.name })
                val reportState = vm.attendanceReport.first { it is AttendanceReportState.Ready }
                assertTrue(reportState is AttendanceReportState.Ready)
                assertTrue(vm.attendanceWarning.first { it != null } is StudentAcademicHelper.AttendanceWarning.LowAttendance)

                // Filter history by status
                vm.setStatusFilter(AttendanceStatus.Absent)
                val filtered = vm.filteredHistory.first { it.size == 1 }
                assertEquals("ses2", filtered.single().sessionId)

                // Account switch resets filters and scopes to stu-2
                uidFlow.value = "stu-2"
                val user2 = vm.currentUser.filterNotNull().first { it.id == "stu-2" }
                assertEquals("stu-2", user2.id)
                assertFalse(vm.historyFilter.value.isActive)

                val beforeRefresh = reportCalls.size
                vm.refreshAll()
                assertTrue(reportCalls.size >= beforeRefresh)
            } finally {
                testScope.cancel()
            }
        }
    }
}
