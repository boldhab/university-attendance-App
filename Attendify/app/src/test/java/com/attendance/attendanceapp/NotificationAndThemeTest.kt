package com.attendance.attendanceapp

import com.attendance.attendanceapp.domain.model.Notification
import com.attendance.attendanceapp.domain.model.Role
import com.attendance.attendanceapp.domain.model.Student
import com.attendance.attendanceapp.domain.model.Teacher
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.domain.model.UserStatus
import com.attendance.attendanceapp.domain.repository.NotificationRepository
import com.attendance.attendanceapp.domain.repository.UserRepository
import com.attendance.attendanceapp.ui.screens.common.NotificationUiState
import com.attendance.attendanceapp.ui.screens.common.NotificationViewModel
import com.attendance.attendanceapp.ui.theme.ThemeMode
import com.attendance.attendanceapp.ui.theme.ThemePreferenceManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test

class NotificationAndThemeTest {

    @Test
    fun themePreferenceManagerUpdatesModeWithoutRestart() {
        ThemePreferenceManager.setThemeMode(ThemeMode.SYSTEM)
        assertEquals(ThemeMode.SYSTEM, ThemePreferenceManager.themeMode.value)

        ThemePreferenceManager.setThemeMode(ThemeMode.DARK)
        assertEquals(ThemeMode.DARK, ThemePreferenceManager.themeMode.value)

        ThemePreferenceManager.setThemeMode(ThemeMode.LIGHT)
        assertEquals(ThemeMode.LIGHT, ThemePreferenceManager.themeMode.value)

        ThemePreferenceManager.setThemeMode(ThemeMode.SYSTEM)
    }

    @Test
    fun notificationViewModelCountsUnreadRespectsAccountSwitchAndHandlesErrors() {
        runBlocking {
            val uidFlow = MutableStateFlow<String?>("u1")
            val u1Notices = MutableStateFlow(
                listOf(
                    Notification("n1", "u1", "Class at 10:00", "Reminder", "info", isRead = false, createdAt = 100L),
                    Notification("n2", "u1", "Attendance confirmed", "Recorded", "info", isRead = true, createdAt = 200L),
                    Notification("n3", "u1", "Low attendance", "Warning", "warning", isRead = false, createdAt = 300L)
                )
            )
            val u2Notices = MutableStateFlow(
                listOf(
                    Notification("n4", "u2", "Session started", "Session", "info", isRead = false, createdAt = 400L)
                )
            )
            var failMarkRead = false

            val fakeUserRepo = object : UserRepository {
                override fun getUserById(id: String): Flow<User?> =
                    flowOf(User(id, "User $id", "$id@uni.edu", if (id == "u1") Role.student else Role.teacher, UserStatus.active))
                override suspend fun getUserByEmail(email: String): User? = null
                override fun getAllUsers(): Flow<List<User>> = flowOf(emptyList())
                override suspend fun insertUser(user: User): String = user.id
                override suspend fun updateUser(user: User) {}
                override suspend fun approveStudent(user: User) {}
                override suspend fun deactivateAccount(user: User) {}
                override fun getAllStudentProfiles(): Flow<List<Student>> = flowOf(emptyList())
                override fun getStudentByUserId(userId: String): Flow<Student?> = flowOf(null)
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

            val fakeNotifRepo = object : NotificationRepository {
                override fun getNotificationsByUser(userId: String, role: String): Flow<List<Notification>> =
                    when (userId) {
                        "u1" -> u1Notices
                        "u2" -> u2Notices
                        "err" -> flow { throw IllegalStateException("Network error") }
                        else -> flowOf(emptyList())
                    }
                override fun getUnreadCount(userId: String, role: String): Flow<Int> =
                    getNotificationsByUser(userId, role).map { list -> list.count { !it.isRead } }
                override suspend fun insertNotification(notification: Notification) {}
                override suspend fun markAsRead(id: String) {
                    if (failMarkRead) throw IllegalStateException("Denied")
                    u1Notices.update { list -> list.map { if (it.id == id) it.copy(isRead = true) else it } }
                }
            }

            val testScope = CoroutineScope(SupervisorJob() + Dispatchers.Unconfined)
            try {
                val vm = NotificationViewModel(fakeNotifRepo, fakeUserRepo, scopeOverride = testScope)
                val ready = vm.uiState.first { it is NotificationUiState.Ready } as NotificationUiState.Ready
                assertEquals(3, ready.notifications.size)
                assertEquals(300L, ready.notifications.first().createdAt)
                assertEquals(2, vm.unreadCount.first { it == 2 })

                vm.markAsRead("n1")
                assertEquals(1, vm.unreadCount.first { it == 1 })

                failMarkRead = true
                vm.markAsRead("n3")
                assertNotNull(vm.error.value)
                assertEquals(1, vm.unreadCount.first { it == 1 })

                // Account switch resets error and scopes to u2
                uidFlow.value = "u2"
                val u2Ready = vm.uiState.first { it is NotificationUiState.Ready && it.notifications.firstOrNull()?.id == "n4" } as NotificationUiState.Ready
                assertEquals(1, u2Ready.notifications.size)
                assertEquals(1, vm.unreadCount.first { it == 1 })
                assertNull(vm.error.value)

                // Error state never fabricates unread counts
                uidFlow.value = "err"
                val errState = vm.uiState.first { it is NotificationUiState.Error }
                assertTrue(errState is NotificationUiState.Error)
                assertEquals(0, vm.unreadCount.first())
            } finally {
                testScope.cancel()
            }
        }
    }
}
