# Security model

Treat Android, the administrator browser and the projector as untrusted clients. Firebase Authentication owns credential handling. The target backend authorizes using authenticated UID, verified account status and role, plus ownership checks. Firestore policies must authorize each possible result of a query. Private identities, attendance and notifications require explicit ownership or legitimate administrator access.

Current Android repositories write directly to Firestore. Broad queries and direct attendance writes are compatibility work for ATT-04 through ATT-08. Test only with the isolated demo project. Review the [security audit](../improvement/SECURITY_REVIEW.md) for baseline findings.

## Local candidate policy

The Firebase emulator loads `firestore.emulator.rules`. The earlier local `firestore.rules` was preserved. The candidate resolves active roles from each UID-keyed user document. Supported account mutations route through the trusted backend, which verifies Auth again and authorizes privileged changes in Firestore transactions. Sensitive operations without handlers are denied. The public registration endpoint projects department IDs and names. It does not expose Firestore catalog documents.

| Actor | Direct Firestore access |
|---|---|
| Unauthenticated | Denied for all listed collections |
| Authenticated without a profile | Own missing profile lookup |
| Pending student | Own user profile |
| Inactive account | Own user profile |
| Active student | Own user and student profiles, departments, cohort-scoped courses and schedules, UID-scoped attendance, and own notifications |
| Active teacher | Own user and teacher profiles, departments, department-scoped courses, assigned schedules, sessions and attendance linked to those schedules, and own notifications |
| Active administrator | Read all known collections. Use trusted authorization for privileged mutations. |

Active users can update their own profile name and mark their own notification read. Other client updates and unknown collection access are denied. Firestore rules do not validate Auth revocation in real time for an existing token. Backend endpoints additionally check revocation and disabled status. The candidate does not authorize university aliases for student self-service. Migrate unambiguous legacy aliases under a reviewed data plan before production adoption.

## Android compatibility and release blockers

| Existing client path | Candidate behavior or follow-up |
|---|---|
| User sign-in and own profile | Fetches UID-keyed profile from the server. Invalid or missing profiles do not grant an active session. Navigation still uses legacy routing and must be verified with account switching. |
| Public registration | Demo Android uses the trusted endpoint and can retry after a partial Auth-only signup. The live path still writes the two profiles in a client batch using the existing Firebase config. |
| Administrator student approval | Demo Android uses the trusted endpoint. Admin list reads remain available. |
| User edits, deactivation, role changes and teacher creation | Privileged direct writes are denied. Teacher provisioning and remaining account operations require ATT-11 and ATT-12. |
| Departments, courses and schedules | Demo department names come from the public catalog. Demo academic lists use the student cohort or teacher department and assignment. Alternate schedule queries, teacher references in student displays and direct academic writes still need scoped projections and endpoints. |
| Teacher and administrator reports | Admin remote reads are permitted. Teachers may query one owned schedule's sessions or one owned session's attendance, but current broad reports/rosters are denied. ATT-08 and ATT-13 must provide scoped data. |
| Attendance and QR session handling | Client creates, closes, deletes and attendance writes are denied. Student QR lookup cannot read raw sessions. ATT-05 through ATT-08 provide lifecycle and attendance endpoints and redacted read views. Session reads currently follow the schedule assignment. ATT-05 must model immutable session ownership before historical reports are released. |
| Notifications | Demo queries use the recipient UID only. Direct notification creation, broadcast aliases, deletion and existing client-generated warnings require trusted integration. |
| Local cache on account transitions | Firestore policy governs remote access. Android's shared Room cache and legacy listener lifecycle require identity partitioning and permission-aware stale-data handling under ATT-18, ATT-19 and ATT-27 before release. |

The policy is ready for isolated verification and should remain out of production until these client and trusted-operation dependencies are resolved. See the [backend contracts](../../functions/API_CONTRACTS.md) and [ATT-04 verification report](../improvement/implementation/ATT-04-REPORT.md).

The stabilization pass restricted raw department documents to active roles. The registration endpoint remains available and projects only department IDs and names. Demo scoped collection listeners ignore local Firestore snapshots and clear results after authorization failure or account switch. Individual demo student, teacher and session reads use the server. The app still needs connected verification of navigation, role switching and denied flows. The legacy live client retains its existing Room synchronization and direct cloud behaviors.

Before student history is deployed, audit the overloaded attendance `studentId` field for UID/university-ID collisions. The current rules can enforce equality with the caller UID. They cannot determine the original namespace of a historical string. The read-only inventory flags records that require provenance and individual review. An unresolved collision blocks production use of UID-only student history for the affected data.

ATT-08 reports independently revalidate the active caller in a snapshot transaction. Student scope derives from the verified UID. Teacher reports use immutable session ownership and reveal roster names only for verified participants. The dashboard reuses the opaque administrator session boundary. Report payloads contain no attendance credentials, and the read-only reporting path creates no attendance writes.
