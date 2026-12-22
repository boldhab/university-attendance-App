import { FieldValue, Firestore } from "firebase-admin/firestore";
import { attendanceId } from "./attendance";
import { writeAuditLogInTransaction } from "./audit";

export type AttendanceStatus = "Present" | "Absent" | "Permission";
export type CorrectionStatus = "PENDING" | "APPROVED" | "REJECTED";

const VALID_STATUSES = new Set<AttendanceStatus>(["Present", "Absent", "Permission"]);

export class CorrectionError extends Error {
    constructor(public readonly statusCode: number, message: string) {
        super(message);
    }
}

function validateReason(reason: unknown, field: string): string {
    if (typeof reason !== "string") {
        throw new CorrectionError(400, `${field} is required.`);
    }
    const trimmed = reason.trim();
    if (trimmed.length < 5 || trimmed.length > 500) {
        throw new CorrectionError(400, `${field} must be between 5 and 500 characters.`);
    }
    return trimmed;
}

export async function requestAttendanceCorrection(
    db: Firestore,
    studentUid: string,
    raw: Record<string, unknown>
) {
    const sessionId = typeof raw.sessionId === "string" ? raw.sessionId.trim() : "";
    const requestedStatus = raw.requestedStatus as AttendanceStatus;
    const studentReason = validateReason(raw.studentReason, "studentReason");

    if (!sessionId) {
        throw new CorrectionError(400, "sessionId is required.");
    }
    if (!VALID_STATUSES.has(requestedStatus)) {
        throw new CorrectionError(400, "requestedStatus must be Present, Absent, or Permission.");
    }

    const userSnap = await db.collection("users").doc(studentUid).get();
    if (!userSnap.exists || userSnap.data()?.role !== "student" || userSnap.data()?.status !== "active") {
        throw new CorrectionError(403, "Only active students can request attendance corrections.");
    }

    const sessionSnap = await db.collection("attendance_sessions").doc(sessionId).get();
    if (!sessionSnap.exists) {
        throw new CorrectionError(404, "Attendance session not found.");
    }
    const session = sessionSnap.data()!;

    const recordId = attendanceId(sessionId, studentUid);
    const recordSnap = await db.collection("attendance_records").doc(recordId).get();
    if (!recordSnap.exists) {
        throw new CorrectionError(
            404,
            "No canonical attendance record exists for this student and session."
        );
    }
    const originalStatus = recordSnap.data()!.status as AttendanceStatus;
    if (originalStatus === requestedStatus) {
        throw new CorrectionError(400, "Requested status matches the current attendance status.");
    }

    const ref = db.collection("attendance_correction_requests").doc();
    const requestDoc = {
        requestId: ref.id,
        studentUid,
        sessionId,
        recordId,
        courseId: session.courseId ?? null,
        periodId: session.periodId ?? null,
        teacherUid: session.teacherUid ?? null,
        originalStatus,
        requestedStatus,
        studentReason,
        status: "PENDING" as CorrectionStatus,
        reviewerUid: null,
        reviewerRole: null,
        reviewedAt: null,
        reviewReason: null,
        appliedCorrectionId: null,
        createdAt: FieldValue.serverTimestamp(),
    };

    const pendingQuery = db
        .collection("attendance_correction_requests")
        .where("studentUid", "==", studentUid)
        .where("sessionId", "==", sessionId)
        .where("status", "==", "PENDING")
        .limit(1);

    await db.runTransaction(async (tx) => {
        const existingPending = await tx.get(pendingQuery);
        if (!existingPending.empty) {
            throw new CorrectionError(409, "A pending correction request already exists for this session.");
        }
        tx.set(ref, requestDoc);
        writeAuditLogInTransaction(tx, db, {
            actorUid: studentUid,
            actorRole: "STUDENT",
            action: "CORRECTION_REQUEST_CREATED",
            targetType: "attendance_correction_request",
            targetId: ref.id,
            summary: {
                sessionId,
                recordId,
                originalStatus,
                requestedStatus,
            },
            requestId: ref.id,
        });
    });

    return { ok: true, requestId: ref.id, status: "PENDING" };
}

export async function reviewAttendanceCorrection(
    db: Firestore,
    reviewerUid: string,
    raw: Record<string, unknown>
) {
    const requestId = typeof raw.requestId === "string" ? raw.requestId.trim() : "";
    const decision = raw.decision === "APPROVE" || raw.decision === "REJECT" ? raw.decision : null;
    const reviewReason = validateReason(raw.reviewReason, "reviewReason");

    if (!requestId || !decision) {
        throw new CorrectionError(400, "requestId and decision (APPROVE or REJECT) are required.");
    }

    const reviewerSnap = await db.collection("users").doc(reviewerUid).get();
    const reviewerRole = reviewerSnap.data()?.role;
    if (
        !reviewerSnap.exists ||
        reviewerSnap.data()?.status !== "active" ||
        (reviewerRole !== "teacher" && reviewerRole !== "admin")
    ) {
        throw new CorrectionError(403, "Only active teachers or administrators can review corrections.");
    }

    const auditActorRole = reviewerRole === "admin" ? "ADMIN" : "TEACHER";
    const reqRef = db.collection("attendance_correction_requests").doc(requestId);

    const result = await db.runTransaction(async (tx) => {
        const reqSnap = await tx.get(reqRef);
        if (!reqSnap.exists) {
            throw new CorrectionError(404, "Correction request not found.");
        }
        const req = reqSnap.data()!;
        if (req.status !== "PENDING") {
            throw new CorrectionError(409, `Correction request is already ${req.status}.`);
        }

        const sessionRef = db.collection("attendance_sessions").doc(req.sessionId);
        const sessionSnap = await tx.get(sessionRef);
        if (!sessionSnap.exists) {
            throw new CorrectionError(404, "Associated attendance session not found.");
        }
        const session = sessionSnap.data()!;

        if (reviewerRole === "teacher" && session.teacherUid !== reviewerUid) {
            throw new CorrectionError(403, "Teachers may only review corrections for their own sessions.");
        }

        const nextStatus: CorrectionStatus = decision === "APPROVE" ? "APPROVED" : "REJECTED";
        let appliedCorrectionId: string | null = null;

        if (decision === "APPROVE") {
            const recordRef = db.collection("attendance_records").doc(req.recordId);
            const recordSnap = await tx.get(recordRef);
            if (!recordSnap.exists) {
                throw new CorrectionError(404, "Canonical attendance record not found.");
            }
            const record = recordSnap.data()!;
            const currentStatus = record.status as AttendanceStatus;
            const requestedStatus = req.requestedStatus as AttendanceStatus;

            const correctionRef = db.collection("attendance_corrections").doc();
            appliedCorrectionId = correctionRef.id;
            tx.set(correctionRef, {
                correctionId: appliedCorrectionId,
                requestId,
                recordId: req.recordId,
                sessionId: req.sessionId,
                studentUid: req.studentUid,
                previousStatus: currentStatus,
                newStatus: requestedStatus,
                reason: reviewReason,
                actorUid: reviewerUid,
                actorRole: reviewerRole,
                createdAt: FieldValue.serverTimestamp(),
            });

            tx.update(recordRef, {
                status: requestedStatus,
                correctionRevision: (typeof record.correctionRevision === "number" ? record.correctionRevision : 0) + 1,
                lastCorrectionId: appliedCorrectionId,
                correctedAt: FieldValue.serverTimestamp(),
            });

            const wasPresent = currentStatus === "Present";
            const willBePresent = requestedStatus === "Present";
            if (wasPresent !== willBePresent) {
                const delta = willBePresent ? 1 : -1;
                const currentCount = typeof session.attendanceCount === "number" ? session.attendanceCount : 0;
                tx.update(sessionRef, {
                    attendanceCount: Math.max(0, currentCount + delta),
                });
            }
        }

        tx.update(reqRef, {
            status: nextStatus,
            reviewerUid,
            reviewerRole,
            reviewedAt: FieldValue.serverTimestamp(),
            reviewReason,
            appliedCorrectionId,
        });

        writeAuditLogInTransaction(tx, db, {
            actorUid: reviewerUid,
            actorRole: auditActorRole,
            action: decision === "APPROVE" ? "CORRECTION_REQUEST_APPROVED" : "CORRECTION_REQUEST_REJECTED",
            targetType: "attendance_correction_request",
            targetId: requestId,
            summary: {
                sessionId: req.sessionId,
                recordId: req.recordId,
                studentUid: req.studentUid,
                originalStatus: req.originalStatus,
                requestedStatus: req.requestedStatus,
                appliedCorrectionId,
            },
            requestId,
        });

        return { ok: true, requestId, status: nextStatus, appliedCorrectionId };
    });

    return result;
}

export async function listAttendanceCorrections(
    db: Firestore,
    actorUid: string,
    raw: Record<string, unknown>
) {
    const userSnap = await db.collection("users").doc(actorUid).get();
    const role = userSnap.data()?.role;
    if (!userSnap.exists || userSnap.data()?.status !== "active") {
        throw new CorrectionError(403, "Active account required.");
    }

    let query: FirebaseFirestore.Query = db.collection("attendance_correction_requests");
    if (role === "student") {
        query = query.where("studentUid", "==", actorUid);
    } else if (role === "teacher") {
        query = query.where("teacherUid", "==", actorUid);
    } else if (role !== "admin") {
        throw new CorrectionError(403, "Unauthorized role.");
    }

    if (typeof raw.status === "string" && ["PENDING", "APPROVED", "REJECTED"].includes(raw.status)) {
        query = query.where("status", "==", raw.status);
    }

    const snap = await query.orderBy("createdAt", "desc").limit(100).get();
    return {
        ok: true,
        requests: snap.docs.map((doc) => doc.data()),
    };
}
