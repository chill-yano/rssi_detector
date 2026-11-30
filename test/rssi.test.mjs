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
  calibrateNeuralCandidates,
  classifyFoliarPixel,
  createRssiDetector,
  extractYoloCandidates,
  flipNchwHorizontalInPlace,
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

test('classifyFoliarPixel & calibrateNeuralCandidates reject human skin and snap boxes to sick leaf', () => {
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

  const refined = calibrateNeuralCandidates(
    [{ box: { left: 150, top: 20, width: 390, height: 590 }, classIndex: 1, score: 0.82 }],
    buf,
    { padX: 0, padY: 0, scale: 1, imageWidth: 640, imageHeight: 640 },
  );
  assert.equal(refined.length, 1);
  const rightEdge = refined[0].box.left + refined[0].box.width;
  assert.ok(rightEdge < 280, `Expected hand (x>=250..520) excluded, got rightEdge=${rightEdge}`);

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
