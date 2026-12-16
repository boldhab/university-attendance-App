const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { randomUUID, createHash } = require('node:crypto');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, Timestamp } = require('firebase-admin/firestore');
const { projectId, requireEmulators } = require('./emulator-context.cjs');

requireEmulators();
const app = initializeApp({ projectId });
const db = getFirestore(app);
const auth = getAuth(app);
const prefix = randomUUID();
const id = key => `${prefix}-${key}`;
const tokens = new Map();
const stamp = Date.now() - 60_000;
const courseId = id('course');
const departmentId = id('department');
const academicPeriodId = id('period');
const sectionId = id('section');
const owner = id('teacher');
const pupil = id('student');
const defaults = { courseId: null, periodId: null, sessionId: null };
const selection = { ...defaults, courseId, periodId: academicPeriodId };

before(async () => {
  const accounts = [
    ['admin', 'admin', 'active'], ['teacher', 'teacher', 'active'], ['other', 'teacher', 'active'],
    ['student', 'student', 'active'], ['stranger', 'student', 'active'], ['pending', 'student', 'pending'],
    ['inactive', 'student', 'inactive'],
  ];
  await Promise.all(accounts.map(async ([key, role, status]) => {
    const uid = id(key), password = randomUUID(), email = `${uid}@example.test`;
    await auth.createUser({ uid, email, password });
    await db.doc(`users/${uid}`).set({ id: uid, role, status, name: key });
    const response = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    assert.equal(response.status, 200);
    tokens.set(key, (await response.json()).idToken);
  }));
  const batch = db.batch();
  batch.set(db.doc(`courses/${courseId}`), { id: courseId, departmentId, name: 'Archived course', status: 'archived' });
  batch.set(db.doc(`academic_periods/${academicPeriodId}`), {
    id: academicPeriodId, name: 'Archived period', status: 'archived', academicVersion: 1, startsAt: stamp - 100_000, endsAt: stamp + 1_000_000,
  });
  batch.set(db.doc(`departments/${departmentId}`), { id: departmentId, status: 'archived' });
  for (const section of [sectionId, id('other-section')]) {
    batch.set(db.doc(`course_sections/${section}`), { id: section, courseId, departmentId, academicPeriodId, status: 'archived' });
  }
  const enrollment = createHash('sha256').update(JSON.stringify([pupil, courseId, academicPeriodId])).digest('hex');
  batch.set(db.doc(`student_course_enrollments/${enrollment}`), {
    id: enrollment, studentUid: pupil, courseId, departmentId, academicPeriodId, sectionId,
    academicVersion: 1, status: 'withdrawn', createdAt: Timestamp.fromMillis(stamp - 1000),
    statusChangedAt: Timestamp.fromMillis(stamp + 500),
  });
  for (const [index, label] of ['present', 'missing', 'permission', 'live', 'after-withdrawal', 'other-section'].entries()) {
    const sessionId = id(label);
    batch.set(db.doc(`attendance_sessions/${sessionId}`), {
      sessionId, courseId, departmentId, academicPeriodId, sectionId: label === 'other-section' ? id('other-section') : sectionId,
      teacherUid: owner, lifecycleVersion: 1, recordingVersion: 1, startedAt: stamp + index * 100,
      date: stamp + index * 100, expiresAt: label === 'live' ? stamp + 180_000 : stamp + 10_000,
      status: label === 'live' ? 'active' : 'closed', closedAt: stamp + 9999,
      attendanceCount: label === 'present' ? 1 : 0, maxStudents: 0,
    });
  }
  // Withdrawal is effective exactly at session start.
  batch.update(db.doc(`attendance_sessions/${id('after-withdrawal')}`), { startedAt: stamp + 500 });
  batch.set(db.doc(`attendance_records/${id('recorded')}`), {
    sessionId: id('present'), studentUid: pupil, studentId: pupil, timestamp: stamp + 100, status: 'Present', recordingVersion: 1,
  });
  batch.set(db.doc(`attendance_records/${id('excused')}`), {
    sessionId: id('permission'), studentUid: pupil, studentId: pupil, timestamp: stamp + 250, status: 'Permission',
  });
  batch.set(db.doc(`attendance_records/${id('own-legacy')}`), {
    sessionId: id('unlinked'), studentUid: pupil, studentId: pupil, timestamp: stamp + 300, status: 'Present',
  });
  await batch.commit();
});

after(async () => { await deleteApp(app); });

async function report(actor, body = defaults) {
  const response = await fetch(`http://127.0.0.1:5001/${projectId}/us-central1/readAttendanceReport`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(actor ? { Authorization: `Bearer ${tokens.get(actor)}` } : {}) },
    body: JSON.stringify(body),
  });
  return [response.status, await response.json()];
}

test('report authorization derives scope from the active caller and immutable ownership', async () => {
  assert.equal((await report(null))[0], 401);
  for (const actor of ['pending', 'inactive']) assert.equal((await report(actor))[0], 403);
  for (const payload of [{ ...defaults, studentUid: pupil }, { ...defaults, courseId: 'invalid/path' }]) {
    assert.equal((await report('student', payload))[0], 400);
  }
  assert.equal((await report('student', { ...defaults, sessionId: id('present') }))[0], 403);
  assert.equal((await report('other', { ...defaults, sessionId: id('present') }))[0], 403);
  const [unrelated, blank] = await report('other', selection);
  assert.equal(unrelated, 200);
  assert.deepEqual(blank.rows, []);
  assert.deepEqual(blank.history, []);
  const [ownerStatus, roster] = await report('teacher', { ...defaults, sessionId: id('present') });
  assert.equal(ownerStatus, 200);
  assert.equal(roster.sessions[0].members[0].studentUid, pupil);
  const [, afterWithdrawal] = await report('teacher', { ...defaults, sessionId: id('after-withdrawal') });
  assert.deepEqual(afterWithdrawal.sessions[0].members, []);
});

test('same verified opportunities reconcile across callers while scoped history stays available', async () => {
  for (const actor of ['admin', 'teacher', 'student']) {
    const [status, result] = await report(actor, selection);
    assert.equal(status, 200);
    const { totals } = result;
    assert.equal(totals.policyVersion, 'attendance-v1-provisional');
    assert.equal(totals.eligibleSessionCount, 3);
    assert.equal(totals.presentCount, 1);
    assert.equal(totals.absentCount, 1);
    assert.equal(totals.permissionCount, 1);
    assert.equal(totals.attendancePercentage, 50);
  }
  const [, own] = await report('student');
  assert.equal(own.totals.incomplete, true);
  assert.ok(own.history.some(row => row.sessionId === id('unlinked')));
  const [, stranger] = await report('stranger');
  assert.equal(stranger.totals.attendancePercentage, null);
  assert.deepEqual(stranger.history, []);
  // Reports never write an absent record or mutate the attendance counter.
  const absent = await db.collection('attendance_records').where('sessionId', '==', id('missing')).get();
  assert.equal(absent.size, 0);
  assert.equal((await db.doc(`attendance_sessions/${id('missing')}`).get()).get('attendanceCount'), 0);
});
