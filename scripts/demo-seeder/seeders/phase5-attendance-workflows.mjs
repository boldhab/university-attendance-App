import { safeSetOwnedDoc } from "../config/ownership.mjs";
import {
  attendanceRecords,
  attendanceSessions,
  correctionRequests,
  schedules,
} from "../data/attendance.mjs";

export function buildPhase5Steps() {
  return [
    {
      name: "phase5:schedules",
      run: async ({ db }) => {
        for (const s of schedules) {
          await safeSetOwnedDoc(db, `schedules/${s.id}`, s);
        }
        return { count: schedules.length };
      },
    },
    {
      name: "phase5:attendance_sessions",
      run: async ({ db }) => {
        for (const session of attendanceSessions) {
          await safeSetOwnedDoc(db, `attendance_sessions/${session.id}`, session);
        }
        return { count: attendanceSessions.length };
      },
    },
    {
      name: "phase5:attendance_records",
      run: async ({ db }) => {
        for (const rec of attendanceRecords) {
          await safeSetOwnedDoc(db, `attendance_records/${rec.id}`, rec);
        }
        return { count: attendanceRecords.length };
      },
    },
    {
      name: "phase5:correction_requests",
      run: async ({ db }) => {
        for (const req of correctionRequests) {
          await safeSetOwnedDoc(
            db,
            `attendance_correction_requests/${req.id}`,
            req
          );
        }
        return { count: correctionRequests.length };
      },
    },
  ];
}
