package com.attendance.attendanceapp

import android.database.sqlite.SQLiteConstraintException
import android.database.sqlite.SQLiteDatabase
import androidx.room.Room
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.attendance.attendanceapp.data.local.db.AppDatabase
import com.attendance.attendanceapp.data.local.db.MIGRATION_10_11
import com.attendance.attendanceapp.data.local.entity.CourseEntity
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.util.UUID

@RunWith(AndroidJUnit4::class)
class DatabaseMigrationTest {
    @Test
    fun migrationPreservesDataAndValidatesWithRoom(): Unit = runBlocking {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val app = instrumentation.targetContext
        val name = "migration-${UUID.randomUUID()}.db"
        try {
            val schema = instrumentation.context.assets
                .open("com.attendance.attendanceapp.data.local.db.AppDatabase/10.json")
                .bufferedReader().use { JSONObject(it.readText()).getJSONObject("database") }
            app.getDatabasePath(name).parentFile?.mkdirs()
            SQLiteDatabase.openOrCreateDatabase(app.getDatabasePath(name), null).use { old ->
                val entities = schema.getJSONArray("entities")
                for (index in 0 until entities.length()) {
                    val entity = entities.getJSONObject(index)
                    val table = entity.getString("tableName")
                    old.execSQL(entity.getString("createSql").replace("\${TABLE_NAME}", table))
                    val indexes = entity.optJSONArray("indices") ?: continue
                    for (i in 0 until indexes.length()) {
                        old.execSQL(indexes.getJSONObject(i).getString("createSql").replace("\${TABLE_NAME}", table))
                    }
                }
                val setup = schema.getJSONArray("setupQueries")
                for (i in 0 until setup.length()) old.execSQL(setup.getString(i))
                old.execSQL("INSERT INTO users VALUES ('uid','Example','a@example.test','fixture','student','active')")
                old.execSQL("INSERT INTO departments VALUES ('dep','Example')")
                old.execSQL("INSERT INTO courses VALUES ('course','Course','dep','1','1')")
                old.execSQL("INSERT INTO course_sections VALUES ('section','course','Section','1','1')")
                old.execSQL("INSERT INTO students VALUES ('UNI-1','uid','dep','1','1')")
                old.execSQL("INSERT INTO teachers VALUES ('teacher','teacher-uid','dep','Example')")
                old.execSQL("INSERT INTO schedules VALUES ('schedule','course','teacher-uid','dep','1','1','Monday','09:00','10:00')")
                old.execSQL("INSERT INTO attendance_sessions VALUES ('session','schedule','fixture-qr',10,0,15,0)")
                old.execSQL("INSERT INTO attendance_records VALUES ('r1','session','UNI-1','Present',10)")
                old.execSQL("INSERT INTO attendance_records VALUES ('r2','session','uid','Absent',11)")
                old.execSQL("INSERT INTO notifications VALUES ('notice','uid','Example','Example','info',0,10)")
                old.version = 10
            }

            val room = Room.databaseBuilder(app, AppDatabase::class.java, name)
                .addMigrations(MIGRATION_10_11).build()
            try {
                val db = room.openHelper.writableDatabase
                assertEquals(11, db.version)
                db.query("SELECT id, status FROM users").use {
                    assertTrue(it.moveToFirst())
                    assertEquals("uid", it.getString(0))
                    assertEquals("active", it.getString(1))
                    assertFalse(it.moveToNext())
                }
                db.query("PRAGMA table_info(users)").use {
                    while (it.moveToNext()) assertFalse(it.getString(1) == "password")
                }
                db.query("SELECT id, studentId FROM attendance_records ORDER BY id").use {
                    assertTrue(it.moveToFirst())
                    assertEquals("UNI-1", it.getString(1))
                    assertTrue(it.moveToNext())
                    assertEquals("uid", it.getString(1))
                    assertFalse(it.moveToNext())
                }
                for (table in listOf("students", "teachers", "departments", "courses", "course_sections",
                    "schedules", "attendance_sessions", "notifications")) {
                    db.query("SELECT COUNT(*) FROM `$table`").use {
                        assertTrue(it.moveToFirst())
                        assertEquals(table, 1, it.getInt(0))
                    }
                }
                room.courseDao().insertCourse(CourseEntity("course", "Updated", "dep", "1", "1"))
                assertThrows(SQLiteConstraintException::class.java) {
                    db.execSQL("DELETE FROM courses WHERE courseId='course'")
                }
                assertThrows(SQLiteConstraintException::class.java) {
                    db.execSQL("INSERT INTO attendance_records VALUES ('duplicate','session','uid','Present',12)")
                }
                db.query("PRAGMA index_list(schedules)").use {
                    val names = mutableSetOf<String>()
                    while (it.moveToNext()) names.add(it.getString(1))
                    assertTrue("index_schedules_teacherId" in names)
                    assertTrue("index_schedules_courseId" in names)
                }
            } finally {
                room.close()
            }
        } finally {
            app.deleteDatabase(name)
        }
    }
}
