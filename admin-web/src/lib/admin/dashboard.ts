import "server-only";

import type { Query } from "@/lib/firebase/admin";
import { AdminFailure } from "./failure";
import { adminTransaction, type requireAdmin } from "./session";
import {
  loadAttendanceReport,
  ReportScopeError,
  type ReportReader,
} from "../../../../functions/src/reports";

type Admin = Awaited<ReturnType<typeof requireAdmin>>;
export type DashboardFilters = {
  days: 7 | 30;
  department: string;
  course: string;
  period: string;
  section: string;
};
const day = 86_400_000;

export function dashboardFilters(
  params: Record<string, string | string[] | undefined>,
): DashboardFilters {
  function id(key: string) {
    const value = params[key];
    if (value === undefined || value === "") return "";
    if (
      typeof value !== "string" ||
      !/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value)
    ) {
      throw new AdminFailure(
        400,
        "invalid_report_filter",
        "Choose a valid attendance filter.",
      );
    }
    return value;
  }
  if (
    params.days !== undefined &&
    params.days !== "7" &&
    params.days !== "30"
  ) {
    throw new AdminFailure(
      400,
      "invalid_report_filter",
      "Choose a supported date range.",
    );
  }
  return {
    days: params.days === "30" ? 30 : 7,
    department: id("department"),
    course: id("course"),
    period: id("period"),
    section: id("section"),
  };
}

async function count(query: Query) {
  return (await query.count().get()).data().count;
}

async function reportForDashboard(
  admin: Admin,
  filters: DashboardFilters,
  start: number,
  end: number,
) {
  try {
    return await adminTransaction(admin, async (tx) => {
      const db = admin.db;
      const clock = await tx.get(db.doc(`users/${admin.account.uid}`));
      const reader: ReportReader = {
        async find(collection, clauses, limit) {
          let query: Query = db.collection(collection);
          for (const [field, operator, value] of clauses)
            query = query.where(field, operator, value);
          return (await tx.get(query.limit(limit))).docs;
        },
        async get(collection, ids) {
          if (!ids.length) return [];
          return (
            await tx.getAll(
              ...ids.map((id) => db.collection(collection).doc(id)),
            )
          ).filter((row) => row.exists);
        },
      };
      return await loadAttendanceReport(
        reader,
        admin.account,
        {
          from: start,
          to: end,
          courseId: filters.course,
          departmentId: filters.department,
          periodId: filters.period,
          sectionId: filters.section,
        },
        clock.readTime.toMillis(),
        false,
      );
    });
  } catch (error) {
    if (
      error instanceof ReportScopeError &&
      error.code === "report_scope_too_large"
    )
      return null;
    throw error;
  }
}

export async function readDashboard(admin: Admin, filters: DashboardFilters) {
  const { db } = admin;
  const users = db.collection("users");
  const students = users.where("role", "==", "student");
  const teachers = users.where("role", "==", "teacher");
  const accountStates = ["active", "pending", "inactive"];
  const departments = db.collection("departments");
  const courses = db.collection("courses");
  const end = (Math.floor(Date.now() / day) + 1) * day;
  const start = end - filters.days * day;
  const [
    totals,
    departmentOptions,
    courseOptions,
    periodOptions,
    sectionOptions,
    activity,
    report,
  ] = await Promise.all([
    Promise.all([
      count(students.where("status", "in", accountStates)),
      count(students.where("status", "==", "active")),
      count(students.where("status", "==", "pending")),
      count(teachers.where("status", "in", accountStates)),
      count(teachers.where("status", "==", "active")),
      count(departments),
      count(courses),
    ]),
    departments.orderBy("name").limit(100).select("name").get(),
    courses.orderBy("name").limit(100).select("name").get(),
    db
      .collection("academic_periods")
      .orderBy("name")
      .limit(100)
      .select("name")
      .get(),
    db
      .collection("course_sections")
      .orderBy("name")
      .limit(100)
      .select("name")
      .get(),
    db.doc("institution_settings/default").get(),
    reportForDashboard(admin, filters, start, end),
  ]);
  function options(result: typeof departmentOptions) {
    return result.docs.flatMap((doc) => {
      const name: unknown = doc.get("name");
      return typeof name === "string" && name ? [{ id: doc.id, name }] : [];
    });
  }
  const courseNames = new Map(
    options(courseOptions).map((option) => [option.id, option.name]),
  );
  const trend = [];
  const step = (filters.days === 7 ? 1 : 5) * day;
  for (let lower = start; report && lower < end; lower += step) {
    const bucket = { date: lower, Present: 0, Absent: 0, Permission: 0 };
    for (const session of report.sessions) {
      if (
        session.startedAt === null ||
        session.startedAt < lower ||
        session.startedAt >= lower + step
      )
        continue;
      bucket.Present += session.totals.presentCount;
      bucket.Absent += session.totals.absentCount;
      bucket.Permission += session.totals.permissionCount;
    }
    trend.push(bucket);
  }
  const activityAt = activity.get("updatedAt");
  return {
    totals,
    trend,
    attendance: report?.totals ?? null,
    scopeUnavailable: report === null,
    distribution: report
      ? {
          Present: report.totals.presentCount,
          Absent: report.totals.absentCount,
          Permission: report.totals.permissionCount,
        }
      : null,
    recent:
      report?.sessions
        .slice()
        .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))
        .slice(0, 5)
        .map((s) => ({
          id: s.id,
          date: s.startedAt,
          label:
            courseNames.get(s.courseId ?? "") ??
            s.courseName ??
            "Historical session",
        })) ?? [],
    groups: {
      department: options(departmentOptions),
      course: options(courseOptions),
      period: options(periodOptions),
      section: options(sectionOptions),
    },
    activityAt:
      typeof activityAt?.toMillis === "function"
        ? (activityAt.toMillis() as number)
        : null,
  };
}
