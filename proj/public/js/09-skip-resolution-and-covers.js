const chapterLabel = $('chapterLabel');
const chaptersBtn = $('chaptersBtn');
const chaptersPanel = $('chaptersPanel');
const chaptersList = $('chaptersList');
const skipChapterBtn = $('skipChapterBtn');
const skipChapterText = $('skipChapterText');
const SKIPPABLE = /^(op|ed|opening|ending|intro|recap|preview|credits|next episode)|opening|ending|\bop\b|\bed\b|recap|preview/i;
let chapters = [];
let chapterIdx = -1;
let autoSkipped = new Set();

function chapterAt(t) {
  for (let i = chapters.length - 1; i >= 0; i--) if (t >= chapters[i].start - 0.05) return chapters[i];
  return null;
}
function chapterTime(s) { return formatTime(s); }

function renderChapterMarks() {
  if (!chapterMarks) return;
  chapterMarks.innerHTML = '';
  const dur = getDuration();
  if (!dur) return;
  chapters.forEach((c, i) => {
    if (i === 0 || c.start <= 0 || c.start >= dur) return;
    const m = document.createElement('i');
    m.style.left = `${(c.start / dur) * 100}%`;
    chapterMarks.appendChild(m);
  });
}

function renderChapterList() {
  chaptersList.innerHTML = '';
  chapters.forEach((c, i) => {
    const row = document.createElement('div');
    row.className = 'chapter-row';
    row.dataset.i = i;
    row.innerHTML = `<span class="chapter-time">${chapterTime(c.start)}</span><span class="chapter-name">${escapeHtml(c.title)}</span>`;
    row.onclick = () => { seekToTargetSecond(c.start); chaptersPanel.classList.remove('open'); resetHideTimer(); };
    chaptersList.appendChild(row);
  });
}

function setChapters(list) {
  chapters = (Array.isArray(list) ? list : []).filter((c) => Number.isFinite(c.start))
    .map((c, i) => ({ start: c.start, end: c.end, title: c.title || `Chapter ${i + 1}` }));
  chapterIdx = -2; // force refresh on next tick
  skipOpHidden = false; if (typeof syncSkipOp === 'function') syncSkipOp();
  autoSkipped = new Set();
  const has = chapters.length > 0;
  if (chaptersBtn) chaptersBtn.style.display = has ? '' : 'none';
  if (chapterLabel) { chapterLabel.textContent = ''; chapterLabel.style.display = 'none'; }
  if (typeof syncSkipOrNextEpButton === 'function') syncSkipOrNextEpButton(false, false);
  if (chaptersPanel) chaptersPanel.classList.remove('open');
  renderChapterMarks();
  renderChapterList();
}

let navMode = '';   // what the single skip button does when no opening/ending is playing: 'chapter' | 'episode' | ''
function syncSkipOrNextEpButton(hasNextChapter, skippable) {
  const activeIdx = currentVideoList.findIndex(isActiveItem);
  const hasNextEp = activeIdx >= 0 && activeIdx < currentVideoList.length - 1;
  navMode = hasNextChapter ? 'chapter' : hasNextEp ? 'episode' : '';
  if (skipChapterBtn) { skipChapterBtn.style.display = 'none'; skipChapterBtn.dataset.mode = navMode; }   // the old second button is gone: one button does it all
  if (typeof syncSkipOp === 'function') syncSkipOp();
}

function onChapterTick(t) {
  if (!chapters.length) {
    syncSkipOrNextEpButton(false, false);
    return;
  }
  const cur = chapterAt(t);
  const idx = cur ? chapters.indexOf(cur) : -1;
  if (idx === chapterIdx) return;
  chapterIdx = idx;
  syncSkipOp();
  if (chapterLabel) { chapterLabel.textContent = cur ? cur.title : ''; chapterLabel.style.display = cur ? 'inline-flex' : 'none'; }
  chaptersList.querySelectorAll('.chapter-row').forEach((r) => r.classList.toggle('current', Number(r.dataset.i) === idx));
  const hasNext = idx >= 0 && idx < chapters.length - 1;
  const skippable = cur && SKIPPABLE.test(cur.title);
  syncSkipOrNextEpButton(hasNext, skippable);
  setTimeout(syncSkipOp, 60);
  if (prefs.autoSkip && skippable && hasNext && !autoSkipped.has(idx) && cur.end - t > 2) {
    autoSkipped.add(idx);
    showToast(`Skipped ${cur.title}`, 1500);
    seekToTargetSecond(cur.end + 0.05);
  }
}

function stepChapter(dir) {
  if (isScreenLocked || !chapters.length) return;
  const t = absoluteTime();
  const cur = chapterAt(t);
  let idx = cur ? chapters.indexOf(cur) : 0;
  if (dir < 0) idx = (t - chapters[idx].start > 3) ? idx : idx - 1;
  else idx += 1;
  if (idx < 0) idx = 0;
  if (idx >= chapters.length) return;
  seekToTargetSecond(chapters[idx].start);
  showToast(chapters[idx].title, 1200);
}
function toggleChaptersPanel() {
  if (!chapters.length || isScreenLocked) return;
  playerEpisodesDrawer.classList.remove('open');
  settingsModal.classList.remove('open');
  chaptersPanel.classList.toggle('open');
  const cur = chaptersList.querySelector('.chapter-row.current');
  if (cur) cur.scrollIntoView({ block: 'center' });
}
if (chaptersBtn) chaptersBtn.onclick = (e) => { e.stopPropagation(); toggleChaptersPanel(); };
$('chaptersClose').onclick = () => chaptersPanel.classList.remove('open');
async function goNextEpisode() {
  const oldPath = activeVideoPath;
  const oldTitle = playerCurrentTitle.textContent;
  const oldDur = getDuration() || 100;
  if (oldPath) await syncHistoryToServer(oldPath, oldTitle, oldDur, oldDur);
  playAdjacentEpisode(1);
}
if (skipChapterBtn) skipChapterBtn.onclick = async (e) => {
  e.stopPropagation();
  if (skipChapterBtn.dataset.mode === 'episode') { goNextEpisode(); return; }
  stepChapter(1);
};

/* Skip opening / ending: shows while such a chapter plays, also with the controls hidden.
   Hold it to hide it for this video (it comes back whenever the controls are visible). */
const skipOp = $('skipOpBtn'), skipOpText = $('skipOpText');
let skipOpHidden = false;
function skipOpLabel(title) {
  const t = String(title || '');
  if (/ending|\bed\b|credits/i.test(t)) return 'Skip Ending';
  if (/opening|\bop\b|intro/i.test(t)) return 'Skip Opening';
  if (/recap/i.test(t)) return 'Skip Recap';
  if (/preview/i.test(t)) return 'Skip Preview';
  return 'Skip';
}
function syncSkipOp() {
  if (!skipOp) return;
  const cur = chapterIdx >= 0 ? chapters[chapterIdx] : null;
  const usable = !isScreenLocked && !playerWrapper.classList.contains('no-video');
  const hudOn = !playerWrapper.classList.contains('hud-hidden');
  const skipOn = usable && !!cur && SKIPPABLE.test(cur.title);
  // one button: Skip Opening/Ending while that chapter plays (also with the controls hidden), otherwise Next chapter / Next episode (with the controls)
  let mode = '';
  if (skipOn && (!skipOpHidden || hudOn)) mode = 'skip';
  else if (!skipOn && usable && hudOn && navMode) mode = navMode;
  if (!mode) { skipOp.style.display = 'none'; return; }
  // controls visible: sit a little above the time; hidden: in the corner
  let bot = 22;
  if (hudOn) {
    const tl = $('timeLabel');
    const pr = playerWrapper.getBoundingClientRect(), r = tl && tl.getBoundingClientRect();
    if (r && r.height) bot = Math.max(22, Math.round(pr.bottom - r.top + 12));
  }
  skipOp.style.bottom = bot + 'px';
  const lab = mode === 'skip' ? skipOpLabel(cur.title) : mode === 'chapter' ? 'Next chapter' : 'Next episode';
  if (skipOpText.textContent !== lab) skipOpText.textContent = lab;
  skipOp.dataset.mode = mode;
  skipOp.classList.toggle('dim', mode === 'skip' && skipOpHidden);
  if (skipOp.style.display === 'none' || !skipOp.style.display) {
    skipOp.style.display = 'inline-flex';
    if (mode === 'skip') { try { if (!localStorage.getItem('astra_skiphint')) { localStorage.setItem('astra_skiphint', '1'); showToast({ title: 'Tip', sub: 'Hold the Skip button to hide it for this video' }, 3800, 'info'); } } catch (e) {} }
  }
}
function onSkipBtnTap() {
  const m = skipOp.dataset.mode;
  if (m === 'chapter') stepChapter(1);
  else if (m === 'episode') goNextEpisode();
  else doSkipOp();
}
function doSkipOp() {
  const cur = chapterIdx >= 0 ? chapters[chapterIdx] : null; if (!cur) return;
  const dur = getDuration() || 0;
  if (chapterIdx >= chapters.length - 1 || (dur && cur.end >= dur - 1.5)) {
    const ai = currentVideoList.findIndex(isActiveItem);
    if (ai >= 0 && ai < currentVideoList.length - 1) { goNextEpisode(); return; }
    seekToTargetSecond(Math.max(0, (dur || cur.end) - 0.5)); return;
  }
  showToast(skipOpLabel(cur.title).replace('Skip', 'Skipped'), 1200);
  seekToTargetSecond(cur.end + 0.05);
}
if (skipOp) {
  let holdT = 0, held = false;
  const stop = () => { clearTimeout(holdT); holdT = 0; skipOp.classList.remove('holding'); };
  skipOp.addEventListener('pointerdown', (e) => {
    e.stopPropagation(); held = false;
    if (skipOp.dataset.mode !== 'skip') return;
    skipOp.classList.add('holding');
    holdT = setTimeout(() => { held = true; stop(); skipOpHidden = true; syncSkipOp(); skipOp.style.display = 'none'; if (playerWrapper.classList.contains('hud-hidden')) { showToast({ title: 'Skip button hidden for this video', sub: 'It shows again when the controls are visible' }, 2600, 'info'); } else { skipOp.style.display = 'inline-flex'; skipOp.classList.add('dim'); showToast({ title: 'Hidden for this video', sub: 'It stays out of the way when the controls are hidden' }, 2600, 'info'); } try { if (navigator.vibrate) navigator.vibrate(25); } catch (er) {} }, 700);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => skipOp.addEventListener(n, (e) => { e.stopPropagation(); const was = holdT; stop(); if (n === 'pointerup' && !held && (was || skipOp.dataset.mode !== 'skip')) onSkipBtnTap(); }));
  ['click', 'touchstart', 'touchend'].forEach((n) => skipOp.addEventListener(n, (e) => e.stopPropagation(), { passive: true }));
  new MutationObserver(() => { syncSkipOp(); setTimeout(syncSkipOp, 380); }).observe(playerWrapper, { attributes: true, attributeFilter: ['class'] });
}
video.addEventListener('durationchange', renderChapterMarks);
video.addEventListener('loadedmetadata', renderChapterMarks);

/* ------------------------------------------------------------------ */
/* Transcode pre-buffer / rebuffer                                     */
/* ------------------------------------------------------------------ */
let rebufferTimer = null;
function bufferedAhead() {
  const t = video.currentTime;
  for (let i = 0; i < video.buffered.length; i++) {
    if (video.buffered.start(i) <= t + 0.3 && video.buffered.end(i) >= t) return video.buffered.end(i) - t;
  }
  return 0;
}
function endRebuffer(resume = true) {
  clearInterval(rebufferTimer); rebufferTimer = null;
  if (!internalPause) return;
  internalPause = false;
  playerBufferingIndicator.classList.remove('show');
  if (resume) video.play().catch(() => {});
}
function startRebuffer() {
  if (internalPause) return;
  internalPause = true;
  const token = playToken;
  const began = Date.now();
  let best = 0, lastGain = Date.now();
  video.pause();
  playerBufferingIndicator.classList.add('show');
  rebufferTimer = setInterval(() => {
    if (token !== playToken || !isTranscodingMode) { endRebuffer(false); return; }
    const dur = getDuration() || 0;
    const remaining = dur ? Math.max(0, dur - absoluteTime()) : 999;
    const target = Math.min(needBuf(), remaining - 1);
    const ahead = bufferedAhead();
    probeLoadingText.textContent = `Buffering ${Math.floor(ahead)}s / ${Math.floor(target)}s`;
    if (ahead > best + 0.3) { best = ahead; lastGain = Date.now(); }
    // stop waiting when the encoder is not producing anything new (slow phone), instead of staring at 0s
    if (ahead >= target || Date.now() - began > 30000 || (Date.now() - lastGain > 8000 && Date.now() - began > 8000)) endRebuffer(true);
  }, 400);
}
// A manual play/pause press during a rebuffer simply ends the wait.
const _togglePlayPause = togglePlayPause;
togglePlayPause = function () {
  if (internalPause) {                 // honour-pause-while-buffering: the user pressed pause while we were buffering
    endRebuffer(false);
    updatePlayButtonIcon(false);
    notifyStreamPause();
    resetHideTimer();
    return;
  }
  _togglePlayPause();
};

/* Auto resolution: watch the transcoder speed, step down when it cannot keep up */
let autoSlowHits = 0, autoLastStep = 0;
setInterval(async () => {
  if (prefs.quality !== 'auto' || qualityOverride || !isTranscodingMode || !isCurrentFile10Bit || video.paused || internalPause || document.hidden) { autoSlowHits = 0; return; }
  if (autoLevel >= AUTO_LEVELS.length - 1 || Date.now() - autoLastStep < 15000) return;
  try {
    const st = await (await fetch('/api/transcode/stats')).json();
    if (!st.active || !st.speed || st.age > 4000) return;
    const starving = bufferedAhead() < 4;
    autoSlowHits = (st.speed < 0.95 && starving) ? autoSlowHits + 1 : 0;
    if (autoSlowHits >= 2) {
      autoSlowHits = 0; autoLastStep = Date.now(); autoLevel++;
      const h = { balanced: 720, fast: 480, low: 360 }[AUTO_LEVELS[autoLevel]];
      showToast(`Decoder at ${st.speed.toFixed(2)}x \u2192 switching to ${h}p`, 3000);
      seekToTargetSecond(absoluteTime(), true, true);   // auto-step-restart
    }
  } catch (e) {}
}, 2500);


/* ===== v1.26.1 Online Original Covers, Task Reporting & Ambient Background ===== */
const onlineMetaCache = new Map();

/* The name of a series is the folder that holds the videos ("Anime / Darling in the Franxx S01" -> "Darling in the Franxx"),
   never the folder the scan started from. A pure season folder ("Season 2") uses its parent's name. */
function folderLeaf(raw) {
  const toks = String(raw || "").split("/").map((t) => t.trim()).filter(Boolean);
  if (!toks.length) return "";
  let i = toks.length - 1;
  while (i > 0 && /^(season|s)[\s._-]*0*\d+$|^specials?$/i.test(toks[i].replace(/[._]/g, " ").trim())) i--;
  return toks[i].replace(/^\.+/, "");
}
function cleanSeriesQuery(raw) {
  const part = folderLeaf(raw);
  const noSeason = part.replace(/\b(season|s)[\s._-]*0*\d+\b/gi, "").trim();
  return parseMedia(noSeason || part).title || noSeason || part;
}
const curSeriesName = () => cleanSeriesQuery(currentPathTokens.join(" / ")) || "";

async function fetchOnlineArtwork(rawTitle) {
  if (prefs.networkMode !== "online" || !rawTitle) return null;
  const title = cleanSeriesQuery(rawTitle);
  const q = prefs.thumbQuality || "360p";
  const key = `${title.toLowerCase()}|${q}`;
  if (onlineMetaCache.has(key)) return onlineMetaCache.get(key);
  try {
    const res = await fetch(`/api/meta/online?title=${encodeURIComponent(title)}&q=${encodeURIComponent(q)}`);
    const data = await res.json();
    onlineMetaCache.set(key, data && data.found ? data : null);
    return onlineMetaCache.get(key);
  } catch (e) {
    showToast("Online cover fetch failed (check internet)", 3000);
    return null;
  }
}

// The page background always keeps its original color (the blurred cover backdrop was removed).
function applyAmbientBackground() {
  const bg = $("astraAmbientBg"); if (bg) { bg.style.backgroundImage = ""; bg.classList.remove("active"); }
  const hero = $("heroBanner"); if (hero) hero.style.backgroundImage = "";
  const pw = $("playerWrapper"); if (pw) pw.style.boxShadow = "";
}

async function syncOnlineArtworkForActive() {
  if (prefs.networkMode !== "online" || !activeVideoPath) {
    applyAmbientBackground("");
    return;
  }
  const seriesName = curSeriesName() || activeVideoPath.split("/").pop() || "";
  const meta = await fetchOnlineArtwork(seriesName);
  if (meta && meta.found && meta.localUrl) {
    applyAmbientBackground(meta.localUrl);
  } else {
    applyAmbientBackground("");
  }
}

/* ------------------------------------------------------------------ */
/* Thumbnails (lazy, 2 at a time, cached in memory + server disk)      */
/* ------------------------------------------------------------------ */
const thumbCache = new Map();
const thumbQueue = [];
let thumbActive = 0;
const thumbObserver = ('IntersectionObserver' in window) ? new IntersectionObserver((entries) => {
  entries.forEach((en) => {
    if (!en.isIntersecting) return;
    thumbObserver.unobserve(en.target);
    const job = en.target._thumbJob;
    if (job) { thumbQueue.push(job); pumpThumbs(); }
  });
}, { rootMargin: '200px' }) : null;

function pumpThumbs() {
  while (thumbActive < 3 && thumbQueue.length) {
    const job = thumbQueue.pop();   // newest first: what is on screen now loads before what was scrolled past
    thumbActive++;
    loadThumb(job).finally(() => { thumbActive--; pumpThumbs(); });
  }
}
function setThumbFallback(el) {
  if (!el) return;
  el.style.backgroundImage = '';
  el.classList.remove('has-img');
  el.classList.add('thumb-fallback');
}
function setThumbImage(el, url) {
  if (!el || !url) return false;
  const probe = new Image();
  probe.onload = () => {
    if (!el.isConnected) return;
    el.style.backgroundImage = `url("${url}")`;
    el.classList.add('has-img');
    el.classList.remove('thumb-fallback');
  };
  probe.onerror = () => setThumbFallback(el);
  probe.src = url;
  return true;
}
async function loadThumb(job) {
  const { el, file, kind } = job;
  if (!el.isConnected) return;
  const key = `${kind}:${file}`;
  let url = thumbCache.get(key);
  if (!url) {
    try {
      const res = await fetch(`/api/thumb?file=${encodeURIComponent(file)}&kind=${kind}${prefs.networkMode === 'online' ? '&online=1' : ''}`);
      if (res.status === 200) {
        url = URL.createObjectURL(await res.blob());
        thumbCache.set(key, url);
      } else if (res.status === 204 && (job.tries = (job.tries || 0) + 1) <= 3) {
        setTimeout(() => { if (el.isConnected) { thumbQueue.push(job); pumpThumbs(); } }, 20000);
        return;
      } else {
        setThumbFallback(el);
      }
    } catch (e) { setThumbFallback(el); return; }
  }
  if (url && el.isConnected) setThumbImage(el, url);
  else if (el.isConnected && !job.tries) setThumbFallback(el);
}
let customThumbKeys = new Set(), customThumbStamp = Date.now();
function loadCustomThumbs() {
  return fetch('/api/thumbs/custom').then((r) => r.json()).then((d) => { customThumbKeys = new Set(d.keys || []); customThumbStamp = Date.now(); }).catch(() => {});
}
/* Themed text covers (offline / no artwork): tinted card + coloured title */
const COVER_HUES = [
  [/code[\s._-]*geass/i, 214],   // Code Geass -> theme blue
  [/eminence/i, 214],
  [/darling|franxx/i, 330],
  [/youtube|downloads|videos|telegram/i, 2]
];
function coverHue(text) {
  for (const [re, h] of COVER_HUES) if (re.test(text)) return h;
  let n = 0;
  for (let i = 0; i < text.length; i++) n = (n * 31 + text.charCodeAt(i)) % 360;
  return n;
}
function applyTextCover(el, text, hueSource) {
  const t = (text || '').trim() || '▶';
  el.classList.remove('has-img');
  el.style.backgroundImage = '';
  el.style.setProperty('--cv-h', coverHue(hueSource || t));
  el.dataset.cover = t;
  el.classList.add('text-cover');
}

function attachThumb(el, file, kind, label) {
  if (!el) return;
  el.dataset.initial = (cleanMediaTitle(label || '').trim()[0] || '▶').toUpperCase();
  if (!prefs.thumbs || !file) return;
  const isCoverEl = el.classList.contains('c1-series-thumb') || el.classList.contains('history-thumb');
  if (isCoverEl && !(kind === 'series' && label && customThumbKeys.has(label))) {
    const useOnline = prefs.networkMode === 'online' && kind === 'series' && label;
    const textFor = () => {
      if (kind === 'series') return cleanSeriesQuery(label) || cleanMediaTitle(label);
      const h = formatCardHeader(label || '');
      return h.tag || h.title;
    };
    const cover = () => applyTextCover(el, textFor(), kind === 'series' ? label : (formatCardHeader(label || '').title));
    if (!useOnline) { cover(); return; }
    cover();   // show the cover immediately, swap to real artwork if found
    fetchOnlineArtwork(label).then((meta) => {
      if (meta && meta.found && meta.localUrl && el.isConnected) {
        el.classList.remove('text-cover');
        el.style.backgroundImage = `url("${meta.localUrl}")`;
        el.classList.add('has-img');
      }
    });
    return;
  }
  if (kind === "series" && label && customThumbKeys.has(label)) {
    // custom thumbnail from config.json always wins
    const u = "/api/thumb/custom?key=" + encodeURIComponent(label) + "&v=" + customThumbStamp;
    el.style.backgroundImage = `url("${u}")`; el.classList.add("has-img");
    return;
  }
  if (prefs.networkMode === "online" && kind === "series" && label) {
    const seriesHint = label;
    fetchOnlineArtwork(seriesHint).then((meta) => {
      if (meta && meta.found && meta.localUrl && el.isConnected) {
        el.style.backgroundImage = `url("${meta.localUrl}")`;
        el.classList.add("has-img");
        return;
      }
      el._thumbJob = { el, file, kind };
      if (thumbObserver) thumbObserver.observe(el);
      else { thumbQueue.push(el._thumbJob); pumpThumbs(); }
    });
    return;
  }
  el._thumbJob = { el, file, kind };
  if (thumbObserver) thumbObserver.observe(el);
  else { thumbQueue.push(el._thumbJob); pumpThumbs(); }
}

/* ------------------------------------------------------------------ */
/* Sleep timer & preferences panel                                     */
/* ------------------------------------------------------------------ */
let sleepEndAt = 0, sleepTick = null;
function paintSleep() {
  const left = $('sleepLeft'), txt = $('sleepText'), sel = $('prefSleep');
  let s = 'Off', val = '0';
  if (sleepAtEnd) { s = 'Stops after this episode'; val = '-1'; }
  else if (sleepEndAt) {
    const rem = Math.max(0, Math.round((sleepEndAt - Date.now()) / 1000));
    s = `Pauses in ${Math.floor(rem / 60)}:${String(rem % 60).padStart(2, '0')}`; val = String(sleepMin);
  }
  if (left) left.textContent = sleepAtEnd ? 'End of episode' : (sleepEndAt ? s.replace('Pauses in ', '') : 'Off');
  if (txt) txt.textContent = s;
  if (sel && [...sel.options].some((o) => o.value === val)) sel.value = val;
  document.querySelectorAll('#sleepChips [data-sleep]').forEach((b) => b.classList.toggle('active', b.dataset.sleep === val));
  const ddb = $('sleepDd'); if (ddb) ddb.setAttribute('aria-expanded', String(ddb.classList.contains('open')));
}
