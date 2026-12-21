# ATT-07 implementation report

## Audit and disposition

ATT-07 was implemented locally on the existing `dev` working tree. The audit matched 19 implementation tasks against [GitHub issue #7](https://github.com/boldhab/university-attendance-App/issues/7) and the request. Earlier implementation work was unstaged. ATT-04 supplies role and account validation. ATT-05 supplies immutable ownership, the lifecycle transaction and authoritative session deadlines. ATT-13 supplies teaching assignment and student enrollment. ATT-06 supplies trusted attendance, deterministic identity, receipt recovery and capacity. ATT-08 supplies explicit uncertain-request retry and the provisional reporting policy. ATT-16 supplies legacy UID reconciliation. The project audit and earlier implementation reports describe the historical baseline.

Before ATT-07, the original classroom implementation accepted the QR value and end time through URL parameters and rendered a third-party script without a pinned local build or CSP. ATT-06 had disabled that rendering path. The owner’s start and state responses still returned a static private token valid for the session, with no independent credential countdown or rotation. The teacher could read a monotonic session timer, while the disabled projector had no authorized reconnect or recovery path. The audit also found stale projector references in the architecture docs. Current direct Firestore client rules already separated trusted attendance writes from client reads.

## Requirement traceability

| Original task | Implementation and verification |
| --- | --- |
| Replace static QR attendance codes | Android and projector consume `ATTENDIFY2`. The emulator rejected legacy input for a new write. |
| Implement server-generated rotating QR tokens | Functions generate 192 random bits per generation. Tested packet shape, timing and independent tokens. |
| Implement secure token validation | The attendance transaction verifies session, current generation, opaque token and scope. Tested forged, cross-session and unsupported values. |
| Implement token expiration | Exclusive 45-second deadline capped by session end. Tested credential expiry and session bounds. |
| Implement QR refresh functionality | The Android teacher requests conditional refresh for the displayed generation. Tested replay and simultaneous requests. |
| Implement automatic QR rotation | Authorized reads rotate an elapsed generation on demand. Tested concurrent first reads after expiry and the browser’s next refresh. |
| Secure manual attendance code entry | The full QR payload uses the same parser and transaction for manual entry. Tested original-input manual retry. |
| Prevent unauthorized retrieval | Active immutable owner or paired one-session projector, followed by private collection default denial. Tested actor and rules matrices. |
| Modernize the web projector | Scoped pairing, classroom presentation, connection states, separate clocks and full screen. Tested in Chromium. |
| Improve classroom QR readability | High-contrast canvas, four-module quiet zone and responsive sizing. Verified white margin and black finder pixels at laptop and phone widths. Physical distance remains pending. |
| Synchronize projector countdown with authoritative session state | Three absolute backend deadlines mapped to monotonic browser time. Tested initialization, rotation, reload and wall-clock changes. |
| Handle expired projection sessions | Stops presentation and requires re-pairing on authorization expiry. Tested server and browser terminal behavior. |
| Avoid unnecessary credential exposure through URLs | No credential-bearing navigation, query stripping, POST exchange and scoped HttpOnly cookie. Verified browser URL and storage. |
| Review and correct countdown initialization | The request start anchors deadlines and deducts transit time. Local timers do not restart when the code rotates. Tested delayed data and browser lifecycle. |
| Implement CSP | HTTP header allows local scripts, styles and connections with frame denial. Chromium rendered the QR under the policy. |
| Implement appropriate HTTP security headers | CSP, no-store, nosniff, no-referrer, permissions policy and frame protection verified on actual loopback responses. HSTS configured for static HTTPS hosting. |
| Secure third-party JavaScript dependencies | One MIT-licensed QR package pinned at 2.0.4 and built locally from the verified npm lock. npm audit found zero entries in this package tree. |
| Implement SRI where applicable | The app has no cross-origin subresource. npm verifies the same-origin QR module’s source package integrity at install and CSP restricts scripts to the local origin. |
| Test projector network failures | Chromium verified offline clearing, reconnect, failed refresh, expiry and visibility lifecycle. |

## Credential issuance and transaction ordering

A session has one active `attendance_credentials/{sessionId}` document at most. It contains the credential format version, generation, raw opaque token, issuance and expiration. Creation of a session does not create a code. The first authorized read issues generation 1. A version 2 credential is usable only before the earlier of 45 seconds after issuance or the immutable session deadline. The server checks time independent of the client. The displays request a heartbeat after up to five seconds and no later than the credential deadline. An authorized read at or after the exclusive deadline issues the next generation. There is zero overlap. A display may briefly show a refresh state at the boundary while Functions issue the next generation. There is no scheduled rotation or new cloud service.

The owner may request refresh using the generation they see. The transaction only rotates early when the expected value still matches. Automatic reads, independent displays and network replay converge on one Firestore generation as long as requests are in the same window. The older generation stops authorizing new attendance when replaced. Session-close and attendance transactions share a read of the same session, and the attendance transaction reads the current credential before writes. A request serialized before rotation or closure may commit if it still meets both deadlines. A request ordered after either change is rejected. Firestore retries rerun authorization, and the transaction checks deadlines immediately before staging a write.

The trusted write preserves verified UID, active student status, enrollment and academic parents, open lifecycle, deterministic SHA-256 identity, duplicate detection and capacity. It creates the attendance row and its private proof and updates the authoritative counter atomically. Ordinary owner polling performs three trusted Firestore document reads plus caller Auth validation. An authorized projector heartbeat adds grant preflight and transaction reads, owner Auth, and optional course and section labels. At five-second polling, one continuously visible display makes about 12 requests per minute. Heartbeats generally read only, with one credential document write per new generation across displays. Pairing and revocation write their single projection document. Each new attendance adds one proof write, and receipt recovery adds a proof read. Exact billing depends on the hosting and transaction retry profile.

## Receipt recovery and history

The deterministic attendance row is looked up only for the authenticated active student. An existing validated versioned row may be returned using its original proof, which is derived from the full credential and session using domain-separated SHA-256 and compared in constant time. Recovery is read-only and can outlive the original generation, session closure or enrollment withdrawal. It requires active account authorization and does not reveal another student's receipt. A student without a record needs the current, unexpired credential and every other write check. A new credential cannot substitute for the original proof of an existing receipt.

A pre-existing matching ATT-06 versioned receipt can still be recovered with its original static code. The first authorized rotation promotes its private credential and retains only one legacy verifier. The old code cannot create new attendance. Legacy periodless sessions and unresolved identities continue to fail closed for new writes. Record IDs, timestamps, historical statuses, existing counters, ATT-08 calculation semantics and Room v11 are preserved. Both rulesets deny client access to the credential, receipt proof and projection collections. No Firestore composite index or Room migration was introduced.

## Android and projector choices

Android starts polling in the foreground lifecycle and clears credential presentation on pause or navigation. It uses elapsed realtime measured before the backend call. It shows separate clocks and responds to closure, expiry, stale reads and explicit manual refresh. A conflated manual request carries the displayed generation and can safely retry when confirmation is uncertain. The student can scan or enter the same long versioned payload. The controller permits one submission and keeps the credential in memory only for explicit retry. Expired or replaced input requires the current code for a new write. Pairing is initiated and revoked by the teacher and is displayed temporarily in memory.

A teacher browser login would reuse teacher Auth but would place broader authority on a classroom browser. ATT-07 picked a scoped grant. The enabled active teacher and immutable ownership are checked on pairing and every authorized read. Pairing expires within two minutes and can be used once. The grant is scoped to one session, expires within one hour or at session end, and is invalidated by re-pairing or revocation. Each grant is stored as a verifier. The local server exchanges pairing input over same-origin POST and puts the resulting grant in an HttpOnly, SameSite Strict, path-scoped cookie. The browser gets one QR with timing metadata and optional course and section labels. Projection cannot select a new session, manually rotate, create or close a session, write attendance or perform administrative operations. The QR contains the session ID required by the scan protocol, with no separate internal identifiers rendered in the classroom interface.

The browser derives absolute monotonic deadlines from server time and the request’s start. The server remains authoritative. Presentation stops at the earliest local session, credential, authorization or ten-second freshness deadline. Explicit offline events and failed requests clear the canvas and manual text immediately. The browser retries temporary failures with one-, two-, four- and five-second delays and revalidates on return or reconnect. Terminal authorization and lifecycle errors require new pairing. Course and section labels use text-only DOM rendering. Guidance and status appear outside the high-contrast canvas. [Local setup and verification](../../../web-projector/README.md)

## Web security

| Control | Loopback result and hosting requirement |
| --- | --- |
| Content-Security-Policy | Actual header uses default, object, base and frame denial, same-origin script, style, image, connect and form, and font denial. Chromium loaded the local module and rendered the QR. |
| X-Content-Type-Options | Actual responses include `nosniff`. |
| X-Frame-Options | Actual responses include `DENY`. |
| Cache-Control | Actual static and API responses include `no-store`. |
| Referrer-Policy | Actual responses include `no-referrer`. |
| Permissions-Policy | Actual responses deny camera, microphone, geolocation and payment, and allow same-origin fullscreen. |
| HTTPS and cookies | The demo uses explicit loopback HTTP. Static hosting config includes HSTS. An approved HTTPS origin still needs Secure grant cookies, the same-origin API routing, request/abuse limits and deployed header verification. |

The projector is demo-only and intentionally binds to IPv4 loopback. The dedicated server validates exact Host and Origin, exposes only fixed routes, bounds pairing input size and upstream waits, and uses a fixed demo upstream. It uses no Firebase Admin SDK. Pairing and grant values do not appear in URLs, routine application logs or client-readable stores. The session cookie is transmitted only on the scoped projection API path. Production infrastructure must exclude request bodies, cookie headers and QR-bearing responses from logs and analytics. [MDN cookie guidance](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies)

The only browser QR library is the locally bundled and pinned [qrcode-generator 2.0.4](https://www.npmjs.com/package/qrcode-generator).

## Scope and release constraints

The code supports one grant per session and intentionally keeps the active raw QR token in a private server-only document so independent authorized displays can render the same value. The same full manual code is usable by paste or entry, with a usability cost for fast expiry and long IDs. A photograph, screen share or relay of a current code still allows an eligible student to attempt remote attendance. ATT-24 proximity and ATT-25 privileged corrections remain separate. No production Firebase, production academic data, upstream GitHub or deployment was used. Roll out compatible teacher, student and projector versions together because lifecycle replies now omit the static credential and legacy codes only recover receipts. Validate real historical identity mappings before rollout through ATT-16. ATT-04 deployment and account lifecycle governance, institutional approval of the provisional ATT-08 reporting policy, proof retention, and approved HTTPS hosting remain release dependencies.

## Exact file inventory

| Area | ATT-07 changes |
| --- | --- |
| Functions | `functions/src/attendance-credentials.ts`, `functions/src/attendance.ts`, `functions/src/index.ts`, `functions/src/projection.ts`, `functions/src/sessions.ts` |
| Rules | `firestore.rules`, `firestore.emulator.rules` |
| Android domain | `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/model/AttendanceSubmission.kt`, `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/model/Session.kt`, `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/model/TimedCredential.kt`, `Attendify/app/src/main/java/com/attendance/AttendanceApp/domain/repository/AttendanceRepository.kt` |
| Android data | `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/AttendanceResponses.kt`, `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/remote/AttendifyBackend.kt`, `Attendify/app/src/main/java/com/attendance/AttendanceApp/data/repository/AttendanceRepositoryImpl.kt` |
| Android UI | `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/QRDisplayScreen.kt`, `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/TeacherCredential.kt`, `Attendify/app/src/main/java/com/attendance/AttendanceApp/ui/screens/teacher/TeacherViewModel.kt` |
| Android tests | `Attendify/app/src/test/java/com/attendance/attendanceapp/AttendanceSubmissionTest.kt`, `Attendify/app/src/test/java/com/attendance/attendanceapp/TeacherCredentialTest.kt`, `Attendify/app/src/androidTest/java/com/attendance/attendanceapp/ConnectedFoundationTest.kt` |
| Projector server and UI | `web-projector/.firebaserc`, `web-projector/.gitignore`, `web-projector/build.mjs`, `web-projector/eslint.config.mjs`, `web-projector/firebase.json`, `web-projector/index.html`, `web-projector/package.json`, `web-projector/package-lock.json`, `web-projector/projector.css`, `web-projector/projector.js`, `web-projector/projector-state.js`, `web-projector/server.mjs` |
| Web and backend tests | `web-projector/test/projector.test.mjs`, `admin-web/projector.playwright.config.ts`, `admin-web/projector-tests/projection.spec.cjs`, `functions/test/attendance.emulator.test.cjs`, `functions/test/rules.emulator.test.cjs` |
| Schema and tooling | `docs/architecture/schema-v1.json`, `scripts/inspect-db.js`, `scripts/schema.js`, `scripts/seed-db.js` |
| Documentation | `README.md`, `web-projector/README.md`, `functions/API_CONTRACTS.md`, `docs/architecture/ARCHITECTURE.md`, `docs/architecture/DATABASE.md`, `docs/architecture/SECURITY.md`, `docs/architecture/BUSINESS_RULES.md`, `docs/development/DEVELOPMENT_GUIDE.md`, `docs/development/ENVIRONMENTS.md`, `docs/improvement/implementation/ATT-06-REPORT.md`, `docs/improvement/implementation/ATT-08-REPORT.md`, `docs/improvement/implementation/ATT-07-REPORT.md` |

The administrator app runtime files were not changed for ATT-07. Its new test harness uses the already-pinned Playwright release. The shared workspace also holds earlier pending changes beyond this inventory.

## Suggested manual commits

Stage the earlier feature changes first. For a shared file, inspect the patch and use interactive staging to keep ATT-07 hunks with their intended change. `git add -p` operates on tracked files. Add the earlier version of an untracked dependency in its original feature commit before using patch staging on it.

```bash
git add functions/src/projection.ts
git add -p functions/src/attendance-credentials.ts functions/src/index.ts functions/src/sessions.ts
git add -p firestore.rules firestore.emulator.rules
# feat(security): issue rotating attendance credentials and scoped projector grants

git add -p functions/src/attendance.ts scripts/inspect-db.js scripts/schema.js scripts/seed-db.js docs/architecture/schema-v1.json
# fix(attendance): preserve committed receipt recovery across credential rotation

android=Attendify/app/src/main/java/com/attendance/AttendanceApp
git add "$android/domain/model/TimedCredential.kt" "$android/ui/screens/teacher/TeacherCredential.kt"
git add -p "$android/domain/model/AttendanceSubmission.kt" "$android/domain/model/Session.kt" \
  "$android/domain/repository/AttendanceRepository.kt" "$android/data/remote/AttendanceResponses.kt" \
  "$android/data/remote/AttendifyBackend.kt" "$android/data/repository/AttendanceRepositoryImpl.kt" \
  "$android/ui/screens/teacher/QRDisplayScreen.kt" "$android/ui/screens/teacher/TeacherViewModel.kt"
# feat(android): display rotating attendance and pair classroom projectors

git add web-projector/build.mjs web-projector/eslint.config.mjs web-projector/package.json \
  web-projector/package-lock.json web-projector/projector.css web-projector/projector.js \
  web-projector/projector-state.js web-projector/server.mjs
git add -p web-projector/.firebaserc web-projector/.gitignore web-projector/firebase.json web-projector/index.html
# feat(projector): add session-scoped classroom display and HTTP protections

git add web-projector/test/projector.test.mjs admin-web/projector.playwright.config.ts \
  admin-web/projector-tests/projection.spec.cjs \
  Attendify/app/src/test/java/com/attendance/attendanceapp/TeacherCredentialTest.kt
git add -p functions/test/attendance.emulator.test.cjs functions/test/rules.emulator.test.cjs \
  Attendify/app/src/test/java/com/attendance/attendanceapp/AttendanceSubmissionTest.kt \
  Attendify/app/src/androidTest/java/com/attendance/attendanceapp/ConnectedFoundationTest.kt
# test(attendance): verify credential rotation, receipt recovery and projector security

git add web-projector/README.md docs/improvement/implementation/ATT-07-REPORT.md
git add -p README.md functions/API_CONTRACTS.md docs/architecture/ARCHITECTURE.md \
  docs/architecture/DATABASE.md docs/architecture/SECURITY.md docs/architecture/BUSINESS_RULES.md \
  docs/development/DEVELOPMENT_GUIDE.md docs/development/ENVIRONMENTS.md \
  docs/improvement/implementation/ATT-06-REPORT.md docs/improvement/implementation/ATT-08-REPORT.md
# docs: record ATT-07 contracts, security and verification
```

## Verification results

| Check | Observed result |
| --- | --- |
| Clean dependencies and Functions compilation | Exact Functions and projector npm locks installed in a temporary directory and the TypeScript build passed. The host ran Node 24.18.0, while Functions declares Node 22. |
| Firebase Emulator Suite | 44 passed in one complete retained run against `demo-attendify`, including the original emulator regression suite, new rotation cases, receipt preservation and private Firestore rule checks. |
| Policy and calculations | 5 account policy and 28 report policy and calculation tests passed. |
| Android JVM | 27 debug and 26 emulator tests passed with zero failures or skips. The new tests exercise separate deadlines, automatic reads, refresh replay, reconnect, terminal states and cancellation. |
| Android APKs and lint | Debug, emulator, release and emulator instrumentation APKs assembled. Android lint passed. |
| Projector checks | ESLint, formatting of ATT-07 files, static build and three Node tests passed. |
| Projector browser | Five Chromium tests passed with the demo Firebase suite in the final run. |
| Administrator web | All 24 browser regressions passed with isolated Auth and Firestore, including dashboard and catalog integration. TypeScript, ESLint, formatting, the single Firebase Admin import-boundary test and production webpack build passed. The build used the existing temporary `useTypeScriptCli: false` workaround with separate TypeScript checking. The Next.js configuration was restored. The retained browser run increased the cold-start timeout and cleared the emulator CLI’s injected `FIREBASE_CONFIG` in the test subprocess so the existing demo guard could operate with its explicit environment. |
| Data validation and seed | Two schema/identity test files passed. The first seed created 196 Firestore documents and 16 Auth accounts. The repeat created zero. Validation found no missing or inconsistent fields or relationships. Dry-run inventory reviewed 60 records with zero findings, no eligible changes and no manual-review candidates. |
| Source scan and working tree | `git diff --check` passed. Gitleaks flagged one unchanged generic false positive in `scripts/github/milestones.json:12`. No ATT-07 source matched. Build output, test logs, browser results and package installations are ignored. |
| Dependency audit | Functions full audit returned 9 moderate and 5 high, while runtime-only returned 9 moderate and no high or critical. The high findings are in development Firebase client, rules-testing and transitive gRPC dependencies. Projector and admin audits returned zero. No forced upgrades were made. |

Diagnostic and test logs are under the ignored `Attendify/app/build/` directory. The complete Firebase run is `att07-firebase.log`. The retained browser results are in `att07-browser-regression.log` for the projector and `att07-admin-browser-retained.log` for the administrator app. The final Android log is `att07-gradle.log`. Counts come from complete passing runs.

### Backend concurrency and historical cases

| Scenario | Observed behavior | Result |
| --- | --- | --- |
| Authorized and denied issuance | Only the active immutable teacher owner obtained a packet. Missing scope, closed and expired sessions denied issuance. | Pass |
| Expired generation and concurrent automatic reads | An eligible student with no receipt could not submit the expired credential. Four simultaneous display reads shared one subsequent token. | Pass |
| Manual refresh, replay and stale input | Two simultaneous requests carrying one expected generation advanced exactly once. Replaying the expectation returned that generation. Previous input failed for a new student. | Pass |
| Lost response, then rotation and closure | The original submitting student recovered the same receipt and stored timestamp. The row and counter remained unchanged. Another learner and substituted credential could not recover it. | Pass |
| Concurrent duplicate submissions and capacity | Six duplicate calls produced one row and one increment. Two learners competing for one seat produced one success. Unlimited capacity retained its earlier behavior. | Pass |
| Recording and rotation or closure race | The outcomes matched transaction ordering. The old credential could not authorize a second new write after rotation, and closure stopped issuance and new attendance. | Pass |
| Commit failure and historical proof | Forced commit failure left the row, proof and counter untouched. A synthetic ATT-06 receipt survived lazy credential promotion. | Pass |
| Scoped projector and deactivation | A simultaneous exchange accepted one pairing attempt and rejected replay. A grant could not be used for another session. Deactivation, closure, expiration and revocation denied later reads. | Pass |

### Browser evidence

| Scenario | Observed behavior | Result |
| --- | --- | --- |
| Authorization and URL hygiene | Initial pairing prompt, successful owner-issued exchange and replay denial. A legacy query redirected to the clean root. No code was stored in the URL, Web Storage or a script-readable cookie. | Pass |
| Initial countdown and refresh | Initial clocks were bounded by the server snapshot. Manual and automatic rotations updated the code, and browser reload revalidated the cookie and resumed rendering. | Pass |
| Classroom rendering and CSP | The local module rendered dark finder pixels and a white quiet zone. The canvas fit laptop and phone widths. Fullscreen entered and exited. Untrusted course text rendered literally. | Pass |
| Session closure, tab suspension and recovery | Simulated browser visibility changes removed the code. A closed session stayed closed after visibility resumed. | Pass |
| Network loss, refresh errors and reconnection | Offline and HTTP refresh failure removed the QR and manual text. Connection recovery resumed only after a fresh response. Disconnected clock changes did not extend the displayed session. | Pass |
| Projection expiry and revocation | Both terminal states removed the usable code. A new authorization was required. | Pass |

## Acceptance and next phase

Locally verified criteria cover server-generated replacement, manual and automatic rotation, exclusive expiry, scope and lifecycle, manual entry security, URL and browser protections, network recovery, capacity and duplicates, original-receipt retry, reports and documentation. Physical classroom camera and readability verification, approved HTTPS deployment, production legacy-data assessment and institutional policy sign-off remain outside the emulator evidence. The checkout remains unstaged on `dev`. No branch, commit, push, deployment or issue edit was made.

After ATT-07 review, carry the verified receipt and calculation contracts into the remaining administrator reporting and Android integration work. Keep ATT-16 historical review and the production authorization path as explicit rollout gates. No additional issue was started.

### Reproduce the backend and Android checks

```bash
npm ci --prefix functions
npm --prefix functions run build
node functions/test/policy.test.cjs
node functions/test/report-policy.test.cjs
bash scripts/emulators.sh exec 'npm --prefix functions run test:emulator'
node --test scripts/schema.test.js scripts/legacy-identity-plan.test.js
CI=true bash scripts/emulators.sh exec 'bash scripts/emulators.sh seed --confirm && bash scripts/emulators.sh seed --confirm && bash scripts/emulators.sh validate && bash scripts/emulators.sh inventory'
```

```bash
cd Attendify
bash gradlew --offline --max-workers=2 --console=plain -Pkotlin.compiler.execution.strategy=in-process \
  :app:testDebugUnitTest :app:testEmulatorUnitTest :app:assembleDebug :app:assembleEmulator \
  :app:assembleRelease :app:assembleEmulatorAndroidTest :app:lintDebug --continue
```

Fresh connected runs require a booted emulator or authorized USB test device and the synthetic fixture in the demo app's private cache. The Pixel and Small Phone AVDs attempted here both crashed before completing instrumentation. The instrumentation APK and JVM tests passed, and the connected scenarios remain pending. [Connected verification and environment setup](../../development/ENVIRONMENTS.md#connected-verification)

| Issue | ATT-07 integration status | Outstanding issue-level acceptance |
| --- | --- | --- |
| ATT-07 | Implemented and ready for code review in the demo working tree | Connected Android, physical classroom validation and approved production rollout remain open. |
| ATT-04 | Active-account and direct-client authorization regressions passed | Live authorization readiness and rollout remain separate. |
| ATT-05 | Ownership, clock deadlines, lifecycle and closure races passed | Review remains subject to earlier issue gates. |
| ATT-06 | Original receipt recovery, atomic deduplication and capacity regressions passed | Classroom and production verification remain open. |
| ATT-08 | Policy and report tests and original-input retry regressions passed | Institutional approval of the provisional policy remains open. |
| ATT-13 | Eligibility, period and enrollment regressions passed | Broader administrator management review remains separate. |
| ATT-16 | Synthetic validation and dry-run inventory passed | Historical production identity provenance and reconciliation remain open. |
