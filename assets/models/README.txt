Place your exported YOLOv8n TFLite model here:

- assets/models/rssi_yolov8n.tflite
- assets/models/labels.txt (one class label per line; e.g. "rssi")

Recommended export (Ultralytics):
- yolo export model=best.pt format=tflite imgsz=640 nms=True

If you export WITHOUT NMS, the app will attempt to run NMS on-device.
