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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.domain.model.Student
import com.attendance.attendanceapp.domain.model.Teacher
import com.attendance.attendanceapp.domain.model.User
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults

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
        AttendifyTopBar(title = "Profile", onBackClick = onNavigateBack)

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

            Text(text = name, style = typography.headlineSmall, fontWeight = FontWeight.Bold, color = colors.onBackground)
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
                            text = "Academic Identity (Read-only)",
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
                            text = "Instructor Identity (Read-only)",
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

            Spacer(modifier = Modifier.height(spacing.large))

            // Settings List
            ProfileOptionItem(Icons.Outlined.Person, "Edit Profile", colors.primary, onClick = onEditProfile)
            ProfileOptionItem(Icons.Outlined.Notifications, "Notifications", colors.primary, onClick = onNavigateToNotifications)
            ProfileOptionItem(Icons.Outlined.Security, "Security", colors.primary, onClick = onEditProfile)
            ProfileOptionItem(
                Icons.AutoMirrored.Outlined.HelpOutline,
                "Help & Support",
                colors.primary,
                onClick = {
                    infoDialogTitle = "Help & Support"
                    infoDialogMessage = "Academic records, department assignments, and enrollments are managed by your institution's administration. Contact your department office for updates."
                }
            )

            Spacer(modifier = Modifier.height(spacing.medium))
            HorizontalDivider(color = colors.outlineVariant)
            Spacer(modifier = Modifier.height(spacing.medium))

            // Danger Zone
            ProfileOptionItem(Icons.AutoMirrored.Filled.Logout, "Logout", colors.onSurface, onClick = onLogout)
            ProfileOptionItem(
                Icons.Default.DeleteForever,
                "Deactivate Account",
                colors.error,
                onClick = {
                    infoDialogTitle = "Account Deactivation"
                    infoDialogMessage = "Account deactivation is managed by your institution's administrator to preserve official attendance records."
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
                }) { Text("OK") }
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
