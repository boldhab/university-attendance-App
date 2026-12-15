# Backend operation contracts

## Implemented locally

Except for the public department catalog, endpoints accept JSON POST requests and Firebase ID bearer tokens. Success returns HTTP 200. Errors return a stable `error` code and no token or internal exception. HTTP 400 indicates invalid JSON, an invalid shape or a missing department, 401 missing or invalid authentication, 403 missing or unauthorized profiles, 405 an unsupported method, 409 a state conflict or duplicate academic ID, 500 an internal failure and 503 an unavailable runtime. Requests may contain only the listed fields.

| Endpoint | Caller and input | Result and consistency |
|---|---|---|
| `registrationDepartments` | Public GET with no body | Lists department document IDs and names only. Idempotent read. |
| `accountContext` | Authenticated profile owner, empty object | Own `uid`, `role`, `status`, including pending or inactive. Idempotent read. |
| `activeContext` | Active administrator, teacher or student, empty object | Own `uid`, `role`, `status`. Idempotent read. |
| `registerStudent` | Authenticated password account. `name`, `studentId`, `departmentId`, `year`, `semester` | Returns own `uid` and pending `status`. Transaction creates both profiles and an academic-ID reservation, verifies department and checks legacy duplicates. Matching retries return the pending state. Conflicts preserve existing profiles. |
| `approveStudent` | Active admin. `studentUid` identifying the target | Returns target `uid` and active `status`. Transaction verifies the caller role and target student links before approval. An already-active student returns the same result. Inactive or non-student targets cannot be approved through this endpoint. |

Auth and Firestore have separate lifecycles. A registration request can be retried by the same authenticated owner after an Auth-only partial result. The server verifies ownership and keeps existing profiles. Local Android retries sign in the same identity and resubmit the exact details.

## Attendance session lifecycle

| POST endpoint | Exact body | Behavior |
|---|---|---|
| `startAttendanceSession` | `scheduleId`, `requestId`, `durationMinutes`, `maxStudents` | Active assigned teacher. Returns `{session, serverTime}` using Firestore read time in epoch milliseconds. Same authenticated UID, request ID and parameters return the same session with current effective status. A changed replay returns `session_request_conflict`. A distinct request on an occupied schedule returns `session_already_active`. |
| `closeAttendanceSession` | `sessionId` | Active immutable owner. Returns `{session, serverTime}`. Retries keep the original close result. At or after expiry the session becomes expired with no manual closing actor. |
| `attendanceSessionState` | `sessionId` set to a session ID or `null` | Active teacher. An ID returns that teacher's session including terminal status. Null lists only that teacher's currently active sessions. Returns `{sessions, serverTime}`. |

Duration is an integer from 1 to 120 minutes and capacity is an integer from 0 to 200. Zero denotes no configured limit. Client-provided identity, role and timestamps are invalid. The server validates assignment, the course and department, the cohort, and any configured section and academic period. Starts are immediate. Weekly schedule times must be ordered valid `HH:mm` values. The present schema has no authoritative timetable time zone or attendance window, so it does not enforce proximity to the weekly class time. When an academic period is configured, the entire session must fit in its trusted window.

`requireOpenSession` is the server-side eligibility contract for ATT-06. Pass the Firestore document snapshot read inside the attendance transaction. The guard uses its server read time. It rejects closed, expired, malformed, unversioned, or not-yet-started sessions. A client timestamp or the compatibility `isActive` flag cannot authorize attendance. These demo endpoints do not expose attendance recording or QR verification.

## Future operations

These endpoints have no handlers. The rules deny their corresponding privileged direct writes. All require verified active callers and accept narrow, validated payloads. Reject malformed input with 400, unauthorized ownership or role with 403, unknown resources with 404 and invalid lifecycle state or duplicates with 409.

| Operation | Caller, input and ownership | Response, transaction and retry contract | Dependency |
|---|---|---|---|
| Mark attendance | Eligible student, signed `qrToken`, `requestId` | Return `recordId`, `status`, trusted time. Validate session and enrollment, then reserve one canonical pair in a transaction. | ATT-06, ATT-07, ATT-13 |
| Correct attendance | Assigned teacher or authorized admin, `recordId`, valid `status`, bounded `reason`, `requestId` | Return revision and resulting status. Update and append audit event in one transaction. Deduplicate by request ID. | ATT-08, ATT-25 |
| Provision teacher | Admin, valid `email`, bounded `name`, `departmentId`, `requestId` | Return `teacherUid` and invitation state. Handle Auth and Firestore via idempotency state and explicit compensation. | ATT-12 |
| Student review | Admin, `studentUid`, valid decision and `requestId` | Approval and rejection are implemented locally. Further lifecycle transitions and audit history require a validated state transition with idempotent audit. | ATT-11, ATT-25 |
| Academic records | Admin, resource type, resource ID, validated mutation and `requestId` | Return ID and revision. Validate linked documents and uniqueness in a transaction. Replay matching request. | ATT-13, ATT-14 |
| Notifications | Trusted event or explicitly scoped admin/teacher, canonical recipient and event ID | Return or persist one notification ID per event and recipient. Use an idempotent transaction or outbox. | ATT-26, ATT-25 |
| Audit logging | Trusted operation calls an internal service with derived actor, action, target and outcome | Append an immutable event keyed to the mutation ID. Use a transaction or outbox with the originating operation. | ATT-25 |

## Account deactivation and rejection

`POST deactivateAccount` accepts exactly `{"targetUid":"...","expectedStatus":"active"}` for deactivation or the same payload with `"pending"` to reject a pending student. It requires an authenticated active administrator. A target administrator is outside this operation. A successful response is `{"uid":"...","status":"inactive"}`. The transaction preserves Auth, academic reservations and historical records. It returns `account_status_conflict` when the target moved between active and pending before the operation. Retrying a valid request after the target is inactive returns the existing result and preserves the transition timestamp.

Approval requires a canonical student profile, existing department and a corresponding enabled Auth account. Approval and deactivation set `statusChangedAt` using Firestore server time. Registration writes Firestore server time in `createdAt`. These fields are additive for previously created documents. Public registration and account lifecycle write endpoints are demo-only. Missing production transport or deferred trusted endpoints make the associated Android actions unavailable.

## Administrator web server endpoints

These endpoints live in the Next.js package at `/api/admin/[operation]`. The existing Functions endpoints and their Android callers keep their current contracts. Administrative reads and writes validate the opaque web session server-side. Unsafe methods require the exact configured app origin.

| Method and operation | Payload or query | Authorization and behavior |
|---|---|---|
| POST `login` | JSON `email`, `password` | Firebase password sign-in followed by authoritative active administrator verification. Issues a session cookie. Invalid credentials use a generic response. |
| POST `recover` | JSON `email` | Requests Firebase password recovery with uniform acknowledgement. The Auth emulator exposes the reset link through its normal test mechanism. |
| POST `logout` | No fields used | Revokes the current opaque session and clears its cookie. Safe to repeat. |
| GET `dashboard` | Optional `days`, `department`, `course`, `period` | Active administrator. Returns account and catalog counts, provisional record counts, recent sessions and available institution activity. |
| GET `settings` | No fields used | Active administrator. Returns institution settings or null if unconfigured. |
| POST `profile` | JSON `name` | Active administrator. Transaction updates only the caller's display name. |
| POST `password` | JSON `currentPassword`, `newPassword` | Active administrator. Reauthenticates to Firebase before updating the password and revokes prior web sessions. |
| POST `settings` | JSON `name`, `contactEmail`, `timezone` | Active administrator. Validates exact fields, then writes configuration and server metadata transactionally. |

Responses use private, no-store caching. Authentication and permission errors are distinct from malformed input and unavailable services. Dashboard account counts use canonical Firestore profile role and status fields. Attendance counts are grouped by recorded status and UTC timestamps. Filtered attendance scopes come from the configured session relationships. A scope exceeding the bounded session lookup is reported as unavailable rather than partially counted. ATT-08 owns the shared attendance calculation policy. [ATT-10 report](../docs/improvement/implementation/ATT-10-REPORT.md)

## Academic catalog and relationships (ATT-13)

The administrator web server exposes `GET /api/admin/academic?kind=...` for list and reference options and `POST /api/admin/academic` for mutations with the existing ATT-10 administrator cookie. POST requires the configured origin and JSON `{kind, action, id?, fields}`. Fields are strings from the management form. Kinds are `departments`, `courses`, `academic-years`, `semesters`, `academic-periods`, `sections`, `enrollment` and `teaching-assignments`. Actions are `create`, `edit`, `finish`, and for periods, `activate` and `close`. The response contains the document `id` and `status`. The list supports `after`, `status` and a relationship `field` with canonical `value`. Mutations reject malformed fields, missing or inactive references, duplicate scopes, invalid transitions and invalid calendar ranges with structured errors.

Authenticated student and teacher emulator clients call the `academicContext` Function using `POST { "after": null }`. Each page returns up to 50 own relationships and a continuation `next` or null. Every item contains status and verified department, course, period and optional section. Archived or ended objects remain visible to their owners for history.

Period-linked `startAttendanceSession` validates the course, section, period state and window, schedule proprietor, and a matching active assignment in the session transaction. A missing or ended assignment returns `teaching_assignment_required`. ATT-06 should call `requireOpenSession(snapshot)` and then `requireEnrollmentEligibility(transaction, db, studentUid, snapshot.data())` before attendance writes. Eligibility returns the enrollment ID or raises `student_inactive`, `session_academic_scope_unavailable`, `academic_period_unavailable`, `enrollment_required`, `enrollment_inactive` or `enrollment_section_mismatch`. Period mismatch with no enrollment in the actual active period returns `enrollment_required`. Authentication and replay-safe attendance recording remain the caller’s responsibility.

## Student attendance recording (ATT-06)

`POST recordStudentAttendance` accepts exactly `{sessionId, credential, method}` with a Firebase Auth bearer token. `method` is `qr` or `manual`. The QR and full manual presentation format is `ATTENDIFY2.<sessionId>.<generation>.<token>`. Clients send `credential: "v2.<generation>.<token>"` with the separate session ID. The token consists of 32 base64url characters generated from 24 cryptographically random bytes. Device identity, time, role, status and counters are outside the input contract.

A successful response is `{result, record: {id, sessionId, studentUid, courseId, status, timestamp}}` with result `recorded` or `already_recorded`. The deterministic record ID is derived from the verified Firebase UID and authoritative session ID. A repeat using the original credential returns the same active student’s own committed receipt even after rotation, revocation, closure or expiry. An ATT-06 `ATTENDIFY1` payload can only recover a matching historical receipt. A receipt confirms the historical write and does not re-evaluate eligibility for a new write.

The endpoint returns structured codes. Android maps `authentication_required`, `invalid_authentication`, `profile_required`, `student_role_required`, `account_pending` and `account_inactive` to account guidance. `invalid_input`, `invalid_attendance_credential_format`, `invalid_attendance_credential`, `attendance_credential_expired`, `attendance_credential_rotated`, `session_not_found`, `session_closed`, `session_expired`, `session_unavailable`, `enrollment_required`, `enrollment_inactive`, `enrollment_section_mismatch`, `academic_period_unavailable`, and `session_capacity_reached` produce specific rejection messages. `legacy_session_unverified`, `session_academic_scope_unavailable`, and `attendance_reconciliation_required` require staff review. `attendance_retry_required` and unexpected transport or response failures leave confirmation unavailable and allow the same code to be retried. Connection failures before the request can reach the service are reported separately.

Teacher start, state and close replies contain only session metadata. Use the dedicated display operations below. Sensitive values stay out of routine logs and URLs.

### Rotating display and projector operations

The first three operations require a verified Firebase bearer token for the immutable teacher owner and an active teacher profile. They use JSON POST bodies with exact fields and return `Cache-Control: no-store`. Credential issuance and pairing also require an open, period-linked recording session.

| Operation | Input | Successful response and behavior |
| --- | --- | --- |
| `attendanceDisplayCredential` | `{sessionId, expectedGeneration}` | `{sessionId, qrPayload, generation, serverTime, sessionStartedAt, sessionExpiresAt, credentialExpiresAt, nextRefreshAt, attendanceCount}`. Send `null` for automatic reads. Supply the exact displayed generation for manual refresh. Replaying that same generation returns the current value. |
| `createAttendanceProjection` | `{sessionId}` | `{pairingCode, pairExpiresAt, serverTime}`. Pair within two minutes or before the session ends. A new code supersedes the previous projection. |
| `revokeAttendanceProjection` | `{sessionId}` | `{revoked: true}`. Retry is safe. |
| `exchangeAttendanceProjection` | `{authorization}` containing the pairing code | `{authorization, expiresInSeconds}` to the local projector server. The returned opaque grant authorizes one session for up to one hour or until session expiry. |
| `readAttendanceProjection` | `{authorization}` containing the grant | Current QR, generation, server and deadline times, course and section labels, and the grant deadline. The projector server exposes the display fields and omits the internal session ID field. |

The projection operations verify their own scoped proof, owner and lifecycle on each request. They grant no ability to modify attendance, manage accounts, pick another session, manually rotate a credential or change session lifecycle. Projector requests use same-origin POST to `/api/projection/pair` or `/api/projection/current`. The latter reads the scoped HttpOnly cookie. Standard failures include `projection_invalid`, `projection_expired`, `projection_revoked`, `permission_denied`, `session_closed`, `session_expired` and `service_unavailable`. [Local projector setup](../web-projector/README.md)

## Attendance reports (ATT-08)

`POST readAttendanceReport` accepts exactly `{courseId, periodId, sessionId}` using a Firebase bearer token. Each filter is a canonical ID or null. The active caller determines scope. Students cannot submit a session ID. Teachers can request only their owned sessions. Administrators receive the authorized institutional scope. Oversized queries return `report_scope_too_large`. A failed query returns a structured error.

The response includes Firestore read time `asOf`, totals, per-student/course/period rows, session summaries, and separately scoped recorded history. Totals include eligible, present, absent, permission, excluded and unresolved counts, nullable attendancePercentage, percentageDefined, incomplete, and the policyVersion `attendance-v1-provisional`. The web administrator dashboard shares the calculator and uses UTC session-start chart buckets.

## ATT-11 student management

`manageStudentLifecycle` accepts `{studentUid, action}` where action is approve,
reject, activate or deactivate. `approveStudent` remains the Android-compatible
approval entry point. Next.js `POST /api/admin/student` accepts
`{operation, studentUid, fields?}`; profile fields are exactly revision, name,
studentId, departmentId, year and semester. Firebase UID, role, status, email and
audit timestamps cannot be edited through the profile endpoint.

All mutations recheck active administrator authorization and target state inside
the Firestore transaction. Approval/activation validate canonical identity, Auth
email and enabled state, department, cohort and unique identifier. Auth is read
only; transactions never change Auth. Profile revisions reject stale writes.
Identity reservations retain old identifiers after correction. Incompatible
active enrollments must be explicitly withdrawn through ATT-13 before cohort
changes. Historical enrollments and attendance are never rewritten.

Transitions: pending→active approve; pending→inactive reject; active→inactive
deactivate; inactive→active activate only after a recorded deactivation, without
rejection metadata. Repeated identical actions in the resulting state succeed.
Other transitions conflict. Rejected registrations require a separate explicit
institutional review policy; this API cannot activate them.

`GET /api/admin/students` supports exact, case-sensitive name/email/studentId
search; status, department, year and semester filters; and a validated UID `after`
cursor. It reads at most 26 accounts plus their profiles. Academic filters apply
to this bounded page, so empty pages can have continuation cursors. UID ordering
provides stable tie breaking for unchanged datasets. The page size is fixed at25.
`GET /api/admin/student?uid=...` returns whitelisted personal information, up to100
enrollments and the shared ATT-08 scoped attendance summary. Oversized reports
are explicitly unavailable. Both reads require active administrator sessions.
Calendar year, semester and section assignments use ATT-13 enrollments; cohort
year and semester remain separate student profile attributes.

## ATT-12 administrator teacher provisioning

Teacher creation is available only through the protected Next.js server operation
`POST /api/admin/provision-teacher`. Payload keys are exactly `requestId` (UUID),
`name`, `email`, `teacherId`, `departmentId`, `specialization`. The server uses the
Admin SDK; the browser administrator session never signs in as the new teacher.
Email is normalized to lowercase and remains read-only after creation.

A private `teacher_provisioning` job keyed by SHA256(actor UID + request UUID)
reserves email/staff identifiers and a deterministic teacher UID. States are
`reserved` → `profiles_ready` → `complete`. Auth creation is disabled and occurs
outside transactions; profiles start inactive. Auth enablement also occurs outside
transactions; final active status requires a fresh transactional administrator
session/role/status and department check. Missing or inactive profiles cannot use
protected teacher operations even if Auth enablement succeeded before a crash.
Retries with the same actor/request/payload resume the same UID. Changed payloads
conflict. Duplicate identifiers are reserved transactionally. Existing Auth email
owners are never adopted or deleted. A blocked reservation remains available for
explicit reconciliation and retry; it is never silently reassigned.

`POST /api/admin/teacher` accepts `teacherUid`, explicit `operation` (profile,
activate, deactivate, invite) and profile `fields` only for editing. Profile fields
are name, teacherId, departmentId, specialization, revision. Active incompatible
ATT-13 teaching assignments prevent department changes; end them explicitly before
reassignment. Historical assignments and attendance session ownership are retained.
Password setup uses Firebase's expiring, single-use PASSWORD_RESET email flow.
The administrator endpoint returns no password, reset link or invitation secret.
Sending can be retried separately after provisioning; no delivery claim is made
by the provisioning response. Emulator delivery is inspected only in local tests.

The privileged server modules are guarded by `server-only`. Both rule files deny
client access to provisioning jobs and identifier reservations. Generic profile
editing cannot mutate role, status, Firebase UID, email or audit timestamps.
`GET /api/admin/teachers` uses exact case-sensitive full-value search with bounded
25-row UID cursor pages; department filters inspect each bounded page and can
produce empty pages with continuation links. Details expose at most100 assignments;
full assignment management remains under ATT-13.

## ATT-14 scheduling, reports and corrections

Next administrator routes: GET `/api/admin/schedules`; POST `/api/admin/schedule`
with operation create/edit/cancel/archive, id/revision when applicable and strict
fields; GET `/api/admin/reports`; POST `/api/admin/correction` with requestId,
recordId, expectedStatus, status and reason. ATT-10 authorization is transactional.
Clients cannot read/write scheduling locks or correction audits.

Version1 schedules snapshot the institution timezone. `startAttendanceSession`
rejects inactive schedules and requests outside their recurring weekday/time window.
Historical session ownership/scope remains immutable. Internal ATT-08 sessionIds/
studentUid report overrides require admin actors; existing teacher/student endpoint
payloads remain strict. Reports paginate by date and UID with filter/timezone-bound
cursors and explicitly label page totals/trends. Corrections preserve deterministic
identity and original timestamp, append previous/new status/reason/actor/time audit
metadata, and update the Present counter atomically. Identical request retries do
not reapply the counter change. Inferred absences and unverified legacy corrections
remain broader ATT-25 work.
