import "server-only";

import { createHash, randomBytes } from "node:crypto";
import {
  getAdminAuth,
  getAdminFirestore,
  Timestamp,
  type Firestore,
  type Transaction,
} from "@/lib/firebase/admin";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";
import { accountContextSchema } from "@/lib/api/contracts";
import {
  AdminFailure,
  administratorRequired,
  sessionRequired,
} from "./failure";
import { updatePassword, verifyPassword } from "./firebase-password";

export const SESSION_COOKIE = "attendify_admin";
export const SESSION_SECONDS = 8 * 60 * 60;
const recordSchema = z.object({
  uid: z
    .string()
    .min(1)
    .max(128)
    .refine((value) => !value.includes("/") && value !== "." && value !== ".."),
  authTime: z.number().int().positive(),
  expiresAt: z.instanceof(Timestamp),
  epoch: z.string(),
});

export function sessionDb() {
  return getAdminFirestore();
}

function reference(db: Firestore, token: string | undefined) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) sessionRequired();
  return db
    .collection("web_admin_sessions")
    .doc(createHash("sha256").update(token).digest("hex"));
}

function epochRef(db: Firestore, uid: string) {
  return db.collection("web_admin_session_epochs").doc(uid);
}

function roleCheck(uid: string, profile: unknown) {
  const stored = z
    .object({
      id: z.literal(uid),
      name: z.string(),
      role: z.unknown(),
      status: z.unknown(),
    })
    .safeParse(profile);
  if (!stored.success) administratorRequired();
  const account = accountContextSchema.safeParse({
    uid,
    role: stored.data.role,
    status: stored.data.status,
  });
  if (
    !account.success ||
    account.data.role !== "admin" ||
    account.data.status !== "active"
  )
    administratorRequired();
  return { ...account.data, name: stored.data.name };
}

async function authAccount(uid: string, authTime: number) {
  const user = await getAdminAuth()
    .getUser(uid)
    .catch((error: unknown) => {
      if ((error as { code?: string }).code === "auth/user-not-found")
        sessionRequired();
      throw error;
    });
  const cutoff = user.tokensValidAfterTime
    ? Date.parse(user.tokensValidAfterTime)
    : 0;
  if (user.disabled || !Number.isFinite(cutoff) || authTime * 1000 < cutoff)
    sessionRequired();
  return user;
}

function checkRecord(value: unknown) {
  const parsed = recordSchema.safeParse(value);
  if (!parsed.success || parsed.data.expiresAt.toMillis() <= Date.now())
    sessionRequired();
  return parsed.data;
}

function checkEpoch(
  current: FirebaseFirestore.DocumentData | undefined,
  epoch: string,
  startedAt = Infinity,
) {
  if (
    (current?.id ?? "initial") !== epoch ||
    (current?.lockedUntil ?? 0) > Date.now() ||
    (current?.changedAt ?? 0) >= startedAt
  )
    sessionRequired();
}

export async function openSession(
  email: string,
  password: string,
  previous?: string,
) {
  const startedAt = Date.now();
  const { claims } = await verifyPassword(email, password);
  const user = await authAccount(claims.uid, claims.auth_time);
  const db = sessionDb();
  const token = randomBytes(32).toString("base64url");
  const oldRef =
    previous && /^[A-Za-z0-9_-]{43}$/.test(previous)
      ? reference(db, previous)
      : null;
  await db.runTransaction(async (tx) => {
    const profile = await tx.get(db.doc(`users/${user.uid}`));
    const current = (await tx.get(epochRef(db, user.uid))).data();
    roleCheck(user.uid, profile.data());
    const epoch = current?.id ?? "initial";
    checkEpoch(current, epoch, startedAt);
    tx.create(reference(db, token), {
      uid: user.uid,
      authTime: claims.auth_time,
      expiresAt: Timestamp.fromMillis(Date.now() + SESSION_SECONDS * 1000),
      createdAt: Timestamp.now(),
      epoch,
    });
    if (oldRef) tx.delete(oldRef);
  });
  return token;
}

export async function requireAdmin(token: string | undefined) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) sessionRequired();
  const db = sessionDb();
  const ref = reference(db, token);
  const record = checkRecord((await ref.get()).data());
  const [user, profile, epoch] = await Promise.all([
    authAccount(record.uid, record.authTime),
    db.doc(`users/${record.uid}`).get(),
    epochRef(db, record.uid).get(),
  ]);
  const account = roleCheck(record.uid, profile.data());
  checkEpoch(epoch.data(), record.epoch);
  return {
    db,
    ref,
    account,
    email: user.email ?? "",
    expiresAt: record.expiresAt.toMillis(),
  };
}

export const requirePageAdmin = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  try {
    return await requireAdmin(token);
  } catch (error) {
    if (
      error instanceof AdminFailure &&
      (error.status === 401 || error.status === 403)
    ) {
      redirect(
        error.status === 403
          ? "/login?reason=denied"
          : token
            ? "/login?reason=expired"
            : "/login",
      );
    }
    throw error;
  }
});

export async function endSession(token: string | undefined) {
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return;
  const db = sessionDb();
  await reference(db, token).delete();
}

type Administrator = Awaited<ReturnType<typeof requireAdmin>>;

export async function adminTransaction<T>(
  admin: Administrator,
  operation: (tx: Transaction) => T | Promise<T>,
) {
  return admin.db.runTransaction(async (tx) => {
    const { uid } = admin.account;
    const [session, profile, generation] = await tx.getAll(
      admin.ref,
      admin.db.doc(`users/${uid}`),
      epochRef(admin.db, uid),
    );
    const record = checkRecord(session?.data());
    if (record.uid !== uid) sessionRequired();
    roleCheck(uid, profile?.data());
    checkEpoch(generation?.data(), record.epoch);
    return operation(tx);
  });
}

export async function changePassword(
  admin: Administrator,
  currentPassword: string,
  newPassword: string,
) {
  const { claims, idToken } = await verifyPassword(
    admin.email,
    currentPassword,
  );
  if (claims.uid !== admin.account.uid) invalidIdentity();
  const ref = epochRef(admin.db, admin.account.uid);
  const id = randomBytes(16).toString("hex");
  await adminTransaction(admin, (tx) => {
    const now = Date.now();
    tx.set(ref, { id, changedAt: now, lockedUntil: now + 60_000 });
  });
  try {
    await updatePassword(idToken, newPassword);
  } finally {
    await admin.db.runTransaction(async (tx) => {
      if ((await tx.get(ref)).get("id") === id) {
        tx.update(ref, { changedAt: Date.now(), lockedUntil: 0 });
      }
    });
  }
}

function invalidIdentity(): never {
  throw new AdminFailure(
    403,
    "administrator_required",
    "The current credentials could not be verified.",
  );
}
