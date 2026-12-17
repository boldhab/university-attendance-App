# Data model

```mermaid
erDiagram
    USERS ||--o| STUDENTS : has
    USERS ||--o| TEACHERS : has
    USERS ||--o{ NOTIFICATIONS : receives
    DEPARTMENTS ||--o{ COURSES : groups
    COURSES ||--o{ SCHEDULES : schedules
    COURSES ||--o{ COURSE_SECTIONS : groups
    TEACHERS ||--o{ SCHEDULES : teaches
    SCHEDULES ||--o{ ATTENDANCE_SESSIONS : hosts
    ATTENDANCE_SESSIONS ||--o{ ATTENDANCE_RECORDS : contains
    STUDENTS ||--o{ ATTENDANCE_RECORDS : attends
```

These are logical relationships. Firestore has no foreign-key mechanism. Android caches partial data in Room, where course sections are local only. Authentication UID identifies the user and keys the cloud user and role profiles. University identifiers are academic identifiers. Attendance storage historically used both Firebase UID and university ID. See the [database review](../improvement/DATABASE_REVIEW.md) for the baseline audit.

## Canonical document and reference fields

| Collection | Cloud document key | Fields and references |
|---|---|---|
| users | Auth UID | `id` mirrors the key. Name, email, role and status are stored. |
| students | Auth UID | `userId` mirrors the key, while `studentId` is the university student identifier. Optional department plus academic year and semester. |
| teachers | Auth UID | `userId` mirrors the key. `teacherId` can preserve an academic identifier. Department is optional. |
| departments | Department ID | `id`, name |
| courses | Course ID | `id`, name, department ID, year and semester |
| schedules | Schedule ID | `scheduleId`, course ID, department ID, teacher Auth UID, year, semester, day and local wall-clock start/end |
| attendance_sessions | Session ID | `sessionId`, schedule ID, QR value, epoch milliseconds in `date`, active flag, duration in minutes and optional-by-convention maximum (zero is unspecified) |
| attendance_records | Record ID | `id`, session ID, student Auth UID in `studentId`, status and timestamp in epoch milliseconds |
| notifications | Notification ID | `id`, recipient Auth UID in `userId`, title, message, type, read flag and creation epoch milliseconds |
| course_sections | Room only | Section ID and course ID, name, year and semester |

Current role values are `student`, `teacher`, `admin`. User statuses are `pending`, `active`, `inactive`. Attendance uses `Present`, `Absent`, `Permission`. Legacy display paths recognize strings such as “Year 4” and “Semester 1”; canonical numeric period values use digit strings. Legacy date and time values are interpreted according to their original context.

Existing attendance references remain intact. Reports resolve known legacy aliases and group records by session, selecting the most recent record with a stable tie-breaker. The local inspector flags unresolved aliases and duplicate canonical pairs. Before replacing legacy cloud reads with UID-only queries, run a separately reviewed dry-run inventory that resolves unambiguous legacy references and quarantines conflicts for review. ATT-06 owns deterministic IDs derived from a collision-free session ID and UID pair and authoritative duplicate handling.

Room 10 to 11 removes the password column, adds schedule teacher/course and session QR indexes, and preserves local section rows by restricting parent deletion. Other cache relationships remain logical because asynchronously fetched rows can arrive without their parents. A destructive fallback would erase the cache and its local-only sections. See the [migration report](../improvement/implementation/ATT-17-REPORT.md) for supported versions and recovery.

### Attendance reporting

Reports join authoritative sessions, enrollment timestamps and session-scoped attendance records. Explicit Firebase UIDs identify historical rows. Compatibility aliases must agree when present. Matching duplicate statuses count once. Conflicts and unverified recording coverage contribute no guessed status. The attendance counter is checked to establish recording coverage, while enrollment determines the denominator. Archived academic resources retain their historical relationships. The dashboard groups eligible outcomes by UTC session start and sums resolved numerators and denominators across the selected scope.
