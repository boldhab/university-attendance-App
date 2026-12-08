# Development Roadmap — Attendify

**Date:** 2026-12-07  
**Goal:** Transform Attendify into a secure, reliable, maintainable, and well-tested university attendance management system.

---

## Roadmap Overview

| Sprint | Focus | Key Deliverables | Backlog IDs |
| :--- | :--- | :--- | :--- |
| **Sprint 1** | Comprehensive Project Audit | 8 audit & planning documents in `docs/improvement/` | — |
| **Sprint 2** | Critical Security & Data Integrity | Cloud Function attendance marking, `firestore.rules` ownership & RBAC, rotating QR tokens, Web Projector headers/SRI, `seed-db.js` `studentId` fix | `ATT-001`, `ATT-002`, `ATT-003`, `ATT-004` |
| **Sprint 3** | Architecture, Lifecycle & Database Hardening | Reactive `currentUserId` flow, `ViewModelFactory` & coroutine fixes, `NavGraph` cleanup, Room migrations/indices/FKs, deduplicated matching logic | `ATT-005`, `ATT-006`, `ATT-007`, `ATT-008` |
| **Sprint 4** | UI/UX Polish, Completeness & Testing | Material 3 theme & `strings.xml`, accessibility fixes, dead code removal, Edit stub & input validation, Unit/UI/Rules test suite | `ATT-009`, `ATT-010`, `ATT-011` |

---

## Milestones & Exit Criteria

1. **Security Gate (End of Sprint 2):**
   - No direct student writes to `attendance_records` or reads of `attendance_sessions` QR codes.
   - Rotating QR tokens active on both Android and Web Projector.
   - `seed-db.js` and `AttendanceDao` aligned on `uid` and status casing.
2. **Stability Gate (End of Sprint 3):**
   - Zero `NullPointerException` risks in `ViewModelFactory` and zero stale `currentUserId` captures.
   - Clean `NavGraph` using `Routes.kt` and proper ViewModel scoping.
   - Room `exportSchema = true` with explicit migrations and indices.
3. **Quality Gate (End of Sprint 4):**
   - Consistent Material 3 design system, `"Attendify"` branding, and accessible interactive icons.
   - Automated unit, Room DAO, Compose UI, and Firestore security rules tests passing.
