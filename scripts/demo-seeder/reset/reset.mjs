import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { resolveSeederConfig } from "../config/env.mjs";
import { isOwnedAuthUser, isOwnedFirestoreDoc } from "../config/ownership.mjs";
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

const require = createRequire(import.meta.url);

export function collectSeededTargets() {
  const docPaths = [
    ...correctionRequests.map((r) => `attendance_correction_requests/${r.id}`),
    ...attendanceRecords.map((r) => `attendance_records/${r.id}`),
    ...attendanceSessions.map((s) => `attendance_sessions/${s.id}`),
    ...schedules.map((s) => `schedules/${s.id}`),
    ...studentEnrollments.map((e) => `student_course_enrollments/${e.id}`),
    ...teacherAssignments.map((a) => `teacher_course_assignments/${a.id}`),
    ...users.flatMap((u) => {
      const paths = [`users/${u.uid}`];
      if (u.role === "student") {
        paths.push(`students/${u.uid}`);
        const key = Buffer.from(u.studentId, "utf8").toString("base64url");
        paths.push(`registration_ids/${key}`);
      }
      return paths;
    }),
    ...courseSections.map((s) => `course_sections/${s.id}`),
    ...courses.map((c) => `courses/${c.id}`),
    ...academicPeriods.map((p) => `academic_periods/${p.id}`),
    ...departments.map((d) => `departments/${d.id}`),
  ];

  const authUids = users.map((u) => u.uid);
  return { docPaths, authUids };
}

export async function runReset({
  db,
  auth,
  docPaths,
  authUids,
  dryRun = false,
  log = console.log,
}) {
  const summary = {
    deletedDocs: [],
    skippedDocs: [],
    refusedDocs: [],
    failedDocs: [],
    deletedUsers: [],
    skippedUsers: [],
    refusedUsers: [],
    failedUsers: [],
  };

  if (dryRun) {
    log(
      `[dry-run] Would verify ownership and delete up to ${docPaths.length} Firestore docs and ${authUids.length} Auth users.`
    );
    return summary;
  }

  for (const path of docPaths) {
    try {
      const ref = db.doc(path);
      const snap = await ref.get();
      if (!snap.exists) {
        summary.skippedDocs.push(path);
        continue;
      }
      if (!isOwnedFirestoreDoc(snap)) {
        summary.refusedDocs.push(path);
        log(`[refused] Firestore doc lacks demo ownership marker: ${path}`);
        continue;
      }
      await ref.delete();
      summary.deletedDocs.push(path);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      summary.failedDocs.push({ path, error: message });
      log(`[failed] Firestore doc ${path}: ${message}`);
    }
  }

  for (const uid of authUids) {
    try {
      const userRecord = await auth.getUser(uid);
      if (!isOwnedAuthUser(userRecord)) {
        summary.refusedUsers.push(uid);
        log(`[refused] Auth user lacks demo ownership claim: ${uid}`);
        continue;
      }
      await auth.deleteUser(uid);
      summary.deletedUsers.push(uid);
    } catch (error) {
      if (error?.code === "auth/user-not-found") {
        summary.skippedUsers.push(uid);
        continue;
      }
      const message = error instanceof Error ? error.message : String(error);
      summary.failedUsers.push({ uid, error: message });
      log(`[failed] Auth user ${uid}: ${message}`);
    }
  }

  if (summary.refusedDocs.length > 0 || summary.refusedUsers.length > 0) {
    const err = new Error(
      `Reset refused ${summary.refusedDocs.length} unowned Firestore doc(s) and ${summary.refusedUsers.length} unowned Auth user(s).`
    );
    err.summary = summary;
    throw err;
  }

  if (summary.failedDocs.length > 0 || summary.failedUsers.length > 0) {
    const err = new Error(
      `Reset completed with ${summary.failedDocs.length} doc failure(s) and ${summary.failedUsers.length} user failure(s).`
    );
    err.summary = summary;
    throw err;
  }

  return summary;
}

async function main() {
  const config = resolveSeederConfig(process.env, process.argv.slice(2));
  const { docPaths, authUids } = collectSeededTargets();

  if (config.dryRun) {
    await runReset({
      db: null,
      auth: null,
      docPaths,
      authUids,
      dryRun: true,
    });
    return;
  }

  const { getApps, initializeApp } = require("../../../functions/node_modules/firebase-admin/app");
  const { getAuth } = require("../../../functions/node_modules/firebase-admin/auth");
  const { getFirestore } = require("../../../functions/node_modules/firebase-admin/firestore");

  const app = getApps()[0] ?? initializeApp({ projectId: config.projectId });
  const auth = getAuth(app);
  const db = getFirestore(app);

  const summary = await runReset({ db, auth, docPaths, authUids, dryRun: false });
  console.log(
    `Reset complete (${config.projectId}): deleted ${summary.deletedDocs.length} docs, ${summary.deletedUsers.length} users.`
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
