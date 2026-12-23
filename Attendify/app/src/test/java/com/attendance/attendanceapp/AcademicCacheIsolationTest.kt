package com.attendance.attendanceapp

import com.attendance.attendanceapp.data.repository.AcademicCacheOwnerStore
import com.attendance.attendanceapp.data.repository.InMemoryCacheOwnerStore
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class AcademicCacheIsolationTest {

    private class FakeCacheHarness(
        private val cacheOwnerStore: AcademicCacheOwnerStore = InMemoryCacheOwnerStore(),
        initialAuthUid: String? = null
    ) {
        val authUidFlow = MutableStateFlow(initialAuthUid)
        val cacheOwnerState = MutableStateFlow(cacheOwnerStore.getOwnerUid())
        val sessionMutex = Mutex()

        val departments = MutableStateFlow<List<String>>(emptyList())
        val courses = MutableStateFlow<List<String>>(emptyList())
        val schedules = MutableStateFlow<List<String>>(emptyList())

        private fun updateOwner(uid: String?) {
            cacheOwnerStore.setOwnerUid(uid)
            cacheOwnerState.value = uid
        }

        private fun clearAll() {
            departments.value = emptyList()
            courses.value = emptyList()
            schedules.value = emptyList()
        }

        fun <T> gatedFlow(roomFlow: Flow<List<T>>): Flow<List<T>> =
            combine(authUidFlow, cacheOwnerState) { uid, owner ->
                uid != null && owner == uid
            }.distinctUntilChanged().flatMapLatest { allowed ->
                if (allowed) roomFlow else flowOf(emptyList())
            }

        suspend fun ensureSessionForRead(
            uid: String?,
            profileValid: Boolean = true,
            offline: Boolean = false
        ): Boolean {
            val authenticatedUid = uid ?: return false
            sessionMutex.withLock {
                val currentOwner = cacheOwnerStore.getOwnerUid()
                if (currentOwner != null && currentOwner != authenticatedUid) {
                    clearAll()
                    updateOwner(null)
                }
            }
            if (offline) return cacheOwnerStore.getOwnerUid() == authenticatedUid
            if (!profileValid) return false
            return sessionMutex.withLock {
                if (authUidFlow.value == authenticatedUid) {
                    updateOwner(authenticatedUid)
                    true
                } else {
                    false
                }
            }
        }

        suspend fun explicitLogout() {
            authUidFlow.value = null
            sessionMutex.withLock {
                clearAll()
                updateOwner(null)
            }
        }
    }

    @Test
    fun temporaryNullAuthPreservesCacheAndResumesOnRestore() = runTest {
        val store = InMemoryCacheOwnerStore().apply { setOwnerUid("user-a") }
        val harness = FakeCacheHarness(store, initialAuthUid = null).apply {
            departments.value = listOf("CS")
        }

        assertFalseOnNull(harness)
        assertEquals(listOf("CS"), harness.departments.value)
        assertEquals("user-a", store.getOwnerUid())
        assertEquals(emptyList<String>(), harness.gatedFlow(harness.departments).first())

        harness.authUidFlow.value = "user-a"
        assertEquals(listOf("CS"), harness.gatedFlow(harness.departments).first())
    }

    private suspend fun assertFalseOnNull(harness: FakeCacheHarness) {
        assertEquals(false, harness.ensureSessionForRead(null))
    }

    @Test
    fun sameUserOfflineRestartKeepsCachedDataAccessible() = runTest {
        val persistentStore = InMemoryCacheOwnerStore().apply { setOwnerUid("user-a") }
        val recreated = FakeCacheHarness(persistentStore, initialAuthUid = "user-a").apply {
            departments.value = listOf("CS")
            courses.value = listOf("CS101")
        }

        assertTrue(recreated.ensureSessionForRead("user-a", offline = true))
        assertEquals(listOf("CS"), recreated.gatedFlow(recreated.departments).first())
        assertEquals(listOf("CS101"), recreated.gatedFlow(recreated.courses).first())
    }

    @Test
    fun explicitLogoutClearsAllAcademicTablesAndOwnership() = runTest {
        val store = InMemoryCacheOwnerStore().apply { setOwnerUid("user-a") }
        val harness = FakeCacheHarness(store, initialAuthUid = "user-a").apply {
            departments.value = listOf("CS")
            courses.value = listOf("CS101")
            schedules.value = listOf("Mon 09:00")
        }

        harness.explicitLogout()

        assertTrue(harness.departments.value.isEmpty())
        assertTrue(harness.courses.value.isEmpty())
        assertTrue(harness.schedules.value.isEmpty())
        assertNull(store.getOwnerUid())
        assertEquals(emptyList<String>(), harness.gatedFlow(harness.departments).first())
    }

    @Test
    fun accountSwitchingClearsUserADataAndNeverExposesItToUserB() = runTest {
        val store = InMemoryCacheOwnerStore().apply { setOwnerUid("user-a") }
        val harness = FakeCacheHarness(store, initialAuthUid = "user-a").apply {
            departments.value = listOf("UserA-Dept")
        }

        harness.authUidFlow.value = "user-b"
        assertEquals(emptyList<String>(), harness.gatedFlow(harness.departments).first())

        assertTrue(harness.ensureSessionForRead("user-b"))
        assertTrue(harness.departments.value.isEmpty())

        harness.departments.value = listOf("UserB-Dept")
        assertEquals(listOf("UserB-Dept"), harness.gatedFlow(harness.departments).first())
    }

    @Test
    fun concurrentFlowsMaintainConsistentOwnershipOnSwitchAndLogout() = runTest {
        val store = InMemoryCacheOwnerStore().apply { setOwnerUid("user-a") }
        val harness = FakeCacheHarness(store, initialAuthUid = "user-a").apply {
            departments.value = listOf("DeptA")
            courses.value = listOf("CourseA")
            schedules.value = listOf("SchedA")
        }

        val job1 = launch { harness.ensureSessionForRead("user-b") }
        val job2 = launch { harness.ensureSessionForRead("user-b") }
        harness.authUidFlow.value = "user-b"
        job1.join()
        job2.join()

        assertEquals(emptyList<String>(), harness.gatedFlow(harness.departments).first())
        assertEquals(emptyList<String>(), harness.gatedFlow(harness.courses).first())
        assertEquals(emptyList<String>(), harness.gatedFlow(harness.schedules).first())

        harness.explicitLogout()
        assertNull(store.getOwnerUid())
    }
}
