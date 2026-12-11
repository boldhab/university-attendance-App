# Testing Review — Attendify

**Date:** 2026-12-07  
**Scope:** Unit Tests (`src/test`), Instrumented/UI Tests (`src/androidTest`), and Security Rules Tests.

---

## 1. Current Test Coverage
- **Unit Tests (`app/src/test/java/com/example/attendanceapp/ExampleUnitTest.kt`):**
  - Only contains the default `addition_isCorrect()` (`assertEquals(4, 2 + 2)`).
  - **0** unit tests for ViewModels (`AuthViewModel`, `AdminViewModel`, `TeacherViewModel`, `StudentViewModel`, `NotificationViewModel`, `ProfileViewModel`), repositories, mappers, or domain logic.
- **Instrumented Tests (`app/src/androidTest/java/com/example/attendanceapp/ExampleInstrumentedTest.kt`):**
  - Only contains the default `useAppContext()`, which asserts `"com.example.attendanceapp"`—this does **not** match the app's actual package `com.attendance.AttendanceApp`.
  - **0** Room DAO instrumented tests, **0** Compose UI tests, and **0** navigation tests.
- **Security Rules Tests:**
  - **0** automated tests for `firestore.rules` (e.g., via Firebase Emulator Suite).

## 2. Recommended Testing Strategy
1. **Unit Tests (`src/test`):**
   - Test `Mappers.kt` (entity/DTO/domain conversions and enum handling).
   - Test ViewModels using `kotlinx-coroutines-test` (`StandardTestDispatcher`) and fake repositories for `AuthViewModel`, `TeacherViewModel`, `StudentViewModel`, `AdminViewModel`, and `NotificationViewModel`.
2. **Database & Integration Tests (`src/androidTest`):**
   - Fix `ExampleInstrumentedTest.kt` package assertion.
   - Add in-memory `Room.inMemoryDatabaseBuilder` tests for `AttendanceDao`, `ScheduleDao`, `SessionDao`, and `UserDao` (including case-sensitivity and foreign-key cascade checks).
3. **Compose UI Tests (`src/androidTest`):**
   - Use `createComposeRule()` to test critical flows: Login validation, QR scanner/manual entry states, and Admin academic data dialogs.
4. **Firestore Security Rules Tests:**
   - Add `@firebase/rules-unit-testing` suite against the Firebase Emulator to verify RBAC, session ownership, and attendance creation rules.
