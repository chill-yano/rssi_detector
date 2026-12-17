export const SEVERITY_META = {
  no_leaf: {
    id: 'no_leaf',
    stage: null,
    stageTag: 'No Leaf',
    badgeText: 'No Leaf Detected',
    label: 'Please Scan a Sugarcane Leaf',
    shortLabel: 'No Leaf',
    description:
      'We could not spot a sugarcane leaf in this photo. Fill most of the frame with a single green or yellowing sugarcane leaf blade in clear daylight (15–20 cm away).',
    lowLightBadgeText: 'Too Dark',
    lowLightLabel: 'Move Into Brighter Light',
    lowLightDescription:
      'This photo is too dark to see a sugarcane leaf clearly. Move into brighter daylight or turn on the camera flashlight and frame one leaf blade.',
    stalkBadgeText: 'No Live Leaf',
    stalkLabel: 'Scan a Live Leaf Blade Instead',
    stalkDescription:
      'This photo mostly shows cut sugarcane stalks or dry straw. To check for RSSI disease, frame one live green or yellowing leaf blade up close (15–20 cm).',
    closerBadgeText: 'Too Far Away',
    closerLabel: 'Move Closer to One Leaf',
    closerDescription:
      'This photo shows many leaves from far away, where shadows between leaves can hide real symptoms. Hold 15–20 cm from one leaf blade so it fills the screen.',
    firstStep: '',
  },
  healthy: {
    id: 'healthy',
    stage: 0,
    stageTag: 'Healthy',
    badgeText: 'Stage 0 · Clear',
    label: 'No RSSI Signs Found',
    shortLabel: 'Healthy',
    // A photo can miss insects under the leaf or in shade, so never promise the leaf is healthy.
    description:
      'This scan found no scale insects, black sooty mold or yellowing on the leaf in front.',
    firstStep:
      'Keep checking the underside of lower leaves every 1–2 weeks so you catch any pests early.',
  },
  mild: {
    id: 'mild',
    stage: 1,
    stageTag: 'Early RSSI',
    badgeText: 'Stage 1 · Early Risk',
    label: 'Early Signs of RSSI',
    shortLabel: 'Early RSSI',
    description:
      'An early RSSI sign was spotted: a few scale insects or leaf yellowing, before black sooty mold has grown.',
    firstStep:
      'Turn the leaf over and check along the center vein for tiny flat bugs or white cottony spots.',
  },
  moderate: {
    id: 'moderate',
    stage: 2,
    stageTag: 'Moderate RSSI',
    badgeText: 'Stage 2 · Active Risk',
    label: 'Likely RSSI Infection',
    shortLabel: 'Moderate RSSI',
    description:
      'Clear RSSI signs were spotted: a growing scale insect colony or black sooty mold, which grows on the sticky waste feeding insects leave.',
    firstStep:
      'Spray the underside of affected leaves with soapy water, farm mineral oil, or a locally recommended scale treatment.',
  },
  severe: {
    id: 'severe',
    stage: 3,
    stageTag: 'Severe RSSI',
    badgeText: 'Stage 3 · High Risk',
    label: 'High RSSI Risk — Act Fast',
    shortLabel: 'Severe RSSI',
    description:
      'Several RSSI signs were spotted together (or heavy black mold), showing an established infestation that blocks sunlight and spreads fast.',
    firstStep:
      'Contact your local agriculture office for targeted scale control and isolate this row right away.',
  },
};

const ACTIONS_BY_SEVERITY = {
  healthy: [
    {
      category: 'Check Regularly',
      tone: 'prevention',
      instruction:
        'Look under lower sugarcane leaves every 1–2 weeks, especially along the main center vein where young insects hide.',
    },
    {
      category: 'Keep Edges Clear',
      tone: 'sanitation',
      instruction:
        'Trim tall weeds and wild grass around the plot edges so wind cannot carry scale insects onto your crop.',
    },
    {
      category: 'Balanced Fertilizer',
      tone: 'prevention',
      instruction:
        'Avoid using too much nitrogen fertilizer, which makes leaf sap softer and attracts sap-sucking insects.',
    },
  ],
  mild: [
    {
      category: 'Check Underneath',
      tone: 'immediate',
      instruction:
        'Flip yellowing leaves over and look closely along the center vein for tiny flat insects or white cottony egg sacs.',
    },
    {
      category: 'Remove Early Leaves',
      tone: 'sanitation',
      instruction:
        'Trim and bag yellow infested lower leaves now—do not drop them in the row where insects can crawl onto healthy stalks.',
    },
    {
      category: 'Protect Helpful Bugs',
      tone: 'prevention',
      instruction:
        'Avoid harsh general pesticides that kill ladybugs and natural wasps that eat scale insects.',
    },
  ],
  moderate: [
    {
      category: 'Treat Leaf Undersides',
      tone: 'immediate',
      instruction:
        'Spray agricultural mineral oil, mild potassium soap, or an approved scale spray directly onto the underside of leaves.',
    },
    {
      category: 'Clear Blackened Leaves',
      tone: 'sanitation',
      instruction:
        'Strip heavily blackened lower leaves and carry them out of the field to let sunlight and air reach the stalks.',
    },
    {
      category: 'Clean Tools & Gear',
      tone: 'sanitation',
      instruction:
        'Wipe cutting knives and brush off clothes before walking from affected rows into clean sugarcane plots.',
    },
    {
      category: 'Check Nearby Rows',
      tone: 'prevention',
      instruction:
        'Inspect plants downwind for sticky leaves or ants—ants often gather where RSSI insects are feeding.',
    },
  ],
  severe: [
    {
      category: 'Urgent Treatment',
      tone: 'immediate',
      instruction:
        'Apply targeted RSSI treatment recommended by the Sugar Regulatory Administration (SRA) or local farm technicians.',
    },
    {
      category: 'Bag & Dispose Trash',
      tone: 'immediate',
      instruction:
        'Remove and safely destroy heavily blackened, dying leaves outside the farm perimeter to stop windborne spread.',
    },
    {
      category: 'Isolate Infected Area',
      tone: 'sanitation',
      instruction:
        'Do not carry uncleaned leaves, tools, or equipment from this section into healthy sugarcane fields.',
    },
    {
      category: 'Use Clean Seed Stalks',
      tone: 'prevention',
      instruction:
        'Never cut new planting stalks (cane points) from this infected plot; only replant with clean, treated cuttings.',
    },
  ],
};

const SYMPTOMS = {
  sooty_mold: { id: 'sooty_mold', label: 'Black Sooty Mold', shortLabel: 'Black Mold', stageHint: 'Active RSSI sign' },
  yellowing: { id: 'yellowing', label: 'Leaf Yellowing', shortLabel: 'Yellowing', stageHint: 'Early RSSI sign' },
  rssi_scale: { id: 'rssi_scale', label: 'Scale Insects / Wax Sacs', shortLabel: 'Scale Insects', stageHint: 'Direct RSSI sign' },
};
const CLASS_ORDER = ['sooty_mold', 'yellowing', 'rssi_scale'];

export function getSymptomMeta(rawLabel, classIndex = 0) {
  const norm = String(rawLabel || '').trim().toLowerCase();
  return SYMPTOMS[norm] || SYMPTOMS[CLASS_ORDER[classIndex]] || SYMPTOMS.sooty_mold;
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

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function buildPlainSpotSummary(yellowingCount, sootyMoldCount, scaleCount) {
  const parts = [];
  if (scaleCount > 0) parts.push(plural(scaleCount, 'scale insect spot'));
  if (sootyMoldCount > 0) parts.push(plural(sootyMoldCount, 'black mold spot'));
  if (yellowingCount > 0) parts.push(plural(yellowingCount, 'yellow area'));
  return parts.length ? `${parts.join(' + ')} found` : 'No problem spots found';
}

const pct = (x) => `${Math.round(x * 100)}%`;

function confidenceLevel(value) {
  return value >= 0.75 ? 'High' : value >= 0.5 ? 'Medium' : 'Low';
}

const HEAVY_SCALE_COUNT = 6;
const HEAVY_MOLD_PCT = 25;

/**
 * Maps detections (`0: sooty_mold`, `1: yellowing`, `2: rssi_scale`) into 4 plain-English RSSI stages,
 * with a confidence for the stage and the reasons behind it.
 * `leafAreaFrac`: share of the photo covered by the leaf in front; `nearMissScore`: best rejected match.
 */
export function evaluateAssessment(
  detections,
  imageWidth,
  imageHeight,
  { isLeaf = true, leafReason = 'ok', leafAreaFrac = 1, nearMissScore = 0 } = {},
) {
  if (isLeaf === false) {
    const base = SEVERITY_META.no_leaf;
    let sev = base;
    let spotSummary = 'Not a sugarcane leaf';
    if (leafReason === 'too_dark') {
      sev = {
        ...base,
        badgeText: base.lowLightBadgeText,
        label: base.lowLightLabel,
        description: base.lowLightDescription,
      };
      spotSummary = 'Photo is too dark';
    } else if (leafReason === 'stalk_or_straw') {
      sev = {
        ...base,
        badgeText: base.stalkBadgeText,
        label: base.stalkLabel,
        description: base.stalkDescription,
      };
      spotSummary = 'Dry stalks or straw detected';
    } else if (leafReason === 'move_closer') {
      sev = {
        ...base,
        badgeText: base.closerBadgeText,
        label: base.closerLabel,
        description: base.closerDescription,
      };
      spotSummary = 'Wide plant view';
    }
    return {
      isLeaf: false,
      leafReason,
      severity: sev,
      stageIndex: -1,
      spotSummary,
      lesionCount: 0,
      sootyMoldCount: 0,
      yellowingCount: 0,
      scaleCount: 0,
      sootyMoldAreaPct: 0,
      yellowingAreaPct: 0,
      affectedAreaPct: 0,
      maxConfidence: 0,
      avgConfidence: 0,
      riskIndex: 0,
      confidence: null,
      actions: [],
    };
  }

  const nearMiss = Math.max(0, Math.min(1, nearMissScore || 0));
  if (!detections || detections.length === 0) {
    // nearMiss = best rejected match as a share of its cutoff: 0.9 means it almost counted.
    const value = Math.max(0.05, 1 - 0.8 * nearMiss);
    const reasons = ['No scale insects, black sooty mold or yellowing were found on the leaf in front.'];
    reasons.push(
      nearMiss >= 0.5
        ? `The strongest weak signal reached ${pct(nearMiss)} of the level needed to count, so a closer photo is worth taking.`
        : 'Nothing on the leaf came close to looking like an RSSI sign.',
    );
    reasons.push('Scale insects often hide under the leaf: check the underside too.');
    return {
      isLeaf: true,
      leafReason: 'ok',
      severity: SEVERITY_META.healthy,
      stageIndex: 0,
      spotSummary: 'No problem spots found',
      lesionCount: 0,
      sootyMoldCount: 0,
      yellowingCount: 0,
      scaleCount: 0,
      sootyMoldAreaPct: 0,
      yellowingAreaPct: 0,
      affectedAreaPct: 0,
      maxConfidence: 0,
      avgConfidence: 0,
      riskIndex: 0,
      confidence: { value: Number(value.toFixed(2)), level: confidenceLevel(value), reasons },
      actions: ACTIONS_BY_SEVERITY.healthy,
    };
  }

  const maxW = imageWidth > 0 ? imageWidth : 640;
  const maxH = imageHeight > 0 ? imageHeight : 640;
  // Areas are measured against the leaf in front, not the whole photo (background is not leaf).
  const leafArea = maxW * maxH * Math.min(1, Math.max(0.05, leafAreaFrac || 1));

  const byClass = { sooty_mold: [], yellowing: [], rssi_scale: [] };
  let maxConf = 0;
  let sumConf = 0;
  for (const d of detections) {
    maxConf = Math.max(maxConf, d.confidence);
    sumConf += d.confidence;
    const left = Math.min(Math.max(0, d.box.left), maxW);
    const top = Math.min(Math.max(0, d.box.top), maxH);
    const right = Math.min(Math.max(0, d.box.left + d.box.width), maxW);
    const bottom = Math.min(Math.max(0, d.box.top + d.box.height), maxH);
    const box = right > left && bottom > top ? { left, top, width: right - left, height: bottom - top } : null;
    byClass[(d.symptom || getSymptomMeta(d.label, d.classIndex)).id].push({ box, confidence: d.confidence });
  }

  const areaPct = (items) =>
    Number(Math.min(100, (computeExactUnionArea(items.map((i) => i.box).filter(Boolean)) / leafArea) * 100).toFixed(1));
  const top = (items) => items.reduce((m, i) => Math.max(m, i.confidence), 0);

  const scaleCount = byClass.rssi_scale.length;
  const sootyMoldCount = byClass.sooty_mold.length;
  const yellowingCount = byClass.yellowing.length;
  const sootyMoldAreaPct = areaPct(byClass.sooty_mold);
  const yellowingAreaPct = areaPct(byClass.yellowing);
  const affectedAreaPct = areaPct([...byClass.sooty_mold, ...byClass.yellowing, ...byClass.rssi_scale]);

  // Points per sign: insects feed (scale) -> leaf yellows -> honeydew grows black mold.
  const scalePts = scaleCount === 0 ? 0 : scaleCount >= HEAVY_SCALE_COUNT ? 2 : 1;
  const moldPts = sootyMoldCount === 0 ? 0 : sootyMoldAreaPct >= HEAVY_MOLD_PCT ? 3 : 2;
  const yellowPts = yellowingCount > 0 ? 1 : 0;
  const points = scalePts + moldPts + yellowPts;
  const severityKey = points >= 3 ? 'severe' : points === 2 ? 'moderate' : 'mild';

  const reasons = [];
  const evidence = [];
  if (scaleCount > 0) {
    evidence.push(top(byClass.rssi_scale));
    reasons.push(
      `${plural(scaleCount, 'scale insect spot')} found (strongest match ${pct(top(byClass.rssi_scale))})` +
        (scalePts === 2 ? ` — ${HEAVY_SCALE_COUNT} or more means a growing colony.` : ' — a direct sign of RSSI.'),
    );
  }
  if (sootyMoldCount > 0) {
    evidence.push(top(byClass.sooty_mold));
    reasons.push(
      `Black sooty mold covers about ${sootyMoldAreaPct}% of the leaf (strongest match ${pct(top(byClass.sooty_mold))})` +
        (moldPts === 3 ? ` — over ${HEAVY_MOLD_PCT}% blocks sunlight and means heavy feeding.` : ' — it grows on sticky waste left by feeding insects.'),
    );
  }
  if (yellowingCount > 0) {
    evidence.push(top(byClass.yellowing));
    reasons.push(`Leaf yellowing found on about ${yellowingAreaPct}% of the leaf (strongest match ${pct(top(byClass.yellowing))}).`);
  }

  let value = evidence.reduce((a, b) => a + b, 0) / evidence.length;
  // Near a stage line, a slightly different photo could tip the result.
  const nearLine =
    (scaleCount > 0 && Math.abs(scaleCount - HEAVY_SCALE_COUNT) <= 1) ||
    (sootyMoldCount > 0 && Math.abs(sootyMoldAreaPct - HEAVY_MOLD_PCT) <= 4);
  if (nearLine) {
    value *= 0.85;
    reasons.push('The result is close to the line between two stages, so a second photo is worth taking.');
  }
  if (points === yellowPts) {
    value *= 0.8;
    reasons.push('Yellowing alone has other causes (dry weather, low nitrogen): look for scale insects under the leaf to confirm RSSI.');
  }
  value = Math.max(0.05, Math.min(0.99, value));

  const riskIndex = Math.min(100, Math.round((points / 6) * 85 + value * 15));
  const severity = SEVERITY_META[severityKey];

  return {
    isLeaf: true,
    leafReason: 'ok',
    severity,
    stageIndex: severity.stage,
    spotSummary: buildPlainSpotSummary(yellowingCount, sootyMoldCount, scaleCount),
    lesionCount: detections.length,
    sootyMoldCount,
    yellowingCount,
    scaleCount,
    sootyMoldAreaPct,
    yellowingAreaPct,
    affectedAreaPct,
    maxConfidence: maxConf,
    avgConfidence: sumConf / detections.length,
    riskIndex,
    confidence: { value: Number(value.toFixed(2)), level: confidenceLevel(value), reasons },
    actions: ACTIONS_BY_SEVERITY[severityKey],
  };
}

export function formatTextReport({
  title = 'Sugarcane Leaf Check',
  timestamp = new Date().toISOString(),
  fieldNote = '',
  engineName = 'YOLOv8n RSSI Scanner',
  assessment,
  inferenceTimeMs = 0,
}) {
  const lines = [
    '================================================',
    `RSSI Sugarcane Leaf Report — ${title}`,
    `Date: ${timestamp.replace('T', ' ').slice(0, 19)}`,
    `Scanner: ${engineName}`,
  ];
  if (fieldNote.trim()) {
    lines.push(`Field / Row Note: ${fieldNote.trim()}`);
  }
  lines.push(
    '================================================',
    `RESULT: ${assessment.severity.label} (${assessment.severity.badgeText})`,
    `What Was Found: ${assessment.spotSummary}`,
  );
  if (assessment.confidence) {
    lines.push(
      `Confidence: ${assessment.confidence.level} (${Math.round(assessment.confidence.value * 100)}%)`,
      ...assessment.confidence.reasons.map((r) => `  - ${r}`),
    );
  }
  if (assessment.lesionCount > 0) {
    lines.push(
      `Details: ${assessment.scaleCount} Scale Insects, ${assessment.sootyMoldCount} Black Sooty Mold, ${assessment.yellowingCount} Yellowing (${assessment.affectedAreaPct.toFixed(1)}% of leaf)`,
    );
  }
  if (inferenceTimeMs > 0) {
    lines.push(`Scan Time: ${inferenceTimeMs}ms`);
  }
  lines.push(
    '',
    `Summary: ${assessment.severity.description}`,
    '',
    'HOW TO PREVENT & STOP SPREAD:',
    ...assessment.actions.map((a, i) => `${i + 1}. [${a.category}] ${a.instruction}`),
    '================================================',
  );
  return lines.join('\n');
}

export function formatJsonReport({
  title = 'Sugarcane Leaf Check',
  timestamp = new Date().toISOString(),
  fieldNote = '',
  engineName = 'YOLOv8n RSSI Scanner',
  assessment,
  detections = [],
  inferenceTimeMs = 0,
}) {
  return JSON.stringify(
    {
      title,
      timestamp,
      engine: engineName,
      ...(fieldNote.trim() ? { fieldNote: fieldNote.trim() } : {}),
      severity: assessment.severity.id,
      rssiStage: assessment.stageIndex,
      severityLabel: assessment.severity.label,
      spotSummary: assessment.spotSummary,
      riskIndex: assessment.riskIndex,
      confidence: assessment.confidence,
      lesionCount: assessment.lesionCount,
      symptoms: {
        sooty_mold: assessment.sootyMoldCount,
        yellowing: assessment.yellowingCount,
        rssi_scale: assessment.scaleCount,
      },
      affectedLeafPercentage: assessment.affectedAreaPct,
      inferenceTimeMs,
      preventionSteps: assessment.actions,
      detections: detections.map((d, idx) => ({
        index: idx + 1,
        classIndex: d.classIndex,
        label: d.label,
        symptom: d.symptom?.label || d.label,
        confidence: Number(d.confidence.toFixed(4)),
        box: {
          left: Number(d.box.left.toFixed(1)),
          top: Number(d.box.top.toFixed(1)),
          width: Number(d.box.width.toFixed(1)),
          height: Number(d.box.height.toFixed(1)),
        },
      })),
    },
    null,
    2,
  );
}

function escapeCsvCell(value) {
  const str = String(value ?? '').replace(/"/g, '""');
  return /[",\n\r]/.test(str) ? `"${str}"` : str;
}

export function formatSessionCsv(records) {
  const header =
    'timestamp,source,rssi_stage,result,confidence,scale_insect_spots,yellowing_spots,black_mold_spots,affected_leaf_pct,field_note';
  const rows = records.map((r) => {
    const a = r.assessment;
    return [
      r.timestamp,
      escapeCsvCell(r.sourceLabel),
      a.isLeaf === false || (a.stageIndex ?? 0) < 0
        ? 'No Leaf'
        : `Stage ${a.stageIndex ?? a.severity.stage ?? 0}`,
      escapeCsvCell(a.severity.shortLabel),
      a.confidence ? `${a.confidence.level} ${Math.round(a.confidence.value * 100)}%` : '',
      a.scaleCount ?? 0,
      a.yellowingCount,
      a.sootyMoldCount,
      a.affectedAreaPct.toFixed(1),
      escapeCsvCell(r.fieldNote || ''),
    ].join(',');
  });
  return [header, ...rows].join('\n');
}
