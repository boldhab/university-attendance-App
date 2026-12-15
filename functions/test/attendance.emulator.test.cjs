const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { createHash, randomBytes, randomUUID } = require('node:crypto');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { recordAttendance, attendanceId } = require('../lib/attendance');
const { projectId, requireEmulators } = require('./emulator-context.cjs');

requireEmulators();
const app = initializeApp({ projectId });
const db = getFirestore(app);
const auth = getAuth(app);
const prefix = randomUUID().slice(0, 8);
const uid = suffix => `${prefix}-${suffix}`;
const tokens = {};
const courseId = uid('course');
const departmentId = uid('department');
const academicPeriodId = uid('period');
const sectionId = uid('section');
const teacherUid = uid('teacher');
const periodStart = Date.now() - 3_600_000;
const periodEnd = Date.now() + 3_600_000;
const hash = (...values) => createHash('sha256').update(JSON.stringify(values)).digest('hex');
const enrolled = (student, period = academicPeriodId) => db.doc(`student_course_enrollments/${hash(uid(student), courseId, period)}`);

async function invoke(operation, actor, body) {
  const response = await fetch(`http://127.0.0.1:5001/${projectId}/us-central1/${operation}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(actor ? { Authorization: `Bearer ${tokens[actor]}` } : {}) },
    body: JSON.stringify(body),
  });
  return [response.status, await response.json()];
}

before(async () => {
  await Promise.all(Object.entries({
    teacher: ['teacher', 'active'], outsider: ['teacher', 'active'], admin: ['admin', 'active'],
    first: ['student', 'active'], second: ['student', 'active'], third: ['student', 'active'],
    pendingTeacher: ['teacher', 'pending'], inactiveTeacher: ['teacher', 'inactive'], pending: ['student', 'pending'], inactive: ['student', 'inactive'], unenrolled: ['student', 'active'],
    withdrawn: ['student', 'active'], section: ['student', 'active'], period: ['student', 'active'],
  }).map(async ([actor, [role, status]]) => {
    const email = `${uid(actor)}@example.test`;
    const password = randomUUID();
    await auth.createUser({ uid: uid(actor), email, password });
    const response = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    assert.equal(response.status, 200);
    tokens[actor] = (await response.json()).idToken;
    await db.doc(`users/${uid(actor)}`).set({ id: uid(actor), role, status });
    if (role === 'student') await db.doc(`students/${uid(actor)}`).set({ userId: uid(actor), studentId: uid(`number-${actor}`) });
  }));

  const batch = db.batch();
  batch.set(db.doc(`departments/${departmentId}`), { id: departmentId, name: 'Computing' });
  batch.set(db.doc(`courses/${courseId}`), { id: courseId, departmentId, year: '1', semester: '1', sectionRequired: true });
  batch.set(db.doc(`academic_periods/${academicPeriodId}`), {
    id: academicPeriodId, academicVersion: 1, status: 'active', startsAt: periodStart, endsAt: periodEnd,
  });
  batch.set(db.doc(`course_sections/${sectionId}`), { id: sectionId, departmentId, courseId, academicPeriodId, year: '1', semester: '1' });
  const id = hash(teacherUid, courseId, academicPeriodId, sectionId);
  batch.set(db.doc(`teacher_course_assignments/${id}`), {
    id, teacherUid, courseId, academicPeriodId, sectionId, academicVersion: 1, status: 'active',
  });
  for (const actor of ['first', 'second', 'third', 'withdrawn', 'section', 'period']) {
    const period = actor === 'period' ? uid('other-period') : academicPeriodId;
    const ref = enrolled(actor, period);
    batch.set(ref, {
      id: ref.id, studentUid: uid(actor), courseId, departmentId, academicPeriodId: period,
      sectionId: actor === 'section' ? uid('other-section') : sectionId, academicVersion: 1,
      status: actor === 'withdrawn' ? 'withdrawn' : 'active',
    });
  }
  await batch.commit();
});

after(async () => { await deleteApp(app); });

async function start(label, maxStudents = 0) {
  const scheduleId = uid(label);
  await db.doc(`schedules/${scheduleId}`).set({
    scheduleId, teacherUid, teacherId: teacherUid, courseId, departmentId, academicPeriodId, sectionId,
    startTime: '08:00', endTime: '10:00', year: '1', semester: '1',
  });
  const request = { scheduleId, requestId: randomUUID(), durationMinutes: 5, maxStudents };
  const [status, body] = await invoke('startAttendanceSession', 'teacher', request);
  assert.equal(status, 200);
  const { sessionId } = body.session;
  assert.ok(!Object.hasOwn(body.session, 'credential') && !Object.hasOwn(body.session, 'generation'));
  const packet = await display({ sessionId });
  return { ...packet, request };
}

function issue(session, expectedGeneration = null, actor = 'teacher') {
  return invoke('attendanceDisplayCredential', actor, { sessionId: session.sessionId, expectedGeneration });
}

async function display(session, expectedGeneration = null) {
  const [status, packet] = await issue(session, expectedGeneration);
  assert.equal(status, 200);
  const match = /^ATTENDIFY2\.([^.]*)\.([1-9][0-9]*)\.([A-Za-z0-9_-]{32})$/.exec(packet.qrPayload);
  assert.ok(match && match[1] === session.sessionId && Number(match[2]) === packet.generation);
  assert.ok(packet.sessionStartedAt <= packet.serverTime);
  assert.ok(packet.credentialExpiresAt > packet.serverTime && packet.credentialExpiresAt <= packet.sessionExpiresAt);
  assert.ok(packet.nextRefreshAt > packet.serverTime && packet.nextRefreshAt <= packet.credentialExpiresAt);
  return { ...packet, credential: `v2.${match[2]}.${match[3]}` };
}

function credentialRef(session) {
  return db.doc(`attendance_credentials/${session.sessionId}`);
}

function submit(actor, session, override = {}) {
  const { sessionId, credential } = session;
  return invoke('recordStudentAttendance', actor, { sessionId, credential, method: 'qr', ...override });
}

function sessionRef(session) {
  return db.doc(`attendance_sessions/${session.sessionId}`);
}

async function counts(session, total, counter = total) {
  const rows = await db.collection('attendance_records').where('sessionId', '==', session.sessionId).get();
  assert.equal(rows.size, total);
  assert.equal((await sessionRef(session).get()).get('attendanceCount'), counter);
  return rows;
}

async function reject(actor, session, status, code, override) {
  assert.deepEqual(await submit(actor, session, override), [status, { error: code }]);
}

test('real student token, private credential and authoritative receipt', async () => {
  const session = await start('authorized', 1);
  const [stateStatus, state] = await invoke('attendanceSessionState', 'teacher', { sessionId: session.sessionId });
  assert.equal(stateStatus, 200);
  assert.ok(!Object.hasOwn(state.sessions[0], 'credential'));
  const [retryStatus, replay] = await invoke('startAttendanceSession', 'teacher', session.request);
  assert.equal(retryStatus, 200);
  assert.ok(!Object.hasOwn(replay.session, 'credential'));
  for (const actor of ['first', 'outsider']) {
    const [denied] = await invoke('attendanceSessionState', actor, { sessionId: session.sessionId });
    assert.equal(denied, 403);
  }
  const metadata = (await sessionRef(session).get()).data();
  assert.ok(!Object.hasOwn(metadata, 'qrCode') && !Object.hasOwn(metadata, 'credential'));

  // Simulate a lost first response by discarding its receipt.
  assert.equal((await submit('first', session))[0], 200);
  const [repeated, receipt] = await submit('first', session, { method: 'manual' });
  assert.equal(repeated, 200);
  assert.equal(receipt.result, 'already_recorded');
  const rows = await counts(session, 1);
  const expectedId = hash(session.sessionId, uid('first'));
  const stored = rows.docs[0].data();
  assert.equal(rows.docs[0].id, expectedId);
  assert.equal(receipt.record.id, expectedId);
  assert.equal(receipt.record.studentUid, uid('first'));
  assert.equal(stored.studentId, uid('first'));
  assert.equal(stored.method, 'qr');
  assert.equal(stored.status, 'Present');
  assert.equal(stored.academicPeriodId, academicPeriodId);
  assert.equal(stored.timestamp, receipt.record.timestamp);
  assert.ok(stored.timestamp >= metadata.startedAt && stored.timestamp < metadata.expiresAt);
  await reject('second', session, 409, 'session_capacity_reached');

  assert.equal((await invoke('closeAttendanceSession', 'teacher', { sessionId: session.sessionId }))[0], 200);
  assert.equal((await submit('first', session))[1].result, 'already_recorded');
  await reject('first', session, 403, 'invalid_attendance_credential', { credential: randomBytes(24).toString('base64url') });
  await reject('second', session, 409, 'session_closed');
  await counts(session, 1);
});

test('rejects unauthenticated, forged, ineligible and cross-session submissions', async () => {
  const session = await start('authorization');
  const other = await start('other');
  await reject(null, session, 401, 'authentication_required');
  for (const actor of ['teacher', 'admin']) await reject(actor, session, 403, 'student_role_required');
  for (const actor of ['pending', 'inactive']) await reject(actor, session, 403, `account_${actor}`);
  for (const extra of [{ studentUid: uid('second') }, { status: 'Absent' }, { timestamp: 1 }, { attendanceCount: 0 }]) {
    await reject('first', session, 400, 'invalid_input', extra);
  }
  await reject('first', session, 400, 'invalid_input', { sessionId: 'wrong/path' });
  await reject('first', session, 404, 'session_not_found', { sessionId: uid('missing') });
  await reject('first', session, 403, 'invalid_attendance_credential', { credential: other.credential });
  await reject('unenrolled', session, 403, 'enrollment_required');
  await reject('withdrawn', session, 403, 'enrollment_inactive');
  await reject('section', session, 403, 'enrollment_section_mismatch');
  await reject('period', session, 403, 'enrollment_required');
  await sessionRef(session).update({ academicPeriodId: uid('missing-period') });
  await reject('first', session, 409, 'academic_period_unavailable');
  await sessionRef(session).update({ academicPeriodId: null });
  await reject('first', session, 409, 'session_academic_scope_unavailable');
  await counts(session, 0);
});

test('time and stored lifecycle states prohibit new writes', async () => {
  const session = await start('expiry');
  await sessionRef(session).update({ startedAt: Date.now() - 10_000, expiresAt: Date.now() - 1 });
  await reject('first', session, 409, 'session_expired');
  await sessionRef(session).update({ status: 'expired' });
  await reject('first', session, 409, 'session_expired');
  await sessionRef(session).update({ status: 'closed' });
  await reject('first', session, 409, 'session_closed');
  await sessionRef(session).update({ status: 'invented' });
  await reject('first', session, 409, 'session_unavailable');
  await counts(session, 0);
});

test('six simultaneous duplicate requests create one record and increment once', async () => {
  const session = await start('dedupe');
  const responses = await Promise.all(Array.from({ length: 6 }, () => submit('first', session)));
  assert.deepEqual(responses.map(([status]) => status), [200, 200, 200, 200, 200, 200]);
  assert.equal(responses.filter(([, body]) => body.result === 'recorded').length, 1);
  assert.equal(responses.filter(([, body]) => body.result === 'already_recorded').length, 5);
  await counts(session, 1);
});

test('two students compete for one remaining seat and zero capacity remains unlimited', async () => {
  const session = await start('capacity', 2);
  assert.equal((await submit('first', session))[1].result, 'recorded');
  const contest = await Promise.all(['second', 'third'].map(actor => submit(actor, session)));
  assert.deepEqual(contest.map(([status]) => status).sort(), [200, 409]);
  assert.equal(contest.find(([status]) => status === 409)[1].error, 'session_capacity_reached');
  await counts(session, 2);
  const unlimited = await start('unlimited');
  for (const actor of ['first', 'second', 'third']) assert.equal((await submit(actor, unlimited))[1].result, 'recorded');
  await counts(unlimited, 3);
});

test('closure, withdrawal and account deactivation serialize with attendance', async () => {
  for (const [label, code, mutate, restore] of [
    ['close-race', 'session_closed', session => invoke('closeAttendanceSession', 'teacher', { sessionId: session.sessionId }), () => {}],
    ['withdraw-race', 'enrollment_inactive', () => enrolled('first').update({ status: 'withdrawn' }), () => enrolled('first').update({ status: 'active' })],
    ['inactive-race', 'account_inactive', () => db.doc(`users/${uid('first')}`).update({ status: 'inactive' }), () => db.doc(`users/${uid('first')}`).update({ status: 'active' })],
  ]) {
    const session = await start(label);
    try {
      const [response, mutation] = await Promise.all([submit('first', session), mutate(session)]);
      if (label === 'close-race') assert.equal(mutation[0], 200);
      if (response[0] === 200) assert.equal(response[1].result, 'recorded');
      else assert.deepEqual(response, [code === 'session_closed' ? 409 : 403, { error: code }]);
      await counts(session, response[0] === 200 ? 1 : 0);
      if (label === 'inactive-race' || response[0] !== 200) {
        await reject('first', session, code === 'session_closed' ? 409 : 403, code);
      }
    } finally {
      await restore();
    }
  }
});

test('historical identities and invalid, missing or inconsistent counters fail closed', async () => {
  const session = await start('history');
  const legacy = db.doc(`attendance_records/${uid('legacy')}`);
  const historical = { studentId: uid('number-first'), sessionId: session.sessionId, status: 'Present', timestamp: Date.now() };
  await legacy.set(historical);
  await reject('first', session, 409, 'attendance_reconciliation_required');
  await sessionRef(session).update({ attendanceCount: 1 });
  await reject('second', session, 409, 'attendance_reconciliation_required');
  await sessionRef(session).update({ recordingVersion: 0 });
  await reject('first', session, 409, 'legacy_session_unverified');
  assert.deepEqual((await legacy.get()).data(), historical);
  await counts(session, 1);

  const invalid = await start('bad-count', 1);
  const { FieldValue } = require('firebase-admin/firestore');
  for (const missingOrInvalid of [FieldValue.delete(), -1, 0.5, 2, '0', 1]) {
    await sessionRef(invalid).update({ attendanceCount: missingOrInvalid });
    await reject('first', invalid, 409, 'attendance_reconciliation_required');
  }
  await counts(invalid, 0, 1);
});

test('Firestore commit failure leaves the counter and deterministic record unchanged', async () => {
  const session = await start('rollback');
  const existing = db.doc(`departments/${departmentId}`);
  const failCommit = new Proxy(db, {
    get(target, prop) {
      if (prop === 'runTransaction') return callback => target.runTransaction(async tx => {
        const result = await callback(tx);
        tx.create(existing, { id: departmentId });
        return result;
      });
      const value = Reflect.get(target, prop);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  await assert.rejects(recordAttendance(failCommit, uid('first'), {
    sessionId: session.sessionId, credential: session.credential, method: 'qr',
  }), { code: 6 });
  assert.equal((await db.doc(`attendance_records/${attendanceId(session.sessionId, uid('first'))}`).get()).exists, false);
  await counts(session, 0);
  assert.equal((await db.doc(`attendance_receipt_proofs/${attendanceId(session.sessionId, uid('first'))}`).get()).exists, false);
  assert.equal((await submit('first', session))[1].result, 'recorded');
  await counts(session, 1);
});

test('issuance requires the active owner, canonical session and valid generation request', async () => {
  const session = await start('issuer');
  for (const actor of ['first', 'admin', 'outsider', 'pendingTeacher', 'inactiveTeacher']) {
    assert.deepEqual(await issue(session, null, actor), [403, { error: 'permission_denied' }]);
  }
  assert.deepEqual(await issue(session, null, null), [401, { error: 'authentication_required' }]);
  assert.deepEqual(await issue({ sessionId: uid('missing') }), [403, { error: 'permission_denied' }]);
  assert.deepEqual(await issue(session, 0), [400, { error: 'invalid_input' }]);
  await auth.updateUser(teacherUid, { disabled: true });
  try {
    assert.deepEqual(await issue(session), [401, { error: 'invalid_authentication' }]);
  } finally {
    await auth.updateUser(teacherUid, { disabled: false });
  }
  await sessionRef(session).update({ academicPeriodId: null });
  assert.deepEqual(await issue(session), [409, { error: 'session_academic_scope_unavailable' }]);
});

test('opaque generation timing, expiry bounds and concurrent automatic rotation', async () => {
  const initial = await start('automatic');
  const { issuedAt, expiresAt } = (await credentialRef(initial).get()).data();
  assert.equal(expiresAt - issuedAt, 45_000);
  assert.ok((await display(initial)).credential === initial.credential);
  const ended = Date.now() - 1_000;
  await credentialRef(initial).update({ issuedAt: ended - 45_000, expiresAt: ended });
  await reject('first', initial, 409, 'attendance_credential_expired');
  const rotated = await Promise.all(Array.from({ length: 4 }, () => display(initial)));
  assert.ok(rotated.every(packet => packet.credential === rotated[0].credential));
  assert.equal(rotated[0].generation, initial.generation + 1);
  assert.ok(rotated[0].credential !== initial.credential);
  await reject('first', initial, 409, 'attendance_credential_rotated');
  await counts(initial, 0);

  const bounded = await start('bounded');
  const boundary = Date.now() + 20_000;
  await credentialRef(bounded).delete();
  await sessionRef(bounded).update({ expiresAt: boundary });
  const final = await display(bounded);
  assert.equal(final.credentialExpiresAt, boundary);
  assert.equal(final.sessionExpiresAt, boundary);
  await sessionRef(bounded).update({ expiresAt: Date.now() - 1 });
  assert.deepEqual(await issue(bounded), [409, { error: 'session_expired' }]);
  await reject('second', final, 409, 'session_expired');
});

test('manual refresh uses generation CAS and original receipts survive rotation, expiry and closure', async () => {
  const initial = await start('manual');
  // Discard the first response before refreshing the credential.
  assert.equal((await submit('first', initial))[0], 200);
  const old = (await counts(initial, 1)).docs[0].data();
  const [first, concurrent] = await Promise.all([display(initial, initial.generation), display(initial, initial.generation)]);
  assert.equal(first.generation, initial.generation + 1);
  assert.ok(first.credential === concurrent.credential && first.credential !== initial.credential);
  assert.ok((await display(initial, initial.generation)).credential === first.credential);
  await reject('second', initial, 409, 'attendance_credential_rotated');
  await reject('first', first, 403, 'invalid_attendance_credential');
  for (const credential of ['v3.1.' + randomBytes(24).toString('base64url'), 'broken', 'v2.01.' + randomBytes(24).toString('base64url')]) {
    await reject('second', initial, 400, 'invalid_attendance_credential_format', { credential });
  }
  await reject('second', initial, 403, 'invalid_attendance_credential', {
    credential: `v2.${first.generation}.${randomBytes(24).toString('base64url')}`,
  });
  assert.equal((await invoke('closeAttendanceSession', 'teacher', { sessionId: initial.sessionId }))[0], 200);
  const [status, response] = await submit('first', initial, { method: 'manual' });
  assert.equal(status, 200);
  assert.equal(response.result, 'already_recorded');
  assert.equal(response.record.timestamp, old.timestamp);
  assert.deepEqual((await counts(initial, 1)).docs[0].data(), old);
  assert.deepEqual(await issue(initial), [409, { error: 'session_closed' }]);
  await reject('second', first, 409, 'session_closed');
  const proof = (await db.doc(`attendance_receipt_proofs/${old.id}`).get()).data();
  assert.deepEqual(Object.keys(proof).sort(), ['sessionId', 'studentUid', 'verifier']);
  assert.ok(/^[0-9a-f]{64}$/.test(proof.verifier));
});

test('legacy ATT-06 receipt recovery survives promotion without preserving the old raw token', async () => {
  const session = await start('legacy-receipt');
  const record = (await submit('first', session))[1].record;
  const token = randomBytes(24).toString('base64url');
  await db.doc(`attendance_receipt_proofs/${record.id}`).delete();
  await credentialRef(session).set({ version: 1, sessionId: session.sessionId, token });
  const legacy = { ...session, credential: token };
  await reject('second', legacy, 403, 'attendance_credential_rotated');
  assert.equal((await submit('first', legacy))[1].result, 'already_recorded');
  const active = await display(session);
  const stored = (await credentialRef(session).get()).data();
  assert.equal(stored.version, 2);
  assert.ok(stored.token !== token && stored.legacyReceiptHash === hash('attendance', session.sessionId, token));
  assert.equal((await submit('first', legacy))[1].result, 'already_recorded');
  await reject('second', legacy, 403, 'attendance_credential_rotated');
  await reject('first', active, 403, 'invalid_attendance_credential');
  await counts(session, 1);
});

test('rotation versus attendance and closure serialize on Firestore reads', async () => {
  const old = await start('rotate-race');
  const [[status, result], rotated] = await Promise.all([submit('first', old), display(old, old.generation)]);
  assert.equal(rotated.generation, 2);
  assert.ok(status === 200 && result.result === 'recorded' || status === 409 && result.error === 'attendance_credential_rotated');
  await counts(old, status === 200 ? 1 : 0);
  if (status === 200) assert.equal((await submit('first', old))[1].result, 'already_recorded');
  await reject('second', old, 409, 'attendance_credential_rotated');

  const closing = await start('issue-close-race');
  const [[attempt, payload], [closed]] = await Promise.all([
    issue(closing, closing.generation), invoke('closeAttendanceSession', 'teacher', { sessionId: closing.sessionId }),
  ]);
  assert.equal(closed, 200);
  assert.ok(attempt === 200 && payload.generation === 2 || attempt === 409 && payload.error === 'session_closed');
  assert.deepEqual(await issue(closing), [409, { error: 'session_closed' }]);
  await reject('first', closing, 409, 'session_closed');
});

test('projector exchanges one scoped grant, rejects replay and follows owner rotation and revocation', async () => {
  const session = await start('projection');
  const other = await start('projection-other');
  const body = { sessionId: session.sessionId };
  for (const actor of ['first', 'outsider', 'inactiveTeacher']) {
    assert.deepEqual(await invoke('createAttendanceProjection', actor, body), [403, { error: 'permission_denied' }]);
  }
  const [created, { pairingCode }] = await invoke('createAttendanceProjection', 'teacher', body);
  assert.equal(created, 200);
  const exchanged = await Promise.all(Array.from({ length: 2 }, () =>
    invoke('exchangeAttendanceProjection', null, { authorization: pairingCode })));
  assert.deepEqual(exchanged.map(([status]) => status).sort(), [200, 403]);
  const { authorization } = exchanged.find(([status]) => status === 200)[1];
  const read = () => invoke('readAttendanceProjection', null, { authorization });
  const [allowed, projected] = await read();
  assert.equal(allowed, 200);
  assert.equal(projected.sessionId, session.sessionId);
  assert.ok(projected.qrPayload === session.qrPayload);
  const swapped = authorization.replace(session.sessionId, other.sessionId);
  assert.deepEqual(await invoke('readAttendanceProjection', null, { authorization: swapped }), [403, { error: 'projection_revoked' }]);
  const current = await display(session, session.generation);
  assert.ok((await read())[1].qrPayload === current.qrPayload);
  assert.deepEqual(await invoke('readAttendanceProjection', null, { authorization, sessionId: other.sessionId }), [400, { error: 'invalid_input' }]);
  assert.deepEqual(await invoke('recordStudentAttendance', null, { sessionId: session.sessionId, credential: authorization, method: 'qr' }),
    [401, { error: 'authentication_required' }]);
  assert.deepEqual(await invoke('revokeAttendanceProjection', 'outsider', body), [403, { error: 'permission_denied' }]);
  assert.deepEqual(await invoke('revokeAttendanceProjection', 'teacher', body), [200, { revoked: true }]);
  assert.deepEqual(await read(), [403, { error: 'projection_revoked' }]);
  await counts(session, 0);
});

test('projector rejects expired pairing, expired grants, closed sessions and deactivated teachers', async () => {
  const session = await start('projection-expiry');
  const body = { sessionId: session.sessionId };
  const privateRef = db.doc(`attendance_projections/${session.sessionId}`);
  const pair = async () => {
    const [status, value] = await invoke('createAttendanceProjection', 'teacher', body);
    assert.equal(status, 200);
    return value.pairingCode;
  };
  const exchange = authorization => invoke('exchangeAttendanceProjection', null, { authorization });
  const read = authorization => invoke('readAttendanceProjection', null, { authorization });
  const first = await pair();
  await privateRef.update({ pairExpiresAt: Date.now() - 1 });
  assert.deepEqual(await exchange(first), [403, { error: 'projection_expired' }]);
  const [exchanged, { authorization }] = await exchange(await pair());
  assert.equal(exchanged, 200);
  await auth.updateUser(teacherUid, { disabled: true });
  try {
    assert.deepEqual(await read(authorization), [403, { error: 'projection_revoked' }]);
  } finally {
    await auth.updateUser(teacherUid, { disabled: false });
  }
  const profile = db.doc(`users/${teacherUid}`);
  await profile.update({ status: 'inactive' });
  try {
    assert.deepEqual(await read(authorization), [403, { error: 'permission_denied' }]);
  } finally {
    await profile.update({ status: 'active' });
  }
  await privateRef.update({ expiresAt: Date.now() - 1 });
  assert.deepEqual(await read(authorization), [403, { error: 'projection_expired' }]);
  const [paired, current] = await exchange(await pair());
  assert.equal(paired, 200);
  assert.equal((await invoke('closeAttendanceSession', 'teacher', body))[0], 200);
  assert.deepEqual(await read(current.authorization), [409, { error: 'session_closed' }]);
  assert.deepEqual(await invoke('createAttendanceProjection', 'teacher', body), [409, { error: 'session_closed' }]);
  await sessionRef(session).update({ status: 'active', expiresAt: Date.now() - 1 });
  assert.deepEqual(await read(current.authorization), [409, { error: 'session_expired' }]);
});
