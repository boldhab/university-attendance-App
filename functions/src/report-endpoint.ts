import type { Firestore } from "firebase-admin/firestore";
import { documentId, objectInput, RequestError, requireActive, roles } from "./policy";
import { loadAttendanceReport, ReportScopeError, type ReportReader } from "./reports";

export async function attendanceReport(db: Firestore, uid: string, input: unknown) {
    const body = objectInput(input, ["courseId", "periodId", "sessionId"]);
    const scope = {
        courseId: body.courseId === null ? undefined : documentId(body.courseId),
        periodId: body.periodId === null ? undefined : documentId(body.periodId),
        sessionId: body.sessionId === null ? undefined : documentId(body.sessionId),
    };
    try {
        return await db.runTransaction(async tx => {
            const actor = await tx.get(db.doc(`users/${uid}`));
            const { role } = requireActive(actor.data(), uid, roles);
            const reader: ReportReader = {
                async find(collection, filters, limit) {
                    let query: FirebaseFirestore.Query = db.collection(collection);
                    for (const [field, operator, value] of filters) query = query.where(field, operator, value);
                    return (await tx.get(query.limit(limit))).docs;
                },
                async get(collection, ids) {
                    if (!ids.length) return [];
                    return (await tx.getAll(...ids.map(id => db.collection(collection).doc(id)))).filter(row => row.exists);
                },
            };
            return loadAttendanceReport(reader, { role, uid }, scope, actor.readTime.toMillis());
        }, { readOnly: true });
    } catch (error) {
        if (error instanceof ReportScopeError) throw new RequestError(
            error.code === "report_scope_denied" ? 403 : 422, error.code);
        throw error;
    }
}
