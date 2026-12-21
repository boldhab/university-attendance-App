import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { FieldValue } from "@/lib/firebase/admin";
import { adminTransaction, type requireAdmin } from "./session";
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
