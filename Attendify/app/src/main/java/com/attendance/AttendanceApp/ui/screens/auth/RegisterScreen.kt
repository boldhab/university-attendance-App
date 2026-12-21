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
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.outlined.Badge
import androidx.compose.material.icons.outlined.CalendarToday
import androidx.compose.material.icons.outlined.Email
import androidx.compose.material.icons.outlined.Event
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.material.icons.outlined.Lock
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.School
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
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
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.ui.screens.common.AttendifyButton
import com.attendance.attendanceapp.ui.screens.common.AttendifyFeedbackBanner
import com.attendance.attendanceapp.ui.screens.common.AttendifySurface
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults

@Composable
fun RegisterScreen(
    viewModel: AuthViewModel,
    onRegisterSuccess: () -> Unit,
    onNavigateToLogin: () -> Unit
) {
    var studentName by remember { mutableStateOf("") }
    var studentId by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }

    var selectedYear by remember { mutableStateOf("") }
    var selectedDept by remember { mutableStateOf("") }
    var selectedSection by remember { mutableStateOf("") }
    var selectedSemester by remember { mutableStateOf("") }

    var yearExpanded by remember { mutableStateOf(false) }
    var deptExpanded by remember { mutableStateOf(false) }
    var sectionExpanded by remember { mutableStateOf(false) }
    var semesterExpanded by remember { mutableStateOf(false) }

    var validationErrors by remember { mutableStateOf(RegisterValidationResult()) }

    val authState by viewModel.authState
    val isLoading = authState is AuthState.Loading
    val context = LocalContext.current
    val focusManager = LocalFocusManager.current
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme

    LaunchedEffect(authState) {
        if (authState is AuthState.Authenticated) {
            onRegisterSuccess()
            viewModel.resetState()
        }
    }

    val departments by viewModel.departments.collectAsState()
    val departmentsList = departments.map { it.name }

    val sectionsMap = mapOf(
        "Software Engineering" to listOf("Section 1", "Section 2", "Section 3"),
        "Civil" to listOf("Section A", "Section B"),
        "Electrical" to listOf("Sec 1", "Sec 2")
    )

    val scrollState = rememberScrollState()

    val submitRegistration: () -> Unit = {
        if (!isLoading) {
            val result = AuthValidation.validateRegistration(
                name = studentName,
                studentId = studentId,
                email = email,
                password = password,
                year = selectedYear,
                department = selectedDept,
                semester = selectedSemester
            )
            validationErrors = result
            if (result.isValid) {
                focusManager.clearFocus()
                val semester = if (selectedSemester == "Semester 2") "2" else "1"
                val deptId = departments.find { it.name == selectedDept }?.id ?: selectedDept
                viewModel.signUp(
                    name = studentName.trim(),
                    email = email.trim(),
                    password = password.trim(),
                    studentId = studentId.trim(),
                    departmentId = deptId,
                    year = selectedYear,
                    semester = semester
                )
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.surfaceVariant)
            .statusBarsPadding()
    ) {
        IconButton(
            onClick = onNavigateToLogin,
            enabled = !isLoading,
            modifier = Modifier.padding(spacing.medium)
        ) {
            Icon(
                imageVector = Icons.AutoMirrored.Filled.KeyboardArrowLeft,
                contentDescription = "Navigate back to login",
                tint = colors.onSurface
            )
        }

        AttendifySurface {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .navigationBarsPadding()
                    .imePadding()
                    .verticalScroll(scrollState),
                horizontalAlignment = Alignment.Start
            ) {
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
                            .size(60.dp)
                            .align(Alignment.CenterHorizontally),
                        contentScale = ContentScale.Fit
                    )
                }

                Spacer(modifier = Modifier.height(spacing.small + spacing.extraSmall))

                Text(
                    text = "Sign up",
                    style = MaterialTheme.typography.headlineLarge,
                    color = colors.onSurface
                )
                Text(
                    text = "Let's keep it quick, just a few steps and you're in",
                    style = MaterialTheme.typography.bodyMedium,
                    color = colors.onSurfaceVariant,
                    modifier = Modifier.padding(top = spacing.extraSmall)
                )

                Spacer(modifier = Modifier.height(spacing.large))

                AuthTextField(
                    value = studentName,
                    onValueChange = {
                        studentName = it
                        if (validationErrors.nameError != null) {
                            validationErrors = validationErrors.copy(nameError = null)
                        }
                    },
                    label = "Full Name",
                    placeholder = "Enter your full name",
                    leadingIcon = Icons.Outlined.Person,
                    isError = validationErrors.nameError != null,
                    errorMessage = validationErrors.nameError,
                    enabled = !isLoading,
                    keyboardOptions = KeyboardOptions(
                        capitalization = KeyboardCapitalization.Words,
                        imeAction = ImeAction.Next
                    ),
                    keyboardActions = KeyboardActions(
                        onNext = { focusManager.moveFocus(FocusDirection.Down) }
                    )
                )

                Spacer(modifier = Modifier.height(spacing.medium))

                AuthTextField(
                    value = studentId,
                    onValueChange = {
                        studentId = it
                        if (validationErrors.studentIdError != null) {
                            validationErrors = validationErrors.copy(studentIdError = null)
                        }
                    },
                    label = "Student ID",
                    placeholder = "e.g. ETS0000/12",
                    leadingIcon = Icons.Outlined.Badge,
                    isError = validationErrors.studentIdError != null,
                    errorMessage = validationErrors.studentIdError,
                    enabled = !isLoading,
                    keyboardOptions = KeyboardOptions(
                        capitalization = KeyboardCapitalization.Characters,
                        imeAction = ImeAction.Next
                    ),
                    keyboardActions = KeyboardActions(
                        onNext = { focusManager.moveFocus(FocusDirection.Down) }
                    )
                )

                Spacer(modifier = Modifier.height(spacing.medium))

                AuthTextField(
                    value = email,
                    onValueChange = {
                        email = it
                        if (validationErrors.emailError != null) {
                            validationErrors = validationErrors.copy(emailError = null)
                        }
                    },
                    label = "E-mail Address",
                    placeholder = "Enter your email",
                    leadingIcon = Icons.Outlined.Email,
                    isError = validationErrors.emailError != null,
                    errorMessage = validationErrors.emailError,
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
                        if (validationErrors.passwordError != null) {
                            validationErrors = validationErrors.copy(passwordError = null)
                        }
                    },
                    label = "Password",
                    placeholder = "Create a password (min 6 characters)",
                    leadingIcon = Icons.Outlined.Lock,
                    isPassword = true,
                    passwordVisible = passwordVisible,
                    onPasswordToggle = { passwordVisible = !passwordVisible },
                    isError = validationErrors.passwordError != null,
                    errorMessage = validationErrors.passwordError,
                    enabled = !isLoading,
                    keyboardOptions = KeyboardOptions(
                        keyboardType = KeyboardType.Password,
                        imeAction = ImeAction.Done
                    ),
                    keyboardActions = KeyboardActions(
                        onDone = { focusManager.clearFocus() }
                    )
                )

                Spacer(modifier = Modifier.height(spacing.large))
                HorizontalDivider(color = colors.outlineVariant)
                Spacer(modifier = Modifier.height(spacing.large))

                Text(
                    text = "Academic Information",
                    style = MaterialTheme.typography.titleMedium,
                    color = colors.onSurface,
                    modifier = Modifier.padding(bottom = spacing.medium)
                )

                AuthDropdownField(
                    label = "Year",
                    selectedOption = selectedYear,
                    expanded = yearExpanded,
                    onExpandedChange = { yearExpanded = it },
                    options = listOf("1", "2", "3", "4", "5"),
                    onOptionSelected = {
                        selectedYear = it
                        if (validationErrors.yearError != null) {
                            validationErrors = validationErrors.copy(yearError = null)
                        }
                    },
                    leadingIcon = Icons.Outlined.CalendarToday,
                    isError = validationErrors.yearError != null,
                    errorMessage = validationErrors.yearError,
                    enabled = !isLoading
                )

                Spacer(modifier = Modifier.height(spacing.medium))

                AuthDropdownField(
                    label = "Department",
                    selectedOption = selectedDept,
                    expanded = deptExpanded,
                    onExpandedChange = { deptExpanded = it },
                    options = departmentsList,
                    onOptionSelected = {
                        selectedDept = it
                        selectedSection = ""
                        if (validationErrors.departmentError != null) {
                            validationErrors = validationErrors.copy(departmentError = null)
                        }
                    },
                    leadingIcon = Icons.Outlined.School,
                    isError = validationErrors.departmentError != null,
                    errorMessage = validationErrors.departmentError,
                    enabled = !isLoading
                )

                if (selectedDept.isNotEmpty()) {
                    val sections = sectionsMap[selectedDept] ?: emptyList()
                    if (sections.isNotEmpty()) {
                        Spacer(modifier = Modifier.height(spacing.medium))
                        AuthDropdownField(
                            label = "Section",
                            selectedOption = selectedSection,
                            expanded = sectionExpanded,
                            onExpandedChange = { sectionExpanded = it },
                            options = sections,
                            onOptionSelected = { selectedSection = it },
                            leadingIcon = Icons.Outlined.Groups,
                            enabled = !isLoading
                        )
                    }
                }

                Spacer(modifier = Modifier.height(spacing.medium))

                AuthDropdownField(
                    label = "Semester",
                    selectedOption = selectedSemester,
                    expanded = semesterExpanded,
                    onExpandedChange = { semesterExpanded = it },
                    options = listOf("Semester 1", "Semester 2"),
                    onOptionSelected = {
                        selectedSemester = it
                        if (validationErrors.semesterError != null) {
                            validationErrors = validationErrors.copy(semesterError = null)
                        }
                    },
                    leadingIcon = Icons.Outlined.Event,
                    isError = validationErrors.semesterError != null,
                    errorMessage = validationErrors.semesterError,
                    enabled = !isLoading
                )

                if (authState is AuthState.Error) {
                    Spacer(modifier = Modifier.height(spacing.medium))
                    AttendifyFeedbackBanner(
                        message = (authState as AuthState.Error).message,
                        isError = true
                    )
                }

                Spacer(modifier = Modifier.height(spacing.extraLarge))

                AttendifyButton(
                    text = "Register",
                    onClick = submitRegistration,
                    enabled = !isLoading,
                    isLoading = isLoading
                )

                Spacer(modifier = Modifier.height(spacing.large))

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = spacing.large),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Already have an account? ",
                        style = MaterialTheme.typography.bodyMedium,
                        color = colors.onSurfaceVariant
                    )
                    Text(
                        text = "Login",
                        style = MaterialTheme.typography.labelLarge,
                        color = colors.primary,
                        modifier = Modifier
                            .clickable(
                                enabled = !isLoading,
                                role = Role.Button
                            ) { onNavigateToLogin() }
                            .padding(vertical = spacing.extraSmall)
                    )
                }
            }
        }
    }
}
