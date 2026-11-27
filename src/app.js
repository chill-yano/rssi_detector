import {
  evaluateAssessment,
  formatJsonReport,
  formatSessionCsv,
  formatTextReport,
} from './assessment.js';
import { createRssiDetector } from './detector.js';
import { renderPresetRgba, SAMPLE_PRESETS } from './samples.js';

const detector = createRssiDetector();

const state = {
  sourceCanvas: null,
  sourceLabel: '',
  activePreset: null,
  result: null,
  assessment: null,
  confThreshold: 0.25,
  iouThreshold: 0.45,
  showBoxes: true,
  showLabels: true,
  selectedIndex: null,
  activeRecordId: null,
  history: [],
  mediaStream: null,
};

const els = {
  themeToggle: document.getElementById('theme-toggle'),
  btnCamera: document.getElementById('btn-camera'),
  btnUpload: document.getElementById('btn-upload'),
  cameraInput: document.getElementById('camera-input'),
  fileInput: document.getElementById('file-input'),
  samplePills: document.getElementById('sample-pills'),
  stage: document.getElementById('specimen-stage'),
  stageEmpty: document.getElementById('stage-empty'),
  cameraLive: document.getElementById('camera-live'),
  cameraVideo: document.getElementById('camera-video'),
  btnShutter: document.getElementById('btn-shutter'),
  btnCameraCancel: document.getElementById('btn-camera-cancel'),
  canvasWrap: document.getElementById('canvas-wrap'),
  sourceTag: document.getElementById('stage-source-tag'),
  leafCanvas: document.getElementById('leaf-canvas'),
  toggleBoxes: document.getElementById('toggle-boxes'),
  toggleLabels: document.getElementById('toggle-labels'),
  toggleCalibrate: document.getElementById('toggle-calibrate'),
  btnClear: document.getElementById('btn-clear'),
  lesionInspector: document.getElementById('lesion-inspector'),
  lesionStrip: document.getElementById('lesion-strip'),
  calibrationDrawer: document.getElementById('calibration-drawer'),
  confSlider: document.getElementById('conf-slider'),
  confOutput: document.getElementById('conf-output'),
  iouSlider: document.getElementById('iou-slider'),
  iouOutput: document.getElementById('iou-output'),
  statusToast: document.getElementById('status-toast'),
  reportPlaceholder: document.getElementById('report-placeholder'),
  diagnosisPanel: document.getElementById('diagnosis-panel'),
  severityBanner: document.getElementById('severity-banner'),
  severityHeading: document.getElementById('severity-heading'),
  severityDesc: document.getElementById('severity-desc'),
  riskNumber: document.getElementById('risk-number'),
  statLesions: document.getElementById('stat-lesions'),
  statArea: document.getElementById('stat-area'),
  statMorph: document.getElementById('stat-morph'),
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

let toastTimer = null;
function showToast(msg) {
  els.statusToast.textContent = msg;
  els.statusToast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.statusToast.hidden = true;
  }, 3200);
}

function colorForDetection(det, isSelected) {
  if (isSelected) return '#facc15';
  if (det.confidence >= 0.86) return '#ef4444';
  if (det.confidence >= 0.68) return '#f59e0b';
  return '#10b981';
}

function stopCameraStream() {
  if (state.mediaStream) {
    for (const track of state.mediaStream.getTracks()) track.stop();
    state.mediaStream = null;
  }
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
}

function runScanFromCanvas(offscreen, label, { presetId = null, recordToLog = true } = {}) {
  stopCameraStream();
  const ctx = offscreen.getContext('2d', { willReadFrequently: true });
  const { width, height } = offscreen;
  const imageData = ctx.getImageData(0, 0, width, height);

  const result = detector.detectRgba(imageData.data, width, height, {
    confThreshold: state.confThreshold,
    iouThreshold: state.iouThreshold,
  });
  const assessment = evaluateAssessment(result.detections, width, height);

  state.sourceCanvas = offscreen;
  state.sourceLabel = label;
  state.activePreset = presetId;
  state.result = result;
  state.assessment = assessment;
  state.selectedIndex = null;

  if (recordToLog) {
    els.fieldNote.value = '';
    const record = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      sourceLabel: label,
      presetId,
      sourceCanvas: offscreen,
      result,
      assessment,
      inferenceTimeMs: result.inferenceTimeMs,
      fieldNote: '',
    };
    state.activeRecordId = record.id;
    state.history.push(record);
  }

  syncPresetButtons();
  updateStageVisibility();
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

function paintSpecimenCanvas() {
  const src = state.sourceCanvas;
  const result = state.result;
  if (!src || !result) return;

  const canvas = els.leafCanvas;
  const maxDisplayW = Math.min(640, els.stage.clientWidth ? els.stage.clientWidth - 18 : 600);
  const scaleCss = Math.min(1, maxDisplayW / src.width, 500 / src.height);
  const cssW = Math.max(240, Math.round(src.width * scaleCss));
  const cssH = Math.max(180, Math.round(src.height * scaleCss));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);

  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.drawImage(src, 0, 0, cssW, cssH);

  const sx = cssW / src.width;
  const sy = cssH / src.height;
  const detections = result.detections;

  // Draw unselected first so active lesion sits cleanly on top
  const order = detections.map((_, i) => i).sort((a, b) => {
    if (a === state.selectedIndex) return 1;
    if (b === state.selectedIndex) return -1;
    return 0;
  });

  for (const i of order) {
    const det = detections[i];
    const isSel = state.selectedIndex === i;
    const x = det.box.left * sx;
    const y = det.box.top * sy;
    const w = det.box.width * sx;
    const h = det.box.height * sy;
    const accent = colorForDetection(det, isSel);

    if (state.showBoxes) {
      ctx.fillStyle = isSel ? 'rgba(250, 204, 21, 0.22)' : 'rgba(239, 68, 68, 0.11)';
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 6);
      ctx.fill();

      ctx.strokeStyle = accent;
      ctx.lineWidth = isSel ? 2.2 : 1.25;
      ctx.stroke();

      // Corner reticle brackets
      const cLen = Math.min(14, Math.min(w, h) * 0.34);
      ctx.lineWidth = isSel ? 3.4 : 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y + cLen); ctx.lineTo(x, y); ctx.lineTo(x + cLen, y);
      ctx.moveTo(x + w - cLen, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + cLen);
      ctx.moveTo(x, y + h - cLen); ctx.lineTo(x, y + h); ctx.lineTo(x + cLen, y + h);
      ctx.moveTo(x + w - cLen, y + h); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w, y + h - cLen);
      ctx.stroke();
    }

    if (state.showLabels || isSel) {
      const text = `#${i + 1} ${det.morphotype.shortLabel} ${Math.round(det.confidence * 100)}%`;
      ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      const tw = ctx.measureText(text).width;
      const padH = 7;
      const badgeW = tw + padH * 2;
      const badgeH = 20;
      const bx = Math.min(Math.max(2, x), Math.max(2, cssW - badgeW - 2));
      const by = y - badgeH - 4 >= 2 ? y - badgeH - 4 : Math.min(cssH - badgeH - 2, y + h + 4);

      ctx.fillStyle = isSel ? accent : 'rgba(10, 20, 15, 0.92)';
      ctx.strokeStyle = isSel ? '#ffffff' : accent;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(bx, by, badgeW, badgeH, 999);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isSel ? '#09110d' : '#f1f7f3';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + padH, by + badgeH * 0.5 + 0.5);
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
  allBtn.textContent = `All (${detections.length})`;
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
    chip.className = `lesion-chip${active ? ' is-active' : ''}`;
    chip.textContent = `#${idx + 1} ${d.morphotype.shortLabel} ${Math.round(d.confidence * 100)}%`;
    chip.addEventListener('click', () => {
      state.selectedIndex = active ? null : idx;
      paintSpecimenCanvas();
      renderLesionControls();
    });
    els.lesionStrip.appendChild(chip);
  });

  if (state.selectedIndex !== null && detections[state.selectedIndex]) {
    const d = detections[state.selectedIndex];
    const imgArea = (state.result.imageWidth || 640) * (state.result.imageHeight || 640);
    const pct = (((d.box.width * d.box.height) / imgArea) * 100).toFixed(2);
    els.lesionInspector.hidden = false;
    els.lesionInspector.innerHTML = '';
    const textSpan = document.createElement('span');
    textSpan.textContent = `Lesion #${state.selectedIndex + 1}: ${d.morphotype.label} · ${(d.confidence * 100).toFixed(1)}% conf · ${Math.round(d.box.width)}×${Math.round(d.box.height)}px (${pct}% of frame)`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'stage-tool-btn';
    closeBtn.textContent = 'Deselect';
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

function renderDiagnosisPanel() {
  const a = state.assessment;
  const r = state.result;
  if (!a || !r) return;

  els.severityBanner.dataset.severity = a.severity.id;
  els.severityHeading.textContent = a.severity.label;
  els.severityDesc.textContent = a.severity.description;
  els.riskNumber.textContent = String(a.riskIndex);

  els.statLesions.textContent = String(a.lesionCount);
  els.statArea.textContent = `${a.affectedAreaPct.toFixed(1)}%`;
  els.statMorph.textContent = `${a.stripeCount}S · ${a.ringSpotCount}R`;
  els.statConf.textContent = a.lesionCount > 0 ? `${(a.maxConfidence * 100).toFixed(1)}%` : '—';
  els.statLatency.textContent = `${r.inferenceTimeMs}ms`;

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
  els.logIncidence.textContent = `${infected}/${count} infected (${pct}% incidence)`;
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
    title.textContent = `${rec.assessment.severity.shortLabel} · ${rec.sourceLabel}`;

    main.append(dot, title);

    const meta = document.createElement('span');
    meta.className = 'log-item-meta';
    const hhmm = rec.timestamp.slice(11, 16);
    meta.textContent = `${rec.assessment.lesionCount} lesions · ${hhmm}`;

    li.append(main, meta);
    const loadRecord = () => {
      state.activeRecordId = rec.id;
      els.fieldNote.value = rec.fieldNote || '';
      runScanFromCanvas(rec.sourceCanvas, rec.sourceLabel, {
        presetId: rec.presetId,
        recordToLog: false,
      });
      els.fieldNote.value = rec.fieldNote || '';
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

function syncPresetButtons() {
  for (const btn of els.samplePills.querySelectorAll('.sample-pill')) {
    btn.classList.toggle('is-active', btn.dataset.preset === state.activePreset);
  }
}

function loadSyntheticPreset(presetId) {
  const meta = SAMPLE_PRESETS.find((p) => p.id === presetId);
  if (!meta) return;

  const width = 640;
  const height = 640;
  const rgba = renderPresetRgba(presetId, width, height);
  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  off.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);

  runScanFromCanvas(off, `Synthetic: ${meta.title}`, { presetId });
}

async function handleImageFile(file, sourcePrefix = 'Uploaded') {
  if (!file || !file.type.startsWith('image/')) {
    showToast('Select a valid JPEG, PNG, or WebP leaf photo.');
    return;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));

    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    off.getContext('2d').drawImage(bitmap, 0, 0, w, h);
    bitmap.close?.();

    const cleanName = file.name ? file.name.replace(/\.[^.]+$/, '') : 'Leaf';
    runScanFromCanvas(off, `${sourcePrefix}: ${cleanName}`);
  } catch (err) {
    showToast(`Could not decode image: ${err.message || err}`);
  }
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

els.btnCamera.addEventListener('click', async () => {
  const isCoarseMobile = window.matchMedia('(pointer: coarse)').matches;
  if (isCoarseMobile) {
    els.cameraInput.value = '';
    els.cameraInput.click();
    return;
  }

  if (navigator.mediaDevices?.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        audio: false,
      });
      state.mediaStream = stream;
      els.cameraVideo.srcObject = stream;
      els.cameraLive.hidden = false;
      updateStageVisibility();
      return;
    } catch (_) {
      // Fall through to file input when desktop camera is absent or declined
    }
  }
  els.cameraInput.value = '';
  els.cameraInput.click();
});

els.btnShutter.addEventListener('click', () => {
  const v = els.cameraVideo;
  if (!v.videoWidth || !v.videoHeight) return;
  const off = document.createElement('canvas');
  off.width = v.videoWidth;
  off.height = v.videoHeight;
  off.getContext('2d').drawImage(v, 0, 0);
  runScanFromCanvas(off, 'Camera Capture');
});

els.btnCameraCancel.addEventListener('click', () => {
  stopCameraStream();
  updateStageVisibility();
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

// Drag & drop + clipboard paste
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

// Sample preset buttons
els.samplePills.addEventListener('click', (e) => {
  const btn = e.target.closest('.sample-pill');
  if (!btn) return;
  loadSyntheticPreset(btn.dataset.preset);
});

// Canvas hit-testing for lesion inspection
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

// Stage toolbar buttons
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

els.toggleCalibrate.addEventListener('click', () => {
  const open = els.calibrationDrawer.hidden;
  els.calibrationDrawer.hidden = !open;
  els.toggleCalibrate.classList.toggle('is-active', open);
  els.toggleCalibrate.setAttribute('aria-expanded', String(open));
});

els.btnClear.addEventListener('click', () => {
  stopCameraStream();
  state.sourceCanvas = null;
  state.result = null;
  state.assessment = null;
  state.activePreset = null;
  state.selectedIndex = null;
  syncPresetButtons();
  updateStageVisibility();
});

// Calibration sliders & presets
function syncPresetHighlight() {
  for (const btn of els.calibrationDrawer.querySelectorAll('.chip-btn')) {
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
  reapplyCurrentThresholds();
});

els.iouSlider.addEventListener('input', (e) => {
  state.iouThreshold = Number(e.target.value);
  els.iouOutput.textContent = `${Math.round(state.iouThreshold * 100)}%`;
  syncPresetHighlight();
  reapplyCurrentThresholds();
});

els.calibrationDrawer.addEventListener('click', (e) => {
  const btn = e.target.closest('.chip-btn');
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

// Downloads & Share
els.btnDownloadTxt.addEventListener('click', () => {
  if (!state.assessment || !state.result) return;
  const txt = formatTextReport({
    title: state.sourceLabel,
    fieldNote: els.fieldNote.value,
    assessment: state.assessment,
    inferenceTimeMs: state.result.inferenceTimeMs,
  });
  downloadBlob(`rssi-report-${Date.now()}.txt`, txt, 'text/plain;charset=utf-8');
  showToast('Downloaded clinical report (.txt).');
});

els.btnDownloadJson.addEventListener('click', () => {
  if (!state.assessment || !state.result) return;
  const json = formatJsonReport({
    title: state.sourceLabel,
    fieldNote: els.fieldNote.value,
    assessment: state.assessment,
    detections: state.result.detections,
    inferenceTimeMs: state.result.inferenceTimeMs,
  });
  downloadBlob(`rssi-telemetry-${Date.now()}.json`, json, 'application/json;charset=utf-8');
  showToast('Downloaded CV telemetry (.json).');
});

els.btnShare.addEventListener('click', async () => {
  if (!state.assessment || !state.result || !navigator.share) return;
  const txt = formatTextReport({
    title: state.sourceLabel,
    fieldNote: els.fieldNote.value,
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
  state.history = [];
  renderScoutingLog();
});

window.addEventListener('resize', () => {
  if (state.sourceCanvas) paintSpecimenCanvas();
});

const urlPreset = new URLSearchParams(window.location.search).get('sample');
if (urlPreset) loadSyntheticPreset(urlPreset);

