package com.attendance.attendanceapp

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.attendance.attendanceapp.ui.theme.AttendifyDarkColorScheme
import com.attendance.attendanceapp.ui.theme.AttendifyLightColorScheme
import com.attendance.attendanceapp.ui.theme.AttendifyShapes
import com.attendance.attendanceapp.ui.theme.AttendifySpacingTokens
import com.attendance.attendanceapp.ui.theme.AttendifyTypography
import com.attendance.attendanceapp.ui.theme.TealPrimary
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ThemeTokensTest {

    @Test
    fun lightAndDarkColorSchemesAreDefinedAndDistinct() {
        assertEquals(Color(0xFF006064), TealPrimary)
        assertEquals(TealPrimary, AttendifyLightColorScheme.primary)
        assertNotEquals(AttendifyLightColorScheme.primary, AttendifyDarkColorScheme.primary)
        assertNotEquals(AttendifyLightColorScheme.background, AttendifyDarkColorScheme.background)
        assertNotEquals(AttendifyLightColorScheme.surface, AttendifyDarkColorScheme.surface)
        assertNotEquals(AttendifyLightColorScheme.onBackground, AttendifyDarkColorScheme.onBackground)
        assertNotEquals(AttendifyLightColorScheme.error, AttendifyDarkColorScheme.error)
    }

    @Test
    fun typographyDefinesHeadingTitleBodyAndLabelHierarchy() {
        assertTrue(AttendifyTypography.displayLarge.fontSize > AttendifyTypography.headlineLarge.fontSize)
        assertTrue(AttendifyTypography.headlineLarge.fontSize > AttendifyTypography.headlineMedium.fontSize)
        assertTrue(AttendifyTypography.headlineMedium.fontSize > AttendifyTypography.titleLarge.fontSize)
        assertTrue(AttendifyTypography.titleLarge.fontSize > AttendifyTypography.titleMedium.fontSize)
        assertTrue(AttendifyTypography.bodyLarge.fontSize > AttendifyTypography.bodyMedium.fontSize)
        assertTrue(AttendifyTypography.bodyMedium.fontSize > AttendifyTypography.bodySmall.fontSize)
        assertTrue(AttendifyTypography.labelLarge.fontSize > AttendifyTypography.labelMedium.fontSize)
        assertTrue(AttendifyTypography.labelMedium.fontSize > AttendifyTypography.labelSmall.fontSize)
    }

    @Test
    fun shapesUseRoundedCornerHierarchy() {
        assertTrue(AttendifyShapes.extraSmall is RoundedCornerShape)
        assertTrue(AttendifyShapes.small is RoundedCornerShape)
        assertTrue(AttendifyShapes.medium is RoundedCornerShape)
        assertTrue(AttendifyShapes.large is RoundedCornerShape)
        assertTrue(AttendifyShapes.extraLarge is RoundedCornerShape)
        assertNotEquals(AttendifyShapes.small, AttendifyShapes.medium)
        assertNotEquals(AttendifyShapes.medium, AttendifyShapes.large)
    }

    @Test
    fun spacingTokensAreMonotonicallyOrdered() {
        val spacing = AttendifySpacingTokens()
        assertEquals(0.dp, spacing.none)
        assertTrue(spacing.none < spacing.extraSmall)
        assertTrue(spacing.extraSmall < spacing.small)
        assertTrue(spacing.small < spacing.medium)
        assertTrue(spacing.medium < spacing.large)
        assertTrue(spacing.large < spacing.extraLarge)
        assertTrue(spacing.extraLarge < spacing.huge)
        assertEquals(56.dp, spacing.buttonHeight)
    }
}
