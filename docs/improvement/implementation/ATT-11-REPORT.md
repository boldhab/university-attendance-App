# ATT-11 — Student management and account lifecycle

Verification date: 11 December 2026, Africa/Addis_Ababa. Local changes only;
branch `dev` contains substantial earlier unstaged implementation. No commits,
pushes, issue updates, deployment or production database operations were performed.

## A. Outcome

Implemented protected student listing, exact search, bounded cursor pagination,
profile review/editing and explicit approval/rejection/activation/deactivation.
Shared transaction code governs Android Functions and Next.js lifecycle entry
points. Calendar assignment reuses ATT-13 enrollment management. Closure remains
conditional on the verification and limitations recorded below.

## B. Audit and traceability

The prior student destination was a placeholder. Android had one-shot profile
reads and account approval through Functions. Existing registration reservations,
active administrator sessions, ATT-13 enrollment lifecycle and ATT-08 reporting
were reused. Status values remain pending, active and inactive.

| # | Requirement | Implementation/evidence |
|---|---|---|
| 1 | Listing | `/students`, whitelisted rows, shared DataTable |
| 2 | Search | exact case-sensitive full name/email/student ID, database query |
| 3 | Filters | status; department/cohort year/semester on bounded pages |
| 4 | Pagination | 25 accounts, 26th lookahead, UID tie breaker and validated cursor |
| 5 | Details | `/students/[studentUid]`, enrollment references and shared attendance summary |
| 6 | Editing | allowlisted fields, revision conflict detection |
| 7 | Pending review | pending filter link, details and missing field indicators |
| 8 | Approval | shared transaction validation and audit metadata |
| 9 | Rejection | inactive with rejection metadata, no deletion |
| 10 | Activation | recorded deactivation required; rejected accounts denied |
| 11 | Deactivation | explicit active→inactive, history retained |
| 12 | Department | canonical department validation; active enrollment conflicts rejected |
| 13 | Academic year | cohort year separate from ATT-13 calendar period |
| 14 | Semester/section | cohort semester editing; period/section through enrollment management |
| 15 | Validation | strict request keys, identity, references, bounds and revisions |
| 16 | Identifiers | immutable UID; current and historical student IDs reserved |
| 17 | History | no attendance/enrollment rewrite in student mutations |
| 18 | Android sync | document listeners; foreground authoritative account revalidation |
| 19 | Authorization | active administrator rechecked inside mutation transaction |

## C. Authoritative model

`users/{uid}.id` and `students/{uid}.userId` must equal the immutable Firebase UID.
University `studentId` is separate. `registration_ids/{base64url(studentId)}` reserves
identifiers transactionally, including corrected historical identifiers. Optional
`studentRevision` defaults to zero for existing accounts. Lifecycle metadata uses
server timestamps and administrator UIDs. Email remains read-only and must match
Firebase Auth before approval, activation or profile editing. Auth is read only.

Cohort `year`/`semester` are numeric strings 1–99. Calendar academic years and
semesters are joined by academic periods; course enrollment records assign periods
and sections. No parallel student-level calendar assignment schema was introduced.

## D. Account lifecycle

| Current status | Operation | Result | Conditions | Authorization |
|---|---|---|---|---|
| pending | approve | active | complete canonical profile, Auth consistency, valid department and unique ID | active admin |
| pending | reject | inactive | canonical student identity | active admin |
| active | deactivate | inactive | canonical student identity | active admin |
| inactive | activate | active | last action deactivate, deactivation timestamp, no rejection, valid current profile | active admin |
| resulting state | repeat same action | unchanged success | matching last action | active admin |
| any other state | incompatible action | 409 | refresh and resolve conflict | active admin |

Reapplication/reversal of registration rejection requires an explicit institutional
review policy outside this endpoint. Legacy inactive accounts without provenance
are deliberately ineligible for automatic activation.

## E. Trusted operations

`functions/src/student-management.ts` supplies shared transitions and profile
editing. Functions `manageStudentLifecycle`, Android-compatible `approveStudent`
and student routing in `deactivateAccount` use it. Next operations additionally
check the opaque browser session transactionally. All Firestore reads precede
writes; optimistic profile revisions reject stale updates. Identifier correction
reserves both values. Auth lookup is read-only inside the retryable transaction;
missing Auth identity conflicts and transient lookup failures return unavailable.

Concurrent approval/rejection decisions serialize on the account document.
Repeated identical operations in the resulting state succeed; a stale operation
after a later opposite transition is evaluated as a new request. There is no
cross-transition request receipt. Profile retries with an old revision conflict
and require refresh. Cohort edits query at most501 active enrollments and reject
scopes over500 or courses incompatible with the proposed cohort. Explicit ATT-13
withdrawal preserves relationship history before reassignment.

## F. Administrator web

Shared protected layout supplies loading/error handling; DataTable supplies empty,
sort and responsive states. Search is exact and case-sensitive across database
records. Status is queried server-side. Department/year/semester filters inspect
the bounded page and may return an empty page with a continuation cursor. Continue
until no next cursor remains; this limitation is stated in the interface. Each
page reads at most26 accounts plus25 profiles. Filter submission resets the cursor.
Registration-date sorting applies within the page. Period/section filtering and
assignment remain in enrollment management, linked from each profile.

Profile forms include active department choices, server validation, busy handling,
confirmation dialogs identifying the account, and explicit lifecycle controls.
Details display lifecycle dates, labeled enrollment references, and ATT-08 totals;
oversized attendance scopes display unavailable rather than partial percentages.

## G. Android

Emulator document listeners refresh authoritative account and student profile
fields and discard cached-only snapshots. Foreground navigation revalidates the
server account every five seconds. Pending approval can transition into the
appropriate role destination; inactive status routes to sign-in with a restricted
account notice. Auth changes tear down listeners. An inactive or rejected account
continues to fail trusted attendance operations. Room is refreshed from validated
server account reads and is never used by this guard to grant access.

The notice groups inactive and rejected registrations because the Android domain
model has no rejection metadata field. Connected-device behavior remains a manual
verification requirement. Production-flavor synchronization retains the prior
implementation; production deployment is outside this demo-only task.

## H. Security and integrity

Existing rules prohibit direct account lifecycle, enrollment and attendance
writes. Trusted operations validate role and mutable status inside transactions.
Protected payload fields cannot be changed by generic profile editing. No Auth
account is recreated or deleted. No operation rewrites attendance ownership,
status or eligibility, and no absent records are synthesized. Historical report
eligibility continues to use ATT-08's provisional versioned policy and unresolved
history behavior. Index definitions are local and have not been deployed.

## I. Changed files (ATT-11 scope)

Earlier unstaged changes are preserved. Shared paths require interactive staging.

Backend:
- `functions/src/student-management.ts`
- `functions/src/index.ts`

Administrator web:
- `admin-web/src/lib/admin/students.ts`
- `admin-web/src/features/students/management.tsx`
- `admin-web/src/app/(dashboard)/students/[studentUid]/page.tsx`
- `admin-web/src/app/(dashboard)/[section]/page.tsx`
- `admin-web/src/app/api/admin/[operation]/route.ts`
- `admin-web/next.config.ts`
- `admin-web/package.json`
- `admin-web/playwright.config.ts`

Firestore:
- `firestore.indexes.json`

Android:
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/DemoFirestoreReads.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/UserRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/navigation/NavGraph.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/auth/LoginScreen.kt`

Database/scripts:
- `scripts/seed-db.js`
- `docs/architecture/schema-v1.json`

Tests:
- `functions/test/backend.emulator.test.cjs`
- `admin-web/tests/student-emulator.spec.ts`
- `admin-web/tests/server-boundary.test.mjs`

Documentation:
- `functions/API_CONTRACTS.md`
- `admin-web/README.md`
- `docs/improvement/implementation/ATT-11-REPORT.md`

## J. Actual test results

Final command results are appended below. Initial backend run:45 passed,0 failed.
Initial browser run did not execute tests because Firestore startup exceeded60s.
A boundary test invoked from the repository root failed on its cwd-dependent path;
the corrected invocation later exceeded its runner time budget during resource
contention. Initial CLI TypeScript build failed; permanent API-reader configuration
replaced the workaround and keeps type checking enabled. Running typegen during
a build also caused generated-file races; subsequent verification is sequential.

## K. Account lifecycle verification

The backend integration scenario verifies repeated deactivate/activate, concurrent
approve/reject with one success and one409, rejected-account activation denial,
non-admin denial, immutable UID and retained historical marker. The administrator
browser scenario additionally verifies session/origin protections, profile
revisions, uniqueness reservations and multi-page retrieval.

## L. History and synchronization verification

Profile operations only update allowlisted user/profile fields and reservations.
The browser scenario checks corrected identifier reservation, immutable Auth email,
active enrollment conflict, explicit withdrawal before cohort change and retention
of the prior course reference. Backend tests retain history through status changes.
Android JVM/build evidence does not substitute for connected synchronization tests.

## M. Limitations and blockers

- Connected Android lifecycle transitions and background/foreground behavior need device verification.
- Academic filters may require traversing multiple bounded pages; global registration-date sorting is unavailable.
- Android distinguishes restricted access with a combined inactive/rejected notice.
- Production hosting, authorization, Firestore indexes and flavor rollout are not deployed or certified.
- Historical identity provenance remains the ATT-16 migration-review constraint.
- Functions dependency audit reports9 moderate and5 high vulnerabilities; administrator audit reports0.
- Build uses documented webpack/TypeScript API-reader configuration on Node24; deployed Functions target remains Node22.
- Attendance policy and rejected-registration reapplication require institutional decisions.

## N. Suggested manual commits

Inspect existing unstaged/untracked work before staging. Commands below are suggestions only.

```bash
git add functions/src/student-management.ts
git add -p functions/src/index.ts
git commit -m 'feat(students): implement trusted student management operations'
git add admin-web/src/lib/admin/students.ts admin-web/src/features/students/management.tsx 'admin-web/src/app/(dashboard)/students/[studentUid]/page.tsx'
git add -p 'admin-web/src/app/(dashboard)/[section]/page.tsx' 'admin-web/src/app/api/admin/[operation]/route.ts' admin-web/next.config.ts admin-web/package.json admin-web/playwright.config.ts
git commit -m 'feat(admin-web): add student listing and profile management'
git add -p firestore.indexes.json scripts/seed-db.js docs/architecture/schema-v1.json
git commit -m 'feat(students): enforce account lifecycle and academic assignments'
git add -p Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/DemoFirestoreReads.kt Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/UserRepositoryImpl.kt Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/navigation/NavGraph.kt Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/auth/LoginScreen.kt
git commit -m 'fix(android): synchronize authoritative student account changes'
git add admin-web/tests/student-emulator.spec.ts admin-web/tests/server-boundary.test.mjs
git add -p functions/test/backend.emulator.test.cjs
git commit -m 'test(students): verify lifecycle authorization and historical integrity'
git add docs/improvement/implementation/ATT-11-REPORT.md
git add -p functions/API_CONTRACTS.md admin-web/README.md
git commit -m 'docs: document ATT-11 architecture and verification'
```

## O. Issue status

ATT-11 implementation is available for review subject to final test results and
limitations above; it is not ready to close until connected Android acceptance
and remaining product limitations are accepted. ATT-04/09/10/13/16 remain locally
implemented dependencies with their existing reports and rollout/provenance
constraints; this task does not change their remote issue status.

## P. Next task

ATT-12 teacher management can reuse active administrator sessions, bounded student
patterns and ATT-13 assignment validation. Trusted teacher provisioning needs its
own Auth/Firestore reconciliation design. ATT-12 was not started.

## Final verification evidence

The final administrator run used a completed production build, a freshly cleared
`demo-attendify` Firestore emulator and one Playwright worker. Earlier failed
attempts remain recorded above. The profile503 was resolved by supplying the
administrator SDK's timestamp factory to shared transaction code: Functions and
Next.js currently use different Firebase Admin package versions.

| Suite | Executed command | Passed | Failed | Skipped | Result |
|---|---|---:|---:|---:|---|
| Backend emulator | `npm --prefix functions run test:emulator` inside `bash scripts/emulators.sh exec` |45|0|0|pass|
| Policy/schema/identity files | `node --test functions/test/policy.test.cjs functions/test/report-policy.test.cjs scripts/schema.test.js scripts/legacy-identity-plan.test.js` |4 files|0|0|pass|
| Administrator browser | `npm --prefix admin-web test` under isolated emulators |25|0|0|pass|
| Projector browser | `cd admin-web && node node_modules/@playwright/test/cli.js test -c projector.playwright.config.ts` under isolated emulators |5|0|0|pass|
| Projector Node | `npm --prefix web-projector test` |3|0|0|pass|
| Server import boundary | `npm --prefix admin-web run test:boundaries` |1|0|0|pass with local subprocess access|
| Android debug JVM | `:app:testDebugUnitTest` |27|0|0|pass|
| Android emulator JVM | `:app:testEmulatorUnitTest` |26|0|0|pass|
| Android APK/lint | command below |all requested tasks|0|0|BUILD SUCCESSFUL|
| Functions compile | `npm --prefix functions run build` |1 command|0|0|pass|
| Web production build | `npm --prefix admin-web run build` |1 command|0|0|pass, type checking enabled|
| Web lint | `npm --prefix admin-web run lint` |1 command|0|0|pass|
| Source scan | `gitleaks dir functions/src --redact --no-banner` and `gitleaks dir admin-web/src --redact --no-banner` |2 scans|0|0|no leaks found|
| Whitespace | `git diff --check` |1 command|0|0|pass|
| Connected Android | `adb devices -l` |0 devices|0|unavailable|not verified|

Android command, executed from `Attendify`:

```bash
bash gradlew --offline --max-workers=2 --console=plain -Pkotlin.compiler.execution.strategy=in-process :app:testDebugUnitTest :app:testEmulatorUnitTest :app:assembleDebug :app:assembleEmulator :app:assembleRelease :app:assembleEmulatorAndroidTest :app:lintDebug --continue
```

Evidence logs: `Attendify/app/build/att11-gradle-final.log`,
`Attendify/app/build/att11-firebase.log`, `/tmp/att11-final-emulators.log`,
`/tmp/att11-web-final.log`, `/tmp/att11-web-build.log`,
`/tmp/att11-boundary-final.log`, `/tmp/att11-web-lint-final.log`,
`/tmp/att11-unit.log`, `/tmp/att11-projector.log`. Temporary logs are not committed.

| Lifecycle scenario | Expected | Observed | Result |
|---|---|---|---|
| Approval | pending→active with validation | backend/browser assertions passed |pass|
| Rejection | pending→inactive; activation forbidden | race branch and forbidden activation checks passed |pass|
| Activation | same UID after recorded deactivation | repeated activation checks passed |pass|
| Deactivation | inactive without history deletion | repeated action and retained marker checks passed |pass|
| Concurrent review | one decision succeeds |200 and409 asserted |pass|
| Stale profile | conflict |revision409 asserted |pass|

| History/synchronization scenario | Expected | Observed | Result |
|---|---|---|---|
| Identifier correction | retain old reservation, Auth email and UID | browser assertions passed |pass|
| Academic reassignment | reject incompatible active enrollment |409 before withdrawal,200 after; old course reference retained |pass|
| Attendance history | no deletion from account transitions | historical marker retained |pass|
| Android synchronization | foreground authoritative state and profile updates | code compiled and JVM regressions passed; no connected device |connected verification pending|

Final readiness: ATT-11 is ready for code review, with documented acceptance
limitations; it is not ready to close. ATT-04, ATT-09, ATT-10, ATT-13 and ATT-16
remain locally implemented dependencies whose existing release/device/provenance
conditions still apply. Remote issues were not modified.

Seed verification was rerun in a fresh emulator database after clearing both demo
Firestore and Auth fixtures. Applying schema inspection directly to security-test
fixtures correctly reported their deliberately missing Auth accounts and malformed
relationships; these are not seed defects. Final isolated commands:

| Check | Executed command | Passed | Failed | Skipped | Result |
|---|---|---:|---:|---:|---|
| Synthetic seed | `bash scripts/emulators.sh seed --confirm` |1|0|0|pass|
| Schema/identity/references | `bash scripts/emulators.sh validate` |1|0|0|no missing fields, invalid references or canonical-ID findings|
| Attendance inventory | `bash scripts/emulators.sh inventory` |60 records|0|0|no findings, no proposed changes|

Evidence: `/tmp/att11-seed-final.log`. Both database resets were limited to the
isolated `demo-attendify` emulators. No live environment was contacted.

| Issue | Implementation | Testing | Acceptance criteria | Ready for review | Ready to close |
|---|---|---|---|---|---|
| ATT-11 | implemented locally | automated checks pass | device and documented limits pending |yes|no|
| ATT-04 | reused shared trusted account boundary | backend/rules/browser regressions pass | prior rollout constraints remain |yes locally|not certified here|
| ATT-09 | reused design system | navigation/component/browser regressions pass | prior rollout constraints remain |yes locally|not certified here|
| ATT-10 | reused transactional sessions | auth/dashboard/browser regressions pass | prior rollout constraints remain |yes locally|not certified here|
| ATT-13 | reused academic lifecycle | academic/browser/backend regressions pass | prior rollout constraints remain |yes locally|not certified here|
| ATT-16 | canonical UID/reservations preserved | schema/identity/inventory checks pass | historical provenance review remains |yes locally|no|
