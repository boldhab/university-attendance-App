package com.attendance.attendanceapp.domain.usecase

import com.attendance.attendanceapp.domain.model.ReportMember
import com.attendance.attendanceapp.domain.model.SessionReport
import com.attendance.attendanceapp.ui.screens.teacher.ScheduleWithDetails
import java.util.Calendar
import java.util.TimeZone

/**
 * Pure-Kotlin domain helpers for teacher schedule grouping, today's/upcoming class partitioning,
 * session attendance roster filtering, and teacher report session filtering.
 */
object TeacherAcademicHelper {

    data class TodayClassesSummary(
        val ongoingOrUpcoming: List<ScheduleWithDetails>,
        val completed: List<ScheduleWithDetails>,
        val nextDayName: String?,
        val nextDayClasses: List<ScheduleWithDetails>
    )

    data class DayScheduleGroup(
        val dayIndex: Int,
        val dayName: String,
        val isToday: Boolean,
        val schedules: List<ScheduleWithDetails>
    )

    fun partitionTodayClasses(
        schedules: List<ScheduleWithDetails>,
        nowMillis: Long = System.currentTimeMillis(),
        timeZone: TimeZone = TimeZone.getDefault()
    ): TodayClassesSummary {
        val cal = Calendar.getInstance(timeZone).apply { timeInMillis = nowMillis }
        val todayIdx = StudentAcademicHelper.currentDayIndex(nowMillis, timeZone)
        val currentMinutes = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)

        val todaySorted = schedules
            .filter { StudentAcademicHelper.normalizeDayOfWeek(it.schedule.dayOfWeek) == todayIdx }
            .sortedBy { StudentAcademicHelper.parseTimeMinutes(it.schedule.startTime) ?: Int.MAX_VALUE }

        val ongoingOrUpcoming = mutableListOf<ScheduleWithDetails>()
        val completed = mutableListOf<ScheduleWithDetails>()
        for (item in todaySorted) {
            val endMin = StudentAcademicHelper.parseTimeMinutes(item.schedule.endTime)
            if (endMin != null && endMin < currentMinutes) {
                completed.add(item)
            } else {
                ongoingOrUpcoming.add(item)
            }
        }

        var nextDayName: String? = null
        var nextDayClasses: List<ScheduleWithDetails> = emptyList()
        if (ongoingOrUpcoming.isEmpty() && schedules.isNotEmpty()) {
            for (offset in 1..7) {
                val candidateIdx = ((todayIdx - 1 + offset) % 7) + 1
                val matches = schedules
                    .filter { StudentAcademicHelper.normalizeDayOfWeek(it.schedule.dayOfWeek) == candidateIdx }
                    .sortedBy { StudentAcademicHelper.parseTimeMinutes(it.schedule.startTime) ?: Int.MAX_VALUE }
                if (matches.isNotEmpty()) {
                    nextDayName = StudentAcademicHelper.dayNameForIndex(candidateIdx)
                    nextDayClasses = matches
                    break
                }
            }
        }

        return TodayClassesSummary(
            ongoingOrUpcoming = ongoingOrUpcoming,
            completed = completed,
            nextDayName = nextDayName,
            nextDayClasses = nextDayClasses
        )
    }

    fun groupWeeklySchedule(
        schedules: List<ScheduleWithDetails>,
        nowMillis: Long = System.currentTimeMillis(),
        timeZone: TimeZone = TimeZone.getDefault()
    ): List<DayScheduleGroup> {
        val todayIdx = StudentAcademicHelper.currentDayIndex(nowMillis, timeZone)
        val byDay = schedules
            .mapNotNull { item ->
                StudentAcademicHelper.normalizeDayOfWeek(item.schedule.dayOfWeek)?.let { it to item }
            }
            .groupBy({ it.first }, { it.second })

        return (1..7).mapNotNull { dayIdx ->
            val items = byDay[dayIdx].orEmpty()
                .sortedBy { StudentAcademicHelper.parseTimeMinutes(it.schedule.startTime) ?: Int.MAX_VALUE }
            if (items.isEmpty()) null
            else DayScheduleGroup(
                dayIndex = dayIdx,
                dayName = StudentAcademicHelper.dayNameForIndex(dayIdx),
                isToday = dayIdx == todayIdx,
                schedules = items
            )
        }
    }

    fun filterMembers(
        members: List<ReportMember>,
        nameQuery: String,
        outcomeFilter: String?
    ): List<ReportMember> {
        val query = nameQuery.trim()
        return members.filter { member ->
            val matchesName = query.isEmpty() || member.name.contains(query, ignoreCase = true)
            val matchesOutcome = outcomeFilter == null || when (outcomeFilter) {
                "Pending" -> member.outcome == "excluded"
                "Unverified" -> member.outcome == "unresolved"
                else -> member.outcome.equals(outcomeFilter, ignoreCase = true) ||
                    (member.outcome == "excluded" && member.recordedStatus.equals(outcomeFilter, ignoreCase = true))
            }
            matchesName && matchesOutcome
        }
    }

    fun filterSessionsByDate(
        sessions: List<SessionReport>,
        startDateMillis: Long?,
        endDateMillis: Long?,
        timeZone: TimeZone = TimeZone.getDefault()
    ): List<SessionReport> {
        if (StudentAcademicHelper.validateDateRange(startDateMillis, endDateMillis, timeZone) != null) {
            return emptyList()
        }
        val startBound = startDateMillis?.let { StudentAcademicHelper.startOfDayMillis(it, timeZone) }
        val endBound = endDateMillis?.let { StudentAcademicHelper.endOfDayMillis(it, timeZone) }
        return sessions
            .filter { session ->
                val ts = session.startedAt
                val matchesStart = startBound == null || (ts != null && ts >= startBound)
                val matchesEnd = endBound == null || (ts != null && ts <= endBound)
                matchesStart && matchesEnd
            }
            .sortedByDescending { it.startedAt ?: 0L }
    }
}
