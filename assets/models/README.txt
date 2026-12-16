 Sugarcane RSSI YOLOv8n Web Model Assets
=======================================

Trained Notebook:
  https://colab.research.google.com/drive/1M8oVUFWkft07H0oXB-9BF75qc8iIiCNw

Classes (nc = 2, imgsz = 640, 4,500-image stratified v4 fine-tune: 4,000 train / 300 val / 100 test + 100 OOD):
  0: sooty_mold
  1: yellowing

Option A — Drop-In Static Bundle (Auto-loaded on startup):
  1. Run the export snippet in `colab/connect_rssi_yolov8n.py` inside your Colab notebook.
  2. Rename the downloaded `best.onnx` to `assets/models/rssi_yolov8n.onnx` (or load `best.onnx` directly via the "Model" drawer in the web app, which caches it in IndexedDB).

Option B — Live Colab GPU Tunnel:
  Run Section 2 of `colab/connect_rssi_yolov8n.py` in Google Colab and paste the printed tunnel URL into the "Model" drawer in the web app.
