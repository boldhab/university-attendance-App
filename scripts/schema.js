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
    const { studentId, sessionId, status, timestamp, _docId } = record;
    let uid = studentId;
    const possibilities = aliases.get(studentId);
    if (!nonEmptyId(uid)) {
      findings.push({ id: _docId, issue: 'missing student reference' });
      uid = undefined;
    } else if (uids.has(uid) && [...(possibilities ?? [])].some(candidate => candidate !== uid)) {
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
