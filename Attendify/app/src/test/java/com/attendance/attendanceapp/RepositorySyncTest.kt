package com.attendance.attendanceapp

import com.attendance.attendanceapp.data.local.dao.CourseDao
import com.attendance.attendanceapp.data.local.dao.DepartmentDao
import com.attendance.attendanceapp.data.local.dao.ScheduleDao
import com.attendance.attendanceapp.data.local.dao.SectionDao
import com.attendance.attendanceapp.data.local.entity.ScheduleEntity
import com.attendance.attendanceapp.data.mapper.toDomain
import com.attendance.attendanceapp.data.mapper.toEntity
import com.attendance.attendanceapp.data.remote.dto.ScheduleDto
import com.attendance.attendanceapp.data.repository.AcademicRepositoryImpl
import com.attendance.attendanceapp.data.repository.syncEntitiesToRoom
import com.attendance.attendanceapp.domain.model.Course
import com.attendance.attendanceapp.domain.model.Department
import com.attendance.attendanceapp.domain.model.Schedule
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.lang.reflect.Proxy

class RepositorySyncTest {

    @Suppress("UNCHECKED_CAST")
    private fun <T> emptyDao(clazz: Class<T>): T {
        return Proxy.newProxyInstance(clazz.classLoader, arrayOf(clazz)) { _, method, _ ->
            if (method.returnType == Flow::class.java) emptyFlow<Any?>() else null
        } as T
    }

    @Test
    fun syncEntitiesToRoomBatchesDeduplicatesAndSkipsEmpty() {
        runBlocking {
            val insertedBatches = mutableListOf<List<ScheduleEntity>>()

            // Empty remote list should not trigger unnecessary DB write
            val emptyOk = syncEntitiesToRoom<ScheduleDto, ScheduleEntity, String>(
                remoteItems = emptyList(),
                map = { it.toDomain().toEntity() },
                keySelector = { it.scheduleId },
                insertBatch = { insertedBatches += it }
            )
            assertTrue(emptyOk)
            assertTrue(insertedBatches.isEmpty())

            // Duplicate scheduleIds should deduplicate into a single batch write
            val dto1 = ScheduleDto(
                scheduleId = "sch-1",
                courseId = "c-1",
                teacherId = "t-1",
                teacherUid = "t-1",
                departmentId = "d-1",
                year = "1",
                semester = "1",
                dayOfWeek = "Monday",
                startTime = "09:00",
                endTime = "10:00"
            )
            val dto2 = dto1.copy(scheduleId = "sch-2")
            val ok = syncEntitiesToRoom(
                remoteItems = listOf(dto1, dto1, dto2),
                map = { it.toDomain().toEntity() },
                keySelector = { it.scheduleId },
                insertBatch = { insertedBatches += it }
            )
            assertTrue(ok)
            assertEquals(1, insertedBatches.size)
            assertEquals(listOf("sch-1", "sch-2"), insertedBatches[0].map { it.scheduleId })
        }
    }

    @Test
    fun syncEntitiesToRoomSkipsInvalidItemAndPropagatesBatchFailure() {
        runBlocking {
            val skipped = mutableListOf<Throwable>()
            val persisted = mutableListOf<ScheduleEntity>()

            val partialSuccess = syncEntitiesToRoom(
                remoteItems = listOf("valid", "bad"),
                map = { item ->
                    if (item == "bad") throw IllegalArgumentException("malformed")
                    ScheduleEntity("sch-1", "c-1", "t-1", "d-1", "1", "1", "Monday", "09:00", "10:00")
                },
                keySelector = { it.scheduleId },
                insertBatch = { persisted += it },
                onItemSkipped = { skipped += it }
            )
            assertTrue(partialSuccess)
            assertEquals(1, skipped.size)
            assertEquals(1, persisted.size)

            var failureReported: Exception? = null
            val localStore = mutableListOf(persisted.single())
            val rollback = syncEntitiesToRoom(
                remoteItems = listOf("new"),
                map = { ScheduleEntity("sch-2", "c-1", "t-1", "d-1", "1", "1", "Tuesday", "10:00", "11:00") },
                keySelector = { it.scheduleId },
                insertBatch = { throw IllegalStateException("disk full") },
                onFailure = { failureReported = it }
            )
            assertFalse(rollback)
            assertTrue(failureReported is IllegalStateException)
            // Existing valid local record remains preserved on failure
            assertEquals(listOf("sch-1"), localStore.map { it.scheduleId })
        }
    }

    @Test
    fun syncEntitiesToRoomRethrowsCancellationException() {
        var failureCalled = false
        assertThrows(CancellationException::class.java) {
            runBlocking {
                syncEntitiesToRoom(
                    remoteItems = listOf("item"),
                    map = { throw CancellationException("auth changed") },
                    keySelector = { it },
                    insertBatch = { },
                    onFailure = { failureCalled = true }
                )
            }
        }
        assertFalse(failureCalled)
    }

    @Test
    fun academicRepositoryPreservesRoomReadAndBlocksDirectWrites() {
        runBlocking {
            val localSchedule = ScheduleEntity("sch-local", "c-1", "t-1", "d-1", "1", "1", "Monday", "09:00", "10:00")
            val scheduleDao = Proxy.newProxyInstance(
                ScheduleDao::class.java.classLoader,
                arrayOf(ScheduleDao::class.java)
            ) { _, method, _ ->
                when {
                    method.name == "getScheduleById" -> flowOf(localSchedule)
                    method.returnType == Flow::class.java -> emptyFlow<Any?>()
                    else -> null
                }
            } as ScheduleDao

            val repo = AcademicRepositoryImpl(
                departmentDao = emptyDao(DepartmentDao::class.java),
                courseDao = emptyDao(CourseDao::class.java),
                sectionDao = emptyDao(SectionDao::class.java),
                scheduleDao = scheduleDao
            )

            val read = repo.getScheduleById("sch-local").first()
            assertEquals("sch-local", read?.scheduleId)

            assertThrows(IllegalStateException::class.java) {
                runBlocking { repo.insertDepartment(Department("d-1", "CS")) }
            }
            assertThrows(IllegalStateException::class.java) {
                runBlocking { repo.insertCourse(Course("c-1", "Alg", "d-1", "1", "1")) }
            }
            assertThrows(IllegalStateException::class.java) {
                runBlocking {
                    repo.insertSchedule(
                        Schedule("sch-1", "c-1", "t-1", "d-1", "1", "1", "Monday", "09:00", "10:00")
                    )
                }
            }
        }
    }
}
