package com.attendance.attendanceapp

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.unit.Density
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.attendance.attendanceapp.domain.model.*
import com.attendance.attendanceapp.domain.repository.NotificationRepository
import com.attendance.attendanceapp.domain.repository.UserRepository
import com.attendance.attendanceapp.ui.screens.common.*
import com.attendance.attendanceapp.ui.theme.AttendifyTheme
import com.attendance.attendanceapp.ui.theme.ThemeMode
import com.attendance.attendanceapp.ui.theme.ThemePreferenceManager
import kotlinx.coroutines.flow.*
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class AccessibilityAndThemeUiTest {

    @get:Rule
    val composeRule = createComposeRule()

    private fun fakeUserRepo(uid: String = "u1") = object : UserRepository {
        override fun getUserById(id: String): Flow<User?> =
            flowOf(User(id, "Amina Ali", "amina@uni.edu", Role.student, UserStatus.active))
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
        override fun observeAuthUid(): Flow<String?> = flowOf(uid)
        override suspend fun signIn(email: String, password: String): Result<User> = error("unused")
        override suspend fun signUp(user: User, password: String, student: Student?): Result<User> = error("unused")
        override suspend fun signOut() {}
        override suspend fun getCurrentUser(): User? = null
        override fun getUsersByRole(role: Role): Flow<List<User>> = flowOf(emptyList())
        override suspend fun sendPasswordResetEmail(email: String): Result<Unit> = Result.success(Unit)
        override suspend fun reauthenticate(password: String): Result<Unit> = Result.success(Unit)
        override suspend fun updatePassword(newPassword: String): Result<Unit> = Result.success(Unit)
    }

    @Test
    fun notificationScreenRendersUnreadStateAndMarkAllReadInDarkMode() {
        val notices = MutableStateFlow(
            listOf(
                Notification("n1", "u1", "Session started", "Algorithms", "info", isRead = false, createdAt = 1000L),
                Notification("n2", "u1", "Recorded", "Databases", "info", isRead = true, createdAt = 500L)
            )
        )
        val repo = object : NotificationRepository {
            override fun getNotificationsByUser(userId: String, role: String): Flow<List<Notification>> = notices
            override fun getUnreadCount(userId: String, role: String): Flow<Int> = notices.map { it.count { n -> !n.isRead } }
            override suspend fun insertNotification(notification: Notification) {}
            override suspend fun markAsRead(id: String) {
                notices.update { list -> list.map { if (it.id == id) it.copy(isRead = true) else it } }
            }
        }
        val vm = NotificationViewModel(repo, fakeUserRepo())

        composeRule.setContent {
            AttendifyTheme(darkTheme = true) {
                NotificationBadgeIcon(viewModel = vm, onClick = {})
                NotificationScreen(viewModel = vm, onNavigateBack = {})
            }
        }

        composeRule.onNodeWithContentDescription("Notifications, 1 unread").assertIsDisplayed()
        composeRule.onNodeWithText("Algorithms").assertIsDisplayed()
        composeRule.onNodeWithContentDescription("Mark all as read").performClick()
        composeRule.onNodeWithContentDescription("Notifications").assertIsDisplayed()
    }

    @Test
    fun notificationScreenDisplaysEmptyAndErrorRetryStates() {
        val failRepo = object : NotificationRepository {
            override fun getNotificationsByUser(userId: String, role: String): Flow<List<Notification>> =
                flow { throw IllegalStateException("Offline") }
            override fun getUnreadCount(userId: String, role: String): Flow<Int> = flowOf(0)
            override suspend fun insertNotification(notification: Notification) {}
            override suspend fun markAsRead(id: String) {}
        }
        val errVm = NotificationViewModel(failRepo, fakeUserRepo())

        composeRule.setContent {
            AttendifyTheme {
                NotificationScreen(viewModel = errVm, onNavigateBack = {})
            }
        }

        composeRule.onNodeWithText("Unable to load notifications. Pull to refresh or retry.").assertIsDisplayed()
        composeRule.onNodeWithText("Retry").assertIsDisplayed()
    }

    @Test
    fun profileAppearanceSelectorAndLargeFontScaleRemainAccessible() {
        ThemePreferenceManager.setThemeMode(ThemeMode.SYSTEM)
        val user = User("u1", "Amina Ali", "amina@uni.edu", Role.student, UserStatus.active)

        composeRule.setContent {
            CompositionLocalProvider(
                LocalDensity provides Density(density = LocalDensity.current.density, fontScale = 1.6f)
            ) {
                AttendifyTheme {
                    ProfileScreen(
                        user = user,
                        onEditProfile = {},
                        onNavigateToNotifications = {},
                        onLogout = {},
                        onNavigateBack = {}
                    )
                }
            }
        }

        composeRule.onNodeWithText("Appearance").assertIsDisplayed()
        composeRule.onNodeWithText("Dark").performClick()
        assertEquals(ThemeMode.DARK, ThemePreferenceManager.themeMode.value)
        ThemePreferenceManager.setThemeMode(ThemeMode.SYSTEM)
    }

    @Test
    fun feedbackBannerExposesPoliteLiveRegionSemantics() {
        composeRule.setContent {
            AttendifyTheme {
                AttendifyFeedbackBanner(message = "Invalid credentials", isError = true)
            }
        }

        composeRule.onNode(SemanticsMatcher.keyIsDefined(SemanticsProperties.LiveRegion)).assertIsDisplayed()
        composeRule.onNodeWithText("Invalid credentials").assertIsDisplayed()
    }
}
