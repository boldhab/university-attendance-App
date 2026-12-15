# Data model

```mermaid
erDiagram
    USERS ||--o| STUDENTS : has
    USERS ||--o| TEACHERS : has
    USERS ||--o{ NOTIFICATIONS : receives
    DEPARTMENTS ||--o{ COURSES : groups
    COURSES ||--o{ SCHEDULES : schedules
    COURSES ||--o{ COURSE_SECTIONS : groups
    TEACHERS ||--o{ SCHEDULES : teaches
    SCHEDULES ||--o{ ATTENDANCE_SESSIONS : hosts
    ATTENDANCE_SESSIONS ||--o{ ATTENDANCE_RECORDS : contains
    STUDENTS ||--o{ ATTENDANCE_RECORDS : attends
```

These are logical relationships. Firestore has no foreign-key mechanism. Android caches partial data in Room, where course sections are local only. Authentication UID identifies the user and keys the cloud user and role profiles. University identifiers are academic identifiers. Attendance storage historically used both Firebase UID and university ID. See the [database review](../improvement/DATABASE_REVIEW.md) for the baseline audit.

## Canonical document and reference fields

| Collection | Cloud document key | Fields and references |
|---|---|---|
| users | Auth UID | `id` mirrors the key. Name, email, role and status are stored. |
| students | Auth UID | `userId` mirrors the key, while `studentId` is the university student identifier. Optional department plus academic year and semester. |
| teachers | Auth UID | `userId` mirrors the key. `teacherId` can preserve an academic identifier. Department is optional. |
| departments | Department ID | `id`, name |
| courses | Course ID | `id`, name, department ID, year and semester |
| schedules | Schedule ID | `scheduleId`, course ID, department ID, teacher Auth UID, year, semester, day and local wall-clock start/end |
| attendance_sessions | Session ID | `sessionId`, schedule ID, QR value, epoch milliseconds in `date`, active flag, duration in minutes and optional-by-convention maximum (zero is unspecified) |
| attendance_records | Record ID | `id`, session ID, student Auth UID in `studentId`, status and timestamp in epoch milliseconds |
| notifications | Notification ID | `id`, recipient Auth UID in `userId`, title, message, type, read flag and creation epoch milliseconds |
| course_sections | Room only | Section ID and course ID, name, year and semester |

Current role values are `student`, `teacher`, `admin`. User statuses are `pending`, `active`, `inactive`. Attendance uses `Present`, `Absent`, `Permission`. Legacy display paths recognize strings such as “Year 4” and “Semester 1”; canonical numeric period values use digit strings. Legacy date and time values are interpreted according to their original context.

Existing attendance references remain intact. Reports resolve known legacy aliases and group records by session, selecting the most recent record with a stable tie-breaker. The local inspector flags unresolved aliases and duplicate canonical pairs. Before adopting UID-only cloud queries in production, run a separately reviewed dry-run inventory that resolves unambiguous legacy references and quarantines conflicts for review. ATT-06 owns deterministic IDs derived from a collision-free session ID and UID pair and authoritative duplicate handling.

Room 10 to 11 removes the password column, adds schedule teacher/course and session QR indexes, and preserves local section rows by restricting parent deletion. Other cache relationships remain logical because asynchronously fetched rows can arrive without their parents. A destructive fallback would erase the cache and its local-only sections. See the [migration report](../improvement/implementation/ATT-17-REPORT.md) for supported versions and recovery.

## Versioned wire contract and access-controlled references

The reusable [v1 contract and sample payloads](schema-v1.json) describe wire values without tying future admin clients to Android or the Admin SDK. Student and teacher academic IDs remain on their role profiles. Firestore security and candidate Android queries use `attendance_records.studentUid` and `schedules.teacherUid` to distinguish trusted UID references from historical overloaded strings. Trusted writers set the compatibility field and the explicit UID to the same value. Android rejects conflicting pairs and retains compatibility for authorized administrative reads of records with no explicit UID. A legacy record without an explicit UID is ineligible for student self-service. A schedule without an explicit teacher UID cannot authorize teacher access to related sessions or attendance. Student cohort scope still uses department, year and semester.

The teacher app and classroom projector obtain rotating credentials from scoped Functions. Public session documents and lifecycle responses omit code and projection authorization fields.

The candidate uses automatic single-field indexes for UID-filtered history and assignments. Cohort equality filters are exercised in emulator rules tests. Rotating credential lookups use the canonical session document ID and require no new composite index. The emulator cannot certify production composite-index availability.

## Historical review and recovery

Run `bash scripts/emulators.sh inventory` against the local demo suite. The inventory uses a read-only Firestore snapshot and a separate Auth account listing. Quiesce writes to both services before obtaining a review baseline. The report contains a version, aggregate counts, candidate before and after values, and manual-review reasons. Keep reports private because candidate values include academic identifiers and UIDs. The planner rejects write arguments and every non-demo target. The source records retain their document IDs, timestamps, statuses and non-identity fields.

Flagged collisions, conflicting profile claims, missing Auth accounts, malformed references, broken parent chains, and duplicate attendance pairs require manual disposition. Even a unique stored mapping requires evidence of the historical namespace before real data is changed. No record merge or deletion is implied. Archive the reviewed report and verify the post-migration plan yields zero eligible changes when run against approved revised records.

Before any future apply job, obtain separate authorization for access and writes. Take an approved Firestore backup, preserve the relevant Auth UID inventory, and retain a protected preimage with document paths, identity field presence and values, and update times. Verify recovery in an isolated environment. The apply job must require explicit confirmation and compare preimages and dependency versions before a transaction can write. Rerun the planner if either service changed. Roll back only records whose current revision matches the applied revision, restoring original identity values and removing fields that were absent in the preimage. Escalate any conflict for review. Keep restoration of the broader database as a separately approved recovery operation.

## Attendance session lifecycle

New `attendance_sessions/{sessionId}` documents carry `lifecycleVersion: 1`, immutable `teacherUid`, schedule, course, department and cohort snapshots, optional section and academic period IDs, epoch-millisecond `createdAt`, `startedAt` and `expiresAt`, capacity and lifecycle status. Manual closure adds `closedAt` and `closedByUid`. Legacy `date` mirrors start and `isActive` remains a compatibility field. An active stored document is effectively expired at its deadline, even if that Boolean is still true.

The start transaction creates the session and claims `attendance_session_slots/{scheduleId}`. The slot serializes starts on the same schedule. Starts on different schedules remain independent, including starts by the same teacher. A terminal or effectively expired session frees its slot for a different request. The UID-scoped request ID determines the session document ID, preserving replay identity across network failures. Closing updates only that session and never edits the slot or reopens history.

The trusted active list filters by teacher UID, lifecycle version, active status, and expiry. A composite index defines that query. Teacher history filters by immutable owner and lifecycle version. Legacy sessions and their attendance remain available to authorized administrative reads. Teacher access to legacy sessions requires reviewed ownership provenance, since current schedule assignment cannot establish historical ownership. Room v11 remains a historical cache and the app loads live session state from the trusted backend.

Expiration is lazy. No scheduler is required. The server derives eligibility at every relevant read or transition. Android estimates the remaining display time from the server deadline and monotonic elapsed time. The Android timer only displays the remaining time.

## Administrator web settings and sessions

| Document | Fields and authority |
|---|---|
| `institution_settings/default` | Institution name, contact email, IANA timezone, server `updatedAt` timestamp and `updatedByUid`. Its timezone is descriptive and does not override attendance rules or the dashboard UTC reporting window. |
| `web_admin_sessions/{sha256}` | Hash-keyed opaque session with UID, Firebase authentication time, password generation, creation time and Firestore expiration timestamp. The clear session token exists only in the browser's HttpOnly cookie. |
| `web_admin_session_epochs/{uid}` | Generation ID, change time and bounded credential-change lock. A password change invalidates the previous generation before modifying Firebase credentials. |

The administrator display name remains on `users/{uid}`. Firebase Auth owns email and password, so changing a display name is a single Firestore update. No Android data contract or Firestore client allowlist changed. Deploy a reviewed TTL policy for expired web sessions before production use. Expiry is enforced on reads independently of physical cleanup.

## Academic catalog and enrollment

Academic contract v1 adds academic years, semesters, calendar periods, scoped sections, explicit student enrollments and teacher assignments. An academic period is the calendar entry for one academic year and semester. The year and semester strings on a course remain curriculum cohort codes. They are distinct from `yearId` and `semesterId` on the calendar.

| Entity | Authoritative reference and uniqueness |
| --- | --- |
| Department and course | Immutable Firestore IDs. Codes are case-insensitive, normalized to uppercase and reserved per collection. Each course belongs to one department. Course credits are whole numbers from 1 to 60. |
| Academic year and semester | Independent immutable Firestore IDs and codes. A year has UTC date bounds. A semester is a reusable named definition. |
| Academic period | Unique `(yearId, semesterId)`. It supplies calendar dates within the referenced year and may exist before activation. |
| Section | A section belongs to an exact course and period. Its code is unique within department, period and course. The course determines the department and cohort. |
| Enrollment | `studentUid + courseId + academicPeriodId`, with optional section for sectionless courses. A student may have one section per course and period. |
| Teaching assignment | `teacherUid + courseId + academicPeriodId + sectionId`, with JSON null for a sectionless assignment. A teacher can teach several sections of the same course and period. |

Enrollment and assignment document IDs are lowercase SHA-256 hex over the ordered UTF-8 JSON tuple documented in `schema-v1.json`. Firebase UIDs address Auth and profile records. University student numbers and staff IDs remain business identifiers stored in the corresponding profile. An active user must have the required role, a canonical role profile, and the course department. Student enrollment also requires matching course cohort codes. Sections always match the selected course and period and are required for courses configured to use sections.

Calendar dates are UTC midnight bounds with an inclusive start and exclusive end. Only one period may be administratively active at once across the university. The transaction owns the single `academic_control/active_period` slot even when its dates do not overlap another draft. A future period can be activated after closing the previous one, and its dates still constrain session creation. Closing a period releases the slot. A draft or closed period may be archived. Dates can be revised on draft periods, and changed year bounds must contain every existing period. Phase transitions and archive operations retain all documents and references. Historical names are resolved by ID using current catalog labels.

Existing catalog and schedule documents may lack version, archive, period or section fields. The application does not infer historical enrollments or rewrite old records. New course schedules must link to a period and an active teaching assignment before starting attendance. Legacy periodless sessions remain readable and retain the earlier session lifecycle for legacy courses. The eligibility service requires an explicit period-linked session.


## Trusted attendance recording

A recording session has `recordingVersion: 1` and a server-owned `attendanceCount` starting at zero. The attendance record ID is the SHA-256 digest of the UTF-8 JSON array `[sessionId, studentUid]`. The record includes the verified UID and its legacy UID alias `studentId`, the course, academic period, nullable section, enrollment ID, server timestamp in epoch milliseconds, method, and fixed status `Present`. The university student number remains in the student profile.

The same Firestore transaction reads lifecycle, profile, enrollment, linked resources, credential, deterministic identity and record counts. For new writes, the stored counter must match both the total and the versioned-record count before capacity is evaluated. The transaction creates the record and its private receipt proof and increments the counter together. Zero preserves the existing unlimited-capacity setting. A finite capacity of 1–200 is enforced transactionally.

Sessions that predate this recording schema remain historical data. A versioned session with a historical row, conflicting identity, or invalid counter requires reconciliation before accepting another student. The inventory identifies ambiguous legacy ownership without guessing, merging, or rewriting IDs.

### Private credential and projection documents

| Path | Storage and lifecycle |
| --- | --- |
| `attendance_credentials/{sessionId}` | Credential version 2 stores the session ID, current positive generation, a 192-bit opaque code, and server issuance and expiry in epoch milliseconds. The first authorized display issues the first generation. Rotation replaces the previous value. |
| `attendance_receipt_proofs/{recordId}` | Session ID, verified student UID and a domain-separated SHA-256 proof of the original input. The attendance row and proof share the same deterministic ID and commit. |
| `attendance_projections/{sessionId}` | Version, owner, issuance and deadlines, and the current pending or active verifier. A single-use exchange replaces the pairing verifier with a scoped grant verifier. Replacement or deletion revokes that grant. |

Existing ATT-06 version 1 credentials support receipt recovery for their original versioned records. Authorized issuance lazily promotes the private session document, keeping only a one-way legacy receipt verifier. Historical attendance rows, counters, sessions, Room v11 and reporting remain compatible. Valid current or expired private generations are recognized by demo schema validation. The first normal session may exist before any credential is issued. Retention rules for private proofs must preserve the agreed receipt recovery window.

### Attendance reporting

Reports join authoritative sessions, enrollment timestamps and session-scoped attendance records. Explicit Firebase UIDs identify historical rows. Compatibility aliases must agree when present. Matching duplicate statuses count once. Conflicts and unverified recording coverage contribute no guessed status. The attendance counter is checked to establish recording coverage, while enrollment determines the denominator. Archived academic resources retain their historical relationships. The dashboard groups eligible outcomes by UTC session start and sums resolved numerators and denominators across the selected scope.
