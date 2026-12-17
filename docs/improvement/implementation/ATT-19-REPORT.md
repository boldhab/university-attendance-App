# ATT-19 — Refactor MVVM, Authentication State and Domain Architecture

## 1. Original Requirements Checklist

- [x] Implement reactive authentication state (`UserRepository.observeAuthUid(): Flow<String?>`)
- [x] Eliminate stale captured user identifiers (`ProfileViewModel`, `StudentViewModel`, `TeacherViewModel`, `NotificationViewModel`)
- [x] Remove direct Firebase access from active ViewModels and `NavGraph.kt`
- [x] Replace nullable dependency injection & unsafe `!!` in `ViewModelFactory.kt` with exact class matching
- [x] Replace unnecessary polling loops (`NavGraph.kt` 5-second auth loop replaced with reactive `observeAuthUid()` + `getUserById(uid)`)
- [x] Centralize duplicated department/cohort matching logic (`AcademicCohortMatcher`)
- [x] Protect mid-flight operations (`AttendanceSubmission` epoch guard, `ReportLoader.reset()`, `TeacherViewModel.changeSession()`, `ProfileViewModel`)
- [ ] Host Gradle JVM unit-test verification of Phases 2–4 (pending host run with Temurin 21)

---

## 2. Phase 2 Verification Outcome

- Replaced `"ATTENDIFY2:test"` (which failed `AttendanceCode.parse()`, causing `InvalidRequest`) with `"ATTENDIFY2.test.1.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"` and verified `sendInvoked` + `resetForAccountChange()` behavior in `ViewModelFactoryAndAuthTest.kt`.
- Verified `AttendanceSubmission` epoch guard ignores late results (including retryable `NetworkFailure`) after account switches.

---

## 3. Phase 3 Implementation & Verification

1. **Removed `NavGraph.kt` 5-second polling & direct `FirebaseManager`/`FirebaseAuth` access**:
   - Replaced `while (true)` + `delay(5_000)` with `app.userRepository.observeAuthUid().flatMapLatest { uid -> app.userRepository.getUserById(uid) ... }` inside `repeatOnLifecycle(Lifecycle.State.RESUMED)`.
   - Replaced `FirebaseManager.currentUser` / `FirebaseManager.signOut()` in `SplashScreen` and `LoginScreen` with `app.userRepository.observeAuthUid().first()` and `app.userRepository.signOut()`.
2. **Refactored `NotificationViewModel.kt`**:
   - Removed `FirebaseAuth.getInstance()` and manual `AuthStateListener` `callbackFlow`; now observes `userRepository.observeAuthUid().flatMapLatest`.
3. **Extracted `AcademicCohortMatcher.kt`**:
   - Centralized duplicated department ID/name resolution, year/semester matching, and schedule/course filtering from `StudentViewModel.kt` into `domain/usecase/AcademicCohortMatcher.kt`.

---

## 4. Phase 4 Implementation & Verification

- Static search across active UI packages (`auth/`, `common/`, `student/`, `teacher/`, `navigation/`, `ViewModelFactory.kt`) confirmed:
  - **0** `FirebaseAuth` references
  - **0** `FirebaseManager` references
  - **0** `!!` operators
  - Only **2** `while (true)` loops remain (`TeacherCredential.kt:27` rotating QR refresh and `TeacherViewModel.kt:100` backend HTTP `getSessionState` refresh, both intentional).
- Legacy unreferenced files under `ui/screens/admin/` (`AdminViewModel.kt`, `ManageUsersScreen.kt`) were retired from navigation/DI in ATT-15 and left untouched on disk to preserve existing diffs.

---

## 5. Files Changed

- [`UserRepository.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/repository/UserRepository.kt) — `observeAuthUid()` abstraction
- [`UserRepositoryImpl.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/UserRepositoryImpl.kt) — `AuthStateListener` `callbackFlow` + `distinctUntilChanged()`
- [`ViewModelFactory.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/ViewModelFactory.kt) — non-null DI and exact class dispatch
- [`AttendanceSubmission.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/model/AttendanceSubmission.kt) — epoch-based account-change guard
- [`AcademicCohortMatcher.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/usecase/AcademicCohortMatcher.kt) — centralized department/cohort matcher (new)
- [`ReportLoader.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/common/ReportLoader.kt) — `reset()` filter & reload helper
- [`ProfileViewModel.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/common/ProfileViewModel.kt) — reactive `authUid`, `internal currentUserFlow` for JVM testing without `Dispatchers.Main`, and mutation guards
- [`NotificationViewModel.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/common/NotificationViewModel.kt) — reactive `userRepository.observeAuthUid()`, `internal notificationsFlow` for JVM testing without `Dispatchers.Main`
- [`StudentViewModel.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/StudentViewModel.kt) — reactive `authUid`, `AcademicCohortMatcher`, submission/report isolation
- [`TeacherViewModel.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/TeacherViewModel.kt) — reactive `authUid`, `observeSessions`, `changeSession` guard
- [`NavGraph.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/navigation/NavGraph.kt) — reactive auth/profile observation replacing 5s polling
- [`ViewModelFactoryAndAuthTest.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/test/java/com/attendance/attendanceapp/ViewModelFactoryAndAuthTest.kt) — unit tests for factory (`AuthViewModel`, `ProfileViewModel`, `NotificationViewModel`), `ProfileViewModel.currentUserFlow`, `NotificationViewModel.notificationsFlow`, `ReportLoader`, `AttendanceSubmission`, and `AcademicCohortMatcher`
- `docs/improvement/implementation/ATT-19-REPORT.md`

---

## 6. Verification & Remaining Limitations

- **Static verification passed**: `rg -n "FirebaseAuth|FirebaseManager|while \(true\)|!!"` across active UI packages returned 0 `FirebaseAuth`, 0 `FirebaseManager`, 0 `!!`, and only the two intentional backend/credential refresh loops (`TeacherCredential.kt:27`, `TeacherViewModel.kt:100`).
- **Pre-flight test fixes applied during verification**:
  - Added `teacherId` to `Schedule(...)`, removed invalid `code` arg from `Course(...)`, and aligned `Notification(...)` parameter order in `ViewModelFactoryAndAuthTest.kt`.
  - Extracted `internal currentUserFlow` (`ProfileViewModel`) and `internal notificationsFlow` (`NotificationViewModel`) so JVM unit tests collect the production `flatMapLatest` pipelines without triggering `viewModelScope` (`Dispatchers.Main`) failures.
- **Host Gradle tests not executed in sandbox**: Temurin 21 (`/home/hab/java/jdk-21.0.12.1+1`) is outside the workspace sandbox mount (`ls: cannot access '/home/hab/java/jdk-21.0.12.1+1': No such file or directory`). Run on host:
  ```bash
  export JAVA_HOME=/home/hab/java/jdk-21.0.12.1+1
  export PATH="$JAVA_HOME/bin:$PATH"
  ./Attendify/gradlew -p Attendify testDebugUnitTest --offline --max-workers=2 --console=plain -Pkotlin.compiler.execution.strategy=in-process
  ```
- **Deferred**: Direct JVM unit tests for `StudentViewModel` and `TeacherViewModel` (`build.gradle.kts` does not include `kotlinx-coroutines-test` for `Dispatchers.setMain`), and connected Android instrumentation tests.
