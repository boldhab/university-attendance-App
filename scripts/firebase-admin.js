'use strict';

const fs = require('node:fs');
const admin = require('firebase-admin');
const { firebaseTarget } = require('./firebase-target');

function initFirebaseAdmin({ seed = false } = {}) {
  const { mode, projectId } = firebaseTarget(process.env, seed);
  const options = { projectId };
  if (mode === 'live-inspect') {
    let credentials;
    try {
      credentials = JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'));
    } catch {
      throw new Error('Cannot read the configured service account.');
    }
    if (credentials.project_id !== projectId || credentials.type !== 'service_account') {
      throw new Error('Service account and selected project do not match.');
    }
    options.credential = admin.credential.cert(credentials);
  }
  const app = admin.initializeApp(options);
  return { admin, db: admin.firestore(app), auth: admin.auth(app), projectId };
}

async function listAllAuthUsers(auth) {
  const users = [];
  let pageToken;
  do {
    const page = await auth.listUsers(1000, pageToken);
    users.push(...page.users);
    pageToken = page.pageToken;
  } while (pageToken);
  return users;
}

module.exports = { initFirebaseAdmin, listAllAuthUsers };
