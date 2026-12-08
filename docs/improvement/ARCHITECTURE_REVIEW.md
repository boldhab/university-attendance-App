# Architecture Review — Attendify

**Date:** 2026-12-07  
**Scope:** MVVM, Layers, Dependency Injection, Repositories, Coroutines, StateFlow, Navigation, Error Handling, Duplication, and Lifecycle.

---

## 1. MVVM & Layer Separation
- **Direct Firebase Coupling in ViewModels:** `AdminViewModel.kt:25, 280`, `TeacherViewModel.kt:28`, `StudentViewModel.kt:29`, `NotificationViewModel.kt:16`, and `NavGraph.kt:95, 160, 190, 241, 315, 347` call `FirebaseAuth.getInstance()` / `FirebaseManager` directly instead of abstracting authentication state through `UserRepository`.
- **Mixed UI State Representation:** ViewModels mix Compose `mutableStateOf<UiState>` (`AuthViewModel`, `ProfileViewModel`, `AdminViewModel`, `TeacherViewModel`, `StudentViewModel`) with `StateFlow` for data streams, complicating testing and lifecycle collection.

## 2. Dependency Injection (DI)
- **Unsafe Manual `ViewModelFactory`:** `ui/ViewModelFactory.kt:15-45` declares `academicRepository`, `attendanceRepository`, and `notificationRepository` as nullable with default `null`, then force-unwraps them with `!!` in `create()` (lines 25, 28, 31, 34, 40). Constructing the factory without all dependencies will throw `NullPointerException` at runtime.
- **Composable-Level Factory Creation:** `ui/navigation/NavGraph.kt:58-80` casts `context.applicationContext as? App` and instantiates `ViewModelFactory` inside `@Composable` via `remember(app)`.

## 3. Navigation (`ui/navigation/`)
- **Empty File:** `ui/navigation/BottomNav.kt` is completely empty (0 bytes, 1 line).
- **Hardcoded Route Strings vs `Routes.kt`:** `Routes.kt` defines `Screen` objects (`StudentCourses`, `AttendanceHistory`, `AttendanceReports`, `UserManagement`, `TeacherSchedules`), yet `NavGraph.kt` uses raw hardcoded strings (`"scan"`, `"student_schedules"`, `"student_history"`, `"attendance_reports"`, `"start_session"`, `"qr_display/$id"`, `"teacher_reports"`, `"teacher_schedules"`, `"manage_users"`, `"admin_reports"`, `"attendance_list/$id"`, `"pending_approval"`).
- **Inconsistent `popUpTo` on Logout:** `NavGraph.kt:161, 242` use `popUpTo(0) { inclusive = true }`, whereas lines `191, 316, 347` use `popUpTo(0)` without `inclusive = true`.
- **Wrong ViewModel on Shared Profile Routes:** `NavGraph.kt:345, 354` instantiate `AdminViewModel` for `Screen.Profile` and `Screen.EditProfile` regardless of the logged-in user's role.
- **Unscoped `attendance_list/{sessionId}`:** `NavGraph.kt:398` creates a new `TeacherViewModel` scoped to the `attendance_list/{sessionId}` backStackEntry instead of `"teacher_graph"`.

## 4. Lifecycle & StateFlow Bugs
- **Stale `currentUserId` Captured at Construction (Confirmed Bug):**
  - `NotificationViewModel.kt:16` captures `private val currentUserId = FirebaseAuth.getInstance().currentUser?.uid ?: ""`. Because `notificationViewModel` is created at root `NavGraph` (`NavGraph.kt:80`) during `SplashScreen` before login, `currentUserId` is `""` for unauthenticated users and never updates after login.
  - `AdminViewModel.kt:24-26`, `TeacherViewModel.kt:28`, and `StudentViewModel.kt:29` also capture `currentUserId` once at initialization.
- **Infinite Polling Loop in `TeacherViewModel` (Confirmed Bug):**
  - `TeacherViewModel.kt:365-375` (`monitorSessionTimeout()`) runs `while (true)` with `delay(30000)` in `viewModelScope`, reading `activeSession.value`. Because `activeSession` uses `SharingStarted.WhileSubscribed(5000)`, `activeSession.value` can become stale when no UI is collecting.
- **Side Effects in `ViewModel.init`:** `AdminViewModel.kt:271-306` (`checkPendingApprovals()`) and `StudentViewModel.kt:310-347` (`checkAndGenerateNotifications()`) launch `collect` / `collectLatest` in `init` to insert local/remote notifications.

## 5. Coroutines & Threading
- **Inconsistent Dispatcher Usage & Main-Thread State Mutation:** `AdminViewModel.kt:134, 156, 166, 176, 187, 198, 209, 220, 231, 255` launches on `Dispatchers.IO` and mutates Compose `mutableStateOf` (`_uiState.value = ...`) from `Dispatchers.IO`. `TeacherViewModel.kt` uses `Dispatchers.IO` in `updateAttendanceStatus` (line 288) but default `Main` dispatcher in `startSession` / `stopSession` (lines 190, 216).
- **Unstructured `CoroutineScope` in Repositories:** `AttendanceRepositoryImpl.kt:30` defines `private val repositoryScope = CoroutineScope(Dispatchers.IO + exceptionHandler)` and launches into it from `addSnapshotListener` inside `channelFlow` (lines 38, 66, 109) instead of using `channelFlow`'s `ProducerScope`.

## 6. Error Handling & Code Duplication
- **Silent Exception Swallowing:** `AttendanceRepositoryImpl.kt:45-47, 70-72, 92, 101, 115` contain empty `catch (e: Exception) {}` blocks. `UserRepositoryImpl.kt:70-72` silently catches `doc.toObject(...)` and falls back to a default `Role.student` `User` (lines 80-82).
- **Duplicated Matching Logic:** `AdminViewModel.kt:67-91`, `TeacherViewModel.kt:98-123, 257-267`, and `StudentViewModel.kt:45-76, 102-121` duplicate the exact same digit-extraction and multi-branch department ID/name matching logic.
- **Duplicate `StudentDashboard.kt`:** Both `ui/screens/dashboard/StudentDashboard.kt` and `ui/screens/student/StudentDashboard.kt` exist.
