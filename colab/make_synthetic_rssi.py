"""Copy-paste RSSI training images: scale-insect colonies and sooty-mold streaks on real sugarcane blades.

No public dataset shows RSSI (oval soft scales + mold patches on a green blade, close up), so this pastes
hand-checked soft-scale cutouts (iNaturalist Pulvinaria, CC licensed) and procedural mold onto TRAIN-split
healthy/other-disease leaves, with exact boxes. Never feed it val/test images.

    python colab/make_synthetic_rssi.py --insects ../datasets/tools/insects \
        --backgrounds ../datasets/rssi_2500/train/images --out ../datasets/synth_rssi --n 800
"""
import argparse, random
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

MOLD, SCALE = 0, 2  # class ids: sooty_mold, yellowing, rssi_scale


def leaf_mask(a):
    """Largest green region, hole-filled and shrunk: the blade in front, not background weeds or soil."""
    import cv2
    r, g, b = (a[..., i].astype(int) for i in range(3))
    luma = 0.299 * r + 0.587 * g + 0.114 * b
    green = ((g >= r + 4) & (g >= b + 2) & (luma > 40) & (luma < 235)).astype(np.uint8)
    k = np.ones((5, 5), np.uint8)
    green = cv2.morphologyEx(green, cv2.MORPH_OPEN, k)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(green, connectivity=4)
    if n < 2:
        return green.astype(bool)
    main = (lab == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])).astype(np.uint8)
    main = cv2.morphologyEx(main, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8))  # mold/insect holes count as leaf
    return cv2.erode(main, k, iterations=3).astype(bool)


def leaf_axis(mask):
    ys, xs = np.nonzero(mask)
    pts = np.stack([xs - xs.mean(), ys - ys.mean()])
    w, v = np.linalg.eigh(np.cov(pts))
    return np.arctan2(v[1, 1], v[0, 1])  # main direction of the blade


def noise(h, w, rng, octaves=4):
    out = np.zeros((h, w))
    for o in range(octaves):
        s = 2 ** (o + 2)
        g = rng.random((s, s))
        out += np.array(Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)) / 255 / 2 ** o
    return out / out.max()


def paste_colony(img, mask, insects, theta, rng):
    W, H = img.size
    ys, xs = np.nonzero(mask)
    i = rng.integers(len(xs))
    cx, cy = xs[i], ys[i]
    n = int(min(50, max(3, rng.lognormal(2.5, 0.7))))
    length = rng.uniform(0.1, 0.45) * min(W, H)
    size = rng.uniform(0.018, 0.055) * max(W, H)
    boxes = []
    for _ in range(n):
        t, d = rng.uniform(-0.5, 0.5) * length, rng.normal(0, 0.015) * min(W, H)
        x = int(cx + t * np.cos(theta) - d * np.sin(theta))
        y = int(cy + t * np.sin(theta) + d * np.cos(theta))
        if not (0 <= x < W and 0 <= y < H and mask[y, x]):
            continue
        c = insects[rng.integers(len(insects))].copy()
        s = size * rng.uniform(0.75, 1.25) / max(c.size)
        c = c.resize((max(4, int(c.width * s)), max(4, int(c.height * s))), Image.BILINEAR)
        ang = -np.degrees(theta) + (90 if c.height > c.width else 0) + rng.normal(0, 20)
        c = c.rotate(ang, expand=True, resample=Image.BILINEAR)
        rgb = np.array(c).astype(float)
        rgb[..., :3] *= rng.uniform(0.8, 1.15)
        c = Image.fromarray(rgb.clip(0, 255).astype(np.uint8), 'RGBA')
        alpha = c.getchannel('A').filter(ImageFilter.GaussianBlur(0.8))
        c.putalpha(alpha)
        x0, y0 = x - c.width // 2, y - c.height // 2
        img.paste(c, (x0, y0), c)
        bb = np.array(alpha) > 128
        if bb.any():
            yy, xx = np.nonzero(bb)
            boxes.append((SCALE, x0 + xx.min(), y0 + yy.min(), x0 + xx.max(), y0 + yy.max()))
    return boxes


def paste_mold(img, mask, theta, rng):
    W, H = img.size
    ys, xs = np.nonzero(mask)
    i = rng.integers(len(xs))
    cx, cy = xs[i], ys[i]
    streak = rng.random() < 0.65
    L = rng.uniform(0.12, 0.5) * min(W, H)
    T = rng.uniform(0.02, 0.07) * min(W, H) if streak else L * rng.uniform(0.4, 0.9)
    yy, xx = np.mgrid[0:H, 0:W]
    u = (xx - cx) * np.cos(theta) + (yy - cy) * np.sin(theta)
    v = -(xx - cx) * np.sin(theta) + (yy - cy) * np.cos(theta)
    shape = 1 - np.sqrt((u / (L / 2)) ** 2 + (v / (T / 2)) ** 2)
    # Powdery and streaked along the veins, not a smooth blob.
    span = int(np.abs(v).max()) + 2
    prof = np.convolve(rng.random(2 * span), np.ones(5) / 5, mode='same')
    veins = np.interp(v, np.arange(-span, span), (prof - prof.min()) / (np.ptp(prof) + 1e-6))
    a = np.clip((shape + 0.6 * (noise(H, W, rng, 7) - 0.5) + 0.35 * (veins - 0.5)) * 2.5, 0, 1) * mask
    a = np.array(Image.fromarray((a * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))) / 255
    if (a > 0.5).sum() < 0.002 * W * H:  # too small to see: no label
        return []
    a = np.clip(a * 1.4, 0, 1) * rng.uniform(0.85, 0.98)
    dark = rng.uniform(15, 45) + 20 * (noise(H, W, rng, 3) - 0.5)
    arr = np.array(img).astype(float)
    arr = arr * (1 - a[..., None]) + dark[..., None] * a[..., None]
    img.paste(Image.fromarray(arr.clip(0, 255).astype(np.uint8)))
    yy, xx = np.nonzero(a > 0.5)
    return [(MOLD, xx.min(), yy.min(), xx.max(), yy.max())]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--insects', type=Path, required=True)
    ap.add_argument('--backgrounds', type=Path, required=True)
    ap.add_argument('--out', type=Path, required=True)
    ap.add_argument('--n', type=int, default=800)
    ap.add_argument('--seed', type=int, default=7)
    args = ap.parse_args()
    rng = np.random.default_rng(args.seed)
    random.seed(args.seed)
    insects = [Image.open(p).convert('RGBA') for p in sorted(args.insects.glob('*.png'))]
    bgs = sorted(p for p in args.backgrounds.glob('*.jpg') if p.name.startswith(('neg_healthy', 'neg_disease')))
    assert insects and bgs, 'need insect cutouts and train-split healthy/disease backgrounds'
    (args.out / 'images').mkdir(parents=True, exist_ok=True)
    (args.out / 'labels').mkdir(parents=True, exist_ok=True)
    made = 0
    while made < args.n:
        img = Image.open(bgs[rng.integers(len(bgs))]).convert('RGB')
        img.thumbnail((1024, 1024))
        mask = leaf_mask(np.array(img))
        if mask.mean() < 0.12:
            continue
        theta = leaf_axis(mask)
        kind = rng.choice(['scale', 'mold', 'both'], p=[0.45, 0.3, 0.25])
        boxes = []
        if kind in ('mold', 'both'):
            for _ in range(rng.integers(1, 4)):
                boxes += paste_mold(img, mask, theta, rng)
        if kind in ('scale', 'both'):
            for _ in range(rng.integers(1, 3)):
                boxes += paste_colony(img, mask, insects, theta, rng)
        if not boxes:
            continue
        if rng.random() < 0.5:
            img = img.filter(ImageFilter.GaussianBlur(rng.uniform(0.3, 0.9)))
        W, H = img.size
        name = f'synth_{made:04d}'
        img.save(args.out / 'images' / f'{name}.jpg', quality=int(rng.integers(70, 95)))
        with open(args.out / 'labels' / f'{name}.txt', 'w') as f:
            for c, x0, y0, x1, y1 in boxes:
                x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W - 1, x1), min(H - 1, y1)
                f.write(f'{c} {(x0 + x1) / 2 / W:.6f} {(y0 + y1) / 2 / H:.6f} {(x1 - x0) / W:.6f} {(y1 - y0) / H:.6f}\n')
        made += 1
    print('made', made, 'images in', args.out)


if __name__ == '__main__':
    main()
