package com.attendance.attendanceapp.ui.screens.admin

import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import com.attendance.attendanceapp.R
import com.attendance.attendanceapp.ui.screens.common.AttendifyButton
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults

@Composable
fun AdminWebNoticeScreen(
    onLogout: () -> Unit
) {
    val spacing = AttendifyThemeDefaults.spacing
    Surface(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(spacing.large),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = stringResource(R.string.admin_portal_title),
                style = MaterialTheme.typography.headlineSmall,
                textAlign = TextAlign.Center
            )
            Spacer(modifier = Modifier.height(spacing.medium))
            Text(
                text = stringResource(R.string.admin_portal_message),
                style = MaterialTheme.typography.bodyMedium,
                textAlign = TextAlign.Center
            )
            Spacer(modifier = Modifier.height(spacing.large))
            AttendifyButton(
                text = stringResource(R.string.action_sign_out),
                onClick = onLogout
            )
        }
    }
}
