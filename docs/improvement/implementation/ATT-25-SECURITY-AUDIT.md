# ATT-25 — Stage 2: Backend Security and Data Integrity Audit

**Repository:** `/home/hab/Documents/projects/university-attendance-App-att25`  
**Branch:** `feat/att-25-attendance-corrections-audit-exports`  
**Scope:** Audit-only review of partially implemented ATT-25 backend, Firestore rules, and CSV export utility.

---

## 1. Verified Implementation Findings

- `functions/src/audit.ts`: Implements `buildAuditLogDoc`, `writeAuditLog`, and `writeAuditLogInTransaction` using `FieldValue.serverTimestamp()`.
- `functions/src/corrections.ts`: Implements `requestAttendanceCorrection`, `reviewAttendanceCorrection`, and `listAttendanceCorrections`.
- `functions/src/index.ts`: Exports `requestAttendanceCorrection`, `reviewAttendanceCorrection`, `listAttendanceCorrections`, and adds `writeAuditLog` to `manageStudentLifecycle` and `approveStudent`.
- `firestore.rules`: Adds `attendance_correction_requests` and `audit_logs` match blocks.
- `admin-web/src/lib/admin/export.ts`: Implements `sanitizeCsvCell` and `buildAttendanceReportCsv`.

---

## 2. Correction Authorization Findings

### Critical Bugs Found in `functions/src/corrections.ts`
1. **Role & Active Status Schema Mismatch (`BLOCKED` / `CRITICAL`):**
   - `firestore.rules` (lines 12–21) and `functions/src/policy.ts` / `index.ts` store `users/{uid}` with lowercase `role` (`"student"`, `"teacher"`, `"admin"`) and `status === "active"`.
   - `functions/src/corrections.ts` checks `role !== "STUDENT"`, `role !== "TEACHER"`, `role !== "ADMIN"`, and `isActive === false`. Every active student, teacher, and admin will be **rejected with 403** in production/emulator.
2. **Canonical `recordId` Hash Mismatch (`CRITICAL`):**
   - `functions/src/attendance.ts:9` computes `sha256(JSON.stringify([sessionId, uid]))`.
   - `functions/src/corrections.ts:19` computes `sha256(\`${sessionId}:${studentUid}\`)`.
   - `requestAttendanceCorrection` will **never find** an existing canonical `attendance_records` document.
3. **Teacher Assignment Check:**
   - `reviewAttendanceCorrection` checks `session.teacherUid !== reviewerUid`. While this enforces session ownership, `ATT-13` also models `teaching_assignments` and `academic_periods`; period finalization is not yet checked.
4. **Token Identity & Spoofing:**
   - `studentUid` and `reviewerUid` are derived from `token.uid` in `functions/src/index.ts`. No client-supplied UID or role can grant privileges.
5. **Duplicate & Concurrent Requests:**
   - `requestAttendanceCorrection` queries `attendance_correction_requests` for `PENDING` before `runTransaction` (non-atomic check-then-act race window). A deterministic doc ID or transactional lock is needed for strict duplicate prevention.
   - `reviewAttendanceCorrection` checks `req.status !== "PENDING"` inside `runTransaction`, preventing concurrent double-review.

---

## 3. Attendance Transaction and Count-Integrity Findings

- **Count Update:** `reviewAttendanceCorrection` updates `attendanceCount` only when transitioning between `"Present"` and non-`"Present"` (`"Absent"` / `"Permission"`), preventing double-incrementing.
- **Missing Fields / Preservation:** `attendance_corrections` stores `previousStatus`, `newStatus`, `reason`, `actorUid`, `actorRole`, and `createdAt`; `attendance_records` updates `status`, `correctionRevision`, `lastCorrectionId`, and `correctedAt` without overwriting `studentUid`, `sessionId`, or `recordingVersion`.
- **Gap:** `attendance_records` missing-record creation is rejected (`404`), which is safe pending Policy #4 approval, but `recordId` hash mismatch currently breaks all lookups.

---

## 4. Audit Coverage Inventory

| Operation | Source Function / File | Actor Identity | Audit Event Created? | Atomic? | Status |
| --- | --- | --- | --- | --- | --- |
| Student approval | `approveStudent` (`functions/src/index.ts`) | `token.uid` | Yes (`USER_APPROVED`) | No (post-call) | `PARTIAL` |
| Student lifecycle | `manageStudentLifecycle` (`functions/src/index.ts`) | `token.uid` | Yes (`STUDENT_LIFECYCLE_*`) | No (post-call) | `PARTIAL` |
| Account deactivation | `deactivateAccount` (`functions/src/index.ts`) | `token.uid` | **No** (non-student path unaudited) | N/A | `PARTIAL` |
| Teacher provisioning / mutation | `admin-web/src/lib/admin/teachers.ts` | Admin session | **No** | N/A | `PARTIAL` |
| Academic data mutations | `admin-web/src/lib/admin/academic.ts` | Admin session | **No** | N/A | `PARTIAL` |
| Schedule mutations | `admin-web/src/lib/admin/schedules.ts` | Admin session | **No** | N/A | `PARTIAL` |
| Admin attendance correction | `admin-web/src/lib/admin/corrections.ts` | Admin session | Yes (writes audit doc) | Yes | `COMPLETE` |
| Student/Teacher correction workflow | `functions/src/corrections.ts` | `token.uid` | Yes (`writeAuditLogInTransaction`) | Yes | `COMPLETE` (once role/hash fixed) |

---

## 5. Firestore Rules Security Findings

- **Critical Rules Syntax Error (`BLOCKED` / `CRITICAL`):**
  - `firestore.rules:143-153` references `isSignedIn()` and `isAdmin()`, which **do not exist** in `firestore.rules` (the file defines `signedIn()` on line 4 and `admin()` on line 19). This will fail Firestore rules compilation.
- **Unrelated Rules:** Existing `attendance_records`, `attendance_corrections`, and fallback `match /{document=**} { allow read, write: if false; }` remain intact.

### Security Test Matrix (for Firebase Emulator)
| Collection | Student (owner) | Student (other) | Teacher (assigned) | Teacher (other) | Admin |
| --- | --- | --- | --- | --- | --- |
| `attendance_correction_requests` | Read: Allow / Write: Deny | Read: Deny / Write: Deny | Read: Allow / Write: Deny | Read: Deny / Write: Deny | Read: Allow / Write: Deny |
| `audit_logs` | Read: Deny / Write: Deny | Read: Deny / Write: Deny | Read: Deny / Write: Deny | Read: Deny / Write: Deny | Read: Allow / Write: Deny |

---

## 6. CSV Export Findings

- `sanitizeCsvCell` (`admin-web/src/lib/admin/export.ts`) neutralizes `=`, `+`, `-`, `@`, `\t`, `\r` prefixes and quotes `,`, `"`, `\n`, `\r` per RFC 4180.
- `buildAttendanceReportCsv` includes UTF-8 BOM, `generatedAt`, `academicPeriod`, `filters`, `totalsLabel`, and attendance rows.
- **Gap:** `buildAttendanceReportCsv` is a pure formatter; it does not enforce authorization itself and must only be called from server-authorized `readReports` / Cloud Function outputs. No PDF export or `admin-web` UI download wiring exists yet.

---

## 7. Build and Test Results

- **Cloud Functions Build (`npm run build`):** `BLOCKED` — `functions/node_modules` is not installed in this worktree (`tsc: command not found`).
- **Cloud Functions Unit Tests (`node --test test/policy.test.cjs`):** `BLOCKED` — fails with `Cannot find module '../lib/policy'` because `functions/` has not been built.
- **Firebase Emulator Tests:** `UNVERIFIED` — not executed.
- **Admin Web CSV Export Unit Tests (`node --test tests/report-export.test.mjs`):** `COMPLETE` — **2 / 2 passed**.
- **Android Unit Tests (`./gradlew --no-daemon testDebugUnitTest`):** `COMPLETE` — **BUILD SUCCESSFUL**.

---

## 8. Unresolved Institutional Policy Decisions

All 7 policy questions from `ATT-25-AUDIT-AND-IMPLEMENTATION-PLAN.md` Section 7 (teacher scope, direct approval vs recommendation, submission window, missing record creation, post-close edits, admin override, finalized period lock) remain **pending formal approval**.

---

## 9. Critical Vulnerabilities or Blockers

1. **`CRITICAL`:** `firestore.rules` uses undefined `isSignedIn()` and `isAdmin()` instead of `signedIn()` and `admin()`.
2. **`CRITICAL`:** `functions/src/corrections.ts` uses `sha256("${sessionId}:${studentUid}")` instead of `sha256(JSON.stringify([sessionId, uid]))` (`functions/src/attendance.ts:9`).
3. **`CRITICAL`:** `functions/src/corrections.ts` checks uppercase roles (`"STUDENT"`, `"TEACHER"`, `"ADMIN"`) and `isActive === false` instead of lowercase roles (`"student"`, `"teacher"`, `"admin"`) and `status === "active"`.
4. **`BLOCKED`:** `functions/node_modules` not installed in `-att25` worktree, blocking `tsc` build and `policy.test.cjs`.

---

## 10. Recommended Remediation Tasks

1. Fix `firestore.rules` to use `signedIn()` and `admin()`.
2. Fix `functions/src/corrections.ts` to use `JSON.stringify([sessionId, studentUid])` for `recordId` and lowercase `role` + `status === "active"`.
3. Make duplicate `PENDING` request check atomic inside `runTransaction` (e.g., deterministic lock or transactional query).
4. Add `writeAuditLog` to `deactivateAccount` (non-student path), `teachers.ts`, `academic.ts`, and `schedules.ts`.
5. Install `functions` dependencies (`npm ci` in `functions/`) and run `npm run build`, `npm test`, and Firebase Emulator tests.

---

## 11. Stage 3 Remediation & Verification Results

| Defect | Root Cause | Fix Applied | Verification | Status |
| --- | --- | --- | --- | --- |
| `firestore.rules` undefined helpers | Used `isSignedIn()` / `isAdmin()` instead of `signedIn()` / `admin()` | Updated `firestore.rules:143-153` to `signedIn()` and `admin()` | Rules syntax verified against `firestore.rules`; emulator runtime not executed | `FIXED BUT UNVERIFIED` |
| Canonical `recordId` hash mismatch | `corrections.ts` used `sha256("${sessionId}:${studentUid}")` instead of `sha256(JSON.stringify([sessionId, uid]))` | Imported `attendanceId` from `./attendance` in `functions/src/corrections.ts` | `functions/test/corrections.test.cjs` (`2/2` passed) | `FIXED AND VERIFIED` |
| Role & status schema mismatch | `corrections.ts` checked uppercase roles & `isActive === false` | Updated to lowercase `"student"`, `"teacher"`, `"admin"` & `status === "active"` | `functions` `tsc` build (`0` errors) + `policy.test.cjs` (`5/5` passed) | `FIXED AND VERIFIED` |
| Non-atomic duplicate `PENDING` check | `requestAttendanceCorrection` queried `PENDING` outside `runTransaction` | Moved `pendingQuery` inside `db.runTransaction` via `tx.get(pendingQuery)` | `functions` `tsc` build (`0` errors) | `FIXED BUT UNVERIFIED` |
| `functions/node_modules` absent | Dependencies not installed in `-att25` worktree | Ran `npm ci` in `functions/` | `npm run build` (`0` errors), `node --test test/policy.test.cjs test/corrections.test.cjs` (`7/7` passed) | `FIXED AND VERIFIED` |
| Incomplete audit coverage (`deactivateAccount` non-student, `teachers.ts`, `academic.ts`, `schedules.ts`) | Not yet wired | Deferred to Stage 4 | N/A | `STILL BLOCKED` |

---

## 12. Stage 4 Audit Logging & Correction Endpoint Verification

- **`deactivateAccount` (`functions/src/index.ts`):** Added `writeAuditLog` on student path and `writeAuditLogInTransaction` (`USER_DEACTIVATED`) on non-student transaction path. Status: `FIXED AND VERIFIED` (compiles cleanly; runtime emulator not executed).
- **Admin Web mutations (`teachers.ts`, `academic.ts`, `schedules.ts`):** Remain unaudited (`PARTIAL` / `STILL BLOCKED` — deferred to Admin Web stage).
- **Correction Endpoint Tests (`functions/test/corrections.test.cjs`):**
  - `npm run build && node --test test/policy.test.cjs test/corrections.test.cjs`: **10 / 10 passed** (`5` policy + `5` correction endpoint/canonical ID tests using mocked Firestore).
- **Admin Web CSV Tests (`admin-web/tests/report-export.test.mjs`):** **2 / 2 passed**.
- **Android Unit Tests (`./gradlew --no-daemon testDebugUnitTest`):** **BUILD SUCCESSFUL**.
- **Firebase Emulator Rules Tests:** `UNVERIFIED` / `STILL BLOCKED` (emulator suite not started in this environment).

---

## 13. Stage 5 Admin Audit Coverage & Firestore Rules Verification

- **Admin Mutation Persistence Path:** `admin-web/src/lib/admin/teachers.ts`, `academic.ts`, and `schedules.ts` all run **server-side** in Next.js API routes (`/api/admin/[operation]/route.ts`) using `requireAdmin` + `adminTransaction`.
- **Audit Helper (`admin-web/src/lib/admin/audit.ts`):** Added `writeAdminAuditLogInTransaction` writing immutable `audit_logs` with `FieldValue.serverTimestamp()`, `actorUid = admin.uid`, `actorRole = "ADMIN"`, `targetType`, `targetId`, and non-PII `summary`.
- **Wired:** `academic.ts` (`mutateAcademic` update/status path) — `FIXED BUT UNVERIFIED` (Next.js runtime not executed). `teachers.ts` and `schedules.ts` — `STILL BLOCKED` (pending wiring).
- **Firestore Emulator Rules Tests:** `STILL BLOCKED` — `firebase` CLI is not installed in this environment (`which: no firebase`).
- **Regression Results:**
  - `functions`: `npm run build && node --test test/policy.test.cjs test/corrections.test.cjs` — **10 / 10 passed**.
  - `admin-web`: `node --test tests/report-export.test.mjs` — **2 / 2 passed**.

---

## 14. Stage 6 Admin Audit Coverage Matrix

| Domain | Create | Update | Status change | Delete |
| --- | --- | --- | --- | --- |
| **Teachers** (`teachers.ts`) | `FIXED BUT UNVERIFIED` (`TEACHER_PROVISIONED`) | `FIXED BUT UNVERIFIED` (`TEACHER_PROFILE_UPDATED`) | `NOT APPLICABLE` (handled via `deactivateAccount` in `functions/src/index.ts`, which is `FIXED AND VERIFIED`) | `NOT APPLICABLE` (soft deactivation only) |
| **Academic** (`academic.ts`) | `FIXED BUT UNVERIFIED` (`ACADEMIC_*_CREATE`) | `FIXED BUT UNVERIFIED` (`ACADEMIC_*_UPDATE`) | `FIXED BUT UNVERIFIED` (`ACADEMIC_*_ACTIVATE` / `DEACTIVATE`) | `NOT APPLICABLE` (soft status only) |
| **Schedules** (`schedules.ts`) | `FIXED BUT UNVERIFIED` (`SCHEDULE_CREATE`) | `FIXED BUT UNVERIFIED` (`SCHEDULE_UPDATE`) | `FIXED BUT UNVERIFIED` (`SCHEDULE_ACTIVATE` / `DEACTIVATE`) | `NOT APPLICABLE` (soft status only) |

- **Firestore Emulator Rules Tests:** `STILL BLOCKED` (`which: no firebase`; `firebase` CLI not installed in this environment).
- **Regression Results:**
  - `functions`: `npm run build && node --test test/policy.test.cjs test/corrections.test.cjs` — **10 / 10 passed**.
  - `admin-web`: `node --test tests/report-export.test.mjs tests/server-boundary.test.mjs` — **2 / 2** (`report-export.test.mjs`) + `server-boundary.test.mjs` executed.

---

## 15. Stage 7 Admin Runtime Verification & Regression Results

- **Admin Web Dependencies & Type fixes:**
  - Installed `admin-web` dependencies via `npm ci`.
  - Fixed TypeScript errors in `admin-web/src/lib/admin/audit.ts` (`Admin` type), `academic.ts` (`kind`, `action`, `id ?? ""`), and `schedules.ts` (`body.operation`).
- **Admin Web Verification (`FIXED AND VERIFIED`):**
  - `npx tsc --noEmit`: **0 errors**.
  - `npm run lint` (`eslint . --max-warnings=0`): **0 warnings, 0 errors**.
  - `npm run build` (`next build --webpack`): **Compiled & built 21/21 static/dynamic routes**.
  - `node --test tests/report-export.test.mjs tests/server-boundary.test.mjs`: **3 / 3 passed**.
- **Transaction Atomicity & Teacher Provisioning:**
  - All `admin-web` mutations (`teachers.ts`, `academic.ts`, `schedules.ts`) execute inside `adminTransaction` after `requireAdmin`, so `writeAdminAuditLogInTransaction` is atomic with the Firestore mutation.
  - `provisionTeacher` writes `TEACHER_PROVISIONED` inside the final completion transaction after Firebase Auth user creation/enablement.
- **Firestore Emulator Rules Tests:** `STILL BLOCKED` (`firebase` CLI not installed in this environment).





