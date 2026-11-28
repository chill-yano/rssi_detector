import {
  evaluateAssessment,
  formatJsonReport,
  formatSessionCsv,
  formatTextReport,
} from './assessment.js';
import { createRssiDetector } from './detector.js';

const MAX_HISTORY_ITEMS = 20;
const MAX_DECODE_DIM = 1024;
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|heic|heif|avif|bmp|gif)$/i;

const state = {
  sourceCanvas: null,
  sourceLabel: '',
  activePreset: null,
  result: null,
  assessment: null,
  confThreshold: 0.25,
  iouThreshold: 0.45,
  deepScan: false,
  showBoxes: true,
  showLabels: true,
  selectedIndex: null,
  activeRecordId: null,
  history: [],
  mediaStream: null,
  facingMode: 'environment',
  torchEnabled: false,
  cameraPending: false,
  scanSeq: 0,
  lastStageWidth: 0,
};

const els = {
  engineStatus: document.getElementById('engine-status'),
  topbarStatusDot: document.getElementById('topbar-status-dot'),
  topbarStatusLabel: document.getElementById('topbar-status-label'),
  btnModelDrawer: document.getElementById('btn-model-drawer'),
  themeToggle: document.getElementById('theme-toggle'),
  btnCamera: document.getElementById('btn-camera'),
  btnUpload: document.getElementById('btn-upload'),
  cameraInput: document.getElementById('camera-input'),
  fileInput: document.getElementById('file-input'),
  stage: document.getElementById('specimen-stage'),
  stageEmpty: document.getElementById('stage-empty'),
  cameraLive: document.getElementById('camera-live'),
  cameraViewport: document.getElementById('camera-viewport'),
  cameraVideo: document.getElementById('camera-video'),
  btnShutter: document.getElementById('btn-shutter'),
  btnCameraCancel: document.getElementById('btn-camera-cancel'),
  btnCameraTorch: document.getElementById('btn-camera-torch'),
  btnCameraFlip: document.getElementById('btn-camera-flip'),
  canvasWrap: document.getElementById('canvas-wrap'),
  sourceTag: document.getElementById('stage-source-tag'),
  stageVerdictPill: document.getElementById('stage-verdict-pill'),
  leafCanvas: document.getElementById('leaf-canvas'),
  toggleBoxes: document.getElementById('toggle-boxes'),
  toggleLabels: document.getElementById('toggle-labels'),
  toggleCalibrate: document.getElementById('toggle-calibrate'),
  btnClear: document.getElementById('btn-clear'),
  lesionInspector: document.getElementById('lesion-inspector'),
  lesionStrip: document.getElementById('lesion-strip'),
  calibrationDrawer: document.getElementById('calibration-drawer'),
  toggleDeepScan: document.getElementById('toggle-deep-scan'),
  drawerEngineBadge: document.getElementById('drawer-engine-badge'),
  drawerEngineDot: document.getElementById('drawer-engine-dot'),
  drawerEngineLabel: document.getElementById('drawer-engine-label'),
  btnLoadOnnx: document.getElementById('btn-load-onnx'),
  btnLoadOnnxLabel: document.getElementById('btn-load-onnx-label'),
  btnClearOnnx: document.getElementById('btn-clear-onnx'),
  onnxInput: document.getElementById('onnx-input'),
  onnxMeta: document.getElementById('onnx-meta'),
  colabUrl: document.getElementById('colab-url'),
  btnColabConnect: document.getElementById('btn-colab-connect'),
  confSlider: document.getElementById('conf-slider'),
  confOutput: document.getElementById('conf-output'),
  iouSlider: document.getElementById('iou-slider'),
  iouOutput: document.getElementById('iou-output'),
  statusToast: document.getElementById('status-toast'),
  reportPlaceholder: document.getElementById('report-placeholder'),
  diagnosisPanel: document.getElementById('diagnosis-panel'),
  severityBanner: document.getElementById('severity-banner'),
  severityStagePill: document.getElementById('severity-stage-pill'),
  severitySicknessProfile: document.getElementById('severity-sickness-profile'),
  severityHeading: document.getElementById('severity-heading'),
  severityDesc: document.getElementById('severity-desc'),
  riskNumber: document.getElementById('risk-number'),
  stageTrack: document.getElementById('stage-track'),
  stagingRationale: document.getElementById('staging-rationale'),
  statStage: document.getElementById('stat-stage'),
  statSooty: document.getElementById('stat-sooty'),
  statYellowing: document.getElementById('stat-yellowing'),
  statArea: document.getElementById('stat-area'),
  statConf: document.getElementById('stat-conf'),
  statLatency: document.getElementById('stat-latency'),
  fieldNote: document.getElementById('field-note'),
  protocolList: document.getElementById('protocol-list'),
  btnDownloadTxt: document.getElementById('btn-download-txt'),
  btnDownloadJson: document.getElementById('btn-download-json'),
  btnShare: document.getElementById('btn-share'),
  logCount: document.getElementById('log-count'),
  logIncidence: document.getElementById('log-incidence'),
  logList: document.getElementById('log-list'),
  logActions: document.getElementById('log-actions'),
  btnDownloadCsv: document.getElementById('btn-download-csv'),
  btnClearLog: document.getElementById('btn-clear-log'),
};

function syncEngineStatusUi(status) {
  els.engineStatus.dataset.mode = status.mode;
  els.topbarStatusDot.dataset.mode = status.mode;
  els.topbarStatusLabel.textContent = status.modelName;

  els.drawerEngineBadge.dataset.mode = status.mode;
  els.drawerEngineDot.dataset.mode = status.mode;
  els.drawerEngineLabel.textContent = status.modelName;
  els.onnxMeta.textContent = status.metaText;
  els.btnClearOnnx.hidden = !status.hasCustomOnnx;
  els.btnLoadOnnxLabel.textContent = status.hasCustomOnnx
    ? 'Replace Custom .onnx'
    : 'Override .onnx Weights';
}

const detector = createRssiDetector({
  onStatusChange: syncEngineStatusUi,
});

let toastTimer = null;
function showToast(msg) {
  els.statusToast.textContent = msg;
  els.statusToast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.statusToast.hidden = true;
  }, 3400);
}

function createCpuCanvas(width, height) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  c.getContext('2d', { willReadFrequently: true });
  return c;
}

function releaseCanvas(c) {
  if (!c) return;
  c.width = 0;
  c.height = 0;
}

function isYellowingDetection(det) {
  const symId = (det.symptom || det.morphotype)?.id;
  return symId === 'yellowing' || det.classIndex === 1;
}

function stopCameraStream() {
  if (state.mediaStream) {
    for (const track of state.mediaStream.getTracks()) track.stop();
    state.mediaStream = null;
  }
  state.torchEnabled = false;
  els.btnCameraTorch.hidden = true;
  els.btnCameraTorch.classList.remove('is-active');
  els.btnCameraTorch.setAttribute('aria-pressed', 'false');
  els.cameraVideo.srcObject = null;
  els.cameraLive.hidden = true;
}

function updateStageVisibility() {
  const hasLeaf = Boolean(state.sourceCanvas);
  const camOpen = !els.cameraLive.hidden;
  els.stageEmpty.hidden = hasLeaf || camOpen;
  els.canvasWrap.hidden = !hasLeaf || camOpen;
  els.reportPlaceholder.hidden = hasLeaf;
  els.diagnosisPanel.hidden = !hasLeaf;
  if (!hasLeaf) {
    els.stageVerdictPill.hidden = true;
  }
}

function setDrawerOpen(open, { scrollIfEmpty = false } = {}) {
  els.calibrationDrawer.hidden = !open;
  els.toggleCalibrate.classList.toggle('is-active', open);
  els.toggleCalibrate.setAttribute('aria-expanded', String(open));
  els.btnModelDrawer.classList.toggle('is-active', open);
  els.btnModelDrawer.setAttribute('aria-expanded', String(open));
  if (open && scrollIfEmpty && !state.sourceCanvas) {
    els.calibrationDrawer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

async function runScanFromCanvas(offscreen, label, { presetId = null, recordToLog = true } = {}) {
  stopCameraStream();
  const seq = ++state.scanSeq;
  const { width, height } = offscreen;

  state.sourceCanvas = offscreen;
  state.sourceLabel = label;
  state.activePreset = presetId;
  state.selectedIndex = null;
  updateStageVisibility();

  if (!detector.isFallback) {
    els.sourceTag.textContent = state.deepScan ? 'Deep Scan 2× TTA…' : 'Grading Leaf Sickness…';
    els.stageVerdictPill.hidden = true;
    paintSpecimenCanvas({ detectionsOnly: false });
    await new Promise((r) => requestAnimationFrame(r));
  }

  let result;
  try {
    result = await detector.detect(offscreen, {
      confThreshold: state.confThreshold,
      iouThreshold: state.iouThreshold,
      deepScan: state.deepScan,
    });
  } catch (err) {
    if (seq !== state.scanSeq) return;
    showToast(`Inference error: ${err.message || err}`);
    return;
  }

  if (seq !== state.scanSeq) return;

  const assessment = evaluateAssessment(result.detections, width, height);
  state.result = result;
  state.assessment = assessment;

  if (recordToLog) {
    els.fieldNote.value = '';
    const record = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      sourceLabel: label,
      presetId,
      sourceCanvas: offscreen,
      cacheSnapshot: detector.exportCacheSnapshot(),
      result,
      assessment,
      inferenceTimeMs: result.inferenceTimeMs,
      fieldNote: '',
    };
    state.activeRecordId = record.id;
    state.history.push(record);
    while (state.history.length > MAX_HISTORY_ITEMS) {
      const evicted = state.history.shift();
      if (evicted?.sourceCanvas && evicted.sourceCanvas !== state.sourceCanvas) {
        releaseCanvas(evicted.sourceCanvas);
      }
    }
  } else {
    const rec = state.history.find((r) => r.id === state.activeRecordId);
    if (rec) {
      rec.cacheSnapshot = detector.exportCacheSnapshot();
      rec.result = result;
      rec.assessment = assessment;
      rec.inferenceTimeMs = result.inferenceTimeMs;
    }
  }

  paintSpecimenCanvas();
  renderLesionControls();
  renderDiagnosisPanel();
  renderScoutingLog();
}

function reapplyCurrentThresholds() {
  if (!state.sourceCanvas) return;
  const updated = detector.reapplyThresholds({
    confThreshold: state.confThreshold,
    iouThreshold: state.iouThreshold,
  });
  if (!updated) return;

  const assessment = evaluateAssessment(
    updated.detections,
    updated.imageWidth,
    updated.imageHeight,
  );
  state.result = updated;
  state.assessment = assessment;
  if (state.selectedIndex !== null && state.selectedIndex >= updated.detections.length) {
    state.selectedIndex = null;
  }

  const rec = state.history.find((r) => r.id === state.activeRecordId);
  if (rec) {
    rec.result = updated;
    rec.assessment = assessment;
  }

  paintSpecimenCanvas();
  renderLesionControls();
  renderDiagnosisPanel();
  renderScoutingLog();
}

// Coalesce high-rate 120Hz touch slider events into 1 paint per animation frame
let thresholdRaf = 0;
function scheduleThresholdReapply() {
  if (thresholdRaf) return;
  thresholdRaf = requestAnimationFrame(() => {
    thresholdRaf = 0;
    reapplyCurrentThresholds();
  });
}

function drawBadgeMarker(ctx, cx, cy, isYellow, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  if (isYellow) {
    const r = 3.8;
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
  } else {
    ctx.arc(cx, cy, 3.1, 0, Math.PI * 2);
  }
  ctx.fill();
}

function paintSpecimenCanvas({ detectionsOnly = true } = {}) {
  const src = state.sourceCanvas;
  if (!src) return;

  const canvas = els.leafCanvas;
  const stageW = els.stage.clientWidth || 360;
  state.lastStageWidth = stageW;

  const maxDisplayW = Math.min(640, stageW - 20);
  const scaleCss = Math.min(1, maxDisplayW / src.width, 500 / src.height);
  const cssW = Math.max(220, Math.round(src.width * scaleCss));
  const cssH = Math.max(165, Math.round(src.height * scaleCss));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);

  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.drawImage(src, 0, 0, cssW, cssH);

  if (!detectionsOnly || !state.result) return;

  const sx = cssW / src.width;
  const sy = cssH / src.height;
  const detections = state.result.detections;

  const order = detections.map((_, i) => i).sort((a, b) => {
    if (a === state.selectedIndex) return 1;
    if (b === state.selectedIndex) return -1;
    return 0;
  });

  for (const i of order) {
    const det = detections[i];
    const isSel = state.selectedIndex === i;
    const isYellow = isYellowingDetection(det);
    const x = det.box.left * sx;
    const y = det.box.top * sy;
    const w = det.box.width * sx;
    const h = det.box.height * sy;

    const classColor = isYellow ? '#fbbf24' : '#f87171';
    const strokeColor = isSel ? '#ffffff' : classColor;

    if (state.showBoxes) {
      ctx.save();
      ctx.fillStyle = isSel
        ? 'rgba(237, 245, 240, 0.16)'
        : isYellow
          ? 'rgba(251, 191, 36, 0.12)'
          : 'rgba(248, 113, 113, 0.14)';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 7);
      ctx.fill();

      ctx.setLineDash(!isSel && isYellow ? [5, 4] : []);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = isSel ? 2.2 : 1.25;
      ctx.stroke();
      ctx.setLineDash([]);

      const cLen = Math.min(14, Math.min(w, h) * 0.34);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y + cLen); ctx.lineTo(x, y); ctx.lineTo(x + cLen, y);
      ctx.moveTo(x + w - cLen, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + cLen);
      ctx.moveTo(x, y + h - cLen); ctx.lineTo(x, y + h); ctx.lineTo(x + cLen, y + h);
      ctx.moveTo(x + w - cLen, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - cLen);

      ctx.strokeStyle = isSel ? 'rgba(7, 15, 11, 0.85)' : 'rgba(7, 15, 11, 0.65)';
      ctx.lineWidth = isSel ? 5.0 : 4.0;
      ctx.stroke();

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = isSel ? 3.5 : 2.75;
      ctx.stroke();
      ctx.restore();
    }

    if (state.showLabels || isSel) {
      const sym = det.symptom || det.morphotype;
      const text = `#${i + 1} ${sym.shortLabel} ${Math.round(det.confidence * 100)}%`;
      ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const tw = ctx.measureText(text).width;
      const padH = 7.5;
      const glyphSpace = 11;
      const badgeW = tw + padH * 2 + glyphSpace;
      const badgeH = 20;
      const bx = Math.min(Math.max(2, x), Math.max(2, cssW - badgeW - 2));
      const by = y - badgeH - 4 >= 2 ? y - badgeH - 4 : Math.min(cssH - badgeH - 2, y + h + 4);

      ctx.fillStyle = isSel ? '#edf5f0' : 'rgba(7, 15, 11, 0.92)';
      ctx.strokeStyle = isSel ? '#ffffff' : classColor;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(bx, by, badgeW, badgeH, 999);
      ctx.fill();
      ctx.stroke();

      const markerColor = isSel ? (isYellow ? '#b45309' : '#b91c1c') : classColor;
      drawBadgeMarker(ctx, bx + padH + 3, by + badgeH * 0.5, isYellow, markerColor);

      ctx.fillStyle = isSel ? '#070f0b' : '#edf5f0';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + padH + glyphSpace, by + badgeH * 0.5 + 0.5);
    }
  }
}

function renderLesionControls() {
  const detections = state.result?.detections || [];
  els.sourceTag.textContent = state.sourceLabel || 'Specimen';

  if (detections.length === 0) {
    els.lesionStrip.hidden = true;
    els.lesionInspector.hidden = true;
    return;
  }

  els.lesionStrip.hidden = false;
  els.lesionStrip.replaceChildren();

  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = `lesion-chip${state.selectedIndex === null ? ' is-active' : ''}`;
  allBtn.textContent = `All Sickness (${detections.length})`;
  allBtn.addEventListener('click', () => {
    state.selectedIndex = null;
    paintSpecimenCanvas();
    renderLesionControls();
  });
  els.lesionStrip.appendChild(allBtn);

  detections.forEach((d, idx) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    const active = state.selectedIndex === idx;
    const isYellow = isYellowingDetection(d);
    const sym = d.symptom || d.morphotype;
    chip.className = `lesion-chip${active ? ' is-active' : ''}`;

    const glyph = document.createElement('span');
    glyph.className = `chip-glyph ${isYellow ? 'chip-glyph-yellowing' : 'chip-glyph-sooty'}`;
    glyph.setAttribute('aria-hidden', 'true');

    const txt = document.createElement('span');
    txt.textContent = `#${idx + 1} ${sym.shortLabel} ${Math.round(d.confidence * 100)}%`;

    chip.append(glyph, txt);
    chip.addEventListener('click', () => {
      state.selectedIndex = active ? null : idx;
      paintSpecimenCanvas();
      renderLesionControls();
    });
    els.lesionStrip.appendChild(chip);
  });

  if (state.selectedIndex !== null && detections[state.selectedIndex]) {
    const d = detections[state.selectedIndex];
    const sym = d.symptom || d.morphotype;
    const imgArea = (state.result.imageWidth || 640) * (state.result.imageHeight || 640);
    const pct = (((d.box.width * d.box.height) / imgArea) * 100).toFixed(1);
    els.lesionInspector.hidden = false;
    els.lesionInspector.replaceChildren();

    const textSpan = document.createElement('span');
    textSpan.textContent = `Zone #${state.selectedIndex + 1}: ${sym.label} (${sym.stageHint || 'RSSI cue'}) · ${(d.confidence * 100).toFixed(1)}% · ${pct}% of frame`;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'stage-tool-btn';
    closeBtn.textContent = 'Done';
    closeBtn.addEventListener('click', () => {
      state.selectedIndex = null;
      paintSpecimenCanvas();
      renderLesionControls();
    });
    els.lesionInspector.append(textSpan, closeBtn);
  } else {
    els.lesionInspector.hidden = true;
  }
}

let lastProtocolSeverityId = '';

function renderDiagnosisPanel() {
  const a = state.assessment;
  const r = state.result;
  if (!a || !r) return;

  // Populate above-the-fold RSSI Stage jump pill inside specimen toolbar
  els.stageVerdictPill.dataset.severity = a.severity.id;
  els.stageVerdictPill.replaceChildren();
  const vDot = document.createElement('span');
  vDot.className = `pill-dot dot-${a.severity.id}`;
  vDot.setAttribute('aria-hidden', 'true');
  const vTxt = document.createElement('span');
  vTxt.textContent = a.severity.pillLabel || `${a.severity.stageTag} · ${a.severity.shortLabel}`;
  els.stageVerdictPill.append(vDot, vTxt);
  els.stageVerdictPill.hidden = false;

  els.severityBanner.dataset.severity = a.severity.id;
  els.severityStagePill.textContent = a.severity.stageTag || `Stage ${a.stageIndex ?? 0}`;
  els.severitySicknessProfile.textContent = a.severity.sicknessProfile || '';
  els.severityHeading.textContent = a.severity.label;
  els.severityDesc.textContent = a.severity.description;
  els.riskNumber.textContent = String(a.riskIndex);

  // Sync 4-Stage RSSI Infection Progression Track
  const activeStage = a.stageIndex ?? a.severity.stage ?? 0;
  els.stageTrack.dataset.severity = a.severity.id;
  for (const stepEl of els.stageTrack.querySelectorAll('.stage-step')) {
    const idx = Number(stepEl.dataset.step);
    const isCurrent = idx === activeStage;
    stepEl.classList.toggle('is-reached', idx <= activeStage);
    stepEl.classList.toggle('is-current', isCurrent);
    if (isCurrent) {
      stepEl.setAttribute('aria-current', 'step');
    } else {
      stepEl.removeAttribute('aria-current');
    }
  }
  els.stagingRationale.textContent = a.stagingRationale || '';

  els.statStage.textContent = a.severity.stageTag || `Stage ${activeStage}`;
  els.statYellowing.textContent =
    a.yellowingCount > 0 ? `${a.yellowingCount} (${a.yellowingAreaPct.toFixed(1)}%)` : '0';
  els.statSooty.textContent =
    a.sootyMoldCount > 0 ? `${a.sootyMoldCount} (${a.sootyMoldAreaPct.toFixed(1)}%)` : '0';
  els.statArea.textContent = `${a.affectedAreaPct.toFixed(1)}%`;
  els.statConf.textContent = a.lesionCount > 0 ? `${(a.maxConfidence * 100).toFixed(1)}%` : '—';
  els.statLatency.textContent = `${r.inferenceTimeMs}ms${r.deepScan ? ' · 2×' : ''}`;

  if (lastProtocolSeverityId !== a.severity.id || els.protocolList.childElementCount === 0) {
    lastProtocolSeverityId = a.severity.id;
    els.protocolList.replaceChildren();
    for (const item of a.actions) {
      const li = document.createElement('li');
      li.className = 'protocol-item';

      const tag = document.createElement('span');
      tag.className = 'protocol-tag';
      tag.dataset.tone = item.tone;
      tag.textContent = item.category;

      const p = document.createElement('p');
      p.className = 'protocol-text';
      p.textContent = item.instruction;

      li.append(tag, p);
      els.protocolList.appendChild(li);
    }
  }

  els.btnShare.hidden = typeof navigator.share !== 'function';
}

function renderScoutingLog() {
  const count = state.history.length;
  els.logCount.textContent = String(count);

  if (count === 0) {
    els.logIncidence.textContent = 'No scans yet';
    els.logList.replaceChildren();
    els.logActions.hidden = true;
    return;
  }

  const infected = state.history.filter((r) => r.assessment.severity.id !== 'healthy').length;
  const pct = Math.round((infected / count) * 100);
  els.logIncidence.textContent = `${infected}/${count} RSSI-positive (${pct}%)`;
  els.logActions.hidden = false;

  els.logList.replaceChildren();
  for (let i = state.history.length - 1; i >= 0; i--) {
    const rec = state.history[i];
    const li = document.createElement('li');
    li.className = 'log-item';
    li.tabIndex = 0;

    const main = document.createElement('div');
    main.className = 'log-item-main';

    const dot = document.createElement('span');
    dot.className = `pill-dot dot-${rec.assessment.severity.id}`;

    const title = document.createElement('span');
    title.className = 'log-item-title';
    title.textContent = `${rec.assessment.severity.stageTag} · ${rec.assessment.severity.shortLabel} — ${rec.sourceLabel}`;

    main.append(dot, title);

    const meta = document.createElement('span');
    meta.className = 'log-item-meta';
    const hhmm = rec.timestamp.slice(11, 16);
    meta.textContent = `${rec.assessment.yellowingCount}Y · ${rec.assessment.sootyMoldCount}M · ${hhmm}`;

    li.append(main, meta);
    const loadRecord = () => {
      stopCameraStream();
      state.activeRecordId = rec.id;
      state.sourceCanvas = rec.sourceCanvas;
      state.sourceLabel = rec.sourceLabel;
      state.activePreset = rec.presetId;
      state.selectedIndex = null;
      els.fieldNote.value = rec.fieldNote || '';

      const restored = rec.cacheSnapshot
        ? detector.restoreCache(rec.cacheSnapshot, {
            confThreshold: state.confThreshold,
            iouThreshold: state.iouThreshold,
          })
        : rec.result;
      state.result = restored || rec.result;
      state.assessment = evaluateAssessment(
        state.result.detections,
        state.result.imageWidth,
        state.result.imageHeight,
      );

      updateStageVisibility();
      paintSpecimenCanvas();
      renderLesionControls();
      renderDiagnosisPanel();
    };
    li.addEventListener('click', loadRecord);
    li.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        loadRecord();
      }
    });
    els.logList.appendChild(li);
  }
}

async function loadUrlDebugSample(rawPresetId) {
  const { renderPresetRgba, resolvePresetId, SAMPLE_PRESETS } = await import('./samples.js');
  const canonical = resolvePresetId(rawPresetId);
  const meta = SAMPLE_PRESETS.find((p) => p.id === canonical);
  if (!meta) return;

  const width = 640;
  const height = 640;
  const rgba = renderPresetRgba(canonical, width, height);
  const off = createCpuCanvas(width, height);
  off.getContext('2d', { willReadFrequently: true }).putImageData(
    new ImageData(new Uint8ClampedArray(rgba), width, height),
    0,
    0,
  );

  await runScanFromCanvas(off, `Debug: ${meta.title}`, { presetId: canonical });
}

async function handleOnnxFile(file) {
  if (!file) return;
  els.btnLoadOnnx.disabled = true;
  els.btnLoadOnnxLabel.textContent = 'Compiling ONNX…';
  try {
    const buf = await file.arrayBuffer();
    await detector.loadModelBuffer(buf, file.name || 'best.onnx', { persist: true });
    showToast(`Activated YOLOv8n weights (${file.name}).`);
    if (state.sourceCanvas) {
      await runScanFromCanvas(state.sourceCanvas, state.sourceLabel, {
        presetId: state.activePreset,
        recordToLog: false,
      });
    }
  } catch (err) {
    showToast(`Could not load ONNX weights: ${err.message || err}`);
    syncEngineStatusUi(detector.getStatus());
  } finally {
    els.btnLoadOnnx.disabled = false;
  }
}

async function decodeOrientedImage(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const scale = Math.min(1, MAX_DECODE_DIM / Math.max(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * scale));
      const h = Math.max(1, Math.round(bmp.height * scale));
      const off = createCpuCanvas(w, h);
      off.getContext('2d', { willReadFrequently: true }).drawImage(bmp, 0, 0, w, h);
      bmp.close?.();
      return off;
    } catch (_) {
      // Fall through to HTMLImageElement decoder
    }
  }

  const objUrl = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = objUrl;
    if (typeof img.decode === 'function') {
      await img.decode();
    } else {
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = () => reject(new Error('Unsupported image format'));
      });
    }
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    const scale = Math.min(1, MAX_DECODE_DIM / Math.max(natW, natH));
    const w = Math.max(1, Math.round(natW * scale));
    const h = Math.max(1, Math.round(natH * scale));
    const off = createCpuCanvas(w, h);
    off.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, w, h);
    return off;
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

async function handleImageFile(file, sourcePrefix = 'Photo') {
  if (!file) return;
  if (/\.onnx$/i.test(file.name || '')) {
    await handleOnnxFile(file);
    return;
  }

  const looksLikeImage =
    (file.type && file.type.startsWith('image/')) || IMAGE_EXT_RE.test(file.name || '');
  if (!looksLikeImage) {
    showToast('Select a sugarcane leaf photo (JPEG/PNG/WebP/HEIC) or a YOLOv8n .onnx file.');
    return;
  }

  try {
    const off = await decodeOrientedImage(file);
    const cleanName = file.name ? file.name.replace(/\.[^.]+$/, '') : 'Leaf';
    await runScanFromCanvas(off, `${sourcePrefix}: ${cleanName}`);
  } catch (err) {
    showToast(`Could not decode photo: ${err.message || err}`);
  }
}

async function startLiveCameraStream(preferredFacing = state.facingMode) {
  stopCameraStream();
  const stream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: { ideal: preferredFacing },
      width: { ideal: 1920 },
      height: { ideal: 1440 },
    },
    audio: false,
  });

  state.mediaStream = stream;
  state.facingMode = preferredFacing;
  els.cameraVideo.srcObject = stream;
  els.cameraLive.hidden = false;
  updateStageVisibility();

  if (els.cameraVideo.readyState < 1) {
    await new Promise((resolve) => {
      els.cameraVideo.addEventListener('loadedmetadata', resolve, { once: true });
    });
  }
  await els.cameraVideo.play().catch(() => {});

  const track = stream.getVideoTracks()[0];
  if (track && typeof track.getCapabilities === 'function') {
    try {
      const caps = track.getCapabilities();
      if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
        track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
      }
      els.btnCameraTorch.hidden = !caps.torch;
    } catch (_) {
      els.btnCameraTorch.hidden = true;
    }
  }
}

async function openScannerCamera() {
  if (state.cameraPending) return;

  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
    els.cameraInput.value = '';
    els.cameraInput.click();
    return;
  }

  state.cameraPending = true;
  try {
    await startLiveCameraStream(state.facingMode);
    return;
  } catch (_) {
    stopCameraStream();
    updateStageVisibility();
  } finally {
    state.cameraPending = false;
  }

  els.cameraInput.value = '';
  els.cameraInput.click();
}

function downloadBlob(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Event wiring
els.themeToggle.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem('rssi_theme', next);
  } catch (_) {}
});

els.btnModelDrawer.addEventListener('click', () => {
  const nextOpen = els.calibrationDrawer.hidden;
  setDrawerOpen(nextOpen, { scrollIfEmpty: true });
});

els.toggleCalibrate.addEventListener('click', () => {
  const nextOpen = els.calibrationDrawer.hidden;
  setDrawerOpen(nextOpen);
});

els.toggleDeepScan.addEventListener('click', async () => {
  state.deepScan = !state.deepScan;
  els.toggleDeepScan.classList.toggle('is-active', state.deepScan);
  els.toggleDeepScan.setAttribute('aria-pressed', String(state.deepScan));
  els.toggleDeepScan.textContent = state.deepScan ? 'On · 2×' : 'Off';
  if (state.sourceCanvas) {
    await runScanFromCanvas(state.sourceCanvas, state.sourceLabel, {
      presetId: state.activePreset,
      recordToLog: false,
    });
  }
});

els.btnLoadOnnx.addEventListener('click', () => {
  els.onnxInput.value = '';
  els.onnxInput.click();
});

els.onnxInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) handleOnnxFile(file);
});

els.btnClearOnnx.addEventListener('click', async () => {
  await detector.clearCustomModel();
  showToast('Restored bundled YOLOv8n ONNX weights.');
  if (state.sourceCanvas) {
    await runScanFromCanvas(state.sourceCanvas, state.sourceLabel, {
      presetId: state.activePreset,
      recordToLog: false,
    });
  }
});

els.btnColabConnect.addEventListener('click', async () => {
  const raw = els.colabUrl.value.trim();
  els.btnColabConnect.disabled = true;
  try {
    const status = await detector.connectColabEndpoint(raw);
    showToast(
      status.mode === 'colab'
        ? 'Connected to Google Colab YOLOv8n GPU tunnel.'
        : 'Cleared Colab tunnel URL.',
    );
    if (state.sourceCanvas) {
      await runScanFromCanvas(state.sourceCanvas, state.sourceLabel, {
        presetId: state.activePreset,
        recordToLog: false,
      });
    }
  } catch (err) {
    showToast(`Invalid Colab URL: ${err.message || err}`);
  } finally {
    els.btnColabConnect.disabled = false;
  }
});

els.btnCamera.addEventListener('click', openScannerCamera);

els.stageEmpty.addEventListener('click', openScannerCamera);
els.stageEmpty.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    openScannerCamera();
  }
});

els.btnShutter.addEventListener('click', () => {
  const v = els.cameraVideo;
  if (!v.videoWidth || !v.videoHeight) return;

  const vw = v.videoWidth;
  const vh = v.videoHeight;
  const vpRect = els.cameraViewport.getBoundingClientRect();
  const targetAspect = vpRect.width > 0 && vpRect.height > 0 ? vpRect.width / vpRect.height : vw / vh;
  const videoAspect = vw / vh;

  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;

  if (videoAspect > targetAspect) {
    sw = Math.round(vh * targetAspect);
    sx = Math.round((vw - sw) * 0.5);
  } else if (videoAspect < targetAspect) {
    sh = Math.round(vw / targetAspect);
    sy = Math.round((vh - sh) * 0.5);
  }

  const scale = Math.min(1, MAX_DECODE_DIM / Math.max(sw, sh));
  const outW = Math.max(1, Math.round(sw * scale));
  const outH = Math.max(1, Math.round(sh * scale));
  const off = createCpuCanvas(outW, outH);
  off.getContext('2d', { willReadFrequently: true }).drawImage(v, sx, sy, sw, sh, 0, 0, outW, outH);
  runScanFromCanvas(off, 'Camera Scan');
});

els.btnCameraCancel.addEventListener('click', () => {
  stopCameraStream();
  updateStageVisibility();
});

els.btnCameraTorch.addEventListener('click', async () => {
  const track = state.mediaStream?.getVideoTracks?.()[0];
  if (!track) return;
  const next = !state.torchEnabled;
  try {
    await track.applyConstraints({ advanced: [{ torch: next }] });
    state.torchEnabled = next;
    els.btnCameraTorch.classList.toggle('is-active', next);
    els.btnCameraTorch.setAttribute('aria-pressed', String(next));
  } catch (_) {
    showToast('Flashlight unavailable on this camera lens.');
  }
});

els.btnCameraFlip.addEventListener('click', async () => {
  if (state.cameraPending) return;
  const nextFacing = state.facingMode === 'environment' ? 'user' : 'environment';
  state.cameraPending = true;
  try {
    await startLiveCameraStream(nextFacing);
  } catch (_) {
    showToast('Could not switch camera lens.');
  } finally {
    state.cameraPending = false;
  }
});

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && state.mediaStream) {
    stopCameraStream();
    updateStageVisibility();
  }
});

window.addEventListener('pagehide', () => {
  if (state.mediaStream) stopCameraStream();
});

els.btnUpload.addEventListener('click', () => {
  els.fileInput.value = '';
  els.fileInput.click();
});

els.cameraInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) handleImageFile(file, 'Camera');
});

els.fileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (file) handleImageFile(file, 'Photo');
});

els.stage.addEventListener('dragover', (e) => {
  e.preventDefault();
  els.stage.classList.add('is-dragover');
});
els.stage.addEventListener('dragleave', () => {
  els.stage.classList.remove('is-dragover');
});
els.stage.addEventListener('drop', (e) => {
  e.preventDefault();
  els.stage.classList.remove('is-dragover');
  const file = e.dataTransfer?.files?.[0];
  if (file) handleImageFile(file, 'Dropped');
});
window.addEventListener('paste', (e) => {
  const items = e.clipboardData?.items;
  if (!items) return;
  for (const item of items) {
    if (item.type.startsWith('image/')) {
      const file = item.getAsFile();
      if (file) handleImageFile(file, 'Pasted');
      break;
    }
  }
});

els.leafCanvas.addEventListener('click', (e) => {
  const result = state.result;
  if (!result || result.detections.length === 0) return;

  const rect = els.leafCanvas.getBoundingClientRect();
  const px = ((e.clientX - rect.left) / rect.width) * result.imageWidth;
  const py = ((e.clientY - rect.top) / rect.height) * result.imageHeight;
  const slop = 10 * (result.imageWidth / Math.max(1, rect.width));

  let hitIdx = null;
  let smallestArea = Infinity;
  result.detections.forEach((d, idx) => {
    const { left, top, width, height } = d.box;
    if (
      px >= left - slop &&
      px <= left + width + slop &&
      py >= top - slop &&
      py <= top + height + slop
    ) {
      const area = width * height;
      if (area < smallestArea) {
        smallestArea = area;
        hitIdx = idx;
      }
    }
  });

  state.selectedIndex = hitIdx === state.selectedIndex ? null : hitIdx;
  paintSpecimenCanvas();
  renderLesionControls();
});

els.toggleBoxes.addEventListener('click', () => {
  state.showBoxes = !state.showBoxes;
  els.toggleBoxes.classList.toggle('is-active', state.showBoxes);
  els.toggleBoxes.setAttribute('aria-pressed', String(state.showBoxes));
  paintSpecimenCanvas();
});

els.toggleLabels.addEventListener('click', () => {
  state.showLabels = !state.showLabels;
  els.toggleLabels.classList.toggle('is-active', state.showLabels);
  els.toggleLabels.setAttribute('aria-pressed', String(state.showLabels));
  paintSpecimenCanvas();
});

els.btnClear.addEventListener('click', () => {
  stopCameraStream();
  state.sourceCanvas = null;
  state.result = null;
  state.assessment = null;
  state.activePreset = null;
  state.selectedIndex = null;
  updateStageVisibility();
});

function syncPresetHighlight() {
  for (const btn of els.calibrationDrawer.querySelectorAll('.preset-group .chip-btn')) {
    const c = Number(btn.dataset.conf);
    const u = Number(btn.dataset.iou);
    const match = Math.abs(state.confThreshold - c) < 0.015 && Math.abs(state.iouThreshold - u) < 0.015;
    btn.classList.toggle('is-active', match);
  }
}

els.confSlider.addEventListener('input', (e) => {
  state.confThreshold = Number(e.target.value);
  els.confOutput.textContent = `${Math.round(state.confThreshold * 100)}%`;
  syncPresetHighlight();
  scheduleThresholdReapply();
});

els.iouSlider.addEventListener('input', (e) => {
  state.iouThreshold = Number(e.target.value);
  els.iouOutput.textContent = `${Math.round(state.iouThreshold * 100)}%`;
  syncPresetHighlight();
  scheduleThresholdReapply();
});

els.calibrationDrawer.addEventListener('click', (e) => {
  const btn = e.target.closest('.preset-group .chip-btn');
  if (!btn) return;
  state.confThreshold = Number(btn.dataset.conf);
  state.iouThreshold = Number(btn.dataset.iou);
  els.confSlider.value = String(state.confThreshold);
  els.iouSlider.value = String(state.iouThreshold);
  els.confOutput.textContent = `${Math.round(state.confThreshold * 100)}%`;
  els.iouOutput.textContent = `${Math.round(state.iouThreshold * 100)}%`;
  syncPresetHighlight();
  reapplyCurrentThresholds();
});

els.fieldNote.addEventListener('input', (e) => {
  const rec = state.history.find((r) => r.id === state.activeRecordId);
  if (rec) rec.fieldNote = e.target.value;
});

els.btnDownloadTxt.addEventListener('click', () => {
  if (!state.assessment || !state.result) return;
  const txt = formatTextReport({
    title: state.sourceLabel,
    fieldNote: els.fieldNote.value,
    engineName: detector.modelName,
    assessment: state.assessment,
    inferenceTimeMs: state.result.inferenceTimeMs,
  });
  downloadBlob(`rssi-severity-${Date.now()}.txt`, txt, 'text/plain;charset=utf-8');
  showToast('Downloaded RSSI severity report (.txt).');
});

els.btnDownloadJson.addEventListener('click', () => {
  if (!state.assessment || !state.result) return;
  const json = formatJsonReport({
    title: state.sourceLabel,
    fieldNote: els.fieldNote.value,
    engineName: detector.modelName,
    assessment: state.assessment,
    detections: state.result.detections,
    inferenceTimeMs: state.result.inferenceTimeMs,
  });
  downloadBlob(`rssi-severity-${Date.now()}.json`, json, 'application/json;charset=utf-8');
  showToast('Downloaded RSSI telemetry (.json).');
});

els.btnShare.addEventListener('click', async () => {
  if (!state.assessment || !state.result || !navigator.share) return;
  const txt = formatTextReport({
    title: state.sourceLabel,
    fieldNote: els.fieldNote.value,
    engineName: detector.modelName,
    assessment: state.assessment,
    inferenceTimeMs: state.result.inferenceTimeMs,
  });
  try {
    await navigator.share({ title: state.sourceLabel, text: txt });
  } catch (_) {}
});

els.btnDownloadCsv.addEventListener('click', () => {
  if (state.history.length === 0) return;
  const csv = formatSessionCsv(state.history);
  downloadBlob(`rssi-session-${Date.now()}.csv`, csv, 'text/csv;charset=utf-8');
  showToast('Downloaded session scouting log (.csv).');
});

els.btnClearLog.addEventListener('click', () => {
  for (const rec of state.history) {
    if (rec.sourceCanvas && rec.sourceCanvas !== state.sourceCanvas) {
      releaseCanvas(rec.sourceCanvas);
    }
  }
  state.history = [];
  renderScoutingLog();
});

window.addEventListener('resize', () => {
  if (!state.sourceCanvas) return;
  const w = els.stage.clientWidth || 0;
  if (Math.abs(w - state.lastStageWidth) >= 2) {
    paintSpecimenCanvas();
  }
});

if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

(async function boot() {
  try {
    const savedColab = localStorage.getItem('rssi_colab_url');
    if (savedColab) els.colabUrl.value = savedColab;
  } catch (_) {}

  const status = await detector.init();
  syncEngineStatusUi(status);

  const urlPreset = new URLSearchParams(window.location.search).get('sample');
  if (urlPreset) await loadUrlDebugSample(urlPreset);
})();
