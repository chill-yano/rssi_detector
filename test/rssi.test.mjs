import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeExactUnionArea,
  evaluateAssessment,
  formatJsonReport,
  formatSessionCsv,
  formatTextReport,
} from '../src/assessment.js';
import {
  analyzeLeafPresence,
  classifyFoliarPixel,
  createRssiDetector,
  extractYoloCandidates,
  findForegroundLeaf,
  flipNchwHorizontalInPlace,
  keepForegroundCandidates,
  wbf,
} from '../src/detector.js';
import { renderPresetRgba } from '../src/samples.js';

test('evaluateAssessment grades empty detections as Stage 0 Healthy with beginner-friendly guidance', () => {
  const res = evaluateAssessment([], 640, 640);
  assert.equal(res.severity.id, 'healthy');
  assert.equal(res.stageIndex, 0);
  assert.equal(res.lesionCount, 0);
  assert.ok(res.actions.length >= 3);
});

test('evaluateAssessment maps leaf sickness into plain-English RSSI stages', () => {
  const yellowOnly = evaluateAssessment(
    [{ box: { left: 60, top: 60, width: 160, height: 220 }, label: 'yellowing', confidence: 0.96, classIndex: 1 }],
    640,
    640,
  );
  assert.equal(yellowOnly.severity.id, 'mild');
  assert.equal(yellowOnly.stageIndex, 1);
  assert.match(yellowOnly.severity.label, /Early Signs of RSSI/);

  const sootyOnly = evaluateAssessment(
    [{ box: { left: 150, top: 120, width: 45, height: 60 }, label: 'sooty_mold', confidence: 0.89, classIndex: 0 }],
    640,
    640,
  );
  assert.equal(sootyOnly.severity.id, 'moderate');
  assert.equal(sootyOnly.stageIndex, 2);
  assert.match(sootyOnly.severity.label, /Likely RSSI Infection/);

  const coDetected = evaluateAssessment(
    [
      { box: { left: 100, top: 100, width: 40, height: 60 }, label: 'sooty_mold', confidence: 0.88, classIndex: 0 },
      { box: { left: 240, top: 210, width: 50, height: 90 }, label: 'yellowing', confidence: 0.96, classIndex: 1 },
    ],
    640,
    640,
  );
  assert.equal(coDetected.severity.id, 'severe');
  assert.equal(coDetected.stageIndex, 3);
  assert.match(coDetected.severity.label, /High RSSI Risk/);
});

test('computeExactUnionArea avoids double-counting overlapping bounding boxes', () => {
  const boxA = { left: 100, top: 100, width: 100, height: 100 };
  const boxB = { left: 150, top: 100, width: 100, height: 100 };
  assert.equal(computeExactUnionArea([boxA, boxB]), 15000);
  assert.equal(computeExactUnionArea([boxA, boxA]), 10000);
});

test('2-Class Foliar CV detector stages Healthy, Early RSSI, Moderate RSSI, and Severe RSSI presets', () => {
  const detector = createRssiDetector();
  for (const [preset, expectedSeverity] of [
    ['healthy', 'healthy'],
    ['yellowing', 'mild'],
    ['sooty_mold', 'moderate'],
    ['high_risk', 'severe'],
  ]) {
    const rgba = renderPresetRgba(preset, 640, 640);
    const result = detector.detectRgba(rgba, 640, 640, { confThreshold: 0.25, iouThreshold: 0.45 });
    const assessment = evaluateAssessment(result.detections, 640, 640);
    assert.equal(assessment.severity.id, expectedSeverity);
  }
});

test('classifyFoliarPixel rejects skin and the foreground filter keeps only boxes on the leaf in front', () => {
  // Warm human skin (lit & shaded) must be flagged as skin, never chlorosis
  assert.equal(classifyFoliarPixel(205, 152, 115).isSkin, true);
  assert.equal(classifyFoliarPixel(205, 152, 115).isChlorotic, false);
  assert.equal(classifyFoliarPixel(118, 63, 33).isSkin, true);

  // True yellow sugarcane chlorosis must pass
  const trueYellow = classifyFoliarPixel(175, 170, 72);
  assert.equal(trueYellow.isSkin, false);
  assert.equal(trueYellow.isChlorotic, true);

  // Simulate hand (right half) holding a vertical yellowing leaf (x = 160..240)
  const buf = new Uint8ClampedArray(640 * 640 * 4);
  for (let y = 0; y < 640; y++) {
    for (let x = 0; x < 640; x++) {
      const o = (y * 640 + x) * 4;
      if (x >= 160 && x <= 200) {
        buf[o] = 95; buf[o + 1] = 162; buf[o + 2] = 72; buf[o + 3] = 255; // green leaf half
      } else if (x > 200 && x <= 245) {
        buf[o] = 178; buf[o + 1] = 172; buf[o + 2] = 74; buf[o + 3] = 255; // yellow sick margin
      } else if (x >= 250 && x <= 520) {
        buf[o] = 205; buf[o + 1] = 148; buf[o + 2] = 110; buf[o + 3] = 255; // human hand!
      } else {
        buf[o] = 22; buf[o + 1] = 34; buf[o + 2] = 24; buf[o + 3] = 255;
      }
    }
  }

  // Only boxes on the leaf in front survive: a box over the hand is dropped, a box on the leaf is kept.
  const fg = findForegroundLeaf(buf, 640, 640);
  const kept = keepForegroundCandidates(
    [
      { box: { left: 165, top: 40, width: 75, height: 500 }, classIndex: 1, score: 0.82 },
      { box: { left: 300, top: 40, width: 200, height: 500 }, classIndex: 0, score: 0.9 },
    ],
    fg,
    640,
    640,
  );
  assert.deepEqual(kept.map((c) => c.classIndex), [1]);

  const fused = wbf(
    [
      { box: { left: 100, top: 100, width: 50, height: 80 }, classIndex: 0, score: 0.8, pass: 0 },
      { box: { left: 104, top: 102, width: 48, height: 78 }, classIndex: 0, score: 0.76, pass: 1 },
    ],
    0.45,
    100,
    true,
    true,
  );
  assert.equal(fused.length, 1);

  const mini = Float32Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  flipNchwHorizontalInPlace(mini, 2);
  assert.equal(mini[0], 2);
});

test('extractYoloCandidates parses both transposed [1, 6, 8] and raw [1, 8400, 6] tensors', () => {
  const rows = [
    [1.0, 4.0, 320.0, 480.0, 120.0, 200.0, 300.0, 400.0],
    [1.0, 4.0, 240.0, 360.0, 120.0, 200.0, 300.0, 400.0],
    [1.2, 8.0, 80.0, 60.0, 20.0, 20.0, 20.0, 20.0],
    [1.2, 8.0, 40.0, 90.0, 20.0, 20.0, 20.0, 20.0],
    [0.01, 0.02, 0.87, 0.04, 0.01, 0.01, 0.01, 0.01],
    [0.01, 0.01, 0.05, 0.95, 0.02, 0.01, 0.01, 0.01],
  ];
  const candsT = extractYoloCandidates(Float32Array.from(rows.flat()), [1, 6, 8], {
    minConfidence: 0.25,
    imageWidth: 640,
    imageHeight: 640,
  });
  assert.equal(candsT.length, 2);
  assert.equal(candsT[0].classIndex, 1);

  const flatRaw = new Float32Array(8400 * 6);
  const base = 500 * 6;
  flatRaw[base] = 300; flatRaw[base + 1] = 200; flatRaw[base + 2] = 50; flatRaw[base + 3] = 80;
  flatRaw[base + 4] = 0.02; flatRaw[base + 5] = 0.93;
  const candsRaw = extractYoloCandidates(flatRaw, [1, 8400, 6], { minConfidence: 0.25 });
  assert.equal(candsRaw.length, 1);
  assert.equal(candsRaw[0].classIndex, 1);
});

test('Report and CSV formatters output beginner-friendly prevention steps and escape CSV cells', () => {
  const detections = [
    { box: { left: 80, top: 90, width: 32, height: 54 }, label: 'yellowing', confidence: 0.91, classIndex: 1 },
  ];
  const assessment = evaluateAssessment(detections, 640, 640);
  const txt = formatTextReport({
    title: 'North Plot',
    fieldNote: 'Row 4, East',
    assessment,
    inferenceTimeMs: 36,
  });
  assert.match(txt, /Early Signs of RSSI/);
  assert.match(txt, /HOW TO PREVENT & STOP SPREAD/);
  assert.match(txt, /Row 4, East/);

  const parsed = JSON.parse(formatJsonReport({ title: 'North Plot', assessment, detections }));
  assert.equal(parsed.rssiStage, 1);
  assert.ok(Array.isArray(parsed.preventionSteps));

  const csv = formatSessionCsv([
    { timestamp: '2026-11-30T01:00:00.000Z', sourceLabel: 'Row 2, North', assessment, fieldNote: 'Check "stool 4"' },
  ]);
  assert.match(csv, /Stage 1,Early RSSI/);
  assert.match(csv, /"Check ""stool 4"""/);
});

test('Non-leaf OOD gate rejects dark RGB laptop/grey keycaps with No-Leaf prompt while allowing narrow outdoor leaves against blue sky', () => {
  // 1. Simulate black ASUS TUF laptop deck + blue backlit keys + grey keycaps (R=162,G=168,B=158 -> exg=16!)
  const laptop = new Uint8ClampedArray(640 * 640 * 4);
  for (let y = 0; y < 640; y++) {
    for (let x = 0; x < 640; x++) {
      const o = (y * 640 + x) * 4;
      if (y >= 80 && y <= 240 && (x % 42 < 36) && (y % 38 < 32)) {
        laptop[o] = 35; laptop[o + 1] = 105; laptop[o + 2] = 240; laptop[o + 3] = 255; // blue backlit keyboard
      } else if (y >= 410 && (x % 52 < 46) && (y % 48 < 42)) {
        laptop[o] = 162; laptop[o + 1] = 168; laptop[o + 2] = 158; laptop[o + 3] = 255; // grey mechanical keycaps
      } else {
        laptop[o] = 26; laptop[o + 1] = 27; laptop[o + 2] = 29; laptop[o + 3] = 255; // matte black laptop chassis
      }
    }
  }

  assert.equal(classifyFoliarPixel(162, 168, 158).isGreen, false);
  const oodCheck = analyzeLeafPresence(laptop, 640, 640);
  assert.equal(oodCheck.isLeaf, false);
  assert.equal(oodCheck.reason, 'no_sugarcane_leaf');

  const detector = createRssiDetector();
  const detRes = detector.detectRgba(laptop, 640, 640, { confThreshold: 0.25 });
  assert.equal(detRes.isLeaf, false);
  assert.equal(detRes.detections.length, 0);

  const reapplied = detector.reapplyThresholds({ confThreshold: 0.05 });
  assert.equal(reapplied.isLeaf, false);
  assert.equal(reapplied.detections.length, 0);

  const noLeafAssessment = evaluateAssessment(detRes.detections, 640, 640, {
    isLeaf: detRes.isLeaf,
    leafReason: detRes.leafReason,
  });
  assert.equal(noLeafAssessment.isLeaf, false);
  assert.equal(noLeafAssessment.severity.id, 'no_leaf');
  assert.equal(noLeafAssessment.stageIndex, -1);
  assert.match(noLeafAssessment.severity.label, /Please Scan a Sugarcane Leaf/);

  // 2. Pitch-dark / covered camera lens -> too_dark guidance
  const darkBuf = new Uint8ClampedArray(640 * 640 * 4);
  for (let i = 0; i < darkBuf.length; i += 4) {
    darkBuf[i] = 8; darkBuf[i + 1] = 10; darkBuf[i + 2] = 9; darkBuf[i + 3] = 255;
  }
  const darkCheck = analyzeLeafPresence(darkBuf, 640, 640);
  assert.equal(darkCheck.isLeaf, false);
  assert.equal(darkCheck.reason, 'too_dark');
  const darkAssessment = evaluateAssessment([], 640, 640, { isLeaf: false, leafReason: darkCheck.reason });
  assert.match(darkAssessment.severity.description, /too dark/i);

  // 3. Narrow outdoor sugarcane leaf held against bright blue sky MUST pass isLeaf: true
  const skyLeaf = new Uint8ClampedArray(640 * 640 * 4);
  for (let y = 0; y < 640; y++) {
    for (let x = 0; x < 640; x++) {
      const o = (y * 640 + x) * 4;
      if (x >= 285 && x <= 345) {
        const vein = (x % 6 === 0) ? -14 : 8;
        skyLeaf[o] = 62 + vein; skyLeaf[o + 1] = 158 + vein; skyLeaf[o + 2] = 54; skyLeaf[o + 3] = 255;
      } else {
        skyLeaf[o] = 115; skyLeaf[o + 1] = 178; skyLeaf[o + 2] = 245; skyLeaf[o + 3] = 255; // bright blue sky
      }
    }
  }
  const skyCheck = analyzeLeafPresence(skyLeaf, 640, 640);
  assert.equal(skyCheck.isLeaf, true);
});

test('Canopy shadows, tan scale shells, and harvested dry stalks/straw never trigger false RSSI boxes', () => {
  // 1. Shaded dark-green leaf edges & inter-leaf canopy shadows have G > R chlorophyll bounce -> greenShadow, never sooty_mold
  const shadedEdge = classifyFoliarPixel(36, 42, 22);
  assert.equal(shadedEdge.isGreenShadow, true);
  assert.equal(shadedEdge.isSooty, false);

  // 2. Tan scale shells & dry harvested sugarcane stalks/straw have weak blue absorption -> skin/straw, never yellowing
  const tanScaleBody = classifyFoliarPixel(143, 119, 95);
  assert.equal(tanScaleBody.isSkin, true);
  assert.equal(tanScaleBody.isChlorotic, false);

  const dryStalkRind = classifyFoliarPixel(169, 128, 108);
  assert.equal(dryStalkRind.isSkin, true);
  assert.equal(dryStalkRind.isChlorotic, false);

  // 4. Pile of harvested brown sugarcane stalks & dry straw with scattered grass wisps -> stalk_or_straw prompt
  const stalkPile = new Uint8ClampedArray(640 * 640 * 4);
  for (let y = 0; y < 640; y++) {
    for (let x = 0; x < 640; x++) {
      const o = (y * 640 + x) * 4;
      if (y >= 300 && y <= 318 && x >= 100 && x <= 520) {
        stalkPile[o] = 72; stalkPile[o + 1] = 148; stalkPile[o + 2] = 60; stalkPile[o + 3] = 255; // thin grass wisp (~2%)
      } else if ((x + y) % 3 === 0) {
        stalkPile[o] = 169; stalkPile[o + 1] = 128; stalkPile[o + 2] = 108; stalkPile[o + 3] = 255; // dry straw
      } else {
        stalkPile[o] = 138; stalkPile[o + 1] = 104; stalkPile[o + 2] = 80; stalkPile[o + 3] = 255; // cut brown stalk
      }
    }
  }
  const stalkCheck = analyzeLeafPresence(stalkPile, 640, 640);
  assert.equal(stalkCheck.isLeaf, false);
  assert.equal(stalkCheck.reason, 'stalk_or_straw');
  const stalkAssessment = evaluateAssessment([], 640, 640, {
    isLeaf: stalkCheck.isLeaf,
    leafReason: stalkCheck.reason,
  });
  assert.equal(stalkAssessment.severity.id, 'no_leaf');
  assert.match(stalkAssessment.severity.label, /Scan a Live Leaf Blade Instead/);

  // 5. Strict 2-class RSSI leaf sickness preservation: outdoor pale chlorotic yellowing & marginal black sooty mold
  const paleYellow = classifyFoliarPixel(165, 171, 125);
  assert.equal(paleYellow.isChlorotic, true);
  assert.equal(paleYellow.isSkin, false);

  const marginalLeaf = new Uint8ClampedArray(640 * 640 * 4);
  for (let y = 0; y < 640; y++) {
    for (let x = 0; x < 640; x++) {
      const o = (y * 640 + x) * 4;
      if (x >= 120 && x <= 465) {
        const vein = x % 8 === 0 ? -12 : 6;
        marginalLeaf[o] = 56 + vein; marginalLeaf[o + 1] = 142 + vein; marginalLeaf[o + 2] = 54; marginalLeaf[o + 3] = 255;
      } else if (x > 465 && x <= 492) {
        marginalLeaf[o] = 30; marginalLeaf[o + 1] = 29; marginalLeaf[o + 2] = 20; marginalLeaf[o + 3] = 255; // right-edge black mold
      } else {
        marginalLeaf[o] = 195; marginalLeaf[o + 1] = 202; marginalLeaf[o + 2] = 196; marginalLeaf[o + 3] = 255; // bright bokeh background
      }
    }
  }
  // Mold on the leaf edge stays; a box out on the blurred background is dropped.
  const marginFg = findForegroundLeaf(marginalLeaf, 640, 640);
  const marginKept = keepForegroundCandidates(
    [
      { box: { left: 450, top: 40, width: 30, height: 520 }, classIndex: 0, score: 0.78 },
      { box: { left: 540, top: 200, width: 60, height: 200 }, classIndex: 0, score: 0.8 },
    ],
    marginFg,
    640,
    640,
  );
  assert.deepEqual(marginKept.map((c) => c.box.left), [450]);
});

test('Scale insects count toward the stage, and every result explains its confidence', () => {
  const box = (left, top, width = 30, height = 20) => ({ left, top, width, height });
  const scale = (n, conf = 0.9) =>
    Array.from({ length: n }, (_, i) => ({ box: box(20 + i * 35, 300), label: 'rssi_scale', confidence: conf, classIndex: 2 }));

  const fewScale = evaluateAssessment(scale(2), 640, 640);
  assert.equal(fewScale.severity.id, 'mild');
  assert.equal(fewScale.scaleCount, 2);
  assert.match(fewScale.spotSummary, /2 scale insect spots/);

  const colony = evaluateAssessment(scale(9), 640, 640);
  assert.equal(colony.severity.id, 'moderate');

  const colonyAndMold = evaluateAssessment(
    [...scale(9), { box: box(0, 0, 320, 320), label: 'sooty_mold', confidence: 0.8, classIndex: 0 }],
    640,
    640,
    { leafAreaFrac: 0.5 },
  );
  assert.equal(colonyAndMold.severity.id, 'severe');
  // 320x320 of a 640x640 photo whose leaf covers half of it: 50% of the leaf, not 25% of the photo.
  assert.equal(colonyAndMold.sootyMoldAreaPct, 50);

  for (const a of [fewScale, colony, colonyAndMold]) {
    assert.ok(a.confidence.value > 0 && a.confidence.value < 1);
    assert.match(a.confidence.level, /^(High|Medium|Low)$/);
    assert.ok(a.confidence.reasons.length >= 1);
  }
  assert.equal(colony.confidence.level, 'High');

  // Six colonies sits on the line between Early and Moderate: confidence drops and says why.
  const onLine = evaluateAssessment(scale(6), 640, 640);
  assert.ok(onLine.confidence.value < colony.confidence.value);
  assert.ok(onLine.confidence.reasons.some((r) => /close to the line/.test(r)));

  // Yellowing alone is a weak sign of RSSI.
  const yellowOnly = evaluateAssessment(
    [{ box: box(60, 60, 160, 220), label: 'yellowing', confidence: 0.9, classIndex: 1 }],
    640,
    640,
  );
  assert.ok(yellowOnly.confidence.value < 0.75);
  assert.ok(yellowOnly.confidence.reasons.some((r) => /other causes/.test(r)));

  // Healthy: certain when nothing came close, less so after a near miss.
  assert.equal(evaluateAssessment([], 640, 640).confidence.level, 'High');
  const nearMiss = evaluateAssessment([], 640, 640, { nearMissScore: 0.9 });
  assert.equal(nearMiss.confidence.level, 'Low');
  assert.ok(nearMiss.confidence.reasons.some((r) => /closer photo/.test(r)));

  assert.equal(evaluateAssessment([], 640, 640, { isLeaf: false }).confidence, null);
});

test('a mold-blackened close-up defeats the leaf mask, so every detection is kept and areas use the whole photo', () => {
  const buf = new Uint8ClampedArray(640 * 640 * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = 30; buf[i + 1] = 30; buf[i + 2] = 28; buf[i + 3] = 255; // sooty black, no green
  }
  const fg = findForegroundLeaf(buf, 640, 640);
  assert.equal(fg.mask, null);
  assert.equal(fg.areaFrac, 1);
  const cands = [{ box: { left: 10, top: 10, width: 50, height: 50 }, classIndex: 0, score: 0.6 }];
  assert.equal(keepForegroundCandidates(cands, fg, 640, 640).length, 1);
});
