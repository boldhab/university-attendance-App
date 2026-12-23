const assert = require('node:assert/strict');
const { test } = require('node:test');
const { accountPolicy, requireActive, assertDemoEnvironment, registrationInput } = require('../lib/policy');

const admin = { id: 'auth-uid', role: 'admin', status: 'active' };
const codes = code => error => error.code === code;

test('active authority derives from the UID-keyed profile', () => {
  assert.deepEqual(requireActive(admin, 'auth-uid', ['admin']), { role: 'admin', status: 'active' });
  assert.throws(() => accountPolicy(undefined, 'auth-uid'), codes('profile_required'));
  assert.throws(() => accountPolicy(admin, 'another-uid'), codes('profile_required'));
  assert.throws(() => accountPolicy({ ...admin, role: 'owner' }, 'auth-uid'), codes('profile_required'));
});

test('pending, inactive and wrong roles fail active administrator authorization', () => {
  for (const profile of [
    { ...admin, status: 'pending' }, { ...admin, status: 'inactive' }, { ...admin, role: 'teacher' },
  ]) {
    assert.throws(() => requireActive(profile, 'auth-uid', ['admin']), codes('permission_denied'));
  }
});

test('registration rejects extra fields and malformed properties', () => {
  const input = { name: ' Student ', studentId: 'UNI-1', departmentId: 'dept', year: '1', semester: '1' };
  assert.equal(registrationInput(input).name, 'Student');
  for (const bad of [
    { ...input, uid: 'spoof' }, { ...input, role: 'admin' }, { ...input, status: 'active' },
    { ...input, departmentId: 'nested/path' }, { ...input, name: '' }, { ...input, year: 1 },
  ]) {
    assert.throws(() => registrationInput(bad), codes('invalid_input'));
  }
});

test('backend refuses cloud, external hosts and conflicting project configuration', () => {
  const demo = {
    FUNCTIONS_EMULATOR: 'true', GCLOUD_PROJECT: 'demo-attendify',
    FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099', FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
  };
  assert.doesNotThrow(() => assertDemoEnvironment(demo));
  for (const env of [{}, { ...demo, GCLOUD_PROJECT: 'live' }, { ...demo, FIRESTORE_EMULATOR_HOST: 'external:8080' }]) {
    assert.throws(() => assertDemoEnvironment(env), codes('service_unavailable'));
  }
});

test('account policy enum values match the shared v1 contract', () => {
  const { roles, statuses } = require('../lib/policy');
  const { enums } = require('../../docs/architecture/schema-v1.json');
  assert.deepEqual(roles, enums.role);
  assert.deepEqual(statuses, enums.accountStatus);
});

test('resolveFunctionsEnvironment supports emulator and online modes and rejects mixed configs', () => {
  const { resolveFunctionsEnvironment } = require('../lib/policy');
  const demo = {
    FUNCTIONS_EMULATOR: 'true', GCLOUD_PROJECT: 'demo-attendify',
    FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099', FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
  };
  assert.deepEqual(resolveFunctionsEnvironment(demo), { mode: 'emulator', projectId: 'demo-attendify' });
  assert.deepEqual(resolveFunctionsEnvironment({ GCLOUD_PROJECT: 'attendify-219da' }), {
    mode: 'online', projectId: 'attendify-219da',
  });
  assert.deepEqual(resolveFunctionsEnvironment({ FIREBASE_CONFIG: JSON.stringify({ projectId: 'attendify-219da' }) }), {
    mode: 'online', projectId: 'attendify-219da',
  });
  for (const invalid of [
    {},
    { GCLOUD_PROJECT: 'demo-attendify' },
    { GCLOUD_PROJECT: 'attendify-219da', FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080' },
  ]) {
    assert.throws(() => resolveFunctionsEnvironment(invalid), codes('service_unavailable'));
  }
});
