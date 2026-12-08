# Attendance and account rules

Student registration starts pending, and the administrator approves eligible accounts. Firebase Authentication establishes identity. Only an active account may exercise role privileges. Administrators maintain academic records and user approvals. Teachers operate on assigned classes. Students see their own attendance.

Today teachers start an active session for a schedule and display a QR value. Students scan the QR and the Android app writes attendance. Teachers close and review sessions. The target lifecycle requires server ownership checks, expiration based on trusted time, and one record per session and student. ATT-05 owns lifecycle and ATT-06 owns atomic recording. Grading and absence thresholds require institutional requirements.

The demo backend associates students with the verified caller UID and reserves each university student ID once. Registration creates pending profiles atomically. An active administrator approves a linked pending student. A retry of an already approved student returns the same state. Only approved active users receive their role permissions.
