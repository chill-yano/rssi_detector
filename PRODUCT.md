# Product Context: RSSI Foliar Scanner

## Summary
A sleek, mobile-first Liquid Glass web application that assesses **sugarcane leaf sickness**—specifically **Chlorotic Leaf Yellowing** (`1: yellowing`) and **Black Sooty Mold** (`0: sooty_mold`)—and grades the leaf into **4 clinical RSSI (*Red-Striped Soft Scale Insect*) Infection Severity Stages**.

## Why Leaf Sickness → RSSI Infection Severity
Because direct macro image datasets of hidden soft scale colonies on sugarcane undersides are scarce, this application leverages robust foliar pathology datasets (chlorotic yellowing + honeydew-induced sooty mold + healthy foliage) to stage RSSI infection severity reliably in the field:
- **Stage 0 · Healthy Leaf (`No RSSI`)**: Clear green lamina; zero foliar sickness zones detected.
- **Stage 1 · Early RSSI Infection (`Foliar Yellowing`)**: Chlorotic yellowing on the leaf blade without black mold—early sap-feeding stress; prompts inspecting the abaxial midrib for pioneer nymphs.
- **Stage 2 · Moderate RSSI Infection (`Active Sooty Mold`)**: Black sooty mold growing on honeydew exudates—confirms established, actively feeding RSSI colonies.
- **Stage 3 · Severe RSSI Infection (`Compound Sooty Mold + Yellowing` or `Heavy Encrustation`)**: Co-occurring foliar yellowing and black sooty mold (or `>=22%` mold encrustation)—advanced infestation impairing photosynthesis and cane sucrose.

## Core Mechanism
1. **Scanner-First Mobile Capture:** Launch the live `3:4` mobile reticle viewfinder (with continuous autofocus, torch, and lens flip on HTTPS/`localhost`, or instant native rear camera sheet over LAN HTTP) or upload/drop a field photo with automatic EXIF orientation handling.
2. **Fine-Tuned YOLOv8n + WBF + Deep Scan TTA:** Runs bundled YOLOv8n ONNX (`assets/models/rssi_yolov8n.onnx`) in `onnxruntime-web` WASM SIMD with foliar-chroma candidate calibration, tight chlorosis box refinement, class-aware Weighted Box Fusion (`WBF`), and optional **2× Horizontal-Flip Test-Time Augmentation (`Deep Scan`)**—backed up by `colab/finetune_rssi_yolov8n.ipynb` for Phase-2 GPU fine-tuning.
3. **4-Stage Severity Grading & Export:** Displays the RSSI Infection Stage banner, 4-step progression bar, staging rationale, exact 2D union sick-lamina coverage, agronomic response protocol, and `.txt`, `.json`, and `.csv` session exports.
