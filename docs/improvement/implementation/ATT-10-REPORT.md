# ATT-10 administrator authentication, dashboard and settings

## Dependency audit

ATT-09 supplied the Next.js app, protected-route extension points, design system and emulator-only Firebase adapters. ATT-04 supplied the authoritative UID, role and status contract in Firestore. The web uses those same user documents and the established demo environment guard. Next.js owns the new web API. The Functions runtime contracts, Android sources and Firestore rules did not change in this pass.

## Requirement traceability

| Original requirements | Implementation and evidence | Status |
|---|---|---|
| Administrator login, logout, and password recovery | Firebase password proof is verified server-side. Login issues an opaque cookie. Logout deletes its hash record. Tests issued and redeemed a synthetic Firebase reset code and verified the uniform recovery response. | Verified in demo |
| Secure sessions, expiration and unauthorized responses | Eight-hour HttpOnly, SameSite Strict cookies, HTTPS Secure flag, hashed session documents, origin checks, expiration, current Firebase Auth revocation and current Firestore role/status checks. Tests covered invalid, stale and revoked sessions. | Verified in demo |
| Protected routes, backend endpoints and active administrator role | All administrative pages verify authorization through the centralized guard; the layout also checks authorization. API reads and writes independently verify sessions. Tests covered direct navigation, forbidden roles, forged roles and stale status. | Verified in demo |
| Student, teacher, department and course totals | Firestore aggregation queries count user profiles with valid stored states and catalog records. Tests assert counts from actual synthetic documents. | Verified in demo |
| Attendance overview, trends and recent activity | UTC attendance counts with date and academic filters, record distribution, accessible trend values and recent session table. Institution changes supply the limited activity record. | Verified in demo. ATT-08 and ATT-25 own broader reporting and audit policy. |
| Administrator profile and password change | Display name updates only the caller's Firestore profile. Password changes prove current Firebase password ownership and expire prior web sessions. Targeted requests cannot edit identity or privileges. | Verified in demo |
| Institution settings and validation | Explicit settings fields are validated with Zod and written with an actor UID and server timestamp inside a transaction. Tests cover invalid input and raw Firestore write denial. | Verified in demo |

[Original GitHub issue #10](https://github.com/boldhab/university-attendance-App/issues/10)

## Session and authorization lifecycle

The Next.js server sends credentials to the fixed loopback Auth emulator, verifies the returned Firebase ID token with revocation checking, and derives the UID from that proof. An enabled Auth user must own an authoritative Firestore document with a matching ID and active administrator role. The role and status never come from the request body. A new login rotates this browser's opaque cookie. The cookie value is a 256-bit random token. Firestore stores only its SHA-256 lookup key plus UID, auth time, generation and expiration.

Unsafe requests compare the incoming Host and Origin with the exact configured loopback origin. JSON bodies are bounded and strict. Authenticated reads and writes match the hash record, its expiry, Firebase Auth account enablement and token cutoff, current role and password generation. Profile and settings writes also verify session, role and generation inside their Firestore transactions. Logout removes only the presented session, including when the caller already lost the administrator role. The browser never receives Firebase ID or refresh tokens. The HTTP cookie intentionally omits Secure for the isolated loopback HTTP runtime. A configured HTTPS origin sets it.

A password update reauthenticates with Firebase, rotates the password generation, and locks new sessions during the credential change. If the server exits mid-change, the lock expires within one minute. Prior generations remain invalid. The recovery email and final reset action are handled by Firebase; the emulator exposes synthetic reset links through its normal test mechanism. The web app returns a uniform acknowledgement for eligible and unknown email addresses. [Firebase session revocation](https://firebase.google.com/docs/auth/admin/manage-sessions) · [Firebase emulator recovery](https://firebase.google.com/docs/emulator-suite/connect_auth)

## Dashboard and settings definitions

- Student and teacher totals count `users` documents with their respective role and a stored state in active, pending or inactive. Active and pending subsets use the exact stored account status. These figures reflect Firestore profile state; they do not count Auth-only accounts or attempt a Firebase Auth directory join. Department and course totals count catalog documents.
- Attendance is provisional. The dashboard counts stored Present, Absent and Permission records, without defining an attendance rate. The UTC date range includes today. Seven days use daily buckets, and 30 days use five-day buckets. Scoped filters use stored session links and leave legacy rows without those links outside that scope. The latest five matching sessions are shown. Filtered session ranges over 300 documents report an unavailable state.
- Recent activity shows the most recent institution settings write when available. A broader audit trail remains under ATT-25.
- The profile shows the administrator's Firebase email and current role and account status. Only the Firestore display name is editable. Institution settings contain name, contact email and IANA time zone plus update metadata. Existing attendance duration, time, capacity and enrollment rules are unaffected.

## Remaining dependencies and rollout

The application is restricted to `demo-attendify` and loopback services. Production approval, HTTPS configuration, reviewed deployment credentials, rate limiting, expired-session cleanup and index verification remain deployment work. ATT-08 owns shared attendance definitions. ATT-13 owns academic CRUD and periods, and ATT-25 owns comprehensive audit activity. No production access, deployment, billing change, automatic commit, push, or issue closure occurred.


## Verification on 11 December 2026

| Check | Result |
|---|---|
| Next.js build, strict type checking, ESLint and Prettier | Passed on Node 22. |
| Chromium web and emulator integration | 22 passed, zero failed or skipped. Includes real Firebase password sign-in, recovery-code redemption, expiry and revocation, same-origin enforcement, profile and settings writes, filtered aggregation and accessibility. |
| Firebase Admin client-import boundary | 1 passed. A temporary Next.js build rejected the client import. The emitted client bundles contained no Admin SDK import or credential markers. |
| Shared Functions TypeScript build and policy/script tests | Build passed. 18 tests passed, zero failed or skipped. |
| Existing Functions integration and Firestore rules | 25 passed, zero failed or skipped on a fresh demo emulator instance. |
| Secret and whitespace checks | Redacted history and changed-path scans reported zero leaks. Git whitespace check passed. |

The first emulator run revealed that Next.js could normalize the request URL host independently of the incoming loopback host. The final origin guard verifies the browser Origin and incoming Host against the configured origin. The corrected run verified that rejected accounts reached the role check. Android regression execution was unnecessary because the shared backend and rules did not change.

## Changed files and suggested manual commits

These commands list the exact files. Some paths also contain unstaged ATT-09 or earlier foundation changes, so review the full diffs before staging. Use patch staging for previously modified architecture and API documentation when separating the existing work.

### `feat(admin-web): secure administrator sessions and administration tools`

```bash
git add -- \
  admin-web/.env.example \
  admin-web/next.config.ts \
  'admin-web/src/app/(auth)/login/page.tsx' \
  'admin-web/src/app/(auth)/recover/page.tsx' \
  'admin-web/src/app/(dashboard)/[section]/page.tsx' \
  'admin-web/src/app/(dashboard)/dashboard/page.tsx' \
  'admin-web/src/app/(dashboard)/layout.tsx' \
  'admin-web/src/app/(dashboard)/settings/page.tsx' \
  'admin-web/src/app/api/admin/[operation]/route.ts' \
  admin-web/src/components/common/validated-form.tsx \
  admin-web/src/components/layout/app-shell.tsx \
  admin-web/src/components/layout/brand.tsx \
  admin-web/src/features/auth/login-panel.tsx \
  admin-web/src/features/dashboard/dashboard.tsx \
  admin-web/src/features/settings/settings-panel.tsx \
  admin-web/src/lib/admin/dashboard.ts \
  admin-web/src/lib/admin/failure.ts \
  admin-web/src/lib/admin/firebase-password.ts \
  admin-web/src/lib/admin/request.ts \
  admin-web/src/lib/admin/session.ts \
  admin-web/src/lib/admin/settings.ts \
  admin-web/src/lib/admin/validation.ts \
  admin-web/src/lib/admin/web-client.ts \
  admin-web/src/lib/firebase/admin.ts
```

### `test(admin-web): verify authorization and dashboard data in emulators`

```bash
git add -- \
  .github/workflows/quality.yml \
  admin-web/tests/admin-emulator.spec.ts \
  admin-web/tests/navigation.spec.ts
```

### `docs: document ATT-10 administration and emulator verification`

```bash
git add -- \
  admin-web/README.md \
  docs/architecture/DATABASE.md \
  docs/architecture/SECURITY.md \
  docs/development/ENVIRONMENTS.md \
  docs/improvement/implementation/ATT-04-REPORT.md \
  docs/improvement/implementation/ATT-10-REPORT.md \
  functions/API_CONTRACTS.md
```

ATT-08 replaces raw dashboard status totals with verified finalized opportunities under the shared provisional policy. See [ATT-08](ATT-08-REPORT.md).
