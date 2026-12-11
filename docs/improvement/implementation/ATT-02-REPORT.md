# ATT-02 environment and credential isolation

Configured loopback Auth, Firestore, Functions and UI ports under the demo project. Added a separately packaged emulator Android variant with a synthetic client and startup project check. Existing debug and release use the original client file. Added explicit target validation and retained opt-in read-only inspection. Seeding requires both emulator mode and explicit confirmation for writes. Credential output uses owner-only, exclusively created files.

Tracked-file inspection found Firebase public client metadata. The existing local environment and generated password files matched ignore rules. Those files were not opened. Target tests cover valid demo, missing or conflicting settings, production writes, and automated live access. JSON and shell syntax checks passed. Runtime verification appears in the final report.

The Firebase CLI loaded Auth, Firestore, Functions and UI against the demo project. A fresh seed created 108 documents and 13 Auth accounts, and the validator returned success. The separately packaged APK assembled. Device connectivity is unverified. The redacted history scan passed with public Android client key exceptions limited to the Firebase JSON field. A working-tree scan reported a generic signature in the pre-existing, untracked GitHub milestone description. See the final report for review details.

## Stabilization

Added administrator, pending and inactive synthetic accounts and a read-only inspection workflow for attendance identifiers. Verified the demo Auth, Firestore and Functions services from the host and checked the APK environment separation. Connected Android startup, all role interactions and USB networking remain pending because ADB had no attached test device and this host lacks KVM. The [connected commands](../../development/ENVIRONMENTS.md#connected-verification) cover both device transports. See [stabilization results](FOUNDATION_VERIFICATION_REPORT.md).

Verified the generated USB host override and restored the default AVD host. Debug and release artifacts have no emulator host or cleartext override.

## Connected follow-up

VERIFIED for the supported local environment. USB reverse and the physical demo build reached Auth, Firestore and Functions in the demo project. The device environment and connected account tests passed using a fresh synthetic seed. The staging environment is separate future work. See the [connected verification report](CONNECTED_VERIFICATION_REPORT.md).
