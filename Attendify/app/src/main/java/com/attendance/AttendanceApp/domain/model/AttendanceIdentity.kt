package com.attendance.attendanceapp.domain.model

/** Resolve references only when the known profiles do not give them multiple owners. */
internal fun List<Student>.attendanceReferences(uid: String): Set<String> = buildSet {
    val legacyId = this@attendanceReferences.singleOrNull { it.userId == uid }?.studentId
    if (this@attendanceReferences.none { it.studentId == uid && it.userId != uid }) add(uid)
    if (!legacyId.isNullOrBlank() && legacyId != uid &&
        this@attendanceReferences.none { it.userId == legacyId } &&
        this@attendanceReferences.count { it.studentId == legacyId } == 1
    ) {
        add(legacyId)
    }
}

internal fun List<Attendance>.latestBySession(): List<Attendance> =
    sortedWith(compareByDescending<Attendance> { it.timestamp }.thenBy { it.id })
        .distinctBy { it.sessionId }
