const assert = require('node:assert/strict');

const projectId = 'demo-attendify';

function requireEmulators() {
  assert.equal(process.env.ATTENDIFY_ENV, 'emulator');
  assert.equal(process.env.FIREBASE_PROJECT_ID, projectId);
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, '127.0.0.1:9099');
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
  assert.ok(!process.env.GOOGLE_APPLICATION_CREDENTIALS);
}

module.exports = { projectId, requireEmulators };
