import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { FieldValue } from "@/lib/firebase/admin";
import { adminTransaction, type requireAdmin } from "./session";
import { writeAdminAuditLogInTransaction } from "./audit";
import { AdminFailure } from "./failure";
type Admin = Awaited<ReturnType<typeof requireAdmin>>;
export async function correctAttendance(admin: Admin, raw: unknown) {
  const input = z
    .object({
      requestId: z.uuid(),
      recordId: z.string().regex(/^[a-f0-9]{64}$/),
      expectedStatus: z.enum(["Present", "Absent", "Permission"]),
      status: z.enum(["Present", "Absent", "Permission"]),
      reason: z.string().trim().min(5).max(500),
    })
    .strict()
    .parse(raw);
  const key = createHash("sha256")
    .update(`${admin.account.uid}:${input.requestId}`)
    .digest("hex");
  const fingerprint = createHash("sha256")
    .update(JSON.stringify(input))
    .digest("hex");
  return adminTransaction(admin, async (tx) => {
    const auditRef = admin.db.doc(`attendance_corrections/${key}`);
    const receipt = await tx.get(auditRef);
    if (receipt.exists) {
      if (receipt.get("fingerprint") !== fingerprint)
        throw new AdminFailure(
          409,
          "request_conflict",
          "Correction request ID belongs to different information.",
        );
      return { recordId: input.recordId, status: receipt.get("newStatus") };
    }
    const ref = admin.db.doc(`attendance_records/${input.recordId}`);
    const record = await tx.get(ref);
    const sessionId = record.get("sessionId");
    const uid = record.get("studentUid");
    if (
      !record.exists ||
      typeof sessionId !== "string" ||
      typeof uid !== "string" ||
      record.get("studentId") !== uid ||
      record.get("id") !== input.recordId ||
      record.get("recordingVersion") !== 1 ||
      createHash("sha256")
        .update(JSON.stringify([sessionId, uid]))
        .digest("hex") !== input.recordId
    )
      throw new AdminFailure(
        409,
        "unverified_attendance",
        "Only canonical recorded attendance can be corrected.",
      );
    const sessionRef = admin.db.doc(`attendance_sessions/${sessionId}`);
    const session = await tx.get(sessionRef);
    if (
      session.get("recordingVersion") !== 1 ||
      session.get("sessionId") !== sessionId
    )
      throw new AdminFailure(
        409,
        "unverified_session",
        "Session identity requires review.",
      );
    if (record.get("status") !== input.expectedStatus)
      throw new AdminFailure(
        409,
        "attendance_changed",
        "Attendance changed. Refresh before correcting.",
      );
    if (input.status === input.expectedStatus)
      throw new AdminFailure(
        400,
        "unchanged_status",
        "Choose a different attendance status.",
      );
    if (
      !Number.isSafeInteger(record.get("timestamp")) ||
      record.get("timestamp") <= 0 ||
      ["courseId", "academicPeriodId", "sectionId"].some(
        (field) => record.get(field) !== session.get(field),
      )
    )
      throw new AdminFailure(
        409,
        "unverified_attendance",
        "Attendance scope requires reconciliation.",
      );
    const count = session.get("attendanceCount");
    const records = await tx.get(
      admin.db
        .collection("attendance_records")
        .where("sessionId", "==", sessionId)
        .where("recordingVersion", "==", 1)
        .limit(5001),
    );
    if (
      !Number.isSafeInteger(count) ||
      count < 0 ||
      records.size > 5000 ||
      records.docs.filter((doc) => doc.get("status") === "Present").length !==
        count
    )
      throw new AdminFailure(
        409,
        "attendance_counter_inconsistent",
        "Session attendance counter requires reconciliation.",
      );
    const next =
      count +
      (input.status === "Present" ? 1 : 0) -
      (input.expectedStatus === "Present" ? 1 : 0);
    const capacity = session.get("maxStudents");
    if (
      !Number.isSafeInteger(capacity) ||
      capacity < 0 ||
      (capacity > 0 && next > capacity)
    )
      throw new AdminFailure(
        409,
        "session_capacity",
        "Correction would exceed session capacity.",
      );
    const now = FieldValue.serverTimestamp();
    tx.create(auditRef, {
      id: key,
      fingerprint,
      recordId: input.recordId,
      sessionId,
      studentUid: uid,
      previousStatus: input.expectedStatus,
      newStatus: input.status,
      reason: input.reason,
      actorUid: admin.account.uid,
      correctedAt: now,
      previousTimestamp: record.get("timestamp"),
      version: 1,
      previousCorrectionId: record.get("lastCorrectionId") ?? null,
      previousRevision: record.get("correctionRevision") ?? 0,
    });
    tx.update(ref, {
      status: input.status,
      correctionRevision: (record.get("correctionRevision") ?? 0) + 1,
      lastCorrectionId: key,
      correctedAt: now,
    });
    tx.update(sessionRef, { attendanceCount: next });
    return { recordId: input.recordId, status: input.status };
  });
}

const listSchema = z
  .object({
    status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
  })
  .strict();

export async function listCorrectionRequests(admin: Admin, raw: unknown) {
  const input = listSchema.parse(raw ?? {});
  let query: FirebaseFirestore.Query = admin.db.collection(
    "attendance_correction_requests",
  );
  if (input.status) {
    query = query.where("status", "==", input.status);
  }
  const snap = await query.orderBy("createdAt", "desc").limit(50).get();
  return {
    requests: snap.docs.map((doc) => doc.data()),
  };
}

const overrideSchema = z
  .object({
    requestId: z.string().trim().min(1),
    decision: z.enum(["APPROVE", "REJECT"]),
    overrideReason: z.string().trim().min(5).max(500),
    idempotencyKey: z.string().uuid(),
    expectedRevision: z.number().int().min(0).optional(),
  })
  .strict();

export async function overrideCorrectionRequest(admin: Admin, raw: unknown) {
  const input = overrideSchema.parse(raw);
  const reqRef = admin.db
    .collection("attendance_correction_requests")
    .doc(input.requestId);
  const overrideId = `${input.requestId}_${input.idempotencyKey}`;
  const overrideRef = admin.db
    .collection("attendance_correction_overrides")
    .doc(overrideId);

  return adminTransaction(admin, async (tx) => {
    const existing = await tx.get(overrideRef);
    if (existing.exists) {
      throw new AdminFailure(
        409,
        "duplicate_override",
        "Duplicate override request (idempotency key already used).",
      );
    }

    const reqSnap = await tx.get(reqRef);
    if (!reqSnap.exists) {
      throw new AdminFailure(404, "not_found", "Correction request not found.");
    }
    const req = reqSnap.data()!;
    const reqStatus = String(req.status ?? "");
    if (reqStatus !== "APPROVED" && reqStatus !== "REJECTED") {
      throw new AdminFailure(
        409,
        "invalid_state",
        "Only completed (APPROVED or REJECTED) requests can be overridden.",
      );
    }

    const currentRev = Number(req.overrideRevision ?? 0);
    if (
      input.expectedRevision !== undefined &&
      input.expectedRevision !== currentRev
    ) {
      throw new AdminFailure(
        409,
        "stale_revision",
        "Stale correction revision; refresh before overriding.",
      );
    }

    const recordRef = admin.db
      .collection("attendance_records")
      .doc(String(req.recordId));
    const recordSnap = await tx.get(recordRef);
    if (!recordSnap.exists) {
      throw new AdminFailure(
        404,
        "record_not_found",
        "Canonical attendance record not found.",
      );
    }
    const previousAttendanceStatus = String(recordSnap.get("status"));
    const resultingAttendanceStatus =
      input.decision === "APPROVE"
        ? String(req.requestedStatus)
        : String(req.originalStatus);

    const sessionRef = admin.db
      .collection("attendance_sessions")
      .doc(String(req.sessionId));
    const sessionSnap = await tx.get(sessionRef);
    if (!sessionSnap.exists) {
      throw new AdminFailure(
        404,
        "session_not_found",
        "Associated attendance session not found.",
      );
    }

    const nextOverrideRev = currentRev + 1;
    const nextRecordRev = Number(recordSnap.get("correctionRevision") ?? 0) + 1;

    if (previousAttendanceStatus !== resultingAttendanceStatus) {
      tx.update(recordRef, {
        status: resultingAttendanceStatus,
        correctionRevision: nextRecordRev,
        lastCorrectionId: overrideId,
        correctedAt: FieldValue.serverTimestamp(),
      });
      const wasPresent = previousAttendanceStatus === "Present";
      const willBePresent = resultingAttendanceStatus === "Present";
      if (wasPresent !== willBePresent) {
        const delta = willBePresent ? 1 : -1;
        const currentCount = Number(sessionSnap.get("attendanceCount") ?? 0);
        tx.update(sessionRef, {
          attendanceCount: Math.max(0, currentCount + delta),
        });
      }
    }

    const auditId = writeAdminAuditLogInTransaction(tx, admin, {
      action: "CORRECTION_DECISION_OVERRIDDEN",
      targetType: "attendance_correction_request",
      targetId: input.requestId,
      summary: {
        overrideId,
        previousDecision: reqStatus,
        newDecision: input.decision === "APPROVE" ? "APPROVED" : "REJECTED",
        previousAttendanceStatus,
        resultingAttendanceStatus,
        overrideRevision: nextOverrideRev,
        isAdminOverride: true,
      },
      requestId: input.requestId,
    });

    tx.set(overrideRef, {
      overrideId,
      requestId: input.requestId,
      recordId: req.recordId,
      studentUid: req.studentUid,
      sessionId: req.sessionId,
      previousDecision: reqStatus,
      newDecision: input.decision === "APPROVE" ? "APPROVED" : "REJECTED",
      previousAttendanceStatus,
      resultingAttendanceStatus,
      adminUid: admin.account.uid,
      adminRole: "admin",
      overrideReason: input.overrideReason,
      revision: nextOverrideRev,
      auditId,
      createdAt: FieldValue.serverTimestamp(),
    });

    tx.update(reqRef, {
      overrideRevision: nextOverrideRev,
      lastOverrideId: overrideId,
      lastOverrideDecision:
        input.decision === "APPROVE" ? "APPROVED" : "REJECTED",
      lastOverriddenAt: FieldValue.serverTimestamp(),
    });

    return {
      ok: true,
      overrideId,
      requestId: input.requestId,
      newDecision: input.decision === "APPROVE" ? "APPROVED" : "REJECTED",
      resultingAttendanceStatus,
      revision: nextOverrideRev,
      auditId,
    };
  });
}
