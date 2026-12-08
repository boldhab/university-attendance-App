package com.attendance.attendanceapp

import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.google.firebase.FirebaseApp
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class EnvironmentInstrumentedTest {
    @Test
    fun isolatedApplicationUsesDemoFirebaseProject() {
        val app = InstrumentationRegistry.getInstrumentation().targetContext
        assertEquals("com.attendance.attendanceapp.emulator", app.packageName)
        assertEquals("demo-attendify", FirebaseApp.getInstance().options.projectId)
    }
}
