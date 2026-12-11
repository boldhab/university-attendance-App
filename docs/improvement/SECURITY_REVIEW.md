# Security Review — Attendify

**Date:** 2026-12-07  
**Scope:** Firestore Security Rules, Authentication & Authorization, QR Attendance Fraud Prevention, Web Projector, and Credential Handling.

---

## 1. Firestore Security Rules (`firestore.rules`)
- **Confirmed Vulnerability — Students Can Read Active Session QR Codes (`firestore.rules:92-96`):**
  - `match /attendance_sessions/{sessionId}` allows `allow read: if isActiveUser();`. Any active student can query `attendance_sessions` directly in Firestore and read the `qrCode` field without being in the classroom.
- **Confirmed Vulnerability — Unvalidated Attendance Record Creation (`firestore.rules:102-111`):**
  - `allow create` for students only checks `isStudent() && request.resource.data.studentId == request.auth.uid && request.resource.data.status == 'Present'`.
  - It does **not** verify that `sessionId` exists, `isActive == true`, the current time is within `[date, date + durationMinutes]`, `maxStudents` is not exceeded, or that the student hasn't already marked attendance for that session (arbitrary `recordId` allows duplicates).
- **Confirmed Vulnerability — Missing Ownership Checks for Teachers (`firestore.rules:94, 103, 109, 118`):**
  - Any active teacher can create/update *any* `attendance_sessions` document, read/update *all* `attendance_records`, and create `notifications` for any `userId`, regardless of whether they own the session/course.
- **Potential Risk — Overly Permissive `students` Creation (`firestore.rules:54-58`):**
  - `allow create: if isAdmin() || (isSignedIn() && request.auth.uid == studentUid);` allows any signed-in user (including `pending` or `teacher` accounts) to create a `students` document for their own UID.

## 2. Web Projector (`web-projector/index.html`, `web-projector/firebase.json`)
- **Confirmed Vulnerability — Static QR Code & Plaintext Code in URL (`web-projector/index.html:103-121`, `QRDisplayScreen.kt:184`):**
  - The session code and `endTime` are passed in URL query parameters (`?code=...&endTime=...`). The QR code is static for the entire session, allowing students to photograph or share the code/link with absent peers.
  - The countdown timer (`web-projector/index.html:127-143`) is purely client-side (`Date.now()` vs URL `endTime`) and can be bypassed by modifying the URL parameter.
- **Potential Risk — Missing Security Headers & SRI (`web-projector/firebase.json:1-11`, `web-projector/index.html:8`):**
  - `firebase.json` defines no HTTP security headers (`Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`).
  - `qrcode.min.js` is loaded from `cdnjs.cloudflare.com` without a Subresource Integrity (`integrity`) attribute.

## 3. QR Attendance & Fraud Prevention
- **Confirmed Vulnerability — No Proximity / Location / Device Verification (`QRScannerScreen.kt:69-74, 144-156`):**
  - `QRScannerScreen.kt` accepts any scanned QR string or manually entered code (`manualCode`) and calls `viewModel.markAttendance(code)` with no geofencing, Wi-Fi/BLE check, or device binding.
- **Confirmed Vulnerability — Unimplemented QR Refresh (`QRDisplayScreen.kt:215-222`):**
  - The `"Refresh QR Code"` button has an empty `onClick = { /* Refresh QR */ }` handler; QR codes never rotate.
- **Confirmed Vulnerability — Client-Side Session Expiration (`QRDisplayScreen.kt:59-70`, `AttendanceRepositoryImpl.kt:205-230`):**
  - Session expiration relies on the teacher's device clock (`System.currentTimeMillis()`) calling `viewModel.stopSession(...)`. If the teacher's app is closed or offline, `isActive` remains `true` in Firestore.
  - `AttendanceRepositoryImpl.kt:205-230` (`findSessionByQrCode`) only checks `isActive == true` and does not validate `date + durationMinutes` or `maxStudents`.
- **Potential Risk — Long Session Duration (`StartSessionScreen.kt:113`):**
  - `durationMinutes` slider allows up to `500` minutes (>8 hours), widening the window for code sharing.

## 4. Authentication (`AuthViewModel.kt`)
- **Confirmed Logic Flaw — Client-Side Role/Status Assignment (`AuthViewModel.kt:51-53`):**
  - `signUp()` sets `status = UserStatus.active` when `role == Role.teacher`. Although `firestore.rules:38-39` blocks creating a `users` doc with `role != 'student'` or `status != 'pending'`, this creates an inconsistent flow.
- **Potential Risk — Missing Input Validation (`AuthViewModel.kt:27-65`):**
  - `login()` and `signUp()` do not validate email format, password strength, or non-empty fields before invoking `userRepository`.

## 5. Credential Handling (`scripts/firebase-admin.js`)
- **No Credential Exposure Found (`scripts/firebase-admin.js:1-77`):**
  - Uses `dotenv` (`scripts/.env`), `GOOGLE_APPLICATION_CREDENTIALS`, or ADC, validates `EXPECTED_PROJECT_ID` (`attendify-e8b91`), and does not log or expose keys/tokens.
  - **Recommendation:** Ensure `scripts/.env` and any service account JSON files remain excluded via `.gitignore`.
