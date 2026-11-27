export const SAMPLE_PRESETS = [
  {
    id: 'healthy',
    title: 'Healthy',
    stageTag: '0 lesions',
    subtitle: 'Clear chlorophyll lamina with zero foliar lesions',
  },
  {
    id: 'mild',
    title: 'Mild RSSI',
    stageTag: '2 stripes',
    subtitle: '2 localized early-stage vascular Red Stripes',
  },
  {
    id: 'moderate',
    title: 'Moderate RSSI',
    stageTag: '5 lesions',
    subtitle: '5 active vascular stripes and necrotic Ring Spots',
  },
  {
    id: 'severe',
    title: 'Severe RSSI',
    stageTag: '10 lesions',
    subtitle: '10 widespread necrotic stripes and Ring Spots',
  },
];

const LESION_SPECS = {
  healthy: [],
  mild: [
    { cx: 265, cy: 215, rx: 14, ry: 35, stripe: true },
    { cx: 355, cy: 420, rx: 15, ry: 37, stripe: true },
  ],
  moderate: [
    { cx: 255, cy: 125, rx: 15, ry: 39, stripe: true },
    { cx: 370, cy: 215, rx: 27, ry: 23, stripe: false },
    { cx: 248, cy: 325, rx: 28, ry: 24, stripe: false },
    { cx: 362, cy: 430, rx: 16, ry: 41, stripe: true },
    { cx: 272, cy: 535, rx: 25, ry: 22, stripe: false },
  ],
  severe: [
    { cx: 240, cy: 90, rx: 15, ry: 34, stripe: true },
    { cx: 375, cy: 105, rx: 24, ry: 21, stripe: false },
    { cx: 255, cy: 200, rx: 16, ry: 36, stripe: true },
    { cx: 388, cy: 215, rx: 15, ry: 35, stripe: true },
    { cx: 238, cy: 310, rx: 25, ry: 22, stripe: false },
    { cx: 365, cy: 325, rx: 26, ry: 22, stripe: false },
    { cx: 252, cy: 420, rx: 16, ry: 36, stripe: true },
    { cx: 382, cy: 435, rx: 24, ry: 21, stripe: false },
    { cx: 245, cy: 535, rx: 25, ry: 21, stripe: false },
    { cx: 362, cy: 545, rx: 16, ry: 35, stripe: true },
  ],
};

const rgbaCache = new Map();

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Generates a synthetic 640x640 RGBA buffer representing a sugarcane leaf
 * blade for instant offline calibration and zero-DOM unit testing.
 */
export function renderPresetRgba(presetId, width = 640, height = 640) {
  const cacheKey = `${presetId}_${width}x${height}`;
  if (rgbaCache.has(cacheKey)) {
    return rgbaCache.get(cacheKey);
  }

  const rgba = new Uint8ClampedArray(width * height * 4);

  // 1. Dark specimen stage backdrop so the leaf blade emerges cleanly without a bright frame
  for (let y = 0; y < height; y++) {
    const vGrad = y / height;
    const bgR = clampByte(13 - vGrad * 5);
    const bgG = clampByte(24 - vGrad * 9);
    const bgB = clampByte(18 - vGrad * 7);
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      rgba[idx] = bgR;
      rgba[idx + 1] = bgG;
      rgba[idx + 2] = bgB;
      rgba[idx + 3] = 255;
    }
  }

  // 2. Curved sugarcane leaf blade with lignified central midrib & parallel veins
  for (let y = 0; y < height; y++) {
    const centerX = width * 0.5 + Math.sin(y / 115) * 26;
    const halfW = 154 + Math.sin(y / 190) * 24;
    const startX = Math.max(0, Math.round(centerX - halfW));
    const endX = Math.min(width - 1, Math.round(centerX + halfW));

    for (let x = startX; x <= endX; x++) {
      const dist = Math.abs(x - centerX);
      const norm = Math.min(1, dist / halfW);
      const idx = (y * width + x) * 4;

      if (dist < 5.5) {
        const rib = 218 - dist * 5;
        rgba[idx] = clampByte(rib - 14);
        rgba[idx + 1] = clampByte(rib + 12);
        rgba[idx + 2] = clampByte(rib - 18);
      } else {
        const isVein = (dist % 7) < 1.8;
        const vignette = 1 - norm * 0.28;
        rgba[idx] = clampByte((isVein ? 44 : 68) * vignette);
        rgba[idx + 1] = clampByte((isVein ? 128 : 168) * vignette);
        rgba[idx + 2] = clampByte((isVein ? 48 : 66) * vignette);
      }
      rgba[idx + 3] = 255;
    }
  }

  // 3. Stage-specific RSSI lesions (vascular Red Stripes & necrotic Ring Spots)
  const specs = LESION_SPECS[presetId] || [];
  const sx = width / 640;
  const sy = height / 640;

  for (const raw of specs) {
    const cx = Math.round(raw.cx * sx);
    const cy = Math.round(raw.cy * sy);
    const rx = Math.max(4, Math.round(raw.rx * sx));
    const ry = Math.max(4, Math.round(raw.ry * sy));
    const haloRx = Math.round(rx * 1.28);
    const haloRy = Math.round(ry * 1.22);

    for (let dy = -haloRy; dy <= haloRy; dy++) {
      const py = cy + dy;
      if (py < 0 || py >= height) continue;

      for (let dx = -haloRx; dx <= haloRx; dx++) {
        const px = cx + dx;
        if (px < 0 || px >= width) continue;

        const normDist = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
        const idx = (py * width + px) * 4;

        if (normDist <= 1.0) {
          if (raw.stripe) {
            const core = normDist < 0.42;
            rgba[idx] = core ? 168 : 208;
            rgba[idx + 1] = core ? 22 : 42;
            rgba[idx + 2] = core ? 24 : 38;
          } else if (normDist < 0.24) {
            rgba[idx] = 226;
            rgba[idx + 1] = 198;
            rgba[idx + 2] = 172;
          } else if (normDist < 0.68) {
            rgba[idx] = 204;
            rgba[idx + 1] = 38;
            rgba[idx + 2] = 36;
          } else {
            rgba[idx] = 158;
            rgba[idx + 1] = 20;
            rgba[idx + 2] = 22;
          }
        } else if (normDist <= 1.48) {
          const blend = clampByte(((1.48 - normDist) / 0.48) * 115) / 255;
          rgba[idx] = clampByte(rgba[idx] * (1 - blend) + 188 * blend);
          rgba[idx + 1] = clampByte(rgba[idx + 1] * (1 - blend) + 196 * blend);
          rgba[idx + 2] = clampByte(rgba[idx + 2] * (1 - blend) + 64 * blend);
        }
      }
    }
  }

  rgbaCache.set(cacheKey, rgba);
  return rgba;
}
