# RSSI Foliar Scanner — Sugarcane Leaf Sickness & Infection Staging

Sleek, mobile-first **Liquid Glass** web application that detects **sugarcane leaf sickness** (**Chlorotic Yellowing** and **Black Sooty Mold**) on-device via **YOLOv8n ONNX** and translates visible foliar pathology into **4 clinical RSSI (*Red-Striped Soft Scale Insect*) Infection Stages**:

| Stage | RSSI Severity Verdict | Foliar Sickness Signature |
| :--- | :--- | :--- |
| **Stage 0** | **Healthy Leaf · No RSSI** | Clear green lamina; zero foliar sickness zones |
| **Stage 1** | **Early RSSI Infection** | Chlorotic leaf yellowing without sooty mold (early sap-feeding stress) |
| **Stage 2** | **Moderate RSSI Infection** | Active black sooty mold colonizing honeydew exudates |
| **Stage 3** | **Severe RSSI Infection** | Compound Sooty Mold + Yellowing (or `>=22%` coalescing mold crust) |

---

## YOLOv8n Fine-Tuning & Calibration

1. **On-Device Calibration (`src/detector.js`):**
   - **Foliar Chroma Verification & Tight Chlorosis Snap:** Suppresses non-foliar background false positives, boosts recall on leaf-backed `sooty_mold` lesions, and tightens Phase-1 whole-frame `yellowing` boxes around actual chlorotic lamina.
   - **Class-Aware Weighted Box Fusion (`WBF`) + `Deep Scan (2× Flip TTA)`:** Blends overlapping anchor proposals smoothly and offers a 1-tap mirrored 2-pass Test-Time Augmentation mode in WebAssembly SIMD.
2. **Colab Phase-2 GPU Fine-Tuning (`colab/finetune_rssi_yolov8n.ipynb`):**
   - Upload [`colab/finetune_rssi_yolov8n.ipynb`](colab/finetune_rssi_yolov8n.ipynb) to Google Colab (`Runtime → Run all`) to fine-tune your Drive `best.pt` with tight HSV/ExG chlorotic leaf labels, 300 feathered `sooty_mold + yellowing` co-occurrence pairs, `AdamW` cosine annealing (`erasing=0.0`, `box=8.5`, `cls=0.75`, `degrees=15`, `flipud=0.5`), validation F1 threshold calibration, and automatic `rssi_yolov8n.onnx` export.

---

## Running Locally

```bash
# With Node.js:
npm start
npm test

# Or with Python 3:
python3 -m http.server 8080 --bind 0.0.0.0
```

Open `http://localhost:8080` on desktop or `http://<LAN-IP>:8080` on your mobile browser.
