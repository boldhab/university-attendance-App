# Development guide

Open `Attendify/` in Android Studio and use JDK 21, the Gradle wrapper, and Android SDK 36. Use the documented demo environment for feature work and synthetic fixtures for automated testing. Scripts, projector, administrator web and backend live at the repository root.

Run `./gradlew :app:assembleDebug :app:lintDebug :app:testDebugUnitTest` from `Attendify/`. Run connected checks against an authorized test device and the demo variant.

Keep Kotlin repository boundaries explicit and use suspend functions and cancellable coroutines for I/O. Follow Kotlin formatting conventions, use typed domain values and give failures actionable information. Future TypeScript code should use strict typing and validate request data at its boundary. Document architecture decisions, accepted limitations and migration behavior alongside the change. Record actual test commands and outcomes in a pull request.

Keep service-account keys, signing keys, local settings and test credentials outside tracked files. Use synthetic records in local development. Treat schema changes as compatibility work, preserve valid history and require deliberate review before cloud administration.

See [Firebase environments](ENVIRONMENTS.md) for demo builds, fixtures and credential handling.

## Administrator web

From `admin-web/`, run `npm ci` and `npm run dev -- --hostname 127.0.0.1` using Node 22 or 24. The web CI job runs type checking, lint, formatting, the production build, Playwright and the server-only boundary test independently of Android. [Admin web commands](../../admin-web/README.md#local-development)


For Android attendance testing, start a period-linked session from the demo teacher dashboard, open its QR display, wait for rotation and try the manual refresh action. The student scanner and manual entry use the same full code. To test a lost confirmation, repeat the original input after rotating as the teacher and verify the prior receipt and single recorded attendance. Pair the authorized classroom display using the [projector guide](../../web-projector/README.md).
