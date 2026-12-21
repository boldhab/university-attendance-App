# ATT-09 administrator web foundation

## Scope and audit

The repository already contained an admin-web placeholder, a standalone projector, an Android administrator, Firebase emulator configuration and the schema v1 contract. ATT-01 established the component boundaries. ATT-02 established explicit demo environment isolation. ATT-09 fills the web placeholder without changing the Android app, projector, Firebase rules or hosting configuration.

The app uses Next.js App Router, React, strict TypeScript, Tailwind and locally maintained Radix-based shadcn/ui components. A dedicated npm lockfile and CI job keep web changes independent of Gradle.

## Requirements and evidence

| Requirement | Implementation and verification |
|---|---|
| Initialize admin-web, Next.js and strict TypeScript | Independent App Router package with route type generation, type checking and a production build. |
| Configure Tailwind, shadcn/ui and design tokens | Tailwind v4, shadcn registry configuration, semantic colors, typography, spacing, focus treatments and a Lucide icon set. |
| Integrate Firebase client and server SDKs safely | Lazy browser and server adapters with explicit demo mode, pinned loopback endpoints, rejected conflicting project settings and a compiled server-only boundary test. |
| Establish feature and data-access structure | Layout, feature modules, typed request/response schemas and Firebase adapters have separate responsibilities. Tests compare schema v1 enum values. |
| Implement responsive dashboard, sidebar and header | Desktop sidebar, tablet/mobile dialog drawer, active links, breadcrumb, preview account menu and notification space. |
| Implement tables, forms and reusable controls | Typed columns, sort, filter, search, pagination, row menus and table states. Zod form conventions cover inline errors, pending state and submission feedback. |
| Implement reusable feedback and overlays | Buttons, cards, badges, inputs, selects, checkboxes, dropdowns, dialogs, confirmation, toasts, tooltips, tabs, skeletons and loading, empty and error states. |
| Establish accessibility | Semantic navigation and forms, keyboard interaction, focus restoration, contrast tokens and automated WCAG A/AA checks. |
| Configure quality tools and documentation | ESLint, Prettier, Playwright, npm scripts, a web quality job, developer and environment documentation. |

[Original GitHub requirements](https://github.com/boldhab/university-attendance-App/issues/9)

## Security and ATT-10 handoff

The dashboard and management pages are public previews with no real data. The login fields are disabled and there is no sign-in action. The separately addressed component library uses synthetic fixtures and in-memory interactions. Neither the browser SDK nor Firebase Admin is imported by a live route. The Admin adapter is marked server-only and accepts only the existing demo environment. The preview needs no Firebase settings.

Before introducing protected functionality, ATT-10 must verify the Firebase session server-side, require active administrator authorization on every protected read and action, and implement logout, error handling and denied-route tests. ATT-11 through ATT-14 can then implement features behind the same boundary. [Application architecture](../../architecture/ARCHITECTURE.md) · [Setup and scripts](../../../admin-web/README.md)


## Verification on 11 December 2026

The locked versions include Next.js 16.5.1, React 19.3.1, Firebase 13.5.0 and Firebase Admin 14.6.0. Verification used Node 22.24.0 and Playwright's pinned headless Chromium.

| Command or check | Actual result |
|---|---|
| `npm ci --prefer-offline` | Passed on the final lockfile. npm reported zero vulnerabilities. |
| `npm run typecheck`, `npm run lint`, `npm run format:check` | All passed. ESLint reported zero errors or warnings. |
| `npm run build` | Passed and generated the dashboard, sign-in preview, all management destinations, and the component library. |
| `npm test` | 15 passed with no failures or skips. Covers environment guards, contract values, navigation, table and form interactions, modal behavior, status feedback and accessibility. |
| `npm run test:boundaries` | Passed. A temporary Next.js build rejected a client import of the actual Firebase Admin module. |
| Responsive review | Dashboard and navigation checked at 390, 768 and 1440 CSS pixels. Table and form accessibility also checked at 360 CSS pixels. |
| Accessibility | axe reported no violations in the tested WCAG A/AA scopes. The color-token test verified text, control border and focus-ring contrast. |
| Repository checks | Git whitespace check and redacted secret scans passed. The quality workflow parsed with the new web job and the existing jobs. |

The first browser run exposed a brand-label accessibility issue and two locator mismatches. The final suite passed after those corrections. The hosted workflow was not run in this local-only pass. Firebase adapter guards were exercised without connecting to a live Firebase emulator or project. No deployment, billing change, commit, push, or issue change occurred.

## Exact files and suggested manual commits

Run these from the repository root after reviewing the full diffs. The environment guide already contains uncommitted Firebase work, so stage the ATT-09 section separately if needed.

### `feat(admin-web): initialize the Attendify administration preview`

```bash
git add -- \
  admin-web/.env.example \
  admin-web/.gitignore \
  admin-web/.prettierignore \
  admin-web/README.md \
  admin-web/components.json \
  admin-web/eslint.config.mjs \
  admin-web/next.config.ts \
  admin-web/package-lock.json \
  admin-web/package.json \
  admin-web/playwright.config.ts \
  admin-web/postcss.config.mjs \
  'admin-web/src/app/(auth)/login/page.tsx' \
  'admin-web/src/app/(dashboard)/[section]/page.tsx' \
  'admin-web/src/app/(dashboard)/dashboard/page.tsx' \
  'admin-web/src/app/(dashboard)/error.tsx' \
  'admin-web/src/app/(dashboard)/layout.tsx' \
  'admin-web/src/app/(dashboard)/loading.tsx' \
  admin-web/src/app/layout.tsx \
  admin-web/src/app/not-found.tsx \
  admin-web/src/app/page.tsx \
  admin-web/src/app/preview/components/page.tsx \
  admin-web/src/app/preview/components/showcase.tsx \
  admin-web/src/components/common/data-table.tsx \
  admin-web/src/components/common/page.tsx \
  admin-web/src/components/common/pagination.tsx \
  admin-web/src/components/common/search-input.tsx \
  admin-web/src/components/common/validated-form.tsx \
  admin-web/src/components/layout/app-shell.tsx \
  admin-web/src/components/layout/brand.tsx \
  admin-web/src/components/ui/badge.tsx \
  admin-web/src/components/ui/button.tsx \
  admin-web/src/components/ui/card.tsx \
  admin-web/src/components/ui/checkbox.tsx \
  admin-web/src/components/ui/dialog.tsx \
  admin-web/src/components/ui/dropdown-menu.tsx \
  admin-web/src/components/ui/input.tsx \
  admin-web/src/components/ui/select.tsx \
  admin-web/src/components/ui/skeleton.tsx \
  admin-web/src/components/ui/sonner.tsx \
  admin-web/src/components/ui/tabs.tsx \
  admin-web/src/components/ui/tooltip.tsx \
  admin-web/src/config/navigation.ts \
  admin-web/src/features/auth/login-panel.tsx \
  admin-web/src/features/dashboard/dashboard.tsx \
  admin-web/src/lib/api/contracts.ts \
  admin-web/src/lib/firebase/admin.ts \
  admin-web/src/lib/firebase/client.ts \
  admin-web/src/lib/firebase/environment.ts \
  admin-web/src/lib/utils.ts \
  admin-web/src/lib/validation/preview-form.ts \
  admin-web/src/styles/globals.css \
  admin-web/src/types/schema.ts \
  admin-web/tests/components.spec.ts \
  admin-web/tests/environment.spec.ts \
  admin-web/tests/navigation.spec.ts \
  admin-web/tests/server-boundary.test.mjs \
  admin-web/tsconfig.json
```

### `ci(admin-web): document the foundation and add web quality checks`

```bash
git add -- \
  .github/workflows/quality.yml \
  docs/architecture/ARCHITECTURE.md \
  docs/development/DEVELOPMENT_GUIDE.md \
  docs/improvement/implementation/ATT-09-REPORT.md
git add -p -- docs/development/ENVIRONMENTS.md
```
