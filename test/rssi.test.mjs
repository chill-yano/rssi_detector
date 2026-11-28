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
  createRssiDetector,
  extractYoloCandidates,
  flipNchwHorizontalInPlace,
  wbf,
} from '../src/detector.js';
import { renderPresetRgba } from '../src/samples.js';

test('evaluateAssessment grades empty detections as Stage 0 Healthy Leaf with zero risk', () => {
  const res = evaluateAssessment([], 640, 640);
  assert.equal(res.severity.id, 'healthy');
  assert.equal(res.stageIndex, 0);
  assert.equal(res.lesionCount, 0);
  assert.equal(res.riskIndex, 0);
  assert.ok(res.actions.length >= 3);
});

test('evaluateAssessment maps foliar sickness (yellowing -> Early RSSI, sooty_mold -> Moderate, both -> Severe)', () => {
  const yellowOnly = evaluateAssessment(
    [{ box: { left: 60, top: 60, width: 360, height: 420 }, label: 'yellowing', confidence: 0.96, classIndex: 1 }],
    640,
    640,
  );
  assert.equal(yellowOnly.severity.id, 'mild');
  assert.equal(yellowOnly.stageIndex, 1);
  assert.match(yellowOnly.severity.label, /Early RSSI/);
  assert.equal(yellowOnly.yellowingCount, 1);
  assert.equal(yellowOnly.sootyMoldCount, 0);

  const sootyOnly = evaluateAssessment(
    [{ box: { left: 150, top: 120, width: 45, height: 60 }, label: 'sooty_mold', confidence: 0.89, classIndex: 0 }],
    640,
    640,
  );
  assert.equal(sootyOnly.severity.id, 'moderate');
  assert.equal(sootyOnly.stageIndex, 2);
  assert.match(sootyOnly.severity.label, /Moderate RSSI/);
  assert.equal(sootyOnly.sootyMoldCount, 1);
  assert.equal(sootyOnly.yellowingCount, 0);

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
  assert.match(coDetected.severity.label, /Severe RSSI/);
  assert.equal(coDetected.sootyMoldCount, 1);
  assert.equal(coDetected.yellowingCount, 1);
});

test('computeExactUnionArea avoids double-counting overlapping bounding boxes', () => {
  const boxA = { left: 100, top: 100, width: 100, height: 100 };
  const boxB = { left: 150, top: 100, width: 100, height: 100 };
  assert.equal(computeExactUnionArea([boxA, boxB]), 15000);
  assert.equal(computeExactUnionArea([boxA, boxA]), 10000);
});

test('2-Class Foliar CV detector stages Healthy, Early RSSI, Moderate RSSI, and Severe RSSI presets', () => {
  const detector = createRssiDetector();
  const cases = [
    ['healthy', 'healthy'],
    ['yellowing', 'mild'],
    ['sooty_mold', 'moderate'],
    ['high_risk', 'severe'],
  ];

  for (const [preset, expectedSeverity] of cases) {
    const rgba = renderPresetRgba(preset, 640, 640);
    const result = detector.detectRgba(rgba, 640, 640, { confThreshold: 0.25, iouThreshold: 0.45 });
    const assessment = evaluateAssessment(result.detections, 640, 640);
    assert.equal(
      assessment.severity.id,
      expectedSeverity,
      `Expected preset "${preset}" -> "${expectedSeverity}", got "${assessment.severity.id}"`,
    );
  }
});

test('wbf fuses multi-pass TTA candidates and calibrateNeuralCandidates tightens whole-frame yellowing boxes', () => {
  const fused = wbf(
    [
      { box: { left: 100, top: 100, width: 50, height: 80 }, classIndex: 0, score: 0.80, pass: 0 },
      { box: { left: 104, top: 102, width: 48, height: 78 }, classIndex: 0, score: 0.76, pass: 1 },
    ],
    0.45,
    100,
    true,
    true,
  );
  assert.equal(fused.length, 1);
  assert.ok(fused[0].score > 0.80);

  // Flip NCHW sanity check (2x2 planar)
  const mini = Float32Array.from([
    1, 2, 3, 4,
    5, 6, 7, 8,
    9, 10, 11, 12,
  ]);
  flipNchwHorizontalInPlace(mini, 2);
  assert.equal(mini[0], 2);
  assert.equal(mini[1], 1);
  assert.equal(mini[8], 10);

  // Calibrate whole-frame Kaggle yellowing box on a 640x640 RGBA buffer with localized yellow patch
  const rgba = renderPresetRgba('yellowing', 640, 640);
  const refined = calibrateNeuralCandidates(
    [{ box: { left: 32, top: 32, width: 576, height: 576 }, classIndex: 1, score: 0.94 }],
    rgba,
    { padX: 0, padY: 0, scale: 1, imageWidth: 640, imageHeight: 640 },
  );
  assert.equal(refined.length, 1);
  assert.ok(refined[0].box.width < 576, 'Expected mega-box to tighten around chlorotic lamina');
});

test('extractYoloCandidates parses both transposed [1, 6, 8400] and raw [1, 8400, 6] nc=2 tensors', () => {
  const rows = [
    [1.0, 4.0, 320.0, 480.0, 120.0, 200.0, 300.0, 400.0],
    [1.0, 4.0, 240.0, 360.0, 120.0, 200.0, 300.0, 400.0],
    [1.2, 8.0, 80.0, 60.0, 20.0, 20.0, 20.0, 20.0],
    [1.2, 8.0, 40.0, 90.0, 20.0, 20.0, 20.0, 20.0],
    [0.01, 0.02, 0.87, 0.04, 0.01, 0.01, 0.01, 0.01],
    [0.01, 0.01, 0.05, 0.95, 0.02, 0.01, 0.01, 0.01],
  ];
  const flatTransposed = Float32Array.from(rows.flat());
  const candsT = extractYoloCandidates(flatTransposed, [1, 6, 8], {
    minConfidence: 0.25,
    imageWidth: 640,
    imageHeight: 640,
  });
  assert.equal(candsT.length, 2);
  assert.equal(candsT[0].classIndex, 1);
  assert.equal(candsT[1].classIndex, 0);

  const anchors = 8400;
  const flatRaw = new Float32Array(anchors * 6);
  const base = 500 * 6;
  flatRaw[base] = 300;
  flatRaw[base + 1] = 200;
  flatRaw[base + 2] = 50;
  flatRaw[base + 3] = 80;
  flatRaw[base + 4] = 0.02;
  flatRaw[base + 5] = 0.93;

  const candsRaw = extractYoloCandidates(flatRaw, [1, anchors, 6], {
    minConfidence: 0.25,
    inputWidth: 640,
    inputHeight: 640,
    imageWidth: 640,
    imageHeight: 640,
  });
  assert.equal(candsRaw.length, 1);
  assert.equal(candsRaw[0].classIndex, 1);
  assert.equal(candsRaw[0].box.left, 275);
  assert.equal(candsRaw[0].box.top, 160);
});

test('Report and CSV formatters state RSSI Infection Stage and foliar sickness breakdown', () => {
  const detections = [
    {
      box: { left: 80, top: 90, width: 32, height: 54 },
      label: 'yellowing',
      confidence: 0.91,
      classIndex: 1,
    },
  ];
  const assessment = evaluateAssessment(detections, 640, 640);
  const txt = formatTextReport({
    title: 'Block B Test',
    fieldNote: 'Phil 2006-2289, East',
    engineName: 'YOLOv8n ONNX · Active',
    assessment,
    inferenceTimeMs: 42,
  });
  assert.match(txt, /RSSI SEVERITY: Stage 1 — Early RSSI Infection/);
  assert.match(txt, /1 Yellowing/);
  assert.match(txt, /Phil 2006-2289, East/);

  const parsed = JSON.parse(
    formatJsonReport({ title: 'Block B Test', fieldNote: 'Phil 2006-2289, East', assessment, detections }),
  );
  assert.equal(parsed.severity, 'mild');
  assert.equal(parsed.rssiStage, 1);
  assert.equal(parsed.symptoms.yellowing, 1);

  const csv = formatSessionCsv([
    {
      timestamp: '2026-11-28T01:00:00.000Z',
      sourceLabel: 'Row 2, North',
      assessment,
      inferenceTimeMs: 42,
      fieldNote: 'Check "stool 4"',
    },
  ]);
  assert.match(csv, /Stage 1,Early RSSI/);
  assert.match(csv, /"Row 2, North"/);
  assert.match(csv, /"Check ""stool 4"""/);
});
