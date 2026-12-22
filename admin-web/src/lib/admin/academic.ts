import "server-only";

import { createHash } from "node:crypto";
import { z } from "zod";
import {
  academic,
  academicAction,
  academicId,
  type AcademicKind,
  type AcademicRow,
  type AcademicView,
} from "@/features/academic/contracts";
import { FieldValue, getAdminAuth, type Query } from "@/lib/firebase/admin";
import { AdminFailure } from "./failure";
import { adminTransaction, type requireAdmin } from "./session";
import { writeAdminAuditLogInTransaction } from "./audit";

type Admin = Awaited<ReturnType<typeof requireAdmin>>;
const PAGE_SIZE = 100;
const optionCollections = {
  departmentId: "departments",
  yearId: "academic_years",
  semesterId: "semesters",
  courseId: "courses",
  academicPeriodId: "academic_periods",
  sectionId: "course_sections",
  studentUid: "users",
  teacherUid: "users",
} as const;
const visibleFields = [
  "code",
  "name",
  "departmentId",
  "year",
  "semester",
  "credits",
  "sectionRequired",
  "startsOn",
  "endsOn",
  "yearId",
  "semesterId",
  "courseId",
  "academicPeriodId",
  "sectionId",
  "studentUid",
  "teacherUid",
  "note",
  "createdByUid",
  "updatedByUid",
] as const;

function reject(code: string, message: string, status = 409): never {
  throw new AdminFailure(status, code, message);
}

function row(id: string, data: FirebaseFirestore.DocumentData): AcademicRow {
  return {
    ...Object.fromEntries(
      visibleFields.flatMap((key) => {
        const value = data[key];
        if (typeof value === "string" || typeof value === "number")
          return [[key, String(value)]];
        if (typeof value === "boolean") return [[key, value ? "yes" : "no"]];
        return [];
      }),
    ),
    id,
    status: typeof data.status === "string" ? data.status : "legacy",
  };
}

export async function readAcademic(
  admin: Admin,
  kind: AcademicKind,
  query: Record<string, unknown> = {},
): Promise<AcademicView> {
  const config = academic[kind];
  const fields = new Set(Object.keys(config.create.shape));
  if (["sections", "enrollment", "teaching-assignments"].includes(kind))
    fields.add("departmentId");
  const filters = z
    .object({
      after: z.preprocess((value) => value || undefined, academicId.optional()),
      status: z.preprocess(
        (value) => value || undefined,
        z
          .enum([
            "active",
            "draft",
            "closed",
            "archived",
            "withdrawn",
            "ended",
            "legacy",
          ])
          .optional(),
      ),
      field: z.string().optional(),
      value: z.preprocess((value) => value || undefined, academicId.optional()),
    })
    .parse(query);
  let source: Query = admin.db.collection(config.collection);
  if (
    filters.field &&
    filters.value &&
    filters.field in optionCollections &&
    fields.has(filters.field)
  ) {
    source = source.where(filters.field, "==", filters.value);
  }
  if (filters.status && filters.status !== "legacy")
    source = source.where("status", "==", filters.status);
  const ordered = source.orderBy("__name__");
  const [snapshot, ...referenceSnapshots] = await Promise.all([
    (filters.after ? ordered.startAfter(filters.after) : ordered)
      .limit(PAGE_SIZE + 1)
      .get(),
    ...Object.entries(optionCollections)
      .filter(([key]) => fields.has(key))
      .map(async ([key, collection]) => {
        let ref: Query = admin.db.collection(collection);
        if (collection === "users")
          ref = ref
            .where("role", "==", key === "studentUid" ? "student" : "teacher")
            .where("status", "==", "active");
        return [
          key,
          (await ref.limit(500).get()).docs
            .filter((doc) => doc.get("id") === doc.id)
            .map((doc) => row(doc.id, doc.data())),
        ] as const;
      }),
  ]);
  const docs = snapshot.docs.slice(0, PAGE_SIZE);
  return {
    rows: docs
      .map((doc) => row(doc.id, doc.data()))
      .filter((item) => !filters.status || item.status === filters.status),
    options: Object.fromEntries(referenceSnapshots),
    next: snapshot.size > PAGE_SIZE ? docs.at(-1)!.id : null,
  };
}

function key(...parts: (string | null)[]) {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}

function dateRange(fields: Record<string, unknown>) {
  const startsAt = Date.parse(String(fields.startsOn));
  const endsAt = Date.parse(String(fields.endsOn));
  if (
    !Number.isFinite(startsAt) ||
    !Number.isFinite(endsAt) ||
    startsAt >= endsAt
  ) {
    reject(
      "invalid_date_range",
      "The end date must follow the start date.",
      400,
    );
  }
  return { startsAt, endsAt };
}

function checkWithinYear(
  range: ReturnType<typeof dateRange>,
  year: FirebaseFirestore.DocumentData,
) {
  if (
    !Number.isSafeInteger(year.startsAt) ||
    !Number.isSafeInteger(year.endsAt) ||
    !Number.isSafeInteger(range.startsAt) ||
    !Number.isSafeInteger(range.endsAt) ||
    range.startsAt >= range.endsAt ||
    range.startsAt < year.startsAt ||
    range.endsAt > year.endsAt
  ) {
    reject(
      "period_outside_year",
      "The period must fall within its academic year.",
    );
  }
}

export async function mutateAcademic(admin: Admin, input: unknown) {
  const { kind, action, id, fields } = academicAction.parse(input);
  const config = academic[kind];
  if (
    (action === "create") === Boolean(id) ||
    (["activate", "close"].includes(action) && kind !== "academic-periods")
  ) {
    reject(
      "invalid_action",
      "This action is unavailable for the selected record.",
      400,
    );
  }
  const values: Record<string, unknown> =
    action === "create"
      ? config.create.parse(fields)
      : action === "edit"
        ? config.edit.parse(fields)
        : z.strictObject({}).parse(fields);
  const role =
    kind === "enrollment"
      ? "student"
      : kind === "teaching-assignments"
        ? "teacher"
        : null;
  const uid = role ? String(values[role + "Uid"]) : "";
  if (role && action === "create") {
    const target = await getAdminAuth()
      .getUser(uid)
      .catch((error: unknown) => {
        if ((error as { code?: string }).code === "auth/user-not-found")
          reject(
            "account_unavailable",
            "Choose an active account with the required role.",
            422,
          );
        throw error;
      });
    if (target.disabled)
      reject(
        "account_unavailable",
        "Choose an active account with the required role.",
        422,
      );
  }

  const db = admin.db;
  const actor = admin.account.uid;
  return adminTransaction(admin, async (tx) => {
    const slot = db.doc("academic_control/active_period");
    async function resource(collection: string, value: unknown, active = true) {
      const refId = academicId.parse(value);
      const data = (await tx.get(db.collection(collection).doc(refId))).data();
      if (
        data?.id !== refId ||
        (active && ![undefined, "active"].includes(data.status))
      ) {
        reject(
          "invalid_relationship",
          "A referenced academic record is missing or unavailable.",
          422,
        );
      }
      return data;
    }
    async function openPeriod(value: unknown) {
      const period = await resource("academic_periods", value, false);
      if (!["draft", "active"].includes(period.status))
        reject(
          "period_unavailable",
          "Choose a draft or active academic period.",
        );
      await resource("academic_years", period.yearId);
      await resource("semesters", period.semesterId);
      return period;
    }

    if (action === "create") {
      let documentId: string | undefined;
      let unique: string | undefined;
      let status = "active";
      const data = { ...values };
      if (
        ["departments", "courses", "academic-years", "semesters"].includes(kind)
      ) {
        unique = key(config.collection, String(values.code));
        const existing = await tx.get(
          db
            .collection(config.collection)
            .where("code", "==", values.code)
            .limit(1),
        );
        if (!existing.empty)
          reject("duplicate_record", "This code is already reserved.");
      }
      if (kind === "courses") {
        await resource("departments", values.departmentId);
        data.sectionRequired = values.sectionRequired === "yes";
      }
      if (kind === "academic-years") Object.assign(data, dateRange(values));
      if (kind === "academic-periods") {
        const year = await resource("academic_years", values.yearId);
        await resource("semesters", values.semesterId);
        const range = dateRange(values);
        checkWithinYear(range, year);
        Object.assign(data, range);
        unique = key(
          config.collection,
          String(values.yearId),
          String(values.semesterId),
        );
        status = "draft";
      }
      if (kind === "sections" || role) {
        const course = await resource("courses", values.courseId);
        await resource("departments", course.departmentId);
        await openPeriod(values.academicPeriodId);
        Object.assign(data, {
          departmentId: course.departmentId,
          year: course.year,
          semester: course.semester,
        });
        if (kind === "sections") {
          unique = key(
            config.collection,
            String(course.departmentId),
            String(values.academicPeriodId),
            String(values.courseId),
            String(values.code),
          );
        }
        if (role) {
          const [account, profile] = await tx.getAll(
            db.doc(`users/${uid}`),
            db.doc(`${role}s/${uid}`),
          );
          if (
            account?.get("id") !== uid ||
            account.get("role") !== role ||
            account.get("status") !== "active" ||
            profile?.get("userId") !== uid ||
            profile.get("departmentId") !== course.departmentId ||
            (role === "student" &&
              (profile.get("year") !== course.year ||
                profile.get("semester") !== course.semester))
          ) {
            reject(
              "account_ineligible",
              "The account is inactive or does not match the course department and cohort.",
              422,
            );
          }
          const sectionId = values.sectionId ? String(values.sectionId) : null;
          if (!sectionId && course.sectionRequired === true)
            reject("section_required", "This course requires a section.", 422);
          if (sectionId) {
            const section = await resource("course_sections", sectionId);
            if (
              section.courseId !== values.courseId ||
              section.departmentId !== course.departmentId ||
              section.academicPeriodId !== values.academicPeriodId
            ) {
              reject(
                "section_mismatch",
                "Choose a section for this course and period.",
                422,
              );
            }
          }
          data.sectionId = sectionId;
          const scope = [
            uid,
            String(values.courseId),
            String(values.academicPeriodId),
          ];
          documentId =
            role === "student" ? key(...scope) : key(...scope, sectionId);
        }
      }
      if (unique && kind === "academic-periods") {
        const existing = await tx.get(
          db
            .collection(config.collection)
            .where("yearId", "==", values.yearId)
            .where("semesterId", "==", values.semesterId)
            .limit(1),
        );
        if (!existing.empty)
          reject(
            "duplicate_record",
            "A period already exists for this academic year and semester.",
          );
      }
      if (unique && kind === "sections") {
        const existing = await tx.get(
          db
            .collection(config.collection)
            .where("courseId", "==", values.courseId)
            .where("academicPeriodId", "==", values.academicPeriodId)
            .where("code", "==", values.code)
            .limit(1),
        );
        if (!existing.empty)
          reject(
            "duplicate_record",
            "This section code is already reserved for the course and period.",
          );
      }
      const ref = documentId
        ? db.collection(config.collection).doc(documentId)
        : db.collection(config.collection).doc();
      const reservation = unique ? db.doc(`academic_keys/${unique}`) : null;
      if (
        (documentId && (await tx.get(ref)).exists) ||
        (reservation && (await tx.get(reservation)).exists)
      ) {
        reject(
          "duplicate_record",
          "This academic relationship or code already exists.",
        );
      }
      tx.create(ref, {
        ...data,
        id: ref.id,
        status,
        academicVersion: 1,
        createdByUid: actor,
        createdAt: FieldValue.serverTimestamp(),
      });
      if (reservation)
        tx.create(reservation, {
          recordId: ref.id,
          collection: config.collection,
        });
      writeAdminAuditLogInTransaction(tx, admin, {
        action: `ACADEMIC_${kind.toUpperCase()}_CREATE`,
        targetType: kind,
        targetId: ref.id,
        summary: { status },
      });
      return { id: ref.id, status };
    }

    const ref = db.collection(config.collection).doc(id!);
    const snapshot = await tx.get(ref);
    const data = snapshot.data();
    if (!data || data.id !== id)
      reject(
        "record_not_found",
        "The academic record could not be found.",
        404,
      );
    const current = data.status ?? "active";
    let status = current;
    const patch = { ...values };
    if (action === "edit") {
      if (kind === "academic-periods") {
        if (current !== "draft")
          reject("invalid_state", "Only draft periods can be edited.");
        const range = dateRange(values);
        checkWithinYear(range, await resource("academic_years", data.yearId));
        await resource("semesters", data.semesterId);
        Object.assign(patch, range);
      } else {
        if (current !== "active")
          reject("invalid_state", "Only active records can be edited.");
        if (kind === "academic-years") {
          const range = dateRange(values);
          const periods = await tx.get(
            db.collection("academic_periods").where("yearId", "==", id),
          );
          for (const period of periods.docs) {
            checkWithinYear(
              {
                startsAt: period.get("startsAt"),
                endsAt: period.get("endsAt"),
              },
              range,
            );
          }
          Object.assign(patch, range);
        }
      }
    } else if (action === "activate") {
      if (current !== "draft")
        reject("invalid_state", "Only draft periods can be activated.");
      const year = await resource("academic_years", data.yearId);
      await resource("semesters", data.semesterId);
      checkWithinYear({ startsAt: data.startsAt, endsAt: data.endsAt }, year);
      if ((await tx.get(slot)).exists)
        reject(
          "active_period_conflict",
          "Close the active period before activating another.",
        );
      if (snapshot.readTime.toMillis() >= data.endsAt)
        reject("period_ended", "The period end date has already passed.");
      status = "active";
      tx.create(slot, { periodId: id });
    } else if (action === "close") {
      if (current !== "active" || (await tx.get(slot)).get("periodId") !== id)
        reject("invalid_state", "Only the active period can be closed.");
      status = "closed";
      tx.delete(slot);
    } else {
      if (kind === "academic-periods") {
        if (!["closed", "draft"].includes(current))
          reject(
            "invalid_state",
            "Close the active period before archiving it.",
          );
      } else if (current !== "active")
        reject("invalid_state", "This record is already inactive.");
      if (kind === "academic-years" || kind === "semesters") {
        const activePeriodId = (await tx.get(slot)).get("periodId");
        if (activePeriodId) {
          const activePeriod = await tx.get(
            db.collection("academic_periods").doc(activePeriodId),
          );
          if (
            activePeriod.get(
              kind === "academic-years" ? "yearId" : "semesterId",
            ) === id
          ) {
            reject(
              "active_period_dependency",
              "Close the dependent active period before archiving this record.",
            );
          }
        }
      }
      status =
        role === "student"
          ? "withdrawn"
          : role === "teacher"
            ? "ended"
            : "archived";
    }
    tx.update(ref, {
      ...patch,
      status,
      updatedByUid: actor,
      updatedAt: FieldValue.serverTimestamp(),
      ...(status !== current
        ? { statusChangedAt: FieldValue.serverTimestamp() }
        : {}),
    });
    writeAdminAuditLogInTransaction(tx, admin, {
      action: `ACADEMIC_${kind.toUpperCase()}_${action.toUpperCase()}`,
      targetType: kind,
      targetId: id ?? "",
      summary: { status, previousStatus: current },
    });
    return { id, status };
  });
}
