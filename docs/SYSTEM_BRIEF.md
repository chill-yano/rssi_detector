# RSSI Check: system brief for an AI assistant

You are helping the author of **RSSI Check**, a Computer Vision master's course project, write about and reason about the system. Everything below is factual and taken from the code and the saved training runs. Treat the numbers as final for the preliminary results. **Do not invent metrics, dataset counts or citations that are not here; say "not recorded" instead.**

---

## 1. What the system is

RSSI Check is a mobile-first web app (an installable PWA, a website that can be added to the phone's home screen) that checks a photo of a sugarcane leaf for signs of **RSSI, the Red-Striped Soft Scale Insect**, a sugarcane pest in Negros, Philippines.

The user takes or uploads a leaf photo. The app then:
1. checks that the photo really shows a sugarcane leaf,
2. runs an object detector on the phone, in the browser,
3. keeps only detections on the leaf in front,
4. turns the detections into one of four plain-language stages with a confidence level and reasons,
5. shows prevention steps for that stage.

**Users:** sugarcane farmers and field workers with no technical background, plus professors and classmates reviewing the course project.

**Key design choice:** detection runs entirely on the device (YOLOv8n exported to ONNX, run with onnxruntime-web on WebAssembly). The photo never leaves the phone, and after the first visit the app works offline.

## 2. The three signs it detects

| Class id | Label | What it is | Role in RSSI |
|---|---|---|---|
| 0 | `sooty_mold` | Black sooty mold | Grows on the sticky honeydew the insects excrete: an active-infestation sign |
| 1 | `yellowing` | Leaf yellowing (chlorosis) | Early sign from sap feeding, but also has other causes (drought, low nitrogen) |
| 2 | `rssi_scale` | Scale insects / wax sacs | Direct sign of the pest |

The disease chain the stage logic follows: **insects feed → the leaf yellows → honeydew grows black mold.**

## 3. Pipeline, step by step

1. **Image decode:** the photo is rotated to match how the camera held it (EXIF orientation) and scaled to at most 1024 px.
2. **Leaf check:** a colour-based check on a 72 × 72 grid of cells rejects:
   - non-leaf photos (screens, skin, objects),
   - photos that are too dark,
   - dry stalks or straw,
   - wide shots of the whole plant ("move closer").
   A rejected photo can still pass if the model finds a confident sign.
3. **Letterbox:** the image is fitted inside 640 × 640, centred, with grey (#727272) padding, and normalised to 0–1. The training pipeline does the same.
4. **Inference:** YOLOv8n ONNX through onnxruntime-web (WASM). The optional "Careful Check" mode also runs a horizontally flipped copy and merges the two results (test-time augmentation, TTA).
5. **Candidate decoding:** all boxes above a floor of 0.04 are kept, up to 400.
6. **Foreground-leaf filter:** a colour mask on a 64 × 64 grid finds the leaf in front. A box is kept only if at least 35% of it lies on that leaf. If the mask covers less than 25% of the photo (for example, a leaf blackened by mold), the mask is considered unreliable and every box is kept.
7. **Per-class cutoffs:** each class has its own confidence cutoff, tuned on the validation split and stored inside the ONNX file's metadata:
   - sooty mold 0.213
   - yellowing 0.144
   - scale insect 0.092

   A "sensitivity" slider shifts all three cutoffs together (the default setting means no shift).
8. **Box fusion:** overlapping boxes are merged with weighted box fusion (WBF) at an IoU (box overlap) of 0.45, keeping at most 30 detections.
9. **Assessment:** the detections are turned into a stage and a confidence (section 4).

## 4. How the stage and the confidence are computed

**Points per sign:**

| Sign | 0 points | 1 point | 2 points | 3 points |
|---|---|---|---|---|
| Scale insects | none found | 1–5 spots | 6 or more spots | — |
| Black sooty mold | none found | — | found, under 25% of the leaf | found, 25% or more of the leaf |
| Yellowing | none found | found | — | — |

Mold area is measured against the area of the leaf in front, not the whole photo, and overlapping boxes are counted once.

**Total points → stage:**

| Total points | Stage | Shown as |
|---|---|---|
| 0 (nothing found) | 0 | "No RSSI Signs Found" (the app deliberately does not say "healthy") |
| 1 | 1 | "Early Signs of RSSI" |
| 2 | 2 | "Likely RSSI Infection" |
| 3 or more | 3 | "High RSSI risk" |
| (failed the leaf check) | — | "Please Scan a Sugarcane Leaf" (or a too-dark, stalk or move-closer message) |

**Confidence:**
- The starting value is the mean of the strongest match for each sign found.
- It is multiplied by 0.85 when the result sits near a stage line: scale count within 1 of 6, or mold area within 4 points of 25%.
- It is multiplied by 0.8 when yellowing is the only sign, because yellowing has other causes.
- The value is clamped to 0.05–0.99. Labels: **High** at 0.75 or more, **Medium** at 0.50 or more, **Low** otherwise.
- **No detections:** confidence = 1 − 0.8 × (the strongest rejected candidate's score ÷ its cutoff). A near-miss lowers confidence and suggests taking a closer photo.
- Every result lists its reasons in plain language.

## 5. Model and training (shipped model: v7)

| Item | Value |
|---|---|
| Architecture | YOLOv8n (Ultralytics), 3 classes, 640 × 640 input |
| Runtime | ONNX (about 12 MB), onnxruntime-web 1.20.1, WASM |
| Training path | COCO-pretrained YOLOv8n → v5: 60 epochs on the core dataset → v6: fine-tuned with extra images (run stopped early) → **v7: 15 epochs from v6, with the extra images** |
| v7 settings | AdamW optimizer, learning rate 0.0005, batch size 8, image size 640, trained on a MacBook (8 GB) |
| Best validation epoch | 12 of 15 |

### Core dataset: 2,500 images (2,000 train / 350 val / 150 test)

| Group | Images | Source | License |
|---|---|---|---|
| Sooty mold | 546 | Roboflow `sugarcane-s-m/sugarcane-sooty-mold` v2 and `sugarcane-sooty-mold/sugarcane_sootymold` v3 | CC BY 4.0 |
| Scale insects | 438 | Roboflow `sugarcane-scale/sugarcane_scale` v2 | CC BY 4.0 |
| Yellowing | 213 | Roboflow `sugarcaneproject/sugar-cane-disease-model` v2 | CC BY 4.0 |
| Other diseases (no RSSI, negatives) | 702 | Roboflow `sugarcaneproject/sugar-cane-disease-model` v2 | CC BY 4.0 |
| Healthy leaves (negatives) | 473 | Kaggle `nirmalsankalana/sugarcane-leaf-disease-dataset` | see the Kaggle page |
| Everyday objects (non-leaf negatives) | 128 | Ultralytics COCO128 | COCO annotations CC BY 4.0; images under the Flickr terms of use |

- **Splitting:** photos of the same leaf that appear in two source projects are kept in the same split, so no test leaf was seen in training.
- **Extra training-only images:** 800 synthetic RSSI composites and 152 web-sourced RSSI photos were added to the **training split only** (2,952 training images in total). These counts were recovered from the folders afterwards: neither folder changed after v7 training started (2026-12-17 01:10). The `sc_extra` and `mold_closeups` folders now listed in `data_train_extra.yaml` were created after v7 finished and were used only by v8 and v9.
- **Not used for v7:** three more Roboflow sugarcane sets (`fyp-fksbh`, `new-workspace-j6c7e`, `visibility`) were only used in later experiments (v8, v9). Those models failed their checks and were not shipped.

## 6. Results (preliminary, v7)

### 6.1 Object detection on the test set (150 images)

Recorded after training (Ultralytics, PyTorch weights). A re-run on 2026-12-17 (Ultralytics 8.4.220) gave mAP@0.5 0.511 and mAP@0.5:0.95 0.333 overall, precision 0.438, recall 0.528, F1 0.479; per class (P / R / F1 / mAP@0.5): sooty mold 0.510 / 0.560 / 0.533 / 0.551, yellowing 0.642 / 0.923 / 0.757 / 0.919, scale insect 0.162 / 0.100 / 0.124 / 0.064. The paper uses the re-run.

| Class | mAP@0.5 |
|---|---|
| Sooty mold | 0.567 |
| Yellowing | 0.906 |
| RSSI scale insect | 0.068 |
| **All classes** | **0.514** (mAP@0.5:0.95 = 0.330) |

On the validation set (350 images) at the best epoch: precision 0.540, recall 0.482, mAP@0.5 0.505, mAP@0.5:0.95 0.291.

### 6.2 Image-level result: "does this photo show RSSI signs?" (test set, 150 images)

| Metric | Model alone | Full app pipeline* |
|---|---|---|
| Accuracy | 88.0% | 86.0% |
| Recall | 86.1% | 86.1% |
| Precision | 88.6% | 84.9% |
| False alarms on clean leaves and objects | 10.3% | 14.1% |
| TP / FP / TN / FN | 62 / 8 / 70 / 10 | 62 / 11 / 67 / 10 (derived†) |

\*Both columns use the same per-class cutoffs. "Model alone" is the PyTorch weights plus those cutoffs (training script). The full app pipeline is the browser code run on the ONNX export (`test/eval_pipeline.mjs`): it adds the leaf check, the foreground filter and box fusion. It is what a user experiences.

†Not logged directly; derived from the reported metrics. The test set has 72 positive and 78 negative photos (from the model-alone counts). Recall 0.861 gives TP 62 and FN 10; accuracy 0.860 gives 129 correct, so TN 67 and FP 11. These reproduce precision 0.849, F1 0.855 and the 14.1% false-alarm rate.

**Signs found per image, full app pipeline:**

| Sign | Found | Test images with that sign |
|---|---|---|
| Sooty mold | 97.0% | 33 |
| Yellowing | 92.3% | 13 |
| Scale insects | 69.2% | 26 |

**Leaf check:** it wrongly rejected 11 of 142 sugarcane photos, and correctly rejected 4 of 8 photos of everyday objects.

### 6.3 How to interpret these numbers
- **Scale insects:** the box score is very low (mAP 0.068) because the insects are tiny and box overlap with them is hard to get right. The app still finds scale insects in 69% of test photos that have them, and that photo-level result is what matters for a farmer.
- **Yellowing:** this is the easiest class, but yellowing alone is weak evidence of RSSI, so the confidence is reduced when it is the only sign.
- **Model alone vs. full app:** the full app has 3 more false alarms (11 vs 8) and the same recall. The leaf check can only turn a photo negative, so it cannot cause false alarms; the extra ones come from the other differences (ONNX preprocessing, foreground filter, box fusion). Per-photo results for the pipeline were not logged, so the exact cause is not known.
- **Test set size:** the test set is small (13 yellowing images), so all figures are preliminary.

## 7. Known limitations
- Close-up photos of black mold on the author's own leaves are not reliably detected (mold scores 0.01–0.13). The public mold data shows mostly distant canopy shots. The planned fix is to collect 50–100 close-up mold photos.
- Scale insects often sit on the underside of the leaf, so the app tells users to check it.
- The colour-based leaf check can reject real leaves in unusual light, and passes about half of the non-leaf object photos.
- No field validation with farmers yet; all figures come from public datasets.

## 8. App features (for describing the system)
- Camera capture or photo upload; the photo is shown with coloured boxes and a marker shape per sign:
  - sooty mold: red circle
  - yellowing: amber diamond
  - scale insects: violet square
- A result sheet showing:
  - the stage pill
  - the verdict
  - a confidence level and percentage, with its reasons
  - spot counts and the affected leaf area
  - prevention steps for that stage
- Settings: sensitivity presets (More Sensitive / Balanced / Strict), a slider for merging overlapping spots, the Careful Check (TTA) toggle, loading a custom `.onnx` model, and an optional Google Colab GPU endpoint.
- Scan history for the session, with CSV export; per-scan TXT and JSON reports; field notes; sharing.
- Light and dark themes; offline cache through a service worker; the model is also stored in IndexedDB (the browser's built-in database).
- Hosting: static site on Vercel; source in a private GitHub repo.

## 9. Code map
| File | Purpose |
|---|---|
| `src/detector.js` | Leaf check, letterbox, ONNX inference, foreground filter, cutoffs, box fusion |
| `src/assessment.js` | Stages, confidence, reasons, prevention steps, reports |
| `src/app.js` | User interface and scan flow |
| `assets/models/rssi_yolov8n.onnx` | The shipped model, with cutoffs embedded |
| `assets/models/eval.json` | The model's test metrics |
| `colab/train_rssi_yolov8n.py` | Dataset build and training script |
| `test/eval_pipeline.mjs` | Full-pipeline evaluation (section 6.2, right-hand column) |
| `test/rssi.test.mjs` | Unit tests |
