"""
Companion Colab utilities for the OOD-Hardened Sugarcane RSSI YOLOv8n (`v4`) pipeline.

Open `colab/finetune_rssi_yolov8n.ipynb` in Google Colab (`Runtime -> Run all`) to
harvest 6 Roboflow & Kaggle sugarcane repositories + ~900 OOD everyday/electronics/device
hard negatives (~4,500-6,500+ images), train YOLOv8n v4, and download `rssi_yolov8n.onnx`.
"""

from pathlib import Path
import shutil
from google.colab import drive, files
from ultralytics import YOLO

drive.mount("/content/drive")
RUNS = Path("/content/drive/MyDrive/RSSI_Sugarcane_YOLOv8n_Dataset/runs")

for candidate in [
    RUNS / "yolov8n_rssi_v4_4500_ood/weights/best.pt",
    RUNS / "yolov8n_rssi_v4_ood_hardened/weights/best.pt",
    RUNS / "yolov8n_rssi_v3_expanded/weights/best.pt",
    RUNS / "yolov8n_rssi_phase2/weights/best.pt",
    RUNS / "yolov8n_rssi_symptoms/weights/best.pt",
]:
    if candidate.exists():
        onnx_file = YOLO(str(candidate)).export(
            format="onnx", imgsz=640, simplify=True, opset=12, dynamic=False, half=False
        )
        target = "/content/rssi_yolov8n.onnx"
        shutil.copy2(onnx_file, target)
        files.download(target)
        break
