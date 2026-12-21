# ATT-19 — Architecture Audit Report

## 1. Executive Summary

A read-only audit of the Android MVVM, authentication-state, and domain layers against **ATT-19 (Refactor MVVM, Authentication State and Domain Architecture)** shows that foundational pieces (such as `NotificationViewModel`'s `AuthStateListener` flow, ATT-16 canonical UID models, ATT-18 listener cleanup/logout isolation, and ATT-15 admin route retirement) are in place, while core **reactive auth state**, **stale captured UIDs**, **nullable `ViewModelFactory` `!!` dependencies**, **5-second auth polling in `NavGraph`**, and **duplicated cohort/department matching logic** remain unfinished.

---

## 2. Requirement-by-Requirement Status Matrix

| Requirement | Status | Key Evidence |
|---|---|---|
| Reactive authentication state | **Partially implemented** | `NotificationViewModel.kt:18-20` uses `AuthStateListener`; `UserRepository.kt` has no reactive auth-state flow; `StudentViewModel`, `TeacherViewModel`, `ProfileViewModel` capture UID once. |
| Eliminate stale captured user IDs | **Not implemented** | `StudentViewModel.kt:38`, `TeacherViewModel.kt:34`, `ProfileViewModel.kt:24` capture `currentUserId` in field initializers. |
| Remove direct Firebase access from ViewModels | **Not implemented** | `StudentViewModel.kt:9,25,38`, `TeacherViewModel.kt:13,34,161`, `NotificationViewModel.kt:7,18-20`, `ProfileViewModel.kt:7,24`. |
| Replace nullable DI & unsafe `!!` in `ViewModelFactory` | **Not implemented** | `ViewModelFactory.kt:16-36` uses nullable params + `academicRepository!!`, `attendanceRepository!!`, `notificationRepository!!`. |
| Replace unnecessary polling loops | **Partially implemented** | `NavGraph.kt:106-139` polls `getCurrentUser()` every 5s in `while (true)` (`TeacherViewModel.kt:91` and `TeacherCredential.kt:27` are countdown/credential timers, which are intentional). |
| Extract reusable domain use cases & centralize eligibility | **Not implemented** | `StudentViewModel.kt:62-134` duplicates department ID/name fallback matching; no `domain/usecase/` package exists. |
| Unused / retired admin screens | **Partially implemented** | ATT-15 retired `admin_graph` routes and decoupled `ProfileViewModel`, but unreferenced `ui/screens/admin/` files remain on disk. |
| ViewModel & domain unit tests | **Partially implemented** | Existing JVM tests cover models/repositories (`AccountDestinationTest`, `SessionLifecycleTest`, `AttendanceSubmissionTest`, `TeacherCredentialTest`); no `StudentViewModel`, `TeacherViewModel`, or `ProfileViewModel` unit tests exist. |

---

## 3. Detailed Evidence (File Paths & Line Numbers)

1. **Stale Captured User IDs & Direct Firebase Access in ViewModels**:
   - [`StudentViewModel.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/StudentViewModel.kt#L25-L43): Line `38` captures `private val currentUserId = FirebaseAuth.getInstance().currentUser?.uid ?: ""` at construction; lines `40, 43` bind `currentUser` and `studentProfile` to that static UID.
   - [`TeacherViewModel.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/TeacherViewModel.kt#L34-L52): Line `34` captures `currentUserId` once; lines `36, 52, 161, 212-222` reuse it.
   - [`ProfileViewModel.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/common/ProfileViewModel.kt#L24-L35): Line `24` captures `FirebaseManager.currentUser?.uid ?: ""` once.
   - [`NotificationViewModel.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/common/NotificationViewModel.kt#L18-L20): Calls `FirebaseAuth.getInstance()` directly instead of observing `UserRepository`.
2. **Nullable Dependencies & Unsafe `!!`**:
   - [`ViewModelFactory.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/ViewModelFactory.kt#L15-L38): Constructor defaults `academicRepository`, `attendanceRepository`, and `notificationRepository` to `null` and force-unwraps them (`!!`) on lines `24, 27, 30, 36`.
3. **Auth Polling Loop**:
   - [`NavGraph.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/navigation/NavGraph.kt#L106-L139): `while (true)` loop with `delay(5_000)` polling `FirebaseManager.currentUser` and `app.userRepository.getCurrentUser()`.
4. **Duplicated Business Logic**:
   - [`StudentViewModel.kt`](file:///home/hab/Documents/projects/university-attendance-App/Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/StudentViewModel.kt#L62-L134): Repeats department ID-vs-name matching logic across `enrolledSchedules` and `enrolledCourses`.

---

## 4. Confirmed Architectural Risks

- **Stale UID after account switch**: If a ViewModel survives or is created before auth settles, `currentUserId` stays empty or points to the previous user.
- **Runtime `NullPointerException` risk**: `ViewModelFactory` uses `!!` on nullable repository parameters.
- **Tight coupling to Firebase SDK**: Direct `FirebaseAuth.getInstance()` calls inside ViewModels prevent pure JVM unit testing without mocking static Firebase singletons.

---

## 5. Dependencies Between Unfinished Tasks

1. **Phase 1 (Reactive Auth State & `ViewModelFactory` Non-Null DI)** must come first: exposing `authUidFlow: Flow<String?>` (or `observeCurrentUserId()`) on `UserRepository` and making `ViewModelFactory` dependencies non-null removes both `!!` crashes and direct `FirebaseAuth` access in ViewModels.
2. **Phase 2 (ViewModel `flatMapLatest` Refactor)**: `StudentViewModel`, `TeacherViewModel`, `ProfileViewModel`, and `NotificationViewModel` switch from captured `currentUserId` to `userRepository.observeAuthUid().flatMapLatest { ... }`.
3. **Phase 3 (Navigation Auth Observation)**: Replace `NavGraph.kt`'s `while (true)` polling loop with reactive auth/user observation where safe.
4. **Phase 4 (Domain Use Cases & Unit Tests)**: Extract duplicated department/eligibility helpers into `domain/` and add JVM unit tests for ViewModels and use cases.

---

## 6. Explicitly Deferred Work & Reasons

- **Deleting legacy `ui/screens/admin/` files**: Deferred to avoid destroying existing uncommitted working-tree diffs (already unlinked from `NavGraph` and `ViewModelFactory` in ATT-15).
- **Timer loops in `TeacherViewModel.kt:91` and `TeacherCredential.kt:27`**: Kept as-is; these are active session countdown / credential-rotation timers, not redundant auth polling.
