function notifyStreamPause() {
  if (isTranscodingMode) {
    fetch('/api/stream/pause?sid=' + TC_SID, { method: 'POST' }).catch(() => {});
  }
}

function notifyStreamResume() {
  if (isTranscodingMode) {
    fetch('/api/stream/resume?sid=' + TC_SID, { method: 'POST' }).catch(() => {});
  }
}

async function syncHistoryToServer(relPath, name, time, dur) {
  if (!name && !relPath) return;
  const t = Number.isFinite(time) ? Math.floor(time) : 0;
  const d = Number.isFinite(dur) ? Math.floor(dur) : 0;
  const keyForCache = relPath || activeVideoPath;
  if (keyForCache && d > 0) {
    historyCache[keyForCache] = {
      name: name || playerCurrentTitle.textContent, relPath: keyForCache, time: t, dur: d,
      percent: Math.min(100, Math.floor((t / d) * 100)), updated: Date.now()
    };
  }
  try {
    await fetch('/api/history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      keepalive: true,
      body: JSON.stringify({
        relPath: relPath || activeVideoPath,
        name: name || playerCurrentTitle.textContent,
        time: t,
        dur: d
      })
    });
  } catch (e) {}
}

function triggerAutoPause() {
  if (video && !video.paused) {
    video.pause();
    notifyStreamPause();
    if (activeVideoPath) {
      savePlaybackState();
      syncHistoryToServer(activeVideoPath, playerCurrentTitle.textContent, absoluteTime(), getDuration());
    }
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { triggerAutoPause(); return; }
  fetch('/api/profile', { cache: 'no-store' }).then((r) => r.json()).then((d) => {          // pick up changes made on another device
    if (!syncMerge(d.keys || {})) return;
    try { Object.assign(prefs, JSON.parse(localStorage.getItem('astra_prefs') || '{}')); initPrefsPanel(); loadSavedSettings(); renderSavedFilters(); showToast('Settings updated from another device', 2500); } catch (e) {}
  }).catch(() => {});
});
window.addEventListener('blur', () => { if (document.hidden) triggerAutoPause(); });
window.addEventListener('pagehide', triggerAutoPause);

/* ------------------------------------------------------------------ */
/* Saved settings                                                      */
/* ------------------------------------------------------------------ */
const SUB_EXTRA = { subRadius: 'rngSubRadius', subPad: 'rngSubPad', subLine: 'rngSubLine', subSpace: 'rngSubSpace', subTextOp: 'rngSubTextOp', subShBlur: 'rngSubShBlur', subShadowCol: 'colSubShadow' };
const SUB_HEX = { colSubText: 'hexSubText', colSubBorder: 'hexSubBorder', colSubBgCol: 'hexSubBgCol', colSubShadow: 'hexSubShadow' };
function subSyncHex() { Object.entries(SUB_HEX).forEach(([c, t]) => { if ($(c) && $(t)) $(t).value = $(c).value; }); }
function subRgb(hex) { return [1, 3, 5].map((i) => parseInt((hex || '#000000').slice(i, i + 2), 16) || 0); }
function loadSavedSettings() {
  try {
    const saved = JSON.parse(lsGet('astra_user_settings') || '{}') || {};
    if (saved.subSize) $('rngSubSize').value = saved.subSize;
    if (saved.subScale) $('rngSubScale').value = saved.subScale;
    if (saved.subBold !== undefined) $('chkSubBold').checked = saved.subBold;
    if (saved.subShadow !== undefined) $('chkSubShadow').checked = saved.subShadow;
    if (saved.subBorder !== undefined) $('chkSubBorder').checked = saved.subBorder;
    if (saved.subBg !== undefined) $('chkSubBg').checked = saved.subBg;
    if (saved.subTextColor) $('colSubText').value = saved.subTextColor;
    if (saved.subBorderColor) $('colSubBorder').value = saved.subBorderColor;
    if (saved.subFont !== undefined) $('selSubFont').value = saved.subFont;
    if (saved.subOutline !== undefined) $('rngSubOutline').value = saved.subOutline;
    if (saved.subBgOp !== undefined) $('rngSubBgOp').value = saved.subBgOp;
    if (saved.subBgCol) $('colSubBgCol').value = saved.subBgCol;
    if (saved.subPos !== undefined) $('rngSubPos').value = saved.subPos;
    Object.entries(SUB_EXTRA).forEach(([k, id]) => { if (saved[k] !== undefined && $(id)) $(id).value = saved[k]; });
    subSyncHex();

    if (saved.sharpness !== undefined) {
      $('sharpStrength').value = saved.sharpness;
      currentSharpness = parseFloat(saved.sharpness) / 100;
      $('lblSharp').textContent = saved.sharpness > 0 ? `${saved.sharpness}%` : 'Off';
    }
    if (saved.bright !== undefined) $('rngBright').value = saved.bright;
    if (saved.contrast !== undefined) $('rngContrast').value = saved.contrast;
    if (saved.sat !== undefined) $('rngSat').value = saved.sat;
    if (saved.hue !== undefined) $('rngHue').value = saved.hue;
    if (saved.warm !== undefined) $('rngWarm').value = saved.warm;

    if (saved.audioOffset !== undefined && rngAudioOffset) {
      currentAudioOffset = Math.min(5, Math.max(-5, parseFloat(saved.audioOffset) || 0));
      if (window.AstraNative && AstraNative.audioDelay) { try { AstraNative.audioDelay(Math.round(currentAudioOffset * 1000)); } catch (e) {} }
      if (typeof paintAudioOffset === 'function') paintAudioOffset(); else rngAudioOffset.value = currentAudioOffset;
    }

    if (saved.eqBands || saved.eqBass !== undefined || saved.eqTreble !== undefined) {
      loadEqFromSaved(saved);
    }

    if (saved.preferredLang) {
      preferredDefaultLang = saved.preferredLang;
      document.querySelectorAll('[data-deflang]').forEach((b) => {
        b.classList.toggle('active', b.dataset.deflang === preferredDefaultLang);
      });
    }
    preferredSubLang = saved.subLang || '';
    if (saved.speed) setPlaybackSpeed(saved.speed, false);
    if (saved.volume !== undefined) video.volume = clamp(Number(saved.volume), 0, 1);
    if (saved.muted !== undefined) video.muted = !!saved.muted;
    syncVolIcon();
    try {
      if (saved.aiLang && [...aiUi.lang.options].some((o) => o.value === saved.aiLang)) aiUi.lang.value = saved.aiLang;
      if (saved.aiTr !== undefined) aiUi.tr.checked = !!saved.aiTr;
      if (saved.aiMode) setAiMode(saved.aiMode, false);
      if (saved.aiSongs !== undefined) aiUi.songs.checked = !!saved.aiSongs;
    } catch (e) {}
  } catch (e) {}
  updateSubtitleStyles();
  applyCombinedFilters();
}

function saveCurrentSettings() {
  const settings = {
    subSize: $('rngSubSize').value,
    subScale: $('rngSubScale').value,
    subBold: $('chkSubBold').checked,
    subShadow: $('chkSubShadow').checked,
    subBorder: $('chkSubBorder').checked,
    subBg: $('chkSubBg').checked,
    subTextColor: $('colSubText').value,
    subBorderColor: $('colSubBorder').value,
    subFont: $('selSubFont').value,
    subOutline: $('rngSubOutline').value,
    subBgOp: $('rngSubBgOp').value,
    subBgCol: $('colSubBgCol').value,
    subPos: $('rngSubPos').value,
    ...Object.fromEntries(Object.entries(SUB_EXTRA).map(([k, id]) => [k, $(id).value])),
    sharpness: $('sharpStrength').value,
    bright: $('rngBright').value,
    contrast: $('rngContrast').value,
    sat: $('rngSat').value,
    hue: $('rngHue').value,
    warm: $('rngWarm').value,
    audioOffset: currentAudioOffset,
    ...eqSettings(),
    preferredLang: preferredDefaultLang,
    subLang: preferredSubLang,
    speed: playbackSpeed,
    volume: video.volume,
    muted: video.muted
  };
  try { settings.filterChip = currentFilterKey(); } catch (e) { settings.filterChip = ''; }
  try { settings.aiLang = aiUi.lang.value; settings.aiTr = aiUi.tr.checked; settings.aiSongs = aiUi.songs.checked; settings.aiMode = aiMode; } catch (e) {}
  lsSet('astra_user_settings', JSON.stringify(settings));
}

document.querySelectorAll('[data-deflang]').forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll('[data-deflang]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    preferredDefaultLang = btn.dataset.deflang;
    saveCurrentSettings();
  };
});

/* ------------------------------------------------------------------ */
/* Subtitles                                                           */
/* ------------------------------------------------------------------ */
const SUB_FONTS = {
  '': '', sans: '"Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif', serif: 'Georgia, "Times New Roman", serif', mono: '"Courier New", ui-monospace, monospace',
  round: 'ui-rounded, "Varela Round", "Nunito", "Trebuchet MS", sans-serif', comic: '"Comic Sans MS", "Comic Neue", cursive', impact: 'Impact, "Arial Black", sans-serif', hand: '"Segoe Print", "Bradley Hand", cursive'
};
function updateSubtitleStyles() {
  const size = $('rngSubSize').value;
  const scale = $('rngSubScale').value;
  const isBold = $('chkSubBold').checked;
  const hasShadow = $('chkSubShadow').checked;
  const hasBorder = $('chkSubBorder').checked;
  const outline = parseFloat($('rngSubOutline').value) || 0;
  const bgOp = parseInt($('rngSubBgOp').value, 10) || 0;
  const textColor = $('colSubText').value;
  const borderColor = $('colSubBorder').value;
  const bgHex = $('colSubBgCol').value || '#000000';
  const rgb = [1, 3, 5].map((i) => parseInt(bgHex.slice(i, i + 2), 16));

  $('lblSubSize').textContent = `${size}px`;
  $('lblSubScale').textContent = `${scale}%`;
  $('lblSubOutline').textContent = outline ? `${outline}px` : 'Off';
  $('lblSubBgOp').textContent = bgOp ? `${bgOp}%` : 'Off';
  $('lblSubPos').textContent = `${$('rngSubPos').value}%`;

  const radius = $('rngSubRadius').value, pad = parseInt($('rngSubPad').value, 10) || 0;
  const lineH = $('rngSubLine').value, space = $('rngSubSpace').value, textOp = $('rngSubTextOp').value, shBlur = parseInt($('rngSubShBlur').value, 10) || 0;
  const sh = subRgb($('colSubShadow').value);
  $('lblSubRadius').textContent = `${radius}px`; $('lblSubPad').textContent = `${pad}px`; $('lblSubLine').textContent = lineH;
  $('lblSubSpace').textContent = `${space}px`; $('lblSubTextOp').textContent = `${textOp}%`; $('lblSubShBlur').textContent = `${shBlur}px`;
  const tc = subRgb(textColor);
  subDisplayBox.style.fontSize = `${size}px`;
  subDisplayBox.style.fontFamily = SUB_FONTS[$('selSubFont').value] || '';
  subDisplayBox.style.transform = `scale(${scale / 100})`;
  subDisplayBox.style.fontWeight = isBold ? '700' : '400';
  subDisplayBox.style.color = textOp < 100 ? `rgba(${tc[0]}, ${tc[1]}, ${tc[2]}, ${textOp / 100})` : textColor;
  subDisplayBox.style.lineHeight = lineH;
  subDisplayBox.style.letterSpacing = `${space}px`;
  // background lives on an inner inline span so it hugs each line of text instead of filling the whole box
  subDisplayBox.style.backgroundColor = 'transparent';
  subDisplayBox.style.padding = '0px';
  subDisplayBox.style.borderRadius = '0px';
  subDisplayBox.style.setProperty('--sub-bg', bgOp ? `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${bgOp / 100})` : 'transparent');
  subDisplayBox.style.setProperty('--sub-px', bgOp ? `${pad}px` : '0px');
  subDisplayBox.style.setProperty('--sub-py', bgOp ? `${Math.round(pad / 2)}px` : '0px');
  subDisplayBox.style.setProperty('--sub-r', bgOp ? `${radius}px` : '0px');
  subDisplayBox.style.webkitTextStroke = hasBorder && outline ? `${outline * 2}px ${borderColor}` : '0';
  subDisplayBox.style.paintOrder = 'stroke fill';
  subDisplayBox.style.textShadow = hasShadow ? `2px 2px ${shBlur}px rgba(${sh[0]}, ${sh[1]}, ${sh[2]}, 0.9), 0 0 ${shBlur * 2}px rgba(${sh[0]}, ${sh[1]}, ${sh[2]}, 0.8)` : 'none';
  if (typeof syncTopBoxStyle === 'function') syncTopBoxStyle();
  if (typeof syncSubLift === 'function') syncSubLift();
  saveCurrentSettings();
}

['rngSubRadius', 'rngSubPad', 'rngSubLine', 'rngSubSpace', 'rngSubTextOp', 'rngSubShBlur', 'colSubShadow', 'rngSubSize', 'rngSubScale', 'rngSubOutline', 'rngSubBgOp', 'rngSubPos', 'selSubFont', 'chkSubBold', 'chkSubShadow', 'chkSubBorder', 'chkSubBg', 'colSubText', 'colSubBorder', 'colSubBgCol'].forEach((id) => {
  const el = $(id);
  if (el) el.addEventListener('input', updateSubtitleStyles);
});
// colour picker <-> hex box stay in sync
Object.entries(SUB_HEX).forEach(([c, t]) => {
  $(c).addEventListener('input', () => { $(t).value = $(c).value; });
  const apply = () => {
    let v = $(t).value.trim();
    if (v && v[0] !== '#') v = '#' + v;
    if (/^#[0-9a-fA-F]{3}$/.test(v)) v = '#' + v.slice(1).split('').map((x) => x + x).join('');
    if (/^#[0-9a-fA-F]{6}$/.test(v)) { $(c).value = v.toLowerCase(); $(t).value = v.toLowerCase(); updateSubtitleStyles(); }
  };
  $(t).addEventListener('input', () => { if (/^#?[0-9a-fA-F]{6}$/.test($(t).value.trim())) apply(); });
  $(t).addEventListener('change', () => { apply(); $(t).value = $(c).value; });
});
$('btnSubStyleReset').onclick = () => {
  const d = { rngSubSize: 18, rngSubScale: 100, rngSubOutline: 1.5, rngSubBgOp: 0, rngSubPos: 0 };
  Object.entries(d).forEach(([k, v]) => { $(k).value = v; });
  $('selSubFont').value = ''; $('chkSubBold').checked = true; $('chkSubShadow').checked = true; $('chkSubBorder').checked = true;
  $('colSubText').value = '#ffffff'; $('colSubBorder').value = '#000000'; $('colSubBgCol').value = '#000000'; $('colSubShadow').value = '#000000';
  Object.entries({ rngSubRadius: 6, rngSubPad: 8, rngSubLine: 1.35, rngSubSpace: 0, rngSubTextOp: 100, rngSubShBlur: 4 }).forEach(([k, v]) => { $(k).value = v; });
  subSyncHex();
  updateSubtitleStyles();
};

// Where the bottom subtitle sits: user height + automatically above the control bar while it is visible.
function syncSubLift() {
  const pos = parseFloat($('rngSubPos').value) || 0;
  const wrap = $('playerWrapper');
  const h = wrap ? wrap.clientHeight : 0;
  const bar = $('bottomOverlay');
  const barUp = bar && !bar.classList.contains('hidden') && !wrap.classList.contains('is-locked') ? Math.max(0, bar.offsetHeight - 22) : 0;
  const px = Math.round(34 + (h * pos) / 100 + barUp);
  subDisplayBox.style.top = 'auto';
  subDisplayBox.style.bottom = `${px}px`;
}
// Cue text -> safe HTML. Only <i>, <b>, <u> survive; everything else is stripped/escaped.
function formatCueText(raw) {
  const noTags = raw.replace(/<(?!\/?[ibu]>)[^>]*>/gi, '');
  return noTags.split(/(<\/?[ibu]>)/i).map((part, i) => (
    i % 2
      ? part.toLowerCase()
      : part
        .replace(/&(?!(?:amp|lt|gt|nbsp|lrm|rlm|quot|#\d+|#x[0-9a-f]+);)/gi, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
  )).join('');
}

const subPosLayer = document.createElement('div');
subPosLayer.className = 'sub-pos-layer';
subDisplayBox.parentNode.insertBefore(subPosLayer, subDisplayBox.nextSibling);

// Top lines (second speaker, songs) get their own box so they can show together with the bottom line.
const subTopBox = subDisplayBox.cloneNode(false);
subTopBox.id = 'subTopBox';
subDisplayBox.parentNode.insertBefore(subTopBox, subDisplayBox);
function syncTopBoxStyle() {
  ['fontSize', 'fontFamily', 'transform', 'fontWeight', 'color', 'backgroundColor', 'padding', 'borderRadius', 'textShadow', 'webkitTextStroke', 'paintOrder', 'lineHeight', 'letterSpacing'].forEach((k) => { subTopBox.style[k] = subDisplayBox.style[k]; });
  ['--sub-bg', '--sub-px', '--sub-py', '--sub-r'].forEach((k) => subTopBox.style.setProperty(k, subDisplayBox.style.getPropertyValue(k)));
}
syncTopBoxStyle();

function hideSubtitle() {
  activeSubSignature = '';
  subDisplayBox.style.display = 'none';
  subDisplayBox.innerHTML = '';
  subTopBox.style.display = 'none';
  subTopBox.innerHTML = '';
  subPosLayer.textContent = '';
  assAnims.length = 0;
}

let activeSubSignature = '';
let lastSubCheck = 0;
const POS_RE = /^<pos:(-?[\d.]+),(-?[\d.]+),(\d),([\d.]*),([0-9a-f]*),([0-9a-f]*)>/i;

// Where the picture really is inside the player (it is letter-boxed), so ASS coordinates land on the picture.
function pictureRect() {
  const host = subPosLayer.parentNode;
  const W = host.clientWidth, H = host.clientHeight;
  const vw = video.videoWidth || 16, vh = video.videoHeight || 9;
  const sc = Math.min(W / vw, H / vh);
  const w = vw * sc, h = vh * sc;
  return { x: (W - w) / 2, y: (H - h) / 2, w, h };
}

/* ---- ASS engine renderer (v1.17): draws <ass:…> cues with positions, 9-grid anchors, fades, moves,
   \t transforms, karaoke and vector drawings (SVG), animated with the Web Animations API. ---- */
const ASS_RE = /^<ass:([A-Za-z0-9_-]+)>/;
const assAnims = [];                       // { a: Animation, cue }
function assDecode(raw) {
  const m = ASS_RE.exec(raw);
  if (!m) return null;
  try {
    const b = m[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = decodeURIComponent(escape(atob(b + '==='.slice((b.length + 3) % 4))));
    return { info: JSON.parse(json), plain: raw.slice(m[0].length) };
  } catch (_) { return null; }
}
function assTimeline(info, key, start) {   // numeric \t timeline for one property: [[ms,value],...]
  const pts = [[0, start]]; let v = start;
  (info.tf || []).filter((t) => t.p[key] != null).sort((a, b) => a.t1 - b.t1).forEach((t) => {
    pts.push([t.t1, v]); pts.push([t.t2, t.p[key]]); v = t.p[key];
  });
  return pts.length > 1 ? pts : null;
}
function assAt(pts, ms) {
  if (ms <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    if (ms <= pts[i][0]) { const [t0, v0] = pts[i - 1], [t1, v1] = pts[i]; return t1 === t0 ? v1 : v0 + (v1 - v0) * (ms - t0) / (t1 - t0); }
  }
  return pts[pts.length - 1][1];
}
function renderAss(info, cue, rect, layer) {
  const [rx, ry] = info.r, kx = rect.w / rx, ky = rect.h / ry, b = info.base;
  const dur = Math.max(1, (cue.endTime - cue.startTime) * 1000);
  const an = info.an, colA = an % 3 === 1 ? 0 : an % 3 === 2 ? 1 : 2, rowA = an >= 7 ? 0 : an >= 4 ? 1 : 2;
  let ax, ay, maxW;
  if (info.pos) { ax = info.pos[0]; ay = info.pos[1]; maxW = rect.w; }
  else if (info.mv) { ax = info.mv[0]; ay = info.mv[1]; maxW = rect.w; }
  else {
    const [ml, mr, mv] = info.mr;
    ax = colA === 0 ? ml : colA === 1 ? (rx + ml - mr) / 2 : rx - mr;
    ay = rowA === 0 ? mv : rowA === 1 ? ry / 2 : ry - mv;
    maxW = Math.max(40, (rx - ml - mr) * kx);
  }
  const outer = document.createElement('div');
  outer.className = 'sub-ass';
  outer.style.left = `${rect.x + ax * kx}px`; outer.style.top = `${rect.y + ay * ky}px`;
  const fade = document.createElement('div'); fade.className = 'sub-ass-l';
  const rot = document.createElement('div'); rot.className = 'sub-ass-l';
  const box = document.createElement('div'); box.className = 'sub-ass-box';
  outer.appendChild(fade); fade.appendChild(rot); rot.appendChild(box);
  const px = (v) => `${v * ky}px`;
  const anims = [];
  const anim = (el, frames) => { try { const a = el.animate(frames, { duration: dur, fill: 'both', easing: 'linear' }); a.pause(); anims.push(a); } catch (_) { /* old browser: static */ } };

  box.style.transform = `translate(${-colA * 50}%, ${-rowA * 50}%)`;
  box.style.textAlign = colA === 0 ? 'left' : colA === 1 ? 'center' : 'right';
  box.style.maxWidth = `${maxW}px`;
  box.style.fontFamily = b.fn ? `"${b.fn}", "Noto Sans", Arial, sans-serif` : 'Arial, "Noto Sans", sans-serif';
  box.style.fontSize = px(b.fs || 48);
  box.style.color = `#${b.c1}`;
  if (b.b) box.style.fontWeight = '700';
  if (b.i) box.style.fontStyle = 'italic';
  box.style.textDecoration = [b.u ? 'underline' : '', b.s ? 'line-through' : ''].join(' ').trim() || 'none';
  const outline = `#${b.c3}`;
  if (info.box) { box.style.background = outline; box.style.padding = px(b.bord || 2); }
  else if (b.bord > 0) { box.style.webkitTextStroke = `${2 * b.bord * ky}px ${outline}`; box.style.paintOrder = 'stroke fill'; }
  if (b.shad > 0) box.style.textShadow = `${px(b.shad)} ${px(b.shad)} 0 rgba(0,0,0,.55)`;
  if (b.blur > 0 || (info.tf || []).some((t) => t.p.blur != null)) box.style.filter = `blur(${b.blur * ky * 0.6}px)`;
  if (b.a < 1) rot.style.opacity = String(b.a);

  // transform group on the rotation layer (origin = the anchor point)
  const frz = assTimeline(info, 'frz', b.frz), sx = assTimeline(info, 'sx', b.sx), sy = assTimeline(info, 'sy', b.sy);
  const tfm = (ms) => `rotate(${-(frz ? assAt(frz, ms) : b.frz)}deg) scale(${(sx ? assAt(sx, ms) : b.sx) / 100}, ${(sy ? assAt(sy, ms) : b.sy) / 100})`;
  rot.style.transformOrigin = '0 0';
  rot.style.transform = tfm(0);
  if (frz || sx || sy) {
    const ms = [...new Set([0, dur, ...[frz, sx, sy].filter(Boolean).flatMap((p) => p.map((q) => q[0]))])].filter((x) => x >= 0 && x <= dur).sort((a, c) => a - c);
    anim(rot, ms.map((t) => ({ offset: t / dur, transform: tfm(t) })));
  }
  const fs = assTimeline(info, 'fs', b.fs || 48);
  if (fs) anim(box, fs.map(([t, v]) => ({ offset: Math.min(1, t / dur), fontSize: px(v) })));
  const al = assTimeline(info, 'a', b.a);
  if (al) anim(rot, al.map(([t, v]) => ({ offset: Math.min(1, t / dur), opacity: v })));
  const bl = assTimeline(info, 'blur', b.blur);
  if (bl) anim(box, bl.map(([t, v]) => ({ offset: Math.min(1, t / dur), filter: `blur(${v * ky * 0.6}px)` })));
  const bo = assTimeline(info, 'bord', b.bord);
  if (bo && !info.box) anim(box, bo.map(([t, v]) => ({ offset: Math.min(1, t / dur), webkitTextStrokeWidth: `${2 * v * ky}px` })));
  const tc = (info.tf || []).filter((t) => t.p.c1).sort((a, c) => a.t1 - c.t1);
  if (tc.length) {
    const fr = [{ offset: 0, color: `#${b.c1}` }]; let last = b.c1;
    tc.forEach((t) => { fr.push({ offset: Math.min(1, t.t1 / dur), color: `#${last}` }, { offset: Math.min(1, t.t2 / dur), color: `#${t.p.c1}` }); last = t.p.c1; });
    fr.push({ offset: 1, color: `#${last}` });
    anim(box, fr);
  }
  if (info.fd) anim(fade, info.fd.map(([t, v]) => ({ offset: Math.min(1, t / dur), opacity: v })));
  if (info.mv) {
    const [x1, y1, x2, y2, t1, t2] = info.mv, L = (x) => `${rect.x + x * kx}px`, T = (y) => `${rect.y + y * ky}px`;
    anim(outer, [{ offset: 0, left: L(x1), top: T(y1) }, { offset: Math.min(1, t1 / dur), left: L(x1), top: T(y1) },
      { offset: Math.min(1, Math.max(t1, t2) / dur), left: L(x2), top: T(y2) }, { offset: 1, left: L(x2), top: T(y2) }]);
  }

  if (info.dr) {
    const d = info.dr, ns = 'http://www.w3.org/2000/svg', pad = (d.bord || 0) + 1;
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `${d.x - pad} ${d.y - pad} ${d.w + 2 * pad} ${d.h + 2 * pad}`);
    svg.style.width = `${(d.w + 2 * pad) * kx}px`; svg.style.height = `${(d.h + 2 * pad) * ky}px`;
    svg.style.overflow = 'visible'; svg.style.display = 'block';
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d.d); p.setAttribute('fill', `#${d.c}`);
    if (d.bord > 0 && !info.box) { p.setAttribute('stroke', `#${d.o}`); p.setAttribute('stroke-width', String(d.bord * 2)); p.setAttribute('paint-order', 'stroke'); p.setAttribute('stroke-linejoin', 'round'); }
    svg.appendChild(p);
    box.style.webkitTextStroke = '0'; box.style.width = 'max-content';
    box.appendChild(svg);
  } else {
    (info.runs || []).forEach((r) => {
      const mk = (txt, extra) => {
        const sp = document.createElement('span'); sp.textContent = txt;
        if (r.c1) sp.style.color = `#${r.c1}`;
        if (r.fs) sp.style.fontSize = px(r.fs);
        if (r.fn) sp.style.fontFamily = `"${r.fn}", "Noto Sans", Arial, sans-serif`;
        if (r.b != null) sp.style.fontWeight = r.b ? '700' : '400';
        if (r.i != null) sp.style.fontStyle = r.i ? 'italic' : 'normal';
        if (r.u != null || r.s != null) sp.style.textDecoration = [(r.u != null ? r.u : b.u) ? 'underline' : '', (r.s != null ? r.s : b.s) ? 'line-through' : ''].join(' ').trim() || 'none';
        if (r.bord != null) sp.style.webkitTextStrokeWidth = `${2 * r.bord * ky}px`;
        if (extra) extra(sp);
        box.appendChild(sp); return sp;
      };
      if (r.k) {
        const [st, kd, ty] = r.k, after = `#${r.c1 || b.c1}`, before = `#${b.c2 || b.c1}`;
        const chars = ty === 'f' && r.t.length > 1 ? [...r.t] : [r.t];
        chars.forEach((ch, i) => mk(ch, (sp) => {
          const t0 = st + kd * i / chars.length, t1 = t0 + Math.max(1, kd / chars.length);
          sp.style.color = before;
          anim(sp, [{ offset: 0, color: before }, { offset: Math.min(1, t0 / dur), color: before }, { offset: Math.min(1, t1 / dur), color: after }, { offset: 1, color: after }]);
        }));
      } else mk(r.t);
    });
  }
  layer.appendChild(outer);
  anims.forEach((a) => assAnims.push({ a, cue }));
  return outer;
}
// keep every animation locked to the video clock (seek, pause, play)
// An SRT that spells a line out syllable by syllable (one tiny cue each, all on screen together) is one line, not a column.
function assMergeSyllables(list) {
  const groups = new Map(), out = [];
  list.forEach((it) => {
    const inf = it.info, r = inf.runs || [];
    const tiny = !inf.pos && !inf.mv && !inf.dr && r.length === 1 && r[0].t.length <= 6 && !/\n/.test(r[0].t);
    if (!tiny) { out.push(it); return; }
    const b = inf.base, key = [inf.an, b.c1, b.c3, b.fn, b.fs, b.b, r[0].c1, r[0].fs].join('|');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(it);
  });
  groups.forEach((g) => {
    if (g.length < 3) { out.push(...g); return; }
    g.sort((a, b) => a.cue.startTime - b.cue.startTime || a.i - b.i);
    const first = g[0], merged = { ...first, info: { ...first.info, runs: g.map((x) => ({ ...x.info.runs[0], t: x.info.runs[0].t + '\u200a' })) } };
    merged.n = g.length; out.push(merged);
  });
  return out.sort((a, b) => a.i - b.i);
}
function assSyncAnims() {
  if (!assAnims.length) return;
  const t = absoluteTime() - subDelay;
  for (const it of assAnims) {
    const ms = Math.max(0, (t - it.cue.startTime) * 1000);
    try {
      if (Math.abs((it.a.currentTime || 0) - ms) > 120 || video.paused) it.a.currentTime = ms;
      if (video.paused) { if (it.a.playState === 'running') it.a.pause(); } else if (it.a.playState !== 'running') it.a.play();
    } catch (_) { /* ignore */ }
  }
}

// Cues are matched against the position in the ORIGINAL file, so subtitles stay
// in sync after a seek in a transcoded stream (where video.currentTime restarts at 0).
function updateSubtitleDisplay() {
  const track = mainTrack && mainTrack.track;
  if (!subsOn || !track || !track.cues || track.cues.length === 0) {
    if (activeSubSignature !== '') hideSubtitle();
    return;
  }

  const t = absoluteTime() - subDelay;
  const cues = track.cues;
  let topText = '';
  let bottomText = '';
  const placed = [];
  const assList = [];

  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    if (cue.startTime > t || cue.endTime <= t) continue;
    const raw = cue.text || '';
    const am = ASS_RE.test(raw) ? assDecode(raw) : null;
    const pm = am ? null : POS_RE.exec(raw);
    if (am) {
      assList.push({ cue, i, info: am.info });
    } else if (pm) {
      placed.push({ x: +pm[1], y: +pm[2], an: +pm[3], fs: pm[4] ? +pm[4] : 0, c1: pm[5], c3: pm[6], html: formatCueText(raw.slice(pm[0].length)) });
    } else if (raw.includes('<position:top>')) {
      topText += formatCueText(raw.replace(/<position:top>/g, '')) + '<br>';
    } else {
      bottomText += formatCueText(raw) + '<br>';
    }
  }

  if (assList.length > 2) { const m = assMergeSyllables(assList); assList.length = 0; assList.push(...m); }
  const rect = (placed.length || assList.length) ? pictureRect() : null;
  const signature = `${topText ? 'T' : 'B'}|${topText || bottomText}|${placed.map((p) => `${p.x},${p.y},${p.an},${p.fs},${p.c1},${p.html}`).join(';')}|${assList.map((a) => a.i + ':' + a.cue.startTime + ':' + (a.n || 1)).join(',')}|${rect ? Math.round(rect.w) + 'x' + Math.round(rect.h) : ''}`;
  syncSubLift();
  if (signature === activeSubSignature) { assSyncAnims(); return; }

  if (!topText && !bottomText && !placed.length && !assList.length) {
    hideSubtitle();
    return;
  }

  activeSubSignature = signature;
  subTopBox.style.bottom = 'auto'; subTopBox.style.top = '8%';
  const hug = (t) => (t ? `<span class="sub-hug">${t.replace(/(<br>)+$/, '')}</span>` : '');
  subTopBox.innerHTML = hug(topText);
  subTopBox.style.display = topText ? 'inline-block' : 'none';
  syncSubLift();
  subDisplayBox.innerHTML = hug(bottomText);
  subDisplayBox.style.display = bottomText ? 'inline-block' : 'none';

  subPosLayer.textContent = '';
  assAnims.length = 0;
  assList.forEach((a) => renderAss(a.info, a.cue, rect, subPosLayer));
  // lines without their own position that land on the same spot are stacked (bottom ones go up, top ones down)
  const flow = [...subPosLayer.querySelectorAll('.sub-ass')].filter((_, k) => !assList[k].info.pos && !assList[k].info.mv);
  for (let i = 1; i < flow.length; i++) {
    for (let pass = 0; pass < 8; pass++) {
      const r = flow[i].firstChild.firstChild.firstChild.getBoundingClientRect(); let moved = false;
      for (let j = 0; j < i; j++) {
        const o = flow[j].firstChild.firstChild.firstChild.getBoundingClientRect();
        if (r.left < o.right && r.right > o.left && r.top < o.bottom - 1 && r.bottom > o.top + 1) {
          const info = assList.filter((x) => !x.info.pos && !x.info.mv)[i].info;
          const dy = info.an < 7 ? -(r.bottom - o.top + 2) : (o.bottom - r.top + 2);
          flow[i].style.top = `${parseFloat(flow[i].style.top) + dy}px`; moved = true; break;
        }
      }
      if (!moved) break;
    }
  }
  assSyncAnims();
  placed.forEach((p) => {
    const el = document.createElement('span');
    el.className = 'sub-pos';
    el.innerHTML = p.html;
    const col = p.an % 3 === 1 ? 0 : p.an % 3 === 2 ? -50 : -100;      // left / centre / right anchor
    const row = p.an >= 7 ? 0 : p.an >= 4 ? -50 : -100;               // top / middle / bottom anchor
    el.style.left = `${rect.x + p.x / 100 * rect.w}px`;
    el.style.top = `${rect.y + p.y / 100 * rect.h}px`;
    el.style.transform = `translate(${col}%, ${row}%)`;
    el.style.fontSize = `${Math.max(10, (p.fs || 5) / 100 * rect.h)}px`;
    if (p.c1) el.style.color = `#${p.c1}`;
    const o = p.c3 ? `#${p.c3}` : '#000';
    el.style.textShadow = `-1px -1px 0 ${o}, 1px -1px 0 ${o}, -1px 1px 0 ${o}, 1px 1px 0 ${o}, 0 0 6px ${o}`;
    subPosLayer.appendChild(el);
  });
  // two lines wanting the same spot: stack them (bottom/middle anchors grow upward, top anchors downward) instead of overprinting
  const els = [...subPosLayer.querySelectorAll('.sub-pos')];
  for (let i = 1; i < els.length; i++) {
    for (let pass = 0; pass < 8; pass++) {
      const r = els[i].getBoundingClientRect(); let moved = false;
      for (let j = 0; j < i; j++) {
        const o = els[j].getBoundingClientRect();
        if (r.left < o.right && r.right > o.left && r.top < o.bottom - 1 && r.bottom > o.top + 1) {
          const up = placed[i].an < 7;
          const dy = up ? -(r.bottom - o.top + 2) : (o.bottom - r.top + 2);
          els[i].style.top = `${parseFloat(els[i].style.top) + dy}px`; moved = true; break;
        }
      }
      if (!moved) break;
    }
  }
}

function setupSubtitleCues() {
  if (!mainTrack || !mainTrack.track) return;
  mainTrack.track.mode = 'hidden';
  activeSubSignature = '\u0000';
  updateSubtitleDisplay();
}

mainTrack.addEventListener('load', () => { activeSubSignature = '\u0000'; updateSubtitleDisplay(); });
mainTrack.addEventListener('error', () => {
  if (subsOn) showToast('Subtitle could not be loaded');
});

function resetSubtitleState() {
  subsOn = false;
  mainTrack.removeAttribute('src');
  hideSubtitle();
}

function selectSubtitleUrl(url) {
  subsOn = true;
  if (window.astraSetSubs) {   // app: cues come from the native layer
    window.astraSetSubs(url).then(() => { activeSubSignature = '\u0000'; setupSubtitleCues(); }).catch((e) => showToast('Subtitle could not be loaded' + (e && e.message ? ': ' + e.message : ''), 4000, 'err'));
    return;
  }
  mainTrack.src = url;
  setupSubtitleCues();
}

function selectOptRow(container, row) {
  container.querySelectorAll('.opt-row').forEach((r) => r.classList.remove('selected'));
  row.classList.add('selected');
}

function buildSubtitleList(tracks, relPath) {
  subTrackList.innerHTML = '';

  const offRow = document.createElement('div');
  offRow.className = 'opt-row selected';
  offRow.textContent = 'Off';
  offRow.onclick = () => {
    selectOptRow(subTrackList, offRow);
    resetSubtitleState();
    preferredSubLang = '';
    vpSet(relPath, { sub: 'off' });
    saveCurrentSettings();
  };
  subTrackList.appendChild(offRow);

  const vp = vpGet(relPath);
  const forcedTrack = vp.sub && vp.sub.startsWith('t:') ? vp.sub.slice(2) : null;
  let autoChoose = null;
  tracks.forEach((s) => {
    const row = document.createElement('div');
    row.className = 'opt-row';
    row.textContent = `${s.title} (${String(s.codec || '').toUpperCase()})`;

    const choose = (silent) => {
      selectOptRow(subTrackList, row);
      preferredSubLang = s.lang && s.lang !== 'und' ? s.lang : '';
      if (!silent) vpSet(relPath, { sub: `t:${s.streamIndex}` });
      saveCurrentSettings();
      if (!silent) showToast('Loading subtitle…', 1500);
      selectSubtitleUrl(`/api/subs/stream?file=${encodeURIComponent(relPath)}&trackIndex=${s.streamIndex}`);
    };
    row.onclick = () => choose(false);
    subTrackList.appendChild(row);

    // Keep the subtitle language chosen on the previous episode.
    if (forcedTrack !== null) { if (String(s.streamIndex) === forcedTrack) autoChoose = choose; }
    else if (vp.sub !== 'off' && !(vp.sub || '').startsWith('ai') && !autoChoose && preferredSubLang && s.lang === preferredSubLang) autoChoose = choose;
  });

  if (autoChoose) autoChoose(true);
  aiOnEpisodeLoaded();
}

function addExternalSubtitle(name, fullPath) {
  const url = `/api/subs/file?path=${encodeURIComponent(fullPath)}`;
  let row = Array.from(subTrackList.querySelectorAll('.opt-row')).find((r) => r.dataset.extPath === fullPath);
  if (!row) {
    row = document.createElement('div');
    row.className = 'opt-row';
    row.textContent = `External: ${name}`;
    row.dataset.extPath = fullPath;
    const target = row;
    row.onclick = () => {
      selectOptRow(subTrackList, target);
      selectSubtitleUrl(url);
      vpSet(activeVideoPath, { sub: `f:${fullPath}` });
    };
    subTrackList.appendChild(row);
  }
  selectOptRow(subTrackList, row);
  selectSubtitleUrl(url);
  vpSet(activeVideoPath, { sub: `f:${fullPath}` });
}

/* ------------------------------------------------------------------ */
/* WebGL renderer (sharpening) with plain <video> fallback             */
/* ------------------------------------------------------------------ */
let gl = null;
