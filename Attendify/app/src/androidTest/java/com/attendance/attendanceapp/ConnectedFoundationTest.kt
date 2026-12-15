package com.attendance.attendanceapp

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.attendance.attendanceapp.data.local.db.FirebaseManager
import com.attendance.attendanceapp.data.remote.callDemoBackend
import com.attendance.attendanceapp.domain.model.AttendanceMethod
import com.attendance.attendanceapp.domain.model.AttendanceResult
import com.attendance.attendanceapp.domain.model.Role
import com.attendance.attendanceapp.domain.model.SessionStatus
import com.attendance.attendanceapp.domain.model.Student
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.domain.model.UserStatus
import com.attendance.attendanceapp.ui.navigation.Screen
import com.attendance.attendanceapp.ui.navigation.accountDestination
import com.google.firebase.FirebaseApp
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.Source
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withTimeout
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.util.UUID

@RunWith(AndroidJUnit4::class)
class ConnectedFoundationTest {
    @Test
    fun syntheticAccountsUseScopedDataAndTrustedApproval(): Unit = runBlocking {
        assumeTrue(InstrumentationRegistry.getArguments().getString("attendifyConnectedFixtures") == "true")
        val app = InstrumentationRegistry.getInstrumentation().targetContext.applicationContext as App
        check(app.packageName == "com.attendance.attendanceapp.emulator")
        check(FirebaseApp.getInstance().options.projectId == "demo-attendify")

        val fixture = JSONArray(File(app.cacheDir, "attendify-connected-fixtures.json").readText())
        val credentials = (0 until fixture.length()).associate { index ->
            val account = fixture.getJSONObject(index)
            account.getString("email") to account.getString("password")
        }
        val auth = FirebaseManager.auth
        val users = app.userRepository

        suspend fun login(email: String, role: Role, status: UserStatus, route: String): User {
            val account = users.signIn(email, credentials.getValue(email)).getOrThrow()
            check(account.role == role && account.status == status) { "Unexpected fixture role or status" }
            assertEquals(route, account.accountDestination())
            val context = callDemoBackend("accountContext", checkNotNull(auth.currentUser), JSONObject())
            assertEquals(account.id, context.getString("uid"))
            assertEquals(role.name, context.getString("role"))
            assertEquals(status.name, context.getString("status"))
            return account
        }

        withTimeout(150_000) {
            try {
                val department = callDemoBackend("registrationDepartments").getJSONArray("departments")
                    .getJSONObject(0).getString("id")

                val nonce = UUID.randomUUID().toString()
                val registered = users.signUp(
                    User(id = "", name = "Synthetic Registration", email = "$nonce@example.test",
                        role = Role.student, status = UserStatus.pending),
                    UUID.randomUUID().toString(),
                    Student("TEST-$nonce", "", department, "1", "1")
                ).getOrThrow()
                assertEquals("pending_approval", registered.accountDestination())
                assertEquals(registered.id, auth.currentUser?.uid)
                assertDenied { FirebaseManager.coursesCollection.get(Source.SERVER).await() }
                users.signOut()
                assertNull(auth.currentUser)

                val pending = login("pending@attendify.test", Role.student, UserStatus.pending, "pending_approval")
                assertDenied { FirebaseManager.coursesCollection.get(Source.SERVER).await() }
                val pendingActive = runCatching {
                    callDemoBackend("activeContext", checkNotNull(auth.currentUser), JSONObject())
                }
                assertTrue(pendingActive.isFailure)
                auth.signOut()

                val inactiveEmail = "inactive@attendify.test"
                val inactive = users.signIn(inactiveEmail, credentials.getValue(inactiveEmail))
                assertTrue(inactive.isFailure)
                assertEquals("This account is inactive.", inactive.exceptionOrNull()?.message)
                assertNull(auth.currentUser)
                val inactiveAuth = checkNotNull(auth.signInWithEmailAndPassword(
                    inactiveEmail, credentials.getValue(inactiveEmail)
                ).await().user)
                assertEquals("inactive", callDemoBackend("accountContext", inactiveAuth, JSONObject()).getString("status"))
                assertDenied { FirebaseManager.coursesCollection.get(Source.SERVER).await() }
                auth.signOut()

                val student = login("student01@attendify.test", Role.student, UserStatus.active, "student_graph")
                assertTrue(app.academicRepository.getAllCourses().first().isNotEmpty())
                assertTrue(app.academicRepository.getAllSchedules().first().isNotEmpty())
                val notification = app.notificationRepository.getNotificationsByUser(student.id).first().first()
                app.notificationRepository.markAsRead(notification.id)
                assertTrue(FirebaseManager.notificationsCollection.document(notification.id)
                    .get(Source.SERVER).await().getBoolean("isRead") == true)
                val records = app.attendanceRepository.getAttendanceByStudent(student.id).first()
                assertTrue(records.isNotEmpty() && records.all { it.studentId == student.id })
                assertDenied { FirebaseManager.usersCollection.document(pending.id).get(Source.SERVER).await() }
                assertTrue(runCatching { users.approveStudent(pending) }.isFailure)
                auth.signOut()

                val teacher = login("teacher1@attendify.test", Role.teacher, UserStatus.active, "teacher_graph")
                assertTrue(app.academicRepository.getAllCourses().first().isNotEmpty())
                val schedules = app.academicRepository.getSchedulesByTeacher(teacher.id).first()
                assertTrue(schedules.isNotEmpty() && schedules.all { it.teacherId == teacher.id })
                val repository = app.attendanceRepository
                val request = UUID.randomUUID().toString()
                val schedule = schedules.first().scheduleId
                val opened = repository.startSession(schedule, request, 5, 24).session
                assertEquals(teacher.id, opened.teacherUid)
                assertEquals(SessionStatus.active, opened.status)
                assertEquals(opened.id, repository.startSession(schedule, request, 5, 24).session.id)
                assertTrue(repository.getSessionState().any { it.session.id == opened.id })
                val original = repository.getDisplayCredential(opened.id)
                val attendanceCode = checkNotNull(com.attendance.attendanceapp.domain.model.AttendanceCode.parse(original.payload))
                auth.signOut()
                login("student01@attendify.test", Role.student, UserStatus.active, "student_graph")
                val confirmed = repository.submitAttendance(attendanceCode, AttendanceMethod.QR) as AttendanceResult.Confirmed
                auth.signOut()
                login("teacher1@attendify.test", Role.teacher, UserStatus.active, "teacher_graph")
                val rotated = repository.getDisplayCredential(opened.id, original.generation)
                assertEquals(original.generation + 1, rotated.generation)
                auth.signOut()
                login("student01@attendify.test", Role.student, UserStatus.active, "student_graph")
                val previous = repository.submitAttendance(attendanceCode, AttendanceMethod.MANUAL) as AttendanceResult.AlreadyRecorded
                assertEquals(confirmed.receipt, previous.receipt)
                val history = repository.getAttendanceByStudent(student.id).first { rows -> rows.any { it.sessionId == opened.id } }
                assertEquals(1, history.count { it.sessionId == opened.id })
                auth.signOut()
                login("teacher1@attendify.test", Role.teacher, UserStatus.active, "teacher_graph")
                assertEquals(SessionStatus.closed, repository.closeSession(opened.id).session.status)
                assertEquals(SessionStatus.closed, repository.getSessionState(opened.id).single().session.status)
                assertTrue(repository.getSessionState().none { it.session.id == opened.id })
                assertDenied { FirebaseManager.usersCollection.get(Source.SERVER).await() }
                auth.signOut()

                login("admin@attendify.test", Role.admin, UserStatus.active, Screen.AdminWebNotice.route)
                assertTrue(users.getUsersByRole(Role.student).first().any { it.id == pending.id })
                users.approveStudent(pending)
                auth.signOut()

                val approved = login("pending@attendify.test", Role.student, UserStatus.active, "student_graph")
                users.signOut()
                login("admin@attendify.test", Role.admin, UserStatus.active, Screen.AdminWebNotice.route)
                users.deactivateAccount(approved)
                users.signOut()
                val deactivated = users.signIn("pending@attendify.test", credentials.getValue("pending@attendify.test"))
                assertTrue(deactivated.isFailure)
                assertNull(auth.currentUser)
            } finally {
                auth.signOut()
            }
        }
    }

    private suspend fun assertDenied(operation: suspend () -> Unit) {
        try {
            operation()
            throw AssertionError("Firestore unexpectedly allowed the operation")
        } catch (error: FirebaseFirestoreException) {
            assertEquals(FirebaseFirestoreException.Code.PERMISSION_DENIED, error.code)
        }
    }
}
