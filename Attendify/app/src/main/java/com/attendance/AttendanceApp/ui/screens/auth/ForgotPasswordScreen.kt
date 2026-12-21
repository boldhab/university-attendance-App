package com.attendance.attendanceapp.ui.screens.auth

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Help
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.ui.screens.common.AttendifyButton
import com.attendance.attendanceapp.ui.screens.common.AttendifyFeedbackBanner
import com.attendance.attendanceapp.ui.screens.common.AttendifySurface
import com.attendance.attendanceapp.ui.screens.common.AttendifyTopBar
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults

@Composable
fun ForgotPasswordScreen(
    viewModel: AuthViewModel,
    onNavigateBack: () -> Unit
) {
    var email by remember { mutableStateOf("") }
    var emailError by remember { mutableStateOf<String?>(null) }

    val authState by viewModel.authState
    val isLoading = authState is AuthState.Loading
    val focusManager = LocalFocusManager.current
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme

    DisposableEffect(Unit) {
        onDispose {
            viewModel.resetState()
        }
    }

    val submitReset: () -> Unit = {
        if (!isLoading) {
            val validationError = AuthValidation.validateEmail(email)
            emailError = validationError
            if (validationError == null) {
                focusManager.clearFocus()
                viewModel.sendPasswordResetEmail(email.trim())
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.surfaceVariant)
            .statusBarsPadding()
    ) {
        AttendifyTopBar(
            title = "Forgot Password",
            onBackClick = onNavigateBack
        )

        AttendifySurface {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .navigationBarsPadding()
                    .imePadding()
                    .verticalScroll(rememberScrollState()),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Box(
                    modifier = Modifier
                        .size(160.dp)
                        .padding(spacing.large),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.Help,
                        contentDescription = null,
                        modifier = Modifier.size(96.dp),
                        tint = colors.primary.copy(alpha = 0.25f)
                    )
                }

                Text(
                    text = "Forgot Password?",
                    style = MaterialTheme.typography.headlineMedium,
                    color = colors.onSurface
                )

                Text(
                    text = "Enter your email address and we will send you a link to reset your password.",
                    style = MaterialTheme.typography.bodyLarge,
                    color = colors.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.padding(vertical = spacing.medium)
                )

                Spacer(modifier = Modifier.height(spacing.medium))

                AuthTextField(
                    value = email,
                    onValueChange = {
                        email = it
                        if (emailError != null) emailError = null
                    },
                    label = "Email Address",
                    placeholder = "Enter your email",
                    leadingIcon = Icons.Outlined.Email,
                    isError = emailError != null,
                    errorMessage = emailError,
                    enabled = !isLoading,
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Email,
                        imeAction = ImeAction.Done
                    ),
                    keyboardActions = KeyboardActions(
                        onDone = { submitReset() }
                    )
                )

                if (authState is AuthState.Error) {
                    Spacer(modifier = Modifier.height(spacing.medium))
                    AttendifyFeedbackBanner(
                        message = (authState as AuthState.Error).message,
                        isError = true
                    )
                }

                if (authState is AuthState.PasswordResetSent) {
                    Spacer(modifier = Modifier.height(spacing.medium))
                    AttendifyFeedbackBanner(
                        message = "Reset link sent to your email!",
                        isError = false
                    )
                }

                Spacer(modifier = Modifier.height(spacing.extraLarge))

                AttendifyButton(
                    text = "Send Reset Link",
                    onClick = submitReset,
                    enabled = !isLoading,
                    isLoading = isLoading
                )
            }
        }
    }
}
