'use strict';

const contract = require('../docs/architecture/schema-v1.json');

function documentId(value) {
  return typeof value === 'string' && value.length > 0 && value === value.trim() &&
    !value.includes('/') && value !== '.' && value !== '..' &&
    !/^__.*__$/.test(value) && Buffer.byteLength(value) <= 1500;
}

function addCandidate(index, key, uid) {
  if (!index.has(key)) index.set(key, new Set());
  index.get(key).add(uid);
}

function planLegacyIdentities(data, authUids) {
  const findings = [];
  const changes = [];
  const manualReview = [];
  const collections = Object.keys(contract.identity);
  const byId = Object.fromEntries(collections.map(name =>
    [name, new Map(data[name].map(doc => [doc._docId, doc]))],
  ));
  function flag(collection, id, issue) {
    findings.push({ collection, id, issue });
  }
  function canonical(collection, id) {
    return documentId(id) && byId[collection].get(id)?.[contract.identity[collection]] === id;
  }
  function account(uid, role) {
    const user = byId.users.get(uid);
    return authUids.has(uid) && canonical('users', uid) && user.role === role &&
      contract.enums.accountStatus.includes(user.status);
  }

  for (const name of collections) {
    for (const doc of data[name]) {
      if (!canonical(name, doc._docId)) flag(name, doc._docId, 'document identity mismatch');
    }
  }
  for (const user of data.users) {
    if (!authUids.has(user._docId)) flag('users', user._docId, 'missing Auth account');
    if (!contract.enums.role.includes(user.role) || !contract.enums.accountStatus.includes(user.status)) {
      flag('users', user._docId, 'unsupported account role or status');
    }
  }
  for (const uid of authUids) {
    if (!byId.users.has(uid)) flag('users', uid, 'Auth account without profile');
  }

  const profileIndexes = {};
  for (const [role, name, academicField] of [
    ['student', 'students', 'studentId'], ['teacher', 'teachers', 'teacherId'],
  ]) {
    const aliases = new Map();
    const claims = new Map();
    for (const doc of data[name]) {
      if (documentId(doc.userId)) addCandidate(claims, doc.userId, doc._docId);
      const academic = doc[academicField];
      if (typeof academic === 'string' && academic.trim() && academic === academic.trim()) {
        addCandidate(aliases, academic, doc._docId);
      } else if (role === 'student' || academic !== undefined) {
        flag(name, doc._docId, 'malformed academic identifier');
      }
      if (!account(doc.userId, role)) flag(name, doc._docId, 'missing or inconsistent account');
      if (doc.departmentId != null && !canonical('departments', doc.departmentId)) {
        flag(name, doc._docId, 'invalid department reference');
      }
    }
    for (const ids of aliases.values()) {
      if (ids.size > 1) for (const id of ids) flag(name, id, 'duplicate academic identifier');
    }
    for (const ids of claims.values()) {
      if (ids.size > 1) for (const id of ids) flag(name, id, 'conflicting Firebase UID claim');
    }
    profileIndexes[role] = { aliases, claims, name };
  }

  function resolve(role, reference, explicitUid) {
    if (typeof reference !== 'string' || !reference.trim() || reference !== reference.trim()) {
      return { issue: 'malformed identity reference' };
    }
    const { aliases, claims, name } = profileIndexes[role];
    const candidates = new Set(explicitUid ? [reference] : aliases.get(reference));
    if (authUids.has(reference) || byId.users.has(reference) || claims.has(reference) ||
        byId[name].has(reference)) candidates.add(reference);
    if (candidates.size > 1) return { issue: 'ambiguous identity reference' };
    const uid = [...candidates][0];
    if (!uid || !canonical(name, uid) || !account(uid, role) || claims.get(uid)?.size !== 1) {
      return { issue: 'unresolved identity reference' };
    }
    return { uid };
  }

  const courses = new Set();
  for (const doc of data.courses) {
    if (!canonical('departments', doc.departmentId)) flag('courses', doc._docId, 'invalid department reference');
    else if (canonical('courses', doc._docId)) courses.add(doc._docId);
  }

  const schedules = new Set();
  for (const doc of data.schedules) {
    const target = resolve('teacher', doc.teacherId, doc.teacherUid === doc.teacherId);
    const issues = [];
    if (target.issue) issues.push(target.issue);
    if (Object.hasOwn(doc, 'teacherUid') && doc.teacherUid !== doc.teacherId) {
      issues.push('conflicting explicit teacher UID');
    }
    if (!canonical('schedules', doc._docId)) issues.push('document identity mismatch');
    const course = byId.courses.get(doc.courseId);
    if (!courses.has(doc.courseId) || doc.departmentId !== course.departmentId) {
      issues.push('invalid course or department reference');
    }
    if (issues.length) {
      for (const issue of issues) if (issue !== 'document identity mismatch') {
        flag('schedules', doc._docId, issue);
      }
      manualReview.push({ collection: 'schedules', id: doc._docId, issues });
    } else {
      schedules.add(doc._docId);
      if (doc.teacherUid !== target.uid) changes.push({
        collection: 'schedules', id: doc._docId,
        before: { teacherId: doc.teacherId }, after: { teacherId: target.uid, teacherUid: target.uid },
      });
    }
  }

  const counts = new Map();
  const records = data.attendance_records.map(doc => {
    const target = resolve('student', doc.studentId, doc.studentUid === doc.studentId);
    const issues = [];
    if (target.issue) issues.push(target.issue);
    if (Object.hasOwn(doc, 'studentUid') && doc.studentUid !== doc.studentId) {
      issues.push('conflicting explicit student UID');
    }
    if (!canonical('attendance_records', doc._docId)) issues.push('document identity mismatch');
    const session = byId.attendance_sessions.get(doc.sessionId);
    if (!canonical('attendance_sessions', doc.sessionId) || !schedules.has(session.scheduleId)) {
      issues.push('invalid session or schedule reference');
    }
    if (!contract.enums.attendanceStatus.includes(doc.status)) issues.push('unsupported attendance status');
    if (!Number.isSafeInteger(doc.timestamp) || doc.timestamp <= 0) issues.push('invalid timestamp');
    const pair = target.uid && documentId(doc.sessionId) && JSON.stringify([doc.sessionId, target.uid]);
    if (pair) counts.set(pair, (counts.get(pair) ?? 0) + 1);
    return { doc, target, issues, pair };
  });
  for (const { doc, target, issues, pair } of records) {
    if ((counts.get(pair) ?? 0) > 1) issues.push('duplicate canonical attendance pair');
    if (issues.length) {
      manualReview.push({ collection: 'attendance_records', id: doc._docId, issues });
      for (const issue of issues) if (issue !== 'document identity mismatch') {
        flag('attendance_records', doc._docId, issue);
      }
    } else if (doc.studentUid !== target.uid) {
      changes.push({
        collection: 'attendance_records', id: doc._docId,
        before: { studentId: doc.studentId }, after: { studentId: target.uid, studentUid: target.uid },
      });
    }
  }
  for (const doc of data.attendance_sessions) {
    if (!schedules.has(doc.scheduleId)) flag('attendance_sessions', doc._docId, 'invalid schedule reference');
  }
  for (const doc of data.notifications) {
    if (!canonical('users', doc.userId) || !authUids.has(doc.userId)) {
      flag('notifications', doc._docId, 'invalid recipient');
    }
    if (!contract.enums.notificationType.includes(doc.type)) {
      flag('notifications', doc._docId, 'unsupported notification type');
    }
  }

  const sorted = list => list.sort((left, right) => {
    const a = JSON.stringify(left);
    const b = JSON.stringify(right);
    return (a > b) - (a < b);
  });
  return {
    version: contract.version, mode: 'dry-run',
    summary: { eligible: changes.length, manualReview: manualReview.length, findings: findings.length },
    changes: sorted(changes), manualReview: sorted(manualReview), findings: sorted(findings),
  };
}

module.exports = { planLegacyIdentities };
