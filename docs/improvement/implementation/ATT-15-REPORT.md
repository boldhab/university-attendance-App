# ATT-15 — Migrate and Retire the Mobile Administrator Module

## 1. Initial Repository State

- Administrator web modules (`admin-web/`) were already implemented for dashboard, student approvals, teacher provisioning, academic catalogs, schedules, and reporting (ATT-09 through ATT-14).
- Android `AccountDestination.kt` mapped `Role.admin` to `"admin_graph"`, `NavGraph.kt` declared `admin_graph` with `AdminDashboard`, `manage_users`, `admin_reports`, `ScheduleManagement`, `AcademicManagement`, `CreateTeacher`, `ViewSchedules`, and `EditUser`, and `ProfileScreen` / `EditProfileScreen` depended on `AdminViewModel`.

## 2. Changes Implemented

1. **Added [`AdminWebNoticeScreen.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/admin/AdminWebNoticeScreen.kt)**:
   - Displays an Administrator Web Portal notice explaining that administrator management has moved to the dedicated Admin Web application, with a Sign Out button wired to `performLogout(false)`.
2. **Retired `admin_graph` and Obsolete Admin Routes ([`Routes.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/navigation/Routes.kt), [`AccountDestination.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/navigation/AccountDestination.kt), [`NavGraph.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/navigation/NavGraph.kt))**:
   - Replaced `AdminDashboard`, `ScheduleManagement`, `CreateTeacher`, `AcademicManagement`, `ViewSchedules`, `UserManagement`, and `EditUser` in `Routes.kt` with `Screen.AdminWebNotice` (`"admin_web_notice"`).
   - Updated `AccountDestination.kt` so `Role.admin` routes to `Screen.AdminWebNotice.route` (preserving `teacher_graph`, `student_graph`, `"pending_approval"`, and `Screen.Login.route`).
   - Removed the `admin_graph` nested navigation block and all obsolete admin management routes from `NavGraph.kt`, replacing them with `composable(Screen.AdminWebNotice.route) { AdminWebNoticeScreen(onLogout = { performLogout(false) }) }`.
3. **Decoupled Shared Profile from `AdminViewModel` ([`ProfileViewModel.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/common/ProfileViewModel.kt), [`ViewModelFactory.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/ViewModelFactory.kt))**:
   - Added `currentUser`, `studentProfile`, and `departments` `StateFlow`s to `ProfileViewModel`, removed `AdminViewModel` from `ViewModelFactory`, and switched `ProfileScreen` / `EditProfileScreen` in `NavGraph.kt` to `ProfileViewModel`.
4. **Updated Routing Tests ([`AccountDestinationTest.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/test/java/com/attendance/attendanceapp/AccountDestinationTest.kt), [`ConnectedFoundationTest.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/androidTest/java/com/attendance/attendanceapp/ConnectedFoundationTest.kt))**:
   - Updated active `Role.admin` destination assertions from `"admin_graph"` to `Screen.AdminWebNotice.route`.
5. **Preserved Source Files**:
   - Legacy files under `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/admin/` (such as `AdminDashboard.kt`, `AdminViewModel.kt`, `ManageUsersScreen.kt`, etc.) were left intact on disk (unreferenced) to preserve existing uncommitted diffs.

## 3. Verification & Remaining Limitations

- **`rg -n 'admin_graph|Screen\.AdminDashboard|Role\.admin|AdminWebNoticeScreen' Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/`**:
  - Passed — zero occurrences of `admin_graph` or `Screen.AdminDashboard` remain in `ui/`. Only `AccountDestination.kt:11`, `AdminWebNoticeScreen.kt:20`, and `NavGraph.kt:27, 345` matched.
- **Android Gradle (`testDebugUnitTest`)**:
  - Not executed inside the sandbox because `/home/hab/java/jdk-21.0.12.1+1` is outside the workspace sandbox mount. Must be run on the host with Temurin 21 to verify compilation and unit tests (`AccountDestinationTest`, etc.).

## 4. ATT-15 Completion Assessment

**Implemented — verification pending** (active `admin_graph` and obsolete mobile admin routes retired; awaiting host `testDebugUnitTest` run).
