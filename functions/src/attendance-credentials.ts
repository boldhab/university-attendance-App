import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { RequestError } from "./policy";

export const RECORDING_VERSION = 1;
export const CREDENTIAL_LIFETIME_MS = 45_000;
const tokenPattern = /^[A-Za-z0-9_-]{32}$/;
const verifierPattern = /^[0-9a-f]{64}$/;

export function newAttendanceCredential() {
    return randomBytes(24).toString("base64url");
}

export function secretVerifier(...scope: string[]) {
    return createHash("sha256").update(JSON.stringify(scope)).digest("hex");
}

export function matchesVerifier(expected: unknown, provided: string) {
    return typeof expected === "string" && verifierPattern.test(expected) &&
        timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(provided, "hex"));
}

export function isOpaqueToken(value: unknown): value is string {
    return typeof value === "string" && tokenPattern.test(value);
}

export function isGeneration(value: unknown): value is number {
    return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 2_147_483_647;
}

export function parseAttendanceCredential(value: unknown) {
    if (isOpaqueToken(value)) return { version: 1 as const, wire: value };
    const match = typeof value === "string" ? /^v2\.([1-9][0-9]{0,9})\.([A-Za-z0-9_-]{32})$/.exec(value) : null;
    if (!match || !isGeneration(Number(match[1])) || !match[2]) {
        throw new RequestError(400, "invalid_attendance_credential_format");
    }
    return { version: 2 as const, wire: value as string, generation: Number(match[1]), token: match[2] };
}

type Credential = ReturnType<typeof parseAttendanceCredential>;

export function credentialRef(db: Firestore, sessionId: string) {
    return db.doc(`attendance_credentials/${sessionId}`);
}

export function receiptProofRef(db: Firestore, id: string) {
    return db.doc(`attendance_receipt_proofs/${id}`);
}

export function attendanceVerifier(sessionId: string, credential: Credential) {
    return secretVerifier("attendance", sessionId, credential.wire);
}

type Generation = { version: 2; sessionId: string; generation: number; token: string; issuedAt: number; expiresAt: number; legacyReceiptHash?: string };

function validGeneration(data: FirebaseFirestore.DocumentData | undefined, sessionId: string): data is Generation {
    return data?.sessionId === sessionId && data.version === 2 && isGeneration(data.generation) &&
        Number.isSafeInteger(data.issuedAt) && Number.isSafeInteger(data.expiresAt) &&
        data.issuedAt > 0 && data.expiresAt > data.issuedAt && data.expiresAt - data.issuedAt <= CREDENTIAL_LIFETIME_MS &&
        isOpaqueToken(data.token);
}

function legacyVerifier(data: FirebaseFirestore.DocumentData | undefined, sessionId: string) {
    if (data?.sessionId !== sessionId) return undefined;
    if (data.version === 1 && isOpaqueToken(data.token)) return secretVerifier("attendance", sessionId, data.token);
    return data.version === 2 && typeof data.legacyReceiptHash === "string" && verifierPattern.test(data.legacyReceiptHash) ? data.legacyReceiptHash : undefined;
}

export async function issueAttendanceCredential(tx: Transaction, db: Firestore, session: FirebaseFirestore.DocumentData,
    readTime: number, expectedGeneration: number | null) {
    const ref = credentialRef(db, session.sessionId);
    const current = (await tx.get(ref)).data();
    const now = Math.max(readTime, Date.now());
    if (now >= session.expiresAt) throw new RequestError(409, "session_expired");
    let active: Generation | undefined;
    if (validGeneration(current, session.sessionId)) {
        if (current.issuedAt > now || current.expiresAt > session.expiresAt) {
            throw new RequestError(409, "attendance_credential_unavailable");
        }
        active = current;
    } else if (current && (current.version !== 1 || !legacyVerifier(current, session.sessionId))) {
        throw new RequestError(409, "attendance_credential_unavailable");
    }
    const manual = expectedGeneration !== null && expectedGeneration === active?.generation;
    if (!active || now >= active.expiresAt || manual) {
        const generation = (active?.generation ?? 0) + 1;
        if (!isGeneration(generation)) throw new RequestError(409, "attendance_credential_unavailable");
        const legacyReceiptHash = legacyVerifier(current, session.sessionId);
        active = {
            sessionId: session.sessionId, version: 2, generation, token: newAttendanceCredential(),
            issuedAt: now, expiresAt: Math.min(now + CREDENTIAL_LIFETIME_MS, session.expiresAt),
            ...(legacyReceiptHash ? { legacyReceiptHash } : {}),
        };
        tx.set(ref, active);
    }
    return {
        sessionId: active.sessionId,
        qrPayload: `ATTENDIFY2.${active.sessionId}.${active.generation}.${active.token}`,
        generation: active.generation, credentialExpiresAt: active.expiresAt, serverTime: now,
        nextRefreshAt: Math.min(now + 5_000, active.expiresAt),
        sessionExpiresAt: session.expiresAt as number, sessionStartedAt: session.startedAt as number,
        attendanceCount: Number.isSafeInteger(session.attendanceCount) ? session.attendanceCount as number : null,
    };
}

export async function requireCurrentAttendanceCredential(tx: Transaction, db: Firestore, sessionId: string,
    sessionExpiry: number, supplied: Credential, now: number) {
    if (supplied.version !== 2) throw new RequestError(403, "attendance_credential_rotated");
    const data = (await tx.get(credentialRef(db, sessionId))).data();
    if (!validGeneration(data, sessionId) || data.issuedAt > now || data.expiresAt > sessionExpiry) {
        throw new RequestError(403, "invalid_attendance_credential");
    }
    if (supplied.generation < data.generation) throw new RequestError(409, "attendance_credential_rotated");
    if (supplied.generation !== data.generation ||
        !matchesVerifier(secretVerifier("attendance", sessionId, `v2.${data.generation}.${data.token}`),
            attendanceVerifier(sessionId, supplied))) {
        throw new RequestError(403, "invalid_attendance_credential");
    }
    if (now >= data.expiresAt) throw new RequestError(409, "attendance_credential_expired");
    return data.expiresAt;
}

export async function requireReceiptProof(tx: Transaction, db: Firestore, id: string, sessionId: string, uid: string, supplied: Credential) {
    const proof = (await tx.get(receiptProofRef(db, id))).data();
    if (proof) {
        if (proof.sessionId === sessionId && proof.studentUid === uid &&
            matchesVerifier(proof.verifier, attendanceVerifier(sessionId, supplied))) return;
    } else if (supplied.version === 1) {
        const data = (await tx.get(credentialRef(db, sessionId))).data();
        if (matchesVerifier(legacyVerifier(data, sessionId), attendanceVerifier(sessionId, supplied))) return;
    }
    throw new RequestError(403, "invalid_attendance_credential");
}
