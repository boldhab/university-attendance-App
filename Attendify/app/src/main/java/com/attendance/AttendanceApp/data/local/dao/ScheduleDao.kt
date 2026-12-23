package com.attendance.attendanceapp.data.local.dao

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import com.attendance.attendanceapp.data.local.entity.ScheduleEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface ScheduleDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSchedule(schedule: ScheduleEntity): Long

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAll(schedules: List<ScheduleEntity>)

    @Update
    suspend fun updateSchedule(schedule: ScheduleEntity)

    @Delete
    suspend fun deleteSchedule(schedule: ScheduleEntity)

    @Query("SELECT * FROM schedules WHERE scheduleId = :scheduleId")
    fun getScheduleById(scheduleId: String): Flow<ScheduleEntity?>

    @Query("SELECT * FROM schedules")
    fun getAllSchedules(): Flow<List<ScheduleEntity>>

    @Query("SELECT * FROM schedules WHERE courseId = :courseId")
    fun getSchedulesByCourse(courseId: String): Flow<List<ScheduleEntity>>

    @Query("SELECT * FROM schedules WHERE teacherId = :teacherId")
    fun getSchedulesByTeacher(teacherId: String): Flow<List<ScheduleEntity>>

    @Query("DELETE FROM schedules WHERE scheduleId = :scheduleId")
    suspend fun deleteScheduleById(scheduleId: String)

    @Query("DELETE FROM schedules")
    suspend fun deleteAll()
}
