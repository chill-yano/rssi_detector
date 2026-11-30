import { getSymptomMeta } from './assessment.js';

export const DEFAULT_LABELS = ['sooty_mold', 'yellowing'];

const MODEL_SIZE = 640;
const PLANE_SIZE = MODEL_SIZE * MODEL_SIZE;
const INV_255 = 1 / 255;
const CACHE_FLOOR_CONF = 0.04;
const MAX_CACHED_CANDIDATES = 400;
const ORT_CDN = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/';
const BUNDLED_ONNX_URL = './assets/models/rssi_yolov8n.onnx';
const IDB_NAME = 'rssi_yolov8n_store_v1';
const IDB_STORE = 'onnx_models';
const IDB_CUSTOM_KEY = 'active_yolov8n_onnx';
const IDB_BUNDLED_KEY = 'bundled_yolov8n_onnx';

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
    throw new Error('Canvas unavailable for 640x640 letterboxing.');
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
 * Shared colorimetric pixel classifier with explicit YCrCb dermal/skin rejection
 * so hands/fingers holding sugarcane leaves are never misclassified as leaf yellowing.
 */
export function classifyFoliarPixel(r, g, b) {
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const isSkin =
    (cr >= 133 && cr <= 182 && cb >= 74 && cb <= 132 && r > g + 14 && g > b) ||
    (r > 95 && r > g * 1.18 && g > b * 1.12 && r - b > 35);

  if (isSkin) {
    return { isSkin: true, isGreen: false, isChlorotic: false, isSooty: false, yellowScore: 0, sootyScore: 0 };
  }

  const exg = 2 * g - r - b;
  const yellowIndex = r + g - 2 * b;
  const isGreen = (g >= 65 && exg >= 16) || (g >= 165 && r >= 150 && exg >= 6);
  const isChlorotic =
    r >= 112 &&
    g >= 96 &&
    b <= 134 &&
    b <= g * 0.85 &&
    yellowIndex >= 68 &&
    g >= r * 0.74 &&
    r <= g * 1.26;

  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  const isSooty = luma >= 18 && luma <= 64 && chroma <= 28 && g <= r + 4 && r >= b - 4;

  return {
    isSkin: false,
    isGreen,
    isChlorotic,
    isSooty,
    yellowScore: isChlorotic ? clamp((yellowIndex - 65) / 185, 0, 1) : 0,
    sootyScore: isSooty ? clamp((66 - luma) / 44, 0, 1) : 0,
  };
}

export function letterboxToNchw(source, srcW, srcH, out = sharedNchwBuffer) {
  const ctx = getLetterboxContext();
  const scale = Math.min(MODEL_SIZE / srcW, MODEL_SIZE / srcH);
  const newW = Math.max(1, Math.round(srcW * scale));
  const newH = Math.max(1, Math.round(srcH * scale));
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

function mapBoxToOriginal({ x1, y1, x2, y2, padX, padY, scale, imageWidth, imageHeight }) {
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

/**
 * Class-Aware Weighted Box Fusion (`wbf`) — blends overlapping detections
 * (and 2-pass TTA predictions) smoothly without greedy NMS edge jitter.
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
      clusters.push({
        classIndex: cand.classIndex,
        box: { ...cand.box },
        sumW: w,
        wx1: cand.box.left * w,
        wy1: cand.box.top * w,
        wx2: (cand.box.left + cand.box.width) * w,
        wy2: (cand.box.top + cand.box.height) * w,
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
 * Connected-component Leaf-vs-Skin refiner over `640x640` letterbox RGBA:
 * - Excludes human skin/hands (`YCrCb`), soil, and off-leaf background shadows.
 * - Snaps wide `yellowing` boxes tightly onto connected chlorotic leaf clusters
 *   so hand-held field photos wrap only the sick sugarcane blade, never fingers.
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

    const gw = Math.min(40, Math.max(10, Math.round(bw / 12)));
    const gh = Math.min(40, Math.max(10, Math.round(bh / 12)));
    const total = gw * gh;
    const greenGrid = new Uint8Array(total);
    const chlorGrid = new Uint8Array(total);

    let greenCount = 0;
    let chloroticCount = 0;
    let skinCount = 0;
    let darkSootCount = 0;

    for (let gy = 0; gy < gh; gy++) {
      const py = Math.min(MODEL_SIZE - 1, Math.max(0, Math.floor(y1 + ((gy + 0.5) * bh) / gh)));
      for (let gx = 0; gx < gw; gx++) {
        const px = Math.min(MODEL_SIZE - 1, Math.max(0, Math.floor(x1 + ((gx + 0.5) * bw) / gw)));
        const off = (py * MODEL_SIZE + px) * 4;
        const cls = classifyFoliarPixel(rgba640[off], rgba640[off + 1], rgba640[off + 2]);
        const cellIdx = gy * gw + gx;
        if (cls.isSkin) {
          skinCount++;
          continue;
        }
        if (cls.isGreen) {
          greenGrid[cellIdx] = 1;
          greenCount++;
        }
        if (cls.isChlorotic) {
          chlorGrid[cellIdx] = 1;
          chloroticCount++;
        }
        if (cls.isSooty) {
          darkSootCount++;
        }
      }
    }

    const foliarRatio = (greenCount + chloroticCount) / total;
    const skinRatio = skinCount / total;
    const sootRatio = darkSootCount / total;
    let score = c.score;

    if (c.classIndex === 0) {
      let ringTotal = 0;
      let ringFoliar = 0;
      const ringPad = 14;
      for (let t = 0; t < 12; t++) {
        const frac = (t + 0.5) / 12;
        const probes = [
          [x1 + frac * bw, y1 - ringPad],
          [x1 + frac * bw, y2 + ringPad],
          [x1 - ringPad, y1 + frac * bh],
          [x2 + ringPad, y1 + frac * bh],
        ];
        for (let k = 0; k < 4; k++) {
          const rx = Math.round(probes[k][0]);
          const ry = Math.round(probes[k][1]);
          if (rx < lxMin || rx >= lxMax || ry < lyMin || ry >= lyMax) continue;
          ringTotal++;
          const off = (ry * MODEL_SIZE + rx) * 4;
          const p = classifyFoliarPixel(rgba640[off], rgba640[off + 1], rgba640[off + 2]);
          if (p.isGreen || p.isChlorotic) ringFoliar++;
        }
      }
      const ringRatio = ringTotal > 0 ? ringFoliar / ringTotal : foliarRatio;

      if (ringRatio < 0.12 && foliarRatio < 0.10) {
        score *= 0.25;
      } else if (!isPhase2TightBoxes && sootRatio >= 0.10 && (ringRatio >= 0.18 || foliarRatio >= 0.16)) {
        score = clamp(Math.pow(score, 0.78) * 1.14, 0, 0.99);
      }

      if (score >= CACHE_FLOOR_CONF) {
        calibrated.push({ ...c, score: Number(score.toFixed(4)) });
      }
      continue;
    }

    // Class 1 (`yellowing`): reject pure skin/non-leaf boxes & snap wide/hand-overlapping boxes onto leaf clusters
    if (chloroticCount === 0 && (foliarRatio < 0.18 || skinRatio >= 0.15)) {
      score *= 0.20;
      if (score >= CACHE_FLOOR_CONF) {
        calibrated.push({ ...c, score: Number(score.toFixed(4)) });
      }
      continue;
    }

    const areaFrac = (bw * bh) / activeArea;
    const needsLeafSnap =
      (!isPhase2TightBoxes && areaFrac >= 0.26) || skinRatio >= 0.08;

    if (!needsLeafSnap) {
      calibrated.push({ ...c, score: Number(score.toFixed(4)) });
      continue;
    }

    if (chloroticCount === 0) {
      score *= 0.28;
      if (score >= CACHE_FLOOR_CONF) {
        calibrated.push({ ...c, score: Number(score.toFixed(4)) });
      }
      continue;
    }

    // Connected-component clustering of non-skin chlorotic cells attached to green leaf tissue
    const visited = new Uint8Array(total);
    const queue = [];
    const requireNearGreen = greenCount >= Math.max(4, Math.round(total * 0.02));
    const validClusters = [];

    for (let sy = 0; sy < gh; sy++) {
      for (let sx = 0; sx < gw; sx++) {
        const sIdx = sy * gw + sx;
        if (!chlorGrid[sIdx] || visited[sIdx]) continue;
        visited[sIdx] = 1;
        queue.length = 0;
        queue.push(sIdx);

        let minCx = sx;
        let maxCx = sx;
        let minCy = sy;
        let maxCy = sy;
        let count = 0;
        let nearGreen = !requireNearGreen;

        let head = 0;
        while (head < queue.length) {
          const curr = queue[head++];
          const cy = Math.floor(curr / gw);
          const cx = curr % gw;
          count++;
          if (cx < minCx) minCx = cx;
          if (cx > maxCx) maxCx = cx;
          if (cy < minCy) minCy = cy;
          if (cy > maxCy) maxCy = cy;

          for (let dy = -2; dy <= 2; dy++) {
            const ny = cy + dy;
            if (ny < 0 || ny >= gh) continue;
            for (let dx = -2; dx <= 2; dx++) {
              const nx = cx + dx;
              if (nx < 0 || nx >= gw) continue;
              const nIdx = ny * gw + nx;
              if (greenGrid[nIdx]) nearGreen = true;
              if (chlorGrid[nIdx] && !visited[nIdx]) {
                visited[nIdx] = 1;
                queue.push(nIdx);
              }
            }
          }
        }

        if (nearGreen && count >= (requireNearGreen ? 2 : Math.max(6, Math.round(total * 0.02)))) {
          validClusters.push({ minCx, maxCx, minCy, maxCy, count });
        }
      }
    }

    if (validClusters.length === 0) {
      score *= 0.25;
      if (score >= CACHE_FLOOR_CONF) {
        calibrated.push({ ...c, score: Number(score.toFixed(4)) });
      }
      continue;
    }

    validClusters.sort((a, b) => b.count - a.count);
    const cellW = bw / gw;
    const cellH = bh / gh;

    for (let k = 0; k < Math.min(2, validClusters.length); k++) {
      const cl = validClusters[k];
      if (k > 0 && cl.count < validClusters[0].count * 0.22) break;
      const rawX1 = x1 + cl.minCx * cellW;
      const rawX2 = x1 + (cl.maxCx + 1) * cellW;
      const rawY1 = y1 + cl.minCy * cellH;
      const rawY2 = y1 + (cl.maxCy + 1) * cellH;
      const padBx = Math.max(6, (rawX2 - rawX1) * 0.08);
      const padBy = Math.max(6, (rawY2 - rawY1) * 0.06);

      const snappedBox = mapBoxToOriginal({
        x1: rawX1 - padBx,
        y1: rawY1 - padBy,
        x2: rawX2 + padBx,
        y2: rawY2 + padBy,
        padX,
        padY,
        scale,
        imageWidth,
        imageHeight,
      });
      const subScore = k === 0 ? score : score * 0.88;
      if (subScore >= CACHE_FLOOR_CONF && snappedBox.width > 2 && snappedBox.height > 2) {
        calibrated.push({ ...c, box: snappedBox, score: Number(subScore.toFixed(4)) });
      }
    }
  }

  calibrated.sort((a, b) => b.score - a.score);
  return calibrated.slice(0, MAX_CACHED_CANDIDATES);
}

/**
 * Parses YOLOv8 output tensors (`[1, maxDet, 6]`, `[1, 4+C, 8400]`, or `[1, 8400, 4+C]`)
 * using unified stride indexing.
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

  if (outputShape[2] === 6 && outputShape[1] <= 1000 && outputShape[1] !== expectedAnchors) {
    const n = outputShape[1];
    let maxCoord = 0;
    for (let i = 0; i < n; i++) {
      const base = i * 6;
      if (flat[base + 4] < minConfidence) continue;
      for (let k = 0; k < 4; k++) maxCoord = Math.max(maxCoord, Math.abs(flat[base + k]));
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
        const cx = x1, cy = y1, w = x2, h = y2;
        x1 = cx - w * 0.5;
        y1 = cy - h * 0.5;
        x2 = cx + w * 0.5;
        y2 = cy + h * 0.5;
      }
      if (isNormalized) {
        x1 *= inputWidth; y1 *= inputHeight; x2 *= inputWidth; y2 *= inputHeight;
      }
      const box = mapBoxToOriginal({ x1, y1, x2, y2, padX, padY, scale, imageWidth, imageHeight });
      if (box.width > 0.5 && box.height > 0.5) out.push({ box, classIndex, score });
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

  const sBox = transposed ? 1 : channels;
  const sChan = transposed ? boxes : 1;

  let maxSampledCoord = 0;
  const sampleStep = Math.max(1, Math.floor(boxes / 64));
  for (let i = 0; i < boxes; i += sampleStep) {
    const base = i * sBox;
    maxSampledCoord = Math.max(
      maxSampledCoord,
      Math.abs(flat[base]),
      Math.abs(flat[base + sChan]),
      Math.abs(flat[base + 2 * sChan]),
      Math.abs(flat[base + 3 * sChan]),
    );
    if (maxSampledCoord > 2.0) break;
  }

  const rawHits = [];
  for (let i = 0; i < boxes; i++) {
    const base = i * sBox;
    let bestScore = -1;
    let bestClass = 0;
    for (let c = 0; c < numClasses; c++) {
      const s = flat[base + (4 + c) * sChan];
      if (s > bestScore) {
        bestScore = s;
        bestClass = c;
      }
    }
    if (bestScore >= minConfidence) {
      const cx = flat[base];
      const cy = flat[base + sChan];
      const bw = flat[base + 2 * sChan];
      const bh = flat[base + 3 * sChan];
      if (maxSampledCoord <= 2.0) {
        maxSampledCoord = Math.max(maxSampledCoord, Math.abs(cx), Math.abs(cy), Math.abs(bw), Math.abs(bh));
      }
      rawHits.push({ cx, cy, bw, bh, bestClass, bestScore });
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

      let minGx = gx, maxGx = gx, minGy = gy, maxGy = gy;
      let cellCount = 0, sumStrength = 0, peakStrength = 0;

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
      const confidence = clamp(
        0.52 + peakStrength * 0.28 + meanStrength * 0.12 + Math.min(0.14, cellCount * 0.008) + (greenRatio >= 0.12 ? 0.08 : -0.08),
        0.18,
        0.97,
      );

      out.push({
        box: { left, top, width: boxW, height: boxH },
        classIndex,
        score: Number(confidence.toFixed(3)),
      });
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
          const p = classifyFoliarPixel(rgba[offset], rgba[offset + 1], rgba[offset + 2]);
          if (p.isGreen || p.isChlorotic) hasFoliage = true;
          if (p.yellowScore > maxYellow) maxYellow = p.yellowScore;
          if (p.sootyScore > maxSooty) maxSooty = p.sootyScore;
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
  const rayDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (let gy = 0; gy < gridH; gy++) {
    for (let gx = 0; gx < gridW; gx++) {
      const idx = gy * gridW + gx;
      if (rawSooty[idx] < 0.2) continue;
      let sidesWithFoliage = 0;
      for (let d = 0; d < 4; d++) {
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
      if (sidesWithFoliage >= 3) sootyStrength[idx] = rawSooty[idx];
    }
  }

  const greenRatio = greenCells / (gridW * gridH);
  const combined = [
    ...clusterSymptomGrid(sootyStrength, gridW, gridH, width, height, greenRatio, 0, 0.26),
    ...clusterSymptomGrid(yellowStrength, gridW, gridH, width, height, greenRatio, 1, 0.24),
  ];
  combined.sort((a, b) => b.score - a.score);
  return combined.slice(0, MAX_CACHED_CANDIDATES);
}

// --- IndexedDB Persistence for Bundled & Custom `.onnx` Weights ---

let dbPromise = null;

function openModelDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE);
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
      const req = db.transaction(IDB_STORE, 'readonly').objectStore(IDB_STORE).get(key);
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
  if (typeof window === 'undefined') throw new Error('Browser environment required.');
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
    const parsed = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    return parsed.length > 0 ? parsed : DEFAULT_LABELS;
  } catch (_) {
    return DEFAULT_LABELS;
  }
}

function isValidOnnxBytes(arrayBuffer) {
  if (!arrayBuffer || arrayBuffer.byteLength < 1024) return false;
  return new Uint8Array(arrayBuffer, 0, 1)[0] !== 0x3c;
}

function parseEmbeddedOnnxCalibration(arrayBuffer) {
  if (typeof TextDecoder === 'undefined' || !arrayBuffer || arrayBuffer.byteLength < 512) {
    return null;
  }
  try {
    const tailOffset = Math.max(0, arrayBuffer.byteLength - 8192);
    const tailText = new TextDecoder('utf-8', { fatal: false }).decode(
      new Uint8Array(arrayBuffer, tailOffset),
    );
    const match = tailText.match(/\{"optimal_conf":\{[^}]+\},"schema":"rssi_sickness_v[23]"\}/);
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

  const kept = wbf(above, iouThreshold, 100, true, Boolean(cache.isTta));
  const detections = kept
    .filter((c) => c.score >= confThreshold)
    .map((c) => {
      const rawLabel = cache.labels[c.classIndex] || `class_${c.classIndex}`;
      return {
        box: c.box,
        label: rawLabel,
        confidence: c.score,
        classIndex: c.classIndex,
        symptom: getSymptomMeta(rawLabel, c.classIndex),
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
    const ctx = getLetterboxContext();
    ctx.clearRect(0, 0, MODEL_SIZE, MODEL_SIZE);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').drawImage(source, 0, 0, w, h);
    c.toBlob(
      (blob) => {
        c.width = 0;
        c.height = 0;
        return blob ? resolve({ blob, sentW: w, sentH: h }) : reject(new Error('JPEG encode failed'));
      },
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
      const mb = bundledByteLength ? `${(bundledByteLength / (1024 * 1024)).toFixed(1)} MB · ` : '';
      return {
        mode: 'onnx',
        isFallback: false,
        hasCustomOnnx: Boolean(customModelMeta),
        modelName: customModelMeta ? `Custom Model (${customModelMeta.name})` : 'On-Device AI Ready',
        metaText: customModelMeta
          ? `Using custom model: ${customModelMeta.name}`
          : `Built-in YOLOv8n leaf model active (${mb}works offline)`,
        labels,
      };
    }
    if (colabUrl) {
      return {
        mode: 'colab',
        isFallback: false,
        hasCustomOnnx: false,
        modelName: 'Colab Cloud GPU Connected',
        metaText: `Connected to ${colabUrl}`,
        labels,
      };
    }
    if (isInitializing) {
      return {
        mode: 'loading',
        isFallback: true,
        hasCustomOnnx: false,
        modelName: 'Starting scanner…',
        metaText: 'Loading built-in leaf detection model…',
        labels,
      };
    }
    return {
      mode: 'fallback',
      isFallback: true,
      hasCustomOnnx: false,
      modelName: 'Color Leaf Scanner Active',
      metaText: 'Using offline color leaf analysis.',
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
          outputs = await targetSession.run({ [targetSession.inputNames[0]]: reusableInputTensor });
        } catch (_) {
        } finally {
          if (outputs) for (const k of Object.keys(outputs)) outputs[k]?.dispose?.();
        }
      });
    });
  }

  async function compileOnnxSession(arrayBuffer, sourceMeta = null, ortPreloaded = null) {
    if (!isValidOnnxBytes(arrayBuffer)) {
      throw new Error('Invalid .onnx model file.');
    }
    const ort = ortPreloaded || (await loadOrtRuntime());
    const session = await ort.InferenceSession.create(new Uint8Array(arrayBuffer), {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });

    const prevSession = ortSession;
    ortApi = ort;
    ortSession = session;
    reusableInputTensor = new ort.Tensor('float32', sharedNchwBuffer, [1, 3, MODEL_SIZE, MODEL_SIZE]);
    customModelMeta = sourceMeta;
    embeddedCalibration = parseEmbeddedOnnxCalibration(arrayBuffer);
    if (!sourceMeta) bundledByteLength = arrayBuffer.byteLength;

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
        });
        if (!customModelMeta) await compileOnnxSession(buf, null);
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
          { name: savedCustom.name || 'best.onnx', byteLength: savedCustom.buffer.byteLength },
          ort,
        );
        return getStatus();
      } catch (_) {
        await deleteIdbRecord(IDB_CUSTOM_KEY);
      }
    }

    if (await loadBundledOnnx(ortPromise)) return getStatus();

    isInitializing = false;
    notify();
    return getStatus();
  }

  async function loadModelBuffer(arrayBuffer, filename = 'best.onnx', { persist = true } = {}) {
    await compileOnnxSession(arrayBuffer, { name: filename, byteLength: arrayBuffer.byteLength });
    if (persist) {
      await writeIdbRecord(IDB_CUSTOM_KEY, { name: filename, buffer: arrayBuffer });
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

  function detectRgba(rgba, width, height, thresholds = {}) {
    const t0 = performance.now();
    const candidates = detectSpatialLesionsRgba(rgba, width, height);
    cached = {
      width,
      height,
      inferenceTimeMs: Math.max(1, Math.round(performance.now() - t0)),
      candidates,
      labels,
      engineMode: 'fallback',
      isTta: false,
    };
    return buildResultFromCache(cached, thresholds);
  }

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
            const pass1 = extractYoloCandidates(out1.data, out1.dims, {
              minConfidence: CACHE_FLOOR_CONF,
              padX: MODEL_SIZE - newW - padX,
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

          cached = {
            width,
            height,
            inferenceTimeMs: Math.max(1, Math.round(performance.now() - t0)),
            candidates,
            labels,
            engineMode: 'onnx',
            isTta: deepScan,
          };
          return buildResultFromCache(cached, thresholds);
        } finally {
          if (outputs0) for (const k of Object.keys(outputs0)) outputs0[k]?.dispose?.();
          if (outputs1) for (const k of Object.keys(outputs1)) outputs1[k]?.dispose?.();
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
      if (!res.ok) throw new Error(`Colab endpoint returned HTTP ${res.status}`);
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

      cached = {
        width,
        height,
        inferenceTimeMs: Math.max(1, Math.round(performance.now() - t0)),
        candidates,
        labels,
        engineMode: 'colab',
        isTta: false,
      };
      return buildResultFromCache(cached, thresholds);
    }

    const rgba = sourceCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, width, height).data;
    return detectRgba(rgba, width, height, thresholds);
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
    reapplyThresholds(thresholds = {}) {
      return cached ? buildResultFromCache(cached, thresholds) : null;
    },
    exportCacheSnapshot() {
      return cached ? { ...cached } : null;
    },
    restoreCache(savedCache, thresholds = {}) {
      if (!savedCache) return null;
      cached = savedCache;
      return buildResultFromCache(cached, thresholds);
    },
  };
}
