import { createRequire } from "node:module";
import { resolveSeederConfig } from "../config/env.mjs";
import {
  DEMO_OWNER_TAG,
  isOwnedAuthUser,
  isOwnedFirestoreDoc,
} from "../config/ownership.mjs";
import {
  academicPeriods,
  courseSections,
  courses,
  departments,
} from "../data/academic.mjs";
import {
  studentEnrollments,
  teacherAssignments,
  users,
} from "../data/users.mjs";
import {
  attendanceRecords,
  attendanceSessions,
  correctionRequests,
  schedules,
} from "../data/attendance.mjs";

const require = createRequire(
  new URL("../../../functions/package.json", import.meta.url)
);

function buildExpectedCollections() {
  return [
    { name: "departments", ids: departments.map((d) => d.id) },
    { name: "academic_periods", ids: academicPeriods.map((p) => p.id) },
    { name: "courses", ids: courses.map((c) => c.id) },
    { name: "course_sections", ids: courseSections.map((s) => s.id) },
    { name: "users", ids: users.map((u) => u.uid) },
    {
      name: "students",
      ids: users.filter((u) => u.role === "student").map((u) => u.uid),
    },
    {
      name: "registration_ids",
      ids: users
        .filter((u) => u.role === "student")
        .map((u) => Buffer.from(u.studentId, "utf8").toString("base64url")),
    },
    {
      name: "teacher_course_assignments",
      ids: teacherAssignments.map((a) => a.id),
    },
    {
      name: "student_course_enrollments",
      ids: studentEnrollments.map((e) => e.id),
    },
    { name: "schedules", ids: schedules.map((s) => s.id) },
    { name: "attendance_sessions", ids: attendanceSessions.map((s) => s.id) },
    { name: "attendance_records", ids: attendanceRecords.map((r) => r.id) },
    {
      name: "attendance_correction_requests",
      ids: correctionRequests.map((r) => r.id),
    },
  ];
}

async function main() {
  const config = resolveSeederConfig(process.env, process.argv.slice(2));
  const { getApps, initializeApp } = require("firebase-admin/app");
  const { getAuth } = require("firebase-admin/auth");
  const { getFirestore } = require("firebase-admin/firestore");

  const app = getApps()[0] ?? initializeApp({ projectId: config.projectId });
  const auth = getAuth(app);
  const db = getFirestore(app);

  const expectedCollections = buildExpectedCollections();
  const docsByPath = new Map();
  const collectionCounts = {};
  const missingDocs = [];
  const unownedDocs = [];

  for (const col of expectedCollections) {
    let foundOwned = 0;
    for (const id of col.ids) {
      const path = `${col.name}/${id}`;
      const snap = await db.doc(path).get();
      if (!snap.exists) {
        missingDocs.push(path);
      } else if (!isOwnedFirestoreDoc(snap)) {
        unownedDocs.push(path);
      } else {
        foundOwned += 1;
        docsByPath.set(path, snap.data());
      }
    }
    collectionCounts[col.name] = { expected: col.ids.length, ownedFound: foundOwned };
  }

  const authByRole = { admin: 0, teacher: 0, student: 0 };
  const missingAuth = [];
  const unownedAuth = [];
  const profileMismatches = [];

  for (const u of users) {
    try {
      const record = await auth.getUser(u.uid);
      if (!isOwnedAuthUser(record)) {
        unownedAuth.push(u.uid);
      } else {
        authByRole[u.role] = (authByRole[u.role] ?? 0) + 1;
      }
      const profile = docsByPath.get(`users/${u.uid}`);
      if (!profile || profile.id !== record.uid || profile.role !== u.role) {
        profileMismatches.push(u.uid);
      }
    } catch (err) {
      if (err?.code === "auth/user-not-found") {
        missingAuth.push(u.uid);
      } else {
        throw err;
      }
    }
  }

  const brokenRelationships = [];
  for (const a of teacherAssignments) {
    const teacher = docsByPath.get(`users/${a.teacherUid}`);
    const course = docsByPath.get(`courses/${a.courseId}`);
    if (!teacher || teacher.role !== "teacher") {
      brokenRelationships.push(`teacher_course_assignments/${a.id} -> users/${a.teacherUid}`);
    }
    if (!course) {
      brokenRelationships.push(`teacher_course_assignments/${a.id} -> courses/${a.courseId}`);
    }
  }
  for (const e of studentEnrollments) {
    const student = docsByPath.get(`users/${e.studentUid}`);
    const course = docsByPath.get(`courses/${e.courseId}`);
    if (!student || student.role !== "student") {
      brokenRelationships.push(`student_course_enrollments/${e.id} -> users/${e.studentUid}`);
    }
    if (!course) {
      brokenRelationships.push(`student_course_enrollments/${e.id} -> courses/${e.courseId}`);
    }
  }
  for (const s of schedules) {
    const course = docsByPath.get(`courses/${s.courseId}`);
    const teacher = docsByPath.get(`users/${s.teacherUid}`);
    if (!course) brokenRelationships.push(`schedules/${s.id} -> courses/${s.courseId}`);
    if (!teacher || teacher.role !== "teacher") {
      brokenRelationships.push(`schedules/${s.id} -> users/${s.teacherUid}`);
    }
  }
  for (const sess of attendanceSessions) {
    const sched = docsByPath.get(`schedules/${sess.scheduleId}`);
    const teacher = docsByPath.get(`users/${sess.teacherUid}`);
    if (!sched) brokenRelationships.push(`attendance_sessions/${sess.id} -> schedules/${sess.scheduleId}`);
    if (!teacher || teacher.role !== "teacher") {
      brokenRelationships.push(`attendance_sessions/${sess.id} -> users/${sess.teacherUid}`);
    }
  }
  for (const rec of attendanceRecords) {
    const sess = docsByPath.get(`attendance_sessions/${rec.sessionId}`);
    const student = docsByPath.get(`users/${rec.studentUid}`);
    if (!sess) brokenRelationships.push(`attendance_records/${rec.id} -> attendance_sessions/${rec.sessionId}`);
    if (!student || student.role !== "student") {
      brokenRelationships.push(`attendance_records/${rec.id} -> users/${rec.studentUid}`);
    }
  }
  for (const req of correctionRequests) {
    const rec = docsByPath.get(`attendance_records/${req.recordId}`);
    if (!rec) brokenRelationships.push(`attendance_correction_requests/${req.id} -> attendance_records/${req.recordId}`);
  }

  const passed =
    missingDocs.length === 0 &&
    unownedDocs.length === 0 &&
    missingAuth.length === 0 &&
    unownedAuth.length === 0 &&
    profileMismatches.length === 0 &&
    brokenRelationships.length === 0;

  console.log(
    JSON.stringify(
      {
        projectId: config.projectId,
        ownerTag: DEMO_OWNER_TAG,
        collectionCounts,
        authByRole,
        missingDocs,
        unownedDocs,
        missingAuth,
        unownedAuth,
        profileMismatches,
        brokenRelationships,
        status: passed ? "PASS" : "FAIL",
      },
      null,
      2
    )
  );

  process.exit(passed ? 0 : 1);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
