const assert = require('node:assert/strict');
const { execFile } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { promisify } = require('node:util');
const { test } = require('node:test');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { projectId, requireEmulators } = require('./emulator-context.cjs');

requireEmulators();
const execute = promisify(execFile);
const inventory = path.resolve(__dirname, '../../scripts/inventory-attendance.js');
const launcher = path.resolve(__dirname, '../../scripts/emulators.sh');

test('isolated attendance inventory resolves legacy records and preserves source documents', async () => {
  const app = initializeApp({ projectId }, 'inventory');
  const db = getFirestore(app);
  const prefix = randomUUID();
  const uid = `${prefix}-uid`;
  const universityId = `${prefix}-student`;
  const sessionId = `${prefix}-session`;
  const uidProfile = db.doc(`students/${uid}`);
  const session = db.doc(`attendance_sessions/${sessionId}`);
  const record = ['canonical', 'legacy', 'unknown', 'missing'].map(type =>
    db.doc(`attendance_records/${prefix}-${type}`),
  );
  const before = { sessionId, status: 'Permission', timestamp: 1000 };
  try {
    const batch = db.batch();
    batch.set(uidProfile, { userId: uid, studentId: universityId });
    batch.set(session, { sessionId });
    batch.set(record[0], { ...before, id: record[0].id, studentId: uid });
    batch.set(record[1], { ...before, id: record[1].id, studentId: universityId });
    batch.set(record[2], { ...before, id: record[2].id, studentId: 'unresolved', sessionId: 'unknown' });
    batch.set(record[3], { ...before, id: record[3].id, studentId: '', sessionId: '' });
    await batch.commit();

    const original = await db.getAll(...record);
    const { stdout } = await execute('bash', [launcher, 'inventory']);
    const report = JSON.parse(stdout);
    assert.equal(report.projectId, projectId);
    const observed = report.findings.filter(f => f.id.startsWith(prefix)).map(f => f.issue).sort();
    assert.deepEqual(observed, [
      'duplicate canonical attendance pair', 'legacy university identifier', 'missing session reference',
      'missing student reference', 'unknown session reference', 'unresolved student reference',
    ]);
    assert.deepEqual((await db.getAll(...record)).map(doc => doc.data()), original.map(doc => doc.data()));
    await assert.rejects(execute(process.execPath, [inventory]), { code: 1 });
    await assert.rejects(execute(process.execPath, [inventory, '--dry-run'], {
      env: { ...process.env, FIREBASE_PROJECT_ID: 'wrong-project' },
    }), { code: 1 });
  } finally {
    await deleteApp(app);
  }
});
