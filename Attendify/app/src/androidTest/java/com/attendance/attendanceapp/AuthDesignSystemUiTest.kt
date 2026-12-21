package com.attendance.attendanceapp

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navigation
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.attendance.attendanceapp.domain.model.AcademicRelationship
import com.attendance.attendanceapp.domain.model.Course
import com.attendance.attendanceapp.domain.model.Department
import com.attendance.attendanceapp.domain.model.Role
import com.attendance.attendanceapp.domain.model.Schedule
import com.attendance.attendanceapp.domain.model.Section
import com.attendance.attendanceapp.domain.model.Student
import com.attendance.attendanceapp.domain.model.Teacher
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.domain.model.UserStatus
import com.attendance.attendanceapp.domain.repository.AcademicRepository
import com.attendance.attendanceapp.domain.repository.UserRepository
import com.attendance.attendanceapp.ui.navigation.Screen
import com.attendance.attendanceapp.ui.navigation.accountDestination
import com.attendance.attendanceapp.ui.screens.auth.AuthTextField
import com.attendance.attendanceapp.ui.screens.auth.AuthViewModel
import com.attendance.attendanceapp.ui.screens.auth.ForgotPasswordScreen
import com.attendance.attendanceapp.ui.screens.auth.LoginScreen
import com.attendance.attendanceapp.ui.screens.auth.PendingApprovalScreen
import com.attendance.attendanceapp.ui.screens.auth.RegisterScreen
import com.attendance.attendanceapp.ui.screens.common.AttendifyButton
import com.attendance.attendanceapp.ui.screens.common.AttendifyFeedbackBanner
import com.attendance.attendanceapp.ui.screens.common.AttendifySurface
import com.attendance.attendanceapp.ui.theme.AttendifyTheme
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.flowOf
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class AuthDesignSystemUiTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun lightAndDarkThemesRenderReadableColors() {
        var lightBgLuminance = 0f
        var darkBgLuminance = 0f
        var useDark by mutableStateOf(false)

        composeRule.setContent {
            AttendifyTheme(darkTheme = useDark) {
                val colors = MaterialTheme.colorScheme
                if (useDark) {
                    darkBgLuminance = colors.background.luminance()
                } else {
                    lightBgLuminance = colors.background.luminance()
                }
                AttendifySurface {
                    Text(
                        text = if (useDark) "Dark Content" else "Light Content",
                        color = colors.onSurface
                    )
                }
            }
        }

        composeRule.onNodeWithText("Light Content").assertIsDisplayed()
        useDark = true
        composeRule.onNodeWithText("Dark Content").assertIsDisplayed()
        assertTrue(lightBgLuminance > 0.5f)
        assertTrue(darkBgLuminance < 0.2f)
    }

    @Test
    fun reusableComponentsDisplayErrorLoadingDisabledAndBannerStates() {
        var buttonClicks = 0
        var isLoading by mutableStateOf(false)
        var isEnabled by mutableStateOf(false)

        composeRule.setContent {
            AttendifyTheme {
                AttendifySurface {
                    AuthTextField(
                        value = "bad",
                        onValueChange = {},
                        label = "Email",
                        placeholder = "Enter email",
                        leadingIcon = Icons.Outlined.Email,
                        isError = true,
                        errorMessage = "Enter a valid email address"
                    )
                    AttendifyButton(
                        text = "Submit",
                        onClick = { buttonClicks++ },
                        enabled = isEnabled,
                        isLoading = isLoading
                    )
                    AttendifyFeedbackBanner(
                        message = "Invalid credentials",
                        isError = true
                    )
                    AttendifyFeedbackBanner(
                        message = "Reset link sent",
                        isError = false
                    )
                }
            }
        }

        composeRule.onNodeWithText("Enter a valid email address").assertIsDisplayed()
        composeRule.onNodeWithText("Invalid credentials").assertIsDisplayed()
        composeRule.onNodeWithText("Reset link sent").assertIsDisplayed()
        composeRule.onNodeWithText("Submit").assertIsNotEnabled()
        composeRule.onNodeWithText("Submit").performClick()
        assertEquals(0, buttonClicks)

        isEnabled = true
        isLoading = true
        composeRule.onNodeWithText("Submit").assertDoesNotExist()
    }

    @Test
    fun loginScreenShowsValidationErrorsAndPreventsDuplicateSubmissionWhileLoading() {
        val pendingSignIn = CompletableDeferred<Result<User>>()
        val fakeUserRepo = FakeUserRepository(onSignIn = { _, _ -> pendingSignIn.await() })
        val viewModel = AuthViewModel(fakeUserRepo, FakeAcademicRepository())

        composeRule.setContent {
            AttendifyTheme {
                LoginScreen(
                    viewModel = viewModel,
                    onLoginSuccess = {},
                    onNavigateToRegister = {},
                    onNavigateToForgot = {}
                )
            }
        }

        composeRule.onNodeWithText("Enter your email").performTextInput("student@university.edu")
        composeRule.onNodeWithText("Enter your password").performTextInput("password123")
        composeRule.onNode(hasText("Login") and hasClickAction()).performClick()
        composeRule.onNode(hasText("Login") and hasClickAction()).assertDoesNotExist()
        assertEquals(1, fakeUserRepo.signInCalls)

        pendingSignIn.complete(Result.failure(IllegalStateException("Invalid credentials")))
        composeRule.onNodeWithText("Invalid credentials").assertIsDisplayed()
    }

    @Test
    fun loginValidationDisplaysErrorsForBlankFields() {
        val viewModel = AuthViewModel(FakeUserRepository(), FakeAcademicRepository())

        composeRule.setContent {
            AttendifyTheme {
                LoginScreen(
                    viewModel = viewModel,
                    onLoginSuccess = {},
                    onNavigateToRegister = {},
                    onNavigateToForgot = {}
                )
            }
        }

        composeRule.onNode(hasText("Login") and hasClickAction()).performClick()
        composeRule.onNodeWithText("Email address is required").assertIsDisplayed()
        composeRule.onNodeWithText("Password is required").assertIsDisplayed()
    }

    @Test
    fun registerScreenDisplaysValidationErrorsForMissingFields() {
        val viewModel = AuthViewModel(FakeUserRepository(), FakeAcademicRepository())

        composeRule.setContent {
            AttendifyTheme {
                RegisterScreen(
                    viewModel = viewModel,
                    onRegisterSuccess = {},
                    onNavigateToLogin = {}
                )
            }
        }

        composeRule.onNodeWithText("Register").performScrollTo().performClick()
        composeRule.onNodeWithText("Full name is required").assertIsDisplayed()
        composeRule.onNodeWithText("Student ID is required").assertIsDisplayed()
        composeRule.onNodeWithText("Email address is required").assertIsDisplayed()
        composeRule.onNodeWithText("Password is required").assertIsDisplayed()
    }

    @Test
    fun forgotPasswordScreenValidatesEmailAndShowsSuccessBanner() {
        val viewModel = AuthViewModel(FakeUserRepository(), FakeAcademicRepository())

        composeRule.setContent {
            AttendifyTheme {
                ForgotPasswordScreen(
                    viewModel = viewModel,
                    onNavigateBack = {}
                )
            }
        }

        composeRule.onNodeWithText("Send Reset Link").performClick()
        composeRule.onNodeWithText("Email address is required").assertIsDisplayed()

        composeRule.onNodeWithText("Enter your email").performTextInput("student@university.edu")
        composeRule.onNodeWithText("Send Reset Link").performClick()
        composeRule.onNodeWithText("Reset link sent to your email!").assertIsDisplayed()
    }

    @Test
    fun navigationRoutesAccountStatusesAndClearsBackStackOnLogout() {
        lateinit var navController: NavHostController

        composeRule.setContent {
            AttendifyTheme {
                navController = rememberNavController()
                NavHost(
                    navController = navController,
                    startDestination = Screen.Login.route
                ) {
                    composable(Screen.Login.route) {
                        Text("Login Destination")
                    }
                    composable(Screen.PendingApproval.route) {
                        PendingApprovalScreen(
                            onLogout = {
                                navController.navigate(Screen.Login.route) {
                                    popUpTo(0) { inclusive = true }
                                }
                            }
                        )
                    }
                    navigation(
                        startDestination = Screen.StudentDashboard.route,
                        route = Screen.StudentGraph.route
                    ) {
                        composable(Screen.StudentDashboard.route) {
                            Text("Student Dashboard Destination")
                        }
                    }
                    navigation(
                        startDestination = Screen.TeacherDashboard.route,
                        route = Screen.TeacherGraph.route
                    ) {
                        composable(Screen.TeacherDashboard.route) {
                            Text("Teacher Dashboard Destination")
                        }
                    }
                }
            }
        }

        // Unauthenticated starts at Login
        composeRule.onNodeWithText("Login Destination").assertIsDisplayed()

        val student = User("s1", "Student", "s@test.edu", Role.student, UserStatus.active)
        val teacher = User("t1", "Teacher", "t@test.edu", Role.teacher, UserStatus.active)
        val pending = User("p1", "Pending", "p@test.edu", Role.student, UserStatus.pending)

        composeRule.runOnUiThread {
            navController.navigate(student.accountDestination())
        }
        composeRule.onNodeWithText("Student Dashboard Destination").assertIsDisplayed()

        composeRule.runOnUiThread {
            navController.navigate(teacher.accountDestination())
        }
        composeRule.onNodeWithText("Teacher Dashboard Destination").assertIsDisplayed()

        composeRule.runOnUiThread {
            navController.navigate(pending.accountDestination()) {
                popUpTo(0) { inclusive = true }
            }
        }
        composeRule.onNodeWithText("Approval Pending").assertIsDisplayed()

        composeRule.onNodeWithText("Logout").performClick()
        composeRule.onNodeWithText("Login Destination").assertIsDisplayed()
        composeRule.runOnIdle {
            assertEquals(Screen.Login.route, navController.currentDestination?.route)
            assertNull(navController.previousBackStackEntry)
        }
    }

    private class FakeUserRepository(
        private val onSignIn: suspend (String, String) -> Result<User> = { _, _ ->
            Result.failure(UnsupportedOperationException("Not stubbed"))
        }
    ) : UserRepository {
        var signInCalls = 0
        private val authUid = MutableStateFlow<String?>(null)

        override fun getUserById(id: String): Flow<User?> = flowOf(null)
        override suspend fun getUserByEmail(email: String): User? = null
        override fun getAllUsers(): Flow<List<User>> = flowOf(emptyList())
        override suspend fun insertUser(user: User): String = ""
        override suspend fun updateUser(user: User) = Unit
        override suspend fun approveStudent(user: User) = Unit
        override suspend fun deactivateAccount(user: User) = Unit
        override fun getAllStudentProfiles(): Flow<List<Student>> = flowOf(emptyList())
        override fun getStudentByUserId(userId: String): Flow<Student?> = flowOf(null)
        override fun getTeacherByUserId(userId: String): Flow<Teacher?> = flowOf(null)
        override suspend fun updateStudent(student: Student) = Unit
        override suspend fun updateTeacher(teacher: Teacher) = Unit
        override fun observeAuthUid(): Flow<String?> = authUid
        override suspend fun signIn(email: String, password: String): Result<User> {
            signInCalls++
            return onSignIn(email, password)
        }
        override suspend fun signUp(user: User, password: String, student: Student?): Result<User> =
            Result.success(user)
        override suspend fun signOut() {
            authUid.value = null
        }
        override suspend fun getCurrentUser(): User? = null
        override fun getUsersByRole(role: Role): Flow<List<User>> = flowOf(emptyList())
        override suspend fun sendPasswordResetEmail(email: String): Result<Unit> = Result.success(Unit)
        override suspend fun updatePassword(newPassword: String): Result<Unit> = Result.success(Unit)
        override suspend fun reauthenticate(password: String): Result<Unit> = Result.success(Unit)
    }

    private class FakeAcademicRepository : AcademicRepository {
        override suspend fun getAcademicRelationships(): List<AcademicRelationship> = emptyList()
        override fun getAllDepartments(): Flow<List<Department>> =
            flowOf(listOf(Department("se", "Software Engineering")))
        override fun getDepartmentById(id: String): Flow<Department?> = flowOf(null)
        override suspend fun insertDepartment(department: Department): String = ""
        override suspend fun deleteDepartment(id: String) = Unit
        override fun getAllCourses(): Flow<List<Course>> = flowOf(emptyList())
        override fun getCoursesByDepartment(departmentId: String): Flow<List<Course>> = flowOf(emptyList())
        override fun getCourseById(id: String): Flow<Course?> = flowOf(null)
        override suspend fun insertCourse(course: Course): String = ""
        override suspend fun deleteCourse(id: String) = Unit
        override fun getSectionsByCourse(courseId: String): Flow<List<Section>> = flowOf(emptyList())
        override suspend fun insertSection(section: Section): String = ""
        override suspend fun deleteSection(id: String) = Unit
        override fun getAllSchedules(): Flow<List<Schedule>> = flowOf(emptyList())
        override fun getSchedulesByCourse(courseId: String): Flow<List<Schedule>> = flowOf(emptyList())
        override fun getSchedulesByTeacher(teacherId: String): Flow<List<Schedule>> = flowOf(emptyList())
        override fun getScheduleById(id: String): Flow<Schedule?> = flowOf(null)
        override suspend fun insertSchedule(schedule: Schedule): String = ""
        override suspend fun deleteSchedule(id: String) = Unit
    }
}
