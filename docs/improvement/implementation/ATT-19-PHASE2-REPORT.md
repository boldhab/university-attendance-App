# ATT-19 Phase 2 — Remove Direct Firebase Access and Stale User IDs

## 1. Verified Completed Requirements

- Direct `FirebaseAuth` and `FirebaseManager` access removed from `ProfileViewModel`, `StudentViewModel`, and `TeacherViewModel` (verified via `rg`).
- Static `currentUserId` fields removed; user-scoped flows (`currentUser`, `studentProfile`, `teacherSchedules`, `courseReport`, `attendanceReport`, `observeSessions`) derive from `userRepository.observeAuthUid()` using `flatMapLatest`.
- `AttendanceSubmission` epoch guard (`resetForAccountChange()`) prevents late results from an old account from overwriting the new account's UI state or retaining pending retries.
- `ReportLoader.reset()` clears prior filters and triggers fresh loads across account transitions.

## 2. Defects Discovered & Fixed in Final Pass

1. **`TeacherViewModel.changeSession()` & `pendingStart` stale-account leak** (`TeacherViewModel.kt:154-174, 215-221`):
   - `changeSession()` previously wrote `_uiState.value`, incremented `sessionRefresh`, and called `reportLoader.refresh()` without verifying `authUid.value == activeUid` after `operation()` completed, and `authUid.drop(1)` did not clear `pendingStart` or `_uiState.value`.
   - **Fixed**: `changeSession()` now captures `activeUid`, rejects blank UIDs, and only updates `_uiState`, `sessionRefresh`, and `reportLoader.refresh()` if `authUid.value == activeUid`; `authUid.drop(1)` resets `pendingStart = null`, `_uiState.value = TeacherUiState.Idle`, and `reportLoader.reset()`.
2. **`ProfileViewModel` mutation stale-UID & state-reset gap** (`ProfileViewModel.kt:25-75`):
   - `updateProfile()` and `changePassword()` previously wrote `_uiState.value` without checking whether `observeAuthUid()` changed mid-flight, and `_uiState` was not reset on UID change.
   - **Fixed**: `authUid` resets `_uiState.value = ProfileUiState.Idle` via `.onEach`, and `updateProfile()` / `changePassword()` verify `userRepository.observeAuthUid().first() == activeUid` before mutating `_uiState.value`.
3. **10-second polling in `TeacherViewModel.observeSessions()`**:
   - Verified `AttendanceRepository.getSessionState(sessionId)` is a `suspend` backend HTTP call with no reactive `Flow` alternative. Keeping the 10-second loop inside `combine(authUid, sessionRefresh).flatMapLatest` is necessary and cancels cleanly on sign-out or account switch.

## 3. Files Changed

- [`ProfileViewModel.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/common/ProfileViewModel.kt)
- [`StudentViewModel.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/StudentViewModel.kt)
- [`TeacherViewModel.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/TeacherViewModel.kt)
- [`AttendanceSubmission.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/model/AttendanceSubmission.kt)
- [`ReportLoader.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/common/ReportLoader.kt)
- [`ViewModelFactoryAndAuthTest.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/test/java/com/attendance/attendanceapp/ViewModelFactoryAndAuthTest.kt)
- `docs/improvement/implementation/ATT-19-PHASE2-REPORT.md`

## 4. Tests Added / Corrected

- [`ViewModelFactoryAndAuthTest.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/test/java/com/attendance/attendanceapp/ViewModelFactoryAndAuthTest.kt):
  - `viewModelFactoryCreatesAuthAndProfileViewModelsAndRejectsBaseViewModel`
  - `profileViewModelReactsToAuthUidSwitchAndSignOut`
  - `attendanceSubmissionIgnoresLateResultAfterAccountChange` (valid rotating code `ATTENDIFY2.test.1.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA` + `sendInvoked` assertion)
  - `reportLoaderResetsFilterAndIsolatesAccountsOnUidSwitch` (verifies `ReportLoader.reset()` clears previous `courseId` filter, `flatMapLatest` emits `Loading` on switch, and sign-out emits `Unavailable`)

## 5. Verification Status

- **Implemented**: All Phase 2 production and test changes.
- **Not tested in this sandbox**: `Attendify/gradlew -p Attendify testDebugUnitTest --offline --max-workers=2 --console=plain -Pkotlin.compiler.execution.strategy=in-process` could not run because `/home/hab/java/jdk-21.0.12.1+1` is outside the workspace sandbox mount. Must be executed on the host.
- **Deferred**:
  - Direct JVM unit tests for `StudentViewModel` and `TeacherViewModel` (`Attendify/app/build.gradle.kts` lacks `kotlinx-coroutines-test` for `Dispatchers.setMain`).
  - Phase 3 (`NavGraph` 5-second auth polling replacement) and Phase 4 (`NotificationViewModel` direct `FirebaseAuth` removal + domain use-case extraction).
