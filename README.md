# Sugarcane RSSI Leaf Scanner (YOLOv8n Mobile & Edge CV App)

A cross-platform computer vision application built with Flutter and TensorFlow Lite (`tflite_flutter`) for farmers, agronomists, and researchers to photograph sugarcane leaves and detect **RSSI** (*Red Stripe / Ring Spot Infection*) on-device using a **YOLOv8n** neural network.

---

## 🌾 Key Features

- **Dual On-Device Vision Engines**:
  - **Live YOLOv8n TFLite Engine**: Runs hardware-accelerated `640×640` letterboxed tensor inference locally (`assets/models/rssi_yolov8n.tflite`) with automatic support for both `nms=True` (`[1, N, 6]`) and raw (`[1, 4+C, 8400]`) Ultralytics exports.
  - **Spatial CV Simulation Engine**: Connected-component chromatic foliar lesion localizer with Non-Maximum Suppression—accurately detects actual red stripes and necrotic ring spots on synthetic presets and test photos before `.tflite` weights are deployed.
- **Instant Candidate Caching (60fps Live Calibration)**:
  - Caches low-threshold candidate proposals per scan so adjusting **Confidence** (`5%–95%`) and **NMS IoU** (`10%–90%`) sliders updates bounding boxes and severity staging instantaneously without re-decoding JPEG bytes.
- **Precision Agronomic Assessment**:
  - **Exact 2D Union Area**: Sweep-line geometric union prevents overlapping bounding boxes from inflating foliar impact percentage.
  - **Composite Risk Index (`0–100`) & Morphotype Split**: Distinguishes elongated vascular **Red Stripes** from ovoid **Ring Spots**.
  - **4-Stage Severity Protocol**: Categorizes leaves into **Healthy**, **Mild RSSI**, **Moderate RSSI**, and **Severe RSSI** with categorized *Immediate Control*, *Field Sanitation*, and *Crop Management* actions.
- **Interactive Computer Vision Viewport**:
  - Pinch-to-zoom (`0.8×–6.0×`), double-tap zoom, tap-to-select bounding boxes directly on the leaf, **Lesion Spotlight Mask** (isolating lesions against background venation), horizontal lesion selector chips, and an inline live sensitivity drawer.
- **Field Scouting Telemetry & Multi-Format Export**:
  - Attach custom **Field / Block / Cultivar notes** per scan.
  - Session scouting log with incidence rate %, severity distribution bar, severity filters, and one-tap **Clinical Report**, **JSON Telemetry**, and **Session CSV** clipboard export.
  - Built-in **Light / Dark / System** theme toggle for bright field sunlight or indoor lab analysis.

---

## 🔬 YOLOv8n Training & Model Export

### 1. Train YOLOv8n on Sugarcane Leaf Dataset
```bash
pip install ultralytics

yolo detect train \
  data=sugarcane_rssi.yaml \
  model=yolov8n.pt \
  epochs=100 \
  imgsz=640 \
  batch=16
```

### 2. Export to TensorFlow Lite
```bash
# Recommended: Export with built-in NMS
yolo export model=runs/detect/train/weights/best.pt format=tflite imgsz=640 nms=True
```
*(Exports without `nms=True` are also supported automatically via on-device class-aware NMS).*

### 3. Deploy to Mobile Assets
Copy your exported files into:
- `assets/models/rssi_yolov8n.tflite`
- `assets/models/labels.txt` (one class per line, e.g. `rssi`)

---

## 📁 Project Architecture

```text
lib/
├── main.dart                          # Application entry point
└── src/
    ├── rssi_app.dart                  # Root MaterialApp & ThemeControllerScope
    ├── theme/
    │   └── app_theme.dart             # Botanical emerald & obsidian Material 3 design tokens
    ├── models/
    │   ├── rssi_assessment.dart       # Sweep-line union area, risk index, morphotypes & exporters
    │   └── scan_record.dart           # Scouting history records, SessionSummary & CSV exporter
    ├── scan/
    │   └── scan_page.dart             # Dashboard, 4-stage sample lab & interactive CV viewport
    ├── widgets/
    │   ├── detections_painter.dart    # HUD brackets, spotlight mask, edge-safe badges & hit-testing
    │   ├── diagnosis_sheet.dart       # Risk gauge, morphotype stats, plot notes & JSON/text export
    │   ├── history_dialog.dart        # Session analytics, severity filtering & CSV export
    │   ├── model_info_dialog.dart     # Engine switcher, calibration presets & CLI training guide
    │   └── sample_images.dart         # Cached 4-stage synthetic sugarcane leaf generator
    └── yolo/
        ├── backend/                   # Conditional FFI TFLite vs Web stub loader
        ├── yolo_detector.dart         # TFLite YOLOv8n pipeline, candidate cache & spatial CV engine
        └── yolo_types.dart            # Detection, LesionMorphotype & RssiDetector contracts
```

---

## 🚀 Getting Started

```bash
flutter pub get
flutter analyze
flutter test
flutter run
```
