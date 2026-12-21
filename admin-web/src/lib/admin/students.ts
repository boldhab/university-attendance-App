import "server-only";
import { z } from "zod";
import { getAdminAuth, FieldValue, type Query } from "@/lib/firebase/admin";
import { adminTransaction, type requireAdmin } from "./session";
import { AdminFailure } from "./failure";
import {
  editStudent,
  transitionStudent,
} from "../../../../functions/src/student-management";
import {
  loadAttendanceReport,
  ReportScopeError,
  type ReportReader,
} from "../../../../functions/src/reports";
import { RequestError } from "../../../../functions/src/policy";

type Admin = Awaited<ReturnType<typeof requireAdmin>>;
const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/);
const filters = z
  .object({
    search: z.string().trim().max(120).default(""),
    field: z.enum(["name", "email", "studentId"]).default("name"),
    status: z.enum(["", "pending", "active", "inactive"]).default(""),
    department: z.union([id, z.literal("")]).default(""),
    year: z
      .string()
      .regex(/^$|^[1-9][0-9]?$/)
      .default(""),
    semester: z
      .string()
      .regex(/^$|^[1-9][0-9]?$/)
      .default(""),
    after: z.union([id, z.literal("")]).default(""),
  })
  .strict();

function summary(
  uid: string,
  account: FirebaseFirestore.DocumentData,
  profile: FirebaseFirestore.DocumentData,
) {
  return {
    uid,
    name: String(account.name ?? ""),
    email: String(account.email ?? ""),
    status: String(account.status),
    studentId: String(profile.studentId ?? ""),
    departmentId: String(profile.departmentId ?? ""),
    year: String(profile.year ?? ""),
    semester: String(profile.semester ?? ""),
    revision: Number(account.studentRevision ?? 0),
    registeredAt: account.createdAt?.toMillis?.() ?? null,
    approvedAt: account.approvedAt?.toMillis?.() ?? null,
    lastAction: account.lastStudentAction ?? null,
  };
}

export async function readStudents(admin: Admin, raw: Record<string, unknown>) {
  const query = filters.parse(raw);
  return adminTransaction(admin, async (tx) => {
    let source: Query = admin.db
      .collection("users")
      .where("role", "==", "student");
    if (query.status) source = source.where("status", "==", query.status);
    if (query.search && query.field !== "studentId")
      source = source.where(query.field, "==", query.search);
    if (query.search && query.field === "studentId") {
      const matches = await tx.get(
        admin.db
          .collection("students")
          .where("studentId", "==", query.search)
          .limit(2),
      );
      if (matches.size !== 1) return { rows: [], next: null };
      source = source.where("__name__", "==", matches.docs[0]!.id);
    }
    source = source.orderBy("__name__");
    if (query.after) source = source.startAfter(query.after);
    const snapshot = await tx.get(source.limit(26));
    const page = snapshot.docs.slice(0, 25);
    const profiles = page.length
      ? await tx.getAll(
          ...page.map((doc) => admin.db.doc(`students/${doc.id}`)),
        )
      : [];
    const rows = page.flatMap((doc, index) => {
      const profile = profiles[index]?.data() ?? {};
      if (doc.get("id") !== doc.id) return [];
      if (query.department && profile.departmentId !== query.department)
        return [];
      if (query.year && profile.year !== query.year) return [];
      if (query.semester && profile.semester !== query.semester) return [];
      return [summary(doc.id, doc.data(), profile)];
    });
    return { rows, next: snapshot.size > 25 ? page.at(-1)!.id : null };
  });
}

export async function readStudent(admin: Admin, uid: string) {
  id.parse(uid);
  return adminTransaction(admin, async (tx) => {
    const account = (await tx.get(admin.db.doc(`users/${uid}`))).data();
    const profile = (await tx.get(admin.db.doc(`students/${uid}`))).data();
    if (
      !account ||
      account.id !== uid ||
      account.role !== "student" ||
      profile?.userId !== uid
    ) {
      throw new AdminFailure(
        404,
        "student_not_found",
        "Student profile unavailable.",
      );
    }
    const enrollments = await tx.get(
      admin.db
        .collection("student_course_enrollments")
        .where("studentUid", "==", uid)
        .limit(101),
    );
    const departments = await tx.get(
      admin.db.collection("departments").orderBy("__name__").limit(501),
    );
    if (departments.size > 500)
      throw new AdminFailure(
        409,
        "department_scope_too_large",
        "Department directory exceeds the supported limit.",
      );
    const labels = new Map<string, string>();
    const paths = [
      ...new Set(
        enrollments.docs.slice(0, 100).flatMap((doc) =>
          [
            ["courses", doc.get("courseId")],
            ["academic_periods", doc.get("academicPeriodId")],
            ["course_sections", doc.get("sectionId")],
          ]
            .filter(
              ([, value]) =>
                typeof value === "string" && id.safeParse(value).success,
            )
            .map(([collection, value]) => `${collection}/${value}`),
        ),
      ),
    ];
    if (paths.length)
      for (const doc of await tx.getAll(
        ...paths.map((path) => admin.db.doc(path)),
      )) {
        labels.set(
          doc.ref.path,
          String(doc.get("name") ?? "Unavailable reference"),
        );
      }
    const reader: ReportReader = {
      async find(collection, clauses, limit) {
        let query: Query = admin.db.collection(collection);
        for (const [field, operator, value] of clauses)
          query = query.where(field, operator, value);
        return (await tx.get(query.limit(limit))).docs;
      },
      async get(collection, ids) {
        return ids.length
          ? (
              await tx.getAll(
                ...ids.map((key) => admin.db.collection(collection).doc(key)),
              )
            ).filter((row) => row.exists)
          : [];
      },
    };
    let attendance = null;
    try {
      attendance = (
        await loadAttendanceReport(
          reader,
          { role: "student", uid },
          {},
          Date.now(),
          false,
        )
      ).totals;
    } catch (error) {
      if (!(error instanceof ReportScopeError)) throw error;
    }
    return {
      attendance,
      lifecycle: [
        "createdAt",
        "approvedAt",
        "rejectedAt",
        "activatedAt",
        "deactivatedAt",
        "updatedAt",
      ].flatMap((field) => {
        const date = account[field]?.toMillis?.();
        return typeof date === "number" ? [{ event: field, at: date }] : [];
      }),
      departments: departments.docs
        .filter((doc) => doc.get("status") !== "archived")
        .map((doc) => ({
          id: doc.id,
          name: String(doc.get("name") ?? doc.id),
        })),
      student: summary(uid, account, profile),
      enrollments: enrollments.docs.slice(0, 100).map((doc) => ({
        id: doc.id,
        courseId:
          labels.get(`courses/${doc.get("courseId")}`) ?? "Unavailable course",
        academicPeriodId:
          labels.get(`academic_periods/${doc.get("academicPeriodId")}`) ??
          "Unavailable period",
        sectionId: doc.get("sectionId")
          ? (labels.get(`course_sections/${doc.get("sectionId")}`) ??
            "Unavailable section")
          : null,
        status: doc.get("status"),
      })),
      moreEnrollments: enrollments.size > 100,
    };
  });
}

export async function mutateStudent(admin: Admin, raw: unknown) {
  const body = z
    .object({
      operation: z.enum([
        "profile",
        "approve",
        "reject",
        "activate",
        "deactivate",
      ]),
      studentUid: id,
      fields: z.unknown().optional(),
    })
    .strict()
    .parse(raw);
  try {
    return await adminTransaction<object>(admin, (tx) =>
      body.operation === "profile"
        ? editStudent(
            tx,
            admin.db,
            getAdminAuth(),
            admin.account.uid,
            {
              ...(typeof body.fields === "object" && body.fields
                ? body.fields
                : {}),
              studentUid: body.studentUid,
            },
            () => FieldValue.serverTimestamp(),
          )
        : transitionStudent(
            tx,
            admin.db,
            getAdminAuth(),
            admin.account.uid,
            body.studentUid,
            body.operation,
            () => FieldValue.serverTimestamp(),
          ),
    );
  } catch (error) {
    if (error instanceof RequestError) {
      const messages: Record<string, string> = {
        student_id_in_use: "That student identifier is already reserved.",
        active_enrollment_conflict:
          "Withdraw incompatible active enrollments before changing the student's cohort.",
        account_status_conflict:
          "The account status changed. Refresh the profile.",
        student_review_required:
          "This inactive account requires registration review before activation.",
        student_changed:
          "Another administrator updated this profile. Refresh before editing.",
      };
      throw new AdminFailure(
        error.status,
        error.code,
        messages[error.code] ??
          "Check the student's identity and academic information.",
      );
    }
    throw error;
  }
}
