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

## Future operations

These endpoints have no handlers. The rules deny their corresponding privileged direct writes. All require verified active callers and accept narrow, validated payloads. Reject malformed input with 400, unauthorized ownership or role with 403, unknown resources with 404 and invalid lifecycle state or duplicates with 409.

| Operation | Caller, input and ownership | Response, transaction and retry contract | Dependency |
|---|---|---|---|
| Start session | Teacher assigned to `scheduleId`, approved bounded `durationMinutes`, `requestId` | Return `sessionId` and expiry. Verify schedule and reserve active session atomically. Repeat request returns the existing result. | ATT-05 |
| Close session | Assigned teacher, `sessionId`, `requestId` | Return closed state and trusted time. Transaction validates owner and lifecycle. Repeat returns the originally closed state. | ATT-05 |
| Mark attendance | Eligible student, signed `qrToken`, `requestId` | Return `recordId`, `status`, trusted time. Validate session and enrollment, then reserve one canonical pair in a transaction. | ATT-06, ATT-07, ATT-13 |
| Correct attendance | Assigned teacher or authorized admin, `recordId`, valid `status`, bounded `reason`, `requestId` | Return revision and resulting status. Update and append audit event in one transaction. Deduplicate by request ID. | ATT-08, ATT-25 |
| Provision teacher | Admin, valid `email`, bounded `name`, `departmentId`, `requestId` | Return `teacherUid` and invitation state. Handle Auth and Firestore via idempotency state and explicit compensation. | ATT-12 |
| Student review | Admin, `studentUid`, valid decision and `requestId` | Approve is implemented locally. Other decisions and audit history require a validated state transition with idempotent audit. | ATT-11, ATT-25 |
| Academic records | Admin, resource type, resource ID, validated mutation and `requestId` | Return ID and revision. Validate linked documents and uniqueness in a transaction. Replay matching request. | ATT-13, ATT-14 |
| Notifications | Trusted event or explicitly scoped admin/teacher, canonical recipient and event ID | Return or persist one notification ID per event and recipient. Use an idempotent transaction or outbox. | ATT-26, ATT-25 |
| Audit logging | Trusted operation calls an internal service with derived actor, action, target and outcome | Append an immutable event keyed to the mutation ID. Use a transaction or outbox with the originating operation. | ATT-25 |
