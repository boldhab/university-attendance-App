# ATT-14 — Centralized scheduling and attendance reporting

12 December 2026, Africa/Addis_Ababa. Branch: `feat/att-14-scheduling-reporting`.
Existing unstaged work is preserved. No commits, pushes, PRs, issue updates,
production operations, deployment, billing changes or destructive migrations.

## 1. Executive summary

Added protected scheduling, serialized conflict prevention, administrator reports
using ATT-08, and transactional corrections of existing canonical attendance.
Android refreshes schedules and distinguishes failed verification from empty data.
Verification results and closure limitations are recorded below as checks finish.

## 2. Traceability

| # | Original requirement | Implementation |
|---|---|---|
|1|Schedule creation|strict protected server operation|
|2|Schedule listing|bounded25-row table|
|3|Schedule editing|revision and transactional validation|
|4|Cancellation/archiving|explicit status; no deletion|
|5|Teacher assignment|active canonical account and teaching relationship|
|6|Course assignment|course/department validation|
|7|Groups/sections|cohort and compatible course section|
|8|Days/times|weekday and HH:mm configuration|
|9|Time ranges|start<end; no overnight ranges|
|10|Teacher conflicts|serialized overlapping-window check|
|11|Group conflicts|conservative cohort/section and enrollment checks|
|12|Schedule search/filter|exact teacher/course/period/status/day filters|
|13|Student reports|target student opportunities|
|14|Teacher reports|session owner filter|
|15|Course reports|course filter|
|16|Department reports|department filter|
|17|Semester reports|semester→period resolution|
|18|Date filtering|institution-local inclusive dates|
|19|Report pagination|session date+UID cursor bound to filters/timezone|
|20|Trends|daily sums from ATT-08 session totals|
|21|Manual corrections|admin, reason, audit and atomic Present counter|
|22|Android synchronization|periodic authoritative refresh and error state|
|23|Historical preservation|original ownership, scope and timestamps retained|

## 3. Scheduling architecture

ATT-10 adminTransaction rechecks mutable administrator session/role/status.
A global calendar lock and sorted weekday locks serialize concurrent creates,
edits and lifecycle changes. Validation covers canonical active teacher/course/
department, active academic period, compatible section and active ATT-13 teaching
assignment. Revisions reject stale edits. Weekly local-wall-clock ranges are
half-open; adjacency is permitted and overnight ranges must be split.

Timezone is snapshotted from institution settings (default Africa/Addis_Ababa).
Active versioned schedules must be reconciled before timezone changes. Period
windows must intersect before a time overlap conflicts. Same-teacher overlaps
conflict. Cohort groups conflict conservatively across course-scoped sections;
explicit enrollment intersections provide additional protection. Legacy competing
schedules with incomplete provenance require reconciliation.

Limits:500 active calendar schedules,500 weekday candidates,500 active teaching
assignments and500 queried enrollments. Oversized scopes fail explicitly. Period
window intersection is conservative rather than enumerating individual weekdays.
Cancellation/archive preserves documents and historical sessions. Version1 session
starts must fit the weekday/timezone window and entire requested duration. Existing
ATT-05 academic/period/ownership checks remain enforced. Legacy unversioned timing
behavior remains pending explicit reconciliation.

## 4. Reporting architecture

Reports call the shared ATT-08 service; no percentage formula was added. Internal
sessionIds/studentUid overrides require admin actors. Existing student/teacher
endpoint payloads and access scopes remain unchanged. Date bounds and trends use
institution timezone, including DST day lengths. Range limit366 days; semester
resolution limit30 periods, otherwise select a period.

Pages order by session date then UID,25 sessions plus lookahead. Cursor fingerprints
bind filters and timezone. **Totals and trends describe the displayed session
page**, not an unbounded aggregate. Continue through all pages. Student filtering
can yield no opportunities on a session page with a continuation cursor. ATT-08
record/people/combination limits fail explicitly; incomplete historical eligibility
remains labeled and the policy remains attendance-v1-provisional.

## 5. Corrections

Existing recordingVersion1 deterministic records only. Active admin, changed
status, expected current status, UUID request and reason5–500 characters required.
Canonical UID aliases, session scope, timestamp, capacity and Present counter are
validated. Up to5001 records are read; scopes beyond5000 fail closed.

Status, counter delta and private append-only audit commit together. Audit retains
previous/new status, reason, actor, server time, original timestamp and previous
correction linkage/revision. Record identity/ownership and original timestamp remain.
Same-payload retries reuse the committed audit; changed payloads conflict. Concurrent
expected-status edits serialize. Inferred absent records and unverified legacy
corrections remain broader ATT-25 work. ATT-06 receipt replay cannot overwrite a
corrected non-Present record; it requires reconciliation instead.

## 6. Android

Emulator schedule flows refresh every5 seconds while collected, hide cancelled/
archived entries and apply ATT-13 relationship visibility. Course-specific reads
use these flows. Teacher/student schedule views expose verification errors and
automatic retry. Server checks reject stale/cancelled starts. Production-flavor
sync and connected-device behavior are not certified. Mobile administration remains.

## 7. Exact changed paths

- `admin-web/src/lib/admin/schedules.ts`
- `admin-web/src/lib/admin/reporting.ts`
- `admin-web/src/lib/admin/report-time.ts`
- `admin-web/src/lib/admin/corrections.ts`
- `admin-web/src/features/operations/management.tsx`
- `admin-web/src/app/(dashboard)/[section]/page.tsx`
- `admin-web/src/app/api/admin/[operation]/route.ts`
- `functions/src/reports.ts`
- `functions/src/sessions.ts`
- `functions/src/schedule-policy.ts`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AcademicRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/dto/DataTransferObjects.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/repository/AcademicRepository.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/TeacherViewModel.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/StudentViewModel.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/TeacherSchedulesScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/StudentCourseSchedulesScreen.kt`
- `firestore.rules`
- `firestore.emulator.rules`
- `firestore.indexes.json`
- `docs/architecture/schema-v1.json`
- `scripts/seed-db.js`
- `admin-web/tests/operations-emulator.spec.ts`
- `functions/test/schedule-policy.test.cjs`
- `functions/test/rules.emulator.test.cjs`
- `admin-web/README.md`
- `functions/API_CONTRACTS.md`
- `docs/improvement/implementation/ATT-14-REPORT.md`

## 8. Verification

Initial type errors in array result guards were resolved. React purity lint caught
render-time Date.now; defaults were moved into the server service. Initial production
build and Android build/lint passed. An execution environment reset stopped later
jobs and cleared temporary logs; final checks are restarted with retained logs under
`Attendify/app/build/att14-verification`. Do not treat interrupted checks as passes.

## 9. Limitations

Connected Android and production verification pending. Page totals are not whole-
institution aggregates. Conflict rules are conservative; bounded scopes require
narrowing/reconciliation. Legacy provenance and institutional attendance-policy
approval remain pending. Corrections target existing canonical records only.

## 10. Suggested manual commits

Shared/untracked paths contain earlier work: inspect before selective staging.
Do not execute these suggestions automatically.

```bash
git add admin-web/src/lib/admin/schedules.ts functions/src/schedule-policy.ts
git add -p functions/src/sessions.ts firestore.indexes.json scripts/seed-db.js
git commit -m 'feat(schedules): add trusted scheduling and serialized conflicts'
git add admin-web/src/lib/admin/reporting.ts admin-web/src/lib/admin/report-time.ts admin-web/src/lib/admin/corrections.ts admin-web/src/features/operations/management.tsx
git add -p functions/src/reports.ts 'admin-web/src/app/(dashboard)/[section]/page.tsx' 'admin-web/src/app/api/admin/[operation]/route.ts' firestore.rules firestore.emulator.rules docs/architecture/schema-v1.json
git commit -m 'feat(reports): add canonical reporting and audited corrections'
git add -p Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AcademicRepositoryImpl.kt Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/dto/DataTransferObjects.kt Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/repository/AcademicRepository.kt Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/TeacherViewModel.kt Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/StudentViewModel.kt Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/TeacherSchedulesScreen.kt Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/StudentCourseSchedulesScreen.kt
git commit -m 'fix(android): refresh schedules and surface verification errors'
git add admin-web/tests/operations-emulator.spec.ts functions/test/schedule-policy.test.cjs
git add -p functions/test/rules.emulator.test.cjs
git commit -m 'test(operations): verify schedules reports and correction integrity'
git add docs/improvement/implementation/ATT-14-REPORT.md
git add -p admin-web/README.md functions/API_CONTRACTS.md
git commit -m 'docs: record ATT-14 architecture and verification'
```

## 11. Acceptance and ATT-15 readiness

Final acceptance follows retained results below. Administrator web now implements
student lifecycle, teacher provisioning, academic assignments, scheduling and bounded
reports/corrections. ATT-15 remains gated on connected parity, accepted scope limits,
production authorization/hosting/index rollout review and a verified administrator
transition plan. No mobile administration was removed and ATT-15 was not started.

## Retained verification commands

Logs are retained under `Attendify/app/build/att14-verification` and are ignored
build artifacts. Commands executed with full local test-worker access:

```bash
npm --prefix functions run build
node --test functions/test/policy.test.cjs functions/test/report-policy.test.cjs functions/test/schedule-policy.test.cjs scripts/schema.test.js scripts/legacy-identity-plan.test.js
npm --prefix admin-web run build
npm --prefix admin-web run typecheck
npm --prefix admin-web run lint
npm --prefix admin-web run test:boundaries
npm --prefix web-projector test
```

The demo emulator script executes:

```bash
npm --prefix functions run test:emulator
# Clear only demo Firestore emulator fixtures before browser assertions.
npm --prefix admin-web test
(cd admin-web && node node_modules/@playwright/test/cli.js test -c projector.playwright.config.ts)
# Clear only demo Firestore/Auth fixtures before seed validation.
bash scripts/emulators.sh seed --confirm
bash scripts/emulators.sh validate
bash scripts/emulators.sh inventory
```

It is launched by `bash scripts/emulators.sh exec` with CI, demo-only environment
variables and a temporary Firebase CLI14.9.0. Browser checks use the completed
production build and system Chrome. Offline CLI restoration succeeded after the
execution reset. Project dependency versions were not changed. The gitleaks8.24.3
binary was verified against published SHA256 checksums and scans are redacted.

Android, executed from `Attendify`:

```bash
bash gradlew --offline --max-workers=2 --console=plain -Pkotlin.compiler.execution.strategy=in-process :app:testDebugUnitTest :app:testEmulatorUnitTest :app:assembleDebug :app:assembleEmulator :app:assembleRelease :app:assembleEmulatorAndroidTest :app:lintDebug --continue
```

Additional checks: `git diff --check`, `adb devices -l`, three dependency audits
(`npm --prefix functions audit --json`, administrator and projector equivalents),
and gitleaks scans of `functions/src`, `admin-web/src`, `Attendify/app/src`.
The toolchain uses host Node24; deployed Functions Node22 behavior is not certified.

| Suite | Passed | Failed | Skipped | Retained evidence |
|---|---:|---:|---:|---|
|Backend/rules emulator|45|0|0|emulators.log|
|Administrator browser|28|0|0|emulators.log|
|Policy/schema/identity/recurring-window Node|45|0|0|unit.log|
|Server-only import boundary|1|0|0|boundary.log|
|Projector Node|3|0|0|projector-node.log|
|Functions compile|pass|0|0|functions-build.log|
|Production web build|pass|0|0|web-build.log|
|Source secret scans|3 scans clean|0|0|secrets-functions/admin/android.log|

The browser scenario verifies valid/edit/stale schedules, invalid ranges and
relationships, teacher/group conflicts, concurrent conflicting requests, adjacency,
cancel/archive and retained historical ownership. It verifies all five reporting
scopes, exact ATT-08 percentage/counts, empty/malformed queries,27-session cursor
coverage, daily totals and timezone/DST boundaries. Correction checks assert one
concurrent success/one409, required reason, previous/new status and actor/time audit,
original timestamp, atomic counter, corrected reports and same-payload retry with
one audit. Inactive admin and unauthenticated operations are denied. Existing
student/teacher management and historical/incomplete ATT-08 regression suites pass.

Dependency audits: Functions8 moderate and5 high; administrator0 and projector0.
No new dependencies were added. `adb devices -l` returned no attached device.
Final Android/lint/projector/seed results follow after their retained jobs finish.

## Final emulator and database results

The retained emulator script exited0. Backend/rules45 passed, administrator
browser28 passed, projector browser5 passed; no failures or skips. Fresh seed,
schema/identity/reference inspection and attendance inventory passed. Inventory
checked60 records with no findings, unresolved review items or proposed changes.
The emulator printed a shutdown warning after the successful script; it did not
change the test/validation result. Synthetic Auth action codes are redacted from
retained logs. No live Firebase data was contacted.

Final typecheck and lint passed after the retry test was made deterministic.
All backend/rules and browser results are retained in `emulators.log`; individual
Node results, builds, scans and audits are retained alongside it. The final Android
log is `Attendify/app/build/att14-gradle-final.log`.

### Android interruption recovery

The first final Android rerun failed `:app:kspEmulatorKotlin` with
`StreamCorruptedException: unexpected EOF in middle of data block`, after the
execution reset interrupted generated caches. This failed attempt is retained in
`Attendify/app/build/att14-gradle-final.log`; it is not counted as a successful build.
The generated emulator KSP cache was preserved as
`Attendify/app/build/att14-ksp-emulator-interrupted`. Recovery repeats the same
Android command with `-Pksp.incremental=false`, logged to
`Attendify/app/build/att14-gradle-recovery.log`. Source files were not removed or
changed for this recovery. Final recovery result is recorded below.

Final integrity review aligned schedule creation with ATT-13's canonical assignment
identity/version checks and section cohort matching. An unverified assignment is
explicitly tested as409 before a valid schedule is created. The web build and
affected browser checks are repeated for this final change. No backend formula or
Android behavior changed during that review.

### Android recovery result

The recovery build succeeded:175 actionable tasks,17 executed,158 up-to-date.
All requested debug/emulator/release/instrumentation APK builds and lintDebug
completed. JUnit results: debug27 passed, emulator26 passed,0 failures/errors/skips.
Evidence: `Attendify/app/build/att14-gradle-recovery.log` and JUnit XML under
`Attendify/app/build/test-results`. Connected verification remains pending because
no device is attached. Generated-cache recovery was required after interruption;
this is documented rather than silently treating the failed attempt as successful.

The final web production build and lint also passed with canonical assignment
validation enabled. The complete administrator browser suite is repeated against
that build; evidence is `att14-verification/browser-final.log`.

| Acceptance criterion | Local implementation / verification |
|---|---|
|Administrators create/manage schedules|implemented; automated integration verifies create/edit/cancel/archive|
|Invalid/conflicting schedules rejected|time/relationship/teacher/group/concurrent/adjacent checks pass; final canonical-assignment test included|
|Schedule changes appear on mobile|refresh/filter/error states compile and JVM regressions pass; connected verification pending|
|Reports use authoritative data|transactional reads and canonical ATT-08 service; tested counts|
|Filtering/pagination work|student/teacher/course/department/semester/date/period scopes and27-session cursor coverage verified|
|Corrections require authorization|unauthenticated/inactive-admin denials and transactional audit/counter checks verified|
|Reports follow shared policy|same ATT-08 service; provisional label and expected counts/percentage verified|

Official closure remains blocked on connected Android acceptance and acceptance of
the documented scope/operational limits. Production rollout, indexes/rules and
Functions Node22 runtime are not certified. ATT-15 should remain a separate reviewed
transition task; mobile administration has not been removed.
