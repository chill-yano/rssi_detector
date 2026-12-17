# RSSI Check — Mobile Sugarcane Leaf Scanner

A mobile-first web scanner that checks sugarcane leaves for **scale insects and their wax sacs**, **leaf yellowing** and **black sooty mold** to spot **RSSI (*Red-Striped Soft Scale Insect*)** infection early and show clear, beginner-friendly steps to prevent and stop spread.

## Key Features
- **Single-Screen Mobile Pop-Up Results:** After scanning or choosing a leaf photo, the photo resizes cleanly into the upper half of the phone screen while a **Result Pop-Up Sheet** opens immediately below on the same screen—no hidden results off-screen, and expandable on tap/swipe for full prevention steps.
- **Plain, Non-Expert Language:** Clear stages (**Healthy**, **Early Signs of RSSI**, **Likely RSSI Infection**, **High RSSI Risk**) paired with practical **"How to Prevent & Stop Spread"** checklists.
- **Foreground-Leaf Filter (`src/detector.js`):** Runs YOLOv8n ONNX (`assets/models/rssi_yolov8n.onnx`) in the browser and keeps only detections on the main leaf in front (largest central plant region), so background leaves, soil, straw and hands are ignored. A confident RSSI sign overrides the color-based "is this a leaf?" check; non-leaf photos get **"Please Scan a Sugarcane Leaf"**.
- **Severity With Confidence (`src/assessment.js`):** Scale count, sooty-mold cover (as % of the leaf) and yellowing add up to a stage, shown with a High/Medium/Low confidence and plain reasons for it.
- **2,500-Image Training Pipeline (`colab/train_rssi_yolov8n.py`):** Human-labeled Roboflow boxes for `sooty_mold`, `yellowing` and `rssi_scale`, plus other-disease, healthy-leaf (Kaggle) and everyday-object (COCO128) negatives. Split 2,000 train / 350 fine-tune / 150 test, grouped by source photo so no near-copy crosses splits. Per-class confidence cutoffs are tuned on the fine-tune split and embedded in the ONNX file. Test results: `assets/models/eval.json`; end-to-end app check: `node test/eval_pipeline.mjs <model.onnx> <split dir>`.
  Run: `ROBOFLOW_API_KEY=... python colab/train_rssi_yolov8n.py --data ../datasets` (add `--batch 8 --workers 2` on an 8 GB Mac).
- **RSSI Field-Look Fine-Tune:** No public dataset shows Negros-style RSSI, so the shipped model adds 800 copy-paste images (`colab/make_synthetic_rssi.py`) and 19 hand-labeled web field photos (local only). Trade-off measured on the 150 test photos: catches real RSSI close-ups the base model missed, at the cost of more false alarms on other leaf diseases (see `assets/models/eval.json` and `assets/models/README.txt`).

## Running Locally

```bash
# Node.js:
npm start
npm test

# Or Python 3:
python3 -m http.server 8080 --bind 0.0.0.0
```
