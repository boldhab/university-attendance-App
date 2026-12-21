const { test } = require('node:test');
const assert = require('node:assert/strict');
const { calculateSessions, summarize, attendancePolicy } = require('../lib/report-policy');
const fixtures = require('../../docs/architecture/attendance-calculation-fixtures.json');

for (const fixture of fixtures) {
  test(fixture.name, () => {
    assert.equal(fixture.policy, attendancePolicy);
    const report = calculateSessions(fixture.sessions, fixture.enrollments, fixture.records, fixture.asOf);
    const { policyVersion, ...summary } = summarize(report.flatMap(session => session.opportunities),
      report.some(session => session.incomplete));
    assert.equal(policyVersion, fixture.policy);
    assert.deepEqual(summary, fixture.expected);
  });
}

test('a failed report read cannot become a successful empty report', async () => {
  const { loadAttendanceReport } = require('../lib/reports');
  const failure = new Error('synthetic read failure');
  const actor = { uid: 'student', role: 'student' };
  const reader = {
    async find() { throw failure; },
    async get() { return []; },
  };
  await assert.rejects(loadAttendanceReport(reader, actor, {}, 2500), error => error === failure);
  const empty = await loadAttendanceReport({ ...reader, async find() { return []; } }, actor, {}, 2500);
  assert.equal(empty.totals.attendancePercentage, null);
  assert.equal(empty.totals.incomplete, false);
});
