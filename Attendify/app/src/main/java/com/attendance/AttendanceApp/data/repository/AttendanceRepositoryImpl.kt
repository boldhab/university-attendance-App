package com.attendance.attendanceapp.data.repository

import com.attendance.attendanceapp.data.local.dao.AttendanceDao
import com.attendance.attendanceapp.data.local.dao.SessionDao
import com.attendance.attendanceapp.BuildConfig
import com.attendance.attendanceapp.data.local.db.FirebaseManager
import com.attendance.attendanceapp.data.mapper.toDomain
import com.attendance.attendanceapp.data.mapper.toEntity
import com.attendance.attendanceapp.data.mapper.toDto
import com.attendance.attendanceapp.data.remote.demoDocuments
import com.attendance.attendanceapp.data.remote.dto.SessionDto
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.Source
import com.google.firebase.firestore.FirebaseFirestoreException
import com.attendance.attendanceapp.data.remote.dto.AttendanceDto
import com.attendance.attendanceapp.domain.model.Attendance
import com.attendance.attendanceapp.domain.model.Session
import com.attendance.attendanceapp.domain.repository.AttendanceRepository
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.awaitClose

class AttendanceRepositoryImpl(
    private val attendanceDao: AttendanceDao,
    private val sessionDao: SessionDao
) : AttendanceRepository {

    private val exceptionHandler = kotlinx.coroutines.CoroutineExceptionHandler { _, throwable ->
        android.util.Log.e("AttendanceRepo", "Background coroutine failed", throwable)
    }
    
    private val repositoryScope = CoroutineScope(Dispatchers.IO + exceptionHandler)

    override fun getAllSessions(): Flow<List<Session>> = channelFlow {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            FirebaseManager.sessionsCollection.demoDocuments(::sessionFromDocument).collect { send(it) }
            return@channelFlow
        }
        // 1. Listen for sessions from Firestore in REAL-TIME
        val listenerRegistration = FirebaseManager.sessionsCollection
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) return@addSnapshotListener
                
                repositoryScope.launch {
                    try {
                        val sessions = snapshot.toObjects(SessionDto::class.java)
                        // Batch update Room to avoid flickering
                        sessions.forEach { dto ->
                            sessionDao.insertSession(dto.toDomain().toEntity())
                        }
                    } catch (e: Exception) {
                        // Log or handle deserialization errors
                    }
                }
            }

        // 2. Emit from local Room DB whenever it changes
        launch {
            sessionDao.getAllSessions().collect { entities ->
                send(entities.map { it.toDomain() })
            }
        }

        awaitClose { listenerRegistration.remove() }
    }

    override fun getSessionById(id: String): Flow<Session?> = channelFlow {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            val session = try {
                sessionFromDocument(FirebaseManager.sessionsCollection.document(id).get(Source.SERVER).await())
            } catch (_: FirebaseFirestoreException) {
                null
            }
            send(session)
            return@channelFlow
        }
        val listenerRegistration = FirebaseManager.sessionsCollection.document(id)
            .addSnapshotListener { snapshot, error ->
                if (error != null) return@addSnapshotListener
                
                try {
                    snapshot?.toObject(SessionDto::class.java)?.let { dto ->
                        repositoryScope.launch {
                            sessionDao.insertSession(dto.toDomain().toEntity())
                        }
                    }
                } catch (e: Exception) {
                    // Log or handle
                }
            }

        launch {
            sessionDao.getSessionById(id).collect { entity ->
                send(entity?.toDomain())
            }
        }

        awaitClose { listenerRegistration.remove() }
    }

    override suspend fun insertSession(session: Session): String {
        check(BuildConfig.EMULATOR_HOST.isEmpty()) { "This action requires the trusted attendance service." }
        val id = if (session.id.isEmpty()) java.util.UUID.randomUUID().toString() else session.id
        val finalSession = session.copy(id = id)
        
        sessionDao.insertSession(finalSession.toEntity())
        
        try {
            FirebaseManager.sessionsCollection.document(id)
                .set(finalSession.toDto())
                .await()
        } catch (e: Exception) {}
        
        return id
    }

    override suspend fun deleteSession(id: String) {
        check(BuildConfig.EMULATOR_HOST.isEmpty()) { "This action requires the trusted attendance service." }
        sessionDao.deleteSessionById(id)
        try {
            FirebaseManager.sessionsCollection.document(id).delete().await()
        } catch (e: Exception) {}
    }

    override fun getAllAttendance(): Flow<List<Attendance>> = channelFlow {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            FirebaseManager.attendanceCollection.demoDocuments(::attendanceFromDocument).collect { send(it) }
            return@channelFlow
        }
        val listenerRegistration = FirebaseManager.attendanceCollection
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) return@addSnapshotListener
                
                repositoryScope.launch {
                    try {
                        snapshot.documents.forEach { doc -> cacheAttendance(doc) }
                    } catch (e: Exception) {}
                }
            }

        launch {
            attendanceDao.getAllAttendanceRecords().collect { entities ->
                send(entities.mapNotNull { entity ->
                    try {
                        entity.toDomain()
                    } catch (_: IllegalArgumentException) {
                        android.util.Log.w("AttendanceRepo", "Ignoring invalid cached attendance row")
                        null
                    }
                })
            }
        }

        awaitClose { listenerRegistration.remove() }
    }

    override fun getAttendanceBySession(sessionId: String): Flow<List<Attendance>> = channelFlow {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            FirebaseManager.attendanceCollection.whereEqualTo("sessionId", sessionId)
                .demoDocuments(::attendanceFromDocument).collect { send(it) }
            return@channelFlow
        }
        val listenerRegistration = FirebaseManager.attendanceCollection
            .whereEqualTo("sessionId", sessionId)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) return@addSnapshotListener
                
                repositoryScope.launch {
                    try {
                        snapshot.documents.forEach { doc -> cacheAttendance(doc) }
                    } catch (e: Exception) {
                        android.util.Log.e("AttendanceRepo", "Attendance sync failed", e)
                    }
                }
            }

        launch {
            attendanceDao.getAttendanceBySession(sessionId).collect { entities ->
                send(entities.mapNotNull { entity ->
                    try {
                        entity.toDomain()
                    } catch (_: IllegalArgumentException) {
                        android.util.Log.w("AttendanceRepo", "Ignoring invalid cached attendance row")
                        null
                    }
                })
            }
        }

        awaitClose { listenerRegistration.remove() }
    }

    override fun getAttendanceByStudent(studentId: String): Flow<List<Attendance>> = channelFlow {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            FirebaseManager.attendanceCollection.whereEqualTo("studentId", studentId)
                .demoDocuments(::attendanceFromDocument).collect { send(it) }
            return@channelFlow
        }
        val listenerRegistration = FirebaseManager.attendanceCollection
            .whereEqualTo("studentId", studentId)
            .addSnapshotListener { snapshot, error ->
                if (error != null) return@addSnapshotListener
                
                repositoryScope.launch {
                    snapshot?.documents?.forEach { doc -> cacheAttendance(doc) }
                }
            }

        launch {
            attendanceDao.getAttendanceByStudent(studentId).collect { entities ->
                send(entities.mapNotNull { entity ->
                    try {
                        entity.toDomain()
                    } catch (_: IllegalArgumentException) {
                        android.util.Log.w("AttendanceRepo", "Ignoring invalid cached attendance row")
                        null
                    }
                })
            }
        }

        awaitClose { listenerRegistration.remove() }
    }

    private fun sessionFromDocument(doc: DocumentSnapshot): Session? {
        val dto = doc.toObject(SessionDto::class.java) ?: return null
        if (dto.sessionId.isNotBlank() && dto.sessionId != doc.id) return null
        if (dto.scheduleId.isBlank()) return null
        return dto.copy(sessionId = doc.id).toDomain()
    }

    private fun attendanceFromDocument(doc: DocumentSnapshot): Attendance? {
        val dto = doc.toObject(AttendanceDto::class.java) ?: return null
        if (dto.id.isNotBlank() && dto.id != doc.id) return null
        return dto.copy(id = doc.id).toDomain()
    }

    private suspend fun cacheAttendance(doc: com.google.firebase.firestore.DocumentSnapshot) {
        val attendance = try {
            attendanceFromDocument(doc) ?: return
        } catch (_: IllegalArgumentException) {
            android.util.Log.w("AttendanceRepo", "Ignoring invalid remote attendance row")
            return
        } catch (_: RuntimeException) {
            android.util.Log.w("AttendanceRepo", "Unable to decode remote attendance row")
            return
        }
        attendanceDao.insertAttendance(attendance.toEntity())
    }

    override suspend fun markAttendance(attendance: Attendance) {
        check(BuildConfig.EMULATOR_HOST.isEmpty()) { "This action requires the trusted attendance service." }
        attendanceDao.insertAttendance(attendance.toEntity())
        try {
            FirebaseManager.attendanceCollection.document(attendance.id)
                .set(attendance.toDto())
                .await()
        } catch (e: Exception) {}
    }

    override suspend fun deleteAttendance(id: String) {
        check(BuildConfig.EMULATOR_HOST.isEmpty()) { "This action requires the trusted attendance service." }
        attendanceDao.deleteAttendanceById(id)
        try {
            FirebaseManager.attendanceCollection.document(id).delete().await()
        } catch (e: Exception) {}
    }

    override suspend fun deactivateAllSessions() {
        check(BuildConfig.EMULATOR_HOST.isEmpty()) { "This action requires the trusted attendance service." }
        sessionDao.deactivateAllSessions()
        try {
            val activeSessions = FirebaseManager.sessionsCollection.whereEqualTo("isActive", true).get().await()
            activeSessions.documents.forEach { doc ->
                doc.reference.update("isActive", false).await()
            }
        } catch (e: Exception) {}
    }

    override suspend fun syncWithBackend() {
        // Real-time listeners handle sync
    }

    override suspend fun findSessionByQrCode(qrCode: String): Session? {
        check(BuildConfig.EMULATOR_HOST.isEmpty()) { "This action requires the trusted attendance service." }
        // 1. Check Local Room DB first (fastest)
        val localSessions = sessionDao.getAllSessions().first()
        val localMatch = localSessions.find { it.qrCode == qrCode && it.isActive }
        if (localMatch != null) return localMatch.toDomain()
        
        // 2. If not found locally, check Firestore directly (fallback)
        return try {
            val snapshot = FirebaseManager.sessionsCollection
                .whereEqualTo("qrCode", qrCode)
                .whereEqualTo("isActive", true)
                .get().await()
            
            val dto = try { 
                snapshot.toObjects(SessionDto::class.java).firstOrNull()
            } catch (e: Exception) {
                null
            }
            dto?.toDomain()?.also { session ->
                // Cache it locally for next time
                sessionDao.insertSession(session.toEntity())
            }
        } catch (e: Exception) {
            null
        }
    }
}
