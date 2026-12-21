package com.attendance.attendanceapp.data.remote

import android.util.Log
import com.attendance.attendanceapp.data.local.db.FirebaseManager
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.MetadataChanges
import com.google.firebase.firestore.Query
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow

/** Use authorized server snapshots for demo screens that switch between synthetic accounts. */
internal fun <T : Any> Query.demoDocuments(decode: (DocumentSnapshot) -> T?): Flow<List<T>> =
    callbackFlow {
        val uid = FirebaseManager.currentUser?.uid
        if (uid == null) {
            trySend(emptyList())
            close()
            return@callbackFlow
        }
        val authListener = com.google.firebase.auth.FirebaseAuth.AuthStateListener { auth ->
            if (auth.currentUser?.uid != uid) {
                trySend(emptyList())
                close()
            }
        }
        FirebaseManager.auth.addAuthStateListener(authListener)
        val listener = addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
            if (error != null || FirebaseManager.currentUser?.uid != uid) {
                trySend(emptyList())
            } else if (snapshot != null && !snapshot.metadata.isFromCache) {
                trySend(snapshot.documents.mapNotNull { document ->
                    try {
                        decode(document)
                    } catch (_: RuntimeException) {
                        Log.w("DemoFirestore", "Skipping malformed document")
                        null
                    }
                })
            }
        }
        awaitClose {
            listener.remove()
            FirebaseManager.auth.removeAuthStateListener(authListener)
        }
    }

internal fun <T : Any> com.google.firebase.firestore.DocumentReference.demoDocument(
    decode: (DocumentSnapshot) -> T?
): Flow<T?> = callbackFlow {
    val uid = FirebaseManager.currentUser?.uid
    if (uid == null) {
        trySend(null)
        close()
        return@callbackFlow
    }
    val authListener = com.google.firebase.auth.FirebaseAuth.AuthStateListener { auth ->
        if (auth.currentUser?.uid != uid) {
            trySend(null)
            close()
        }
    }
    FirebaseManager.auth.addAuthStateListener(authListener)
    val listener = addSnapshotListener(MetadataChanges.INCLUDE) { snapshot, error ->
        if (error != null || FirebaseManager.currentUser?.uid != uid) trySend(null)
        else if (snapshot != null && !snapshot.metadata.isFromCache) {
            trySend(runCatching { decode(snapshot) }.getOrNull())
        }
    }
    awaitClose {
        listener.remove()
        FirebaseManager.auth.removeAuthStateListener(authListener)
    }
}
