package com.attendance.attendanceapp.ui.screens.auth

data class LoginValidationResult(
    val emailError: String? = null,
    val passwordError: String? = null
) {
    val isValid: Boolean get() = emailError == null && passwordError == null
}

data class RegisterValidationResult(
    val nameError: String? = null,
    val studentIdError: String? = null,
    val emailError: String? = null,
    val passwordError: String? = null,
    val yearError: String? = null,
    val departmentError: String? = null,
    val semesterError: String? = null
) {
    val isValid: Boolean
        get() = nameError == null &&
            studentIdError == null &&
            emailError == null &&
            passwordError == null &&
            yearError == null &&
            departmentError == null &&
            semesterError == null
}

object AuthValidation {
    private val EMAIL_REGEX = Regex("^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")
    private const val MIN_PASSWORD_LENGTH = 6

    fun validateEmail(email: String): String? {
        val trimmed = email.trim()
        return when {
            trimmed.isEmpty() -> "Email address is required"
            !EMAIL_REGEX.matches(trimmed) -> "Enter a valid email address"
            else -> null
        }
    }

    fun validateLogin(email: String, password: String): LoginValidationResult {
        val emailError = validateEmail(email)
        val passwordError = if (password.isBlank()) "Password is required" else null
        return LoginValidationResult(
            emailError = emailError,
            passwordError = passwordError
        )
    }

    fun validateRegistration(
        name: String,
        studentId: String,
        email: String,
        password: String,
        year: String,
        department: String,
        semester: String
    ): RegisterValidationResult {
        return RegisterValidationResult(
            nameError = if (name.trim().isEmpty()) "Full name is required" else null,
            studentIdError = if (studentId.trim().isEmpty()) "Student ID is required" else null,
            emailError = validateEmail(email),
            passwordError = when {
                password.isBlank() -> "Password is required"
                password.trim().length < MIN_PASSWORD_LENGTH ->
                    "Password must be at least $MIN_PASSWORD_LENGTH characters"
                else -> null
            },
            yearError = if (year.isBlank()) "Select your academic year" else null,
            departmentError = if (department.isBlank()) "Select your department" else null,
            semesterError = if (semester.isBlank()) "Select your semester" else null
        )
    }
}
