# Database & Sync Review — Attendify

**Date:** 2026-12-07  
**Scope:** Room (`2.6.1`), Firestore, Entities, DAOs, DTOs, Mappers, Relationships, Sync, and Seed Scripts.

---

## 1. Room Configuration & Migrations (`AppDatabase.kt`)
- **Missing Migrations & Destructive Fallbacks (Confirmed Risk):** `AppDatabase.kt:41-42` is at `version = 10` with `exportSchema = false`. No `Migration` objects are defined; `AppDatabase.kt:70-71` uses `.fallbackToDestructiveMigration()` and `.fallbackToDestructiveMigrationOnDowngrade()`, which silently wipes all local SQLite data on any schema version change.

## 2. Entities & Referential Integrity (`data/local/entity/*`)
- **Missing Foreign Keys (9 of 10 entities):** Only `SectionEntity` (`SectionEntity.kt:14-21`) defines a `ForeignKey` (`CourseEntity`, `onDelete = CASCADE`). `AttendanceEntity`, `CourseEntity`, `NotificationEntity`, `ScheduleEntity`, `SessionEntity`, `StudentEntity`, and `TeacherEntity` import `ForeignKey` in several files (`AttendanceEntity.kt:4`, `CourseEntity.kt:4`, `NotificationEntity.kt:4`, `StudentEntity.kt:4`, `TeacherEntity.kt:4`) but declare **no** `foreignKeys` in `@Entity`, allowing orphaned records on delete.
- **Missing Indices on `ScheduleEntity`:** `ScheduleEntity.kt:6-17` has no `indices` on `courseId`, `teacherId`, or `departmentId`, causing full table scans for `getSchedulesByCourse` (`ScheduleDao.kt:29-30`) and `getSchedulesByTeacher` (`ScheduleDao.kt:32-33`).
- **Plaintext Password Column:** `UserEntity.kt:11` stores `password: String` and `UserDao.kt:30-31` exposes `login(email, password)`, even though `Mappers.kt:20` sets `password = "" // Managed via Auth`.

## 3. DAOs (`data/local/dao/*`)
- **Case-Sensitivity Mismatch in `AttendanceDao.kt:42-47` (Confirmed Bug):** Comment says `"PRESENT", "ABSENT", "LATE"`, while `AttendanceEntity.kt:19`, `DataTransferObjects.kt:73`, and `seed-db.js:209-211` use `"Present"`, `"Absent"`, `"Permission"`. SQLite `=` is case-sensitive, so querying with uppercase `"PRESENT"` returns `0`.
- **Missing Batch Inserts:** Only `CourseDao.kt:18-19` has `insertAll(courses: List<CourseEntity>)`. All other 9 DAOs only have single-item `@Insert`, forcing N+1 writes during sync.
- **No `@Transaction` / `@Relation` Queries:** No DAO defines `@Relation` or `@Transaction` multi-table queries.

## 4. DTOs & Mappers (`DataTransferObjects.kt`, `Mappers.kt`)
- **Unused `SectionDto` & `SectionEntity`:** `DataTransferObjects.kt:24-30` defines `SectionDto` and `Mappers.kt:322-352` maps `Section`, but `FirebaseManager.kt:46-54` has **no** `sections` collection and `inspect-db.js:14-24` does not list `course_sections` or `sections`.
- **Silent Enum Fallbacks:**
  - `Mappers.kt:12-13, 29-30`: `UserEntity.toDomain()` and `UserDto.toDomain()` silently default unknown `role` to `Role.student` and unknown `status` to `UserStatus.pending`.
  - `Mappers.kt:47, 62`: `AttendanceEntity.toDomain()` and `AttendanceDto.toDomain()` silently default unknown `status` (e.g., `"Permission"` or `"Late"`) to `AttendanceStatus.Absent`.
- **Redundant `.toString()` Calls:** `Mappers.kt:76-77`, `204-206`, and `283` call `.toString()` on fields that are already `String` (or `String?`).

## 5. Firebase, Sync & Seed (`FirebaseManager.kt`, `seed-db.js`, `inspect-db.js`)
- **Critical `studentId` Identity Mismatch in `seed-db.js` (Confirmed Bug):**
  - `seed-db.js:162-168` creates `students/{uid}` with `studentId: s.studentId` (e.g., `'SE4-001'`) and `userId: uid`.
  - `seed-db.js:214-220` creates `attendance_records` with `studentId: studentUid` (the Firebase Auth `uid`, NOT `'SE4-001'`).
  - `inspect-db.js:162-166` masks this by adding both `s.studentId`, `s.userId`, and `s._docId` into `studentIds`. In the app, `AttendanceDao.getAttendanceByStudent(studentId)` will fail if passed `'SE4-001'` instead of `uid` (or vice versa).
- **Non-Atomic Seed Writes:** `seed-db.js:68-80` (`ensureDoc`) performs individual `get()` + `set()` calls sequentially without Firestore `WriteBatch`.
- **Offline Persistence:** `FirebaseManager.kt:29-35` enables `PersistentCacheSettings` with `CACHE_SIZE_UNLIMITED`.
