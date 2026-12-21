/**
 * inspect-db.js
 *
 * Read-only inspection script for the Attendify Firestore database and Firebase Auth.
 * - Inspects all 9 Firestore collections defined in FirebaseManager.kt
 * - Lists Firebase Authentication users
 * - Masks personally identifiable information (PII) such as emails and names
 * - Checks for missing required fields, duplicates, invalid/orphaned references,
 *   and Auth <-> Firestore mismatches.
 */

const { initFirebaseAdmin, listAllAuthUsers } = require('./firebase-admin');
const { academicFindings, attendanceFindings, recordingFindings } = require('./schema');
const { planLegacyIdentities } = require('./legacy-identity-plan');

const COLLECTIONS = [
  'users',
  'students',
  'teachers',
  'departments',
  'courses',
  'academic_years',
  'semesters',
  'academic_periods',
  'course_sections',
  'student_course_enrollments',
  'teacher_course_assignments',
  'academic_control',
  'schedules',
  'attendance_sessions',
  'attendance_records',
  'notifications',
];

const REQUIRED_FIELDS = {
  users: ['id', 'name', 'email', 'role', 'status'],
  students: ['studentId', 'userId', 'year', 'semester'],
  teachers: ['userId', 'specialization'],
  departments: ['id', 'name'],
  courses: ['id', 'name', 'departmentId', 'year', 'semester'],
  schedules: ['scheduleId', 'courseId', 'teacherId', 'departmentId', 'year', 'semester', 'dayOfWeek', 'startTime', 'endTime'],
  attendance_sessions: ['sessionId', 'scheduleId', 'date', 'isActive', 'durationMinutes'],
  attendance_records: ['id', 'studentId', 'sessionId', 'status', 'timestamp'],
  notifications: ['id', 'userId', 'title', 'message', 'type', 'isRead', 'createdAt'],
};

function maskEmail(email) {
  if (!email || typeof email !== 'string') return '***';
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  const visible = local.slice(0, 2);
  return `${visible}***@${domain}`;
}

function maskName(name) {
  if (!name || typeof name !== 'string') return '***';
  return name
    .split(/\s+/)
    .map((part) => (part.length <= 1 ? '*' : `${part[0]}***`))
    .join(' ');
}

function getValueType(val) {
  if (val === null) return 'null';
  if (Array.isArray(val)) return 'array';
  if (val && typeof val === 'object' && typeof val.toDate === 'function') return 'timestamp';
  return typeof val;
}

async function main() {
  const { db, auth, projectId } = initFirebaseAdmin();
  console.log(`\n=== Attendify Read-Only Database Inspection ===`);
  console.log(`Project ID: ${projectId}\n`);

  const data = {};
  const fieldSchemas = {};

  for (const colName of COLLECTIONS) {
    const snapshot = await db.collection(colName).get();
    const docs = snapshot.docs.map((doc) => ({ ...doc.data(), _docId: doc.id }));
    data[colName] = docs;

    const schema = {};
    for (const doc of docs) {
      for (const [key, val] of Object.entries(doc)) {
        if (key === '_docId') continue;
        if (!schema[key]) schema[key] = new Set();
        schema[key].add(getValueType(val));
      }
    }
    fieldSchemas[colName] = schema;
  }

  // 1. Collection summary
  console.log('--- 1. Firestore Collections Summary ---');
  for (const colName of COLLECTIONS) {
    const docs = data[colName];
    console.log(`\n[${colName}] Count: ${docs.length}`);
    if (docs.length > 0) {
      console.log(`  Document IDs: ${docs.map((d) => d._docId).join(', ')}`);
      const fieldsStr = Object.entries(fieldSchemas[colName])
        .map(([k, types]) => `${k}: ${Array.from(types).join('|')}`)
        .join(', ');
      console.log(`  Fields: { ${fieldsStr} }`);
    }
  }

  // 2. Firebase Auth & User Roles
  console.log('\n--- 2. Firebase Authentication & User Profiles ---');
  const authUsers = await listAllAuthUsers(auth);
  console.log(`Firebase Auth Accounts: ${authUsers.length}`);
  for (const u of authUsers) {
    console.log(
      `  - uid=${u.uid} | email=${maskEmail(u.email)} | verified=${u.emailVerified} | disabled=${u.disabled}`
    );
  }

  const firestoreUsers = data.users || [];
  console.log(`\nFirestore 'users' Profiles: ${firestoreUsers.length}`);
  for (const u of firestoreUsers) {
    console.log(
      `  - docId=${u._docId} | name=${maskName(u.name)} | email=${maskEmail(u.email)} | role=${u.role || 'N/A'} | status=${u.status || 'N/A'}`
    );
  }

  // Auth <-> Firestore cross-check
  const authUids = new Set(authUsers.map((u) => u.uid));
  const fsUserIds = new Set(firestoreUsers.map((u) => u._docId));

  const authWithoutProfile = authUsers.filter((u) => !fsUserIds.has(u.uid));
  const profileWithoutAuth = firestoreUsers.filter((u) => !authUids.has(u._docId));

  console.log(`\nAuth users without Firestore 'users' profile: ${authWithoutProfile.length}`);
  authWithoutProfile.forEach((u) => console.log(`  - uid=${u.uid} (${maskEmail(u.email)})`));

  console.log(`Firestore 'users' profiles without Auth account: ${profileWithoutAuth.length}`);
  profileWithoutAuth.forEach((u) => console.log(`  - docId=${u._docId} (${maskEmail(u.email)})`));

  // 3. Missing required fields
  console.log('\n--- 3. Missing Required Fields ---');
  let missingCount = 0;
  for (const colName of COLLECTIONS) {
    const req = REQUIRED_FIELDS[colName] || [];
    for (const doc of data[colName]) {
      const missing = req.filter((f) => doc[f] === undefined || doc[f] === null || doc[f] === '');
      if (missing.length > 0) {
        missingCount++;
        console.log(`  - [${colName}/${doc._docId}] missing: ${missing.join(', ')}`);
      }
    }
  }
  if (missingCount === 0) console.log('  None found.');

  // 4. Relationship & Orphan Checks
  console.log('\n--- 4. Relationship & Reference Checks ---');
  const deptIds = new Set(data.departments.map((d) => d.id || d._docId));
  const courseIds = new Set(data.courses.map((c) => c.id || c._docId));
  const teacherIds = new Set(data.teachers.flatMap((t) => [t.userId, t.teacherId, t._docId]).filter(Boolean));
  const scheduleIds = new Set(data.schedules.map((s) => s.scheduleId || s._docId));
  const sessionIds = new Set(data.attendance_sessions.map((s) => s.sessionId || s._docId));

  const issues = [];

  for (const s of data.students) {
    if (s.userId && !fsUserIds.has(s.userId)) issues.push(`students/${s._docId} -> missing user ${s.userId}`);
    if (s.departmentId && !deptIds.has(s.departmentId)) issues.push(`students/${s._docId} -> missing department ${s.departmentId}`);
  }
  for (const t of data.teachers) {
    if (t.userId && !fsUserIds.has(t.userId)) issues.push(`teachers/${t._docId} -> missing user ${t.userId}`);
    if (t.departmentId && !deptIds.has(t.departmentId)) issues.push(`teachers/${t._docId} -> missing department ${t.departmentId}`);
  }
  for (const c of data.courses) {
    if (c.departmentId && !deptIds.has(c.departmentId)) issues.push(`courses/${c._docId} -> missing department ${c.departmentId}`);
  }
  for (const sch of data.schedules) {
    if (sch.courseId && !courseIds.has(sch.courseId)) issues.push(`schedules/${sch._docId} -> missing course ${sch.courseId}`);
    if (sch.teacherId && !teacherIds.has(sch.teacherId)) issues.push(`schedules/${sch._docId} -> missing teacher ${sch.teacherId}`);
    if (sch.departmentId && !deptIds.has(sch.departmentId)) issues.push(`schedules/${sch._docId} -> missing department ${sch.departmentId}`);
  }
  for (const ses of data.attendance_sessions) {
    if (ses.scheduleId && !scheduleIds.has(ses.scheduleId)) issues.push(`attendance_sessions/${ses._docId} -> missing schedule ${ses.scheduleId}`);
  }
  for (const rec of data.attendance_records) {
    if (rec.sessionId && !sessionIds.has(rec.sessionId)) issues.push(`attendance_records/${rec._docId} -> missing session ${rec.sessionId}`);
  }
  for (const n of data.notifications) {
    if (n.userId && !fsUserIds.has(n.userId)) issues.push(`notifications/${n._docId} -> missing user ${n.userId}`);
  }

  if (issues.length === 0) {
    console.log('  All references valid (or collections empty).');
  } else {
    issues.forEach((i) => console.log(`  - ${i}`));
  }

  console.log('\n--- 5. Canonical IDs and schema values ---');
  const findings = attendanceFindings(data.students, data.attendance_records);
  for (const { id, issue } of findings) console.log(`  - attendance_records/${id}: ${issue}`);
  for (const user of data.users) {
    if (user.id !== user._docId ||
        !['student', 'teacher', 'admin'].includes(user.role) ||
        !['pending', 'active', 'inactive'].includes(user.status)) {
      issues.push(`users/${user._docId} -> invalid identity, role or status`);
      console.log(`  - users/${user._docId}: invalid identity, role or status`);
    }
  }
  const credentialRows = await db.collection('attendance_credentials').get();
  const sessionExpiry = new Map(data.attendance_sessions.map(row => [row._docId, row.expiresAt]));
  const credentials = new Map(credentialRows.docs.map(doc => {
    const { sessionId, version, token, generation, issuedAt, expiresAt, legacyReceiptHash } = doc.data();
    const rotationValid = version === 2 && Number.isInteger(generation) && generation > 0 &&
      generation <= 2_147_483_647 && Number.isSafeInteger(issuedAt) && Number.isSafeInteger(expiresAt) &&
      issuedAt > 0 && expiresAt > issuedAt && expiresAt - issuedAt <= 45_000 && expiresAt <= sessionExpiry.get(doc.id) &&
      (legacyReceiptHash === undefined || (typeof legacyReceiptHash === 'string' && /^[0-9a-f]{64}$/.test(legacyReceiptHash)));
    return [doc.id, sessionId === doc.id && typeof token === 'string' &&
      /^[A-Za-z0-9_-]{32}$/.test(token) && (version === 1 || rotationValid)];
  }));
  const academics = [...academicFindings(data), ...recordingFindings(data, credentials)];
  for (const { collection, id, issue } of academics) {
    issues.push(`${collection}/${id}: ${issue}`);
    console.log(`  - ${collection}/${id}: ${issue}`);
  }
  const plan = planLegacyIdentities(data, authUids);
  for (const { collection, id, issue } of plan.findings) console.log(`  - ${collection}/${id}: ${issue}`);
  if (findings.length === 0 && plan.findings.length === 0 && issues.length === 0) console.log('  None found.');
  if (process.argv.includes('--validate') &&
      (missingCount || issues.length || plan.findings.length || findings.some(f => f.issue !== 'legacy university identifier'))) {
    process.exitCode = 1;
  }

  console.log('\n=== Inspection Complete ===\n');
}

main().catch((err) => {
  console.error('Inspection failed. Check target authorization and connectivity.');
  process.exit(1);
});
