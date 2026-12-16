export const attendancePolicy = "attendance-v1-provisional";
export const attendanceStatuses = ["Present", "Absent", "Permission"] as const;
export type ReportStatus = typeof attendanceStatuses[number];

export type SessionInput = {
    id: string; courseId: string | null; departmentId: string | null; academicPeriodId: string | null;
    sectionId: string | null | undefined; startedAt: number | null; expiresAt: number | null;
    closedAt: number | null; status: string; verified: boolean; coverageComplete?: boolean;
};
export type EnrollmentInput = {
    studentUid: string; courseId: string; departmentId: string; academicPeriodId: string; sectionId: string | null;
    startsAt: number | null; endsAt: number | null; verified: boolean;
};
export type RecordInput = { sessionId: string; studentUid: string | null; status: string; timestamp: number | null };
export type Opportunity = { studentUid: string; outcome: ReportStatus | "excluded" | "unresolved"; recordedAt: number | null; associated?: boolean; recordedStatus?: ReportStatus };
export type SessionReport = {
    session: SessionInput; lifecycle: "finalized" | "unfinished" | "cancelled" | "unverified";
    opportunities: Opportunity[]; incomplete: boolean;
};

function lifecycle(session: SessionInput, asOf: number): SessionReport["lifecycle"] {
    if (session.status === "cancelled") return "cancelled";
    const { startedAt: start, expiresAt: expiry, closedAt: close } = session;
    if (!session.verified || start === null || expiry === null || start <= 0 || start > asOf || expiry <= start) return "unverified";
    if (session.status === "closed") {
        return close !== null && close >= start && close < expiry && close <= asOf ? "finalized" : "unverified";
    }
    if (session.status === "active" || session.status === "expired") {
        if (expiry <= asOf) return "finalized";
        return session.status === "active" ? "unfinished" : "unverified";
    }
    return "unverified";
}

export function academicMatch(session: SessionInput, enrollment: EnrollmentInput): boolean {
    return session.courseId === enrollment.courseId && session.academicPeriodId === enrollment.academicPeriodId &&
        session.departmentId === enrollment.departmentId && session.sectionId === enrollment.sectionId;
}

function groupBy<Item>(items: readonly Item[], key: (item: Item) => string) {
    const groups = new Map<string, Item[]>();
    for (const item of items) {
        const id = key(item);
        const existing = groups.get(id);
        if (existing) existing.push(item);
        else groups.set(id, [item]);
    }
    return groups;
}

export function calculateSessions(sessions: readonly SessionInput[], enrollments: readonly EnrollmentInput[],
    records: readonly RecordInput[], asOf: number): SessionReport[] {
    const bySession = groupBy(records, item => item.sessionId);
    const byCourse = groupBy(enrollments, item => item.courseId);
    return sessions.map(session => {
        const phase = lifecycle(session, asOf);
        const sessionRecords = bySession.get(session.id) ?? [];
        const unidentified = sessionRecords.some(record => record.studentUid === null);
        const known = groupBy(sessionRecords.filter(record => record.studentUid !== null), item => item.studentUid!);
        const candidates = groupBy((byCourse.get(session.courseId ?? "") ?? [])
            .filter(enrollment => academicMatch(session, enrollment)), item => item.studentUid);
        let incomplete = phase === "unverified" || unidentified || (phase === "finalized" && candidates.size === 0);
        const opportunities: Opportunity[] = [];

        for (const [studentUid, matches] of candidates) {
            const enrollment = matches[0]!;
            const inputs = known.get(studentUid) ?? [];
            known.delete(studentUid);
            const startsAt = session.startedAt;
            const eligible = enrollment.verified && matches.length === 1 &&
                enrollment.startsAt !== null && startsAt !== null;
            if (phase === "cancelled" || (eligible && (enrollment.startsAt! > startsAt! ||
                (enrollment.endsAt !== null && startsAt! >= enrollment.endsAt)))) {
                if (inputs.length > 0 && phase !== "cancelled") incomplete = true;
                opportunities.push({ studentUid, outcome: "excluded", recordedAt: null });
                continue;
            }
            const statuses = new Set(inputs.map(record => record.status));
            const status = inputs[0]?.status;
            const invalid = inputs.some(record => record.timestamp === null || record.timestamp <= 0) || statuses.size > 1 ||
                (status !== undefined && !attendanceStatuses.includes(status as ReportStatus));
            if (invalid || !eligible || phase === "unverified" || (phase === "finalized" && !inputs.length && (unidentified || session.coverageComplete !== true))) {
                incomplete = true;
                opportunities.push({ studentUid, outcome: "unresolved", recordedAt: null, associated: eligible });
                continue;
            }
            if (phase === "unfinished") {
                opportunities.push({ studentUid, outcome: "excluded", recordedAt: null, associated: true,
                    recordedStatus: status as ReportStatus | undefined });
                continue;
            }
            opportunities.push({ studentUid, outcome: (status as ReportStatus | undefined) ?? "Absent", associated: true,
                recordedAt: inputs.length ? Math.max(...inputs.map(record => record.timestamp!)) : null });
        }
        for (const [studentUid] of known) {
            if (phase !== "cancelled") incomplete = true;
            opportunities.push({ studentUid, outcome: phase === "cancelled" ? "excluded" : "unresolved", recordedAt: null });
        }
        return { session, lifecycle: phase, opportunities, incomplete };
    });
}

export function summarize(opportunities: readonly Opportunity[], incomplete = false) {
    let presentCount = 0, absentCount = 0, permissionCount = 0, excludedSessionCount = 0, unresolvedSessionCount = 0;
    for (const { outcome } of opportunities) {
        switch (outcome) {
            case "Present": presentCount++; break;
            case "Absent": absentCount++; break;
            case "Permission": permissionCount++; break;
            case "excluded": excludedSessionCount++; break;
            case "unresolved": unresolvedSessionCount++; break;
        }
    }
    const denominator = presentCount + absentCount;
    const attendancePercentage = denominator ? Math.round(presentCount * 1000 / denominator) / 10 : null;
    return {
        policyVersion: attendancePolicy, eligibleSessionCount: denominator + permissionCount, presentCount, absentCount,
        permissionCount, excludedSessionCount, unresolvedSessionCount, attendancePercentage,
        percentageDefined: attendancePercentage !== null, incomplete: incomplete || unresolvedSessionCount > 0,
    };
}
