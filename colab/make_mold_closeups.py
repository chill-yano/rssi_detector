"""Close-up sugarcane sooty-mold training images, zoomed from the real TRAIN-split mold photos.

The public sugarcane mold sets are distant canopy shots, so the model never sees mold up close (a blade filling the
frame). This crops into each human-labeled mold leaf and keeps that human box, mapped into the crop. Auto-boxing the
dark patches was tried and rejected: it boxed shadows and soil. Train split only: never val/test.

    python colab/make_mold_closeups.py --split ../datasets/rssi_2500/train --out ../datasets/mold_closeups
"""
import argparse
from pathlib import Path

import cv2

MOLD = 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--split', type=Path, required=True)
    ap.add_argument('--out', type=Path, required=True)
    args = ap.parse_args()
    (args.out / 'images').mkdir(parents=True, exist_ok=True)
    (args.out / 'labels').mkdir(parents=True, exist_ok=True)
    made = 0
    for lbl in sorted((args.split / 'labels').glob('sooty_*.txt')):
        img = cv2.imread(str(next((args.split / 'images').glob(lbl.stem + '.*'))))
        H, W = img.shape[:2]
        for k, row in enumerate(l.split() for l in lbl.read_text().splitlines() if l.strip()):
            if int(row[0]) != MOLD:
                continue
            cx, cy, bw, bh = (float(v) for v in row[1:5])
            if bw * bh < 0.02:
                continue
            x0, x1 = int(max(0, (cx - bw * 0.55) * W)), int(min(W, (cx + bw * 0.55) * W))
            y0, y1 = int(max(0, (cy - bh * 0.55) * H)), int(min(H, (cy + bh * 0.55) * H))
            crop = img[y0:y1, x0:x1]
            if min(crop.shape[:2]) < 160:
                continue
            s = 640 / max(crop.shape[:2])
            crop = cv2.resize(crop, (int(crop.shape[1] * s), int(crop.shape[0] * s)), interpolation=cv2.INTER_CUBIC)
            h, w = crop.shape[:2]
            a, b = ((cx - bw / 2) * W - x0) * s, ((cy - bh / 2) * H - y0) * s
            c, d = ((cx + bw / 2) * W - x0) * s, ((cy + bh / 2) * H - y0) * s
            boxes = [(max(0, a), max(0, b), min(w, c), min(h, d))]
            name = f'moldzoom_{lbl.stem}_{k}'
            cv2.imwrite(str(args.out / 'images' / f'{name}.jpg'), crop, [cv2.IMWRITE_JPEG_QUALITY, 92])
            (args.out / 'labels' / f'{name}.txt').write_text(''.join(
                f'{MOLD} {(a + c) / 2 / w:.6f} {(b + d) / 2 / h:.6f} {(c - a) / w:.6f} {(d - b) / h:.6f}\n' for a, b, c, d in boxes))
            made += 1
    print('made', made, 'close-ups in', args.out)


if __name__ == '__main__':
    main()
