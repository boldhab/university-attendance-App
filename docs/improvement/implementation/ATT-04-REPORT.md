# ATT-04 trusted backend foundation

Added an emulator-only TypeScript Functions backend, Firebase Admin token and revocation checks, account policies and authenticated context, pending registration and administrator approval. Course department registration lookup returns only public metadata. Firestore transactions enforce atomic profile creation, idempotent approval and academic-ID reservation. HTTP validation rejects extra fields. Error responses and logs omit tokens, submitted data and internal details.

The localhost Firebase config points to the stricter candidate rules. The pre-existing local rules file was preserved. The candidate limits private document reads by ownership, teacher assignment and student cohort, permits narrow profile and notification updates, and denies unauthorized or unsupported writes and unknown collections. Backend and rules tests run with real emulator tokens and synthetic rules identities.

Demo Android uses trusted registration and approval. Verified direct queries use identity, cohort or assignment constraints. The [security model](../../architecture/SECURITY.md) records client paths that still rely on broad queries, direct writes or cache behavior, and the conditions for adoption. The [API contracts](../../../functions/API_CONTRACTS.md) document deferred operations and status codes. Neither the policy nor Functions was deployed.

TypeScript built successfully. Four backend policy tests and thirteen emulator integration tests passed. The backend integration tests covered actual Auth emulator tokens, disabled users, profile access bounds, validation, overlapping registration attempts, administrator approval and the public catalog projection. The rules tests covered the nine known collections and default deny. Candidate rollout remains pending the Android compatibility work listed in the security model. Local backend behavior was verified with host Node 24. CI targets Node 22.

## Stabilization

Credential login and persisted sessions now use the same status-aware destination. Demo reads reject stale cached data when permission checks fail, and notifications react to account switching. Raw department documents require an active account. The public projection still supplies registration choices. Real emulator Auth tokens exercised each active role against both Firestore and Functions. The [stabilization report](FOUNDATION_VERIFICATION_REPORT.md) records the Android query matrix, remaining conflicts and release blockers.

## Connected follow-up

PARTIALLY VERIFIED. The physical demo checked authenticated backend context, pending and inactive restrictions, scoped academic and attendance reads, and trusted approval by an administrator. Student access to another profile and the trusted approval request were denied. Production hosting, deferred operations and client compatibility still gate adoption. See the [connected verification report](CONNECTED_VERIFICATION_REPORT.md).
