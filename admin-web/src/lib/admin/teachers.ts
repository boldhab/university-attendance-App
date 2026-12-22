import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { FieldValue, getAdminAuth, type Query } from "@/lib/firebase/admin";
import { adminTransaction, type requireAdmin } from "./session";
import { writeAdminAuditLogInTransaction } from "./audit";
import { AdminFailure } from "./failure";
import { requestRecovery } from "./firebase-password";

type Admin = Awaited<ReturnType<typeof requireAdmin>>;
const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/);
const fields = z
  .object({
    name: z.string().trim().min(1).max(120),
    teacherId: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9][A-Za-z0-9_/-]{0,39}$/),
    departmentId: id,
    specialization: z.string().trim().max(200),
  })
  .strict();
const provisioning = fields
  .extend({
    email: z
      .email()
      .max(254)
      .transform((value) => value.toLowerCase()),
    requestId: z.uuid(),
  })
  .strict();
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const stamp = () => FieldValue.serverTimestamp();
function fail(code: string, message: string, status = 409): never {
  throw new AdminFailure(status, code, message);
}
async function department(
  admin: Admin,
  tx: FirebaseFirestore.Transaction,
  key: string,
) {
  const doc = await tx.get(admin.db.doc(`departments/${key}`));
  if (doc.get("id") !== key || doc.get("status") === "archived")
    fail("invalid_department", "Choose an active department.");
}

// Each checkpoint is retryable. No Auth mutation runs inside a Firestore transaction.
export async function provisionTeacher(admin: Admin, raw: unknown) {
  const input = provisioning.parse(raw);
  const key = hash(`${admin.account.uid}:${input.requestId}`);
  const uid = `teacher-${key.slice(0, 48)}`;
  const ref = admin.db.doc(`teacher_provisioning/${key}`);
  const fingerprint = hash(JSON.stringify(input));
  const emailRef = admin.db.doc(
    `teacher_identity_keys/${hash(`email:${input.email}`)}`,
  );
  const staffRef = admin.db.doc(
    `teacher_identity_keys/${hash(`staff:${input.teacherId}`)}`,
  );
  const prior = await adminTransaction(admin, async (tx) => {
    const job = await tx.get(ref);
    if (job.exists) {
      if (job.get("fingerprint") !== fingerprint)
        fail(
          "request_conflict",
          "This request ID belongs to different teacher information.",
        );
      return String(job.get("state"));
    }
    await department(admin, tx, input.departmentId);
    const reservations = await tx.getAll(emailRef, staffRef);
    const staff = await tx.get(
      admin.db
        .collection("teachers")
        .where("teacherId", "==", input.teacherId)
        .limit(1),
    );
    const email = await tx.get(
      admin.db.collection("users").where("email", "==", input.email).limit(1),
    );
    if (reservations.some((doc) => doc.exists) || !staff.empty || !email.empty)
      fail(
        "teacher_identity_reserved",
        "Email or staff identifier is already assigned or reserved.",
      );
    tx.create(ref, {
      uid,
      fingerprint,
      actorUid: admin.account.uid,
      state: "reserved",
      createdAt: stamp(),
      updatedAt: stamp(),
    });
    tx.create(emailRef, { uid, job: key });
    tx.create(staffRef, { uid, job: key });
    return "reserved";
  });
  if (prior !== "complete") {
    const auth = getAdminAuth();
    let identity = await auth.getUser(uid).catch((error) => {
      if (error.code === "auth/user-not-found") return null;
      throw error;
    });
    if (!identity) {
      try {
        identity = await auth.createUser({
          uid,
          email: input.email,
          displayName: input.name,
          disabled: true,
        });
      } catch (error) {
        // Concurrent retries may have created this exact reserved UID. Never adopt by email.
        identity = await auth.getUser(uid).catch(() => null);
        if (!identity) {
          if ((error as { code?: string }).code === "auth/email-already-exists")
            fail(
              "email_in_use",
              "The email already belongs to an authentication account.",
            );
          throw error;
        }
      }
    }
    if (identity.email?.toLowerCase() !== input.email)
      fail(
        "auth_identity_conflict",
        "Authentication identity requires reconciliation.",
      );
    await adminTransaction(admin, async (tx) => {
      await department(admin, tx, input.departmentId);
      const job = await tx.get(ref);
      const account = await tx.get(admin.db.doc(`users/${uid}`));
      const profile = await tx.get(admin.db.doc(`teachers/${uid}`));
      if (job.get("state") === "complete") return;
      if (
        account.exists &&
        (account.get("provisioningKey") !== key ||
          profile.get("userId") !== uid)
      )
        fail(
          "profile_conflict",
          "Provisioning profile requires reconciliation.",
        );
      if (!account.exists) {
        tx.create(admin.db.doc(`users/${uid}`), {
          id: uid,
          name: input.name,
          email: input.email,
          role: "teacher",
          status: "inactive",
          provisioningKey: key,
          createdAt: stamp(),
          createdByUid: admin.account.uid,
        });
        tx.create(admin.db.doc(`teachers/${uid}`), {
          userId: uid,
          teacherId: input.teacherId,
          departmentId: input.departmentId,
          specialization: input.specialization,
        });
      }
      tx.update(ref, { state: "profiles_ready", updatedAt: stamp() });
    });
    // Auth enabled before final activation is safe: inactive profiles have no protected privileges.
    await auth.updateUser(uid, { disabled: false });
    await adminTransaction(admin, async (tx) => {
      await department(admin, tx, input.departmentId);
      const job = await tx.get(ref);
      const account = await tx.get(admin.db.doc(`users/${uid}`));
      const profile = await tx.get(admin.db.doc(`teachers/${uid}`));
      if (job.get("state") === "complete") return;
      if (
        account.get("provisioningKey") !== key ||
        account.get("status") !== "inactive" ||
        profile.get("userId") !== uid
      )
        fail(
          "profile_conflict",
          "Provisioning profile requires reconciliation.",
        );
      tx.update(admin.db.doc(`users/${uid}`), {
        status: "active",
        updatedAt: stamp(),
        updatedByUid: admin.account.uid,
      });
      tx.update(ref, {
        state: "complete",
        completedAt: stamp(),
        updatedAt: stamp(),
      });
      writeAdminAuditLogInTransaction(tx, admin, {
        action: "TEACHER_PROVISIONED",
        targetType: "user",
        targetId: uid,
        summary: { departmentId: input.departmentId },
      });
    });
  }
  // A retry of a completed job never changes account status or sends a fresh invitation.
  return {
    uid,
    state: "complete",
    passwordSetup: "Use Send password setup from the teacher profile.",
  };
}

function row(
  uid: string,
  account: FirebaseFirestore.DocumentData,
  profile: FirebaseFirestore.DocumentData,
) {
  return {
    uid,
    name: String(account.name ?? ""),
    email: String(account.email ?? ""),
    status: String(account.status),
    teacherId: String(profile.teacherId ?? ""),
    departmentId: String(profile.departmentId ?? ""),
    specialization: String(profile.specialization ?? ""),
    revision: Number(account.teacherRevision ?? 0),
  };
}
export async function readTeachers(admin: Admin, raw: unknown) {
  const filter = z
    .object({
      search: z.string().trim().max(254).default(""),
      field: z.enum(["name", "email", "teacherId"]).default("name"),
      status: z.enum(["", "active", "inactive"]).default(""),
      department: z.union([id, z.literal("")]).default(""),
      after: z.union([id, z.literal("")]).default(""),
    })
    .strict()
    .parse(raw);
  return adminTransaction(admin, async (tx) => {
    let query: Query = admin.db
      .collection("users")
      .where("role", "==", "teacher");
    if (filter.status) query = query.where("status", "==", filter.status);
    if (filter.search && filter.field !== "teacherId")
      query = query.where(filter.field, "==", filter.search);
    if (filter.search && filter.field === "teacherId") {
      const matches = await tx.get(
        admin.db
          .collection("teachers")
          .where("teacherId", "==", filter.search)
          .limit(2),
      );
      if (matches.size !== 1) return { rows: [], next: null };
      query = query.where("__name__", "==", matches.docs[0]!.id);
    }
    query = query.orderBy("__name__");
    if (filter.after) query = query.startAfter(filter.after);
    const docs = await tx.get(query.limit(26));
    const page = docs.docs.slice(0, 25);
    const profiles = page.length
      ? await tx.getAll(
          ...page.map((doc) => admin.db.doc(`teachers/${doc.id}`)),
        )
      : [];
    return {
      rows: page.flatMap((doc, index) => {
        const profile = profiles[index]?.data();
        return doc.get("id") === doc.id &&
          profile?.userId === doc.id &&
          (!filter.department || profile.departmentId === filter.department)
          ? [row(doc.id, doc.data(), profile)]
          : [];
      }),
      next: docs.size > 25 ? page.at(-1)!.id : null,
    };
  });
}
export async function readTeacher(admin: Admin, uid: string) {
  id.parse(uid);
  return adminTransaction(admin, async (tx) => {
    const account = await tx.get(admin.db.doc(`users/${uid}`));
    const profile = await tx.get(admin.db.doc(`teachers/${uid}`));
    if (
      account.get("id") !== uid ||
      account.get("role") !== "teacher" ||
      profile.get("userId") !== uid
    )
      fail("teacher_not_found", "Teacher profile unavailable.", 404);
    const assignments = await tx.get(
      admin.db
        .collection("teacher_course_assignments")
        .where("teacherUid", "==", uid)
        .limit(101),
    );
    return {
      teacher: row(uid, account.data()!, profile.data()!),
      assignments: assignments.docs.slice(0, 100).map((doc) => ({
        id: doc.id,
        courseId: String(doc.get("courseId")),
        period: String(doc.get("academicPeriodId")),
        section: String(doc.get("sectionId") ?? "None"),
        status: String(doc.get("status")),
      })),
      more: assignments.size > 100,
    };
  });
}
export async function mutateTeacher(admin: Admin, raw: unknown) {
  const body = z
    .object({
      operation: z.enum(["profile", "activate", "deactivate", "invite"]),
      teacherUid: id,
      fields: fields
        .extend({ revision: z.number().int().nonnegative() })
        .optional(),
    })
    .strict()
    .parse(raw);
  const result = await adminTransaction(admin, async (tx) => {
    const ref = admin.db.doc(`users/${body.teacherUid}`);
    const profileRef = admin.db.doc(`teachers/${body.teacherUid}`);
    const account = await tx.get(ref);
    const profile = await tx.get(profileRef);
    if (
      account.get("id") !== body.teacherUid ||
      account.get("role") !== "teacher" ||
      profile.get("userId") !== body.teacherUid
    )
      fail("teacher_not_found", "Teacher profile unavailable.", 404);
    if (account.get("provisioningKey")) {
      const job = await tx.get(
        admin.db.doc(`teacher_provisioning/${account.get("provisioningKey")}`),
      );
      if (job.get("state") !== "complete")
        fail(
          "provisioning_incomplete",
          "Resume provisioning before managing this account.",
        );
    }
    if (body.operation === "profile") {
      const input = body.fields;
      if (!input) fail("invalid_fields", "Complete the profile fields.", 400);
      if ((account.get("teacherRevision") ?? 0) !== input.revision)
        fail("teacher_changed", "Refresh this profile before editing.");
      await department(admin, tx, input.departmentId);
      const matches = await tx.get(
        admin.db
          .collection("teachers")
          .where("teacherId", "==", input.teacherId)
          .limit(2),
      );
      const reservation = admin.db.doc(
        `teacher_identity_keys/${hash(`staff:${input.teacherId}`)}`,
      );
      const reserved = await tx.get(reservation);
      if (
        (reserved.exists && reserved.get("uid") !== body.teacherUid) ||
        matches.docs.some((doc) => doc.id !== body.teacherUid)
      )
        fail("staff_id_in_use", "Staff identifier is already assigned.");
      const active = await tx.get(
        admin.db
          .collection("teacher_course_assignments")
          .where("teacherUid", "==", body.teacherUid)
          .where("status", "==", "active")
          .limit(501),
      );
      if (
        active.size > 500 ||
        (input.departmentId !== profile.get("departmentId") &&
          active.docs.some(
            (doc) => doc.get("departmentId") !== input.departmentId,
          ))
      )
        fail(
          "active_assignment_conflict",
          "End incompatible active teaching assignments before changing department.",
        );
      const oldId = profile.get("teacherId");
      const oldKey =
        typeof oldId === "string" && oldId
          ? admin.db.doc(`teacher_identity_keys/${hash(`staff:${oldId}`)}`)
          : null;
      if (oldKey) {
        const old = await tx.get(oldKey);
        if (old.exists && old.get("uid") !== body.teacherUid)
          fail(
            "staff_identity_conflict",
            "Historical staff identifier requires reconciliation.",
          );
      }
      tx.set(reservation, { uid: body.teacherUid }, { merge: true });
      if (oldKey) tx.set(oldKey, { uid: body.teacherUid }, { merge: true });
      tx.update(ref, {
        name: input.name,
        teacherRevision: input.revision + 1,
        updatedAt: stamp(),
        updatedByUid: admin.account.uid,
      });
      writeAdminAuditLogInTransaction(tx, admin, {
        action: "TEACHER_PROFILE_UPDATED",
        targetType: "user",
        targetId: body.teacherUid,
        summary: { operation: body.operation, departmentId: input.departmentId },
      });
      tx.update(profileRef, {
        teacherId: input.teacherId,
        departmentId: input.departmentId,
        specialization: input.specialization,
        updatedAt: stamp(),
        updatedByUid: admin.account.uid,
      });
    } else if (body.operation !== "invite") {
      if (body.fields)
        fail(
          "invalid_fields",
          "Lifecycle actions cannot edit profile fields.",
          400,
        );
      const status = body.operation === "activate" ? "active" : "inactive";
      if (!["active", "inactive"].includes(account.get("status")))
        fail("status_conflict", "Account status requires review.");
      if (status === "active") {
        await department(admin, tx, String(profile.get("departmentId")));
        const identity = await getAdminAuth().getUser(body.teacherUid);
        if (identity.disabled || identity.email !== account.get("email"))
          fail(
            "auth_identity_conflict",
            "Authentication identity requires reconciliation.",
          );
      }
      if (account.get("status") !== status)
        tx.update(ref, {
          status,
          lastTeacherAction: body.operation,
          statusChangedAt: stamp(),
          updatedAt: stamp(),
          updatedByUid: admin.account.uid,
        });
    } else if (account.get("status") !== "active")
      fail(
        "inactive_teacher",
        "Activate the teacher before sending password setup.",
      );
    if (body.operation === "invite") {
      if (body.fields)
        fail(
          "invalid_fields",
          "Password setup cannot edit profile fields.",
          400,
        );
      const identity = await getAdminAuth().getUser(body.teacherUid);
      if (identity.disabled || identity.email !== account.get("email"))
        fail(
          "auth_identity_conflict",
          "Authentication identity requires reconciliation.",
        );
    }
    return { uid: body.teacherUid, email: String(account.get("email")) };
  });
  if (body.operation === "invite") await requestRecovery(result.email);
  return { uid: result.uid };
}
