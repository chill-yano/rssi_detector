import { getSymptomMeta } from './assessment.js';

export const DEFAULT_LABELS = ['sooty_mold', 'yellowing', 'rssi_scale'];

const MODEL_SIZE = 640;
const PLANE_SIZE = MODEL_SIZE * MODEL_SIZE;
const INV_255 = 1 / 255;
const CACHE_FLOOR_CONF = 0.04;
const MAX_CACHED_CANDIDATES = 400;
const MAX_DETECTIONS = 12;
const ORT_CDN_BASES = [
  'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/',
  'https://unpkg.com/onnxruntime-web@1.20.1/dist/',
  'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.20.1/',
];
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
 * Shared colorimetric pixel classifier with chlorophyll saturation physics,
 * artificial blue/RGB screen rejection, and BT.601 YCrCb human-skin rejection.
 */
export function classifyFoliarPixel(r, g, b) {
  const maxCh = r > g ? (r > b ? r : b) : g > b ? g : b;
  const minCh = r < g ? (r < b ? r : b) : g < b ? g : b;
  const chroma = maxCh - minCh;
  const sat = maxCh > 0 ? chroma / maxCh : 0;
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;

  // Reject artificial blue/cyan/violet screens, LED backlights, and cold blue plastics
  const isArtificialCool = b >= 75 && b > g + 14 && (b > r + 12 || g > r + 20);
  if (isArtificialCool) {
    return {
      isSkin: false,
      isArtificialCool: true,
      isGreen: false,
      isWaxyLeaf: false,
      isGreenShadow: false,
      isChlorotic: false,
      isSooty: false,
      isAbyss: false,
      yellowScore: 0,
      sootyScore: 0,
    };
  }

  // Reject human skin, hands, warm wood, dry harvested stalk rind, dead tan straw, and brown scale shells
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const exg = 2 * g - r - b;
  const yellowIndex = r + g - 2 * b;

  const isSkin =
    (cr >= 133 && cr <= 182 && cb >= 74 && cb <= 132 && r > g + 14 && g >= b) ||
    (r > 90 && r > g * 1.16 && g > b * 1.08 && r - b > 32) ||
    (r >= 85 && r >= g && g >= b && b > g * 0.58 && sat >= 0.14 && sat < 0.46 && exg < 14);

  if (isSkin) {
    return {
      isSkin: true,
      isArtificialCool: false,
      isGreen: false,
      isWaxyLeaf: false,
      isGreenShadow: false,
      isChlorotic: false,
      isSooty: false,
      isAbyss: false,
      yellowScore: 0,
      sootyScore: 0,
    };
  }

  // True chlorophyll green lamina (requires chromatic saturation + red & blue absorption)
  const isGreen =
    g >= 48 &&
    exg >= 18 &&
    sat >= 0.18 &&
    g >= r * 1.10 &&
    g >= b * 1.16;

  // Pale sage / white-waxy RSSI scale-encrusted live sugarcane leaf blade (strictly green-dominant)
  const isWaxyLeaf =
    !isGreen &&
    luma >= 115 &&
    exg >= 14 &&
    g > r + 3 &&
    g >= b + 10 &&
    sat >= 0.07 &&
    sat <= 0.26;

  // Shaded green foliage / inter-leaf green canopy shadow (chlorophyll bounce G > R, never black mold)
  const isGreenShadow = !isGreen && !isWaxyLeaf && luma < 72 && g > r + 1 && exg >= 4;

  // True carotenoid leaf yellowing (strong blue absorption; excludes tan stalks, dead straw & scale shells)
  const isChlorotic =
    !isGreen &&
    !isWaxyLeaf &&
    r >= 116 &&
    g >= 100 &&
    b <= 118 &&
    b <= g * 0.58 &&
    yellowIndex >= 110 &&
    sat >= 0.36 &&
    g >= r * 0.80 &&
    r <= g * 1.20;

  // Carbonaceous charcoal/black sooty mold crust (never green-bounced canopy shadow or pitch-black void)
  const isSooty =
    !isGreenShadow &&
    luma >= 16 &&
    luma <= 52 &&
    chroma <= 20 &&
    sat <= 0.30 &&
    g <= r + 1 &&
    exg <= 3 &&
    b <= g + 4 &&
    b <= r + 4;

  return {
    isSkin: false,
    isArtificialCool: false,
    isGreen,
    isWaxyLeaf,
    isGreenShadow,
    isChlorotic,
    isSooty,
    isAbyss: luma < 16,
    yellowScore: isChlorotic ? clamp((yellowIndex - 104) / 180, 0, 1) : 0,
    sootyScore: isSooty ? clamp((54 - luma) / 38, 0, 1) : 0,
  };
}

const OOD_GRID = 72;
const sharedOodFoliar = new Uint8Array(OOD_GRID * OOD_GRID);
const sharedOodVisited = new Uint8Array(OOD_GRID * OOD_GRID);
const sharedOodQueue = new Int32Array(OOD_GRID * OOD_GRID);

/**
 * Fast (<1ms) Sugarcane Leaf Presence & Out-of-Distribution (OOD) Gate.
 * Rejects laptops, keyboards, indoor objects, hands/faces alone, yellow mugs/notes,
 * and dark rooms while passing narrow hand-held leaves & heavy RSSI symptom leaves.
 */
export function analyzeLeafPresence(rgba, width, height, bounds = null) {
  if (!rgba || width < 16 || height < 16) {
    return { isLeaf: false, foliarRatio: 0, greenRatio: 0, reason: 'no_sugarcane_leaf' };
  }

  const x0 = bounds ? clamp(Math.floor(bounds.x1), 0, width - 1) : 0;
  const y0 = bounds ? clamp(Math.floor(bounds.y1), 0, height - 1) : 0;
  const x1 = bounds ? clamp(Math.ceil(bounds.x2), x0 + 1, width) : width;
  const y1 = bounds ? clamp(Math.ceil(bounds.y2), y0 + 1, height) : height;
  const activeW = x1 - x0;
  const activeH = y1 - y0;
  if (activeW < 16 || activeH < 16) {
    return { isLeaf: false, foliarRatio: 0, greenRatio: 0, reason: 'no_sugarcane_leaf' };
  }

  const gw = OOD_GRID;
  const gh = OOD_GRID;
  const total = gw * gh;
  sharedOodFoliar.fill(0);
  sharedOodVisited.fill(0);

  let greenCells = 0;
  let waxyCells = 0;
  let chloroticCells = 0;
  let coolLedCells = 0;
  let skinCells = 0;
  let darkChassisCells = 0;
  let lumaSum = 0;
  let foliarLumaSum = 0;
  let foliarLumaSqSum = 0;

  for (let gy = 0; gy < gh; gy++) {
    const py = Math.min(height - 1, y0 + Math.floor(((gy + 0.5) * activeH) / gh));
    for (let gx = 0; gx < gw; gx++) {
      const px = Math.min(width - 1, x0 + Math.floor(((gx + 0.5) * activeW) / gw));
      const off = (py * width + px) * 4;
      const r = rgba[off];
      const g = rgba[off + 1];
      const b = rgba[off + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      lumaSum += luma;

      const maxCh = r > g ? (r > b ? r : b) : g > b ? g : b;
      const minCh = r < g ? (r < b ? r : b) : g < b ? g : b;
      if (luma < 58 && maxCh - minCh < 24) {
        darkChassisCells++;
      }

      const p = classifyFoliarPixel(r, g, b);
      const idx = gy * gw + gx;
      if (p.isGreen) {
        greenCells++;
        foliarLumaSum += luma;
        foliarLumaSqSum += luma * luma;
        sharedOodFoliar[idx] = 1;
      } else if (p.isWaxyLeaf) {
        waxyCells++;
        foliarLumaSum += luma;
        foliarLumaSqSum += luma * luma;
        sharedOodFoliar[idx] = 1;
      } else if (p.isChlorotic) {
        chloroticCells++;
        foliarLumaSum += luma;
        foliarLumaSqSum += luma * luma;
        sharedOodFoliar[idx] = 1;
      } else if (p.isArtificialCool) {
        coolLedCells++;
      } else if (p.isSkin) {
        skinCells++;
      }
    }
  }

  const meanLuma = lumaSum / total;
  const greenRatio = greenCells / total;
  const waxyRatio = waxyCells / total;
  const chloroticRatio = chloroticCells / total;
  const foliarCount = greenCells + waxyCells + chloroticCells;
  const foliarRatio = foliarCount / total;
  const coolLedRatio = coolLedCells / total;
  const skinRatio = skinCells / total;
  const darkChassisRatio = darkChassisCells / total;
  const foliarLumaMean = foliarCount > 0 ? foliarLumaSum / foliarCount : 0;
  const foliarLumaVar =
    foliarCount > 1 ? Math.max(0, foliarLumaSqSum / foliarCount - foliarLumaMean * foliarLumaMean) : 0;
  const foliarLumaStd = Math.sqrt(foliarLumaVar);

  let bestCompCells = 0;
  let bestCompSpan = 0;
  let bestAspect = 1;

  for (let i = 0; i < total; i++) {
    if (!sharedOodFoliar[i] || sharedOodVisited[i]) continue;
    sharedOodVisited[i] = 1;
    let head = 0;
    let tail = 0;
    sharedOodQueue[tail++] = i;

    let minX = i % gw;
    let maxX = minX;
    let minY = Math.floor(i / gw);
    let maxY = minY;
    let count = 0;

    while (head < tail) {
      const curr = sharedOodQueue[head++];
      const cy = Math.floor(curr / gw);
      const cx = curr % gw;
      count++;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= gh) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          if (nx < 0 || nx >= gw) continue;
          const nIdx = ny * gw + nx;
          if (sharedOodFoliar[nIdx] && !sharedOodVisited[nIdx]) {
            sharedOodVisited[nIdx] = 1;
            sharedOodQueue[tail++] = nIdx;
          }
        }
      }
    }

    if (count > bestCompCells) {
      bestCompCells = count;
      const spanW = (maxX - minX + 1) / gw;
      const spanH = (maxY - minY + 1) / gh;
      bestCompSpan = Math.max(spanW, spanH);
      bestAspect = Math.max(spanW, spanH) / Math.max(0.02, Math.min(spanW, spanH));
    }
  }

  const largestCompRatio = bestCompCells / total;
  const hasChlorophyllOrElongatedYellowBlade =
    greenRatio >= 0.010 ||
    (waxyRatio >= 0.04 && bestAspect >= 1.5) ||
    (chloroticRatio >= 0.10 && bestAspect >= 1.65 && skinRatio < 0.30);
  const notScreenOrKeyboard = !(
    coolLedRatio >= 0.08 &&
    darkChassisRatio >= 0.28 &&
    foliarRatio < 0.18
  );
  const notPureHandOrFace = !(skinRatio >= 0.45 && largestCompRatio < 0.05);
  const notStalkOrStrawPile = !(
    skinRatio >= 0.40 &&
    greenRatio < 0.055 &&
    largestCompRatio < 0.048
  );
  const notFlatDigitalPaint = !(foliarRatio > 0.65 && foliarLumaStd < 3.5);

  const isLeaf =
    foliarRatio >= 0.042 &&
    largestCompRatio >= 0.026 &&
    bestCompSpan >= 0.28 &&
    hasChlorophyllOrElongatedYellowBlade &&
    notScreenOrKeyboard &&
    notPureHandOrFace &&
    notStalkOrStrawPile &&
    notFlatDigitalPaint;

  let reason = 'ok';
  if (!isLeaf) {
    if (meanLuma < 22) {
      reason = 'too_dark';
    } else if (!notStalkOrStrawPile && foliarRatio >= 0.015) {
      reason = 'stalk_or_straw';
    } else {
      reason = 'no_sugarcane_leaf';
    }
  }

  return {
    isLeaf,
    foliarRatio: Number(foliarRatio.toFixed(4)),
    greenRatio: Number(greenRatio.toFixed(4)),
    largestCompRatio: Number(largestCompRatio.toFixed(4)),
    bestCompSpan: Number(bestCompSpan.toFixed(3)),
    reason,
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
function findAnchoredClusters(targetGrid, anchorGrid, gw, gh, requireAnchor, minCount, bridgeRadius = 2) {
  const total = gw * gh;
  const visited = new Uint8Array(total);
  const queue = [];
  const validClusters = [];

  for (let sy = 0; sy < gh; sy++) {
    for (let sx = 0; sx < gw; sx++) {
      const sIdx = sy * gw + sx;
      if (!targetGrid[sIdx] || visited[sIdx]) continue;
      visited[sIdx] = 1;
      queue.length = 0;
      queue.push(sIdx);

      let minCx = sx;
      let maxCx = sx;
      let minCy = sy;
      let maxCy = sy;
      let count = 0;
      let anchored = !requireAnchor;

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
            if (anchorGrid[nIdx]) anchored = true;
            if (
              Math.abs(dx) <= bridgeRadius &&
              Math.abs(dy) <= bridgeRadius &&
              targetGrid[nIdx] &&
              !visited[nIdx]
            ) {
              visited[nIdx] = 1;
              queue.push(nIdx);
            }
          }
        }
      }

      if (anchored && count >= minCount) {
        validClusters.push({ minCx, maxCx, minCy, maxCy, count });
      }
    }
  }

  validClusters.sort((a, b) => b.count - a.count);
  return validClusters;
}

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

  // Deduplicate near-identical stride-neighbor anchors (same class & TTA pass, IoU > 0.80)
  // before 40x40 pixel grid calibration to avoid sub-grid sampling jitter and cut CPU cost 5x.
  const orderedRaw = [...candidates].sort((a, b) => b.score - a.score);
  const uniqueRaw = [];
  for (let i = 0; i < orderedRaw.length; i++) {
    const cand = orderedRaw[i];
    let isClone = false;
    for (let j = 0; j < uniqueRaw.length; j++) {
      const kept = uniqueRaw[j];
      if (kept.classIndex === cand.classIndex && (kept.pass ?? 0) === (cand.pass ?? 0)) {
        if (iou(cand.box, kept.box) > 0.80) {
          isClone = true;
          break;
        }
      }
    }
    if (!isClone) uniqueRaw.push(cand);
  }

  const activeW = Math.max(1, imageWidth * scale);
  const activeH = Math.max(1, imageHeight * scale);
  const activeArea = activeW * activeH;
  const lxMin = padX;
  const lyMin = padY;
  const lxMax = clamp(padX + activeW, 0, MODEL_SIZE);
  const lyMax = clamp(padY + activeH, 0, MODEL_SIZE);

  const calibrated = [];

  for (let idx = 0; idx < uniqueRaw.length; idx++) {
    const c = uniqueRaw[idx];
    const x1 = clamp(c.box.left * scale + padX, lxMin, lxMax);
    const y1 = clamp(c.box.top * scale + padY, lyMin, lyMax);
    const x2 = clamp((c.box.left + c.box.width) * scale + padX, lxMin, lxMax);
    const y2 = clamp((c.box.top + c.box.height) * scale + padY, lyMin, lyMax);
    const bw = x2 - x1;
    const bh = y2 - y1;
    if (bw < 8 || bh < 8) continue;

    const gw = Math.min(40, Math.max(10, Math.round(bw / 12)));
    const gh = Math.min(40, Math.max(10, Math.round(bh / 12)));
    const total = gw * gh;
    const greenGrid = new Uint8Array(total);
    const waxyGrid = new Uint8Array(total);
    const chlorGrid = new Uint8Array(total);
    const foliarGrid = new Uint8Array(total);
    const sootGrid = new Uint8Array(total);

    let greenCount = 0;
    let waxyCount = 0;
    let greenShadowCount = 0;
    let chloroticCount = 0;
    let skinCount = 0;
    let coolCount = 0;
    let darkSootCount = 0;
    let abyssCount = 0;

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
        if (cls.isArtificialCool) {
          coolCount++;
          continue;
        }
        if (cls.isGreen) {
          greenGrid[cellIdx] = 1;
          foliarGrid[cellIdx] = 1;
          greenCount++;
        } else if (cls.isWaxyLeaf) {
          waxyGrid[cellIdx] = 1;
          foliarGrid[cellIdx] = 1;
          waxyCount++;
        } else if (cls.isGreenShadow) {
          greenShadowCount++;
        }
        if (cls.isChlorotic) {
          chlorGrid[cellIdx] = 1;
          foliarGrid[cellIdx] = 1;
          chloroticCount++;
        }
        if (cls.isSooty) {
          sootGrid[cellIdx] = 1;
          darkSootCount++;
        } else if (cls.isAbyss) {
          abyssCount++;
        }
      }
    }

    const foliarRatio = (greenCount + waxyCount + chloroticCount) / total;
    const skinRatio = skinCount / total;
    const coolRatio = coolCount / total;
    const sootRatio = darkSootCount / total;
    const abyssRatio = abyssCount / total;
    const areaFrac = (bw * bh) / activeArea;
    const score = c.score;

    // Class 0 (`sooty_mold`): must sit ON a sugarcane leaf blade (never green canopy shadows, leaf-edge shadows, or electronics)
    if (c.classIndex === 0) {
      if (
        sootRatio < 0.06 ||
        coolRatio >= 0.08 ||
        skinRatio >= 0.26 ||
        greenShadowCount > darkSootCount * 0.80 ||
        (abyssRatio >= 0.28 && foliarRatio < 0.16)
      ) {
        continue;
      }

      const ringPad = 14;
      const sideHits = [0, 0, 0, 0];
      for (let t = 0; t < 12; t++) {
        const frac = (t + 0.5) / 12;
        const probes = [
          [x1 + frac * bw, y1 - ringPad],
          [x1 + frac * bw, y2 + ringPad],
          [x1 - ringPad, y1 + frac * bh],
          [x2 + ringPad, y1 + frac * bh],
        ];
        for (let side = 0; side < 4; side++) {
          const rx = Math.round(probes[side][0]);
          const ry = Math.round(probes[side][1]);
          if (rx < lxMin || rx >= lxMax || ry < lyMin || ry >= lyMax) continue;
          const off = (ry * MODEL_SIZE + rx) * 4;
          const p = classifyFoliarPixel(rgba640[off], rgba640[off + 1], rgba640[off + 2]);
          if (p.isGreen || p.isChlorotic) sideHits[side]++;
        }
      }
      const foliarSides = sideHits.filter((n) => n >= 2).length;
      if (foliarSides < 2 && !(foliarSides >= 1 && foliarRatio >= 0.18)) {
        continue;
      }

      const needsSootSnap =
        areaFrac >= 0.18 || (foliarRatio + sootRatio < 0.48 && skinRatio + coolRatio >= 0.04);
      if (!needsSootSnap) {
        if (score >= CACHE_FLOOR_CONF) {
          calibrated.push({ ...c, score: Number(score.toFixed(4)) });
        }
        continue;
      }

      const hasFoliarInside = greenCount + chloroticCount >= 3;
      const sootClusters = findAnchoredClusters(sootGrid, foliarGrid, gw, gh, hasFoliarInside, 2);
      if (sootClusters.length === 0) continue;

      const cellW = bw / gw;
      const cellH = bh / gh;
      for (let k = 0; k < Math.min(2, sootClusters.length); k++) {
        const cl = sootClusters[k];
        if (k > 0 && cl.count < sootClusters[0].count * 0.25) break;
        const rawX1 = x1 + cl.minCx * cellW;
        const rawX2 = x1 + (cl.maxCx + 1) * cellW;
        const rawY1 = y1 + cl.minCy * cellH;
        const rawY2 = y1 + (cl.maxCy + 1) * cellH;
        const padBx = Math.max(5, (rawX2 - rawX1) * 0.08);
        const padBy = Math.max(5, (rawY2 - rawY1) * 0.08);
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
      continue;
    }

    // Class 1 (`yellowing` / pale waxy RSSI scale crust): reject skin/cool-LED/non-leaf boxes & snap wide/background-overlapping boxes onto leaf blade
    const hasWaxyInfestation = waxyCount >= Math.max(12, Math.round(total * 0.025)) && waxyCount > chloroticCount * 2;
    if (
      coolRatio >= 0.10 ||
      (chloroticCount === 0 && !hasWaxyInfestation && (foliarRatio < 0.20 || skinRatio >= 0.14))
    ) {
      continue;
    }

    const needsLeafSnap =
      (!isPhase2TightBoxes && areaFrac >= 0.24) || skinRatio >= 0.08 || coolRatio >= 0.04;

    if (!needsLeafSnap) {
      calibrated.push({
        ...c,
        classIndex: hasWaxyInfestation ? 2 : c.classIndex,
        score: Number(score.toFixed(4)),
      });
      continue;
    }

    if (chloroticCount === 0 && !hasWaxyInfestation) continue;

    const requireNearGreen = greenCount >= Math.max(4, Math.round(total * 0.02));
    const useWaxySnap = hasWaxyInfestation && chloroticCount < waxyCount;
    const targetSnapGrid = useWaxySnap ? waxyGrid : chlorGrid;
    const minCluster = useWaxySnap ? 6 : requireNearGreen ? 2 : Math.max(6, Math.round(total * 0.02));
    const bridgeRad = useWaxySnap ? 1 : 2;
    const validClusters = findAnchoredClusters(
      targetSnapGrid,
      greenGrid,
      gw,
      gh,
      requireNearGreen,
      minCluster,
      bridgeRad,
    );

    if (validClusters.length === 0) continue;

    const cellW = bw / gw;
    const cellH = bh / gh;
    const outClassIndex = useWaxySnap ? 2 : c.classIndex;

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
      const baseScore = useWaxySnap
        ? clamp(Math.max(score, 0.54 + Math.min(0.18, (cl.count / total) * 1.2)), 0, 0.88)
        : score;
      const subScore = k === 0 ? baseScore : baseScore * 0.88;
      if (subScore >= CACHE_FLOOR_CONF && snappedBox.width > 2 && snappedBox.height > 2) {
        calibrated.push({ ...c, classIndex: outClassIndex, box: snappedBox, score: Number(subScore.toFixed(4)) });
      }
    }
  }

  calibrated.sort((a, b) => b.score - a.score);
  return calibrated.slice(0, MAX_CACHED_CANDIDATES);
}

const SCALE_GRID = 180;
const sharedScaleGreen = new Uint8Array(SCALE_GRID * SCALE_GRID);
const sharedScaleCand = new Uint8Array(SCALE_GRID * SCALE_GRID);
const sharedScaleVisited = new Uint8Array(SCALE_GRID * SCALE_GRID);
const sharedScaleQueue = new Int32Array(SCALE_GRID * SCALE_GRID);

/**
 * Enclosed On-Blade RSSI Scale Insect & White Cottony Ovisac Detector (`classIndex: 2`).
 * Detects discrete oval Red-Striped Soft Scale Insects (`Pulvinaria tenuivalvata`) and
 * white cottony ovisacs ONLY when completely enclosed on all 4 cardinal sides inside
 * a dominant close-up green sugarcane leaf lamina (`greenFrac >= 0.30`).
 */
export function detectEnclosedOnBladeScaleColonies(
  rgba,
  bufW,
  bufH,
  {
    x0 = 0,
    y0 = 0,
    x1 = bufW,
    y1 = bufH,
    padX = 0,
    padY = 0,
    scale = 1,
    imageWidth = bufW,
    imageHeight = bufH,
  } = {},
) {
  const activeW = x1 - x0;
  const activeH = y1 - y0;
  if (!rgba || activeW < 32 || activeH < 32) return [];

  const gn = SCALE_GRID;
  const total = gn * gn;
  sharedScaleGreen.fill(0);
  sharedScaleCand.fill(0);
  sharedScaleVisited.fill(0);

  let greenCount = 0;
  for (let gy = 0; gy < gn; gy++) {
    const py0 = Math.min(bufH - 1, Math.max(0, y0 + Math.floor(((gy + 0.25) * activeH) / gn)));
    const py1 = Math.min(bufH - 1, Math.max(0, y0 + Math.floor(((gy + 0.75) * activeH) / gn)));
    for (let gx = 0; gx < gn; gx++) {
      const px0 = Math.min(bufW - 1, Math.max(0, x0 + Math.floor(((gx + 0.25) * activeW) / gn)));
      const px1 = Math.min(bufW - 1, Math.max(0, x0 + Math.floor(((gx + 0.75) * activeW) / gn)));
      const o00 = (py0 * bufW + px0) * 4;
      const o01 = (py0 * bufW + px1) * 4;
      const o10 = (py1 * bufW + px0) * 4;
      const o11 = (py1 * bufW + px1) * 4;

      const r = (rgba[o00] + rgba[o01] + rgba[o10] + rgba[o11]) >> 2;
      const g = (rgba[o00 + 1] + rgba[o01 + 1] + rgba[o10 + 1] + rgba[o11 + 1]) >> 2;
      const b = (rgba[o00 + 2] + rgba[o01 + 2] + rgba[o10 + 2] + rgba[o11 + 2]) >> 2;

      const exg = 2 * g - r - b;
      const maxCh = r > g ? (r > b ? r : b) : g > b ? g : b;
      const minCh = r < g ? (r < b ? r : b) : g < b ? g : b;
      const sat = maxCh > 0 ? (maxCh - minCh) / maxCh : 0;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const idx = gy * gn + gx;

      const isGreen = g >= 44 && exg >= 14 && sat >= 0.15 && g >= r * 1.05 && g >= b * 1.10;
      if (isGreen) {
        sharedScaleGreen[idx] = 1;
        greenCount++;
        continue;
      }

      const isScaleBody =
        r >= 95 &&
        g >= 52 &&
        r >= g * 0.94 &&
        r <= g * 2.10 &&
        r >= b + 14 &&
        exg <= 10 &&
        luma >= 68 &&
        sat >= 0.14;
      const isOvisac =
        luma >= 158 &&
        sat <= 0.26 &&
        exg <= 20 &&
        r >= 148 &&
        g >= 155 &&
        b >= 132;

      if (isScaleBody || isOvisac) {
        sharedScaleCand[idx] = 1;
      }
    }
  }

  if (greenCount / total < 0.42) return [];

  const maxArea = Math.floor(total * 0.025);
  const maxBw = Math.floor(gn * 0.20);
  const maxBh = Math.floor(gn * 0.24);
  const cellW = activeW / gn;
  const cellH = activeH / gn;
  const hits = [];

  for (let i = 0; i < total; i++) {
    if (!sharedScaleCand[i] || sharedScaleVisited[i]) continue;
    sharedScaleVisited[i] = 1;
    let head = 0;
    let tail = 0;
    sharedScaleQueue[tail++] = i;

    let minX = i % gn;
    let maxX = minX;
    let minY = Math.floor(i / gn);
    let maxY = minY;
    let area = 0;

    while (head < tail) {
      const curr = sharedScaleQueue[head++];
      const cy = Math.floor(curr / gn);
      const cx = curr % gn;
      area++;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;

      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= gn) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          if (nx < 0 || nx >= gn) continue;
          const nIdx = ny * gn + nx;
          if (sharedScaleCand[nIdx] && !sharedScaleVisited[nIdx]) {
            sharedScaleVisited[nIdx] = 1;
            sharedScaleQueue[tail++] = nIdx;
          }
        }
      }
    }

    if (area < 12 || area > maxArea) continue;
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    if (minX <= 1 || minY <= 1 || maxX >= gn - 2 || maxY >= gn - 2) continue;
    if (bw > maxBw || bh > maxBh) continue;
    const aspect = Math.max(bw, bh) / Math.max(1, Math.min(bw, bh));
    if (aspect > 4.6) continue;
    if (area / (bw * bh) < 0.30) continue;

    const pad = Math.max(3, Math.floor(Math.max(bw, bh) * 0.45));
    const sideMean = (sx0, sy0, sx1, sy1) => {
      const cx0 = Math.max(0, sx0);
      const cy0 = Math.max(0, sy0);
      const cx1 = Math.min(gn, sx1);
      const cy1 = Math.min(gn, sy1);
      const cnt = (cx1 - cx0) * (cy1 - cy0);
      if (cnt <= 0) return 0;
      let gHits = 0;
      for (let yy = cy0; yy < cy1; yy++) {
        const row = yy * gn;
        for (let xx = cx0; xx < cx1; xx++) {
          gHits += sharedScaleGreen[row + xx];
        }
      }
      return gHits / cnt;
    };

    const tg = sideMean(minX, minY - pad, maxX + 1, minY);
    const bg = sideMean(minX, maxY + 1, maxX + 1, maxY + 1 + pad);
    const lg = sideMean(minX - pad, minY, minX, maxY + 1);
    const rg = sideMean(maxX + 1, minY, maxX + 1 + pad, maxY + 1);
    const sides = [tg, bg, lg, rg];
    const strongSides = sides.filter((v) => v >= 0.50).length;
    const minSide = Math.min(tg, bg, lg, rg);
    if (strongSides < 3 || minSide < 0.22) continue;

    const meanSurround = (tg + bg + lg + rg) * 0.25;
    const rawX1 = x0 + minX * cellW;
    const rawX2 = x0 + (maxX + 1) * cellW;
    const rawY1 = y0 + minY * cellH;
    const rawY2 = y0 + (maxY + 1) * cellH;
    const padBx = Math.max(3, (rawX2 - rawX1) * 0.16);
    const padBy = Math.max(3, (rawY2 - rawY1) * 0.14);

    const mapped = mapBoxToOriginal({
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

    if (mapped.width >= 4 && mapped.height >= 4) {
      const conf = clamp(0.66 + meanSurround * 0.16 + Math.min(0.08, area * 0.0012), 0.52, 0.89);
      hits.push({
        box: mapped,
        classIndex: 2,
        score: Number(conf.toFixed(3)),
        pass: 0,
      });
    }
  }

  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, 9);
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

      if (cellCount < 3) continue;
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
      if (boxW < 8 || boxH < 8) continue;

      const meanStrength = sumStrength / cellCount;
      const confidence = clamp(
        0.38 + peakStrength * 0.22 + meanStrength * 0.12 + Math.min(0.10, cellCount * 0.006),
        0.18,
        0.78,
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

      let sumSooty = 0;
      let sumYellow = 0;
      let sootHits = 0;
      let yellowHits = 0;
      let shadowHits = 0;
      let sampleCount = 0;
      let foliageHits = 0;

      for (let py = yStart; py < yEnd; py += stepY) {
        for (let px = xStart; px < xEnd; px += stepX) {
          const offset = (py * width + px) * 4;
          const p = classifyFoliarPixel(rgba[offset], rgba[offset + 1], rgba[offset + 2]);
          sampleCount++;
          if (p.isGreen || p.isChlorotic) foliageHits++;
          if (p.isGreenShadow) shadowHits++;
          if (p.yellowScore > 0) {
            yellowHits++;
            sumYellow += p.yellowScore;
          }
          if (p.sootyScore > 0) {
            sootHits++;
            sumSooty += p.sootyScore;
          }
        }
      }

      const idx = gy * gridW + gx;
      const minHits = Math.max(2, Math.ceil(sampleCount * 0.32));
      if (foliageHits >= Math.max(1, Math.floor(sampleCount * 0.25))) {
        leafMask[idx] = 1;
        greenCells++;
      }
      if (sootHits >= minHits && shadowHits <= sootHits) {
        rawSooty[idx] = sumSooty / sootHits;
      }
      if (yellowHits >= minHits) {
        yellowStrength[idx] = sumYellow / yellowHits;
      }
    }
  }

  const sootyStrength = new Float32Array(gridW * gridH);
  const rayDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (let gy = 0; gy < gridH; gy++) {
    for (let gx = 0; gx < gridW; gx++) {
      const idx = gy * gridW + gx;
      if (rawSooty[idx] < 0.24) continue;
      let sidesWithFoliage = 0;
      for (let d = 0; d < 4; d++) {
        const [dx, dy] = rayDirs[d];
        for (let step = 1; step <= 6; step++) {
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
    ...clusterSymptomGrid(sootyStrength, gridW, gridH, width, height, greenRatio, 0, 0.28),
    ...clusterSymptomGrid(yellowStrength, gridW, gridH, width, height, greenRatio, 1, 0.26),
  ];
  combined.sort((a, b) => b.score - a.score);
  return combined.slice(0, 10);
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
let activeOrtCdnBase = ORT_CDN_BASES[0];

function configureOrtEnv(ort, cdnBase) {
  activeOrtCdnBase = cdnBase;
  ort.env.wasm.wasmPaths = cdnBase;
  ort.env.wasm.numThreads = globalThis.crossOriginIsolated
    ? Math.min(4, navigator.hardwareConcurrency || 2)
    : 1;
  ort.env.wasm.simd = true;
  ort.env.wasm.proxy = false;
  ort.env.logLevel = 'warning';
  globalThis.ort = ort;
  return ort;
}

function injectClassicScript(src, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('Document unavailable'));
      return;
    }
    const s = document.createElement('script');
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      s.remove();
      reject(new Error(`Timed out loading ${src}`));
    }, timeoutMs);
    s.src = src;
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve();
    };
    s.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      s.remove();
      reject(new Error(`Failed loading ${src}`));
    };
    document.head.appendChild(s);
  });
}

async function loadOrtRuntime() {
  if (typeof window === 'undefined') throw new Error('Browser environment required.');
  if (globalThis.ort?.InferenceSession) {
    return configureOrtEnv(globalThis.ort, activeOrtCdnBase);
  }
  if (ortRuntimePromise) return ortRuntimePromise;

  ortRuntimePromise = (async () => {
    let lastErr = null;
    for (const cdnBase of ORT_CDN_BASES) {
      try {
        if (!globalThis.ort?.InferenceSession) {
          await injectClassicScript(`${cdnBase}ort.wasm.min.js`);
        }
        if (globalThis.ort?.InferenceSession) {
          return configureOrtEnv(globalThis.ort, cdnBase);
        }
      } catch (err) {
        lastErr = err;
      }

      try {
        const mod = await import(`${cdnBase}ort.wasm.min.mjs`);
        const ort = mod.default || mod;
        if (ort?.InferenceSession) {
          return configureOrtEnv(ort, cdnBase);
        }
      } catch (err) {
        lastErr = err;
      }
    }
    throw lastErr || new Error('Could not load ONNX Runtime Web from CDN.');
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
    if (parsed.length === 0) return DEFAULT_LABELS;
    if (parsed.length < DEFAULT_LABELS.length) {
      for (let i = parsed.length; i < DEFAULT_LABELS.length; i++) {
        parsed.push(DEFAULT_LABELS[i]);
      }
    }
    return parsed;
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
    const match = tailText.match(/\{"optimal_conf":\{[^}]+\},"schema":"rssi_sickness_v\d+"[^}]*\}/);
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

  const kept = wbf(above, iouThreshold, MAX_DETECTIONS, true, Boolean(cache.isTta));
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

  if (cache.isLeaf === false) {
    return {
      detections: [],
      isLeaf: false,
      leafReason: cache.leafReason || 'no_sugarcane_leaf',
      imageWidth: cache.width,
      imageHeight: cache.height,
      inferenceTimeMs: cache.inferenceTimeMs,
      engineMode: cache.engineMode || 'fallback',
      deepScan: Boolean(cache.isTta),
    };
  }

  return {
    detections,
    isLeaf: true,
    leafReason: 'ok',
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
  let initPromise = null;
  let lastInitError = '';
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
        isFallback: false,
        hasCustomOnnx: false,
        modelName: 'Loading leaf model…',
        metaText: 'Loading built-in YOLOv8n leaf detection model…',
        labels,
      };
    }
    return {
      mode: 'error',
      isFallback: false,
      hasCustomOnnx: false,
      modelName: 'Model retry needed',
      metaText: lastInitError
        ? `Could not load YOLOv8n model (${lastInitError}). Scan again to retry.`
        : 'Built-in YOLOv8n leaf model not loaded yet.',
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
    const modelBytes = new Uint8Array(arrayBuffer.slice(0));
    let session = null;
    let createErr = null;

    const tryBases = [
      activeOrtCdnBase,
      ...ORT_CDN_BASES.filter((b) => b !== activeOrtCdnBase),
    ];
    for (const cdnBase of tryBases) {
      try {
        configureOrtEnv(ort, cdnBase);
        session = await ort.InferenceSession.create(modelBytes, {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'all',
        });
        break;
      } catch (err) {
        createErr = err;
      }
    }
    if (!session) {
      throw createErr || new Error('Failed to initialize ONNX WebAssembly session.');
    }

    const prevSession = ortSession;
    ortApi = ort;
    ortSession = session;
    reusableInputTensor = new ort.Tensor('float32', sharedNchwBuffer, [1, 3, MODEL_SIZE, MODEL_SIZE]);
    customModelMeta = sourceMeta;
    embeddedCalibration = parseEmbeddedOnnxCalibration(arrayBuffer);
    if (!sourceMeta) bundledByteLength = arrayBuffer.byteLength;
    lastInitError = '';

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
          buffer: buf.slice(0),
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
      } catch (err) {
        lastInitError = err?.message || String(err);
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
        const idbCopy = candidatePath === BUNDLED_ONNX_URL ? buf.slice(0) : null;
        const ort = ortPromise ? await ortPromise : null;
        await compileOnnxSession(buf, null, ort);
        if (idbCopy) {
          writeIdbRecord(IDB_BUNDLED_KEY, {
            buffer: idbCopy,
            etag: res.headers.get('etag') || '',
            byteLength: idbCopy.byteLength,
          });
        }
        return true;
      } catch (err) {
        lastInitError = err?.message || String(err);
      }
    }
    return false;
  }

  function init() {
    if (ortSession) return Promise.resolve(getStatus());
    if (initPromise) return initPromise;

    initPromise = (async () => {
      isInitializing = true;
      lastInitError = '';
      notify();

      const ortPromise = loadOrtRuntime().catch((err) => {
        lastInitError = err?.message || String(err);
        return null;
      });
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
        } catch (err) {
          lastInitError = err?.message || String(err);
          await deleteIdbRecord(IDB_CUSTOM_KEY);
        }
      }

      if (await loadBundledOnnx(ortPromise)) return getStatus();

      isInitializing = false;
      notify();
      return getStatus();
    })().finally(() => {
      if (!ortSession) {
        initPromise = null;
      }
    });

    return initPromise;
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
    const leafCheck = analyzeLeafPresence(rgba, width, height);
    let candidates = [];
    if (leafCheck.isLeaf) {
      const lesions = detectSpatialLesionsRgba(rgba, width, height);
      const scaleHits = detectEnclosedOnBladeScaleColonies(rgba, width, height, {
        x0: 0,
        y0: 0,
        x1: width,
        y1: height,
        padX: 0,
        padY: 0,
        scale: 1,
        imageWidth: width,
        imageHeight: height,
      });
      candidates = [...lesions, ...scaleHits].sort((a, b) => b.score - a.score);
    }
    cached = {
      width,
      height,
      isLeaf: leafCheck.isLeaf,
      leafReason: leafCheck.reason,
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

    if (!ortSession && !colabUrl && typeof window !== 'undefined') {
      await init();
    }

    if (ortSession && ortApi) {
      return runSerialized(async () => {
        const t0 = performance.now();
        const { scale, newW, newH, padX, padY, rgba640 } = letterboxToNchw(
          sourceCanvas,
          width,
          height,
          sharedNchwBuffer,
        );
        const leafCheck = analyzeLeafPresence(rgba640, MODEL_SIZE, MODEL_SIZE, {
          x1: padX,
          y1: padY,
          x2: padX + newW,
          y2: padY + newH,
        });
        if (!leafCheck.isLeaf) {
          cached = {
            width,
            height,
            isLeaf: false,
            leafReason: leafCheck.reason,
            inferenceTimeMs: Math.max(1, Math.round(performance.now() - t0)),
            candidates: [],
            labels,
            engineMode: 'onnx',
            isTta: deepScan,
          };
          return buildResultFromCache(cached, thresholds);
        }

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

          const neuralCandidates = calibrateNeuralCandidates(rawCombined, rgba640, {
            padX,
            padY,
            scale,
            imageWidth: width,
            imageHeight: height,
            isPhase2TightBoxes: Boolean(embeddedCalibration),
          });
          const scaleCandidates = detectEnclosedOnBladeScaleColonies(
            rgba640,
            MODEL_SIZE,
            MODEL_SIZE,
            {
              x0: padX,
              y0: padY,
              x1: padX + newW,
              y1: padY + newH,
              padX,
              padY,
              scale,
              imageWidth: width,
              imageHeight: height,
            },
          );
          const candidates = [...neuralCandidates, ...scaleCandidates].sort(
            (a, b) => b.score - a.score,
          );

          cached = {
            width,
            height,
            isLeaf: true,
            leafReason: 'ok',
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
      const localRgba = sourceCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, width, height).data;
      const leafCheck = analyzeLeafPresence(localRgba, width, height);
      if (!leafCheck.isLeaf) {
        cached = {
          width,
          height,
          isLeaf: false,
          leafReason: leafCheck.reason,
          inferenceTimeMs: Math.max(1, Math.round(performance.now() - t0)),
          candidates: [],
          labels,
          engineMode: 'colab',
          isTta: false,
        };
        return buildResultFromCache(cached, thresholds);
      }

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
      if (payload.isLeaf === false) {
        cached = {
          width,
          height,
          isLeaf: false,
          leafReason: payload.leafReason || 'no_sugarcane_leaf',
          inferenceTimeMs: Math.max(1, Math.round(performance.now() - t0)),
          candidates: [],
          labels,
          engineMode: 'colab',
          isTta: false,
        };
        return buildResultFromCache(cached, thresholds);
      }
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
        isLeaf: true,
        leafReason: 'ok',
        inferenceTimeMs: Math.max(1, Math.round(performance.now() - t0)),
        candidates,
        labels,
        engineMode: 'colab',
        isTta: false,
      };
      return buildResultFromCache(cached, thresholds);
    }

    if (typeof window !== 'undefined') {
      throw new Error(
        'Leaf AI model could not finish loading. Check your internet connection once and scan again.',
      );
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
