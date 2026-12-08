'use strict';

const DEMO_PROJECT = 'demo-attendify';
const LIVE_PROJECT = 'attendify-e8b91';

function firebaseTarget(env, seed = false) {
  const { ATTENDIFY_ENV: mode, FIREBASE_PROJECT_ID: projectId } = env;
  const authHost = env.FIREBASE_AUTH_EMULATOR_HOST;
  const firestoreHost = env.FIRESTORE_EMULATOR_HOST;
  if ([env.GCLOUD_PROJECT, env.GOOGLE_CLOUD_PROJECT].some(value => value && value !== projectId) ||
      env.FIREBASE_CONFIG) {
    throw new Error('Conflicting Firebase environment configuration.');
  }
  if (mode === 'emulator' && projectId === DEMO_PROJECT &&
      authHost === '127.0.0.1:9099' && firestoreHost === '127.0.0.1:8080' &&
      !env.GOOGLE_APPLICATION_CREDENTIALS) {
    return { mode, projectId };
  }
  if (!seed && mode === 'live-inspect' && projectId === LIVE_PROJECT &&
      !authHost && !firestoreHost && env.ATTENDIFY_LIVE_READ === 'authorized' &&
      env.GOOGLE_APPLICATION_CREDENTIALS && !env.CI && env.NODE_ENV !== 'test') {
    return { mode, projectId };
  }
  throw new Error('Firebase target rejected. Select the demo emulators or explicitly authorized live inspection.');
}

module.exports = { firebaseTarget };
