# RSSI Check — Mobile Sugarcane Leaf Scanner

A mobile-first web scanner that checks sugarcane leaves for **leaf yellowing** and **black powdery mold (sooty mold)** to spot **RSSI (*Red-Striped Soft Scale Insect*)** infection early and show clear, beginner-friendly steps to prevent and stop spread.

## Key Features
- **Single-Screen Mobile Pop-Up Results:** After scanning or choosing a leaf photo, the photo resizes cleanly into the upper half of the phone screen while a **Result Pop-Up Sheet** opens immediately below on the same screen—no hidden results off-screen, and expandable on tap/swipe for full prevention steps.
- **Plain, Non-Expert Language:** Clear stages (**Healthy**, **Early Signs of RSSI**, **Likely RSSI Infection**, **High RSSI Risk**) paired with practical **"How to Prevent & Stop Spread"** checklists.
- **Hand-Safe YOLOv8n Leaf Refiner (`src/detector.js`):** Runs bundled YOLOv8n ONNX (`assets/models/rssi_yolov8n.onnx`) on-device in WebAssembly SIMD with YCrCb human-skin rejection and connected-component leaf snapping so fingers holding leaves are never boxed as leaf yellowing.
- **Expanded Multi-Dataset Training Pipeline (`colab/finetune_rssi_yolov8n.ipynb`):** Harvests 6 Roboflow Universe & Kaggle sugarcane repositories (`3,500–5,500+` field images) with perceptual `dHash` deduplication, skin-safe auto-annotation, non-RSSI hard negatives, and 400 co-occurrence pairs.

## Running Locally

```bash
# Node.js:
npm start
npm test

# Or Python 3:
python3 -m http.server 8080 --bind 0.0.0.0
```
