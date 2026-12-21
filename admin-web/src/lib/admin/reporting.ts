import { dayStart, localDate } from "./report-time";
import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { type Query } from "@/lib/firebase/admin";
import { adminTransaction, type requireAdmin } from "./session";
import { AdminFailure } from "./failure";
import {
  loadAttendanceReport,
  ReportScopeError,
  type ReportReader,
} from "../../../../functions/src/reports";
type Admin = Awaited<ReturnType<typeof requireAdmin>>;
const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/);
const optionalId = z.union([id, z.literal("")]).default("");
const date = z.iso.date();
export async function readReports(admin: Admin, raw: unknown) {
  const input = z
    .object({
      from: date,
      to: date,
      studentUid: optionalId,
      teacherUid: optionalId,
      courseId: optionalId,
      departmentId: optionalId,
      periodId: optionalId,
      semesterId: optionalId,
      after: z.string().max(1000).default(""),
    })
    .strict()
    .parse(raw);
  const from = Date.parse(`${input.from}T00:00:00+03:00`);
  const to = Date.parse(`${input.to}T00:00:00+03:00`) + 86400000;
  if (from >= to || to - from > 366 * 86400000)
    throw new AdminFailure(
      400,
      "invalid_range",
      "Choose a date range of at most366 days.",
    );
  const fingerprint = createHash("sha256")
    .update(JSON.stringify({ ...input, after: "" }))
    .digest("hex");
  let cursor: { date: number; id: string; fingerprint: string } | null = null;
  if (input.after) {
    try {
      cursor = z
        .object({
          date: z.number().int(),
          id,
          fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
        })
        .strict()
        .parse(JSON.parse(Buffer.from(input.after, "base64url").toString()));
    } catch {
      throw new AdminFailure(
        400,
        "invalid_cursor",
        "Start a new report after changing filters.",
      );
    }
  }
  try {
    return await adminTransaction(admin, async (tx) => {
      const settings = await tx.get(
        admin.db.doc("institution_settings/default"),
      );
      const timezone = settings.get("timezone") ?? "Africa/Addis_Ababa";
      let lower: number, upper: number;
      try {
        lower = dayStart(input.from, timezone);
        upper = dayStart(
          new Date(Date.parse(input.to) + 86400000).toISOString().slice(0, 10),
          timezone,
        );
      } catch {
        throw new AdminFailure(
          400,
          "invalid_timezone_date",
          "Institution time zone or calendar date requires review.",
        );
      }
      const scopedFingerprint = createHash("sha256")
        .update(`${fingerprint}:${timezone}`)
        .digest("hex");
      if (cursor && cursor.fingerprint !== scopedFingerprint)
        throw new AdminFailure(
          400,
          "invalid_cursor",
          "Filters or institutional time zone changed. Start a new report.",
        );
      let periods: string[] = [];
      if (input.semesterId) {
        const semester = await tx.get(
          admin.db.doc(`semesters/${input.semesterId}`),
        );
        if (!semester.exists)
          throw new AdminFailure(
            400,
            "invalid_semester",
            "Choose an existing semester.",
          );
        const docs = await tx.get(
          admin.db
            .collection("academic_periods")
            .where("semesterId", "==", input.semesterId)
            .limit(31),
        );
        if (docs.size > 30)
          throw new AdminFailure(
            422,
            "semester_scope_too_large",
            "Choose a specific period.",
          );
        periods = docs.docs.map((doc) => doc.id);
        if (input.periodId && !periods.includes(input.periodId))
          throw new AdminFailure(
            400,
            "period_semester_conflict",
            "Period does not belong to the selected semester.",
          );
      }
      if (input.periodId) periods = [input.periodId];
      let query: Query = admin.db
        .collection("attendance_sessions")
        .where("date", ">=", lower)
        .where("date", "<", upper);
      for (const key of ["teacherUid", "courseId", "departmentId"] as const)
        if (input[key]) query = query.where(key, "==", input[key]);
      if (periods.length)
        query = query.where("academicPeriodId", "in", periods);
      query = query.orderBy("date").orderBy("__name__");
      if (cursor) query = query.startAfter(cursor.date, cursor.id);
      const snapshot =
        input.semesterId && !periods.length
          ? null
          : await tx.get(query.limit(26));
      const page = snapshot?.docs.slice(0, 25) ?? [];
      const reader: ReportReader = {
        async find(collection, clauses, limit) {
          let q: Query = admin.db.collection(collection);
          for (const [field, op, value] of clauses)
            q = q.where(field, op, value);
          return (await tx.get(q.limit(limit))).docs;
        },
        async get(collection, ids) {
          return ids.length
            ? (
                await tx.getAll(
                  ...ids.map((key) => admin.db.collection(collection).doc(key)),
                )
              ).filter((doc) => doc.exists)
            : [];
        },
      };
      const clock = await tx.get(admin.db.doc(`users/${admin.account.uid}`));
      const report = await loadAttendanceReport(
        reader,
        admin.account,
        {
          sessionIds: page.map((doc) => doc.id),
          studentUid: input.studentUid || undefined,
          from: lower,
          to: upper,
        },
        clock.readTime.toMillis(),
      );
      const trends = new Map<
        string,
        { date: string; present: number; absent: number; permission: number }
      >();
      for (const session of report.sessions) {
        if (session.startedAt === null) continue;
        const day = localDate(session.startedAt, timezone);
        const bucket = trends.get(day) ?? {
          date: day,
          present: 0,
          absent: 0,
          permission: 0,
        };
        bucket.present += session.totals.presentCount;
        bucket.absent += session.totals.absentCount;
        bucket.permission += session.totals.permissionCount;
        trends.set(day, bucket);
      }
      const last = page.at(-1);
      const next =
        snapshot && snapshot.size > 25 && last
          ? Buffer.from(
              JSON.stringify({
                date: last.get("date"),
                id: last.id,
                fingerprint: scopedFingerprint,
              }),
            ).toString("base64url")
          : null;
      return {
        ...report,
        trends: [...trends.values()].sort((a, b) =>
          a.date.localeCompare(b.date),
        ),
        next,
        policy: "attendance-v1-provisional",
        timezone,
        scope:
          "Totals and trends describe the 25-session page. Continue through all pages for the selected date range.",
      };
    });
  } catch (error) {
    if (error instanceof ReportScopeError)
      throw new AdminFailure(
        422,
        error.code,
        "This report page exceeds supported detail limits. Narrow the filters.",
      );
    throw error;
  }
}

export async function defaultReportDates(admin: Admin) {
  const settings = await admin.db.doc("institution_settings/default").get();
  const today = localDate(
    Date.now(),
    settings.get("timezone") ?? "Africa/Addis_Ababa",
  );
  return { from: today, to: today };
}
