# RSSI Leaf Scanner (Mobile-First Web App)

A lightweight, zero-dependency mobile-first web application for scanning sugarcane leaf blades to detect and stage **RSSI** (*Red Stripe / Ring Spot Infection*) using a YOLOv8n-compatible computer vision pipeline.

## Quick Launch

```bash
npm start
```

Then open **http://localhost:8080** in any mobile or desktop browser (or run `python -m http.server 8080`).

## Tests

```bash
npm test
```

## YOLOv8n Web Weights

- `src/detector.js` includes both YOLOv8 tensor extraction (`[1, N, 6]` and `[1, 4+C, 8400]`) + Non-Maximum Suppression and a zero-dependency spatial chromatic + connected-component fallback detector so the scanner works immediately offline.
- When you have trained YOLOv8n weights (`best.pt`), export to ONNX (`yolo export model=best.pt format=onnx imgsz=640 simplify=True`), place `assets/models/rssi_yolov8n.onnx`, and feed its output tensor into `extractYoloCandidates` in `src/detector.js`.
