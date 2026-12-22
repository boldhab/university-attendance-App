package com.attendance.attendanceapp.ui.screens.common

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.domain.model.Student
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults

@Composable
fun EditProfileScreen(
    viewModel: ProfileViewModel,
    user: User?,
    student: Student? = null,
    departmentName: String? = null,
    onNavigateBack: () -> Unit
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography

    var name by remember { mutableStateOf(user?.name ?: "") }
    var email by remember { mutableStateOf(user?.email ?: "") }
    var currentPassword by remember { mutableStateOf("") }
    var newPassword by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }
    var localValidationError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(user) {
        if (user != null) {
            name = user.name
            email = user.email
        }
    }

    val uiState by viewModel.uiState

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background)
            .statusBarsPadding()
    ) {
        AttendifyTopBar(
            title = androidx.compose.ui.res.stringResource(com.attendance.attendanceapp.R.string.profile_edit_title),
            onBackClick = onNavigateBack
        )

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(spacing.large)
                .verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Box(
                modifier = Modifier
                    .size(96.dp)
                    .clip(CircleShape)
                    .background(colors.primaryContainer),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = name.take(1).ifBlank { "U" }.uppercase(),
                    style = typography.displaySmall,
                    fontWeight = FontWeight.Bold,
                    color = colors.onPrimaryContainer
                )
            }

            Spacer(modifier = Modifier.height(spacing.large))

            Text(
                text = "Personal Information",
                modifier = Modifier.fillMaxWidth(),
                style = typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = colors.onBackground
            )

            Spacer(modifier = Modifier.height(spacing.medium))

            OutlinedTextField(
                value = name,
                onValueChange = {
                    name = it.take(120)
                    localValidationError = null
                },
                label = { Text("Full Name") },
                modifier = Modifier.fillMaxWidth(),
                shape = MaterialTheme.shapes.medium,
                singleLine = true,
                leadingIcon = { Icon(Icons.Outlined.Person, contentDescription = null) }
            )

            Spacer(modifier = Modifier.height(spacing.medium))

            OutlinedTextField(
                value = email,
                onValueChange = {},
                label = { Text("Email Address") },
                modifier = Modifier.fillMaxWidth(),
                enabled = false,
                shape = MaterialTheme.shapes.medium,
                leadingIcon = { Icon(Icons.Outlined.Email, contentDescription = null) }
            )

            if (student != null) {
                Spacer(modifier = Modifier.height(spacing.medium))

                OutlinedTextField(
                    value = student.studentId,
                    onValueChange = {},
                    label = { Text("Student ID") },
                    modifier = Modifier.fillMaxWidth(),
                    enabled = false,
                    shape = MaterialTheme.shapes.medium,
                    leadingIcon = { Icon(Icons.Outlined.Badge, contentDescription = null) }
                )

                Spacer(modifier = Modifier.height(spacing.medium))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(spacing.small)
                ) {
                    OutlinedTextField(
                        value = student.year,
                        onValueChange = {},
                        label = { Text("Year") },
                        modifier = Modifier.weight(1f),
                        enabled = false,
                        shape = MaterialTheme.shapes.medium
                    )
                    OutlinedTextField(
                        value = student.semester,
                        onValueChange = {},
                        label = { Text("Semester") },
                        modifier = Modifier.weight(1f),
                        enabled = false,
                        shape = MaterialTheme.shapes.medium
                    )
                }

                Spacer(modifier = Modifier.height(spacing.medium))

                OutlinedTextField(
                    value = departmentName ?: student.departmentId ?: "Not Assigned",
                    onValueChange = {},
                    label = { Text("Department") },
                    modifier = Modifier.fillMaxWidth(),
                    enabled = false,
                    shape = MaterialTheme.shapes.medium,
                    leadingIcon = { Icon(Icons.Outlined.Business, contentDescription = null) }
                )

                Spacer(modifier = Modifier.height(spacing.small))

                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = MaterialTheme.shapes.small,
                    color = colors.primaryContainer.copy(alpha = 0.45f)
                ) {
                    Row(
                        modifier = Modifier.padding(spacing.medium),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            Icons.Outlined.Info,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp),
                            tint = colors.primary
                        )
                        Spacer(modifier = Modifier.width(spacing.small))
                        Text(
                            text = "Academic fields are read-only and managed by Admin/Teacher.",
                            style = typography.bodySmall,
                            color = colors.onSurface
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(spacing.large))

            Text(
                text = "Security",
                modifier = Modifier.fillMaxWidth(),
                style = typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = colors.onBackground
            )

            Spacer(modifier = Modifier.height(spacing.medium))

            OutlinedTextField(
                value = currentPassword,
                onValueChange = {
                    currentPassword = it
                    localValidationError = null
                },
                label = { Text("Existing Password") },
                modifier = Modifier.fillMaxWidth(),
                shape = MaterialTheme.shapes.medium,
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                leadingIcon = { Icon(Icons.Outlined.Lock, contentDescription = null) },
                placeholder = { Text("Required only when changing password") }
            )

            Spacer(modifier = Modifier.height(spacing.medium))

            OutlinedTextField(
                value = newPassword,
                onValueChange = {
                    newPassword = it
                    localValidationError = null
                },
                label = { Text("New Password") },
                modifier = Modifier.fillMaxWidth(),
                shape = MaterialTheme.shapes.medium,
                singleLine = true,
                visualTransformation = if (passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
                leadingIcon = { Icon(Icons.Outlined.Lock, contentDescription = null) },
                trailingIcon = {
                    IconButton(onClick = { passwordVisible = !passwordVisible }) {
                        Icon(
                            if (passwordVisible) Icons.Outlined.VisibilityOff else Icons.Outlined.Visibility,
                            contentDescription = if (passwordVisible) "Hide password" else "Show password"
                        )
                    }
                }
            )

            Spacer(modifier = Modifier.height(spacing.medium))

            OutlinedTextField(
                value = confirmPassword,
                onValueChange = {
                    confirmPassword = it
                    localValidationError = null
                },
                label = { Text("Confirm New Password") },
                modifier = Modifier.fillMaxWidth(),
                shape = MaterialTheme.shapes.medium,
                singleLine = true,
                visualTransformation = if (passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
                leadingIcon = { Icon(Icons.Outlined.Lock, contentDescription = null) }
            )

            Spacer(modifier = Modifier.height(spacing.medium))

            localValidationError?.let { errorMsg ->
                AttendifyFeedbackBanner(message = errorMsg, isError = true)
                Spacer(modifier = Modifier.height(spacing.small))
            }

            when (val state = uiState) {
                is ProfileUiState.Error -> {
                    AttendifyFeedbackBanner(message = state.message, isError = true)
                    Spacer(modifier = Modifier.height(spacing.small))
                }
                is ProfileUiState.Success -> {
                    AttendifyFeedbackBanner(message = state.message, isError = false)
                    Spacer(modifier = Modifier.height(spacing.small))
                }
                else -> Unit
            }

            Spacer(modifier = Modifier.height(spacing.medium))

            val trimmedName = name.trim()
            val nameChanged = user != null && trimmedName != user.name
            val passwordChanged = newPassword.isNotBlank() || confirmPassword.isNotBlank()

            AttendifyButton(
                text = androidx.compose.ui.res.stringResource(com.attendance.attendanceapp.R.string.action_save_changes),
                isLoading = uiState is ProfileUiState.Loading,
                enabled = (nameChanged || passwordChanged) && uiState !is ProfileUiState.Loading,
                onClick = {
                    localValidationError = null
                    if (nameChanged && trimmedName.isEmpty()) {
                        localValidationError = "Full name cannot be empty."
                        return@AttendifyButton
                    }
                    if (passwordChanged) {
                        if (currentPassword.isBlank()) {
                            localValidationError = "Enter your existing password to change your password."
                            return@AttendifyButton
                        }
                        if (newPassword.length < 6) {
                            localValidationError = "New password must be at least 6 characters."
                            return@AttendifyButton
                        }
                        if (newPassword != confirmPassword) {
                            localValidationError = "New password and confirmation do not match."
                            return@AttendifyButton
                        }
                    }

                    if (nameChanged) {
                        user?.let { viewModel.updateProfile(it.copy(name = trimmedName)) }
                    }
                    if (passwordChanged) {
                        viewModel.changePassword(currentPassword, newPassword)
                    }
                }
            )
        }
    }
}
