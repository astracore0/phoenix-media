const cpuDataPoints = new Array(32).fill(0);
const timeDataPoints = new Array(32).fill('--:--:--');
let telemetryBusy = false;
let selectedPointIdx = -1;
let selectedClearTimer = null;
let pulseRingPhase = 0;

function formatClockNow() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function drawTelemetrySeries(ctx, pts, W, H, padL, padR, padT, padB, maxVal, color, topRgba) {
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const coords = pts.map((val, idx) => ({
    x: padL + (idx / (pts.length - 1)) * plotW,
    y: padT + plotH - (Math.min(maxVal, Math.max(0, val)) / (maxVal || 1)) * plotH
  }));

  // Translucent vertical gradient fill
  const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
  grad.addColorStop(0, topRgba);
  grad.addColorStop(1, 'rgba(5, 8, 17, 0.0)');

  ctx.beginPath();
  ctx.moveTo(coords[0].x, padT + plotH);
  ctx.lineTo(coords[0].x, coords[0].y);
  for (let i = 0; i < coords.length - 1; i++) {
    const xc = (coords[i].x + coords[i + 1].x) / 2;
    const yc = (coords[i].y + coords[i + 1].y) / 2;
    ctx.quadraticCurveTo(coords[i].x, coords[i].y, xc, yc);
  }
  const last = coords[coords.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.lineTo(last.x, padT + plotH);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp glowing stroke
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(coords[0].x, coords[0].y);
  for (let i = 0; i < coords.length - 1; i++) {
    const xc = (coords[i].x + coords[i + 1].x) / 2;
    const yc = (coords[i].y + coords[i + 1].y) / 2;
    ctx.quadraticCurveTo(coords[i].x, coords[i].y, xc, yc);
  }
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
  ctx.restore();

  // Animated sonar ring + glowing dot on latest point
  const ringR = 4 + (pulseRingPhase % 10) * 0.7;
  const ringAlpha = Math.max(0, 0.65 - (pulseRingPhase % 10) * 0.065);
  ctx.beginPath();
  ctx.arc(last.x, last.y, ringR, 0, Math.PI * 2);
  ctx.strokeStyle = color;
  ctx.globalAlpha = ringAlpha;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.beginPath();
  ctx.arc(last.x, last.y, 4, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.stroke();

  return coords;
}

function renderTelemetryCanvas() {
  if (!ramGraphCanvas) return;
  const ctx = ramGraphCanvas.getContext('2d');
  const W = ramGraphCanvas.width;
  const H = ramGraphCanvas.height;
  const padL = 38, padR = 14, padT = 22, padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  // Deep obsidian canvas background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#070b14');
  bg.addColorStop(1, '#04060c');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Dot-matrix background pattern (Linear / Vercel style)
  ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
  for (let gx = padL; gx <= W - padR; gx += 20) {
    for (let gy = padT; gy <= padT + plotH; gy += 20) {
      ctx.fillRect(gx, gy, 1.2, 1.2);
    }
  }

  // Horizontal reference lines + Y-axis labels
  ctx.font = '600 10px ui-monospace, Menlo, monospace';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.22)';
  ctx.lineWidth = 1;
  [0, 0.5, 1].forEach((t) => {
    const y = Math.round(padT + plotH * (1 - t));
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(W - padR, y);
    ctx.stroke();
    ctx.fillText(`${Math.round(t * 100)}%`, 6, y + 3);
  });

  // Bottom time axis labels
  ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.fillText(timeDataPoints[0] || '', padL, H - 6);
  const midIdx = Math.floor(timeDataPoints.length / 2);
  ctx.fillText(timeDataPoints[midIdx] || '', padL + plotW * 0.45, H - 6);
  ctx.fillText(timeDataPoints[timeDataPoints.length - 1] || '', W - padR - 54, H - 6);

  // Top-right mini HUD readout inside graph
  const curRam = ramDataPoints[ramDataPoints.length - 1] || 0;
  const curCpu = cpuDataPoints[cpuDataPoints.length - 1] || 0;
  const peakRam = Math.max(...ramDataPoints, 1);
  ctx.font = '700 11px ui-monospace, Menlo, monospace';
  ctx.fillStyle = '#38bdf8';
  ctx.fillText(`RAM ${curRam.toFixed(1)}MB (Peak ${peakRam.toFixed(0)}MB)`, padL, 14);
  ctx.fillStyle = '#fbbf24';
  ctx.fillText(`CPU ${curCpu}%`, W - padR - 64, 14);

  const maxRam = Math.max(peakRam * 1.25, 100);
  const ramCoords = drawTelemetrySeries(ctx, ramDataPoints, W, H, padL, padR, padT, padB, maxRam, '#38bdf8', 'rgba(56, 189, 248, 0.28)');
  const cpuCoords = drawTelemetrySeries(ctx, cpuDataPoints, W, H, padL, padR, padT, padB, 100, '#fbbf24', 'rgba(251, 191, 36, 0.24)');

  // Interactive tap/click inspector card
  if (selectedPointIdx >= 0 && selectedPointIdx < ramCoords.length) {
    const rc = ramCoords[selectedPointIdx];
    const cc = cpuCoords[selectedPointIdx];
    const x = rc.x;

    ctx.save();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, padT);
    ctx.lineTo(x, padT + plotH);
    ctx.stroke();
    ctx.setLineDash([]);

    [
      { pt: rc, col: '#38bdf8' },
      { pt: cc, col: '#fbbf24' }
    ].forEach(({ pt, col }) => {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
    });

    const boxW = 152;
    const boxH = 56;
    const boxX = Math.min(W - padR - boxW, Math.max(padL, x - boxW / 2));
    const boxY = padT + 4;

    ctx.fillStyle = 'rgba(9, 13, 24, 0.95)';
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(boxX, boxY, boxW, boxH, 8);
    else ctx.rect(boxX, boxY, boxW, boxH);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 11px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`TIME  ${timeDataPoints[selectedPointIdx]}`, boxX + 10, boxY + 16);
    ctx.fillStyle = '#38bdf8';
    ctx.fillText(`RAM   ${ramDataPoints[selectedPointIdx].toFixed(1)} MB`, boxX + 10, boxY + 33);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`CPU   ${cpuDataPoints[selectedPointIdx]}%`, boxX + 10, boxY + 49);
    ctx.restore();
  }
}

if (ramGraphCanvas) {
  ramGraphCanvas.style.cursor = 'crosshair';
  ramGraphCanvas.addEventListener('pointerdown', (e) => {
    const rect = ramGraphCanvas.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / (rect.width || 1)) * ramGraphCanvas.width;
    const padL = 38, padR = 14;
    const plotW = ramGraphCanvas.width - padL - padR;
    const ratio = Math.min(1, Math.max(0, (clickX - padL) / (plotW || 1)));
    selectedPointIdx = Math.round(ratio * (ramDataPoints.length - 1));
    renderTelemetryCanvas();
    clearTimeout(selectedClearTimer);
    selectedClearTimer = setTimeout(() => {
      selectedPointIdx = -1;
      renderTelemetryCanvas();
    }, 5000);
  });
}

async function pulseHardwareGraph(force = false) {
  if (!force && (currentView !== 'settings' || document.hidden || telemetryBusy)) return;
  telemetryBusy = true;
  try {
    const res = await fetch('/api/system/status', { cache: 'no-store' });
    const data = await res.json();

    const badge = $('telemetryLatencyBadge');
    if (badge) badge.textContent = 'LIVE 1.5s';

    if (ramStatsText) {
      ramStatsText.textContent = `CPU: ${data.cpuPercent}%  •  App RAM: ${data.ramUsedMB} MB  •  Sys: ${data.usedSysMemMB}/${data.totalSysMemMB} MB`;
    }

    const ramVal = parseFloat(data.ramUsedMB) || 0;
    const cpuVal = parseFloat(data.cpuPercent) || 0;
    const nowStr = formatClockNow();

    // Seed initial baseline on first sample so graph starts cleanly without a 0-spike
    if (timeDataPoints[timeDataPoints.length - 1] === '--:--:--') {
      ramDataPoints.fill(ramVal);
      cpuDataPoints.fill(cpuVal);
      timeDataPoints.fill(nowStr);
    } else {
      ramDataPoints.push(ramVal);
      ramDataPoints.shift();
      cpuDataPoints.push(cpuVal);
      cpuDataPoints.shift();
      timeDataPoints.push(nowStr);
      timeDataPoints.shift();
    }

    pulseRingPhase++;
    if (selectedPointIdx > 0) selectedPointIdx--;
    renderTelemetryCanvas();
  } catch (e) {
    /* server unreachable */
  } finally {
    telemetryBusy = false;
  }
}

setInterval(() => { if (document.hidden || !ramGraphCanvas || ramGraphCanvas.offsetParent === null) return; pulseHardwareGraph(false); }, 1500);   // only while the graph is on screen
// Trigger immediately when navigating to Settings
document.querySelectorAll('[data-hash="settings"]').forEach((btn) => {
  btn.addEventListener('click', () => setTimeout(() => pulseHardwareGraph(true), 60));
});
if ((window.location.hash || '').includes('settings')) {
  setTimeout(() => pulseHardwareGraph(true), 120);
}

/* ------------------------------------------------------------------ */
/* Navigation                                                          */
/* ------------------------------------------------------------------ */
/* Deep links: #player/<series>/<season>/<episode>  e.g. #player/The+Eminence+in+Shadow/season-1/episode-3 */
const urlSlug = (x) => encodeURIComponent(String(x).trim().replace(/\s+/g, '+')).replace(/%2B/gi, '+');
const unSlug = (x) => { const t = String(x || '').replace(/\+/g, ' '); try { return decodeURIComponent(t); } catch (e) { return t; } };
const normSlug = (x) => unSlug(x).toLowerCase().replace(/[\s_\-.]+/g, ' ').trim();   // 'anime+name', 'anime_name', 'Anime-Name' all match
function seasonSlugOf(key) {
  const tokens = key === 'Anime Root' ? [] : key.split(' / ').slice(1);
  if (!tokens.length) return 'season-1';
  const m = /(?:season|\bs)[\s._-]*0*(\d{1,2})\b/i.exec(tokens.join(' '));
  return m ? `season-${Number(m[1])}` : urlSlug(tokens.join(' - ')).toLowerCase();
}
function deepLinkFor(relPath) {
  if (!relPath) return '';
  const key = currentPathTokens.join(' / ') || 'Anime Root';
  const eps = fullLibrary[key];
  if (!eps) return '';
  const idx = eps.findIndex((e) => (e.relPath || e.fullPath) === relPath);
  if (idx < 0) return '';
  const series = key === 'Anime Root' ? 'Anime Root' : (cleanSeriesQuery(key) || key.split(' / ')[0]);
  const n = parseMedia(eps[idx].name).ep;
  const unique = n != null && eps.filter((e) => parseMedia(e.name).ep === n).length === 1;
  return `#player/${urlSlug(series)}/${seasonSlugOf(key)}/episode-${unique ? n : idx + 1}`;
}
function resolveDeepLink(raw) {
  const parts = String(raw || '').replace(/^#/, '').split('/');
  if (parts[0] !== 'player' || parts.length < 4) return null;
  const wantSeries = normSlug(parts[1]), wantSeason = String(parts[2]).toLowerCase(), m = /^episode-(\d+)$/i.exec(parts[3]);
  if (!m) return null;
  const n = Number(m[1]);
  const key = Object.keys(fullLibrary).find((k) => normSlug(urlSlug(k === 'Anime Root' ? 'Anime Root' : (cleanSeriesQuery(k) || k.split(' / ')[0]))) === wantSeries && seasonSlugOf(k) === wantSeason);
  if (!key) return null;
  const eps = fullLibrary[key];
  const byNum = eps.filter((e) => parseMedia(e.name).ep === n);
  const ep = byNum.length === 1 ? byNum[0] : eps[n - 1];
  return ep ? { key, ep } : null;
}
function syncDeepLink(relPath) {
  const h = deepLinkFor(relPath);
  if (h && window.location.hash !== h) { try { history.replaceState(null, '', h); } catch (e) {} }
}
let pendingDeepLink = null;
async function openDeepLink(raw) {
  const r = resolveDeepLink(raw);
  if (!r) { showToast('That episode was not found in your library', 3500); navigateTo('home'); return; }
  const path = r.ep.relPath || r.ep.fullPath;
  if (currentView === 'player' && activeVideoPath === path) return;
  currentPathTokens = r.key === 'Anime Root' ? [] : r.key.split(' / ');
  currentVideoList = fullLibrary[r.key];
  const h = historyCache[path];
  navigateTo('player');
  renderInlinePlaylist();
  inspectMediaAndPlay(r.ep.name, path, h ? resumeStartTime(h) : 0);
}

let lastNonSettings = 'home';
let lastResumeFn = null;
function syncFloatResume() {
  const b = $('floatResume'); if (!b) return;
  b.hidden = !(prefs.floatResume !== false && typeof lastResumeFn === 'function' && currentView !== 'player' && currentView !== 'settings');
}
let viewHist = [];
function navigateTo(hash, noPush) {
  const raw = String(hash || '').replace(/^#/, '') || 'home';
  let target = raw.split('/')[0];
  if (!$(`view-${target}`)) target = 'home';
  if (target !== 'player') triggerAutoPause();

  const prevView = currentView;
  if (!noPush && prevView && prevView !== target) { viewHist.push(prevView); if (viewHist.length > 25) viewHist.shift(); }
  currentView = target;
  if (target === 'settings' && prevView !== 'settings' && window.astraSetSec) window.astraSetSec('home');
  document.body.classList.toggle('on-settings', target === 'settings');
  setTimeout(syncFloatResume, 0);
  if (target !== 'settings') lastNonSettings = target;
  document.querySelectorAll('#appTabbar button').forEach((b) => b.classList.toggle('active', b.dataset.hash === target));
  const keepDeep = target === 'player' && /^#player\//.test(window.location.hash);
  if (!keepDeep && window.location.hash !== `#${target}`) window.location.hash = target;
  document.querySelectorAll('.page-view').forEach((p) => p.classList.remove('active'));

  const view = $(`view-${target}`);
  if (view) {
    // slide direction: by position in the tab bar; pages outside the bar slide in from the right
    const order = Array.from(document.querySelectorAll('#appTabbar button')).map((b) => b.dataset.hash);
    const a = order.indexOf(prevView), b = order.indexOf(target);
    const back = (a >= 0 && b >= 0) ? b < a : (a < 0 && b >= 0);
    view.dataset.dir = back ? 'l' : 'r';
    view.classList.remove('active'); void view.offsetWidth; // restart the animation
    view.classList.add('active');
  }
  window.scrollTo(0, 0); // each page opens at its top (the player must never land off-screen)

  if (target === 'home') { renderDashboard(homeQuickSearch ? homeQuickSearch.value.trim() : ''); renderHistory(); }
  if (target === 'player') { renderInlinePlaylist(); if (activeVideoPath) syncDeepLink(activeVideoPath); liteEnterPlayer(); }
  else liteLeavePlayer();
  if (target === 'library') exploreFolder(libraryRoot || currentBrowsingDir || '');
  if (target === 'tasks') refreshTasks();
}
window.addEventListener('hashchange', () => {
  const raw = (window.location.hash || '').replace(/^#/, '') || 'home';
  if (raw.startsWith('player/')) { openDeepLink(raw); return; }
  const t = raw.split('/')[0];
  if (t !== currentView) navigateTo(t); // skip the echo of our own hash update
});
$('headerSettingsBtn').onclick = () => navigateTo(currentView === 'settings' ? (lastNonSettings || 'home') : 'settings');   // the gear turns into a close button
$('headerLogoBtn').onclick = () => navigateTo('home');
document.querySelectorAll('#appTabbar button').forEach((b) => { b.onclick = () => navigateTo(b.dataset.hash); });

/* Phone back button (called by the app): close the top-most thing first, then step back. Returns true when it did something. */
window.astraBack = function () {
  const dlg = document.querySelector('.dlg-scrim.on');
  if (dlg) { const c = dlg.querySelector('.dlg-cancel'); if (c) c.click(); return true; }
  if (window.__closePop && window.__closePop()) return true;
  const mb = document.querySelector('.modal-backdrop.open');
  if (mb) { mb.classList.remove('open'); return true; }
  if (closeSeriesPage()) return true;
  const panels = [settingsModal, playerEpisodesDrawer, $('chaptersPanel')];
  for (const p of panels) if (p && p.classList.contains('open')) { p.classList.remove('open'); return true; }
  if (typeof isScreenLocked !== 'undefined' && isScreenLocked) return true;
  if (document.fullscreenElement || (typeof fakeFs !== 'undefined' && fakeFs)) { toggleFullscreen(); return true; }
  if (currentView === 'settings') {
    const sv = $('view-settings');
    if (sv.dataset.sec !== 'home') { window.astraSetSec('home'); return true; }
    navigateTo(lastNonSettings || 'home', true); return true;
  }
  if (currentView === 'library' && currentParentDir && currentBrowsingDir && currentBrowsingDir !== libraryRoot) { exploreFolder(currentParentDir); return true; }
  if (currentView !== 'home') {
    const prev = viewHist.pop();
    navigateTo(prev && prev !== currentView ? prev : 'home', true); return true;
  }
  return false;   // already on the home page: the app goes to the background instead of closing
};

document.querySelectorAll('.modal-tabs .tab-btn').forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll('.modal-tabs .tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-body').forEach((b) => b.classList.remove('show'));
    btn.classList.add('active');
    $(btn.dataset.target).classList.add('show');
  };
});

if (homeQuickSearch) {
  let searchTimer = null;
  homeQuickSearch.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(searchTimer);
      renderDashboard(homeQuickSearch.value.trim());
    }
  });
  homeQuickSearch.addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    const q = e.target.value.trim();
    searchTimer = setTimeout(() => renderDashboard(q), 150);
  });
}

/* ------------------------------------------------------------------ */
/* Library, dashboard, history                                         */
/* ------------------------------------------------------------------ */
// Opening the site always starts on Home. Only a deep link (#player/series/season/episode) starts an episode.
function restoreSessionState() {
  if (sessionRestoreDone) return;
  sessionRestoreDone = true;
  if (pendingDeepLink) { const d = pendingDeepLink; pendingDeepLink = null; openDeepLink(d); return; }
  // Show the last watched video in the player (paused, at its saved position)
  try {
    const keys = Object.keys(historyCache || {}).sort((a, b) => (historyCache[b].updated || 0) - (historyCache[a].updated || 0));
    const k = keys[0];
    if (k && !activeVideoPath && findFolderForPath(k, historyCache[k].name) !== null) {
      forcePauseOnce = true;
      loadQueueFor(k, historyCache[k].name);
      inspectMediaAndPlay(historyCache[k].name, k, resumeStartTime(historyCache[k]));
    }
  } catch (e) {}
}

async function loadLibrary(refresh = false) {
  try {
    const res = await fetch(`/api/library${refresh ? '?refresh=1' : ''}`);
    const data = await res.json();
    fullLibrary = data.library || {};
    libraryRoot = data.root || '';
    await loadCustomThumbs();
    renderDashboard();
    await renderHistory();
  } catch (e) {
    /* offline: keep whatever is on screen */
  }
  restoreSessionState();
}

// Where to start when a series card is tapped: continue the most recently watched episode.
function pickSeriesStart(eps) {
  let best = null;
  eps.forEach((ep, i) => {
    const h = historyCache[ep.relPath] || historyCache[ep.fullPath];
    if (h && (!best || (h.updated || 0) > (best.h.updated || 0))) best = { i, h };
  });
  if (!best) return { ep: eps[0], time: 0 };
  if (best.h.percent >= 97) {
    const next = eps[best.i + 1];
    return { ep: next || eps[best.i], time: 0 };
  }
  return { ep: eps[best.i], time: best.h.time || 0 };
}

// Search: ignores case, accents and punctuation; every word must match, in any order (folder name plus episode name)
function normSearch(x) {
  return String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\u0080-\uffff]+/g, ' ').trim();
}

function renderDashboard(query = '') {
  seriesCardsGrid.innerHTML = '';
  const folders = Object.keys(fullLibrary);
  $('statSeriesCount').textContent = folders.length;

  let totalEps = 0;
  folders.forEach((k) => { totalEps += fullLibrary[k].length; });
  $('statEpCount').textContent = totalEps;

  const qTokens = normSearch(query).split(' ').filter(Boolean);
  const q = qTokens.join(' ');
  let shown = 0;

  /* same-name anime in different folders (Show S1, Show S2 ...) become ONE card; seasons show inside the overview */
  const SEAS_RE = /(?:season|\bs)[\s._-]*0*(\d{1,2})\b/i;
  const groupMap = new Map(), groups = [];
  folders.forEach((folder) => {
    const nm = cleanSeriesQuery(folder) || cleanMediaTitle(folder);
    const yt = /^youtube$|^downloads$|^videos$|^telegram$/i.test(nm);
    const key = yt ? 'yt:' + folder : normSearch(nm);
    let g = groupMap.get(key);
    if (!g) { g = { folder, folders: [], eps: [] }; groupMap.set(key, g); groups.push(g); }
    const sm = SEAS_RE.exec(folder.split(' / ').slice(-2).join(' '));
    fullLibrary[folder].forEach((e) => { e._fold = folder; if (sm) e._season = Number(sm[1]); });
    g.folders.push(folder); g.eps = g.eps.concat(fullLibrary[folder]);
  });
  groups.forEach((g) => { if (g.folders.length > 1) g.folders.forEach((f, i) => { if (!SEAS_RE.test(f.split(' / ').slice(-2).join(' '))) fullLibrary[f].forEach((e) => { e._season = i + 1; }); }); });
  $('statSeriesCount').textContent = groups.length;
  groups.forEach((g) => {
    const folder = g.folder, eps = g.eps;
    const fN = normSearch(g.folders.join(' '));
    const matchFolder = qTokens.every((t) => fN.includes(t));
    const matchEp = !matchFolder && eps.some((e) => { const h = fN + ' ' + normSearch(e.name); return qTokens.every((t) => h.includes(t)); });

    if (q && !matchFolder && !matchEp) return;
    shown++;

    const firstEp = eps[0];
    const sMatch = /(?:season|\bs)[\s._-]*0*(\d{1,2})\b/i.exec(folder.split(' / ').slice(-2).join(' '));
    const seriesTag = g.folders.length > 1 ? `${g.folders.length} seasons` : (sMatch ? `S${Number(sMatch[1])}` : 'Playlist');
    const z2 = (n) => String(n).padStart(2, '0');
    const PL_IC = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="13" y2="17"/></svg>';
    const seasonChip = g.folders.length > 1 ? `S01\u2013${z2(g.folders.length)}` : (sMatch ? `S${z2(sMatch[1])}` : PL_IC);
    const seriesDisplayName = cleanSeriesQuery(folder) || cleanMediaTitle(folder);
    const isYtFolder = /^youtube$|^downloads$|^videos$|^telegram$/i.test(seriesDisplayName);

    const watchedCount = eps.filter((e) => {
      const h = historyCache[e.relPath] || historyCache[e.fullPath];
      return h && (Number(h.percent) || 0) >= 85;
    }).length;

    const card = document.createElement('div');
    card.className = 'c1-series-card';
    card.innerHTML = `
      <div class="c1-series-thumb">
        ${isYtFolder ? `<span class="youtube-folder-badge"><svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg> YouTube</span>` : ''}
        <span class="c1-s-chip">${seasonChip}</span><span class="c1-w-pill${watchedCount >= eps.length ? ' all' : ''}"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>${watchedCount}/${eps.length}</span>${(() => { const nb = newBadgeText(eps.map((e) => Number(e.mtime) || 0), eps.length); return nb ? `<span class="c1-new-ic" title="${nb}"><svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.2 6.3L21 10l-5.4 3.9L17.5 21 12 17l-5.5 4 1.9-7.1L3 10l6.8-1.7z"/></svg></span>` : ''; })()}
      </div>
      <div class="c1-series-body">
        <div class="c1-series-title">${escapeHtml(seriesDisplayName)}</div>

      </div>
    `;
    card.onclick = () => openSeriesPage(folder, eps, seriesDisplayName, isYtFolder);
    bindHoldVideoInfo(card, firstEp, folder);
    seriesCardsGrid.appendChild(card);
    attachThumb(card.querySelector('.c1-series-thumb'), firstEp.relPath || firstEp.fullPath, 'series', folder);
  });

  if (shown === 0) {
    const hint = document.createElement('span');
    hint.className = 'empty-hint';
    hint.textContent = q
      ? `No results for "${query}"`
      : `No videos found${libraryRoot ? ` in ${libraryRoot}` : ''}. Pick a folder in Files and tap "Set Default Root".`;
    seriesCardsGrid.appendChild(hint);
  }
}
// Put the episode's folder into the Current Series Queue before it starts playing
function loadQueueFor(key, name) {
  const folder = findFolderForPath(key, name);
  if (folder === null || !fullLibrary[folder]) return;
  currentPathTokens = folder === 'Anime Root' ? [] : folder.split(' / ');
  currentVideoList = fullLibrary[folder];
  renderInlinePlaylist();
}
function resumeStartTime(item) {
  return item.percent >= 97 ? 0 : (item.time || 0);
}

async function renderHistory() {
  try {
    const res = await fetch('/api/history');
    historyCache = await res.json();
    historyGrid.innerHTML = '';

    const keys = Object.keys(historyCache).sort((a, b) => (historyCache[b].updated || 0) - (historyCache[a].updated || 0));
    const sizeEl = $('librarySizeCount');
    if (sizeEl) sizeEl.textContent = `(${keys.length} ${keys.length === 1 ? 'item' : 'items'})`;
    const heroBg = $('heroSpotlightBg');
    const heroEpSub = $('heroEpSubTitle');
    const heroBar = $('heroSpotlightBar');
    const heroNextBtn = $('heroNextEpBtn');
    const heroNextLbl = $('heroNextEpLabel');
    const heroPreview = $('heroMiniPreview');
    const heroPrevThumb = $('heroPreviewThumb');
    const heroPrevDur = $('heroPreviewDur');
    const heroPrevCap = $('heroPreviewCap');

    lastResumeFn = null; syncFloatResume();
    if (keys.length > 0) {
      const topKey = keys[0];
      const topItem = historyCache[topKey];
      const pct = Math.min(100, Number(topItem.percent) || 0);
      const hdr = formatCardHeader(topItem.name);
      const epInfo = findCustomEpInfo(topItem.name) || '';

      heroTitle.innerHTML = hdr.tag
        ? `${escapeHtml(hdr.title)} <span style="color:var(--accent);">• ${escapeHtml(hdr.tag)}</span>`
        : escapeHtml(hdr.title);
      if (heroEpSub) heroEpSub.textContent = epInfo;
      heroTitle.closest('.c1-hero') && heroTitle.closest('.c1-hero').classList.remove('is-empty');
      { const cb = $('openClearHistoryModalBtn'); if (cb) cb.style.display = ''; }
      heroProgressPill.textContent = `${formatTime(topItem.time)} / ${formatTime(topItem.dur)} (${pct}%)`;
      if (heroBar) heroBar.style.width = `${pct}%`;

      const folder = findFolderForPath(topKey, topItem.name);
      const rootBase = (libraryRoot || '').split('/').filter(Boolean).pop() || 'Storage';
      heroSynopsis.textContent = folder ? (folderLeaf(folder).replace(/\b(season|s)[\s._-]*0*\d+\b/gi, '').trim() || folderLeaf(folder)) + (/(season|\bs)[\s._-]*0*(\d{1,2})\b/i.test(folder) ? ' \u00b7 Season ' + Number(/(?:season|\bs)[\s._-]*0*(\d{1,2})\b/i.exec(folder)[1]) : '') : topKey;

      if (heroResumeLabel) heroResumeLabel.textContent = hdr.tag ? `Resume ${hdr.tag}` : 'Resume Playback';
      heroResumeBtn.onclick = () => {
        loadQueueFor(topKey, topItem.name);
        inspectMediaAndPlay(topItem.name, topKey, resumeStartTime(topItem));
        navigateTo('player');
      };
      lastResumeFn = heroResumeBtn.onclick; syncFloatResume();

      // Mini Preview Card on Right
      if (heroPreview && heroPrevThumb) {
        heroPreview.style.display = 'block';
        heroPrevThumb.style.backgroundImage = `url("/api/thumb?file=${encodeURIComponent(topKey)}&kind=video")`;
        if (heroPrevDur) heroPrevDur.textContent = formatTime(topItem.dur);
        if (heroPrevCap) heroPrevCap.textContent = epInfo || cleanMediaTitle(topItem.name);
      }

      // Hero Full-Bleed Cover Wallpaper
      if (heroBg) {
        if (prefs.networkMode === 'online' && folder) {
          fetchOnlineArtwork(folder).then((meta) => {
            if (meta && meta.found && meta.localUrl) {
              heroBg.style.backgroundImage = `url("${meta.localUrl}")`;
            } else {
              heroBg.style.backgroundImage = `url("/api/thumb?file=${encodeURIComponent(topKey)}&kind=video")`;
            }
          });
        } else {
          heroBg.style.backgroundImage = `url("/api/thumb?file=${encodeURIComponent(topKey)}&kind=video")`;
        }
      }

      // Next Episode button on Hero
      const list = folder != null ? fullLibrary[folder] : null;
      const at = list ? list.findIndex((v) => v.relPath === topKey || v.fullPath === topKey) : -1;
      if (at >= 0 && list[at + 1] && heroNextBtn) {
        const nextEp = list[at + 1];
        const nextHdr = formatCardHeader(nextEp.name);
        heroNextBtn.style.display = 'inline-flex';
        if (heroNextLbl) heroNextLbl.textContent = nextHdr.tag ? `Next Ep (${nextHdr.tag})` : 'Next Ep';
        heroNextBtn.onclick = () => {
          inspectMediaAndPlay(nextEp.name, nextEp.relPath || nextEp.fullPath, 0);
          navigateTo('player');
        };
      } else if (heroNextBtn) {
        heroNextBtn.style.display = 'none';
      }

      // Combined Up Next & Watch History Horizontal Rail (Current -> NEXT -> NEXT 2 -> NEXT 3 -> Earlier History)
      const mkCard = (name, k, subText, pctBar, onPlay, badge) => {
        const { title, tag } = formatCardHeader(name);
        const epDesc = findCustomEpInfo(name) || subText;
        const card = document.createElement('div');
        card.className = 'history-deck-card bordered-media-card' + (badge ? ' is-next' : '');
        card.innerHTML = `
          <div class="history-thumb">
            ${badge ? `<span class="hist-tag">${badge}</span>` : ''}
            ${pctBar > 0 ? `<div class="history-bar" style="width:${pctBar}%"></div>` : ''}
          </div>
          <div class="media-card-body">
            <div class="q-name"><span class="q-title">${escapeHtml(title)}</span>${tag ? `<span class="q-ep">• ${escapeHtml(tag)}</span>` : ''}</div>
            <div class="media-card-desc" style="color:#cbd5e1;font-weight:600;">${escapeHtml(epDesc)}</div>
            <div class="media-card-desc" style="margin-top:2px;">${escapeHtml(subText)}</div>
          </div>`;
        card.onclick = onPlay;
        bindHoldVideoInfo(card, { name, relPath: k, fullPath: k });
        historyGrid.appendChild(card);
        attachThumb(card.querySelector('.history-thumb'), k, 'video', name);
      };

      keys.forEach((k, idx) => {
        const item = historyCache[k];
        const itemPct = Math.min(100, Number(item.percent) || 0);
        mkCard(
          item.name,
          k,
          `${formatTime(item.time)} / ${formatTime(item.dur)} (${itemPct}%)`,
          itemPct,
          () => { inspectMediaAndPlay(item.name, k, resumeStartTime(item)); navigateTo('player'); },
          ''
        );
            });

      // Refresh watched counts on library cards
      renderDashboard(homeQuickSearch ? homeQuickSearch.value.trim() : '');
    } else {
      heroTitle.textContent = 'No active anime';
      heroTitle.closest('.c1-hero') && heroTitle.closest('.c1-hero').classList.add('is-empty');
      if (heroEpSub) heroEpSub.textContent = '';
      heroProgressPill.textContent = '0%';
      if (heroBar) heroBar.style.width = '0%';
      if (heroNextBtn) heroNextBtn.style.display = 'none';
      if (heroPreview) heroPreview.style.display = 'none';
      if (heroBg) heroBg.style.backgroundImage = '';
      heroSynopsis.textContent = 'Pick an episode below to start watching.';
      if (heroResumeLabel) heroResumeLabel.textContent = 'Start Watching';
      heroResumeBtn.onclick = () => {
        const first = Object.keys(fullLibrary)[0];
        if (!first) { navigateTo('library'); return; }
        currentPathTokens = first === 'Anime Root' ? [] : first.split(' / ');
        currentVideoList = fullLibrary[first];
        const ep = currentVideoList[0];
        inspectMediaAndPlay(ep.name, ep.relPath || ep.fullPath, 0);
        navigateTo('player');
      };
      historyGrid.innerHTML = '<span class="empty-hint">No watch history yet</span>';
      { const cb = $('openClearHistoryModalBtn'); if (cb) cb.style.display = 'none'; }
    }
  } catch (e) { console.error("renderHistory", e); }
}
async function clearHistory() {
  if (!(await astraConfirm('All saved watch progress will be removed.', { title: 'Clear watch history?', ok: 'Clear', danger: true }))) return;
  try {
    await fetch('/api/history/clear', { method: 'POST' });
  } catch (e) {
    showToast('Could not reach the server');
    return;
  }
  historyCache = {};
  lsRemove('astra_active_playback_state');
  renderDashboard();
  renderHistory();
  showToast('Watch history cleared', 2000);
}

const btnRescanLibrary = $('btnRescanLibrary');
if (btnRescanLibrary) {
  btnRescanLibrary.onclick = async () => {
    btnRescanLibrary.disabled = true;
    await loadLibrary(true);
    btnRescanLibrary.disabled = false;
    const eps = Object.values(fullLibrary).reduce((n, list) => n + list.length, 0);
    showToast(`Library rescanned — ${Object.keys(fullLibrary).length} series, ${eps} episodes`);
  };
}

$('resetHistoryFileBtn').onclick = clearHistory;
$('openClearHistoryModalBtn').onclick = clearHistory;

/* ------------------------------------------------------------------ */
/* Chapters                                                            */
/* ------------------------------------------------------------------ */
const chapterMarks = $('chapterMarks');
