package com.attendance.attendanceapp.ui.screens.common

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.attendance.attendanceapp.data.repository.AttendanceCorrectionRequestItem
import com.attendance.attendanceapp.data.repository.CorrectionRepository
import com.attendance.attendanceapp.data.repository.CorrectionRequestStatus
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

sealed interface CorrectionListUiState {
    data object Loading : CorrectionListUiState
    data class Ready(val requests: List<AttendanceCorrectionRequestItem>) : CorrectionListUiState
    data class Error(val message: String) : CorrectionListUiState
}

sealed interface CorrectionActionState {
    data object Idle : CorrectionActionState
    data object Submitting : CorrectionActionState
    data class Success(val message: String) : CorrectionActionState
    data class Error(val message: String) : CorrectionActionState
}

class CorrectionViewModel(
    private val repository: CorrectionRepository,
    private val scopeOverride: CoroutineScope? = null
) : ViewModel() {

    private val scope: CoroutineScope get() = scopeOverride ?: viewModelScope

    private val _uiState = MutableStateFlow<CorrectionListUiState>(CorrectionListUiState.Loading)
    val uiState: StateFlow<CorrectionListUiState> = _uiState.asStateFlow()

    private val _actionState = MutableStateFlow<CorrectionActionState>(CorrectionActionState.Idle)
    val actionState: StateFlow<CorrectionActionState> = _actionState.asStateFlow()

    private val _statusFilter = MutableStateFlow<CorrectionRequestStatus?>(null)
    val statusFilter: StateFlow<CorrectionRequestStatus?> = _statusFilter.asStateFlow()

    fun setStatusFilter(filter: CorrectionRequestStatus?) {
        _statusFilter.value = filter
        refresh()
    }

    fun refresh() {
        scope.launch {
            _uiState.value = CorrectionListUiState.Loading
            repository.listCorrectionRequests(_statusFilter.value?.name)
                .onSuccess { _uiState.value = CorrectionListUiState.Ready(it) }
                .onFailure { _uiState.value = CorrectionListUiState.Error(it.message ?: "Unable to load requests.") }
        }
    }

    fun submitRequest(sessionId: String, requestedStatus: String, reason: String) {
        val trimmed = reason.trim()
        if (trimmed.length < 5) {
            _actionState.value = CorrectionActionState.Error("Reason must be at least 5 characters.")
            return
        }
        if (_actionState.value is CorrectionActionState.Submitting) return
        scope.launch {
            _actionState.value = CorrectionActionState.Submitting
            repository.submitCorrectionRequest(sessionId, requestedStatus, trimmed)
                .onSuccess {
                    _actionState.value = CorrectionActionState.Success("Correction request submitted.")
                    refresh()
                }
                .onFailure {
                    _actionState.value = CorrectionActionState.Error(it.message ?: "Submission failed.")
                }
        }
    }

    fun reviewRequest(requestId: String, decision: String, reviewReason: String) {
        val trimmed = reviewReason.trim()
        if (trimmed.length < 5) {
            _actionState.value = CorrectionActionState.Error("Review reason must be at least 5 characters.")
            return
        }
        if (_actionState.value is CorrectionActionState.Submitting) return
        scope.launch {
            _actionState.value = CorrectionActionState.Submitting
            repository.reviewCorrectionRequest(requestId, decision, trimmed)
                .onSuccess {
                    _actionState.value = CorrectionActionState.Success("Request ${decision.lowercase()}ed.")
                    refresh()
                }
                .onFailure {
                    _actionState.value = CorrectionActionState.Error(it.message ?: "Review failed.")
                }
        }
    }

    fun clearActionState() {
        _actionState.value = CorrectionActionState.Idle
    }
}
