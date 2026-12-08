'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { firebaseTarget } = require('./firebase-target');

const demo = {
  ATTENDIFY_ENV: 'emulator',
  FIREBASE_PROJECT_ID: 'demo-attendify',
  FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
  FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
};

test('explicit demo target accepts fixture operations', () => {
  assert.equal(firebaseTarget(demo, true).projectId, 'demo-attendify');
});

test('missing, conflicting and non-local targets fail before SDK initialization', () => {
  for (const env of [
    {},
    { ...demo, FIRESTORE_EMULATOR_HOST: 'localhost:8080' },
    { ...demo, FIREBASE_PROJECT_ID: 'attendify-e8b91' },
    { ...demo, GOOGLE_APPLICATION_CREDENTIALS: '/path/to/key' },
    { ...demo, GOOGLE_CLOUD_PROJECT: 'attendify-e8b91' },
    { ...demo, FIREBASE_CONFIG: '{}' },
  ]) {
    assert.throws(() => firebaseTarget(env, true));
  }
});

test('authorized live inspection is rejected for writes, CI or tests', () => {
  const live = {
    ATTENDIFY_ENV: 'live-inspect', FIREBASE_PROJECT_ID: 'attendify-e8b91',
    ATTENDIFY_LIVE_READ: 'authorized', GOOGLE_APPLICATION_CREDENTIALS: '/path/to/key',
  };
  assert.equal(firebaseTarget(live).mode, 'live-inspect');
  assert.throws(() => firebaseTarget(live, true));
  assert.throws(() => firebaseTarget({ ...live, CI: 'true' }));
  assert.throws(() => firebaseTarget({ ...live, NODE_ENV: 'test' }));
});
