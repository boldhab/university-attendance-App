package com.attendance.attendanceapp

import com.attendance.attendanceapp.domain.model.Role
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.domain.model.UserStatus
import com.attendance.attendanceapp.ui.screens.auth.AuthState
import com.attendance.attendanceapp.ui.screens.auth.AuthValidation
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AuthValidationAndStateTest {

    @Test
    fun validateEmailRejectsBlankAndMalformedAddresses() {
        assertEquals("Email address is required", AuthValidation.validateEmail(""))
        assertEquals("Email address is required", AuthValidation.validateEmail("   "))
        assertEquals("Enter a valid email address", AuthValidation.validateEmail("not-an-email"))
        assertEquals("Enter a valid email address", AuthValidation.validateEmail("student@university"))
        assertNull(AuthValidation.validateEmail("  student@university.edu "))
    }

    @Test
    fun validateLoginRequiresValidEmailAndNonBlankPassword() {
        val missingBoth = AuthValidation.validateLogin("", "")
        assertFalse(missingBoth.isValid)
        assertNotNull(missingBoth.emailError)
        assertNotNull(missingBoth.passwordError)

        val invalidEmail = AuthValidation.validateLogin("bad-email", "secret123")
        assertFalse(invalidEmail.isValid)
        assertNotNull(invalidEmail.emailError)
        assertNull(invalidEmail.passwordError)

        val valid = AuthValidation.validateLogin("student@university.edu", "secret123")
        assertTrue(valid.isValid)
        assertNull(valid.emailError)
        assertNull(valid.passwordError)
    }

    @Test
    fun validateRegistrationChecksAllRequiredFieldsAndPasswordLength() {
        val emptyResult = AuthValidation.validateRegistration(
            name = "",
            studentId = "",
            email = "invalid",
            password = "123",
            year = "",
            department = "",
            semester = ""
        )
        assertFalse(emptyResult.isValid)
        assertNotNull(emptyResult.nameError)
        assertNotNull(emptyResult.studentIdError)
        assertNotNull(emptyResult.emailError)
        assertEquals("Password must be at least 6 characters", emptyResult.passwordError)
        assertNotNull(emptyResult.yearError)
        assertNotNull(emptyResult.departmentError)
        assertNotNull(emptyResult.semesterError)

        val validResult = AuthValidation.validateRegistration(
            name = "Abebe Kebede",
            studentId = "ETS0123/14",
            email = "abebe@university.edu",
            password = "password123",
            year = "3",
            department = "Software Engineering",
            semester = "Semester 1"
        )
        assertTrue(validResult.isValid)
    }

    @Test
    fun authStateModelsLoadingErrorAndSuccessFeedback() {
        val user = User("uid-1", "Student", "student@university.edu", Role.student, UserStatus.pending)
        val states: List<AuthState> = listOf(
            AuthState.Idle,
            AuthState.Loading,
            AuthState.Authenticated(user),
            AuthState.PasswordResetSent,
            AuthState.Error("Invalid credentials")
        )
        assertEquals(5, states.size)
        assertEquals(user, (states[2] as AuthState.Authenticated).user)
        assertEquals("Invalid credentials", (states[4] as AuthState.Error).message)
    }
}
