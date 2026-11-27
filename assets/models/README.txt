Place exported YOLOv8n web model weights and labels here when ready:

- assets/models/rssi_yolov8n.onnx
- assets/models/labels.txt (one class label per line, e.g. "rssi")

Recommended Ultralytics export for browser inference:
  yolo export model=best.pt format=onnx imgsz=640 simplify=True

Until .onnx weights are wired in, src/detector.js runs a spatial chromatic + connected-component CV fallback using the same YOLOv8 candidate & NMS contract.
