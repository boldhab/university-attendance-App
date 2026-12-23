import {
  DEMO_OWNER_TAG,
  isOwnedAuthUser,
  safeSetOwnedDoc,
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

export async function ensureAuthUser(auth, user, env = process.env) {
  let existing = null;
  try {
    existing = await auth.getUser(user.uid);
  } catch (err) {
    if (err.code !== "auth/user-not-found") throw err;
  }

  if (existing) {
    if (!isOwnedAuthUser(existing)) {
      throw new Error(`Refusing to modify unowned Auth user: ${user.uid}`);
    }
    await auth.updateUser(user.uid, {
      email: user.email,
      displayName: user.name,
      disabled: user.status === "inactive",
    });
    await auth.setCustomUserClaims(user.uid, {
      ...(existing.customClaims ?? {}),
      seededBy: DEMO_OWNER_TAG,
    });
    return;
  }

  const password = env.DEMO_SEED_USER_PASSWORD;
  if (!password) {
    throw new Error(
      "DEMO_SEED_USER_PASSWORD environment variable is required to create new Auth users."
    );
  }
  await auth.createUser({
    uid: user.uid,
    email: user.email,
    displayName: user.name,
    password,
    disabled: user.status === "inactive",
  });

  try {
    await auth.setCustomUserClaims(user.uid, {
      seededBy: DEMO_OWNER_TAG,
    });
  } catch (claimErr) {
    try {
      await auth.setCustomUserClaims(user.uid, {
        seededBy: DEMO_OWNER_TAG,
      });
    } catch (retryErr) {
      const message =
        retryErr instanceof Error ? retryErr.message : String(retryErr);
      const err = new Error(
        `Auth user "${user.uid}" was created, but setting ownership claims failed: ${message}`
      );
      err.partiallyCreatedUid = user.uid;
      err.cause = claimErr;
      throw err;
    }
  }
}

export function buildPhase4Steps() {
  return [
    {
      name: "phase4:departments",
      run: async ({ db }) => {
        for (const dept of departments) {
          await safeSetOwnedDoc(db, `departments/${dept.id}`, dept);
        }
        return { count: departments.length };
      },
    },
    {
      name: "phase4:academic_periods",
      run: async ({ db }) => {
        for (const period of academicPeriods) {
          await safeSetOwnedDoc(db, `academic_periods/${period.id}`, period);
        }
        return { count: academicPeriods.length };
      },
    },
    {
      name: "phase4:courses_and_sections",
      run: async ({ db }) => {
        for (const course of courses) {
          await safeSetOwnedDoc(db, `courses/${course.id}`, course);
        }
        for (const section of courseSections) {
          await safeSetOwnedDoc(db, `course_sections/${section.id}`, section);
        }
        return { courses: courses.length, sections: courseSections.length };
      },
    },
    {
      name: "phase4:auth_and_users",
      run: async ({ auth, db }) => {
        for (const user of users) {
          await ensureAuthUser(auth, user);
          await safeSetOwnedDoc(db, `users/${user.uid}`, {
            id: user.uid,
            name: user.name,
            email: user.email,
            role: user.role,
            status: user.status,
          });
          if (user.role === "student") {
            await safeSetOwnedDoc(db, `students/${user.uid}`, {
              userId: user.uid,
              studentId: user.studentId,
              departmentId: user.departmentId,
              year: user.year,
              semester: user.semester,
            });
            const key = Buffer.from(user.studentId, "utf8").toString("base64url");
            await safeSetOwnedDoc(db, `registration_ids/${key}`, {
              uid: user.uid,
            });
          }
        }
        return { count: users.length };
      },
    },
    {
      name: "phase4:assignments_and_enrollments",
      run: async ({ db }) => {
        for (const a of teacherAssignments) {
          await safeSetOwnedDoc(db, `teacher_course_assignments/${a.id}`, a);
        }
        for (const e of studentEnrollments) {
          await safeSetOwnedDoc(db, `student_course_enrollments/${e.id}`, e);
        }
        return {
          assignments: teacherAssignments.length,
          enrollments: studentEnrollments.length,
        };
      },
    },
  ];
}
