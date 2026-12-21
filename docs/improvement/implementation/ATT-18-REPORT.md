# ATT-18 — Refactor Firestore and Room Synchronization

## 1. Initial Repository State

- **Branch**: `feat/att-14-scheduling-reporting` (with existing uncommitted work preserved).
- **Prior foundations**: ATT-16 canonical identity (`studentUid`, `teacherUid` vs academic `studentId`, `teacherId`) and Room v10→v11 migration were already in place.

## 2. Existing Synchronization Implementation

- Emulator builds (`BuildConfig.EMULATOR_HOST.isNotEmpty()`) already route reads through `DemoFirestoreReads.demoDocuments`, which uses `channelFlow` + `awaitClose { listener.remove() }`.
- Non-emulator fallback paths in `UserRepositoryImpl` and `NotificationRepositoryImpl` used Firestore `addSnapshotListener` + Room `Flow` emission.

## 3. Confirmed Gaps

1. **Unstructured `CoroutineScope` in `UserRepositoryImpl`** (`getUsersByRole`, `getAllStudentProfiles`): created `CoroutineScope(Dispatchers.IO).launch` on every snapshot event and called `collect` on Room `Flow` before `awaitClose`, making `awaitClose { listenerRegistration.remove() }` unreachable.
2. **Unsupervised `repositoryScope` in `NotificationRepositoryImpl`**: used `CoroutineScope(Dispatchers.IO)` without `SupervisorJob()`, risking permanent cancellation of the repository scope on an uncaught exception.
3. **Silent snapshot errors**: both repositories returned early on `error != null` without logging.
4. **Remaining broader gaps (out of scope for minimal targeted patch)**: remote deletion reconciliation in Room, batch inserts, and logout-time `clearAllTables()` cache isolation.

## 4. Files Changed

- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/UserRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/NotificationRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/App.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/navigation/NavGraph.kt`
- `docs/improvement/implementation/ATT-18-REPORT.md`
- `docs/improvement/implementation/ATT-18-REMAINING-GAPS-ANALYSIS.md`

## 5. Architecture and Behavior Changes

- Replaced unstructured `CoroutineScope(Dispatchers.IO).launch` and `repositoryScope.launch` with `launch(Dispatchers.IO)` inside `channelFlow` so sync coroutines are bound to the flow's `ProducerScope` and cancelled cleanly.
- Wrapped Room `Flow.collect` in `launch { ... }` in `UserRepositoryImpl.getUsersByRole` and `getAllStudentProfiles` so `awaitClose { listenerRegistration.remove() }` is reachable and Firestore listeners are released on cancellation.
- Added `android.util.Log.w` logging when Firestore snapshot listeners report errors or persistence fails.
- Added `onSignOutClearCache: suspend () -> Unit = {}` to `UserRepositoryImpl`, wired `AppDatabase.clearAllTables()` on `Dispatchers.IO` in `App.kt` for non-emulator builds (`BuildConfig.EMULATOR_HOST.isEmpty()`), and routed all 5 normal logout paths in `NavGraph.kt` (`PendingApprovalScreen`, `StudentDashboard`, `TeacherDashboard`, `AdminDashboard`, `ProfileScreen`) through a centralized `performLogout` helper calling `app.userRepository.signOut()`.
- Removed the `FirebaseManager.signOut()` fallback from `performLogout`: if `app?.userRepository` is null or `signOut()` throws, `NavGraph` logs the error, sets `accountNotice.value`, and does not navigate to `Screen.Login.route` pretending logout succeeded.

## 6. Identity and Data-Integrity Considerations

- Preserved ATT-16 canonical `uid` / `userId` checks (`it.id == doc.id`, `it.userId == doc.id`) and Room v11 schema without destructive migrations.

## 7. Tests Executed and Exact Results

- **Android Gradle (`Attendify/gradlew -p Attendify testDebugUnitTest --offline --max-workers=2 --console=plain -Pkotlin.compiler.execution.strategy=in-process`)**:
  - **Environment**: Temurin Java 21.0.12.1
  - **Tasks**: `:app:compileDebugKotlin`, `:app:compileDebugUnitTestKotlin`, `:app:testDebugUnitTest`
  - **Result**: `BUILD SUCCESSFUL in 1m 4s` (`27 actionable tasks: 7 executed, 20 up-to-date`).

## 8. Known Limitations & Remaining Work

- Remote document deletion reconciliation in Room remains intentionally unimplemented pending a safe deletion policy (soft deletion via `status` fields is used; automatic hard-deletion from partial snapshots risks removing valid historical records).
- Connected Android instrumentation tests on a physical/emulated device and production environment checks remain separate from local JVM unit verification.

## 9. ATT-18 Completion Assessment

**Complete (local implementation and JVM unit-test verification)** — listener lifecycle, structured concurrency, snapshot error logging, centralized logout cache isolation, and unsafe fallback removal are implemented and verified locally. Remote deletion policy and connected device/production checks remain separate operational items.
