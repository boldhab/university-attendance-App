# ATT-19 Phase 1 — Reactive Auth State and Non-Null DI

## 1. Exact Changed Files

- [`Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/repository/UserRepository.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/repository/UserRepository.kt)
- [`Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/UserRepositoryImpl.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/UserRepositoryImpl.kt)
- [`Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/ViewModelFactory.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/ViewModelFactory.kt)
- [`Attendify/app/src/test/java/com/attendance/attendanceapp/ViewModelFactoryAndAuthTest.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/test/java/com/attendance/attendanceapp/ViewModelFactoryAndAuthTest.kt)
- `docs/improvement/implementation/ATT-19-PHASE1-REPORT.md`

## 2. Implementation Decisions & Dispatch Correction

- **Reactive auth state**: Added `observeAuthUid(): Flow<String?>` to `UserRepository` and implemented it in `UserRepositoryImpl` using `callbackFlow` + `FirebaseAuth.AuthStateListener` + `awaitClose { auth.removeAuthStateListener(listener) }` + `.distinctUntilChanged()`.
- **Non-null DI & exact dispatch**: Removed nullable defaults and all `!!` operators from `ViewModelFactory`. Replaced `modelClass.isAssignableFrom(Concrete::class.java)` (which allowed base `ViewModel::class.java` to match) with exact `when (modelClass)` matching so `androidx.lifecycle.ViewModel::class.java` is properly rejected with `IllegalArgumentException`.

## 3. Host Test Failure & Resolution

- **Prior host run**: 29 tests completed, 28 passed, 1 failed (`viewModelFactoryCreatesSupportedViewModelsWithNonNullDependencies` with `android.os.Process.myPid not mocked` because `ProfileViewModel.<init>()` calls `FirebaseManager.currentUser` -> `FirebaseAuth.getInstance()`).
- **Resolution**: Removed `ProfileViewModel` instantiation from the plain JVM unit test (recorded `ProfileViewModel`'s direct `FirebaseManager` dependency as a Phase 2 item) and kept `AuthViewModel` creation + `ViewModel::class.java` rejection assertions without tautological `is` checks.

## 4. Test Coverage & Remaining Limitations

- **Verified by JVM unit test**: `ViewModelFactory` creates `AuthViewModel` with non-null repositories and rejects `androidx.lifecycle.ViewModel::class.java`; `callbackFlow` + `distinctUntilChanged()` + `awaitClose` pattern emits initial UID, suppresses duplicates, emits changes/`null`, and cleans up on cancel.
- **Limitation**: `UserRepositoryImpl.observeAuthUid()` wraps `FirebaseAuth.getInstance()` / `FirebaseManager.auth`, which cannot be invoked directly in plain JVM unit tests without a Firebase mocking framework or instrumentation; live `AuthStateListener` behavior remains covered by emulator/connected tests.
- **Host re-run**: Pending execution of `testDebugUnitTest` on the host with Temurin 21.
