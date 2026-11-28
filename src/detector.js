import { getSymptomMeta } from './assessment.js';

export const DEFAULT_LABELS = ['sooty_mold', 'yellowing'];

const MODEL_SIZE = 640;
const PLANE_SIZE = MODEL_SIZE * MODEL_SIZE;
const INV_255 = 1 / 255;
const CACHE_FLOOR_CONF = 0.04;
const MAX_CACHED_CANDIDATES = 600;
const ORT_CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
const BUNDLED_ONNX_URL = './assets/models/rssi_yolov8n.onnx';
const IDB_NAME = 'rssi_yolov8n_store_v1';
const IDB_STORE = 'onnx_models';
const IDB_CUSTOM_KEY = 'active_yolov8n_onnx';
const IDB_BUNDLED_KEY = 'bundled_yolov8n_onnx';

// Zero-GC singleton NCHW Float32 tensor buffer (1 x 3 x 640 x 640 = 4.69 MB)
const sharedNchwBuffer = new Float32Array(3 * PLANE_SIZE);

let sharedLetterboxCanvas = null;
let sharedLetterboxCtx = null;

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function getLetterboxContext() {
  if (sharedLetterboxCtx) return sharedLetterboxCtx;
  if (typeof OffscreenCanvas !== 'undefined') {
    sharedLetterboxCanvas = new OffscreenCanvas(MODEL_SIZE, MODEL_SIZE);
  } else if (typeof document !== 'undefined') {
    sharedLetterboxCanvas = document.createElement('canvas');
    sharedLetterboxCanvas.width = MODEL_SIZE;
    sharedLetterboxCanvas.height = MODEL_SIZE;
  } else {
    throw new Error('Canvas environment unavailable for 640x640 letterboxing.');
  }
  sharedLetterboxCtx = sharedLetterboxCanvas.getContext('2d', {
    alpha: false,
    willReadFrequently: true,
  });
  sharedLetterboxCtx.imageSmoothingEnabled = true;
  sharedLetterboxCtx.imageSmoothingQuality = 'medium';
  return sharedLetterboxCtx;
}

/**
 * Resizes `source` into Ultralytics 640x640 grey-padded letterbox (`#727272`)
 * and converts RGBA pixels into planar NCHW `[0..1]` float32 in `out`.
 */
export function letterboxToNchw(source, srcW, srcH, out = sharedNchwBuffer) {
  const ctx = getLetterboxContext();
  const scale = Math.min(MODEL_SIZE / srcW, MODEL_SIZE / srcH);
  const newW = Math.max(1, Math.round(srcW * scale));
  const newH = Math.max(1, Math.round(srcH * scale));
  // Exact Ultralytics LetterBox rounding: int(round(dw / 2 - 0.1))
  const padX = Math.round((MODEL_SIZE - newW) * 0.5 - 0.1);
  const padY = Math.round((MODEL_SIZE - newH) * 0.5 - 0.1);

  if (newW < MODEL_SIZE || newH < MODEL_SIZE) {
    ctx.fillStyle = '#727272';
    ctx.fillRect(0, 0, MODEL_SIZE, MODEL_SIZE);
  }
  ctx.drawImage(source, padX, padY, newW, newH);

  const rgba = ctx.getImageData(0, 0, MODEL_SIZE, MODEL_SIZE).data;
  const planeG = PLANE_SIZE;
  const planeB = PLANE_SIZE * 2;

  for (let i = 0, j = 0; i < PLANE_SIZE; i++, j += 4) {
    out[i] = rgba[j] * INV_255;
    out[planeG + i] = rgba[j + 1] * INV_255;
    out[planeB + i] = rgba[j + 2] * INV_255;
  }

  return {
    tensorData: out,
    scale: Math.min(newW / srcW, newH / srcH),
    newW,
    newH,
    padX,
    padY,
    rgba640: rgba,
  };
}

/**
 * Zero-GC in-place horizontal mirror of planar `[1, 3, size, size]` NCHW tensor
 * for 2-Pass Test-Time Augmentation (`Deep Scan`).
 */
export function flipNchwHorizontalInPlace(buf = sharedNchwBuffer, size = MODEL_SIZE) {
  const half = size >> 1;
  const planePixels = size * size;
  for (let ch = 0; ch < 3; ch++) {
    const plane = ch * planePixels;
    for (let y = 0; y < size; y++) {
      const row = plane + y * size;
      for (let x = 0; x < half; x++) {
        const l = row + x;
        const r = row + (size - 1 - x);
        const tmp = buf[l];
        buf[l] = buf[r];
        buf[r] = tmp;
      }
    }
  }
}

function mapBoxToOriginal({
  x1,
  y1,
  x2,
  y2,
  padX,
  padY,
  scale,
  imageWidth,
  imageHeight,
}) {
  const left = clamp((x1 - padX) / scale, 0, imageWidth);
  const top = clamp((y1 - padY) / scale, 0, imageHeight);
  const right = clamp((x2 - padX) / scale, 0, imageWidth);
  const bottom = clamp((y2 - padY) / scale, 0, imageHeight);
  return {
    left,
    top,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
  };
}

export function iou(a, b) {
  const ix1 = Math.max(a.left, b.left);
  const iy1 = Math.max(a.top, b.top);
  const ix2 = Math.min(a.left + a.width, b.left + b.width);
  const iy2 = Math.min(a.top + a.height, b.top + b.height);

  const iw = ix2 - ix1;
  if (iw <= 0) return 0;
  const ih = iy2 - iy1;
  if (ih <= 0) return 0;

  const inter = iw * ih;
  const union = a.width * a.height + b.width * b.height - inter;
  return union <= 0 ? 0 : inter / union;
}

export function nms(candidates, iouThreshold = 0.45, maxDetections = 100, preSorted = false) {
  if (!candidates || candidates.length === 0) return [];
  const sorted = preSorted ? candidates : [...candidates].sort((a, b) => b.score - a.score);
  const selected = [];

  for (let i = 0; i < sorted.length; i++) {
    const cand = sorted[i];
    let keep = true;
    for (let j = 0; j < selected.length; j++) {
      const kept = selected[j];
      if (cand.classIndex !== kept.classIndex) continue;
      if (iou(cand.box, kept.box) > iouThreshold) {
        keep = false;
        break;
      }
    }
    if (keep) {
      selected.push(cand);
      if (selected.length >= maxDetections) break;
    }
  }
  return selected;
}

/**
 * Class-Aware Weighted Box Fusion (`wbf`) — blends overlapping YOLOv8n anchor proposals
 * (and multi-view TTA passes) weighted by confidence for smoother, tighter lesion boxes.
 */
export function wbf(
  candidates,
  iouThreshold = 0.45,
  maxDetections = 100,
  preSorted = false,
  isTta = false,
) {
  if (!candidates || candidates.length === 0) return [];
  const sorted = preSorted ? candidates : [...candidates].sort((a, b) => b.score - a.score);
  const clusters = [];

  for (let i = 0; i < sorted.length; i++) {
    const cand = sorted[i];
    let matched = null;

    for (let j = 0; j < clusters.length; j++) {
      const cl = clusters[j];
      if (cl.classIndex !== cand.classIndex) continue;
      if (iou(cand.box, cl.box) > iouThreshold) {
        matched = cl;
        break;
      }
    }

    if (!matched) {
      if (clusters.length >= maxDetections) continue;
      const w = Math.max(0.01, cand.score);
      const x2 = cand.box.left + cand.box.width;
      const y2 = cand.box.top + cand.box.height;
      clusters.push({
        classIndex: cand.classIndex,
        box: { ...cand.box },
        sumW: w,
        wx1: cand.box.left * w,
        wy1: cand.box.top * w,
        wx2: x2 * w,
        wy2: y2 * w,
        maxScore: cand.score,
        passMask: cand.pass === 1 ? 2 : 1,
        bestPass0: cand.pass === 1 ? 0 : cand.score,
        bestPass1: cand.pass === 1 ? cand.score : 0,
      });
    } else {
      const w = Math.max(0.01, cand.score);
      matched.sumW += w;
      matched.wx1 += cand.box.left * w;
      matched.wy1 += cand.box.top * w;
      matched.wx2 += (cand.box.left + cand.box.width) * w;
      matched.wy2 += (cand.box.top + cand.box.height) * w;
      if (cand.score > matched.maxScore) matched.maxScore = cand.score;
      if (cand.pass === 1) {
        matched.passMask |= 2;
        if (cand.score > matched.bestPass1) matched.bestPass1 = cand.score;
      } else {
        matched.passMask |= 1;
        if (cand.score > matched.bestPass0) matched.bestPass0 = cand.score;
      }
      const x1 = matched.wx1 / matched.sumW;
      const y1 = matched.wy1 / matched.sumW;
      const x2 = matched.wx2 / matched.sumW;
      const y2 = matched.wy2 / matched.sumW;
      matched.box = {
        left: x1,
        top: y1,
        width: Math.max(0, x2 - x1),
        height: Math.max(0, y2 - y1),
      };
    }
  }

  return clusters
    .map((cl) => {
      let score = cl.maxScore;
      if (isTta) {
        score =
          cl.passMask === 3
            ? clamp(
                0.62 * Math.max(cl.bestPass0, cl.bestPass1) +
                  0.38 * Math.min(cl.bestPass0, cl.bestPass1) +
                  0.03,
                0,
                0.99,
              )
            : cl.maxScore * 0.91;
      }
      return { box: cl.box, classIndex: cl.classIndex, score };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * Fine-tuned on-device domain calibration over the `640x640` letterbox RGBA buffer:
 * - Class 0 (`sooty_mold`): Recovers subtle leaf-backed dark crusts (`score^0.78 * 1.14`)
 *   while suppressing off-leaf dark soil/shadow false positives.
 * - Class 1 (`yellowing`): Rejects non-foliar warm backgrounds (wood, soil, skin) and,
 *   for Phase-1 models trained on whole-frame `0.9x0.9` Kaggle boxes, snaps mega-boxes
 *   tightly around actual chlorotic leaf lamina.
 */
export function calibrateNeuralCandidates(
  candidates,
  rgba640,
  {
    padX = 0,
    padY = 0,
    scale = 1,
    imageWidth = MODEL_SIZE,
    imageHeight = MODEL_SIZE,
    isPhase2TightBoxes = false,
  } = {},
) {
  if (!rgba640 || !candidates || candidates.length === 0) return candidates || [];

  const activeW = Math.max(1, imageWidth * scale);
  const activeH = Math.max(1, imageHeight * scale);
  const activeArea = activeW * activeH;
  const lxMin = padX;
  const lyMin = padY;
  const lxMax = clamp(padX + activeW, 0, MODEL_SIZE);
  const lyMax = clamp(padY + activeH, 0, MODEL_SIZE);

  const calibrated = [];

  for (let idx = 0; idx < candidates.length; idx++) {
    const c = candidates[idx];
    const x1 = clamp(c.box.left * scale + padX, lxMin, lxMax);
    const y1 = clamp(c.box.top * scale + padY, lyMin, lyMax);
    const x2 = clamp((c.box.left + c.box.width) * scale + padX, lxMin, lxMax);
    const y2 = clamp((c.box.top + c.box.height) * scale + padY, lyMin, lyMax);
    const bw = x2 - x1;
    const bh = y2 - y1;
    if (bw < 3 || bh < 3) continue;

    const stepsX = Math.min(24, Math.max(8, Math.round(bw / 10)));
    const stepsY = Math.min(24, Math.max(8, Math.round(bh / 10)));
    let total = 0;
    let foliarCount = 0;
    let chloroticCount = 0;
    let darkSootCount = 0;

    let cMinX = x2;
    let cMaxX = x1;
    let cMinY = y2;
    let cMaxY = y1;

    for (let sy = 0; sy < stepsY; sy++) {
      const py = Math.min(
        MODEL_SIZE - 1,
        Math.max(0, Math.floor(y1 + ((sy + 0.5) * bh) / stepsY)),
      );
      for (let sx = 0; sx < stepsX; sx++) {
        const px = Math.min(
          MODEL_SIZE - 1,
          Math.max(0, Math.floor(x1 + ((sx + 0.5) * bw) / stepsX)),
        );
        const off = (py * MODEL_SIZE + px) * 4;
        const r = rgba640[off];
        const g = rgba640[off + 1];
        const b = rgba640[off + 2];
        total++;

        const exg = 2 * g - r - b;
        const yellowIndex = r + g - 2 * b;
        const maxCh = Math.max(r, g, b);
        const minCh = Math.min(r, g, b);
        const sat = maxCh > 0 ? (maxCh - minCh) / maxCh : 0;
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;

        const isGreenLeaf = (g > 60 && exg >= 14) || (g > 165 && r > 155 && b > 140 && exg >= 4);
        const isChlorotic =
          r >= 120 &&
          g >= 102 &&
          b <= 136 &&
          yellowIndex >= 84 &&
          sat >= 0.2 &&
          r >= g * 0.75 &&
          r <= g * 1.45;
        const isSootyDark = luma >= 8 && luma <= 86 && maxCh - minCh <= 46;

        if (isGreenLeaf || isChlorotic) foliarCount++;
        if (isChlorotic) {
          chloroticCount++;
          if (px < cMinX) cMinX = px;
          if (px > cMaxX) cMaxX = px;
          if (py < cMinY) cMinY = py;
          if (py > cMaxY) cMaxY = py;
        }
        if (isSootyDark) darkSootCount++;
      }
    }

    const foliarRatio = foliarCount / total;
    const chloroticRatio = chloroticCount / total;
    const sootRatio = darkSootCount / total;
    let score = c.score;
    let finalBox = c.box;

    if (c.classIndex === 0) {
      let ringTotal = 0;
      let ringFoliar = 0;
      const ringPad = 14;
      for (let t = 0; t < 12; t++) {
        const frac = (t + 0.5) / 12;
        const samples = [
          [x1 + frac * bw, y1 - ringPad],
          [x1 + frac * bw, y2 + ringPad],
          [x1 - ringPad, y1 + frac * bh],
          [x2 + ringPad, y1 + frac * bh],
        ];
        for (let k = 0; k < 4; k++) {
          const rx = Math.round(samples[k][0]);
          const ry = Math.round(samples[k][1]);
          if (rx < lxMin || rx >= lxMax || ry < lyMin || ry >= lyMax) continue;
          ringTotal++;
          const off = (ry * MODEL_SIZE + rx) * 4;
          const r = rgba640[off];
          const g = rgba640[off + 1];
          const b = rgba640[off + 2];
          if (2 * g - r - b >= 12 || (r >= 120 && g >= 102 && r + g - 2 * b >= 84)) {
            ringFoliar++;
          }
        }
      }
      const ringRatio = ringTotal > 0 ? ringFoliar / ringTotal : foliarRatio;

      if (ringRatio < 0.12 && foliarRatio < 0.1) {
        score *= 0.25;
      } else if (!isPhase2TightBoxes && sootRatio >= 0.1 && (ringRatio >= 0.18 || foliarRatio >= 0.16)) {
        score = clamp(Math.pow(score, 0.78) * 1.14, 0, 0.99);
      }
    } else if (c.classIndex === 1) {
      const areaFrac = (bw * bh) / activeArea;
      if (chloroticCount === 0 && foliarRatio < 0.18) {
        score *= 0.22;
      } else if (!isPhase2TightBoxes && areaFrac >= 0.42) {
        if (chloroticCount === 0) {
          score *= 0.30;
        } else {
          const spanX = Math.max(16, cMaxX - cMinX);
          const spanY = Math.max(16, cMaxY - cMinY);
          const cx = (cMinX + cMaxX) * 0.5;
          const cy = (cMinY + cMaxY) * 0.5;
          const halfW = spanX * 0.5 + Math.max(10, spanX * 0.10);
          const halfH = spanY * 0.5 + Math.max(10, spanY * 0.10);
          finalBox = mapBoxToOriginal({
            x1: cx - halfW,
            y1: cy - halfH,
            x2: cx + halfW,
            y2: cy + halfH,
            padX,
            padY,
            scale,
            imageWidth,
            imageHeight,
          });
        }
      }
    }

    if (score >= CACHE_FLOOR_CONF && finalBox.width > 1 && finalBox.height > 1) {
      calibrated.push({ ...c, box: finalBox, score: Number(score.toFixed(4)) });
    }
  }

  calibrated.sort((a, b) => b.score - a.score);
  return calibrated.slice(0, MAX_CACHED_CANDIDATES);
}

/**
 * Parses YOLOv8 output tensors:
 * - Post-NMS `[1, maxDet, 6]` (`nms=True`, `maxDet <= 1000` and `!== expectedAnchors`)
 * - Raw `[1, 4+C, 8400]` (Ultralytics default ONNX, e.g. `[1, 6, 8400]` for `nc=2`)
 * - Raw non-transposed `[1, 8400, 4+C]` (disambiguated safely even when `4+C === 6`)
 */
export function extractYoloCandidates(
  flat,
  outputShape,
  {
    minConfidence = CACHE_FLOOR_CONF,
    padX = 0,
    padY = 0,
    scale = 1,
    inputWidth = MODEL_SIZE,
    inputHeight = MODEL_SIZE,
    imageWidth = MODEL_SIZE,
    imageHeight = MODEL_SIZE,
  } = {},
) {
  if (!Array.isArray(outputShape) || outputShape.length !== 3) {
    throw new Error(`Unsupported YOLOv8 output tensor shape: ${JSON.stringify(outputShape)}`);
  }

  const expectedAnchors =
    (inputWidth >> 3) * (inputHeight >> 3) +
    (inputWidth >> 4) * (inputHeight >> 4) +
    (inputWidth >> 5) * (inputHeight >> 5);

  const isPostNmsFormatA =
    outputShape[2] === 6 &&
    outputShape[1] <= 1000 &&
    outputShape[1] !== expectedAnchors;

  if (isPostNmsFormatA) {
    const n = outputShape[1];
    let maxCoord = 0;
    for (let i = 0; i < n; i++) {
      const base = i * 6;
      if (flat[base + 4] < minConfidence) continue;
      for (let k = 0; k < 4; k++) {
        maxCoord = Math.max(maxCoord, Math.abs(flat[base + k]));
      }
    }
    const isNormalized = maxCoord > 0 && maxCoord <= 1.5;
    const out = [];

    for (let i = 0; i < n; i++) {
      const base = i * 6;
      const score = flat[base + 4];
      if (score < minConfidence) continue;

      let x1 = flat[base];
      let y1 = flat[base + 1];
      let x2 = flat[base + 2];
      let y2 = flat[base + 3];
      const classIndex = Math.max(0, Math.round(flat[base + 5]));

      if (x2 < x1 || y2 < y1) {
        const cx = x1;
        const cy = y1;
        const w = x2;
        const h = y2;
        x1 = cx - w * 0.5;
        y1 = cy - h * 0.5;
        x2 = cx + w * 0.5;
        y2 = cy + h * 0.5;
      }

      if (isNormalized) {
        x1 *= inputWidth;
        y1 *= inputHeight;
        x2 *= inputWidth;
        y2 *= inputHeight;
      }

      const box = mapBoxToOriginal({
        x1,
        y1,
        x2,
        y2,
        padX,
        padY,
        scale,
        imageWidth,
        imageHeight,
      });
      if (box.width > 0.5 && box.height > 0.5) {
        out.push({ box, classIndex, score });
      }
    }
    out.sort((a, b) => b.score - a.score);
    return out.slice(0, MAX_CACHED_CANDIDATES);
  }

  const dim1 = outputShape[1];
  const dim2 = outputShape[2];
  const transposed = dim1 < dim2;
  const boxes = transposed ? dim2 : dim1;
  const channels = transposed ? dim1 : dim2;
  const numClasses = channels - 4;

  if (numClasses <= 0) {
    throw new Error(`YOLOv8 output channels too small: ${JSON.stringify(outputShape)}`);
  }

  let maxSampledCoord = 0;
  const stride = Math.max(1, Math.floor(boxes / 64));
  if (transposed) {
    const row1 = boxes;
    const row2 = boxes * 2;
    const row3 = boxes * 3;
    for (let i = 0; i < boxes; i += stride) {
      maxSampledCoord = Math.max(
        maxSampledCoord,
        Math.abs(flat[i]),
        Math.abs(flat[row1 + i]),
        Math.abs(flat[row2 + i]),
        Math.abs(flat[row3 + i]),
      );
      if (maxSampledCoord > 2.0) break;
    }
  } else {
    for (let i = 0; i < boxes; i += stride) {
      const base = i * channels;
      maxSampledCoord = Math.max(
        maxSampledCoord,
        Math.abs(flat[base]),
        Math.abs(flat[base + 1]),
        Math.abs(flat[base + 2]),
        Math.abs(flat[base + 3]),
      );
      if (maxSampledCoord > 2.0) break;
    }
  }

  const rawHits = [];
  if (transposed) {
    for (let i = 0; i < boxes; i++) {
      let bestScore = -1;
      let bestClass = 0;
      for (let c = 0; c < numClasses; c++) {
        const s = flat[(4 + c) * boxes + i];
        if (s > bestScore) {
          bestScore = s;
          bestClass = c;
        }
      }
      if (bestScore >= minConfidence) {
        const cx = flat[i];
        const cy = flat[boxes + i];
        const bw = flat[2 * boxes + i];
        const bh = flat[3 * boxes + i];
        if (maxSampledCoord <= 2.0) {
          maxSampledCoord = Math.max(
            maxSampledCoord,
            Math.abs(cx),
            Math.abs(cy),
            Math.abs(bw),
            Math.abs(bh),
          );
        }
        rawHits.push({ cx, cy, bw, bh, bestClass, bestScore });
      }
    }
  } else {
    for (let i = 0; i < boxes; i++) {
      const base = i * channels;
      let bestScore = -1;
      let bestClass = 0;
      for (let c = 0; c < numClasses; c++) {
        const s = flat[base + 4 + c];
        if (s > bestScore) {
          bestScore = s;
          bestClass = c;
        }
      }
      if (bestScore >= minConfidence) {
        const cx = flat[base];
        const cy = flat[base + 1];
        const bw = flat[base + 2];
        const bh = flat[base + 3];
        if (maxSampledCoord <= 2.0) {
          maxSampledCoord = Math.max(
            maxSampledCoord,
            Math.abs(cx),
            Math.abs(cy),
            Math.abs(bw),
            Math.abs(bh),
          );
        }
        rawHits.push({ cx, cy, bw, bh, bestClass, bestScore });
      }
    }
  }

  const isNormalized = maxSampledCoord > 0 && maxSampledCoord <= 1.5;
  const candidates = [];

  for (let i = 0; i < rawHits.length; i++) {
    const h = rawHits[i];
    const cx = isNormalized ? h.cx * inputWidth : h.cx;
    const cy = isNormalized ? h.cy * inputHeight : h.cy;
    const bw = isNormalized ? h.bw * inputWidth : h.bw;
    const bh = isNormalized ? h.bh * inputHeight : h.bh;

    const box = mapBoxToOriginal({
      x1: cx - bw * 0.5,
      y1: cy - bh * 0.5,
      x2: cx + bw * 0.5,
      y2: cy + bh * 0.5,
      padX,
      padY,
      scale,
      imageWidth,
      imageHeight,
    });
    if (box.width > 0.5 && box.height > 0.5) {
      candidates.push({ box, classIndex: h.bestClass, score: h.bestScore });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, MAX_CACHED_CANDIDATES);
}

function clusterSymptomGrid(strengthGrid, gridW, gridH, width, height, greenRatio, classIndex, minTrigger = 0.24) {
  const cellW = width / gridW;
  const cellH = height / gridH;
  const visited = new Uint8Array(gridW * gridH);
  const queue = [];
  const out = [];

  for (let gy = 0; gy < gridH; gy++) {
    for (let gx = 0; gx < gridW; gx++) {
      const startIdx = gy * gridW + gx;
      if (visited[startIdx] !== 0 || strengthGrid[startIdx] < minTrigger) continue;

      visited[startIdx] = 1;
      queue.length = 0;
      queue.push(startIdx);

      let minGx = gx;
      let maxGx = gx;
      let minGy = gy;
      let maxGy = gy;
      let cellCount = 0;
      let sumStrength = 0;
      let peakStrength = 0;

      let head = 0;
      while (head < queue.length) {
        const curr = queue[head++];
        const cy = Math.floor(curr / gridW);
        const cx = curr % gridW;
        const s = strengthGrid[curr];

        cellCount++;
        sumStrength += s;
        if (s > peakStrength) peakStrength = s;

        if (cx < minGx) minGx = cx;
        if (cx > maxGx) maxGx = cx;
        if (cy < minGy) minGy = cy;
        if (cy > maxGy) maxGy = cy;

        for (let dy = -2; dy <= 2; dy++) {
          const ny = cy + dy;
          if (ny < 0 || ny >= gridH) continue;
          for (let dx = -2; dx <= 2; dx++) {
            if (dx === 0 && dy === 0) continue;
            if ((Math.abs(dx) === 2 || Math.abs(dy) === 2) && s < 0.45) continue;
            const nx = cx + dx;
            if (nx < 0 || nx >= gridW) continue;
            const nIdx = ny * gridW + nx;
            if (visited[nIdx] === 0 && strengthGrid[nIdx] >= minTrigger * 0.78) {
              visited[nIdx] = 1;
              queue.push(nIdx);
            }
          }
        }
      }

      if (cellCount < 2 && peakStrength < 0.68) continue;

      const spanFraction = ((maxGx - minGx + 1) * (maxGy - minGy + 1)) / (gridW * gridH);
      if (spanFraction > 0.55 && greenRatio < 0.08) continue;

      const padX = cellW * 0.45;
      const padY = cellH * 0.45;
      const left = clamp(minGx * cellW - padX, 0, width);
      const top = clamp(minGy * cellH - padY, 0, height);
      const right = clamp((maxGx + 1) * cellW + padX, 0, width);
      const bottom = clamp((maxGy + 1) * cellH + padY, 0, height);

      const boxW = right - left;
      const boxH = bottom - top;
      if (boxW < 5 || boxH < 5) continue;

      const meanStrength = sumStrength / cellCount;
      const sizeBoost = Math.min(0.14, cellCount * 0.008);
      const leafBoost = greenRatio >= 0.12 ? 0.08 : -0.08;
      const confidence = clamp(
        0.52 + peakStrength * 0.28 + meanStrength * 0.12 + sizeBoost + leafBoost,
        0.18,
        0.97,
      );

      out.push({
        box: { left, top, width: boxW, height: boxH },
        classIndex,
        score: Number(confidence.toFixed(3)),
      });

      if (boxW >= 20 && boxH >= 20) {
        const insetW = boxW * 0.12;
        const insetH = boxH * 0.12;
        out.push({
          box: {
            left: clamp(left + insetW, 0, width),
            top: clamp(top + insetH * 0.6, 0, height),
            width: Math.max(2, boxW - insetW * 0.5),
            height: Math.max(2, boxH - insetH),
          },
          classIndex,
          score: Number(clamp(confidence * 0.58, 0.08, 0.72).toFixed(3)),
        });
      }
    }
  }

  return out;
}

export function detectSpatialLesionsRgba(rgba, width, height) {
  if (width <= 0 || height <= 0 || !rgba || rgba.length < width * height * 4) {
    return [];
  }

  const gridW = Math.min(96, Math.max(24, Math.floor(width / 8)));
  const gridH = Math.min(96, Math.max(24, Math.floor(height / 8)));
  const cellW = width / gridW;
  const cellH = height / gridH;

  const rawSooty = new Float32Array(gridW * gridH);
  const yellowStrength = new Float32Array(gridW * gridH);
  const leafMask = new Uint8Array(gridW * gridH);
  let greenCells = 0;

  for (let gy = 0; gy < gridH; gy++) {
    const yStart = Math.floor(gy * cellH);
    const yEnd = Math.min(height, Math.ceil((gy + 1) * cellH));
    const stepY = Math.max(1, Math.floor((yEnd - yStart) / 3));

    for (let gx = 0; gx < gridW; gx++) {
      const xStart = Math.floor(gx * cellW);
      const xEnd = Math.min(width, Math.ceil((gx + 1) * cellW));
      const stepX = Math.max(1, Math.floor((xEnd - xStart) / 3));

      let maxSooty = 0;
      let maxYellow = 0;
      let hasFoliage = false;

      for (let py = yStart; py < yEnd; py += stepY) {
        for (let px = xStart; px < xEnd; px += stepX) {
          const offset = (py * width + px) * 4;
          const r = rgba[offset];
          const g = rgba[offset + 1];
          const b = rgba[offset + 2];

          if ((g > 72 && g - r > 14 && g - b > 10) || (g > 180 && r > 170 && b > 165)) {
            hasFoliage = true;
          }

          if (r >= 145 && g >= 125 && b <= 98 && r >= g * 0.84 && r + g - 2 * b > 125) {
            hasFoliage = true;
            const yScore = clamp(((r + g - 2 * b) - 120) / 190, 0, 1);
            if (yScore > maxYellow) maxYellow = yScore;
          }

          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          const maxCh = Math.max(r, g, b);
          const minCh = Math.min(r, g, b);
          const chroma = maxCh - minCh;
          if (luma >= 18 && luma <= 56 && chroma <= 28 && r >= b) {
            const sScore = clamp((60 - luma) / 38, 0, 1);
            if (sScore > maxSooty) maxSooty = sScore;
          }
        }
      }

      const idx = gy * gridW + gx;
      if (hasFoliage) {
        leafMask[idx] = 1;
        greenCells++;
      }
      rawSooty[idx] = maxSooty;
      yellowStrength[idx] = maxYellow;
    }
  }

  const sootyStrength = new Float32Array(gridW * gridH);
  for (let gy = 0; gy < gridH; gy++) {
    for (let gx = 0; gx < gridW; gx++) {
      const idx = gy * gridW + gx;
      if (rawSooty[idx] < 0.2) continue;

      let sidesWithFoliage = 0;
      const rayDirs = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
      for (let d = 0; d < rayDirs.length; d++) {
        const [dx, dy] = rayDirs[d];
        for (let step = 1; step <= 14; step += 2) {
          const nx = gx + dx * step;
          const ny = gy + dy * step;
          if (nx < 0 || nx >= gridW || ny < 0 || ny >= gridH) break;
          if (leafMask[ny * gridW + nx] === 1) {
            sidesWithFoliage++;
            break;
          }
        }
      }
      if (sidesWithFoliage >= 2) {
        sootyStrength[idx] = rawSooty[idx];
      }
    }
  }

  const greenRatio = greenCells / (gridW * gridH);
  const sootyCandidates = clusterSymptomGrid(
    sootyStrength,
    gridW,
    gridH,
    width,
    height,
    greenRatio,
    0,
    0.26,
  );
  const yellowCandidates = clusterSymptomGrid(
    yellowStrength,
    gridW,
    gridH,
    width,
    height,
    greenRatio,
    1,
    0.24,
  );

  const combined = [...sootyCandidates, ...yellowCandidates];
  combined.sort((a, b) => b.score - a.score);
  return combined.slice(0, MAX_CACHED_CANDIDATES);
}

// --- IndexedDB Persistence for Bundled & Custom `.onnx` Weights ---

let dbPromise = null;

function openModelDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported in this environment.'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

async function readIdbRecord(key) {
  try {
    const db = await openModelDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch (_) {
    return null;
  }
}

async function writeIdbRecord(key, record) {
  try {
    const db = await openModelDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    return true;
  } catch (_) {
    return false;
  }
}

async function deleteIdbRecord(key) {
  try {
    const db = await openModelDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (_) {}
}

let ortRuntimePromise = null;

async function loadOrtRuntime() {
  if (typeof window === 'undefined') {
    throw new Error('ONNX Runtime Web requires a browser environment.');
  }
  if (globalThis.ort) return globalThis.ort;
  if (ortRuntimePromise) return ortRuntimePromise;

  ortRuntimePromise = (async () => {
    const mod = await import(`${ORT_CDN}ort.wasm.min.mjs`);
    const ort = mod.default || mod;
    ort.env.wasm.wasmPaths = ORT_CDN;
    ort.env.wasm.numThreads = globalThis.crossOriginIsolated
      ? Math.min(4, navigator.hardwareConcurrency || 2)
      : 1;
    ort.env.wasm.simd = true;
    ort.env.wasm.proxy = false;
    ort.env.logLevel = 'warning';
    globalThis.ort = ort;
    return ort;
  })();

  try {
    return await ortRuntimePromise;
  } catch (err) {
    ortRuntimePromise = null;
    throw err;
  }
}

async function fetchLabelsFile() {
  if (typeof fetch !== 'function') return DEFAULT_LABELS;
  try {
    const res = await fetch('./assets/models/labels.txt');
    if (!res.ok) return DEFAULT_LABELS;
    const text = await res.text();
    if (text.trim().startsWith('<')) return DEFAULT_LABELS;
    const parsed = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    return parsed.length > 0 ? parsed : DEFAULT_LABELS;
  } catch (_) {
    return DEFAULT_LABELS;
  }
}

function isValidOnnxBytes(arrayBuffer) {
  if (!arrayBuffer || arrayBuffer.byteLength < 1024) return false;
  const head = new Uint8Array(arrayBuffer, 0, 4);
  return head[0] !== 0x3c;
}

/**
 * Inspects the trailing metadata bytes of an exported `.onnx` file to detect
 * Phase-2 fine-tuned `"rssi_sickness_v2"` calibration metadata if present.
 */
function parseEmbeddedOnnxCalibration(arrayBuffer) {
  if (typeof TextDecoder === 'undefined' || !arrayBuffer || arrayBuffer.byteLength < 512) {
    return null;
  }
  try {
    const tailOffset = Math.max(0, arrayBuffer.byteLength - 8192);
    const tailText = new TextDecoder('utf-8', { fatal: false }).decode(
      new Uint8Array(arrayBuffer, tailOffset),
    );
    const match = tailText.match(/\{"optimal_conf":\{[^}]+\},"schema":"rssi_sickness_v2"\}/);
    return match ? JSON.parse(match[0]) : null;
  } catch (_) {
    return null;
  }
}

function buildResultFromCache(cache, { confThreshold = 0.25, iouThreshold = 0.45 } = {}) {
  const above = [];
  for (let i = 0; i < cache.candidates.length; i++) {
    const c = cache.candidates[i];
    if (c.score < confThreshold) break;
    above.push(c);
  }

  const kept = cache.useWbf
    ? wbf(above, iouThreshold, 100, true, Boolean(cache.isTta))
    : nms(above, iouThreshold, 100, true);

  const detections = kept
    .filter((c) => c.score >= confThreshold)
    .map((c) => {
      const rawLabel = cache.labels[c.classIndex] || `class_${c.classIndex}`;
      const symptom = getSymptomMeta(rawLabel, c.classIndex, c.box);
      return {
        box: c.box,
        label: rawLabel,
        confidence: c.score,
        classIndex: c.classIndex,
        symptom,
        morphotype: symptom,
      };
    });

  return {
    detections,
    imageWidth: cache.width,
    imageHeight: cache.height,
    inferenceTimeMs: cache.inferenceTimeMs,
    engineMode: cache.engineMode || 'fallback',
    deepScan: Boolean(cache.isTta),
  };
}

function canvasToJpegBlob(source, srcW, srcH) {
  return new Promise((resolve, reject) => {
    const maxDim = 640;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const w = Math.max(1, Math.round(srcW * scale));
    const h = Math.max(1, Math.round(srcH * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').drawImage(source, 0, 0, w, h);
    c.toBlob(
      (blob) => (blob ? resolve({ blob, sentW: w, sentH: h }) : reject(new Error('JPEG encode failed'))),
      'image/jpeg',
      0.86,
    );
  });
}

export function createRssiDetector({ onStatusChange } = {}) {
  let cached = null;
  let ortApi = null;
  let ortSession = null;
  let reusableInputTensor = null;
  let labels = [...DEFAULT_LABELS];
  let customModelMeta = null;
  let embeddedCalibration = null;
  let bundledByteLength = 0;
  let colabUrl = '';
  let isInitializing = false;
  let inferQueue = Promise.resolve();

  function runSerialized(fn) {
    const next = inferQueue.then(fn, fn);
    inferQueue = next.catch(() => {});
    return next;
  }

  function getStatus() {
    if (ortSession) {
      const bundledMb = bundledByteLength
        ? `${(bundledByteLength / (1024 * 1024)).toFixed(1)} MB · `
        : '';
      const phaseTag = embeddedCalibration ? 'Phase-2 Fine-Tuned' : 'Calibrated WBF + TTA';
      return {
        mode: 'onnx',
        isFallback: false,
        hasCustomOnnx: Boolean(customModelMeta),
        modelName: customModelMeta
          ? `YOLOv8n · ${customModelMeta.name}`
          : `YOLOv8n ONNX · ${embeddedCalibration ? 'v2' : 'Active'}`,
        metaText: customModelMeta
          ? `Custom ONNX override: ${customModelMeta.name} (${(customModelMeta.byteLength / (1024 * 1024)).toFixed(1)} MB · ${phaseTag})`
          : `Bundled YOLOv8n: rssi_yolov8n.onnx (${bundledMb}640×640 WASM SIMD · ${phaseTag})`,
        labels,
      };
    }
    if (colabUrl) {
      return {
        mode: 'colab',
        isFallback: false,
        hasCustomOnnx: false,
        modelName: 'Colab GPU Tunnel · Active',
        metaText: `Connected to Colab YOLOv8n endpoint: ${colabUrl}`,
        labels,
      };
    }
    if (isInitializing) {
      return {
        mode: 'loading',
        isFallback: true,
        hasCustomOnnx: false,
        modelName: 'Loading YOLOv8n ONNX…',
        metaText: 'Initializing bundled YOLOv8n ONNX weights (640×640 WASM SIMD)…',
        labels,
      };
    }
    return {
      mode: 'fallback',
      isFallback: true,
      hasCustomOnnx: false,
      modelName: '2-Class Foliar CV Fallback',
      metaText: 'Running calibrated 2-class foliar sickness CV (sooty_mold, yellowing).',
      labels,
    };
  }

  function notify() {
    onStatusChange?.(getStatus());
  }

  function scheduleIdleWarmup(targetSession) {
    if (typeof window === 'undefined') return;
    const trigger = window.requestIdleCallback
      ? (cb) => window.requestIdleCallback(cb, { timeout: 1200 })
      : (cb) => setTimeout(cb, 80);

    trigger(() => {
      if (ortSession !== targetSession || !ortApi || !reusableInputTensor) return;
      runSerialized(async () => {
        if (ortSession !== targetSession || !reusableInputTensor) return;
        let outputs = null;
        try {
          const inputName = targetSession.inputNames[0];
          outputs = await targetSession.run({ [inputName]: reusableInputTensor });
        } catch (_) {
          // Warmup is strictly opportunistic
        } finally {
          if (outputs) {
            for (const key of Object.keys(outputs)) {
              outputs[key]?.dispose?.();
            }
          }
        }
      });
    });
  }

  async function compileOnnxSession(arrayBuffer, sourceMeta = null, ortPreloaded = null) {
    if (!isValidOnnxBytes(arrayBuffer)) {
      throw new Error('Invalid .onnx file (empty or non-binary payload).');
    }
    const ort = ortPreloaded || (await loadOrtRuntime());
    const session = await ort.InferenceSession.create(new Uint8Array(arrayBuffer), {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });

    const prevSession = ortSession;
    ortApi = ort;
    ortSession = session;
    reusableInputTensor = new ort.Tensor('float32', sharedNchwBuffer, [
      1,
      3,
      MODEL_SIZE,
      MODEL_SIZE,
    ]);
    customModelMeta = sourceMeta;
    embeddedCalibration = parseEmbeddedOnnxCalibration(arrayBuffer);
    if (!sourceMeta) {
      bundledByteLength = arrayBuffer.byteLength;
    }

    try {
      await prevSession?.release?.();
    } catch (_) {}

    isInitializing = false;
    notify();
    scheduleIdleWarmup(session);
  }

  function revalidateBundledCacheInBackground(cachedEtag, cachedLen) {
    if (typeof fetch !== 'function') return;
    fetch(BUNDLED_ONNX_URL, { method: 'HEAD' })
      .then(async (headRes) => {
        if (!headRes.ok) return;
        const remoteEtag = headRes.headers.get('etag') || '';
        const remoteLen = Number(headRes.headers.get('content-length') || 0);
        const changed =
          (remoteEtag && cachedEtag && remoteEtag !== cachedEtag) ||
          (remoteLen > 0 && cachedLen > 0 && remoteLen !== cachedLen);
        if (!changed) return;

        const fullRes = await fetch(BUNDLED_ONNX_URL, { cache: 'reload' });
        if (!fullRes.ok) return;
        const buf = await fullRes.arrayBuffer();
        if (!isValidOnnxBytes(buf)) return;
        await writeIdbRecord(IDB_BUNDLED_KEY, {
          buffer: buf,
          etag: fullRes.headers.get('etag') || '',
          byteLength: buf.byteLength,
          cachedAt: new Date().toISOString(),
        });
        if (!customModelMeta) {
          await compileOnnxSession(buf, null);
        }
      })
      .catch(() => {});
  }

  async function loadBundledOnnx(ortPromise = null) {
    const cachedBundled = await readIdbRecord(IDB_BUNDLED_KEY);
    if (cachedBundled?.buffer && isValidOnnxBytes(cachedBundled.buffer)) {
      try {
        const ort = ortPromise ? await ortPromise : null;
        await compileOnnxSession(cachedBundled.buffer, null, ort);
        revalidateBundledCacheInBackground(cachedBundled.etag || '', cachedBundled.byteLength || 0);
        return true;
      } catch (_) {
        await deleteIdbRecord(IDB_BUNDLED_KEY);
      }
    }

    if (typeof fetch !== 'function') return false;
    for (const candidatePath of [BUNDLED_ONNX_URL, './assets/models/best.onnx']) {
      try {
        const res = await fetch(candidatePath);
        if (!res.ok) continue;
        const buf = await res.arrayBuffer();
        if (!isValidOnnxBytes(buf)) continue;
        const ort = ortPromise ? await ortPromise : null;
        await compileOnnxSession(buf, null, ort);
        if (candidatePath === BUNDLED_ONNX_URL) {
          writeIdbRecord(IDB_BUNDLED_KEY, {
            buffer: buf,
            etag: res.headers.get('etag') || '',
            byteLength: buf.byteLength,
            cachedAt: new Date().toISOString(),
          });
        }
        return true;
      } catch (_) {}
    }
    return false;
  }

  async function init() {
    isInitializing = true;
    notify();

    const ortPromise = loadOrtRuntime().catch(() => null);
    const labelsPromise = fetchLabelsFile();
    const customPromise = readIdbRecord(IDB_CUSTOM_KEY);

    try {
      const savedUrl = localStorage.getItem('rssi_colab_url');
      if (savedUrl) colabUrl = savedUrl;
    } catch (_) {}

    labels = await labelsPromise;

    const savedCustom = await customPromise;
    if (savedCustom?.buffer && isValidOnnxBytes(savedCustom.buffer)) {
      try {
        const ort = await ortPromise;
        await compileOnnxSession(
          savedCustom.buffer,
          {
            name: savedCustom.name || 'best.onnx',
            byteLength: savedCustom.buffer.byteLength,
          },
          ort,
        );
        return getStatus();
      } catch (_) {
        await deleteIdbRecord(IDB_CUSTOM_KEY);
      }
    }

    const loadedBundled = await loadBundledOnnx(ortPromise);
    if (loadedBundled) {
      return getStatus();
    }

    isInitializing = false;
    notify();
    return getStatus();
  }

  async function loadModelBuffer(arrayBuffer, filename = 'best.onnx', { persist = true } = {}) {
    await compileOnnxSession(arrayBuffer, {
      name: filename,
      byteLength: arrayBuffer.byteLength,
    });
    if (persist) {
      await writeIdbRecord(IDB_CUSTOM_KEY, {
        name: filename,
        buffer: arrayBuffer,
        savedAt: new Date().toISOString(),
      });
    }
    return getStatus();
  }

  async function clearCustomModel() {
    isInitializing = true;
    customModelMeta = null;
    embeddedCalibration = null;
    await deleteIdbRecord(IDB_CUSTOM_KEY);
    const prev = ortSession;
    ortSession = null;
    reusableInputTensor = null;
    try {
      await prev?.release?.();
    } catch (_) {}
    notify();

    await loadBundledOnnx();
    isInitializing = false;
    notify();
    return getStatus();
  }

  async function connectColabEndpoint(rawUrl) {
    const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
    if (!trimmed) {
      colabUrl = '';
      try {
        localStorage.removeItem('rssi_colab_url');
      } catch (_) {}
      notify();
      return getStatus();
    }

    const parsed = new URL(trimmed);
    const base = `${parsed.origin}${parsed.pathname.replace(/\/predict$/i, '')}`;

    try {
      const res = await fetch(`${base}/health`, {
        headers: { 'ngrok-skip-browser-warning': '1' },
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.names && typeof data.names === 'object') {
          const ordered = Object.keys(data.names)
            .sort((a, b) => Number(a) - Number(b))
            .map((k) => data.names[k]);
          if (ordered.length > 0) labels = ordered;
        }
      }
    } catch (_) {}

    colabUrl = base;
    try {
      localStorage.setItem('rssi_colab_url', colabUrl);
    } catch (_) {}
    notify();
    return getStatus();
  }

  /**
   * Synchronous RGBA path preserved for fast zero-DOM unit tests.
   */
  function detectRgba(rgba, width, height, thresholds = {}) {
    const t0 = performance.now();
    const candidates = detectSpatialLesionsRgba(rgba, width, height);
    const inferenceTimeMs = Math.max(1, Math.round(performance.now() - t0));

    cached = {
      width,
      height,
      inferenceTimeMs,
      candidates,
      labels,
      engineMode: 'fallback',
      useWbf: false,
      isTta: false,
    };
    return buildResultFromCache(cached, thresholds);
  }

  /**
   * Primary async browser inference pipeline:
   * 1. Fine-tuned YOLOv8n ONNX Runtime Web (`640x640` letterbox -> optional 2-Pass TTA -> Foliar Chroma Calibration -> WBF)
   * 2. Live Google Colab GPU `/predict` tunnel
   * 3. 2-Class Spatial Foliar CV fallback
   */
  async function detect(sourceCanvas, thresholds = {}) {
    const width = sourceCanvas.width;
    const height = sourceCanvas.height;
    const deepScan = Boolean(thresholds.deepScan);

    if (ortSession && ortApi) {
      return runSerialized(async () => {
        const t0 = performance.now();
        const { scale, newW, padX, padY, rgba640 } = letterboxToNchw(
          sourceCanvas,
          width,
          height,
          sharedNchwBuffer,
        );
        const inputName = ortSession.inputNames[0];
        const outputName = ortSession.outputNames[0];

        let outputs0 = null;
        let outputs1 = null;
        try {
          outputs0 = await ortSession.run({ [inputName]: reusableInputTensor });
          const out0 = outputs0[outputName];
          const pass0 = extractYoloCandidates(out0.data, out0.dims, {
            minConfidence: CACHE_FLOOR_CONF,
            padX,
            padY,
            scale,
            inputWidth: MODEL_SIZE,
            inputHeight: MODEL_SIZE,
            imageWidth: width,
            imageHeight: height,
          }).map((c) => ({ ...c, pass: 0 }));

          let rawCombined = pass0;

          if (deepScan) {
            flipNchwHorizontalInPlace(sharedNchwBuffer, MODEL_SIZE);
            outputs1 = await ortSession.run({ [inputName]: reusableInputTensor });
            const out1 = outputs1[outputName];
            const padXFlipped = MODEL_SIZE - newW - padX;
            const pass1 = extractYoloCandidates(out1.data, out1.dims, {
              minConfidence: CACHE_FLOOR_CONF,
              padX: padXFlipped,
              padY,
              scale,
              inputWidth: MODEL_SIZE,
              inputHeight: MODEL_SIZE,
              imageWidth: width,
              imageHeight: height,
            }).map((c) => ({
              box: {
                left: clamp(width - (c.box.left + c.box.width), 0, width),
                top: c.box.top,
                width: c.box.width,
                height: c.box.height,
              },
              classIndex: c.classIndex,
              score: c.score,
              pass: 1,
            }));
            rawCombined = [...pass0, ...pass1];
          }

          const candidates = calibrateNeuralCandidates(rawCombined, rgba640, {
            padX,
            padY,
            scale,
            imageWidth: width,
            imageHeight: height,
            isPhase2TightBoxes: Boolean(embeddedCalibration),
          });

          const inferenceTimeMs = Math.max(1, Math.round(performance.now() - t0));

          cached = {
            width,
            height,
            inferenceTimeMs,
            candidates,
            labels,
            engineMode: 'onnx',
            useWbf: true,
            isTta: deepScan,
          };
          return buildResultFromCache(cached, thresholds);
        } finally {
          if (outputs0) {
            for (const key of Object.keys(outputs0)) outputs0[key]?.dispose?.();
          }
          if (outputs1) {
            for (const key of Object.keys(outputs1)) outputs1[key]?.dispose?.();
          }
        }
      });
    }

    if (colabUrl) {
      const t0 = performance.now();
      const { blob, sentW, sentH } = await canvasToJpegBlob(sourceCanvas, width, height);
      const form = new FormData();
      form.append('file', blob, 'leaf.jpg');

      const res = await fetch(`${colabUrl}/predict?conf=${CACHE_FLOOR_CONF}`, {
        method: 'POST',
        headers: { 'ngrok-skip-browser-warning': '1' },
        body: form,
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        throw new Error(`Colab endpoint returned HTTP ${res.status}`);
      }
      const payload = await res.json();
      const sx = width / (payload.imageWidth || sentW);
      const sy = height / (payload.imageHeight || sentH);

      const candidates = (payload.candidates || [])
        .map((c) => ({
          box: {
            left: clamp(c.left * sx, 0, width),
            top: clamp(c.top * sy, 0, height),
            width: clamp(c.width * sx, 0, width),
            height: clamp(c.height * sy, 0, height),
          },
          classIndex: Number(c.classIndex ?? 0),
          score: Number(c.score ?? 0),
        }))
        .filter((c) => c.score >= CACHE_FLOOR_CONF && c.box.width > 0.5 && c.box.height > 0.5)
        .sort((a, b) => b.score - a.score)
        .slice(0, MAX_CACHED_CANDIDATES);

      const inferenceTimeMs = Math.max(1, Math.round(performance.now() - t0));
      cached = {
        width,
        height,
        inferenceTimeMs,
        candidates,
        labels,
        engineMode: 'colab',
        useWbf: true,
        isTta: false,
      };
      return buildResultFromCache(cached, thresholds);
    }

    const ctx = sourceCanvas.getContext('2d', { willReadFrequently: true });
    const rgba = ctx.getImageData(0, 0, width, height).data;
    return detectRgba(rgba, width, height, thresholds);
  }

  function restoreCache(savedCache, thresholds = {}) {
    if (!savedCache) return null;
    cached = savedCache;
    return buildResultFromCache(cached, thresholds);
  }

  function exportCacheSnapshot() {
    return cached ? { ...cached } : null;
  }

  function reapplyThresholds(thresholds = {}) {
    if (!cached) return null;
    return buildResultFromCache(cached, thresholds);
  }

  return {
    get modelName() {
      return getStatus().modelName;
    },
    get isFallback() {
      return getStatus().isFallback;
    },
    getStatus,
    init,
    loadModelBuffer,
    clearCustomModel,
    connectColabEndpoint,
    detect,
    detectRgba,
    reapplyThresholds,
    exportCacheSnapshot,
    restoreCache,
  };
}
