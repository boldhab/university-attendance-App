package com.attendance.attendanceapp.data.repository

import com.attendance.attendanceapp.BuildConfig
import com.attendance.attendanceapp.data.remote.callDemoBackend
import com.attendance.attendanceapp.data.remote.demoDocuments
import com.attendance.attendanceapp.data.remote.toAcademicRelationship
import com.attendance.attendanceapp.domain.model.AcademicRelationship
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import org.json.JSONObject
import com.attendance.attendanceapp.data.remote.dto.CourseDto
import com.attendance.attendanceapp.data.remote.dto.ScheduleDto
import com.google.firebase.firestore.CollectionReference
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.Source

import com.attendance.attendanceapp.data.local.dao.CourseDao
import com.attendance.attendanceapp.data.local.dao.DepartmentDao
import com.attendance.attendanceapp.data.local.dao.ScheduleDao
import com.attendance.attendanceapp.data.local.dao.SectionDao
import com.attendance.attendanceapp.data.mapper.*
import com.attendance.attendanceapp.domain.model.Course
import com.attendance.attendanceapp.domain.model.Department
import com.attendance.attendanceapp.domain.model.Schedule
import com.attendance.attendanceapp.domain.model.Section
import com.attendance.attendanceapp.domain.repository.AcademicRepository
import com.attendance.attendanceapp.data.local.db.FirebaseManager
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flow
import androidx.room.withTransaction
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.flow.channelFlow
import kotlinx.coroutines.launch

interface AcademicCacheOwnerStore {
    fun getOwnerUid(): String?
    fun setOwnerUid(uid: String?)
}

class InMemoryCacheOwnerStore : AcademicCacheOwnerStore {
    @Volatile
    private var ownerUid: String? = null
    override fun getOwnerUid(): String? = ownerUid
    override fun setOwnerUid(uid: String?) {
        ownerUid = uid
    }
}

class SharedPreferencesCacheOwnerStore(context: android.content.Context) : AcademicCacheOwnerStore {
    private val prefs = context.getSharedPreferences("attendify_academic_cache", android.content.Context.MODE_PRIVATE)
    override fun getOwnerUid(): String? = prefs.getString("cache_owner_uid", null)
    override fun setOwnerUid(uid: String?) {
        prefs.edit().apply {
            if (uid == null) remove("cache_owner_uid") else putString("cache_owner_uid", uid)
        }.apply()
    }
}

class AcademicRepositoryImpl(
    private val departmentDao: DepartmentDao,
    private val courseDao: CourseDao,
    private val sectionDao: SectionDao,
    private val scheduleDao: ScheduleDao,
    private val database: androidx.room.RoomDatabase? = null,
    private val cacheOwnerStore: AcademicCacheOwnerStore = InMemoryCacheOwnerStore()
) : AcademicRepository {
    private val scheduleError = kotlinx.coroutines.flow.MutableStateFlow<String?>(null)
    private val sessionMutex = Mutex()
    private val cacheOwnerState = kotlinx.coroutines.flow.MutableStateFlow(cacheOwnerStore.getOwnerUid())

    private fun updateCacheOwner(uid: String?) {
        cacheOwnerStore.setOwnerUid(uid)
        cacheOwnerState.value = uid
    }

    private fun authUidFlow(): Flow<String?> = callbackFlow {
        val auth = FirebaseManager.auth
        trySend(auth.currentUser?.uid)
        val listener = com.google.firebase.auth.FirebaseAuth.AuthStateListener { firebaseAuth ->
            trySend(firebaseAuth.currentUser?.uid)
        }
        auth.addAuthStateListener(listener)
        awaitClose { auth.removeAuthStateListener(listener) }
    }.distinctUntilChanged()

    private suspend fun clearAcademicCache() {
        val block: suspend () -> Unit = {
            departmentDao.deleteAll()
            courseDao.deleteAll()
            scheduleDao.deleteAll()
        }
        if (database != null) {
            database.withTransaction(block)
        } else {
            block()
        }
    }

    suspend fun clearAcademicSessionCache() {
        sessionMutex.withLock {
            clearAcademicCache()
            updateCacheOwner(null)
        }
    }

    private suspend fun ensureSessionForRead(uid: String?): Boolean {
        val authenticatedUid = uid ?: return false
        sessionMutex.withLock {
            val currentOwner = cacheOwnerStore.getOwnerUid()
            if (currentOwner != null && currentOwner != authenticatedUid) {
                clearAcademicCache()
                updateCacheOwner(null)
            }
        }
        val account = FirebaseManager.usersCollection.document(authenticatedUid).get(Source.SERVER).await()
        val id = account.getString("id")
        val role = account.getString("role")
        val status = account.getString("status")
        val valid = id == authenticatedUid && status == "active" && role in setOf("admin", "teacher", "student")
        if (!valid) return false

        return sessionMutex.withLock {
            if (FirebaseManager.auth.currentUser?.uid == authenticatedUid) {
                updateCacheOwner(authenticatedUid)
                true
            } else {
                false
            }
        }
    }

    @OptIn(ExperimentalCoroutinesApi::class)
    private fun <T> gatedRoomFlow(roomFlow: Flow<List<T>>): Flow<List<T>> =
        kotlinx.coroutines.flow.combine(authUidFlow(), cacheOwnerState) { uid, ownerUid ->
            uid != null && ownerUid == uid
        }.distinctUntilChanged().flatMapLatest { allowed ->
            if (allowed) {
                roomFlow
            } else {
                kotlinx.coroutines.flow.flowOf(emptyList())
            }
        }
    override val scheduleSyncError: kotlinx.coroutines.flow.StateFlow<String?> = scheduleError


    override suspend fun getAcademicRelationships(): List<AcademicRelationship> {
        if (BuildConfig.EMULATOR_HOST.isEmpty()) return emptyList()
        val caller = FirebaseManager.currentUser ?: return emptyList()
        return buildList {
            var cursor: String? = null
            do {
                val result = callDemoBackend(
                    "academicContext", caller, JSONObject().put("after", cursor ?: JSONObject.NULL)
                )
                val relationships = result.getJSONArray("relationships")
                for (index in 0 until relationships.length()) {
                    add(relationships.getJSONObject(index).toAcademicRelationship())
                }
                cursor = if (result.isNull("next")) null else result.getString("next")
            } while (cursor != null && FirebaseManager.currentUser?.uid == caller.uid)
            if (FirebaseManager.currentUser?.uid != caller.uid) clear()
        }
    }

    private suspend fun relationshipsForDiscovery(): List<AcademicRelationship> =
        try {
            getAcademicRelationships()
        } catch (error: CancellationException) {
            throw error
        } catch (_: Exception) {
            android.util.Log.w("AcademicRepo", "Explicit academic relationships unavailable")
            emptyList()
        }

    private suspend fun demoScheduleScope(uid: String): Pair<String, Query>? {
        val account = FirebaseManager.usersCollection.document(uid).get(Source.SERVER).await()
        if (account.getString("status") != "active" || account.getString("id") != uid) return null
        val role = account.getString("role") ?: return null
        val query: Query = when (role) {
            "admin" -> FirebaseManager.schedulesCollection
            "teacher" -> FirebaseManager.schedulesCollection.whereEqualTo("teacherUid", uid)
            "student" -> {
                val profile = FirebaseManager.studentsCollection.document(uid).get(Source.SERVER).await()
                val department = profile.getString("departmentId") ?: return null
                val year = profile.getString("year") ?: return null
                val semester = profile.getString("semester") ?: return null
                FirebaseManager.schedulesCollection
                    .whereEqualTo("departmentId", department)
                    .whereEqualTo("year", year)
                    .whereEqualTo("semester", semester)
            }
            else -> return null
        }
        return role to query
    }

    override fun getAllDepartments(): Flow<List<Department>> = channelFlow {
        launch(Dispatchers.IO) {
            try {
                if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
                    val catalogue = callDemoBackend("registrationDepartments").getJSONArray("departments")
                    val remoteDepts = List(catalogue.length()) { index ->
                        val department = catalogue.getJSONObject(index)
                        com.attendance.attendanceapp.data.remote.dto.DepartmentDto(
                            id = department.getString("id"), name = department.getString("name")
                        )
                    }
                    syncEntitiesToRoom(
                        remoteItems = remoteDepts,
                        map = { it.toDomain().toEntity() },
                        keySelector = { it.id },
                        insertBatch = { departmentDao.insertAll(it) },
                        onItemSkipped = { android.util.Log.w("AcademicRepo", "Skipping invalid department record") },
                        onFailure = { error -> android.util.Log.w("AcademicRepo", "Failed to persist departments", error) }
                    )
                } else {
                    authUidFlow().collectLatest { uid ->
                        if (!ensureSessionForRead(uid)) return@collectLatest
                        val remoteDepts = FirebaseManager.departmentsCollection.get().await()
                            .toObjects(com.attendance.attendanceapp.data.remote.dto.DepartmentDto::class.java)
                        if (FirebaseManager.auth.currentUser?.uid != uid) return@collectLatest
                        syncEntitiesToRoom(
                            remoteItems = remoteDepts,
                            map = { it.toDomain().toEntity() },
                            keySelector = { it.id },
                            insertBatch = { departmentDao.insertAll(it) },
                            onItemSkipped = { android.util.Log.w("AcademicRepo", "Skipping invalid department record") },
                            onFailure = { error -> android.util.Log.w("AcademicRepo", "Failed to persist departments", error) }
                        )
                    }
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.w("AcademicRepo", "Failed to sync departments", error)
            }
        }

        // 2. Emit local data (this runs indefinitely)
        gatedRoomFlow(departmentDao.getAllDepartments().map { entities ->
            entities.map { it.toDomain() }
        }).collect { send(it) }
    }

    override fun getDepartmentById(id: String): Flow<Department?> {
        return departmentDao.getDepartmentById(id).map { it?.toDomain() }
    }

    override suspend fun insertDepartment(department: Department): String {
        error("This action requires trusted academic management.")
    }

    override suspend fun deleteDepartment(id: String) {
        error("This action requires trusted academic management.")
    }

    override fun getAllCourses(): Flow<List<Course>> = channelFlow {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            val caller = FirebaseManager.currentUser?.uid
            val result = caller?.let { readDemoAcademics(it, FirebaseManager.coursesCollection, CourseDto::class.java) }
            val courses = result?.rows.orEmpty()
                .filter { result?.role == "admin" || it.academicVersion == null }.map { it.toDomain() }
            val relationships = if (result?.role in setOf("teacher", "student")) relationshipsForDiscovery() else emptyList()
            if (FirebaseManager.currentUser?.uid == caller) {
                send((relationships.map { it.course } + courses).distinctBy { it.id })
            } else {
                send(emptyList())
            }
            return@channelFlow
        }
        launch(Dispatchers.IO) {
            try {
                authUidFlow().collectLatest { uid ->
                    if (!ensureSessionForRead(uid)) return@collectLatest
                    val account = FirebaseManager.usersCollection.document(uid!!).get(Source.SERVER).await()
                    val role = account.getString("role")
                    val query: Query = when (role) {
                        "admin" -> FirebaseManager.coursesCollection
                        "teacher" -> {
                            val deptId = FirebaseManager.teachersCollection.document(uid).get(Source.SERVER).await().getString("departmentId")
                                ?: return@collectLatest
                            FirebaseManager.coursesCollection.whereEqualTo("departmentId", deptId)
                        }
                        "student" -> {
                            val profile = FirebaseManager.studentsCollection.document(uid).get(Source.SERVER).await()
                            val deptId = profile.getString("departmentId") ?: return@collectLatest
                            val year = profile.getString("year") ?: return@collectLatest
                            val semester = profile.getString("semester") ?: return@collectLatest
                            FirebaseManager.coursesCollection
                                .whereEqualTo("departmentId", deptId)
                                .whereEqualTo("year", year)
                                .whereEqualTo("semester", semester)
                        }
                        else -> return@collectLatest
                    }
                    val remoteCourses = query.get().await().toObjects(CourseDto::class.java)
                    if (FirebaseManager.auth.currentUser?.uid != uid) return@collectLatest
                    syncEntitiesToRoom(
                        remoteItems = remoteCourses,
                        map = { it.toDomain().toEntity() },
                        keySelector = { it.courseId },
                        insertBatch = { courseDao.insertAll(it) },
                        onItemSkipped = { android.util.Log.w("AcademicRepo", "Skipping invalid course record") },
                        onFailure = { error -> android.util.Log.w("AcademicRepo", "Failed to persist courses", error) }
                    )
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.w("AcademicRepo", "Failed to sync courses", error)
            }
        }

        gatedRoomFlow(courseDao.getAllCourses().map { entities ->
            entities.map { it.toDomain() }
        }).collect { send(it) }
    }

    override fun getCoursesByDepartment(departmentId: String): Flow<List<Course>> {
        return courseDao.getCoursesByDepartment(departmentId).map { entities ->
            entities.map { it.toDomain() }
        }
    }

    override fun getCourseById(id: String): Flow<Course?> {
        return courseDao.getCourseById(id).map { it?.toDomain() }
    }

    override suspend fun insertCourse(course: Course): String {
        error("This action requires trusted academic management.")
    }

    override suspend fun deleteCourse(id: String) {
        error("This action requires trusted academic management.")
    }

    override fun getSectionsByCourse(courseId: String): Flow<List<Section>> {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            return flow {
                emit(relationshipsForDiscovery().filter { it.course.id == courseId }.mapNotNull { it.section }.distinctBy { it.id })
            }
        }
        return sectionDao.getSectionsByCourse(courseId).map { entities ->
            entities.map { it.toDomain() }
        }
    }

    override suspend fun insertSection(section: Section): String {
        return sectionDao.insertSection(section.toEntity()).toString()
    }

    override suspend fun deleteSection(id: String) {
        sectionDao.deleteSectionById(id)
    }

    @OptIn(ExperimentalCoroutinesApi::class)
    override fun getAllSchedules(): Flow<List<Schedule>> = channelFlow {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            val caller = FirebaseManager.currentUser?.uid
            if (caller == null) {
                send(emptyList())
                return@channelFlow
            }
            try {
                val scope = demoScheduleScope(caller)
                if (scope == null) {
                    scheduleError.value = "Schedules could not be verified. Check your connection and account access."
                    send(emptyList())
                    return@channelFlow
                }
                val (role, query) = scope
                query.demoDocuments { doc ->
                    doc.toObject(ScheduleDto::class.java)
                        ?.takeIf { it.status == null || it.status == "active" }
                        ?.toDomain()
                }.collectLatest { schedules ->
                    if (FirebaseManager.currentUser?.uid != caller) {
                        send(emptyList())
                        return@collectLatest
                    }
                    val filtered = try {
                        val relationships = if (role != "admin" && schedules.any { it.academicPeriodId != null }) {
                            getAcademicRelationships()
                        } else emptyList()
                        scheduleError.value = null
                        if (FirebaseManager.currentUser?.uid != caller) emptyList()
                        else if (role == "admin") schedules
                        else schedules.filter { s -> s.academicPeriodId == null || relationships.any { it.permitsSchedule(s) } }
                    } catch (cancelled: CancellationException) {
                        throw cancelled
                    } catch (_: Exception) {
                        scheduleError.value = "Schedules could not be verified. Check your connection and account access."
                        emptyList()
                    }
                    send(filtered)
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (_: Exception) {
                scheduleError.value = "Schedules could not be verified. Check your connection and account access."
                send(emptyList())
            }
            return@channelFlow
        }
        launch(Dispatchers.IO) {
            try {
                authUidFlow().collectLatest { uid ->
                    if (!ensureSessionForRead(uid)) return@collectLatest
                    val account = FirebaseManager.usersCollection.document(uid!!).get(Source.SERVER).await()
                    val role = account.getString("role")
                    val query: Query = when (role) {
                        "admin" -> FirebaseManager.schedulesCollection
                        "teacher" -> FirebaseManager.schedulesCollection.whereEqualTo("teacherUid", uid)
                        "student" -> {
                            val profile = FirebaseManager.studentsCollection.document(uid).get(Source.SERVER).await()
                            val deptId = profile.getString("departmentId") ?: return@collectLatest
                            val year = profile.getString("year") ?: return@collectLatest
                            val semester = profile.getString("semester") ?: return@collectLatest
                            FirebaseManager.schedulesCollection
                                .whereEqualTo("departmentId", deptId)
                                .whereEqualTo("year", year)
                                .whereEqualTo("semester", semester)
                        }
                        else -> return@collectLatest
                    }
                    val remoteSchedules = query.get().await().toObjects(ScheduleDto::class.java)
                    if (FirebaseManager.auth.currentUser?.uid != uid) return@collectLatest
                    val persisted = syncEntitiesToRoom(
                        remoteItems = remoteSchedules,
                    map = { it.toDomain().toEntity() },
                    keySelector = { it.scheduleId },
                    insertBatch = { scheduleDao.insertAll(it) },
                    onItemSkipped = { android.util.Log.w("AcademicRepo", "Skipping invalid schedule record") },
                    onFailure = { error -> android.util.Log.w("AcademicRepo", "Failed to persist schedules", error) }
                )
                scheduleError.value = if (persisted) null else "Schedules could not be saved locally."
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.w("AcademicRepo", "Failed to sync schedules", error)
                scheduleError.value = "Schedules could not be verified. Check your connection and account access."
            }
        }

        gatedRoomFlow(scheduleDao.getAllSchedules().map { entities ->
            entities.map { it.toDomain() }
        }).collect { send(it) }
    }

    private data class ScopedRead<T>(val role: String, val rows: List<T>)

    private suspend fun <T : Any> readDemoAcademics(uid: String, collection: CollectionReference, type: Class<T>): ScopedRead<T>? {
        try {
            val account = FirebaseManager.usersCollection.document(uid).get(Source.SERVER).await()
            if (account.getString("status") != "active" || account.getString("id") != uid) return null
            val role = account.getString("role") ?: return null
            val query = when (role) {
                "admin" -> collection
                "teacher" -> if (collection.id == "schedules") {
                    collection.whereEqualTo("teacherUid", uid)
                } else {
                    val dept = FirebaseManager.teachersCollection.document(uid).get(Source.SERVER).await()
                        .getString("departmentId") ?: return null
                    collection.whereEqualTo("departmentId", dept)
                }
                "student" -> {
                    val profile = FirebaseManager.studentsCollection.document(uid).get(Source.SERVER).await()
                    val department = profile.getString("departmentId") ?: return null
                    val year = profile.getString("year") ?: return null
                    val semester = profile.getString("semester") ?: return null
                    collection.whereEqualTo("departmentId", department)
                        .whereEqualTo("year", year)
                        .whereEqualTo("semester", semester)
                }
                else -> return null
            }
            return ScopedRead(role, query.get(Source.SERVER).await().toObjects(type))
        } catch (_: FirebaseFirestoreException) {
            android.util.Log.w("AcademicRepo", "Scoped academic data unavailable")
            return null
        }
    }

    override fun getSchedulesByCourse(courseId: String): Flow<List<Schedule>> {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) return getAllSchedules().map { rows -> rows.filter { it.courseId == courseId } }
        return scheduleDao.getSchedulesByCourse(courseId).map { entities ->
            entities.map { it.toDomain() }
        }
    }

    override fun getSchedulesByTeacher(teacherId: String): Flow<List<Schedule>> = channelFlow {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            if (FirebaseManager.currentUser?.uid != teacherId) {
                send(emptyList())
                return@channelFlow
            }
            getAllSchedules()
                .map { rows -> rows.filter { it.teacherId == teacherId } }
                .collect { send(it) }
            return@channelFlow
        }
        launch(Dispatchers.IO) {
            try {
                val snapshot = FirebaseManager.schedulesCollection.whereEqualTo("teacherUid", teacherId).get().await()
                val remoteSchedules = snapshot.toObjects(ScheduleDto::class.java)
                val persisted = syncEntitiesToRoom(
                    remoteItems = remoteSchedules,
                    map = { it.toDomain().toEntity() },
                    keySelector = { it.scheduleId },
                    insertBatch = { scheduleDao.insertAll(it) },
                    onItemSkipped = { android.util.Log.w("AcademicRepo", "Skipping invalid teacher schedule record") },
                    onFailure = { error -> android.util.Log.w("AcademicRepo", "Failed to persist teacher schedules", error) }
                )
                scheduleError.value = if (persisted) null else "Schedules could not be saved locally."
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                android.util.Log.w("AcademicRepo", "Failed to sync teacher schedules", error)
                scheduleError.value = "Schedules could not be verified. Check your connection and account access."
            }
        }

        scheduleDao.getSchedulesByTeacher(teacherId).collect { entities ->
            send(entities.map { it.toDomain() })
        }
    }

    override fun getScheduleById(id: String): Flow<Schedule?> {
        return scheduleDao.getScheduleById(id).map { it?.toDomain() }
    }

    override suspend fun insertSchedule(schedule: Schedule): String {
        error("This action requires trusted academic management.")
    }

    override suspend fun deleteSchedule(id: String) {
        error("This action requires trusted academic management.")
    }
}
