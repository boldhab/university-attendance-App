# Attendify administration

The Next.js application provides verified administrator sign-in, a dashboard built from Firestore records, and profile, password and institution settings. The public component library at `/preview/components` uses synthetic fixtures. Other management pages require an active administrator and await their owning feature issues. Android administration remains available until ATT-15.

## Local setup

Use Node 22 or 24, npm, Java 21 and the repository's pinned Firebase CLI. In one terminal, start the existing emulator suite from the repository root.

```bash
bash scripts/emulators.sh start
```

A confirmed seed populates only `demo-attendify`. By default the seed writes newly generated synthetic credentials to an ignored, restrictive local file. Keep that file private and remove it after use.

```bash
bash scripts/emulators.sh seed --confirm
cd admin-web
npm ci
cp .env.example .env.local
```

Set the following values in the ignored `.env.local`, then run `npm run dev -- --hostname 127.0.0.1`. Open `http://127.0.0.1:3000/login`.

| Server variable               | Local value             |
| ----------------------------- | ----------------------- |
| `ATTENDIFY_DATA_MODE`         | `emulator`              |
| `FIREBASE_PROJECT_ID`         | `demo-attendify`        |
| `FIREBASE_AUTH_EMULATOR_HOST` | `127.0.0.1:9099`        |
| `FIRESTORE_EMULATOR_HOST`     | `127.0.0.1:8080`        |
| `ATTENDIFY_APP_ORIGIN`        | `http://127.0.0.1:3000` |

The web sign-in and password recovery actions use the server adapter. Browser SDK values in the example are optional for future client-side Firebase features. The guarded adapters accept only the demo project and the existing loopback ports.

## Verification

```bash
cd admin-web
npm run typecheck
npm run lint
npm run format:check
npm run build
npm run test:boundaries
npx playwright install chromium
```

Run the full browser and emulator integration suite from the repository root. Use a fresh emulator instance since the test checks exact synthetic counts.

```bash
firebase emulators:exec --project demo-attendify --only auth,firestore \
  'env -u FIREBASE_CONFIG -u GOOGLE_APPLICATION_CREDENTIALS -u FIREBASE_TOKEN ATTENDIFY_DATA_MODE=emulator FIREBASE_PROJECT_ID=demo-attendify ATTENDIFY_APP_ORIGIN=http://127.0.0.1:3109 npm --prefix admin-web test'
```

Plain `npm test` runs public UI and guard tests and skips the emulator-only cases when explicit demo mode is absent.

## Architecture

`src/app` owns routes and boundaries. `src/features` owns dashboard, sign-in and settings UI. `src/lib/admin` holds session authorization, request validation and authorized persistence. `src/lib/firebase` is the only production-source Firebase Admin import boundary. Shared ATT-16 roles and statuses are validated in `src/lib/api`. The ATT-09 shell, forms, feedback and accessible controls remain reusable for the next features.

[Environment configuration](../docs/development/ENVIRONMENTS.md) · [Security model](../docs/architecture/SECURITY.md) · [ATT-10 verification](../docs/improvement/implementation/ATT-10-REPORT.md)

The dashboard uses the provisional ATT-08 policy shared with Android. Use date, department, course, period and section filters to select attendance opportunities. Historical gaps display an incomplete-data notice. The web server imports the policy from the sibling Functions source, so the build needs both packages in the repository checkout.

### Student administration (ATT-11)

Open `/students` for bounded exact search, filters and registration review. Names
and email match the complete value including case. Academic filters can produce
empty pages with a Next results link; continue until the cursor is exhausted.
Profile pages allow identity corrections, cohort edits and explicit account
lifecycle actions. Email is read-only. Existing course enrollment management
assigns calendar periods and sections and preserves withdrawn relationships.

The production build command uses webpack and the TypeScript API configuration
reader (`experimental.useTypeScriptCli=false`). The CLI configuration reader
failed with the installed Next/TypeScript toolchain. Type checking remains
mandatory. Run `npm run build`, then browser tests with isolated emulators.
Do not run `typecheck` concurrently with a build: both generate `.next` types.

### Teacher administration (ATT-12)

Open `/teachers` to search, review, edit and provision teachers. Creation uses the
server Admin SDK and leaves the administrator session intact. Save the generated
provisioning request ID when an operation fails; retry the same information with
the same request ID to resume safely. Reserved identifiers remain reserved after
partial failures. Different information requires reconciliation or a new request
with unused identifiers. Completed retries never reactivate deactivated accounts.

After creation, open the profile and choose **Send password setup**. Firebase sends
a password reset email; the administrator never sees or supplies a password.
Delivery in this repository is emulator-only. Do not deploy this application as a
production invitation service without configured and verified email delivery.
Department changes reject incompatible active teaching assignments. Use the
existing Teaching assignments page to end/create course-period-section relations.
Email remains read-only. Search is exact and case-sensitive; department filters
may require continuing through bounded pages. Sorting applies to the current page.

### Scheduling and reporting (ATT-14)

`/schedules` manages weekly classes using the institution timezone snapshot,
transactional conflict locks and optimistic revisions. Adjacent classes are allowed;
overnight ranges must be split. Cancel/archive preserves history and blocks new
sessions. Legacy competing schedules may require academic reconciliation.

`/reports` filters by student, teacher, course, department, semester, period and
institution-local dates. Pages contain25 sessions; totals and trends describe the
page. Continue with the report cursor for the selected dataset. ATT-08's provisional
policy and incomplete-history behavior remain visible. Oversized detail scopes fail
explicitly. Corrections require an existing canonical record, current status and a
reason; identity/timestamp remain unchanged and an audit/counter update is atomic.
