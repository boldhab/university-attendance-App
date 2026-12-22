package com.attendance.attendanceapp.ui.screens.student

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.FlashlightOff
import androidx.compose.material.icons.filled.FlashlightOn
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.outlined.VideocamOff
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.attendance.attendanceapp.R
import com.attendance.attendanceapp.domain.model.AttendanceMethod
import com.attendance.attendanceapp.domain.model.AttendanceResult
import com.attendance.attendanceapp.domain.model.isRetryable
import com.attendance.attendanceapp.ui.screens.common.AttendifyButton
import com.attendance.attendanceapp.ui.screens.common.AttendifyFeedbackBanner
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults
import com.attendance.attendanceapp.ui.theme.SuccessGreen
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage

@Composable
fun QRScannerScreen(
    viewModel: StudentViewModel,
    onClose: () -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val colors = MaterialTheme.colorScheme
    val spacing = AttendifyThemeDefaults.spacing
    val uiState by viewModel.uiState.collectAsState()
    var showManualEntry by remember { mutableStateOf(false) }
    var manualCode by remember { mutableStateOf("") }
    var manualInputError by remember { mutableStateOf<String?>(null) }
    var isTorchOn by remember { mutableStateOf(false) }
    var cameraError by remember { mutableStateOf<String?>(null) }
    var permissionRequestedOnce by remember { mutableStateOf(false) }

    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        )
    }
    var permanentlyDenied by remember { mutableStateOf(false) }

    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        hasCameraPermission = granted
        if (!granted) {
            val activity = context.findActivity()
            permanentlyDenied = activity != null &&
                !ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.CAMERA)
        } else {
            permanentlyDenied = false
        }
    }

    DisposableEffect(lifecycleOwner, context) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                val granted = ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.CAMERA
                ) == PackageManager.PERMISSION_GRANTED
                hasCameraPermission = granted
                if (granted) permanentlyDenied = false
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
    }

    LaunchedEffect(Unit) {
        if (!hasCameraPermission && !permissionRequestedOnce) {
            permissionRequestedOnce = true
            launcher.launch(Manifest.permission.CAMERA)
        }
    }

    LaunchedEffect(Unit) {
        viewModel.resetState()
        viewModel.startScanning()
    }

    val submitting = uiState == AttendanceResult.Submitting
    val confirmed = uiState is AttendanceResult.Confirmed || uiState is AttendanceResult.AlreadyRecorded
    val feedback = when (val outcome = uiState) {
        is AttendanceResult.Confirmed -> "Attendance confirmed."
        is AttendanceResult.AlreadyRecorded -> "Your attendance was already recorded."
        is AttendanceResult.Rejected -> outcome.message
        is AttendanceResult.Authorization -> outcome.message
        AttendanceResult.InvalidRequest -> "Use a current Attendify QR or enter its full code."
        AttendanceResult.BackendUnavailable -> "The attendance service is temporarily unavailable."
        AttendanceResult.NetworkFailure -> "Could not connect. Scan or enter the same code to retry."
        AttendanceResult.ConfirmationUnavailable -> "Confirmation is unavailable. Scan or enter the same code to check or retry."
        else -> null
    }
    val feedbackColor = when {
        confirmed -> SuccessGreen
        feedback != null -> colors.error
        submitting -> colors.primary
        else -> Color.White.copy(alpha = 0.6f)
    }

    LaunchedEffect(uiState) {
        if (confirmed) vibrate(context, 200)
        else if (uiState is AttendanceResult.Rejected) vibrate(context, 100)
    }

    Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
        when {
            hasCameraPermission && cameraError == null -> {
                CameraPreview(
                    modifier = Modifier.fillMaxSize(),
                    scanning = uiState == AttendanceResult.Scanning && !showManualEntry,
                    isTorchOn = isTorchOn,
                    onBarcodeScanned = { viewModel.markAttendance(it, AttendanceMethod.QR) },
                    onCameraError = { cameraError = it }
                )
            }
            cameraError != null -> {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(spacing.large),
                    contentAlignment = Alignment.Center
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(
                            Icons.Outlined.VideocamOff,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(48.dp)
                        )
                        Spacer(modifier = Modifier.height(spacing.medium))
                        Text(
                            text = cameraError ?: "Camera unavailable on this device.",
                            color = Color.White,
                            textAlign = TextAlign.Center,
                            style = MaterialTheme.typography.bodyLarge
                        )
                        Spacer(modifier = Modifier.height(spacing.small))
                        Text(
                            text = "You can still enter the attendance code manually below.",
                            color = Color.White.copy(alpha = 0.75f),
                            textAlign = TextAlign.Center,
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                }
            }
            else -> {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(spacing.large),
                    contentAlignment = Alignment.Center
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(
                            Icons.Outlined.VideocamOff,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(48.dp)
                        )
                        Spacer(modifier = Modifier.height(spacing.medium))
                        Text(
                            text = if (permanentlyDenied) {
                                stringResource(R.string.qr_scanner_camera_permission_permanent)
                            } else {
                                stringResource(R.string.qr_scanner_camera_permission_required)
                            },
                            color = Color.White,
                            textAlign = TextAlign.Center,
                            style = MaterialTheme.typography.bodyLarge
                        )
                        Spacer(modifier = Modifier.height(spacing.medium))
                        if (permanentlyDenied) {
                            Button(onClick = {
                                val intent = Intent(
                                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                    Uri.fromParts("package", context.packageName, null)
                                )
                                context.startActivity(intent)
                            }) {
                                Text(stringResource(R.string.qr_scanner_open_settings))
                            }
                        } else {
                            Button(onClick = { launcher.launch(Manifest.permission.CAMERA) }) {
                                Text(stringResource(R.string.qr_scanner_grant_permission))
                            }
                        }
                    }
                }
            }
        }

        // Overlay Frame
        if (hasCameraPermission && cameraError == null) {
            Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Box(modifier = Modifier.size(280.dp).border(3.dp, feedbackColor, MaterialTheme.shapes.large))
                if (submitting) {
                    Surface(
                        color = Color.Black.copy(alpha = 0.75f),
                        shape = MaterialTheme.shapes.medium,
                        modifier = Modifier.padding(top = 320.dp)
                    ) {
                        Row(modifier = Modifier.padding(spacing.medium), verticalAlignment = Alignment.CenterVertically) {
                            CircularProgressIndicator(modifier = Modifier.size(20.dp), color = Color.White, strokeWidth = 2.dp)
                            Spacer(modifier = Modifier.width(spacing.small))
                            Text(stringResource(R.string.qr_scanner_verifying), color = Color.White)
                        }
                    }
                }
            }
        }

        // Controls
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .statusBarsPadding()
                .padding(spacing.medium),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            IconButton(
                onClick = onClose,
                modifier = Modifier.background(Color.White.copy(alpha = 0.2f), CircleShape)
            ) {
                Icon(Icons.Default.Close, contentDescription = stringResource(R.string.qr_scanner_close), tint = Color.White)
            }
            if (hasCameraPermission && cameraError == null) {
                IconButton(
                    onClick = { isTorchOn = !isTorchOn },
                    modifier = Modifier.background(Color.White.copy(alpha = 0.2f), CircleShape)
                ) {
                    Icon(
                        if (isTorchOn) Icons.Default.FlashlightOff else Icons.Default.FlashlightOn,
                        contentDescription = stringResource(
                            if (isTorchOn) R.string.qr_scanner_torch_off else R.string.qr_scanner_torch_on
                        ),
                        tint = Color.White
                    )
                }
            }
        }

        // Bottom Info
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .clip(RoundedCornerShape(topStart = 32.dp, topEnd = 32.dp))
                .background(colors.surface)
                .padding(spacing.extraLarge),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(Icons.Default.QrCodeScanner, contentDescription = null, tint = colors.primary, modifier = Modifier.size(32.dp))
            Spacer(modifier = Modifier.height(spacing.medium))
            Text(
                text = stringResource(
                    if (submitting) R.string.qr_scanner_submitting else R.string.qr_scanner_prompt
                ),
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = colors.onSurface
            )
            if (feedback != null) {
                Spacer(modifier = Modifier.height(spacing.small))
                AttendifyFeedbackBanner(
                    message = feedback,
                    isError = !confirmed
                )
            }
            Spacer(modifier = Modifier.height(spacing.large))
            if (confirmed) {
                AttendifyButton(
                    text = "Done",
                    onClick = onClose
                )
            } else {
                if (uiState.isRetryable()) {
                    TextButton(
                        enabled = !submitting,
                        onClick = viewModel::retryAttendance
                    ) { Text("Retry confirmation") }
                }
                if (feedback != null) {
                    TextButton(
                        enabled = !submitting,
                        onClick = {
                            viewModel.resetState()
                            viewModel.startScanning()
                        }
                    ) { Text("Scan again") }
                }
                OutlinedButton(
                    enabled = !submitting,
                    onClick = {
                        manualInputError = null
                        showManualEntry = true
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .defaultMinSize(minHeight = spacing.buttonHeight),
                    shape = MaterialTheme.shapes.medium
                ) {
                    Text(
                        text = androidx.compose.ui.res.stringResource(com.attendance.attendanceapp.R.string.qr_scanner_manual_entry),
                        color = colors.onSurface
                    )
                }
            }
        }

        if (showManualEntry) {
            fun submitManual() {
                val trimmed = manualCode.trim()
                if (trimmed.isEmpty()) {
                    manualInputError = "Enter the full Attendify code."
                    return
                }
                if (submitting) return
                manualInputError = null
                viewModel.resetState()
                viewModel.markAttendance(trimmed, AttendanceMethod.MANUAL)
                manualCode = ""
                showManualEntry = false
            }

            AlertDialog(
                onDismissRequest = { if (!submitting) showManualEntry = false },
                title = { Text("Manual Entry") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(spacing.small)) {
                        OutlinedTextField(
                            value = manualCode,
                            onValueChange = {
                                manualCode = it.take(180)
                                manualInputError = null
                            },
                            label = { Text("Full Attendify code") },
                            singleLine = true,
                            isError = manualInputError != null,
                            supportingText = manualInputError?.let { err -> { Text(err) } },
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                            keyboardActions = KeyboardActions(onDone = { submitManual() })
                        )
                    }
                },
                confirmButton = {
                    Button(
                        enabled = !submitting && manualCode.isNotBlank(),
                        onClick = ::submitManual
                    ) { Text("Submit") }
                },
                dismissButton = {
                    TextButton(
                        enabled = !submitting,
                        onClick = { showManualEntry = false }
                    ) { Text("Cancel") }
                }
            )
        }
    }
}

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

@Suppress("DEPRECATION")
private fun vibrate(context: Context, duration: Long) {
    try {
        val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vibratorManager = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
            vibratorManager?.defaultVibrator
        } else {
            context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
        }

        if (vibrator != null && vibrator.hasVibrator()) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createOneShot(duration, VibrationEffect.DEFAULT_AMPLITUDE))
            } else {
                vibrator.vibrate(duration)
            }
        }
    } catch (e: Exception) {
        android.util.Log.e("QRScanner", "Vibration failed", e)
    }
}

@androidx.annotation.OptIn(androidx.camera.core.ExperimentalGetImage::class)
@Composable
fun CameraPreview(
    modifier: Modifier,
    scanning: Boolean,
    isTorchOn: Boolean,
    onBarcodeScanned: (String) -> Unit,
    onCameraError: (String) -> Unit = {}
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val cameraProviderFuture = remember { ProcessCameraProvider.getInstance(context) }
    var camera by remember { mutableStateOf<androidx.camera.core.Camera?>(null) }
    var cameraProviderRef by remember { mutableStateOf<ProcessCameraProvider?>(null) }
    val scanner = remember {
        BarcodeScanning.getClient(
            BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build()
        )
    }
    var dispatchedInCycle by remember { mutableStateOf(false) }

    LaunchedEffect(scanning) {
        if (scanning) dispatchedInCycle = false
    }

    val scanningNow by rememberUpdatedState(scanning && !dispatchedInCycle)
    val latestCallback by rememberUpdatedState(onBarcodeScanned)
    val latestErrorCallback by rememberUpdatedState(onCameraError)

    LaunchedEffect(isTorchOn) {
        camera?.cameraControl?.enableTorch(isTorchOn)
    }

    DisposableEffect(Unit) {
        onDispose {
            runCatching { cameraProviderRef?.unbindAll() }
            runCatching { scanner.close() }
        }
    }

    AndroidView(
        factory = { ctx ->
            val previewView = PreviewView(ctx)
            val executor = ContextCompat.getMainExecutor(ctx)
            cameraProviderFuture.addListener({
                try {
                    val cameraProvider = cameraProviderFuture.get()
                    cameraProviderRef = cameraProvider
                    val preview = Preview.Builder().build().apply { setSurfaceProvider(previewView.surfaceProvider) }
                    val analysis = ImageAnalysis.Builder()
                        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                        .build()

                    analysis.setAnalyzer(executor) { imageProxy ->
                        val mediaImage = imageProxy.image
                        if (mediaImage != null && scanningNow) {
                            val image = InputImage.fromMediaImage(mediaImage, imageProxy.imageInfo.rotationDegrees)
                            scanner.process(image)
                                .addOnSuccessListener { barcodes ->
                                    if (scanningNow) {
                                        val value = barcodes.firstOrNull()?.rawValue
                                        if (!value.isNullOrBlank()) {
                                            dispatchedInCycle = true
                                            latestCallback(value)
                                        }
                                    }
                                }
                                .addOnCompleteListener { imageProxy.close() }
                        } else {
                            imageProxy.close()
                        }
                    }

                    cameraProvider.unbindAll()
                    camera = cameraProvider.bindToLifecycle(
                        lifecycleOwner,
                        CameraSelector.DEFAULT_BACK_CAMERA,
                        preview,
                        analysis
                    )
                } catch (e: Exception) {
                    android.util.Log.w("QRScanner", "Camera unavailable", e)
                    latestErrorCallback("Camera unavailable on this device.")
                }
            }, executor)
            previewView
        },
        modifier = modifier
    )
}
