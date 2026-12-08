# ATTENDIFY — DEVELOPMENT BACKLOG

## 1. Project Overview

**Project Name:** Attendify — University Attendance Management System

**GitHub Repository:** boldhab/university-attendance-App

**Total Issues:** 30

**Total Milestones:** 7

**Objective:** Transform the existing Attendify application into a secure, reliable, scalable, maintainable and professional university attendance management system.

This backlog consolidates the original 75 development issues into 30 comprehensive issues without removing planned functionality or improvements.

## 2. Target System Architecture

The system will consist of four major components:

### Mobile Application

- Student module.
- Teacher module.
- Kotlin.
- Jetpack Compose.
- Material 3.
- Room database.
- MVVM architecture.
- Kotlin Coroutines and StateFlow.

### Administrator Web Application

- Next.js.
- TypeScript.
- Tailwind CSS.
- shadcn/ui.
- Firebase integration.
- Responsive administrator dashboard.
- Complete academic and user management.

### Backend

- Firebase Authentication.
- Firebase Firestore.
- Trusted backend operations.
- Role-based access control.
- Server-side business logic.
- Transactional attendance processing.
- Firebase Cloud Functions or an approved alternative.

### Web Projector

- Classroom QR code projection.
- Dynamic QR token display.
- Session countdown.
- Secure session synchronization.

### Architectural Requirements

- Administrator functionality must migrate from Android to the web.
- Android must primarily serve students and teachers.
- All applications must share authoritative backend data.
- Sensitive business operations must use trusted server-side validation.
- The mobile administrator module must remain available until its web replacement achieves functional parity and passes acceptance testing.
- Existing database records must be preserved.
- Firebase billing must not be enabled without explicit approval.

## 3. Priority Definitions

- P0: Critical security, data integrity or core functionality.
- P1: High-priority functionality or architectural improvement.
- P2: Medium-priority feature or user experience improvement.

## 4. GitHub Labels

Create or reuse the following labels:

- priority:P0
- priority:P1
- priority:P2
- mobile
- admin-web
- backend
- database
- security
- bug
- enhancement
- refactor
- architecture
- testing
- documentation
- ui-ux
- devops
- projector
- performance
- accessibility

Preserve all unrelated existing GitHub labels.

## 5. Development Milestones

| Milestone | Name | Issues |
|---|---|---|
| M1 | Project Foundation | ATT-01 to ATT-03 |
| M2 | Core Attendance and Security | ATT-04 to ATT-08 |
| M3 | Administrator Web Application | ATT-09 to ATT-15 |
| M4 | Database and Architecture | ATT-16 to ATT-19 |
| M5 | Mobile Application Modernization | ATT-20 to ATT-23 |
| M6 | Advanced Features | ATT-24 to ATT-27 |
| M7 | Testing, Deployment and Documentation | ATT-28 to ATT-30 |

---

# MILESTONE 1 — PROJECT FOUNDATION

## [ATT-01] Establish Project Structure, Architecture and Development Standards

**Priority:** P1

**Labels:** architecture, documentation, refactor

**Milestone:** M1 — Project Foundation

### Description

Organize Attendify into a maintainable multi-application repository and establish professional software engineering standards.

### Implementation Tasks

- [ ] Establish monorepo structure.
- [ ] Separate mobile, administrator web, backend and projector components.
- [ ] Organize database management scripts.
- [ ] Establish documentation directories.
- [ ] Document functional requirements.
- [ ] Document non-functional requirements.
- [ ] Document system architecture.
- [ ] Document database relationships.
- [ ] Document attendance business rules.
- [ ] Document role-based permission requirements.
- [ ] Establish Git branch naming conventions.
- [ ] Establish commit message conventions.
- [ ] Create GitHub issue templates.
- [ ] Create pull request templates.
- [ ] Document development and contribution guidelines.

### Acceptance Criteria

- [ ] Repository components are clearly separated.
- [ ] Existing Android application builds successfully.
- [ ] System architecture is documented.
- [ ] Development standards are documented.
- [ ] Issue and pull request templates are available.
- [ ] Existing functionality remains unaffected.

### Dependencies

None.

---

## [ATT-02] Configure Development Environments and Secure Credentials

**Priority:** P0

**Labels:** security, database, devops

**Milestone:** M1 — Project Foundation

### Description

Establish isolated development and staging environments while protecting sensitive Firebase credentials.

### Implementation Tasks

- [ ] Configure Firebase Emulator Suite.
- [ ] Configure Authentication Emulator.
- [ ] Configure Firestore Emulator.
- [ ] Configure backend emulators where required.
- [ ] Separate development, staging and production environments.
- [ ] Configure environment-specific Firebase settings.
- [ ] Protect Firebase service account credentials.
- [ ] Secure generated test account passwords.
- [ ] Configure environment variables.
- [ ] Create `.env.example` files.
- [ ] Update `.gitignore`.
- [ ] Implement secret scanning.
- [ ] Verify Firebase project IDs before database operations.
- [ ] Prevent accidental writes to production databases.
- [ ] Document environment setup.

### Acceptance Criteria

- [ ] Local development operates independently from the live database.
- [ ] Sensitive credentials are not tracked by Git.
- [ ] Emulator configuration is reproducible.
- [ ] Environment variables are validated.
- [ ] Database scripts verify their target environment.
- [ ] No Firebase billing changes are made without approval.

### Dependencies

ATT-01.

---

## [ATT-03] Establish Baseline Build, Testing and Continuous Integration

**Priority:** P1

**Labels:** testing, devops

**Milestone:** M1 — Project Foundation

### Description

Establish a verified application baseline before introducing major architectural and functional improvements.

### Implementation Tasks

- [ ] Verify Java and Gradle configuration.
- [ ] Verify Android SDK configuration.
- [ ] Execute Android debug builds.
- [ ] Execute Android lint checks.
- [ ] Execute existing automated tests.
- [ ] Correct invalid template tests.
- [ ] Document existing build failures.
- [ ] Document existing test failures.
- [ ] Establish baseline application behavior.
- [ ] Configure initial GitHub Actions workflows.
- [ ] Establish pull request quality checks.
- [ ] Document reproducible build commands.

### Acceptance Criteria

- [ ] Android builds successfully or existing blockers are documented.
- [ ] Baseline test results are recorded.
- [ ] Invalid template tests are corrected.
- [ ] Initial CI workflows are available.
- [ ] Build instructions are reproducible.

### Dependencies

ATT-01, ATT-02.

---

# MILESTONE 2 — CORE ATTENDANCE AND SECURITY

## [ATT-04] Implement Trusted Backend and Role-Based Security

**Priority:** P0

**Labels:** backend, security, database

**Milestone:** M2 — Core Attendance and Security

### Description

Move sensitive business operations away from untrusted clients and enforce proper authentication and authorization.

### Implementation Tasks

- [ ] Design trusted backend architecture.
- [ ] Define backend operation contracts.
- [ ] Implement authenticated backend endpoints.
- [ ] Implement secure Firestore rules.
- [ ] Implement administrator permissions.
- [ ] Implement teacher permissions.
- [ ] Implement student permissions.
- [ ] Restrict pending accounts.
- [ ] Restrict inactive accounts.
- [ ] Prevent privilege escalation.
- [ ] Prevent unauthorized role changes.
- [ ] Protect private user information.
- [ ] Restrict public registration to pending students.
- [ ] Prevent unauthorized account approval.
- [ ] Align Firestore queries with security rules.
- [ ] Implement least-privilege access.
- [ ] Evaluate backend hosting and billing requirements.
- [ ] Implement authorization tests using Firebase Emulator Suite.

### Acceptance Criteria

- [ ] Sensitive operations are controlled by trusted authorization.
- [ ] Unauthorized access is rejected.
- [ ] Students cannot assign themselves privileged roles.
- [ ] Teachers cannot access unrelated private records.
- [ ] Pending and inactive accounts have restricted access.
- [ ] Security rule tests pass.
- [ ] No backend or security rule deployment occurs without approval.

### Dependencies

ATT-02, ATT-03, ATT-16.

---

## [ATT-05] Fix Attendance Session Ownership and Lifecycle

**Priority:** P0

**Labels:** backend, mobile, security, bug

**Milestone:** M2 — Core Attendance and Security

### Description

Correct attendance session creation, ownership, expiration and closing behavior.

The existing global session deactivation behavior must be replaced with correctly scoped operations.

### Implementation Tasks

- [ ] Analyze existing attendance session management.
- [ ] Replace global `deactivateAllSessions()` behavior.
- [ ] Restrict session creation to assigned teachers.
- [ ] Validate schedule ownership.
- [ ] Restrict session modification to authorized owners.
- [ ] Restrict session closing to authorized owners.
- [ ] Support simultaneous sessions from different teachers.
- [ ] Implement server-side expiration validation.
- [ ] Validate session start times.
- [ ] Validate session duration.
- [ ] Define maximum permitted session duration.
- [ ] Remove dependence on teacher UI lifecycle for expiration enforcement.
- [ ] Implement reliable session status management.
- [ ] Handle already closed and expired sessions.
- [ ] Implement safe session creation and closing retries.

### Acceptance Criteria

- [ ] Teacher A cannot close Teacher B's session.
- [ ] Starting one teacher's session does not deactivate another teacher's session.
- [ ] Multiple teachers can conduct independent sessions.
- [ ] Expired sessions reject attendance.
- [ ] Session expiration does not depend on the teacher keeping the application open.
- [ ] Session lifecycle tests pass.

### Dependencies

ATT-04, ATT-16.

---

## [ATT-06] Implement Secure Attendance Recording and Fraud Prevention

**Priority:** P0

**Labels:** security, backend, database, mobile

**Milestone:** M2 — Core Attendance and Security

### Description

Ensure that attendance records are valid, authorized and recorded exactly once per student per session.

### Implementation Tasks

- [ ] Validate authenticated student identity.
- [ ] Validate student account approval.
- [ ] Validate active account status.
- [ ] Validate student enrollment.
- [ ] Validate attendance session existence.
- [ ] Validate attendance session activity.
- [ ] Validate session expiration.
- [ ] Validate attendance codes or tokens.
- [ ] Standardize attendance record identity.
- [ ] Implement deterministic attendance record IDs.
- [ ] Implement atomic duplicate prevention.
- [ ] Implement atomic session capacity enforcement.
- [ ] Handle concurrent attendance submissions.
- [ ] Implement safe retry and idempotency behavior.
- [ ] Prevent unauthorized direct attendance writes.
- [ ] Separate private QR credentials from public session metadata.
- [ ] Prevent students from directly retrieving private QR credentials.
- [ ] Preserve historical attendance compatibility.
- [ ] Validate eligibility before recording attendance.
- [ ] Implement structured attendance rejection responses.

### Acceptance Criteria

- [ ] Only authenticated, active and eligible students can mark attendance.
- [ ] A student can have only one authoritative attendance record per session.
- [ ] Duplicate concurrent submissions cannot create duplicate records.
- [ ] Session capacity cannot be exceeded.
- [ ] Expired and inactive sessions reject attendance.
- [ ] Historical records remain accessible.
- [ ] Unauthorized direct attendance writes are rejected.
- [ ] Backend transaction and concurrency tests pass.

### Dependencies

ATT-04, ATT-05, ATT-16, and the enrollment data model under ATT-13.

---

## [ATT-07] Implement Rotating QR Tokens and Secure Web Projector

**Priority:** P1

**Labels:** security, projector, mobile, backend, enhancement

**Milestone:** M2 — Core Attendance and Security

### Description

Replace static attendance codes with secure, short-lived tokens and modernize the classroom projector.

### Implementation Tasks

- [ ] Replace static QR attendance codes.
- [ ] Implement server-generated rotating QR tokens.
- [ ] Implement secure token validation.
- [ ] Implement token expiration.
- [ ] Implement QR refresh functionality.
- [ ] Implement automatic QR rotation.
- [ ] Secure manual attendance code entry.
- [ ] Prevent unauthorized retrieval of session credentials.
- [ ] Modernize the web projector interface.
- [ ] Improve QR readability on classroom displays.
- [ ] Synchronize projector countdown with authoritative session state.
- [ ] Handle expired projection sessions.
- [ ] Avoid unnecessary exposure of credentials through URL parameters.
- [ ] Review and correct countdown initialization problems.
- [ ] Implement Content Security Policy.
- [ ] Implement appropriate HTTP security headers.
- [ ] Secure third-party JavaScript dependencies.
- [ ] Implement Subresource Integrity where applicable.
- [ ] Test projector behavior under network failures.

### Acceptance Criteria

- [ ] QR tokens rotate automatically.
- [ ] Expired and invalid tokens are rejected.
- [ ] QR refresh functionality works.
- [ ] Projector countdown reflects authoritative session state.
- [ ] Private credentials are not unnecessarily exposed.
- [ ] Appropriate web security headers are configured.
- [ ] Projector and token validation tests pass.

### Dependencies

ATT-04, ATT-05, ATT-06.

---

## [ATT-08] Fix Attendance Calculation, Error Handling and Write Reliability

**Priority:** P0

**Labels:** bug, database, backend, mobile

**Milestone:** M2 — Core Attendance and Security

### Description

Ensure reliable attendance write confirmation and consistent attendance statistics across all applications.

### Implementation Tasks

- [ ] Remove silent exception swallowing.
- [ ] Implement structured operation results.
- [ ] Distinguish local persistence from server-confirmed attendance.
- [ ] Prevent false attendance success messages.
- [ ] Implement meaningful user-facing errors.
- [ ] Handle Firestore write failures.
- [ ] Handle network failures.
- [ ] Implement safe retry behavior.
- [ ] Preserve coroutine cancellation.
- [ ] Centralize attendance percentage calculation.
- [ ] Define Present, Absent and Permission status behavior.
- [ ] Correct permitted absence calculations.
- [ ] Handle unfinished sessions correctly.
- [ ] Define zero-session attendance behavior.
- [ ] Standardize report calculation policies.
- [ ] Test attendance calculations and write failures.

### Acceptance Criteria

- [ ] Failed writes never display confirmed success.
- [ ] Network failures are communicated clearly.
- [ ] Attendance statistics are consistent across student, teacher and administrator reports.
- [ ] Permission and absence calculations follow documented policies.
- [ ] Business logic and failure-handling tests pass.

### Dependencies

ATT-05, ATT-06, ATT-16.

---

# MILESTONE 3 — ADMINISTRATOR WEB APPLICATION

## [ATT-09] Initialize Administrator Web Application and Design System

**Priority:** P1

**Labels:** admin-web, ui-ux, enhancement, architecture

**Milestone:** M3 — Administrator Web Application

### Description

Create a modern, responsive administrator web application to replace mobile-based administration.

### Implementation Tasks

- [ ] Create the `admin-web/` application.
- [ ] Initialize Next.js.
- [ ] Configure TypeScript.
- [ ] Configure Tailwind CSS.
- [ ] Configure shadcn/ui.
- [ ] Integrate Firebase client SDK.
- [ ] Configure secure server-side Firebase integration.
- [ ] Establish feature-based architecture.
- [ ] Establish reusable service and data-access layers.
- [ ] Implement responsive dashboard layout.
- [ ] Implement sidebar navigation.
- [ ] Implement header navigation.
- [ ] Implement reusable data tables.
- [ ] Implement reusable forms.
- [ ] Implement reusable dialogs.
- [ ] Implement reusable buttons and cards.
- [ ] Implement loading states.
- [ ] Implement empty states.
- [ ] Implement error states.
- [ ] Establish typography and color standards.
- [ ] Establish accessibility standards.
- [ ] Configure linting and formatting.

### Acceptance Criteria

- [ ] Administrator web application builds successfully.
- [ ] Dashboard layout is responsive.
- [ ] Reusable design components are available.
- [ ] Firebase configuration is environment-specific.
- [ ] Private credentials remain server-side.
- [ ] Project structure is documented.

### Dependencies

ATT-01, ATT-02.

---

## [ATT-10] Implement Administrator Authentication, Dashboard and Settings

**Priority:** P0

**Labels:** admin-web, security, backend

**Milestone:** M3 — Administrator Web Application

### Description

Implement secure administrator authentication, protected management routes and the primary administration dashboard.

### Implementation Tasks

- [ ] Implement administrator login.
- [ ] Implement administrator logout.
- [ ] Implement password recovery.
- [ ] Implement secure authentication session handling.
- [ ] Implement protected routes.
- [ ] Protect administrative backend endpoints.
- [ ] Implement server-side role validation.
- [ ] Restrict access to active administrators.
- [ ] Prevent student and teacher access to administrative operations.
- [ ] Implement total student statistics.
- [ ] Implement total teacher statistics.
- [ ] Implement department and course statistics.
- [ ] Implement attendance overview.
- [ ] Implement attendance trend charts.
- [ ] Implement recent activity display.
- [ ] Implement administrator profile management.
- [ ] Implement password changes.
- [ ] Implement institution-level settings.
- [ ] Implement settings validation.
- [ ] Handle session expiration and unauthorized access.

### Acceptance Criteria

- [ ] Only active administrators can access administrative functionality.
- [ ] Direct URL access cannot bypass authorization.
- [ ] Administrative backend operations verify permissions.
- [ ] Dashboard statistics reflect actual database records.
- [ ] Administrator profile and settings operations work correctly.
- [ ] Authentication tests pass.

### Dependencies

ATT-04, ATT-09.

---

## [ATT-11] Implement Student Management and Approval System

**Priority:** P1

**Labels:** admin-web, database, security, enhancement

**Milestone:** M3 — Administrator Web Application

### Description

Migrate the complete student administration and account approval workflow from Android to the administrator web application.

### Implementation Tasks

- [ ] Implement student listing.
- [ ] Implement student search.
- [ ] Implement student filtering.
- [ ] Implement student pagination.
- [ ] Implement student profile viewing.
- [ ] Implement student profile editing.
- [ ] Implement pending registration review.
- [ ] Implement student approval.
- [ ] Implement student rejection.
- [ ] Implement student activation.
- [ ] Implement student deactivation.
- [ ] Implement department assignment.
- [ ] Implement academic year assignment.
- [ ] Implement semester and section assignment.
- [ ] Validate student information.
- [ ] Preserve university student identifiers.
- [ ] Preserve historical attendance records.
- [ ] Synchronize account changes with Android.
- [ ] Prevent unauthorized approval and status changes.

### Acceptance Criteria

- [ ] Administrators can manage the student account lifecycle.
- [ ] Pending registrations can be reviewed.
- [ ] Approval and deactivation changes reflect on mobile.
- [ ] Student academic assignments remain valid.
- [ ] Historical attendance records are preserved.
- [ ] Unauthorized student management operations are rejected.

### Dependencies

ATT-04, ATT-09, ATT-10, ATT-16, and the academic data model under ATT-13.

---

## [ATT-12] Implement Teacher Management and Secure Account Provisioning

**Priority:** P0

**Labels:** admin-web, backend, security, enhancement

**Milestone:** M3 — Administrator Web Application

### Description

Implement teacher administration and secure server-side teacher account creation.

### Implementation Tasks

- [ ] Implement teacher listing.
- [ ] Implement teacher search and filtering.
- [ ] Implement teacher pagination.
- [ ] Implement teacher profile viewing.
- [ ] Implement teacher profile editing.
- [ ] Implement server-side teacher account creation.
- [ ] Validate teacher information.
- [ ] Synchronize Firebase Authentication and Firestore profiles.
- [ ] Implement department assignment.
- [ ] Implement course assignment.
- [ ] Implement teacher activation.
- [ ] Implement teacher deactivation.
- [ ] Prevent teacher creation from replacing the administrator authentication session.
- [ ] Handle partial account creation failures.
- [ ] Prevent duplicate teacher accounts.
- [ ] Implement secure account invitation or password setup.
- [ ] Preserve historical teacher and attendance records.
- [ ] Restrict teacher provisioning to authorized administrators.

### Acceptance Criteria

- [ ] Administrators can securely create teacher accounts.
- [ ] Administrator login remains active during teacher creation.
- [ ] Authentication and Firestore profiles remain consistent.
- [ ] Teacher assignments appear correctly on mobile.
- [ ] Partial failures have safe recovery behavior.
- [ ] Unauthorized teacher creation is rejected.

### Dependencies

ATT-04, ATT-09, ATT-10, ATT-16, and the academic data model under ATT-13.

---

## [ATT-13] Implement Academic Management and Course Enrollment

**Priority:** P1

**Labels:** admin-web, database, backend, enhancement

**Milestone:** M3 — Administrator Web Application

### Description

Implement comprehensive management of university academic structures and explicit student-course enrollment.

### Implementation Tasks

- [ ] Implement department creation.
- [ ] Implement department listing.
- [ ] Implement department editing.
- [ ] Implement safe department archiving.
- [ ] Implement course creation.
- [ ] Implement course listing.
- [ ] Implement course editing.
- [ ] Implement safe course archiving.
- [ ] Implement missing academic data editing functionality.
- [ ] Implement academic year management.
- [ ] Implement semester management.
- [ ] Implement academic calendar configuration.
- [ ] Implement section management.
- [ ] Implement explicit student-course enrollment.
- [ ] Implement teacher-course assignments.
- [ ] Implement academic relationship validation.
- [ ] Prevent duplicate academic records where appropriate.
- [ ] Prevent unsafe deletion of referenced records.
- [ ] Preserve historical academic periods.
- [ ] Synchronize academic changes with mobile applications.
- [ ] Integrate authoritative enrollment with attendance eligibility validation.

### Acceptance Criteria

- [ ] Administrators can manage departments, courses, academic periods and sections.
- [ ] Students can be enrolled in appropriate courses.
- [ ] Teachers can be assigned appropriate courses.
- [ ] Invalid academic relationships are rejected.
- [ ] Existing historical academic and attendance records remain valid.
- [ ] Attendance eligibility uses authoritative enrollment data.

### Dependencies

ATT-04, ATT-09, ATT-10, ATT-16.

---

## [ATT-14] Implement Class Scheduling and Attendance Reporting

**Priority:** P1

**Labels:** admin-web, backend, database, enhancement

**Milestone:** M3 — Administrator Web Application

### Description

Implement centralized class scheduling and comprehensive university attendance reporting.

### Implementation Tasks

- [ ] Implement class schedule creation.
- [ ] Implement schedule listing.
- [ ] Implement schedule editing.
- [ ] Implement safe schedule cancellation or archiving.
- [ ] Assign teachers to schedules.
- [ ] Assign courses to schedules.
- [ ] Assign student groups and sections.
- [ ] Configure class days and times.
- [ ] Validate schedule time ranges.
- [ ] Implement teacher schedule conflict detection.
- [ ] Implement student-group schedule conflict detection.
- [ ] Implement schedule searching and filtering.
- [ ] Implement attendance reports by student.
- [ ] Implement attendance reports by teacher.
- [ ] Implement attendance reports by course.
- [ ] Implement attendance reports by department.
- [ ] Implement attendance reports by semester.
- [ ] Implement date-range filtering.
- [ ] Implement report pagination.
- [ ] Implement attendance trend analytics.
- [ ] Implement authorized manual attendance corrections.
- [ ] Synchronize schedule changes with Android.
- [ ] Preserve historical schedule relationships.

### Acceptance Criteria

- [ ] Administrators can create and manage class schedules.
- [ ] Invalid or conflicting schedules are rejected.
- [ ] Schedule changes appear on mobile.
- [ ] Attendance reports use authoritative data.
- [ ] Filtering and pagination work correctly.
- [ ] Manual attendance corrections require authorization.
- [ ] Reports follow the shared attendance calculation policy.

### Dependencies

ATT-08, ATT-10, ATT-11, ATT-12, ATT-13.

---

## [ATT-15] Migrate and Retire the Mobile Administrator Module

**Priority:** P1

**Labels:** admin-web, mobile, refactor

**Milestone:** M3 — Administrator Web Application

### Description

Complete the migration of administrator functionality from Android to the dedicated web application.

### Implementation Tasks

- [ ] Inventory all existing mobile administrator features.
- [ ] Compare every mobile administrator feature with its web equivalent.
- [ ] Verify functional parity.
- [ ] Validate administrator web workflows.
- [ ] Verify secure teacher account provisioning.
- [ ] Verify student approval workflows.
- [ ] Verify academic management functionality.
- [ ] Verify scheduling functionality.
- [ ] Verify administrator attendance reports.
- [ ] Preserve existing academic and attendance records.
- [ ] Remove administrator-specific Android dashboard screens.
- [ ] Remove obsolete administrator ViewModels.
- [ ] Remove obsolete administrator dependencies.
- [ ] Refactor shared profile functionality.
- [ ] Remove administrator-specific mobile navigation.
- [ ] Provide an administrator web access message or link.
- [ ] Verify student and teacher navigation after removal.
- [ ] Execute Android regression testing.

### Acceptance Criteria

- [ ] All required administrator functionality is available on the web.
- [ ] Administrator web acceptance tests pass before removal.
- [ ] Android exclusively serves students and teachers.
- [ ] Student and teacher functionality remains operational.
- [ ] Historical data is preserved.
- [ ] Regression tests pass after removal.

### Dependencies

ATT-09 through ATT-14 and administrator web acceptance testing under ATT-28.

---

# MILESTONE 4 — DATABASE AND ARCHITECTURE

## [ATT-16] Standardize Database Schema, Identifiers and Constraints

**Priority:** P0

**Labels:** database, refactor, security, architecture

**Milestone:** M4 — Database and Architecture

### Description

Establish a consistent and reliable data model across Android, administrator web and backend applications.

### Implementation Tasks

- [ ] Analyze existing Room entities.
- [ ] Analyze Firestore document schemas.
- [ ] Analyze DTOs and domain models.
- [ ] Standardize Firebase UID usage.
- [ ] Preserve university student identifiers.
- [ ] Preserve academic teacher identifiers where applicable.
- [ ] Standardize attendance record references.
- [ ] Resolve studentId and userId inconsistencies.
- [ ] Correct inconsistent DTOs.
- [ ] Correct inconsistent entity mappers.
- [ ] Standardize enum serialization.
- [ ] Reject unsupported enum values appropriately.
- [ ] Resolve section model inconsistencies.
- [ ] Implement appropriate Room foreign keys.
- [ ] Implement database uniqueness constraints.
- [ ] Implement appropriate Room indexes.
- [ ] Implement appropriate Firestore indexes.
- [ ] Document authoritative identifier conventions.
- [ ] Update database seed scripts.
- [ ] Update database validation scripts.
- [ ] Plan safe migration of legacy references.
- [ ] Preserve all valid historical records.
- [ ] Implement schema and relationship validation tests.

### Acceptance Criteria

- [ ] All components follow consistent identifier conventions.
- [ ] Attendance records reference authoritative student identities.
- [ ] University identifiers remain available.
- [ ] Invalid references are prevented where enforceable.
- [ ] Database indexes support common queries.
- [ ] Valid historical records remain compatible.
- [ ] Database schemas are documented.

### Dependencies

ATT-02, ATT-03.

---

## [ATT-17] Implement Safe Room Migrations and Remove Obsolete Password Storage

**Priority:** P0

**Labels:** mobile, database, security

**Milestone:** M4 — Database and Architecture

### Description

Protect local data during application upgrades and eliminate unnecessary local password storage.

### Implementation Tasks

- [ ] Analyze the existing Room database version.
- [ ] Analyze historical database schemas.
- [ ] Remove destructive migration fallbacks.
- [ ] Enable Room schema export.
- [ ] Implement versioned database migrations.
- [ ] Define supported database upgrade paths.
- [ ] Remove obsolete password columns.
- [ ] Remove local password-based authentication queries.
- [ ] Remove obsolete password-related DAO methods.
- [ ] Ensure Firebase remains the authentication authority.
- [ ] Implement migration tests.
- [ ] Verify compatibility with existing installations.
- [ ] Validate existing cached data after migration.
- [ ] Document recovery procedures for unsupported migrations.

### Acceptance Criteria

- [ ] Supported database upgrades preserve local data.
- [ ] Passwords are no longer stored in Room.
- [ ] Obsolete local authentication logic is removed.
- [ ] Migration tests pass.
- [ ] Existing Android installations can upgrade safely.

### Dependencies

ATT-03, ATT-16.

---

## [ATT-18] Refactor Firestore and Room Synchronization

**Priority:** P1

**Labels:** database, mobile, refactor, bug, performance

**Milestone:** M4 — Database and Architecture

### Description

Improve the reliability, correctness and performance of local and remote database synchronization.

### Implementation Tasks

- [ ] Analyze existing synchronization architecture.
- [ ] Correct Firestore listener lifecycle management.
- [ ] Replace unstructured coroutine scopes.
- [ ] Implement proper cancellation.
- [ ] Ensure listeners are removed when no longer required.
- [ ] Handle remote document deletions.
- [ ] Reconcile stale local records.
- [ ] Implement batch database operations.
- [ ] Implement explicit synchronization states.
- [ ] Distinguish synchronized and unsynchronized data.
- [ ] Implement safe retry behavior.
- [ ] Implement synchronization failure recovery.
- [ ] Optimize database queries.
- [ ] Configure appropriate caching policies.
- [ ] Prevent duplicate listeners.
- [ ] Prevent cached private information from leaking between accounts.
- [ ] Clear or isolate account-specific cached data on logout.
- [ ] Implement synchronization integration tests.

### Acceptance Criteria

- [ ] Local data accurately reflects authorized remote data.
- [ ] Remote deletions are reconciled safely.
- [ ] Synchronization failures are visible.
- [ ] Listeners are released correctly.
- [ ] Account switching does not expose another user's cached information.
- [ ] Synchronization tests pass.

### Dependencies

ATT-04, ATT-08, ATT-16, ATT-17.

---

## [ATT-19] Refactor MVVM, Authentication State and Domain Architecture

**Priority:** P1

**Labels:** mobile, architecture, refactor

**Milestone:** M4 — Database and Architecture

### Description

Improve application maintainability, testability, dependency management and lifecycle behavior.

### Implementation Tasks

- [ ] Analyze existing MVVM architecture.
- [ ] Implement reactive authentication state.
- [ ] Eliminate stale captured user identifiers.
- [ ] Remove inappropriate direct Firebase access from ViewModels.
- [ ] Improve repository abstractions.
- [ ] Replace nullable dependency injection.
- [ ] Remove unsafe `!!` dependency access.
- [ ] Refactor ViewModel factories.
- [ ] Extract reusable domain use cases.
- [ ] Centralize duplicated business logic.
- [ ] Centralize academic eligibility logic.
- [ ] Improve StateFlow management.
- [ ] Improve Kotlin coroutine lifecycle management.
- [ ] Correct background-thread UI state updates.
- [ ] Replace unnecessary polling loops.
- [ ] Reduce oversized ViewModels.
- [ ] Remove unused and duplicated screens.
- [ ] Improve repository interfaces and implementations.
- [ ] Implement structured error handling.
- [ ] Improve testability of dependencies.
- [ ] Implement ViewModel and domain logic tests.

### Acceptance Criteria

- [ ] Dependencies are explicit and non-null.
- [ ] ViewModels correctly respond to authentication changes.
- [ ] Business logic is reusable and testable.
- [ ] Coroutine operations are lifecycle-aware.
- [ ] Unused and duplicated code is removed safely.
- [ ] Architecture changes preserve existing functionality.
- [ ] Relevant automated tests pass.

### Dependencies

ATT-03, ATT-16, ATT-18.

---

# MILESTONE 5 — MOBILE APPLICATION MODERNIZATION

## [ATT-20] Implement Mobile Design System, Navigation and Authentication UI

**Priority:** P1

**Labels:** mobile, ui-ux, refactor, accessibility

**Milestone:** M5 — Mobile Application Modernization

### Description

Establish a consistent Android design system and improve authentication, navigation and onboarding.

### Implementation Tasks

- [ ] Implement centralized Material 3 theme.
- [ ] Standardize colors.
- [ ] Standardize typography.
- [ ] Standardize shapes and spacing.
- [ ] Create reusable UI components.
- [ ] Reduce hardcoded screen-level styles.
- [ ] Centralize navigation routes.
- [ ] Implement student navigation.
- [ ] Implement teacher navigation.
- [ ] Implement role-specific bottom navigation.
- [ ] Correct logout back-stack behavior.
- [ ] Protect authenticated navigation routes.
- [ ] Correct shared profile navigation.
- [ ] Redesign splash screen.
- [ ] Redesign onboarding screens.
- [ ] Redesign login screen.
- [ ] Redesign registration screen.
- [ ] Improve pending approval screens.
- [ ] Improve password recovery screens.
- [ ] Complete missing authentication screen illustrations where appropriate.
- [ ] Implement input validation.
- [ ] Implement loading states.
- [ ] Implement meaningful authentication error messages.
- [ ] Test navigation and authentication workflows.

### Acceptance Criteria

- [ ] Mobile screens use a consistent design system.
- [ ] Student and teacher navigation works correctly.
- [ ] Logout clears protected navigation.
- [ ] Invalid inputs are handled appropriately.
- [ ] Authentication screens display meaningful feedback.
- [ ] Navigation and authentication tests pass.

### Dependencies

ATT-04, ATT-19.

---

## [ATT-21] Redesign Student Dashboard and Academic Experience

**Priority:** P2

**Labels:** mobile, ui-ux, enhancement

**Milestone:** M5 — Mobile Application Modernization

### Description

Improve the complete student-facing application experience.

### Implementation Tasks

- [ ] Redesign student dashboard.
- [ ] Display attendance overview.
- [ ] Display attendance percentages.
- [ ] Display today's classes.
- [ ] Display upcoming classes.
- [ ] Display enrolled courses.
- [ ] Implement prominent QR attendance action.
- [ ] Improve attendance warning presentation.
- [ ] Redesign attendance history.
- [ ] Implement course filters.
- [ ] Implement attendance status filters.
- [ ] Implement date filters.
- [ ] Improve weekly schedule presentation.
- [ ] Improve student profile management.
- [ ] Implement student data refresh behavior.
- [ ] Implement loading states.
- [ ] Implement empty states.
- [ ] Implement error states.
- [ ] Ensure displayed information is authorized for the current student.

### Acceptance Criteria

- [ ] Students can easily access attendance statistics.
- [ ] Students can view accurate course and schedule information.
- [ ] Attendance history supports useful filters.
- [ ] QR attendance is easy to access.
- [ ] Dashboard uses actual backend data.
- [ ] Students cannot view unrelated private records.

### Dependencies

ATT-08, ATT-13, ATT-18, ATT-20.

---

## [ATT-22] Redesign Teacher Dashboard and Attendance Interfaces

**Priority:** P1

**Labels:** mobile, ui-ux, enhancement, bug

**Milestone:** M5 — Mobile Application Modernization

### Description

Improve teacher attendance management and student attendance scanning interfaces.

### Implementation Tasks

- [ ] Redesign teacher dashboard.
- [ ] Display assigned courses.
- [ ] Display today's classes.
- [ ] Display upcoming classes.
- [ ] Improve attendance session creation interface.
- [ ] Improve QR display interface.
- [ ] Implement QR refresh controls.
- [ ] Improve countdown presentation.
- [ ] Display authoritative session status.
- [ ] Improve real-time attendance monitoring.
- [ ] Display accurate attendance counts.
- [ ] Improve session closing controls.
- [ ] Redesign student attendance lists.
- [ ] Improve authorized attendance status editing.
- [ ] Improve teacher attendance reports.
- [ ] Improve teacher schedules.
- [ ] Improve teacher profile management.
- [ ] Improve student CameraX QR scanning.
- [ ] Handle camera permissions.
- [ ] Prevent repeated scan submissions.
- [ ] Improve manual attendance code entry.
- [ ] Display attendance submission progress.
- [ ] Display authoritative attendance success and failure states.
- [ ] Handle expired and inactive sessions.
- [ ] Disable controls while sensitive requests are processing.

### Acceptance Criteria

- [ ] Teachers can efficiently create and manage attendance sessions.
- [ ] Attendance counts reflect authoritative data.
- [ ] QR scanning produces controlled attendance submissions.
- [ ] Camera permission failures are handled correctly.
- [ ] Expired and invalid attendance codes are rejected.
- [ ] Session and scanning interfaces display useful feedback.
- [ ] Teacher and student attendance UI tests pass.

### Dependencies

ATT-05, ATT-06, ATT-07, ATT-08, ATT-20.

---

## [ATT-23] Implement Accessibility, Dark Mode, Localization and UI Quality

**Priority:** P2

**Labels:** mobile, ui-ux, accessibility, refactor

**Milestone:** M5 — Mobile Application Modernization

### Description

Improve accessibility, visual consistency and shared application features across all mobile screens.

### Implementation Tasks

- [ ] Implement light theme.
- [ ] Implement dark theme.
- [ ] Move hardcoded user-facing strings into Android resources.
- [ ] Prepare localization support.
- [ ] Correct application branding.
- [ ] Correct application name resources.
- [ ] Improve interactive icon content descriptions.
- [ ] Support screen readers.
- [ ] Support large font sizes.
- [ ] Improve color contrast.
- [ ] Improve touch target sizes.
- [ ] Improve shared notification screens.
- [ ] Implement reliable unread notification counts.
- [ ] Improve loading indicators.
- [ ] Implement consistent empty states.
- [ ] Improve error messages.
- [ ] Verify responsive layouts across Android device sizes.
- [ ] Verify accessibility of authentication and attendance workflows.
- [ ] Test light and dark themes.

### Acceptance Criteria

- [ ] Light and dark themes work consistently.
- [ ] User-facing strings use resource-based localization.
- [ ] Interactive elements have appropriate accessibility semantics.
- [ ] Large text sizes do not break essential layouts.
- [ ] Notification interfaces work for both roles.
- [ ] Application branding is consistent.

### Dependencies

ATT-20, ATT-21, ATT-22.

---

# MILESTONE 6 — ADVANCED FEATURES

## [ATT-24] Implement Classroom Proximity Verification and Attendance Policies

**Priority:** P1

**Labels:** mobile, security, backend, admin-web, enhancement

**Milestone:** M6 — Advanced Features

### Description

Introduce configurable institutional attendance policies and optional classroom proximity verification.

### Implementation Tasks

- [ ] Evaluate GPS-based proximity verification.
- [ ] Evaluate Wi-Fi-based proximity verification.
- [ ] Evaluate Bluetooth-based proximity verification.
- [ ] Document location accuracy limitations.
- [ ] Select an appropriate proximity verification approach.
- [ ] Implement optional classroom proximity verification.
- [ ] Implement institution-controlled proximity settings.
- [ ] Handle denied permissions safely.
- [ ] Define a policy for unavailable location signals.
- [ ] Protect student location privacy.
- [ ] Minimize retained location information.
- [ ] Implement configurable minimum attendance thresholds.
- [ ] Implement institution-level attendance policies.
- [ ] Implement course-level policies where appropriate.
- [ ] Generate attendance warnings based on configured thresholds.
- [ ] Display attendance policy information to students.
- [ ] Apply attendance policies consistently across reports.
- [ ] Test proximity and attendance policy behavior.

### Acceptance Criteria

- [ ] Administrators can configure attendance requirements.
- [ ] Attendance warnings reflect configured thresholds.
- [ ] Proximity verification is optional and configurable.
- [ ] Permission failures are handled safely.
- [ ] Student privacy is protected.
- [ ] Proximity is treated as an additional verification signal, not definitive proof of classroom presence.

### Dependencies

ATT-06, ATT-08, ATT-10, ATT-13.

---

## [ATT-25] Implement Attendance Correction Requests, Audit Logs and Report Exports

**Priority:** P1

**Labels:** admin-web, mobile, backend, security, enhancement

**Milestone:** M6 — Advanced Features

### Description

Improve attendance accountability, correction workflows, administrative auditing and professional reporting.

### Implementation Tasks

- [ ] Allow students to submit attendance correction requests.
- [ ] Implement correction request descriptions and reasons.
- [ ] Implement pending correction request status.
- [ ] Implement approved correction request status.
- [ ] Implement rejected correction request status.
- [ ] Implement authorized teacher review.
- [ ] Implement authorized administrator review.
- [ ] Implement correction approval.
- [ ] Implement correction rejection.
- [ ] Record original and corrected attendance values.
- [ ] Implement administrative audit logs.
- [ ] Audit user approval operations.
- [ ] Audit account deactivation operations.
- [ ] Audit academic data modifications.
- [ ] Audit schedule modifications.
- [ ] Audit attendance corrections.
- [ ] Record actor, action, target and trusted timestamp.
- [ ] Protect audit records from unauthorized modification.
- [ ] Implement PDF attendance report exports.
- [ ] Implement CSV attendance report exports.
- [ ] Implement filtered administrator report exports.
- [ ] Implement authorized teacher report exports.
- [ ] Include academic period and generation date in exports.
- [ ] Protect private information in exported reports.
- [ ] Validate report accuracy.

### Acceptance Criteria

- [ ] Students can request attendance corrections.
- [ ] Only authorized users can review correction requests.
- [ ] Attendance changes are traceable.
- [ ] Sensitive administrative operations are audited.
- [ ] Audit records cannot be arbitrarily modified by clients.
- [ ] PDF and CSV reports match selected filters.
- [ ] Exported reports protect private information.

### Dependencies

ATT-04, ATT-08, ATT-11, ATT-12, ATT-13, ATT-14.

---

## [ATT-26] Implement Push Notifications and Class Reminders

**Priority:** P2

**Labels:** mobile, backend, enhancement

**Milestone:** M6 — Advanced Features

### Description

Improve communication between the institution, teachers and students through authorized automated notifications.

### Implementation Tasks

- [ ] Integrate Firebase Cloud Messaging.
- [ ] Implement Android notification permission handling.
- [ ] Implement secure device token registration.
- [ ] Implement device token refresh handling.
- [ ] Remove or invalidate device tokens on account changes.
- [ ] Implement class reminders.
- [ ] Implement schedule change notifications.
- [ ] Implement attendance threshold warnings.
- [ ] Implement student account approval notifications.
- [ ] Implement relevant attendance correction notifications.
- [ ] Implement notification preferences.
- [ ] Implement unread notification indicators.
- [ ] Prevent duplicate notifications.
- [ ] Protect notifications from unauthorized access.
- [ ] Restrict notification sending to authorized operations.
- [ ] Test notification delivery.
- [ ] Test notification behavior when the application is closed.

### Acceptance Criteria

- [ ] Users receive relevant authorized notifications.
- [ ] Schedule changes generate appropriate notifications.
- [ ] Attendance warnings follow institutional policy.
- [ ] Notification permissions are handled correctly.
- [ ] Device tokens remain associated with the appropriate accounts.
- [ ] Unauthorized notification delivery is prevented.

### Dependencies

ATT-04, ATT-14, ATT-18, ATT-23, ATT-24.

---

## [ATT-27] Implement Offline Academic Access and Performance Optimization

**Priority:** P1

**Labels:** mobile, database, performance, enhancement

**Milestone:** M6 — Advanced Features

### Description

Improve application responsiveness and academic information access under unreliable internet connectivity.

### Implementation Tasks

- [ ] Enable offline class schedule viewing.
- [ ] Enable offline attendance history viewing.
- [ ] Enable offline access to previously synchronized courses.
- [ ] Cache authorized academic information.
- [ ] Display offline indicators.
- [ ] Display stale-data indicators.
- [ ] Refresh data when connectivity returns.
- [ ] Define safe offline attendance policies.
- [ ] Prevent unverified offline attendance from being accepted as confirmed.
- [ ] Optimize Firestore queries.
- [ ] Optimize Firestore read costs.
- [ ] Optimize Room queries.
- [ ] Optimize local database batch operations.
- [ ] Implement pagination where necessary.
- [ ] Optimize administrator web data fetching.
- [ ] Optimize administrator web dashboard pagination.
- [ ] Reduce unnecessary listeners.
- [ ] Reduce unnecessary network requests.
- [ ] Optimize Compose recomposition.
- [ ] Improve application startup performance.
- [ ] Monitor memory usage.
- [ ] Monitor local storage usage.
- [ ] Test low-connectivity behavior.
- [ ] Document performance improvements.

### Acceptance Criteria

- [ ] Previously synchronized academic data is available offline.
- [ ] Offline and stale information is clearly identified.
- [ ] Unverified attendance is never treated as confirmed.
- [ ] Database queries are appropriately optimized.
- [ ] Performance improvements are measured.
- [ ] Account-specific cached information remains protected.

### Dependencies

ATT-08, ATT-18, ATT-19, ATT-21, ATT-22.

---

# MILESTONE 7 — TESTING, DEPLOYMENT AND DOCUMENTATION

## [ATT-28] Implement Comprehensive Automated and Functional Testing

**Priority:** P0

**Labels:** testing, mobile, admin-web, backend, security

**Milestone:** M7 — Testing, Deployment and Documentation

### Description

Establish comprehensive software quality assurance across mobile, administrator web, backend, database and projector components.

### Implementation Tasks

#### Unit Testing

- [ ] Implement JUnit domain logic tests.
- [ ] Implement attendance calculation tests.
- [ ] Implement student eligibility tests.
- [ ] Implement session expiration tests.
- [ ] Implement identifier validation tests.
- [ ] Implement schedule conflict tests.
- [ ] Implement ViewModel tests.
- [ ] Implement repository tests.
- [ ] Implement Kotlin coroutine and Flow tests.
- [ ] Test loading, success, error and cancellation states.

#### Database Testing

- [ ] Implement Room DAO integration tests.
- [ ] Implement database relationship tests.
- [ ] Implement database migration tests.
- [ ] Implement uniqueness constraint tests.
- [ ] Implement synchronization tests.
- [ ] Validate seed data integrity.

#### Security Testing

- [ ] Implement Firebase Emulator integration tests.
- [ ] Implement Firestore security rule tests.
- [ ] Test administrator authorization.
- [ ] Test teacher authorization.
- [ ] Test student authorization.
- [ ] Test pending account restrictions.
- [ ] Test inactive account restrictions.
- [ ] Test unauthenticated requests.
- [ ] Test privilege escalation prevention.
- [ ] Test unauthorized cross-user data access.
- [ ] Test teacher session ownership.
- [ ] Test unauthorized attendance writes.

#### Backend Testing

- [ ] Implement backend transaction tests.
- [ ] Implement concurrent attendance submission tests.
- [ ] Implement duplicate prevention tests.
- [ ] Implement session capacity tests.
- [ ] Implement session expiration tests.
- [ ] Implement attendance token validation tests.
- [ ] Implement safe retry tests.
- [ ] Implement network failure tests.
- [ ] Test partial operation failure recovery.

#### Mobile Testing

- [ ] Implement Android Compose UI tests.
- [ ] Test mobile authentication.
- [ ] Test student navigation.
- [ ] Test teacher navigation.
- [ ] Test teacher session creation.
- [ ] Test student attendance scanning interfaces.
- [ ] Test manual attendance code entry.
- [ ] Test attendance history.
- [ ] Test notification interfaces.
- [ ] Test account switching and logout.

#### Administrator Web Testing

- [ ] Implement Cypress end-to-end tests.
- [ ] Implement reusable page objects.
- [ ] Implement reusable custom commands.
- [ ] Implement test fixtures.
- [ ] Use stable element locators.
- [ ] Test administrator authentication.
- [ ] Test protected routes.
- [ ] Test student management.
- [ ] Test student approval.
- [ ] Test teacher provisioning.
- [ ] Test academic management.
- [ ] Test scheduling.
- [ ] Test attendance reports.
- [ ] Test report exports.
- [ ] Execute administrator acceptance testing.

#### Projector and System Testing

- [ ] Test web projector behavior.
- [ ] Test QR token rotation.
- [ ] Test projector countdown.
- [ ] Test expired projector sessions.
- [ ] Execute administrator-teacher-student end-to-end workflows.
- [ ] Execute performance testing.
- [ ] Execute usability testing.
- [ ] Execute accessibility testing.
- [ ] Execute network failure testing.
- [ ] Execute regression testing.
- [ ] Document defects.
- [ ] Document actual test results.
- [ ] Document release acceptance criteria.

### Acceptance Criteria

- [ ] Critical business rules have automated tests.
- [ ] Unauthorized operations are rejected.
- [ ] Concurrent attendance requests cannot violate database invariants.
- [ ] Administrator, teacher and student workflows pass.
- [ ] Database migrations are verified.
- [ ] Administrator web acceptance testing passes.
- [ ] Critical defects are resolved before release.
- [ ] Testing results are reproducible and documented.

### Dependencies

Testing must accompany every implementation issue.

Final system verification depends on all relevant implemented components.

Administrator acceptance testing must occur before ATT-15 removes the mobile administrator module. Regression testing must also occur after ATT-15.

---

## [ATT-29] Implement CI/CD and Deploy All System Components

**Priority:** P0

**Labels:** devops, backend, admin-web, mobile, security

**Milestone:** M7 — Testing, Deployment and Documentation

### Description

Establish automated build and quality pipelines and securely deploy the complete Attendify system.

### Implementation Tasks

- [ ] Complete GitHub Actions CI/CD pipelines.
- [ ] Automate Android builds.
- [ ] Automate administrator web builds.
- [ ] Automate lint checks.
- [ ] Automate unit tests.
- [ ] Automate integration tests.
- [ ] Automate backend tests.
- [ ] Automate Firestore security rule tests.
- [ ] Configure pull request quality gates.
- [ ] Configure deployment secrets securely.
- [ ] Prevent sensitive credentials from appearing in CI logs.
- [ ] Configure staging deployment.
- [ ] Verify staging functionality.
- [ ] Deploy administrator web application.
- [ ] Deploy approved trusted backend services.
- [ ] Deploy reviewed Firestore security rules.
- [ ] Deploy required Firestore indexes.
- [ ] Deploy the updated web projector.
- [ ] Configure HTTPS.
- [ ] Configure production security headers.
- [ ] Configure production environment variables.
- [ ] Configure Android release signing.
- [ ] Generate signed Android release APK.
- [ ] Implement deployment procedures.
- [ ] Implement rollback procedures.
- [ ] Execute post-deployment smoke tests.
- [ ] Evaluate deployment costs.
- [ ] Obtain explicit approval for billing requirements.

### Acceptance Criteria

- [ ] Automated quality checks run successfully.
- [ ] Failed critical checks prevent unsafe releases.
- [ ] All approved system components are deployed securely.
- [ ] HTTPS and production configurations are verified.
- [ ] Deployment secrets are protected.
- [ ] Deployment rollback procedures are documented.
- [ ] Post-deployment smoke tests pass.
- [ ] No paid service is enabled without approval.

### Dependencies

ATT-02, ATT-03, ATT-15, ATT-28 and all applicable implementation issues.

---

## [ATT-30] Complete Project Documentation, Release Preparation and Final Verification

**Priority:** P1

**Labels:** documentation, devops, testing

**Milestone:** M7 — Testing, Deployment and Documentation

### Description

Prepare Attendify for professional delivery, academic presentation and future maintenance.

### Implementation Tasks

- [ ] Update project README.
- [ ] Document project overview.
- [ ] Document final system architecture.
- [ ] Create architecture diagrams.
- [ ] Document database schemas.
- [ ] Create database relationship diagrams.
- [ ] Document Firebase collection conventions.
- [ ] Document backend API contracts.
- [ ] Document attendance business rules.
- [ ] Document authentication and authorization.
- [ ] Document security controls.
- [ ] Prepare installation instructions.
- [ ] Prepare environment configuration instructions.
- [ ] Prepare administrator web user manual.
- [ ] Prepare teacher mobile user manual.
- [ ] Prepare student mobile user manual.
- [ ] Prepare web projector usage instructions.
- [ ] Prepare testing reports.
- [ ] Prepare troubleshooting documentation.
- [ ] Configure final application branding.
- [ ] Configure application versioning.
- [ ] Verify secure release signing.
- [ ] Generate or verify signed Android release APK.
- [ ] Implement release build optimization.
- [ ] Execute final installation testing.
- [ ] Execute final smoke testing.
- [ ] Prepare application screenshots.
- [ ] Prepare project demonstration materials.
- [ ] Prepare release notes.
- [ ] Prepare version history.
- [ ] Create GitHub release.

### Acceptance Criteria

- [ ] New developers can configure and run the project.
- [ ] Administrators have complete web usage documentation.
- [ ] Teachers and students have mobile usage documentation.
- [ ] Architecture, database and security decisions are documented.
- [ ] Testing results are available.
- [ ] Signed Android release APK installs successfully.
- [ ] Final smoke tests pass.
- [ ] GitHub release contains the approved release artifacts and release notes.

### Dependencies

ATT-15, ATT-28, ATT-29 and all required implementation issues.

---

# 6. Original 75 Issues Coverage Mapping

The following mapping confirms that every original development issue is represented in the consolidated backlog.

| Consolidated Issue | Original Issue IDs |
|---|---|
| ATT-01 | ATT-001, ATT-002, ATT-005 |
| ATT-02 | ATT-003, ATT-004 |
| ATT-03 | ATT-006 |
| ATT-04 | ATT-007, ATT-008, ATT-016 |
| ATT-05 | ATT-009, ATT-010, ATT-011 |
| ATT-06 | ATT-012, ATT-013, ATT-014, ATT-015 |
| ATT-07 | ATT-054, ATT-061 |
| ATT-08 | ATT-017, ATT-018 |
| ATT-09 | ATT-019, ATT-020 |
| ATT-10 | ATT-021, ATT-022, ATT-032 |
| ATT-11 | ATT-023, ATT-024 |
| ATT-12 | ATT-025, ATT-026 |
| ATT-13 | ATT-027, ATT-028, ATT-029, ATT-035 |
| ATT-14 | ATT-030, ATT-031 |
| ATT-15 | ATT-033 |
| ATT-16 | ATT-034, ATT-038 |
| ATT-17 | ATT-036, ATT-037 |
| ATT-18 | ATT-039, ATT-043 |
| ATT-19 | ATT-040, ATT-041, ATT-042 |
| ATT-20 | ATT-044, ATT-045, ATT-046 |
| ATT-21 | ATT-047, ATT-051, ATT-052 |
| ATT-22 | ATT-048, ATT-049, ATT-050 |
| ATT-23 | ATT-053 |
| ATT-24 | ATT-055, ATT-056 |
| ATT-25 | ATT-057, ATT-058, ATT-060 |
| ATT-26 | ATT-059 |
| ATT-27 | ATT-062 |
| ATT-28 | ATT-063 through ATT-070 |
| ATT-29 | ATT-071, ATT-072, ATT-073 |
| ATT-30 | ATT-074, ATT-075 |

Total original issues covered: 75.

Total consolidated issues: 30.

Issue count reduction: 60%.

No original feature or improvement is intentionally removed.

# 7. Recommended Implementation Order

## Phase 1 — Project Preparation

- ATT-01
- ATT-02
- ATT-03

## Phase 2 — Database and Security Foundation

- ATT-16
- ATT-17
- ATT-04

## Phase 3 — Core Attendance and Administrator Foundation

- ATT-05
- ATT-09
- ATT-10
- ATT-13
- ATT-06
- ATT-08
- ATT-07

Implement the academic and enrollment data model before completing attendance eligibility enforcement.

## Phase 4 — Administrator Web Development

- ATT-11
- ATT-12
- ATT-14

## Phase 5 — Architecture Improvement

- ATT-18
- ATT-19

## Phase 6 — Mobile Modernization

- ATT-20
- ATT-21
- ATT-22
- ATT-23

## Phase 7 — Advanced Features

- ATT-24
- ATT-25
- ATT-26
- ATT-27

## Phase 8 — Testing and Migration

- ATT-28: Administrator and system acceptance testing.
- ATT-15: Retire mobile administrator module.
- ATT-28: Final regression and system verification.

## Phase 9 — Deployment and Release

- ATT-29
- ATT-30

Independent tasks may run in parallel when their required dependencies are satisfied.

# 8. Global Development Requirements

These requirements apply to every implementation issue.

- Preserve existing working functionality.
- Preserve valid historical database records.
- Do not expose private credentials.
- Do not commit service account keys.
- Do not commit test account passwords.
- Do not modify the upstream GitHub repository.
- Do not modify live Firebase data without approval.
- Do not deploy security rules without approval.
- Do not deploy backend services without approval.
- Do not enable Firebase billing without approval.
- Do not introduce unnecessary frameworks or dependencies.
- Do not weaken authorization to accommodate insecure client behavior.
- Do not perform destructive database migrations.
- Use isolated development and testing environments.
- Follow established architecture and coding standards.
- Implement automated tests alongside functionality.
- Document actual test results.
- Distinguish verified findings from assumptions.
- Use separate feature branches.
- Keep commits small and reviewable.
- Require appropriate review before merging.

# 9. Definition of Done

An issue is considered complete only when:

- [ ] All implementation subtasks are completed or explicitly resolved through an approved scope decision.
- [ ] All acceptance criteria are satisfied.
- [ ] Relevant automated tests are implemented.
- [ ] Relevant tests have been executed successfully.
- [ ] Existing functionality remains operational.
- [ ] Security requirements are satisfied.
- [ ] Database integrity is preserved.
- [ ] Build and lint checks pass.
- [ ] Documentation is updated.
- [ ] Remaining limitations are documented.
- [ ] Changes are committed to an appropriate feature branch.
- [ ] Pull request is reviewed and approved.

# 10. Instructions for GitHub Issue Creation Agent

The coding agent must use this document as the authoritative source of truth.

Repository: boldhab/university-attendance-App

Create exactly 30 GitHub issues using the IDs ATT-01 through ATT-30.

Create exactly seven proposed development milestones.

Reuse existing labels where appropriate and create missing labels.

For every GitHub issue, preserve:

- Issue ID.
- Title.
- Priority.
- Labels.
- Milestone.
- Description.
- Complete implementation checklist.
- Acceptance criteria.
- Dependencies.
- Global development requirements.
- Definition of done.

Do not create separate GitHub issues for individual checklist items.

Before publishing, inspect existing GitHub issues, labels and milestones.

Create the following automation files:

- scripts/github/labels.json
- scripts/github/milestones.json
- scripts/github/issues.json
- scripts/github/create-issues.sh
- scripts/github/README.md

The automation must support:

- Repository verification.
- Dry-run mode.
- Explicit confirmation mode.
- Duplicate detection.
- Safe retries.
- Error handling.
- Label assignment.
- Milestone assignment.
- Creation result reporting.

Explicitly target boldhab/university-attendance-App for every GitHub write operation.

Never create issues in the upstream repository.

Validate that exactly 30 issues are prepared and that all original 75 improvements are represented.

Do not publish issues, labels or milestones until the user approves the dry-run report.

After approval, create all required issues, labels and milestones and provide a complete report containing the actual GitHub issue numbers and URLs.

Do not modify production application source code or Firebase data while preparing GitHub issues.

# END OF DEVELOPMENT BACKLOG
