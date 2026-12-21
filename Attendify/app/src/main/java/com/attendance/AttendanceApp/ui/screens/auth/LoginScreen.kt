package com.attendance.attendanceapp.ui.screens.auth

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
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
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.ui.screens.common.AttendifyButton
import com.attendance.attendanceapp.ui.screens.common.AttendifyFeedbackBanner
import com.attendance.attendanceapp.ui.screens.common.AttendifySurface
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults

@Composable
fun LoginScreen(
    viewModel: AuthViewModel,
    onLoginSuccess: (User) -> Unit,
    onNavigateToRegister: () -> Unit,
    onNavigateToForgot: () -> Unit,
    accountNotice: String? = null
) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }
    var rememberMe by remember { mutableStateOf(false) }
    var emailError by remember { mutableStateOf<String?>(null) }
    var passwordError by remember { mutableStateOf<String?>(null) }

    val authState by viewModel.authState
    val isLoading = authState is AuthState.Loading
    val context = LocalContext.current
    val focusManager = LocalFocusManager.current
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme

    val submitLogin: () -> Unit = {
        if (!isLoading) {
            val validation = AuthValidation.validateLogin(email, password)
            emailError = validation.emailError
            passwordError = validation.passwordError
            if (validation.isValid) {
                focusManager.clearFocus()
                viewModel.login(email.trim(), password.trim())
            }
        }
    }

    LaunchedEffect(authState) {
        if (authState is AuthState.Authenticated) {
            val user = (authState as AuthState.Authenticated).user
            onLoginSuccess(user)
            viewModel.resetState()
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.surfaceVariant)
            .statusBarsPadding()
    ) {
        Spacer(modifier = Modifier.height(spacing.extraLarge))

        AttendifySurface {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .navigationBarsPadding()
                    .imePadding()
                    .verticalScroll(rememberScrollState()),
                horizontalAlignment = Alignment.Start
            ) {
                if (!accountNotice.isNullOrBlank()) {
                    AttendifyFeedbackBanner(
                        message = accountNotice,
                        isError = true,
                        modifier = Modifier.padding(bottom = spacing.medium)
                    )
                }

                val logoBitmap = remember {
                    try {
                        context.assets.open("Attendify logo.png").use { inputStream ->
                            BitmapFactory.decodeStream(inputStream)
                        }
                    } catch (_: Exception) {
                        null
                    }
                }

                if (logoBitmap != null) {
                    Image(
                        bitmap = logoBitmap.asImageBitmap(),
                        contentDescription = "Attendify Logo",
                        modifier = Modifier
                            .size(80.dp)
                            .align(Alignment.CenterHorizontally),
                        contentScale = ContentScale.Fit
                    )
                }

                Spacer(modifier = Modifier.height(spacing.small + spacing.extraSmall))

                Text(
                    text = "Login",
                    style = MaterialTheme.typography.headlineLarge,
                    color = colors.onSurface
                )
                Text(
                    text = "Please login to your account",
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.onSurfaceVariant,
                    modifier = Modifier.padding(top = spacing.extraSmall)
                )

                Spacer(modifier = Modifier.height(spacing.large))

                AuthTextField(
                    value = email,
                    onValueChange = {
                        email = it
                        if (emailError != null) emailError = null
                    },
                    label = "E-mail Address",
                    placeholder = "Enter your email",
                    leadingIcon = Icons.Outlined.Email,
                    isError = emailError != null,
                    errorMessage = emailError,
                    enabled = !isLoading,
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Email,
                        imeAction = ImeAction.Next
                    ),
                    keyboardActions = KeyboardActions(
                        onNext = { focusManager.moveFocus(FocusDirection.Down) }
                    )
                )

                Spacer(modifier = Modifier.height(spacing.medium))

                AuthTextField(
                    value = password,
                    onValueChange = {
                        password = it
                        if (passwordError != null) passwordError = null
                    },
                    label = "Password",
                    placeholder = "Enter your password",
                    leadingIcon = Icons.Outlined.Lock,
                    isPassword = true,
                    passwordVisible = passwordVisible,
                    onPasswordToggle = { passwordVisible = !passwordVisible },
                    isError = passwordError != null,
                    errorMessage = passwordError,
                    enabled = !isLoading,
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Password,
                        imeAction = ImeAction.Done
                    ),
                    keyboardActions = KeyboardActions(
                        onDone = { submitLogin() }
                    )
                )

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = spacing.small),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .clickable(
                                enabled = !isLoading,
                                role = Role.Checkbox
                            ) { rememberMe = !rememberMe }
                    ) {
                        Checkbox(
                            checked = rememberMe,
                            onCheckedChange = if (isLoading) null else { checked -> rememberMe = checked },
                            colors = CheckboxDefaults.colors(
                                checkedColor = colors.primary,
                                checkmarkColor = colors.onPrimary
                            )
                        )
                        Text(
                            text = "Remember me",
                            style = MaterialTheme.typography.bodyMedium,
                            color = colors.onSurfaceVariant
                        )
                    }
                    Text(
                        text = "Forgot password?",
                        style = MaterialTheme.typography.labelMedium,
                        color = colors.primary,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier
                            .clickable(
                                enabled = !isLoading,
                                role = Role.Button
                            ) { onNavigateToForgot() }
                            .padding(vertical = spacing.small)
                    )
                }

                if (authState is AuthState.Error) {
                    Spacer(modifier = Modifier.height(spacing.small))
                    AttendifyFeedbackBanner(
                        message = (authState as AuthState.Error).message,
                        isError = true
                    )
                }

                Spacer(modifier = Modifier.height(spacing.large))

                AttendifyButton(
                    text = "Login",
                    onClick = submitLogin,
                    enabled = !isLoading,
                    isLoading = isLoading
                )

                Spacer(modifier = Modifier.height(spacing.large))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Don't have an account? ",
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.onSurfaceVariant
                    )
                    Text(
                        text = "Sign up",
                        style = MaterialTheme.typography.labelLarge,
                        color = colors.primary,
                        modifier = Modifier
                            .clickable(
                                enabled = !isLoading,
                                role = Role.Button
                            ) { onNavigateToRegister() }
                            .padding(vertical = spacing.extraSmall)
                    )
                }
            }
        }
    }
}
