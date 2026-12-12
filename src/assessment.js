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
    badgeText: 'No RSSI Signs',
    label: 'Healthy Sugarcane Leaf',
    shortLabel: 'Healthy',
    description:
      'This leaf looks green and healthy, with no yellow patches or black mold spotted.',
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
      'Yellowing was found on the leaf. Tiny RSSI scale insects often hide underneath the leaf and suck sap, turning the blade yellow before black mold appears.',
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
      'Black powdery mold (sooty mold) was spotted on the leaf. This mold grows on sticky liquid left behind by actively feeding RSSI insects.',
    scaleDescription:
      'RSSI scale insects or white waxy scale colonies were spotted directly on the leaf blade. These sap-sucking pests weaken the plant and quickly lead to black sooty mold.',
    firstStep:
      'Spray the underside and infested areas of affected leaves with soapy water, farm mineral oil, or a locally recommended scale treatment.',
  },
  severe: {
    id: 'severe',
    stage: 3,
    stageTag: 'Severe RSSI',
    badgeText: 'Stage 3 · High Risk',
    label: 'High RSSI Risk — Act Fast',
    shortLabel: 'Severe RSSI',
    description:
      'Both leaf yellowing and heavy black mold were found. A strong RSSI buildup can block sunlight, weaken the stalk, and spread quickly to nearby plants.',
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

export function getSymptomMeta(rawLabel, classIndex = 0) {
  const norm = String(rawLabel || '').trim().toLowerCase();
  if (norm === 'rssi_scale' || norm.includes('scale') || classIndex === 2) {
    return {
      id: 'rssi_scale',
      label: 'RSSI Scale Colony',
      shortLabel: 'RSSI Scale',
      stageHint: 'Active RSSI pest',
    };
  }
  if (norm === 'yellowing' || norm === 'yellow' || classIndex === 1) {
    return {
      id: 'yellowing',
      label: 'Leaf Yellowing',
      shortLabel: 'Yellowing',
      stageHint: 'Early RSSI sign',
    };
  }
  return {
    id: 'sooty_mold',
    label: 'Black Sooty Mold',
    shortLabel: 'Black Mold',
    stageHint: 'Active RSSI sign',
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

function buildPlainSpotSummary(yellowingCount, sootyMoldCount, scaleCount = 0) {
  if (yellowingCount === 0 && sootyMoldCount === 0 && scaleCount === 0) {
    return 'No problem spots found';
  }
  const parts = [];
  if (scaleCount > 0) {
    parts.push(`${scaleCount} RSSI scale spot${scaleCount > 1 ? 's' : ''}`);
  }
  if (yellowingCount > 0) {
    parts.push(`${yellowingCount} yellow area${yellowingCount > 1 ? 's' : ''}`);
  }
  if (sootyMoldCount > 0) {
    parts.push(`${sootyMoldCount} black mold spot${sootyMoldCount > 1 ? 's' : ''}`);
  }
  return `${parts.join(' + ')} found`;
}

/**
 * Maps sugarcane leaf sickness detections (`0: sooty_mold`, `1: yellowing`)
 * into 4 plain-English RSSI infection stages (`healthy`, `mild`, `moderate`, `severe`).
 */
export function evaluateAssessment(
  detections,
  imageWidth,
  imageHeight,
  { isLeaf = true, leafReason = 'ok' } = {},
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
      scaleAreaPct: 0,
      affectedAreaPct: 0,
      maxConfidence: 0,
      avgConfidence: 0,
      riskIndex: 0,
      actions: [],
    };
  }

  if (!detections || detections.length === 0) {
    const sev = SEVERITY_META.healthy;
    return {
      isLeaf: true,
      leafReason: 'ok',
      severity: sev,
      stageIndex: 0,
      spotSummary: 'No problem spots found',
      lesionCount: 0,
      sootyMoldCount: 0,
      yellowingCount: 0,
      scaleCount: 0,
      sootyMoldAreaPct: 0,
      yellowingAreaPct: 0,
      scaleAreaPct: 0,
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
  let scaleCount = 0;
  const allBoxes = [];
  const sootyBoxes = [];
  const yellowBoxes = [];
  const scaleBoxes = [];

  for (const d of detections) {
    if (d.confidence > maxConf) maxConf = d.confidence;
    sumConf += d.confidence;

    const sym = d.symptom || getSymptomMeta(d.label, d.classIndex);
    const isScale = sym.id === 'rssi_scale';
    const isYellow = sym.id === 'yellowing';
    if (isScale) scaleCount++;
    else if (isYellow) yellowingCount++;
    else sootyMoldCount++;

    const left = Math.min(Math.max(0, d.box.left), maxW);
    const top = Math.min(Math.max(0, d.box.top), maxH);
    const right = Math.min(Math.max(0, d.box.left + d.box.width), maxW);
    const bottom = Math.min(Math.max(0, d.box.top + d.box.height), maxH);
    if (right > left && bottom > top) {
      const box = { left, top, width: right - left, height: bottom - top };
      allBoxes.push(box);
      if (isScale) scaleBoxes.push(box);
      else if (isYellow) yellowBoxes.push(box);
      else sootyBoxes.push(box);
    }
  }

  const toPct = (area) =>
    area <= 0 ? 0 : Number(Math.min(100, Math.max(0.1, (area / imageArea) * 100)).toFixed(1));

  const avgConf = sumConf / detections.length;
  const affectedAreaPct = toPct(computeExactUnionArea(allBoxes));
  const sootyMoldAreaPct = toPct(computeExactUnionArea(sootyBoxes));
  const yellowingAreaPct = toPct(computeExactUnionArea(yellowBoxes));
  const scaleAreaPct = toPct(computeExactUnionArea(scaleBoxes));
  const activePestAreaPct = Number(Math.min(100, sootyMoldAreaPct + scaleAreaPct).toFixed(1));

  let severityKey = 'mild';
  if (
    (sootyMoldCount > 0 && yellowingCount > 0) ||
    (sootyMoldCount > 0 && scaleCount > 0) ||
    (scaleCount > 0 && yellowingCount > 0 && affectedAreaPct >= 14.0)
  ) {
    severityKey = 'severe';
  } else if (
    (sootyMoldCount > 0 && ((sootyMoldAreaPct >= 28.0 && maxConf >= 0.68) || sootyMoldCount >= 8)) ||
    scaleCount >= 11
  ) {
    severityKey = 'severe';
  } else if (sootyMoldCount > 0 || scaleCount > 0) {
    severityKey = 'moderate';
  } else {
    severityKey = 'mild';
  }

  let riskIndex = 0;
  if (severityKey === 'mild') {
    riskIndex = Math.min(
      40,
      Math.round(18 + Math.min(12, yellowingAreaPct * 0.25) + Math.min(5, yellowingCount * 1.4) + avgConf * 5),
    );
  } else if (severityKey === 'moderate') {
    riskIndex = Math.min(
      72,
      Math.round(
        46 +
          Math.min(16, activePestAreaPct * 0.6) +
          Math.min(8, (sootyMoldCount + scaleCount) * 1.2) +
          avgConf * 5,
      ),
    );
  } else {
    const compoundBonus = (sootyMoldCount > 0 ? 1 : 0) + (yellowingCount > 0 ? 1 : 0) + (scaleCount > 0 ? 1 : 0) >= 2 ? 6 : 0;
    riskIndex = Math.min(
      100,
      Math.round(
        75 +
          compoundBonus +
          Math.min(11, activePestAreaPct * 0.4 + yellowingAreaPct * 0.18) +
          Math.min(5, detections.length * 0.75) +
          avgConf * 3,
      ),
    );
  }

  const baseSeverity = SEVERITY_META[severityKey];
  const severity =
    severityKey === 'moderate' && scaleCount > 0 && sootyMoldCount === 0
      ? { ...baseSeverity, description: baseSeverity.scaleDescription }
      : baseSeverity;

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
    scaleAreaPct,
    affectedAreaPct,
    maxConfidence: maxConf,
    avgConfidence: avgConf,
    riskIndex,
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
  if (assessment.lesionCount > 0) {
    const scalePart = assessment.scaleCount ? `, ${assessment.scaleCount} RSSI Scale` : '';
    lines.push(
      `Details: ${assessment.yellowingCount} Yellowing, ${assessment.sootyMoldCount} Black Sooty Mold${scalePart} (${assessment.affectedAreaPct.toFixed(1)}% of photo)`,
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
      lesionCount: assessment.lesionCount,
      symptoms: {
        sooty_mold: assessment.sootyMoldCount,
        yellowing: assessment.yellowingCount,
        rssi_scale: assessment.scaleCount || 0,
      },
      affectedAreaPercentage: assessment.affectedAreaPct,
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
    'timestamp,source,rssi_stage,result,yellowing_spots,black_mold_spots,affected_area_pct,field_note';
  const rows = records.map((r) => {
    const a = r.assessment;
    return [
      r.timestamp,
      escapeCsvCell(r.sourceLabel),
      a.isLeaf === false || (a.stageIndex ?? 0) < 0
        ? 'No Leaf'
        : `Stage ${a.stageIndex ?? a.severity.stage ?? 0}`,
      escapeCsvCell(a.severity.shortLabel),
      a.yellowingCount,
      a.sootyMoldCount,
      a.affectedAreaPct.toFixed(1),
      escapeCsvCell(r.fieldNote || ''),
    ].join(',');
  });
  return [header, ...rows].join('\n');
}
