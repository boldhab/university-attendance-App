package com.attendance.attendanceapp.ui.screens.common

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.automirrored.outlined.HelpOutline
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.DeleteForever
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.Security
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.R
import com.attendance.attendanceapp.domain.model.Student
import com.attendance.attendanceapp.domain.model.Teacher
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults
import com.attendance.attendanceapp.ui.theme.ThemeMode
import com.attendance.attendanceapp.ui.theme.ThemePreferenceManager

@Composable
fun ProfileScreen(
    user: User?,
    student: Student? = null,
    teacher: Teacher? = null,
    departmentName: String? = null,
    onEditProfile: () -> Unit,
    onNavigateToNotifications: () -> Unit,
    onLogout: () -> Unit,
    onNavigateBack: () -> Unit
) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    val typography = MaterialTheme.typography
    val context = LocalContext.current
    val themeMode by ThemePreferenceManager.themeMode.collectAsState()

    val name = user?.name?.takeIf { it.isNotBlank() } ?: "User Name"
    val email = user?.email?.takeIf { it.isNotBlank() } ?: "No email"
    val role = user?.role?.name?.replaceFirstChar { it.uppercase() } ?: "Student"

    var infoDialogTitle by remember { mutableStateOf<String?>(null) }
    var infoDialogMessage by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background)
            .statusBarsPadding()
    ) {
        AttendifyTopBar(title = stringResource(R.string.profile_title), onBackClick = onNavigateBack)

        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(spacing.large),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // Profile Header
            Box(
                modifier = Modifier
                    .size(96.dp)
                    .clip(CircleShape)
                    .background(colors.primaryContainer),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = name.take(1).uppercase(),
                    style = typography.displaySmall,
                    fontWeight = FontWeight.Bold,
                    color = colors.onPrimaryContainer
                )
            }

            Spacer(modifier = Modifier.height(spacing.medium))

            Text(
                text = name,
                style = typography.headlineSmall,
                fontWeight = FontWeight.Bold,
                color = colors.onBackground,
                modifier = Modifier.semantics { heading() }
            )
            Text(text = role, style = typography.titleSmall, color = colors.primary, fontWeight = FontWeight.Medium)
            Text(text = email, style = typography.bodyMedium, color = colors.onSurfaceVariant)

            if (student != null) {
                Spacer(modifier = Modifier.height(spacing.medium))
                AttendifyCard(backgroundColor = colors.surface) {
                    Column(
                        modifier = Modifier.padding(spacing.medium),
                        verticalArrangement = Arrangement.spacedBy(spacing.extraSmall)
                    ) {
                        Text(
                            text = stringResource(R.string.profile_student_identity_title),
                            style = typography.labelMedium,
                            color = colors.primary
                        )
                        Text(
                            text = "Student ID: ${student.studentId}",
                            style = typography.bodyMedium,
                            color = colors.onSurface
                        )
                        Text(
                            text = "Department: ${departmentName ?: student.departmentId ?: "Not Assigned"}",
                            style = typography.bodyMedium,
                            color = colors.onSurface
                        )
                        Text(
                            text = "Year ${student.year} · Semester ${student.semester}",
                            style = typography.bodySmall,
                            color = colors.onSurfaceVariant
                        )
                    }
                }
            } else if (teacher != null) {
                Spacer(modifier = Modifier.height(spacing.medium))
                AttendifyCard(backgroundColor = colors.surface) {
                    Column(
                        modifier = Modifier.padding(spacing.medium),
                        verticalArrangement = Arrangement.spacedBy(spacing.extraSmall)
                    ) {
                        Text(
                            text = stringResource(R.string.profile_teacher_identity_title),
                            style = typography.labelMedium,
                            color = colors.primary
                        )
                        Text(
                            text = "Teacher ID: ${teacher.teacherId}",
                            style = typography.bodyMedium,
                            color = colors.onSurface
                        )
                        Text(
                            text = "Department: ${departmentName ?: teacher.departmentId ?: "Not Assigned"}",
                            style = typography.bodyMedium,
                            color = colors.onSurface
                        )
                        if (teacher.specialization.isNotBlank()) {
                            Text(
                                text = "Specialization: ${teacher.specialization}",
                                style = typography.bodySmall,
                                color = colors.onSurfaceVariant
                            )
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(spacing.medium))

            // Appearance Theme Selector
            AttendifyCard(backgroundColor = colors.surface) {
                Column(
                    modifier = Modifier.padding(spacing.medium),
                    verticalArrangement = Arrangement.spacedBy(spacing.small)
                ) {
                    Text(
                        text = stringResource(R.string.appearance_title),
                        style = typography.labelLarge,
                        color = colors.onSurface
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(spacing.small)
                    ) {
                        listOf(
                            ThemeMode.SYSTEM to R.string.appearance_system,
                            ThemeMode.LIGHT to R.string.appearance_light,
                            ThemeMode.DARK to R.string.appearance_dark
                        ).forEach { (mode, labelRes) ->
                            FilterChip(
                                selected = themeMode == mode,
                                onClick = { ThemePreferenceManager.setThemeMode(mode, context) },
                                label = { Text(stringResource(labelRes)) },
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(spacing.medium))

            // Settings List
            ProfileOptionItem(Icons.Outlined.Person, stringResource(R.string.profile_edit_option), colors.primary, onClick = onEditProfile)
            ProfileOptionItem(Icons.Outlined.Notifications, stringResource(R.string.notifications_title), colors.primary, onClick = onNavigateToNotifications)
            ProfileOptionItem(Icons.Outlined.Security, stringResource(R.string.profile_security_option), colors.primary, onClick = onEditProfile)
            val helpTitle = stringResource(R.string.profile_help_option)
            val helpMsg = stringResource(R.string.profile_help_message)
            ProfileOptionItem(
                Icons.AutoMirrored.Outlined.HelpOutline,
                helpTitle,
                colors.primary,
                onClick = {
                    infoDialogTitle = helpTitle
                    infoDialogMessage = helpMsg
                }
            )

            Spacer(modifier = Modifier.height(spacing.medium))
            HorizontalDivider(color = colors.outlineVariant)
            Spacer(modifier = Modifier.height(spacing.medium))

            // Danger Zone
            ProfileOptionItem(Icons.AutoMirrored.Filled.Logout, stringResource(R.string.profile_logout_option), colors.onSurface, onClick = onLogout)
            val deactivateTitle = stringResource(R.string.profile_deactivate_option)
            val deactivateMsg = stringResource(R.string.profile_deactivate_message)
            ProfileOptionItem(
                Icons.Default.DeleteForever,
                deactivateTitle,
                colors.error,
                onClick = {
                    infoDialogTitle = deactivateTitle
                    infoDialogMessage = deactivateMsg
                }
            )
        }
    }

    if (infoDialogTitle != null && infoDialogMessage != null) {
        AlertDialog(
            onDismissRequest = {
                infoDialogTitle = null
                infoDialogMessage = null
            },
            title = { Text(infoDialogTitle!!) },
            text = { Text(infoDialogMessage!!) },
            confirmButton = {
                TextButton(onClick = {
                    infoDialogTitle = null
                    infoDialogMessage = null
                }) { Text(stringResource(R.string.action_ok)) }
            }
        )
    }
}

@Composable
fun ProfileOptionItem(icon: ImageVector, label: String, color: Color, onClick: () -> Unit = {}) {
    val spacing = AttendifyThemeDefaults.spacing
    val colors = MaterialTheme.colorScheme
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = spacing.extraSmall),
        onClick = onClick,
        shape = MaterialTheme.shapes.medium,
        colors = CardDefaults.cardColors(containerColor = colors.surface)
    ) {
        Row(
            modifier = Modifier.padding(spacing.medium),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(icon, contentDescription = null, tint = color, modifier = Modifier.size(spacing.iconMedium))
            Spacer(modifier = Modifier.width(spacing.medium))
            Text(
                text = label,
                modifier = Modifier.weight(1f),
                style = MaterialTheme.typography.bodyLarge,
                fontWeight = FontWeight.Medium,
                color = if (color == colors.error) colors.error else colors.onSurface
            )
            Icon(Icons.Default.ChevronRight, contentDescription = null, tint = colors.onSurfaceVariant)
        }
    }
}
