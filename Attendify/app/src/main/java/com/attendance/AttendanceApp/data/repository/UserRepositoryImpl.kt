package com.attendance.attendanceapp.data.repository

import com.attendance.attendanceapp.BuildConfig
import com.attendance.attendanceapp.data.local.dao.UserDao
import com.attendance.attendanceapp.data.remote.callDemoBackend
import com.attendance.attendanceapp.data.remote.demoDocument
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
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChanged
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
    private val teacherDao: com.attendance.attendanceapp.data.local.dao.TeacherDao,
    private val onSignOutClearCache: suspend () -> Unit = {}
) : UserRepository {

    private val auth = FirebaseManager.auth

    override fun getUserById(id: String): Flow<User?> {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            return FirebaseManager.usersCollection.document(id).demoDocument { doc ->
                doc.toObject(UserDto::class.java)?.takeIf { it.id == doc.id }?.toDomain()
            }
        }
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
        val caller = checkNotNull(getCurrentUser()) { "Sign in to update your profile." }
        check(caller.status == UserStatus.active && caller.id == user.id &&
            caller.role == user.role && caller.email == user.email && caller.status == user.status) {
            "Only your own profile name can be changed here."
        }
        val name = user.name.trim()
        require(name.isNotEmpty() && name.length <= 120) { "Enter a valid name." }
        FirebaseManager.usersCollection.document(caller.id).update("name", name).await()
        userDao.insertUser(caller.copy(name = name).toEntity())
    }

    override suspend fun approveStudent(user: User) {
        check(user.role == Role.student) { "Only pending student accounts can be approved here." }
        val caller = checkNotNull(auth.currentUser) { "Sign in as an administrator." }
        callDemoBackend("approveStudent", caller, JSONObject().put("studentUid", user.id))
    }

    override suspend fun deactivateAccount(user: User) {
        val caller = checkNotNull(auth.currentUser) { "Sign in as an administrator." }
        callDemoBackend("deactivateAccount", caller, JSONObject()
            .put("targetUid", user.id)
            .put("expectedStatus", user.status.name))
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
        var attemptedAuth = false
        return try {
            check(user.role != Role.teacher) { "Teacher provisioning requires the trusted provisioning operation." }
            check(BuildConfig.EMULATOR_HOST.isNotEmpty()) { "Trusted registration is unavailable in this build." }
            require(user.role == Role.student && user.status == UserStatus.pending && student != null) {
                "Public registration is for pending student accounts."
            }
            require(user.name.isNotBlank() && student.studentId.isNotBlank() &&
                !student.departmentId.isNullOrBlank() && student.year.isNotBlank() &&
                student.semester.isNotBlank()) { "Complete all required student fields." }

            attemptedAuth = true
            val result = try {
                auth.createUserWithEmailAndPassword(user.email, password).await()
            } catch (_: FirebaseAuthUserCollisionException) {
                // A retry resumes an Auth-only signup after proving ownership.
                auth.signInWithEmailAndPassword(user.email, password).await()
            }
            val firebaseUser = checkNotNull(result.user) { "Signup failed." }
            callDemoBackend("registerStudent", firebaseUser, JSONObject()
                .put("name", user.name)
                .put("studentId", student.studentId)
                .put("departmentId", student.departmentId)
                .put("year", student.year)
                .put("semester", student.semester))
            val finalUser = user.copy(id = firebaseUser.uid)
            userDao.insertUser(finalUser.toEntity())
            Result.success(finalUser)
        } catch (cancelled: CancellationException) {
            if (attemptedAuth) auth.signOut()
            throw cancelled
        } catch (error: Exception) {
            if (attemptedAuth) auth.signOut()
            Result.failure(error)
        }
    }

    override fun observeAuthUid(): Flow<String?> = callbackFlow {
        val listener = com.google.firebase.auth.FirebaseAuth.AuthStateListener { firebaseAuth ->
            trySend(firebaseAuth.currentUser?.uid)
        }
        trySend(auth.currentUser?.uid)
        auth.addAuthStateListener(listener)
        awaitClose { auth.removeAuthStateListener(listener) }
    }.distinctUntilChanged()

    override suspend fun signOut() {
        auth.signOut()
        if (BuildConfig.EMULATOR_HOST.isEmpty()) {
            onSignOutClearCache()
        }
    }

    override suspend fun getCurrentUser(): User? {
        val uid = auth.currentUser?.uid ?: return null
        val document = FirebaseManager.usersCollection.document(uid).get(Source.SERVER).await()
        val dto = document.toObject(UserDto::class.java) ?: return null
        check(dto.id == uid && Role.entries.any { it.name == document.getString("role") } &&
            UserStatus.entries.any { it.name == document.getString("status") }) {
            "Account profile identity or authorization is invalid."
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
                if (error != null || snapshot == null) {
                    if (error != null) android.util.Log.w("UserRepo", "Failed to sync users by role", error)
                    return@addSnapshotListener
                }
                
                launch(kotlinx.coroutines.Dispatchers.IO) {
                    val dtos = snapshot.toObjects(com.attendance.attendanceapp.data.remote.dto.UserDto::class.java)
                    syncEntitiesToRoom(
                        remoteItems = dtos,
                        map = { it.toDomain().toEntity() },
                        keySelector = { it.id },
                        insertBatch = { userDao.insertAll(it) },
                        onItemSkipped = { android.util.Log.w("UserRepo", "Skipping invalid user record") },
                        onFailure = { e -> android.util.Log.w("UserRepo", "Failed to persist synced users", e) }
                    )
                }
            }

        // 2. Emit from local Room DB
        launch {
            userDao.getUsersByRole(role.name).collect { entities ->
                send(entities.map { it.toDomain() })
            }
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
                if (error != null || snapshot == null) {
                    if (error != null) android.util.Log.w("UserRepo", "Failed to sync student profiles", error)
                    return@addSnapshotListener
                }
                
                launch(kotlinx.coroutines.Dispatchers.IO) {
                    val dtos = snapshot.toObjects(com.attendance.attendanceapp.data.remote.dto.StudentDto::class.java)
                    syncEntitiesToRoom(
                        remoteItems = dtos,
                        map = { it.toDomain().toEntity() },
                        keySelector = { it.studentId },
                        insertBatch = { studentDao.insertAll(it) },
                        onItemSkipped = { android.util.Log.w("UserRepo", "Skipping invalid student record") },
                        onFailure = { e -> android.util.Log.w("UserRepo", "Failed to persist synced student profiles", e) }
                    )
                }
            }

        // 2. Emit from local Room DB
        launch {
            studentDao.getAllStudents().collect { entities ->
                send(entities.map { it.toDomain() })
            }
        }

        awaitClose { listenerRegistration.remove() }
    }

    override fun getStudentByUserId(userId: String): Flow<com.attendance.attendanceapp.domain.model.Student?> = kotlinx.coroutines.flow.channelFlow {
        if (BuildConfig.EMULATOR_HOST.isNotEmpty()) {
            FirebaseManager.studentsCollection.document(userId).demoDocument { doc ->
                doc.toObject(StudentDto::class.java)?.takeIf { it.userId == doc.id }?.toDomain()
            }.collect { send(it) }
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
            FirebaseManager.teachersCollection.document(userId).demoDocument { doc ->
                doc.toObject(TeacherDto::class.java)?.takeIf { it.userId == userId }?.toDomain()
            }.collect { send(it) }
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
        error("Administrative profile editing requires trusted account management.")
    }

    override suspend fun updateTeacher(teacher: com.attendance.attendanceapp.domain.model.Teacher) {
        error("Administrative profile editing requires trusted account management.")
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
