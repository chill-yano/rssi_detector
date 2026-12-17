Sugarcane RSSI YOLOv8n Web Model Assets
=======================================

Built by: colab/train_rssi_yolov8n.py
  ROBOFLOW_API_KEY=... python colab/train_rssi_yolov8n.py --data ../datasets
  (8 GB Mac: add --batch 8 --workers 2; Colab GPU: defaults are fine)

Current model (v7): the 2,500-image model fine-tuned with two extra train-only sets that show RSSI the way
it looks in Negros fields (close-up colonies, mold streaks, yellowing on a green blade):
  - 800 copy-paste images from colab/make_synthetic_rssi.py (hand-checked iNaturalist Pulvinaria cutouts,
    CC licensed, pasted with procedural sooty mold onto train-split leaves)
  - 19 web RSSI photos (news/SRA field photos, copyrighted, kept local, watermarks blurred), hand-labeled, x8
  Fine-tune: --reuse-split --init <v6 last.pt> --extra-train ../datasets/synth_rssi ../datasets/web_rssi_train
             --lr0 0.0005 --use-last --epochs 15

Classes (nc = 3, imgsz = 640, 2,500 images: 2,000 train / 350 fine-tune / 150 test):
  0: sooty_mold
  1: yellowing
  2: rssi_scale

Files:
  rssi_yolov8n.onnx  model; per-class confidence cutoffs in metadata key "rssi_calibration"
  labels.txt         class names, in order
  eval.json          test-split results written by the training script

To try another model, load its .onnx from the "Model" drawer in the web app (cached in IndexedDB).
