const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { promisify } = require('node:util');
const { test } = require('node:test');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { projectId, requireEmulators } = require('./emulator-context.cjs');

requireEmulators();
const execute = promisify(execFile);
const inventory = path.resolve(__dirname, '../../scripts/inventory-attendance.js');
const launcher = path.resolve(__dirname, '../../scripts/emulators.sh');

test('isolated attendance inventory resolves legacy records and preserves source documents', async () => {
  const app = initializeApp({ projectId }, 'inventory');
  const db = getFirestore(app);
  const auth = getAuth(app);
  const prefix = randomUUID();
  const uid = `${prefix}-uid`;
  const universityId = `${prefix}-student`;
  const sessionId = `${prefix}-session`;
  const uidProfile = db.doc(`students/${uid}`);
  const teacherUid = `${prefix}-teacher`;
  const departmentId = `${prefix}-department`;
  const courseId = `${prefix}-course`;
  const scheduleId = `${prefix}-schedule`;
  const eligibleSessionId = `${prefix}-eligible-session`;
  const session = db.doc(`attendance_sessions/${sessionId}`);
  const record = ['canonical', 'legacy', 'unknown', 'missing', 'eligible'].map(type =>
    db.doc(`attendance_records/${prefix}-${type}`),
  );
  const before = { sessionId, status: 'Permission', timestamp: 1000 };
  try {
    await Promise.all([auth.createUser({ uid }), auth.createUser({ uid: teacherUid })]);
    const batch = db.batch();
    batch.set(db.doc(`users/${uid}`), { id: uid, role: 'student', status: 'inactive' });
    batch.set(db.doc(`users/${teacherUid}`), { id: teacherUid, role: 'teacher', status: 'active' });
    batch.set(db.doc(`teachers/${teacherUid}`), { userId: teacherUid, teacherId: `${prefix}-staff` });
    batch.set(db.doc(`departments/${departmentId}`), { id: departmentId });
    batch.set(db.doc(`courses/${courseId}`), { id: courseId, departmentId });
    batch.set(db.doc(`schedules/${scheduleId}`), { scheduleId, courseId, departmentId, teacherId: teacherUid, teacherUid });
    batch.set(db.doc(`attendance_sessions/${eligibleSessionId}`), { sessionId: eligibleSessionId, scheduleId });
    batch.set(uidProfile, { userId: uid, studentId: universityId });
    batch.set(session, { sessionId, scheduleId });
    batch.set(record[0], { ...before, id: record[0].id, studentId: uid });
    batch.set(record[1], { ...before, id: record[1].id, studentId: universityId });
    batch.set(record[2], { ...before, id: record[2].id, studentId: 'unresolved', sessionId: 'unknown' });
    batch.set(record[3], { ...before, id: record[3].id, studentId: '', sessionId: '' });
    batch.set(record[4], { ...before, id: record[4].id, studentId: universityId, sessionId: eligibleSessionId });
    await batch.commit();

    const original = await db.getAll(...record);
    const { stdout } = await execute('bash', [launcher, 'inventory']);
    const report = JSON.parse(stdout);
    assert.equal(report.projectId, projectId);
    const observed = report.findings.filter(f => f.id.startsWith(prefix)).map(f => f.issue).sort();
    assert.deepEqual(observed, [
      'duplicate canonical attendance pair', 'legacy university identifier', 'legacy university identifier', 'missing session reference',
      'missing student reference', 'unknown session reference', 'unresolved student reference',
    ]);
    assert.deepEqual((await db.getAll(...record)).map(doc => doc.data()), original.map(doc => doc.data()));
    assert.deepEqual(report.plan.changes.filter(change => change.id.startsWith(prefix)), [{
      collection: 'attendance_records', id: record[4].id,
      before: { studentId: universityId }, after: { studentId: uid, studentUid: uid },
    }]);
    const env = { ...process.env };
    delete env.FIREBASE_CONFIG;
    assert.deepEqual(JSON.parse((await execute(process.execPath, [inventory], { env })).stdout).plan, report.plan);
    await assert.rejects(execute(process.execPath, [inventory, '--apply'], { env }), { code: 1 });
    await assert.rejects(execute(process.execPath, [inventory, '--dry-run'], {
      env: { ...env, FIREBASE_PROJECT_ID: 'wrong-project' },
    }), { code: 1 });
  } finally {
    await deleteApp(app);
  }
});
