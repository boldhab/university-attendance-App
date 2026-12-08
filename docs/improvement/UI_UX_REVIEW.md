# UI/UX Review — Attendify

**Date:** 2026-12-07  
**Scope:** Resources, Design System, Screens, Navigation UX, Accessibility, Loading/Empty/Error States.

---

## 1. Resources & Design System (`app/src/main/res/values/`)
- **Hardcoded Strings:** `strings.xml` (3 lines) only defines `<string name="app_name">AttendanceApp</string>`. `stringResource(...)` is used **0 times** across `ui/`. All UI text is hardcoded in Kotlin files, and `app_name` does not match `"Attendify"`.
- **Hardcoded Colors:** `colors.xml` (10 lines) only contains default Android template colors (`purple_200`, `purple_500`, `purple_700`, `teal_200`, `teal_700`, `black`, `white`). Meanwhile, `Color(0x...)` is hardcoded **118 times** across `ui/screens/` (e.g., `Color(0xFF006064)`, `Color(0xFFE0F2F1)`), bypassing a centralized Material 3 `ColorScheme`.
- **Missing Dark Theme & M3 XML:** `themes.xml` (5 lines) only defines `Theme.AttendanceApp` (`android:Theme.Material.Light.NoActionBar`), with no dark theme or Material 3 XML attributes.

## 2. Duplicate / Dead Screens
- **Unused `StudentDashboard.kt`:** `ui/screens/dashboard/StudentDashboard.kt` (302 lines) is dead code with hardcoded/default parameters (`studentName: String = "student"`). `ui/navigation/NavGraph.kt:22, 180` imports and renders `ui/screens/student/StudentDashboard.kt` (388 lines).

## 3. Incomplete / Stubbed UI Features
- **Unimplemented Edit Action:** `ui/screens/admin/ManageAcademicDataScreen.kt:281-285` has a no-op `"Edit"` `DropdownMenuItem`: `onClick = { showMenu = false /* TODO: Implement Edit */ }`.
- **Illustration Placeholders:** `ui/screens/auth/ForgotPasswordScreen.kt:77` and `ui/screens/auth/VerifyScreen.kt:73` contain `// Illustration Placeholder`.
- **Unimplemented QR Refresh:** `QRDisplayScreen.kt:215-222` has an empty `"Refresh QR Code"` button handler.

## 4. Accessibility & Error/Loading States
- **Accessibility:** `contentDescription = null` appears **64 times** on `Icon` / `Image` composables across `ui/screens/`, including interactive/action icons (`ManageAcademicDataScreen.kt:284, 293`).
- **Silent Error Handling in UI:** Multiple ViewModels/screens catch exceptions and only call `android.util.Log.e(...)` without showing a Snackbar, banner, or retry UI (`AdminViewModel.kt:303`, `StudentViewModel.kt:201, 243, 344`, `TeacherViewModel.kt:209, 229, 312, 418`, `admin/ReportsScreen.kt:109, 269`, `teacher/ReportsScreen.kt:120, 135`).

## 5. Recommendations
1. Establish a centralized Material 3 theme (`Theme.kt`, `Color.kt`, `Type.kt`) and replace all 118 hardcoded `Color(0x...)` usages.
2. Extract user-facing strings to `strings.xml` and update `app_name` to `"Attendify"`.
3. Remove `ui/screens/dashboard/StudentDashboard.kt`, implement the Edit dialog in `ManageAcademicDataScreen.kt`, and replace illustration placeholders.
4. Provide meaningful `contentDescription` on all interactive icons and surface unified loading/empty/error states.
