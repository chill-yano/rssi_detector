"""Extra train-only sugarcane data: tight yellow-leaf boxes + other-disease negatives (rust, eyespot, red rot...).

Sources (Roboflow, CC BY 4.0 / public domain), downloaded into <data>/raw:
  x_sc_fyp  fyp-fksbh/sugarcane-plant-diseases v1     (yellow leaf = class 5, tight band boxes)
  x_sc_nw   new-workspace-j6c7e/sugarcane-yn08l v1     (same classes, public domain)
  x_sc_vis  visibility/sugarcane-g2vqv v2               (whole-leaf boxes: negatives only)
Drops mosaic (yellowish streaks blur the yellowing class) and anything near a val/test photo or --holdout photo.

    python colab/add_sugarcane_extra.py --data ../datasets --holdout "../.." --out ../datasets/sc_extra
"""
import argparse, random, shutil
from pathlib import Path

import numpy as np
from PIL import Image

YELLOW = 1
SOURCES = {  # folder: (yellow class id or None, class ids that make the image unusable)
    'x_sc_fyp': (5, set()),
    'x_sc_nw': (5, set()),
    'x_sc_vis': (None, {1, 4}),  # 1 Mosaic, 4 Yellow (too loose to train yellowing on)
}


def dhash(p):
    a = np.asarray(Image.open(p).convert('L').resize((17, 16)), dtype=np.int16)
    return (a[:, 1:] > a[:, :-1]).ravel()


def near(h, bank, tol=12):
    return bool(bank) and int(np.min(np.count_nonzero(np.stack(bank) != h, axis=1))) <= tol


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--data', type=Path, default=Path('../datasets'))
    ap.add_argument('--holdout', type=Path, help='folder of extra held-out photos to keep out of training')
    ap.add_argument('--out', type=Path, required=True)
    ap.add_argument('--max-neg', type=int, default=500)
    args = ap.parse_args()

    split = args.data / 'rssi_2500'
    blocked = [dhash(p) for s in ('val', 'test') for p in (split / s / 'images').iterdir()]
    if args.holdout:
        blocked += [dhash(p) for p in args.holdout.iterdir() if p.suffix.lower() in ('.jpg', '.jpeg', '.png', '.webp')]

    yellow, neg, seen, kept = [], [], set(), []
    for folder, (ycls, bad) in SOURCES.items():
        for lbl in sorted((args.data / 'raw' / folder).glob('*/labels/*.txt')):
            stem = lbl.stem.split('.rf.')[0]
            if (folder, stem) in seen:
                continue  # Roboflow augmentations of one photo
            seen.add((folder, stem))
            img = lbl.parent.parent / 'images' / (lbl.stem + '.jpg')
            rows = [l.split() for l in lbl.read_text().splitlines() if l.strip()]
            classes = {int(r[0]) for r in rows}
            if not img.exists() or classes & bad:
                continue
            h = dhash(img)
            if near(h, blocked) or near(h, kept):
                continue
            kept.append(h)
            ylines = [' '.join([str(YELLOW)] + r[1:5]) for r in rows if ycls is not None and int(r[0]) == ycls]
            (yellow if ylines else neg).append((img, ylines))

    random.Random(0).shuffle(neg)
    neg = neg[:args.max_neg]
    shutil.rmtree(args.out, ignore_errors=True)
    (args.out / 'images').mkdir(parents=True)
    (args.out / 'labels').mkdir(parents=True)
    for i, (img, lines) in enumerate(yellow + neg):
        name = f'sc_{"yellow" if lines else "neg"}_{i:04d}'
        shutil.copy(img, args.out / 'images' / f'{name}.jpg')
        (args.out / 'labels' / f'{name}.txt').write_text('\n'.join(lines) + ('\n' if lines else ''))
    print(f'yellow-leaf images {len(yellow)} | other-disease/healthy negatives {len(neg)} -> {args.out}')


if __name__ == '__main__':
    main()
