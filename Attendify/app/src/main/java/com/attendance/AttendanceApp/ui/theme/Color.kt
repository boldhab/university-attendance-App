package com.attendance.attendanceapp.ui.theme

import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.graphics.Color

// Brand palette (preserving Attendify teal #006064)
val TealPrimary = Color(0xFF006064)
val TealPrimaryDark = Color(0xFF00363A)
val TealPrimaryLight = Color(0xFF428E92)
val TealContainerLight = Color(0xFFE0F2F1)
val TealOnContainerLight = Color(0xFF00363A)

val TealSecondaryLight = Color(0xFF00796B)
val TealSecondaryContainerLight = Color(0xFFB2DFDB)
val TealOnSecondaryContainerLight = Color(0xFF00251A)

val NeutralBackgroundLight = Color(0xFFF8F9FA)
val NeutralSurfaceLight = Color(0xFFFFFFFF)
val NeutralSurfaceVariantLight = Color(0xFFF5F5F5)
val NeutralOutlineLight = Color(0xFFBDBDBD)
val NeutralOutlineVariantLight = Color(0xFFE0E0E0)
val NeutralOnBackgroundLight = Color(0xFF11181C)
val NeutralOnSurfaceVariantLight = Color(0xFF5F6B73)

// Dark mode palette
val TealDarkPrimary = Color(0xFF4DD0E1)
val TealDarkOnPrimary = Color(0xFF00363D)
val TealDarkPrimaryContainer = Color(0xFF004F58)
val TealDarkOnPrimaryContainer = Color(0xFFB2EBF2)

val TealDarkSecondary = Color(0xFF80CBC4)
val TealDarkOnSecondary = Color(0xFF003731)
val TealDarkSecondaryContainer = Color(0xFF005048)
val TealDarkOnSecondaryContainer = Color(0xFFA7F3EB)

val NeutralBackgroundDark = Color(0xFF0F1416)
val NeutralSurfaceDark = Color(0xFF171D20)
val NeutralSurfaceVariantDark = Color(0xFF232B2F)
val NeutralOutlineDark = Color(0xFF525E64)
val NeutralOutlineVariantDark = Color(0xFF333D42)
val NeutralOnBackgroundDark = Color(0xFFE6ECEE)
val NeutralOnSurfaceVariantDark = Color(0xFFB0BCC2)

// Error & semantic status colors
val ErrorLight = Color(0xFFC62828)
val OnErrorLight = Color(0xFFFFFFFF)
val ErrorContainerLight = Color(0xFFFFEBEE)
val OnErrorContainerLight = Color(0xFF7F0000)

val ErrorDark = Color(0xFFEF9A9A)
val OnErrorDark = Color(0xFF601410)
val ErrorContainerDark = Color(0xFF8C1D18)
val OnErrorContainerDark = Color(0xFFFFDAD6)

val SuccessGreen = Color(0xFF2E7D32)
val SuccessContainerLight = Color(0xFFE8F5E9)
val WarningAmber = Color(0xFFE65100)
val WarningContainerLight = Color(0xFFFFF3E0)

val AttendifyLightColorScheme = lightColorScheme(
    primary = TealPrimary,
    onPrimary = Color.White,
    primaryContainer = TealContainerLight,
    onPrimaryContainer = TealOnContainerLight,
    secondary = TealSecondaryLight,
    onSecondary = Color.White,
    secondaryContainer = TealSecondaryContainerLight,
    onSecondaryContainer = TealOnSecondaryContainerLight,
    tertiary = TealPrimaryLight,
    onTertiary = Color.White,
    background = NeutralBackgroundLight,
    onBackground = NeutralOnBackgroundLight,
    surface = NeutralSurfaceLight,
    onSurface = NeutralOnBackgroundLight,
    surfaceVariant = NeutralSurfaceVariantLight,
    onSurfaceVariant = NeutralOnSurfaceVariantLight,
    outline = NeutralOutlineLight,
    outlineVariant = NeutralOutlineVariantLight,
    error = ErrorLight,
    onError = OnErrorLight,
    errorContainer = ErrorContainerLight,
    onErrorContainer = OnErrorContainerLight
)

val AttendifyDarkColorScheme = darkColorScheme(
    primary = TealDarkPrimary,
    onPrimary = TealDarkOnPrimary,
    primaryContainer = TealDarkPrimaryContainer,
    onPrimaryContainer = TealDarkOnPrimaryContainer,
    secondary = TealDarkSecondary,
    onSecondary = TealDarkOnSecondary,
    secondaryContainer = TealDarkSecondaryContainer,
    onSecondaryContainer = TealDarkOnSecondaryContainer,
    tertiary = TealDarkSecondary,
    onTertiary = TealDarkOnSecondary,
    background = NeutralBackgroundDark,
    onBackground = NeutralOnBackgroundDark,
    surface = NeutralSurfaceDark,
    onSurface = NeutralOnBackgroundDark,
    surfaceVariant = NeutralSurfaceVariantDark,
    onSurfaceVariant = NeutralOnSurfaceVariantDark,
    outline = NeutralOutlineDark,
    outlineVariant = NeutralOutlineVariantDark,
    error = ErrorDark,
    onError = OnErrorDark,
    errorContainer = ErrorContainerDark,
    onErrorContainer = OnErrorContainerDark
)
