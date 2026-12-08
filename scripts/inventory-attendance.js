'use strict';

const { initFirebaseAdmin } = require('./firebase-admin');
const { attendanceFindings } = require('./schema');

async function main() {
  if (process.argv.slice(2).join(' ') !== '--dry-run') {
    throw new Error('Explicit dry run required.');
  }
  const { db } = initFirebaseAdmin({ seed: true });
  const [students, sessions, records] = await Promise.all(
    ['students', 'attendance_sessions', 'attendance_records'].map(collection => db.collection(collection).get()),
  );
  const profiles = students.docs.flatMap(doc => {
    const profile = doc.data();
    return profile.userId === doc.id ? [profile] : [];
  });
  const sessionIds = new Set(sessions.docs.map(doc => doc.id));
  const findings = attendanceFindings(
    profiles, records.docs.map(doc => ({ ...doc.data(), _docId: doc.id })), sessionIds,
  );
  for (const doc of students.docs) {
    if (doc.get('userId') !== doc.id) findings.push({ id: doc.id, issue: 'student profile UID mismatch' });
  }
  const summary = Object.create(null);
  for (const { issue } of findings) summary[issue] = (summary[issue] ?? 0) + 1;
  console.log(JSON.stringify({ projectId: 'demo-attendify', records: records.size, summary, findings }));
}

main().catch(() => {
  console.error('Attendance inventory requires --dry-run and the isolated Firebase emulators.');
  process.exitCode = 1;
});
