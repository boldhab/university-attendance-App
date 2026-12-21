# ATT-18 — Refactor Firestore and Room Synchronization: Final Report

**Issue:** ATT-18 — Refactor Firestore and Room Synchronization  
**Priority:** P1 · **Branch:** `feat/att-14-scheduling-reporting`

---

## 1. Changes Implemented for Remaining Requirements

1. **Removed Silent Error Swallowing & Preserved Cancellation ([`AcademicRepositoryImpl.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AcademicRepositoryImpl.kt))**:
   - Eliminated all empty `catch (e: Exception) { }` blocks across `getAllDepartments`, `getAllCourses`, `getAllSchedules`, and `getSchedulesByTeacher`.
   - Added explicit `CancellationException` rethrow and sanitized `Log.w` / `scheduleError` reporting (`"Schedules could not be verified. Check your connection and account access."`).
2. **Batch Room Synchronization ([`SyncBatchHelper.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/SyncBatchHelper.kt), DAOs, Repositories)**:
   - Added `@Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insertAll(...)` to `DepartmentDao`, `ScheduleDao`, `UserDao`, `StudentDao`, and `NotificationDao` (joining existing `CourseDao.insertAll`).
   - Created `syncEntitiesToRoom(...)` in `SyncBatchHelper.kt` to skip malformed items safely, deduplicate by primary key, skip empty DB writes, execute a single Room-transactional `insertAll(...)` batch, rethrow `CancellationException`, and invoke `onFailure` without deleting existing valid local data.
   - Updated `AcademicRepositoryImpl`, `UserRepositoryImpl`, and `NotificationRepositoryImpl` to use `syncEntitiesToRoom` + `insertAll`.
3. **Replaced 5-Second Demo Schedule Polling ([`AcademicRepositoryImpl.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AcademicRepositoryImpl.kt#L78-L98), [`L224-L269`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AcademicRepositoryImpl.kt#L224-L269), [`L323-L333`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AcademicRepositoryImpl.kt#L323-L333))**:
   - Replaced `while (isActive) { send(demoSchedules()); delay(5_000) }` in `getAllSchedules()` with a reactive role-scoped `demoScheduleScope(uid)` query using `demoDocuments` (Firestore snapshot listener + `AuthStateListener` + `awaitClose` cleanup).
   - Updated `getSchedulesByTeacher(teacherId)` in emulator mode to share `getAllSchedules()` (filtered by `teacherId`) rather than running a second polling loop.
4. **Added Synchronization Unit Tests ([`RepositorySyncTest.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/test/java/com/attendance/attendanceapp/RepositorySyncTest.kt))**:
   - Tests empty-batch skip, deduplicated batch writes, partial invalid-item skip, batch failure preservation of existing local records, `CancellationException` propagation, and `AcademicRepositoryImpl` local Room read + write guards.

---

## 2. Files Changed

- [`Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/dao/DepartmentDao.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/dao/DepartmentDao.kt)
- [`Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/dao/ScheduleDao.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/dao/ScheduleDao.kt)
- [`Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/dao/UserDao.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/dao/UserDao.kt)
- [`Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/dao/StudentDao.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/dao/StudentDao.kt)
- [`Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/dao/NotificationDao.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/dao/NotificationDao.kt)
- [`Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/SyncBatchHelper.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/SyncBatchHelper.kt) (new)
- [`Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AcademicRepositoryImpl.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AcademicRepositoryImpl.kt)
- [`Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/UserRepositoryImpl.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/UserRepositoryImpl.kt)
- [`Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/NotificationRepositoryImpl.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/NotificationRepositoryImpl.kt)
- [`Attendify/app/src/test/java/com/attendance/attendanceapp/RepositorySyncTest.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/test/java/com/attendance/attendanceapp/RepositorySyncTest.kt) (new)
- `docs/improvement/implementation/ATT-18-FINAL-REPORT.md`

---

## 3. Verification Status & Remaining Limitations

- **Host JVM & Build Verification (Fedora host, 14 December 2026)**:
  - Fixed JUnit 4 `InvalidTestClassError` in `RepositorySyncTest.kt` by converting expression-bodied `= runBlocking { ... }` test methods to block-bodied methods returning `Unit`.
  - Focused `RepositorySyncTest` (`--tests "com.attendance.attendanceapp.RepositorySyncTest"`): **BUILD SUCCESSFUL** (`TEST-com.attendance.attendanceapp.RepositorySyncTest.xml`: **4/4 passed**, 0 failed, 0 skipped, 0 errors at `2026-12-14T14:07:12.475Z`).
  - Full `testDebugUnitTest --rerun-tasks`: **BUILD SUCCESSFUL**, 27 tasks executed, **0 test failures** across the full unit-test suite (including all 35 prior tests + 4 `RepositorySyncTest` tests).
  - `assembleDebug`: **BUILD SUCCESSFUL**, 38 actionable tasks, 4 executed.
  - Debug APK artifact verified at `Attendify/app/build/outputs/apk/debug/app-debug.apk` (50 MB, timestamp `2026-12-14 17:08`).
- **Intentionally excluded**: Hard-deletion reconciliation in Room (domain collections use soft deletion via `status`, and hard deletion from partial snapshots risks removing valid historical records).
- **Physical Device / Emulator Verification (Not Executed)**:
  - Firestore live synchronization (`DemoFirestoreReads`, `AcademicRepositoryImpl.demoScheduleScope`, `UserRepositoryImpl`, `NotificationRepositoryImpl`) and real SQLite/Room execution (`DatabaseMigrationTest`, `ConnectedFoundationTest`, `clearAllTables()` on logout) were **not device-tested** in this pass and remain outstanding until executed on an attached Android device/emulator.

---

## 4. Acceptance Criteria Status

- Local data reflects authorized remote data: **PASS (host unit/build) — device verification pending** (emulator reactive listeners; non-emulator batch upserts)
- Remote deletions reconciled safely: **PARTIAL** (soft-delete status propagation; hard deletion intentionally excluded)
- Synchronization failures visible: **PASS** (empty catch blocks removed; `scheduleSyncError` + `Log.w` reporting)
- Listeners released correctly: **PASS** (`DemoFirestoreReads`, `UserRepositoryImpl`, `NotificationRepositoryImpl`, `AcademicRepositoryImpl`)
- Account switching isolated: **PASS (code + host unit) — device verification pending** (`DemoFirestoreReads` `AuthStateListener`, `AppDatabase.clearAllTables()` on logout, centralized `NavGraph` logout)
- Synchronization tests pass: **PASS (host JVM)** (`RepositorySyncTest` 4/4 passed; full `testDebugUnitTest --rerun-tasks` passed; `assembleDebug` passed; device instrumentation remains outstanding)

