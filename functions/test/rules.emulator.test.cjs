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
      setDoc(doc(db, 'schedules', 'assigned'), { teacherId: 'teacher', departmentId: 'dept', year: '1', semester: '1' }),
      setDoc(doc(db, 'schedules', 'unrelated'), { teacherId: 'otherTeacher', departmentId: 'other', year: '1', semester: '1' }),
      setDoc(doc(db, 'attendance_sessions', 'mine'), { scheduleId: 'assigned' }),
      setDoc(doc(db, 'attendance_sessions', 'other'), { scheduleId: 'unrelated' }),
      setDoc(doc(db, 'attendance_records', 'record'), { studentId: 'student', sessionId: 'mine' }),
      setDoc(doc(db, 'attendance_records', 'other'), { studentId: 'otherStudent', sessionId: 'other' }),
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
});

test('pending and inactive accounts have bounded reads', async () => {
  await assertSucceeds(getDoc(doc(dbFor('pending'), 'users', 'pending')));
  await assertFails(getDoc(doc(dbFor('pending'), 'departments', 'dept')));
  await assertFails(getDoc(doc(dbFor('missing'), 'departments', 'dept')));
  await assertFails(getDoc(doc(dbFor('pending'), 'attendance_records', 'record')));
  await assertFails(getDoc(doc(dbFor('inactive'), 'departments', 'dept')));
  await assertFails(getDoc(doc(dbFor('inactive'), 'courses', 'course')));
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
  await assertSucceeds(getDocs(query(collection(teacher, 'schedules'), where('teacherId', '==', 'teacher'))));
  await assertFails(getDocs(collection(teacher, 'schedules')));
});

test('attendance read bounds and server-only attendance mutations', async () => {
  const student = dbFor('student');
  const teacher = dbFor('teacher');
  await assertSucceeds(getDocs(query(collection(student, 'attendance_records'), where('studentId', '==', 'student'))));
  await assertFails(getDoc(doc(student, 'attendance_records', 'other')));
  await assertFails(getDocs(collection(student, 'attendance_records')));
  await assertSucceeds(getDocs(query(collection(teacher, 'attendance_records'), where('sessionId', '==', 'mine'))));
  await assertFails(getDoc(doc(teacher, 'attendance_records', 'other')));
  await assertFails(getDocs(collection(teacher, 'attendance_records')));
  await assertSucceeds(getDocs(query(collection(teacher, 'attendance_sessions'), where('scheduleId', '==', 'assigned'))));
  await assertFails(getDoc(doc(teacher, 'attendance_sessions', 'other')));
  await assertFails(setDoc(doc(teacher, 'attendance_sessions', 'new'), { scheduleId: 'assigned' }));
  await assertFails(setDoc(doc(student, 'attendance_records', 'new'), { studentId: 'student' }));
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
