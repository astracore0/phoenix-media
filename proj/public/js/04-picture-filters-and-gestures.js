try {
  gl = glCanvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
} catch (e) { gl = null; }
let glProgram, texture, sharpLoc, texelLoc;
let glReady = false;
let glDirty = true;
let currentSharpness = 0.0;
let displayEl = glCanvas;
let glFallback = false;

const vsSource = `
  attribute vec2 a_pos;
  varying vec2 v_tex;
  void main() {
    v_tex = vec2(a_pos.x * 0.5 + 0.5, 1.0 - (a_pos.y * 0.5 + 0.5));
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const fsSource = `
  precision mediump float;
  varying vec2 v_tex;
  uniform sampler2D u_image;
  uniform float u_sharpness;
  uniform vec2 u_texel;
  void main() {
    vec2 step = u_texel;
    vec4 col = texture2D(u_image, v_tex);
    vec4 n = texture2D(u_image, v_tex + vec2(0.0, -step.y));
    vec4 s = texture2D(u_image, v_tex + vec2(0.0, step.y));
    vec4 e = texture2D(u_image, v_tex + vec2(step.x, 0.0));
    vec4 w = texture2D(u_image, v_tex + vec2(-step.x, 0.0));
    vec4 edge = 4.0 * col - n - s - e - w;
    gl_FragColor = clamp(col + edge * u_sharpness, 0.0, 1.0);
  }
`;

function useVideoFallback() {
  // No usable WebGL: show the <video> element directly (sharpness is unavailable).
  glReady = false; glFallback = true;
  glCanvas.style.display = 'none';
  video.style.display = 'block';
  video.classList.add('gl-viewport', 'aspect-contain');
  displayEl = video;
  video.style.filter = glCanvas.style.filter; // carry current filter over (no settings write at boot)
}

function initGL() {
  if (!gl) { useVideoFallback(); return; }
  const compile = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('Shader error:', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  };
  const vs = compile(gl.VERTEX_SHADER, vsSource);
  const fs = compile(gl.FRAGMENT_SHADER, fsSource);
  if (!vs || !fs) { useVideoFallback(); return; }

  glProgram = gl.createProgram();
  gl.attachShader(glProgram, vs);
  gl.attachShader(glProgram, fs);
  gl.linkProgram(glProgram);
  if (!gl.getProgramParameter(glProgram, gl.LINK_STATUS)) { useVideoFallback(); return; }
  gl.useProgram(glProgram);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

  const posLoc = gl.getAttribLocation(glProgram, 'a_pos');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  sharpLoc = gl.getUniformLocation(glProgram, 'u_sharpness');
  texelLoc = gl.getUniformLocation(glProgram, 'u_texel');
  glReady = true;
  glDirty = true;
}

// Uploading a texture on every display refresh wastes CPU/battery (60 Hz screen, 24 fps video),
// so draw only when the decoder presented a new frame (requestVideoFrameCallback), falling back
// to drawing every refresh when that API is missing or stops firing.
const hasRVFC = typeof video.requestVideoFrameCallback === 'function';
let rvfcHandle = null;
let newFrameAvailable = true;
let lastRvfcAt = 0;

function armFrameWatch() {
  if (!hasRVFC || rvfcHandle !== null) return;
  rvfcHandle = video.requestVideoFrameCallback(() => {
    rvfcHandle = null;
    newFrameAvailable = true;
    lastRvfcAt = performance.now();
    armFrameWatch();
  });
}
function resetFrameWatch() {
  if (!hasRVFC) return;
  if (rvfcHandle !== null) { try { video.cancelVideoFrameCallback(rvfcHandle); } catch (e) {} }
  rvfcHandle = null;
  newFrameAvailable = true;
  armFrameWatch();
}
video.addEventListener('loadstart', resetFrameWatch);

// With sharpening off the picture goes straight from the decoder to the screen (no per-frame texture upload),
// which is what lets 60 fps play without lag; the WebGL canvas is only used while sharpening is on.
function applyDisplayMode() {
  const direct = currentSharpness <= 0 || !!window.AstraNative, f = displayEl.style.filter;
  if (direct) { video.classList.add('gl-viewport', 'aspect-contain'); video.style.display = 'block'; glCanvas.style.display = 'none'; displayEl = video; }
  else { video.style.display = 'none'; glCanvas.style.display = 'block'; displayEl = glCanvas; glDirty = true; }
  displayEl.style.filter = f;
}

function renderGLFrame() {
  if (glReady && !glFallback && (currentSharpness <= 0 || !!window.AstraNative) !== (displayEl === video)) applyDisplayMode();
  if (displayEl === video) { requestAnimationFrame(renderGLFrame); return; }
  armFrameWatch();
  if (glReady && !document.hidden && video.readyState >= 2 && video.videoWidth > 0) {
    let draw = glDirty;
    if (!draw && !video.paused && !video.ended) {
      const stale = performance.now() - lastRvfcAt > 1000;
      draw = !hasRVFC || newFrameAvailable || stale;
    }
    if (draw) {
      if (glCanvas.width !== video.videoWidth || glCanvas.height !== video.videoHeight) {
        glCanvas.width = video.videoWidth;
        glCanvas.height = video.videoHeight;
        gl.viewport(0, 0, glCanvas.width, glCanvas.height);
      }
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
      gl.uniform1f(sharpLoc, currentSharpness);
      gl.uniform2f(texelLoc, 1 / glCanvas.width, 1 / glCanvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
      glDirty = false;
      newFrameAvailable = false;
    }
  }
  requestAnimationFrame(renderGLFrame);
}

glCanvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); glReady = false; });
glCanvas.addEventListener('webglcontextrestored', () => { initGL(); });
['seeked', 'loadeddata', 'canplay', 'emptied'].forEach((evt) => {
  video.addEventListener(evt, () => { glDirty = true; });
});

initGL();
requestAnimationFrame(renderGLFrame);

/* ------------------------------------------------------------------ */
/* Display filters                                                     */
/* ------------------------------------------------------------------ */
function applyCombinedFilters() {
  const b = $('rngBright').value;
  const c = $('rngContrast').value;
  const s = $('rngSat').value;
  const h = $('rngHue').value;
  const w = $('rngWarm').value;

  $('lblBright').textContent = `${b}%`;
  $('lblContrast').textContent = `${c}%`;
  $('lblSat').textContent = `${s}%`;
  $('lblHue').textContent = `${h}°`;
  $('lblWarm').textContent = `${w}%`;

  displayEl.style.filter = `brightness(${b}%) contrast(${c}%) saturate(${s}%) hue-rotate(${h}deg) sepia(${w}%)`;
  if (window.astraNativeFilters) window.astraNativeFilters(b, c, s, h, w);
  glDirty = true; // sharpness may have changed while paused
  try { syncRanges(); } catch (e) {}   // repaint the slider fills when a preset set the values from code
  try { syncFilterDropdowns(); } catch (e) {}
  saveCurrentSettings();
}

['rngBright', 'rngContrast', 'rngSat', 'rngHue', 'rngWarm'].forEach((id) => {
  $(id).addEventListener('input', applyCombinedFilters);
});

$('sharpStrength').addEventListener('input', (e) => {
  currentSharpness = parseFloat(e.target.value) / 100;
  $('lblSharp').textContent = currentSharpness > 0 ? `${e.target.value}%` : 'Off';
  glDirty = true;
  try { syncFilterDropdowns(); } catch (err) {}
  saveCurrentSettings();
});

function setActiveFilterChip() { try { syncFilterDropdowns(); } catch (e) {} }

$('btnResetFilters').addEventListener('click', () => {
  $('rngBright').value = 100;
  $('rngContrast').value = 100;
  $('rngSat').value = 100;
  $('rngHue').value = 0;
  $('rngWarm').value = 0;
  $('sharpStrength').value = 0;
  currentSharpness = 0;
  $('lblSharp').textContent = 'Off';
  setActiveFilterChip('normal');
  applyCombinedFilters();
});

/* Filters: preset dropdown, custom dropdown, add-by-name ---------------- */
const FILTER_PRESETS = [
  { k: 'normal',   name: 'Normal',          v: { b: 100, c: 100, s: 100, h: 0, w: 0,  sh: 0 } },
  { k: 'vivid',    name: 'Anime Vivid',     v: { b: 108, c: 120, s: 145, h: 0, w: 0,  sh: 80 } },
  { k: 'cyberpunk',name: 'Cyberpunk',       v: { b: 105, c: 135, s: 160, h: 15, w: 0, sh: 120 } },
  { k: 'sunset',   name: 'Warm Sunset',     v: { b: 102, c: 110, s: 125, h: 0, w: 35, sh: 40 } },
  { k: 'oled',     name: 'OLED Deep',       v: { b: 92,  c: 145, s: 110, h: 0, w: 0,  sh: 60 } },
  { k: 'eyecare',  name: 'Night Eye-Care',  v: { b: 85,  c: 95,  s: 85,  h: 0, w: 50, sh: 0 } },
  { k: 'manga',    name: 'Manga B&W',       v: { b: 110, c: 140, s: 0,   h: 0, w: 0,  sh: 100 } },
  { k: 'sharphd',  name: 'Sharp HD (for 360p)', v: { b: 100, c: 110, s: 105, h: 0, w: 0, sh: 170 } },
  { k: 'daylight', name: 'Bright Daylight', v: { b: 115, c: 105, s: 112, h: 0, w: 0,  sh: 40 } },
  { k: 'darkanime',name: 'Dark Anime',      v: { b: 90,  c: 130, s: 125, h: 0, w: 0,  sh: 70 } },
  { k: 'cinema',   name: 'Cinema',          v: { b: 98,  c: 125, s: 90,  h: 0, w: 12, sh: 40 } },
  { k: 'vintage',  name: 'Vintage Film',    v: { b: 100, c: 105, s: 75,  h: 0, w: 40, sh: 20 } },
  { k: 'retro',    name: 'Retro Warm',      v: { b: 105, c: 95,  s: 130, h: 0, w: 45, sh: 0 } },
  { k: 'sepia',    name: 'Sepia',           v: { b: 100, c: 100, s: 60,  h: 0, w: 100,sh: 0 } },
  { k: 'noir',     name: 'Noir',            v: { b: 95,  c: 150, s: 0,   h: 0, w: 0,  sh: 50 } },
  { k: 'pastel',   name: 'Soft Pastel',     v: { b: 112, c: 88,  s: 115, h: 0, w: 8,  sh: 0 } },
  { k: 'highcon',  name: 'High Contrast',   v: { b: 100, c: 160, s: 110, h: 0, w: 0,  sh: 60 } },
  { k: 'neon',     name: 'Neon Pop',        v: { b: 100, c: 140, s: 200, h: 0, w: 0,  sh: 90 } },
  { k: 'cool',     name: 'Cool Tone',       v: { b: 102, c: 108, s: 108, h: 350, w: 0, sh: 30 } }
];

const FILTERS_KEY = 'astra_saved_filters';
function loadSavedFilters() { try { const v = JSON.parse(localStorage.getItem(FILTERS_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
let SAVED_FILTERS = loadSavedFilters();
function storeSavedFilters(list) { SAVED_FILTERS = list; try { localStorage.setItem(FILTERS_KEY, JSON.stringify(list)); } catch (e) {} }
function currentFilterValues() {
  return { b: +$('rngBright').value, c: +$('rngContrast').value, s: +$('rngSat').value, h: +$('rngHue').value, w: +$('rngWarm').value, sh: +$('sharpStrength').value };
}
function applyFilterValues(v) {
  $('rngBright').value = v.b; $('rngContrast').value = v.c; $('rngSat').value = v.s; $('rngHue').value = v.h; $('rngWarm').value = v.w;
  $('sharpStrength').value = v.sh; currentSharpness = v.sh / 100; $('lblSharp').textContent = v.sh > 0 ? `${v.sh}%` : 'Off';
  applyCombinedFilters();
}
function filterSame(a, v) { return a.b === v.b && a.c === v.c && a.s === v.s && a.h === v.h && a.w === v.w && a.sh === v.sh; }
function currentFilterKey() {
  const v = currentFilterValues();
  const pi = FILTER_PRESETS.findIndex((p) => filterSame(p.v, v));
  if (pi >= 0) return 'f:' + FILTER_PRESETS[pi].k;
  const ci = SAVED_FILTERS.findIndex((f) => filterSame(f, v));
  return ci >= 0 ? 'm:' + ci : '';
}
function syncFilterDropdowns() {
  const sp = $('selPreset'), sc = $('selCustom');
  if (!sp || !sc) return;
  const v = currentFilterValues();
  const pi = FILTER_PRESETS.findIndex((p) => filterSame(p.v, v));
  sp.value = pi >= 0 ? FILTER_PRESETS[pi].k : '';
  const ci = SAVED_FILTERS.findIndex((f) => filterSame(f, v));
  sc.value = ci >= 0 ? String(ci) : '';
  const del = $('btnDelFilter'); if (del) del.style.display = sc.value === '' ? 'none' : '';
}

function buildFilterSelects() {
  const sp = $('selPreset'); if (!sp) return;
  sp.textContent = '';
  const adj = new Option('Custom (adjusted)', ''); adj.hidden = true; sp.add(adj);
  FILTER_PRESETS.forEach((p) => sp.add(new Option(p.name, p.k)));
  sp.addEventListener('change', () => {
    const p = FILTER_PRESETS.find((x) => x.k === sp.value);
    if (p) { applyFilterValues(p.v); showToast(`Preset: ${p.name}`, 1100); }
  });
  const sc = $('selCustom');
  sc.addEventListener('change', () => {
    const f = SAVED_FILTERS[+sc.value];
    if (f) { applyFilterValues(f); showToast(`Filter: ${f.name}`, 1100); }
  });
  $('btnDelFilter').onclick = () => {
    const i = +sc.value; if (!(i >= 0) || sc.value === '') return;
    const nm = SAVED_FILTERS[i] && SAVED_FILTERS[i].name;
    const l = SAVED_FILTERS.slice(); l.splice(i, 1); storeSavedFilters(l); renderSavedFilters();
    showToast(`Deleted \u201c${nm}\u201d`, 1200);
  };
  renderSavedFilters();
}
function renderSavedFilters() {
  const sc = $('selCustom'); if (!sc) return;
  sc.textContent = '';
  const ph = new Option(SAVED_FILTERS.length ? 'Choose a custom filter' : 'None yet \u2013 add one below', '');
  if (SAVED_FILTERS.length) ph.hidden = true; else ph.disabled = true;
  sc.add(ph);
  SAVED_FILTERS.forEach((f, i) => sc.add(new Option(f.name, String(i))));
  syncFilterDropdowns();
}
function autoFilterName() {
  const have = new Set(SAVED_FILTERS.map((f) => f.name.toLowerCase()));
  let n = 1; while (have.has(('Filter ' + n).toLowerCase())) n++;
  return 'Filter ' + n;
}
$('btnSaveFilter').onclick = () => {
  const inp = $('filterName'); let name = inp.value.trim().slice(0, 24);
  if (!name) name = autoFilterName();
  const list = SAVED_FILTERS.filter((f) => f.name.toLowerCase() !== name.toLowerCase());
  list.push({ name, ...currentFilterValues() });
  storeSavedFilters(list.slice(-20)); inp.value = ''; renderSavedFilters();
  showToast(`Added filter “${name}”`, 1500);
};
$('filterName').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') $('btnSaveFilter').click(); });
$('filterName').addEventListener('keyup', (e) => e.stopPropagation());
buildFilterSelects();

/* ------------------------------------------------------------------ */
/* Touch gestures                                                      */
/* ------------------------------------------------------------------ */
const tapTracker = { left: 0, center: 0, right: 0 };
// double-tap feedback: half-circle glow with moving arrows and the total seconds skipped (keeps adding while you keep tapping)
const dtChain = { side: '', total: 0, t: 0 };
const IC_PLAY = '<svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
const IC_PAUSE = '<svg width="34" height="34" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>';
function triggerRipple(id, e, total) {
  const el = $(id);
  if (!el) return;
  if (id === 'rippleCenter') {
    el.querySelector('.dt-icon').innerHTML = video.paused ? IC_PAUSE : IC_PLAY;   // icon of what just happened is set by caller timing; see handleDoubleTap
  } else {
    const secs = total || prefs.seekStep;
    el.querySelector('b').textContent = `${secs} seconds`;
    const rp = el.querySelector('.dt-ripple'), r = el.getBoundingClientRect();
    if (rp && e && e.clientX != null) { rp.style.setProperty('--x', `${e.clientX - r.left}px`); rp.style.setProperty('--y', `${e.clientY - r.top}px`); }
    else if (rp) { rp.style.setProperty('--x', '50%'); rp.style.setProperty('--y', '50%'); }
    rp && rp.classList.remove('go');
    void (rp && rp.offsetWidth);
    rp && rp.classList.add('go');
  }
  el.classList.remove('on');
  void el.offsetWidth;
  el.classList.add('on');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), id === 'rippleCenter' ? 650 : 750);
}

let togglePlayPause = function () {
  if (video.paused) {
    initWebAudio();
    notifyStreamResume();
    video.play().catch(() => {});
  } else {
    video.pause();
    notifyStreamPause();
  }
};

function handleDoubleTap(side, e) {
  if (isScreenLocked) {
    resetHideTimer();
    return;
  }
  const now = Date.now();
  const chaining = side !== 'center' && dtChain.side === side && now - dtChain.t < 700;   // already skipping: every further tap adds more
  if (chaining || now - tapTracker[side] < 280) {
    tapTracker[side] = 0;
    const curTime = absoluteTime();
    const dur = getDuration() || 9999;

    if (side === 'left' || side === 'right') {
      dtChain.total = (chaining ? dtChain.total : 0) + prefs.seekStep;
      dtChain.side = side; dtChain.t = now;
      seekToTargetSecond(side === 'left' ? Math.max(0, curTime - prefs.seekStep) : Math.min(dur - 2, curTime + prefs.seekStep));
      triggerRipple(side === 'left' ? 'rippleLeft' : 'rippleRight', e, dtChain.total);
      try { if (navigator.vibrate) navigator.vibrate(8); } catch (x) {}
    } else if (side === 'center') {
      const wasPaused = video.paused;
      togglePlayPause();
      const ic = $('rippleCenter').querySelector('.dt-icon'); ic.innerHTML = wasPaused ? IC_PLAY : IC_PAUSE;
      const c = $('rippleCenter'); c.classList.remove('on'); void c.offsetWidth; c.classList.add('on');
      clearTimeout(c._t); c._t = setTimeout(() => c.classList.remove('on'), 650);
    }
    resetHideTimer();
    return;
  }

  tapTracker[side] = now;
  setTimeout(() => {
    if (tapTracker[side] === now && Date.now() - now >= 230) {
      tapTracker[side] = 0;
      const isHidden = topOverlay.classList.contains('hidden');
      if (isHidden) {
        resetHideTimer();
      } else {
        clearTimeout(hideTimer);
        topOverlay.classList.add('hidden');
        bottomOverlay.classList.add('hidden');
        playerWrapper.classList.add('hud-hidden');
      }
    }
  }, 240);
}

/* Hold the picture: plays at 2x while the finger is down (like MX Player), with a badge at the top */
let holdSuppressClick = false;
(function initHold2x() {
  const badge = document.createElement('div'); badge.className = 'hold-speed'; badge.id = 'holdSpeedBadge';
  badge.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M4 5l8 7-8 7zM12 5l8 7-8 7z"/></svg><span>2x Speed</span>';
  playerWrapper.appendChild(badge);
  let timer = 0, held = false, sx = 0, sy = 0;
  const stop = () => {
    clearTimeout(timer);
    if (held) { held = false; badge.classList.remove('show'); try { video.playbackRate = playbackSpeed; } catch (e) {} holdSuppressClick = true; setTimeout(() => { holdSuppressClick = false; }, 350); }
  };
  ['touchLeft', 'touchCenter', 'touchRight'].forEach((id) => {
    const z = $(id);
    z.addEventListener('pointerdown', (e) => {
      if (isScreenLocked || e.pointerType === 'mouse' && e.button !== 0) return;
      sx = e.clientX; sy = e.clientY; clearTimeout(timer);
      timer = setTimeout(() => {
        if (video.paused || isScreenLocked) return;
        held = true; try { video.playbackRate = 2; } catch (er) {}
        badge.classList.add('show'); try { if (navigator.vibrate) navigator.vibrate(12); } catch (er) {}
      }, 450);
    });
    z.addEventListener('pointermove', (e) => { if (!held && Math.hypot(e.clientX - sx, e.clientY - sy) > 14) clearTimeout(timer); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => z.addEventListener(ev, stop));
    z.addEventListener('contextmenu', (e) => e.preventDefault());
  });
  video.addEventListener('pause', () => { if (held) stop(); });
})();
$('touchLeft').onclick = (e) => { e.stopPropagation(); if (holdSuppressClick) return; handleDoubleTap('left', e); };
$('touchCenter').onclick = (e) => { e.stopPropagation(); if (holdSuppressClick) return; handleDoubleTap('center', e); };
$('touchRight').onclick = (e) => { e.stopPropagation(); if (holdSuppressClick) return; handleDoubleTap('right', e); };

/* ------------------------------------------------------------------ */
/* Seeking / stream switching                                          */
/* ------------------------------------------------------------------ */
function transcodeUrl(sec) {
  return `/stream/transcode?file=${encodeURIComponent(activeVideoPath)}`
    + `&audioTrack=${encodeURIComponent(activeAudioStreamIndex)}`
    + `&startTime=${sec}&is10Bit=${isCurrentFile10Bit ? '1' : '0'}&q=${effectiveQuality()}${prefs.hwEnc === 'auto' ? '&enc=hw' : ''}&sid=${TC_SID}`;
}


/* Top-left title: BIG TITLE + blue " • S01E02", then "length  size  TYPE". */
function setTopTitle(title, tag) {
  playerCurrentTitle.textContent = '';
  playerCurrentTitle.appendChild(document.createTextNode(title || ''));
  if (tag) { const e = document.createElement('span'); e.className = 'tt-ep'; e.textContent = ' \u2022 ' + tag; playerCurrentTitle.appendChild(e); }
  updateTopMeta();
}
function updateTopMeta() {
  const el = $('topMetaLine'); if (!el) return;
  const dur = (typeof getDuration === 'function' && getDuration()) || currentExplicitDuration || 0;
  const bytes = currentFileBytes || 0;
  const size = bytes >= 1073741824 ? (bytes / 1073741824).toFixed(2) + ' GB' : bytes >= 1048576 ? Math.round(bytes / 1048576) + ' MB' : bytes > 0 ? Math.round(bytes / 1024) + ' KB' : '';
  const ext = ((activeVideoPath || '').split('.').pop() || '').toUpperCase();
  el.textContent = [dur > 0 ? formatTime(dur) : '', size, ext && ext.length <= 5 ? ext : ''].filter(Boolean).join('  \u00b7  ');
}
function syncTopHudBadges() {
  updateTopMeta();
  const h = video.videoHeight;
  const qStr = h > 0 ? (h + "p") : (playerResBadge.textContent || "Auto");
  const fpsVal = (typeof currentVideoFps !== "undefined" && currentVideoFps > 0) ? currentVideoFps : 0;
  const fpsStr = fpsVal > 0 ? ("@" + (Math.round(fpsVal * 100) / 100) + "fps") : "";
  const bitStr = sourceIs10Bit ? "10 Bit" : "8 Bit";

  const rfPill = $("topResFpsPill");
  if (rfPill) rfPill.textContent = qStr + fpsStr;

  const bitPill = $("topBitPill");
  if (bitPill) {
    bitPill.textContent = bitStr;
    bitPill.classList.toggle("bit-10", !!sourceIs10Bit);
    bitPill.classList.toggle("bit-ok", !sourceIs10Bit);
  }

  const qv = $("qualityValue");
  const fpsInline = $("topFpsInline");
  if (qv) qv.textContent = qStr;
  if (fpsInline) fpsInline.textContent = fpsVal > 0 ? ("@" + (Math.round(fpsVal * 100) / 100) + "fps") : "";
}

function formatDataRate(bytesPerSec) {
  if (!Number.isFinite(bytesPerSec) || bytesPerSec <= 0) return "0.0 Mbps";
  const mbps = (bytesPerSec * 8) / 1000000;
  if (mbps >= 100) return Math.round(mbps) + " Mbps";
  if (mbps >= 1) return mbps.toFixed(1) + " Mbps";
  return Math.max(1, Math.round((bytesPerSec * 8) / 1000)) + " Kbps";
}

setInterval(() => {
  if (currentView !== "player" || document.hidden || !activeVideoPath) return;
  syncTopHudBadges();
}, 1500);

function updateQualityReadout() {
  syncTopHudBadges();
  const qv = $('qualityValue'), qt = $('qualityType');
  if (!qv || !qt) return;
  const h = video.videoHeight;
  qv.textContent = h > 0 ? `${h}p` : (playerResBadge.textContent || 'Auto');
  const ten = !!sourceIs10Bit;
  let label;
  if (isTranscodingMode) label = ten ? '10-bit \u00b7 Decoding' : (compatMode ? '8-bit \u00b7 Compat' : '8-bit \u00b7 Transcode');
  else label = ten ? '10-bit \u00b7 Native' : '8-bit \u00b7 Direct';
  qt.textContent = label;
  qt.className = `q-type ${ten ? 'hi' : 'ok'}`;
}
function updateStreamBadges() {
  setTimeout(updateQualityReadout, 0);
  if (isTranscodingMode) {
    streamModeBadge.textContent = compatMode ? 'Compat Transcode' : (isCurrentFile10Bit ? '10-Bit Transcode' : 'Direct Audio Pipe');
    if (sourceModePill) sourceModePill.textContent = 'Transcode Stream';
  } else {
    streamModeBadge.textContent = 'Native Direct (8-Bit)';
    if (sourceModePill) sourceModePill.textContent = 'Native Stream';
  }
}


function armStartWatch() {
  clearInterval(startWatch);
  const t0 = Date.now();
  const token = playToken;
  startWatch = setInterval(() => {
    if (token !== playToken || !isTranscodingMode || video.readyState >= 1) { clearInterval(startWatch); return; }
    const s = Math.floor((Date.now() - t0) / 1000);
    probeLoadingText.textContent = `Preparing video… ${s}s (10-bit videos can take a while on slow phones)`;
    if (s === 40 && prefs.quality === 'auto' && !qualityOverride && autoLevel < AUTO_LEVELS.length - 1) {
      clearInterval(startWatch);
      autoLevel++; autoLastStep = Date.now();
      showToast('Taking too long to start \u2192 trying a lower quality', 3000);
      seekToTargetSecond(absoluteTime(), true, true);   // auto-step-restart
      return;
    }
    if (s === 75) {
      clearInterval(startWatch);
      showToast('The video did not start after 75 seconds.', 4000, 'err');
    }
  }, 1000);
}

async function startTranscodeAt(sec, label = 'Starting stream...') {
  const token = ++playToken;          // a newer request cancels this one
  sec = Math.max(0, sec);
  probeLoadingText.textContent = label;
  playerBufferingIndicator.classList.add('show');

  // Video is copied (not re-encoded) for 8-bit files, so it can only start on a keyframe.
  // Snap to it so audio and video start together and the clock/subtitles stay exact.
  if (!isCurrentFile10Bit && sec > 0) {
    try {
      const res = await fetch(`/api/video/keyframe?file=${encodeURIComponent(activeVideoPath)}&t=${sec}`);
      const data = await res.json();
      if (Number.isFinite(data.time) && data.time <= sec) sec = data.time;
    } catch (e) { /* fall back to the requested time */ }
    if (token !== playToken) return;
  }


  // 10-bit streams: a finished conversion may already be saved on the server. If so, start from its keyframe
  // (nothing is re-encoded) so the clock and subtitles stay exact.
  if (isCurrentFile10Bit) {
    try {
      const cres = await fetch(`/api/transcode/cache-start?file=${encodeURIComponent(activeVideoPath)}&audioTrack=${encodeURIComponent(activeAudioStreamIndex)}&q=${effectiveQuality()}&t=${sec}`);
      const cd = await cres.json();
      if (cd.hit && Number.isFinite(cd.time) && cd.time <= sec + 0.05) sec = cd.time;
    } catch (e) { /* no cache info: start normally */ }
    if (token !== playToken) return;
  }

  isTranscodingMode = true;
  transcodeBaseOffset = sec;
  updateStreamBadges();
  video.src = transcodeUrl(sec);
  video.load();
  armStartWatch();
  video.play().catch(() => {});
}

function seekToTargetSecond(targetSec, skipUndo = false, forceRestart = false) {
  if (!skipUndo && Math.abs(targetSec - absoluteTime()) > 2) recordSeekOrigin(absoluteTime());
  const dur = getDuration() || 1;
  const clampedSec = Math.max(0, Math.min(dur - 1, targetSec));

  if (!isTranscodingMode) {
    video.currentTime = clampedSec;
    savePlaybackState();
    setupSubtitleCues();
    return;
  }

  // Target already buffered (and seekable)? Just move the playhead: no new ffmpeg, no probe, no wait.  // buffered-seek
  if (!forceRestart && video.readyState >= 1) {
    const rel = clampedSec - transcodeBaseOffset;
    const covers = (r) => { for (let i = 0; i < r.length; i++) if (r.start(i) <= rel + 0.05 && r.end(i) - rel > 1.5) return true; return false; };
    if (rel >= 0 && covers(video.buffered) && covers(video.seekable)) {
      const tok = playToken;
      video.currentTime = rel;
      setTimeout(() => { if (tok === playToken && isTranscodingMode && video.seeking) startTranscodeAt(clampedSec, 'Seeking stream...'); }, 4000);   // safety net
      savePlaybackState();
      setupSubtitleCues();
      return;
    }
  }

  // Transcoded streams restart at the requested absolute time (avoids the 0:00 jump bug).
  startTranscodeAt(clampedSec, 'Seeking stream...');
  savePlaybackState();
  setupSubtitleCues();
}

/* ------------------------------------------------------------------ */
/* Loading & playing an episode                                        */
/* ------------------------------------------------------------------ */
function isActiveItem(v) {
  return v.relPath === activeVideoPath || v.fullPath === activeVideoPath;
}
