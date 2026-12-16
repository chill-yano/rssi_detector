import { getSymptomMeta } from './assessment.js';

export const DEFAULT_LABELS = ['sooty_mold', 'yellowing', 'rssi_scale'];

const MODEL_SIZE = 640;
const PLANE_SIZE = MODEL_SIZE * MODEL_SIZE;
const INV_255 = 1 / 255;
const CACHE_FLOOR_CONF = 0.04;
const MAX_CACHED_CANDIDATES = 400;
const MAX_DETECTIONS = 30;
const ORT_CDN_BASES = [
  'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.20.1/dist/',
  'https://unpkg.com/onnxruntime-web@1.20.1/dist/',
  'https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.20.1/',
];
const BUNDLED_ONNX_URL = './assets/models/rssi_yolov8n.onnx?v=6';
const IDB_NAME = 'rssi_yolov8n_store_v1';
const IDB_STORE = 'onnx_models';
const IDB_CUSTOM_KEY = 'active_yolov8n_onnx';
const IDB_BUNDLED_KEY = 'bundled_yolov8n_onnx_v6';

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
      isGreenShadow: false,
      isChlorotic: false,
      isSooty: false,
      isAbyss: false,
      yellowScore: 0,
      sootyScore: 0,
    };
  }

  // Reject human skin, warm wood, dry harvested stalk rind, and tan brown trash (R distinctly > G)
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const exg = 2 * g - r - b;
  const yellowIndex = r + g - 2 * b;

  const isSkin =
    (cr >= 133 && cr <= 182 && cb >= 74 && cb <= 132 && r > g + 14 && g >= b) ||
    (r > 90 && r > g * 1.15 && g > b * 1.06 && r - b > 30) ||
    (r >= 85 && r > g + 10 && g >= b && b > g * 0.58 && sat >= 0.14 && sat < 0.46 && exg <= 6);

  if (isSkin) {
    return {
      isSkin: true,
      isArtificialCool: false,
      isGreen: false,
      isGreenShadow: false,
      isChlorotic: false,
      isSooty: false,
      isAbyss: false,
      yellowScore: 0,
      sootyScore: 0,
    };
  }

  // Healthy green lamina (g >= r * 1.15 leaves early yellow-green RSSI feeding halos for isChlorotic)
  const isGreen =
    g >= 48 &&
    exg >= 18 &&
    sat >= 0.18 &&
    g >= r * 1.15 &&
    g >= b * 1.16;

  // Inter-leaf green canopy shadow / shaded green edge (strong chlorophyll bounce G >= R + 3, exg >= 9)
  const isGreenShadow = !isGreen && luma < 75 && g >= r + 3 && exg >= 9;

  // Carotenoid leaf yellowing + pale yellow-green RSSI feeding chlorosis (allows outdoor sky glare)
  const isChlorotic =
    !isGreen &&
    r >= 104 &&
    g >= 92 &&
    b <= 145 &&
    b <= g * 0.74 &&
    yellowIndex >= 78 &&
    sat >= 0.22 &&
    g >= r * 0.78 &&
    r <= g * 1.24;

  // Carbonaceous black & mottled sooty mold crust (excludes chlorophyll-bounced green canopy shadows)
  const isSooty =
    !isGreenShadow &&
    luma >= 14 &&
    luma <= 68 &&
    chroma <= 26 &&
    sat <= 0.36 &&
    g <= r + 2 &&
    b <= g + 6 &&
    b <= r + 6;

  return {
    isSkin: false,
    isArtificialCool: false,
    isGreen,
    isGreenShadow,
    isChlorotic,
    isSooty,
    isAbyss: luma < 14,
    yellowScore: isChlorotic ? clamp((yellowIndex - 74) / 180, 0, 1) : 0,
    sootyScore: isSooty ? clamp((68 - luma) / 50, 0, 1) : 0,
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
  const chloroticRatio = chloroticCells / total;
  const foliarCount = greenCells + chloroticCells;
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
    greenRatio >= 0.008 ||
    (chloroticRatio >= 0.08 && (bestAspect >= 1.55 || bestCompSpan >= 0.48) && skinRatio < 0.65);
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

const FG_GRID = 64;
const MIN_RELIABLE_LEAF_AREA = 0.25;

/**
 * Finds the leaf in front: the largest, most central connected plant region (green, yellowing,
 * shaded or grey-green blade), with holes filled so mold patches and insects sitting on it count
 * as part of the leaf. Returns a mask in normalized photo coordinates.
 */
export function findForegroundLeaf(rgba, width, height, bounds = null) {
  const x0 = bounds ? bounds.x1 : 0;
  const y0 = bounds ? bounds.y1 : 0;
  const w = bounds ? bounds.x2 - bounds.x1 : width;
  const h = bounds ? bounds.y2 - bounds.y1 : height;
  const n = FG_GRID;
  const total = n * n;
  const plant = new Uint8Array(total);
  for (let gy = 0; gy < n; gy++) {
    const py = Math.min(height - 1, Math.floor(y0 + ((gy + 0.5) * h) / n));
    for (let gx = 0; gx < n; gx++) {
      const px = Math.min(width - 1, Math.floor(x0 + ((gx + 0.5) * w) / n));
      const off = (py * width + px) * 4;
      const r = rgba[off];
      const g = rgba[off + 1];
      const b = rgba[off + 2];
      const p = classifyFoliarPixel(r, g, b);
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      // Mold-dulled blades turn grey-green; straw and soil stay red-brown (r > g), so they are left out.
      const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(1, Math.max(r, g, b));
      const greyGreen =
        !p.isSkin && !p.isArtificialCool && g >= r + 2 && g >= b + 4 && sat >= 0.08 && luma >= 35 && luma <= 215;
      plant[gy * n + gx] = p.isGreen || p.isChlorotic || p.isGreenShadow || greyGreen ? 1 : 0;
    }
  }

  const label = new Int32Array(total).fill(-1);
  const queue = new Int32Array(total);
  let best = -1;
  let bestScore = 0;
  let comp = 0;
  for (let i = 0; i < total; i++) {
    if (!plant[i] || label[i] >= 0) continue;
    let head = 0;
    let tail = 0;
    let count = 0;
    let sx = 0;
    let sy = 0;
    queue[tail++] = i;
    label[i] = comp;
    while (head < tail) {
      const c = queue[head++];
      const cx = c % n;
      const cy = (c - cx) / n;
      count++;
      sx += cx;
      sy += cy;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        const ni = ny * n + nx;
        if (plant[ni] && label[ni] < 0) {
          label[ni] = comp;
          queue[tail++] = ni;
        }
      }
    }
    const dist = Math.hypot(sx / count / n - 0.5, sy / count / n - 0.5) / 0.7071;
    const score = count * (1 - 0.6 * dist);
    if (score > bestScore) {
      bestScore = score;
      best = comp;
    }
    comp++;
  }

  const mask = new Uint8Array(total);
  if (best < 0) return { mask: null, grid: n, areaFrac: 1 };
  for (let i = 0; i < total; i++) mask[i] = label[i] === best ? 1 : 0;

  // Fill holes: background reached from the border stays out, enclosed cells join the leaf.
  const outside = new Uint8Array(total);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < total; i++) {
    const x = i % n;
    const y = (i - x) / n;
    if ((x === 0 || y === 0 || x === n - 1 || y === n - 1) && !mask[i]) {
      outside[i] = 1;
      queue[tail++] = i;
    }
  }
  while (head < tail) {
    const c = queue[head++];
    const cx = c % n;
    const cy = (c - cx) / n;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const ni = ny * n + nx;
      if (!mask[ni] && !outside[ni]) {
        outside[ni] = 1;
        queue[tail++] = ni;
      }
    }
  }
  let area = 0;
  for (let i = 0; i < total; i++) {
    if (!outside[i]) mask[i] = 1;
    area += mask[i];
  }

  // Grow by one cell so symptoms on the leaf edge (mold rims, insects on the margin) stay inside.
  const grown = mask.slice();
  for (let i = 0; i < total; i++) {
    if (mask[i]) continue;
    const x = i % n;
    const y = (i - x) / n;
    if ((x > 0 && mask[i - 1]) || (x < n - 1 && mask[i + 1]) || (y > 0 && mask[i - n]) || (y < n - 1 && mask[i + n])) {
      grown[i] = 1;
    }
  }
  const areaFrac = area / total;
  // Mold-blackened or close-up blades defeat the color mask; then the leaf fills the frame, so keep every detection.
  if (areaFrac < MIN_RELIABLE_LEAF_AREA) return { mask: null, grid: n, areaFrac: 1 };
  return { mask: grown, grid: n, areaFrac };
}

/** Share of a box (photo pixels) that lies on the foreground leaf. */
export function foregroundShare(box, fg, imageWidth, imageHeight) {
  if (!fg?.mask) return 1;
  const n = fg.grid;
  const steps = 6;
  let hits = 0;
  for (let j = 0; j < steps; j++) {
    for (let i = 0; i < steps; i++) {
      const u = (box.left + ((i + 0.5) * box.width) / steps) / imageWidth;
      const v = (box.top + ((j + 0.5) * box.height) / steps) / imageHeight;
      const gx = Math.min(n - 1, Math.max(0, Math.floor(u * n)));
      const gy = Math.min(n - 1, Math.max(0, Math.floor(v * n)));
      hits += fg.mask[gy * n + gx];
    }
  }
  return hits / (steps * steps);
}

const MIN_FOREGROUND_SHARE = 0.35;

/** Drops detections that sit on background leaves, straw, soil or hands rather than the leaf in front. */
export function keepForegroundCandidates(candidates, fg, imageWidth, imageHeight) {
  return candidates.filter((c) => foregroundShare(c.box, fg, imageWidth, imageHeight) >= MIN_FOREGROUND_SHARE);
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
    const parsed = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 2);
    return parsed.length === 2 ? parsed : DEFAULT_LABELS;
  } catch (_) {
    return DEFAULT_LABELS;
  }
}

function isValidOnnxBytes(arrayBuffer) {
  if (!arrayBuffer || arrayBuffer.byteLength < 1024) return false;
  return new Uint8Array(arrayBuffer, 0, 1)[0] !== 0x3c;
}

export function parseEmbeddedOnnxCalibration(arrayBuffer) {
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

/**
 * One scan of a letterboxed photo: leaf gate, model (plus a mirrored pass on deep scan),
 * foreground-leaf filter. Returns the cache `buildResultFromCache` reads. Shared by the app and the evaluation script.
 */
export async function scanLetterboxed(session, inputTensor, letterbox, width, height, { deepScan = false, labels = DEFAULT_LABELS, classConf = [] } = {}) {
  const { scale, newW, newH, padX, padY, rgba640 } = letterbox;
  const active = { x1: padX, y1: padY, x2: padX + newW, y2: padY + newH };
  const base = { width, height, labels, classConf, engineMode: 'onnx', isTta: deepScan };
  const leafCheck = analyzeLeafPresence(rgba640, MODEL_SIZE, MODEL_SIZE, active);

  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  const opts = { minConfidence: CACHE_FLOOR_CONF, padX, padY, scale, inputWidth: MODEL_SIZE, inputHeight: MODEL_SIZE, imageWidth: width, imageHeight: height };
  let outputs0 = null;
  let outputs1 = null;
  try {
    outputs0 = await session.run({ [inputName]: inputTensor });
    const out0 = outputs0[outputName];
    let raw = extractYoloCandidates(out0.data, out0.dims, opts).map((c) => ({ ...c, pass: 0 }));
    if (deepScan) {
      flipNchwHorizontalInPlace(inputTensor.data, MODEL_SIZE);
      outputs1 = await session.run({ [inputName]: inputTensor });
      const out1 = outputs1[outputName];
      const pass1 = extractYoloCandidates(out1.data, out1.dims, { ...opts, padX: MODEL_SIZE - newW - padX }).map((c) => ({
        box: { left: clamp(width - (c.box.left + c.box.width), 0, width), top: c.box.top, width: c.box.width, height: c.box.height },
        classIndex: c.classIndex,
        score: c.score,
        pass: 1,
      }));
      raw = [...raw, ...pass1];
    }
    const fg = findForegroundLeaf(rgba640, MODEL_SIZE, MODEL_SIZE, active);
    const candidates = keepForegroundCandidates(raw, fg, width, height).sort((a, b) => b.score - a.score);
    // The color gate misreads blue-green and mold-greyed blades; a confident RSSI sign on the leaf overrides it.
    const confidentSign = candidates.some((c) => c.score >= (classConf[c.classIndex] ?? 0.25));
    if (!leafCheck.isLeaf && !confidentSign) {
      return { ...base, isLeaf: false, leafReason: leafCheck.reason, candidates: [] };
    }
    return { ...base, isLeaf: true, leafReason: 'ok', leafAreaFrac: fg.areaFrac, candidates };
  } finally {
    if (outputs0) for (const k of Object.keys(outputs0)) outputs0[k]?.dispose?.();
    if (outputs1) for (const k of Object.keys(outputs1)) outputs1[k]?.dispose?.();
  }
}

export function classConfFor(labels, calibration) {
  return labels.map((l) => calibration?.optimal_conf?.[l]);
}

export function buildResultFromCache(cache, { confThreshold = 0.25, iouThreshold = 0.45 } = {}) {
  // Per-class cutoffs tuned on the fine-tune split; the sensitivity slider (default 0.25) shifts them together.
  const shift = confThreshold - 0.25;
  const cutoff = (c) => clamp((cache.classConf?.[c] ?? 0.25) + shift, 0.05, 0.95);
  const above = cache.candidates.filter((c) => c.score >= cutoff(c.classIndex));
  let nearMissScore = 0;
  for (const c of cache.candidates) {
    if (c.score < cutoff(c.classIndex)) nearMissScore = Math.max(nearMissScore, c.score / cutoff(c.classIndex));
  }

  const kept = wbf(above, iouThreshold, MAX_DETECTIONS, true, Boolean(cache.isTta));
  const detections = kept
    .filter((c) => c.score >= cutoff(c.classIndex))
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
    leafAreaFrac: cache.leafAreaFrac ?? 1,
    nearMissScore,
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
    const candidates = leafCheck.isLeaf ? detectSpatialLesionsRgba(rgba, width, height) : [];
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
        const letterbox = letterboxToNchw(sourceCanvas, width, height, sharedNchwBuffer);
        cached = await scanLetterboxed(ortSession, reusableInputTensor, letterbox, width, height, {
          deepScan,
          labels,
          classConf: classConfFor(labels, embeddedCalibration),
        });
        cached.inferenceTimeMs = Math.max(1, Math.round(performance.now() - t0));
        return buildResultFromCache(cached, thresholds);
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
      const fg = findForegroundLeaf(localRgba, width, height);

      cached = {
        width,
        height,
        isLeaf: true,
        leafReason: 'ok',
        leafAreaFrac: fg.areaFrac,
        inferenceTimeMs: Math.max(1, Math.round(performance.now() - t0)),
        candidates: keepForegroundCandidates(candidates, fg, width, height),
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
