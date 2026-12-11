package com.attendance.attendanceapp

import org.junit.Assert.assertEquals
import org.junit.Test

class EnvironmentTest {
    @Test
    fun debugBuildDoesNotEnableEmulatorRouting() {
        assertEquals("", BuildConfig.EMULATOR_HOST)
        assertEquals("com.attendance.attendanceapp", BuildConfig.APPLICATION_ID)
    }
}
