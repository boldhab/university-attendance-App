package com.attendance.attendanceapp.ui.screens.student

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.FlashlightOff
import androidx.compose.material.icons.filled.FlashlightOn
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import com.attendance.attendanceapp.domain.model.AttendanceMethod
import com.attendance.attendanceapp.domain.model.AttendanceResult
import com.attendance.attendanceapp.domain.model.isRetryable
import com.attendance.attendanceapp.ui.theme.AttendifyThemeDefaults
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage

@Composable
fun QRScannerScreen(
    viewModel: StudentViewModel,
    onClose: () -> Unit
) {
    val context = LocalContext.current
    val colors = MaterialTheme.colorScheme
    val spacing = AttendifyThemeDefaults.spacing
    val uiState by viewModel.uiState.collectAsState()
    var showManualEntry by remember { mutableStateOf(false) }
    var manualCode by remember { mutableStateOf("") }
    var isTorchOn by remember { mutableStateOf(false) }
    
    // Permission Handling
    var hasCameraPermission by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
    }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { hasCameraPermission = it }
    
    LaunchedEffect(Unit) {
        if (!hasCameraPermission) launcher.launch(Manifest.permission.CAMERA)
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
        confirmed -> com.attendance.attendanceapp.ui.theme.SuccessGreen
        feedback != null -> colors.error
        submitting -> colors.primary
        else -> Color.White.copy(alpha = 0.6f)
    }

    LaunchedEffect(uiState) {
        if (confirmed) vibrate(context, 200)
        else if (uiState is AttendanceResult.Rejected) vibrate(context, 100)
    }

    Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
        if (hasCameraPermission) {
            CameraPreview(
                modifier = Modifier.fillMaxSize(),
                scanning = uiState == AttendanceResult.Scanning && !showManualEntry,
                isTorchOn = isTorchOn,
                onBarcodeScanned = { viewModel.markAttendance(it, AttendanceMethod.QR) }
            )
        } else {
            Box(modifier = Modifier.fillMaxSize().padding(spacing.large), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(
                        text = "Camera permission is required to scan QR codes.",
                        color = Color.White,
                        textAlign = TextAlign.Center,
                        style = MaterialTheme.typography.bodyLarge
                    )
                    Spacer(modifier = Modifier.height(spacing.medium))
                    Button(onClick = { launcher.launch(Manifest.permission.CAMERA) }) {
                        Text("Grant Camera Permission")
                    }
                }
            }
        }

        // Overlay Frame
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
                        Text("Verifying...", color = Color.White)
                    }
                }
            }
        }

        // Controls
        Row(
            modifier = Modifier.fillMaxWidth().statusBarsPadding().padding(spacing.medium),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            IconButton(
                onClick = onClose,
                modifier = Modifier.background(Color.White.copy(alpha = 0.2f), CircleShape)
            ) {
                Icon(Icons.Default.Close, contentDescription = "Close scanner", tint = Color.White)
            }
            IconButton(
                onClick = { isTorchOn = !isTorchOn },
                modifier = Modifier.background(Color.White.copy(alpha = 0.2f), CircleShape)
            ) {
                Icon(
                    if (isTorchOn) Icons.Default.FlashlightOff else Icons.Default.FlashlightOn,
                    contentDescription = if (isTorchOn) "Turn off flashlight" else "Turn on flashlight",
                    tint = Color.White
                )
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
                text = "Point camera at the QR code",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
                color = colors.onSurface
            )
            if (feedback != null) {
                Spacer(modifier = Modifier.height(spacing.small))
                com.attendance.attendanceapp.ui.screens.common.AttendifyFeedbackBanner(
                    message = feedback,
                    isError = !confirmed
                )
            }
            Spacer(modifier = Modifier.height(spacing.large))
            if (confirmed) {
                com.attendance.attendanceapp.ui.screens.common.AttendifyButton(
                    text = "Done",
                    onClick = onClose
                )
            } else {
                if (uiState.isRetryable()) {
                    TextButton(onClick = viewModel::retryAttendance) { Text("Retry confirmation") }
                }
                if (feedback != null) {
                    TextButton(onClick = {
                        viewModel.resetState()
                        viewModel.startScanning()
                    }) { Text("Scan again") }
                }
                OutlinedButton(
                    enabled = !submitting,
                    onClick = { showManualEntry = true },
                    modifier = Modifier.fillMaxWidth().height(spacing.buttonHeight),
                    shape = MaterialTheme.shapes.medium
                ) {
                    Text("Enter code manually", color = colors.onSurface)
                }
            }
        }

        if (showManualEntry) {
            AlertDialog(
                onDismissRequest = { showManualEntry = false },
                title = { Text("Manual Entry") },
                text = { OutlinedTextField(value = manualCode, onValueChange = { manualCode = it.take(180) }, label = { Text("Full Attendify code") }, singleLine = true) },
                confirmButton = { Button(enabled = !submitting && manualCode.isNotBlank(), onClick = {
                    viewModel.resetState()
                    viewModel.markAttendance(manualCode, AttendanceMethod.MANUAL)
                    manualCode = ""
                    showManualEntry = false
                }) { Text("Submit") } },
                dismissButton = { TextButton(onClick = { showManualEntry = false }) { Text("Cancel") } }
            )
        }
    }
}

@Suppress("DEPRECATION")
private fun vibrate(context: android.content.Context, duration: Long) {
    try {
        val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vibratorManager = context.getSystemService(android.content.Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
            vibratorManager?.defaultVibrator
        } else {
            context.getSystemService(android.content.Context.VIBRATOR_SERVICE) as? Vibrator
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
    onBarcodeScanned: (String) -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val cameraProviderFuture = remember { ProcessCameraProvider.getInstance(context) }
    var camera by remember { mutableStateOf<androidx.camera.core.Camera?>(null) }
    val scanningNow by rememberUpdatedState(scanning)
    val latestCallback by rememberUpdatedState(onBarcodeScanned)
    
    LaunchedEffect(isTorchOn) {
        camera?.cameraControl?.enableTorch(isTorchOn)
    }
    
    AndroidView(
        factory = { ctx ->
            val previewView = PreviewView(ctx)
            val executor = ContextCompat.getMainExecutor(ctx)
            cameraProviderFuture.addListener({
                val cameraProvider = cameraProviderFuture.get()
                val preview = Preview.Builder().build().apply { setSurfaceProvider(previewView.surfaceProvider) }
                val scanner = BarcodeScanning.getClient(BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE).build())
                val analysis = ImageAnalysis.Builder().setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
                
                analysis.setAnalyzer(executor) { imageProxy ->
                    val mediaImage = imageProxy.image
                    if (mediaImage != null && scanningNow) {
                        val image = InputImage.fromMediaImage(mediaImage, imageProxy.imageInfo.rotationDegrees)
                        scanner.process(image)
                            .addOnSuccessListener { barcodes ->
                                if (scanningNow) barcodes.firstOrNull()?.rawValue?.let(latestCallback)
                            }
                            .addOnCompleteListener { imageProxy.close() }
                    } else {
                        imageProxy.close()
                    }
                }
                
                try {
                    cameraProvider.unbindAll()
                    camera = cameraProvider.bindToLifecycle(lifecycleOwner, CameraSelector.DEFAULT_BACK_CAMERA, preview, analysis)
                } catch (e: Exception) {}
            }, executor)
            previewView
        },
        modifier = modifier
    )
}
