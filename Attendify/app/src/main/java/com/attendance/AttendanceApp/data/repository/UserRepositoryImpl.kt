package com.attendance.attendanceapp.data.repository

import com.attendance.attendanceapp.BuildConfig
import com.attendance.attendanceapp.data.local.dao.UserDao
import com.attendance.attendanceapp.data.remote.callDemoBackend
import com.attendance.attendanceapp.data.remote.demoDocuments
import com.attendance.attendanceapp.data.remote.dto.StudentDto
import com.attendance.attendanceapp.data.remote.dto.TeacherDto
import com.google.firebase.firestore.FirebaseFirestoreException
import com.attendance.attendanceapp.data.remote.dto.UserDto
import com.attendance.attendanceapp.domain.model.Student
import com.attendance.attendanceapp.domain.model.UserStatus
import com.google.firebase.auth.FirebaseAuthUserCollisionException
import com.google.firebase.firestore.Source
import kotlinx.coroutines.CancellationException
import org.json.JSONObject
import com.attendance.attendanceapp.data.mapper.*
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.domain.repository.UserRepository
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import com.attendance.attendanceapp.data.local.db.FirebaseManager
import com.attendance.attendanceapp.domain.model.Role

class UserRepositoryImpl(
    private val userDao: com.attendance.attendanceapp.data.local.dao.UserDao,
    private val studentDao: com.attendance.attendanceapp.data.local.dao.StudentDao,
    private val teacherDao: com.attendance.attendanceapp.data.local.dao.TeacherDao
) : UserRepository {

    private val auth = FirebaseManager.auth
    private val firestore = FirebaseManager.firestore

    override fun getUserById(id: String): Flow<User?> {
        return userDao.getUserById(id).map { it?.toDomain() }
    }

    override suspend fun getUserByEmail(email: String): User? {
        return userDao.getUserByEmail(email)?.toDomain()
    }

    override fun getAllUsers(): Flow<List<User>> {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            return FirebaseManager.usersCollection.demoDocuments { doc ->
                doc.toObject(UserDto::class.java)?.takeIf { it.id == doc.id }?.toDomain()
            }
        }
        return userDao.getAllUsers().map { entities ->
            entities.map { it.toDomain() }
        }
    }

    override suspend fun insertUser(user: User): String {
        val id = userDao.insertUser(user.toEntity())
        return id.toString()
    }

    override suspend fun updateUser(user: User) {
        FirebaseManager.usersCollection.document(user.id)
            .set(user.toDto())
            .await()
        userDao.insertUser(user.toEntity())
    }

    override suspend fun approveStudent(user: User) {
        val approved = user.copy(status = UserStatus.active)
        if (BuildConfig.EMULATOR_HOST.isEmpty() || user.role != Role.student) {
            updateUser(approved)
            return
        }
        val caller = checkNotNull(auth.currentUser) { "Sign in as an administrator." }
        callDemoBackend("approveStudent", caller, JSONObject().put("studentUid", user.id))
        userDao.insertUser(approved.toEntity())
    }

    override suspend fun deleteUser(id: String) {
        userDao.deleteUserById(id)
    }

    override suspend fun signIn(email: String, password: String): Result<User> {
        return try {
            val result = auth.signInWithEmailAndPassword(email, password).await()
            val firebaseUser = checkNotNull(result.user) { "User not found." }
            val user = checkNotNull(getCurrentUser()) { "Account profile is incomplete." }
            check(user.id == firebaseUser.uid) { "Account changed during sign-in." }
            check(user.status != UserStatus.inactive) { "This account is inactive." }
            Result.success(user)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            auth.signOut()
            Result.failure(error)
        }
    }

    override suspend fun signUp(user: User, password: String, student: Student?): Result<User> {
        val demo = BuildConfig.EMULATOR_HOST.isNotEmpty()
        try {
            if (user.role == Role.teacher) {
                check(!demo) { "Teacher provisioning requires the trusted provisioning operation." }
                val uid = checkNotNull(auth.currentUser?.uid) { "Sign in as an administrator." }
                val admin = FirebaseManager.usersCollection.document(uid).get(Source.SERVER).await()
                    .toObject(UserDto::class.java)?.toDomain()
                check(admin?.id == uid && admin.role == Role.admin && admin.status == UserStatus.active) {
                    "Sign in as an active administrator."
                }
            } else {
                require(user.role == Role.student && user.status == UserStatus.pending && student != null) {
                    "Public registration is for pending student accounts."
                }
                require(user.name.isNotBlank() && student.studentId.isNotBlank() &&
                    !student.departmentId.isNullOrBlank() && student.year.isNotBlank() &&
                    student.semester.isNotBlank()) { "Complete all required student fields." }
            }
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            return Result.failure(error)
        }

        return try {
            val result = try {
                auth.createUserWithEmailAndPassword(user.email, password).await()
            } catch (collision: FirebaseAuthUserCollisionException) {
                if (!demo) throw collision
                // Recover an Auth-only signup using its authenticated owner.
                auth.signInWithEmailAndPassword(user.email, password).await()
            }
            val firebaseUser = checkNotNull(result.user) { "Signup failed." }
            val finalUser = user.copy(id = firebaseUser.uid)
            if (demo) {
                val profile = checkNotNull(student)
                callDemoBackend("registerStudent", firebaseUser, JSONObject()
                    .put("name", user.name)
                    .put("studentId", profile.studentId)
                    .put("departmentId", profile.departmentId)
                    .put("year", profile.year)
                    .put("semester", profile.semester))
            } else {
                val batch = firestore.batch()
                batch.set(FirebaseManager.usersCollection.document(firebaseUser.uid), finalUser.toDto())
                student?.let {
                    batch.set(FirebaseManager.studentsCollection.document(firebaseUser.uid),
                        it.copy(userId = firebaseUser.uid).toDto())
                }
                batch.commit().await()
            }
            userDao.insertUser(finalUser.toEntity())
            Result.success(finalUser)
        } catch (cancelled: CancellationException) {
            if (demo) auth.signOut()
            throw cancelled
        } catch (error: Exception) {
            if (demo) auth.signOut()
            Result.failure(error)
        }
    }

    override suspend fun signOut() {
        auth.signOut()
    }

    override suspend fun getCurrentUser(): User? {
        val uid = auth.currentUser?.uid ?: return null
        val document = FirebaseManager.usersCollection.document(uid).get(Source.SERVER).await()
        val dto = document.toObject(UserDto::class.java) ?: return null
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            check(dto.id == uid && Role.entries.any { it.name == document.getString("role") } &&
                UserStatus.entries.any { it.name == document.getString("status") }) {
                "Account profile identity or authorization is invalid."
            }
        } else {
            check(dto.id.isBlank() || dto.id == uid) { "Account profile identity is invalid." }
        }
        if (auth.currentUser?.uid != uid) return null
        return dto.copy(id = uid).toDomain().also { userDao.insertUser(it.toEntity()) }
    }

    override fun getUsersByRole(role: Role): Flow<List<User>> = kotlinx.coroutines.flow.channelFlow {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            FirebaseManager.usersCollection.whereEqualTo("role", role.name).demoDocuments { doc ->
                doc.toObject(UserDto::class.java)?.takeIf { it.id == doc.id }?.toDomain()
            }.collect { send(it) }
            return@channelFlow
        }
        // 1. Setup real-time listener from Firestore
        val listenerRegistration = FirebaseManager.usersCollection
            .whereEqualTo("role", role.name)
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) return@addSnapshotListener
                
                kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.IO).launch {
                    try {
                        val dtos = snapshot.toObjects(com.attendance.attendanceapp.data.remote.dto.UserDto::class.java)
                        dtos.forEach { dto ->
                            userDao.insertUser(dto.toDomain().toEntity())
                        }
                    } catch (e: Exception) {
                        // Sync failed
                    }
                }
            }

        // 2. Emit from local Room DB
        userDao.getUsersByRole(role.name).collect { entities ->
            send(entities.map { it.toDomain() })
        }

        awaitClose { listenerRegistration.remove() }
    }

    override fun getAllStudentProfiles(): Flow<List<com.attendance.attendanceapp.domain.model.Student>> = kotlinx.coroutines.flow.channelFlow {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            FirebaseManager.studentsCollection.demoDocuments { doc ->
                doc.toObject(StudentDto::class.java)?.takeIf { it.userId == doc.id }?.toDomain()
            }.collect { send(it) }
            return@channelFlow
        }
        // 1. Setup real-time listener from Firestore
        val listenerRegistration = FirebaseManager.studentsCollection
            .addSnapshotListener { snapshot, error ->
                if (error != null || snapshot == null) return@addSnapshotListener
                
                kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.IO).launch {
                    try {
                        val dtos = snapshot.toObjects(com.attendance.attendanceapp.data.remote.dto.StudentDto::class.java)
                        dtos.forEach { dto ->
                            studentDao.insertStudent(dto.toDomain().toEntity())
                        }
                    } catch (e: Exception) {
                        // Sync failed
                    }
                }
            }

        // 2. Emit from local Room DB
        studentDao.getAllStudents().collect { entities ->
            send(entities.map { it.toDomain() })
        }

        awaitClose { listenerRegistration.remove() }
    }

    override fun getStudentByUserId(userId: String): Flow<com.attendance.attendanceapp.domain.model.Student?> = kotlinx.coroutines.flow.channelFlow {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            val profile = if (userId.isBlank()) null else try {
                FirebaseManager.studentsCollection.document(userId).get(Source.SERVER).await()
                    .toObject(StudentDto::class.java)?.takeIf { it.userId == userId }?.toDomain()
            } catch (_: FirebaseFirestoreException) {
                null
            }
            send(profile)
            return@channelFlow
        }
        if (userId.isEmpty()) {
            send(null)
            return@channelFlow
        }
        
        // 1. Launch background sync from Firestore
        launch {
            try {
                val doc = FirebaseManager.studentsCollection.document(userId).get().await()
                val dto = doc.toObject(com.attendance.attendanceapp.data.remote.dto.StudentDto::class.java)
                if (dto != null) {
                    studentDao.insertStudent(dto.toDomain().toEntity())
                }
            } catch (e: Exception) {
                android.util.Log.e("UserRepo", "Student sync failed for $userId", e)
            }
        }

        // 2. Continuously emit from local Room DB
        studentDao.getStudentByUserId(userId).collect { entity ->
            try {
                send(entity?.toDomain())
            } catch (e: Exception) {
                send(null)
            }
        }
    }

    override fun getTeacherByUserId(userId: String): Flow<com.attendance.attendanceapp.domain.model.Teacher?> = kotlinx.coroutines.flow.channelFlow {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            val profile = if (userId.isBlank()) null else try {
                FirebaseManager.teachersCollection.document(userId).get(Source.SERVER).await()
                    .toObject(TeacherDto::class.java)?.takeIf { it.userId == userId }?.toDomain()
            } catch (_: FirebaseFirestoreException) {
                null
            }
            send(profile)
            return@channelFlow
        }
        try {
            val doc = FirebaseManager.teachersCollection.document(userId).get().await()
            val dto = try {
                doc.toObject(com.attendance.attendanceapp.data.remote.dto.TeacherDto::class.java)
            } catch (e: Exception) {
                null
            }
            if (dto != null) {
                val teacher = dto.toDomain()
                teacherDao.insertTeacher(teacher.toEntity())
                send(teacher)
            } else {
                teacherDao.getTeacherByUserId(userId).collect { entity ->
                    send(entity?.toDomain())
                }
            }
        } catch (e: Exception) {
            teacherDao.getTeacherByUserId(userId).collect { entity ->
                send(entity?.toDomain())
            }
        }
    }

    override suspend fun updateStudent(student: com.attendance.attendanceapp.domain.model.Student) {
        FirebaseManager.studentsCollection.document(student.userId)
            .set(student.toDto())
            .await()
        studentDao.insertStudent(student.toEntity())
    }

    override suspend fun updateTeacher(teacher: com.attendance.attendanceapp.domain.model.Teacher) {
        FirebaseManager.teachersCollection.document(teacher.userId)
            .set(teacher.toDto())
            .await()
        teacherDao.insertTeacher(teacher.toEntity())
    }

    override suspend fun sendPasswordResetEmail(email: String): Result<Unit> {
        return try {
            auth.sendPasswordResetEmail(email).await()
            android.util.Log.d("Auth", "Password reset email sent successfully to: $email")
            Result.success(Unit)
        } catch (e: Exception) {
            android.util.Log.e("Auth", "Failed to send password reset email to: $email", e)
            Result.failure(e)
        }
    }

    override suspend fun updatePassword(newPassword: String): Result<Unit> {
        return try {
            auth.currentUser?.updatePassword(newPassword)?.await()
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    override suspend fun reauthenticate(password: String): Result<Unit> {
        return try {
            val user = auth.currentUser ?: return Result.failure(Exception("No user logged in"))
            val credential = com.google.firebase.auth.EmailAuthProvider.getCredential(user.email!!, password)
            user.reauthenticate(credential).await()
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}
