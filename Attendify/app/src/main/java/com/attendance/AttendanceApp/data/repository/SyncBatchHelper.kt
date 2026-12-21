package com.attendance.attendanceapp.data.repository

import kotlinx.coroutines.CancellationException

internal suspend fun <D, E, K> syncEntitiesToRoom(
    remoteItems: List<D>,
    map: (D) -> E,
    keySelector: (E) -> K,
    insertBatch: suspend (List<E>) -> Unit,
    onItemSkipped: (Throwable) -> Unit = {},
    onFailure: (Exception) -> Unit = {}
): Boolean {
    return try {
        val entities = remoteItems.mapNotNull { item ->
            try {
                map(item)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                onItemSkipped(error)
                null
            }
        }.distinctBy(keySelector)
        if (entities.isNotEmpty()) {
            insertBatch(entities)
        }
        true
    } catch (cancelled: CancellationException) {
        throw cancelled
    } catch (error: Exception) {
        onFailure(error)
        false
    }
}
