const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const test = require("node:test");
const { attendanceId } = require("../lib/attendance");
const {
    CorrectionError,
    listAttendanceCorrections,
    requestAttendanceCorrection,
    reviewAttendanceCorrection,
} = require("../lib/corrections");

function createMockDb(seed = {}) {
    const store = new Map();
    for (const [path, data] of Object.entries(seed)) {
        store.set(path, { ...data });
    }
    let autoId = 1;

    function docRef(path) {
        return {
            id: path.split("/").pop(),
            path,
            async get() {
                const data = store.get(path);
                return { exists: data !== undefined, data: () => (data ? { ...data } : undefined) };
            },
            async set(data) {
                store.set(path, { ...data });
            },
            async update(data) {
                const existing = store.get(path);
                if (!existing) throw new Error(`Missing doc ${path}`);
                store.set(path, { ...existing, ...data });
            },
        };
    }

    function collection(name) {
        const filters = [];
        const queryObj = {
            doc(id) {
                const docId = id ?? `auto-${autoId++}`;
                return docRef(`${name}/${docId}`);
            },
            where(field, op, value) {
                filters.push({ field, op, value });
                return queryObj;
            },
            orderBy() {
                return queryObj;
            },
            limit() {
                return queryObj;
            },
            async get() {
                const docs = [];
                for (const [path, data] of store.entries()) {
                    if (!path.startsWith(`${name}/`)) continue;
                    const match = filters.every((f) => f.op === "==" && data[f.field] === f.value);
                    if (match) {
                        docs.push({ id: path.split("/").pop(), data: () => ({ ...data }) });
                    }
                }
                return { empty: docs.length === 0, docs };
            },
        };
        return queryObj;
    }

    return {
        _store: store,
        collection,
        async runTransaction(fn) {
            const tx = {
                async get(target) {
                    return target.get();
                },
                set(ref, data) {
                    store.set(ref.path, { ...data });
                },
                update(ref, data) {
                    const existing = store.get(ref.path);
                    if (!existing) throw new Error(`Missing doc ${ref.path}`);
                    store.set(ref.path, { ...existing, ...data });
                },
            };
            return fn(tx);
        },
    };
}

test("attendanceId matches canonical sha256(JSON.stringify([sessionId, uid]))", () => {
    const sessionId = "sess-123";
    const uid = "student-abc";
    const expected = createHash("sha256").update(JSON.stringify([sessionId, uid])).digest("hex");
    assert.equal(attendanceId(sessionId, uid), expected);
});

test("requestAttendanceCorrection rejects inactive student and non-student", async () => {
    const db = createMockDb({
        "users/s-inactive": { role: "student", status: "inactive" },
        "users/t-1": { role: "teacher", status: "active" },
    });
    await assert.rejects(
        () => requestAttendanceCorrection(db, "s-inactive", {
            sessionId: "sess-1",
            requestedStatus: "Present",
            studentReason: "I was in class",
        }),
        (err) => err instanceof CorrectionError && err.statusCode === 403
    );
    await assert.rejects(
        () => requestAttendanceCorrection(db, "t-1", {
            sessionId: "sess-1",
            requestedStatus: "Present",
            studentReason: "I was in class",
        }),
        (err) => err instanceof CorrectionError && err.statusCode === 403
    );
});

test("requestAttendanceCorrection creates PENDING request, prevents duplicate, and writes audit log", async () => {
    const recId = attendanceId("sess-1", "s-1");
    const db = createMockDb({
        "users/s-1": { role: "student", status: "active" },
        "academic_periods/p-1": { status: "active" },
        "attendance_sessions/sess-1": { courseId: "c-1", periodId: "p-1", teacherUid: "t-1", attendanceCount: 0 },
        [`attendance_records/${recId}`]: { id: recId, sessionId: "sess-1", studentUid: "s-1", status: "Absent" },
    });

    const res = await requestAttendanceCorrection(db, "s-1", {
        sessionId: "sess-1",
        requestedStatus: "Present",
        studentReason: "Scanned late due to network issue",
    });
    assert.equal(res.ok, true);
    assert.equal(res.status, "PENDING");

    // Duplicate PENDING request is rejected with 409
    await assert.rejects(
        () => requestAttendanceCorrection(db, "s-1", {
            sessionId: "sess-1",
            requestedStatus: "Present",
            studentReason: "Duplicate request attempt",
        }),
        (err) => err instanceof CorrectionError && err.statusCode === 409
    );

    const audits = [...db._store.entries()].filter(([k]) => k.startsWith("audit_logs/"));
    assert.equal(audits.length, 1);
    assert.equal(audits[0][1].action, "CORRECTION_REQUEST_CREATED");
    assert.equal(audits[0][1].actorUid, "s-1");
});

test("reviewAttendanceCorrection enforces teacher scope, updates count on APPROVE, and blocks double review", async () => {
    const recId = attendanceId("sess-1", "s-1");
    const db = createMockDb({
        "users/s-1": { role: "student", status: "active" },
        "academic_periods/p-1": { status: "active" },
        "users/t-1": { role: "teacher", status: "active" },
        "users/t-other": { role: "teacher", status: "active" },
        "users/t-inactive": { role: "teacher", status: "inactive" },
        "attendance_sessions/sess-1": { courseId: "c-1", periodId: "p-1", teacherUid: "t-1", attendanceCount: 0 },
        [`attendance_records/${recId}`]: { id: recId, sessionId: "sess-1", studentUid: "s-1", status: "Absent" },
    });

    const created = await requestAttendanceCorrection(db, "s-1", {
        sessionId: "sess-1",
        requestedStatus: "Present",
        studentReason: "Network dropped during scan",
    });

    // Unassigned teacher rejected
    await assert.rejects(
        () => reviewAttendanceCorrection(db, "t-other", {
            requestId: created.requestId,
            decision: "APPROVE",
            reviewReason: "Approving",
        }),
        (err) => err instanceof CorrectionError && err.statusCode === 403
    );

    // Inactive teacher rejected
    await assert.rejects(
        () => reviewAttendanceCorrection(db, "t-inactive", {
            requestId: created.requestId,
            decision: "APPROVE",
            reviewReason: "Approving",
        }),
        (err) => err instanceof CorrectionError && err.statusCode === 403
    );

    // Assigned teacher approves
    const approved = await reviewAttendanceCorrection(db, "t-1", {
        requestId: created.requestId,
        decision: "APPROVE",
        reviewReason: "Verified student was present",
    });
    assert.equal(approved.status, "APPROVED");
    assert.equal(db._store.get(`attendance_records/${recId}`).status, "Present");
    assert.equal(db._store.get("attendance_sessions/sess-1").attendanceCount, 1);

    // Second review rejected with 409
    await assert.rejects(
        () => reviewAttendanceCorrection(db, "t-1", {
            requestId: created.requestId,
            decision: "REJECT",
            reviewReason: "Changing mind",
        }),
        (err) => err instanceof CorrectionError && err.statusCode === 409
    );
});

test("reviewAttendanceCorrection REJECT preserves original attendance record", async () => {
    const recId = attendanceId("sess-2", "s-1");
    const db = createMockDb({
        "users/s-1": { role: "student", status: "active" },
        "academic_periods/p-1": { status: "active" },
        "users/a-1": { role: "admin", status: "active" },
        "attendance_sessions/sess-2": { courseId: "c-1", periodId: "p-1", teacherUid: "t-1", attendanceCount: 0 },
        [`attendance_records/${recId}`]: { id: recId, sessionId: "sess-2", studentUid: "s-1", status: "Absent" },
    });

    const created = await requestAttendanceCorrection(db, "s-1", {
        sessionId: "sess-2",
        requestedStatus: "Permission",
        studentReason: "Medical excuse",
    });

    const rejected = await reviewAttendanceCorrection(db, "a-1", {
        requestId: created.requestId,
        decision: "REJECT",
        reviewReason: "No documentation provided",
    });
    assert.equal(rejected.status, "REJECTED");
    assert.equal(db._store.get(`attendance_records/${recId}`).status, "Absent");
    assert.equal(db._store.get("attendance_sessions/sess-2").attendanceCount, 0);

    const listed = await listAttendanceCorrections(db, "s-1", {});
    assert.equal(listed.requests.length, 1);
    assert.equal(listed.requests[0].status, "REJECTED");
});

test("requestAttendanceCorrection enforces 7-day window after closedAt and rejects missing closedAt", async () => {
    const recRecent = attendanceId("sess-recent", "s-1");
    const recExpired = attendanceId("sess-expired", "s-1");
    const recMissing = attendanceId("sess-missing", "s-1");
    const now = Date.now();
    const db = createMockDb({
        "users/s-1": { role: "student", status: "active" },
        "attendance_sessions/sess-recent": {
            courseId: "c-1", periodId: "p-active", teacherUid: "t-1",
            status: "closed", closedAt: now - 3 * 24 * 60 * 60 * 1000, attendanceCount: 0,
        },
        "attendance_sessions/sess-expired": {
            courseId: "c-1", periodId: "p-active", teacherUid: "t-1",
            status: "closed", closedAt: now - 8 * 24 * 60 * 60 * 1000, attendanceCount: 0,
        },
        "attendance_sessions/sess-missing": {
            courseId: "c-1", periodId: "p-active", teacherUid: "t-1",
            status: "closed", closedAt: null, attendanceCount: 0,
        },
        "academic_periods/p-active": { status: "active" },
        [`attendance_records/${recRecent}`]: { id: recRecent, sessionId: "sess-recent", studentUid: "s-1", status: "Absent" },
        [`attendance_records/${recExpired}`]: { id: recExpired, sessionId: "sess-expired", studentUid: "s-1", status: "Absent" },
        [`attendance_records/${recMissing}`]: { id: recMissing, sessionId: "sess-missing", studentUid: "s-1", status: "Absent" },
    });

    const ok = await requestAttendanceCorrection(db, "s-1", {
        sessionId: "sess-recent",
        requestedStatus: "Present",
        studentReason: "Within 7 day window",
    });
    assert.equal(ok.status, "PENDING");

    await assert.rejects(
        () => requestAttendanceCorrection(db, "s-1", {
            sessionId: "sess-expired",
            requestedStatus: "Present",
            studentReason: "Past 7 day window",
        }),
        (err) => err instanceof CorrectionError && err.statusCode === 403
    );

    await assert.rejects(
        () => requestAttendanceCorrection(db, "s-1", {
            sessionId: "sess-missing",
            requestedStatus: "Present",
            studentReason: "Missing closedAt",
        }),
        (err) => err instanceof CorrectionError && err.statusCode === 400
    );
});

test("finalized academic period blocks student/teacher but allows audited admin override", async () => {
    const recId = attendanceId("sess-locked", "s-1");
    const db = createMockDb({
        "users/s-1": { role: "student", status: "active" },
        "users/t-1": { role: "teacher", status: "active" },
        "users/a-1": { role: "admin", status: "active" },
        "academic_periods/p-closed": { status: "closed" },
        "attendance_sessions/sess-locked": {
            courseId: "c-1", academicPeriodId: "p-closed", teacherUid: "t-1", attendanceCount: 0,
        },
        [`attendance_records/${recId}`]: { id: recId, sessionId: "sess-locked", studentUid: "s-1", status: "Absent" },
        "attendance_correction_requests/req-locked": {
            requestId: "req-locked",
            studentUid: "s-1",
            sessionId: "sess-locked",
            recordId: recId,
            courseId: "c-1",
            periodId: "p-closed",
            teacherUid: "t-1",
            originalStatus: "Absent",
            requestedStatus: "Present",
            studentReason: "Submitted before lock",
            status: "PENDING",
        },
    });

    await assert.rejects(
        () => requestAttendanceCorrection(db, "s-1", {
            sessionId: "sess-locked",
            requestedStatus: "Present",
            studentReason: "Period already closed",
        }),
        (err) => err instanceof CorrectionError && err.statusCode === 403
    );

    await assert.rejects(
        () => reviewAttendanceCorrection(db, "t-1", {
            requestId: "req-locked",
            decision: "APPROVE",
            reviewReason: "Teacher cannot approve after period close",
        }),
        (err) => err instanceof CorrectionError && err.statusCode === 403
    );

    const adminOverride = await reviewAttendanceCorrection(db, "a-1", {
        requestId: "req-locked",
        decision: "APPROVE",
        reviewReason: "Authorized admin override after period close",
    });
    assert.equal(adminOverride.status, "APPROVED");
    const audits = [...db._store.entries()].filter(([k]) => k.startsWith("audit_logs/"));
    assert.equal(audits[0][1].summary.isAdminOverride, true);
});

test("requestAttendanceCorrection allows exact 7-day boundary, rejects +1ms, future closedAt, and draft/missing period", async () => {
    const now = 1_700_000_000_000;
    const sevenDays = 7 * 24 * 60 * 60 * 1000;
    const recBoundary = attendanceId("sess-boundary", "s-1");
    const recOver = attendanceId("sess-over", "s-1");
    const recFuture = attendanceId("sess-future", "s-1");
    const recDraft = attendanceId("sess-draft", "s-1");

    const db = createMockDb({
        "users/s-1": { role: "student", status: "active" },
        "academic_periods/p-active": { status: "active" },
        "academic_periods/p-draft": { status: "draft" },
        "attendance_sessions/sess-boundary": {
            courseId: "c-1", periodId: "p-active", teacherUid: "t-1",
            status: "closed", closedAt: now - sevenDays, attendanceCount: 0,
        },
        "attendance_sessions/sess-over": {
            courseId: "c-1", periodId: "p-active", teacherUid: "t-1",
            status: "closed", closedAt: now - sevenDays - 1, attendanceCount: 0,
        },
        "attendance_sessions/sess-future": {
            courseId: "c-1", periodId: "p-active", teacherUid: "t-1",
            status: "closed", closedAt: now + 60_000, attendanceCount: 0,
        },
        "attendance_sessions/sess-draft": {
            courseId: "c-1", periodId: "p-draft", teacherUid: "t-1",
            status: "closed", closedAt: now - 1000, attendanceCount: 0,
        },
        [`attendance_records/${recBoundary}`]: { id: recBoundary, sessionId: "sess-boundary", studentUid: "s-1", status: "Absent" },
        [`attendance_records/${recOver}`]: { id: recOver, sessionId: "sess-over", studentUid: "s-1", status: "Absent" },
        [`attendance_records/${recFuture}`]: { id: recFuture, sessionId: "sess-future", studentUid: "s-1", status: "Absent" },
        [`attendance_records/${recDraft}`]: { id: recDraft, sessionId: "sess-draft", studentUid: "s-1", status: "Absent" },
    });

    const atDeadline = await requestAttendanceCorrection(db, "s-1", {
        sessionId: "sess-boundary",
        requestedStatus: "Present",
        studentReason: "Exactly at 7-day deadline",
    }, now);
    assert.equal(atDeadline.status, "PENDING");

    await assert.rejects(
        () => requestAttendanceCorrection(db, "s-1", {
            sessionId: "sess-over",
            requestedStatus: "Present",
            studentReason: "One ms past deadline",
        }, now),
        (err) => err instanceof CorrectionError && err.statusCode === 403
    );

    await assert.rejects(
        () => requestAttendanceCorrection(db, "s-1", {
            sessionId: "sess-future",
            requestedStatus: "Present",
            studentReason: "Future closedAt",
        }, now),
        (err) => err instanceof CorrectionError && err.statusCode === 400
    );

    await assert.rejects(
        () => requestAttendanceCorrection(db, "s-1", {
            sessionId: "sess-draft",
            requestedStatus: "Present",
            studentReason: "Draft period should reject",
        }, now),
        (err) => err instanceof CorrectionError && err.statusCode === 403
    );
});

test("overrideAttendanceCorrection overrides completed teacher decision, preserves original, and enforces idempotency", async () => {
    const { overrideAttendanceCorrection } = require("../lib/corrections");
    const recId = attendanceId("sess-ov", "s-1");
    const db = createMockDb({
        "users/a-1": { role: "admin", status: "active" },
        "users/t-1": { role: "teacher", status: "active" },
        "attendance_sessions/sess-ov": {
            courseId: "c-1", periodId: "p-closed", teacherUid: "t-1", attendanceCount: 0,
        },
        [`attendance_records/${recId}`]: {
            id: recId, sessionId: "sess-ov", studentUid: "s-1", status: "Absent", correctionRevision: 0,
        },
        "attendance_correction_requests/req-rej": {
            requestId: "req-rej",
            studentUid: "s-1",
            sessionId: "sess-ov",
            recordId: recId,
            courseId: "c-1",
            periodId: "p-closed",
            teacherUid: "t-1",
            originalStatus: "Absent",
            requestedStatus: "Present",
            studentReason: "Was present",
            status: "REJECTED",
            reviewerUid: "t-1",
            reviewerRole: "teacher",
            reviewReason: "Teacher rejected",
        },
    });

    // Teacher cannot invoke override
    await assert.rejects(
        () => overrideAttendanceCorrection(db, "t-1", {
            requestId: "req-rej",
            decision: "APPROVE",
            overrideReason: "Unauthorized teacher override",
        }),
        (err) => err instanceof CorrectionError && err.statusCode === 403
    );

    // Admin overrides teacher rejection
    const res = await overrideAttendanceCorrection(db, "a-1", {
        requestId: "req-rej",
        decision: "APPROVE",
        overrideReason: "Verified lab sign-in sheet",
        idempotencyKey: "idem-1",
        expectedRevision: 0,
    });
    assert.equal(res.ok, true);
    assert.equal(res.newDecision, "APPROVED");
    assert.equal(res.resultingAttendanceStatus, "Present");
    assert.equal(res.revision, 1);

    // Original decision preserved
    const reqDoc = db._store.get("attendance_correction_requests/req-rej");
    assert.equal(reqDoc.status, "REJECTED");
    assert.equal(reqDoc.reviewerUid, "t-1");
    assert.equal(reqDoc.lastOverrideDecision, "APPROVED");
    assert.equal(db._store.get(`attendance_records/${recId}`).status, "Present");
    assert.equal(db._store.get("attendance_sessions/sess-ov").attendanceCount, 1);

    // Duplicate idempotencyKey rejected
    await assert.rejects(
        () => overrideAttendanceCorrection(db, "a-1", {
            requestId: "req-rej",
            decision: "APPROVE",
            overrideReason: "Duplicate retry",
            idempotencyKey: "idem-1",
        }),
        (err) => err instanceof CorrectionError && err.statusCode === 409
    );
});
