'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { attendanceFindings } = require('./schema');

const students = [{ studentId: 'UNI-1', userId: 'uid-1' }];
const canonical = { _docId: 'canonical', studentId: 'uid-1', sessionId: 's1', status: 'Permission', timestamp: 123 };

test('canonical attendance and permission status are accepted', () => {
  assert.deepEqual(attendanceFindings(students, [canonical]), []);
});

test('legacy references are resolved before duplicate detection', () => {
  const legacy = { ...canonical, _docId: 'legacy', studentId: 'UNI-1' };
  assert.deepEqual(attendanceFindings(students, [canonical, legacy]).map(f => f.issue), [
    'legacy university identifier', 'duplicate canonical attendance pair',
  ]);
});

test('ambiguous ownership and invalid values are flagged', () => {
  const record = { ...canonical, studentId: 'UNI-1', status: 'unknown', timestamp: 0 };
  assert.deepEqual(attendanceFindings([...students, { studentId: 'UNI-1', userId: 'uid-2' }], [record])
    .map(f => f.issue), ['unresolved student reference', 'invalid status or timestamp']);
});

test('missing and unknown relationships and document identity are classified separately', () => {
  const missing = { ...canonical, studentId: '', sessionId: null, id: 'different' };
  const unknown = { ...canonical, studentId: 'unknown', sessionId: 'unknown' };
  const sessions = new Set(['s1']);
  assert.deepEqual(attendanceFindings(students, [missing, unknown], sessions).map(f => f.issue), [
    'missing student reference', 'missing session reference', 'document ID mismatch',
    'unresolved student reference', 'unknown session reference',
  ]);
});

test('a university identifier colliding with a different Firebase UID is unresolved', () => {
  const profiles = [...students, { studentId: 'uid-1', userId: 'uid-2' }];
  assert.deepEqual(attendanceFindings(profiles, [canonical]).map(f => f.issue), [
    'ambiguous UID and university identifier',
  ]);
});
