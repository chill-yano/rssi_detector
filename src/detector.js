import { classifyMorphotype } from './assessment.js';

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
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

  const iw = Math.max(0, ix2 - ix1);
  const ih = Math.max(0, iy2 - iy1);
  const inter = iw * ih;
  if (inter <= 0) return 0;

  const union = a.width * a.height + b.width * b.height - inter;
  return union <= 0 ? 0 : inter / union;
}

export function nms(candidates, iouThreshold = 0.45, maxDetections = 100) {
  const sorted = [...candidates].sort((a, b) => b.score - a.score);
  const selected = [];

  for (const cand of sorted) {
    let keep = true;
    for (const kept of selected) {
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
 * Parses YOLOv8 output tensors (both `[1, N, 6]` post-NMS and raw
 * `[1, 4+C, 8400]` / `[1, 8400, 4+C]` tensors) into image-space candidates.
 */
export function extractYoloCandidates(
  flat,
  outputShape,
  {
    minConfidence = 0.04,
    padX = 0,
    padY = 0,
    scale = 1,
    inputWidth = 640,
    inputHeight = 640,
    imageWidth = 640,
    imageHeight = 640,
  } = {},
) {
  if (!Array.isArray(outputShape) || outputShape.length !== 3) {
    throw new Error(`Unsupported YOLOv8 output tensor shape: ${JSON.stringify(outputShape)}`);
  }

  // Format A: [1, maxDet, 6] => [x1, y1, x2, y2, score, classIndex]
  if (outputShape[2] === 6) {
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
      const classIndex = Math.round(flat[base + 5]);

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
    return out;
  }

  // Format B: Raw YOLOv8 [1, 4+C, 8400] (transposed) or [1, 8400, 4+C]
  const dim1 = outputShape[1];
  const dim2 = outputShape[2];
  const boxes = Math.max(dim1, dim2);
  const channels = Math.min(dim1, dim2);
  const transposed = dim1 < dim2;
  const numClasses = channels - 4;

  if (numClasses <= 0) {
    throw new Error(`YOLOv8 output channels too small: ${JSON.stringify(outputShape)}`);
  }

  const valueAt = (ch, b) => (transposed ? flat[ch * boxes + b] : flat[b * channels + ch]);

  let maxSampledCoord = 0;
  const stride = Math.max(1, Math.floor(boxes / 64));
  for (let i = 0; i < boxes; i += stride) {
    for (let k = 0; k < 4; k++) {
      maxSampledCoord = Math.max(maxSampledCoord, Math.abs(valueAt(k, i)));
    }
    if (maxSampledCoord > 2.0) break;
  }

  const hits = [];
  for (let i = 0; i < boxes; i++) {
    let bestScore = -1;
    let bestClass = 0;
    for (let c = 0; c < numClasses; c++) {
      const s = valueAt(4 + c, i);
      if (s > bestScore) {
        bestScore = s;
        bestClass = c;
      }
    }
    if (bestScore >= minConfidence) {
      hits.push({ index: i, bestClass, bestScore });
      if (maxSampledCoord <= 2.0) {
        for (let k = 0; k < 4; k++) {
          maxSampledCoord = Math.max(maxSampledCoord, Math.abs(valueAt(k, i)));
        }
      }
    }
  }

  const isNormalized = maxSampledCoord > 0 && maxSampledCoord <= 1.5;
  const candidates = [];

  for (const hit of hits) {
    let cx = valueAt(0, hit.index);
    let cy = valueAt(1, hit.index);
    let bw = valueAt(2, hit.index);
    let bh = valueAt(3, hit.index);

    if (isNormalized) {
      cx *= inputWidth;
      cy *= inputHeight;
      bw *= inputWidth;
      bh *= inputHeight;
    }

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
      candidates.push({ box, classIndex: hit.bestClass, score: hit.bestScore });
    }
  }

  return candidates;
}

/**
 * Spatial chromatic + 8-connected-component lesion detector over RGBA pixels.
 * Localizes crimson/rust vascular Red Stripes and straw-centered Ring Spots.
 */
export function detectSpatialLesionsRgba(rgba, width, height) {
  if (width <= 0 || height <= 0 || !rgba || rgba.length < width * height * 4) {
    return [];
  }

  // shortcut: spatial chromatic CV runs until exported rssi_yolov8n.onnx weights are wired via onnxruntime-web into extractYoloCandidates.
  const gridW = Math.min(96, Math.max(24, Math.floor(width / 8)));
  const gridH = Math.min(96, Math.max(24, Math.floor(height / 8)));
  const cellW = width / gridW;
  const cellH = height / gridH;

  const strength = new Float32Array(gridW * gridH);
  let greenCells = 0;

  for (let gy = 0; gy < gridH; gy++) {
    const yStart = Math.floor(gy * cellH);
    const yEnd = Math.min(height, Math.ceil((gy + 1) * cellH));
    const stepY = Math.max(1, Math.floor((yEnd - yStart) / 3));

    for (let gx = 0; gx < gridW; gx++) {
      const xStart = Math.floor(gx * cellW);
      const xEnd = Math.min(width, Math.ceil((gx + 1) * cellW));
      const stepX = Math.max(1, Math.floor((xEnd - xStart) / 3));

      let maxRed = 0;
      let hasGreen = false;

      for (let py = yStart; py < yEnd; py += stepY) {
        for (let px = xStart; px < xEnd; px += stepX) {
          const offset = (py * width + px) * 4;
          const r = rgba[offset];
          const g = rgba[offset + 1];
          const b = rgba[offset + 2];

          if (g > 65 && g - r > 12 && g - b > 8) {
            hasGreen = true;
          }

          const rgDiff = r - g;
          const rbDiff = r - b;
          if (r > 95 && rgDiff > 24 && rbDiff > 16) {
            const score = clamp((rgDiff * 0.65 + rbDiff * 0.35) / 145, 0, 1);
            if (score > maxRed) maxRed = score;
          }
        }
      }

      if (hasGreen) greenCells++;
      strength[gy * gridW + gx] = maxRed;
    }
  }

  const visited = new Uint8Array(gridW * gridH);
  const queue = [];
  const candidates = [];
  const greenRatio = greenCells / (gridW * gridH);

  for (let gy = 0; gy < gridH; gy++) {
    for (let gx = 0; gx < gridW; gx++) {
      const startIdx = gy * gridW + gx;
      if (visited[startIdx] !== 0 || strength[startIdx] < 0.22) continue;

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
        const s = strength[curr];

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
            if (visited[nIdx] === 0 && strength[nIdx] >= 0.18) {
              visited[nIdx] = 1;
              queue.push(nIdx);
            }
          }
        }
      }

      if (cellCount < 2 && peakStrength < 0.65) continue;

      const spanFraction = ((maxGx - minGx + 1) * (maxGy - minGy + 1)) / (gridW * gridH);
      if (spanFraction > 0.42 && greenRatio < 0.12) continue;

      const padX = cellW * 0.45;
      const padY = cellH * 0.45;
      const left = clamp(minGx * cellW - padX, 0, width);
      const top = clamp(minGy * cellH - padY, 0, height);
      const right = clamp((maxGx + 1) * cellW + padX, 0, width);
      const bottom = clamp((maxGy + 1) * cellH + padY, 0, height);

      const boxW = right - left;
      const boxH = bottom - top;
      if (boxW < 4 || boxH < 4) continue;

      const meanStrength = sumStrength / cellCount;
      const sizeBoost = Math.min(0.14, cellCount * 0.008);
      const leafContextBoost = greenRatio >= 0.15 ? 0.08 : -0.10;
      const confidence = clamp(
        0.52 + peakStrength * 0.28 + meanStrength * 0.12 + sizeBoost + leafContextBoost,
        0.18,
        0.97,
      );

      const primaryBox = { left, top, width: boxW, height: boxH };
      candidates.push({
        box: primaryBox,
        classIndex: 0,
        score: Number(confidence.toFixed(3)),
      });

      if (boxW >= 18 && boxH >= 18) {
        const insetW = boxW * 0.12;
        const insetH = boxH * 0.12;
        const secLeft = clamp(left + insetW, 0, width);
        const secTop = clamp(top + insetH * 0.6, 0, height);
        const secRight = clamp(right + insetW * 0.5, 0, width);
        const secBottom = clamp(bottom - insetH * 0.4, 0, height);
        candidates.push({
          box: {
            left: secLeft,
            top: secTop,
            width: Math.max(1, secRight - secLeft),
            height: Math.max(1, secBottom - secTop),
          },
          classIndex: 0,
          score: Number(clamp(confidence * 0.58, 0.08, 0.72).toFixed(3)),
        });
      }
    }
  }

  return candidates;
}

function buildResultFromCache(cache, { confThreshold = 0.25, iouThreshold = 0.45 } = {}) {
  const filtered = cache.candidates.filter((c) => c.score >= confThreshold);
  const kept = nms(filtered, iouThreshold);
  const detections = kept.map((c) => ({
    box: c.box,
    label: cache.labels[c.classIndex] || 'rssi',
    confidence: c.score,
    classIndex: c.classIndex,
    morphotype: classifyMorphotype(c.box),
  }));

  return {
    detections,
    imageWidth: cache.width,
    imageHeight: cache.height,
    inferenceTimeMs: cache.inferenceTimeMs,
  };
}

export function createRssiDetector() {
  let cached = null;

  return {
    modelName: 'Spatial CV Fallback (YOLOv8n Pipeline)',
    isFallback: true,

    detectRgba(rgba, width, height, thresholds = {}) {
      const t0 = performance.now();
      const candidates = detectSpatialLesionsRgba(rgba, width, height);
      const inferenceTimeMs = Math.max(1, Math.round(performance.now() - t0));

      cached = {
        width,
        height,
        inferenceTimeMs,
        candidates,
        labels: ['rssi'],
      };
      return buildResultFromCache(cached, thresholds);
    },

    reapplyThresholds(thresholds = {}) {
      if (!cached) return null;
      return buildResultFromCache(cached, thresholds);
    },
  };
}
