import {
  evaluateAssessment,
  formatJsonReport,
  formatSessionCsv,
  formatTextReport,
} from './assessment.js';
import { createRssiDetector } from './detector.js';

const MAX_HISTORY_ITEMS = 20;
const MAX_DECODE_DIM = 1024;
const MAX_VISIBLE_DETECTIONS = 10;
const MAX_UNSELECTED_BADGES = 6;
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|heic|heif|avif|bmp|gif)$/i;

const state = {
  sourceCanvas: null,
  sourceLabel: '',
  result: null,
  assessment: null,
  confThreshold: 0.25,
  iouThreshold: 0.45,
  deepScan: false,
  showBoxes: true,
  showLabels: true,
  sheetMode: 'peek',
  selectedIndex: null,
  activeRecordId: null,
  history: [],
  mediaStream: null,
  facingMode: 'environment',
  torchEnabled: false,
  cameraPending: false,
  scanSeq: 0,
};

const els = {
  btnHistoryToggle: document.getElementById('btn-history-toggle'),
  btnHelp: document.getElementById('btn-help'),
  btnModelDrawer: document.getElementById('btn-model-drawer'),
  btnCloseSettings: document.getElementById('btn-close-settings'),
  btnCloseHistory: document.getElementById('btn-close-history'),
  themeToggle: document.getElementById('theme-toggle'),
  tutorialModal: document.getElementById('tutorial-modal'),
  btnTutorialClose: document.getElementById('btn-tutorial-close'),
  btnTutorialGotit: document.getElementById('btn-tutorial-gotit'),
  btnTutorialScan: document.getElementById('btn-tutorial-scan'),
  tutorialSkipCheckbox: document.getElementById('tutorial-skip-checkbox'),
  scoutingDrawer: document.getElementById('scouting-drawer'),
  calibrationDrawer: document.getElementById('calibration-drawer'),
  toggleDeepScan: document.getElementById('toggle-deep-scan'),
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
  btnCamera: document.getElementById('btn-camera'),
  btnUpload: document.getElementById('btn-upload'),
  cameraInput: document.getElementById('camera-input'),
  fileInput: document.getElementById('file-input'),
  workbench: document.getElementById('workbench'),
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
  canvasViewport: document.getElementById('canvas-viewport'),
  canvasFit: document.getElementById('canvas-fit'),
  stageLoadingPill: document.getElementById('stage-loading-pill'),
  stageLoadingText: document.getElementById('stage-loading-text'),
  sourceTag: document.getElementById('stage-source-tag'),
  leafCanvas: document.getElementById('leaf-canvas'),
  toggleBoxes: document.getElementById('toggle-boxes'),
  toggleLabels: document.getElementById('toggle-labels'),
  btnClear: document.getElementById('btn-clear'),
  lesionInspector: document.getElementById('lesion-inspector'),
  lesionStrip: document.getElementById('lesion-strip'),
  sheetScrim: document.getElementById('sheet-scrim'),
  diagnosisPanel: document.getElementById('diagnosis-panel'),
  sheetHeader: document.getElementById('sheet-header'),
  sheetBody: document.getElementById('sheet-body'),
  btnSheetToggle: document.getElementById('btn-sheet-toggle'),
  btnSheetMinimize: document.getElementById('btn-sheet-minimize'),
  sheetMinLabel: document.getElementById('sheet-min-label'),
  severityStagePill: document.getElementById('severity-stage-pill'),
  severityHeading: document.getElementById('severity-heading'),
  verdictLot: document.getElementById('verdict-lot'),
  signRows: document.querySelector('#sign-rows tbody'),
  stageTrack: document.getElementById('stage-track'),
  severityDesc: document.getElementById('severity-desc'),
  severityConfidence: document.getElementById('severity-confidence'),
  confidenceLevel: document.getElementById('confidence-level'),
  confidenceReasons: document.getElementById('confidence-reasons'),
  firstStepText: document.getElementById('first-step-text'),
  btnExpandSteps: document.getElementById('btn-expand-steps'),
  expandStepsLabel: document.getElementById('expand-steps-label'),
  noLeafActions: document.getElementById('no-leaf-actions'),
  btnRetryCamera: document.getElementById('btn-retry-camera'),
  btnRetryUpload: document.getElementById('btn-retry-upload'),
  sheetMore: document.getElementById('sheet-more'),
  protocolList: document.getElementById('protocol-list'),
  fieldNote: document.getElementById('field-note'),
  btnNewScan: document.getElementById('btn-new-scan'),
  btnDownloadTxt: document.getElementById('btn-download-txt'),
  btnDownloadJson: document.getElementById('btn-download-json'),
  btnShare: document.getElementById('btn-share'),
  logCount: document.getElementById('log-count'),
  logIncidence: document.getElementById('log-incidence'),
  logList: document.getElementById('log-list'),
  logActions: document.getElementById('log-actions'),
  btnDownloadCsv: document.getElementById('btn-download-csv'),
  btnClearLog: document.getElementById('btn-clear-log'),
  statusToast: document.getElementById('status-toast'),
};

function syncEngineStatusUi(status) {
  els.drawerEngineLabel.textContent = status.modelName;
  els.onnxMeta.textContent = status.metaText;
  els.btnClearOnnx.hidden = !status.hasCustomOnnx;
  els.btnLoadOnnxLabel.textContent = status.hasCustomOnnx
    ? 'Replace custom .onnx'
    : 'Use a custom .onnx file';
}

const detector = createRssiDetector({ onStatusChange: syncEngineStatusUi });

let toastTimer = null;
function showToast(msg) {
  els.statusToast.textContent = msg;
  els.statusToast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.statusToast.hidden = true;
  }, 3000);
}

function createCpuCanvas(width, height) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  c.getContext('2d', { willReadFrequently: true });
  return c;
}

function rasterizeScaledSource(source, natW, natH) {
  const scale = Math.min(1, MAX_DECODE_DIM / Math.max(natW, natH));
  const w = Math.max(1, Math.round(natW * scale));
  const h = Math.max(1, Math.round(natH * scale));
  const off = createCpuCanvas(w, h);
  off.getContext('2d', { willReadFrequently: true }).drawImage(source, 0, 0, w, h);
  return off;
}

function releaseCanvas(c) {
  if (!c) return;
  c.width = 0;
  c.height = 0;
}

// Each sign has its own color and marker shape, so they stay distinct without color vision.
const SYMPTOM_STYLE = {
  sooty_mold: { color: '#e07a5f', fill: 'rgba(224, 122, 95, 0.14)', shape: 'circle' },
  yellowing: { color: '#e9d47c', fill: 'rgba(233, 212, 124, 0.12)', shape: 'diamond' },
  rssi_scale: { color: '#eef2e8', fill: 'rgba(238, 242, 232, 0.14)', shape: 'square' },
};

function symptomStyle(det) {
  return SYMPTOM_STYLE[det.symptom?.id] || SYMPTOM_STYLE.sooty_mold;
}

function assessmentOptions(result) {
  return {
    isLeaf: result.isLeaf !== false,
    leafReason: result.leafReason || 'ok',
    leafAreaFrac: result.leafAreaFrac,
    nearMissScore: result.nearMissScore,
  };
}

function setSheetMode(mode, { resetScroll = false } = {}) {
  const isNoLeaf = state.assessment?.isLeaf === false || state.assessment?.severity?.id === 'no_leaf';
  const validMode =
    mode === 'minimized'
      ? 'minimized'
      : mode === 'expanded' && !isNoLeaf
        ? 'expanded'
        : 'peek';
  state.sheetMode = validMode;

  const isMin = validMode === 'minimized';
  const isExp = validMode === 'expanded';
  const hasResult = Boolean(state.sourceCanvas && !els.diagnosisPanel.hidden);

  document.body.dataset.sheetMode = validMode;
  els.diagnosisPanel.dataset.sheetMode = validMode;
  els.sheetMore.hidden = !isExp;
  els.sheetScrim.hidden = window.innerWidth >= 880 || !(isExp && hasResult);

  els.btnSheetToggle.setAttribute('aria-expanded', String(isExp));
  els.btnExpandSteps.setAttribute('aria-expanded', String(isExp));
  els.expandStepsLabel.textContent = isExp
    ? 'Hide prevention steps'
    : 'See all ways to prevent and stop spread';

  els.btnSheetMinimize.setAttribute('aria-expanded', String(!isMin));
  els.sheetMinLabel.textContent = isMin ? 'Show result' : 'Minimize';
  els.btnSheetMinimize.setAttribute(
    'aria-label',
    isMin ? 'Show scan result panel' : 'Minimize scan result panel',
  );

  if (resetScroll || !isExp) {
    els.sheetBody.scrollTop = 0;
  }

  scheduleCanvasRepaint();
}

const TUTORIAL_HIDE_KEY = 'rssi_hide_tutorial_v1';

function setTutorialOpen(open) {
  if (open) {
    setSettingsOpen(false);
    setHistoryOpen(false);
    try {
      els.tutorialSkipCheckbox.checked = localStorage.getItem(TUTORIAL_HIDE_KEY) === '1';
    } catch (_) {}
    els.tutorialModal.hidden = false;
    requestAnimationFrame(() => els.btnTutorialGotit.focus());
  } else {
    if (els.tutorialModal.hidden) return;
    els.tutorialModal.hidden = true;
    try {
      if (els.tutorialSkipCheckbox.checked) {
        localStorage.setItem(TUTORIAL_HIDE_KEY, '1');
      } else {
        localStorage.removeItem(TUTORIAL_HIDE_KEY);
      }
    } catch (_) {}
  }
}

function setSettingsOpen(open) {
  if (open) {
    setHistoryOpen(false);
    setTutorialOpen(false);
  }
  els.calibrationDrawer.hidden = !open;
  els.btnModelDrawer.classList.toggle('is-active', open);
  els.btnModelDrawer.setAttribute('aria-expanded', String(open));
}

function setHistoryOpen(open) {
  if (open) {
    setSettingsOpen(false);
    setTutorialOpen(false);
  }
  els.scoutingDrawer.hidden = !open;
  els.btnHistoryToggle.classList.toggle('is-active', open);
  els.btnHistoryToggle.setAttribute('aria-expanded', String(open));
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

function updateStageVisibility({ showSheet = Boolean(state.result) } = {}) {
  const hasLeaf = Boolean(state.sourceCanvas);
  const camOpen = !els.cameraLive.hidden;
  document.body.dataset.state = camOpen ? 'camera' : hasLeaf ? 'result' : 'empty';
  els.stageEmpty.hidden = hasLeaf || camOpen;
  els.canvasWrap.hidden = !hasLeaf || camOpen;
  const sheetVisible = hasLeaf && !camOpen && showSheet;
  els.diagnosisPanel.hidden = !sheetVisible;
  els.sheetScrim.hidden = window.innerWidth >= 880 || !(sheetVisible && state.sheetMode === 'expanded');
}

function setStageBusy(busy, message = 'Checking leaf…') {
  if (!els.stageLoadingPill || !els.canvasViewport) return;
  if (busy) {
    els.stageLoadingText.textContent = message;
    els.stageLoadingPill.hidden = false;
    els.canvasViewport.dataset.busy = 'true';
  } else {
    els.stageLoadingPill.hidden = true;
    delete els.canvasViewport.dataset.busy;
  }
}

async function runScanFromCanvas(offscreen, label, { recordToLog = true } = {}) {
  stopCameraStream();
  setTutorialOpen(false);
  setSettingsOpen(false);
  setHistoryOpen(false);

  const seq = ++state.scanSeq;
  const { width, height } = offscreen;

  state.sourceCanvas = offscreen;
  state.sourceLabel = label;
  state.selectedIndex = null;
  updateStageVisibility({ showSheet: false });

  const statusNow = detector.getStatus();
  const coldLoading = statusNow.mode !== 'onnx' && statusNow.mode !== 'colab';
  const busyLabel = coldLoading
    ? 'Loading leaf model…'
    : state.deepScan
      ? 'Careful check…'
      : 'Checking leaf…';

  els.sourceTag.textContent = busyLabel;
  paintSpecimenCanvas({ detectionsOnly: false });

  let busyTimer = null;
  if (coldLoading) {
    setStageBusy(true, busyLabel);
  } else {
    busyTimer = setTimeout(() => {
      if (seq === state.scanSeq) setStageBusy(true, busyLabel);
    }, 140);
  }
  await new Promise((r) => requestAnimationFrame(r));

  let result;
  try {
    result = await detector.detect(offscreen, {
      confThreshold: state.confThreshold,
      iouThreshold: state.iouThreshold,
      deepScan: state.deepScan,
    });
  } catch (err) {
    clearTimeout(busyTimer);
    if (seq !== state.scanSeq) return;
    setStageBusy(false);
    // Drop the previous scan so slider moves cannot paint its boxes on this photo.
    state.result = null;
    state.assessment = null;
    els.sourceTag.textContent = label || 'Photo';
    showToast(`${err.message || err}`);
    return;
  } finally {
    clearTimeout(busyTimer);
    if (seq === state.scanSeq) setStageBusy(false);
  }

  if (seq !== state.scanSeq) return;

  const assessment = evaluateAssessment(result.detections, width, height, assessmentOptions(result));
  state.result = result;
  state.assessment = assessment;

  if (recordToLog && assessment.isLeaf !== false) {
    els.fieldNote.value = '';
    const record = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      sourceLabel: label,
      sourceCanvas: offscreen,
      cacheSnapshot: detector.exportCacheSnapshot(),
      result,
      assessment,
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
  } else if (recordToLog) {
    state.activeRecordId = null;
  } else if (assessment.isLeaf !== false) {
    const rec = state.history.find((r) => r.id === state.activeRecordId);
    if (rec) {
      rec.cacheSnapshot = detector.exportCacheSnapshot();
      rec.result = result;
      rec.assessment = assessment;
    }
  }

  renderDiagnosisPanel();
  updateStageVisibility({ showSheet: true });
  setSheetMode('peek', { resetScroll: true });
  renderLesionControls();
  paintSpecimenCanvas();
  renderScoutingLog();
  if (assessment.isLeaf === false) {
    requestAnimationFrame(() => els.btnRetryCamera.focus({ preventScroll: true }));
  }
}

function reapplyCurrentThresholds() {
  if (!state.sourceCanvas || !state.result) return;
  const updated = detector.reapplyThresholds({
    confThreshold: state.confThreshold,
    iouThreshold: state.iouThreshold,
  });
  if (!updated) return;

  const isLeaf = updated.isLeaf !== false && state.result?.isLeaf !== false;
  const leafReason = updated.leafReason || state.result?.leafReason || 'ok';
  const assessment = evaluateAssessment(updated.detections, updated.imageWidth, updated.imageHeight, {
    ...assessmentOptions(updated),
    isLeaf,
    leafReason,
  });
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

let thresholdRaf = 0;
function scheduleThresholdReapply() {
  if (thresholdRaf) return;
  thresholdRaf = requestAnimationFrame(() => {
    thresholdRaf = 0;
    reapplyCurrentThresholds();
  });
}

function drawBadgeMarker(ctx, cx, cy, shape, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  if (shape === 'square') {
    ctx.rect(cx - 3, cy - 3, 6, 6);
  } else if (shape === 'diamond') {
    const r = 3.6;
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
  } else {
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  }
  ctx.fill();
}

function badgesOverlap(a, b, pad = 4) {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  );
}

function paintSpecimenCanvas({ detectionsOnly = true } = {}) {
  const src = state.sourceCanvas;
  if (!src) return;

  const canvas = els.leafCanvas;
  const fitW = els.canvasFit.clientWidth;
  const fitH = els.canvasFit.clientHeight;
  if (fitW < 16 || fitH < 16) return;

  const maxScale = window.innerWidth >= 880 ? 1.45 : 1;
  const scaleCss = Math.min(maxScale, fitW / src.width, fitH / src.height);
  const cssW = Math.max(48, Math.round(src.width * scaleCss));
  const cssH = Math.max(48, Math.round(src.height * scaleCss));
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
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.drawImage(src, 0, 0, cssW, cssH);

  if (!detectionsOnly || !state.result || state.assessment?.isLeaf === false) return;

  const sx = cssW / src.width;
  const sy = cssH / src.height;
  const detections = state.result.detections;

  const visibleIndices = detections
    .map((_, i) => i)
    .slice(0, MAX_VISIBLE_DETECTIONS);
  if (
    state.selectedIndex !== null &&
    state.selectedIndex < detections.length &&
    !visibleIndices.includes(state.selectedIndex)
  ) {
    visibleIndices.push(state.selectedIndex);
  }

  // Draw boxes first (selected box last so it sits cleanly on top)
  const boxOrder = [...visibleIndices].sort((a, b) => {
    if (a === state.selectedIndex) return 1;
    if (b === state.selectedIndex) return -1;
    return 0;
  });

  for (const i of boxOrder) {
    const det = detections[i];
    const isSel = state.selectedIndex === i;
    const style = symptomStyle(det);
    const x = det.box.left * sx;
    const y = det.box.top * sy;
    const w = det.box.width * sx;
    const h = det.box.height * sy;

    const classColor = style.color;
    const strokeColor = isSel ? '#ffffff' : classColor;

    if (state.showBoxes || isSel) {
      ctx.save();
      ctx.fillStyle = isSel
        ? 'rgba(237, 244, 239, 0.16)'
        : style.fill;
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.fill();

      ctx.setLineDash(!isSel && style.shape === 'diamond' ? [5, 4] : []);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = isSel ? 2.5 : 1.75;
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.restore();
    }
  }

  // Draw collision-culled label tags (selected tag placed first so it never gets culled)
  const labelOrder = [...visibleIndices].sort((a, b) => {
    if (a === state.selectedIndex) return -1;
    if (b === state.selectedIndex) return 1;
    return a - b;
  });

  const placedBadges = [];
  let unselectedDrawn = 0;

  for (const i of labelOrder) {
    const det = detections[i];
    const isSel = state.selectedIndex === i;
    if (!isSel && (!state.showLabels || unselectedDrawn >= MAX_UNSELECTED_BADGES)) continue;

    const style = symptomStyle(det);
    const x = det.box.left * sx;
    const y = det.box.top * sy;
    const h = det.box.height * sy;
    const classColor = style.color;

    const sym = det.symptom;
    const text = `${sym.shortLabel} ${Math.round(det.confidence * 100)}%`;
    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const tw = ctx.measureText(text).width;
    const padH = 5;
    const glyphSpace = 10;
    const badgeW = tw + padH * 2 + glyphSpace;
    const badgeH = 17;
    const bx = Math.min(Math.max(2, x), Math.max(2, cssW - badgeW - 2));
    const topY = y - badgeH >= 2 ? y - badgeH : Math.min(cssH - badgeH - 2, y + h);
    const botY = Math.min(cssH - badgeH - 2, Math.max(2, y + h));

    let chosenRect = { x: bx, y: topY, w: badgeW, h: badgeH };
    if (!isSel) {
      if (placedBadges.some((p) => badgesOverlap(chosenRect, p))) {
        const altRect = { x: bx, y: botY, w: badgeW, h: badgeH };
        if (placedBadges.some((p) => badgesOverlap(altRect, p))) {
          continue;
        }
        chosenRect = altRect;
      }
      unselectedDrawn++;
    }
    placedBadges.push(chosenRect);

    ctx.fillStyle = isSel ? '#ffffff' : classColor;
    ctx.fillRect(chosenRect.x, chosenRect.y, badgeW, badgeH);

    const markerColor = '#08100b';
    drawBadgeMarker(ctx, chosenRect.x + padH + 2.5, chosenRect.y + badgeH * 0.5, style.shape, markerColor);

    ctx.fillStyle = '#08100b';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, chosenRect.x + padH + glyphSpace, chosenRect.y + badgeH * 0.5 + 0.5);
  }
}

function renderLesionControls() {
  const detections = state.result?.detections || [];
  const isNoLeaf = state.assessment?.isLeaf === false;
  els.sourceTag.textContent = state.sourceLabel || 'Leaf photo';
  els.toggleBoxes.hidden = isNoLeaf;
  els.toggleLabels.hidden = isNoLeaf;
  els.leafCanvas.setAttribute(
    'aria-label',
    isNoLeaf ? 'Photo rejected: no sugarcane leaf detected' : 'Scanned sugarcane leaf',
  );

  if (isNoLeaf || detections.length === 0) {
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

  detections.slice(0, MAX_VISIBLE_DETECTIONS).forEach((d, idx) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    const active = state.selectedIndex === idx;
    chip.className = `lesion-chip${active ? ' is-active' : ''}`;

    const glyph = document.createElement('span');
    glyph.className = `chip-glyph chip-glyph-${d.symptom.id}`;
    glyph.setAttribute('aria-hidden', 'true');

    const txt = document.createElement('span');
    txt.textContent = `${d.symptom.shortLabel} ${Math.round(d.confidence * 100)}%`;

    chip.append(glyph, txt);
    chip.addEventListener('click', () => {
      state.selectedIndex = active ? null : idx;
      if (state.sheetMode === 'expanded') setSheetMode('peek');
      paintSpecimenCanvas();
      renderLesionControls();
    });
    els.lesionStrip.appendChild(chip);
  });

  if (state.selectedIndex !== null && detections[state.selectedIndex]) {
    const d = detections[state.selectedIndex];
    els.lesionInspector.hidden = false;
    els.lesionInspector.replaceChildren();

    const textSpan = document.createElement('span');
    textSpan.textContent = `${d.symptom.label} (${d.symptom.stageHint}) · ${Math.round(d.confidence * 100)}% match`;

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

  const isNoLeaf = a.isLeaf === false || a.severity.id === 'no_leaf';
  const kind = isNoLeaf ? 'no_leaf' : 'leaf';
  els.diagnosisPanel.dataset.resultKind = kind;
  document.body.dataset.resultKind = kind;
  els.noLeafActions.hidden = !isNoLeaf;
  els.btnSheetToggle.hidden = isNoLeaf;

  els.diagnosisPanel.dataset.severity = a.severity.id;
  els.severityStagePill.textContent = a.severity.badgeText;
  els.severityHeading.textContent = a.severity.label;
  // Scan lot number, like the lot stamped on a sugar sack: month-day plus the scan's place in this session.
  const recIdx = state.history.findIndex((rec) => rec.id === state.activeRecordId);
  const when = recIdx >= 0 ? new Date(state.history[recIdx].timestamp) : new Date();
  const pad = (n) => String(n).padStart(2, '0');
  els.verdictLot.textContent = `Lot ${pad(when.getMonth() + 1)}${pad(when.getDate())}-${pad(recIdx >= 0 ? recIdx + 1 : state.history.length + 1)}`;
  els.severityDesc.textContent = a.severity.description;
  els.severityConfidence.hidden = !a.confidence;
  els.confidenceReasons.replaceChildren();
  if (a.confidence) {
    els.confidenceLevel.replaceChildren(
      Object.assign(document.createElement('span'), { textContent: `${a.confidence.level} confidence` }),
      Object.assign(document.createElement('span'), { textContent: `${Math.round(a.confidence.value * 100)}%` }),
    );
    els.confidenceReasons.replaceChildren(
      ...a.confidence.reasons.map((r) => Object.assign(document.createElement('li'), { textContent: r })),
    );
  }

  if (isNoLeaf) {
    lastProtocolSeverityId = '';
    els.protocolList.replaceChildren();
    return;
  }

  els.firstStepText.textContent = a.severity.firstStep;

  els.signRows.replaceChildren(
    ...[
      ['sooty_mold', 'Black sooty mold', a.sootyMoldCount, a.sootyMoldAreaPct],
      ['yellowing', 'Leaf yellowing', a.yellowingCount, a.yellowingAreaPct],
      ['rssi_scale', 'Scale insects', a.scaleCount ?? 0, null],
    ].map(([id, name, count, area]) => {
      const tr = document.createElement('tr');
      tr.className = count > 0 ? 'is-found' : '';
      const label = document.createElement('td');
      label.append(Object.assign(document.createElement('span'), { className: `chip-glyph chip-glyph-${id}`, ariaHidden: 'true' }), name);
      const value = document.createElement('td');
      value.textContent = count > 0 && area != null ? `${count} · ${area}% of leaf` : String(count);
      tr.append(label, value);
      return tr;
    }),
  );

  const activeStage = a.stageIndex ?? a.severity.stage ?? 0;
  els.stageTrack.dataset.severity = a.severity.id;
  for (const stepEl of els.stageTrack.querySelectorAll('.meter-step')) {
    const idx = Number(stepEl.dataset.step);
    const isCurrent = idx === activeStage;
    stepEl.classList.toggle('is-reached', idx <= activeStage);
    stepEl.classList.toggle('is-current', isCurrent);
    if (isCurrent) stepEl.setAttribute('aria-current', 'step');
    else stepEl.removeAttribute('aria-current');
  }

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
  els.btnHistoryToggle.hidden = count === 0;

  if (count === 0) {
    els.logIncidence.textContent = 'No scans yet';
    els.logList.replaceChildren();
    els.logActions.hidden = true;
    return;
  }

  const infected = state.history.filter((r) => (r.assessment.stageIndex ?? 0) > 0).length;
  els.logIncidence.textContent = `${infected} of ${count} leaf scans showed RSSI signs`;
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
    meta.textContent = rec.timestamp.slice(11, 16);

    li.append(main, meta);
    const loadRecord = () => {
      stopCameraStream();
      setHistoryOpen(false);
      state.activeRecordId = rec.id;
      state.sourceCanvas = rec.sourceCanvas;
      state.sourceLabel = rec.sourceLabel;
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
        assessmentOptions(state.result),
      );

      renderDiagnosisPanel();
      updateStageVisibility({ showSheet: true });
      setSheetMode('peek', { resetScroll: true });
      renderLesionControls();
      paintSpecimenCanvas();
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

async function handleOnnxFile(file) {
  if (!file) return;
  els.btnLoadOnnx.disabled = true;
  els.btnLoadOnnxLabel.textContent = 'Loading…';
  try {
    const buf = await file.arrayBuffer();
    await detector.loadModelBuffer(buf, file.name || 'best.onnx', { persist: true });
    showToast(`Loaded model (${file.name}).`);
    if (state.sourceCanvas) {
      await runScanFromCanvas(state.sourceCanvas, state.sourceLabel, { recordToLog: false });
    }
  } catch (err) {
    showToast(`Could not load .onnx file: ${err.message || err}`);
    syncEngineStatusUi(detector.getStatus());
  } finally {
    els.btnLoadOnnx.disabled = false;
  }
}

async function decodeOrientedImage(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const off = rasterizeScaledSource(bmp, bmp.width, bmp.height);
      bmp.close?.();
      return off;
    } catch (_) {}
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
    return rasterizeScaledSource(img, img.naturalWidth || img.width, img.naturalHeight || img.height);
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
    showToast('Please choose a clear leaf photo (JPG, PNG, WebP, or HEIC).');
    return;
  }

  try {
    const off = await decodeOrientedImage(file);
    const cleanName = file.name ? file.name.replace(/\.[^.]+$/, '').slice(0, 18) : 'Leaf';
    await runScanFromCanvas(off, `${sourcePrefix}: ${cleanName}`);
  } catch (err) {
    showToast(`Could not open photo: ${err.message || err}`);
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
  setTutorialOpen(false);
  setSettingsOpen(false);
  setHistoryOpen(false);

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

function clearCurrentScan() {
  stopCameraStream();
  setStageBusy(false);
  state.sourceCanvas = null;
  state.result = null;
  state.assessment = null;
  state.selectedIndex = null;
  els.leafCanvas.style.width = '';
  els.leafCanvas.style.height = '';
  delete document.body.dataset.resultKind;
  delete els.diagnosisPanel.dataset.resultKind;
  els.noLeafActions.hidden = true;
  els.btnSheetToggle.hidden = false;
  els.toggleBoxes.hidden = false;
  els.toggleLabels.hidden = false;
  setSheetMode('peek', { resetScroll: true });
  updateStageVisibility({ showSheet: false });
}

function buildCurrentTextReport() {
  return formatTextReport({
    title: state.sourceLabel,
    fieldNote: els.fieldNote.value,
    engineName: detector.modelName,
    assessment: state.assessment,
    inferenceTimeMs: state.result.inferenceTimeMs,
  });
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

// --- Event Wiring ---
els.themeToggle.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem('rssi_theme', next);
  } catch (_) {}
});

els.btnModelDrawer.addEventListener('click', () => {
  setSettingsOpen(els.calibrationDrawer.hidden);
});
els.btnCloseSettings.addEventListener('click', () => setSettingsOpen(false));

els.btnHistoryToggle.addEventListener('click', () => {
  setHistoryOpen(els.scoutingDrawer.hidden);
});
els.btnCloseHistory.addEventListener('click', () => setHistoryOpen(false));

// Always-on-top floating sheet controls (minimized <-> peek <-> expanded)
els.btnSheetMinimize.addEventListener('click', (e) => {
  e.stopPropagation();
  setSheetMode(state.sheetMode === 'minimized' ? 'peek' : 'minimized');
});

els.btnSheetToggle.addEventListener('click', (e) => {
  e.stopPropagation();
  if (state.sheetMode === 'minimized') setSheetMode('peek');
  else if (state.sheetMode === 'peek') setSheetMode('expanded');
  else setSheetMode('peek');
});

els.sheetHeader.addEventListener('click', (e) => {
  if (e.target.closest('button')) return;
  if (state.sheetMode === 'minimized') setSheetMode('peek');
});

els.btnExpandSteps.addEventListener('click', () => {
  setSheetMode(state.sheetMode === 'expanded' ? 'peek' : 'expanded');
});

els.sheetScrim.addEventListener('click', () => {
  if (state.sheetMode === 'expanded') setSheetMode('peek');
});

let touchStartY = null;
els.sheetHeader.addEventListener('touchstart', (e) => {
  touchStartY = e.touches[0]?.clientY ?? null;
}, { passive: true });
els.sheetHeader.addEventListener('touchend', (e) => {
  if (touchStartY === null) return;
  const dy = (e.changedTouches[0]?.clientY ?? touchStartY) - touchStartY;
  touchStartY = null;
  if (dy < -22) {
    setSheetMode(state.sheetMode === 'minimized' ? 'peek' : 'expanded');
  } else if (dy > 22) {
    setSheetMode(state.sheetMode === 'expanded' ? 'peek' : 'minimized');
  }
}, { passive: true });

// Tutorial modal controls
els.btnHelp.addEventListener('click', () => {
  setTutorialOpen(els.tutorialModal.hidden);
});
els.btnTutorialClose.addEventListener('click', () => setTutorialOpen(false));
els.btnTutorialGotit.addEventListener('click', () => setTutorialOpen(false));
els.btnTutorialScan.addEventListener('click', () => {
  setTutorialOpen(false);
  openScannerCamera();
});
els.tutorialModal.addEventListener('click', (e) => {
  if (e.target === els.tutorialModal) setTutorialOpen(false);
});

window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!els.tutorialModal.hidden) {
    setTutorialOpen(false);
    return;
  }
  if (!els.calibrationDrawer.hidden) {
    setSettingsOpen(false);
    return;
  }
  if (!els.scoutingDrawer.hidden) {
    setHistoryOpen(false);
    return;
  }
  if (state.selectedIndex !== null) {
    state.selectedIndex = null;
    paintSpecimenCanvas();
    renderLesionControls();
    return;
  }
  if (state.sourceCanvas && !els.diagnosisPanel.hidden) {
    if (state.sheetMode === 'expanded') setSheetMode('peek');
    else if (state.sheetMode === 'peek') setSheetMode('minimized');
  }
});

els.toggleDeepScan.addEventListener('click', async () => {
  state.deepScan = !state.deepScan;
  els.toggleDeepScan.classList.toggle('is-active', state.deepScan);
  els.toggleDeepScan.setAttribute('aria-pressed', String(state.deepScan));
  els.toggleDeepScan.textContent = state.deepScan ? 'On' : 'Off';
  if (state.sourceCanvas) {
    await runScanFromCanvas(state.sourceCanvas, state.sourceLabel, { recordToLog: false });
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
  showToast('Restored built-in leaf model.');
  if (state.sourceCanvas) {
    await runScanFromCanvas(state.sourceCanvas, state.sourceLabel, { recordToLog: false });
  }
});

els.btnColabConnect.addEventListener('click', async () => {
  const raw = els.colabUrl.value.trim();
  els.btnColabConnect.disabled = true;
  try {
    const status = await detector.connectColabEndpoint(raw);
    showToast(status.mode === 'colab' ? 'Connected to Colab GPU.' : 'Disconnected Colab link.');
    if (state.sourceCanvas) {
      await runScanFromCanvas(state.sourceCanvas, state.sourceLabel, { recordToLog: false });
    }
  } catch (err) {
    showToast(`Invalid link: ${err.message || err}`);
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

  let sx = 0, sy = 0, sw = vw, sh = vh;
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
  runScanFromCanvas(off, 'Camera');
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
    showToast('Flashlight not supported on this camera.');
  }
});

els.btnCameraFlip.addEventListener('click', async () => {
  if (state.cameraPending) return;
  state.cameraPending = true;
  try {
    await startLiveCameraStream(state.facingMode === 'environment' ? 'user' : 'environment');
  } catch (_) {
    showToast('Could not switch camera.');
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
els.btnRetryCamera.addEventListener('click', () => {
  clearCurrentScan();
  openScannerCamera();
});
els.btnRetryUpload.addEventListener('click', () => {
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
els.stage.addEventListener('dragleave', () => els.stage.classList.remove('is-dragover'));
els.stage.addEventListener('drop', (e) => {
  e.preventDefault();
  els.stage.classList.remove('is-dragover');
  const file = e.dataTransfer?.files?.[0];
  if (file) handleImageFile(file, 'Photo');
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
  if (!result || state.assessment?.isLeaf === false || result.detections.length === 0) return;

  const rect = els.leafCanvas.getBoundingClientRect();
  const px = ((e.clientX - rect.left) / rect.width) * result.imageWidth;
  const py = ((e.clientY - rect.top) / rect.height) * result.imageHeight;
  const slop = 10 * (result.imageWidth / Math.max(1, rect.width));

  let hitIdx = null;
  let smallestArea = Infinity;
  result.detections.forEach((d, idx) => {
    const { left, top, width, height } = d.box;
    if (px >= left - slop && px <= left + width + slop && py >= top - slop && py <= top + height + slop) {
      const area = width * height;
      if (area < smallestArea) {
        smallestArea = area;
        hitIdx = idx;
      }
    }
  });

  state.selectedIndex = hitIdx === state.selectedIndex ? null : hitIdx;
  if (state.selectedIndex !== null && state.sheetMode === 'expanded') {
    setSheetMode('peek');
  }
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

els.btnClear.addEventListener('click', clearCurrentScan);
els.btnNewScan.addEventListener('click', () => {
  clearCurrentScan();
  openScannerCamera();
});

function syncPresetHighlight() {
  for (const btn of els.calibrationDrawer.querySelectorAll('.preset-row .chip-btn')) {
    const match =
      Math.abs(state.confThreshold - Number(btn.dataset.conf)) < 0.015 &&
      Math.abs(state.iouThreshold - Number(btn.dataset.iou)) < 0.015;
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
  const btn = e.target.closest('.preset-row .chip-btn');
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
  downloadBlob(`rssi-report-${Date.now()}.txt`, buildCurrentTextReport(), 'text/plain;charset=utf-8');
  showToast('Saved text report.');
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
  downloadBlob(`rssi-report-${Date.now()}.json`, json, 'application/json;charset=utf-8');
  showToast('Saved JSON report.');
});

els.btnShare.addEventListener('click', async () => {
  if (!state.assessment || !state.result || !navigator.share) return;
  try {
    await navigator.share({ title: state.sourceLabel, text: buildCurrentTextReport() });
  } catch (_) {}
});

els.btnDownloadCsv.addEventListener('click', () => {
  if (state.history.length === 0) return;
  downloadBlob(`rssi-scans-${Date.now()}.csv`, formatSessionCsv(state.history), 'text/csv;charset=utf-8');
  showToast('Exported CSV log.');
});

els.btnClearLog.addEventListener('click', () => {
  for (const rec of state.history) {
    if (rec.sourceCanvas && rec.sourceCanvas !== state.sourceCanvas) releaseCanvas(rec.sourceCanvas);
  }
  state.history = [];
  renderScoutingLog();
  setHistoryOpen(false);
});

let paintRaf = 0;
function scheduleCanvasRepaint() {
  if (!state.sourceCanvas || paintRaf) return;
  paintRaf = requestAnimationFrame(() => {
    paintRaf = 0;
    paintSpecimenCanvas();
  });
}

if (typeof ResizeObserver !== 'undefined') {
  const ro = new ResizeObserver(scheduleCanvasRepaint);
  ro.observe(els.canvasFit);
  ro.observe(els.stage);
}

window.addEventListener('resize', scheduleCanvasRepaint, { passive: true });
window.visualViewport?.addEventListener('resize', scheduleCanvasRepaint, { passive: true });
window.matchMedia('(min-width: 880px)').addEventListener('change', (e) => {
  if (!e.matches && state.sheetMode === 'expanded') {
    setSheetMode('peek');
  } else {
    const sheetVisible = Boolean(state.sourceCanvas && !els.diagnosisPanel.hidden);
    els.sheetScrim.hidden = e.matches || !(sheetVisible && state.sheetMode === 'expanded');
  }
  scheduleCanvasRepaint();
  requestAnimationFrame(scheduleCanvasRepaint);
});

els.workbench.addEventListener('click', () => {
  if (!els.calibrationDrawer.hidden) setSettingsOpen(false);
  if (!els.scoutingDrawer.hidden) setHistoryOpen(false);
});

if ('serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js?v=16').then((reg) => reg.update()).catch(() => {});
  });
}

(async function boot() {
  try {
    const savedColab = localStorage.getItem('rssi_colab_url');
    if (savedColab) els.colabUrl.value = savedColab;
  } catch (_) {}

  const urlPreset = new URLSearchParams(window.location.search).get('sample');
  if (!urlPreset) {
    let hideTutorial = false;
    try {
      hideTutorial = localStorage.getItem(TUTORIAL_HIDE_KEY) === '1';
    } catch (_) {}
    if (!hideTutorial) {
      setTutorialOpen(true);
    }
  }

  const status = await detector.init();
  syncEngineStatusUi(status);

  if (urlPreset) {
    const { renderPresetRgba, resolvePresetId } = await import('./samples.js');
    const canonical = resolvePresetId(urlPreset);
    const rgba = renderPresetRgba(canonical, 640, 640);
    const off = createCpuCanvas(640, 640);
    off.getContext('2d', { willReadFrequently: true }).putImageData(
      new ImageData(new Uint8ClampedArray(rgba), 640, 640),
      0,
      0,
    );
    await runScanFromCanvas(off, `Test: ${canonical}`);
  }
})();
