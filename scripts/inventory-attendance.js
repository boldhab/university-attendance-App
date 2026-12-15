'use strict';

const { initFirebaseAdmin, listAllAuthUsers } = require('./firebase-admin');
const { attendanceFindings, recordingFindings } = require('./schema');
const { planLegacyIdentities } = require('./legacy-identity-plan');
const { identity } = require('../docs/architecture/schema-v1.json');

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--dry-run')) {
    throw new Error('Only dry-run inventory is supported.');
  }
  const { db, auth, projectId } = initFirebaseAdmin({ seed: true });
  const names = Object.keys(identity);
  const [snapshots, authUsers] = await Promise.all([
    db.runTransaction(transaction => Promise.all(names.map(name => transaction.get(db.collection(name)))),
      { readOnly: true }),
    listAllAuthUsers(auth),
  ]);
  const data = Object.fromEntries(names.map((name, i) =>
    [name, snapshots[i].docs.map(doc => ({ ...doc.data(), _docId: doc.id }))],
  ));
  const records = data.attendance_records;
  const profiles = data.students.filter(doc => doc.userId === doc._docId);
  const sessionIds = new Set(data.attendance_sessions.map(doc => doc._docId));
  const findings = attendanceFindings(profiles, records, sessionIds);
  for (const doc of data.students) {
    if (doc.userId !== doc._docId) findings.push({ id: doc._docId, issue: 'student profile UID mismatch' });
  }
  const summary = Object.create(null);
  for (const { issue } of findings) summary[issue] = (summary[issue] ?? 0) + 1;
  const plan = planLegacyIdentities(data, new Set(authUsers.map(user => user.uid)));
  const recording = recordingFindings(data);
  console.log(JSON.stringify({ projectId, records: records.length, summary, findings, plan, recording }));
}

main().catch(() => {
  console.error('Attendance inventory supports only dry-run and requires the isolated Firebase emulators.');
  process.exitCode = 1;
});
