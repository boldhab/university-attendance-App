import { dayStart, localDate } from "../src/lib/admin/report-time";
import { createHash, randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";
import { serverFirebaseProject } from "../src/lib/firebase/environment";
test("scheduling serializes conflicts; reports share policy; corrections retain audited identity", async ({
  request,
  page,
}) => {
  test.skip(
    process.env.ATTENDIFY_DATA_MODE !== "emulator",
    "Requires demo emulators",
  );
  test.setTimeout(240_000);
  const prefix = `att14-${randomUUID()}`;
  const app = initializeApp(
    { projectId: serverFirebaseProject(process.env) },
    prefix,
  );
  const db = getFirestore(app);
  const auth = getAuth(app);
  const password = randomUUID();
  const admin = `${prefix}-admin`;
  const teacher = `${prefix}-teacher`;
  const other = `${prefix}-other`;
  const student = `${prefix}-student`;
  const dept = `${prefix}-dept`;
  const course = `${prefix}-course`;
  const course2 = `${prefix}-course2`;
  const period = `${prefix}-period`;
  const semester = `${prefix}-semester`;
  const now = Date.now();
  const headers = { Origin: "http://127.0.0.1:3109" };
  const hash = (value: unknown) =>
    createHash("sha256").update(JSON.stringify(value)).digest("hex");
  const schedule = (
    fields: object,
    operation = "create",
    key?: string,
    revision?: number,
  ) =>
    request.post("/api/admin/schedule", {
      headers,
      data: { operation, fields, ...(key ? { id: key, revision } : {}) },
    });
  const fields = {
    teacherUid: teacher,
    courseId: course,
    academicPeriodId: period,
    sectionId: null,
    dayOfWeek: "Monday",
    startTime: "10:00",
    endTime: "11:00",
  };
  try {
    expect((await schedule(fields)).status()).toBe(401);
    expect(
      (
        await request.post("/api/admin/correction", { headers, data: {} })
      ).status(),
    ).toBe(401);
    expect(
      (
        await request.get("/api/admin/reports?from=2026-01-01&to=2026-01-02")
      ).status(),
    ).toBe(401);
    for (const [uid, role] of [
      [admin, "admin"],
      [teacher, "teacher"],
      [other, "teacher"],
      [student, "student"],
    ]) {
      await auth.createUser({ uid, email: `${uid}@example.test`, password });
      await db.doc(`users/${uid}`).set({
        id: uid,
        name: uid,
        email: `${uid}@example.test`,
        role,
        status: "active",
      });
      if (role === "teacher")
        await db.doc(`teachers/${uid}`).set({
          userId: uid,
          teacherId: uid,
          departmentId: dept,
          specialization: "",
        });
    }
    await db
      .doc(`departments/${dept}`)
      .set({ id: dept, name: "Scheduling Test", status: "active" });
    for (const key of [course, course2])
      await db.doc(`courses/${key}`).set({
        id: key,
        name: key,
        departmentId: dept,
        year: "1",
        semester: "1",
        status: "active",
        academicVersion: 1,
        sectionRequired: false,
      });
    await db
      .doc(`semesters/${semester}`)
      .set({ id: semester, name: "Test semester", status: "active" });
    await db.doc(`academic_periods/${period}`).set({
      id: period,
      name: "Test period",
      semesterId: semester,
      yearId: `${prefix}-year`,
      startsAt: now - 30 * 86400000,
      endsAt: now + 30 * 86400000,
      status: "active",
      academicVersion: 1,
    });
    for (const uid of [teacher, other])
      for (const courseId of [course, course2]) {
        const id = hash([uid, courseId, period, null]);
        await db.doc(`teacher_course_assignments/${id}`).set({
          id,
          teacherUid: uid,
          courseId,
          departmentId: dept,
          academicPeriodId: period,
          sectionId: null,
          status: "active",
          academicVersion: 1,
        });
      }
    expect(
      (
        await request.post("/api/admin/login", {
          headers,
          data: { email: `${admin}@example.test`, password },
        })
      ).status(),
    ).toBe(200);
    const assignmentKey = hash([teacher, course, period, null]);
    await db
      .doc(`teacher_course_assignments/${assignmentKey}`)
      .update({ academicVersion: 0 });
    expect((await schedule(fields)).status()).toBe(409);
    await db
      .doc(`teacher_course_assignments/${assignmentKey}`)
      .update({ academicVersion: 1 });
    let response = await schedule(fields);
    expect(response.status(), await response.text()).toBe(200);
    const key = (await response.json()).id;
    expect(
      (
        await schedule({ ...fields, startTime: "12:00", endTime: "11:00" })
      ).status(),
    ).toBe(400);
    expect(
      (await schedule({ ...fields, teacherUid: "missing" })).status(),
    ).toBe(409);
    expect((await schedule({ ...fields, sectionId: "missing" })).status()).toBe(
      409,
    );
    expect(
      (
        await schedule({
          ...fields,
          courseId: course2,
          startTime: "10:30",
          endTime: "11:30",
        })
      ).status(),
    ).toBe(409);
    expect(
      (
        await schedule({
          ...fields,
          teacherUid: other,
          courseId: course2,
          startTime: "10:30",
          endTime: "11:30",
        })
      ).status(),
    ).toBe(409);
    expect(
      (
        await schedule({ ...fields, startTime: "11:00", endTime: "12:00" })
      ).status(),
    ).toBe(200);
    const concurrent = await Promise.all([
      schedule({ ...fields, dayOfWeek: "Tuesday" }),
      schedule({
        ...fields,
        dayOfWeek: "Tuesday",
        startTime: "10:30",
        endTime: "11:30",
      }),
    ]);
    expect(concurrent.map((result) => result.status()).sort()).toEqual([
      200, 409,
    ]);
    const sessionId = `${prefix}-session`;
    const recordId = hash([sessionId, student]);
    const start = now - 7200000;
    await db.doc(`attendance_sessions/${sessionId}`).set({
      sessionId,
      scheduleId: key,
      teacherUid: teacher,
      courseId: course,
      departmentId: dept,
      academicPeriodId: period,
      sectionId: null,
      lifecycleVersion: 1,
      recordingVersion: 1,
      status: "expired",
      date: start,
      startedAt: start,
      expiresAt: start + 3600000,
      attendanceCount: 1,
      maxStudents: 10,
    });
    const enrollmentId = hash([student, course, period]);
    await db.doc(`student_course_enrollments/${enrollmentId}`).set({
      id: enrollmentId,
      studentUid: student,
      courseId: course,
      departmentId: dept,
      academicPeriodId: period,
      sectionId: null,
      status: "active",
      academicVersion: 1,
      createdAt: Timestamp.fromMillis(start - 10000),
    });
    await db.doc(`attendance_records/${recordId}`).set({
      id: recordId,
      sessionId,
      studentUid: student,
      studentId: student,
      courseId: course,
      academicPeriodId: period,
      sectionId: null,
      recordingVersion: 1,
      status: "Present",
      timestamp: start + 1000,
    });
    expect(
      (
        await schedule(
          { ...fields, startTime: "09:00", endTime: "10:00" },
          "edit",
          key,
          0,
        )
      ).status(),
    ).toBe(200);
    expect((await schedule(fields, "edit", key, 0)).status()).toBe(409);
    expect(
      (await db.doc(`attendance_sessions/${sessionId}`).get()).get(
        "teacherUid",
      ),
    ).toBe(teacher);
    const lifecycle = (operation: string, revision: number) =>
      request.post("/api/admin/schedule", {
        headers,
        data: { operation, id: key, revision },
      });
    expect((await lifecycle("cancel", 1)).status()).toBe(200);
    const login = await request.post(
      "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-web-api",
      {
        data: {
          email: `${teacher}@example.test`,
          password,
          returnSecureToken: true,
        },
      },
    );
    const token = (await login.json()).idToken;
    const denied = await request.post(
      "http://127.0.0.1:5001/demo-attendify/us-central1/startAttendanceSession",
      {
        headers: { Authorization: `Bearer ${token}` },
        data: {
          scheduleId: key,
          requestId: randomUUID(),
          durationMinutes: 10,
          maxStudents: 10,
        },
      },
    );
    expect(denied.status()).toBe(409);
    expect((await denied.json()).error).toBe("schedule_inactive");
    expect((await lifecycle("archive", 2)).status()).toBe(200);
    expect((await schedule(fields, "edit", key, 3)).status()).toBe(409);
    const from = new Date(now - 86400000).toISOString().slice(0, 10);
    const to = new Date(now + 86400000).toISOString().slice(0, 10);
    const query = `from=${from}&to=${to}&courseId=${course}&periodId=${period}`;
    response = await request.get(`/api/admin/reports?${query}`);
    expect(response.status(), await response.text()).toBe(200);
    const initial = await response.json();
    expect(initial.totals.presentCount).toBe(1);
    expect(initial.totals.attendancePercentage).toBe(100);
    expect(initial.policy).toBe("attendance-v1-provisional");
    expect(
      initial.trends.reduce(
        (sum: number, row: { present: number }) => sum + row.present,
        0,
      ),
    ).toBe(1);
    const empty = await (
      await request.get(
        `/api/admin/reports?from=${from}&to=${to}&courseId=missing-course`,
      )
    ).json();
    expect(empty.sessions).toEqual([]);
    expect(empty.totals.attendancePercentage).toBeNull();
    expect(
      (await request.get(`/api/admin/reports?from=invalid&to=${to}`)).status(),
    ).toBe(400);
    for (const filter of [
      `studentUid=${student}`,
      `teacherUid=${teacher}`,
      `departmentId=${dept}`,
      `semesterId=${semester}`,
    ]) {
      const result = await (
        await request.get(`/api/admin/reports?${query}&${filter}`)
      ).json();
      expect(result.totals.presentCount).toBe(1);
    }
    expect(
      (
        await request.get(`/api/admin/reports?${query}&after=malformed`)
      ).status(),
    ).toBe(400);
    const correction = {
      requestId: randomUUID(),
      recordId,
      expectedStatus: "Present",
      status: "Permission",
      reason: "Verified approved leave",
    };
    expect(
      (
        await request.post("/api/admin/correction", {
          headers,
          data: { ...correction, reason: "" },
        })
      ).status(),
    ).toBe(400);
    const alternateCorrection = {
      ...correction,
      requestId: randomUUID(),
      status: "Absent",
    };
    const corrections = await Promise.all([
      request.post("/api/admin/correction", { headers, data: correction }),
      request.post("/api/admin/correction", {
        headers,
        data: alternateCorrection,
      }),
    ]);
    expect(corrections.map((result) => result.status()).sort()).toEqual([
      200, 409,
    ]);
    const winner = (await db.doc(`attendance_records/${recordId}`).get()).get(
      "status",
    );
    const audits = await db
      .collection("attendance_corrections")
      .where("recordId", "==", recordId)
      .get();
    expect(audits.size).toBe(1);
    expect(audits.docs[0]!.get("previousStatus")).toBe("Present");
    expect(audits.docs[0]!.get("actorUid")).toBe(admin);
    expect(audits.docs[0]!.get("correctedAt").toMillis()).toBeGreaterThan(0);
    expect(
      (await db.doc(`attendance_sessions/${sessionId}`).get()).get(
        "attendanceCount",
      ),
    ).toBe(0);
    expect(
      (
        await request.post("/api/admin/correction", {
          headers,
          data:
            corrections[0]!.status() === 200 ? correction : alternateCorrection,
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await db
          .collection("attendance_corrections")
          .where("recordId", "==", recordId)
          .get()
      ).size,
    ).toBe(1);
    const corrected = await (
      await request.get(`/api/admin/reports?${query}`)
    ).json();
    expect(corrected.totals.presentCount).toBe(0);
    expect(
      corrected.totals[
        winner === "Permission" ? "permissionCount" : "absentCount"
      ],
    ).toBe(1);
    expect(
      (await db.doc(`attendance_records/${recordId}`).get()).get("timestamp"),
    ).toBe(start + 1000);
    for (let index = 0; index < 27; index++) {
      const uid = `${prefix}-page-${index}`;
      await db.doc(`attendance_sessions/${uid}`).set({
        sessionId: uid,
        teacherUid: teacher,
        courseId: course2,
        departmentId: dept,
        academicPeriodId: period,
        sectionId: null,
        lifecycleVersion: 1,
        recordingVersion: 1,
        status: "expired",
        date: start,
        startedAt: start,
        expiresAt: start + 3600000,
        attendanceCount: 0,
        maxStudents: 10,
      });
    }
    const pageQuery = `from=${from}&to=${to}&courseId=${course2}`;
    const first = await (
      await request.get(`/api/admin/reports?${pageQuery}`)
    ).json();
    expect(first.sessions).toHaveLength(25);
    const second = await (
      await request.get(`/api/admin/reports?${pageQuery}&after=${first.next}`)
    ).json();
    expect(second.sessions).toHaveLength(2);
    expect(second.next).toBeNull();
    expect(
      new Set([...first.sessions, ...second.sessions].map((row) => row.id))
        .size,
    ).toBe(27);
    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto(`/reports?${query}`);
    await expect(
      page.getByRole("heading", { name: "Attendance reports", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("attendance-v1-provisional", { exact: false }),
    ).toBeVisible();
    await page.goto("/schedules");
    await expect(
      page.getByRole("heading", { name: "Class schedules", exact: true }),
    ).toBeVisible();
    await db.doc(`users/${admin}`).update({ status: "inactive" });
    expect((await schedule(fields)).status()).toBe(403);
    expect(
      (
        await request.post("/api/admin/correction", {
          headers,
          data: correction,
        })
      ).status(),
    ).toBe(403);
    expect((await request.get(`/api/admin/reports?${query}`)).status()).toBe(
      403,
    );
  } finally {
    await deleteApp(app);
  }
});

test("report day boundaries follow institution timezone and DST", () => {
  expect(dayStart("2026-12-12", "Africa/Addis_Ababa")).toBe(
    Date.parse("2026-12-11T21:00:00Z"),
  );
  expect(
    dayStart("2026-03-09", "America/New_York") -
      dayStart("2026-03-08", "America/New_York"),
  ).toBe(23 * 3600000);
  expect(
    localDate(Date.parse("2026-12-11T21:30:00Z"), "Africa/Addis_Ababa"),
  ).toBe("2026-12-12");
});
