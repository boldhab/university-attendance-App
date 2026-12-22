import "server-only";
import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import { FieldValue, type Query } from "@/lib/firebase/admin";
import { adminTransaction, type requireAdmin } from "./session";
import { writeAdminAuditLogInTransaction } from "./audit";
import { AdminFailure } from "./failure";

type Admin = Awaited<ReturnType<typeof requireAdmin>>;
const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/);
const days = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;
const time = z.string().regex(/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/);
const fields = z
  .object({
    teacherUid: id,
    courseId: id,
    academicPeriodId: id,
    sectionId: id.nullable(),
    dayOfWeek: z.enum(days),
    startTime: time,
    endTime: time,
  })
  .strict()
  .refine((value) => value.startTime < value.endTime, {
    message: "End time must follow start time.",
  });
function fail(code: string, message: string, status = 409): never {
  throw new AdminFailure(status, code, message);
}
const stamp = () => FieldValue.serverTimestamp();
const publicFields = [
  "teacherUid",
  "courseId",
  "departmentId",
  "academicPeriodId",
  "sectionId",
  "year",
  "semester",
  "dayOfWeek",
  "startTime",
  "endTime",
  "status",
  "revision",
  "timeZone",
];
function row(key: string, data: FirebaseFirestore.DocumentData) {
  return {
    id: key,
    ...Object.fromEntries(
      publicFields.map((field) => [field, data[field] ?? null]),
    ),
  };
}
export async function mutateSchedule(admin: Admin, raw: unknown) {
  const body = z
    .object({
      operation: z.enum(["create", "edit", "cancel", "archive"]),
      id: id.optional(),
      revision: z.number().int().nonnegative().optional(),
      fields: fields.optional(),
    })
    .strict()
    .parse(raw);
  if (["cancel", "archive"].includes(body.operation) && body.fields)
    fail("invalid_fields", "Lifecycle actions cannot edit schedules.", 400);
  const key = body.operation === "create" ? randomUUID() : id.parse(body.id);
  return adminTransaction(admin, async (tx) => {
    const ref = admin.db.doc(`schedules/${key}`);
    const old = await tx.get(ref);
    if (body.operation !== "create" && !old.exists)
      fail("schedule_not_found", "Schedule unavailable.", 404);
    if (
      body.operation !== "create" &&
      (old.get("revision") ?? 0) !== body.revision
    )
      fail("schedule_changed", "Refresh this schedule before editing.");
    const input = body.fields;
    if (["create", "edit"].includes(body.operation) && !input)
      fail("invalid_fields", "Complete schedule fields.", 400);
    if (body.operation === "create" && old.exists)
      fail("schedule_exists", "Schedule already exists.");
    if (body.operation === "edit" && old.get("status") !== "active")
      fail(
        "schedule_inactive",
        "Cancelled or archived schedules cannot be edited. Create a new schedule.",
      );
    const weekdays = [
      ...new Set(
        [old.get("dayOfWeek"), input?.dayOfWeek].filter(
          (value): value is string => typeof value === "string",
        ),
      ),
    ].sort();
    const locks = weekdays.map((day) => admin.db.doc(`schedule_locks/${day}`));
    if (locks.length) await tx.getAll(...locks);
    const settings = await tx.get(admin.db.doc("institution_settings/default"));
    const zone = settings.get("timezone") ?? "Africa/Addis_Ababa";
    try {
      new Intl.DateTimeFormat("en", { timeZone: zone }).format();
    } catch {
      fail("invalid_timezone", "Institution time zone requires review.");
    }
    // Global calendar lock also serializes edits across weekdays and timezone migrations.
    const calendarLock = admin.db.doc("schedule_locks/calendar");
    await tx.get(calendarLock);
    const activeCalendar = await tx.get(
      admin.db
        .collection("schedules")
        .where("status", "==", "active")
        .limit(501),
    );
    if (
      input &&
      (activeCalendar.size > 500 ||
        activeCalendar.docs.some(
          (doc) =>
            doc.id !== key &&
            doc.get("scheduleVersion") === 1 &&
            doc.get("timeZone") !== zone,
        ))
    )
      fail(
        "calendar_timezone_conflict",
        "Reconcile active schedules before changing the institution time zone.",
      );
    let academic: object = {};
    if (input) {
      const [teacher, profile, course, period] = await tx.getAll(
        admin.db.doc(`users/${input.teacherUid}`),
        admin.db.doc(`teachers/${input.teacherUid}`),
        admin.db.doc(`courses/${input.courseId}`),
        admin.db.doc(`academic_periods/${input.academicPeriodId}`),
      );
      if (!teacher || !profile || !course || !period)
        fail("invalid_relationship", "Academic relationship unavailable.");
      if (
        !/^[1-9][0-9]?$/.test(String(course.get("year"))) ||
        !/^[1-9][0-9]?$/.test(String(course.get("semester")))
      )
        fail("invalid_cohort", "Course cohort requires reconciliation.");
      const departmentId = course.get("departmentId");
      const department = await tx.get(
        admin.db.doc(`departments/${id.parse(departmentId)}`),
      );
      if (
        teacher.get("id") !== input.teacherUid ||
        teacher.get("role") !== "teacher" ||
        teacher.get("status") !== "active" ||
        profile.get("userId") !== input.teacherUid ||
        profile.get("departmentId") !== departmentId ||
        course.get("id") !== input.courseId ||
        course.get("status") === "archived" ||
        department.get("id") !== departmentId ||
        department.get("status") === "archived"
      )
        fail(
          "invalid_relationship",
          "Choose an active teacher and compatible course/department.",
        );
      if (
        period.get("id") !== input.academicPeriodId ||
        period.get("academicVersion") !== 1 ||
        period.get("status") !== "active" ||
        !Number.isSafeInteger(period.get("startsAt")) ||
        !Number.isSafeInteger(period.get("endsAt")) ||
        period.get("startsAt") >= period.get("endsAt")
      )
        fail(
          "invalid_period",
          "Choose an active academic period with valid boundaries.",
        );
      if (input.sectionId) {
        const section = await tx.get(
          admin.db.doc(`course_sections/${input.sectionId}`),
        );
        if (
          section.get("id") !== input.sectionId ||
          section.get("status") !== "active" ||
          section.get("courseId") !== input.courseId ||
          section.get("academicPeriodId") !== input.academicPeriodId ||
          section.get("departmentId") !== departmentId ||
          section.get("year") !== course.get("year") ||
          section.get("semester") !== course.get("semester")
        )
          fail("invalid_section", "Choose a compatible active section.");
      } else if (course.get("sectionRequired") === true)
        fail("section_required", "This course requires a section.");
      const assignments = await tx.get(
        admin.db
          .collection("teacher_course_assignments")
          .where("teacherUid", "==", input.teacherUid)
          .where("status", "==", "active")
          .limit(501),
      );
      if (
        assignments.size > 500 ||
        !assignments.docs.some(
          (doc) =>
            doc.id ===
              createHash("sha256")
                .update(
                  JSON.stringify([
                    input.teacherUid,
                    input.courseId,
                    input.academicPeriodId,
                    input.sectionId,
                  ]),
                )
                .digest("hex") &&
            doc.get("id") === doc.id &&
            doc.get("academicVersion") === 1 &&
            doc.get("courseId") === input.courseId &&
            doc.get("academicPeriodId") === input.academicPeriodId &&
            doc.get("sectionId") === input.sectionId &&
            doc.get("departmentId") === departmentId,
        )
      )
        fail(
          "teaching_assignment_required",
          "Assign this teacher to the course, period and section first.",
        );
      const candidates = await tx.get(
        admin.db
          .collection("schedules")
          .where("dayOfWeek", "==", input.dayOfWeek)
          .limit(501),
      );
      if (candidates.size > 500)
        fail(
          "schedule_scope_too_large",
          "This weekday exceeds the supported scheduling scope.",
        );
      const periods = new Map<string, FirebaseFirestore.DocumentData>();
      for (const candidate of candidates.docs) {
        if (candidate.id === key) continue;
        const data = candidate.data();
        if (data.status !== undefined && data.status !== "active") continue;
        if (!data.academicPeriodId)
          fail(
            "schedule_history_incomplete",
            "A competing legacy schedule requires academic reconciliation.",
          );
        if (!(input.startTime < data.endTime && data.startTime < input.endTime))
          continue;
        let other = periods.get(data.academicPeriodId);
        if (!other) {
          const doc = await tx.get(
            admin.db.doc(`academic_periods/${id.parse(data.academicPeriodId)}`),
          );
          other = doc.data();
          if (!other)
            fail(
              "schedule_history_incomplete",
              "A competing schedule has an invalid period.",
            );
          periods.set(data.academicPeriodId, other);
        }
        if (!(
          period.get("startsAt") < other.endsAt &&
          other.startsAt < period.get("endsAt")
        ))
          continue;
        const teacherConflict = data.teacherUid === input.teacherUid;
        const cohort =
          data.departmentId === departmentId &&
          data.year === course.get("year") &&
          data.semester === course.get("semester");
        // Sections are course-scoped: different courses in the same cohort can share students.
        // Exact enrollment intersection covers explicitly shared students across cohorts too.
        let groupConflict =
          cohort &&
          (data.courseId !== input.courseId ||
            !data.sectionId ||
            !input.sectionId ||
            data.sectionId === input.sectionId);
        if (!teacherConflict && !groupConflict) {
          const enrollments = await tx.get(
            admin.db
              .collection("student_course_enrollments")
              .where("academicPeriodId", "==", input.academicPeriodId)
              .where("status", "==", "active")
              .limit(501),
          );
          if (enrollments.size > 500)
            fail(
              "enrollment_scope_too_large",
              "Cannot safely verify overlapping student groups.",
            );
          const own = new Set(
            enrollments.docs
              .filter(
                (doc) =>
                  doc.get("courseId") === input.courseId &&
                  (!input.sectionId ||
                    doc.get("sectionId") === input.sectionId),
              )
              .map((doc) => doc.get("studentUid")),
          );
          groupConflict = enrollments.docs.some(
            (doc) =>
              own.has(doc.get("studentUid")) &&
              doc.get("courseId") === data.courseId &&
              (!data.sectionId || doc.get("sectionId") === data.sectionId),
          );
        }
        if (teacherConflict || groupConflict)
          fail(
            teacherConflict
              ? "teacher_schedule_conflict"
              : "student_group_conflict",
            "This time overlaps an existing teacher or student-group schedule.",
          );
      }
      academic = {
        ...input,
        teacherId: input.teacherUid,
        departmentId,
        year: course.get("year"),
        semester: course.get("semester"),
        timeZone: zone,
        scheduleVersion: 1,
        status: "active",
      };
    } else if (body.fields)
      fail("invalid_fields", "Lifecycle actions cannot edit schedules.", 400);
    const status =
      body.operation === "cancel"
        ? "cancelled"
        : body.operation === "archive"
          ? "archived"
          : "active";
    const revision = old.exists ? (old.get("revision") ?? 0) + 1 : 0;
    tx.set(
      ref,
      {
        ...academic,
        scheduleId: key,
        status,
        revision,
        updatedAt: stamp(),
        updatedByUid: admin.account.uid,
        ...(!old.exists
          ? { createdAt: stamp(), createdByUid: admin.account.uid }
          : {}),
      },
      { merge: true },
    );
    tx.set(calendarLock, { updatedAt: stamp() }, { merge: true });
    for (const lock of locks)
      tx.set(lock, { updatedAt: stamp() }, { merge: true });
    writeAdminAuditLogInTransaction(tx, admin, {
      action: `SCHEDULE_${body.operation.toUpperCase()}`,
      targetType: "schedule",
      targetId: key,
      summary: { status, revision },
    });
    return { id: key, revision, status };
  });
}
export async function readSchedules(admin: Admin, raw: unknown) {
  const filter = z
    .object({
      teacherUid: z.union([id, z.literal("")]).default(""),
      courseId: z.union([id, z.literal("")]).default(""),
      academicPeriodId: z.union([id, z.literal("")]).default(""),
      status: z.enum(["", "active", "cancelled", "archived"]).default(""),
      dayOfWeek: z.union([z.enum(days), z.literal("")]).default(""),
      after: z.union([id, z.literal("")]).default(""),
    })
    .strict()
    .parse(raw);
  return adminTransaction(admin, async (tx) => {
    let query: Query = admin.db.collection("schedules");
    for (const field of [
      "teacherUid",
      "courseId",
      "academicPeriodId",
      "status",
      "dayOfWeek",
    ] as const)
      if (filter[field]) query = query.where(field, "==", filter[field]);
    query = query.orderBy("__name__");
    if (filter.after) query = query.startAfter(filter.after);
    const docs = await tx.get(query.limit(26));
    return {
      rows: docs.docs.slice(0, 25).map((doc) => row(doc.id, doc.data())),
      next: docs.size > 25 ? docs.docs[24]!.id : null,
    };
  });
}
