package com.attendance.attendanceapp.ui.screens.common

import com.attendance.attendanceapp.domain.model.AttendanceReportState
import com.attendance.attendanceapp.domain.model.ReportFilter
import com.attendance.attendanceapp.domain.repository.AttendanceRepository
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.update

@OptIn(ExperimentalCoroutinesApi::class)
class ReportLoader(private val repository: AttendanceRepository) {
    private val filter = MutableStateFlow(ReportFilter())
    private val reload = MutableStateFlow(0)
    val reports = combine(filter, reload) { value, _ -> value }.flatMapLatest { value ->
        flow {
            emit(AttendanceReportState.Loading)
            emit(repository.readReport(value))
        }
    }

    fun refresh() { reload.update { it + 1 } }
    fun reset() {
        filter.value = ReportFilter()
        reload.update { it + 1 }
    }
    fun select(courseId: String?, periodId: String?) {
        filter.value = ReportFilter(courseId = courseId, periodId = periodId)
    }

    fun session(id: String) = reload.flatMapLatest {
        flow {
            emit(AttendanceReportState.Loading)
            emit(repository.readReport(ReportFilter(sessionId = id)))
        }
    }
}
