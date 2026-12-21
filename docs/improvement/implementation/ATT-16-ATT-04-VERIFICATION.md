# ATT-16 and ATT-04 combined verification

This pass builds on the local foundation changes already present on `dev`. The [traceability matrix](ATT-16-ATT-04-TRACEABILITY.md) tracks all original issue tasks and criteria. The [ATT-16 report](ATT-16-REPORT.md) records schema and migration decisions. The [ATT-04 report](ATT-04-REPORT.md) records trusted operations and the feature dependencies. The [8 December connected report](CONNECTED_VERIFICATION_REPORT.md) supplies original Room migration and Android environment evidence.

## Verification

The synthetic seed created 113 documents and 16 Auth users in `demo-attendify`. The validator reported zero missing or invalid relationships. The read-only plan found zero issues among 60 seeded attendance documents. The separate mixed-history fixture tests eligible mappings, duplicate pairs and preserved source records. These results apply to local data.

| Check | Local result |
|---|---|
| `npm ci --prefix scripts` and `npm ci --prefix functions` | Both installed from their existing lockfiles. The npm audit summary reported eight moderate findings in scripts and 14 findings in Functions (nine moderate and five high). Review the pinned dependency tree before deployment. |
| `npm run --prefix functions build` | TypeScript compiled with Node 22 available in the local toolchain. |
| `node --test --experimental-test-isolation=none scripts/*.test.js` | 13 assertions passed in the final script suite. |
| `node --test --experimental-test-isolation=none functions/test/policy.test.cjs` | 5 policy tests passed, including the production guard and contract enum checks. |
| `bash scripts/emulators.sh exec "npm run --prefix functions test:emulator"` | 18 passed, zero failed or skipped. Includes real Auth tokens, stale account state, malformed requests, retry safety, the migration dry run and Firestore Rules. |
| `bash scripts/emulators.sh validate` and `bash scripts/emulators.sh inventory` | Both passed on a fresh seed. The report produced no eligible changes, manual reviews or findings. |
| Gradle Android assembly | Debug, demo, release and demo instrumentation APKs assembled. The final debug recheck also passed. |
| Gradle JVM tests | Debug 9 passed. Demo 8 passed. Zero failures or skips in either variant. |
| Gradle Android lint | Debug lint and release vital lint passed. The debug report had no errors, 55 warnings and 4 hints. |
| Updated connected Android account suite | APK assembled. The USB phone disconnected before installation. Both local AVDs exited with startup segmentation faults, including a software-only retry. The updated test did not execute. |
| Room migration | The 8 December device run verified v10→v11. The supported migration and schema did not change in this pass. |
| Gitleaks and Git | The CI-pinned scanner covered 102 commits and the files touched in this pass, with zero leaks in both scans. `git diff --check` passed. |

The Android run used Java 21 with `--offline --max-workers=1 --console=plain -Pkotlin.compiler.execution.strategy=in-process -PattendifyEmulatorHost=127.0.0.1` and the tasks `:app:assembleDebug :app:assembleEmulator :app:assembleRelease :app:assembleEmulatorAndroidTest :app:lintDebug :app:testDebugUnitTest :app:testEmulatorUnitTest`. Debug assembly, lint and JVM tests were rerun after the final student-history edit. The connected harness now covers pending registration, account routing and logout, UID-scoped schedule and attendance reads, notification receipts, approval and deactivation. The [existing instrumented runbook](../../development/ENVIRONMENTS.md#connected-verification) supplies the target and command when a test device is available.

## Scope and rollout

ATT-16 has a local candidate for identity storage and a dry-run tool. Historical interpretation, migration execution, and production index availability require separate approval and evidence. Room schema v11 and its existing ATT-17 migration were retained. Future writers and parent-aware sync remain prerequisites for additional integrity constraints.

ATT-04 has a local candidate for trusted registration and account transitions, with scoped data access. Teacher provisioning, role management, trusted academic writes, session lifecycle, secure attendance, corrections and privileged notification workflows require their owning backlog issues. The production runtime and deployment path require independent review. Affected Android release workflows need compatibility and staging verification before production use.

All Firebase access was limited to the demo target. No billing, deployment, live data changes, upstream changes, commits or pull requests occurred. Keep both issues open. Local code can be reviewed through a manually prepared feature branch and pull request.

## Files changed in this pass

The following paths include edits to pre-existing uncommitted foundation files. Review their complete diffs before staging a manual commit.

### Android

- `Attendify/app/src/androidTest/java/com/attendance/attendanceapp/ConnectedFoundationTest.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/mapper/Mappers.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/AttendifyBackend.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/dto/DataTransferObjects.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AcademicRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AttendanceRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/NotificationRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/UserRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/repository/AttendanceRepository.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/repository/NotificationRepository.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/repository/UserRepository.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/admin/AdminViewModel.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/admin/ManageUsersScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/common/NotificationScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/common/NotificationViewModel.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/StudentViewModel.kt`
- `Attendify/app/src/test/java/com/attendance/attendanceapp/AttendanceSchemaTest.kt`

### Firestore and trusted backend

- `firestore.emulator.rules`
- `firestore.rules`
- `functions/API_CONTRACTS.md`
- `functions/src/index.ts`
- `functions/test/backend.emulator.test.cjs`
- `functions/test/inventory.emulator.test.cjs`
- `functions/test/policy.test.cjs`
- `functions/test/rules.emulator.test.cjs`

### Identity inventory and fixtures

- `docs/architecture/schema-v1.json`
- `scripts/firebase-admin.js`
- `scripts/inspect-db.js`
- `scripts/inventory-attendance.js`
- `scripts/legacy-identity-plan.js`
- `scripts/legacy-identity-plan.test.js`
- `scripts/schema.js`
- `scripts/seed-db.js`

### Architecture and reports

- `docs/architecture/DATABASE.md`
- `docs/architecture/SECURITY.md`
- `docs/development/ENVIRONMENTS.md`
- `docs/improvement/implementation/ATT-04-REPORT.md`
- `docs/improvement/implementation/ATT-16-REPORT.md`
- `docs/improvement/implementation/ATT-16-ATT-04-TRACEABILITY.md`
- `docs/improvement/implementation/ATT-16-ATT-04-VERIFICATION.md`
