# ATT-12 — Teacher management and trusted provisioning

Date: 11 December 2026, Africa/Addis_Ababa. Branch:
`feat/att-12-teacher-management`. Existing unstaged work is preserved. No commit,
push, pull request, issue update, deployment, billing change or production Firebase
operation was performed. GitHub issue12 was read through the connected GitHub tool.

## 1. Executive summary

Implemented teacher listing, exact search, bounded UID pagination, profile viewing
and editing, explicit activation/deactivation, and trusted server provisioning.
The browser never creates or signs in as the new teacher. Durable provisioning
checkpoints reconcile Auth with inactive UID-keyed profiles before activation.
Password setup is a separate Firebase reset-email action. ATT-13 remains the
source of course/period/section assignment validation and historical relationships.

## 2. Original requirement traceability

| # | Original GitHub implementation requirement | Implementation |
|---|---|---|
|1|Teacher listing|protected `/teachers`, shared DataTable|
|2|Search/filtering|exact full name/email/staff ID; status and bounded department filter|
|3|Pagination|25-row pages,26-row lookahead, UID cursor/tie breaker|
|4|Profile viewing|protected `/teachers/[teacherUid]`, assignment summary|
|5|Profile editing|allowlist, optimistic revision, preserved UID/email/role/status|
|6|Server-side account creation|Next administrator server module uses Admin SDK|
|7|Teacher validation|strict Zod payloads, name/email/ID/length/department checks|
|8|Auth/Firestore sync|reserved→profiles_ready→complete durable job|
|9|Department assignment|validated profile field; incompatible active assignments block change|
|10|Course assignment|linked ATT-13 teaching assignments with period/section validation|
|11|Activation|explicit active status after canonical identity/Auth/department checks|
|12|Deactivation|inactive status preserves UID, assignments and session ownership|
|13|Administrator session retention|no client account creation/sign-in; cookie asserted unchanged|
|14|Partial failure handling|same request/actor/payload resumes reserved UID and checkpoints|
|15|Duplicate prevention|transactional email/staff reservations; Auth uniqueness; legacy profile queries|
|16|Secure invitation|Firebase PASSWORD_RESET email; no credentials or reset secrets in response|
|17|History preservation|no attendance/session ownership or old assignment rewriting|
|18|Authorized provisioning|active administrator session/role/status rechecked at each transaction|

## 3. Provisioning architecture

Input: requestId(UUID), name, email, teacherId, departmentId and specialization.
Email is normalized to lowercase. Staff identifiers use exact case-sensitive
semantics and remain separate from Firebase UID. An actor-scoped request hash
provides the private job ID and deterministic teacher UID. Request fingerprints
reject retries whose payload differs from the original request.

1. Reserve email/staff identifiers transactionally after checking existing profiles
   and active department. The private job records `reserved` and its immutable UID.
2. Create a disabled Auth account outside Firestore transactions. If creation's
   result is lost, retry looks up only the reserved UID. Existing email accounts
   with another UID are never adopted, altered or deleted as compensation.
3. Recheck administrator authorization and department; atomically create
   `users/{uid}` as inactive and `teachers/{uid}`. Record `profiles_ready`.
4. Enable Auth outside the transaction. An inactive profile still has no protected
   teacher privileges if the process fails at this point.
5. Recheck administrator session/role/status and department in the final
   transaction. Activate the account and mark the job `complete` atomically.
6. Send password setup separately from the profile action. No password is assigned
   at provisioning, stored or returned to an administrator.

A completed provisioning retry returns the original UID and never modifies the
account lifecycle. Deactivation after creation is therefore preserved.

## 4. Reconciliation and failure behavior

| Failure | Durable state / safety | Recovery |
|---|---|---|
|Validation fails before reservation|no Auth/profile created|correct input|
|Auth creation fails|reserved identifiers; no active profile|retry same request after resolving Auth conflict|
|Auth creation succeeds, profile transaction fails|Auth disabled; job reserved|retry adopts reserved UID only|
|Profiles succeed, Auth enable fails|inactive account; profiles_ready|retry enable and final transaction|
|Auth enables, final transaction fails|inactive Firestore account denies protected operations|authorized retry completes|
|Administrator revoked during process|later transaction refuses activation|restore legitimate authorization or explicit operator reconciliation|
|Network response lost after completion|complete job and original UID|same request returns same UID|
|Concurrent identical requests|shared job/UID and transaction conflicts serialize|both return same UID|
|Concurrent different requests share identity|reservation conflict|409; no identity overwrite|
|Existing Auth-only email owner|creation refuses email; existing owner retained|explicit resolution; never compensation deletion|

External Auth mutations never execute inside retryable Firestore transaction
callbacks. Private reservations are deliberately retained after partial failures.
The UI exposes the request ID for retry. Recovery requires the original authorized
administrator and unchanged payload; cross-administrator takeover/cancellation of
orphaned jobs requires an explicit reviewed operator process. No automatic garbage
collection or account deletion is implemented.

## 5. Management and academic assignments

Teacher profiles allow name, staff ID, department and specialization changes.
Email, role, Firebase UID, status and server timestamps are protected. Integer
profile revisions reject stale edits. Old/current staff IDs remain reserved.
Changing department conflicts with incompatible active teaching assignments;
administrators explicitly end them in ATT-13 before assigning the new department.
Old assignments remain historical. Course-period-section assignment creation and
validation reuse the existing Teaching assignments page and API.

Listing/search retrieves at most26 account documents plus25 profiles. Exact
case-sensitive name/email search is database-wide; staff lookup is bounded to2.
UID ordering resolves equal names deterministically. Department filtering applies
to each bounded page, which can be empty with a continuation link; the UI states
this behavior. Sorting is page-local. Details show at most100 assignments with a
link to continue. Shared design components provide tables, empty/error/loading
states, confirmation dialogs and submission feedback.

## 6. Android synchronization

Teacher profile reads now use the same server-authoritative document listener as
student profiles. ATT-11 foreground account revalidation and live user reads are
reused. Existing ATT-13 relationship listeners refresh teaching assignments.
Inactive teachers are rejected by trusted session and rotating credential
operations. Identity and old session ownership are never changed by profile edits.
No Android administrator functionality was removed. Connected-device behavior
must be reported separately from compilation/JVM results.

## 7. Security controls

All web mutations require same-origin requests, the opaque administrator session
and active administrator role/status. Every authoritative provisioning checkpoint
uses transactional session revalidation. Partially provisioned accounts have
inactive Firestore status and cannot bypass protected teacher checks with an Auth
token. Strict payload schemas reject forged role/status/UID/email edits.

Both rule files explicitly deny client reads/writes of `teacher_provisioning` and
`teacher_identity_keys`. Existing rules deny direct teacher/profile/lifecycle
writes. Firebase Admin and provisioning modules remain server-only. Invitations
use expiring, single-use Firebase password reset codes; the API never returns the
link/code/password. Emulator email delivery is locally inspectable for tests.
Production email delivery and production rollout are not certified by this task.

## 8. Exact changed paths (ATT-12 only)

Administrator web:
- `admin-web/src/lib/admin/teachers.ts`
- `admin-web/src/features/teachers/management.tsx`
- `admin-web/src/app/(dashboard)/teachers/[teacherUid]/page.tsx`
- `admin-web/src/app/(dashboard)/[section]/page.tsx`
- `admin-web/src/app/api/admin/[operation]/route.ts`

Android:
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/UserRepositoryImpl.kt`

Rules/schema:
- `firestore.rules`
- `firestore.emulator.rules`
- `docs/architecture/schema-v1.json`

Tests:
- `admin-web/tests/teacher-emulator.spec.ts`
- `functions/test/rules.emulator.test.cjs`

Documentation:
- `admin-web/README.md`
- `functions/API_CONTRACTS.md`
- `docs/improvement/implementation/ATT-12-REPORT.md`

## 9. Actual commands and results

Final retained results are appended below. Production build command:
`npm --prefix admin-web run build` (webpack and mandatory TypeScript API checking,
using the documented ATT-11 configuration). Host Node24 is used because Node22
was not found in the checked locations; Functions still declares Node22.

The isolated regression command runs `npm --prefix functions run test:emulator`,
then clears only demo emulator Firestore fixtures before `npm --prefix admin-web
test`, then `cd admin-web && node node_modules/@playwright/test/cli.js test -c
projector.playwright.config.ts`. Before seed inspection it clears demo emulator
Firestore/Auth fixtures and runs `bash scripts/emulators.sh seed --confirm`,
`bash scripts/emulators.sh validate`, `bash scripts/emulators.sh inventory`.

Android, from `Attendify`:

```bash
bash gradlew --offline --max-workers=2 --console=plain -Pkotlin.compiler.execution.strategy=in-process :app:testDebugUnitTest :app:testEmulatorUnitTest :app:assembleDebug :app:assembleEmulator :app:assembleRelease :app:assembleEmulatorAndroidTest :app:lintDebug --continue
```

Additional commands: `npm --prefix admin-web run lint`,
`npm --prefix admin-web run typecheck`, `npm --prefix functions run build`,
`node --test functions/test/policy.test.cjs functions/test/report-policy.test.cjs scripts/schema.test.js scripts/legacy-identity-plan.test.js`,
`npm --prefix web-projector test`, `npm --prefix admin-web run test:boundaries`,
`npm --prefix functions audit --json`, `npm --prefix admin-web audit --json`,
`npm --prefix web-projector audit --json`, `git diff --check`, and gitleaks scans
of `functions/src`, `admin-web/src` and `Attendify/app/src` with redacted output.

## 10. Partial failure and concurrency verification

The dedicated teacher browser scenario checks concurrent same-request creation,
unchanged administrator cookie, strict payload validation, duplicate email/staff
reservations, request fingerprint conflict, Auth/profile identity agreement,
stale edits, incompatible active assignment rejection, preserved historical course
references, completed retries after deactivation, password setup and single-use
code behavior, teacher login after setup, protected access denial while inactive,
partial Auth-created checkpoint recovery, inactive-admin refusal, existing Auth
email owner preservation and eventual same-request recovery after explicit email
conflict resolution. It also checks search,27-row pagination and profile rendering.
Earlier ATT-13 tests exercise valid/invalid teaching relationship creation.

## 11. Remaining limitations

- Connected Android verification depends on an attached device; emulator/JVM tests do not prove live UI synchronization.
- Invitations are verified only through demo Auth emulator delivery; production mail configuration is outside scope.
- Orphaned reservations cannot be taken over/cancelled by another administrator through this interface.
- Department filters traverse bounded pages; sorting is page-local and profile assignment display is capped at100.
- Firebase Auth and Firestore cannot be atomic; inactive profiles protect the enable/finalization window.
- Historical identity provenance and provisional attendance calculation policy retain prior ATT-16/ATT-08 review constraints.
- Host Node24 verification does not certify deployed Node22 behavior.
- Exact dependency audit findings and final suite results are recorded below.

## 12. Suggested manual staging and commits

Earlier implementation is unstaged and many shared files are untracked. Inspect
and selectively stage hunks before using these commands. No commits were executed.

```bash
git add admin-web/src/lib/admin/teachers.ts
git commit -m 'feat(teachers): add resumable trusted account provisioning'
git add admin-web/src/features/teachers/management.tsx 'admin-web/src/app/(dashboard)/teachers/[teacherUid]/page.tsx'
git add -p 'admin-web/src/app/(dashboard)/[section]/page.tsx' 'admin-web/src/app/api/admin/[operation]/route.ts'
git commit -m 'feat(admin-web): implement teacher management and lifecycle'
git add -p Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/UserRepositoryImpl.kt firestore.rules firestore.emulator.rules docs/architecture/schema-v1.json
git commit -m 'fix(teachers): preserve authoritative profiles and provisioning boundaries'
git add admin-web/tests/teacher-emulator.spec.ts
git add -p functions/test/rules.emulator.test.cjs
git commit -m 'test(teachers): verify provisioning recovery and account integrity'
git add docs/improvement/implementation/ATT-12-REPORT.md
git add -p admin-web/README.md functions/API_CONTRACTS.md
git commit -m 'docs: document ATT-12 implementation and verification'
```

## 13. Acceptance and issue readiness

Local implementation readiness is distinct from official issue closure. The issue
requires review and commits; the user explicitly prohibited automatic commits,
pushes/PRs and closure, so those activities remain manual. Final automated and
connected-device acceptance status follows in the retained results below.

ATT-14 scheduling/reporting can build on the existing ATT-13 assignments, teacher
management and ATT-08 report policy. It still needs its own scheduling integrity,
reporting requirements and historical eligibility review. ATT-14 was not started.

## Retained verification results

| Suite | Passed | Failed | Skipped | Evidence |
|---|---:|---:|---:|---|
|Backend emulator regression|45|0|0|`/tmp/att12-emulators.log`|
|Administrator browser regression|26|0|0|`/tmp/att12-emulators.log`|
|Android debug JVM|27|0|0|JUnit XML under `Attendify/app/build/test-results/testDebugUnitTest`|
|Android emulator JVM|26|0|0|JUnit XML under `Attendify/app/build/test-results/testEmulatorUnitTest`|
|Android APK builds/lint|all requested tasks|0|0|`Attendify/app/build/att12-gradle.log`, BUILD SUCCESSFUL|
|Policy/schema/identity test files|4 files|0|0|`/tmp/att12-unit.log`|
|Projector Node tests|3|0|0|`/tmp/att12-projector-node.log`|
|Server import boundary|1|0|0|`/tmp/att12-boundary.log`|
|Functions compilation|pass|0|0|`/tmp/att12-functions-build.log`|
|Production web build|pass|0|0|`/tmp/att12-web-build-final.log`|
|Web type checking|pass|0|0|`/tmp/att12-typecheck-final.log`|
|Web lint|pass|0|0|`/tmp/att12-lint-final.log`|
|Source secret scans|3 scans clean|0|0|`/tmp/att12-secrets-{functions,admin,android}.log`|
|Connected Android|no attached devices|0|pending|`adb devices -l`|

Dependency audits: Functions9 moderate and5 high; administrator0; projector0.
No dependency versions were changed. Logs are local artifacts and not staged.
The Auth emulator's synthetic action-code output is redacted from retained
ATT-12 logs; application code does not print credentials or action codes.

| Provisioning/concurrency scenario | Observed result |
|---|---|
|Concurrent identical requests|both return200 and same UID|
|Duplicate email/staff reservation|409; no second authoritative identity|
|Changed payload with same request ID|409|
|Existing Auth-only email owner|409; owner retained; retry succeeds after explicit test-only conflict resolution|
|Simulated crash after disabled Auth creation|reserved checkpoint resumes original UID|
|Inactive administrator retries partial job|403; disabled Auth and absent profile remain restricted|
|Completed retry after teacher deactivation|same UID; inactive status preserved|
|Password setup|reset code accepted once; reuse rejected; teacher password login succeeds|
|Deactivated teacher with valid token|protected activeContext403|
|Historical assignment and session ownership|old course reference and teacher UID unchanged|
|Profile concurrency|stale revision409|

The partial-crash test seeds the durable checkpoint and disabled Auth account
that would remain after a crash; it does not forcibly terminate the web process.
Authorization revocation is tested before resuming that checkpoint. Every later
checkpoint transaction also revalidates mutable administrator authorization;
individual mid-request scheduling interleavings are not all deterministically
fault-injected. Auth-enabled/inactive-profile recovery is covered by the state
machine design; live Android behavior requires connected verification.

| Acceptance criterion | Local status |
|---|---|
|Administrators securely create teachers|verified by browser/emulator integration|
|Administrator login remains active|cookie unchanged and authenticated API access verified|
|Auth and Firestore profiles consistent|UID/email/profile checks and retry behavior verified|
|Assignments appear correctly on mobile|listener implemented; build/JVM pass; connected verification pending|
|Partial failures recover safely|disabled-Auth checkpoint and duplicate-email recovery verified; limits above|
|Unauthorized creation rejected|unauthenticated/student/teacher/inactive-admin tests pass|

ATT-12 is ready for code review once remaining final checks below pass. It is not
ready for official closure until connected mobile acceptance and operational
limitations are accepted. No remote issue state was changed.

Final projector and database checks completed successfully:

| Check | Passed | Failed | Skipped | Evidence |
|---|---:|---:|---:|---|
|Projector browser regression|5|0|0|`/tmp/att12-emulators.log`|
|Fresh synthetic seed|1 command|0|0|same log, exit0|
|Schema/identity/reference inspection|1 command|0|0|no missing fields, invalid references or canonical-ID findings|
|Attendance identity inventory|60 records|0|0|no findings, manual review items or proposed changes|
|Whitespace validation|1 command|0|0|`git diff --check`|

The complete emulator command exited0. Automated implementation readiness is
confirmed. Live Android assignment synchronization remains pending because
`adb devices -l` reports no attached devices. No production or remote issue
operation occurred. Additional private-collection rules assertions are recorded
in `/tmp/att12-rules-final.log` and summarized below when complete.

The final rules-only rerun passed10 tests,0 failed,0 skipped (exit0).
Command: `bash scripts/emulators.sh exec 'cd functions && node --test test/rules.emulator.test.cjs'`.
The expanded administrator-boundary test explicitly denies read/write attempts on
both new private collections for anonymous, administrator, teacher, student,
pending and inactive clients. Evidence: `/tmp/att12-rules-final.log`.

Final status: **ready for code review; not ready for official issue closure**.
All18 implementation requirements are mapped above. All automated suites pass;
connected mobile synchronization and production rollout remain unverified. The
source secret scan covers all changed application source directories; no secrets
were found. No pending approval or automatic external action remains.
