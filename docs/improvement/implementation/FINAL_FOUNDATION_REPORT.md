# Attendify foundation implementation report

For the current device results and issue status, see the [connected verification report](CONNECTED_VERIFICATION_REPORT.md).

The six changes are available locally on `main` for review. The app builds with its existing debug Firebase setup and as a separate demo application. The new trusted backend, synthetic fixtures and stricter Firestore rules run against Firebase emulators only. Room v11 removes the plaintext password column and upgrades the evidenced v10 schema without replacing the database.

## Issue status

| Issue | Implementation | Verification | Remaining |
|---|---|---|---|
| [ATT-01](ATT-01-REPORT.md) | Structure, architecture, requirements, standards and templates | Documentation, forms and debug build verified | Future web application belongs to ATT-09 |
| [ATT-02](ATT-02-REPORT.md) | Demo environment, credential protections, target validation and scanning | Loopback Firebase services, fixtures, guards and APK build verified | Android device connectivity and staging |
| [ATT-03](ATT-03-REPORT.md) | Baseline checks, smoke tests and CI | Debug build, lint and JVM tests passed | Hosted CI and connected instrumentation |
| [ATT-16](ATT-16-REPORT.md) | Canonical identifiers, legacy reporting, validators, query indexes and schema docs | Mapper, alias, seed and SQL checks passed | Reviewed legacy cloud cleanup and remaining cross-client integrity constraints |
| [ATT-17](ATT-17-REPORT.md) | Room migration, exports and credential storage removal | SQL executed on a synthetic copy of v10 | Connected Room instrumentation and historical versions without exact schemas |
| [ATT-04](ATT-04-REPORT.md) | Trusted endpoints, scoped candidate policy, tests and endpoint contracts | Backend compilation, policy tests and demo integration verified | Existing Android paths and future trusted operations must be brought into compliance before adoption |

## Implementation decisions

- The repo keeps the Android Gradle project, existing admin module and static projector. The administrator web directory contains the delivery boundary and milestone reference. The documentation specifies current and target data flows.
- The Firebase CLI uses `demo-attendify` and loopback ports. Android's `emulator` build type has a separate application ID and synthetic Firebase client. Cloud inspection remains an explicit, read-only script operation. Fixture writes require the demo project and confirmation.
- Firebase UID owns identity and permissions. University student and optional teacher identifiers are academic references. Reports resolve legacy attendance aliases with known owners and deduplicate by session. Unresolved or conflicting cloud records require review before backfill.
- The candidate policy lives in `firestore.emulator.rules`, referenced by `firebase.json`. The earlier untracked `firestore.rules` file is preserved. Supported privileged demo writes use the trusted backend. Unsupported attendance and academic mutations are rejected before the demo app changes its cache.
- Functions was selected to share the Firebase emulator and Auth verification model. Hosting is unresolved under Spark. Functions production deployment requires Blaze. A separately operated HTTPS service would also require service credentials, budget and operational ownership. [Firebase documentation](https://firebase.google.com/docs/functions/get-started)

## Database

| Area | Version 10 | Version 11 |
|---|---|---|
| Room users | ID, name, email, role, status and obsolete password field | Same legitimate fields and primary key. Password field and matching DAO query removed. |
| Sections | Local course relationship with cascading delete | Restrictive relationship and course upserts to preserve sections |
| Queries | Existing attendance pair uniqueness and local indexes | Adds schedule course/teacher and session QR indexes. Preserves attendance uniqueness. |
| Attendance history | UID and legacy university references can coexist | Raw history preserved. Known aliases resolved for presentation and validation. |
| Firestore | Nine cloud collections, logical relationships | Documented keys, local QR query index, transactionally reserved academic IDs for new demo registration |

The exported v10 schema matches the compiler's pre-change identity hash. Unknown pre-v10 and downgrade cases fail without destructive fallback. No claim is made about the erasure of copies of historical SQLite pages held in old backups, WAL snapshots or filesystem snapshots. The [database model](../../architecture/DATABASE.md) and [migration report](ATT-17-REPORT.md) describe compatibility and recovery.

## Security

The backend verifies Auth tokens and revocation, rejects disabled identities and authorizes from Firestore profile role and status. Public registration fixes the role to student and status to pending, derives identity from Auth, and atomically creates linked profiles. The approval transaction validates the administrator and target. Direct rules prevent privilege changes and protect private profiles, records and notifications. The [permission matrix and compatibility review](../../architecture/SECURITY.md) covers release blockers and the [API contracts](../../../functions/API_CONTRACTS.md) cover deferred operations.

## Verification

| Check | Result |
|---|---|
| JDK 21 / Gradle 8.13 and SDK 36 | Verified. Baseline wrapper required an authorized offline retry outside the sandbox's read-only cache and network namespace. |
| Initial Android debug build | Succeeded from the local cache. Initial lint could not resolve Android test dependencies. |
| Android debug and demo assembly | Passed |
| Android debug lint | Passed with 0 errors, 65 warnings and 4 hints after correcting existing navigation, camera opt-in and manifest lint errors. |
| Android JVM tests | 5 passed, 0 failed, 0 skipped |
| Android instrumentation | Instrumentation APK assembled. Two device tests were not run. ADB listed no devices and the installed emulator reports missing `/dev/kvm`. |
| Room v10 SQL migration | Synthetic SQLite smoke passed. User ID, state, attendance rows and course section remained. Password column removed. Tested unique pair enforcement and restricted section parent deletion. Compared all 10 migrated table definitions, indexes and foreign keys to the compiler-generated v11 schema. |
| Script isolation and schema tests | 6 passed, 0 failed, 0 skipped |
| Synthetic Firebase seed and validation | 108 documents and 13 Auth accounts created on demo emulators. No missing required fields, unresolved references or duplicate attendance pairs. |
| Backend compilation and policy | TypeScript compiled. Four policy tests passed. |
| Firestore and Functions integration | 13 passed, 0 failed, 0 skipped. Included seven rules tests and six HTTP end-to-end tests. |
| Local documentation | Local links and Markdown fences checked. Issue templates and CI workflow parsed as YAML. |
| Git | No staged changes. Original branch and HEAD preserved. Whitespace check passed. |

In total, 28 automated tests passed across Android JVM, Node scripts, backend policy and emulator integration. Two Android device tests were not run. The SQLite smoke and schema comparisons were standalone verification commands.

The integrated suites ran JDK 21 and host Node 24.18.0. The configured Functions and CI runtime is Node 22. Firebase CLI 14.27.0 ran Auth, Firestore and Functions for the demo project. Permission-denied messages came from expected negative tests.

## Credential scan

Gitleaks 8.24.3 reported no findings in Git history with narrow public Firebase client key field exceptions. Scanning a copy of tracked and non-ignored working files also reported a generic signature in the existing untracked `scripts/github/milestones.json` description field. Review the descriptor locally before staging it. Only filename and rule metadata were inspected from redacted scan output. The ignored local environment and generated-credential file were preserved.

## Remaining blockers and next backlog work

- Establish device-backed migration and interaction evidence under ATT-28. Resolve historical upgrade support only when exact schemas and sanitized fixtures are available.
- ATT-05 through ATT-08 add trusted session ownership and lifecycle, attendance transactions, QR renewal and scoped reporting. User role changes and teacher provisioning depend on ATT-11 and ATT-12. Academic mutations and enrollment depend on ATT-13/14.
- ATT-18/19 and ATT-27 must address identity-partitioned caching, permission-aware synchronization, fallback data and offline behavior. Verify Android end-to-end paths before rules adoption.
- Add production hosting only after Spark and billing constraints, IAM, trusted deployment and the compatibility checklist are reviewed.

## Git summary

The initial branch was `main` at `6e41f47` with a clean index, pre-existing client configuration bytes and wrapper mode changes, plus untracked audit, IDE, rules and script artifacts. The existing client config, wrapper and old rules matched the initial byte digests. Relevant pre-existing scripts were updated in place. The two scaffold test files were replaced with actual environment and schema checks. The file inventory below includes new untracked deliverables and tracked changes. No staging, commits, pushes, GitHub writes, Firebase deployments, live data operations or billing changes occurred.

## Reproduction commands

From `Attendify/`, run `./gradlew --version`, then `./gradlew :app:assembleDebug :app:assembleEmulator :app:lintDebug :app:testDebugUnitTest`. With an authorized device and downloaded test dependencies, build and run `./gradlew :app:assembleEmulatorAndroidTest :app:connectedEmulatorAndroidTest`.

From the repository root, run `npm ci --prefix scripts`, `npm ci --prefix functions`, `npm run --prefix functions build`, and `npm test --prefix functions`. With the pinned Firebase CLI available, run `CI=true bash scripts/emulators.sh exec 'node --test scripts/*.test.js && bash scripts/emulators.sh seed --confirm && bash scripts/emulators.sh validate && npm run --prefix functions test:emulator'`. Run `gitleaks git --config .gitleaks.toml --redact --no-banner --log-opts=--all .` for redacted history scanning.

## File inventory

Git tracked-file diff including the two pre-existing modifications reports 34 files changed, 433 insertions(+), 331 deletions(-). It excludes untracked files.

### New untracked files

- `.env.example`
- `.firebaserc`
- `.github/ISSUE_TEMPLATE/bug_report.yml`
- `.github/ISSUE_TEMPLATE/feature_request.yml`
- `.github/pull_request_template.md`
- `.github/workflows/quality.yml`
- `.gitleaks.toml`
- `Attendify/app/schemas/com.attendance.attendanceapp.data.local.db.AppDatabase/10.json`
- `Attendify/app/schemas/com.attendance.attendanceapp.data.local.db.AppDatabase/11.json`
- `Attendify/app/src/androidTest/java/com/attendance/attendanceapp/DatabaseMigrationTest.kt`
- `Attendify/app/src/androidTest/java/com/attendance/attendanceapp/EnvironmentInstrumentedTest.kt`
- `Attendify/app/src/emulator/AndroidManifest.xml`
- `Attendify/app/src/emulator/google-services.json`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/db/DatabaseMigrations.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/AttendifyBackend.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/model/AttendanceIdentity.kt`
- `Attendify/app/src/test/java/com/attendance/attendanceapp/AttendanceSchemaTest.kt`
- `Attendify/app/src/testDebug/java/com/attendance/attendanceapp/EnvironmentTest.kt`
- `CONTRIBUTING.md`
- `admin-web/README.md`
- `docs/architecture/ARCHITECTURE.md`
- `docs/architecture/BUSINESS_RULES.md`
- `docs/architecture/DATABASE.md`
- `docs/architecture/SECURITY.md`
- `docs/architecture/SYNC.md`
- `docs/development/DEVELOPMENT_GUIDE.md`
- `docs/development/ENVIRONMENTS.md`
- `docs/improvement/implementation/ATT-01-REPORT.md`
- `docs/improvement/implementation/ATT-02-REPORT.md`
- `docs/improvement/implementation/ATT-03-REPORT.md`
- `docs/improvement/implementation/ATT-04-REPORT.md`
- `docs/improvement/implementation/ATT-16-REPORT.md`
- `docs/improvement/implementation/ATT-17-REPORT.md`
- `docs/improvement/implementation/FINAL_FOUNDATION_REPORT.md`
- `docs/improvement/implementation/IMPLEMENTATION_PLAN.md`
- `docs/improvement/implementation/IMPLEMENTATION_STATUS.md`
- `docs/requirements/FUNCTIONAL_REQUIREMENTS.md`
- `docs/requirements/NON_FUNCTIONAL_REQUIREMENTS.md`
- `firebase.json`
- `firestore.emulator.rules`
- `firestore.indexes.json`
- `functions/.env.example`
- `functions/API_CONTRACTS.md`
- `functions/README.md`
- `functions/package-lock.json`
- `functions/package.json`
- `functions/src/index.ts`
- `functions/src/policy.ts`
- `functions/test/backend.emulator.test.cjs`
- `functions/test/emulator-context.cjs`
- `functions/test/policy.test.cjs`
- `functions/test/rules.emulator.test.cjs`
- `functions/tsconfig.json`
- `scripts/emulators.sh`
- `scripts/firebase-target.js`
- `scripts/firebase-target.test.js`
- `scripts/schema.js`
- `scripts/schema.test.js`

### Tracked modifications and replaced scaffold tests

- `.gitignore`
- `Attendify/app/build.gradle.kts`
- `Attendify/app/src/androidTest/java/com/example/attendanceapp/ExampleInstrumentedTest.kt`
- `Attendify/app/src/main/AndroidManifest.xml`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/App.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/dao/CourseDao.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/dao/UserDao.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/db/AppDatabase.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/entity/ScheduleEntity.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/entity/SectionEntity.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/entity/SessionEntity.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/local/entity/UserEntity.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/mapper/Mappers.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AcademicRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AttendanceRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/NotificationRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/UserRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/model/OtherModels.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/repository/UserRepository.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/navigation/NavGraph.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/admin/AdminViewModel.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/admin/CreateTeacherScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/admin/ReportsScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/auth/AuthViewModel.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/auth/RegisterScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/QRScannerScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/StudentViewModel.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/ReportsScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/TeacherViewModel.kt`
- `Attendify/app/src/test/java/com/example/attendanceapp/ExampleUnitTest.kt`
- `Attendify/gradle/libs.versions.toml`
- `README.md`

### Pre-existing untracked files edited for this task

- `scripts/.env.example`
- `scripts/firebase-admin.js`
- `scripts/inspect-db.js`
- `scripts/package.json`
- `scripts/seed-db.js`

## Connected follow-up

The connected pass closed the Android device and real Room verification blockers recorded in this historical implementation report. ATT-02 and ATT-17 now meet their supported local verification criteria. See the [connected verification report](CONNECTED_VERIFICATION_REPORT.md).

## Firebase Emulator Verification (14 December 2026)

- **Command**: `firebase emulators:exec --only auth,firestore,functions --project demo-attendify "npm --prefix functions run test:emulator"`
- **Test files included**:
  - `functions/test/attendance.emulator.test.cjs`
  - `functions/test/backend.emulator.test.cjs`
  - `functions/test/inventory.emulator.test.cjs`
  - `functions/test/reporting.emulator.test.cjs`
  - `functions/test/rules.emulator.test.cjs`
- **Result**: 45/45 passed, 0 failed, 0 skipped, 0 cancelled (~87.3s, exit code 0; Auth, Firestore, Functions, Eventarc, Cloud Tasks, and Emulator Hub shut down cleanly).
- **Verified coverage**: Auth token verification, active role/status guards, registration/deactivation, session lifecycle (ATT-05), attendance recording & rotating QR credentials (ATT-06/ATT-07), reporting & inventory (ATT-08), and Firestore security rules.
- **Known limitations**: Does not cover Android instrumentation tests or Admin Web Playwright emulator specs.
- **Java compatibility warning**: `firebase-tools@16` will drop support for Java < 25; host already has `openjdk version "25.0.5"`.

