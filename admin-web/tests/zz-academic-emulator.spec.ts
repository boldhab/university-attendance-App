import { randomUUID } from "node:crypto";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { serverFirebaseProject } from "../src/lib/firebase/environment";

const prefix = "att13-" + randomUUID();
const secret = randomUUID();
const origin = "http://127.0.0.1:3109";
const headers = { Origin: origin };
const account = (role: string) => `${prefix}-${role}`;
const email = (role: string) => `${account(role)}@example.test`;
const today = new Date().toISOString().slice(0, 10);
const daysAway = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test("academic management validates mutations, renders trusted records and retains history", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.ATTENDIFY_DATA_MODE !== "emulator",
    "Requires isolated emulators",
  );
  test.setTimeout(180_000);
  const app = initializeApp(
    { projectId: serverFirebaseProject(process.env) },
    prefix,
  );
  const db = getFirestore(app);
  const kind = (
    name: string,
    fields: object,
    action = "create",
    id?: string,
    api: APIRequestContext = request,
  ) =>
    api.post("/api/admin/academic", {
      headers,
      data: { kind: name, action, id, fields },
    });
  async function create(name: string, fields: object) {
    const response = await kind(name, fields);
    expect(response.status(), await response.text()).toBe(200);
    return (await response.json()).id as string;
  }
  try {
    for (const role of ["admin", "student", "teacher", "pending"]) {
      const uid = account(role);
      await getAuth(app).createUser({
        uid,
        email: email(role),
        password: secret,
      });
      await db.doc(`users/${uid}`).set({
        id: uid,
        name: uid,
        role: role === "pending" ? "student" : role,
        status: role === "pending" ? "pending" : "active",
      });
    }
    const department = {
      code: prefix.slice(0, 18),
      name: "ATT-13 Test Department",
    };
    expect((await kind("departments", department)).status()).toBe(401);
    expect(
      (
        await request.post("/api/admin/login", {
          headers,
          data: { email: email("student"), password: secret },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.post("/api/admin/login", {
          headers,
          data: { email: email("admin"), password: secret },
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await request.post("/api/admin/academic", {
          headers: { Origin: "http://wrong.example.test" },
          data: { kind: "departments", action: "create", fields: department },
        })
      ).status(),
    ).toBe(403);
    const departmentId = await create("departments", department);
    expect(
      await (
        await kind("departments", {
          ...department,
          code: department.code.toUpperCase(),
        })
      ).json(),
    ).toMatchObject({ error: "duplicate_record" });

    await Promise.all(
      ["students", "teachers"].map((collection, index) => {
        const userId = account(index === 0 ? "student" : "teacher");
        return db
          .doc(`${collection}/${userId}`)
          .set({ userId, departmentId, year: "4", semester: "1" });
      }),
    );
    const course = {
      name: "ATT-13 Course",
      code: prefix.slice(0, 21),
      departmentId,
      credits: "3",
      year: "4",
      semester: "1",
      sectionRequired: "yes",
    };
    expect(
      await (
        await kind("courses", { ...course, departmentId: "missing" })
      ).json(),
    ).toMatchObject({ error: "invalid_relationship" });
    const courseId = await create("courses", course);
    const secondCourseId = await create("courses", {
      ...course,
      code: course.code + "2",
    });
    const yearId = await create("academic-years", {
      code: "Y" + department.code,
      name: "Academic year",
      startsOn: daysAway(-7),
      endsOn: daysAway(90),
    });
    const semesterId = await create("semesters", {
      code: "S" + department.code,
      name: "Semester one",
    });
    const otherSemesterId = await create("semesters", {
      code: "S2" + department.code,
      name: "Semester two",
    });
    const period = {
      name: "Teaching period",
      yearId,
      semesterId,
      startsOn: daysAway(-1),
      endsOn: daysAway(10),
    };
    expect(
      await (
        await kind("academic-periods", {
          ...period,
          endsOn: today,
          startsOn: today,
        })
      ).json(),
    ).toMatchObject({ error: "invalid_date_range" });
    expect(
      await (
        await kind("academic-periods", { ...period, endsOn: daysAway(100) })
      ).json(),
    ).toMatchObject({ error: "period_outside_year" });
    const academicPeriodId = await create("academic-periods", period);
    const otherPeriodId = await create("academic-periods", {
      ...period,
      semesterId: otherSemesterId,
    });
    const activePeriodSlot = db.doc("academic_control/active_period");
    const previousActivePeriod = await activePeriodSlot.get();
    let activeId: string;
    try {
      if (previousActivePeriod.exists) {
        await activePeriodSlot.delete();
      }
      const attempts = await Promise.all(
        [academicPeriodId, otherPeriodId].map((id) =>
          kind("academic-periods", {}, "activate", id),
        ),
      );
      expect(attempts.map((response) => response.status()).sort()).toEqual([
        200, 409,
      ]);
      activeId = attempts[0]?.ok() ? academicPeriodId : otherPeriodId;

    const section = {
      code: "A",
      name: "Section A",
      courseId,
      academicPeriodId: activeId,
    };
    const sectionId = await create("sections", section);
    const otherSectionId = await create("sections", {
      ...section,
      courseId: secondCourseId,
    });
    expect((await kind("sections", section)).status()).toBe(409);
    const scope = { courseId, academicPeriodId: activeId, sectionId, note: "" };
    const enrollment = { ...scope, studentUid: account("student") };
    expect(
      await (
        await kind("enrollment", { ...enrollment, sectionId: otherSectionId })
      ).json(),
    ).toMatchObject({ error: "section_mismatch" });
    expect(
      await (
        await kind("enrollment", {
          ...enrollment,
          studentUid: account("missing"),
        })
      ).json(),
    ).toMatchObject({ error: "account_unavailable" });
    expect(
      await (
        await kind("enrollment", {
          ...enrollment,
          studentUid: account("pending"),
        })
      ).json(),
    ).toMatchObject({ error: "account_ineligible" });
    expect(
      await (await kind("enrollment", { ...enrollment, sectionId: "" })).json(),
    ).toMatchObject({ error: "section_required" });
    const enrolled = await Promise.all([
      kind("enrollment", enrollment),
      kind("enrollment", enrollment),
    ]);
    expect(enrolled.map((response) => response.status()).sort()).toEqual([
      200, 409,
    ]);
    const enrollmentId = (
      await enrolled.find((response) => response.ok())!.json()
    ).id;
    const assignment = { ...scope, teacherUid: account("teacher") };
    const assignmentId = await create("teaching-assignments", assignment);
    expect((await kind("teaching-assignments", assignment)).status()).toBe(409);
    expect(
      (
        await kind("teaching-assignments", {
          ...assignment,
          teacherUid: account("student"),
        })
      ).status(),
    ).toBe(422);
    expect(
      (
        await kind(
          "enrollment",
          { note: "Status reviewed" },
          "edit",
          enrollmentId,
        )
      ).status(),
    ).toBe(200);
    expect(
      (
        await kind(
          "teaching-assignments",
          { note: "Reviewed" },
          "edit",
          assignmentId,
        )
      ).status(),
    ).toBe(200);
    const rows = await request.get(
      `/api/admin/academic?kind=sections&field=courseId&value=${courseId}&status=active`,
    );
    expect((await rows.json()).rows).toEqual([
      expect.objectContaining({ id: sectionId }),
    ]);

    // Browser exercises the real route, design-system form, details, search and archive confirmation.
    await page.goto("/login");
    await page.getByLabel("Email address").fill(email("admin"));
    await page.locator("input[name=password]").fill(secret);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Administration overview" }),
    ).toBeVisible();
    await page.goto("/departments");
    await page.getByRole("button", { name: "Create department" }).click();
    await page.getByLabel("Code").fill("WEB" + department.code);
    await page
      .getByRole("dialog")
      .getByRole("textbox", { name: "Name", exact: true })
      .fill("Browser Department");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Academic record updated.")).toBeVisible();
    await page
      .getByRole("searchbox", { name: "Search Departments" })
      .fill("Browser Department");
    const browserRow = page
      .getByRole("row")
      .filter({ hasText: "Browser Department" });
    await browserRow.getByRole("button", { name: "Details" }).click();
    await expect(
      page.getByRole("dialog").getByText("Browser Department").first(),
    ).toBeVisible();
    await page.getByRole("button", { name: "Close dialog" }).click();
    await browserRow.getByRole("button", { name: "Archive" }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Archive" })
      .click();
    await expect(browserRow.getByText("archived")).toBeVisible();

    const history = db.doc(`attendance_sessions/${prefix}`);
    const historicalData = {
      courseId,
      departmentId,
      academicPeriodId: activeId,
      sectionId,
    };
    await history.set(historicalData);
    expect(
      (await kind("enrollment", {}, "finish", enrollmentId)).status(),
    ).toBe(200);
    expect(
      (await kind("teaching-assignments", {}, "finish", assignmentId)).status(),
    ).toBe(200);
    expect((await kind("courses", {}, "finish", courseId)).status()).toBe(200);
    expect(
      (await kind("departments", {}, "finish", departmentId)).status(),
    ).toBe(200);
    expect((await kind("sections", {}, "finish", sectionId)).status()).toBe(
      200,
    );
    expect(
      (await kind("academic-periods", {}, "close", activeId)).status(),
    ).toBe(200);
    expect(
      (await kind("academic-periods", {}, "finish", activeId)).status(),
    ).toBe(200);
    expect((await history.get()).data()).toEqual(historicalData);
    expect(
      (await db.doc(`student_course_enrollments/${enrollmentId}`).get()).get(
        "status",
      ),
    ).toBe("withdrawn");
    expect(
      (await db.doc(`teacher_course_assignments/${assignmentId}`).get()).get(
        "status",
      ),
    ).toBe("ended");
    expect(
      (await kind("courses", { ...course, code: course.code + "3" })).status(),
    ).toBe(422);
    } finally {
      if (previousActivePeriod.exists) {
        await activePeriodSlot.set(previousActivePeriod.data()!);
      } else {
        await activePeriodSlot.delete();
      }
    }
  } finally {
    await deleteApp(app);
  }
});
