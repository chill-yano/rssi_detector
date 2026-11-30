"""
Companion Colab utilities for the Sugarcane Leaf Sickness -> RSSI Severity YOLOv8n pipeline.

- For full Phase-2 model fine-tuning (tight HSV/ExG chlorotic leaf boxes, feathered
  Sooty Mold + Yellowing co-occurrence synthesis, AdamW cosine schedule with `erasing=0.0`,
  and `rssi_sickness_v2` ONNX calibration metadata), open `colab/finetune_rssi_yolov8n.ipynb`
  in Google Colab and click Runtime -> Run all.
- Below are quick snippets for exporting weights or streaming live GPU predictions.
"""

# ==============================================================================
# SNIPPET A: Export Phase-2 (or Phase-1) `best.pt` -> `rssi_yolov8n.onnx`
# ==============================================================================
from google.colab import drive, files # type: ignore
from pathlib import Path
from ultralytics import YOLO
import shutil

drive.mount("/content/drive")
DRIVE_RUNS = Path("/content/drive/MyDrive/RSSI_Sugarcane_YOLOv8n_Dataset/runs")
PHASE2_PT = DRIVE_RUNS / "yolov8n_rssi_phase2/weights/best.pt"
PHASE1_PT = DRIVE_RUNS / "yolov8n_rssi_symptoms/weights/best.pt"

weights_path = PHASE2_PT if PHASE2_PT.exists() else PHASE1_PT
model = YOLO(str(weights_path))
onnx_file = model.export(format="onnx", imgsz=640, simplify=True, opset=12, dynamic=False, half=False)
target = "/content/rssi_yolov8n.onnx"
shutil.copy2(onnx_file, target)
files.download(target)


# ==============================================================================
# SNIPPET B (OPTIONAL): Live Colab Tesla T4 GPU Inference Tunnel
# ==============================================================================
"""
!pip install -q fastapi uvicorn python-multipart pillow
!wget -q https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -O /usr/local/bin/cloudflared
!chmod +x /usr/local/bin/cloudflared

import io, subprocess, threading, re
from pathlib import Path
from fastapi import FastAPI, File, UploadFile, Query
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image
import uvicorn
from ultralytics import YOLO

runs = Path("/content/drive/MyDrive/RSSI_Sugarcane_YOLOv8n_Dataset/runs")
pt = runs / "yolov8n_rssi_phase2/weights/best.pt"
best_model = YOLO(str(pt if pt.exists() else runs / "yolov8n_rssi_symptoms/weights/best.pt"))

app = FastAPI(title="RSSI Foliar Sickness YOLOv8n Tunnel")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
def health():
    return {"status": "ok", "model": "yolov8n_rssi_foliar_sickness", "names": best_model.names}

@app.post("/predict")
async def predict(file: UploadFile = File(...), conf: float = Query(0.04)):
    raw = await file.read()
    img = Image.open(io.BytesIO(raw)).convert("RGB")
    res = best_model.predict(img, imgsz=640, conf=conf, iou=0.85, verbose=False)[0]
    detections = []
    for box in res.boxes:
        x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].tolist()]
        cls_id = int(box.cls[0].item())
        score = float(box.conf[0].item())
        detections.append({
            "left": x1,
            "top": y1,
            "width": max(0.0, x2 - x1),
            "height": max(0.0, y2 - y1),
            "classIndex": cls_id,
            "label": res.names.get(cls_id, f"class_{cls_id}"),
            "score": score,
        })
    return {
        "imageWidth": img.width,
        "imageHeight": img.height,
        "names": res.names,
        "candidates": detections,
    }

threading.Thread(
    target=lambda: uvicorn.run(app, host="0.0.0.0", port=8000, log_level="warning"),
    daemon=True,
).start()

proc = subprocess.Popen(
    ["cloudflared", "tunnel", "--url", "http://localhost:8000"],
    stdout=subprocess.PIPE,
    stderr=subprocess.STDOUT,
    text=True,
)
for line in proc.stdout:
    m = re.search(r"https://[-a-z0-9]+\\.trycloudflare\\.com", line)
    if m:
        print("Paste this URL into the RSSI Leaf Scanner Model drawer:", m.group(0))
        break
"""
