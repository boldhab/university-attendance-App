# ATT-25 — Stage 1: Architecture Audit and Implementation Plan

**Issue:** ATT-25 — Implement Attendance Correction Requests, Audit Logs and Report Exports  
**Priority:** P1 | **Milestone:** M6 — Advanced Features  
**Base Branch:** `feat/att-23-accessibility-dark-mode-localization` (`56b4d6f`)  
**Feature Branch:** `feat/att-25-attendance-corrections-audit-exports`  
**Worktree:** `/home/hab/Documents/projects/university-attendance-App-att25`

---

## 1. Current Architecture

- **Backend (`functions/src/`, `firestore.rules`, `firestore.indexes.json`):** `VERIFIED`
  - Cloud Functions (`functions/src/index.ts`) expose HTTPS `onRequest` endpoints via `post(...)`: `accountContext`, `activeContext`, `registerStudent`, `manageStudentLifecycle`, `approveStudent`, `deactivateAccount`, `registrationDepartments`, `startAttendanceSession`, `closeAttendanceSession`, `attendanceSessionState`, `academicContext`, `recordStudentAttendance`, `readAttendanceReport`, `attendanceDisplayCredential`, `createAttendanceProjection`, `revokeAttendanceProjection`, `exchangeAttendanceProjection`, `readAttendanceProjection`.
  - No teacher or student attendance correction Cloud Function exists in `functions/src/index.ts`. `VERIFIED`
  - `firestore.rules` denies all client writes to `attendance_records` (line 118) and denies all client reads and writes to `attendance_corrections/{id}` (`allow read, write: if false;`, line 141). No `audit_logs` match block exists in `firestore.rules` (default-denied). `VERIFIED`
- **Admin Web (`admin-web/`):** `VERIFIED`
  - `admin-web/src/lib/admin/corrections.ts` implements `correctAttendance(admin, raw)` for **administrators only**, dispatched via `src/app/api/admin/[operation]/route.ts` (`"correction"`).
  - `admin-web/src/lib/admin/reporting.ts` (`readReports`) delegates to `loadAttendanceReport` in `functions/src/reports`.
  - **No PDF or CSV export functionality** exists in `admin-web/src/` (`pdf`, `csv`, `Blob`, `download` absent). `VERIFIED`
- **Android (`Attendify/app/`):** `VERIFIED`
  - Student attendance history (`AttendanceHistory.kt`), student dashboard (`StudentDashboard.kt`), teacher attendance list (`AttendanceListScreen.kt`), and teacher dashboard (`TeacherDashboard.kt`) are read-only for attendance records; `AttendanceListScreen.kt` displays an administrative-correction notice (per ATT-22).
  - Shared `NotificationViewModel` / `NotificationScreen` / `NotificationBadgeIcon` (ATT-23) provide user notifications and unread counts.

---

## 2. Dependency Status

| Dependency | Status | Evidence |
| --- | --- | --- |
| **ATT-04** (Account boundaries & auth) | `VERIFIED` (Implemented) | `accountContext`, `activeContext`, `docs/architecture/SECURITY.md` |
| **ATT-08** (Canonical attendance & reporting) | `VERIFIED` (Implemented) | `readAttendanceReport`, `attendance-v1-provisional`, shared policy in `functions/src/reports.ts` |
| **ATT-11** (Student management & lifecycle) | `VERIFIED` (Implemented) | `manageStudentLifecycle`, `approveStudent`, `deactivateAccount`, `admin-web/src/lib/admin/students.ts` |
| **ATT-12** (Teacher management & provisioning) | `VERIFIED` (Implemented) | `admin-web/src/lib/admin/teachers.ts`, `provisionTeacher` |
| **ATT-13** (Academic catalog & enrollments) | `VERIFIED` (Implemented) | `academicContext`, `admin-web/src/lib/admin/academic.ts`, `contracts.ts` |
| **ATT-14** (Scheduling & admin reporting/corrections) | `VERIFIED` (Implemented) | `admin-web/src/lib/admin/schedules.ts`, `reporting.ts`, `corrections.ts` |
| **ATT-22 / ATT-23** (Teacher/Student mobile UI, dark mode, accessibility) | `VERIFIED` (Implemented) | `feat/att-23-accessibility-dark-mode-localization` (`56b4d6f`) |

---

## 3. Existing Correction Functionality

- **Admin-only correction (`admin-web/src/lib/admin/corrections.ts`):** `VERIFIED`
  - Validates `requestId` (UUID), `recordId` (64-char hex = `sha256([sessionId, studentUid])`), `expectedStatus` & `status` (`"Present" | "Absent" | "Permission"`), and `reason` (5–500 chars).
  - Uses `adminTransaction` with idempotency key `attendance_corrections/{sha256(uid:requestId)}`, updates `attendance_records` (`status`, `correctionRevision`, `lastCorrectionId`, `correctedAt`), updates `attendance_sessions.attendanceCount`, and writes an audit doc.
- **Gaps for ATT-25:** `VERIFIED`
  - No student-initiated correction request workflow (`PENDING -> APPROVED / REJECTED`).
  - No teacher-facing correction review or direct correction Cloud Function.
  - `ReportMember` in `functions/src/reports.ts` omits `recordId`, preventing mobile/web clients from referencing canonical `attendance_records/{recordId}` directly from report responses.

---

## 4. Attendance Schema Analysis

- **`attendance_records/{recordId}`:** Canonical ID is `sha256([sessionId, studentUid])`, `recordingVersion === 1`, `status` in `{"Present", "Absent", "Permission"}`, `correctionRevision`, `lastCorrectionId`, `correctedAt`. `VERIFIED`
- **`attendance_sessions/{sessionId}`:** Holds `courseId`, `teacherUid`, `periodId`, `status` (`ACTIVE`/`CLOSED`), `maxStudents`, `attendanceCount`. `VERIFIED`
- **Missing `recordId` in `ReportMember`:** `ReportMember` must optionally/canonically expose `recordId` (or deterministic `sessionId + studentUid` derivation) for existing records. `VERIFIED`

---

## 5. Correction Workflow Design

### Lifecycle
`PENDING → APPROVED` | `PENDING → REJECTED`

### Proposed `attendance_correction_requests/{requestId}` Schema
- `requestId` (UUID / doc ID)
- `studentUid`, `sessionId`, `recordId` (nullable if missing record), `courseId`, `periodId`
- `originalStatus` (`"Present" | "Absent" | "Permission" | null`), `requestedStatus` (`"Present" | "Absent" | "Permission"`)
- `studentReason` (5–500 chars), `createdAt` (server timestamp)
- `status`: `"PENDING" | "APPROVED" | "REJECTED"`
- `reviewerUid`, `reviewerRole` (`"TEACHER" | "ADMIN"`), `reviewedAt` (server timestamp), `reviewReason`
- `appliedCorrectionId` (reference to `attendance_corrections/{id}` when approved)

### Edge-Case Handling
- **Existing record:** Transaction verifies `attendance_records/{recordId}` matches `sessionId` & `studentUid`, updates `status` + `correctionRevision`, and recalculates `attendance_sessions.attendanceCount`.
- **Missing record:** Blocked/held pending Policy Question #4 (whether a correction can create a missing `attendance_records` doc).
- **Duplicate requests:** Enforce at most one `PENDING` request per `(studentUid, sessionId)` via deterministic ID or transaction query.
- **Already-reviewed / concurrent review:** Transaction checks `status === "PENDING"`; otherwise returns `409 Conflict`.
- **Cross-student spoofing:** `studentUid` is always derived from `token.uid`, never from client payload.

---

## 6. Authorization Matrix

| Action | Student | Assigned Teacher | Unassigned Teacher | Admin |
| --- | --- | --- | --- | --- |
| Submit correction request (own) | Allow (`token.uid`) | Deny | Deny | Deny |
| Submit correction request (other student) | Deny | Deny | Deny | Deny |
| View own correction requests | Allow | Deny | Deny | Allow |
| View course/session correction requests | Deny | Allow (assigned courses only) | Deny | Allow |
| Approve / Reject correction request | Deny | Pending Policy #1 & #2 | Deny | Allow |
| Direct attendance correction (no request) | Deny | Pending Policy #2 | Deny | Allow (existing `correctAttendance`) |
| Read `audit_logs` | Deny | Deny | Deny | Allow |
| Export PDF/CSV reports | Deny | Allow (assigned courses/sessions only) | Deny | Allow |

---

## 7. Unresolved Institutional Policy Decisions

| Policy question | Existing evidence | Proposed safe default | Approval needed |
| --- | --- | --- | --- |
| 1. Which teacher may review a correction? | `ATT-13` teaching assignments & `attendance_sessions.teacherUid` | Only the teacher assigned to the session's course/section (`teacherUid` on session or active teaching assignment) | **Yes** |
| 2. Can teachers approve corrections directly or only recommend approval? | `ATT-22-FINAL-REPORT.md` notes no teacher correction endpoint exists; `admin-web` is admin-only | Teachers can `APPROVE` or `REJECT` pending student requests for their assigned courses, with full audit logging | **Yes** |
| 3. Is there a correction submission time window? | No window defined in `BUSINESS_RULES.md` or `SECURITY.md` | 7 days after session `closedAt` (or configurable period setting) | **Yes** |
| 4. Can a missing attendance record be created through a correction? | `admin-web/src/lib/admin/corrections.ts` requires an existing canonical `attendance_records/{recordId}` | Reject missing-record creation for teachers; require Admin or canonical check | **Yes** |
| 5. Can a correction change an existing record after a session closes? | `correctAttendance` allows correcting existing records; sessions close after class | Allow correction of existing records after session close (within submission window) | **Yes** |
| 6. Can an administrator override a teacher's decision? | Admin has full `correctAttendance` authority | Yes, Admin can override via audited correction | **Yes** |
| 7. What happens when an academic period has been finalized? | `ATT-13` defines academic periods; no finalization lock found in `corrections.ts` | Block teacher/student corrections once period is finalized/archived; Admin override only with audit | **Yes** |

---

## 8. Audit Log Architecture

### Schema (`audit_logs/{auditId}`)
- `auditId`, `actorUid`, `actorRole`, `action`, `targetType`, `targetId`, `timestamp` (`FieldValue.serverTimestamp()`), `summary` / `beforeAfter` (non-PII, no passwords/tokens), `requestId`.

### Security Rules
- `match /audit_logs/{id} { allow read: if isAdmin(); allow write: if false; }` — all writes strictly via trusted Admin SDK / Cloud Functions.

### Operations Requiring Audit Integration
1. **Attendance corrections** (existing `admin-web` `correctAttendance` writes an audit doc; new teacher/student correction Cloud Functions must also write to `audit_logs`). `VERIFIED`
2. **User approval operations** (`approveStudent`, `manageStudentLifecycle`, `provisionTeacher` — currently lack `audit_logs` writes). `VERIFIED`
3. **Account deactivation operations** (`deactivateAccount`, `mutateStudent`, `mutateTeacher` — currently lack `audit_logs` writes). `VERIFIED`
4. **Academic data modifications** (`admin-web/src/lib/admin/academic.ts` `mutateAcademic` — currently lacks `audit_logs` writes). `VERIFIED`
5. **Schedule modifications** (`admin-web/src/lib/admin/schedules.ts` `mutateSchedule` — currently lacks `audit_logs` writes). `VERIFIED`

---

## 9. Report Export Architecture

- **Architecture:** Reuse `loadAttendanceReport` (`functions/src/reports.ts`) and `readReports` (`admin-web/src/lib/admin/reporting.ts`) so server-side authorization and filter semantics (`from`, `to`, `courseId`, `departmentId`, `periodId`, `semesterId`, `teacherUid`, `studentUid`) are enforced identically. `VERIFIED`
- **CSV Export:** Generate RFC 4180 CSV server-side (or from authorized API response) with UTF-8 BOM, metadata header (academic period, generation date, active filters), totals/status breakdown, and sanitized cells (preventing CSV formula injection `=`, `+`, `-`, `@`).
- **PDF Export:** Generate structured PDF server-side (e.g., lightweight `pdfkit` or HTML-to-PDF) with institutional header, academic period, generation date, filters, totals, and attendance table.
- **Privacy & Scope:** Teachers can only export courses/sessions within their `teacherUid` scope; students cannot export other students' data; no tokens/credentials/emails exposed unnecessarily.

---

## 10. Security Risks and Mitigations

| Risk | Mitigation |
| --- | --- |
| Client spoofing `studentUid` or `reviewerRole` | Derive `actorUid` and `actorRole` exclusively from verified Firebase Auth `token`. |
| Unassigned teacher reviewing another course's correction | Verify `session.teacherUid === token.uid` or active teaching assignment in Firestore transaction. |
| Race condition on concurrent correction reviews | Enforce `status === "PENDING"` inside Firestore transaction; return `409` on conflict. |
| CSV formula injection in exported spreadsheets | Prefix cells starting with `=`, `+`, `-`, `@` with `'`. |
| Audit log tampering or PII leakage | Deny all client writes in `firestore.rules`; log only IDs, roles, action names, and non-PII status diffs. |

---

## 11. Database Migration Requirements

- **No destructive migration required.** `VERIFIED`
- Additive changes only:
  - New collections: `attendance_correction_requests`, `audit_logs`.
  - Optional `recordId` field added to `ReportMember` in `functions/src/reports.ts`.
  - New composite Firestore indexes in `firestore.indexes.json` for querying `attendance_correction_requests` by `(studentUid, createdAt)`, `(courseId, status, createdAt)`, and `audit_logs` by `(targetType, timestamp)` / `(actorUid, timestamp)`.

---

## 12. Detailed Implementation Phases

1. **Phase 1 (Policy Sign-off):** Confirm the 7 institutional policy decisions in Section 7.
2. **Phase 2 (Backend & Security Rules):** Add `firestore.rules` for `attendance_correction_requests` & `audit_logs`, composite indexes, `recordId` in `ReportMember`, correction request/review Cloud Functions, and `audit_logs` integration across user approval, deactivation, academic, and schedule mutations.
3. **Phase 3 (Report Exports):** Add authorized CSV & PDF export endpoints/helpers in `functions/src/` and `admin-web/src/lib/admin/reporting.ts`, plus UI download controls in `admin-web/src/features/operations/management.tsx`.
4. **Phase 4 (Android & Admin Web UI):** Add student correction request submission in `AttendanceHistory.kt`, teacher correction review queue in `AttendanceListScreen.kt` / `TeacherDashboard.kt`, and admin audit log viewer in `admin-web`.
5. **Phase 5 (Testing & Verification):** Execute local unit tests, Firebase Emulator tests, Playwright tests, and Android tests.

---

## 13. Automated Testing Plan

- **Local Unit Tests (no emulator required):**
  - Correction payload validation, state transition guards (`PENDING -> APPROVED/REJECTED`), CSV escaping/formula-injection sanitization, `ThemePreference`/DTO mapping, Android `ViewModel` state tests.
- **Firebase Emulator Tests (`functions` + `firestore.rules`):**
  - Student request creation, cross-student spoofing rejection, duplicate request rejection, teacher scope enforcement, concurrent review transaction conflict, `audit_logs` write/read rule enforcement, and `attendance_records` + `attendanceCount` consistency.
- **Admin Web Tests (`admin-web/tests/` Playwright):**
  - Report CSV/PDF export download, filter accuracy, authorization scope, audit log viewing.
- **Android Tests (`Attendify/app/src/test` & `androidTest`):**
  - Student correction request UI/ViewModel, teacher review UI/ViewModel.

---

## 14. Files / Modules Expected to Change

- **Backend:** `firestore.rules`, `firestore.indexes.json`, `functions/src/index.ts`, `functions/src/reports.ts`, new `functions/src/corrections.ts`, new `functions/src/audit.ts`, `functions/src/attendance.ts`.
- **Admin Web:** `admin-web/src/lib/admin/corrections.ts`, `reporting.ts`, `students.ts`, `teachers.ts`, `academic.ts`, `schedules.ts`, `admin-web/src/features/operations/management.tsx`, `admin-web/tests/`.
- **Android:** `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/AttendanceHistory.kt`, `ui/screens/teacher/AttendanceListScreen.kt`, `data/repository/`, `ui/viewmodels/`.

---

## 15. Risks and Blockers

- **Policy Blocker:** Implementation of teacher/student correction rules cannot finalize until the 7 institutional policy questions in Section 7 are approved.
- **Emulator Availability:** Full security-rule and transaction tests require the Firebase Emulator Suite; Android instrumentation tests require a working emulator/device.
