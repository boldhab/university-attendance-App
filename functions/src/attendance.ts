import { createHash } from "node:crypto";
import type { DocumentData, Firestore, Transaction } from "firebase-admin/firestore";
import { requireEnrollmentEligibility } from "./academics";
import { attendanceVerifier, parseAttendanceCredential, receiptProofRef, RECORDING_VERSION, requireCurrentAttendanceCredential, requireReceiptProof } from "./attendance-credentials";
import { accountPolicy, documentId, objectInput, RequestError } from "./policy";
import { requireOpenSession } from "./sessions";

export function attendanceId(sessionId: string, uid: string) {
    return createHash("sha256").update(JSON.stringify([sessionId, uid])).digest("hex");
}

function receipt(result: "recorded" | "already_recorded", record: DocumentData) {
    const { id, sessionId, studentUid, courseId, status, timestamp } = record;
    return { result, record: { id, sessionId, studentUid, courseId, status, timestamp } };
}

async function validateAcademicParents(tx: Transaction, db: Firestore, session: DocumentData) {
    const courseId = documentId(session.courseId);
    const departmentId = documentId(session.departmentId);
    const sectionId = session.sectionId === null ? null : documentId(session.sectionId);
    const [course, department] = await tx.getAll(db.doc(`courses/${courseId}`), db.doc(`departments/${departmentId}`));
    if (course?.get("id") !== courseId || course.get("departmentId") !== departmentId ||
        department?.get("id") !== departmentId || course.get("status") === "archived" ||
        department.get("status") === "archived" || (course.get("sectionRequired") === true && !sectionId)) {
        throw new RequestError(409, "session_academic_scope_unavailable");
    }
    if (sectionId) {
        const section = await tx.get(db.doc(`course_sections/${sectionId}`));
        if (section.get("id") !== sectionId || section.get("courseId") !== courseId ||
            section.get("departmentId") !== departmentId || section.get("academicPeriodId") !== session.academicPeriodId ||
            section.get("status") === "archived") {
            throw new RequestError(409, "session_academic_scope_unavailable");
        }
    }
}

export async function recordAttendance(db: Firestore, uid: string, input: unknown) {
    const { sessionId: rawId, credential, method } = objectInput(input, ["sessionId", "credential", "method"]);
    const sessionId = documentId(rawId);
    if (method !== "qr" && method !== "manual") {
        throw new RequestError(400, "invalid_input");
    }
    const supplied = parseAttendanceCredential(credential);
    const id = attendanceId(sessionId, uid);
    const sessionRef = db.doc(`attendance_sessions/${sessionId}`);
    const records = db.collection("attendance_records");
    const recordRef = records.doc(id);

    try {
        return await db.runTransaction(async tx => {
            const account = accountPolicy((await tx.get(db.doc(`users/${uid}`))).data(), uid);
            if (account.role !== "student") throw new RequestError(403, "student_role_required");
            if (account.status !== "active") throw new RequestError(403, `account_${account.status}`);
            const sessionSnap = await tx.get(sessionRef);
            const session = sessionSnap.data();
            if (!session || session.sessionId !== sessionId) throw new RequestError(404, "session_not_found");
            // A legacy session stays readable but cannot accept new records until reconciled.
            if (session.recordingVersion !== RECORDING_VERSION) {
                throw new RequestError(409, "legacy_session_unverified");
            }
            if (!session.academicPeriodId) throw new RequestError(409, "session_academic_scope_unavailable");
            const prior = (await tx.get(recordRef)).data();
            if (prior) {
                if (prior.recordingVersion !== RECORDING_VERSION || prior.id !== id || prior.sessionId !== sessionId ||
                    prior.studentUid !== uid || prior.studentId !== uid || prior.status !== "Present" ||
                    prior.courseId !== session.courseId || !Number.isSafeInteger(prior.timestamp) || prior.timestamp <= 0) {
                    throw new RequestError(409, "attendance_reconciliation_required");
                }
                await requireReceiptProof(tx, db, id, sessionId, uid, supplied);
                return receipt("already_recorded", prior);
            }

            requireOpenSession(sessionSnap);
            const credentialDeadline = await requireCurrentAttendanceCredential(tx, db, sessionId,
                session.expiresAt, supplied, Math.max(Date.now(), sessionSnap.readTime.toMillis()));
            const { enrollmentId } = await requireEnrollmentEligibility(tx, db, uid, session);
            await validateAcademicParents(tx, db, session);
            const count = session.attendanceCount;
            const capacity = session.maxStudents;
            if (!Number.isSafeInteger(count) || count < 0 || !Number.isSafeInteger(capacity) ||
                capacity < 0 || capacity > 200 || (capacity > 0 && count > capacity)) {
                throw new RequestError(409, "attendance_reconciliation_required");
            }
            const bySession = records.where("sessionId", "==", sessionId);
            const total = (await tx.get(bySession.count())).data().count;
            const versioned = (await tx.get(bySession.where("recordingVersion", "==", RECORDING_VERSION).count())).data().count;
            if (total !== count || versioned !== total) throw new RequestError(409, "attendance_reconciliation_required");
            if (capacity > 0 && count >= capacity) throw new RequestError(409, "session_capacity_reached");

            // Rechecked on every attempt, after the final reads and immediately before staging writes.
            const timestamp = Math.max(Date.now(), sessionSnap.readTime.toMillis());
            if (timestamp >= session.expiresAt) throw new RequestError(409, "session_expired");
            if (timestamp >= credentialDeadline) throw new RequestError(409, "attendance_credential_expired");
            const record = {
                recordingVersion: RECORDING_VERSION, id, sessionId, studentUid: uid, studentId: uid,
                courseId: session.courseId, academicPeriodId: session.academicPeriodId, sectionId: session.sectionId,
                enrollmentId, status: "Present", timestamp, method,
            };
            tx.create(recordRef, record);
            tx.create(receiptProofRef(db, id), { sessionId, studentUid: uid, verifier: attendanceVerifier(sessionId, supplied) });
            tx.update(sessionRef, { attendanceCount: count + 1 });
            return receipt("recorded", record);
        });
    } catch (error) {
        const code = (error as { code?: number }).code;
        if (code === 10 || code === 4 || code === 14) throw new RequestError(503, "attendance_retry_required");
        throw error;
    }
}
