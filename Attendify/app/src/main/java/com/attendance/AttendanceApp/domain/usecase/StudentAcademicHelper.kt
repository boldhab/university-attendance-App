package com.attendance.attendanceapp.domain.usecase

import com.attendance.attendanceapp.domain.model.AttendanceReportState
import com.attendance.attendanceapp.domain.model.AttendanceStatus
import com.attendance.attendanceapp.domain.model.ReportHistory
import com.attendance.attendanceapp.domain.model.Schedule
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

/**
 * Pure-Kotlin domain helpers for student dashboard warnings, schedule partitioning,
 * weekly timetable grouping, and attendance history filtering.
 */
object StudentAcademicHelper {

    const val PROVISIONAL_WARNING_THRESHOLD_PERCENT = 75.0

    sealed interface AttendanceWarning {
        data class LowAttendance(val percentage: Double, val absentCount: Int) : AttendanceWarning
        data object IncompleteData : AttendanceWarning
        data object NoFinalizedSessions : AttendanceWarning
    }

    data class TodayClassesSummary(
        val ongoingOrUpcoming: List<Schedule>,
        val completed: List<Schedule>,
        val nextDayName: String?,
        val nextDayClasses: List<Schedule>
    )

    data class DayScheduleGroup(
        val dayIndex: Int,
        val dayName: String,
        val isToday: Boolean,
        val schedules: List<Schedule>
    )

    data class AttendanceHistoryFilter(
        val courseQuery: String? = null,
        val status: AttendanceStatus? = null,
        val startDateMillis: Long? = null,
        val endDateMillis: Long? = null
    ) {
        val isActive: Boolean
            get() = !courseQuery.isNullOrBlank() || status != null || startDateMillis != null || endDateMillis != null
    }

    fun evaluateAttendanceWarning(state: AttendanceReportState): AttendanceWarning? {
        val report = (state as? AttendanceReportState.Ready)?.report ?: return null
        val totals = report.totals
        val pct = totals.percentage
        return when {
            totals.eligibleSessionCount > 0 && pct != null && pct < PROVISIONAL_WARNING_THRESHOLD_PERCENT ->
                AttendanceWarning.LowAttendance(pct, totals.absentCount)
            totals.incomplete -> AttendanceWarning.IncompleteData
            totals.eligibleSessionCount == 0 -> AttendanceWarning.NoFinalizedSessions
            else -> null
        }
    }

    fun normalizeDayOfWeek(day: String): Int? = when (day.trim().lowercase(Locale.ENGLISH)) {
        "monday", "mon" -> 1
        "tuesday", "tue", "tues" -> 2
        "wednesday", "wed" -> 3
        "thursday", "thu", "thur", "thurs" -> 4
        "friday", "fri" -> 5
        "saturday", "sat" -> 6
        "sunday", "sun" -> 7
        else -> null
    }

    fun dayNameForIndex(dayIndex: Int): String = when (dayIndex) {
        1 -> "Monday"
        2 -> "Tuesday"
        3 -> "Wednesday"
        4 -> "Thursday"
        5 -> "Friday"
        6 -> "Saturday"
        7 -> "Sunday"
        else -> ""
    }

    fun currentDayIndex(nowMillis: Long, timeZone: TimeZone = TimeZone.getDefault()): Int {
        val cal = Calendar.getInstance(timeZone).apply { timeInMillis = nowMillis }
        return when (cal.get(Calendar.DAY_OF_WEEK)) {
            Calendar.MONDAY -> 1
            Calendar.TUESDAY -> 2
            Calendar.WEDNESDAY -> 3
            Calendar.THURSDAY -> 4
            Calendar.FRIDAY -> 5
            Calendar.SATURDAY -> 6
            Calendar.SUNDAY -> 7
            else -> 1
        }
    }

    fun parseTimeMinutes(time: String): Int? {
        val trimmed = time.trim().uppercase(Locale.ENGLISH)
        if (trimmed.isEmpty()) return null
        val isPm = trimmed.endsWith("PM")
        val isAm = trimmed.endsWith("AM")
        val numericPart = trimmed
            .removeSuffix("AM")
            .removeSuffix("PM")
            .trim()
        val parts = numericPart.split(":")
        if (parts.size != 2) return null
        val rawHour = parts[0].toIntOrNull() ?: return null
        val minute = parts[1].toIntOrNull() ?: return null
        if (minute !in 0..59) return null
        val hour24 = when {
            isAm -> if (rawHour == 12) 0 else if (rawHour in 1..11) rawHour else return null
            isPm -> if (rawHour == 12) 12 else if (rawHour in 1..11) rawHour + 12 else return null
            else -> if (rawHour in 0..23) rawHour else return null
        }
        return hour24 * 60 + minute
    }

    fun partitionTodayClasses(
        schedules: List<Schedule>,
        nowMillis: Long = System.currentTimeMillis(),
        timeZone: TimeZone = TimeZone.getDefault()
    ): TodayClassesSummary {
        val cal = Calendar.getInstance(timeZone).apply { timeInMillis = nowMillis }
        val todayIdx = currentDayIndex(nowMillis, timeZone)
        val currentMinutes = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)

        val todaySorted = schedules
            .filter { normalizeDayOfWeek(it.dayOfWeek) == todayIdx }
            .sortedBy { parseTimeMinutes(it.startTime) ?: Int.MAX_VALUE }

        val ongoingOrUpcoming = mutableListOf<Schedule>()
        val completed = mutableListOf<Schedule>()
        for (item in todaySorted) {
            val endMin = parseTimeMinutes(item.endTime)
            if (endMin != null && endMin < currentMinutes) {
                completed.add(item)
            } else {
                ongoingOrUpcoming.add(item)
            }
        }

        var nextDayName: String? = null
        var nextDayClasses: List<Schedule> = emptyList()
        if (ongoingOrUpcoming.isEmpty() && schedules.isNotEmpty()) {
            for (offset in 1..7) {
                val candidateIdx = ((todayIdx - 1 + offset) % 7) + 1
                val matches = schedules
                    .filter { normalizeDayOfWeek(it.dayOfWeek) == candidateIdx }
                    .sortedBy { parseTimeMinutes(it.startTime) ?: Int.MAX_VALUE }
                if (matches.isNotEmpty()) {
                    nextDayName = dayNameForIndex(candidateIdx)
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
        schedules: List<Schedule>,
        nowMillis: Long = System.currentTimeMillis(),
        timeZone: TimeZone = TimeZone.getDefault()
    ): List<DayScheduleGroup> {
        val todayIdx = currentDayIndex(nowMillis, timeZone)
        val byDay = schedules
            .mapNotNull { schedule -> normalizeDayOfWeek(schedule.dayOfWeek)?.let { it to schedule } }
            .groupBy({ it.first }, { it.second })

        return (1..7).mapNotNull { dayIdx ->
            val items = byDay[dayIdx].orEmpty()
                .sortedBy { parseTimeMinutes(it.startTime) ?: Int.MAX_VALUE }
            if (items.isEmpty()) null
            else DayScheduleGroup(
                dayIndex = dayIdx,
                dayName = dayNameForIndex(dayIdx),
                isToday = dayIdx == todayIdx,
                schedules = items
            )
        }
    }

    fun validateDateRange(
        startDateMillis: Long?,
        endDateMillis: Long?,
        timeZone: TimeZone = TimeZone.getDefault()
    ): String? {
        if (startDateMillis == null || endDateMillis == null) return null
        val startDay = startOfDayMillis(startDateMillis, timeZone)
        val endDay = startOfDayMillis(endDateMillis, timeZone)
        return if (startDay > endDay) "Start date cannot be after end date." else null
    }

    fun filterHistory(
        history: List<ReportHistory>,
        filter: AttendanceHistoryFilter,
        timeZone: TimeZone = TimeZone.getDefault()
    ): List<ReportHistory> {
        if (validateDateRange(filter.startDateMillis, filter.endDateMillis, timeZone) != null) {
            return emptyList()
        }
        val query = filter.courseQuery?.trim().orEmpty()
        val startBound = filter.startDateMillis?.let { startOfDayMillis(it, timeZone) }
        val endBound = filter.endDateMillis?.let { endOfDayMillis(it, timeZone) }

        return history
            .filter { row ->
                val matchesCourse = query.isEmpty() ||
                    (row.courseName?.contains(query, ignoreCase = true) == true)
                val matchesStatus = filter.status == null || row.status == filter.status
                val matchesStart = startBound == null || row.timestamp >= startBound
                val matchesEnd = endBound == null || row.timestamp <= endBound
                matchesCourse && matchesStatus && matchesStart && matchesEnd
            }
            .sortedByDescending { it.timestamp }
    }

    fun startOfDayMillis(millis: Long, timeZone: TimeZone = TimeZone.getDefault()): Long {
        val cal = Calendar.getInstance(timeZone).apply {
            timeInMillis = millis
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        return cal.timeInMillis
    }

    fun endOfDayMillis(millis: Long, timeZone: TimeZone = TimeZone.getDefault()): Long {
        val cal = Calendar.getInstance(timeZone).apply {
            timeInMillis = millis
            set(Calendar.HOUR_OF_DAY, 23)
            set(Calendar.MINUTE, 59)
            set(Calendar.SECOND, 59)
            set(Calendar.MILLISECOND, 999)
        }
        return cal.timeInMillis
    }
}
