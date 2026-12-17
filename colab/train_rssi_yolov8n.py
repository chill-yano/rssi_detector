"""
RSSI (red-striped soft scale insect) YOLOv8n pipeline: build a 2,500-image set, train, test, export.

Classes: 0 sooty_mold, 1 yellowing, 2 rssi_scale (insects, wax covers, ovisacs).
Split:   2,000 train / 350 fine-tune (val, used for early stopping + per-class thresholds) / 150 test.

Every label is human-drawn (Roboflow). Copies of one photo (Roboflow augmentations, the same photo
in two projects) stay together in one split, so the test set never contains a training leaf.
Unlabeled images: other sugarcane diseases (must NOT read as RSSI), healthy leaves, everyday objects.

Run (Mac or Colab):
    export ROBOFLOW_API_KEY=...        # never commit the key
    python colab/train_rssi_yolov8n.py --data ../datasets              # Colab GPU
    python colab/train_rssi_yolov8n.py --data ../datasets --batch 8 --workers 2 --epochs 60 --patience 15   # 8 GB Mac
Writes assets/models/rssi_yolov8n.onnx and assets/models/eval.json.
"""

import argparse
import json
import os
import random
import shutil
import tarfile
import urllib.request
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

import cv2
import numpy as np
import yaml

NAMES = ['sooty_mold', 'yellowing', 'rssi_scale']
SPLIT_SIZES = {'train': 2000, 'val': 350, 'test': 150}
TOTAL = sum(SPLIT_SIZES.values())
IMG_EXTS = {'.jpg', '.jpeg', '.png', '.webp', '.bmp'}

ROBOFLOW = [  # (workspace, project, version, folder)
    ('sugarcane-s-m', 'sugarcane-sooty-mold', 2, 'rf_sooty_1'),
    ('sugarcane-sooty-mold', 'sugarcane_sootymold', 3, 'rf_sooty_2'),
    ('sugarcane-scale', 'sugarcane_scale', 2, 'rf_scale'),
    ('sugarcaneproject', 'sugar-cane-disease-model', 2, 'rf_disease'),
]
YELLOW_CLASSES = {'Yellow Leaf Syndrome', 'Yellow Spot'}
# Diseases whose look overlaps RSSI yellowing (mottling, chlorotic stripes): neither positive nor negative.
AMBIGUOUS_CLASSES = {'Mosaic', 'Pokkah Boeng', 'Downey Mildew', 'Leaf Scald'}

# Every unique positive photo (438 scale, 546 sooty, 213 yellowing after merging copies); negatives fill the rest.
QUOTA = {'scale': 438, 'sooty': 546, 'yellow': 213, 'neg_disease': 702, 'neg_healthy': 473, 'neg_object': 128}
assert sum(QUOTA.values()) == TOTAL


def download(raw: Path):
    raw.mkdir(parents=True, exist_ok=True)
    missing = [r for r in ROBOFLOW if not (raw / r[3] / 'data.yaml').exists()]
    if missing:
        from roboflow import Roboflow
        rf = Roboflow(api_key=os.environ['ROBOFLOW_API_KEY'])
        for ws, proj, ver, folder in missing:
            rf.workspace(ws).project(proj).version(ver).download('yolov8', location=str(raw / folder), overwrite=True)
    if not (raw / 'kaggle_healthy').exists():
        import kagglehub
        src = Path(kagglehub.dataset_download('nirmalsankalana/sugarcane-leaf-disease-dataset'))
        healthy = next(p for p in src.rglob('*') if p.is_dir() and p.name.lower() == 'healthy')
        shutil.copytree(healthy, raw / 'kaggle_healthy')
    if not (raw / 'coco128').exists():
        z = raw / 'coco128.zip'
        urllib.request.urlretrieve('https://github.com/ultralytics/assets/releases/download/v0.0.0/coco128.zip', z)
        with zipfile.ZipFile(z) as f:
            f.extractall(raw)
        z.unlink()


def to_box(parts):
    """YOLO box or polygon line -> (cx, cy, w, h) normalized, clipped to the image."""
    v = np.clip(np.array(parts, dtype=float), 0.0, 1.0)
    if len(v) == 4:
        cx, cy, w, h = v
        x1, y1, x2, y2 = cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2
    else:
        xs, ys = v[0::2], v[1::2]
        x1, y1, x2, y2 = xs.min(), ys.min(), xs.max(), ys.max()
    x1, y1, x2, y2 = (float(np.clip(t, 0, 1)) for t in (x1, y1, x2, y2))
    return (x1 + x2) / 2, (y1 + y2) / 2, x2 - x1, y2 - y1


def roboflow_items(raw: Path, folder: str, family: str):
    """Yield (image, labels as [(cls_name, box)], group key). Group key = source photo before Roboflow's .rf. suffix."""
    root = raw / folder
    names = yaml.safe_load((root / 'data.yaml').read_text())['names']
    for img in sorted(root.glob('*/images/*')):
        if img.suffix.lower() not in IMG_EXTS:
            continue
        lbl = img.parent.parent / 'labels' / (img.stem + '.txt')
        labels = []
        for line in (lbl.read_text().splitlines() if lbl.exists() else []):
            p = line.split()
            if len(p) >= 5:
                labels.append((names[int(float(p[0]))], to_box(p[1:])))
        yield img, labels, f'{family}:{img.name.split(".rf.")[0]}'


def dhash(path: Path):
    """256-bit difference hash: survives resizing and re-saving, so renamed copies match."""
    g = cv2.imread(str(path), cv2.IMREAD_GRAYSCALE)
    if g is None:
        return None
    s = cv2.resize(g, (17, 16), interpolation=cv2.INTER_AREA)
    return (s[:, 1:] > s[:, :-1]).flatten()


NEAR_DUPLICATE_BITS = 12  # of 256; measured: renamed copies differ by 1-11, distinct photos by far more


def collect(raw: Path):
    """Return {pool: [group, ...]}; a group is the list of (image, yolo_lines) copies of one source photo."""
    groups = defaultdict(list)  # (pool, key) -> [(img, lines)]
    for folder, family in [('rf_scale', 'scale'), ('rf_sooty_1', 'sooty'), ('rf_sooty_2', 'sooty')]:
        cls = 2 if family == 'scale' else 0
        for img, labels, key in roboflow_items(raw, folder, family):
            lines = [f'{cls} {cx:.6f} {cy:.6f} {w:.6f} {h:.6f}' for _, (cx, cy, w, h) in labels if w > 0.004 and h > 0.004]
            if lines:  # unlabeled photos in these sets still show pests: unsafe as negatives
                groups[(family, key)].append((img, lines))
    for img, labels, key in roboflow_items(raw, 'rf_disease', 'disease'):
        names = {n for n, _ in labels}
        yellow = [f'1 {cx:.6f} {cy:.6f} {w:.6f} {h:.6f}' for n, (cx, cy, w, h) in labels if n in YELLOW_CLASSES and w > 0.004 and h > 0.004]
        if yellow:
            groups[('yellow', key)].append((img, yellow))
        elif names and not names & AMBIGUOUS_CLASSES:
            groups[('neg_disease', key)].append((img, []))
    for img in sorted((raw / 'kaggle_healthy').rglob('*')):
        if img.suffix.lower() in IMG_EXTS:
            groups[('neg_healthy', f'healthy:{img.stem}')].append((img, []))
    for img in sorted((raw / 'coco128').rglob('*')):
        if img.suffix.lower() in IMG_EXTS:
            groups[('neg_object', f'coco:{img.stem}')].append((img, []))

    # Same photo under two names (e.g. both sooty projects): merge by perceptual hash of the first copy.
    hashes, kept, pools = [], [], defaultdict(list)
    for (pool, key), copies in sorted(groups.items()):
        h = dhash(copies[0][0])
        if h is None:
            continue
        if hashes:
            dist = (np.array(hashes) != h).sum(1)
            j = int(dist.argmin())
            if dist[j] <= NEAR_DUPLICATE_BITS:  # keep the first copy, adding label classes it lacks
                img0, lines0 = kept[j][0]
                have = {l.split()[0] for l in lines0}
                kept[j][0] = (img0, lines0 + [l for l in copies[0][1] if l.split()[0] not in have])
                continue
        hashes.append(h)
        kept.append(copies)
        pools[pool].append(copies)
    return pools


def build(data: Path, seed=42):
    raw, out = data / 'raw', data / 'rssi_2500'
    pools = collect(raw)
    print('unique source photos per pool:', {k: len(v) for k, v in pools.items()})
    rng = random.Random(seed)
    if out.exists():
        shutil.rmtree(out)
    counts = defaultdict(Counter)
    for pool, n in QUOTA.items():
        groups = pools[pool][:]
        rng.shuffle(groups)
        groups = groups[:n]
        assert len(groups) == n, f'{pool}: need {n}, have {len(groups)}'
        n_test = round(n * SPLIT_SIZES['test'] / TOTAL)
        n_val = round(n * SPLIT_SIZES['val'] / TOTAL)
        for i, copies in enumerate(groups):
            split = 'test' if i < n_test else 'val' if i < n_test + n_val else 'train'
            img, lines = copies[0]  # one copy per source photo: Ultralytics augments on the fly
            stem = f'{pool}_{i:04d}'
            (out / split / 'images').mkdir(parents=True, exist_ok=True)
            (out / split / 'labels').mkdir(parents=True, exist_ok=True)
            shutil.copy2(img, out / split / 'images' / f'{stem}{img.suffix.lower()}')
            (out / split / 'labels' / f'{stem}.txt').write_text(''.join(l + '\n' for l in lines))
            counts[split][pool] += 1
    sizes = {s: sum(c.values()) for s, c in counts.items()}
    print('split sizes:', sizes, {s: dict(c) for s, c in counts.items()})
    # Rounding per pool can move a few images between splits; rebalance train<->val to the exact sizes.
    for src, dst in [('val', 'train'), ('train', 'val'), ('test', 'train'), ('train', 'test')]:
        while sizes[src] > SPLIT_SIZES[src] and sizes[dst] < SPLIT_SIZES[dst]:
            img = sorted((out / src / 'images').iterdir())[-1]
            lbl = out / src / 'labels' / f'{img.stem}.txt'
            shutil.move(img, out / dst / 'images' / img.name)
            shutil.move(lbl, out / dst / 'labels' / lbl.name)
            sizes[src] -= 1
            sizes[dst] += 1
    assert sizes == SPLIT_SIZES, sizes
    (out / 'data.yaml').write_text(yaml.safe_dump({
        'path': str(out.resolve()), 'train': 'train/images', 'val': 'val/images', 'test': 'test/images',
        'names': dict(enumerate(NAMES)),
    }, sort_keys=False))
    return out / 'data.yaml'


def image_level(model, split_dir: Path, conf_by_class):
    """Per-image 'RSSI sign present' check: any box over its class threshold."""
    tp = fp = tn = fn = 0
    for img in sorted((split_dir / 'images').iterdir()):
        truth = bool((split_dir / 'labels' / f'{img.stem}.txt').read_text().strip())
        r = model.predict(str(img), imgsz=640, conf=0.05, verbose=False)[0]
        pred = any(float(c) >= conf_by_class[NAMES[int(k)]] for c, k in zip(r.boxes.conf, r.boxes.cls))
        tp += truth and pred
        fn += truth and not pred
        fp += pred and not truth
        tn += not truth and not pred
    return {'tp': tp, 'fp': fp, 'tn': tn, 'fn': fn,
            'accuracy': round((tp + tn) / max(1, tp + tn + fp + fn), 4),
            'recall': round(tp / max(1, tp + fn), 4), 'precision': round(tp / max(1, tp + fp), 4)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--data', type=Path, default=Path('../datasets'))
    ap.add_argument('--epochs', type=int, default=80)
    ap.add_argument('--patience', type=int, default=20)
    ap.add_argument('--batch', type=int, default=16, help='8 on an 8 GB Mac, 16+ on a Colab GPU')
    ap.add_argument('--workers', type=int, default=4)
    ap.add_argument('--device', default='mps' if __import__('torch').backends.mps.is_available() else 0)
    ap.add_argument('--build-only', action='store_true')
    ap.add_argument('--reuse-split', action='store_true', help='keep the existing rssi_2500 split (no download/rebuild)')
    ap.add_argument('--init', default='yolov8n.pt', help='starting weights, e.g. the last best.pt to fine-tune')
    ap.add_argument('--extra-train', type=Path, nargs='+', help='extra train-only images/labels, e.g. make_synthetic_rssi.py output')
    ap.add_argument('--name', default='rssi_v5_2500')
    ap.add_argument('--lr0', type=float, default=0.001)
    ap.add_argument('--use-last', action='store_true', help='export the final epoch, not the best-on-val one (val lacks RSSI close-ups)')
    args = ap.parse_args()

    if args.reuse_split:
        data_yaml = args.data / 'rssi_2500/data.yaml'
    else:
        download(args.data / 'raw')
        data_yaml = build(args.data)
    if args.build_only:
        return
    train_yaml = data_yaml
    if args.extra_train:
        cfg = yaml.safe_load(data_yaml.read_text())
        cfg['train'] = [cfg['train']] + [str((d / 'images').resolve()) for d in args.extra_train]
        train_yaml = data_yaml.with_name('data_train_extra.yaml')
        train_yaml.write_text(yaml.safe_dump(cfg, sort_keys=False))

    from ultralytics import YOLO
    runs = args.data.resolve() / 'runs'  # absolute: Ultralytics nests a relative project under its own runs/ dir
    # Default: COCO weights (the pre-v5 RSSI weights learned from color-threshold guesses, not real labels).
    YOLO(args.init).train(
        data=str(train_yaml), epochs=args.epochs, patience=args.patience, imgsz=640, batch=args.batch, device=args.device,
        optimizer='AdamW', lr0=args.lr0, cos_lr=True, close_mosaic=10,
        degrees=15, flipud=0.5, fliplr=0.5, hsv_h=0.01, hsv_s=0.5, hsv_v=0.4, scale=0.5,
        project=str(runs), name=args.name, exist_ok=True, plots=True, workers=args.workers,
    )
    best = YOLO(str(runs / args.name / 'weights' / ('last.pt' if args.use_last else 'best.pt')))
    val = best.val(data=str(data_yaml), split='val', imgsz=640, conf=0.001, plots=False)
    px = np.linspace(0, 1, val.box.f1_curve.shape[1])
    conf = {NAMES[c]: round(float(px[int(np.argmax(val.box.f1_curve[i]))]), 3) for i, c in enumerate(val.box.ap_class_index)}
    test = best.val(data=str(data_yaml), split='test', imgsz=640, plots=False)
    split_dir = data_yaml.parent / 'test'
    report = {
        'dataset': SPLIT_SIZES, 'classes': NAMES, 'conf_thresholds': conf,
        'test_box': {'mAP50': round(float(test.box.map50), 4), 'mAP50_95': round(float(test.box.map), 4),
                     'per_class_mAP50': {NAMES[c]: round(float(test.box.ap50[i]), 4) for i, c in enumerate(test.box.ap_class_index)}},
        'test_image_level': image_level(best, split_dir, conf),
    }
    print(json.dumps(report, indent=2))

    import onnx
    onnx_path = Path(best.export(format='onnx', imgsz=640, simplify=True, opset=12, dynamic=False, half=False))
    m = onnx.load(onnx_path)
    meta = m.metadata_props.add()
    meta.key = 'rssi_calibration'
    meta.value = json.dumps({'optimal_conf': conf, 'schema': 'rssi_sickness_v5'}, separators=(',', ':'))
    assets = Path(__file__).resolve().parent.parent / 'assets/models'
    onnx.save(m, assets / 'rssi_yolov8n.onnx')
    (assets / 'labels.txt').write_text('\n'.join(NAMES) + '\n')
    (assets / 'eval.json').write_text(json.dumps(report, indent=2) + '\n')


if __name__ == '__main__':
    main()
