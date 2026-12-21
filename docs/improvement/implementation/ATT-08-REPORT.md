# ATT-08 attendance calculation, error handling and write reliability

> ATT-07 retains the explicit same-input retry and report policy. The retry can still recover a committed receipt after rotation. See the [ATT-07 report](ATT-07-REPORT.md) for the rotation regression results.

## Audit

The working tree on dev already included unstaged prerequisite work. ATT-04 supplied authorization, ATT-05 lifecycle and immutable ownership, ATT-06 atomic confirmation, ATT-10 administrator sessions, ATT-13 enrollment timestamps, and ATT-16 canonical identity. No prior changes were staged. [Original issue](https://github.com/boldhab/university-attendance-App/issues/8)

The student screen returned 100% for empty or failed queries and treated Permission implicitly as absence. Teacher and Android administrator reports used current cohorts and schedules, included unfinished sessions, and picked the newest duplicate record. Detailed exports guessed absence. Web counted raw records by recording time. Several report reads turned failures into empty lists. ATT-06 separated confirmation from Room, but Android discarded the validated receipt fields at its UI boundary.

## Traceability

| Original requirement | Previous status | Implementation and evidence |
| --- | --- | --- |
| Remove silent exception swallowing | Reports could appear empty on failure | Explicit unavailable state, dropped unused attendance listener and cache paths |
| Structured operation results | ATT-06 covered initial submission | Typed receipt, authorization, invalid request, connection failure, unknown confirmation and report states |
| Distinguish local persistence from server confirmation | ATT-06 established the boundary | Retained it through report refresh, with no local confirmation write |
| Prevent false success | Protected by ATT-06 | Receipt state only follows validated server confirmation |
| Meaningful errors | Partial | Explicit report, retry, incomplete-history, authorization and validation feedback |
| Handle Firestore write failures | Transactional in ATT-06 | Reuse atomic write rollback and receipt recovery |
| Handle network failures | Partial | Connection failure and uncertain confirmation have distinct states |
| Safe retry | Rescan supported | Explicit same-input retry, terminal rejection clears retry state |
| Preserve cancellation | Partial | Propagated through submission and report reads |
| Centralize calculation | Three incompatible implementations | Shared Functions and web policy, server results rendered by Android |
| Define statuses | Inconsistent | Present, Absent and Permission contract and fixtures |
| Correct permitted absence | Inconsistent | Exclude Permission from numerator and denominator |
| Handle unfinished sessions | Often included | Verify authoritative lifecycle and exclude active or cancelled sessions |
| Define zero sessions | Android sometimes gave 100% | Undefined percentage shown as N/A |
| Standardize reporting | Local cohort guesses and raw web counts | Same authoritative calculator and scope in every report |
| Test calculations and write failures | ATT-06 receipt and atomicity tests | Shared calculation fixtures and new role-scoped report integration tests |

## Policy and examples

`attendance-v1-provisional` is Present ÷ (Present + Absent). Sum eligible outcomes before rounding once to one decimal point. Permission remains a separately displayed eligible outcome. A zero denominator returns N/A. This policy preserves the earlier teacher formula and requires institutional approval.

| Outcome | Rate |
| --- | ---: |
| 2 Present, 1 Absent, 1 Permission | 66.7% |
| 1 Present and 1 Permission | 100.0% |
| Permission only | N/A |
| Active session with no record | N/A |
| Verified finalized opportunity with no record and complete recording coverage | 0.0% |
| Conflicting or unverified outcome with no other resolved scope | N/A |

Evaluate enrollment using creation inclusive and withdrawal exclusive at session start. Require matching course, department, period and section and verify the period window and referenced documents. Closed sessions require closing time, and the server deadline finalizes effectively expired sessions. Archived resources remain valid historical references. Missing records produce a derived absence only with verifiable lifecycle, enrollment and recording coverage. Legacy records with explicit authorized Firebase UIDs remain visible separately. Identical duplicates do not multiply outcomes. Unknown or conflicting records are unresolved and never become absences.

## Integrations and reliability

Functions and the administrator web dashboard share the TypeScript policy and report query layer. Android verifies the policy version and renders returned counts and percentages. The JSON corpus supplies identical fixture expectations. The dashboard filters date, course, department, section and period, and charts are grouped by UTC session start. Teacher scope uses immutable ownership. Expired or inactive caller accounts cannot access reports. Exports use server totals or separate stored history. Reports never mutate attendance.

Both successful submission outcomes preserve the ATT-06 receipt and independently refresh report and history. The submission controller limits duplicate scanner callbacks and permits explicit, same-input retry after temporary or uncertain results. Terminal rejection clears the pending credential. There is no Room attendance write on the confirmation path, so cache failures cannot undo the receipt. Existing Room history and schema remain intact. Current reports require connectivity. Bounded snapshots reject oversized requests explicitly.

## Changed files

**Functions and Firestore**

- `functions/src/index.ts`
- `functions/src/report-policy.ts`
- `functions/src/report-endpoint.ts`
- `functions/src/reports.ts`
- `firestore.indexes.json`

**Android**

- `Attendify/app/src/main/java/com/attendance/AttendanceApp/App.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/AttendifyBackend.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/AttendanceResponses.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/ReportResponse.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AttendanceRepositoryImpl.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/model/AttendanceReport.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/model/AttendanceSubmission.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/model/OtherModels.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/model/Session.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/repository/AttendanceRepository.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/ViewModelFactory.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/admin/AdminViewModel.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/admin/ReportsScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/common/AttendanceReportContent.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/common/ReportLoader.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/AttendanceHistory.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/QRScannerScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/StudentDashboard.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/student/StudentViewModel.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/AttendanceListScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/QRDisplayScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/ReportsScreen.kt`
- `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/TeacherViewModel.kt`

**Administrator web**

- `admin-web/next.config.ts`
- `admin-web/src/features/dashboard/dashboard.tsx`
- `admin-web/src/lib/admin/dashboard.ts`

**Tests and fixtures**

- `admin-web/tests/admin-emulator.spec.ts`
- `admin-web/tests/report-calculation.spec.ts`
- `functions/test/report-policy.test.cjs`
- `functions/test/reporting.emulator.test.cjs`
- `docs/architecture/attendance-calculation-fixtures.json`
- `Attendify/app/src/test/java/com/attendance/attendanceapp/AttendanceReportContractTest.kt`
- `Attendify/app/src/test/java/com/attendance/attendanceapp/AttendanceSubmissionTest.kt`
- `Attendify/app/src/androidTest/java/com/attendance/attendanceapp/ConnectedFoundationTest.kt`

**Documentation**

- `admin-web/README.md`
- `docs/architecture/BUSINESS_RULES.md`
- `docs/architecture/DATABASE.md`
- `docs/architecture/SECURITY.md`
- `docs/architecture/schema-v1.json`
- `docs/architecture/SYNC.md`
- `docs/improvement/implementation/ATT-06-REPORT.md`
- `docs/improvement/implementation/ATT-08-REPORT.md`
- `docs/improvement/implementation/ATT-10-REPORT.md`
- `functions/API_CONTRACTS.md`

## Verification

| Suite | Command | Result |
| --- | --- | --- |
| Functions lockfile and compile | `npm ci --ignore-scripts --no-audit` in an isolated copy, `npm --prefix functions run build` | Exact lockfile installed and compilation passed |
| Calculation, permissions and report failure | `node --test-isolation=none --test functions/test/policy.test.cjs functions/test/report-policy.test.cjs` | 33 passed, zero failed or skipped |
| Administrator compile and static checks | `npm run typecheck`, `npm run lint`, Prettier check and `npm run build -- --webpack` | Passed. The build used the temporary TypeScript compiler API setting and restored the configuration. The workspace tracing root is intentional for shared source. |
| Complete demo Firebase suite | `bash scripts/emulators.sh exec 'npm --prefix functions run test:emulator'` | 37 passed, zero failed or skipped in one retained run. The CLI used host Node 24 while the Functions runtime is declared as Node 22. Includes ATT-06 rollback, duplicate, capacity, lifecycle, recording authorization, inventory and rules, plus ATT-08 reporting. Retained at `Attendify/app/build/att08-firebase.log`. |
| Android JVM | `bash gradlew --offline :app:testDebugUnitTest :app:testEmulatorUnitTest` | 23 debug and 22 emulator unit tests passed. Includes the shared fixture response contract and receipt retry and cancellation tests. |
| Android APKs and lint | `bash gradlew --offline :app:assembleDebug :app:assembleEmulator :app:assembleRelease :app:assembleEmulatorAndroidTest :app:lintDebug` | All four APKs assembled. Lint passed with 51 warnings and 3 hints. Retained at `functions/lib/att08-gradle-retained.log`. |
| Demo seed and data checks | Fresh Auth/Firestore, then `bash scripts/emulators.sh seed --confirm`, `validate`, `inventory`, and repeat seed | 196 documents, 16 accounts, valid references. Repeat created zero rows and accounts. |
| Administrator browser tests | `npm --prefix admin-web test -- --workers=1 --timeout=120000 --reporter=list` on fresh Auth and Firestore emulators | 24 passed, no failures or skips. Includes the shared fixtures and the 66.7% dashboard slice. Retained at `Attendify/app/build/att08-browser.log`. |
| Server-only Firebase Admin boundary | `npm run test:boundaries` | Passed |
| Functions dependency audit | `npm audit --json` | 13 findings, eight moderate and five high. The high entries affect Firebase client, rules-testing and transitive gRPC packages. The production-only audit reported nine moderate entries and no high or critical entries. No breaking remediation applied. |
| Secret scan | Gitleaks source scan using the checksum-verified release | One generic match in the unchanged milestone description. The separate scan of the final ATT-08 file inventory found no leaks. |

## Calculation and reliability evidence

The 27 shared fixtures ran through the Functions calculator, administrator Playwright fixture test, and Android response-decoding test. The Firebase suite exercised equivalent student, teacher and administrator scope against the same synthetic Firestore opportunities and reported the same 50% rate. Incomplete historical history remained visible separately.

| Scenario | Observed outcome |
| --- | --- |
| Duplicate writes or lost response | The committed record was recoverable with its original ID. The counter did not increment again. |
| Connection failure and manual retry | The Android test stayed unconfirmed until explicit retry, with the same session and method. |
| Permanent rejection | The Android test performed no retry and remained rejected. |
| Cache independence | The Android confirmation path has no Room write. Report load failure remains a distinct unavailable state, and no cache-write failure was injected on the device. |
| Forced Firestore commit failure | The retained emulator suite verified rollback of both receipt and counter. |
| Coroutine cancellation | The Android test cancelled the suspended submission and restored Ready without confirmation. |
| Query failure and genuine empty result | The report reader test propagated the failure and returned N/A for the separate successful empty fixture. |

## Limitations and status

Institutional approval and authorized production compatibility review remain pending. ATT-07 credential rotation and ATT-25 privileged corrections stay separate. ATT-14 can build on the shared policy without treating provisional figures as official. ATT-07 can proceed as separate credential-rotation and secure projection work against the existing replay-safe receipt boundary.

| Issue | Local acceptance and review status | Closure |
| --- | --- | --- |
| ATT-08 | Automated checks passed and local code is ready for review | Pending connected Android, institutional policy and production approval |
| ATT-04 and ATT-16 | Scoped report and UID regressions passed locally | Production authorization and historical provenance require separate verification |
| ATT-05, ATT-06, ATT-10 and ATT-13 | Lifecycle, recording, administrator and enrollment integrations passed locally | No upstream issue state changes |

## Suggested manual commits

Use interactive staging for shared files after staging prerequisites. Group the commits into the policy and protected queries, Android report and receipt work, dashboard consistency, and fixtures and documentation. The working tree remains uncommitted.


Copy-paste commands for manual staging after the prerequisite changes are committed:

```bash
git add functions/src/report-policy.ts functions/src/reports.ts functions/src/report-endpoint.ts
git add -p functions/src/index.ts firestore.indexes.json
git commit -m "feat(attendance): centralize authorized reporting policy"
```

```bash
att08_android=Attendify/app/src/main/java/com/attendance/AttendanceApp
git add "$att08_android/data/remote/ReportResponse.kt" "$att08_android/domain/model/AttendanceReport.kt" "$att08_android/ui/screens/common/AttendanceReportContent.kt" "$att08_android/ui/screens/common/ReportLoader.kt"
git add -p "$att08_android/App.kt" "$att08_android/data/remote/AttendifyBackend.kt" "$att08_android/data/remote/AttendanceResponses.kt" "$att08_android/data/repository/AttendanceRepositoryImpl.kt" "$att08_android/domain/model/AttendanceSubmission.kt" "$att08_android/domain/model/OtherModels.kt" "$att08_android/domain/model/Session.kt" "$att08_android/domain/repository/AttendanceRepository.kt" "$att08_android/ui/ViewModelFactory.kt" "$att08_android/ui/screens/admin" "$att08_android/ui/screens/student" "$att08_android/ui/screens/teacher"
git commit -m "fix(android): show committed receipts and trusted attendance reports"
```

```bash
git add -p admin-web/next.config.ts admin-web/src/features/dashboard/dashboard.tsx admin-web/src/lib/admin/dashboard.ts
git commit -m "feat(admin-web): report verified attendance opportunities"
```

```bash
git add admin-web/tests/report-calculation.spec.ts functions/test/report-policy.test.cjs functions/test/reporting.emulator.test.cjs docs/architecture/attendance-calculation-fixtures.json Attendify/app/src/test/java/com/attendance/attendanceapp/AttendanceReportContractTest.kt
git add -p admin-web/tests/admin-emulator.spec.ts Attendify/app/src/test/java/com/attendance/attendanceapp/AttendanceSubmissionTest.kt Attendify/app/src/androidTest/java/com/attendance/attendanceapp/ConnectedFoundationTest.kt
git commit -m "test(attendance): cover calculation and receipt recovery"
```

```bash
git add docs/improvement/implementation/ATT-08-REPORT.md
git add -p admin-web/README.md docs/architecture/{BUSINESS_RULES.md,DATABASE.md,SECURITY.md,SYNC.md,schema-v1.json} docs/improvement/implementation/{ATT-06-REPORT.md,ATT-10-REPORT.md} functions/API_CONTRACTS.md
git commit -m "docs: describe provisional attendance policy and verification"
```
