import { createHash, randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { initializeApp, deleteApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { serverFirebaseProject } from "../src/lib/firebase/environment";

test("trusted teacher provisioning resumes partial state and preserves administrator identity", async ({
  request,
  page,
  playwright,
}) => {
  test.skip(
    process.env.ATTENDIFY_DATA_MODE !== "emulator",
    "Requires demo emulators",
  );
  test.setTimeout(240_000);
  const prefix = `att12-${randomUUID()}`;
  const app = initializeApp(
    { projectId: serverFirebaseProject(process.env) },
    prefix,
  );
  const auth = getAuth(app);
  const db = getFirestore(app);
  const administrator = `${prefix}-admin`;
  const password = randomUUID();
  const headers = { Origin: "http://127.0.0.1:3109" };
  const dept = `${prefix}-dept`;
  const teacher = {
    name: "ATT12 Teacher",
    teacherId: `STAFF-${randomUUID().slice(0, 8)}`,
    departmentId: dept,
    specialization: "Systems",
    email: `${prefix}@example.test`,
    requestId: randomUUID(),
  };
  const create = (data: object = teacher) =>
    request.post("/api/admin/provision-teacher", { headers, data });
  const change = (uid: string, operation: string, fields?: object) =>
    request.post("/api/admin/teacher", {
      headers,
      data: { teacherUid: uid, operation, ...(fields ? { fields } : {}) },
    });
  try {
    expect((await create()).status()).toBe(401);
    await auth.createUser({
      uid: administrator,
      email: `${administrator}@example.test`,
      password,
    });
    await db.doc(`users/${administrator}`).set({
      id: administrator,
      name: "Test Admin",
      role: "admin",
      status: "active",
      email: `${administrator}@example.test`,
    });
    await db
      .doc(`departments/${dept}`)
      .set({ id: dept, name: "Teacher Department", status: "active" });
    expect(
      (
        await request.post("/api/admin/login", {
          headers,
          data: { email: `${administrator}@example.test`, password },
        })
      ).status(),
    ).toBe(200);
    const session = (await request.storageState()).cookies;
    for (const role of ["student", "teacher", "inactive"]) {
      const outsider = await playwright.request.newContext({
        baseURL: "http://127.0.0.1:3109",
      });
      const key = `${prefix}-${role}`;
      await auth.createUser({
        uid: key,
        email: `${key}@example.test`,
        password,
      });
      await db
        .doc(`users/${key}`)
        .set({
          id: key,
          name: "Unauthorized",
          email: `${key}@example.test`,
          role: role === "inactive" ? "admin" : role,
          status: role === "inactive" ? "inactive" : "active",
        });
      expect(
        (
          await outsider.post("/api/admin/login", {
            headers,
            data: { email: `${key}@example.test`, password },
          })
        ).status(),
      ).toBe(403);
      expect(
        (
          await outsider.post("/api/admin/provision-teacher", {
            headers,
            data: teacher,
          })
        ).status(),
      ).toBe(401);
      expect(
        (
          await outsider.post("/api/admin/teacher", {
            headers,
            data: { operation: "activate", teacherUid: administrator },
          })
        ).status(),
      ).toBe(401);
      await outsider.dispose();
    }

    expect((await create({ ...teacher, role: "admin" })).status()).toBe(400);
    expect(
      (await create({ ...teacher, departmentId: "missing" })).status(),
    ).toBe(409);
    const results = await Promise.all([create(), create()]);
    for (const result of results)
      expect(result.status(), await result.text()).toBe(200);
    const uid = (await results[0].json()).uid;
    expect((await results[1].json()).uid).toBe(uid);
    expect((await auth.getUser(uid)).email).toBe(teacher.email);
    expect((await db.doc(`users/${uid}`).get()).get("status")).toBe("active");
    expect((await db.doc(`teachers/${uid}`).get()).get("userId")).toBe(uid);
    expect((await request.storageState()).cookies).toEqual(session);
    expect((await request.get("/api/admin/teachers")).status()).toBe(200);
    expect(
      (await create({ ...teacher, requestId: randomUUID() })).status(),
    ).toBe(409);
    expect(
      (await create({ ...teacher, name: "Changed request" })).status(),
    ).toBe(409);
    expect(
      (
        await create({
          ...teacher,
          requestId: randomUUID(),
          email: `other-${teacher.email}`,
        })
      ).status(),
    ).toBe(409);
    expect(
      (
        await change(uid, "profile", {
          name: "Corrected Teacher",
          teacherId: teacher.teacherId,
          departmentId: dept,
          specialization: "Networks",
          revision: 0,
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await change(uid, "profile", {
          name: "Stale",
          teacherId: teacher.teacherId,
          departmentId: dept,
          specialization: "",
          revision: 0,
        })
      ).status(),
    ).toBe(409);
    expect(
      (
        await change(uid, "profile", {
          name: "Forged",
          teacherId: teacher.teacherId,
          departmentId: dept,
          specialization: "",
          revision: 1,
          status: "active",
        })
      ).status(),
    ).toBe(400);
    const nextDepartment = `${prefix}-next-department`;
    await db.doc(`departments/${nextDepartment}`).set({id:nextDepartment,name:"Next Department",status:"active"});
    const assignmentRef=db.doc(`teacher_course_assignments/${prefix}`);
    await assignmentRef.set({id:prefix,teacherUid:uid,courseId:"retained-course",departmentId:dept,academicPeriodId:"retained-period",sectionId:null,status:"active"});
    const edit={name:"Corrected Teacher",teacherId:teacher.teacherId,departmentId:nextDepartment,specialization:"Networks",revision:1};
    expect((await change(uid,"profile",edit)).status()).toBe(409);
    await assignmentRef.update({status:"ended"});
    expect((await change(uid,"profile",edit)).status()).toBe(200);
    expect((await assignmentRef.get()).get("courseId")).toBe("retained-course");
    await db
      .doc(`attendance_sessions/${prefix}`)
      .set({ teacherUid: uid, marker: "history" });
    expect((await change(uid, "deactivate")).status()).toBe(200);
    expect((await create()).status()).toBe(200); // Completed retry cannot reactivate.
    expect((await db.doc(`users/${uid}`).get()).get("status")).toBe("inactive");
    expect((await change(uid, "activate")).status()).toBe(200);
    expect(
      (await db.doc(`attendance_sessions/${prefix}`).get()).get("teacherUid"),
    ).toBe(uid);
    expect((await change(uid, "invite")).status()).toBe(200);
    const oob = await request.get(
      "http://127.0.0.1:9099/emulator/v1/projects/demo-attendify/oobCodes",
    );
    const codes = (await oob.json()).oobCodes.filter(
      (entry: { email: string }) => entry.email === teacher.email,
    );
    expect(codes.length).toBeGreaterThan(0);
    const setup = await request.post(
      "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=demo-web-api",
      { data: { oobCode: codes.at(-1).oobCode, newPassword: password } },
    );
    expect(setup.status()).toBe(200);
    expect(
      (
        await request.post(
          "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=demo-web-api",
          {
            data: { oobCode: codes.at(-1).oobCode, newPassword: randomUUID() },
          },
        )
      ).status(),
    ).toBe(400);
    const login = await request.post(
      "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-web-api",
      { data: { email: teacher.email, password, returnSecureToken: true } },
    );
    expect(login.status()).toBe(200);
    const token = (await login.json()).idToken;
    expect(
      (
        await request.post(
          "http://127.0.0.1:5001/demo-attendify/us-central1/activeContext",
          { headers: { Authorization: `Bearer ${token}` }, data: {} },
        )
      ).status(),
    ).toBe(200);
    await change(uid, "deactivate");
    expect(
      (
        await request.post(
          "http://127.0.0.1:5001/demo-attendify/us-central1/activeContext",
          { headers: { Authorization: `Bearer ${token}` }, data: {} },
        )
      ).status(),
    ).toBe(403);
    await change(uid, "activate");
    // Simulate a crash immediately after Auth creation. Retry must adopt only the reserved UID.
    const partial = {
      ...teacher,
      teacherId: `PARTIAL-${randomUUID().slice(0, 8)}`,
      email: `partial-${teacher.email}`,
      requestId: randomUUID(),
    };
    const hash = (value: string) =>
      createHash("sha256").update(value).digest("hex");
    const key = hash(`${administrator}:${partial.requestId}`);
    const partialUid = `teacher-${key.slice(0, 48)}`;
    const canonical = {
      name: partial.name,
      teacherId: partial.teacherId,
      departmentId: partial.departmentId,
      specialization: partial.specialization,
      email: partial.email,
      requestId: partial.requestId,
    };
    await db.doc(`teacher_provisioning/${key}`).set({
      uid: partialUid,
      actorUid: administrator,
      fingerprint: hash(JSON.stringify(canonical)),
      state: "reserved",
    });
    for (const value of [
      `email:${partial.email}`,
      `staff:${partial.teacherId}`,
    ])
      await db
        .doc(`teacher_identity_keys/${hash(value)}`)
        .set({ uid: partialUid, job: key });
    await auth.createUser({
      uid: partialUid,
      email: partial.email,
      disabled: true,
    });
    await db.doc(`users/${administrator}`).update({ status: "inactive" });
    expect((await create(partial)).status()).toBe(403);
    expect((await auth.getUser(partialUid)).disabled).toBe(true);
    expect((await db.doc(`users/${partialUid}`).get()).exists).toBe(false);
    await db.doc(`users/${administrator}`).update({ status: "active" });
    const resumed = await create(partial);
    expect(resumed.status(), await resumed.text()).toBe(200);
    expect((await resumed.json()).uid).toBe(partialUid);
    expect((await auth.getUser(partialUid)).disabled).toBe(false);
    // Existing Auth-only account is never taken over or deleted.
    const occupiedEmail = `occupied-${teacher.email}`;
    const occupied = await auth.createUser({ email: occupiedEmail });
    const blocked = {
      ...teacher,
      requestId: randomUUID(),
      teacherId: `BLOCKED-${randomUUID().slice(0, 8)}`,
      email: occupiedEmail,
    };
    expect((await create(blocked)).status()).toBe(409);
    expect((await auth.getUser(occupied.uid)).email).toBe(occupiedEmail);
    await auth.updateUser(occupied.uid, { email: `moved-${occupiedEmail}` });
    expect((await create(blocked)).status()).toBe(200);
    const found = await (
      await request.get(
        `/api/admin/teachers?field=teacherId&search=${teacher.teacherId}`,
      )
    ).json();
    expect(found.rows).toMatchObject([{ uid }]);
    for(let index=0;index<27;index++) {
      const key=`${prefix}-page-${String(index).padStart(2,"0")}`;
      await db.doc(`users/${key}`).set({id:key,name:prefix,role:"teacher",status:"inactive",email:`${key}@example.test`});
      await db.doc(`teachers/${key}`).set({userId:key,teacherId:key,departmentId:dept});
    }
    const filter=`field=name&search=${prefix}&status=inactive`;
    const first=await(await request.get(`/api/admin/teachers?${filter}`)).json();
    const second=await(await request.get(`/api/admin/teachers?${filter}&after=${first.next}`)).json();
    expect(first.rows).toHaveLength(25);expect(second.rows).toHaveLength(2);
    expect(new Set([...first.rows,...second.rows].map(row=>row.uid)).size).toBe(27);expect(second.next).toBeNull();
    expect(
      (await request.get("/api/admin/teachers?after=invalid%2Fpath")).status(),
    ).toBe(400);
    await page.context().addCookies((await request.storageState()).cookies);
    await page.goto(`/teachers/${uid}`);
    await expect(
      page.getByRole("heading", { name: "Corrected Teacher", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Send password setup" }),
    ).toBeVisible();
    // A teacher's authenticated identity does not qualify for an administrator session.
    expect(
      (
        await request.post("/api/admin/login", {
          headers,
          data: { email: teacher.email, password },
        })
      ).status(),
    ).toBe(403);
  } finally {
    await deleteApp(app);
  }
});
