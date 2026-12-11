# Attendify — Comprehensive Project Audit

**Date:** 2026-12-07  
**Project:** Attendify (University Attendance Management System)  
**Firebase Project:** `attendify-e8b91` (14 user accounts, 109 Firestore documents)  
**Scope:** Full functional, architectural, database, security, UI/UX, and testing audit of the local repository.

---

## 1. Executive Summary

Attendify is a functional Android (Kotlin / Jetpack Compose) + Firebase (Auth, Firestore, Hosting) university attendance management application with a companion web projector (`web-projector/`). Core user flows—authentication, academic data management, class scheduling, QR session creation/scanning, attendance reporting, notifications, and profile management—are implemented and connected to Firestore and Room.

However, the codebase has accumulated significant **security vulnerabilities**, **architectural debt**, **database/sync inconsistencies**, **UI/UX polish gaps**, and **zero automated test coverage**. Addressing these systematically before adding new features is critical for production readiness.

---

## 2. Functional Audit by Module

### 2.1 Authentication (`AuthViewModel.kt`, `ui/screens/auth/`)
- **Working:** Email/password login, sign-up, password reset (`ForgotPasswordScreen.kt`), verification/pending approval routing (`VerifyScreen.kt`, `PendingApprovalScreen.kt`), and splash session check (`SplashScreen.kt`).
- **Broken / Inconsistent:**
  - `AuthViewModel.signUp()` (`AuthViewModel.kt:51-53`) assigns `status = UserStatus.active` when `role == Role.teacher`, which is rejected by `firestore.rules:38-39` (requires `role == 'student'` and `status == 'pending'`).
  - `login()` and `signUp()` (`AuthViewModel.kt:27-65`) perform no client-side validation (empty fields, email format, password strength) before calling `userRepository`.
- **Incomplete:** `ForgotPasswordScreen.kt:77` and `VerifyScreen.kt:73` contain `// Illustration Placeholder` comments.

### 2.2 Administrator (`AdminViewModel.kt`, `ui/screens/admin/`)
- **Working:** Admin dashboard, user approval/management (`ManageUsersScreen.kt`), academic data management (`ManageAcademicDataScreen.kt` for faculties, departments, courses), and admin reports (`admin/ReportsScreen.kt`).
- **Incomplete:**
  - `ManageAcademicDataScreen.kt:281-285`: The "Edit" `DropdownMenuItem` is a no-op stub (`/* TODO: Implement Edit */`).
- **Broken / Risky:**
  - `AdminViewModel.kt:134-255` mutates Compose `mutableStateOf` from `Dispatchers.IO`.
  - `AdminViewModel.kt:303` and `admin/ReportsScreen.kt:109, 269` catch exceptions and only call `Log.e(...)` without surfacing user-facing error states.

### 2.3 Teacher (`TeacherViewModel.kt`, `ui/screens/teacher/`)
- **Working:** Teacher dashboard, class schedule view, starting/stopping QR attendance sessions (`StartSessionScreen.kt`, `QRDisplayScreen.kt`), viewing live attendance lists (`attendance_list/{sessionId}`), manual status updates, and teacher reports (`teacher/ReportsScreen.kt`).
- **Broken / Incomplete:**
  - `QRDisplayScreen.kt:215-222`: `"Refresh QR Code"` button has an empty `onClick = { /* Refresh QR */ }` handler.
  - `TeacherViewModel.monitorSessionTimeout()` (`TeacherViewModel.kt:365-375`) runs an infinite `while (true)` loop reading `activeSession.value`, which can become stale when no UI is collecting (`SharingStarted.WhileSubscribed(5000)`).
  - `StartSessionScreen.kt:113`: `durationMinutes` slider allows up to `500` minutes (>8 hours).
  - `NavGraph.kt:398` scopes `TeacherViewModel` to `attendance_list/{sessionId}` instead of `"teacher_graph"`.

### 2.4 Student (`StudentViewModel.kt`, `ui/screens/student/`)
- **Working:** Student dashboard, enrolled courses, class schedules, QR code scanning & manual code entry (`QRScannerScreen.kt`), and attendance history.
- **Duplicated:**
  - `ui/screens/dashboard/StudentDashboard.kt` (302 lines) is unused dead code; `NavGraph.kt:22, 180` renders `ui/screens/student/StudentDashboard.kt`.
- **Broken / Risky:**
  - `QRScannerScreen.kt:69-74, 144-156` accepts any scanned QR string or manual code with no proximity, geofencing, Wi-Fi/BLE, or device binding.
  - `AttendanceRepositoryImpl.kt:205-230` (`findSessionByQrCode`) only checks `isActive == true` and does not validate `date + durationMinutes` or `maxStudents`.

### 2.5 Notifications (`NotificationViewModel.kt`)
- **Working:** Local Room + Firestore notification storage and display.
- **Broken:**
  - `NotificationViewModel.kt:16` captures `currentUserId = FirebaseAuth.getInstance().currentUser?.uid ?: ""` at construction time. Because it is created at root `NavGraph` (`NavGraph.kt:80`) during `SplashScreen` before login, `currentUserId` remains `""` after login.

### 2.6 Profile Management (`ProfileViewModel.kt`, `NavGraph.kt`)
- **Broken:**
  - `NavGraph.kt:345, 354` instantiates `AdminViewModel` for `Screen.Profile` and `Screen.EditProfile` regardless of whether the logged-in user is a Student, Teacher, or Admin.

### 2.7 Web Projector (`web-projector/index.html`, `web-projector/firebase.json`)
- **Working:** Displays QR code and countdown timer for a session.
- **Vulnerable:**
  - Static QR code and `endTime` passed in URL query parameters (`?code=...&endTime=...`), allowing screenshot/link sharing and client-side timer bypass.
  - Missing HTTP security headers in `web-projector/firebase.json` and missing Subresource Integrity (`integrity`) on `qrcode.min.js` in `web-projector/index.html:8`.

---

## 3. Cross-Cutting Findings Summary

| Area | Key Findings |
| :--- | :--- |
| **Security** | Students can read `attendance_sessions` (including `qrCode`); students can create arbitrary `attendance_records` without server-side validation; missing teacher ownership checks; static QR codes. |
| **Architecture** | Nullable `ViewModelFactory` with `!!`; direct `FirebaseAuth` calls in ViewModels; stale `currentUserId` in `init`; duplicated department/year/semester matching logic; empty `BottomNav.kt`. |
| **Database & Sync** | `AppDatabase` v10 with destructive migrations; 9/10 entities missing `ForeignKey`; `ScheduleEntity` missing indices; `studentId` mismatch (`SE4-001` vs `uid`) in `seed-db.js`; case-sensitivity mismatch in `AttendanceDao`. |
| **UI/UX** | 118 hardcoded `Color(0x...)` calls; 0 `stringResource(...)` usages; 64 `contentDescription = null` icons; silent `Log.e` error handling; dead `StudentDashboard.kt`. |
| **Testing** | 0 unit tests, 0 UI/instrumented tests, 0 security rule tests; `ExampleInstrumentedTest` has wrong package name. |

---

## 4. Deliverable Index

- [`ARCHITECTURE_REVIEW.md`](./ARCHITECTURE_REVIEW.md) — MVVM, DI, Navigation, Coroutines, StateFlow, and Lifecycle analysis.
- [`DATABASE_REVIEW.md`](./DATABASE_REVIEW.md) — Room, Firestore, Entities, DAOs, Mappers, and `seed-db.js` analysis.
- [`SECURITY_REVIEW.md`](./SECURITY_REVIEW.md) — Firestore rules, QR attendance fraud, Web Projector, Auth, and Credential analysis.
- [`UI_UX_REVIEW.md`](./UI_UX_REVIEW.md) — Resources, Design System, Accessibility, Error/Loading states, and Screen audit.
- [`TESTING_REVIEW.md`](./TESTING_REVIEW.md) — Current test coverage gaps and recommended testing strategy.
- [`IMPROVEMENT_BACKLOG.md`](./IMPROVEMENT_BACKLOG.md) — Prioritized, sprint-grouped backlog of all issues with acceptance criteria.
- [`DEVELOPMENT_ROADMAP.md`](./DEVELOPMENT_ROADMAP.md) — Multi-sprint execution plan and milestones.
