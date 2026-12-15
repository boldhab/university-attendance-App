'use strict';

function nonEmptyId(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function attendanceFindings(students, attendance, sessionIds) {
  const uids = new Set(students.map(student => student.userId).filter(nonEmptyId));
  const aliases = new Map();
  for (const { studentId, userId } of students) {
    if (!nonEmptyId(studentId) || !nonEmptyId(userId)) continue;
    if (!aliases.has(studentId)) aliases.set(studentId, new Set());
    aliases.get(studentId).add(userId);
  }
  const seen = new Set();
  const findings = [];
  for (const record of attendance) {
    const { studentId, studentUid, sessionId, status, timestamp, _docId } = record;
    let uid = studentId;
    const possibilities = aliases.get(studentId);
    if (Object.hasOwn(record, 'studentUid') && (studentUid !== studentId || !uids.has(studentUid))) {
      findings.push({ id: _docId, issue: 'invalid explicit student UID' });
      uid = undefined;
    } else if (!nonEmptyId(uid)) {
      findings.push({ id: _docId, issue: 'missing student reference' });
      uid = undefined;
    } else if (studentUid === undefined && uids.has(uid) && [...(possibilities ?? [])].some(candidate => candidate !== uid)) {
      findings.push({ id: _docId, issue: 'ambiguous UID and university identifier' });
      uid = undefined;
    } else if (!uids.has(uid)) {
      if (possibilities?.size !== 1) {
        findings.push({ id: _docId, issue: 'unresolved student reference' });
        uid = undefined;
      } else {
        uid = [...possibilities][0];
        findings.push({ id: _docId, issue: 'legacy university identifier' });
      }
    }
    if (!['Present', 'Absent', 'Permission'].includes(status) ||
        !Number.isSafeInteger(timestamp) || timestamp <= 0) {
      findings.push({ id: _docId, issue: 'invalid status or timestamp' });
    }
    if (!nonEmptyId(sessionId)) {
      findings.push({ id: _docId, issue: 'missing session reference' });
    } else if (sessionIds && !sessionIds.has(sessionId)) {
      findings.push({ id: _docId, issue: 'unknown session reference' });
    }
    if (record.id !== undefined && record.id !== _docId) {
      findings.push({ id: _docId, issue: 'document ID mismatch' });
    }
    if (uid && nonEmptyId(sessionId)) {
      const key = JSON.stringify([sessionId, uid]);
      if (seen.has(key)) findings.push({ id: _docId, issue: 'duplicate canonical attendance pair' });
      seen.add(key);
    }
  }
  return findings;
}

module.exports = { attendanceFindings };

/** Checks versioned academic data while permitting legacy schedules and sessions. */
function academicFindings(data) {
  const { createHash } = require('node:crypto');
  const index = collection => new Map((data[collection] ?? []).map(item => [item._docId, item]));
  const enrollments = index('student_course_enrollments');
  const assignments = index('teacher_course_assignments');
  const departments = index('departments');
  const courses = index('courses');
  const sections = index('course_sections');
  const periods = index('academic_periods');
  const years = index('academic_years');
  const semesters = index('semesters');
  const accounts = index('users');
  const students = index('students');
  const teachers = index('teachers');
  const active = [...periods.values()].filter(period => period.status === 'active');
  const slot = index('academic_control').get('active_period');
  const findings = [];
  const issue = (collection, id, message) => findings.push({ collection, id, issue: message });
  const hash = (...scope) => createHash('sha256').update(JSON.stringify(scope)).digest('hex');

  if (active.length > 1 || (active[0]?.id ?? null) !== (slot?.periodId ?? null)) {
    issue('academic_control', 'active_period', 'expected at most one active period with matching slot');
  }
  for (const [collection, records] of [
    ['academic_years', years], ['semesters', semesters], ['academic_periods', periods],
    ['course_sections', sections], ['student_course_enrollments', enrollments],
    ['teacher_course_assignments', assignments],
  ]) {
    for (const [id, record] of records) {
      if (record.id !== id || record.academicVersion !== 1) {
        issue(collection, id, 'invalid versioned identity');
      }
    }
  }
  for (const [id, period] of periods) {
    const year = years.get(period.yearId);
    if (!year || !semesters.has(period.semesterId) || !['draft', 'active', 'closed', 'archived'].includes(period.status) ||
        !Number.isSafeInteger(period.startsAt) || !Number.isSafeInteger(period.endsAt) ||
        period.startsAt >= period.endsAt || period.startsAt < year.startsAt || period.endsAt > year.endsAt) {
      issue('academic_periods', id, 'invalid period, dates or year/semester');
    }
  }
  function compatible(record) {
    const course = courses.get(record.courseId);
    return course && departments.has(record.departmentId) && course.departmentId === record.departmentId &&
      record.year === course.year && record.semester === course.semester && periods.has(record.academicPeriodId);
  }
  for (const [id, section] of sections) {
    if (!compatible(section)) issue('course_sections', id, 'incompatible course, department or period');
  }
  function validSection(record) {
    if (record.sectionId === null) return courses.get(record.courseId)?.sectionRequired !== true;
    const section = sections.get(record.sectionId);
    return section && section.courseId === record.courseId && section.departmentId === record.departmentId &&
      section.academicPeriodId === record.academicPeriodId;
  }
  for (const [collection, records, profiles, role, terminal] of [
    ['student_course_enrollments', enrollments, students, 'student', 'withdrawn'],
    ['teacher_course_assignments', assignments, teachers, 'teacher', 'ended'],
  ]) {
    for (const [id, record] of records) {
      const uid = record[`${role}Uid`];
      const scope = [uid, record.courseId, record.academicPeriodId];
      if (role === 'teacher') scope.push(record.sectionId);
      if (id !== hash(...scope) || accounts.get(uid)?.role !== role || profiles.get(uid)?.userId !== uid ||
          !compatible(record) || !validSection(record) || !['active', terminal].includes(record.status)) {
        issue(collection, id, 'invalid account, identity, academic relationship or status');
      }
    }
  }
  for (const schedule of data.schedules ?? []) {
    if (schedule.academicPeriodId == null) continue;
    const normalized = { ...schedule, year: String(schedule.year).replace(/^Year /i, ''), semester: String(schedule.semester).replace(/^Semester /i, ''), sectionId: schedule.sectionId ?? null };
    const assignment = assignments.get(hash(schedule.teacherUid, schedule.courseId, schedule.academicPeriodId, normalized.sectionId));
    if (!compatible(normalized) || !validSection(normalized) || schedule.teacherUid !== schedule.teacherId || !assignment) {
      issue('schedules', schedule._docId, 'unresolved period-linked schedule or teaching assignment');
    }
  }
  return findings;
}

module.exports.academicFindings = academicFindings;

/** Checks the recording contract without exposing private credential material. */
function recordingFindings(data, credentials) {
  const { createHash } = require('node:crypto');
  const sessions = new Map(data.attendance_sessions.map(session => [session._docId, session]));
  const counts = new Map();
  const findings = [];
  const issue = (collection, id, message) => findings.push({ collection, id, issue: message });
  for (const record of data.attendance_records) {
    counts.set(record.sessionId, (counts.get(record.sessionId) ?? 0) + 1);
    const session = sessions.get(record.sessionId);
    if (record.recordingVersion === undefined && session?.recordingVersion === undefined) continue;
    const id = createHash('sha256').update(JSON.stringify([record.sessionId, record.studentUid])).digest('hex');
    if (record.recordingVersion !== 1 || session?.recordingVersion !== 1 || record._docId !== id || record.id !== id ||
        record.studentId !== record.studentUid || record.courseId !== session.courseId ||
        record.academicPeriodId !== session.academicPeriodId || record.sectionId !== session.sectionId ||
        record.status !== 'Present' || !['qr', 'manual'].includes(record.method) ||
        record.timestamp < session.startedAt || record.timestamp >= session.expiresAt) {
      issue('attendance_records', record._docId, 'invalid recording contract or unresolved historical record');
    }
  }
  for (const [id, session] of sessions) {
    if (session.recordingVersion === undefined) continue;
    if (session.recordingVersion !== 1 || !Number.isSafeInteger(session.maxStudents) || session.maxStudents < 0 ||
        session.maxStudents > 200 || session.attendanceCount !== (counts.get(id) ?? 0) ||
        (session.maxStudents > 0 && session.attendanceCount > session.maxStudents)) {
      issue('attendance_sessions', id, 'invalid attendance counter or capacity');
    }
    if (Object.hasOwn(session, 'qrCode') || Object.hasOwn(session, 'credential') ||
        (credentials && (credentials.get(id) === false ||
          (session.attendanceCount > 0 && credentials.get(id) !== true)))) {
      issue('attendance_sessions', id, 'credential separation or pairing needs review');
    }
  }
  return findings;
}

module.exports.recordingFindings = recordingFindings;
