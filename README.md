# RSSI Check — Mobile Sugarcane Leaf Scanner

A mobile-first web scanner that checks sugarcane leaves for **leaf yellowing** and **black powdery mold (sooty mold)** to spot **RSSI (*Red-Striped Soft Scale Insect*)** infection early and show clear, beginner-friendly steps to prevent and stop spread.

## Key Features
- **Single-Screen Mobile Pop-Up Results:** After scanning or choosing a leaf photo, the photo resizes cleanly into the upper half of the phone screen while a **Result Pop-Up Sheet** opens immediately below on the same screen—no hidden results off-screen, and expandable on tap/swipe for full prevention steps.
- **Plain, Non-Expert Language:** Clear stages (**Healthy**, **Early Signs of RSSI**, **Likely RSSI Infection**, **High RSSI Risk**) paired with practical **"How to Prevent & Stop Spread"** checklists.
- **Sugarcane-Leaf Presence Gate & Hand-Safe Refiner (`src/detector.js`):** Rejects non-leaf objects (laptops, keyboards, desks, dark rooms, hands/faces alone) in `<1ms` and prompts **"Please Scan a Sugarcane Leaf"**, while running YOLOv8n ONNX (`assets/models/rssi_yolov8n.onnx`) on real sugarcane leaves with YCrCb skin rejection and leaf-bracketed black-mold verification.
- **Exact 4,500-Image Stratified & OOD-Hardened Training Pipeline (`colab/finetune_rssi_yolov8n.ipynb`):** Builds a deduplicated **4,500-image dataset** (`4,000` training · `300` validation · `100` testing · `100` unseen non-leaf OOD audit) across 6 Roboflow & Kaggle sugarcane repositories plus `COCO128`, `Imagenette-320`, and synthetic dark RGB device/keycap hard negatives.

## Running Locally

```bash
# Node.js:
npm start
npm test

# Or Python 3:
python3 -m http.server 8080 --bind 0.0.0.0
```
