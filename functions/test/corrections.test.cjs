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
