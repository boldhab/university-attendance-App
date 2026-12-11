const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { randomUUID } = require('node:crypto');
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { projectId, requireEmulators } = require('./emulator-context.cjs');

requireEmulators();
const app = initializeApp({ projectId });
const auth = getAuth(app);
const db = getFirestore(app);
const prefix = randomUUID().slice(0, 8);
const uid = suffix => `${prefix}-${suffix}`;
const identities = {};

async function signIn(email, password) {
  const response = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  assert.equal(response.status, 200);
  return (await response.json()).idToken;
}

async function invoke(endpoint, token, body = {}) {
  const response = await fetch(`http://127.0.0.1:5001/${projectId}/us-central1/${endpoint}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return [response.status, await response.json()];
}

const registration = { name: 'Synthetic Student', studentId: `UNI-${prefix}`, departmentId: uid('department'), year: '1', semester: '1' };

before(async () => {
  await db.doc(`departments/${registration.departmentId}`).set({ id: registration.departmentId, name: 'Example' });
  for (const [suffix, role, status] of [
    ['admin', 'admin', 'active'], ['teacher', 'teacher', 'active'], ['student', 'student', 'active'],
    ['pending', 'student', 'pending'], ['inactive', 'student', 'inactive'],
    ['new'], ['missing'], ['duplicate'], ['disabled', 'teacher', 'active'],
  ]) {
    const email = `${uid(suffix)}@example.test`;
    const password = randomUUID();
    await auth.createUser({ uid: uid(suffix), email, password });
    identities[suffix] = await signIn(email, password);
    if (role) await db.doc(`users/${uid(suffix)}`).set({ id: uid(suffix), role, status });
  }
  await auth.updateUser(uid('disabled'), { disabled: true });
});

after(async () => { await deleteApp(app); });

test('auth rejects absent, invalid and disabled credentials', async () => {
  assert.equal((await invoke('accountContext'))[0], 401);
  assert.equal((await invoke('accountContext', 'invalid'))[0], 401);
  assert.equal((await invoke('accountContext', identities.disabled))[0], 401);
});

test('authorization checks authoritative profile and account status', async () => {
  assert.deepEqual(await invoke('activeContext', identities.teacher), [
    200, { uid: uid('teacher'), role: 'teacher', status: 'active' },
  ]);
  assert.equal((await invoke('accountContext', identities.missing))[0], 403);
  assert.equal((await invoke('accountContext', identities.pending))[0], 200);
  assert.equal((await invoke('activeContext', identities.pending))[0], 403);
  assert.equal((await invoke('activeContext', identities.inactive))[0], 403);
});

test('registration validates shape, role, status and identity fields', async () => {
  for (const body of [
    {}, { ...registration, year: 1 }, { ...registration, uid: uid('admin') },
    { ...registration, role: 'admin' }, { ...registration, status: 'active' },
  ]) {
    assert.equal((await invoke('registerStudent', identities.new, body))[0], 400);
  }
  assert.equal((await invoke('registerStudent', identities.new, { ...registration, departmentId: 'absent' }))[0], 400);
  assert.equal((await db.doc(`users/${uid('new')}`).get()).exists, false);
});

test('registration is atomic, idempotent and preserves approved accounts', async () => {
  const results = await Promise.all([
    invoke('registerStudent', identities.new, registration),
    invoke('registerStudent', identities.duplicate, registration),
  ]);
  assert.deepEqual(results.map(([status]) => status).sort(), [200, 409]);
  const winner = results[0][0] === 200 ? 'new' : 'duplicate';
  const loser = winner === 'new' ? 'duplicate' : 'new';
  assert.equal((await db.doc(`users/${uid(loser)}`).get()).exists, false);
  assert.equal((await db.doc(`students/${uid(loser)}`).get()).exists, false);
  assert.deepEqual(await invoke('registerStudent', identities[winner], registration), [
    200, { uid: uid(winner), status: 'pending' },
  ]);
  assert.equal((await invoke('registerStudent', identities.admin, registration))[0], 409);
  const profile = (await db.doc(`users/${uid(winner)}`).get()).data();
  assert.equal(profile.role, 'student');
  assert.equal(profile.status, 'pending');
  assert.equal((await db.doc(`students/${uid(winner)}`).get()).data().userId, uid(winner));
});

test('approval is limited to active administrators and idempotent', async () => {
  const input = { studentUid: uid('pending') };
  await db.doc(`students/${input.studentUid}`).set({ userId: input.studentUid });
  for (const identity of ['student', 'teacher', 'pending', 'inactive']) {
    assert.equal((await invoke('approveStudent', identities[identity], input))[0], 403);
  }
  assert.equal((await invoke('approveStudent', identities.admin, { ...input, role: 'admin' }))[0], 400);
  assert.equal((await invoke('approveStudent', identities.admin, input))[0], 200);
  assert.equal((await invoke('approveStudent', identities.admin, input))[0], 200);
  assert.equal((await db.doc(`users/${input.studentUid}`).get()).data().status, 'active');
  assert.equal((await invoke('approveStudent', identities.admin, { studentUid: uid('inactive') }))[0], 409);
});

test('registration catalogue exposes department names without other stored fields', async () => {
  await db.doc(`departments/${registration.departmentId}`).update({ internal: 'hidden fixture' });
  const response = await fetch(`http://127.0.0.1:5001/${projectId}/us-central1/registrationDepartments`);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.departments.find(value => value.id === registration.departmentId), {
    id: registration.departmentId, name: 'Example',
  });
});

test('real emulator Auth tokens reach Firestore and the trusted backend for all active roles', async () => {
  for (const role of ['admin', 'teacher', 'student']) {
    assert.deepEqual(await invoke('activeContext', identities[role]), [
      200, { uid: uid(role), role, status: 'active' },
    ]);
    const response = await fetch(
      `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents/users/${uid(role)}`,
      { headers: { Authorization: `Bearer ${identities[role]}` } },
    );
    assert.equal(response.status, 200);
    assert.equal((await response.json()).fields.role.stringValue, role);
  }
});

test('trusted endpoints reject unsupported methods and non-JSON requests', async () => {
  const endpoint = `http://127.0.0.1:5001/${projectId}/us-central1/accountContext`;
  assert.equal((await fetch(endpoint)).status, 405);
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain', Authorization: `Bearer ${identities.student}` },
    body: '{}',
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: 'invalid_input' });
});
