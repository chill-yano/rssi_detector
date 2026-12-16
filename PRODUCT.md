# Product Context: RSSI Check

<!-- impeccable:product-schema 1 -->

## Platform

web

## Summary
A mobile-first web scanner that helps farmers, students, and everyday growers check sugarcane leaves for **RSSI (*Red-Striped Soft Scale Insect*)** risk using plain, beginner-friendly language and immediate same-screen results.

## Users
Both a Computer Vision master's course project (shown to professors and classmates) and a tool for real sugarcane farmers and field workers checking their own crops. Work must hold up to both: credible for academic review, usable by a grower with no technical background.

## How It Works
1. **Snap or Choose a Leaf Photo:** Designed for one-handed phone use (`100dvh` mobile screen).
2. **Immediate Same-Screen Pop-Up Result:** Grades scale insects, leaf yellowing and black sooty mold into four clear levels (**Healthy**, **Early Signs of RSSI**, **Likely RSSI Infection**, **High RSSI Risk**) right below the photo without scrolling, while rejecting human hands/fingers holding the leaf.
3. **How to Prevent & Stop Spread:** Expands on tap or swipe to show practical steps anyone can follow to stop RSSI from spreading across rows.

## Positioning
Detection runs on the phone itself (YOLOv8n exported to ONNX, run in the browser), so a photo never has to leave the device and a scan works without a server. (Inferred from the code: `src/detector.js`, `assets/models/rssi_yolov8n.onnx`.)

## Operating Context
- Used outdoors in sugarcane fields, often in direct bright sun: the screen must stay readable in glare.
- Fields have weak or no internet: once loaded, the app must keep working offline (service worker `sw.js`, cached model).
- Many users have older, cheaper phones: model load, scan time, and page weight must stay small.

## Capabilities and Constraints
- Static site, deployed on Vercel (`vercel.json`); no backend required.
- English only. Plain, everyday wording; no unexplained technical terms in the interface.

## Evidence on Hand
- Trained model: `assets/models/rssi_yolov8n.onnx` (classes `sooty_mold`, `yellowing`, `rssi_scale`).
- Training pipeline: `colab/train_rssi_yolov8n.py` (2,500 images; test results in `assets/models/eval.json`).
- Interface screenshots from an earlier review: `.impeccable/review/`.
- No farmer testimonials, field trial results, or accuracy benchmarks exist yet; do not invent them.

## Product Principles
1. A farmer understands the result in one look, without scrolling or jargon.
2. Never call a leaf infected (or healthy) without real evidence in the photo; say when the photo can't be judged.
3. Works in the field: bright sun, no signal, cheap phone.
4. Every result ends with something the grower can do next.
