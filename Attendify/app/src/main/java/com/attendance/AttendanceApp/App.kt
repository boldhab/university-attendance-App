package com.attendance.attendanceapp

import android.app.Application
import com.attendance.attendanceapp.data.local.db.AppDatabase
import com.attendance.attendanceapp.data.local.db.FirebaseManager
import com.attendance.attendanceapp.data.repository.AttendanceRepositoryImpl
import com.attendance.attendanceapp.data.repository.UserRepositoryImpl
import com.attendance.attendanceapp.domain.repository.AttendanceRepository
import com.attendance.attendanceapp.domain.repository.UserRepository
import com.google.firebase.FirebaseApp

class App : Application() {

    /** Room database — lazily initialized on first access */
    val database: AppDatabase by lazy {
        AppDatabase.getInstance(this)
    }

    val userRepository: UserRepository by lazy {
        UserRepositoryImpl(
            database.userDao(),
            database.studentDao(),
            database.teacherDao()
        ) {
            kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                (academicRepository as? com.attendance.attendanceapp.data.repository.AcademicRepositoryImpl)
                    ?.clearAcademicSessionCache()
                database.clearAllTables()
            }
        }
    }

    val attendanceRepository: AttendanceRepository by lazy {
        AttendanceRepositoryImpl()
    }

    val notificationRepository: com.attendance.attendanceapp.domain.repository.NotificationRepository by lazy {
        com.attendance.attendanceapp.data.repository.NotificationRepositoryImpl(database.notificationDao())
    }

    val academicRepository: com.attendance.attendanceapp.domain.repository.AcademicRepository by lazy {
        com.attendance.attendanceapp.data.repository.AcademicRepositoryImpl(
            database.departmentDao(),
            database.courseDao(),
            database.sectionDao(),
            database.scheduleDao(),
            database = database,
            cacheOwnerStore = com.attendance.attendanceapp.data.repository.SharedPreferencesCacheOwnerStore(this)
        )
    }

    override fun onCreate() {
        super.onCreate()
        val firebase = FirebaseApp.getApps(this).firstOrNull() ?: FirebaseApp.initializeApp(this)
        val emulatorHost = BuildConfig.EMULATOR_HOST
        if (emulatorHost.isNotEmpty()) {
            check(firebase?.options?.projectId == "demo-attendify") { "Demo Firebase configuration required" }
            FirebaseManager.auth.useEmulator(emulatorHost, 9099)
            FirebaseManager.firestore.useEmulator(emulatorHost, 8080)
        }
    }
}
