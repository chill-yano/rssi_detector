# Sugarcane RSSI Leaf Scanner (YOLOv8n Mobile App)

A mobile computer vision app built with Flutter and TensorFlow Lite (`tflite_flutter`) that enables farmers, agronomists, and researchers to photograph sugarcane leaves and detect **RSSI** (*Red Stripe / Ring Spot Infection*) in real time on-device using a **YOLOv8n** (Nano) neural network.

---

## 🌾 Overview & Features

- **On-Device Computer Vision**: Runs inference locally via TensorFlow Lite without requiring internet connectivity in remote farm fields.
- **Dual Inference Engine**:
  - **Live TFLite Mode**: Loads `assets/models/rssi_yolov8n.tflite` for real-time model predictions.
  - **Simulation / Demo Mode**: Provides realistic fallback predictions with sample diseased & healthy sugarcane leaves so the app can be tested immediately out of the box even before custom weights are copied over.
- **Disease Assessment & Staging**:
  - Automatically assesses lesion count, confidence, and estimated foliar surface area.
  - Categorizes severity: **Healthy** (0 lesions), **Mild RSSI** (1–3 lesions), **Moderate RSSI** (4–8 lesions), and **Severe RSSI** (>8 lesions).
  - Supplies specific agronomic management and chemical/sanitation recommendations for each severity stage.
- **Interactive Leaf Inspection**:
  - Pinch-to-zoom and pan via `InteractiveViewer` to inspect small vein lesions up close.
  - Professional corner-bracket bounding boxes and confidence badges with quick toggles.
- **Diagnostics Reporting & History**:
  - One-tap "Copy Diagnosis Report" for easy sharing via SMS, WhatsApp, or field records.
  - In-session scan history log to review previous scans.
- **Sensitivity Controls**:
  - Adjustable Confidence Threshold ($5\% - 95\%$) and NMS IoU Threshold ($10\% - 90\%$).

---

## 🔬 YOLOv8n Training & Model Export

### 1. Train YOLOv8n on Sugarcane Leaf Dataset
Using Ultralytics:
```bash
pip install ultralytics

# Train on sugarcane leaf dataset
yolo detect train \
  data=sugarcane_rssi.yaml \
  model=yolov8n.pt \
  epochs=100 \
  imgsz=640 \
  batch=16
```

### 2. Export to TensorFlow Lite
Export the trained `best.pt` weights to TFLite:
```bash
# Recommended: Export with built-in NMS
yolo export model=runs/detect/train/weights/best.pt format=tflite imgsz=640 nms=True
```
*(Note: If exported without `nms=True`, the app automatically performs Non-Maximum Suppression directly in Dart).*

### 3. Deploy to the Mobile App
Place the exported model and class labels into:
- `assets/models/rssi_yolov8n.tflite`
- `assets/models/labels.txt` (e.g. `rssi` on line 1)

---

## 📱 Getting Started

### Prerequisites
- [Flutter SDK](https://flutter.dev) (v3.11+ / Dart 3.11+)
- Android Studio / Xcode for device simulation or deployment

### Running the App
```bash
# 1. Fetch dependencies
flutter pub get

# 2. Run static analysis
flutter analyze

# 3. Run unit & widget tests
flutter test

# 4. Launch on connected device or emulator
flutter run
```

---

## 📁 Project Architecture

```
lib/
├── main.dart                          # App entry point
└── src/
    ├── rssi_app.dart                  # Material 3 themed application shell
    ├── models/
    │   ├── rssi_assessment.dart       # Severity categorization & agronomic guidance
    │   └── scan_record.dart           # Session history record model
    ├── scan/
    │   └── scan_page.dart             # Main camera/gallery scanner UI & controls
    ├── widgets/
    │   ├── detections_painter.dart    # CustomPainter rendering bounding boxes & tags
    │   ├── diagnosis_sheet.dart       # Bottom sheet with metrics & treatment advice
    │   ├── history_dialog.dart        # Session history inspection dialog
    │   ├── model_info_dialog.dart     # Model status, export guide & sensitivity sliders
    │   └── sample_images.dart         # Built-in synthetic sugarcane leaf generator
    └── yolo/
        ├── yolo_detector.dart         # TFLite YOLOv8n interpreter & Demo simulation
        └── yolo_types.dart            # Bounding box & detector interface contracts
```

---

## 🔒 Permissions Configured

- **Android** (`android/app/src/main/AndroidManifest.xml`):
  - `android.permission.CAMERA`
  - `android.permission.READ_MEDIA_IMAGES`
  - `android.permission.READ_EXTERNAL_STORAGE`
- **iOS** (`ios/Runner/Info.plist`):
  - `NSCameraUsageDescription`: *"Scan sugarcane leaves for RSSI disease."*
  - `NSPhotoLibraryUsageDescription`: *"Select a photo of a sugarcane leaf to scan for RSSI disease."*
