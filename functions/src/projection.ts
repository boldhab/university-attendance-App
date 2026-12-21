import type { Auth } from "firebase-admin/auth";
import type { Firestore, Transaction } from "firebase-admin/firestore";
import { isGeneration, issueAttendanceCredential, matchesVerifier, newAttendanceCredential, RECORDING_VERSION, secretVerifier } from "./attendance-credentials";
import { documentId, objectInput, RequestError, requireActive } from "./policy";
import { requireOpenSession } from "./sessions";

const pairLifetimeMs = 120_000;
const projectionLifetimeMs = 3_600_000;

function ref(db: Firestore, sessionId: string) {
    return db.doc(`attendance_projections/${sessionId}`);
}

async function ownedOpenSession(tx: Transaction, db: Firestore, sessionId: string, uid: string) {
    const profile = await tx.get(db.doc(`users/${uid}`));
    requireActive(profile.data(), uid, ["teacher"]);
    const snapshot = await tx.get(db.doc(`attendance_sessions/${sessionId}`));
    const session = snapshot.data();
    if (!session || session.sessionId !== sessionId || session.teacherUid !== uid) {
        throw new RequestError(403, "permission_denied");
    }
    requireOpenSession(snapshot);
    if (!session.academicPeriodId || session.recordingVersion !== RECORDING_VERSION) {
        throw new RequestError(409, "session_academic_scope_unavailable");
    }
    return { session, readTime: snapshot.readTime.toMillis() };
}

export async function teacherCredential(db: Firestore, uid: string, input: unknown) {
    const body = objectInput(input, ["sessionId", "expectedGeneration"]);
    const sessionId = documentId(body.sessionId);
    const expected = body.expectedGeneration;
    if (expected !== null && !isGeneration(expected)) throw new RequestError(400, "invalid_input");
    return db.runTransaction(async tx => {
        const { session, readTime } = await ownedOpenSession(tx, db, sessionId, uid);
        return issueAttendanceCredential(tx, db, session, readTime, expected);
    });
}

export async function createProjection(db: Firestore, uid: string, input: unknown) {
    const sessionId = documentId(objectInput(input, ["sessionId"]).sessionId);
    const secret = newAttendanceCredential();
    return db.runTransaction(async tx => {
        const { session, readTime } = await ownedOpenSession(tx, db, sessionId, uid);
        const now = Math.max(readTime, Date.now());
        if (now >= session.expiresAt) throw new RequestError(409, "session_expired");
        const pairExpiresAt = Math.min(now + pairLifetimeMs, session.expiresAt);
        const expiresAt = Math.min(now + projectionLifetimeMs, session.expiresAt);
        tx.set(ref(db, sessionId), {
            version: 1, sessionId, teacherUid: uid, issuedAt: now, pairExpiresAt, expiresAt,
            state: "pending", verifier: secretVerifier("projection-pair", sessionId, secret),
        });
        return { pairingCode: `ATTENDIFY-PROJECT1.${sessionId}.${secret}`, pairExpiresAt, serverTime: now };
    });
}

export async function revokeProjection(db: Firestore, uid: string, input: unknown) {
    const sessionId = documentId(objectInput(input, ["sessionId"]).sessionId);
    return db.runTransaction(async tx => {
        requireActive((await tx.get(db.doc(`users/${uid}`))).data(), uid, ["teacher"]);
        const session = (await tx.get(db.doc(`attendance_sessions/${sessionId}`))).data();
        if (session?.sessionId !== sessionId || session.teacherUid !== uid) throw new RequestError(403, "permission_denied");
        tx.delete(ref(db, sessionId));
        return { revoked: true };
    });
}

function parseProjection(input: unknown, action: "pair" | "read") {
    const value = objectInput(input, ["authorization"]).authorization;
    const prefix = action === "pair" ? "ATTENDIFY-PROJECT1" : "PROJECTION1";
    const match = typeof value === "string" ? new RegExp(`^${prefix}\\.([A-Za-z0-9][A-Za-z0-9_-]{0,127})\\.([A-Za-z0-9_-]{32})$`).exec(value) : null;
    if (!match?.[1] || !match[2]) throw new RequestError(400, "projection_invalid");
    return { sessionId: match[1], verifier: secretVerifier(`projection-${action}`, match[1], match[2]) };
}

function verifyProjection(data: FirebaseFirestore.DocumentData | undefined, sessionId: string, verifier: string,
    state: "pending" | "active", now: number) {
    if (data?.version !== 1 || data.sessionId !== sessionId || data.state !== state ||
        typeof data.teacherUid !== "string" || !data.teacherUid || !matchesVerifier(data.verifier, verifier)) {
        throw new RequestError(403, state === "pending" ? "projection_invalid" : "projection_revoked");
    }
    if (!Number.isSafeInteger(data.expiresAt) || now >= data.expiresAt ||
        (state === "pending" && (!Number.isSafeInteger(data.pairExpiresAt) || now >= data.pairExpiresAt))) {
        throw new RequestError(403, "projection_expired");
    }
    return data;
}

export async function useProjection(db: Firestore, auth: Auth, input: unknown, action: "pair" | "read") {
    const { sessionId, verifier } = parseProjection(input, action);
    const reference = ref(db, sessionId);
    const state = action === "pair" ? "pending" : "active";
    // Validate the high-entropy proof before looking up the owner in Auth. Firestore checks it again in the transaction.
    const preflight = verifyProjection((await reference.get()).data(), sessionId, verifier, state, Date.now());
    const teacher = await auth.getUser(preflight.teacherUid).catch((error: unknown) => {
        if ((error as { code?: string })?.code === "auth/user-not-found") throw new RequestError(403, "projection_revoked");
        throw error;
    });
    if (teacher.disabled || (teacher.tokensValidAfterTime && Date.parse(teacher.tokensValidAfterTime) > preflight.issuedAt)) {
        throw new RequestError(403, "projection_revoked");
    }
    const grant = action === "pair" ? newAttendanceCredential() : null;
    return db.runTransaction(async tx => {
        const snapshot = await tx.get(reference);
        const projection = verifyProjection(snapshot.data(), sessionId, verifier, state, snapshot.readTime.toMillis());
        if (projection.teacherUid !== teacher.uid || projection.issuedAt !== preflight.issuedAt) throw new RequestError(403, "projection_revoked");
        const { session, readTime } = await ownedOpenSession(tx, db, sessionId, teacher.uid);
        const finalAuthorizationAt = Math.max(readTime, Date.now());
        verifyProjection(projection, sessionId, verifier, state, finalAuthorizationAt);
        if (grant) {
            tx.update(reference, { state: "active", verifier: secretVerifier("projection-read", sessionId, grant) });
            return { authorization: `PROJECTION1.${sessionId}.${grant}`,
                expiresInSeconds: Math.floor((projection.expiresAt - finalAuthorizationAt) / 1000) };
        }
        const course = await tx.get(db.doc(`courses/${documentId(session.courseId)}`));
        const section = session.sectionId ? await tx.get(db.doc(`course_sections/${documentId(session.sectionId)}`)) : null;
        const packet = await issueAttendanceCredential(tx, db, session, readTime, null);
        verifyProjection(projection, sessionId, verifier, state, packet.serverTime);
        return {
            sessionId, generation: packet.generation, qrPayload: packet.qrPayload,
            credentialExpiresAt: packet.credentialExpiresAt, nextRefreshAt: packet.nextRefreshAt,
            sessionExpiresAt: packet.sessionExpiresAt, sessionStartedAt: packet.sessionStartedAt, serverTime: packet.serverTime,
            projectionExpiresAt: projection.expiresAt as number,
            courseName: typeof course.get("name") === "string" ? course.get("name") as string : null,
            courseCode: typeof course.get("code") === "string" ? course.get("code") as string : null,
            sectionName: typeof section?.get("name") === "string" ? section.get("name") as string : null,
        };
    });
}
