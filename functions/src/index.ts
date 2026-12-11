import { getApps, initializeApp } from "firebase-admin/app";
import { getAuth, type DecodedIdToken } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { onRequest } from "firebase-functions/v2/https";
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
                console.error("Attendify request failed");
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
        if (!dept.exists) throw new RequestError(400, "unknown_department");
        const matchingStudents = await transaction.get(db.collection("students").where("studentId", "==", student.studentId).limit(1));
        if (reserved.exists || !matchingStudents.empty) throw new RequestError(409, "student_id_in_use");

        transaction.create(userRef, { id: token.uid, name, email, role: "student", status: "pending" });
        transaction.create(studentRef, { ...student, userId: token.uid });
        transaction.create(reservation, { uid: token.uid });
        return { uid: token.uid, status: "pending" };
    });
});

export const approveStudent = post(async (db, { token }, input) => {
    const body = objectInput(input, ["studentUid"]);
    const targetUid = documentId(body.studentUid);
    const actor = db.doc(`users/${token.uid}`);
    const target = db.doc(`users/${targetUid}`);
    const student = db.doc(`students/${targetUid}`);
    return db.runTransaction(async transaction => {
        const [admin, account, profile] = await transaction.getAll(actor, target, student);
        requireActive(admin?.data(), token.uid, ["admin"]);
        const policy = accountPolicy(account?.data(), targetUid);
        if (policy.role !== "student" || policy.status === "inactive" || profile?.data()?.userId !== targetUid) {
            throw new RequestError(409, "student_not_approvable");
        }
        if (policy.status === "pending") transaction.update(target, { status: "active" });
        return { uid: targetUid, status: "active" };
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
            return typeof name === "string" ? [{ id: doc.id, name }] : [];
        }) });
    } catch (error) {
        if (error instanceof RequestError) response.status(error.status).json({ error: error.code });
        else response.status(500).json({ error: "internal_error" });
    }
});
