# Attendify classroom projector

The classroom projector shows a teacher-owned attendance session, a rotating QR code with a four-module quiet zone, the full manual attendance code on request, and separate session and credential timers. Pairing is separate from attendance submission.

## Run locally

From the repository root, use Node 22, Java 21 and the repository’s pinned Firebase CLI.

```bash
npm ci --prefix functions
npm --prefix functions run build
npm ci --prefix web-projector
npm --prefix web-projector run build
bash scripts/emulators.sh start
```

In another shell, run `ATTENDIFY_ENV=emulator node web-projector/server.mjs` and open `http://127.0.0.1:3210/`. Start or reopen a period-linked session on the demo teacher app. Tap **Pair projector**, enter the one-time value on the projector and select **Connect projector**. Select **Full screen** to maximize classroom readability. **Revoke projector** on the teacher screen immediately stops new projector reads. The screen clears on its next failed read or local deadline.

A pairing code expires within two minutes. One projector grant per session is supported. Re-pairing cancels the earlier grant. The browser retains that grant solely in an HttpOnly, SameSite Strict cookie, scoped to the projection API. Refreshing the page revalidates through the same cookie. Pairing, attendance and grant values should be kept out of URLs, logs and screenshots. For manual attendance, copy or enter the full displayed code and submit promptly. Typing a full code within 45 seconds can be difficult, especially with long session IDs.

## Verify locally

Run the browser suite from an otherwise idle demo emulator environment.

```bash
npm ci --prefix admin-web
npm --prefix web-projector run lint
npm --prefix web-projector run build
npm --prefix web-projector test
bash scripts/emulators.sh exec 'npm --prefix admin-web test -- --config=projector.playwright.config.ts --workers=1'
```

Playwright uses its installed Chromium by default. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to a compatible local Chromium executable if needed. Node serves only the allowlisted `dist/` assets. The QR module is bundled from the pinned [qrcode-generator release](https://github.com/kazuhikoarase/qrcode-generator/releases/tag/js2.0.4), with package integrity verified by the npm lockfile. There is no CDN script or external font request.

## Production prerequisites

The supplied launcher and trusted Functions are demo-only. A production deployment requires an approved same-origin HTTPS application server and routing for both projection POST operations to a reviewed backend. The static Firebase Hosting configuration serves only the static build and supplies the documented response headers, including HSTS. Before enabling real sessions, verify Secure cookies, HTTPS-only routing, HSTS at the final origin, correct Host and Origin validation, restricted backend access, rate limits, cache exclusion and that logs and analytics exclude bodies, cookie headers, sensitive response fields and URL queries. Verify these controls on the approved hosting path and confirm physical QR scan readability.
