import { createHash, randomUUID } from "node:crypto";
import {
  expect,
  test,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { deleteApp, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { serverFirebaseProject } from "../src/lib/firebase/environment";

const integration = process.env.ATTENDIFY_DATA_MODE === "emulator";
const origin = "http://127.0.0.1:3109";
const prefix = `att10-${randomUUID()}`;
const password = randomUUID();
const email = (role: string) => `${prefix}-${role}@example.test`;
const uid = (role: string) => `${prefix}-${role}`;
const post = (
  request: APIRequestContext,
  endpoint: string,
  data: object = {},
) =>
  request.post(`/api/admin/${endpoint}`, { data, headers: { Origin: origin } });
const login = (request: APIRequestContext, actor: string, secret = password) =>
  post(request, "login", { email: email(actor), password: secret });

async function loginPage(page: Page, actor = "admin") {
  await page.goto("/login");
  await page.getByRole("textbox", { name: "Email address" }).fill(email(actor));
  await page.locator("input[name=password]").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Administration overview" }),
  ).toBeVisible();
}

test.describe("Firebase administrator integration", () => {
  test.skip(
    !integration,
    "Requires explicit isolated Firebase emulator configuration",
  );
  test.describe.configure({ mode: "serial" });
  let app: App;
  let db: ReturnType<typeof getFirestore>;
  const accountFixtures = [
    ["admin", "admin", "active"],
    ["replace", "admin", "active"],
    ["password", "admin", "active"],
    ["recover", "admin", "active"],
    ["disabled", "admin", "active"],
    ["pending-admin", "admin", "pending"],
    ["inactive-admin", "admin", "inactive"],
    ["unknown", "owner", "active"],
    ["missing", undefined, undefined],
    ["student", "student", "active"],
    ["pending-student", "student", "pending"],
    ["inactive-student", "student", "inactive"],
    ["historical-student", "student", "inactive"],
    ["teacher", "teacher", "active"],
    ["inactive-teacher", "teacher", "inactive"],
  ] as const;
  const stamp = Date.now() - 15_000;

  test.beforeAll(async () => {
    app = initializeApp(
      { projectId: serverFirebaseProject(process.env) },
      prefix,
    );
    db = getFirestore(app);
    await Promise.all(
      accountFixtures.map(async ([actor, role, status]) => {
        await getAuth(app).createUser({
          uid: uid(actor),
          email: email(actor),
          password,
          disabled: actor === "disabled",
        });
        if (role)
          await db.doc(`users/${uid(actor)}`).set({
            id: uid(actor),
            name: `Synthetic ${actor}`,
            email: email(actor),
            role,
            status,
          });
      }),
    );
    const batch = db.batch();
    batch.set(db.doc(`departments/${prefix}`), {
      id: prefix,
      name: "Synthetic Department",
    });
    batch.set(db.doc(`courses/${prefix}`), {
      id: prefix,
      name: "Synthetic Course",
      departmentId: prefix,
    });
    batch.set(db.doc(`academic_periods/${prefix}`), {
      id: prefix,
      name: "Synthetic Period",
      status: "active",
      academicVersion: 1,
      startsAt: stamp - 100_000,
      endsAt: stamp + 100_000,
    });
    batch.set(db.doc(`attendance_sessions/${prefix}`), {
      sessionId: prefix,
      scheduleId: "synthetic-schedule",
      courseId: prefix,
      departmentId: prefix,
      academicPeriodId: prefix,
      date: stamp,
      startedAt: stamp - 1_000,
      closedAt: stamp + 1_000,
      expiresAt: stamp + 30_000,
      lifecycleVersion: 1,
      status: "closed",
      teacherUid: uid("teacher"),
      sectionId: null,
    });
    batch.set(db.doc(`attendance_sessions/${prefix}-legacy`), {
      sessionId: `${prefix}-legacy`,
      scheduleId: "synthetic-legacy",
      date: stamp,
    });
    for (const [index, status] of [
      "Present",
      "Present",
      "Absent",
      "Permission",
    ].entries()) {
      const studentUid = uid(
        [
          "student",
          "pending-student",
          "inactive-student",
          "historical-student",
        ][index]!,
      );
      const id = createHash("sha256")
        .update(JSON.stringify([studentUid, prefix, prefix]))
        .digest("hex");
      batch.set(db.doc(`student_course_enrollments/${id}`), {
        id,
        studentUid,
        departmentId: prefix,
        courseId: prefix,
        academicPeriodId: prefix,
        sectionId: null,
        academicVersion: 1,
        status: "active",
        createdAt: Timestamp.fromMillis(stamp - 5_000),
      });
      batch.set(db.doc(`attendance_records/${prefix}-${index}`), {
        studentUid,
        studentId: studentUid,
        timestamp: stamp,
        sessionId: prefix,
        status,
      });
    }
    batch.set(db.doc(`attendance_records/${prefix}-legacy`), {
      timestamp: stamp,
      sessionId: `${prefix}-legacy`,
      status: "Absent",
    });
    await batch.commit();
  });

  test.afterAll(async () => {
    if (app) await deleteApp(app);
  });

  test("only active administrators can obtain a non-script-readable session", async ({
    request,
  }) => {
    for (const actor of [
      "student",
      "pending-student",
      "inactive-student",
      "teacher",
      "inactive-teacher",
      "pending-admin",
      "inactive-admin",
      "unknown",
      "missing",
    ]) {
      const response = await login(request, actor);
      expect(response.status(), actor).toBe(403);
      expect((await response.json()).error, actor).toBe(
        "administrator_required",
      );
      expect(response.headers()["set-cookie"]).toBeUndefined();
    }
    const wrong = await login(request, "admin", randomUUID());
    const missing = await login(request, "absent", randomUUID());
    const disabled = await login(request, "disabled");
    expect(wrong.status()).toBe(401);
    expect(await wrong.json()).toEqual(await missing.json());
    expect(await wrong.json()).toEqual(await disabled.json());
    const valid = await login(request, "admin");
    expect(valid.status()).toBe(200);
    expect(valid.headers()["set-cookie"]).toMatch(/HttpOnly/i);
    expect(valid.headers()["set-cookie"]).toMatch(/SameSite=Strict/i);
    expect(valid.headers()["set-cookie"]).toMatch(/Max-Age=28800/i);
    expect(await valid.json()).toEqual({ ok: true });
  });

  test("protected APIs reject unauthenticated, forged and cross-origin requests", async ({
    request,
  }) => {
    expect((await request.get("/api/admin/dashboard")).status()).toBe(401);
    expect(
      (await post(request, "settings", { name: "Unauthorized" })).status(),
    ).toBe(401);
    expect(
      (
        await post(request, "login", {
          email: email("admin"),
          password,
          role: "admin",
        })
      ).status(),
    ).toBe(400);
    expect(
      (
        await request.post("/api/admin/login", {
          data: { email: email("admin"), password },
          headers: { Origin: "https://example.test" },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.get("/api/admin/dashboard", {
          headers: { Cookie: `attendify_admin=${"a".repeat(43)}` },
        })
      ).status(),
    ).toBe(401);
    const tokenRequest = await fetch(
      "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-web-api",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email("admin"),
          password,
          returnSecureToken: true,
        }),
      },
    );
    const firebase = (await tokenRequest.json()) as { idToken: string };
    expect(tokenRequest.ok).toBe(true);
    const direct = await fetch(
      "http://127.0.0.1:8080/v1/projects/demo-attendify/databases/(default)/documents/institution_settings/default",
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${firebase.idToken}`,
        },
        body: JSON.stringify({
          fields: { name: { stringValue: "Unauthorized direct write" } },
        }),
      },
    );
    expect(direct.status).toBe(403);
  });

  test("dashboard matches synthetic data and scopes attendance to configured academic filters", async ({
    page,
    request,
  }) => {
    await loginPage(page);
    expect(
      await page.evaluate(() => ({
        cookie: document.cookie,
        local: localStorage.length,
        session: sessionStorage.length,
      })),
    ).toEqual({ cookie: "", local: 0, session: 0 });
    const accountStates = ["active", "pending", "inactive"];
    const students = db.collection("users").where("role", "==", "student");
    const teachers = db.collection("users").where("role", "==", "teacher");
    const expectedMetrics = await Promise.all([
      students.where("status", "in", accountStates).count().get(),
      students.where("status", "==", "active").count().get(),
      students.where("status", "==", "pending").count().get(),
      teachers.where("status", "in", accountStates).count().get(),
      teachers.where("status", "==", "active").count().get(),
      db.collection("departments").count().get(),
      db.collection("courses").count().get(),
    ]);
    for (const [index, snapshot] of expectedMetrics.entries()) {
      await expect(page.getByTestId(`metric-${index}`)).toHaveText(
        snapshot.data().count.toLocaleString("en"),
      );
    }
    await expect(page.getByTestId("status-present")).toHaveText("2");
    await expect(page.getByTestId("status-absent")).toHaveText("1");
    await expect(page.getByTestId("status-permission")).toHaveText("1");
    await expect(page.getByTestId("attendance-rate")).toContainText("66.7%");
    await expect(
      page.getByRole("status").filter({ hasText: "historical eligibility" }),
    ).toBeVisible();
    await expect(
      page.getByText("Synthetic Course", { exact: true }).last(),
    ).toBeVisible();
    await page.getByLabel("Academic period").selectOption(prefix);
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByTestId("status-absent")).toHaveText("1");
    await page.getByText("View trend values").click();
    await expect(
      page.getByRole("table", {
        name: "Eligible attendance by session start in UTC",
      }),
    ).toBeVisible();
    expect(
      (
        await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
          .analyze()
      ).violations,
    ).toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "Students" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Students", exact: true }),
    ).toBeVisible();
    await login(request, "admin");
    const dashboard = await request.get(
      `/api/admin/dashboard?department=${prefix}&course=${prefix}&period=${prefix}&days=30`,
    );
    expect(dashboard.status()).toBe(200);
    expect((await dashboard.json()).distribution).toEqual({
      Present: 2,
      Absent: 1,
      Permission: 1,
    });
  });

  test("deactivation, demotion, Auth revocation and expiration reject an existing session", async ({
    request,
  }) => {
    for (const change of [{ status: "inactive" }, { role: "teacher" }]) {
      expect((await login(request, "replace")).status()).toBe(200);
      await db.doc(`users/${uid("replace")}`).update(change);
      expect((await request.get("/api/admin/settings")).status()).toBe(403);
      expect(
        (await post(request, "profile", { name: "Forbidden" })).status(),
      ).toBe(403);
      await db
        .doc(`users/${uid("replace")}`)
        .update({ role: "admin", status: "active" });
    }
    expect((await login(request, "replace")).status()).toBe(200);
    const { cookies } = await request.storageState();
    const token = cookies.find(
      (cookie) => cookie.name === "attendify_admin",
    )!.value;
    const ref = db.doc(
      `web_admin_sessions/${createHash("sha256").update(token).digest("hex")}`,
    );
    await ref.update({ expiresAt: Timestamp.fromMillis(Date.now() - 1) });
    expect((await request.get("/api/admin/dashboard")).status()).toBe(401);
    expect(
      (await request.get("/settings", { maxRedirects: 0 })).headers().location,
    ).toBe("/login?reason=expired");
    await login(request, "replace");
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await getAuth(app).revokeRefreshTokens(uid("replace"));
    expect((await request.get("/api/admin/dashboard")).status()).toBe(401);
  });

  test("logout revokes the copied cookie for only that session", async ({
    page,
    playwright,
  }) => {
    const second = await playwright.request.newContext({ baseURL: origin });
    try {
      await loginPage(page);
      const session = (await page.context().cookies()).find(
        (cookie) => cookie.name === "attendify_admin",
      )!;
      await login(second, "admin");
      const signOut = page.getByRole("menuitem", { name: "Sign out" });
      await expect(async () => {
        if (!(await signOut.isVisible())) {
          await page.getByRole("button", { name: "Account menu" }).click();
        }
        await expect(signOut).toBeVisible({ timeout: 500 });
      }).toPass({ timeout: 10_000 });
      await signOut.click();
      await expect(page).toHaveURL(/\/login$/);
      const replay = await playwright.request.newContext({
        baseURL: origin,
        extraHTTPHeaders: { Cookie: `attendify_admin=${session.value}` },
      });
      try {
        expect((await replay.get("/api/admin/dashboard")).status()).toBe(401);
      } finally {
        await replay.dispose();
      }
      expect((await second.get("/api/admin/dashboard")).status()).toBe(200);
    } finally {
      await second.dispose();
    }
  });

  test("profile and institution settings are persisted through validated administrator actions", async ({
    page,
    request,
  }) => {
    await loginPage(page);
    await page.goto("/settings");
    await expect(
      page.getByText("Administrator", { exact: true }).last(),
    ).toBeVisible();
    await page
      .getByLabel("Display name")
      .fill("Revised Synthetic Administrator");
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText("Profile saved.")).toBeVisible();
    expect((await db.doc(`users/${uid("admin")}`).get()).get("name")).toBe(
      "Revised Synthetic Administrator",
    );
    await page.getByLabel("Institution name").fill("Synthetic University");
    await page.getByLabel("Contact email").fill("office@example.test");
    await page.getByLabel("Time zone").fill("Africa/Addis_Ababa");
    await page
      .getByRole("button", { name: "Save institution settings" })
      .click();
    await expect(page.getByText("Institution settings saved.")).toBeVisible();
    const persisted = await db.doc("institution_settings/default").get();
    expect(persisted.data()).toMatchObject({
      name: "Synthetic University",
      timezone: "Africa/Addis_Ababa",
      updatedByUid: uid("admin"),
    });
    expect(persisted.get("updatedAt")).toBeInstanceOf(Timestamp);
    await login(request, "admin");
    for (const field of ["role", "status", "uid", "permissions"]) {
      expect(
        (
          await post(request, "profile", {
            name: "Forbidden",
            [field]: "forged",
          })
        ).status(),
      ).toBe(400);
    }
    expect(
      (
        await post(request, "settings", {
          name: "Invalid",
          contactEmail: "office@example.test",
          timezone: "Mars/Olympus",
        })
      ).status(),
    ).toBe(400);
    expect((await request.get("/api/admin/settings")).status()).toBe(200);
  });

  test("password changes require current credentials and revoke prior web sessions", async ({
    request,
    playwright,
  }) => {
    const other = await playwright.request.newContext({ baseURL: origin });
    try {
      await login(request, "password");
      await login(other, "password");
      const newPassword = randomUUID();
      const wrong = await post(request, "password", {
        currentPassword: randomUUID(),
        newPassword,
      });
      expect(wrong.status()).toBe(401);
      expect((await other.get("/api/admin/settings")).status()).toBe(200);
      expect(
        (
          await post(request, "password", {
            currentPassword: password,
            newPassword,
          })
        ).status(),
      ).toBe(200);
      expect((await request.get("/api/admin/settings")).status()).toBe(401);
      expect((await other.get("/api/admin/settings")).status()).toBe(401);
      expect((await login(request, "password")).status()).toBe(401);
      expect((await login(request, "password", newPassword)).status()).toBe(
        200,
      );
    } finally {
      await other.dispose();
    }
  });

  test("recovery uses Firebase reset mail without confirming account existence", async ({
    request,
  }) => {
    const known = await post(request, "recover", { email: email("recover") });
    const unknown = await post(request, "recover", { email: email("absent") });
    expect(known.status()).toBe(200);
    expect(unknown.status()).toBe(200);
    expect(await known.json()).toEqual(await unknown.json());
    const pending = await fetch(
      "http://127.0.0.1:9099/emulator/v1/projects/demo-attendify/oobCodes",
    );
    const codes = (await pending.json()) as {
      oobCodes: { email: string; oobCode: string }[];
    };
    const reset = codes.oobCodes.find(
      (item) => item.email === email("recover"),
    );
    expect(reset).toBeDefined();
    const renewed = randomUUID();
    const redeemed = await fetch(
      "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=demo-web-api",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ oobCode: reset!.oobCode, newPassword: renewed }),
      },
    );
    expect(redeemed.ok).toBe(true);
    expect((await login(request, "recover", renewed)).status()).toBe(200);
  });
});
