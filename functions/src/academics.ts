import { createHash } from "node:crypto";
import type { DocumentData, Firestore, Transaction } from "firebase-admin/firestore";
import { documentId, objectInput, RequestError, requireActive } from "./policy";

// Academic contract v1: SHA-256 of the JSON tuple, with null for sectionless assignments.
function relationshipKey(...scope: (string | null)[]) {
    return createHash("sha256").update(JSON.stringify(scope)).digest("hex");
}

export async function requireTeachingAssignment(tx: Transaction, db: Firestore, uid: string,
    courseId: string, periodId: string, sectionId: string | null) {
    const key = relationshipKey(uid, courseId, periodId, sectionId);
    const assignment = (await tx.get(db.doc(`teacher_course_assignments/${key}`))).data();
    if (assignment?.id !== key || assignment.academicVersion !== 1 || assignment.status !== "active" ||
        assignment.teacherUid !== uid || assignment.courseId !== courseId ||
        assignment.academicPeriodId !== periodId || assignment.sectionId !== sectionId) {
        throw new RequestError(403, "teaching_assignment_required");
    }
}

// Call after reading and validating the open session, before any ATT-06 transaction writes.
export async function requireEnrollmentEligibility(tx: Transaction, db: Firestore, uid: string, session: DocumentData) {
    const [account, profile] = await tx.getAll(db.doc(`users/${uid}`), db.doc(`students/${uid}`));
    if (account?.get("id") !== uid || account.get("status") !== "active" ||
        account.get("role") !== "student" || profile?.get("userId") !== uid) {
        throw new RequestError(403, "student_inactive");
    }
    let courseId: string;
    let periodId: string;
    let sectionId: string | null;
    try {
        courseId = documentId(session.courseId);
        periodId = documentId(session.academicPeriodId);
        sectionId = session.sectionId === null ? null : documentId(session.sectionId);
    } catch {
        throw new RequestError(409, "session_academic_scope_unavailable");
    }
    const key = relationshipKey(uid, courseId, periodId);
    const [enrollment, period] = await tx.getAll(db.doc(`student_course_enrollments/${key}`), db.doc(`academic_periods/${periodId}`));
    if (period?.get("id") !== periodId || period.get("status") !== "active" ||
        !Number.isSafeInteger(period.get("startsAt")) || !Number.isSafeInteger(period.get("endsAt")) ||
        session.startedAt < period.get("startsAt") || session.expiresAt > period.get("endsAt")) {
        throw new RequestError(409, "academic_period_unavailable");
    }
    const data = enrollment?.data();
    if (data?.id !== key || data.academicVersion !== 1 || data.studentUid !== uid ||
        data.courseId !== courseId || data.academicPeriodId !== periodId || data.departmentId !== session.departmentId) {
        throw new RequestError(403, "enrollment_required");
    }
    if (data.status !== "active") throw new RequestError(403, "enrollment_inactive");
    if (data.sectionId !== sectionId) throw new RequestError(403, "enrollment_section_mismatch");
    return { enrollmentId: key };
}

export async function academicRelationships(db: Firestore, uid: string, input: unknown) {
    const raw = objectInput(input, ["after"]).after;
    const after = raw === null ? null : documentId(raw);
    return db.runTransaction(async tx => {
        const { role } = requireActive((await tx.get(db.doc(`users/${uid}`))).data(), uid, ["student", "teacher"]);
        const collection = role === "student" ? "student_course_enrollments" : "teacher_course_assignments";
        const base = db.collection(collection).where(`${role}Uid`, "==", uid).orderBy("__name__");
        const snapshot = await tx.get((after ? base.startAfter(after) : base).limit(51));
        const records = snapshot.docs.slice(0, 50);
        const parents = new Map<string, Promise<DocumentData | undefined>>();
        function parent(collection: string, id: string) {
            const path = `${collection}/${id}`;
            const cached = parents.get(path);
            if (cached) return cached;
            const pending = tx.get(db.doc(path)).then(doc => doc.data());
            parents.set(path, pending);
            return pending;
        }
        const relationships = await Promise.all(records.map(async doc => {
            const data = doc.data();
            const courseId = documentId(data.courseId);
            const departmentId = documentId(data.departmentId);
            const academicPeriodId = documentId(data.academicPeriodId);
            const sectionId = data.sectionId === null ? null : documentId(data.sectionId);
            const [department, course, period, section] = await Promise.all([
                parent("departments", departmentId), parent("courses", courseId), parent("academic_periods", academicPeriodId),
                sectionId ? parent("course_sections", sectionId) : null,
            ]);
            if (data.id !== doc.id || data.academicVersion !== 1 || department?.id !== departmentId ||
                course?.id !== courseId || course.departmentId !== departmentId || period?.id !== academicPeriodId ||
                (sectionId && (section?.id !== sectionId || section.departmentId !== departmentId ||
                    section.courseId !== courseId || section.academicPeriodId !== academicPeriodId))) {
                throw new RequestError(409, "academic_relationship_unavailable");
            }
            return {
                id: doc.id, status: data.status,
                department: { id: departmentId, name: department.name, status: department.status ?? "legacy" },
                course: { id: courseId, name: course.name, status: course.status ?? "legacy", departmentId, year: course.year, semester: course.semester },
                period: { id: academicPeriodId, name: period.name, startsAt: period.startsAt, endsAt: period.endsAt, status: period.status },
                section: sectionId ? { id: sectionId, name: section?.name, status: section?.status } : null,
            };
        }));
        return { relationships, next: snapshot.size > 50 ? records.at(-1)!.id : null };
    }, { readOnly: true });
}
