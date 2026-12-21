# ATT-18 — Remaining Synchronization Gaps Analysis

## Gap 1: Remote Deletion Reconciliation

### Evidence from Source Files
- [`firestore.rules`](file:///home/hab/Documents/projects/university-attendance-App/firestore.rules): Zero `allow delete` rules exist for any collection.
- [`functions/src/`](file:///home/hab/Documents/projects/university-attendance-App/functions/src/sessions.ts) & [`admin-web/src/lib/admin/academic.ts`](file:///home/hab/Documents/projects/university-attendance-App/admin-web/src/lib/admin/academic.ts#L480): `.delete()` is used only for ephemeral operational documents (`attendance_projections`, `attendance_session_slots`, `admin_sessions`). Domain entities (`users`, `students`, `teachers`, `courses`, `academic_periods`, `course_sections`, `attendance_sessions`, `attendance_records`, `notifications`) use status transitions (`inactive`, `archived`, `closed`, `expired`).
- [`DemoFirestoreReads.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/DemoFirestoreReads.kt): Emulator builds emit the live `snapshot.documents` list directly without Room caching.

### Actual Behavior
- Soft-deleted/archived/inactive records are upserted into Room with their updated `status` field.
- Absent documents from filtered Firestore queries are not automatically deleted from Room.

### Security & Data-Integrity Implications
- Automatic hard deletion in Room based on snapshot absence would risk deleting valid historical attendance or academic records when queries are scoped or partially synced.

### Implementation Required?
- **No** — soft deletion is the authoritative contract, and hard-deletion reconciliation in Room is unsafe for historical records.

### Recommended Minimal Solution
- Keep status-based upserts; no Room hard-deletion reconciliation needed.

### Tests Required & Environment-Gated Limitations
- Existing `functions/test/rules.emulator.test.cjs` and `backend.emulator.test.cjs` verify status transitions and preservation of historical records.

---

## Gap 2: Logout Cache Isolation

### Evidence from Source Files
- [`UserRepositoryImpl.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/UserRepositoryImpl.kt#L148-L149): `signOut()` calls `auth.signOut()` without clearing Room tables.
- [`NavGraph.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/navigation/NavGraph.kt#L111-L391): Logout routes call `FirebaseAuth.getInstance().signOut()` / `FirebaseManager.signOut()` and pop the navigation backstack.
- [`UserRepositoryImpl.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/UserRepositoryImpl.kt#L165-L202) & [`NotificationRepositoryImpl.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/NotificationRepositoryImpl.kt#L29-L39): Emulator builds bypass Room and scope reads by `FirebaseManager.currentUser?.uid`.

### Actual Behavior
- `AppDatabase` (`attendify_database`) is a single shared SQLite database on the device.
- In emulator builds, user-scoped reads bypass Room, so a second user does not see the first user's cached data.
- In non-emulator builds, Room tables retain the previous user's cached rows after `signOut()`.

### Security & Data-Integrity Implications
- In non-emulator builds, a second user signing in on the same device could read cached rows from `users`, `students`, or `notifications` if Room is not cleared on logout.
- Because all authoritative writes go through online Cloud Functions (`startAttendanceSession`, `recordAttendance`), there is no offline Room write queue that `clearAllTables()` would destroy.

### Implementation Required?
- **Optional / Deferred for non-emulator builds**: `clearAllTables()` on `Dispatchers.IO` inside `UserRepositoryImpl.signOut()` (and routing `NavGraph` logout through `UserRepository.signOut()`) is safe and prevents cross-account cache leakage in non-emulator builds.

### Recommended Minimal Solution
- Inject `AppDatabase` (or a `clearCache()` helper) into `UserRepositoryImpl.signOut()` to run `appDatabase.clearAllTables()` on `Dispatchers.IO` after `auth.signOut()`.

### Tests Required & Environment-Gated Limitations
- Unit/instrumentation test verifying `signOut()` clears Room tables and cancels active listeners; requires Android instrumentation or Robolectric.
