package com.attendance.attendanceapp

import com.attendance.attendanceapp.data.repository.AttendanceCorrectionRequestItem
import com.attendance.attendanceapp.data.repository.CorrectionRepository
import com.attendance.attendanceapp.data.repository.CorrectionRequestStatus
import com.attendance.attendanceapp.ui.screens.common.CorrectionActionState
import com.attendance.attendanceapp.ui.screens.common.CorrectionListUiState
import com.attendance.attendanceapp.ui.screens.common.CorrectionViewModel
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

private class FakeCorrectionRepository(
    private val items: MutableList<AttendanceCorrectionRequestItem> = mutableListOf()
) : CorrectionRepository {
    override suspend fun submitCorrectionRequest(
        sessionId: String,
        requestedStatus: String,
        studentReason: String
    ): Result<String> {
        items.add(
            AttendanceCorrectionRequestItem(
                requestId = "req-${items.size + 1}",
                studentUid = "s-1",
                sessionId = sessionId,
                recordId = "rec-1",
                courseId = "c-1",
                periodId = "p-1",
                teacherUid = "t-1",
                originalStatus = "Absent",
                requestedStatus = requestedStatus,
                studentReason = studentReason,
                status = CorrectionRequestStatus.PENDING,
                reviewerUid = null,
                reviewerRole = null,
                reviewReason = null
            )
        )
        return Result.success("req-${items.size}")
    }

    override suspend fun reviewCorrectionRequest(
        requestId: String,
        decision: String,
        reviewReason: String
    ): Result<String> = Result.success(decision)

    override suspend fun listCorrectionRequests(statusFilter: String?): Result<List<AttendanceCorrectionRequestItem>> =
        Result.success(items.filter { statusFilter == null || it.status.name == statusFilter })
}

class CorrectionViewModelTest {
    @Test
    fun `submitRequest validates short reason and submits valid request`() = runBlocking {
        val repo = FakeCorrectionRepository()
        val vm = CorrectionViewModel(repo, scopeOverride = this)

        vm.submitRequest("sess-1", "Present", "no")
        assertTrue(vm.actionState.value is CorrectionActionState.Error)

        vm.submitRequest("sess-1", "Present", "Scanned late due to network")
        kotlinx.coroutines.yield()
        kotlinx.coroutines.yield()
        assertTrue(vm.actionState.value is CorrectionActionState.Success)
        val state = vm.uiState.value as CorrectionListUiState.Ready
        assertEquals(1, state.requests.size)
        assertEquals(CorrectionRequestStatus.PENDING, state.requests[0].status)
    }

    @Test
    fun `reviewRequest validates short review reason`() = runBlocking {
        val vm = CorrectionViewModel(FakeCorrectionRepository(), scopeOverride = this)
        vm.reviewRequest("req-1", "APPROVE", "ok")
        assertTrue(vm.actionState.value is CorrectionActionState.Error)
    }
}
