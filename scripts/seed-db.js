/**
 * seed-db.js
 *
 * Idempotent database seed script for the isolated demo-attendify project.
 *
 * Usage:
 *   bash scripts/emulators.sh seed --dry-run     (default: previews all operations without writing)
 *   bash scripts/emulators.sh seed --confirm     (executes writes after project ID verification)
 *
 * Safety guarantees:
 * - Preserves existing administrator account and all existing records
 * - Never deletes any documents
 * - Uses synthetic @attendify.test identities only
 * - Never prints passwords, private keys, or tokens
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { initFirebaseAdmin } = require('./firebase-admin');

const args = process.argv.slice(2);
const isConfirm = args.includes('--confirm');
const isDryRun = !isConfirm || args.includes('--dry-run');

const DEPARTMENT = {
  id: 'dept_se',
  name: 'Software Engineering',
  code: 'SE',
  status: 'active',
  academicVersion: 1,
};

const COURSES = [
  { id: 'course_se_401', name: 'Mobile Application Development', departmentId: 'dept_se', year: '4', semester: '1' },
  { id: 'course_se_402', name: 'Software Testing and Quality Assurance', departmentId: 'dept_se', year: '4', semester: '1' },
  { id: 'course_se_403', name: 'Software Security', departmentId: 'dept_se', year: '4', semester: '1' },
  { id: 'course_se_404', name: 'Machine Learning', departmentId: 'dept_se', year: '4', semester: '1' },
  { id: 'course_se_405', name: 'Component-Based Software Engineering', departmentId: 'dept_se', year: '4', semester: '1' },
  { id: 'course_se_406', name: 'Event-Driven Programming', departmentId: 'dept_se', year: '4', semester: '1' },
];

const TEACHERS = [
  { key: 't1', name: 'Dr. Dawit Bekele', email: 'teacher1@attendify.test', specialization: 'Mobile & Distributed Systems' },
  { key: 't2', name: 'Prof. Sara Tadesse', email: 'teacher2@attendify.test', specialization: 'Software Quality & Security' },
  { key: 't3', name: 'Dr. Yonas Alemu', email: 'teacher3@attendify.test', specialization: 'AI & Software Architecture' },
];

const STUDENTS = [
  { key: 's01', studentId: 'SE4-001', name: 'Abebe Kebede', email: 'student01@attendify.test' },
  { key: 's02', studentId: 'SE4-002', name: 'Bethlehem Girma', email: 'student02@attendify.test' },
  { key: 's03', studentId: 'SE4-003', name: 'Chala Tesfaye', email: 'student03@attendify.test' },
  { key: 's04', studentId: 'SE4-004', name: 'Dina Solomon', email: 'student04@attendify.test' },
  { key: 's05', studentId: 'SE4-005', name: 'Elias Haile', email: 'student05@attendify.test' },
  { key: 's06', studentId: 'SE4-006', name: 'Frehiwot Mulugeta', email: 'student06@attendify.test' },
  { key: 's07', studentId: 'SE4-007', name: 'Girma Desta', email: 'student07@attendify.test' },
  { key: 's08', studentId: 'SE4-008', name: 'Hanna Assefa', email: 'student08@attendify.test' },
  { key: 's09', studentId: 'SE4-009', name: 'Isaac Worku', email: 'student09@attendify.test' },
  { key: 's10', studentId: 'SE4-010', name: 'Kalkidan Negash', email: 'student10@attendify.test' },
];

const SCHEDULE_TEMPLATES = [
  { scheduleId: 'sched_se_401', courseId: 'course_se_401', teacherKey: 't1', dayOfWeek: 'Monday', startTime: '09:00', endTime: '10:30' },
  { scheduleId: 'sched_se_402', courseId: 'course_se_402', teacherKey: 't2', dayOfWeek: 'Monday', startTime: '11:00', endTime: '12:30' },
  { scheduleId: 'sched_se_403', courseId: 'course_se_403', teacherKey: 't2', dayOfWeek: 'Tuesday', startTime: '09:00', endTime: '10:30' },
  { scheduleId: 'sched_se_404', courseId: 'course_se_404', teacherKey: 't3', dayOfWeek: 'Wednesday', startTime: '14:00', endTime: '15:30' },
  { scheduleId: 'sched_se_405', courseId: 'course_se_405', teacherKey: 't3', dayOfWeek: 'Thursday', startTime: '10:00', endTime: '11:30' },
  { scheduleId: 'sched_se_406', courseId: 'course_se_406', teacherKey: 't1', dayOfWeek: 'Friday', startTime: '09:00', endTime: '10:30' },
];

async function ensureDoc(db, collection, docId, payload, stats) {
  const ref = db.collection(collection).doc(docId);
  const snap = await ref.get();
  if (snap.exists) {
    stats.skipped++;
    return false;
  }
  if (!isDryRun) {
    try {
      await ref.create(payload);
    } catch (error) {
      if (error.code !== 6) throw error;
      stats.skipped++;
      return false;
    }
  }
  stats.created++;
  return true;
}

function generatePassword() {
  return crypto.randomBytes(12).toString('base64url') + '!A1';
}

async function ensureAuthUser(auth, email, displayName, role, stats, credentialsList) {
  try {
    const existing = await auth.getUserByEmail(email);
    stats.authSkipped++;
    return existing.uid;
  } catch (err) {
    if (err.code !== 'auth/user-not-found') throw err;
    if (isDryRun) {
      stats.authCreated++;
      return `dryrun_uid_${email.split('@')[0]}`;
    }
    const password = generatePassword();
    const created = await auth.createUser({
      email,
      password,
      displayName,
      emailVerified: true,
    });
    credentialsList.push({ role, email, uid: created.uid, password });
    stats.authCreated++;
    return created.uid;
  }
}

async function main() {
  const { db, auth, projectId } = initFirebaseAdmin({ seed: true });

  console.log(`\n=== Attendify Database Seed (${isDryRun ? 'DRY-RUN MODE' : 'EMULATOR WRITE MODE'}) ===`);
  console.log(`Project ID: ${projectId}`);
  if (isDryRun) {
    console.log('No changes will be written. Pass --confirm to execute.\n');
  }

  const stats = { created: 0, skipped: 0, authCreated: 0, authSkipped: 0 };
  const credentialsList = [];

  // 1. Department
  await ensureDoc(db, 'departments', DEPARTMENT.id, DEPARTMENT, stats);

  // 2. Courses
  for (const course of COURSES) {
    await ensureDoc(db, 'courses', course.id, {
      ...course, code: course.id.replace('course_se_', 'SE'), credits: 3,
      sectionRequired: true, status: 'active', academicVersion: 1,
    }, stats);
  }

  const accountFixtures = [
    { name: 'Demo Administrator', email: 'admin@attendify.test', role: 'admin', status: 'active' },
    { name: 'Pending Student', email: 'pending@attendify.test', role: 'student', status: 'pending', studentId: 'DEMO-PENDING' },
    { name: 'Rejected Student', email: 'rejected@attendify.test', role: 'student', status: 'inactive', studentId: 'DEMO-REJECTED', lastStudentAction: 'reject' },
    { name: 'Inactive Student', email: 'inactive@attendify.test', role: 'student', status: 'inactive', studentId: 'DEMO-INACTIVE' },
  ];
  for (const { name, email, role, status, studentId, lastStudentAction } of accountFixtures) {
    const uid = await ensureAuthUser(auth, email, name, role, stats, credentialsList);
    await ensureDoc(db, 'users', uid, { id: uid, name, email, role, status, ...(lastStudentAction ? { lastStudentAction } : {}) }, stats);
    if (studentId) {
      await ensureDoc(db, 'students', uid, {
        userId: uid, studentId, departmentId: DEPARTMENT.id, year: '4', semester: '1',
      }, stats);
    }
  }

  // 3. Teachers (Auth + users + teachers)
  const teacherUids = {};
  for (const t of TEACHERS) {
    const uid = await ensureAuthUser(auth, t.email, t.name, 'teacher', stats, credentialsList);
    teacherUids[t.key] = uid;
    await ensureDoc(db, 'users', uid, {
      id: uid,
      name: t.name,
      email: t.email,
      role: 'teacher',
      status: 'active',
    }, stats);
    await ensureDoc(db, 'teachers', uid, {
      teacherId: `STAFF-${t.key.toUpperCase()}`,
      userId: uid,
      departmentId: DEPARTMENT.id,
      specialization: t.specialization,
    }, stats);
  }

  // 4. Students (Auth + users + students)
  const studentUids = {};
  for (const s of STUDENTS) {
    const uid = await ensureAuthUser(auth, s.email, s.name, 'student', stats, credentialsList);
    studentUids[s.key] = uid;
    await ensureDoc(db, 'users', uid, {
      id: uid,
      name: s.name,
      email: s.email,
      role: 'student',
      status: 'active',
    }, stats);
    await ensureDoc(db, 'students', uid, {
      studentId: s.studentId,
      userId: uid,
      departmentId: DEPARTMENT.id,
      year: '4',
      semester: '1',
    }, stats);
  }

  // Versioned academic fixtures. Existing records are never replaced or re-parented.
  const yearId = 'demo_academic_year';
  const semesterId = 'demo_semester';
  const periodId = 'demo_academic_period';
  const startYear = new Date().getUTCFullYear();
  const startsOn = `${startYear}-01-01`;
  const endsOn = `${startYear + 1}-07-01`;
  const window = { startsOn, endsOn, startsAt: Date.parse(startsOn), endsAt: Date.parse(endsOn) };
  const metadata = { academicVersion: 1, createdByUid: 'demo_seed', createdAt: new Date() };
  await ensureDoc(db, 'academic_years', yearId, { id: yearId, code: 'DEMO-YEAR', name: 'Demo academic year', ...window, ...metadata, status: 'active' }, stats);
  await ensureDoc(db, 'semesters', semesterId, { id: semesterId, code: 'DEMO-SEM1', name: 'Demo semester', ...metadata, status: 'active' }, stats);
  if (isDryRun) {
    await ensureDoc(db, 'academic_periods', periodId, {}, stats);
  } else {
    const period = db.doc(`academic_periods/${periodId}`);
    const slot = db.doc('academic_control/active_period');
    const created = await db.runTransaction(async transaction => {
      const [prior, current] = await transaction.getAll(period, slot);
      if (prior.exists) return false;
      transaction.create(period, { id: periodId, yearId, semesterId, name: 'Demo academic period', ...window, ...metadata, status: current.exists ? 'draft' : 'active' });
      if (!current.exists) transaction.create(slot, { periodId });
      return true;
    });
    stats[created ? 'created' : 'skipped']++;
  }
  const academicKey = (...scope) => crypto.createHash('sha256').update(JSON.stringify(scope)).digest('hex');
  // 5. Schedules
  for (const sch of SCHEDULE_TEMPLATES) {
    const sectionId = `demo_section_${sch.courseId}`;
    const scope = { courseId: sch.courseId, academicPeriodId: periodId, departmentId: DEPARTMENT.id, year: '4', semester: '1' };
    await ensureDoc(db, 'course_sections', sectionId, { ...scope, ...metadata, id: sectionId, code: 'A', name: 'Section A', status: 'active' }, stats);
    const teacherUid = teacherUids[sch.teacherKey];
    const assignmentId = academicKey(teacherUid, sch.courseId, periodId, sectionId);
    await ensureDoc(db, 'teacher_course_assignments', assignmentId, { ...scope, ...metadata, id: assignmentId, sectionId, teacherUid, status: 'active', note: '' }, stats);
    for (const studentUid of Object.values(studentUids)) {
      const id = academicKey(studentUid, sch.courseId, periodId);
      await ensureDoc(db, 'student_course_enrollments', id, { ...scope, ...metadata, id, sectionId, studentUid, status: studentUid === studentUids.s10 && sch.courseId === 'course_se_406' ? 'withdrawn' : 'active', note: '' }, stats);
    }
    await ensureDoc(db, 'schedules', sch.scheduleId, {
      scheduleId: sch.scheduleId,
      academicPeriodId: periodId,
      sectionId,
      courseId: sch.courseId,
      teacherId: teacherUids[sch.teacherKey],
      teacherUid: teacherUids[sch.teacherKey],
      departmentId: DEPARTMENT.id,
      year: '4',
      semester: '1',
      dayOfWeek: sch.dayOfWeek,
      startTime: sch.startTime,
      endTime: sch.endTime,
      scheduleVersion: 1, status: 'active', revision: 0, timeZone: 'Africa/Addis_Ababa',
    }, stats);
  }

  // 6. Historical Attendance Sessions & 7. Attendance Records
  const now = Date.now();
  const oneDayMs = 24 * 60 * 60 * 1000;

  for (let i = 0; i < SCHEDULE_TEMPLATES.length; i++) {
    const sch = SCHEDULE_TEMPLATES[i];
    const sessionId = `sess_se_40${i + 1}_hist1`;
    const sessionDate = now - (i + 1) * oneDayMs;

    await ensureDoc(db, 'attendance_sessions', sessionId, {
      sessionId,
      scheduleId: sch.scheduleId,
      teacherUid: teacherUids[sch.teacherKey],
      lifecycleVersion: 1,
      courseId: sch.courseId,
      departmentId: DEPARTMENT.id,
      year: '4',
      semester: '1',
      qrCode: `ATTENDIFY:${sessionId}`,
      date: sessionDate,
      createdAt: sessionDate,
      startedAt: sessionDate,
      expiresAt: sessionDate + 15 * 60_000,
      status: 'expired',
      isActive: false,
      durationMinutes: 15,
      maxStudents: 50,
    }, stats);

    // Create deterministic realistic attendance (Present, Absent, Permission)
    for (let j = 0; j < STUDENTS.length; j++) {
      const s = STUDENTS[j];
      const studentUid = studentUids[s.key];
      let status = 'Present';
      if ((i + j) % 9 === 0) status = 'Permission';
      else if ((i + j) % 7 === 0) status = 'Absent';

      const recId = `att_${sessionId}_${s.studentId}`;
      await ensureDoc(db, 'attendance_records', recId, {
        id: recId,
        studentId: studentUid,
        studentUid,
        sessionId,
        status,
        timestamp: sessionDate + (j + 1) * 30000,
      }, stats);
    }
  }

  // Demo-only recording fixtures use a dedicated schedule, leaving teacher 1 free for connected tests.
  const template = SCHEDULE_TEMPLATES.find(schedule => schedule.teacherKey === 't2');
  const fixtureScheduleId = 'zz_demo_attendance_recording';
  const teacherUid = teacherUids[template.teacherKey];
  const scope = {
    scheduleId: fixtureScheduleId, teacherUid, courseId: template.courseId, departmentId: DEPARTMENT.id,
    year: '4', semester: '1', academicPeriodId: periodId, sectionId: `demo_section_${template.courseId}`,
  };
  await ensureDoc(db, 'schedules', fixtureScheduleId, {
    ...scope, teacherId: teacherUid, dayOfWeek: template.dayOfWeek, startTime: template.startTime, endTime: template.endTime,
  }, stats);
  for (const status of ['active', 'closed', 'expired']) {
    const sessionId = `demo_recording_${status}`;
    const session = db.doc(`attendance_sessions/${sessionId}`);
    const credential = db.doc(`attendance_credentials/${sessionId}`);
    const slot = db.doc(`attendance_session_slots/${fixtureScheduleId}`);
    const token = crypto.randomBytes(24).toString('base64url');
    const startedAt = status === 'expired' ? now - 7_200_000 : now;
    const active = status === 'active';
    if (isDryRun) {
      await ensureDoc(db, 'attendance_sessions', sessionId, {}, stats);
      await ensureDoc(db, 'attendance_credentials', sessionId, {}, stats);
      continue;
    }
    const created = await db.runTransaction(async tx => {
      const [prior, priorCredential, current] = await tx.getAll(session, credential, slot);
      if (prior.exists) return 0;
      if (priorCredential.exists || (active && current.exists)) throw new Error('Existing recording fixture needs review');
      tx.create(session, {
        ...scope, sessionId, lifecycleVersion: 1, recordingVersion: 1, date: startedAt,
        createdAt: startedAt, startedAt, expiresAt: startedAt + 3_600_000, status,
        isActive: active, durationMinutes: 60, maxStudents: 2, attendanceCount: 0,
        ...(status === 'closed' ? { closedAt: now, closedByUid: teacherUid } : {}),
      });
      tx.create(credential, {
        version: 2, sessionId, generation: 1, token, issuedAt: startedAt, expiresAt: startedAt + 45_000,
      });
      if (active) tx.create(slot, { sessionId });
      return active ? 3 : 2;
    });
    if (created) stats.created += created;
    else stats.skipped += active ? 3 : 2;
  }

  // 8. Sample Notifications
  for (let j = 0; j < 3; j++) {
    const s = STUDENTS[j];
    const uid = studentUids[s.key];
    const notifId = `notif_welcome_${s.studentId}`;
    await ensureDoc(db, 'notifications', notifId, {
      id: notifId,
      userId: uid,
      title: 'Welcome to Semester 1',
      message: 'Your Software Engineering Year 4 Semester 1 schedules are now available.',
      type: 'info',
      isRead: false,
      createdAt: now - 3600000,
    }, stats);
  }

  if (!isDryRun && credentialsList.length > 0 && !process.env.CI) {
    const credFile = path.resolve(__dirname, `.test-credentials-${crypto.randomUUID()}.json`);
    fs.writeFileSync(credFile, JSON.stringify(credentialsList, null, 2), { mode: 0o600, flag: 'wx' });
    console.log(`Saved ${credentialsList.length} generated test credentials to ${path.basename(credFile)} (mode 0600).`);
  }

  console.log('Summary:');
  console.log(`  Firestore docs ${isDryRun ? 'to create' : 'created'}: ${stats.created}`);
  console.log(`  Firestore docs skipped (already exist): ${stats.skipped}`);
  console.log(`  Auth users ${isDryRun ? 'to create' : 'created'}: ${stats.authCreated}`);
  console.log(`  Auth users skipped (already exist): ${stats.authSkipped}\n`);
}

main().catch((err) => {
  console.error('Seed failed. Check the demo emulator and target configuration.');
  process.exit(1);
});
