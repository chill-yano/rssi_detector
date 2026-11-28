export const SEVERITY_META = {
  healthy: {
    id: 'healthy',
    stage: 0,
    stageTag: 'Stage 0',
    label: 'Healthy Leaf · No RSSI',
    shortLabel: 'Healthy',
    pillLabel: 'Stage 0 · Healthy',
    sicknessProfile: 'No Foliar Sickness Detected',
    notebookVerdict: 'STAGE 0 — HEALTHY LEAF (No RSSI Foliar Sickness Detected)',
    description:
      'Sugarcane leaf lamina is vigorous and clear of chlorotic yellowing or sooty mold sickness. No visual indicators of RSSI infection.',
  },
  mild: {
    id: 'mild',
    stage: 1,
    stageTag: 'Stage 1',
    label: 'Early RSSI Infection',
    shortLabel: 'Early RSSI',
    pillLabel: 'Stage 1 · Early RSSI',
    sicknessProfile: 'Chlorotic Leaf Yellowing Sickness',
    notebookVerdict:
      'STAGE 1 — EARLY RSSI INFECTION (Foliar Yellowing Sickness detected — inspect leaf underside midrib)',
    description:
      'Chlorotic yellowing sickness detected on the leaf blade without black mold buildup — characteristic of early RSSI sap-feeding stress. Inspect the abaxial midrib for pioneer soft scale colonies.',
  },
  moderate: {
    id: 'moderate',
    stage: 2,
    stageTag: 'Stage 2',
    label: 'Moderate RSSI Infection',
    shortLabel: 'Moderate RSSI',
    pillLabel: 'Stage 2 · Moderate RSSI',
    sicknessProfile: 'Active Sooty Mold Foliar Sickness',
    notebookVerdict:
      'STAGE 2 — MODERATE RSSI INFECTION (Active Black Sooty Mold Sickness on honeydew exudates)',
    description:
      'Black sooty mold sickness colonizing honeydew exudates on the lamina indicates established, actively feeding RSSI scale colonies.',
  },
  severe: {
    id: 'severe',
    stage: 3,
    stageTag: 'Stage 3',
    label: 'Severe RSSI Infection',
    shortLabel: 'Severe RSSI',
    pillLabel: 'Stage 3 · Severe RSSI',
    sicknessProfile: 'Compound Sooty Mold + Yellowing Sickness',
    notebookVerdict:
      'STAGE 3 — SEVERE RSSI INFECTION (Compound Sooty Mold + Chlorotic Yellowing or heavy mold encrustation)',
    description:
      'Advanced foliar sickness combining chlorotic leaf yellowing and black sooty mold (or heavy mold encrustation), severely impairing photosynthesis and cane sucrose accumulation.',
  },
};

export const STAGE_TRACK_STEPS = [
  { stage: 0, id: 'healthy', tag: 'Stage 0', title: 'Healthy', cue: 'Clear lamina' },
  { stage: 1, id: 'mild', tag: 'Stage 1', title: 'Early RSSI', cue: 'Yellowing' },
  { stage: 2, id: 'moderate', tag: 'Stage 2', title: 'Moderate', cue: 'Sooty mold' },
  { stage: 3, id: 'severe', tag: 'Stage 3', title: 'Severe', cue: 'Mold + Yellow' },
];

const ACTIONS_BY_SEVERITY = {
  healthy: [
    {
      category: 'Routine Scouting',
      tone: 'prevention',
      instruction:
        'Scout inner and perimeter cane rows every 10–14 days, checking lower leaf undersides along the midrib for early chlorotic flecks.',
    },
    {
      category: 'Field Sanitation',
      tone: 'sanitation',
      instruction:
        'Keep field borders clear of grassy weeds and volunteer cane that harbor windborne RSSI crawlers.',
    },
    {
      category: 'Crop Nutrition',
      tone: 'prevention',
      instruction:
        'Maintain balanced N-P-K nutrition; avoid excess nitrogen that accelerates soft scale sap-feeding reproduction.',
    },
  ],
  mild: [
    {
      category: 'Early Inspection',
      tone: 'immediate',
      instruction:
        'Flip yellowing leaf blades to inspect the abaxial midrib for white waxy ovisacs and flat greenish-red RSSI nymphs causing early chlorosis.',
    },
    {
      category: 'Targeted Detrashing',
      tone: 'sanitation',
      instruction:
        'Detrash and bag symptomatic yellowing lower leaves early before crawlers establish honeydew-producing colonies across neighboring stools.',
    },
    {
      category: 'Biocontrol Conservation',
      tone: 'prevention',
      instruction:
        'Conserve natural parasitoids and coccinellid predators; avoid broad-spectrum pyrethroids that trigger secondary scale outbreaks.',
    },
  ],
  moderate: [
    {
      category: 'Immediate Control',
      tone: 'immediate',
      instruction:
        'Apply horticultural mineral oil, potassium-soap spray, or extension-approved selective insecticide directed at leaf undersides to halt honeydew and sooty mold spread.',
    },
    {
      category: 'Canopy Sanitation',
      tone: 'sanitation',
      instruction:
        'Strip sooty-mold-coated lower leaves and remove them from furrows to restore photosynthetic light interception and row airflow.',
    },
    {
      category: 'Crew Hygiene',
      tone: 'sanitation',
      instruction:
        'Sanitize knives and field gear before moving workers from moderate-infection blocks into healthy sugarcane plots.',
    },
    {
      category: 'Downwind Survey',
      tone: 'prevention',
      instruction:
        'Inspect downwind rows within 50 m for sticky honeydew sheen, ant tending, and emerging foliar yellowing.',
    },
  ],
  severe: [
    {
      category: 'Urgent Knockdown',
      tone: 'immediate',
      instruction:
        'Execute targeted systemic or translaminar RSSI knockdown per Sugar Regulatory Administration (SRA) / local agricultural extension advisories.',
    },
    {
      category: 'Infected Trash Removal',
      tone: 'immediate',
      instruction:
        'Strip and destroy heavily mold-encrusted, chlorotic foliage outside the field perimeter to halt mass crawler dispersal.',
    },
    {
      category: 'Block Quarantine',
      tone: 'sanitation',
      instruction:
        'Quarantine the affected sector; restrict movement of uncleaned cane trash, machinery, and seed pieces to clean farms.',
    },
    {
      category: 'Clean Seed Cane',
      tone: 'prevention',
      instruction:
        'Do not harvest planting setts (cane points) from this block; use hot-water or insecticide-treated clean seed cane when replanting.',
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
    ? { id: 'sooty_mold', label: 'Sooty Mold Sickness', shortLabel: 'Sooty Mold' }
    : { id: 'yellowing', label: 'Chlorotic Yellowing', shortLabel: 'Yellowing' };
}

export function getSymptomMeta(rawLabel, classIndex = 0, box = null) {
  const norm = String(rawLabel || '').trim().toLowerCase();
  if (norm === 'yellowing' || norm === 'yellow' || classIndex === 1) {
    return {
      id: 'yellowing',
      label: 'Chlorotic Yellowing',
      shortLabel: 'Yellowing',
      stageHint: 'Early RSSI cue',
    };
  }
  if (norm === 'sooty_mold' || norm === 'sootymold' || norm === 'mold' || classIndex === 0) {
    if (norm === 'rssi' && box) {
      return classifyMorphotype(box);
    }
    return {
      id: 'sooty_mold',
      label: 'Sooty Mold Sickness',
      shortLabel: 'Sooty Mold',
      stageHint: 'Active RSSI cue',
    };
  }
  return {
    id: norm || `class_${classIndex}`,
    label: rawLabel || `Class ${classIndex}`,
    shortLabel: rawLabel || `C${classIndex}`,
    stageHint: 'Foliar cue',
  };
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

/**
 * Translates Sugarcane Foliar Sickness detections (`0: sooty_mold`, `1: yellowing`)
 * and per-sickness 2D geometric union coverage into 4 clinical RSSI Infection Stages:
 *   - Stage 0 (`healthy`) : Clear green lamina, no foliar sickness
 *   - Stage 1 (`mild`)    : Early RSSI Infection (Chlorotic Leaf Yellowing without mold)
 *   - Stage 2 (`moderate`): Moderate RSSI Infection (Active Sooty Mold sickness)
 *   - Stage 3 (`severe`)  : Severe RSSI Infection (Compound Mold + Yellowing or >=22% mold crust)
 */
export function evaluateAssessment(detections, imageWidth, imageHeight) {
  if (!detections || detections.length === 0) {
    return {
      severity: SEVERITY_META.healthy,
      stageIndex: 0,
      stageTag: 'Stage 0',
      sicknessSummary: 'Clear lamina · 0 foliar sickness zones',
      stagingRationale:
        'No foliar yellowing or black sooty mold detected on the blade — graded Stage 0 (Healthy / No RSSI Infection).',
      notebookVerdict: SEVERITY_META.healthy.notebookVerdict,
      lesionCount: 0,
      sootyMoldCount: 0,
      yellowingCount: 0,
      sootyMoldAreaPct: 0,
      yellowingAreaPct: 0,
      affectedAreaPct: 0,
      maxConfidence: 0,
      avgConfidence: 0,
      riskIndex: 0,
      actions: ACTIONS_BY_SEVERITY.healthy,
    };
  }

  const maxW = imageWidth > 0 ? imageWidth : 640;
  const maxH = imageHeight > 0 ? imageHeight : 640;
  const imageArea = maxW * maxH;

  let maxConf = 0;
  let sumConf = 0;
  let sootyMoldCount = 0;
  let yellowingCount = 0;
  const allBoxes = [];
  const sootyBoxes = [];
  const yellowBoxes = [];

  for (const d of detections) {
    if (d.confidence > maxConf) maxConf = d.confidence;
    sumConf += d.confidence;

    const sym = d.symptom || d.morphotype || getSymptomMeta(d.label, d.classIndex, d.box);
    const isYellow = sym.id === 'yellowing';
    if (isYellow) yellowingCount++;
    else sootyMoldCount++;

    const left = Math.min(Math.max(0, d.box.left), maxW);
    const top = Math.min(Math.max(0, d.box.top), maxH);
    const right = Math.min(Math.max(0, d.box.left + d.box.width), maxW);
    const bottom = Math.min(Math.max(0, d.box.top + d.box.height), maxH);
    if (right > left && bottom > top) {
      const box = { left, top, width: right - left, height: bottom - top };
      allBoxes.push(box);
      if (isYellow) yellowBoxes.push(box);
      else sootyBoxes.push(box);
    }
  }

  const toPct = (area) =>
    area <= 0 ? 0 : Number(Math.min(100, Math.max(0.1, (area / imageArea) * 100)).toFixed(1));

  const avgConf = sumConf / detections.length;
  const affectedAreaPct = toPct(computeExactUnionArea(allBoxes));
  const sootyMoldAreaPct = toPct(computeExactUnionArea(sootyBoxes));
  const yellowingAreaPct = toPct(computeExactUnionArea(yellowBoxes));

  let severityKey = 'mild';
  let stagingRationale = '';

  if (sootyMoldCount > 0 && yellowingCount > 0) {
    severityKey = 'severe';
    stagingRationale = `Co-occurring Sooty Mold (${sootyMoldCount} zone${sootyMoldCount > 1 ? 's' : ''}, ${sootyMoldAreaPct}%) and Chlorotic Yellowing (${yellowingCount} zone${yellowingCount > 1 ? 's' : ''}, ${yellowingAreaPct}%) indicate compound foliar sickness — Stage 3 Severe RSSI Infection.`;
  } else if (
    sootyMoldCount > 0 &&
    (sootyMoldAreaPct >= 22.0 || affectedAreaPct >= 25.0 || sootyMoldCount > 8)
  ) {
    severityKey = 'severe';
    stagingRationale = `Extensive Sooty Mold encrustation (${sootyMoldAreaPct}% leaf union across ${sootyMoldCount} zones) exceeds coalescing threshold — Stage 3 Severe RSSI Infection.`;
  } else if (sootyMoldCount > 0) {
    severityKey = 'moderate';
    stagingRationale = `Black Sooty Mold sickness (${sootyMoldCount} zone${sootyMoldCount > 1 ? 's' : ''}, ${sootyMoldAreaPct}% union) confirms active honeydew-producing colonies — Stage 2 Moderate RSSI Infection.`;
  } else {
    severityKey = 'mild';
    const spreadNote =
      yellowingAreaPct >= 20.0 ? 'broad chlorotic lamina stress' : 'localized foliar chlorosis';
    stagingRationale = `Foliar Yellowing sickness (${yellowingCount} zone${yellowingCount > 1 ? 's' : ''}, ${yellowingAreaPct}% union · ${spreadNote}) without sooty mold indicates Stage 1 Early RSSI Infection.`;
  }

  // Monotonic stage-banded RSSI Severity Index: Stage 1 [18..40], Stage 2 [44..72], Stage 3 [75..100]
  let riskIndex = 0;
  if (severityKey === 'mild') {
    riskIndex = Math.min(
      40,
      Math.round(
        18 +
          Math.min(12, yellowingAreaPct * 0.25) +
          Math.min(5, yellowingCount * 1.4) +
          avgConf * 5,
      ),
    );
  } else if (severityKey === 'moderate') {
    riskIndex = Math.min(
      72,
      Math.round(
        44 +
          Math.min(16, sootyMoldAreaPct * 0.65) +
          Math.min(7, sootyMoldCount * 1.3) +
          avgConf * 5,
      ),
    );
  } else {
    const compoundBonus = sootyMoldCount > 0 && yellowingCount > 0 ? 6 : 0;
    riskIndex = Math.min(
      100,
      Math.round(
        75 +
          compoundBonus +
          Math.min(11, sootyMoldAreaPct * 0.4 + yellowingAreaPct * 0.18) +
          Math.min(5, detections.length * 0.75) +
          avgConf * 3,
      ),
    );
  }

  const severity = SEVERITY_META[severityKey];

  return {
    severity,
    stageIndex: severity.stage,
    stageTag: severity.stageTag,
    sicknessSummary: `${yellowingCount} Yellowing (${yellowingAreaPct}%) · ${sootyMoldCount} Sooty Mold (${sootyMoldAreaPct}%)`,
    stagingRationale,
    notebookVerdict: severity.notebookVerdict,
    lesionCount: detections.length,
    sootyMoldCount,
    yellowingCount,
    sootyMoldAreaPct,
    yellowingAreaPct,
    affectedAreaPct,
    maxConfidence: maxConf,
    avgConfidence: avgConf,
    riskIndex,
    actions: ACTIONS_BY_SEVERITY[severityKey],
  };
}

export function formatTextReport({
  title = 'Sugarcane Leaf Sickness Scan',
  timestamp = new Date().toISOString(),
  fieldNote = '',
  engineName = 'YOLOv8n RSSI Foliar Pipeline',
  assessment,
  inferenceTimeMs = 0,
}) {
  const lines = [
    '================================================',
    title,
    `Date: ${timestamp.replace('T', ' ').slice(0, 19)}`,
    'Assessment Mode: Sugarcane Leaf Sickness -> RSSI Infection Severity',
    `Engine: ${engineName}`,
  ];
  if (fieldNote.trim()) {
    lines.push(`Field / Plot Note: ${fieldNote.trim()}`);
  }
  lines.push(
    '================================================',
    `RSSI SEVERITY: ${assessment.severity.stageTag} — ${assessment.severity.label}`,
    `Foliar Sickness Profile: ${assessment.severity.sicknessProfile}`,
    `Clinical Verdict: ${assessment.notebookVerdict || assessment.severity.label}`,
    `Severity Risk Index: ${assessment.riskIndex} / 100`,
    `Sickness Zones Detected: ${assessment.lesionCount}`,
  );
  if (assessment.lesionCount > 0) {
    lines.push(
      `Foliar Sickness Breakdown: ${assessment.yellowingCount} Yellowing (${(assessment.yellowingAreaPct ?? 0).toFixed(1)}%), ${assessment.sootyMoldCount} Sooty Mold (${(assessment.sootyMoldAreaPct ?? 0).toFixed(1)}%)`,
      `Combined Sick Lamina Area: ${assessment.affectedAreaPct.toFixed(1)}%`,
      `Peak / Avg Confidence: ${(assessment.maxConfidence * 100).toFixed(1)}% / ${(assessment.avgConfidence * 100).toFixed(1)}%`,
    );
  }
  if (assessment.stagingRationale) {
    lines.push(`Staging Rationale: ${assessment.stagingRationale}`);
  }
  if (inferenceTimeMs > 0) {
    lines.push(`Inference Latency: ${inferenceTimeMs}ms`);
  }
  lines.push(
    `Pathology Notes: ${assessment.severity.description}`,
    '',
    'RECOMMENDED AGRONOMIC PROTOCOL:',
    ...assessment.actions.map((a, i) => `${i + 1}. [${a.category}] ${a.instruction}`),
    '================================================',
  );
  return lines.join('\n');
}

export function formatJsonReport({
  title = 'Sugarcane Leaf Sickness Scan',
  timestamp = new Date().toISOString(),
  fieldNote = '',
  engineName = 'YOLOv8n RSSI Foliar Pipeline',
  assessment,
  detections = [],
  inferenceTimeMs = 0,
}) {
  const payload = {
    title,
    timestamp,
    framework: 'Sugarcane Foliar Sickness -> RSSI Infection Severity Staging',
    engine: engineName,
    ...(fieldNote.trim() ? { fieldNote: fieldNote.trim() } : {}),
    severity: assessment.severity.id,
    rssiStage: assessment.stageIndex ?? assessment.severity.stage,
    rssiStageTag: assessment.severity.stageTag,
    severityLabel: assessment.severity.label,
    sicknessProfile: assessment.severity.sicknessProfile,
    stagingRationale: assessment.stagingRationale || '',
    notebookVerdict: assessment.notebookVerdict || assessment.severity.label,
    riskIndex: assessment.riskIndex,
    lesionCount: assessment.lesionCount,
    symptoms: {
      sooty_mold: assessment.sootyMoldCount,
      yellowing: assessment.yellowingCount,
      sooty_mold_area_pct: assessment.sootyMoldAreaPct ?? 0,
      yellowing_area_pct: assessment.yellowingAreaPct ?? 0,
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
      classIndex: d.classIndex,
      label: d.label,
      sicknessIndicator: (d.symptom || d.morphotype)?.label || d.label,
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
    'timestamp,source,rssi_stage,severity,risk_index,sickness_zones,yellowing_zones,sooty_mold_zones,max_confidence_pct,sick_area_pct,latency_ms,field_note';
  const rows = records.map((r) => {
    const a = r.assessment;
    return [
      r.timestamp,
      escapeCsvCell(r.sourceLabel),
      a.severity.stageTag || `Stage ${a.severity.stage ?? 0}`,
      escapeCsvCell(a.severity.shortLabel),
      a.riskIndex,
      a.lesionCount,
      a.yellowingCount,
      a.sootyMoldCount,
      (a.maxConfidence * 100).toFixed(1),
      a.affectedAreaPct.toFixed(1),
      r.inferenceTimeMs,
      escapeCsvCell(r.fieldNote || ''),
    ].join(',');
  });
  return [header, ...rows].join('\n');
}
