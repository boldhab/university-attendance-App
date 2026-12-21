# ATT-06 secure attendance recording

> ATT-07 supersedes the credential issuance and matching contract described in this historical report. Session start and state now omit the credential. An active student can recover a committed receipt after rotation using its original input. Verify current security and compatibility results in the [ATT-07 report](ATT-07-REPORT.md).

## A. Executive summary

ATT-06 adds authenticated student attendance with a deterministic receipt, exact-once creation per student/session, transactional capacity, and credential isolation. The Android demo uses this path for both camera and manual entry. It confirms attendance from the server receipt and updates history through the existing UID-scoped server listener. [Original issue](https://github.com/boldhab/university-attendance-App/issues/6)

## B. Audit and traceability

The repository was on `dev` with an empty staging area and substantial earlier working-tree changes. The audit used the backlog, issue, versioned contracts, ATT-04/05/13/16 reports, Functions, rules, inventory and seed scripts, Room v11, Android scanner and attendance repository, teacher display, administrator dashboard, and projector. The student ViewModel built random IDs with device timestamps and queried by QR text, but both repository calls were blocked by ATT-04. The teacher correction stub was also blocked and remains governed by ATT-25. ATT-05 persisted six-digit QR values in session documents and teacher Android put them in projector URLs. The teacher form already defined zero capacity as unlimited. No authoritative count or student-write transaction existed. The fallback Room reads supported historical display and had no role in authorizing ATT-06.

| Original requirement | Previous status | Implementation | Verification evidence | Final status |
| --- | --- | --- | --- | --- |
| Authenticated student identity | Partial, verified bearer wrapper | UID comes from Auth, account role from Firestore | Real emulator Auth tokens and impersonation cases | Verified |
| Account approval | Partial, ATT-04 approval existed | Pending account rejected by recording transaction | Pending synthetic student is denied | Verified |
| Active account status | Partial, ATT-04 checked other endpoints | Transaction rereads active status | Inactive and concurrent-deactivation cases | Verified |
| Student enrollment | Partial, ATT-13 helper existed | Existing helper and live academic parents checked | Missing, withdrawn, other-period and section cases | Verified |
| Session existence | Partial, ATT-05 checked lifecycle | Require matching authoritative document | Missing and invalid ID cases | Verified |
| Session activity | Partial, ATT-05 guard existed | Apply guard on all new writes | Closed, invalid state and closure race | Verified |
| Session expiration | Partial, ATT-05 guard existed | Firestore read time plus final trusted time check | Stored-active elapsed and stored-expired cases | Verified |
| Attendance credential validation | Missing trusted student validation | Versioned session-bound credential and constant-time comparison | Invalid and unrelated credential cases | Verified |
| Standard attendance identity | Partial, ATT-16 aliases existed | Canonical UID and compatibility alias, trusted record fields | Receipt and Firestore row checks | Verified |
| Deterministic record IDs | Missing | SHA-256 of the ordered JSON tuple | Expected digest and stored document ID | Verified |
| Atomic duplicate prevention | Missing | Transactional deterministic create and prior receipt read | Sequential and concurrent duplicate cases | Verified |
| Atomic capacity | Missing | Counter and record counts validated with the same transaction | Two students race for one remaining seat | Verified |
| Concurrent submissions | Missing | Firestore serializes the common session and writes | Duplicate, capacity, state-change races, forced commit failure | Verified |
| Safe retry and idempotency | Missing | Authorized historical receipt recovery | Lost response, full capacity and closure retries | Verified |
| Prevent direct attendance writes | Already enforced by rules | Preserved trusted-only policy | All requested actor categories denied | Verified |
| Separate private QR credentials | Missing, old metadata and URLs carried values | Private collection, teacher presentation in memory | Raw metadata has no credential field | Verified |
| Student cannot retrieve private credentials | Partial, older session reads were denied | No direct client reads, scoped trusted teacher display | Owner, unrelated teacher and student cases | Verified |
| Historical compatibility | Partial, ATT-16 inventory | Keep historical reads, fail closed for unverifiable sessions | Legacy row unchanged with duplicate and counter checks | Verified in emulator |
| Validate eligibility before write | Partial, ATT-13 helper existed | Same transaction checks lifecycle, credential, academic scope and capacity | Rejection and state change cases preserve count | Verified |
| Structured rejection responses | Missing for recording | Typed result/errors with Android mapping | Rejection codes and JVM state tests | Verified |

## C–F. Architecture, transactions, security and Android

```text
Student QR or full manual code
  → verified Firebase Auth and strict request
  → Firestore transaction
      → account, session, private credential, authoritative prior receipt
      → open session, enrollment and referenced academic entities
      → total count, versioned count and remaining capacity
      → deterministic create and counter increment
  → committed receipt
  → Android confirmation and UID-scoped server history
```

The request and response are documented in [API_CONTRACTS.md](../../../functions/API_CONTRACTS.md). A new receipt has `recordingVersion: 1` and `Present`, with Firestore document ID equal to the SHA-256 digest of the UTF-8 JSON array `[sessionId, studentUid]`. `studentId` remains the historical UID compatibility alias. The academic student number stays in the canonical student profile. The method is presentation metadata.

New submissions require an unexpired session at the Firestore attempt read and at the final trusted time check just before staging writes. A successful Firestore commit determines the outcome. Firestore retries rerun the checks, and no external side effects run in the callback. Firestore does not offer a commit-time predicate for wall-clock expiry. The documented cutoff is the final trusted transaction validation, and receipt timestamps record that point. Closure, withdrawal and deactivation write documents read by the attendance transaction, which serializes their ordering.

Capacity zero was already labeled unlimited. For finite capacity the stored count must match both the total and versioned record counts. Legacy rows and malformed counters fail closed. Old sessions can be read through the existing authorized history paths. They cannot take new submissions, and ATT-16 ambiguity findings are retained for manual review. A committed, valid own receipt with the same code may be recovered by an active student after close, expiry, withdrawal or full capacity. This path makes no writes.

The credential is an opaque 192-bit random value stored in a private server-only document. Presentation is restricted to the active immutable teacher owner through the trusted start/state endpoint. The teacher app holds an ephemeral display model. The static projector no longer reads or renders URL codes. A forwarded code can still be used by an eligible student, so rotating codes and physical-proximity checks remain separate issues.

Android uses a single in-flight submission state for both entry methods. Malformed input never reaches the server. The controller preserves coroutine cancellation and distinguishes new confirmation, existing receipt, rejection, network failure and unavailable confirmation. It does not create a Room receipt. The existing UID-scoped Firestore history listener refreshes the committed record and maps its course ID even when the session is private. This removes the failure-prone cache write from the confirmation path without a Room schema change.

## G. Changed paths

Backend and rules

- `functions/src/attendance.ts`
- `functions/src/attendance-credentials.ts`
- `functions/src/index.ts`
- `functions/src/sessions.ts`
- `firestore.rules`
- `firestore.emulator.rules`
- `firestore.indexes.json`
- `web-projector/index.html`

Android

- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/dao/SessionDao.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/mapper/Mappers.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/AttendanceResponses.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/AttendifyBackend.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/dto/DataTransferObjects.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AttendanceRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/model/Attendance.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/model/AttendanceSubmission.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/model/Session.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/repository/AttendanceRepository.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/QRScannerScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/StudentViewModel.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/QRDisplayScreen.kt`

Database, tests and documentation

- `scripts/seed-db.js`
- `scripts/schema.js`
- `scripts/inspect-db.js`
- `scripts/inventory-attendance.js`
- `functions/test/attendance.emulator.test.cjs`
- `functions/test/rules.emulator.test.cjs`
- `Attendify/app/src/test/java/com/attendance/attendanceapp/AttendanceSubmissionTest.kt`
- `Attendify/app/src/androidTest/java/com/attendance/attendanceapp/ConnectedFoundationTest.kt`
- `docs/architecture/DATABASE.md`
- `docs/architecture/SECURITY.md`
- `docs/architecture/BUSINESS_RULES.md`
- `docs/architecture/schema-v1.json`
- `docs/development/ENVIRONMENTS.md`
- `docs/improvement/implementation/ATT-04-REPORT.md`
- `docs/improvement/implementation/ATT-06-REPORT.md`
- `docs/improvement/implementation/ATT-16-REPORT.md`
- `functions/API_CONTRACTS.md`

## H. Verification

| Suite | Command | Passed | Failed | Skipped | Result |
| --- | --- | ---: | ---: | ---: | --- |
| Backend compile | `npm --prefix functions run build` | — | 0 | — | Passed |
| Backend policy | `npm --prefix functions test` | 1 | 0 | 0 | Passed |
| Full Firebase backend, concurrency, inventory and rules | `bash scripts/emulators.sh exec 'npm --prefix functions run test:emulator'` | 35 | 0 | 0 | Passed in a single complete run. Local log in ignored `functions/lib/att06-emulator-test.log`. Emulator CLI used the installed Node 24 host runtime. |
| Schema, target and identity suites | `node --test scripts/schema.test.js scripts/firebase-target.test.js scripts/legacy-identity-plan.test.js` | 3 | 0 | 0 | Passed |
| Lockfile install | `npm ci --prefer-offline --ignore-scripts` in an isolated copy of the Functions package and lockfile | — | 0 | — | Installed 282 packages. |
| Android debug unit tests | `bash gradlew --offline :app:testDebugUnitTest` | 20 | 0 | 0 | Passed |
| Android emulator unit tests | `bash gradlew --offline :app:testEmulatorUnitTest` | 19 | 0 | 0 | Passed |
| Android debug, emulator, unsigned release and instrumentation APKs | `bash gradlew --offline :app:assembleDebug :app:assembleEmulator :app:assembleRelease :app:assembleEmulatorAndroidTest` | — | 0 | — | Built |
| Android lint | `bash gradlew --offline :app:lintDebug` | — | 0 | — | Passed with 55 warnings and 4 hints. Retained Gradle output in `functions/lib/att06-android-verification.log`. |
| Administrator web type check and lint | `npm --prefix admin-web run typecheck` and `npm --prefix admin-web run lint` | — | 0 | — | Passed |
| Administrator web production build | `npm --prefix admin-web run build -- --webpack` | — | 0 | — | Passed with a temporary TypeScript compiler API setting, then restored the original configuration. |
| Administrator web regression suite | `npm --prefix admin-web test -- --workers=1 --timeout=90000 --reporter=list` inside fresh Auth and Firestore emulators | 23 | 0 | 0 | Passed. Retained output in `functions/lib/att06-web-test.log`. |
| Demo seed and validation | Demo emulator `scripts/emulators.sh seed --confirm`, `validate`, `inventory`, then repeat seed | — | 0 | — | 196 Firestore documents and 16 Auth accounts created. Repeat created zero of each. Schema links and counter checks passed. |
| Secret scan and working tree checks | `gitleaks dir --redact`, `git diff --check`, comparison of both rules files | — | — | — | Gitleaks found one generic match in the unchanged milestone description. It reported no ATT-06 source matches. The diff check passed and both rules files match. |

The first Android compile found that the state refactor had removed the adjacent history model. The model was restored before the successful JVM tests and APK builds.

## I. Concurrency evidence

| Scenario | Requests | Records created | Counter change | Actual result |
| --- | ---: | ---: | ---: | --- |
| Same student, one session | 6 simultaneous | 1 | +1 | One recorded and five existing receipts |
| Two students, one remaining seat | 2 simultaneous | 1 | +1 | One recorded, one capacity rejection, final count 2 |
| Response discarded and retried | 2 | 1 | +1 | Retry returned the existing receipt, including after close |
| Submission racing close, withdrawal or deactivation | 2 operations per scenario | 0 or 1 | Matches records | Committed order determined whether the submission was accepted |
| Forced Firestore commit rejection | 1 failed attempt, then 1 retry | 0 on failure, 1 on retry | 0 on failure, +1 on retry | No partial row or counter update |

## J. Remaining limitations

No Android device was attached. The updated connected harness compiles, and a connected camera scan and device history refresh remain unverified. The Room schema is unchanged, so ATT-06 adds no migration. Production compatibility and deployment require separate review of legacy schedule scope, ambiguous attendance identities, and the package and rules changes. All Firebase work stayed in demo emulators. ATT-07 owns rotated credentials and secure projection. ATT-24 owns proximity. ATT-25 owns privileged corrections.

The full npm audit identified five high-severity entries in the test dependency tree, involving the Firebase client SDK, rules testing and transitive gRPC, and nine moderate entries. The production-only resolution reported nine moderate entries and no high or critical entries. Automated remediation proposes major Firebase or rules-testing updates. Dependency versions were preserved for separate review.

## K. Suggested manual commits

Use `git add -p` for existing shared files so earlier work can be staged separately. Files that are still untracked from earlier issues need their prerequisite commits first. New ATT-06 paths can be added directly. Suggested commits are listed below.

```bash
git add functions/src/attendance.ts functions/src/attendance-credentials.ts
git add -p functions/src/index.ts functions/src/sessions.ts firestore.rules firestore.emulator.rules firestore.indexes.json web-projector/index.html
git commit -m "feat(attendance): record attendance and isolate credentials"
```

```bash
att06_android=Attendify/app/src/main/java/com/attendance/AttendanceApp
git add "$att06_android/data/remote/AttendanceResponses.kt" "$att06_android/domain/model/AttendanceSubmission.kt"
git add -p "$att06_android/data/local/dao/SessionDao.kt" "$att06_android/data/mapper/Mappers.kt" "$att06_android/data/remote/AttendifyBackend.kt" "$att06_android/data/remote/dto/DataTransferObjects.kt" "$att06_android/data/repository/AttendanceRepositoryImpl.kt" "$att06_android/domain/model/Attendance.kt" "$att06_android/domain/model/Session.kt" "$att06_android/domain/repository/AttendanceRepository.kt" "$att06_android/ui/screens/student/QRScannerScreen.kt" "$att06_android/ui/screens/student/StudentViewModel.kt" "$att06_android/ui/screens/teacher/QRDisplayScreen.kt"
git commit -m "feat(android): confirm attendance from the trusted service"
```

```bash
git add functions/test/attendance.emulator.test.cjs Attendify/app/src/test/java/com/attendance/attendanceapp/AttendanceSubmissionTest.kt
git add -p functions/test/rules.emulator.test.cjs Attendify/app/src/androidTest/java/com/attendance/attendanceapp/ConnectedFoundationTest.kt scripts/seed-db.js scripts/schema.js scripts/inspect-db.js scripts/inventory-attendance.js
git commit -m "test(attendance): verify concurrency authorization and recovery"
```

```bash
git add docs/improvement/implementation/ATT-06-REPORT.md
git add -p docs/architecture/{DATABASE.md,SECURITY.md,BUSINESS_RULES.md,schema-v1.json} docs/development/ENVIRONMENTS.md docs/improvement/implementation/{ATT-04-REPORT.md,ATT-16-REPORT.md} functions/API_CONTRACTS.md
git commit -m "docs: describe ATT-06 contracts and verification"
```

## L. Issue status

| Issue | Implementation | Testing and acceptance | Ready for review | Ready to close |
| --- | --- | --- | --- | --- |
| ATT-06 | Implemented locally | Full emulator and administrator suites passed. Android JVM tests, lint and all four APK assemblies passed. Connected test pending. | Yes, local changes | No |
| ATT-04 | Trusted account and rules guards reused | Role, approval and active-state regressions passed in the full emulator suite | ATT-06 integration | No closure decision |
| ATT-05 | Existing lifecycle and owner guards reused | Session lifecycle and concurrent close coverage passed | ATT-06 integration | No closure decision |
| ATT-13 | Existing explicit enrollment model reused | Active, missing, withdrawn, period and section cases passed | ATT-06 integration | No closure decision |
| ATT-16 | Canonical UID and history tooling reused | Inventory and compatibility cases passed on synthetic data | ATT-06 integration | No closure decision |

Official closure requires manual commits, an appropriate feature branch, PR review, and resolution of any required verification blockers.

## M. Next task

ATT-08 can use the authoritative receipt, counter and scoped history for reporting and reliability work. ATT-07 remains the separate work item for rotating credentials and authorized projection.

ATT-08 preserves the deterministic write and receipt recovery contract. Android now retains the receipt, offers explicit reconciliation for uncertain results, and refreshes reports independently. See [ATT-08](ATT-08-REPORT.md).
