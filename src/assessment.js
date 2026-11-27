export const SEVERITY_META = {
  healthy: {
    id: 'healthy',
    label: 'Healthy (No Infection)',
    shortLabel: 'Healthy',
    description:
      'No visible signs of Red Stripe or Ring Spot disease. Foliar lamina is clear and vigorous.',
  },
  mild: {
    id: 'mild',
    label: 'Mild RSSI',
    shortLabel: 'Mild',
    description:
      'Early-stage localized vascular stripes or spots along leaf blades. Low immediate canopy risk.',
  },
  moderate: {
    id: 'moderate',
    label: 'Moderate RSSI',
    shortLabel: 'Moderate',
    description:
      'Multiple active stripes and necrotic spots detected. Spreading foliar infection across the blade.',
  },
  severe: {
    id: 'severe',
    label: 'Severe RSSI',
    shortLabel: 'Severe',
    description:
      'Extensive coalescing necrotic lesions. High risk of stalk transmission, top rot, and sucrose loss.',
  },
};

const ACTIONS_BY_SEVERITY = {
  healthy: [
    {
      category: 'Routine Scouting',
      tone: 'prevention',
      instruction:
        'Continue foliar scouting every 10–14 days throughout tillering and grand growth.',
    },
    {
      category: 'Field Sanitation',
      tone: 'sanitation',
      instruction:
        'Keep inter-row drainage channels clear to prevent standing canopy humidity.',
    },
    {
      category: 'Crop Management',
      tone: 'prevention',
      instruction:
        'Maintain balanced N-P-K nutrition and check perimeter rows after heavy rain.',
    },
  ],
  mild: [
    {
      category: 'Immediate Control',
      tone: 'immediate',
      instruction:
        'Tag affected stools and re-check every 5–7 days for upward lesion progression.',
    },
    {
      category: 'Field Sanitation',
      tone: 'sanitation',
      instruction:
        'Sanitize cane knives between rows with 10% sodium hypochlorite or 70% alcohol.',
    },
    {
      category: 'Crop Management',
      tone: 'prevention',
      instruction:
        'Hold back excess top-dress nitrogen, which produces soft tissue prone to infection.',
    },
  ],
  moderate: [
    {
      category: 'Immediate Control',
      tone: 'immediate',
      instruction:
        'Apply protective copper-based bactericide or broad-spectrum fungicide (Copper Hydroxide or Mancozeb).',
    },
    {
      category: 'Field Sanitation',
      tone: 'sanitation',
      instruction:
        'Strip and remove heavily infected lower leaves to curb rain-splash dispersal.',
    },
    {
      category: 'Field Sanitation',
      tone: 'sanitation',
      instruction:
        'Open blocked furrow drains in waterlogged sections to lower relative canopy humidity.',
    },
    {
      category: 'Crop Management',
      tone: 'prevention',
      instruction:
        'Scout windward and leeward blocks within 50 m for secondary spread.',
    },
  ],
  severe: [
    {
      category: 'Immediate Control',
      tone: 'immediate',
      instruction:
        'Rogue and destroy severely infected stalks immediately to prevent top rot and systemic stalk rot.',
    },
    {
      category: 'Immediate Control',
      tone: 'immediate',
      instruction:
        'Apply targeted systemic treatment per local sugarcane extension guidance.',
    },
    {
      category: 'Field Sanitation',
      tone: 'sanitation',
      instruction:
        'Isolate the affected block; restrict machinery and crew movement into clean cane.',
    },
    {
      category: 'Crop Management',
      tone: 'prevention',
      instruction:
        'Never cut seed cane (setts) from this block; replant next cycle with resistant hybrids.',
    },
  ],
};

export function classifyMorphotype(box) {
  const w = Math.abs(box.width);
  const h = Math.abs(box.height);
  const minDim = Math.min(w, h);
  const maxDim = Math.max(w, h);
  const ratio = minDim <= 0 ? 1 : maxDim / minDim;
  return ratio >= 1.55
    ? { id: 'redStripe', label: 'Red Stripe', shortLabel: 'Stripe' }
    : { id: 'ringSpot', label: 'Ring Spot', shortLabel: 'Spot' };
}

/**
 * Exact 2D geometric union area via X-interval sweep-line so overlapping
 * bounding boxes are never double-counted.
 */
export function computeExactUnionArea(boxes) {
  if (!boxes || boxes.length === 0) return 0;
  if (boxes.length === 1) {
    return Math.max(0, boxes[0].width) * Math.max(0, boxes[0].height);
  }

  const xSet = new Set();
  for (const b of boxes) {
    if (b.width > 0 && b.height > 0) {
      xSet.add(b.left);
      xSet.add(b.left + b.width);
    }
  }
  if (xSet.size < 2) return 0;

  const xs = Array.from(xSet).sort((a, b) => a - b);
  let totalArea = 0;

  for (let i = 0; i < xs.length - 1; i++) {
    const x1 = xs[i];
    const x2 = xs[i + 1];
    const dx = x2 - x1;
    if (dx <= 0) continue;

    const midX = (x1 + x2) * 0.5;
    const intervals = [];
    for (const b of boxes) {
      const right = b.left + b.width;
      const bottom = b.top + b.height;
      if (b.left <= midX && right >= midX && bottom > b.top) {
        intervals.push([b.top, bottom]);
      }
    }
    if (intervals.length === 0) continue;

    intervals.sort((a, b) => a[0] - b[0]);
    let mergedH = 0;
    let curStart = intervals[0][0];
    let curEnd = intervals[0][1];

    for (let j = 1; j < intervals.length; j++) {
      const [nextStart, nextEnd] = intervals[j];
      if (nextStart <= curEnd) {
        if (nextEnd > curEnd) curEnd = nextEnd;
      } else {
        mergedH += curEnd - curStart;
        curStart = nextStart;
        curEnd = nextEnd;
      }
    }
    mergedH += curEnd - curStart;
    totalArea += dx * mergedH;
  }

  return totalArea;
}

export function evaluateAssessment(detections, imageWidth, imageHeight) {
  if (!detections || detections.length === 0) {
    return {
      severity: SEVERITY_META.healthy,
      lesionCount: 0,
      stripeCount: 0,
      ringSpotCount: 0,
      maxConfidence: 0,
      avgConfidence: 0,
      affectedAreaPct: 0,
      riskIndex: 0,
      actions: ACTIONS_BY_SEVERITY.healthy,
    };
  }

  const maxW = imageWidth > 0 ? imageWidth : 640;
  const maxH = imageHeight > 0 ? imageHeight : 640;
  const imageArea = maxW * maxH;

  let maxConf = 0;
  let sumConf = 0;
  let stripes = 0;
  let spots = 0;
  const clamped = [];

  for (const d of detections) {
    if (d.confidence > maxConf) maxConf = d.confidence;
    sumConf += d.confidence;

    const morph = d.morphotype || classifyMorphotype(d.box);
    if (morph.id === 'redStripe') stripes++;
    else spots++;

    const left = Math.min(Math.max(0, d.box.left), maxW);
    const top = Math.min(Math.max(0, d.box.top), maxH);
    const right = Math.min(Math.max(0, d.box.left + d.box.width), maxW);
    const bottom = Math.min(Math.max(0, d.box.top + d.box.height), maxH);
    if (right > left && bottom > top) {
      clamped.push({ left, top, width: right - left, height: bottom - top });
    }
  }

  const avgConf = sumConf / detections.length;
  const unionArea = computeExactUnionArea(clamped);
  const rawPct = Math.min(100, Math.max(0.1, (unionArea / imageArea) * 100));
  const affectedAreaPct = Number(rawPct.toFixed(1));

  let severityKey = 'severe';
  if (detections.length <= 3 && affectedAreaPct < 6.0) {
    severityKey = 'mild';
  } else if (detections.length <= 8 && affectedAreaPct < 20.0) {
    severityKey = 'moderate';
  }

  const countFactor = Math.min(1, detections.length / 12) * 52;
  const areaFactor = Math.min(1, affectedAreaPct / 28) * 33;
  const confFactor = Math.min(1, Math.max(0, avgConf)) * 15;
  const riskIndex = Math.min(100, Math.max(8, Math.round(countFactor + areaFactor + confFactor)));

  return {
    severity: SEVERITY_META[severityKey],
    lesionCount: detections.length,
    stripeCount: stripes,
    ringSpotCount: spots,
    maxConfidence: maxConf,
    avgConfidence: avgConf,
    affectedAreaPct,
    riskIndex,
    actions: ACTIONS_BY_SEVERITY[severityKey],
  };
}

export function formatTextReport({
  title = 'Sugarcane Leaf Scan',
  timestamp = new Date().toISOString(),
  fieldNote = '',
  assessment,
  inferenceTimeMs = 0,
}) {
  const lines = [
    '====================================',
    title,
    `Date: ${timestamp.replace('T', ' ').slice(0, 19)}`,
    'Target Disease: RSSI (Sugarcane Red Stripe / Ring Spot)',
  ];
  if (fieldNote.trim()) {
    lines.push(`Field / Plot Note: ${fieldNote.trim()}`);
  }
  lines.push(
    '====================================',
    `DIAGNOSIS: ${assessment.severity.label}`,
    `Composite Risk Index: ${assessment.riskIndex} / 100`,
    `Lesions Detected: ${assessment.lesionCount}`,
  );
  if (assessment.lesionCount > 0) {
    lines.push(
      `Morphotype Split: ${assessment.stripeCount} Red Stripe(s), ${assessment.ringSpotCount} Ring Spot(s)`,
      `Peak Confidence: ${(assessment.maxConfidence * 100).toFixed(1)}%`,
      `Avg Confidence: ${(assessment.avgConfidence * 100).toFixed(1)}%`,
      `Exact Foliar Union Area: ${assessment.affectedAreaPct.toFixed(1)}%`,
    );
  }
  if (inferenceTimeMs > 0) {
    lines.push(`Inference Latency: ${inferenceTimeMs}ms`);
  }
  lines.push(
    `Clinical Notes: ${assessment.severity.description}`,
    '',
    'RECOMMENDED ACTIONS:',
    ...assessment.actions.map((a, i) => `${i + 1}. [${a.category}] ${a.instruction}`),
    '====================================',
  );
  return lines.join('\n');
}

export function formatJsonReport({
  title = 'Sugarcane Leaf Scan',
  timestamp = new Date().toISOString(),
  fieldNote = '',
  assessment,
  detections = [],
  inferenceTimeMs = 0,
}) {
  const payload = {
    title,
    timestamp,
    disease: 'RSSI (Red Stripe / Ring Spot Infection)',
    ...(fieldNote.trim() ? { fieldNote: fieldNote.trim() } : {}),
    severity: assessment.severity.id,
    severityLabel: assessment.severity.label,
    riskIndex: assessment.riskIndex,
    lesionCount: assessment.lesionCount,
    morphotypes: {
      redStripe: assessment.stripeCount,
      ringSpot: assessment.ringSpotCount,
    },
    confidence: {
      max: Number(assessment.maxConfidence.toFixed(4)),
      avg: Number(assessment.avgConfidence.toFixed(4)),
    },
    affectedAreaPercentage: assessment.affectedAreaPct,
    inferenceTimeMs,
    recommendations: assessment.actions,
    detections: detections.map((d, idx) => ({
      index: idx + 1,
      label: d.label,
      morphotype: d.morphotype.label,
      confidence: Number(d.confidence.toFixed(4)),
      box: {
        left: Number(d.box.left.toFixed(1)),
        top: Number(d.box.top.toFixed(1)),
        width: Number(d.box.width.toFixed(1)),
        height: Number(d.box.height.toFixed(1)),
      },
    })),
  };
  return JSON.stringify(payload, null, 2);
}

function escapeCsvCell(value) {
  const str = String(value ?? '').replace(/"/g, '""');
  return /[",\n\r]/.test(str) ? `"${str}"` : str;
}

export function formatSessionCsv(records) {
  const header =
    'timestamp,source,severity,risk_index,lesions,red_stripes,ring_spots,max_confidence_pct,affected_area_pct,latency_ms,field_note';
  const rows = records.map((r) => {
    const a = r.assessment;
    return [
      r.timestamp,
      escapeCsvCell(r.sourceLabel),
      a.severity.shortLabel,
      a.riskIndex,
      a.lesionCount,
      a.stripeCount,
      a.ringSpotCount,
      (a.maxConfidence * 100).toFixed(1),
      a.affectedAreaPct.toFixed(1),
      r.inferenceTimeMs,
      escapeCsvCell(r.fieldNote || ''),
    ].join(',');
  });
  return [header, ...rows].join('\n');
}
