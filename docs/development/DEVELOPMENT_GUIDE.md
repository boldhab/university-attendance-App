# Development guide

Open `Attendify/` in Android Studio and use JDK 21, the Gradle wrapper, and Android SDK 36. Use the documented demo environment for feature work and synthetic fixtures for automated testing. Scripts, projector, future administrator web and backend live at the repository root.

Run `./gradlew :app:assembleDebug :app:lintDebug :app:testDebugUnitTest` from `Attendify/`. Run connected checks against an authorized test device and the demo variant.

Keep Kotlin repository boundaries explicit and use suspend functions and cancellable coroutines for I/O. Follow Kotlin formatting conventions, use typed domain values and give failures actionable information. Future TypeScript code should use strict typing and validate request data at its boundary. Document architecture decisions, accepted limitations and migration behavior alongside the change. Record actual test commands and outcomes in a pull request.

Keep service-account keys, signing keys, local settings and test credentials outside tracked files. Use synthetic records in local development. Treat schema changes as compatibility work, preserve valid history and require deliberate review before cloud administration.

See [Firebase environments](ENVIRONMENTS.md) for demo builds, fixtures and credential handling.
