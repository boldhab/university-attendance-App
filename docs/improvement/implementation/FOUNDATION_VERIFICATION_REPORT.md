# Attendify foundation verification and stabilization

For the current device results and issue status, see the [connected verification report](CONNECTED_VERIFICATION_REPORT.md).

The stabilization pass reviewed the six local foundation changes against their reports and actual source, with Firebase calls restricted to the demo emulators. It corrected account-status routing, demo data exposure through cached fallbacks, missing administrator and status fixtures, attendance identity ambiguity, and an Android SQLite migration API mismatch. Production rollout remains blocked by connected verification, legacy data provenance and the deferred trusted attendance operations.

## Review findings and changes

| Finding | Stabilization |
|---|---|
| Password login routed on role alone and splash could route inactive administrators into the admin graph. | Unified role/status routing. Startup and login fetch the authoritative UID profile from the server. Inactive sign-ins exit with an error. Pending users go to approval. |
| Several demo listeners returned Room rows when Firestore denied a broad or scoped query. A global notification model captured the initial UID. | Demo attendance, user lists and notifications use server-authorized snapshots without Room fallback. Student and teacher profile reads, session reads and teacher academic lists use server data. The demo notification UI exposes mark-read and hides unsupported delete actions. Notifications react to Auth account changes. |
| Demo seed provided teachers and active students but no administrator or pending/inactive student. | Added all three fixtures. The emulator launcher provides a read-only inventory and retains demo-only targeting. |
| A UID and another student's academic ID can be identical. Legacy alias mapping and the old inventory did not distinguish this case. | Reports suppress ambiguous references where profiles establish a collision. The inventory distinguishes missing, unknown, ambiguous and duplicate references and leaves source documents untouched. |
| The Room migration passed a row-returning pragma to Android's write-only SQL method. | The migration now executes and verifies `secure_delete` with a cursor inside the upgrade transaction. The instrumentation test also asserts the opened version. [Android SQLiteDatabase reference](https://developer.android.com/reference/android/database/sqlite/SQLiteDatabase#execSQL(java.lang.String)) |
| Missing and pending accounts could bypass the projected department catalog by reading the raw collection. | Direct department reads require an active account. Registration keeps its projected ID/name catalog. |
| CI built debug and demo only, and the new end-to-end inventory requires the scripts dependency lockfile. | Added release assembly and demo JVM tasks. The emulator job installs both locked dependency trees. Hosted CI execution remains pending. |

## Rules compatibility and remaining data concerns

| Android route | Observed source and emulator policy |
|---|---|
| Startup, sign-in and registration | Own UID document get is supported. Pending sessions are directed to approval. Demo registration uses the public department projection and authenticated registration. Host tests verify server boundaries. Android interaction still needs device verification. |
| Admin list and approval | Role-filtered user lists, academic lists and attendance as admin are supported. Approval uses the trusted transaction. General profile edits and teacher provisioning remain limited by the candidate policy. |
| Teacher schedules and academic reads | UID-filtered schedules and department-filtered courses are supported. A single assigned schedule's sessions and a single owned session's records use rule-compatible filters. Existing report and dashboard-wide queries cannot return all sessions, records, student profiles or student account rows for teachers. |
| Student academic data and history | Cohort queries constrain department, year and semester. History is UID-scoped in demo. Legacy university-ID lookups require verified provenance before cloud cleanup. Broad session queries remain denied, so student history cannot depend on unrestricted session metadata. |
| Notifications and profile writes | Recipient filters and mark-read are supported. Active users can update their name. Direct publication, deletion, role/status changes and unauthorized foreign records remain denied. |
| Legacy DAO aliases | Room keeps primary academic IDs for student/teacher records and separate indexed UIDs. Attendance uniqueness still applies to the raw stored session/reference pair. Mixed aliases are deduplicated only in supported presentation paths. Some local by-ID academic queries and main-client cache behaviors still require separate synchronization work. |
| Schedule ownership and historical attendance | Current read policy bases teacher access on the associated schedule assignment. Reassigning a schedule changes that relationship. Immutable session ownership and production history projections remain release requirements. |

The [security matrix](../../architecture/SECURITY.md) and [operation contracts](../../../functions/API_CONTRACTS.md) identify supported and deferred operations. Release still requires ATT-05 session ownership and expiration, ATT-06 authoritative attendance transactions, ATT-07 rotating QR, ATT-08 scoped history and write reliability, ATT-11/12 management and secure teacher provisioning, ATT-13/14 academic mutations, ATT-09 through ATT-15 administrator web, and ATT-18/19 identity-aware synchronization. Complete connected verification and legacy reference review before beginning production rollout. Follow with ATT-05 and ATT-06 as the next implementation phase.

## Isolated device and migration verification

ADB found no device. The installed AVDs were listed, and the emulator acceleration diagnostic reported missing `/dev/kvm`. Instrumentation is compiled separately. Both device tests remain pending. See [connected verification commands and account checks](../../development/ENVIRONMENTS.md#connected-verification).

Replayed the migration SQL against the exported v10 schema in disposable SQLite databases. All ten tables retained their rows and matched the v11 table, index and link definitions. The user password column disappeared, the section parent relationship became restrictive, the duplicate attendance pair failed, and an orphan-section fixture rolled back. The historical compiler identity hash for v10 matches its export. Real Room migration and app startup checks remain pending on Android. Earlier versions lack verified schemas and downgrades have no destructive fallback.

## Verification results

Commands ran from the repository root unless specified. Host backend verification used Node 22.23.5 and Firebase CLI 14.27.0. Android used JDK 21 and Gradle 8.13.

| Command or check | Exit and result |
|---|---|
| `adb devices -l` with local ADB socket access | 0. Empty device list. The restricted sandbox invocation could not bind the ADB socket. |
| `emulator -list-avds` and `emulator -accel-check` | 0 for listing, 8 for acceleration. Pixel_8 and Small_Phone were listed. `/dev/kvm` was unavailable. |
| `./gradlew --offline :app:tasks --all` from `Attendify/` | 0. Discovered release, demo, Android JVM and connected test tasks. |
| `npm ci --prefix scripts`, `npm ci --prefix functions`, `npm run --prefix functions build` | 0 for installs and compile. Public package tooling emitted transitive deprecation and npm install-script warnings. |
| Node 22 `node --test --experimental-test-isolation=none scripts/*.test.js functions/test/policy.test.cjs` | 0. Eight script tests and four backend policy tests passed. |
| `CI=true bash scripts/emulators.sh exec 'set -e; bash scripts/emulators.sh seed --confirm; bash scripts/emulators.sh validate; bash scripts/emulators.sh inventory; npm run --prefix functions test:emulator'` | 0 on final run. 16 passed, 0 failed, 0 skipped. 113 documents, 16 Auth accounts and 60 attendance records in the seed. The seed validator and clean inventory succeeded. |
| `python /tmp/attendify-review-room.py` | 0. Independent SQLite schema and rollback checks described above. |
| Gitleaks history and non-ignored working-file snapshot | History 0. Working scan 1 for the same generic match in the pre-existing untracked milestone description. No new match appeared. |
| `git diff --check`, template/workflow YAML checks and local Markdown link checks | 0. |
| `./gradlew --offline :app:assembleDebug :app:assembleEmulator :app:assembleRelease :app:assembleEmulatorAndroidTest :app:lintDebug :app:lintRelease :app:testDebugUnitTest :app:testEmulatorUnitTest --continue` from `Attendify/` | 1. Debug, demo and instrumentation APKs assembled. Both JVM tasks and both lint tasks passed. The only final task failure was incremental release packaging. |
| `./gradlew --offline --max-workers=1 :app:assembleRelease --stacktrace` from `Attendify/` | 0. The single-worker retry assembled the unsigned release APK. |
| `./gradlew --offline --max-workers=1 -PattendifyEmulatorHost=127.0.0.1 :app:generateEmulatorBuildConfig`, then the same task without the override | Both exited 0. Checked the generated USB host and restored the default AVD host. Neither check substituted for device networking. |
| Android lint | Debug 0 errors, 65 warnings, 4 hints. Release 0 errors, 50 warnings, 4 hints. |
| Android JVM tests | Debug 7 passed, emulator 6 passed. Zero failures and zero skips. |
| Generated Android configuration and APK manifests | 0. Debug and release have no emulator host or cleartext override. The demo package has `10.0.2.2`, the demo project ID and the cleartext override. |
| Connected Android and Room instrumentation | 2 tests unexecuted. No devices were available. |

The final automated suites recorded 41 passes across the two Android variants, scripts, policy and emulator integration. Two connected tests remain unexecuted.

An initial Node invocation used the Node 24 spelling for test isolation and exited 9 on Node 22. The corrected command reports individual tests. The first emulator integration run exited 1 because the inventory test launched directly inside the CLI process environment. The final test uses the demo launcher, which normalizes emulator variables. A superseded Android build reported a Kotlin compile failure in the identity-collision check and was stopped after release assembly. The final source explicitly selects the student list receiver.

## Credential and Git verification

The index remained empty, the branch remained `main`, and HEAD remained `6e41f47`. The existing Firebase client JSON, wrapper bytes, original rules and GitHub milestone file match their stabilization baseline. Existing tracked signing/credential filenames were checked. Local environment, generated test password and signing paths match the ignore rules. The working-directory scan examined non-ignored files with redaction and reported one existing generic signature in `scripts/github/milestones.json` at line 12. Review that descriptor locally before staging it.

All work remains local and uncommitted. There were no GitHub issue or repository writes, staging operations, commits, pushes, Firebase deployments, billing changes or live Firebase calls. Firebase emulator data was disposable. No Android app or device data was cleared or uninstalled.

## Stabilization file inventory

The [initial foundation inventory](FINAL_FOUNDATION_REPORT.md#file-inventory) covers the earlier uncommitted work. The lists below contain the incremental changes in this verification pass.

### New files

- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/DemoFirestoreReads.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/navigation/AccountDestination.kt`
- `Attendify/app/src/test/java/com/attendance/attendanceapp/AccountDestinationTest.kt`
- `docs/improvement/implementation/FOUNDATION_VERIFICATION_REPORT.md`
- `functions/test/inventory.emulator.test.cjs`
- `scripts/inventory-attendance.js`

### Modified files

- `.github/workflows/quality.yml`
- `Attendify/app/src/androidTest/java/com/attendance/attendanceapp/DatabaseMigrationTest.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/db/DatabaseMigrations.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AcademicRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AttendanceRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/NotificationRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/UserRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/model/AttendanceIdentity.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/repository/UserRepository.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/navigation/NavGraph.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/auth/LoginScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/common/NotificationScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/common/NotificationViewModel.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/StudentViewModel.kt`
- `Attendify/app/src/test/java/com/attendance/attendanceapp/AttendanceSchemaTest.kt`
- `docs/architecture/SECURITY.md`
- `docs/development/ENVIRONMENTS.md`
- `docs/improvement/implementation/ATT-01-REPORT.md`
- `docs/improvement/implementation/ATT-02-REPORT.md`
- `docs/improvement/implementation/ATT-03-REPORT.md`
- `docs/improvement/implementation/ATT-04-REPORT.md`
- `docs/improvement/implementation/ATT-16-REPORT.md`
- `docs/improvement/implementation/ATT-17-REPORT.md`
- `docs/improvement/implementation/IMPLEMENTATION_STATUS.md`
- `firestore.emulator.rules`
- `functions/test/backend.emulator.test.cjs`
- `functions/test/rules.emulator.test.cjs`
- `scripts/emulators.sh`
- `scripts/schema.js`
- `scripts/schema.test.js`
- `scripts/seed-db.js`

No prior file was removed during stabilization. The final tracked diff also includes the earlier implementation.

37 files changed, 633 insertions(+), 402 deletions(-).

## Connected follow-up

The device blocker documented during stabilization has been resolved. The subsequent physical run passed the two pending tests and an additional connected role and backend test. This document retains the prior host-side results. See the [connected verification report](CONNECTED_VERIFICATION_REPORT.md).
