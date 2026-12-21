import { academicMatch, attendanceStatuses, calculateSessions, EnrollmentInput, Opportunity, RecordInput, SessionInput, summarize } from "./report-policy";

type Value = string | number | string[];
type Filter = readonly [string, "==" | "in" | ">=" | "<", Value];
type Row = { id: string; get(field: string): unknown };
export type ReportReader = {
    find(collection: string, filters: readonly Filter[], limit: number): Promise<Row[]>;
    get(collection: string, ids: string[]): Promise<Row[]>;
};
export type ReportScope = {
    courseId?: string; departmentId?: string; periodId?: string; sectionId?: string;
    sessionId?: string; from?: number; to?: number;
    sessionIds?: string[]; studentUid?: string;
};
type Actor = { role: "student" | "teacher" | "admin"; uid: string };

export class ReportScopeError extends Error {
    constructor(readonly code: "report_scope_too_large" | "report_scope_denied") { super(code); }
}
const sessionLimit = 300;
const rowLimit = 5000;
const text = (value: unknown) => typeof value === "string" && value.length > 0 ? value : null;
const integer = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) ? value : null;
const identifier = (value: unknown) => typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(value) ? value : null;

function timestamp(value: unknown) {
    if (value && typeof value === "object" && "toMillis" in value && typeof value.toMillis === "function") {
        return integer(value.toMillis());
    }
    return null;
}

function sessionInput(row: Row): SessionInput {
    const raw = row.get("sectionId");
    return {
        id: row.id, courseId: identifier(row.get("courseId")), departmentId: identifier(row.get("departmentId")),
        academicPeriodId: identifier(row.get("academicPeriodId")), sectionId: raw === null ? null : identifier(raw) ?? undefined,
        startedAt: integer(row.get("startedAt")), expiresAt: integer(row.get("expiresAt")), closedAt: integer(row.get("closedAt")),
        status: text(row.get("status")) ?? "", verified: row.get("sessionId") === row.id && row.get("lifecycleVersion") === 1 &&
            identifier(row.get("teacherUid")) !== null,
    };
}

function enrollmentInput(row: Row): EnrollmentInput | null {
    const [studentUid, courseId, departmentId, academicPeriodId] = ["studentUid", "courseId", "departmentId", "academicPeriodId"]
        .map(key => identifier(row.get(key)));
    if (!studentUid || !courseId || !departmentId || !academicPeriodId) return null;
    const rawSection = row.get("sectionId");
    const sectionId = identifier(rawSection);
    const startsAt = timestamp(row.get("createdAt"));
    const status = row.get("status");
    const endsAt = status === "withdrawn" ? timestamp(row.get("statusChangedAt")) : null;
    return {
        studentUid, courseId, departmentId, academicPeriodId, sectionId, startsAt, endsAt,
        verified: row.get("academicVersion") === 1 && row.get("id") === row.id &&
            (rawSection === null || sectionId !== null) && startsAt !== null && startsAt > 0 &&
            (status === "active" || (endsAt !== null && endsAt >= startsAt)),
    };
}

function recordInput(row: Row): RecordInput {
    const uid = identifier(row.get("studentUid"));
    const alias = row.get("studentId");
    return { sessionId: identifier(row.get("sessionId")) ?? "", studentUid: alias === undefined || uid === alias ? uid : null,
        status: text(row.get("status")) ?? "", timestamp: integer(row.get("timestamp")) };
}

async function findBounded(reader: ReportReader, collection: string, filters: readonly Filter[], limit: number) {
    const rows = await reader.find(collection, filters, limit + 1);
    if (rows.length > limit) throw new ReportScopeError("report_scope_too_large");
    return rows;
}
async function findByIds(reader: ReportReader, collection: string, field: string, ids: string[], limit: number, additional: readonly Filter[] = []) {
    const rows: Row[] = [];
    const unique = [...new Set(ids)];
    // Sequential bounded batches prevent oversized queries and limit fan-out.
    for (let offset = 0; offset < unique.length; offset += 30) {
        rows.push(...await findBounded(reader, collection, [[field, "in", unique.slice(offset, offset + 30)], ...additional], limit - rows.length));
    }
    return rows;
}

function scopeMatches(row: Row, scope: ReportScope) {
    const date = integer(row.get("date"));
    return (!scope.courseId || row.get("courseId") === scope.courseId) &&
        (!scope.periodId || row.get("academicPeriodId") === scope.periodId) &&
        (!scope.departmentId || row.get("departmentId") === scope.departmentId) &&
        (!scope.sectionId || row.get("sectionId") === scope.sectionId) &&
        (scope.from === undefined || (date !== null && date >= scope.from)) &&
        (scope.to === undefined || (date !== null && date < scope.to));
}

export async function loadAttendanceReport(reader: ReportReader, actor: Actor, scope: ReportScope, asOf: number,
    includeDetails = true) {
    const student = actor.role === "student";
    if ((scope.sessionIds || scope.studentUid) && actor.role !== "admin") throw new ReportScopeError("report_scope_denied");
    if (scope.sessionId && student) throw new ReportScopeError("report_scope_denied");
    const historyRows = student
        ? await findBounded(reader, "attendance_records", [["studentUid", "==", actor.uid]], rowLimit)
        : [];
    const ownHistory = historyRows.map(row => ({ row, record: recordInput(row) }));
    const ownHistoryIds = new Set(ownHistory.map(({ record }) => record.sessionId).filter(Boolean));
    const suppliedEnrollments = student
        ? await findBounded(reader, "student_course_enrollments", [["studentUid", "==", actor.uid]], rowLimit)
        : [];
    const ownEnrollments = suppliedEnrollments.map(enrollmentInput).filter(item => item !== null);
    let sessionRows: Row[];
    if (scope.sessionIds) {
        sessionRows = await reader.get("attendance_sessions", scope.sessionIds);
    } else if (scope.sessionId) {
        sessionRows = await reader.get("attendance_sessions", [scope.sessionId]);
        if (!sessionRows.length || (actor.role === "teacher" &&
            (sessionRows[0]?.get("lifecycleVersion") !== 1 || sessionRows[0]?.get("teacherUid") !== actor.uid))) {
            throw new ReportScopeError("report_scope_denied");
        }
    } else if (student) {
        const courses = ownEnrollments.filter(enrollment => !scope.courseId || enrollment.courseId === scope.courseId)
            .map(enrollment => enrollment.courseId);
        const byCourse = await findByIds(reader, "attendance_sessions", "courseId", courses, sessionLimit,
            scope.periodId ? [["academicPeriodId", "==", scope.periodId]] : []);
        const known = new Set(byCourse.map(row => row.id));
        const historyIds = [...ownHistoryIds].filter(id => !known.has(id));
        if (historyIds.length + byCourse.length > sessionLimit) throw new ReportScopeError("report_scope_too_large");
        sessionRows = [...byCourse, ...await reader.get("attendance_sessions", historyIds)];
    } else {
        const filters: Filter[] = [];
        if (actor.role === "teacher") {
            filters.push(["teacherUid", "==", actor.uid], ["lifecycleVersion", "==", 1]);
            if (scope.courseId) filters.push(["courseId", "==", scope.courseId]);
            if (scope.periodId) filters.push(["academicPeriodId", "==", scope.periodId]);
        }
        else if (scope.from !== undefined && scope.to !== undefined) {
            filters.push(["date", ">=", scope.from], ["date", "<", scope.to]);
            if (scope.sectionId) filters.push(["sectionId", "==", scope.sectionId]);
            else if (scope.courseId) filters.push(["courseId", "==", scope.courseId]);
            else if (scope.periodId) filters.push(["academicPeriodId", "==", scope.periodId]);
            else if (scope.departmentId) filters.push(["departmentId", "==", scope.departmentId]);
        }
        else if (scope.courseId) filters.push(["courseId", "==", scope.courseId]);
        else if (scope.periodId) filters.push(["academicPeriodId", "==", scope.periodId]);
        sessionRows = await findBounded(reader, "attendance_sessions", filters, sessionLimit);
    }
    const matchingSessions = sessionRows.filter(row => scopeMatches(row, scope));
    const selected = matchingSessions.map(sessionInput).filter(session => !student || ownHistoryIds.has(session.id) ||
        ownEnrollments.some(enrollment => academicMatch(session, enrollment) ||
            (session.courseId === enrollment.courseId && !session.academicPeriodId)));
    const periodIds = [...new Set(selected.map(session => session.academicPeriodId).filter(id => id !== null))];
    const courseIds = [...new Set(selected.map(session => session.courseId).filter(id => id !== null))];
    const departmentIds = [...new Set(selected.map(session => session.departmentId).filter(id => id !== null))];
    const sectionIds = [...new Set(selected.map(session => session.sectionId).filter(id => typeof id === "string"))];
    const [periodRows, courseRows, departmentRows, sectionRows] = await Promise.all([
        reader.get("academic_periods", periodIds), reader.get("courses", courseIds),
        reader.get("departments", departmentIds), reader.get("course_sections", sectionIds),
    ]);
    const periods = new Map(periodRows.map(row => [row.id, row]));
    const courses = new Map(courseRows.map(row => [row.id, row]));
    const departments = new Map(departmentRows.map(row => [row.id, row]));
    const sections = new Map(sectionRows.map(row => [row.id, row]));
    for (const session of selected) {
        const period = session.academicPeriodId ? periods.get(session.academicPeriodId) : undefined;
        const start = integer(period?.get("startsAt"));
        const end = integer(period?.get("endsAt"));
        const course = courses.get(session.courseId ?? "");
        const department = departments.get(session.departmentId ?? "");
        const section = sections.get(session.sectionId ?? "");
        const matchingSection = session.sectionId === null ? course?.get("sectionRequired") !== true :
            section?.get("id") === session.sectionId && section?.get("courseId") === session.courseId &&
            section?.get("departmentId") === session.departmentId && section?.get("academicPeriodId") === session.academicPeriodId;
        session.verified &&= course?.get("id") === session.courseId && course?.get("departmentId") === session.departmentId &&
            department?.get("id") === session.departmentId && matchingSection &&
            ["active", "closed", "archived"].some(status => status === period?.get("status")) && period?.get("id") === session.academicPeriodId && period?.get("academicVersion") === 1 &&
            session.sectionId !== undefined && session.courseId !== null && session.departmentId !== null &&
            start !== null && end !== null && session.startedAt !== null && session.expiresAt !== null &&
            session.startedAt >= start && session.expiresAt <= end;
    }

    const rawEnrollments = student ? ownEnrollments :
        (await findByIds(reader, "student_course_enrollments", "courseId", courseIds, rowLimit))
            .map(enrollmentInput).filter(item => item !== null);
    if (selected.length * rawEnrollments.length > 60_000) throw new ReportScopeError("report_scope_too_large");
    const records = (await findByIds(reader, "attendance_records", "sessionId", selected.map(session => session.id), rowLimit))
        .map(row => ({ row, record: recordInput(row) }));
    const selectedById = new Map(selected.map(session => [session.id, session]));
    const presentWrites = new Map<string, number>();
    for (const { row, record } of records) {
        const session = selectedById.get(record.sessionId);
        if (!session) continue;
        if ([["courseId", session.courseId], ["academicPeriodId", session.academicPeriodId], ["sectionId", session.sectionId]]
            .some(([key, value]) => row.get(key as string) !== undefined && row.get(key as string) !== value)) {
            record.status = "unverified";
        }
        if (row.get("recordingVersion") === 1 && record.status === "Present") {
            presentWrites.set(session.id, (presentWrites.get(session.id) ?? 0) + 1);
        }
    }
    for (const row of matchingSessions) {
        const session = selectedById.get(row.id);
        if (session) session.coverageComplete = row.get("recordingVersion") === 1 &&
            row.get("attendanceCount") === (presentWrites.get(row.id) ?? 0);
    }
    const calculated = calculateSessions(selected, scope.studentUid ? rawEnrollments.filter(item => item.studentUid === scope.studentUid) : rawEnrollments,
        records.map(({ record }) => record).filter(record => !student || record.studentUid === null || record.studentUid === actor.uid).filter(record => !scope.studentUid || record.studentUid === null || record.studentUid === scope.studentUid), asOf);
    const sessionsById = new Map(calculated.map(report => [report.session.id, report]));
    const returnedHistory = student ? ownHistory : records.filter(item => !scope.studentUid || item.record.studentUid === scope.studentUid);
    const missing = student && !scope.courseId && !scope.periodId && ownHistory.some(({ record }) =>
        !record.sessionId || !sessionRows.some(row => row.id === record.sessionId));
    const incomplete = Boolean(missing || calculated.some(report => report.incomplete) ||
        suppliedEnrollments.length !== ownEnrollments.length);
    const all = calculated.flatMap(report => report.opportunities);
    const names = new Map(courseRows.map(row => [row.id, text(row.get("name"))]));
    const peopleIds = includeDetails && !student ? [...new Set(all.filter(item => item.associated).map(item => item.studentUid))] : [];
    if (peopleIds.length > 500) throw new ReportScopeError("report_scope_too_large");
    const people = new Map((await reader.get("users", peopleIds)).map(row => [row.id,
        row.get("id") === row.id && row.get("role") === "student" ? text(row.get("name")) : null]));
    const groups = new Map<string, { scope: SessionInput; uid: string; stats: Opportunity[]; incomplete: boolean }>();
    if (includeDetails) for (const item of calculated) for (const opportunity of item.opportunities) {
        if (!student && !opportunity.associated) continue;
        const session = item.session;
        const key = JSON.stringify([opportunity.studentUid, session.courseId, session.academicPeriodId]);
        const group = groups.get(key) ?? { scope: session, uid: opportunity.studentUid, stats: [], incomplete: false };
        group.stats.push(opportunity);
        group.incomplete ||= item.incomplete;
        groups.set(key, group);
    }
    const detailRows = [...groups.values()].map(({ scope: slice, uid, stats, incomplete: partial }) => ({
        courseId: slice.courseId, courseName: names.get(slice.courseId ?? "") ?? slice.courseId,
        academicPeriodId: slice.academicPeriodId, periodName: text(periods.get(slice.academicPeriodId ?? "")?.get("name")),
        departmentId: slice.departmentId, studentUid: uid, name: people.get(uid) ?? "Student",
        totals: summarize(stats, partial),
    }));
    const history = includeDetails ? returnedHistory.flatMap(({ row, record }) => {
        const item = sessionsById.get(record.sessionId);
        if ((scope.courseId || scope.periodId || scope.sessionId) && !item) return [];
        if (!record.studentUid || record.timestamp === null || !attendanceStatuses.some(status => status === record.status)) return [];
        const courseId = item?.session.courseId ?? identifier(row.get("courseId"));
        return [{ id: row.id, ...record, courseId, courseName: courseId ? names.get(courseId) ?? courseId : null }];
    }).sort((a, b) => b.timestamp! - a.timestamp!) : [];
    return { asOf, totals: summarize(all, incomplete), rows: detailRows, history, sessions: calculated.map(item => {
        const { id, courseId, academicPeriodId, startedAt } = item.session;
        const raw = matchingSessions.find(row => row.id === id);
        const count = raw?.get("recordingVersion") === 1 ? integer(raw?.get("attendanceCount")) : null;
        return { id, courseId, courseName: names.get(courseId ?? "") ?? courseId,
            academicPeriodId, startedAt: startedAt ?? integer(raw?.get("date")), lifecycle: item.lifecycle,
            attendanceCount: count !== null && count >= 0 ? count : null,
            totals: summarize(item.opportunities, item.incomplete),
            members: scope.sessionId ? item.opportunities.filter(opportunity => opportunity.associated).map(opportunity => ({
                ...opportunity, name: people.get(opportunity.studentUid) ?? "Student",
            })) : [] };
    }) };
}
