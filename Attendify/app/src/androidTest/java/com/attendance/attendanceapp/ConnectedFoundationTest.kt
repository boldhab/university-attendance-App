package com.attendance.attendanceapp

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.attendance.attendanceapp.data.local.db.FirebaseManager
import com.attendance.attendanceapp.data.remote.callDemoBackend
import com.attendance.attendanceapp.domain.model.Role
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.domain.model.UserStatus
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
                assertTrue(callDemoBackend("registrationDepartments").getJSONArray("departments").length() > 0)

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
                val records = app.attendanceRepository.getAttendanceByStudent(student.id).first()
                assertTrue(records.isNotEmpty() && records.all { it.studentId == student.id })
                assertDenied { FirebaseManager.usersCollection.document(pending.id).get(Source.SERVER).await() }
                assertTrue(runCatching { users.approveStudent(pending) }.isFailure)
                auth.signOut()

                val teacher = login("teacher1@attendify.test", Role.teacher, UserStatus.active, "teacher_graph")
                assertTrue(app.academicRepository.getAllCourses().first().isNotEmpty())
                val schedules = app.academicRepository.getSchedulesByTeacher(teacher.id).first()
                assertTrue(schedules.isNotEmpty() && schedules.all { it.teacherId == teacher.id })
                assertDenied { FirebaseManager.usersCollection.get(Source.SERVER).await() }
                auth.signOut()

                login("admin@attendify.test", Role.admin, UserStatus.active, "admin_graph")
                assertTrue(users.getUsersByRole(Role.student).first().any { it.id == pending.id })
                users.approveStudent(pending)
                auth.signOut()

                login("pending@attendify.test", Role.student, UserStatus.active, "student_graph")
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
