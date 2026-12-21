import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { serverFirebaseProject } from "../src/lib/firebase/environment";

test("student management preserves identity, arbitrates review and validates profiles", async ({
  page,
  request,
}) => {
  test.skip(
    process.env.ATTENDIFY_DATA_MODE !== "emulator",
    "Requires isolated emulators",
  );
  test.setTimeout(180_000);
  const prefix = `att11-${randomUUID()}`;
  const app = initializeApp(
    { projectId: serverFirebaseProject(process.env) },
    prefix,
  );
  const db = getFirestore(app);
  const auth = getAuth(app);
  const password = randomUUID();
  const headers = { Origin: "http://127.0.0.1:3109" };
  const admin = `${prefix}-admin`;
  const uid = `${prefix}-student`;
  const departmentId = `${prefix}-dept`;
  const studentId = `ATT11-${randomUUID().slice(0, 8)}`;
  const fields = {
    name: "ATT11 Student",
    studentId,
    departmentId,
    year: "1",
    semester: "1",
    revision: 0,
  };
  const mutate = (operation: string, values?: object, target = uid) =>
    request.post("/api/admin/student", {
      headers,
      data: {
        operation,
        studentUid: target,
        ...(values ? { fields: values } : {}),
      },
    });
  try {
    expect((await mutate("approve")).status()).toBe(401);
    await db
      .doc(`departments/${departmentId}`)
      .set({
        id: departmentId,
        name: "Student Test Department",
        status: "active",
      });
    for (const [key, role, status] of [
      [admin, "admin", "active"],
      [uid, "student", "pending"],
    ]) {
      await auth.createUser({
        uid: key,
        email: `${key}@example.test`,
        password,
      });
      await db
        .doc(`users/${key}`)
        .set({
          id: key,
          name: "ATT11 Student",
          email: `${key}@example.test`,
          role,
          status,
          createdAt: Timestamp.now(),
        });
    }
    await db
      .doc(`students/${uid}`)
      .set({ userId: uid, studentId, departmentId, year: "1", semester: "1" });
    expect(
      (
        await request.post("/api/admin/login", {
          headers,
          data: { email: `${uid}@example.test`, password },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await request.post("/api/admin/login", {
          headers,
          data: { email: `${admin}@example.test`, password },
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await request.post("/api/admin/student", {
          headers: { Origin: "https://wrong.example.test" },
          data: { operation: "approve", studentUid: uid },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await mutate("profile", { ...fields, email: "other@example.test" })
      ).status(),
    ).toBe(400);
    expect(
      (
        await mutate("profile", { ...fields, departmentId: "missing" })
      ).status(),
    ).toBe(409);
    let response = await mutate("profile", {
      ...fields,
      name: "ATT11 Corrected",
    });
    expect(response.status(), await response.text()).toBe(200);
    expect((await mutate("profile", fields)).status()).toBe(409);
    const correction = {
      ...fields,
      revision: 1,
      name: "ATT11 Corrected",
      studentId: `${studentId}X`,
    };
    expect((await mutate("profile", correction)).status()).toBe(200);
    expect(
      (
        await db
          .doc(
            `registration_ids/${Buffer.from(studentId).toString("base64url")}`,
          )
          .get()
      ).get("uid"),
    ).toBe(uid);
    expect((await auth.getUser(uid)).email).toBe(`${uid}@example.test`);
    response = await request.get(
      `/api/admin/students?field=studentId&search=${correction.studentId}`,
    );
    expect(response.status(), await response.text()).toBe(200);
    expect((await response.json()).rows).toMatchObject([
      { uid, name: "ATT11 Corrected" },
    ]);
    expect(
      (await request.get("/api/admin/students?after=invalid%2Fpath")).status(),
    ).toBe(400);
    expect((await request.get("/api/admin/students?year=0")).status()).toBe(
      400,
    );
    await db
      .doc(
        `registration_ids/${Buffer.from("ATT11-RESERVED").toString("base64url")}`,
      )
      .set({ uid: "another-student" });
    expect(
      (
        await mutate("profile", {
          ...correction,
          revision: 2,
          studentId: "ATT11-RESERVED",
        })
      ).status(),
    ).toBe(409);
    const course = `${prefix}-course`;
    const enrollment = `${prefix}-enrollment`;
    await db
      .doc(`courses/${course}`)
      .set({ id: course, departmentId, year: "1", semester: "1" });
    await db
      .doc(`student_course_enrollments/${enrollment}`)
      .set({
        id: enrollment,
        studentUid: uid,
        courseId: course,
        status: "active",
      });
    expect(
      (
        await mutate("profile", { ...correction, revision: 2, year: "2" })
      ).status(),
    ).toBe(409);
    await db
      .doc(`student_course_enrollments/${enrollment}`)
      .update({ status: "withdrawn" });
    expect(
      (
        await mutate("profile", { ...correction, revision: 2, year: "2" })
      ).status(),
    ).toBe(200);
    expect(
      (await db.doc(`student_course_enrollments/${enrollment}`).get()).get(
        "courseId",
      ),
    ).toBe(course);
    // Review decisions serialize on the same account document.
    const results = await Promise.all([mutate("approve"), mutate("reject")]);
    expect(results.map((result) => result.status()).sort()).toEqual([200, 409]);
    const action = (await db.doc(`users/${uid}`).get()).get(
      "lastStudentAction",
    );
    expect((await mutate(action)).status()).toBe(200);
    if (action === "reject") {
      expect((await mutate("activate")).status()).toBe(409);
    } else {
      await db
        .doc(`attendance_records/${prefix}`)
        .set({ studentUid: uid, marker: "retained" });
      expect((await mutate("deactivate")).status()).toBe(200);
      expect((await mutate("deactivate")).status()).toBe(200);
      expect((await mutate("activate")).status()).toBe(200);
      expect(
        (await db.doc(`attendance_records/${prefix}`).get()).get("marker"),
      ).toBe("retained");
    }
    // Bounded pagination covers equal-name students using UID as the stable tie breaker.
    for (let index = 0; index < 27; index++) {
      const key = `${prefix}-page-${String(index).padStart(2, "0")}`;
      await db
        .doc(`users/${key}`)
        .set({
          id: key,
          role: "student",
          status: "pending",
          name: prefix,
          email: `${key}@example.test`,
        });
      await db
        .doc(`students/${key}`)
        .set({
          userId: key,
          studentId: key,
          departmentId,
          year: "1",
          semester: "1",
        });
    }
    const query = `field=name&search=${prefix}&status=pending`;
    const first = await (
      await request.get(`/api/admin/students?${query}`)
    ).json();
    const second = await (
      await request.get(`/api/admin/students?${query}&after=${first.next}`)
    ).json();
    expect(first.rows).toHaveLength(25);
    expect(second.rows).toHaveLength(2);
    expect(
      new Set([...first.rows, ...second.rows].map((row) => row.uid)).size,
    ).toBe(27);
    expect(second.next).toBeNull();
    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto(`/students/${uid}`);
    await expect(
      page.getByRole("heading", { name: "ATT11 Corrected", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Attendance summary" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Save profile" }),
    ).toBeVisible();
    await page.goto(`/students?${query}`);
    await expect(
      page.getByRole("link", { name: "Next results" }),
    ).toBeVisible();
    await db.doc(`users/${admin}`).update({ status: "inactive" });
    expect(
      (await mutate("profile", { ...correction, revision: 2 })).status(),
    ).toBe(403);
  } finally {
    await deleteApp(app);
  }
});
