# ATT-16 schema and identifiers

Documented collections and identity fields, kept academic identifiers available, repaired report and correction matching for known legacy references, and rejected malformed attendance payloads and unsupported enum values. Existing Android scan writes already used UID. The seed's student UIDs and university IDs were already separate. Improved the inspector's canonical relationship and duplicate detection and added the candidate QR lookup index.

Synthetic Node tests cover canonical and legacy IDs, ambiguous ownership, duplicates and invalid data. JVM mapper and report identity tests are in the Android suite. Room index and foreign-key changes ship through ATT-17. Cloud cleanup remains separate. The cache cannot enforce every Firestore relationship because authenticated partial sync can observe a child before its parent.

Four JVM mapper and identifier tests passed. Three Node schema tests and a fresh emulator seed validation passed. The migrated SQLite tables, references and indexes matched the exported v11 schema. The cache still stores its existing academic student primary key and unique UID relationship, while attendance's wire `studentId` now has a documented UID meaning for new writes. Existing records retain their original references. Project-wide authorization of historical aliases and undocumented older data remain limited by schema evidence.

## Stabilization

The emulator-only inventory reports original document references without changing records. It separates missing, unknown, ambiguous and duplicate attendance identities, flags path/field disagreements and was tested on mixed and invalid synthetic fixtures. Reporting no longer assigns a known colliding UID/university identifier to a student. Review provenance for unresolved historical records before a production policy change. See [stabilization results](FOUNDATION_VERIFICATION_REPORT.md).

## Connected follow-up

PARTIALLY VERIFIED. Device checks confirmed UID-scoped attendance and teacher schedules. The v10→v11 Room test preserved both UID and university-ID attendance records, and the post-test synthetic inventory found zero findings. Production historical identity provenance remains open. See the [connected verification report](CONNECTED_VERIFICATION_REPORT.md).
