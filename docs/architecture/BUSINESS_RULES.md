# Attendance and account rules

Student registration starts pending, and the administrator approves eligible accounts. Firebase Authentication establishes identity. Only an active account may exercise role privileges. Administrators maintain academic records and user approvals. Teachers operate on assigned classes. Students see their own attendance.

Today teachers start an active session for a schedule and display a QR value. Students scan the QR and the Android app writes attendance. Teachers close and review sessions. The target lifecycle requires server ownership checks, expiration based on trusted time, and one record per session and student. ATT-05 owns lifecycle and ATT-06 owns atomic recording. Grading and absence thresholds require institutional requirements.

The demo backend associates students with the verified caller UID and reserves each university student ID once. Registration creates pending profiles atomically. An active administrator approves a linked pending student. A retry of an already approved student returns the same state. Only approved active users receive their role permissions.

## Provisional attendance reporting

`attendance-v1-provisional` retains the prior teacher calculation. Present counts toward the numerator and denominator. Absent counts toward the denominator. Permission is an excused outcome counted separately. The rate is Present ÷ (Present + Absent) × 100, rounded once to one decimal. A zero denominator returns N/A. Institutional approval and penalty thresholds remain pending.

A reporting opportunity requires a finalized session and a matching course, department, period and section. Evaluate enrollment at session start, inclusive of creation and exclusive of withdrawal. Closed and effectively expired sessions count. Active and cancelled sessions are excluded. Archive status does not invalidate verified history. Derive an absence from a missing record only where the enrollment, lifecycle and versioned recording coverage are verified. Unknown statuses, ambiguous identities and conflicting duplicates are unresolved. Rates with incomplete data use only resolved opportunities and display a limitation.
