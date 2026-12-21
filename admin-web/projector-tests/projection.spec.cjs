const { createRequire } = require("node:module");
const { resolve } = require("node:path");
const { randomUUID } = require("node:crypto");
const { test, expect } = require("@playwright/test");

const functions = createRequire(
  resolve(__dirname, "../../functions/package.json"),
);
const { initializeApp, deleteApp } = functions("firebase-admin/app");
const { getAuth } = functions("firebase-admin/auth");
const { getFirestore } = functions("firebase-admin/firestore");

let app, db, bearer, teacherUid;
const courseId = "projector-browser-course";
const sectionId = "projector-browser-section";
const unsafeLabel = "<img src=x onerror=alert(1)>";

test.beforeAll(async () => {
  if (
    process.env.FIREBASE_PROJECT_ID !== "demo-attendify" ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099" ||
    process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080" ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS
  ) {
    throw new Error(
      "Use the isolated demo emulators for projector browser tests.",
    );
  }
  app = initializeApp({ projectId: "demo-attendify" }, "projector-browser");
  db = getFirestore(app);
  teacherUid = `projector-${randomUUID()}`;
  const email = `${teacherUid}@example.test`;
  const password = randomUUID();
  await getAuth(app).createUser({ uid: teacherUid, email, password });
  const login = await fetch(
    "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    },
  );
  expect(login.status).toBe(200);
  bearer = (await login.json()).idToken;
  await Promise.all([
    db
      .doc(`users/${teacherUid}`)
      .set({ id: teacherUid, role: "teacher", status: "active" }),
    db.doc(`courses/${courseId}`).set({ name: unsafeLabel, code: "CS 204" }),
    db.doc(`course_sections/${sectionId}`).set({ name: "Section B" }),
  ]);
});

test.afterAll(async () => {
  if (app) await deleteApp(app);
});

async function teacher(operation, body) {
  const response = await fetch(
    `http://127.0.0.1:5001/demo-attendify/us-central1/${operation}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${bearer}`,
      },
      body: JSON.stringify(body),
    },
  );
  expect(response.status).toBe(200);
  return response.json();
}

async function fixture(duration = 180_000) {
  const sessionId = randomUUID();
  const ref = db.doc(`attendance_sessions/${sessionId}`);
  const now = Date.now();
  await ref.set({
    sessionId,
    teacherUid,
    courseId,
    sectionId,
    academicPeriodId: "projector-browser-period",
    recordingVersion: 1,
    lifecycleVersion: 1,
    status: "active",
    startedAt: now - 30_000,
    expiresAt: now + duration,
  });
  const { pairingCode } = await teacher("createAttendanceProjection", {
    sessionId,
  });
  return { sessionId, pairingCode, ref };
}

async function connect(page, code) {
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText(
    "Waiting for authorization",
  );
  await page.getByLabel("One-time projector code").fill(code);
  await page.getByRole("button", { name: "Connect projector" }).click();
  await expect(page.getByRole("img")).toBeVisible();
}

async function checkRotation(page, previous) {
  await expect
    .poll(
      async () => (await page.locator("#manual").textContent())?.split(".")[2],
      { timeout: 12_000 },
    )
    .not.toBe(previous);
  await expect(page.getByRole("img")).toBeVisible();
}

test("authorized rendering, security headers, storage, responsive sizing, fullscreen, reload and replay", async ({
  page,
  context,
  request,
}) => {
  const { pairingCode } = await fixture();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const response = await page.goto("/?credential=synthetic-old");
  expect(response.headers()["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  expect(response.headers()["referrer-policy"]).toBe("no-referrer");
  expect(response.headers()["cache-control"]).toBe("no-store");
  await expect(page).toHaveURL("http://127.0.0.1:3210/");
  await connect(page, pairingCode);
  await expect(page.getByRole("heading")).toHaveText(`CS 204 · ${unsafeLabel}`);
  await expect(page.locator("h1 img")).toHaveCount(0);
  await expect(page.getByText("Section B")).toBeVisible();
  expect(await page.locator("#session-time").textContent()).toMatch(
    /^[12]:[0-5][0-9]$/,
  );
  expect(await page.locator("#credential-time").textContent()).toMatch(
    /^0:[0-4][0-9]$/,
  );
  const qr = page.getByRole("img");
  const pixels = await qr.evaluate((canvas) => {
    const ctx = canvas.getContext("2d");
    return [
      ctx.getImageData(0, 0, 1, 1).data[0],
      ctx.getImageData(48, 48, 1, 1).data[0],
    ];
  });
  expect(pixels).toEqual([255, 0]);
  expect((await qr.boundingBox()).width).toBeGreaterThan(350);
  await page.getByRole("button", { name: "Full screen", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Exit full screen" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Exit full screen" }).click();
  await page.setViewportSize({ width: 390, height: 740 });
  expect((await qr.boundingBox()).width).toBeLessThan(390);
  await page.getByText("Show manual attendance code").click();
  await expect(page.locator("#manual")).toBeVisible();
  expect(
    await page.evaluate(() => ({
      persistent: localStorage.length + sessionStorage.length,
      scriptCookie: document.cookie.includes("attendify_projection"),
      urlHasData: Boolean(location.search || location.hash),
    })),
  ).toEqual({ persistent: 0, scriptCookie: false, urlHasData: false });
  const cookie = (await context.cookies()).find(
    (item) => item.name === "attendify_projection",
  );
  expect(
    cookie &&
      cookie.httpOnly &&
      cookie.sameSite === "Strict" &&
      cookie.path === "/api/projection",
  ).toBe(true);
  await page.reload();
  await expect(qr).toBeVisible();
  expect(pageErrors).toEqual([]);

  const replay = await request.post("/api/projection/pair", {
    headers: { Origin: "http://127.0.0.1:3210" },
    data: { code: pairingCode },
  });
  expect(replay.status()).toBe(403);
  const crossOrigin = await request.post("/api/projection/current", {
    headers: { Origin: "http://example.test" },
  });
  expect(crossOrigin.status()).toBe(403);
});

test("polling follows manual and automatic rotation and clears on owner revocation", async ({
  page,
}) => {
  const { pairingCode, sessionId } = await fixture();
  await connect(page, pairingCode);
  const current = async () =>
    db.doc(`attendance_credentials/${sessionId}`).get();
  const generation = (await current()).get("generation");
  await teacher("attendanceDisplayCredential", {
    sessionId,
    expectedGeneration: generation,
  });
  await checkRotation(page, String(generation));
  const ended = Date.now() - 500;
  const next = (await current()).get("generation");
  await db
    .doc(`attendance_credentials/${sessionId}`)
    .update({ issuedAt: ended - 45_000, expiresAt: ended });
  await checkRotation(page, String(next));
  await teacher("revokeAttendanceProjection", { sessionId });
  await expect(page.getByRole("status")).toHaveText("Authorization revoked", {
    timeout: 10_000,
  });
  await expect(page.getByRole("img")).toBeHidden();
  await expect(page.locator("#manual")).toHaveText("");
});

test("network loss, backgrounding, reconnection and session closure remove stale credentials", async ({
  page,
  context,
}) => {
  const { pairingCode, ref } = await fixture();
  await connect(page, pairingCode);
  await context.setOffline(true);
  await expect(page.getByRole("status")).toHaveText("Connection lost", {
    timeout: 10_000,
  });
  await expect(page.getByRole("img")).toBeHidden();
  await expect(page.locator("#manual")).toHaveText("");
  await context.setOffline(false);
  await expect(page.getByRole("img")).toBeVisible({ timeout: 10_000 });

  // Simulate the browser visibility lifecycle without depending on window-manager focus.
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByRole("img")).toBeHidden();
  await ref.update({ status: "closed" });
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: false,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByRole("status")).toHaveText("Session closed");
  await expect(page.getByRole("img")).toBeHidden();
});

test("refresh failure and disconnected wall-clock changes cannot extend display or session", async ({
  page,
  context,
}) => {
  const { pairingCode } = await fixture(22_000);
  await page.clock.install();
  await connect(page, pairingCode);
  await page.route("**/api/projection/current", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"error":"service_unavailable"}',
    }),
  );
  await page.clock.runFor(6_000);
  await expect(page.getByRole("status")).toHaveText(
    "Attendance service unavailable",
  );
  await expect(page.getByRole("img")).toBeHidden();
  await context.setOffline(true);
  await page.clock.setSystemTime(new Date("2000-01-01T00:00:00Z"));
  await page.clock.runFor(23_000);
  await expect(page.getByRole("status")).toHaveText("Session expired");
  await expect(page.locator("#manual")).toHaveText("");
});

test("expired projector authorization requires a fresh pairing", async ({
  page,
}) => {
  const { pairingCode, sessionId } = await fixture();
  await connect(page, pairingCode);
  await db
    .doc(`attendance_projections/${sessionId}`)
    .update({ expiresAt: Date.now() - 1 });
  await expect(page.getByRole("status")).toHaveText("Authorization expired", {
    timeout: 10_000,
  });
  await expect(page.getByRole("img")).toBeHidden();
  await expect(page.getByLabel("One-time projector code")).toBeVisible();
});
