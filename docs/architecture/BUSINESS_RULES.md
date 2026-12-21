# Attendance and account rules

Student registration starts pending, and the administrator approves eligible accounts. Firebase Authentication establishes identity. Only an active account may exercise role privileges. Administrators maintain academic records and user approvals. Teachers operate on assigned classes. Students see their own attendance.

Teachers start a trusted attendance session for an owned schedule and display a QR code. Period-linked schedules require an active teaching assignment for the exact course, period and section. A session must fit within its period. Closing the period prevents further attendance eligibility even if a session has time remaining.

Trusted attendance eligibility requires an active student profile and a current enrollment for the exact course, period and section of an open session. Membership of the department or cohort supports discovery. Withdrawal preserves the enrollment and ends future eligibility. ATT-05 owns the session lifecycle. ATT-06 owns atomic attendance recording, scan handling and replay safeguards. Grading and absence thresholds require institutional requirements.

The demo backend associates students with the verified caller UID and reserves each university student ID once. Registration creates pending profiles atomically. An active administrator approves a linked pending student. A retry of an already approved student returns the same state. Only approved active users receive their role permissions.


Students submit through the trusted recording service. A confirmed write records `Present` once per student and session and consumes one seat when capacity is finite. Capacity zero means unlimited. At the final validation point of each Firestore attempt, the server time must be strictly before the deadline. A previously committed receipt can be recovered after rotation, closure or expiry by the active student who owns the record using the original credential. Recovery makes no attendance or counter write. A closed period, withdrawn enrollment or changed section blocks a new submission. QR and full manual codes authorize new attendance for at most 45 seconds. Each generation ends at its own expiry or the session deadline, whichever occurs first. Teacher refresh invalidates the previous generation immediately for new submissions, and automatic rotation uses the same rule with zero overlap.

## Provisional attendance reporting

`attendance-v1-provisional` retains the prior teacher calculation. Present counts toward the numerator and denominator. Absent counts toward the denominator. Permission is an excused outcome counted separately. The rate is Present ÷ (Present + Absent) × 100, rounded once to one decimal. A zero denominator returns N/A. Institutional approval and penalty thresholds remain pending.

A reporting opportunity requires a finalized session and a matching course, department, period and section. Evaluate enrollment at session start, inclusive of creation and exclusive of withdrawal. Closed and effectively expired sessions count. Active and cancelled sessions are excluded. Archive status does not invalidate verified history. Derive an absence from a missing record only where the enrollment, lifecycle and versioned recording coverage are verified. Unknown statuses, ambiguous identities and conflicting duplicates are unresolved. Rates with incomplete data use only resolved opportunities and display a limitation.
