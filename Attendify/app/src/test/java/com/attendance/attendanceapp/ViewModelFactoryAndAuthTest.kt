package com.attendance.attendanceapp

import com.attendance.attendanceapp.domain.model.Role
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.domain.model.UserStatus
import com.attendance.attendanceapp.domain.repository.AcademicRepository
import com.attendance.attendanceapp.domain.repository.AttendanceRepository
import com.attendance.attendanceapp.domain.repository.NotificationRepository
import com.attendance.attendanceapp.domain.repository.UserRepository
import com.attendance.attendanceapp.ui.ViewModelFactory
import com.attendance.attendanceapp.ui.screens.auth.AuthViewModel
import com.attendance.attendanceapp.ui.screens.common.ProfileViewModel
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.take
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.lang.reflect.Proxy

class ViewModelFactoryAndAuthTest {

    @Suppress("UNCHECKED_CAST")
    private fun <T> stubInterface(
        clazz: Class<T>,
        authFlow: Flow<String?> = emptyFlow(),
        userById: (String) -> Flow<User?> = { emptyFlow() }
    ): T {
        return Proxy.newProxyInstance(clazz.classLoader, arrayOf(clazz)) { _, method, args ->
            when {
                method.name == "observeAuthUid" -> authFlow
                method.name == "getUserById" && args?.size == 1 -> userById(args[0] as String)
                method.returnType == Flow::class.java -> emptyFlow<Any?>()
                else -> null
            }
        } as T
    }

    @Test
    fun authUidCallbackFlowEmitsChangesAndCleansUpOnCancel() = runBlocking {
        var listenerRemoved = false
        var emitUid: ((String?) -> Unit)? = null
        val authFlow: Flow<String?> = callbackFlow {
            emitUid = { uid -> trySend(uid) }
            trySend("uid-1")
            awaitClose { listenerRemoved = true }
        }.distinctUntilChanged()

        val emissions = mutableListOf<String?>()
        val job = launch {
            authFlow.take(3).toList(emissions)
        }
        while (emitUid == null) {
            kotlinx.coroutines.yield()
        }
        emitUid?.invoke("uid-1") // duplicate suppressed by distinctUntilChanged
        emitUid?.invoke("uid-2")
        emitUid?.invoke(null) // sign-out
        job.join()

        assertEquals(listOf("uid-1", "uid-2", null), emissions)
        assertTrue(listenerRemoved)
    }

    @Test
    fun viewModelFactoryCreatesAuthProfileAndNotificationViewModelsAndRejectsBaseViewModel() {
        val factory = ViewModelFactory(
            userRepository = stubInterface(UserRepository::class.java),
            academicRepository = stubInterface(AcademicRepository::class.java),
            attendanceRepository = stubInterface(AttendanceRepository::class.java),
            notificationRepository = stubInterface(NotificationRepository::class.java)
        )

        val authVm = factory.create(AuthViewModel::class.java)
        val profileVm = factory.create(ProfileViewModel::class.java)
        val notificationVm = factory.create(com.attendance.attendanceapp.ui.screens.common.NotificationViewModel::class.java)
        assertNotNull(authVm)
        assertEquals(AuthViewModel::class.java, authVm.javaClass)
        assertEquals(ProfileViewModel::class.java, profileVm.javaClass)
        assertEquals(com.attendance.attendanceapp.ui.screens.common.NotificationViewModel::class.java, notificationVm.javaClass)

        assertThrows(IllegalArgumentException::class.java) {
            factory.create(androidx.lifecycle.ViewModel::class.java)
        }
    }

    @Test
    fun profileViewModelReactsToAuthUidSwitchAndSignOut() = runBlocking {
        val uidFlow = MutableStateFlow<String?>("u1")
        val users = mapOf(
            "u1" to User("u1", "Alice", "a@test", Role.student, UserStatus.active),
            "u2" to User("u2", "Bob", "b@test", Role.teacher, UserStatus.active)
        )
        val repo = stubInterface(
            UserRepository::class.java,
            authFlow = uidFlow,
            userById = { id -> flowOf(users[id]) }
        )
        val vm = ProfileViewModel(repo, stubInterface(AcademicRepository::class.java))
        val observed = mutableListOf<User?>()
        val job = launch { vm.currentUserFlow.take(3).toList(observed) }

        while (observed.size < 1) kotlinx.coroutines.yield()
        uidFlow.value = "u2"
        while (observed.size < 2) kotlinx.coroutines.yield()
        uidFlow.value = null
        job.join()

        assertEquals("u1", observed[0]?.id)
        assertEquals("u2", observed[1]?.id)
        assertNull(observed[2])
    }

    @Test
    fun attendanceSubmissionIgnoresLateResultAfterAccountChange() = runBlocking {
        var sendInvoked = false
        var submission: com.attendance.attendanceapp.domain.model.AttendanceSubmission? = null
        submission = com.attendance.attendanceapp.domain.model.AttendanceSubmission { _, _ ->
            sendInvoked = true
            submission?.resetForAccountChange()
            com.attendance.attendanceapp.domain.model.AttendanceResult.Confirmed(
                com.attendance.attendanceapp.domain.model.AttendanceReceipt(
                    id = "rec-1",
                    sessionId = "sess-1",
                    studentUid = "u1",
                    courseId = "course-1",
                    timestamp = 1_000L
                )
            )
        }
        submission.submit("ATTENDIFY2.test.1.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", com.attendance.attendanceapp.domain.model.AttendanceMethod.QR)
        assertTrue(sendInvoked)
        assertEquals(com.attendance.attendanceapp.domain.model.AttendanceResult.Ready, submission.state.value)
    }

    @Test
    fun reportLoaderResetsFilterAndIsolatesAccountsOnUidSwitch() = runBlocking {
        val uidFlow = MutableStateFlow<String?>("u1")
        val seenFilters = mutableListOf<Pair<String?, com.attendance.attendanceapp.domain.model.ReportFilter>>()
        val attendanceRepo = Proxy.newProxyInstance(
            AttendanceRepository::class.java.classLoader,
            arrayOf(AttendanceRepository::class.java)
        ) { _, method, args ->
            when {
                method.name == "readReport" -> {
                    val filter = args?.get(0) as com.attendance.attendanceapp.domain.model.ReportFilter
                    val activeUid = uidFlow.value
                    seenFilters += activeUid to filter
                    com.attendance.attendanceapp.domain.model.AttendanceReportState.Unavailable("report-${activeUid}-${filter.courseId}")
                }
                method.returnType == Flow::class.java -> emptyFlow<Any?>()
                else -> null
            }
        } as AttendanceRepository

        val loader = com.attendance.attendanceapp.ui.screens.common.ReportLoader(attendanceRepo)
        loader.select(courseId = "CS101", periodId = "P1")

        @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
        val scopedReports = uidFlow.flatMapLatest { uid ->
            if (uid.isNullOrBlank()) kotlinx.coroutines.flow.flowOf(
                com.attendance.attendanceapp.domain.model.AttendanceReportState.Unavailable("signed-out")
            ) else loader.reports
        }

        val emissions = mutableListOf<com.attendance.attendanceapp.domain.model.AttendanceReportState>()
        val job = launch { scopedReports.take(5).toList(emissions) }

        while (emissions.size < 2) kotlinx.coroutines.yield()
        loader.reset()
        uidFlow.value = "u2"
        while (emissions.size < 4) kotlinx.coroutines.yield()
        uidFlow.value = null
        job.join()

        assertEquals(
            com.attendance.attendanceapp.domain.model.AttendanceReportState.Unavailable("report-u1-CS101"),
            emissions[1]
        )
        assertEquals(
            com.attendance.attendanceapp.domain.model.AttendanceReportState.Loading,
            emissions[2]
        )
        assertEquals(
            com.attendance.attendanceapp.domain.model.AttendanceReportState.Unavailable("report-u2-null"),
            emissions[3]
        )
        assertEquals(
            com.attendance.attendanceapp.domain.model.AttendanceReportState.Unavailable("signed-out"),
            emissions[4]
        )
        assertTrue(seenFilters.any { it.first == "u2" && it.second.courseId == null })
    }

    @Test
    fun attendanceSubmissionDoesNotRetryAfterAccountChange() = runBlocking {
        var calls = 0
        var submission: com.attendance.attendanceapp.domain.model.AttendanceSubmission? = null
        submission = com.attendance.attendanceapp.domain.model.AttendanceSubmission { _, _ ->
            calls++
            submission?.resetForAccountChange()
            com.attendance.attendanceapp.domain.model.AttendanceResult.NetworkFailure
        }
        submission.submit("ATTENDIFY2.test.1.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", com.attendance.attendanceapp.domain.model.AttendanceMethod.QR)
        submission.retry()
        assertEquals(1, calls)
        assertEquals(com.attendance.attendanceapp.domain.model.AttendanceResult.Ready, submission.state.value)
    }

    @Test
    fun academicCohortMatcherHandlesIdsNamesBlanksAndScheduledOverrides() {
        val depts = listOf(
            com.attendance.attendanceapp.domain.model.Department("d-cs", "Computer Science"),
            com.attendance.attendanceapp.domain.model.Department("d-ee", "Electrical Engineering")
        )
        val student = com.attendance.attendanceapp.domain.model.Student(
            userId = "u1",
            studentId = "S001",
            departmentId = "d-cs",
            year = "Year 2",
            semester = "1"
        )
        val matchingSchedule = com.attendance.attendanceapp.domain.model.Schedule(
            scheduleId = "sch-1",
            courseId = "c-1",
            teacherId = "t-1",
            departmentId = "Computer Science",
            year = "2",
            semester = "1",
            dayOfWeek = "Monday",
            startTime = "09:00",
            endTime = "10:00"
        )
        val mismatchedSchedule = matchingSchedule.copy(scheduleId = "sch-2", departmentId = "d-ee")
        val blankDeptStudent = student.copy(departmentId = "   ")

        assertEquals(
            listOf(matchingSchedule),
            com.attendance.attendanceapp.domain.usecase.AcademicCohortMatcher.filterSchedules(
                listOf(matchingSchedule, mismatchedSchedule),
                student,
                depts
            )
        )
        assertEquals(
            emptyList<com.attendance.attendanceapp.domain.model.Schedule>(),
            com.attendance.attendanceapp.domain.usecase.AcademicCohortMatcher.filterSchedules(
                listOf(matchingSchedule),
                blankDeptStudent,
                depts
            )
        )

        val scheduledCourse = com.attendance.attendanceapp.domain.model.Course(
            id = "c-1",
            name = "Algorithms",
            departmentId = "d-ee",
            year = "4",
            semester = "2"
        )
        assertEquals(
            listOf(scheduledCourse),
            com.attendance.attendanceapp.domain.usecase.AcademicCohortMatcher.filterCourses(
                listOf(scheduledCourse),
                student,
                depts,
                scheduledCourseIds = setOf("c-1")
            )
        )
    }

    @Test
    fun notificationViewModelReactsToUidSwitchAndSignOut() = runBlocking {
        val uidFlow = MutableStateFlow<String?>("u1")
        val users = mapOf(
            "u1" to User("u1", "Alice", "a@test", Role.student, UserStatus.active),
            "u2" to User("u2", "Bob", "b@test", Role.teacher, UserStatus.active)
        )
        val n1 = com.attendance.attendanceapp.domain.model.Notification("n1", "u1", "M1", "T1", "info", false, 1L)
        val n2 = com.attendance.attendanceapp.domain.model.Notification("n2", "u2", "M2", "T2", "info", false, 2L)

        val userRepo = stubInterface(
            UserRepository::class.java,
            authFlow = uidFlow,
            userById = { id -> flowOf(users[id]) }
        )
        val notificationRepo = Proxy.newProxyInstance(
            NotificationRepository::class.java.classLoader,
            arrayOf(NotificationRepository::class.java)
        ) { _, method, args ->
            when {
                method.name == "getNotificationsByUser" -> {
                    val uid = args?.get(0) as String
                    flowOf(if (uid == "u1") listOf(n1) else listOf(n2))
                }
                method.returnType == Flow::class.java -> emptyFlow<Any?>()
                else -> null
            }
        } as NotificationRepository

        val vm = com.attendance.attendanceapp.ui.screens.common.NotificationViewModel(notificationRepo, userRepo)
        val observed = mutableListOf<List<com.attendance.attendanceapp.domain.model.Notification>>()
        val job = launch { vm.notificationsFlow.take(5).toList(observed) }

        while (observed.size < 2) kotlinx.coroutines.yield()
        uidFlow.value = "u2"
        while (observed.size < 4) kotlinx.coroutines.yield()
        uidFlow.value = null
        job.join()

        assertEquals(listOf(n1), observed[1])
        assertEquals(emptyList<com.attendance.attendanceapp.domain.model.Notification>(), observed[2])
        assertEquals(listOf(n2), observed[3])
        assertEquals(emptyList<com.attendance.attendanceapp.domain.model.Notification>(), observed[4])
    }
}
