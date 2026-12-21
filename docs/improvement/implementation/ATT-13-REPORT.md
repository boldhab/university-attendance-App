# ATT-13 Academic management and course enrollment

## A. Executive summary

The administrator web app manages academic catalog records, calendar periods, student enrollments and teaching assignments through its trusted Firebase Admin server. A period-linked session requires a matching active assignment. ATT-06 can use explicit enrollment eligibility in its attendance transaction. This implementation operates only against the demo emulators.

## B. Audit and traceability

Before ATT-13, Firestore held departments, courses, schedules and academic account profiles. ATT-05 recognized optional section and period links without managing either catalog. Course and schedule queries used cohort or teacher ownership. Those queries provided display scope, with no student-course enrollment or academic calendar model. Android Room had legacy course and section entities and an existing section-to-course foreign key. Its local DAO reads did not represent authoritative enrollment. The ATT-04 and ATT-16 account boundaries, ATT-05 session lifecycle, ATT-09 design system and ATT-10 administrator sessions provided the starting point. The synthetic seed and inspection tools covered identity and attendance, with no validated enrollment or assignment relationships. [GitHub issue ATT-13](https://github.com/boldhab/university-attendance-App/issues/13)

| Requirement | Implementation | Evidence |
| --- | --- | --- |
| A–B Academic audit, model and identifiers | Catalog contract v1, UID-linked relationships, documented cohort versus calendar fields | Database documentation and schema contract |
| C–D Department and course management | Shared management table, create/edit/archive, course scope and unique codes | Web administrator emulator spec |
| E Academic year, semester and calendar | Year and semester definitions, bounded UTC dates, period edits, activation, close and archive | Web administrator emulator spec |
| F Sections | Department/course/period scope, immutable section identity and compatibility checks | Web administrator emulator spec |
| G–H Enrollment and assignments | UID selection, transactional uniqueness, terminal statuses, authorized teacher session starts | Web and Functions emulator specs |
| I Trusted boundaries | Opaque admin session, same-origin mutations, transaction-time authorization and owner queries | Rules and web administrator emulator specs |
| J Web | Eight guarded pages, shared form, table, search, filters, details and confirmation | Browser component and integration suites |
| K Android | Paged role-scoped projections, parent validation, schedule scope mapping and history | Android unit test and Functions emulator fixture |
| L ATT-06 integration | Transactional student eligibility and stable rejection codes | Functions emulator spec |
| M Verification | Integrated builds, tests and validation commands | Results below |

## C. Relationships

```text
departments ──< courses ──< course_sections
academic_years ──< academic_periods >── semesters
academic_periods ──< course_sections
students/{Firebase UID} ──< student_course_enrollments >── course + period + optional section
teachers/{Firebase UID} ──< teacher_course_assignments >── course + period + optional section
schedules ──< attendance_sessions ──< attendance_records
```

The global active period slot permits one active period. A finite UTC date window further constrains session starts. The student key is per course and period. The teacher key includes section, permitting a teacher to teach more than one section. Terminal relationships retain those keys. Changes to immutable scope require a different valid scope. Administrative notes are visible to the relationship owner through direct Firestore read access.

## D. Trusted operations

The administrator runtime uses strict schemas, authenticated same-origin requests, active canonical profile and role checks, and transactionally revalidates the administrator session. Transactions read referenced entities before writing and reserve code/scope keys or a single period-activation slot. Academic changes have actor, creation/update and, where applicable, terminal timestamps. The previously authorized ATT-05 session owner remains immutable. The session start checks assignment scope and status transactionally.

## E. Administrator pages

The routes are `/departments`, `/courses`, `/academic-years`, `/semesters`, `/academic-periods`, `/sections`, `/enrollment`, and `/teaching-assignments`. Relationship filters query Firestore. Full-text matching and sorting operate on the current server page of up to 100 records. Reference selectors use a bounded set of up to 500 options per field. The shared table provides smaller on-screen pages, and the cursor controls move between sets of server results.

## F. Android synchronization

The demo client follows the authorized relationship feed and constructs verified department, course and period objects before sections and dependent schedule filtering. Scope and terminal status survive mapping. This projection is held in memory and leaves Room and historical caches intact. Versioned discovery refreshes when the existing academic flows are collected. Persistent offline relationship caching, background refresh and broader synchronization are outside this change.

## G. File inventory

| Area | Files |
| --- | --- |
| Admin web | `admin-web/src/features/academic/{contracts.ts,management.tsx}`, `src/lib/admin/academic.ts`, protected section page, administrator API route and navigation |
| Firebase | `functions/src/{academics,index,sessions}.ts`, `firestore.rules`, `firestore.emulator.rules`, `firestore.indexes.json` |
| Android | Relationship model/mapper, academic repo interface and implementation, schedule/domain/DTO mappers, existing backend client |
| Verification | Browser academic spec and administrator logout regression, Functions and rules emulator specs, Android relationship test, schema validator and seed |
| Documentation | Database, business rules, schema contract, security, environment, Functions API contracts and this report |

## H. Verification results

| Check | Result |
| --- | --- |
| Functions TypeScript and policy checks | Passed. |
| Functions, inventory and Firestore rules emulators | The full run passed 25 of 26 tests. The remaining test used a fixture an earlier test had activated. After selecting the inactive fixture, the complete academic session, assignment, eligibility and projection test passed on fresh emulators. A second full run confirmed the corrected test before the command session ended without a retained suite total. |
| Local schema and environment scripts | Three suites passed. Both rules files match and both versioned JSON files parse. |
| Secret scanning | No findings in the isolated ATT-13 source scan. Repository source scanning also flagged one unchanged milestone description in `scripts/github/milestones.json`. |
| Web production build and lint | Webpack build, integrated TypeScript check and ESLint passed. The default Turbopack build could not bind its CSS worker port in this environment. The verification build used a temporary Next.js configuration to use the TypeScript compiler API. The original configuration was restored. |
| Playwright | All 23 tests passed against fresh Auth and Firestore emulators. The academic test covers concurrent uniqueness, assignment and enrollment validation, activation, UI create/search/details/archive, and historical record preservation. The earlier run exposed two UI locator timing and labeling issues. Both were corrected in the test suite. |
| Firebase Admin bundle boundary | The existing Next.js build test passed. A client component cannot import the Firebase Admin module. |
| Demo fixture validation | Seeded 188 Firestore documents and 16 synthetic accounts. Read-only schema verification and attendance inventory passed. The repeated seed created zero records and accounts. |
| Android | Debug, emulator and unsigned release APKs built. All 15 debug and 14 emulator unit tests passed. The existing Room schema remained unchanged. |
| Whitespace | `git diff --check` passed. |

## I. Historical compatibility and security

Every archive and terminal action updates the selected document. Existing attendance and schedule records keep their IDs and prior references. New work cannot target archived parents. Legacy courses may still use the earlier periodless session start path, while the ATT-06 eligibility boundary requires a period and a verified enrollment. Legacy course/schedule catalog reads remain cohort or ownership scoped. Explicit enrollment and assignment records expose only the active owner’s documents and the administrator read scope.

## J. Remaining limitations

Legacy relationships have no automatic backfill. Schedule authoring and teacher onboarding remain separate from academic catalog and assignment management. Archive policy retains current catalog names by reference, so historical output can show the latest name. The current UI uses bounded reference lists and page-local search. Calendar activation is university-wide and exclusive. Room did not change under ATT-13.

## K. Suggested manual commits

1. Add academic contracts, transaction validation, rules, and trusted session/eligibility integration.
2. Add guarded administrator management pages and browser coverage.
3. Add Android relationship mapping, emulator fixture and validation, and documentation.

## L. Local completion status

The local acceptance checks passed across the recorded runs. Changes are in the existing working tree for review. All Firebase data writes were confined to the demo emulators.

## M. ATT-06 readiness

Read the authoritative session snapshot in the future attendance transaction, verify it with `requireOpenSession`, and pass it to `requireEnrollmentEligibility` before any transaction writes. Use the verified caller UID. Treat the returned enrollment ID as the proof of the matched scope. ATT-06 owns the actual attendance write, replay policy, and attendance-specific safeguards.
