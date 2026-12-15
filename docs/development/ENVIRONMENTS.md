# Firebase environments

| Environment | Purpose | Status |
|---|---|---|
| Local development | Auth, Firestore and backend emulators under `demo-attendify` | Configured locally |
| Automated verification | Fresh demo resources and synthetic fixtures | Configured locally |
| Staging | Separate future cloud project and approval process | Planned |
| Existing live project | Existing Android debug and release configuration | Outside test workflow |

Use JDK 21 and Firebase CLI 14.27.0 (`npm install -g firebase-tools@14.27.0`). Start with `bash scripts/emulators.sh start`. Open the emulator UI at `http://127.0.0.1:4000`. In a second shell, run `npm ci --prefix scripts` and `bash scripts/emulators.sh seed` to preview, then `bash scripts/emulators.sh seed --confirm` to initialize synthetic records. Generated credentials are in ignored, owner-only files under `scripts/`. Press Ctrl+C to stop. The next fresh start has empty data.

Build `./gradlew :app:assembleEmulator` from `Attendify/`. The separate application ID uses the demo client and connects through `10.0.2.2`. For a physical device attached by USB, use `adb reverse tcp:9099 tcp:9099` and `adb reverse tcp:8080 tcp:8080` and build with `-PattendifyEmulatorHost=127.0.0.1`. Add `adb reverse tcp:5001 tcp:5001` when testing an emulator backend client. If connectivity fails, confirm demo project, local port bindings and adb mappings. [Firebase emulator documentation](https://firebase.google.com/docs/emulator-suite/install_and_configure)

The launcher sets explicit targets. Direct script invocations require the variables from `.env.example` to be exported. Existing local env files are only used when explicitly sourced. The inspector supports an explicitly authorized `live-inspect` mode with the exact live project and matching service account. Keep credentials outside this repository. Automated environments reject live inspection. The seed script requires the demo target even for preview.

Run `gitleaks git --redact --no-banner` for history scanning and `gitleaks dir --redact --no-banner` against a tracked-file snapshot or review bundle for local changes. Keep reports and generated fixtures out of Git. The Firebase client configuration is public app metadata. Admin private keys and generated passwords are separate protected files.

Before starting all services, install and compile the [backend](../../functions/README.md). Validate a running synthetic seed with `bash scripts/emulators.sh validate`. Run backend and rules integration through the emulator launcher. Build the isolated Android instrumentation APK using `./gradlew :app:assembleEmulatorAndroidTest` and run using `./gradlew :app:connectedEmulatorAndroidTest` when an authorized AVD or device is available.

## Connected verification

Use an authorized test AVD or physical device with a fresh demo app installation. These commands target the separate demo package. Run them on a dedicated test device if an existing demo installation contains data you need to preserve.

From the repository root, start the emulators in one terminal and seed in another.

```bash
npm ci --prefix scripts
npm ci --prefix functions
npm run --prefix functions build
bash scripts/emulators.sh start
```

```bash
bash scripts/emulators.sh seed --confirm
bash scripts/emulators.sh validate
bash scripts/emulators.sh inventory
adb devices -l
```

For a test AVD, the default build connects through `10.0.2.2`. Select an authorized serial if multiple devices are attached and run the instrumentation against the isolated APK.

```bash
cd Attendify
./gradlew :app:assembleEmulator :app:connectedEmulatorAndroidTest
adb install app/build/outputs/apk/emulator/app-emulator.apk
adb shell am start -n com.attendance.attendanceapp.emulator/com.attendance.attendanceapp.MainActivity
```

For a USB test device, reverse all three service ports and build with the loopback override before running the same install and launch commands.

```bash
adb reverse tcp:9099 tcp:9099
adb reverse tcp:8080 tcp:8080
adb reverse tcp:5001 tcp:5001
cd Attendify
./gradlew -PattendifyEmulatorHost=127.0.0.1 :app:assembleEmulator :app:connectedEmulatorAndroidTest
```

Retrieve fixture passwords privately from the owner-only generated file reported by the seed command. Use the following accounts on the demo app.

| Account | Expected result |
|---|---|
| `student01@attendify.test` | Student dashboard, cohort courses and schedules, own attendance and notifications |
| `teacher1@attendify.test` | Teacher dashboard, department courses and assigned schedules |
| `admin@attendify.test` | Administrator dashboard and user list. Approve the pending fixture to exercise the trusted Functions endpoint. |
| `pending@attendify.test` | Pending approval before approval. Student dashboard after the administrator approves it. |
| `inactive@attendify.test` | Sign-in rejected |

Log out between roles and verify that notifications switch accounts. Repeat startup with a retained active session and check that inactive credentials never reach a dashboard. With the Functions emulator unavailable, trusted registration or approval should fail locally without falling back to a cloud endpoint.

## Cloud Functions hosting and billing

The emulator suite runs the Auth, Firestore and HTTP Functions paths locally using `demo-attendify`. It supports development, synthetic validation and regression tests without provisioning cloud resources. Use Java 21, Node 22 and the Firebase CLI pinned in the quality workflow.

Deploying Cloud Functions for Firebase requires a Blaze project with a linked Cloud Billing account and approved deployment and runtime IAM. The deployment pipeline also uses Cloud Build and Artifact Registry. Budget for invocation and compute usage, storage of build artifacts, network egress, Firestore requests, and logging. Usage and region drive the actual bill. The [Cloud Functions deployment guide](https://firebase.google.com/docs/functions/get-started) and [Firebase pricing](https://firebase.google.com/pricing) describe the applicable quotas and charges.

The current Functions guard permits only the demo emulator. Production needs an independently reviewed configuration with controlled service-account permissions, region and runtime choices, operational monitoring, budget alerts, artifact retention, staging verification, and explicit approval for billing and deployment. Historical data and legacy Android read compatibility also gate rollout. An HTTPS service on a separately managed runtime can implement the same authorization contract if approved, with independent hosting, IAM, logging and cost responsibilities.

## Administrator web preview

The admin web preview runs without Firebase configuration. The app exposes no backend routes for authentication or administrative records. Optional SDK configuration requires explicit emulator mode, the `demo-attendify` project, and the existing fixed loopback Auth and Firestore endpoints. Browser settings are public build configuration. Firebase Admin uses a separate server-only entry point, and the demo adapter rejects service-account credential overrides. [Web configuration values](../../admin-web/README.md#firebase-development)

### Administrator authentication

The web application serves sign-in and its public component examples without credentials. Active administrator access requires running the demo Auth and Firestore emulators and setting the server values from the admin web README. Use the exact loopback app origin. The Firebase Auth emulator exposes reset links through its built-in test mechanism. Production Firebase remains outside the supported web adapter configuration. [Setup and emulator tests](../../admin-web/README.md)

### Academic fixtures

Run `bash scripts/emulators.sh seed --confirm` against the running `demo-attendify` emulators. The fixture creates a UTC year and semester, a period, course sections, UID-linked enrollments and assignments, and period-linked schedules in a fresh database. Existing synthetic documents are retained and are never automatically converted to the versioned catalog. The demo period takes the activation slot if available. Use a clean emulator process for a coherent first-run fixture, and run `bash scripts/emulators.sh validate` and `bash scripts/emulators.sh inventory` to review relationships and preserved historical identities. `CI=true` suppresses the local credential file.

For ATT-06 testing, a fresh demo seed creates a limited-capacity attendance session and closed and expired recording fixtures on a dedicated schedule. It also creates one withdrawn enrollment. Repeat seeds preserve the original fixture expiry and private credential; start a new teacher session to test a fresh code after expiry. The connected Android foundation harness now submits attendance using a teacher-owned session, rotates the code through the teacher operation, verifies original-input receipt recovery and checks scoped history. Use synthetic credentials provisioned through the existing connected-fixture workflow. `CI=true` suppresses the local account credential file.


## Classroom projector

Run the projector on the same workstation as the demo Firebase suite. Open `http://127.0.0.1:3210/` on the projected browser and enter the one-time code from the Android teacher session. The demo server accepts loopback only. For local commands, browser verification and HTTPS deployment prerequisites, see the [projector guide](../../web-projector/README.md).
