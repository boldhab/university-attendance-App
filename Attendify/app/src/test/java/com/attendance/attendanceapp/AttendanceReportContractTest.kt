package com.attendance.attendanceapp

import com.attendance.attendanceapp.data.remote.decodeReportTotals
import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AttendanceReportContractTest {
    @Test fun rendersTheCanonicalFixtureResponsesWithoutRecalculating() {
        val fixtures = generateSequence(File(".").canonicalFile) { it.parentFile }
            .map { File(it, "docs/architecture/attendance-calculation-fixtures.json") }
            .first { it.isFile }
        // The fixture stores one JSON object per line, with a flat expected response.
        val outputs = fixtures.readLines().mapNotNull { line ->
            Regex("\"expected\":\\{([^}]+)\\}").find(line)?.groupValues?.get(1)
        }
        assertTrue(outputs.size >= 23)
        for (output in outputs) {
            val fields = Regex("\"(\\w+)\":([^,]+)").findAll(output).associate {
                it.groupValues[1] to it.groupValues[2]
            }
            fun number(key: String) = fields.getValue(key).toInt()
            val percentage = fields.getValue("attendancePercentage").toDoubleOrNull()
            val totals = decodeReportTotals("attendance-v1-provisional", number("eligibleSessionCount"),
                number("presentCount"), number("absentCount"), number("permissionCount"),
                number("excludedSessionCount"), number("unresolvedSessionCount"), percentage,
                fields.getValue("percentageDefined").toBooleanStrict(), fields.getValue("incomplete").toBooleanStrict())
            assertEquals(percentage, totals.percentage)
            assertEquals(percentage?.let { String.format(java.util.Locale.ROOT, "%.1f%%", it) } ?: "N/A", totals.rateLabel)
        }
    }
}
