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
  createRssiDetector,
  extractYoloCandidates,
} from '../src/detector.js';
import { renderPresetRgba } from '../src/samples.js';

test('evaluateAssessment grades empty detections as Healthy with zero risk', () => {
  const res = evaluateAssessment([], 640, 640);
  assert.equal(res.severity.id, 'healthy');
  assert.equal(res.lesionCount, 0);
  assert.equal(res.riskIndex, 0);
  assert.ok(res.actions.length >= 3);
});

test('evaluateAssessment classifies Red Stripe vs Ring Spot morphotypes and stages Mild', () => {
  const detections = [
    { box: { left: 100, top: 100, width: 18, height: 48 }, label: 'rssi', confidence: 0.88, classIndex: 0 },
    { box: { left: 220, top: 210, width: 34, height: 30 }, label: 'rssi', confidence: 0.92, classIndex: 0 },
  ];
  const res = evaluateAssessment(detections, 640, 640);
  assert.equal(res.severity.id, 'mild');
  assert.equal(res.stripeCount, 1);
  assert.equal(res.ringSpotCount, 1);
  assert.equal(res.maxConfidence, 0.92);
});

test('computeExactUnionArea avoids double-counting overlapping bounding boxes', () => {
  const boxA = { left: 100, top: 100, width: 100, height: 100 }; // 10,000
  const boxB = { left: 150, top: 100, width: 100, height: 100 }; // 10,000, overlap 5,000
  assert.equal(computeExactUnionArea([boxA, boxB]), 15000);
  assert.equal(computeExactUnionArea([boxA, boxA]), 10000);
});

test('Spatial CV detector accurately stages Healthy, Mild, Moderate, and Severe synthetic leaves', () => {
  const detector = createRssiDetector();

  for (const expected of ['healthy', 'mild', 'moderate', 'severe']) {
    const rgba = renderPresetRgba(expected, 640, 640);
    const result = detector.detectRgba(rgba, 640, 640, { confThreshold: 0.25, iouThreshold: 0.45 });
    const assessment = evaluateAssessment(result.detections, 640, 640);
    assert.equal(
      assessment.severity.id,
      expected,
      `Expected preset "${expected}" to evaluate as "${expected}", got "${assessment.severity.id}" (${result.detections.length} lesions)`,
    );
  }
});

test('Candidate cache re-filters thresholds without re-scanning pixels', () => {
  const detector = createRssiDetector();
  const rgba = renderPresetRgba('moderate', 640, 640);
  const initial = detector.detectRgba(rgba, 640, 640, { confThreshold: 0.25, iouThreshold: 0.45 });
  const strict = detector.reapplyThresholds({ confThreshold: 0.92, iouThreshold: 0.45 });

  assert.ok(strict);
  assert.ok(strict.detections.length <= initial.detections.length);
});

test('extractYoloCandidates parses transposed [1, 5, 8] YOLOv8 tensors in pixel space', () => {
  const rows = [
    [1.0, 4.0, 320.0, 500.0, 120.0, 200.0, 300.0, 400.0], // cx
    [1.0, 4.0, 240.0, 500.0, 120.0, 200.0, 300.0, 400.0], // cy
    [1.2, 8.0, 80.0, 40.0, 20.0, 20.0, 20.0, 20.0],       // bw
    [1.2, 8.0, 40.0, 40.0, 20.0, 20.0, 20.0, 20.0],       // bh
    [0.01, 0.02, 0.91, 0.03, 0.01, 0.01, 0.01, 0.01],     // class 0 score
  ];
  const flat = Float32Array.from(rows.flat());
  const cands = extractYoloCandidates(flat, [1, 5, 8], {
    minConfidence: 0.25,
    imageWidth: 640,
    imageHeight: 640,
  });

  assert.equal(cands.length, 1);
  assert.equal(cands[0].box.left, 280);
  assert.equal(cands[0].box.top, 220);
  assert.equal(cands[0].box.width, 80);
  assert.equal(cands[0].box.height, 40);
});

test('Report and CSV formatters escape commas/quotes and preserve clinical metadata', () => {
  const detections = [
    {
      box: { left: 80, top: 90, width: 20, height: 48 },
      label: 'rssi',
      confidence: 0.91,
      classIndex: 0,
      morphotype: { id: 'redStripe', label: 'Red Stripe', shortLabel: 'Stripe' },
    },
  ];
  const assessment = evaluateAssessment(detections, 640, 640);
  const txt = formatTextReport({
    title: 'Block B Test',
    fieldNote: 'Co 86032, East',
    assessment,
    inferenceTimeMs: 4,
  });
  assert.match(txt, /DIAGNOSIS: Mild RSSI/);
  assert.match(txt, /Co 86032, East/);

  const parsed = JSON.parse(
    formatJsonReport({ title: 'Block B Test', fieldNote: 'Co 86032, East', assessment, detections }),
  );
  assert.equal(parsed.severity, 'mild');
  assert.equal(parsed.detections.length, 1);

  const csv = formatSessionCsv([
    {
      timestamp: '2026-11-28T01:00:00.000Z',
      sourceLabel: 'Row 2, North',
      assessment,
      inferenceTimeMs: 4,
      fieldNote: 'Check "stool 4"',
    },
  ]);
  assert.match(csv, /"Row 2, North"/);
  assert.match(csv, /"Check ""stool 4"""/);
});
