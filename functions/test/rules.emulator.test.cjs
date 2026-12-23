const fs = require('node:fs');
const { before, after, test } = require('node:test');
const { assertFails, assertSucceeds, initializeTestEnvironment } = require('@firebase/rules-unit-testing');
const { collection, doc, getDoc, getDocs, query, setDoc, updateDoc, where } = require('firebase/firestore');
const { projectId, requireEmulators } = require('./emulator-context.cjs');

requireEmulators();
let env;
const dbFor = uid => env.authenticatedContext(uid).firestore();
const users = {
  admin: ['admin', 'active'], teacher: ['teacher', 'active'], otherTeacher: ['teacher', 'active'],
  student: ['student', 'active'], otherStudent: ['student', 'active'],
  pending: ['student', 'pending'], inactive: ['student', 'inactive'],
  pendingTeacher: ['teacher', 'pending'], inactiveTeacher: ['teacher', 'inactive'],
};

before(async () => {
  env = await initializeTestEnvironment({
    projectId,
    firestore: { host: '127.0.0.1', port: 8080, rules: fs.readFileSync('../firestore.emulator.rules', 'utf8') },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await Promise.all([
      ...Object.entries(users).map(([uid, [role, status]]) => setDoc(doc(db, 'users', uid), { id: uid, role, status, name: 'Fixture' })),
      setDoc(doc(db, 'students', 'student'), { userId: 'student', departmentId: 'dept', year: '1', semester: '1' }),
      setDoc(doc(db, 'teachers', 'teacher'), { userId: 'teacher', departmentId: 'dept' }),
      setDoc(doc(db, 'departments', 'dept'), { name: 'Example' }),
      setDoc(doc(db, 'courses', 'course'), { name: 'Example', departmentId: 'dept', year: '1', semester: '1' }),
      setDoc(doc(db, 'courses', 'unrelated'), { name: 'Other', departmentId: 'other', year: '1', semester: '1' }),
      setDoc(doc(db, 'schedules', 'assigned'), { teacherId: 'teacher', teacherUid: 'teacher', departmentId: 'dept', year: '1', semester: '1' }),
      setDoc(doc(db, 'schedules', 'legacyTeacher'), { teacherId: 'teacher', departmentId: 'other' }),
      setDoc(doc(db, 'schedules', 'unrelated'), { teacherId: 'otherTeacher', teacherUid: 'otherTeacher', departmentId: 'other', year: '1', semester: '1' }),
      setDoc(doc(db, 'attendance_sessions', 'mine'), { scheduleId: 'assigned', teacherUid: 'teacher', lifecycleVersion: 1 }),
      setDoc(doc(db, 'attendance_sessions', 'other'), { scheduleId: 'unrelated', teacherUid: 'otherTeacher', lifecycleVersion: 1 }),
      setDoc(doc(db, 'attendance_sessions', 'legacy'), { scheduleId: 'assigned', teacherUid: 'teacher', isActive: false }),
      setDoc(doc(db, 'attendance_records', 'record'), { studentId: 'student', studentUid: 'student', sessionId: 'mine' }),
      setDoc(doc(db, 'attendance_records', 'legacy'), { studentId: 'student', sessionId: 'other' }),
      setDoc(doc(db, 'attendance_records', 'other'), { studentId: 'otherStudent', studentUid: 'otherStudent', sessionId: 'other' }),
      setDoc(doc(db, 'attendance_correction_requests', 'studentRequest'), {
        studentUid: 'student', teacherUid: 'teacher', status: 'PENDING',
      }),
      setDoc(doc(db, 'attendance_correction_requests', 'otherRequest'), {
        studentUid: 'otherStudent', teacherUid: 'otherTeacher', status: 'PENDING',
      }),
      setDoc(doc(db, 'notifications', 'own'), { userId: 'student', isRead: false }),
      setDoc(doc(db, 'notifications', 'other'), { userId: 'otherStudent', isRead: false }),
      setDoc(doc(db, 'unknown', 'private'), { data: true }),
    ]);
  });
});

after(async () => {
  await env?.cleanup();
});

test('anonymous and missing-profile accounts lack protected access', async () => {
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'users', 'student')));
  await assertFails(getDoc(doc(dbFor('missing'), 'courses', 'course')));
});

test('own profile is readable, privileged writes and unrelated reads are denied', async () => {
  const db = dbFor('student');
  await assertSucceeds(getDoc(doc(db, 'users', 'student')));
  await assertFails(getDoc(doc(db, 'users', 'otherStudent')));
  await assertSucceeds(updateDoc(doc(db, 'users', 'student'), { name: 'New name' }));
  await assertFails(updateDoc(doc(db, 'users', 'student'), { role: 'admin' }));
  await assertFails(updateDoc(doc(dbFor('pending'), 'users', 'pending'), { status: 'active' }));
  await assertFails(setDoc(doc(dbFor('missing'), 'users', 'missing'), { role: 'teacher', status: 'active' }));
  await assertFails(updateDoc(doc(db, 'users', 'student'), { password: 'synthetic-invalid-field' }));
  await assertFails(getDocs(collection(dbFor('teacher'), 'students')));
});

test('administrator reads and trusted-only writes use distinct boundaries', async () => {
  const admin = dbFor('admin');
  await assertSucceeds(getDocs(collection(admin, 'users')));
  await assertSucceeds(getDocs(collection(admin, 'attendance_records')));
  await assertFails(updateDoc(doc(admin, 'users', 'pending'), { status: 'active' }));
  await assertFails(setDoc(doc(dbFor('teacher'), 'courses', 'forbidden'), { name: 'Example' }));
  await assertFails(setDoc(doc(dbFor('student'), 'courses', 'forbidden'), { name: 'Example' }));
  await assertFails(getDoc(doc(admin, 'unknown', 'private')));
  for (const collectionName of ['teacher_provisioning', 'teacher_identity_keys', 'attendance_corrections', 'schedule_locks']) {
    for (const uid of ['admin', 'teacher', 'student', 'pending', 'inactive']) {
      await assertFails(getDoc(doc(dbFor(uid), collectionName, 'private')));
      await assertFails(setDoc(doc(dbFor(uid), collectionName, 'private'), { uid, state: 'complete' }));
    }
    const anonymous = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(anonymous, collectionName, 'private')));
    await assertFails(setDoc(doc(anonymous, collectionName, 'private'), { state: 'complete' }));
  }
});

test('pending and inactive accounts have bounded reads', async () => {
  await assertSucceeds(getDoc(doc(dbFor('pending'), 'users', 'pending')));
  await assertFails(getDoc(doc(dbFor('pending'), 'departments', 'dept')));
  await assertFails(getDoc(doc(dbFor('missing'), 'departments', 'dept')));
  await assertFails(getDoc(doc(dbFor('pending'), 'attendance_records', 'record')));
  await assertFails(getDoc(doc(dbFor('inactive'), 'departments', 'dept')));
  await assertFails(getDoc(doc(dbFor('inactive'), 'courses', 'course')));
});

test('correction requests require active ownership role', async () => {
  const requests = 'attendance_correction_requests';

  await assertSucceeds(getDoc(doc(dbFor('student'), requests, 'studentRequest')));
  await assertSucceeds(getDoc(doc(dbFor('teacher'), requests, 'studentRequest')));
  await assertSucceeds(getDoc(doc(dbFor('admin'), requests, 'studentRequest')));

  await assertFails(getDoc(doc(dbFor('pending'), requests, 'studentRequest')));
  await assertFails(getDoc(doc(dbFor('inactive'), requests, 'studentRequest')));
  await assertFails(getDoc(doc(dbFor('pendingTeacher'), requests, 'studentRequest')));
  await assertFails(getDoc(doc(dbFor('inactiveTeacher'), requests, 'studentRequest')));

  await assertFails(getDoc(doc(dbFor('otherStudent'), requests, 'studentRequest')));
  await assertFails(getDoc(doc(dbFor('otherTeacher'), requests, 'studentRequest')));
  await assertFails(getDoc(doc(dbFor('student'), requests, 'otherRequest')));
  await assertFails(getDoc(doc(dbFor('teacher'), requests, 'otherRequest')));

  await assertFails(setDoc(doc(dbFor('student'), requests, 'forged'), {
    studentUid: 'student', teacherUid: 'teacher',
  }));
});

test('academic scope uses explicit cohort and teacher queries', async () => {
  const student = dbFor('student');
  const teacher = dbFor('teacher');
  await assertSucceeds(getDoc(doc(student, 'courses', 'course')));
  await assertSucceeds(getDocs(query(collection(teacher, 'courses'), where('departmentId', '==', 'dept'))));
  await assertFails(getDoc(doc(teacher, 'courses', 'unrelated')));
  await assertFails(getDocs(collection(teacher, 'courses')));
  await assertSucceeds(getDoc(doc(student, 'schedules', 'assigned')));
  await assertFails(getDoc(doc(student, 'schedules', 'unrelated')));
  await assertSucceeds(getDocs(query(collection(student, 'schedules'),
    where('departmentId', '==', 'dept'), where('year', '==', '1'), where('semester', '==', '1'))));
  await assertSucceeds(getDocs(query(collection(teacher, 'schedules'), where('teacherUid', '==', 'teacher'))));
  await assertFails(getDoc(doc(teacher, 'schedules', 'legacyTeacher')));
  await assertFails(getDocs(query(collection(teacher, 'schedules'), where('teacherId', '==', 'teacher'))));
  await assertFails(getDocs(collection(teacher, 'schedules')));
});

test('attendance read bounds and server-only attendance mutations', async () => {
  const student = dbFor('student');
  const teacher = dbFor('teacher');
  await assertSucceeds(getDocs(query(collection(student, 'attendance_records'), where('studentUid', '==', 'student'))));
  await assertFails(getDoc(doc(student, 'attendance_records', 'other')));
  await assertFails(getDocs(collection(student, 'attendance_records')));
  await assertSucceeds(getDocs(query(collection(teacher, 'attendance_records'), where('sessionId', '==', 'mine'))));
  await assertFails(getDoc(doc(teacher, 'attendance_records', 'other')));
  await assertFails(getDocs(collection(teacher, 'attendance_records')));
  await assertSucceeds(getDocs(query(collection(teacher, 'attendance_sessions'), where('teacherUid', '==', 'teacher'),
    where('lifecycleVersion', '==', 1))));
  await assertFails(getDocs(query(collection(teacher, 'attendance_sessions'), where('scheduleId', '==', 'assigned'))));
  await assertFails(getDoc(doc(teacher, 'attendance_sessions', 'legacy')));
  await assertSucceeds(getDoc(doc(dbFor('admin'), 'attendance_sessions', 'legacy')));
  await assertFails(updateDoc(doc(teacher, 'attendance_sessions', 'mine'), { status: 'closed' }));
  await assertFails(updateDoc(doc(dbFor('admin'), 'attendance_sessions', 'mine'), { teacherUid: 'otherTeacher' }));
  await assertFails(getDoc(doc(teacher, 'attendance_sessions', 'other')));
  await assertFails(setDoc(doc(teacher, 'attendance_sessions', 'new'), { scheduleId: 'assigned' }));
  await assertFails(getDoc(doc(student, 'attendance_records', 'legacy')));
  await assertFails(getDocs(query(collection(student, 'attendance_records'), where('studentId', '==', 'student'))));
  await assertFails(setDoc(doc(student, 'attendance_records', 'new'), { studentId: 'student', studentUid: 'student' }));
});

test('notification recipients can update only the read flag', async () => {
  const student = dbFor('student');
  await assertSucceeds(getDocs(query(collection(student, 'notifications'), where('userId', '==', 'student'))));
  await assertFails(getDocs(collection(student, 'notifications')));
  await assertFails(getDoc(doc(student, 'notifications', 'other')));
  await assertSucceeds(updateDoc(doc(student, 'notifications', 'own'), { isRead: true }));
  await assertFails(updateDoc(doc(student, 'notifications', 'own'), { userId: 'otherStudent' }));
  await assertFails(setDoc(doc(dbFor('teacher'), 'notifications', 'new'), { userId: 'student' }));
});

test('session and attendance access stay with the immutable owner after schedule reassignment', async () => {
  const teacher = dbFor('teacher');
  await env.withSecurityRulesDisabled(async context => {
    await updateDoc(doc(context.firestore(), 'schedules', 'assigned'), { teacherUid: 'otherTeacher' });
  });
  await assertSucceeds(getDoc(doc(teacher, 'attendance_sessions', 'mine')));
  await assertSucceeds(getDoc(doc(teacher, 'attendance_records', 'record')));
  await assertFails(getDoc(doc(dbFor('otherTeacher'), 'attendance_sessions', 'mine')));
  await assertFails(getDoc(doc(dbFor('otherTeacher'), 'attendance_records', 'record')));
});

test('academic relationship documents permit only owner queries and trusted writes', async () => {
  const relationships = [
    ['student_course_enrollments', 'studentUid', 'student', 'otherStudent', 'teacher'],
    ['teacher_course_assignments', 'teacherUid', 'teacher', 'otherTeacher', 'student'],
  ];
  await env.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await Promise.all(relationships.flatMap(([name, field, owner, other]) => [
      setDoc(doc(db, name, 'own'), { [field]: owner, status: 'active' }),
      setDoc(doc(db, name, 'other'), { [field]: other, status: 'active' }),
    ]));
  });
  for (const [name, field, owner, other, wrongRole] of relationships) {
    const db = dbFor(owner);
    await assertSucceeds(getDoc(doc(db, name, 'own')));
    await assertSucceeds(getDocs(query(collection(db, name), where(field, '==', owner))));
    await assertSucceeds(getDocs(collection(dbFor('admin'), name)));
    await assertFails(getDoc(doc(db, name, 'other')));
    await assertFails(getDoc(doc(dbFor(other), name, 'own')));
    await assertFails(getDoc(doc(dbFor(wrongRole), name, 'own')));
    await assertFails(getDoc(doc(dbFor('inactive'), name, 'own')));
    await assertFails(getDocs(collection(db, name)));
    await assertFails(updateDoc(doc(db, name, 'own'), { status: 'ended' }));
    await assertFails(setDoc(doc(dbFor('admin'), name, 'direct'), { [field]: owner }));
  }
  for (const name of ['academic_periods', 'academic_years', 'semesters', 'course_sections', 'academic_keys', 'academic_control']) {
    await assertFails(setDoc(doc(dbFor('admin'), name, 'direct'), { status: 'active' }));
  }
});

test('recording credentials, counters, capacity and receipt mutations are private to trusted code', async () => {
  const privateCollections = ['attendance_credentials', 'attendance_projections', 'attendance_receipt_proofs'];
  await env.withSecurityRulesDisabled(async context => {
    for (const name of privateCollections) {
      await setDoc(doc(context.firestore(), name, 'mine'), { version: 1, sessionId: 'mine' });
    }
  });
  for (const actor of [null, 'student', 'pending', 'inactive', 'teacher', 'otherTeacher', 'admin']) {
    const db = actor ? dbFor(actor) : env.unauthenticatedContext().firestore();
    for (const name of privateCollections) {
      await assertFails(getDoc(doc(db, name, 'mine')));
      await assertFails(setDoc(doc(db, name, 'mine'), { expiresAt: Date.now() + 60_000 }));
    }
    await assertFails(updateDoc(doc(db, 'attendance_sessions', 'mine'), { attendanceCount: 0, maxStudents: 200 }));
    await assertFails(setDoc(doc(db, 'attendance_records', 'forged'), { sessionId: 'mine', studentUid: actor }));
    await assertFails(updateDoc(doc(db, 'attendance_records', 'record'), { status: 'Permission', studentUid: actor }));
    const { deleteDoc } = require('firebase/firestore');
    await assertFails(deleteDoc(doc(db, 'attendance_records', 'record')));
  }
  for (const actor of ['student', 'teacher', 'admin']) {
    await assertSucceeds(getDoc(doc(dbFor(actor), 'attendance_records', 'record')));
  }
});
