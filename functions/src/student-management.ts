type StudentAuth = { getUser(uid: string): Promise<{ disabled: boolean; email?: string }> };
import { FieldValue, type Firestore, type Transaction } from "firebase-admin/firestore";
import { accountPolicy, documentId, objectInput, registrationInput, RequestError, requireActive } from "./policy";

export type StudentAction = "approve" | "reject" | "activate" | "deactivate";

export async function validateStudent(tx: Transaction, db: Firestore, auth: StudentAuth, uid: string,
    account: FirebaseFirestore.DocumentData, profile: FirebaseFirestore.DocumentData) {
    if (profile.userId !== uid || account.id !== uid || account.role !== "student") {
        throw new RequestError(409, "student_identity_invalid");
    }
    const input = registrationInput({
        name: account.name, studentId: profile.studentId, departmentId: profile.departmentId,
        year: profile.year, semester: profile.semester,
    });
    const department = await tx.get(db.doc(`departments/${input.departmentId}`));
    if (department.get("id") !== input.departmentId || department.get("status") === "archived") {
        throw new RequestError(409, "invalid_department");
    }
    const identity = await auth.getUser(uid).catch((error: unknown) => {
        const code = error && typeof error === "object" && "code" in error ? error.code : undefined;
        throw new RequestError(code === "auth/user-not-found" ? 409 : 503, "student_auth_unavailable");
    });
    if (identity.disabled || !identity.email || identity.email !== account.email) {
        throw new RequestError(409, "student_auth_inconsistent");
    }
    const reservation = db.doc(`registration_ids/${Buffer.from(input.studentId).toString("base64url")}`);
    const reserved = await tx.get(reservation);
    const matches = await tx.get(db.collection("students").where("studentId", "==", input.studentId).limit(2));
    if ((reserved.exists && reserved.get("uid") !== uid) || matches.docs.some(doc => doc.id !== uid)) {
        throw new RequestError(409, "student_id_in_use");
    }
    return { input, reservation };
}

export async function transitionStudent(tx: Transaction, db: Firestore, auth: StudentAuth,
    actorUid: string, uid: string, action: StudentAction, timestampFactory = () => FieldValue.serverTimestamp()) {
    requireActive((await tx.get(db.doc(`users/${actorUid}`))).data(), actorUid, ["admin"]);
    const target = db.doc(`users/${uid}`);
    const account = (await tx.get(target)).data();
    const policy = accountPolicy(account, uid);
    if (policy.role !== "student" || !account) throw new RequestError(403, "student_role_required");
    const profile = (await tx.get(db.doc(`students/${uid}`))).data();
    if (!profile || profile.userId !== uid) throw new RequestError(409, "student_identity_invalid");
    const destination = action === "approve" || action === "activate" ? "active" : "inactive";
    const source = action === "approve" || action === "reject" ? "pending" :
        action === "activate" ? "inactive" : "active";
    if (policy.status === destination && account.lastStudentAction === action) {
        return { uid, status: destination };
    }
    if (policy.status !== source) throw new RequestError(409, "account_status_conflict");
    if (action === "activate" && (account.rejectedAt || !account.deactivatedAt ||
        account.lastStudentAction !== "deactivate")) {
        throw new RequestError(409, "student_review_required");
    }
    const verified = destination === "active" ? await validateStudent(tx, db, auth, uid, account, profile) : null;
    const timestamp = timestampFactory();
    const metadata = {
        approve: { approvedAt: timestamp, approvedByUid: actorUid },
        reject: { rejectedAt: timestamp, rejectedByUid: actorUid },
        activate: { activatedAt: timestamp, activatedByUid: actorUid },
        deactivate: { deactivatedAt: timestamp, deactivatedByUid: actorUid },
    }[action];
    if (verified) tx.set(verified.reservation, { uid }, { merge: true });
    tx.update(target, { status: destination, lastStudentAction: action, statusChangedAt: timestamp,
        updatedAt: timestamp, updatedByUid: actorUid, ...metadata });
    return { uid, status: destination };
}

export async function studentLifecycle(db: Firestore, auth: StudentAuth, actorUid: string, input: unknown) {
    const body = objectInput(input, ["studentUid", "action"]);
    const uid = documentId(body.studentUid);
    if (!["approve", "reject", "activate", "deactivate"].includes(String(body.action))) {
        throw new RequestError(400, "invalid_input");
    }
    return db.runTransaction(tx => transitionStudent(tx, db, auth, actorUid, uid, body.action as StudentAction));
}

export async function editStudent(tx: Transaction, db: Firestore, auth: StudentAuth, actorUid: string, input: unknown, timestampFactory = () => FieldValue.serverTimestamp()) {
    const body = objectInput(input, ["studentUid", "revision", "name", "studentId", "departmentId", "year", "semester"]);
    const uid = documentId(body.studentUid);
    const revision = body.revision;
    if (!Number.isSafeInteger(revision) || Number(revision) < 0) throw new RequestError(400, "invalid_input");
    const fields = registrationInput(Object.fromEntries(["name", "studentId", "departmentId", "year", "semester"]
        .map(field => [field, body[field]])));
    requireActive((await tx.get(db.doc(`users/${actorUid}`))).data(), actorUid, ["admin"]);
    const target = db.doc(`users/${uid}`);
    const student = db.doc(`students/${uid}`);
    const account = (await tx.get(target)).data();
    const prior = (await tx.get(student)).data();
    if (!account || !prior) throw new RequestError(404, "student_not_found");
    if ((account.studentRevision ?? 0) !== revision) throw new RequestError(409, "student_changed");
    const { name, ...academic } = fields;
    const verified = await validateStudent(tx, db, auth, uid, { ...account, name }, { ...prior, ...academic });
    const enrollments = await tx.get(db.collection("student_course_enrollments")
        .where("studentUid", "==", uid).where("status", "==", "active").limit(501));
    if (enrollments.size > 500) throw new RequestError(409, "student_scope_too_large");
    if (prior.departmentId !== academic.departmentId || prior.year !== academic.year || prior.semester !== academic.semester) {
        for (const enrollment of enrollments.docs) {
            const course = await tx.get(db.doc(`courses/${documentId(enrollment.get("courseId"))}`));
            if (course.get("departmentId") !== academic.departmentId ||
                course.get("year") !== academic.year || course.get("semester") !== academic.semester) {
                throw new RequestError(409, "active_enrollment_conflict");
            }
        }
    }
    const priorId = typeof prior.studentId === "string" ? prior.studentId : "";
    const oldReservation = priorId ? db.doc(`registration_ids/${Buffer.from(priorId).toString("base64url")}`) : null;
    if (oldReservation) {
        const reserved = await tx.get(oldReservation);
        if (reserved.exists && reserved.get("uid") !== uid) throw new RequestError(409, "student_identity_invalid");
    }
    const now = timestampFactory();
    tx.set(verified.reservation, { uid }, { merge: true });
    if (oldReservation) tx.set(oldReservation, { uid }, { merge: true });
    tx.update(student, { ...academic, updatedAt: now, updatedByUid: actorUid });
    tx.update(target, { name, studentRevision: Number(revision) + 1, updatedAt: now, updatedByUid: actorUid });
    // Historical reservations remain attached to this UID so corrections cannot transfer an old identifier.
    return { uid, revision: Number(revision) + 1 };
}
