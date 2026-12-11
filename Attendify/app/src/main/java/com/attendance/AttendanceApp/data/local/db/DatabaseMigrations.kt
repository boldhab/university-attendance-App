package com.attendance.attendanceapp.data.local.db

import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

val MIGRATION_10_11 = object : Migration(10, 11) {
    override fun migrate(db: SupportSQLiteDatabase) {
        // Reduce remnants in the migrated database. Existing backups and WAL copies
        // may still contain historical data.
        db.query("PRAGMA secure_delete = ON").use { cursor ->
            check(cursor.moveToFirst() && cursor.getInt(0) == 1) { "Could not enable SQLite secure deletion" }
        }
        db.execSQL(
            """
            CREATE TABLE users_new (
                id TEXT NOT NULL PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT NOT NULL,
                role TEXT NOT NULL,
                status TEXT NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            INSERT INTO users_new (id, name, email, role, status)
            SELECT id, name, email, role, status FROM users
            """.trimIndent()
        )
        db.execSQL("DROP TABLE users")
        db.execSQL("ALTER TABLE users_new RENAME TO users")

        db.execSQL(
            """
            CREATE TABLE course_sections_new (
                sectionId TEXT NOT NULL PRIMARY KEY,
                courseId TEXT NOT NULL,
                name TEXT NOT NULL,
                year TEXT NOT NULL,
                semester TEXT NOT NULL,
                FOREIGN KEY (courseId) REFERENCES courses(courseId) ON UPDATE NO ACTION ON DELETE NO ACTION
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            INSERT INTO course_sections_new (sectionId, courseId, name, year, semester)
            SELECT sectionId, courseId, name, year, semester FROM course_sections
            """.trimIndent()
        )
        db.execSQL("DROP TABLE course_sections")
        db.execSQL("ALTER TABLE course_sections_new RENAME TO course_sections")
        db.execSQL("CREATE INDEX index_course_sections_courseId ON course_sections(courseId)")
        db.execSQL("CREATE INDEX index_schedules_teacherId ON schedules(teacherId)")
        db.execSQL("CREATE INDEX index_schedules_courseId ON schedules(courseId)")
        db.execSQL("CREATE INDEX index_attendance_sessions_qrCode ON attendance_sessions(qrCode)")
        db.query("PRAGMA foreign_key_check(course_sections)").use { cursor ->
            check(!cursor.moveToFirst()) { "Course sections reference missing courses" }
        }
    }
}
