export const SAMPLE_PRESETS = [
  {
    id: 'healthy',
    title: 'Healthy',
    stageTag: '0 detections',
    subtitle: 'Clear green sugarcane lamina with zero RSSI symptoms',
  },
  {
    id: 'yellowing',
    title: 'Yellowing',
    stageTag: 'Early symptom',
    subtitle: 'Chlorotic Leaf Yellowing — early suspected scale feeding',
  },
  {
    id: 'sooty_mold',
    title: 'Sooty Mold',
    stageTag: 'Honeydew mold',
    subtitle: 'Black Sooty Mold crusts along the sugarcane leaf blade',
  },
  {
    id: 'high_risk',
    title: 'High Risk',
    stageTag: 'Mold + Yellowing',
    subtitle: 'Co-occurring Sooty Mold and Leaf Yellowing symptoms',
  },
];

const PRESET_ALIASES = {
  healthy: 'healthy',
  mild: 'yellowing',
  yellowing: 'yellowing',
  moderate: 'sooty_mold',
  sooty_mold: 'sooty_mold',
  severe: 'high_risk',
  high_risk: 'high_risk',
};

const SYMPTOM_PATCHES = {
  healthy: [],
  yellowing: [
    { cx: 255, cy: 195, rx: 24, ry: 52, kind: 'yellowing' },
    { cx: 365, cy: 425, rx: 26, ry: 56, kind: 'yellowing' },
  ],
  sooty_mold: [
    { cx: 260, cy: 135, rx: 22, ry: 38, kind: 'sooty_mold' },
    { cx: 365, cy: 255, rx: 26, ry: 32, kind: 'sooty_mold' },
    { cx: 250, cy: 385, rx: 24, ry: 42, kind: 'sooty_mold' },
    { cx: 358, cy: 510, rx: 23, ry: 34, kind: 'sooty_mold' },
  ],
  high_risk: [
    { cx: 242, cy: 120, rx: 24, ry: 46, kind: 'yellowing' },
    { cx: 368, cy: 145, rx: 24, ry: 36, kind: 'sooty_mold' },
    { cx: 258, cy: 275, rx: 25, ry: 40, kind: 'sooty_mold' },
    { cx: 372, cy: 310, rx: 25, ry: 48, kind: 'yellowing' },
    { cx: 248, cy: 435, rx: 25, ry: 46, kind: 'yellowing' },
    { cx: 362, cy: 485, rx: 26, ry: 40, kind: 'sooty_mold' },
  ],
};

const rgbaCache = new Map();

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

export function resolvePresetId(rawId) {
  return PRESET_ALIASES[rawId] || 'healthy';
}

/**
 * Generates a synthetic 640x640 RGBA buffer representing a sugarcane leaf
 * specimen with stage-authentic `sooty_mold` and `yellowing` symptoms.
 */
export function renderPresetRgba(presetId, width = 640, height = 640) {
  const canonical = resolvePresetId(presetId);
  const cacheKey = `${canonical}_${width}x${height}`;
  if (rgbaCache.has(cacheKey)) {
    return rgbaCache.get(cacheKey);
  }

  const rgba = new Uint8ClampedArray(width * height * 4);

  // 1. Specimen Obsidian stage backdrop (#070f0b tonal gradient)
  for (let y = 0; y < height; y++) {
    const vGrad = y / height;
    const bgR = clampByte(11 - vGrad * 4);
    const bgG = clampByte(20 - vGrad * 6);
    const bgB = clampByte(15 - vGrad * 5);
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      rgba[idx] = bgR;
      rgba[idx + 1] = bgG;
      rgba[idx + 2] = bgB;
      rgba[idx + 3] = 255;
    }
  }

  // 2. Curved sugarcane leaf blade with prominent lignified midrib & parallel veins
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
        const vignette = 1 - norm * 0.26;
        rgba[idx] = clampByte((isVein ? 44 : 66) * vignette);
        rgba[idx + 1] = clampByte((isVein ? 130 : 170) * vignette);
        rgba[idx + 2] = clampByte((isVein ? 48 : 64) * vignette);
      }
      rgba[idx + 3] = 255;
    }
  }

  // 3. Render `sooty_mold` (black carbonaceous honeydew crust) & `yellowing` (chlorosis)
  const specs = SYMPTOM_PATCHES[canonical] || [];
  const sx = width / 640;
  const sy = height / 640;

  for (const raw of specs) {
    const cx = Math.round(raw.cx * sx);
    const cy = Math.round(raw.cy * sy);
    const rx = Math.max(6, Math.round(raw.rx * sx));
    const ry = Math.max(6, Math.round(raw.ry * sy));
    const outerRx = Math.round(rx * 1.24);
    const outerRy = Math.round(ry * 1.2);

    for (let dy = -outerRy; dy <= outerRy; dy++) {
      const py = cy + dy;
      if (py < 0 || py >= height) continue;

      for (let dx = -outerRx; dx <= outerRx; dx++) {
        const px = cx + dx;
        if (px < 0 || px >= width) continue;

        const normDist = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
        const idx = (py * width + px) * 4;

        if (raw.kind === 'yellowing') {
          if (normDist <= 1.0) {
            const grain = ((px + py) % 5) * 2;
            rgba[idx] = clampByte(224 - normDist * 18 + grain);
            rgba[idx + 1] = clampByte(198 - normDist * 14 + grain);
            rgba[idx + 2] = clampByte(48 + normDist * 12);
          } else if (normDist <= 1.42) {
            const blend = (1.42 - normDist) / 0.42;
            rgba[idx] = clampByte(rgba[idx] * (1 - blend) + 196 * blend);
            rgba[idx + 1] = clampByte(rgba[idx + 1] * (1 - blend) + 188 * blend);
            rgba[idx + 2] = clampByte(rgba[idx + 2] * (1 - blend) + 58 * blend);
          }
        } else {
          // Black Sooty Mold crust with irregular carbonaceous speckle texture
          const speckle = ((px * 7 + py * 13) % 9) - 4;
          if (normDist <= 0.96) {
            const coreDark = normDist < 0.5 ? 28 : 38;
            rgba[idx] = clampByte(coreDark + 4 + speckle);
            rgba[idx + 1] = clampByte(coreDark + 1 + speckle);
            rgba[idx + 2] = clampByte(coreDark - 2 + speckle);
          } else if (normDist <= 1.28) {
            const blend = ((1.28 - normDist) / 0.32) * 0.65;
            rgba[idx] = clampByte(rgba[idx] * (1 - blend) + 42 * blend);
            rgba[idx + 1] = clampByte(rgba[idx + 1] * (1 - blend) + 39 * blend);
            rgba[idx + 2] = clampByte(rgba[idx + 2] * (1 - blend) + 34 * blend);
          }
        }
      }
    }
  }

  rgbaCache.set(cacheKey, rgba);
  return rgba;
}
