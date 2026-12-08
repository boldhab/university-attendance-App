# Attendify connected foundation verification

On 8 December 2026, the connected pass ran on the authorized Samsung SM-M135FU running Android 14 (API 34) over USB. The demo application and its instrumentation harness installed and launched successfully. All three selected tests passed, including the two previously blocked tests. The Room test opened a synthetic v10 database through Room v11 on the phone. The connected account test exercised Firebase Auth, Firestore and the trusted Functions backend from the demo app.

## Environment and isolation

- Temurin 21.0.13.1, Gradle 8.13 and Kotlin 2.0.21. Gradle used the existing offline cache and built the demo with `attendifyEmulatorHost=127.0.0.1`.
- Firebase CLI 14.27.0 and Node 22.23.5 ran Auth, Firestore and Functions for `demo-attendify`. USB reverse mapped TCP 9099, 8080 and 5001 to the host loopback services.
- The regular package `com.attendance.attendanceapp` was present before testing. Its package path matched afterward. The only installations were `com.attendance.attendanceapp.emulator` and the instrumentation harness targeting that demo package. No package was uninstalled or cleared.
- The demo seed created 113 Firestore documents and 16 Auth accounts. The post-test validator passed, and the read-only inventory found zero issues across 60 synthetic attendance records.
- The connected role test read five generated synthetic credentials delivered over ADB stdin into private demo cache. The temporary device and host credential files were removed after the run. Test passwords stayed outside source and APKs.

## Actual results

| Check | Result |
|---|---|
| `./gradlew --offline --max-workers=2 -PattendifyEmulatorHost=127.0.0.1 :app:assembleEmulator :app:assembleEmulatorAndroidTest` | Exit 0. Both APKs built. |
| Demo and instrumentation APK installation | Both returned `Success`. The packaged test manifest identified the demo package as its target. |
| `adb shell am start -W` for the demo MainActivity | `Status: ok`. The resolved Activity belonged to the demo package. |
| `EnvironmentInstrumentedTest.isolatedApplicationUsesDemoFirebaseProject` | Passed. The Android application initialized the correct package and Firebase project. |
| `DatabaseMigrationTest.migrationPreservesDataAndValidatesWithRoom` | Passed. Room opened the v10 fixture as v11, removed the password column, preserved its user and historical attendance values and retained rows in all ten tables. Foreign-key and duplicate-pair violations were rejected, and schedule indexes were present. The test deleted only its own UUID-named fixture database. |
| `ConnectedFoundationTest.syntheticAccountsUseScopedDataAndTrustedApproval` | Passed. The actual Android Auth SDK and repositories exercised all five account cases and the trusted backend over USB. |
| `bash scripts/emulators.sh validate` and `bash scripts/emulators.sh inventory` | Both exited 0 after the device tests. |
| Git branch, HEAD, index and whitespace checks | `main`, HEAD `6e41f47`, empty index, clean whitespace check. |

**Connected instrumentation totals** — 3 passed, 0 failed, 0 skipped in the selected runs. The original two-test run reported `OK (2 tests)` in 0.861 seconds. The connected account run reported `OK (1 test)` in 13.424 seconds. The first command preflight stopped before installation because APK badging omits the instrumentation target. Reading the packaged manifest directly resolved the preflight. The device tests exposed no production-code defect requiring a patch.

## Account and authorization coverage

| Synthetic account | Verified behavior |
|---|---|
| Active administrator | Authenticated as admin, selected the admin destination, read the student list and approved the pending fixture through Functions. |
| Active teacher | Authenticated as teacher, selected the teacher destination, read courses and UID-assigned schedules, and was denied an unrestricted user list. |
| Active student | Authenticated as student, selected the student destination, read cohort courses and schedules and own attendance, and was denied another profile and the trusted approval operation. |
| Pending student | Authenticated with pending status, selected the approval destination, and was denied academic data and active backend context. Reauthenticated as active after trusted administrator approval. |
| Inactive student | The Android repository rejected sign-in and cleared its Auth session. A separate emulator Auth sign-in confirmed the inactive backend status and Firestore denied academic data. |

Account destinations were checked through production routing logic called by instrumentation. Application startup was exercised separately through the launcher. The connected test did not drive login screens through touch input. The public registration catalog, authenticated account context and approval were exercised from the phone. The earlier host stabilization pass covers the separate trusted registration transaction and additional negative cases.

## Final foundation status

| Issue | Status | Evidence and remaining scope |
|---|---|---|
| ATT-01 | VERIFIED | Repository structure and standards remain verified. |
| ATT-02 | VERIFIED | Physical demo startup, authentication, Firestore and Functions connectivity passed with synthetic data. Debug and release isolation was verified in the stabilization pass. |
| ATT-03 | VERIFIED | Prior build, lint and JVM checks stand. Connected instrumentation now ran on the device. Hosted CI remains separate. |
| ATT-16 | PARTIALLY VERIFIED | Synthetic attendance and identity checks passed on the device and in the inventory. Real historical aliases and identity provenance still require a separately authorized read-only review before production adoption. |
| ATT-17 | VERIFIED | The supported v10→v11 Room migration passed on Android. Earlier schemas and downgrades remain unsupported. The migration removes the password column from the upgraded database. Historical external backups and copies are outside its reach. |
| ATT-04 | PARTIALLY VERIFIED | Connected role bounds, privacy, pending/inactive handling and trusted approval passed. Deferred production operations, hosting and client compatibility still gate rollout. |

Remaining release work includes immutable session ownership and expiration, authoritative attendance recording, rotating QR, scoped reporting, secure teacher provisioning, administrative web operations, and identity-aware synchronization. These remain assigned to their existing backlog issues. No additional issue implementation began in this pass.

## Local changes and reproduction

Added `ConnectedFoundationTest.kt` to the demo instrumentation harness and updated the implementation reports and status document. Runtime Android code, backend code, rules and schemas were carried forward unchanged in this pass. For device setup, seed accounts and manual checks, see [connected verification commands](../../development/ENVIRONMENTS.md#connected-verification). The optional connected account test requires a fresh demo seed and the explicitly supplied `attendifyConnectedFixtures=true` instrumentation argument. Run it only with the synthetic fixture JSON in the demo private cache. The standard two device tests do not require credentials. With the demo APK and its test harness installed, these are the two invocations used. Select the authorized device in `ANDROID_SERIAL`.

```bash
adb -s "$ANDROID_SERIAL" shell am instrument -w -r \
  -e class com.attendance.attendanceapp.EnvironmentInstrumentedTest,com.attendance.attendanceapp.DatabaseMigrationTest \
  com.attendance.attendanceapp.emulator.test/androidx.test.runner.AndroidJUnitRunner

adb -s "$ANDROID_SERIAL" shell am instrument -w -r \
  -e attendifyConnectedFixtures true \
  -e class com.attendance.attendanceapp.ConnectedFoundationTest \
  com.attendance.attendanceapp.emulator.test/androidx.test.runner.AndroidJUnitRunner
```

The temporary USB mappings were removed and the prior routing was verified. The demo and test harness remain installed. The emulator processes started for this pass were stopped.

All repository changes remain local and unstaged. There were no commits, branch changes, pushes, issue edits, deployments or live Firebase operations.
