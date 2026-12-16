// End-to-end check of the app's own scan code (leaf gate -> model -> foreground filter -> cutoffs -> stage)
// on a labeled split, plus any loose photos. Needs: npm install --no-save onnxruntime-node sharp
//   node test/eval_pipeline.mjs <model.onnx> <split dir with images/ labels/> [photos dir]
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import * as ort from 'onnxruntime-node';
import sharp from 'sharp';
import {
  DEFAULT_LABELS,
  buildResultFromCache,
  classConfFor,
  parseEmbeddedOnnxCalibration,
  scanLetterboxed,
} from '../src/detector.js';
import { evaluateAssessment } from '../src/assessment.js';

const SIZE = 640;
const [modelPath, splitDir, photosDir] = process.argv.slice(2);
const bytes = readFileSync(modelPath);
const calibration = parseEmbeddedOnnxCalibration(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
const session = await ort.InferenceSession.create(modelPath);
const nClasses = session.outputMetadata?.[0]?.shape?.[1] - 4 || DEFAULT_LABELS.length;
const labels = DEFAULT_LABELS.slice(0, nClasses);
const classConf = classConfFor(labels, calibration);
console.log('model', basename(modelPath), '| labels', labels.join(','), '| cutoffs', JSON.stringify(calibration?.optimal_conf || 'none (0.25)'));

// Same letterbox as the browser: fit inside 640, centered, grey #727272 padding.
async function letterbox(file) {
  const meta = await sharp(file).rotate().metadata();
  const w = meta.autoOrient?.width ?? meta.width;
  const h = meta.autoOrient?.height ?? meta.height;
  const scale = Math.min(SIZE / w, SIZE / h);
  const newW = Math.max(1, Math.round(w * scale));
  const newH = Math.max(1, Math.round(h * scale));
  const padX = Math.round((SIZE - newW) * 0.5 - 0.1);
  const padY = Math.round((SIZE - newH) * 0.5 - 0.1);
  const resized = await sharp(file).rotate().resize(newW, newH, { fit: 'fill' }).removeAlpha().raw().toBuffer();
  const rgba640 = new Uint8ClampedArray(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) {
    rgba640[i * 4] = rgba640[i * 4 + 1] = rgba640[i * 4 + 2] = 0x72;
    rgba640[i * 4 + 3] = 255;
  }
  for (let y = 0; y < newH; y++) {
    for (let x = 0; x < newW; x++) {
      const s = (y * newW + x) * 3;
      const d = ((y + padY) * SIZE + x + padX) * 4;
      rgba640[d] = resized[s];
      rgba640[d + 1] = resized[s + 1];
      rgba640[d + 2] = resized[s + 2];
    }
  }
  const nchw = new Float32Array(3 * SIZE * SIZE);
  for (let i = 0; i < SIZE * SIZE; i++) {
    nchw[i] = rgba640[i * 4] / 255;
    nchw[SIZE * SIZE + i] = rgba640[i * 4 + 1] / 255;
    nchw[2 * SIZE * SIZE + i] = rgba640[i * 4 + 2] / 255;
  }
  return { w, h, lb: { scale: Math.min(newW / w, newH / h), newW, newH, padX, padY, rgba640 }, nchw };
}

async function scan(file) {
  const { w, h, lb, nchw } = await letterbox(file);
  const tensor = new ort.Tensor('float32', nchw, [1, 3, SIZE, SIZE]);
  const cache = await scanLetterboxed(session, tensor, lb, w, h, { labels, classConf });
  const result = buildResultFromCache(cache, { confThreshold: 0.25, iouThreshold: 0.45 });
  const assessment = evaluateAssessment(result.detections, w, h, {
    isLeaf: result.isLeaf !== false,
    leafReason: result.leafReason,
    leafAreaFrac: result.leafAreaFrac,
    nearMissScore: result.nearMissScore,
  });
  return { result, assessment };
}

const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : 'n/a');

if (splitDir) {
  const images = readdirSync(join(splitDir, 'images')).sort();
  const t = { tp: 0, fp: 0, tn: 0, fn: 0 };
  const perClass = labels.map(() => ({ present: 0, found: 0 }));
  const gate = { sugarcaneRejected: 0, sugarcane: 0, objectsRejected: 0, objects: 0 };
  const stages = {};
  const misses = [];
  for (const name of images) {
    const stem = name.replace(/\.[^.]+$/, '');
    const truthClasses = new Set(
      readFileSync(join(splitDir, 'labels', `${stem}.txt`), 'utf8').split('\n').filter(Boolean).map((l) => Number(l.split(' ')[0])),
    );
    const { result, assessment } = await scan(join(splitDir, 'images', name));
    const isObject = stem.startsWith('neg_object');
    if (isObject) {
      gate.objects++;
      gate.objectsRejected += result.isLeaf === false;
    } else {
      gate.sugarcane++;
      gate.sugarcaneRejected += result.isLeaf === false;
    }
    const truth = truthClasses.size > 0;
    const pred = assessment.stageIndex > 0;
    if (truth && pred) t.tp++;
    else if (truth) {
      t.fn++;
      misses.push(`${name} -> ${assessment.severity.id}${result.isLeaf === false ? ` (gate: ${result.leafReason})` : ''}`);
    } else if (pred) {
      t.fp++;
      misses.push(`${name} (no RSSI) -> ${assessment.severity.id}: ${assessment.spotSummary}`);
    } else t.tn++;
    const found = new Set(result.detections.map((d) => d.classIndex));
    truthClasses.forEach((c) => {
      if (!perClass[c]) return;
      perClass[c].present++;
      perClass[c].found += found.has(c);
    });
    const key = stem.split('_').slice(0, -1).join('_');
    stages[key] ??= {};
    stages[key][assessment.severity.id] = (stages[key][assessment.severity.id] || 0) + 1;
  }
  const n = images.length;
  console.log(`\n${basename(splitDir)}: ${n} photos`);
  console.log(`  RSSI vs no RSSI   accuracy ${pct(t.tp + t.tn, n)} | recall ${pct(t.tp, t.tp + t.fn)} | precision ${pct(t.tp, t.tp + t.fp)} | false alarms on clean leaves/objects ${pct(t.fp, t.fp + t.tn)}`);
  console.log(`  per sign found    ${labels.map((l, i) => `${l} ${pct(perClass[i].found, perClass[i].present)} (${perClass[i].present})`).join(' | ')}`);
  console.log(`  leaf gate         sugarcane wrongly rejected ${gate.sugarcaneRejected}/${gate.sugarcane} | everyday objects rejected ${gate.objectsRejected}/${gate.objects}`);
  console.log('  stage by group   ', JSON.stringify(stages));
  console.log('  errors:\n    ' + misses.join('\n    '));
}

if (photosDir && existsSync(photosDir)) {
  console.log('\nloose photos:');
  for (const name of readdirSync(photosDir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort()) {
    const { result, assessment } = await scan(join(photosDir, name));
    const c = assessment.confidence;
    console.log(`  ${name}: ${assessment.severity.label} — ${assessment.spotSummary}${c ? ` | ${c.level} ${Math.round(c.value * 100)}%` : ''} | leaf ${Math.round((result.leafAreaFrac ?? 0) * 100)}% of photo`);
    c?.reasons.forEach((r) => console.log(`      - ${r}`));
  }
}
