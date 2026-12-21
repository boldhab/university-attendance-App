import { expect, test } from "@playwright/test";
import fixtures from "../../docs/architecture/attendance-calculation-fixtures.json";
import {
  calculateSessions,
  summarize,
} from "../../functions/src/report-policy";

test("administrator reports use all shared attendance calculation fixtures", () => {
  for (const fixture of fixtures) {
    const sessions = calculateSessions(
      fixture.sessions,
      fixture.enrollments,
      fixture.records,
      fixture.asOf,
    );
    expect(
      summarize(
        sessions.flatMap((session) => session.opportunities),
        sessions.some((session) => session.incomplete),
      ),
      fixture.name,
    ).toEqual({ ...fixture.expected, policyVersion: fixture.policy });
  }
});
