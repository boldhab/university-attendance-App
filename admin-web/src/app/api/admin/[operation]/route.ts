import { mutateSchedule, readSchedules } from "@/lib/admin/schedules";
import { readReports } from "@/lib/admin/reporting";
import {
  correctAttendance,
  listCorrectionRequests,
  overrideCorrectionRequest,
} from "@/lib/admin/corrections";
import {
  provisionTeacher,
  readTeachers,
  readTeacher,
  mutateTeacher,
} from "@/lib/admin/teachers";
import { readStudents, readStudent, mutateStudent } from "@/lib/admin/students";
import { mutateAcademic, readAcademic } from "@/lib/admin/academic";
import { academicKind } from "@/features/academic/contracts";
import { NextRequest, NextResponse } from "next/server";
import {
  changePassword,
  endSession,
  openSession,
  requireAdmin,
  SESSION_COOKIE,
  SESSION_SECONDS,
} from "@/lib/admin/session";
import { dashboardFilters, readDashboard } from "@/lib/admin/dashboard";
import { readSettings, saveProfile, saveSettings } from "@/lib/admin/settings";
import { requestRecovery } from "@/lib/admin/firebase-password";
import {
  loginSchema,
  passwordSchema,
  profileSchema,
  recoverSchema,
  settingsSchema,
} from "@/lib/admin/validation";
import { readJson, verifyOrigin } from "@/lib/admin/request";
import { AdminFailure } from "@/lib/admin/failure";
import { ZodError } from "zod";

export const runtime = "nodejs";
type Context = { params: Promise<{ operation: string }> };

function reply(body: object, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function failure(error: unknown) {
  if (error instanceof AdminFailure)
    return reply({ error: error.code, message: error.message }, error.status);
  if (error instanceof ZodError) {
    return reply(
      {
        error: "invalid_fields",
        message: "Check the submitted fields.",
        fields: Object.fromEntries(
          error.issues.flatMap((issue) =>
            typeof issue.path[0] === "string"
              ? [[issue.path[0], issue.message]]
              : [],
          ),
        ),
      },
      400,
    );
  }
  return reply(
    {
      error: "service_unavailable",
      message: "The administrator service is temporarily unavailable.",
    },
    503,
  );
}

export async function GET(request: NextRequest, context: Context) {
  try {
    const { operation } = await context.params;
    const admin = await requireAdmin(
      request.cookies.get(SESSION_COOKIE)?.value,
    );
    if (operation === "schedules")
      return reply(
        await readSchedules(
          admin,
          Object.fromEntries(request.nextUrl.searchParams),
        ),
      );
    if (operation === "reports")
      return reply(
        await readReports(
          admin,
          Object.fromEntries(request.nextUrl.searchParams),
        ),
      );
    if (operation === "teachers")
      return reply(
        await readTeachers(
          admin,
          Object.fromEntries(request.nextUrl.searchParams),
        ),
      );
    if (operation === "teacher")
      return reply(
        await readTeacher(admin, request.nextUrl.searchParams.get("uid") ?? ""),
      );
    if (operation === "students")
      return reply(
        await readStudents(
          admin,
          Object.fromEntries(request.nextUrl.searchParams),
        ),
      );
    if (operation === "student")
      return reply(
        await readStudent(admin, request.nextUrl.searchParams.get("uid") ?? ""),
      );
    if (operation === "dashboard")
      return reply(
        await readDashboard(
          admin,
          dashboardFilters(Object.fromEntries(request.nextUrl.searchParams)),
        ),
      );
    if (operation === "academic") {
      const query = Object.fromEntries(request.nextUrl.searchParams);
      return reply(
        await readAcademic(admin, academicKind.parse(query.kind), query),
      );
    }
    if (operation === "settings")
      return reply({ settings: await readSettings(admin) });
    return reply({ error: "not_found" }, 404);
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: NextRequest, context: Context) {
  try {
    const origin = verifyOrigin(request);
    const { operation } = await context.params;
    const token = request.cookies.get(SESSION_COOKIE)?.value;
    const cookie = {
      name: SESSION_COOKIE,
      httpOnly: true,
      sameSite: "strict" as const,
      path: "/",
      secure: origin.protocol === "https:",
    };
    if (operation === "login") {
      const { email, password } = loginSchema.parse(await readJson(request));
      const session = await openSession(email, password, token);
      const response = reply({ ok: true });
      response.cookies.set({
        ...cookie,
        value: session,
        maxAge: SESSION_SECONDS,
      });
      return response;
    }
    if (operation === "recover") {
      await requestRecovery(recoverSchema.parse(await readJson(request)).email);
      return reply({ ok: true });
    }
    if (operation === "logout") {
      await endSession(token);
      const response = reply({ ok: true });
      response.cookies.set({ ...cookie, value: "", maxAge: 0 });
      return response;
    }

    const admin = await requireAdmin(token);
    if (operation === "schedule")
      return reply(await mutateSchedule(admin, await readJson(request)));
    if (operation === "correction")
      return reply(await correctAttendance(admin, await readJson(request)));
    if (operation === "correction-requests")
      return reply(await listCorrectionRequests(admin, await readJson(request)));
    if (operation === "correction-override")
      return reply(
        await overrideCorrectionRequest(admin, await readJson(request)),
      );
    if (operation === "provision-teacher")
      return reply(await provisionTeacher(admin, await readJson(request)));
    if (operation === "teacher")
      return reply(await mutateTeacher(admin, await readJson(request)));
    if (operation === "student")
      return reply(await mutateStudent(admin, await readJson(request)));
    if (operation === "academic")
      return reply(await mutateAcademic(admin, await readJson(request)));
    if (operation === "profile") {
      await saveProfile(
        admin,
        profileSchema.parse(await readJson(request)).name,
      );
      return reply({ ok: true });
    }
    if (operation === "settings") {
      await saveSettings(admin, settingsSchema.parse(await readJson(request)));
      return reply({ ok: true });
    }
    if (operation === "password") {
      const { currentPassword, newPassword } = passwordSchema.parse(
        await readJson(request),
      );
      await changePassword(admin, currentPassword, newPassword);
      const response = reply({ ok: true });
      response.cookies.set({ ...cookie, value: "", maxAge: 0 });
      return response;
    }
    return reply({ error: "not_found" }, 404);
  } catch (error) {
    return failure(error);
  }
}
