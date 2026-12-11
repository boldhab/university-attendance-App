# ATT-17 Room migration

Room v11 removes the password column and the obsolete DAO login query. Firebase Authentication still handles transient credentials. The v10 export is generated with the existing schema compiler and matches the original generated Room identity hash. The v11 migration rebuilds users while preserving every supported field, replaces cascading section deletion with a restrictive FK, and adds indexes for schedule and QR lookups. Course cache upserts keep existing sections. The unique attendance pair remains unchanged. Historical attendance, including mixed UID and academic references, is copied in place.

Source history names version 1, but that commit lacks the entity sources needed to reconstruct the exact installed schema. Versions below 10, unknown schemas and downgrades require separate evidence and a reviewed migration. On unsupported upgrades, keep the app data intact and recover using a compatible previous build or a documented backup and migration process. Avoid clearing app data as an upgrade remedy. A failed course-section integrity check aborts the transaction and preserves the original database.

The migration requests SQLite secure deletion. Previous WAL copies, filesystem snapshots and backups can contain old pages. The schema change cannot guarantee erasure of external copies.

The Android instrumentation test uses an isolated database created from exported v10 SQL and opens it through Room v11 with row, index and constraint assertions. Runtime test status is in the final report.

The raw SQLite verification ran the Kotlin migration's SQL against a database created from exported v10 SQL. It preserved historical rows and matched all v11 column, index and FK definitions. A separate fixture verified restricted parent deletion and the unique attendance pair. The test APK assembled. The Room instrumentation test could not run without an authorized device or working AVD.

## Stabilization

Changed the row-returning `secure_delete` pragma to Android's cursor API and verify it before rebuilding tables. The isolated instrumentation test asserts the opened database version. SQLite replay verified every exported table plus preservation, foreign keys, indexes, uniqueness and rollback on an orphan. The Room test APK can be built separately. Device execution remains pending. See [stabilization results](FOUNDATION_VERIFICATION_REPORT.md).

## Connected follow-up

VERIFIED for the supported v10→v11 path. The real Room migration instrumentation test passed on the Samsung device. It opened and validated v11, removed the password column, and verified row preservation, indexes, uniqueness and restrictive relationships using an isolated fixture. See the [connected verification report](CONNECTED_VERIFICATION_REPORT.md).
