# Improvement Backlog — Attendify

**Date:** 2026-12-07  
**Legend:** Severity/Priority: `Critical`, `High`, `Medium`, `Low` | Complexity: `S` (Small), `M` (Medium), `L` (Large)

---

## Sprint 2 — Critical Security & Data Integrity

### ATT-001: Move Attendance Marking & QR Validation to Cloud Functions
- **Severity / Priority:** Critical / Critical | **Complexity:** L
- **Description:** Students can currently read `attendance_sessions` (including `qrCode`) and create arbitrary `attendance_records` directly in Firestore.
- **Current Behavior:** `firestore.rules:92-96` allows `isActiveUser()` to read `attendance_sessions`; `firestore.rules:102-111` allows students to create `attendance_records` without validating session active status, time window, `maxStudents`, or duplicate records.
- **Expected Behavior:** Attendance marking is executed via a callable Cloud Function that validates session `isActive`, `[date, date + durationMinutes]`, `maxStudents`, enrollment, duplicate prevention, and rotating QR token.
- **Root Cause:** Client-side Firestore writes without server-side business rule enforcement.
- **Affected Files:** `firestore.rules`, `AttendanceRepositoryImpl.kt`, `functions/` (new).
- **Proposed Solution:** Implement `markAttendance` Cloud Function; remove direct student `create` on `attendance_records` and student `read` on `attendance_sessions` `qrCode`.
- **Acceptance Criteria:** Direct student writes to `attendance_records` are denied by `firestore.rules`; `markAttendance` rejects expired, full, or duplicate submissions.
- **Dependencies:** None.

### ATT-002: Enforce Teacher Ownership & Tighten `students` Creation in `firestore.rules`
- **Severity / Priority:** Critical / Critical | **Complexity:** M
- **Description:** Any active teacher can modify any session/attendance record or send notifications to any user; any signed-in user can create a `students` doc for their UID.
- **Current Behavior:** `firestore.rules:94, 103, 109, 118` lack ownership checks; `firestore.rules:54-58` allows `pending` or `teacher` users to create `students/{uid}`.
- **Expected Behavior:** Teachers can only manage sessions/records for their own courses/sessions; `students/{uid}` creation is restricted to admins or verified student sign-ups.
- **Root Cause:** Overly broad role checks in `firestore.rules`.
- **Affected Files:** `firestore.rules`.
- **Proposed Solution:** Add `resource.data.teacherId == request.auth.uid` (and `request.resource.data.teacherId == request.auth.uid`) checks and restrict `students` creation.
- **Acceptance Criteria:** Cross-teacher writes and unauthorized `students` doc creation fail in Firebase Emulator tests.
- **Dependencies:** None.

### ATT-003: Implement Rotating QR Tokens & Secure Web Projector
- **Severity / Priority:** High / Critical | **Complexity:** L
- **Description:** QR codes are static and passed in URL query parameters (`?code=...&endTime=...`), enabling screenshot sharing and client-side timer bypass.
- **Current Behavior:** `web-projector/index.html:103-143` renders static QR from URL params; `QRDisplayScreen.kt:215-222` has an empty `"Refresh QR Code"` handler; `web-projector/firebase.json` lacks security headers; `index.html:8` lacks SRI.
- **Expected Behavior:** QR tokens rotate periodically (e.g., TOTP/HMAC); Web Projector fetches live state securely, has CSP/security headers in `firebase.json`, and uses SRI for `qrcode.min.js`.
- **Root Cause:** Static URL-based QR design.
- **Affected Files:** `QRDisplayScreen.kt`, `QRScannerScreen.kt`, `web-projector/index.html`, `web-projector/firebase.json`.
- **Proposed Solution:** Implement rotating signed tokens, wire `"Refresh QR Code"`, add `headers` to `firebase.json`, and add `integrity` attribute to `qrcode.min.js`.
- **Acceptance Criteria:** Old QR codes expire after rotation window; `firebase.json` serves `CSP`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`.
- **Dependencies:** ATT-001.

### ATT-004: Fix `studentId` Identity Mismatch in `seed-db.js` & `AttendanceDao` Case Sensitivity
- **Severity / Priority:** Critical / High | **Complexity:** S
- **Description:** `seed-db.js` stores `studentId: 'SE4-001'` in `students/{uid}` but `studentId: studentUid` in `attendance_records`. `AttendanceDao.kt:42-47` documents uppercase `"PRESENT"` while data uses `"Present"`.
- **Current Behavior:** Queries mixing `'SE4-001'` and `uid` or uppercase status strings return empty results.
- **Expected Behavior:** Consistent `studentId` (Auth `uid`) across `students` and `attendance_records`, and consistent `"Present"`/`"Absent"`/`"Permission"` casing.
- **Root Cause:** Inconsistent ID convention in `seed-db.js:162-220` and stale comments/queries in `AttendanceDao.kt`.
- **Affected Files:** `scripts/seed-db.js`, `scripts/inspect-db.js`, `AttendanceDao.kt`.
- **Proposed Solution:** Standardize on `uid` for `studentId` references (keep `studentCode` for `'SE4-001'`), and align `AttendanceDao` status queries.
- **Acceptance Criteria:** `AttendanceDao.getAttendanceByStudent` returns expected records for seeded students.
- **Dependencies:** None.

---

## Sprint 3 — Architecture, Lifecycle & Database Hardening

### ATT-005: Fix Stale `currentUserId` in ViewModels & Abstract `FirebaseAuth`
- **Severity / Priority:** High / High | **Complexity:** M
- **Description:** `NotificationViewModel`, `AdminViewModel`, `TeacherViewModel`, and `StudentViewModel` capture `FirebaseAuth.getInstance().currentUser?.uid ?: ""` once at construction.
- **Current Behavior:** `NotificationViewModel` created at root `NavGraph` (`NavGraph.kt:80`) before login permanently holds `currentUserId = ""`.
- **Expected Behavior:** ViewModels observe reactive auth state from `UserRepository` instead of capturing `uid` in `init`.
- **Root Cause:** Direct `FirebaseAuth.getInstance()` calls in ViewModel constructors.
- **Affected Files:** `NotificationViewModel.kt`, `AdminViewModel.kt`, `TeacherViewModel.kt`, `StudentViewModel.kt`, `UserRepository.kt`.
- **Proposed Solution:** Expose `currentUserFlow` in `UserRepository` and drive ViewModel streams with `flatMapLatest`.
- **Acceptance Criteria:** Notifications load immediately after login without recreating `NavGraph`.
- **Dependencies:** None.

### ATT-006: Harden `ViewModelFactory`, Coroutine Dispatchers & Repository Scopes
- **Severity / Priority:** High / High | **Complexity:** M
- **Description:** `ViewModelFactory.kt:15-45` uses nullable params with `!!`; `AdminViewModel` mutates `mutableStateOf` on `Dispatchers.IO`; `AttendanceRepositoryImpl.kt:30` uses an unstructured `repositoryScope`.
- **Current Behavior:** Risk of `NullPointerException`, main-thread state violations, and leaked coroutines.
- **Expected Behavior:** Non-null constructor dependencies in `ViewModelFactory`, main-safe state updates, and structured `channelFlow` concurrency.
- **Root Cause:** Manual DI shortcuts and unstructured coroutine usage.
- **Affected Files:** `ViewModelFactory.kt`, `AdminViewModel.kt`, `TeacherViewModel.kt`, `AttendanceRepositoryImpl.kt`.
- **Proposed Solution:** Make `ViewModelFactory` dependencies non-null; remove `Dispatchers.IO` from ViewModel `launch` blocks; use `channelFlow`'s `ProducerScope`.
- **Acceptance Criteria:** Zero `!!` in `ViewModelFactory`; no `mutableStateOf` mutations off `Main`.
- **Dependencies:** None.

### ATT-007: Fix Navigation Routes, `popUpTo`, Profile ViewModel & `TeacherViewModel` Scoping
- **Severity / Priority:** Medium / High | **Complexity:** M
- **Description:** `NavGraph.kt` uses hardcoded route strings, inconsistent `popUpTo(0)`, always passes `AdminViewModel` to `Profile`/`EditProfile`, and scopes `attendance_list/{sessionId}` to the screen instead of `"teacher_graph"`. `BottomNav.kt` is empty.
- **Current Behavior:** Role-specific profile behavior breaks; `TeacherViewModel` state is lost on `attendance_list`.
- **Expected Behavior:** All routes use `Routes.kt` `Screen` objects; logout consistently uses `popUpTo(0) { inclusive = true }`; `Profile`/`EditProfile` use `ProfileViewModel`; `attendance_list` shares `"teacher_graph"` ViewModel.
- **Root Cause:** Incremental navigation additions without refactoring.
- **Affected Files:** `NavGraph.kt`, `Routes.kt`, `BottomNav.kt`.
- **Proposed Solution:** Standardize `NavGraph.kt` routes and scoping; remove or implement `BottomNav.kt`.
- **Acceptance Criteria:** All navigation flows work across Student, Teacher, and Admin roles with consistent back-stack clearing.
- **Dependencies:** ATT-005.

### ATT-008: Room Migrations, Foreign Keys, Indices & Deduplicated Matching Logic
- **Severity / Priority:** Medium / Medium | **Complexity:** M
- **Description:** `AppDatabase.kt` uses destructive migrations; 9/10 entities lack `ForeignKey`; `ScheduleEntity` lacks indices; department/year/semester matching is duplicated across 3 ViewModels.
- **Current Behavior:** Schema upgrades wipe local data; full table scans on `ScheduleDao`; duplicated helper logic.
- **Expected Behavior:** `exportSchema = true` with explicit `Migration`s, `ForeignKey`s, `ScheduleEntity` indices, and a shared matching utility.
- **Root Cause:** Rapid prototyping without schema migration discipline.
- **Affected Files:** `AppDatabase.kt`, `ScheduleEntity.kt`, `AdminViewModel.kt`, `TeacherViewModel.kt`, `StudentViewModel.kt`.
- **Proposed Solution:** Enable `exportSchema = true`, add indices/foreign keys, and extract shared academic matching helper.
- **Acceptance Criteria:** Room schema exports cleanly; shared helper replaces all 3 duplicated blocks.
- **Dependencies:** None.

---

## Sprint 4 — UI/UX Polish, Completeness & Testing

### ATT-009: Centralize Material 3 Theme, Strings & Accessibility
- **Severity / Priority:** Medium / Medium | **Complexity:** M
- **Description:** 118 hardcoded `Color(0x...)` calls, 0 `stringResource(...)` usages, `app_name` is `"AttendanceApp"`, and 64 `contentDescription = null` icons.
- **Current Behavior:** Inconsistent styling and poor screen-reader accessibility.
- **Expected Behavior:** Centralized Material 3 `ColorScheme`/typography, `strings.xml` resources, `"Attendify"` app name, and meaningful `contentDescription` on interactive icons.
- **Root Cause:** Direct inline styling during initial UI build.
- **Affected Files:** `strings.xml`, `colors.xml`, `themes.xml`, `ui/screens/**`.
- **Proposed Solution:** Create M3 theme tokens, extract strings, and audit `contentDescription` on interactive elements.
- **Acceptance Criteria:** `app_name` is `"Attendify"`; interactive icons have non-null `contentDescription`.
- **Dependencies:** None.

### ATT-010: Remove Dead `StudentDashboard.kt`, Complete Edit Stub & Surface UI Errors
- **Severity / Priority:** Medium / Medium | **Complexity:** M
- **Description:** `ui/screens/dashboard/StudentDashboard.kt` is dead code; `ManageAcademicDataScreen.kt:281-285` Edit action is a TODO; `AuthViewModel` lacks input validation; ViewModels/screens swallow errors with `Log.e`.
- **Current Behavior:** Dead code in repo, non-functional Edit menu item, and silent failures.
- **Expected Behavior:** Dead file removed, Edit dialog implemented, `AuthViewModel` validates inputs, and UI displays user-friendly error messages.
- **Root Cause:** Unfinished feature stubs.
- **Affected Files:** `ui/screens/dashboard/StudentDashboard.kt`, `ManageAcademicDataScreen.kt`, `AuthViewModel.kt`, `ForgotPasswordScreen.kt`, `VerifyScreen.kt`.
- **Proposed Solution:** Delete dead file, implement Edit dialog, add input validation, and wire Snackbar/error states.
- **Acceptance Criteria:** Edit action updates academic data; invalid login/signup inputs show inline errors.
- **Dependencies:** None.

### ATT-011: Build Unit, Instrumented & Security Rules Test Suite
- **Severity / Priority:** High / High | **Complexity:** L
- **Description:** Zero unit, UI, or security rules tests exist; `ExampleInstrumentedTest.kt` has the wrong package name.
- **Current Behavior:** No automated regression safety net.
- **Expected Behavior:** Unit tests for Mappers/ViewModels, Room DAO instrumented tests, Compose UI tests, and Firestore rules tests.
- **Root Cause:** Tests were not written during initial development.
- **Affected Files:** `app/src/test/**`, `app/src/androidTest/**`, `firestore.rules` test suite.
- **Proposed Solution:** Fix `ExampleInstrumentedTest.kt` package, add `kotlinx-coroutines-test` unit tests, Room in-memory tests, and Firebase Emulator rules tests.
- **Acceptance Criteria:** `./gradlew test` and emulator rules tests pass in CI.
- **Dependencies:** ATT-001, ATT-002, ATT-005.
