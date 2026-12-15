# Security model

Android, administrator browsers and the projector are untrusted clients. Firebase Auth owns credentials. Trusted Functions verify the Firebase token and Auth account, then load the authoritative UID-keyed role and status from Firestore. Privileged account transitions recheck the administrator within the same Firestore transaction. Firebase Admin SDK calls bypass rules. Each handler validates input and relationships independently. See the [HTTP contracts](../../functions/API_CONTRACTS.md).

The default and local rule entry points carry the same policy. The emulator configuration uses `firestore.emulator.rules` with `demo-attendify`. No rules or services were deployed.

| Actor | Direct Firestore scope |
|---|---|
| Unauthenticated | No direct access. The registration HTTP catalogue returns department IDs and names. |
| Signed in with no user profile | Own missing-profile lookup. Registration uses the trusted endpoint. |
| Pending student or inactive account | Own user profile for account state. Protected academic, private role, attendance and notification reads are denied. |
| Active student | Own account, student profile and notifications, department catalogue, cohort-filtered courses and schedules, and history scoped by `studentUid`. |
| Active teacher | Own account, teacher profile and notifications, department catalogue, department courses, assigned schedules scoped by `teacherUid`, and individual sessions and records linked to those schedules. Unrelated private student data is denied. |
| Active administrator | Reads known administrative collections. Registration reservations are private to the backend. Approval, rejection and deactivation require trusted authorization. |
| Unknown role, status or UID mismatch | Protected access denied. |

Active users can change only their own profile name and mark their own notifications read. Other direct writes, including administrator writes, fail closed. Firestore rules use the current account document for each authorized request. They cannot perform a live Auth revocation check for an already issued token. Trusted endpoints additionally check revocation and disabled status. A user document marked inactive cannot retain protected access by reusing a previously issued role or token.

## Sensitive operation inventory

| Operation and existing entry point | Required authorization and relationship | Prior concern | Current boundary and evidence |
|---|---|---|---|
| Public registration in `UserRepositoryImpl.signUp` | Password-authenticated account owner. Existing department. Pending student only. Unique academic ID. | Legacy Android wrote profile and role data directly. | `registerStudent` creates the profile pair and reservation atomically. Retry and concurrent uniqueness covered by backend emulator tests. An Auth-only account can retry after proving password ownership. |
| Admin approval in `AdminViewModel.approveUser` | Active admin, eligible student profile and valid department and Auth account. | Legacy direct update and incomplete target checks. | `approveStudent` uses a transaction. Backend tests cover allowed admin, other roles, malformed input and idempotency. |
| Reject or deactivate in `ManageUsersScreen` | Active admin, a pending student for rejection or active managed account for deactivation. Admin targets excluded. | Legacy client overwrote the entire user document. | `deactivateAccount` rejects stale intent and keeps the account and related history. Backend tests cover same-token access denial and repeated requests. |
| Reactivation, role changes and account deletion | Separately defined administrator lifecycle policy. | Broad client update could promote accounts and deletion had only local effect. | Rules deny these writes and Android has no direct operation. ATT-11 and ATT-12 own lifecycle expansion. |
| Teacher provisioning in `UserRepositoryImpl.signUp` | Active admin, validated department and academic identifier, trusted Auth/Firestore reconciliation. | Client could create Auth users and write teacher role profiles. | Unavailable in Android. Rules forbid direct role and teacher profile writes. Trusted provisioning remains ATT-12. |
| Personal or private user records in `UserRepositoryImpl` | Account owner or appropriate active administrator. Profile name changes are self-service. | Direct broad/profile overwrite and teacher access to unrelated student information. | Rules enforce ownership. Android updates just the name. Other profile edits require ATT-11 and ATT-12. |
| Academic mutations in `AcademicRepositoryImpl` | Active administrator, valid parent and assignment graph. | Client writes could introduce forged links or remove historical parents. | Cloud writes fail closed in rules and Android. Local Room-section editing remains local. ATT-13 defines enrollments and trusted writes. |
| Session lifecycle in `AttendanceRepositoryImpl` and projector launch | Active teacher with assignment and immutable session ownership. | Teacher client could open, update, or close sessions beyond its assignment. | ATT-05 routes start and close through trusted transactional handlers. ATT-07 scopes projector access and obtains the session deadline from trusted reads. ATT-06 and ATT-07 govern attendance recording and QR verification. |
| Attendance recording and correction in `AttendanceRepositoryImpl` | Active eligible student for recording. Authorized teacher or administrator under the correction policy. | Client-chosen attendance fields, UID and ownership. | Direct writes fail in rules. Android reports unavailable. ATT-06 and ATT-25 own authoritative recording and corrections. |
| Notification access and read status in `NotificationRepositoryImpl` | Active recipient. Only `isRead: true` may be changed. | Legacy paths published client-chosen notices and attempted deletes. | Owner-scoped rules and narrow updates. Publishing and deletion require a defined trusted workflow. |
| Unknown collections and operations | Explicit policy required. | Permissive default rules file served as an alternative deployable policy. | Both rule files use default deny. The Functions environment guard denies service outside the demo target. |

Android demo uses server-authorized scoped reads for the verified paths. Some teacher roster, report, and schedule-detail screens still require scoped projections. Legacy clients that use broad queries or shared Room caches need compatibility work before release. This includes ATT-08, ATT-13, ATT-18 and ATT-19. Schedule assignment authorizes creation. The immutable session owner authorizes versioned session and associated attendance reads even after reassignment. Legacy owner provenance must be reviewed before enabling teacher access. Historical attendance and schedule identity collisions require review before migration. See the [database contract](DATABASE.md) and [combined verification](../improvement/implementation/ATT-16-ATT-04-VERIFICATION.md).

## Administrator web authorization

The ATT-10 Next.js server sends credentials over loopback to Firebase Auth and verifies the returned token with revocation checking. No Firebase token or password is persisted by the web app. A successful sign-in requires an enabled Auth account and a UID-keyed Firestore profile whose stored role is `admin` and status is `active`. The browser receives an opaque random eight-hour cookie marked HttpOnly and SameSite Strict. It is Secure when the configured origin uses HTTPS. Plain HTTP is permitted only in the loopback demo environment.

Protected page loaders and API operations revalidate the server-side session, account enablement, Firebase token revocation cutoff, current Firestore role and status, and the web password generation. Profile and settings writes re-read the session and role inside the write transaction. All mutations check the exact configured origin. Logout removes the current session. A password change proves current password ownership, blocks new sessions during the credential update, and expires prior web sessions on every device. Password recovery delegates delivery to Firebase and returns the same response for recognized and unrecognized addresses.

The settings and web session collections are denied by the existing default client rules. Only the authorized Next.js server writes settings. Production rollout requires a reviewed HTTPS origin, approved Firebase runtime credentials, and appropriate edge rate limits. [API contracts](../../functions/API_CONTRACTS.md)

## Academic management

The administrator server uses the existing opaque session, Firebase Auth revocation check, same-origin mutation check, and transactionally revalidated administrator profile and session generation. Mutations validate exact fields, active references, scope and status. Catalog uniqueness reservations, relationship IDs and the period activation slot are checked and written in the same Firestore transaction. Firestore client writes to all academic collections are denied, including for administrators.

Active students and teachers can query their own enrollment or assignment documents respectively by their Firebase UID. The `academicContext` Function derives the role and UID from verified authentication and returns only that actor’s relationships and scoped parent summaries. Academic years, semesters, periods and sections are administrator-only via direct Firestore reads. Cohort and teacher-department catalog visibility remains for legacy discovery. Eligibility never uses that visibility as authorization. Account roles and attached academic IDs are checked server-side. A closed period or withdrawn enrollment blocks new attendance eligibility. Archives and ended assignments leave historical records intact.


### Attendance credentials and receipt authorization

Student submissions use the existing verified Firebase bearer token. The transaction reads the canonical role and active account status again. Student clients receive only their own receipt and scoped history. Both rulesets deny all client access to credentials, receipt proofs and projection authorization documents. Functions serve a current credential to the active immutable owner of an open academic session and to a valid grant paired by that owner. The student response never echoes credential material.

Session credentials use 192 random bits, constant-time proof comparisons, a 45-second maximum and zero overlap. QR and manual entry use the same full versioned code, so there is no low-entropy guessing path. Sharing a current code can still let another eligible student record attendance remotely. The original proof recovers only the submitting student's own committed receipt.

The projector exchanges an owner-issued short-lived value once. It receives one session grant in a same-origin HttpOnly, SameSite Strict cookie scoped to projection requests. The browser receives only the QR, the relevant clocks and classroom labels. The loopback server verifies Origin and Host and serves same-origin assets under CSP, frame denial, no-referrer and no-store. Approved HTTPS hosting must also secure cookies and verify HSTS, proxy log redaction and request limits. [Projector setup](../../web-projector/README.md)

ATT-08 reports independently revalidate the active caller in a snapshot transaction. Student scope derives from the verified UID. Teacher reports use immutable session ownership and reveal roster names only for verified participants. The dashboard reuses the opaque administrator session boundary. Report payloads contain no attendance credentials, and the read-only reporting path creates no attendance writes.
