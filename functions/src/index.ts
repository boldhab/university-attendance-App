import { studentLifecycle } from "./student-management";
import { attendanceReport } from "./report-endpoint";
import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type DecodedIdToken } from "firebase-admin/auth";
import { FieldValue, getFirestore, type Firestore } from "firebase-admin/firestore";
import { onRequest } from "firebase-functions/v2/https";
import { createProjection, revokeProjection, teacherCredential, useProjection } from "./projection";
import { recordAttendance } from "./attendance";
import { academicRelationships } from "./academics";
import { startSession, closeSession, teacherSessionState } from "./sessions";
import { writeAuditLog, writeAuditLogInTransaction } from "./audit";
import {
    CorrectionError,
    listAttendanceCorrections as listCorrections,
    overrideAttendanceCorrection as overrideCorrection,
    requestAttendanceCorrection as requestCorrection,
    reviewAttendanceCorrection as reviewCorrection,
} from "./corrections";
import {
    accountPolicy,
    assertDemoEnvironment,
    documentId,
    objectInput,
    registrationInput,
    RequestError,
    requireActive,
    roles,
} from "./policy";

interface Caller {
    token: DecodedIdToken;
    email: string | undefined;
}

function post(operation: (db: Firestore, caller: Caller, body: unknown) => Promise<object>) {
    return onRequest({ region: "us-central1" }, async (request, response) => {
        response.set("Cache-Control", "no-store");
        try {
            assertDemoEnvironment(process.env);
            if (request.method !== "POST") {
                response.set("Allow", "POST");
                throw new RequestError(405, "method_not_allowed");
            }
            const bearer = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? "")?.[1];
            if (!bearer) throw new RequestError(401, "authentication_required");
            const app = getApps()[0] ?? initializeApp({ projectId: "demo-attendify" });
            const auth = getAuth(app);
            let token: DecodedIdToken;
            let email: string | undefined;
            try {
                token = await auth.verifyIdToken(bearer, true);
                if (token.uid.includes("/") || token.uid === "." || token.uid === "..") {
                    throw new Error("invalid uid");
                }
                const account = await auth.getUser(token.uid);
                if (account.disabled) throw new Error("disabled");
                email = account.email;
            } catch {
                throw new RequestError(401, "invalid_authentication");
            }
            if (!request.is("application/json") || request.rawBody.length > 4096) {
                throw new RequestError(400, "invalid_input");
            }
            response.status(200).json(await operation(getFirestore(app), { token, email }, request.body));
        } catch (error) {
            if (error instanceof RequestError) {
                response.status(error.status).json({ error: error.code });
            } else {
                console.error({ event: "attendify_request_failed", operation: operation.name || "account" });
                response.status(500).json({ error: "internal_error" });
            }
        }
    });
}

export const accountContext = post(async (db, { token }, input) => {
    objectInput(input, []);
    const profile = await db.doc(`users/${token.uid}`).get();
    return { uid: token.uid, ...accountPolicy(profile.data(), token.uid) };
});

export const activeContext = post(async (db, { token }, input) => {
    objectInput(input, []);
    const profile = await db.doc(`users/${token.uid}`).get();
    return { uid: token.uid, ...requireActive(profile.data(), token.uid, roles) };
});

export const registerStudent = post(async (db, { token, email }, input) => {
    const { name, ...student } = registrationInput(input);
    if (!email || token.firebase.sign_in_provider !== "password") {
        throw new RequestError(403, "password_account_required");
    }
    const userRef = db.doc(`users/${token.uid}`);
    const studentRef = db.doc(`students/${token.uid}`);
    const deptRef = db.doc(`departments/${student.departmentId}`);
    // The index entry serializes reservations of the same academic identifier.
    // Encoding preserves exact case and avoids separators in the document path.
    const key = Buffer.from(student.studentId, "utf8").toString("base64url");
    const reservation = db.doc(`registration_ids/${key}`);
    return db.runTransaction(async transaction => {
        const [user, prior, dept, reserved] = await transaction.getAll(userRef, studentRef, deptRef, reservation);
        if (!user || !prior || !dept || !reserved) throw new Error("incomplete transaction read");
        if (user.exists || prior.exists) {
            const existing = user.data();
            const profile = prior.data();
            if (existing?.id === token.uid && existing.role === "student" &&
                existing.status === "pending" && existing.name === name &&
                profile?.userId === token.uid &&
                Object.entries(student).every(([field, value]) => profile[field] === value)) {
                return { uid: token.uid, status: "pending" };
            }
            throw new RequestError(409, "profile_conflict");
        }
        if (!dept.exists || dept.get("id") !== student.departmentId || dept.get("status") === "archived" ||
            typeof dept.get("name") !== "string" || !dept.get("name").trim()) {
            throw new RequestError(400, "unknown_department");
        }
        const matchingStudents = await transaction.get(db.collection("students").where("studentId", "==", student.studentId).limit(1));
        if (reserved.exists || !matchingStudents.empty) throw new RequestError(409, "student_id_in_use");

        const createdAt = FieldValue.serverTimestamp();
        transaction.create(userRef, { id: token.uid, name, email, role: "student", status: "pending", createdAt });
        transaction.create(studentRef, { ...student, userId: token.uid, createdAt });
        transaction.create(reservation, { uid: token.uid, createdAt });
        return { uid: token.uid, status: "pending" };
    });
});

export const manageStudentLifecycle = post(async (db, { token }, input) => {
    const result = await studentLifecycle(db, getAuth(), token.uid, input);
    const body = typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {};
    await writeAuditLog(db, {
        actorUid: token.uid,
        actorRole: "ADMIN",
        action: `STUDENT_LIFECYCLE_${String(body.action ?? "MUTATE").toUpperCase()}`,
        targetType: "user",
        targetId: String(body.studentUid ?? "unknown"),
        summary: { action: body.action ?? null },
    });
    return result;
});

export const approveStudent = post(async (db, { token }, input) => {
    const body = objectInput(input, ["studentUid"]);
    const result = await studentLifecycle(db, getAuth(), token.uid, {
        studentUid: body.studentUid,
        action: "approve",
    });
    await writeAuditLog(db, {
        actorUid: token.uid,
        actorRole: "ADMIN",
        action: "USER_APPROVED",
        targetType: "user",
        targetId: String(body.studentUid),
        summary: { role: "student" },
    });
    return result;
});

// Rejection and deactivation retain the account, academic reservation and attendance history.
export const deactivateAccount = post(async (db, { token }, input) => {
    const body = objectInput(input, ["targetUid", "expectedStatus"]);
    const targetUid = documentId(body.targetUid);
    const expected = body.expectedStatus;
    if (expected !== "active" && expected !== "pending") {
        throw new RequestError(400, "invalid_input");
    }

    const targetProfile = await db.doc(`users/${targetUid}`).get();
    if (targetProfile.get("role") === "student") {
        const action = expected === "pending" ? "reject" : "deactivate";
        const result = await studentLifecycle(db, getAuth(), token.uid, {
            studentUid: targetUid,
            action,
        });
        await writeAuditLog(db, {
            actorUid: token.uid,
            actorRole: "ADMIN",
            action: `USER_${action.toUpperCase()}`,
            targetType: "user",
            targetId: targetUid,
            summary: { role: "student", expectedStatus: expected },
        });
        return result;
    }

    const actor = db.doc(`users/${token.uid}`);
    const target = db.doc(`users/${targetUid}`);
    return db.runTransaction(async transaction => {
        requireActive((await transaction.get(actor)).data(), token.uid, ["admin"]);
        if (token.uid === targetUid) throw new RequestError(403, "permission_denied");
        const policy = accountPolicy((await transaction.get(target)).data(), targetUid);
        if (policy.role === "admin" || (expected === "pending" && policy.role !== "student")) {
            throw new RequestError(403, "permission_denied");
        }
        if (policy.status === "inactive") return { uid: targetUid, status: "inactive" };
        if (policy.status !== expected) throw new RequestError(409, "account_status_conflict");

        transaction.update(target, { status: "inactive", statusChangedAt: FieldValue.serverTimestamp() });
        writeAuditLogInTransaction(transaction, db, {
            actorUid: token.uid,
            actorRole: "ADMIN",
            action: "USER_DEACTIVATED",
            targetType: "user",
            targetId: targetUid,
            summary: { role: policy.role, previousStatus: policy.status },
        });
        return { uid: targetUid, status: "inactive" };
    });
});

// Public registration needs the department catalogue before creating an Auth user.
export const registrationDepartments = onRequest({ region: "us-central1" }, async (request, response) => {
    response.set("Cache-Control", "no-store");
    try {
        assertDemoEnvironment(process.env);
        if (request.method !== "GET") {
            response.set("Allow", "GET");
            throw new RequestError(405, "method_not_allowed");
        }
        const app = getApps()[0] ?? initializeApp({ projectId: "demo-attendify" });
        const departments = await getFirestore(app).collection("departments").get();
        response.json({ departments: departments.docs.flatMap(doc => {
            const name: unknown = doc.get("name");
            return typeof name === "string" && doc.get("status") !== "archived" ? [{ id: doc.id, name }] : [];
        }) });
    } catch (error) {
        if (error instanceof RequestError) response.status(error.status).json({ error: error.code });
        else response.status(500).json({ error: "internal_error" });
    }
});

export const startAttendanceSession = post((db, { token }, body) => startSession(db, token.uid, body));
export const closeAttendanceSession = post((db, { token }, body) => closeSession(db, token.uid, body));
export const attendanceSessionState = post((db, { token }, body) => teacherSessionState(db, token.uid, body));

export const academicContext = post((db, { token }, body) => academicRelationships(db, token.uid, body));

export const recordStudentAttendance = post((db, { token }, body) => recordAttendance(db, token.uid, body));

export const readAttendanceReport = post((db, { token }, body) => attendanceReport(db, token.uid, body));

function correctionPost(
    fn: (db: Firestore, uid: string, body: Record<string, unknown>) => Promise<object>
) {
    return post(async (db, { token }, body) => {
        try {
            const payload = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
            return await fn(db, token.uid, payload);
        } catch (error) {
            if (error instanceof CorrectionError) {
                throw new RequestError(error.statusCode, error.message);
            }
            throw error;
        }
    });
}

export const requestAttendanceCorrection = correctionPost(requestCorrection);
export const reviewAttendanceCorrection = correctionPost(reviewCorrection);
export const listAttendanceCorrections = correctionPost(listCorrections);
export const overrideAttendanceCorrection = correctionPost(overrideCorrection);


export const attendanceDisplayCredential = post((db, { token }, body) => teacherCredential(db, token.uid, body));
export const createAttendanceProjection = post((db, { token }, body) => createProjection(db, token.uid, body));
export const revokeAttendanceProjection = post((db, { token }, body) => revokeProjection(db, token.uid, body));

function projectionOperation(action: "pair" | "read") {
    return onRequest({ region: "us-central1" }, async (request, response) => {
        response.set("Cache-Control", "no-store");
        try {
            assertDemoEnvironment(process.env);
            if (request.method !== "POST") {
                response.set("Allow", "POST");
                throw new RequestError(405, "method_not_allowed");
            }
            if (!request.is("application/json") || request.rawBody.length > 1024) {
                throw new RequestError(400, "invalid_input");
            }
            const app = getApps()[0] ?? initializeApp({ projectId: "demo-attendify" });
            response.json(await useProjection(getFirestore(app), getAuth(app), request.body, action));
        } catch (error) {
            if (error instanceof RequestError) response.status(error.status).json({ error: error.code });
            else {
                console.error({ event: "attendify_projection_failed", action });
                response.status(500).json({ error: "service_unavailable" });
            }
        }
    });
}
export const exchangeAttendanceProjection = projectionOperation("pair");
export const readAttendanceProjection = projectionOperation("read");
