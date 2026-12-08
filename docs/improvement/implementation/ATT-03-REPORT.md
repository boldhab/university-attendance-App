# ATT-03 Android baseline and CI

JDK Temurin 21.0.13.1 (`JAVA_HOME=/home/hab/jdk/java-21`), SDK platforms 34–36 and 37.0, Gradle 8.13, AGP 8.11.2 and Kotlin 2.0.21. Node was 24.18.0 and npm 11.16.0. The host has no attached ADB devices and exposes no `/dev/kvm`.

The baseline `./gradlew --version` passed with the existing local cache outside sandbox restrictions. `./gradlew --offline :app:assembleDebug :app:lintDebug :app:testDebugUnitTest` exited 1 after successful debug assembly. Android test lint model generation could not resolve uncached artifacts including Compose UI test and transitive AndroidX dependencies. Unit tests did not run in that invocation.

Replaced the sample arithmetic check and invalid package check with variant configuration smoke checks. Removed unused Compose instrumentation test dependencies. Added on-pull-request and main-branch local CI workflow checks with synthetic Android configuration, dependency caching, script tests, redacted scanning and uploaded reports. Workflow parsed as YAML. Required checks and branch protection can be configured later through repository settings. See the final report for subsequent build and test results.

Integrated lint exposed 12 existing errors after the dependency model became available. Targeted fixes corrected the CameraX opt-in, optional hardware declarations and NavBackStackEntry-keyed graph lookups. Debug lint then passed with 65 warnings and 4 hints. Debug and demo APK assembly and all five JVM tests succeeded. No connected instrumentation tests ran. The host has no attached device and the emulator acceleration check reports missing `/dev/kvm`.

The final combined command, `./gradlew --offline :app:assembleDebug :app:assembleEmulator :app:assembleEmulatorAndroidTest :app:lintDebug :app:testDebugUnitTest --continue`, exited 0. The instrumentation APK compiled after the public AndroidX artifacts were cached. The APK still requires a device or working AVD to execute its tests.

## Stabilization

Discovered Gradle's actual release, emulator JVM and connected test tasks. CI now includes release assembly and demo JVM test tasks, and the security job installs the scripts dependencies required by the inventory test. Checked YAML and used Node 22 for the local backend verification. See [command outcomes and totals](FOUNDATION_VERIFICATION_REPORT.md#verification-results).

The stabilization run passed debug and release lint, packaged debug, demo and instrumentation APKs, and passed seven debug and six demo JVM tests. Release packaging succeeded on a single-worker retry after a combined-run packaging failure.

## Connected follow-up

VERIFIED. The physical demo and instrumentation APKs built, and all three selected connected tests executed successfully. The stabilization pass remains the source for release, lint, JVM and hosted CI scope. See the [connected verification report](CONNECTED_VERIFICATION_REPORT.md).
