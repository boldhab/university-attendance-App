
package com.attendance.attendanceapp.ui.navigation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.repeatOnLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.navigation

import com.attendance.attendanceapp.App
import com.attendance.attendanceapp.ui.ViewModelFactory
import com.attendance.attendanceapp.ui.screens.admin.AdminWebNoticeScreen
import com.attendance.attendanceapp.ui.screens.auth.AuthViewModel
import com.attendance.attendanceapp.ui.screens.auth.ForgotPasswordScreen
import com.attendance.attendanceapp.ui.screens.auth.LoginScreen
import com.attendance.attendanceapp.ui.screens.auth.PendingApprovalScreen
import com.attendance.attendanceapp.ui.screens.auth.RegisterScreen
import com.attendance.attendanceapp.ui.screens.common.EditProfileScreen
import com.attendance.attendanceapp.ui.screens.common.NotificationScreen
import com.attendance.attendanceapp.ui.screens.common.NotificationViewModel
import com.attendance.attendanceapp.ui.screens.common.ProfileScreen
import com.attendance.attendanceapp.ui.screens.common.ProfileViewModel
import com.attendance.attendanceapp.ui.screens.common.SplashScreen
import com.attendance.attendanceapp.ui.screens.onboarding.OnboardingScreen
import com.attendance.attendanceapp.ui.screens.student.AttendanceHistoryScreen
import com.attendance.attendanceapp.ui.screens.student.QRScannerScreen
import com.attendance.attendanceapp.ui.screens.student.StudentCourseSchedulesScreen
import com.attendance.attendanceapp.ui.screens.student.StudentDashboard
import com.attendance.attendanceapp.ui.screens.teacher.AttendanceListScreen
import com.attendance.attendanceapp.ui.screens.teacher.QRDisplayScreen
import com.attendance.attendanceapp.ui.screens.teacher.StartSessionScreen
import com.attendance.attendanceapp.ui.screens.teacher.TeacherDashboard
import com.attendance.attendanceapp.ui.screens.teacher.TeacherReportsScreen
import com.attendance.attendanceapp.ui.screens.teacher.TeacherSchedulesScreen
import com.attendance.attendanceapp.ui.screens.teacher.TeacherViewModel

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

@Composable
fun NavGraph(navController: NavHostController) {

    val accountNotice = remember {
        androidx.compose.runtime.mutableStateOf<String?>(null)
    }

    val scope = rememberCoroutineScope()
    val context = LocalContext.current
    val app = context.applicationContext as? App

    val performLogout: (Boolean) -> Unit = { inclusivePop ->

        val repository = app?.userRepository

        if (repository == null) {

            android.util.Log.e(
                "NavGraph",
                "Sign-out aborted: application repository unavailable"
            )

            accountNotice.value =
                "Unable to complete sign-out safely. Please restart the app and try again."

        } else {

            scope.launch {
                try {

                    repository.signOut()

                    navController.navigate(Screen.Login.route) {
                        popUpTo(0) {
                            if (inclusivePop) {
                                inclusive = true
                            }
                        }
                    }

                } catch (e: Exception) {

                    android.util.Log.e(
                        "NavGraph",
                        "Sign-out failed",
                        e
                    )

                    accountNotice.value =
                        "Unable to complete sign-out safely. Please try again."
                }
            }
        }
    }

    // Keep factory and ViewModels stable across recompositions.
    val factory = remember(app) {

        app?.let {

            try {

                ViewModelFactory(
                    userRepository = it.userRepository,
                    academicRepository = it.academicRepository,
                    attendanceRepository = it.attendanceRepository,
                    notificationRepository = it.notificationRepository
                )

            } catch (e: Exception) {

                android.util.Log.e(
                    "NavGraph",
                    "Failed to create ViewModelFactory",
                    e
                )

                null
            }
        }
    }

    // Global ViewModels for Authentication and Notifications.
    val authViewModel: AuthViewModel? =
        factory?.let { viewModel(factory = it) }

    val notificationViewModel: NotificationViewModel? =
        factory?.let { viewModel(factory = it) }

    val lifecycleOwner =
        androidx.lifecycle.compose.LocalLifecycleOwner.current

    @OptIn(ExperimentalCoroutinesApi::class)
    LaunchedEffect(app, lifecycleOwner) {

        if (
            app == null ||
            com.attendance.attendanceapp.BuildConfig.EMULATOR_HOST.isEmpty()
        ) {
            return@LaunchedEffect
        }

        var previous: Pair<String, String>? = null

        lifecycleOwner.lifecycle.repeatOnLifecycle(
            androidx.lifecycle.Lifecycle.State.RESUMED
        ) {

            app.userRepository.observeAuthUid()
                .flatMapLatest { uid ->

                    if (uid.isNullOrBlank()) {

                        flowOf(null to null)

                    } else {

                        app.userRepository.getUserById(uid).map { profile ->

                            val resolved = profile ?: try {

                                app.userRepository.getCurrentUser()

                            } catch (cancelled: CancellationException) {

                                throw cancelled

                            } catch (_: Exception) {

                                null
                            }

                            uid to resolved
                        }
                    }
                }
                .collect { (uid, user) ->

                    if (uid.isNullOrBlank()) {

                        previous = null

                    } else {

                        if (
                            user?.status ==
                            com.attendance.attendanceapp.domain.model.UserStatus.inactive
                        ) {

                            accountNotice.value =
                                "This account is inactive or its registration was rejected. Contact your administrator before signing in again."
                        }

                        val destination =
                            user?.accountDestination() ?: Screen.Login.route

                        val state = uid to destination

                        if (
                            previous != state &&
                            navController.currentDestination != null
                        ) {

                            if (destination == Screen.Login.route) {
                                app.userRepository.signOut()
                            }

                            navController.navigate(destination) {

                                popUpTo(0) {
                                    inclusive = true
                                }

                                launchSingleTop = true
                            }
                        }

                        previous = state
                    }
                }
        }
    }

    NavHost(
        navController = navController,
        startDestination = Screen.Splash.route
    ) {

        // ---------------------------------------------------------
        // SPLASH SCREEN
        // ---------------------------------------------------------

        composable(Screen.Splash.route) {

            SplashScreen(
                onTimeout = {

                    if (factory == null) {

                        navController.navigate(Screen.Login.route) {
                            popUpTo(Screen.Splash.route) {
                                inclusive = true
                            }
                        }

                        return@SplashScreen
                    }

                    scope.launch {

                        val currentUid =
                            app?.userRepository?.observeAuthUid()?.first()

                        val destination = if (currentUid.isNullOrBlank()) {

                            Screen.Onboarding.route

                        } else {

                            try {

                                val user =
                                    app.userRepository.getCurrentUser()

                                user?.accountDestination()
                                    ?: Screen.Login.route

                            } catch (cancelled: CancellationException) {

                                throw cancelled

                            } catch (_: Exception) {

                                Screen.Login.route
                            }
                        }

                        if (destination == Screen.Login.route) {
                            app?.userRepository?.signOut()
                        }

                        navController.navigate(destination) {

                            popUpTo(Screen.Splash.route) {
                                inclusive = true
                            }
                        }
                    }
                }
            )
        }

        // ---------------------------------------------------------
        // ONBOARDING
        // ---------------------------------------------------------

        composable(Screen.Onboarding.route) {

            OnboardingScreen(
                onFinished = {
                    navController.navigate(Screen.Login.route) {
                        popUpTo(Screen.Onboarding.route) {
                            inclusive = true
                        }
                    }
                }
            )
        }

        // ---------------------------------------------------------
        // LOGIN
        // ---------------------------------------------------------

        composable(Screen.Login.route) {

            if (authViewModel != null) {

                LoginScreen(
                    viewModel = authViewModel,
                    accountNotice = accountNotice.value,

                    onLoginSuccess = { user ->

                        accountNotice.value = null

                        val dest = user.accountDestination()

                        if (dest == Screen.Login.route) {

                            scope.launch {

                                app?.userRepository?.signOut()

                                navController.navigate(dest) {
                                    popUpTo(Screen.Login.route) {
                                        inclusive = true
                                    }
                                }
                            }

                        } else {

                            navController.navigate(dest) {
                                popUpTo(Screen.Login.route) {
                                    inclusive = true
                                }
                            }
                        }
                    },

                    onNavigateToRegister = {
                        navController.navigate(Screen.Register.route)
                    },

                    onNavigateToForgot = {
                        navController.navigate(Screen.ForgotPassword.route)
                    }
                )

            } else {

                Box(
                    modifier = Modifier.fillMaxSize(),
                    contentAlignment = Alignment.Center
                ) {

                    Text("Initialization Error. Please restart the app.")
                }
            }
        }

        // ---------------------------------------------------------
        // PENDING APPROVAL
        // ---------------------------------------------------------

        composable(Screen.PendingApproval.route) {

            PendingApprovalScreen(
                onLogout = {
                    performLogout(true)
                }
            )
        }

        // ---------------------------------------------------------
        // REGISTER
        // ---------------------------------------------------------

        composable(Screen.Register.route) {

            authViewModel?.let { vm ->

                RegisterScreen(
                    viewModel = vm,

                    onRegisterSuccess = {
                        navController.navigate(Screen.Login.route) {
                            popUpTo(Screen.Register.route) {
                                inclusive = true
                            }
                        }
                    },

                    onNavigateToLogin = {
                        navController.popBackStack()
                    }
                )
            }
        }

        // ---------------------------------------------------------
        // FORGOT PASSWORD
        // ---------------------------------------------------------

        composable(Screen.ForgotPassword.route) {

            authViewModel?.let { vm ->

                ForgotPasswordScreen(
                    viewModel = vm,
                    onNavigateBack = {
                        navController.popBackStack()
                    }
                )
            }
        }

        // =========================================================
        // STUDENT GRAPH
        // =========================================================

        navigation(
            startDestination = Screen.StudentDashboard.route,
            route = Screen.StudentGraph.route
        ) {

            // STUDENT DASHBOARD

            composable(Screen.StudentDashboard.route) { entry ->
                val parent = remember(entry) {
                    navController.getBackStackEntry(Screen.StudentGraph.route)
                }

                if (factory != null && notificationViewModel != null) {

                    val vm:
                        com.attendance.attendanceapp.ui.screens.student.StudentViewModel =
                        viewModel(
                            viewModelStoreOwner = parent,
                            factory = factory
                        )

                    StudentDashboard(
                        viewModel = vm,
                        notificationViewModel = notificationViewModel,

                        onNavigateToScan = {
                            navController.navigate(Screen.Scan.route)
                        },

                        onNavigateToNotifications = {
                            navController.navigate(Screen.Notifications.route)
                        },

                        onNavigateToProfile = {
                            navController.navigate(Screen.Profile.route)
                        },

                        onViewCourses = {
                            navController.navigate(Screen.StudentCourses.route)
                        },

                        onViewHistory = {
                            navController.navigate(Screen.AttendanceHistory.route)
                        },

                        onViewReports = {
                            navController.navigate(Screen.AttendanceReports.route)
                        },

                        onLogout = {
                            performLogout(false)
                        }
                    )
                }
            }

            // QR SCANNER

            composable(Screen.Scan.route) { backStackEntry ->

                val parent = remember(backStackEntry) {
                    navController.getBackStackEntry(Screen.StudentGraph.route)
                }

                if (factory != null) {

                    val vm:
                        com.attendance.attendanceapp.ui.screens.student.StudentViewModel =
                        viewModel(
                            parent,
                            factory = factory
                        )

                    QRScannerScreen(
                        viewModel = vm,
                        onClose = {
                            navController.popBackStack()
                        }
                    )
                }
            }

            // STUDENT COURSE SCHEDULES

            composable(Screen.StudentCourses.route) { backStackEntry ->

                val parent = remember(backStackEntry) {
                    navController.getBackStackEntry(Screen.StudentGraph.route)
                }

                if (factory != null) {

                    val vm:
                        com.attendance.attendanceapp.ui.screens.student.StudentViewModel =
                        viewModel(
                            parent,
                            factory = factory
                        )

                    StudentCourseSchedulesScreen(
                        viewModel = vm,
                        onNavigateBack = {
                            navController.popBackStack()
                        }
                    )
                }
            }

            // STUDENT ATTENDANCE HISTORY

            composable(Screen.AttendanceHistory.route) { backStackEntry ->

                val parent = remember(backStackEntry) {
                    navController.getBackStackEntry(Screen.StudentGraph.route)
                }

                if (factory != null) {

                    val vm:
                        com.attendance.attendanceapp.ui.screens.student.StudentViewModel =
                        viewModel(
                            parent,
                            factory = factory
                        )

                    AttendanceHistoryScreen(
                        viewModel = vm,
                        initialTab = 1,
                        onNavigateBack = {
                            navController.popBackStack()
                        }
                    )
                }
            }

            // STUDENT ATTENDANCE REPORTS

            composable(Screen.AttendanceReports.route) { backStackEntry ->

                val parent = remember(backStackEntry) {
                    navController.getBackStackEntry(Screen.StudentGraph.route)
                }

                if (factory != null) {

                    val vm:
                        com.attendance.attendanceapp.ui.screens.student.StudentViewModel =
                        viewModel(
                            parent,
                            factory = factory
                        )

                    AttendanceHistoryScreen(
                        viewModel = vm,
                        initialTab = 0,
                        onNavigateBack = {
                            navController.popBackStack()
                        }
                    )
                }
            }
        }

        // =========================================================
        // TEACHER GRAPH
        // =========================================================

        navigation(
            startDestination = Screen.TeacherDashboard.route,
            route = Screen.TeacherGraph.route
        ) {

            // TEACHER DASHBOARD

            composable(Screen.TeacherDashboard.route) { entry ->

                if (factory != null && notificationViewModel != null) {

                    val vm: TeacherViewModel =
                        viewModel(
                            viewModelStoreOwner = entry,
                            factory = factory
                        )

                    TeacherDashboard(
                        viewModel = vm,
                        notificationViewModel = notificationViewModel,

                        onStartSession = {
                            navController.navigate(Screen.StartSession.route)
                        },

                        onViewLiveSession = { id ->
                            navController.navigate(Screen.QrDisplay.createRoute(id))
                        },

                        onNavigateToNotifications = {
                            navController.navigate(Screen.Notifications.route)
                        },

                        onViewReports = {
                            navController.navigate(Screen.TeacherReports.route)
                        },

                        onNavigateToSchedules = {
                            navController.navigate(Screen.TeacherSchedules.route)
                        },

                        onNavigateToProfile = {
                            navController.navigate(Screen.Profile.route)
                        },

                        onLogout = {
                            performLogout(true)
                        }
                    )

                } else {

                    Text("Initializing...")
                }
            }

            // START SESSION

            composable(Screen.StartSession.route) { backStackEntry ->

                val parent = remember(backStackEntry) {
                    navController.getBackStackEntry(Screen.TeacherGraph.route)
                }

                if (factory != null) {

                    val vm: TeacherViewModel =
                        viewModel(
                            parent,
                            factory = factory
                        )

                    StartSessionScreen(
                        viewModel = vm,

                        onNavigateBack = {
                            navController.popBackStack()
                        },

                        onSessionStarted = { id ->

                            navController.navigate(Screen.QrDisplay.createRoute(id)) {

                                popUpTo(Screen.StartSession.route) {
                                    inclusive = true
                                }
                            }
                        }
                    )
                }
            }

            // QR DISPLAY

            composable(Screen.QrDisplay.route) { backStackEntry ->

                val sessionId =
                    backStackEntry.arguments?.getString("sessionId") ?: ""

                val parent = remember(backStackEntry) {
                    navController.getBackStackEntry(Screen.TeacherGraph.route)
                }

                if (factory != null) {

                    val vm: TeacherViewModel =
                        viewModel(
                            parent,
                            factory = factory
                        )

                    QRDisplayScreen(
                        viewModel = vm,
                        sessionId = sessionId,
                        onViewAttendanceList = {
                            navController.navigate(
                                Screen.AttendanceList.createRoute(sessionId)
                            )
                        },
                        onClose = {
                            navController.popBackStack()
                        }
                    )

                } else {

                    Text("Error: ViewModel factory not initialized")
                }
            }

            // TEACHER REPORTS

            composable(Screen.TeacherReports.route) { backStackEntry ->

                val parent = remember(backStackEntry) {
                    navController.getBackStackEntry(Screen.TeacherGraph.route)
                }

                if (factory != null) {

                    val vm: TeacherViewModel =
                        viewModel(
                            parent,
                            factory = factory
                        )

                    TeacherReportsScreen(
                        viewModel = vm,

                        onNavigateToAttendance = { id ->
                            navController.navigate(Screen.AttendanceList.createRoute(id))
                        },

                        onNavigateBack = {
                            navController.popBackStack()
                        }
                    )
                }
            }

            // TEACHER SCHEDULES

            composable(Screen.TeacherSchedules.route) { backStackEntry ->

                val parent = remember(backStackEntry) {
                    navController.getBackStackEntry(Screen.TeacherGraph.route)
                }

                if (factory != null) {

                    val vm: TeacherViewModel =
                        viewModel(
                            parent,
                            factory = factory
                        )

                    TeacherSchedulesScreen(
                        viewModel = vm,
                        onNavigateBack = {
                            navController.popBackStack()
                        }
                    )
                }
            }
        }

        // =========================================================
        // ADMIN WEB NOTICE (MOBILE ADMIN RETIRED)
        // =========================================================

        composable(Screen.AdminWebNotice.route) {

            AdminWebNoticeScreen(
                onLogout = {
                    performLogout(false)
                }
            )
        }

        // =========================================================
        // COMMON SCREENS
        // =========================================================

        // NOTIFICATIONS

        composable(Screen.Notifications.route) {

            notificationViewModel?.let { vm ->

                NotificationScreen(
                    viewModel = vm,
                    onNavigateBack = {
                        navController.popBackStack()
                    }
                )
            }
        }

        // PROFILE

        composable(Screen.Profile.route) {

            if (factory != null) {

                val pVm: ProfileViewModel =
                    viewModel(factory = factory)

                val user by pVm.currentUser.collectAsState()
                val student by pVm.studentProfile.collectAsState()
                val teacher by pVm.teacherProfile.collectAsState()
                val depts by pVm.departments.collectAsState()
                val deptId = student?.departmentId ?: teacher?.departmentId
                val deptName = depts.find { it.id == deptId }?.name

                ProfileScreen(
                    user = user,
                    student = student,
                    teacher = teacher,
                    departmentName = deptName,

                    onEditProfile = {
                        navController.navigate(Screen.EditProfile.route)
                    },

                    onNavigateToNotifications = {
                        navController.navigate(Screen.Notifications.route)
                    },

                    onLogout = {
                        performLogout(false)
                    },

                    onNavigateBack = {
                        navController.popBackStack()
                    }
                )
            }
        }

        // EDIT PROFILE

        composable(Screen.EditProfile.route) {

            if (factory != null) {

                val pVm: ProfileViewModel =
                    viewModel(factory = factory)

                val user by pVm.currentUser.collectAsState()
                val student by pVm.studentProfile.collectAsState()
                val depts by pVm.departments.collectAsState()

                val deptName =
                    depts.find {
                        it.id == student?.departmentId
                    }?.name

                EditProfileScreen(
                    viewModel = pVm,
                    user = user,
                    student = student,
                    departmentName = deptName,
                    onNavigateBack = {
                        navController.popBackStack()
                    }
                )
            }
        }

        // TEACHER ATTENDANCE LIST

        composable(Screen.AttendanceList.route) { backStackEntry ->

            if (factory != null) {

                val vm: TeacherViewModel =
                    viewModel(factory = factory)

                val sessionId =
                    backStackEntry.arguments?.getString("sessionId") ?: ""

                AttendanceListScreen(
                    viewModel = vm,
                    sessionId = sessionId,
                    onNavigateBack = {
                        navController.popBackStack()
                    }
                )
            }
        }
    }
}
