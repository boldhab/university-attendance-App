'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { identity, example } = require('../docs/architecture/schema-v1.json');
const { planLegacyIdentities } = require('./legacy-identity-plan');

function fixture() {
  const data = Object.fromEntries(Object.keys(identity).map(name => [name, []]));
  for (const role of ['student', 'teacher']) {
    const id = `firebase-${role}`;
    data.users.push({ _docId: id, id, role, status: 'active' });
  }
  data.students.push({ _docId: example.student.userId, ...example.student });
  data.teachers.push({ _docId: example.teacher.userId, ...example.teacher });
  data.departments.push({ _docId: 'computing', id: 'computing' });
  data.courses.push({ _docId: 'course', id: 'course', departmentId: 'computing' });
  data.schedules.push({
    _docId: 'schedule', scheduleId: 'schedule', courseId: 'course', departmentId: 'computing',
    teacherId: example.teacher.teacherId,
  });
  data.attendance_sessions.push({ _docId: 'session-1', sessionId: 'session-1', scheduleId: 'schedule' });
  const { studentUid, ...record } = example.attendance;
  data.attendance_records.push({ ...record, _docId: record.id, studentId: example.student.studentId });
  return { data, uids: new Set(data.users.map(user => user.id)) };
}

test('identity plan is dry-run, deterministic and idempotent after a simulated review and apply', () => {
  const { data, uids } = fixture();
  const before = structuredClone(data);
  const plan = planLegacyIdentities(data, uids);
  assert.deepEqual(data, before);
  assert.equal(plan.mode, 'dry-run');
  assert.deepEqual(plan.summary, { eligible: 2, manualReview: 0, findings: 0 });
  for (const rows of Object.values(data)) rows.reverse();
  assert.deepEqual(planLegacyIdentities(data, uids), plan);
  assert.deepEqual(plan.changes.find(change => change.collection === 'attendance_records'), {
    collection: 'attendance_records', id: 'record-1',
    before: { studentId: example.student.studentId },
    after: { studentId: example.student.userId, studentUid: example.student.userId },
  });
  for (const change of plan.changes) {
    Object.assign(data[change.collection].find(doc => doc._docId === change.id), change.after);
  }
  assert.deepEqual(data.attendance_records[0], { _docId: example.attendance.id, ...example.attendance });
  assert.deepEqual(data.students, before.students);
  assert.deepEqual(data.teachers, before.teachers);
  assert.equal(data.schedules[0].teacherId, example.teacher.userId);
  assert.deepEqual(planLegacyIdentities(data, uids).summary, { eligible: 0, manualReview: 0, findings: 0 });
});

test('duplicate pairs keep both documents out of the proposed write set', () => {
  const { data, uids } = fixture();
  data.attendance_records.push({ ...example.attendance, id: 'duplicate', _docId: 'duplicate' });
  const plan = planLegacyIdentities(data, uids);
  assert.equal(plan.changes.some(change => change.collection === 'attendance_records'), false);
  assert.equal(plan.manualReview.filter(row => row.issues.includes('duplicate canonical attendance pair')).length, 2);
});

test('broken relationships, enum values and conflicting claims require review', () => {
  const { data, uids } = fixture();
  data.students.push({ ...example.student, _docId: 'duplicate-student' });
  data.attendance_records[0].status = 'present';
  data.attendance_records[0].sessionId = ['session-1'];
  const plan = planLegacyIdentities(data, uids);
  assert.equal(plan.changes.some(change => change.collection === 'attendance_records'), false);
  const issues = new Set(plan.findings.map(row => row.issue));
  for (const issue of [
    'duplicate academic identifier', 'conflicting Firebase UID claim', 'ambiguous identity reference',
    'invalid session or schedule reference', 'unsupported attendance status',
  ]) assert.ok(issues.has(issue), issue);
});

test('a legacy UID collision stays unresolved even when the other account has no profile', () => {
  const { data, uids } = fixture();
  data.students[0].studentId = example.teacher.userId;
  data.attendance_records[0].studentId = example.teacher.userId;
  data.users.pop();
  const plan = planLegacyIdentities(data, uids);
  assert.ok(plan.findings.some(row => row.issue === 'Auth account without profile'));
  assert.ok(plan.manualReview.some(row => row.issues.includes('ambiguous identity reference')));
  assert.equal(plan.changes.length, 0);
});

test('Firestore rule entry points use the same policy', () => {
  const { readFileSync } = require('node:fs');
  const path = require('node:path');
  const read = name => readFileSync(path.join(__dirname, '..', name), 'utf8');
  assert.equal(read('firestore.rules'), read('firestore.emulator.rules'));
});
