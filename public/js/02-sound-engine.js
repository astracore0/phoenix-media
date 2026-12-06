const EQ_PRESETS = {
  flat: [0, 0, 0, 0, 0], normal: [3, 0, 0, 0, 3], classical: [5, 3, -2, 4, 4], dance: [6, 0, 2, 4, 1],
  pop: [-1, 2, 5, 1, -2], rock: [5, 3, -1, 3, 5], jazz: [4, 2, -2, 2, 5], hiphop: [5, 3, 0, 1, 3],
  bass: [8, 5, 0, -1, -2], vocal: [-3, -1, 4, 4, 1], cinema: [5, 2, -1, 3, 4]
};
const EQ_PRESET_NAMES = {
  custom: 'Custom', flat: 'Flat', normal: 'Normal', classical: 'Classical', dance: 'Dance', pop: 'Pop',
  rock: 'Rock', jazz: 'Jazz', hiphop: 'Hip Hop', bass: 'Bass', vocal: 'Vocal', cinema: 'Cinema'
};
// Short impulses only: long convolution is heavy on weak phones
const REVERBS = { none: null, room: { sec: 0.5, decay: 3 }, hall: { sec: 1.6, decay: 2.5 }, plate: { sec: 1.0, decay: 4 } };
const fxImpulses = {};

function fxImpulse(key) {
  if (fxImpulses[key]) return fxImpulses[key];
  const cfg = REVERBS[key], rate = audioCtx.sampleRate, len = Math.max(1, Math.floor(rate * cfg.sec));
  const buf = audioCtx.createBuffer(2, len, rate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, cfg.decay);
  }
  return (fxImpulses[key] = buf);
}

function eqActive() {
  return eqOn && (eqBands.some(Boolean) || eqBoost > 0 || eqVirt > 0 || eqReverb !== 'none');
}

function initWebAudio(force) {
  if (window.AstraNative) return;   // app: audio comes from the native player
  if (audioCtx) { resumeAudio(); return; }
  if (!force && !currentAudioOffset && !eqActive()) return;
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    audioSrcNode = audioCtx.createMediaElementSource(video);

    delayNode = audioCtx.createDelay(10.0);
    delayNode.delayTime.value = Math.max(0, currentAudioOffset);

    eqNodes = EQ_BANDS.map((f, i) => {
      const n = audioCtx.createBiquadFilter();
      n.type = i === 0 ? 'lowshelf' : (i === EQ_BANDS.length - 1 ? 'highshelf' : 'peaking');
      n.frequency.value = f;
      if (n.type === 'peaking') n.Q.value = 1;
      n.gain.value = 0;
      return n;
    });
    eqBoostNode = audioCtx.createBiquadFilter();
    eqBoostNode.type = 'lowshelf';
    eqBoostNode.frequency.value = 140;
    eqBoostNode.gain.value = 0;

    fxSplit = audioCtx.createChannelSplitter(2);
    fxMerge = audioCtx.createChannelMerger(2);
    fxGain = { ll: audioCtx.createGain(), rl: audioCtx.createGain(), lr: audioCtx.createGain(), rr: audioCtx.createGain() };
    fxDry = audioCtx.createGain();
    fxWet = audioCtx.createGain(); fxWet.gain.value = 0;
    fxMaster = audioCtx.createGain();

    let prev = audioSrcNode;
    [delayNode, ...eqNodes, eqBoostNode, fxSplit].forEach((n) => { prev.connect(n); prev = n; });
    fxSplit.connect(fxGain.ll, 0); fxSplit.connect(fxGain.lr, 0);   // left channel
    fxSplit.connect(fxGain.rl, 1); fxSplit.connect(fxGain.rr, 1);   // right channel
    fxGain.ll.connect(fxMerge, 0, 0); fxGain.rl.connect(fxMerge, 0, 0);
    fxGain.lr.connect(fxMerge, 0, 1); fxGain.rr.connect(fxMerge, 0, 1);
    fxMerge.connect(fxDry); fxDry.connect(fxMaster);
    fxWet.connect(fxMaster);
    fxMaster.connect(audioCtx.destination);
    applyAudioFx();
  } catch (e) {
    console.error('Audio effects failed', e);
    // never leave the video silent if the graph could not be built
    try { audioSrcNode.disconnect(); audioSrcNode.connect(audioCtx.destination); } catch (_) {}
  }
  resumeAudio();
}

function applyAudioFx() {
  if (window.AstraNative) { if (window.astraNativeFx) window.astraNativeFx({ on: eqOn, bands: eqBands.slice(), boost: eqBoost, virt: eqVirt, reverb: eqReverb }); return; }
  if (!audioCtx || !fxMaster) return;
  const t = audioCtx.currentTime, on = eqOn;
  eqNodes.forEach((n, i) => n.gain.setTargetAtTime(on ? eqBands[i] : 0, t, 0.02));
  const boostDb = on ? (eqBoost / 100) * 12 : 0;
  eqBoostNode.gain.setTargetAtTime(boostDb, t, 0.02);

  // Virtualizer = stereo widening (mid/side). k = 1 leaves the sound untouched.
  const k = on ? 1 + (eqVirt / 100) * 1.8 : 1, a = (1 + k) / 2, b = (1 - k) / 2;
  fxGain.ll.gain.setTargetAtTime(a, t, 0.02); fxGain.rr.gain.setTargetAtTime(a, t, 0.02);
  fxGain.lr.gain.setTargetAtTime(b, t, 0.02); fxGain.rl.gain.setTargetAtTime(b, t, 0.02);

  // Reverb: the convolver is only connected while a reverb is selected
  const rv = on ? REVERBS[eqReverb] : null;
  if (rv) {
    if (!fxConv || fxConv._key !== eqReverb) {
      if (fxConv) { try { fxMerge.disconnect(fxConv); } catch (_) {} try { fxConv.disconnect(); } catch (_) {} }
      fxConv = audioCtx.createConvolver();
      fxConv.buffer = fxImpulse(eqReverb);
      fxConv._key = eqReverb;
      fxConvWired = false;
    }
    if (!fxConvWired) { fxMerge.connect(fxConv); fxConv.connect(fxWet); fxConvWired = true; }
    fxWet.gain.setTargetAtTime(0.4, t, 0.05);
    fxDry.gain.setTargetAtTime(0.85, t, 0.05);
  } else {
    fxWet.gain.setTargetAtTime(0, t, 0.05);
    fxDry.gain.setTargetAtTime(1, t, 0.05);
    if (fxConv && fxConvWired) {
      setTimeout(() => {
        if (REVERBS[eqReverb] && eqOn) return;
        try { fxMerge.disconnect(fxConv); } catch (_) {}
        fxConvWired = false;
      }, 400);
    }
  }

  // Headroom so boosted sound does not clip
  const peak = on ? Math.max(0, ...eqBands) : 0, virtDb = on ? (eqVirt / 100) * 3 : 0;
  const head = Math.min(14, (peak + boostDb) * 0.6 + virtDb);
  fxMaster.gain.setTargetAtTime(Math.pow(10, -head / 20), t, 0.03);
}

const rngAudioOffset = $('rngAudioOffset');
function paintAudioOffset() {
  const v = currentAudioOffset;
  if (rngAudioOffset) rngAudioOffset.value = v;
  const inp = $('audioSyncVal'); if (inp && document.activeElement !== inp) inp.value = `${v > 0 ? '+' : ''}${v.toFixed(2)} s`;
  $('lblAudioOffset').textContent = `${v.toFixed(2)}s`;
  document.querySelectorAll('#audioChips .chip-preset').forEach((c) => c.classList.toggle('active', Math.abs(parseFloat(c.dataset.ms) - v) < 0.001));
  try { rngAudioOffset && typeof syncRanges === 'function' && syncRanges(); } catch (e) {}
}
function setAudioOffset(v, save) {
  v = Math.min(5, Math.max(-5, Math.round((parseFloat(v) || 0) * 100) / 100));
  currentAudioOffset = v;
  if (window.AstraNative && AstraNative.audioDelay) { try { AstraNative.audioDelay(Math.round(v * 1000)); } catch (e) {} }
  else if (v > 0) initWebAudio(true);
  if (delayNode) delayNode.delayTime.value = Math.max(0, v);
  paintAudioOffset();
  if (save !== false) saveCurrentSettings();
}
if (rngAudioOffset) {
  rngAudioOffset.addEventListener('input', (e) => setAudioOffset(e.target.value));
  const inp = $('audioSyncVal');
  inp.addEventListener('focus', () => { inp.select(); });
  const commit = () => { setAudioOffset(String(inp.value).replace(',', '.').replace(/[^0-9.\-+]/g, '')); inp.value = `${currentAudioOffset.toFixed(2)} s`; };
  inp.addEventListener('change', commit);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
  $('audioSyncMinus').onclick = () => setAudioOffset(currentAudioOffset - 0.05);
  $('audioSyncPlus').onclick = () => setAudioOffset(currentAudioOffset + 0.05);
  $('audioSyncReset').onclick = () => setAudioOffset(0);
  $('audioChips').addEventListener('click', (e) => { const c = e.target.closest('.chip-preset'); if (c) setAudioOffset(c.dataset.ms); });
  paintAudioOffset();
}

/* ===== Theme sliders: fill + stepper buttons ===== */
function setRangeFill(r) {
  const min = parseFloat(r.min) || 0, max = parseFloat(r.max);
  const span = (isNaN(max) ? 100 : max) - min;
  const p = span ? (parseFloat(r.value) - min) / span : 0;
  // colour runs from the start to the handle; only a slider that crosses zero (e.g. -10..10) starts from its zero mark
  const dv = r.dataset.zero != null ? parseFloat(r.dataset.zero) : (min < 0 && !isNaN(max) && max > 0 ? 0 : min);
  let z = span && !isNaN(dv) ? (dv - min) / span : 0;
  if (!(z > 0.02 && z < 0.98)) z = 0;
  r.style.setProperty('--p', p.toFixed(4));
  r.style.setProperty('--lo', Math.min(p, z).toFixed(4));
  r.style.setProperty('--hi', Math.max(p, z).toFixed(4));
}
function syncRanges() { document.querySelectorAll('input.custom-range').forEach(setRangeFill); }
function stepRange(r, dir) {
  if (dir > 0) r.stepUp(); else r.stepDown();
  r.dispatchEvent(new Event('input', { bubbles: true }));
  r.dispatchEvent(new Event('change', { bubbles: true }));
}
function makeStepBtn(r, dir) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'rng-btn';
  b.textContent = dir > 0 ? '+' : '−';
  b.setAttribute('aria-label', dir > 0 ? 'Increase' : 'Decrease');
  b.onclick = () => stepRange(r, dir);
  return b;
}
document.addEventListener('input', (e) => {
  if (e.target && e.target.matches && e.target.matches('input.custom-range')) setRangeFill(e.target);
}, true);
new MutationObserver(() => { if (settingsModal.classList.contains('open')) syncRanges(); })
  .observe(settingsModal, { attributes: true, attributeFilter: ['class'] });

/* ===== Round knob (Bass Boost / Virtualizer) ===== */
function makeKnob(el, label, onChange) {
  const R = 48, C = 60;
  const pt = (deg) => { const r = deg * Math.PI / 180; return [C + R * Math.cos(r), C + R * Math.sin(r)]; };
  const [sx, sy] = pt(135), [ex, ey] = pt(405);
  el.classList.add('knob');
  el.tabIndex = 0;
  el.setAttribute('role', 'slider');
  el.setAttribute('aria-label', label);
  el.setAttribute('aria-valuemin', '0');
  el.setAttribute('aria-valuemax', '100');
  el.innerHTML = '<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="k-disc" cx="60" cy="60" r="40"/>' +
    '<path class="k-bg" d="M' + sx + ' ' + sy + ' A' + R + ' ' + R + ' 0 1 1 ' + ex + ' ' + ey + '"/>' +
    '<path class="k-fg" d=""/><circle class="k-dot" r="7" cx="' + sx + '" cy="' + sy + '"/></svg>' +
    '<div class="knob-center"><b class="knob-val">0%</b><span class="knob-lbl">' + label + '</span></div>';
  const fg = el.querySelector('.k-fg'), dot = el.querySelector('.k-dot'), txt = el.querySelector('.knob-val');
  let value = 0;
  function paint(v) {
    value = clamp(Math.round(v), 0, 100);
    const ang = 270 * value / 100, p = pt(135 + ang);
    fg.setAttribute('d', ang < 1 ? '' : 'M' + sx + ' ' + sy + ' A' + R + ' ' + R + ' 0 ' + (ang > 180 ? 1 : 0) + ' 1 ' + p[0] + ' ' + p[1]);
    dot.setAttribute('cx', p[0]); dot.setAttribute('cy', p[1]);
    txt.textContent = value + '%';
    el.setAttribute('aria-valuenow', String(value));
  }
  function fromPointer(e) {
    const r = el.getBoundingClientRect();
    const deg = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180 / Math.PI;
    let a = (deg - 135 + 360) % 360;
    if (a > 270) a = a < 315 ? 270 : 0;     // gap at the bottom snaps to the nearest end
    paint(a / 270 * 100);
    onChange(value);
  }
  let drag = false;
  el.addEventListener('pointerdown', (e) => { drag = true; try { el.setPointerCapture(e.pointerId); } catch (_) {} fromPointer(e); });
  el.addEventListener('pointermove', (e) => { if (drag) fromPointer(e); });
  const end = () => { drag = false; };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('keydown', (e) => {
    const d = (e.key === 'ArrowRight' || e.key === 'ArrowUp') ? 5 : (e.key === 'ArrowLeft' || e.key === 'ArrowDown') ? -5 : 0;
    if (!d) return;
    e.preventDefault(); paint(value + d); onChange(value);
  });
  paint(0);
  return { set: paint };
}

/* ===== Equalizer UI ===== */
let eqKnobBoost = null, eqKnobVirt = null;
const eqHz = (f) => (f >= 1000 ? (f / 1000) + 'k' : f) + ' Hz';

function syncEqUi() {
  setTimeout(() => { try { syncRanges(); } catch (e) {} }, 0);
  EQ_BANDS.forEach((f, i) => {
    const r = $('eqBand' + i);
    if (r) { r.value = eqBands[i]; setRangeFill(r); }
    const v = $('eqVal' + i);
    if (v) v.textContent = eqBands[i] + ' dB';
  });
  document.querySelectorAll('[data-eqp]').forEach((b) => b.classList.toggle('active', b.dataset.eqp === eqPreset));
  const on = $('eqOn');
  if (on) on.checked = eqOn;
  if ($('lblEqOn')) $('lblEqOn').textContent = eqOn ? 'On' : 'Off';
  if ($('eqCard')) $('eqCard').classList.toggle('off', !eqOn);
  if ($('eqReverb')) $('eqReverb').value = eqReverb;
  if (eqKnobBoost) eqKnobBoost.set(eqBoost);
  if (eqKnobVirt) eqKnobVirt.set(eqVirt);
}

function eqChanged() {
  initWebAudio(true);
  applyAudioFx();
  syncEqUi();
  saveCurrentSettings();
}

function buildEqUi() {
  const bands = $('eqBands'), presets = $('eqPresets');
  if (!bands || !presets) return;

  presets.innerHTML = '';
  Object.keys(EQ_PRESET_NAMES).forEach((k) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip-preset'; b.dataset.eqp = k; b.textContent = EQ_PRESET_NAMES[k];
    b.onclick = () => {
      if (k !== 'custom') eqBands = EQ_PRESETS[k].slice();
      eqPreset = k;
      eqChanged();
    };
    presets.appendChild(b);
  });

  bands.innerHTML = '';
  EQ_BANDS.forEach((f, i) => {
    const col = document.createElement('div');
    col.className = 'vsl';
    col.innerHTML = '<span class="vsl-val" id="eqVal' + i + '">0 dB</span>' +
      '<div class="vsl-wrap"><input type="range" class="custom-range" id="eqBand' + i + '" min="-12" max="12" step="1" value="0" aria-label="' + eqHz(f) + ' gain"></div>' +
      '<span class="vsl-hz">' + eqHz(f) + '</span>';
    const r = col.querySelector('input');
    col.insertBefore(makeStepBtn(r, 1), col.querySelector('.vsl-wrap'));
    col.insertBefore(makeStepBtn(r, -1), col.querySelector('.vsl-hz'));
    r.addEventListener('input', () => {
      eqBands[i] = parseInt(r.value, 10) || 0;
      eqPreset = 'custom';
      eqChanged();
    });
    bands.appendChild(col);
  });

  if ($('eqOn')) $('eqOn').addEventListener('change', (e) => { eqOn = e.target.checked; eqChanged(); });
  if ($('eqReverb')) $('eqReverb').addEventListener('change', (e) => { eqReverb = e.target.value; eqChanged(); });
  if ($('knobBoost')) eqKnobBoost = makeKnob($('knobBoost'), 'Bass Boost', (v) => { eqBoost = v; eqChanged(); });
  if ($('knobVirt')) eqKnobVirt = makeKnob($('knobVirt'), 'Virtualizer', (v) => { eqVirt = v; eqChanged(); });
  syncEqUi();
}

// Older code / saved data used a 2-band bass + treble model
function applyEq(bass, treble, preset) {
  eqBands[0] = clamp(Math.round(Number(bass) || 0), -12, 12);
  eqBands[4] = clamp(Math.round(Number(treble) || 0), -12, 12);
  eqPreset = EQ_PRESET_NAMES[preset] ? preset : 'custom';
  applyAudioFx(); syncEqUi();
}

function eqSettings() {
  return { eqOn, eqBands: eqBands.slice(), eqBoost, eqVirt, eqReverb, eqPreset };
}

function loadEqFromSaved(s) {
  if (Array.isArray(s.eqBands) && s.eqBands.length === EQ_BANDS.length) {
    eqBands = s.eqBands.map((v) => clamp(Math.round(Number(v) || 0), -12, 12));
  } else {
    eqBands = [0, 0, 0, 0, 0];
    eqBands[0] = clamp(Math.round(Number(s.eqBass) || 0), -12, 12);
    eqBands[4] = clamp(Math.round(Number(s.eqTreble) || 0), -12, 12);
  }
  eqOn = s.eqOn !== false;
  eqBoost = clamp(Math.round(Number(s.eqBoost) || 0), 0, 100);
  eqVirt = clamp(Math.round(Number(s.eqVirt) || 0), 0, 100);
  eqReverb = REVERBS[s.eqReverb] !== undefined ? s.eqReverb : 'none';
  eqPreset = EQ_PRESET_NAMES[s.eqPreset] ? s.eqPreset : 'custom';
  applyAudioFx(); syncEqUi();
}

buildEqUi();
syncRanges();

const btnToggleSubStylePanel = $('btnToggleSubStylePanel');
function setSubStylePage(open) {
  const m = $('settingsModal'), p = $('subStylePage');
  if (!m || !p) return;
  m.classList.toggle('sub-open', open);
  p.setAttribute('aria-hidden', open ? 'false' : 'true');
  const body = p.querySelector('.sub-page-body'); if (open && body) body.scrollTop = 0;
}
if (btnToggleSubStylePanel) btnToggleSubStylePanel.onclick = () => setSubStylePage(true);
$('subStyleBack').onclick = () => setSubStylePage(false);
// Closing the menu always returns it to the main tabs
new MutationObserver(() => { if (!$('settingsModal').classList.contains('open')) setSubStylePage(false); }).observe($('settingsModal'), { attributes: true, attributeFilter: ['class'] });

/* ------------------------------------------------------------------ */
/* Playback state / history sync                                       */
/* ------------------------------------------------------------------ */
function savePlaybackState() {
  if (!activeVideoPath) return;
  const state = {
    relPath: activeVideoPath,
    title: playerCurrentTitle.textContent,
    folderTokens: currentPathTokens,
    time: absoluteTime(),
    duration: getDuration(),
    audioTrack: activeAudioStreamIndex,
    is10Bit: isCurrentFile10Bit
  };
  lsSet('astra_active_playback_state', JSON.stringify(state));
}
