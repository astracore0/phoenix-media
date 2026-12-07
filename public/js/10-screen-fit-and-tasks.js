let sleepMin = 0;
function setSleep(min) {
  clearTimeout(sleepTimerId); sleepTimerId = null; sleepAtEnd = false; sleepEndAt = 0; sleepMin = 0;
  clearInterval(sleepTick); sleepTick = null;
  if (min > 0) {
    sleepMin = min; sleepEndAt = Date.now() + min * 60000;
    sleepTimerId = setTimeout(() => {
      video.pause(); notifyStreamPause();
      showToast('Sleep timer: paused', 4000);
      sleepEndAt = 0; sleepMin = 0; clearInterval(sleepTick); paintSleep();
    }, min * 60000);
    sleepTick = setInterval(paintSleep, 1000);
  } else if (min < 0) sleepAtEnd = true;
  paintSleep();
}
document.querySelectorAll('#sleepChips [data-sleep]').forEach((b) => b.addEventListener('click', () => { setSleep(Number(b.dataset.sleep)); if (b.dataset.sleep !== '0') showToast(b.dataset.sleep === '-1' ? 'Will stop after this episode' : `Will pause in ${b.dataset.sleep} min`, 1800); }));

// Screen fit: Fit = whole picture, Fill = crop edges, Auto = fill only when that crops about 15% or less (video almost as wide as the screen)
function fitMode() { return prefs.fit || (prefs.fsFill ? 'fill' : 'fit'); }
function shouldFill() {
  const m = fitMode();
  if (m === 'fill') return true;
  if (m !== 'auto') return false;
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh || !window.innerWidth || !window.innerHeight) return false;
  const va = vw / vh, sa = window.innerWidth / window.innerHeight;
  return Math.max(va, sa) / Math.min(va, sa) <= 1.15;
}
function applyFill() {
  const fill = shouldFill();
  playerWrapper.classList.toggle('fit-fill', fill);
  try { if (window.AstraNative && AstraNative.fit) AstraNative.fit(fill && document.documentElement.classList.contains('player-locked')); } catch (e) {}
}
video.addEventListener('loadedmetadata', applyFill);
video.addEventListener('resize', applyFill);
window.addEventListener('resize', applyFill);
document.addEventListener('fullscreenchange', applyFill);
function initPrefsPanel() {
  const bind = (id, key, num) => {
    const el = $(id); if (!el) return;
    if (el.type === 'checkbox') { el.checked = !!prefs[key]; el.onchange = () => { prefs[key] = el.checked; savePrefs(); }; }
    else { el.value = String(prefs[key]); el.onchange = () => { prefs[key] = num ? Number(el.value) : el.value; savePrefs(); }; }
  };
  bind('prefSeek', 'seekStep', true);
  bind('prefNetworkMode', 'networkMode');
  const syncNetUi = () => {
    const r = $("rowThumbQuality");
    if (r) r.style.display = prefs.networkMode === "online" ? "" : "none";
  };
  syncNetUi();
  bind('prefThumbQuality', 'thumbQuality');
  const tqSel = $("prefThumbQuality");
  if (tqSel) tqSel.addEventListener("change", () => {
    onlineMetaCache.clear();
    renderDashboard();
    renderHistory();
    if (activeVideoPath) syncOnlineArtworkForActive();
    showToast(`Online thumbnail quality: ${prefs.thumbQuality}`, 1800);
  });
  const netSel = $("prefNetworkMode");
  if (netSel) netSel.addEventListener("change", () => {
    syncNetUi();
    onlineMetaCache.clear();
    applyAmbientBackground("");
    renderDashboard();
    renderHistory();
    if (activeVideoPath) syncOnlineArtworkForActive();
    showToast(prefs.networkMode === "online" ? "Online mode: fetching original thumbnails & backgrounds" : "Offline mode: local media only", 2400);
  }); bind('prefQuality', 'quality'); bind('prefAutoPlay', 'autoPlay'); bind('prefLite', 'lite');
  bind('prefAutoSkip', 'autoSkip'); bind('prefFsRotate', 'fsRotate'); bind('prefAutoNext', 'autoNext'); bind('prefSwipeGest', 'swipeGest'); bind('prefPip', 'pip'); bind('prefNextCount', 'nextCount'); bind('prefBgUpdate', 'bgUpdate');
  bind('prefHw', 'hwEnc');
  bind('prefPerf', 'perf');
  { const pp = () => { try { if (window.AstraNative && AstraNative.perf) AstraNative.perf(prefs.perf || 'fast'); } catch (e) {} }; pp(); const el = $('prefPerf'); if (el) el.addEventListener('change', pp); }
  bind('prefFloatResume', 'floatResume'); bind('prefListChips', 'listChips'); bind('prefNewDays', 'newDays', true); bind('prefDecoder', 'decoder');
  { const frb = $('floatResume'); if (frb) frb.onclick = () => { if (typeof lastResumeFn === 'function') lastResumeFn(); }; }
  const pushDecoder = () => { try { if (window.AstraNative && AstraNative.decoder) AstraNative.decoder(prefs.decoder || 'auto'); } catch (e) {} };
  pushDecoder(); { const d = $('prefDecoder'); if (d) d.addEventListener('change', pushDecoder); }
  ['prefFloatResume', 'prefListChips', 'prefNewDays'].forEach((id) => { const el = $(id); if (el) el.addEventListener('change', () => { syncFloatResume(); try { if (typeof renderFloatingEpisodes === 'function') renderFloatingEpisodes(); } catch (e) {} }); });
  /* settings sections */
  const setView = $('view-settings');
  const SEC_TITLE = { general: 'General', player: 'Player', storage: 'Storage', custom: 'Customize', subs: 'Subtitles', stats: 'Watch stats', about: 'App info', changelog: 'Changelogs' };
  let clDone = false;
  const loadChangelog = async () => {
    const box = $('clList'); if (!box || clDone) return;
    try {
      const list = await fetch('changelog.json', { cache: 'no-store' }).then((r) => r.json());
      const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/`([^`]+)`/g, '<code>$1</code>');
      box.innerHTML = list.map((e, n) => '<div class="cl-item' + (n === 0 ? ' open' : '') + '"><button type="button" class="cl-head"><span>Version ' + esc(e.v) + (e.t ? ' (' + esc(e.t) + ')' : '') + '</span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg></button><ul class="cl-body">' + e.i.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div>').join('');
      box.querySelectorAll('.cl-head').forEach((b) => { b.onclick = () => b.parentElement.classList.toggle('open'); });
      clDone = true;
    } catch (e) { box.innerHTML = '<div class="about-row"><span>Could not load the changelog.</span></div>'; }
  };
  const showSec = (sec) => {
    setView.dataset.sec = sec;
    $('setTitle').textContent = SEC_TITLE[sec] || '';
    window.scrollTo(0, 0);
    window.dispatchEvent(new CustomEvent('astra-sec', { detail: sec }));
    if (sec === 'about') loadAbout();
    if (sec === 'changelog') loadChangelog();
    if (sec === 'stats') renderStats();
  };
  window.astraSetSec = showSec;
  document.querySelectorAll('#setHome .set-row').forEach((b) => { b.onclick = () => showSec(b.dataset.sec); });
  $('setBack').onclick = () => showSec('home');
  /* customize: hide buttons you do not use */
  const UI_CLASS = { uiNav: 'ui-no-nav', uiChapter: 'ui-no-chapter', uiCast: 'ui-no-cast', uiLock: 'ui-no-lock', uiQuality: 'ui-no-quality' };
  const applyUi = () => Object.keys(UI_CLASS).forEach((k) => document.documentElement.classList.toggle(UI_CLASS[k], prefs[k] === false));
  [['prefUiNav', 'uiNav'], ['prefUiChapter', 'uiChapter'], ['prefUiCast', 'uiCast'], ['prefUiLock', 'uiLock'], ['prefUiQuality', 'uiQuality']].forEach(([id, k]) => {
    const el = $(id); if (!el) return;
    el.checked = prefs[k] !== false;
    el.onchange = () => { prefs[k] = el.checked; savePrefs(); applyUi(); };
  });
  applyUi();
  /* UI size (app only) */
  const sizeRow = $('uiSizeRow');
  if (sizeRow) {
    if (!window.AstraNative) { sizeRow.style.display = 'none'; $('uiSizeChips').style.display = 'none'; }
    else {
      const cur = () => { try { return AstraNative.getUiScale() | 0 || 100; } catch (e) { return 100; } };
      const paint = () => { const p = cur(); $('uiSizeVal').textContent = p + '%'; document.querySelectorAll('#uiSizeChips button').forEach((b) => b.classList.toggle('on', +b.dataset.p === p)); };
      const set = (p) => { p = Math.max(50, Math.min(130, p)); try { AstraNative.uiScale(p); } catch (e) {} setTimeout(() => { paint(); window.dispatchEvent(new Event('resize')); }, 150); };
      $('uiSizeChips').innerHTML = [60, 70, 80, 90, 100, 110, 120].map((p) => `<button type="button" class="pill-btn" data-p="${p}">${p}%</button>`).join('');
      $('uiSizeChips').onclick = (e) => { const b = e.target.closest('button'); if (b) set(+b.dataset.p); };
      sizeRow.querySelectorAll('button[data-d]').forEach((b) => { b.onclick = () => set(cur() + (+b.dataset.d)); });
      paint();
    }
  }
  if (window.AstraNative) document.documentElement.classList.add('astra-app');
  if (!prefs.fit) prefs.fit = prefs.fsFill ? 'fill' : 'fit'; bind('prefFit', 'fit'); { const pf = $('prefFit'); if (pf) { pf.value = fitMode(); pf.addEventListener('change', () => { prefs.fsFill = prefs.fit === 'fill'; savePrefs(); applyFill(); }); } } applyFill();
  const th = $('prefThumbs');
  if (th) { th.checked = !!prefs.thumbs; th.onchange = () => { prefs.thumbs = th.checked; savePrefs(); renderDashboard(); renderHistory(); }; }
  $('prefSleep').onchange = (e) => setSleep(Number(e.target.value));
  $('prefQuality').addEventListener('change', () => {
    if (isTranscodingMode && activeVideoPath) { showToast('Applying quality...', 1500); seekToTargetSecond(absoluteTime(), true, true); /* quality-restart */ }
  });
  const fmtBytes = (n) => n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B';
  const refreshCacheInfo = async () => {
    if (!$('cacheThumbSize')) return;
    try {
      const r = await fetch('/api/cache/info'); if (!r.ok) return; const c = await r.json();
      $('cacheThumbSize').textContent = fmtBytes(c.thumbs.bytes) + ' • ' + c.thumbs.files + ' files';
      $('cacheConvSize').textContent = fmtBytes(c.converted.bytes) + ' • ' + c.converted.files + ' files';
      $('cacheTotalSize').textContent = 'Frees ' + fmtBytes(c.total);
      if (c.online && $('cacheOnlineSize')) $('cacheOnlineSize').textContent = fmtBytes(c.online.bytes) + ' • ' + c.online.files + ' files';
      if (c.trash && $('cacheBinSize')) $('cacheBinSize').textContent = c.trash.files ? c.trash.files + (c.trash.files === 1 ? ' video' : ' videos') + ' • ' + fmtBytes(c.trash.bytes) : 'Empty';
      if (c.keep && $('cacheKeepList')) $('cacheKeepList').innerHTML = [['Watch history, stats and settings', c.keep.data], ['AI subtitles you made', c.keep.subs], ['Offline speech models', c.keep.models], ['Recycle bin', c.trash ? c.trash.bytes : 0]].map((r) => '<li><span>' + r[0] + '</span><b>' + fmtBytes(r[1] || 0) + '</b></li>').join('') + '<li><span>Your videos and Downloads</span><b>never touched</b></li>';
    } catch (e) {}
  };
  const clearCache = async (what) => {
    try { const r = await fetch('/api/cache/clear', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ what }) }); if (!r.ok) throw 0; }
    catch (e) { showToast('Could not clear the cache', 2500, 'err'); return; }
    if (what !== 'converted') { thumbCache.forEach((u) => URL.revokeObjectURL(u)); thumbCache.clear(); renderDashboard(); renderHistory(); }
    showToast(what === 'thumbs' ? 'Thumbnails cleared' : what === 'online' ? 'Online covers cleared' : what === 'converted' ? 'Converted videos cleared' : 'Cache cleared', 2000, 'ok');
    refreshCacheInfo();
  };
  $('btnClearThumbs').onclick = () => clearCache('thumbs');
  $('btnClearConv').onclick = async () => { if (await astraConfirm('Delete all converted videos? Anything being converted right now will stop.')) clearCache('converted'); };
  if ($('btnClearOnline')) $('btnClearOnline').onclick = () => clearCache('online');
  if ($('btnOpenBin')) $('btnOpenBin').onclick = () => openRecycleBin();
  $('btnClearAllCache').onclick = async () => { if (await astraConfirm('Clear the cache? Preview pictures and online covers are removed. Your videos, history, settings, subtitles and the Recycle bin stay.')) clearCache('all'); };
  if (window.AstraNative && $('cacheConvRow')) $('cacheConvRow').style.display = 'none';
  refreshCacheInfo();
  document.querySelectorAll('[data-target]').forEach((b) => b.addEventListener('click', () => setTimeout(refreshCacheInfo, 50)));
  setInterval(() => { if ($('cacheThumbSize') && $('cacheThumbSize').offsetParent) refreshCacheInfo(); }, 5000);

  /* backup & restore */
  const bkJson = async () => {
    const [h, p, sb] = await Promise.all([fetch('/api/history').then((r) => r.json()), fetch('/api/profile').then((r) => r.json()), fetch('/api/backup/subs').then((r) => r.ok ? r.json() : {}).catch(() => ({}))]);
    return JSON.stringify({ app: 'phoenix-media', version: 2, at: new Date().toISOString(), history: h, profile: p.keys || {}, watch: wlogGet(), subs: sb });
  };
  const bkStamp = () => { const d = new Date(); const z = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}`; };
  async function doBackup(silent) {
    try {
      const json = await bkJson();
      const fname = 'astra-backup-' + bkStamp() + '.json';
      if (window.astraNativeSave) {
        const where = window.astraNativeSave(fname, json, appFolder('backup'));
        if (!silent) showToast(where ? 'Backup saved: ' + where : 'Could not save the backup', 3500, where ? 'ok' : 'err');
        if (where) { try { localStorage.setItem('astra_last_backup', String(Date.now())); } catch (e) {} await pruneBackups(); }
        refreshBackups(); return !!where;
      }
      const blob = new Blob([json], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fname;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      if (!silent) showToast('Backup saved', 2000, 'ok');
      return true;
    } catch (e) { if (!silent) showToast('Backup failed', 2500, 'err'); return false; }
  }
  async function pruneBackups() {
    try {
      const d = await fetch('/api/downloads/list?folder=' + encodeURIComponent(appFolder('backup'))).then((r) => r.json());
      const old = (d.files || []).filter((f) => /^astra-backup-/.test(f.name)).slice(5);
      for (const f of old) await fetch('/api/downloads/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folder: appFolder('backup'), name: f.name }) });
    } catch (e) {}
  }
  async function refreshBackups() {
    const box = $('bkList'); if (!box) return;
    try {
      const d = await fetch('/api/downloads/list?folder=' + encodeURIComponent(appFolder('backup'))).then((r) => r.json());
      const files = (d.files || []).filter((f) => /\.json$/i.test(f.name));
      box.innerHTML = files.length ? files.slice(0, 5).map((f) => `<div class="bk-row"><div><b>${escapeHtml(f.name.replace(/^astra-backup-|\.json$/g, '').replace('_', ' '))}</b><small>${(f.bytes / 1024).toFixed(0)} KB</small></div><button class="pill-btn sm" data-bk="${escapeHtml(f.name)}">Restore</button></div>`).join('') : '';
      box.querySelectorAll('[data-bk]').forEach((b) => { b.onclick = async () => {
        try { const t = await fetch('/api/downloads/get?folder=' + encodeURIComponent(appFolder('backup')) + '&name=' + encodeURIComponent(b.dataset.bk)).then((r) => r.text()); await restoreFrom(JSON.parse(t)); } catch (e) { showToast('Could not read that backup', 3000, 'err'); }
      }; });
    } catch (e) { box.innerHTML = ''; }
  }
  async function restoreFrom(d) {
    if (!d || (d.app !== 'phoenix-media' && d.app !== 'astra-player')) return showToast('That is not a Phoenix Media backup', 3000, 'err');
    const n = Object.keys(d.history || {}).length;
    if (!(await astraConfirm('Restore ' + n + ' history entries, your settings and subtitles? Newer local history is kept.'))) return;
    try {
      if (d.watch) { const cur = wlogGet(); Object.keys(d.watch).forEach((k) => { cur[k] = Math.max(cur[k] || 0, d.watch[k] || 0); }); localStorage.setItem(WLOG_KEY, JSON.stringify(cur)); }
      const r = await fetch('/api/restore', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ history: d.history, profile: d.profile, subs: d.subs, mode: 'merge' }) });
      if (!r.ok) throw 0; const j = await r.json();
      showToast('Restored ' + j.history + ' history entries' + (j.subs ? ' and ' + j.subs + ' subtitles' : '') + '. Reloading...', 2500, 'ok');
      setTimeout(() => location.reload(), 1500);
    } catch (err) { showToast('Restore failed', 3000, 'err'); }
  }
  $('btnBackup').onclick = () => doBackup(false);
  $('btnRestore').onclick = () => $('restoreFile').click();
  $('restoreFile').onchange = async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    let d; try { d = JSON.parse(await f.text()); } catch (err) { return showToast('That is not a valid backup file', 3000, 'err'); }
    restoreFrom(d);
  };
  /* import watch history (MX Player database copy, json, csv) */
  $('btnImport').onclick = () => $('importFile').click();
  $('importFile').onchange = async (e) => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (f.size > 25 * 1024 * 1024) return showToast('That file is too big (max 25 MB)', 3000, 'err');
    try {
      const buf = new Uint8Array(await f.arrayBuffer()); let bin = '';
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      const r = await fetch('/api/import/history', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: f.name, data: btoa(bin) }) });
      const j = await r.json();
      if (!j.ok) return showToast(j.error || 'Could not import that file', 3500, 'err');
      showToast(j.imported ? `Imported ${j.imported} of ${j.scanned} entries` : (j.scanned ? 'Nothing new to import' : 'No watch positions found in that file'), 3500, j.imported ? 'ok' : '');
      if (j.imported) { await renderHistory(); renderDashboard(); }
    } catch (err) { showToast('Import failed', 3000, 'err'); }
  };
  { const ab = $('prefAutoBackup'); if (ab) { ab.checked = localStorage.getItem('astra_auto_backup') === '1'; ab.onchange = () => { try { localStorage.setItem('astra_auto_backup', ab.checked ? '1' : '0'); } catch (e) {} }; } }
  refreshBackups();
  setTimeout(() => { try { if (localStorage.getItem('astra_auto_backup') === '1' && window.astraNativeSave && Date.now() - Number(localStorage.getItem('astra_last_backup') || 0) > 7 * 864e5) doBackup(true); } catch (e) {} }, 20000);
  fetch('/api/system/capabilities').then((r) => r.json()).then((c) => {
    $('prefHwText').textContent = prefs.hwEnc === 'auto' && c.hwEncoder
      ? `HEVC → H.264: hardware encoder (${c.hwEncoder}) first, software fallback`
      : 'HEVC → H.264: software x264 (v1.3 engine)';
  }).catch(() => {});
}
initPrefsPanel();

/* ------------------------------------------------------------------ */
/* AI subtitles (whisper.cpp on the server, fully offline)             */
/* ------------------------------------------------------------------ */
const aiUi = {
  box: $('aiBox'), state: $('aiState'), bar: $('aiBar'), prog: $('aiProgress'), hint: $('aiHint'), chip: $('aiChip'),
  gen: $('aiGenBtn'), all: $('aiGenAllBtn'), cancel: $('aiCancelBtn'), lang: $('aiLang'), tr: $('aiTranslate'), songs: $('aiSongs'), online: $('aiOnline'), files: $('aiFiles')
};
let aiMode = 'ai', aiLocal = true;
const AI_ONLINE_SAVE = 'astra_ai_online';
let aiVad = true;
const AI_MODE_TEXT = {
  quick: 'Quick: smallest model, only the speech is read. Fast, but it can mishear or miss words.',
  ai: 'AI: a better model. Slower, but much more accurate. Best for dialogue you really want to follow.'
};
function setAiMode(m, save) {
  aiMode = m === 'ai' ? 'ai' : 'quick';
  document.querySelectorAll('[data-aimode]').forEach((b) => b.classList.toggle('active', b.dataset.aimode === aiMode));
  if (aiUi.hint) aiUi.hint.textContent = AI_MODE_TEXT[aiMode] + (aiVad ? '' : ' Install the speech-detection model for a big speed-up (README).');
  if (save && activeVideoPath) { aiRowKey = null; aiCheck(activeVideoPath, false); }
  if (save) saveCurrentSettings();
}
document.querySelectorAll('[data-aimode]').forEach((b) => { b.onclick = () => setAiMode(b.dataset.aimode, true); });
let aiAvailable = false;
let aiPoll = null;
let aiActiveKey = null;
let aiRowKey = null;
let aiLastCues = -1;

function aiQuery(file) {
  return `file=${encodeURIComponent(file)}&audioTrack=${encodeURIComponent(activeAudioStreamIndex)}`
    + `&lang=${aiUi.lang.value}&translate=${aiUi.tr.checked ? 1 : 0}&mode=${aiMode}&songs=${aiUi.songs.checked ? 1 : 0}${aiUi.online.checked ? '&online=1' : ''}${curEngineKey() ? '&engine=' + curEngineKey() : ''}`;
}
const aiMeta = document.createElement('div'); aiMeta.className = 'ai-meta';
const aiLive = document.createElement('div'); aiLive.className = 'ai-live';
const aiErr = document.createElement('div'); aiErr.className = 'ai-err';
aiUi.prog.after(aiMeta, aiLive, aiErr);
const fmtDur = (sec) => { sec = Math.max(0, Math.round(sec)); const m = Math.floor(sec / 60), r = sec % 60; return m ? `${m}m ${String(r).padStart(2, '0')}s` : `${r}s`; };
function aiShow(info) {
  const active = info && ['queued', 'extracting', 'transcribing'].includes(info.state);
  aiUi.prog.classList.toggle('on', !!active || (info && info.state === 'done'));
  aiUi.bar.style.width = `${info ? info.pct || 0 : 0}%`;
  aiUi.cancel.style.display = active ? '' : 'none';
  aiUi.gen.disabled = !aiAvailable || !!active;
  aiUi.all.disabled = !aiAvailable;
  let txt = '';
  if (info) {
    if (info.state === 'queued') txt = `Waiting${info.queued ? ` (${info.queued} in queue)` : ''}`;
    else if (info.state === 'transcribing') txt = `${info.pct}%`;
    else if (info.state === 'done') txt = 'Ready';
    else if (info.state === 'error') txt = 'Failed';
    else if (info.state === 'cancelled') txt = 'Cancelled';
  }
  aiUi.state.textContent = txt;
  aiMeta.textContent = '';
  if (info && info.state === 'transcribing') {
    const left = info.eta != null ? ` · ~${fmtDur(info.eta)} left` : '';
    aiMeta.innerHTML = `<span>${info.mode === 'quick' ? 'Quick' : 'AI'} \u00b7 part ${info.chunk} of ${info.chunks}${left}</span><span>${fmtDur(info.elapsed)} elapsed${info.queued ? ` · ${info.queued} queued` : ''}</span>`;
  }
  aiLive.textContent = info && info.state === 'transcribing' && info.last ? `\u201c${info.last}\u201d` : '';
  aiErr.textContent = info && info.state === 'error' ? (info.msg || 'Subtitle generation failed') : '';
  aiUi.chip.style.display = active ? '' : 'none';
  if (active) aiUi.chip.textContent = `Subs ${Math.round(info.pct)}%`;
  aiUi.files.textContent = '';
  if (info && info.state === 'done' && info.key) {
    const nm = document.createElement('div'); nm.className = 'ai-file-name'; nm.textContent = info.name || 'Subtitles';
    const row = document.createElement('div'); row.className = 'ai-file-links';
    ['srt', 'vtt'].forEach((f) => { const a = document.createElement('a'); a.href = `/api/ai/subs/download?key=${info.key}&fmt=${f}`; a.textContent = f.toUpperCase(); a.setAttribute('download', ''); row.appendChild(a); });
    aiUi.files.append(nm, row);
  }
}
function aiRowLabel(meta) { return `${meta.mode === 'quick' ? 'Quick' : 'AI'} \u00b7 ${meta.lang === 'auto' ? 'auto-detect' : meta.lang}${meta.translate ? ' \u2192 English' : ''}`; }
function aiAddRow(key, meta) {
  const have = [...subTrackList.querySelectorAll('[data-ai-key]')].find((r) => r.dataset.aiKey === key);
  if (have) { if (meta) have.textContent = aiRowLabel(meta); aiRowKey = key; return have; }      // every generated subtitle stays in the list
  const row = document.createElement('div');
  row.className = 'opt-row';
  row.dataset.aiKey = key;
  row.textContent = meta ? aiRowLabel(meta) : (aiMode === 'quick' ? 'Quick subtitles' : 'AI subtitles');
  row.onclick = () => { selectOptRow(subTrackList, row); selectSubtitleUrl(`/api/ai/subs/vtt?key=${key}`); vpSet(activeVideoPath, { sub: 'ai:' + key }); };
  subTrackList.appendChild(row);
  aiRowKey = key;
  return row;
}
async function aiCheck(file, autoUse) {
  try {
    const info = await (await fetch(`/api/ai/subs?${aiQuery(file)}&from=${Math.floor(absoluteTime() || 0)}`)).json();
    if (info.error) return null;
    aiShow(info);
    if (info.state === 'done') {
      const row = aiAddRow(info.key);
      if (autoUse && row) { selectOptRow(subTrackList, row); selectSubtitleUrl(`/api/ai/subs/vtt?key=${info.key}`); }
    }
    return info;
  } catch (e) { return null; }
}
function aiStartPolling(file) {
  clearInterval(aiPoll);
  const forPath = file;
  aiPoll = setInterval(async () => {
    if (forPath !== activeVideoPath) { clearInterval(aiPoll); return; }
    const info = await aiCheck(forPath, false);
    if (!info) return;
    if (info.state === 'transcribing' && info.partial && info.cues !== aiLastCues) {      // live: show what is done so far
      aiLastCues = info.cues;
      const row = aiAddRow(info.key);
      const sel = subTrackList.querySelector('.opt-row.selected');
      if (row && (sel === row || !sel || sel.textContent.trim() === 'Off')) { selectOptRow(subTrackList, row); selectSubtitleUrl(`/api/ai/subs/vtt?key=${info.key}`); }
    }
    if (info.state === 'done') {
      clearInterval(aiPoll);
      showToast('Subtitles generated', 3000);
      const row = aiAddRow(info.key);
      if (row) { selectOptRow(subTrackList, row); selectSubtitleUrl(`/api/ai/subs/vtt?key=${info.key}`); vpSet(activeVideoPath, { sub: 'ai:' + info.key }); }
    } else if (['error', 'cancelled', 'none'].includes(info.state)) {
      clearInterval(aiPoll);
      if (info.state === 'error') showToast(info.msg || 'Subtitle generation failed', 5000);
    }
  }, 1500);
}
async function aiGenerate(file, priority) {
  if (window.astraBatteryCheck) astraBatteryCheck('task');
  const res = await fetch('/api/ai/subs', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ file, audioTrack: activeAudioStreamIndex, lang: aiUi.lang.value, translate: aiUi.tr.checked, songs: aiUi.songs.checked, online: aiUi.online.checked, engine: curEngineKey(), fallback: curFallbackKey(), mode: aiMode, priority: !!priority, from: priority ? Math.floor(absoluteTime() || 0) : 0 })
  });
  return res.json();
}
aiUi.gen.onclick = async () => {
  if (!activeVideoPath) return;
  const info = await aiGenerate(activeVideoPath, true);
  if (info.error) { showToast(info.error, 5000); return; }
  aiShow(info);
  if (info.state === 'done') { aiCheck(activeVideoPath, true); return; }
  aiStartPolling(activeVideoPath);
};
aiUi.all.onclick = async () => {
  if (!activeVideoPath) return;
  let n = 0;
  for (const it of currentVideoList) {
    const f = it.relPath || it.fullPath;
    if (!f) continue;
    const info = await aiGenerate(f, f === activeVideoPath);
    if (info && !info.error && info.state !== 'done') n++;
  }
  showToast(n ? `Queued ${n} episode${n > 1 ? 's' : ''} — they run one at a time` : 'All episodes already have subtitles', 3500);
  aiCheck(activeVideoPath, false).then((i) => { if (i && ['queued', 'extracting', 'transcribing'].includes(i.state)) aiStartPolling(activeVideoPath); });
};
aiUi.cancel.onclick = async () => {
  const info = await aiCheck(activeVideoPath, false);
  if (info && info.key) await fetch('/api/ai/subs/cancel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: info.key }) });
  clearInterval(aiPoll);
  aiCheck(activeVideoPath, false);
};
[aiUi.lang, aiUi.tr, aiUi.songs, aiUi.online].forEach((el) => el.addEventListener('change', () => { if (activeVideoPath) aiCheck(activeVideoPath, false); }));
async function aiLoadExisting(path) {
  try {
    const d = await (await fetch(`/api/ai/subs/for?file=${encodeURIComponent(path)}`)).json();
    if (path !== activeVideoPath) return;
    const items = d.items || [];
    const done = items.filter((i) => i.state === 'done');
    const best = done.find((i) => i.mode !== 'quick') || done[0];
    if (best) {
      const rows = new Map();
      done.slice().sort((a, b) => (a.mode === 'quick') - (b.mode === 'quick')).forEach((i) => rows.set(i.key, aiAddRow(i.key, i)));      // AI first, then Quick: all stay selectable
      const vp = vpGet(path);
      const sel = subTrackList.querySelector('.opt-row.selected');
      const nothing = !sel || sel.textContent.trim() === 'Off';
      const wantKey = vp.sub && vp.sub.startsWith('ai:') ? vp.sub.slice(3) : null;
      const pick = wantKey && rows.get(wantKey) ? done.find((i) => i.key === wantKey) : best;
      if (rows.get(pick.key) && (vp.sub === 'ai' || wantKey || (vp.sub === undefined && nothing))) { selectOptRow(subTrackList, rows.get(pick.key)); selectSubtitleUrl(`/api/ai/subs/vtt?key=${pick.key}`); }
      if ([...aiUi.lang.options].some((o) => o.value === best.lang)) aiUi.lang.value = best.lang;
      aiUi.tr.checked = !!best.translate;
      aiUi.songs.checked = !!(best.songs);
      setAiMode(best.mode === 'quick' ? 'quick' : 'ai', false);
      aiShow({ state: 'done', pct: 100, key: best.key, name: best.name });
    }
  } catch (e) {}
}
function aiOnEpisodeLoaded() {
  aiRowKey = null; aiLastCues = -1;
  aiShow(null);
  if (activeVideoPath) {
    const vp = vpGet(activeVideoPath);
    setSubDelay(vp.delay || 0);
    if (vp.sub && vp.sub.startsWith('f:')) {                       // external subtitle file chosen earlier
      const full = vp.sub.slice(2);
      addExternalSubtitle(full.split('/').pop(), full);
    }
  }
  if (!aiAvailable && !activeVideoPath) return;
  if (activeVideoPath) {
    aiLoadExisting(activeVideoPath).then(() => {
      if (!aiAvailable || !activeVideoPath) return;
      aiCheck(activeVideoPath, false).then((info) => {
        if (info && ['queued', 'extracting', 'transcribing'].includes(info.state)) aiStartPolling(activeVideoPath);
      });
    });
  }
}
fetch('/api/ai/capabilities').then((r) => r.json()).then((c) => {
  aiAvailable = !!c.available;
  aiUi.gen.disabled = aiUi.all.disabled = !aiAvailable;
  aiLocal = !!c.local;
  aiVad = !!c.vad;
  setAiMode(aiMode, false);
  if (!aiAvailable) aiUi.hint.textContent = 'Needs whisper.cpp and a model on the device \u2014 see README "AI subtitles".';
}).catch(() => {});

/* ------------------------------------------------------------------ */
/* Task manager                                                        */
/* ------------------------------------------------------------------ */
const tasksList = $('tasksList');
let tasksData = [];
const fmtMin = (sec) => { sec = Math.max(0, Math.round(sec || 0)); const m = Math.floor(sec / 60), r = sec % 60; return m ? `${m}m ${String(r).padStart(2, '0')}s` : `${r}s`; };

function openByPath(relPath) {
  const key = Object.keys(fullLibrary).find((k) => fullLibrary[k].some((e) => (e.relPath || e.fullPath) === relPath));
  const h = historyCache[relPath];
  navigateTo('player');
  if (!key) {
    currentPathTokens = [];
    currentVideoList = [{ name: relPath.split('/').pop(), relPath }];
    inspectMediaAndPlay(relPath.split('/').pop(), relPath, h ? resumeStartTime(h) : 0);
    return;
  }
  const ep = fullLibrary[key].find((e) => (e.relPath || e.fullPath) === relPath);
  currentPathTokens = key === 'Anime Root' ? [] : key.split(' / ');
  currentVideoList = fullLibrary[key];
  inspectMediaAndPlay(ep.name, relPath, h ? resumeStartTime(h) : 0);
}

function taskGroup(t) {
  if (['transcribing', 'extracting', 'running', 'queued'].includes(t.state)) return 'active';
  if (t.state === 'paused') return 'paused';
  if (['error', 'failed'].includes(t.state)) return 'failed';
  if (['cancelled', 'aborted', 'stopped'].includes(t.state)) return 'aborted';
  return 'completed';
}

const TM_IC = {
  pause: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  stop: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="7 4 20 12 7 20 7 4"/></svg>',
  retry: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><path d="M20.5 15a9 9 0 1 1-2.1-9.4L23 10"/></svg>',
  done: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
  fail: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><line x1="12" y1="6" x2="12" y2="13"/><circle cx="12" cy="18" r="1" fill="currentColor"/></svg>',
  wait: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
  open: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><polygon points="10 9 16 12 10 15 10 9" fill="currentColor"/></svg>',
  halt: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="7" width="10" height="10" rx="2"/></svg>'
};
function taskCard(t) {
  const grp = taskGroup(t);
  const live = grp === 'active';
  const pct = t.pct == null ? (grp === 'completed' ? 100 : 0) : Math.max(0, Math.min(100, Number(t.pct)));
  const card = document.createElement('div');
  card.className = `tcard st-${grp}`;
  card.dataset.id = t.id;
  const isTc = t.type === 'transcode';
  const kind = isTc ? 'Converting video' : (t.label || 'Task');
  const word = t.state === 'queued' ? 'Waiting' : { active: 'Running', paused: 'Paused', failed: 'Failed', aborted: 'Canceled', completed: 'Completed' }[grp];
  const time = t.state === 'queued' ? 'in line' : grp === 'active' ? (t.eta != null ? `about ${fmtMin(t.eta)} left` : `<span class="tc-tick" data-e="${t.elapsed || 0}" data-at="${Date.now()}">${fmtMin(t.elapsed || 0)}</span>`) : t.state === 'queued' ? 'in line' : fmtMin(t.elapsed || 0);
  const lead = grp === 'active' && t.state !== 'queued' ? `<div class="tc-ring" style="--p:${pct}"><span>${Math.round(pct)}%</span></div>`
    : `<div class="tc-ico">${grp === 'completed' ? TM_IC.done : grp === 'failed' ? TM_IC.fail : grp === 'paused' ? TM_IC.pause : t.state === 'queued' ? TM_IC.wait : TM_IC.halt}</div>`;
  let line = '';
  if (grp === 'failed' && t.msg) line = `<div class="tc-live bad">${escapeHtml(t.msg.replace(/^Error:\s*/i, ''))}</div>`;
  else if (isTc && t.speed) line = `<div class="tc-live">${t.height ? t.height + 'p · ' : ''}${t.speed.toFixed(2)}x${t.speed < 0.95 ? ' · slower than playback' : ''}</div>`;
  else if (t.last && grp === 'active') line = `<div class="tc-live">“${escapeHtml(t.last)}”</div>`;
  else if (grp === 'paused' && t.msg) line = `<div class="tc-live">${escapeHtml(t.msg)}</div>`;
  else if (t.msg && grp === 'active') line = `<div class="tc-live">${escapeHtml(t.msg)}</div>`;
  card.innerHTML = `${lead}<div class="tc-main"><div class="tc-title">${escapeHtml(cleanMediaTitle(t.title || t.file || ''))}</div>
    <div class="tc-sub"><b>${word}</b> · ${escapeHtml(kind)} · ${time}</div>
    ${(live && t.state !== 'queued') || (grp === 'paused' && pct > 0) ? `<div class="tc-bar"><i style="width:${pct}%"></i></div>` : ''}${line}</div><div class="tc-btns"></div>`;
  const btns = card.querySelector('.tc-btns');
  const mk = (ic, label, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'tm-ic ' + (cls || ''); b.innerHTML = ic; b.setAttribute('aria-label', label); b.title = label; b.onclick = fn; btns.appendChild(b); };
  const post = async (url) => { await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: t.id }) }); refreshTasks(); };
  if (t.canPause) mk(TM_IC.pause, 'Pause', '', () => post('/api/tasks/pause'));
  if (grp === 'paused' && t.type === 'ai') mk(TM_IC.play, 'Resume', 'hl', () => post('/api/tasks/resume'));
  if (live || grp === 'paused') mk(TM_IC.stop, grp === 'paused' ? 'Cancel' : 'Stop', 'danger', async () => {
    await fetch('/api/tasks/stop', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: t.id }) });
    refreshTasks();
  });
  if (t.type === 'ai' && t.file) {
    if (grp === 'failed' || grp === 'aborted') mk(TM_IC.retry, 'Try again', 'hl', async () => {
      await fetch('/api/ai/subs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file: t.file, ...t.opts, priority: true }) });
      refreshTasks();
    });
    mk(TM_IC.open, 'Open video', '', () => openByPath(t.file));
  }
  if (t.type === 'transcode' && t.out && grp === 'completed') mk(TM_IC.open, 'Play converted copy', 'hl', () => openByPath(t.out));
  if (btns.children.length > 2) card.classList.add('many');
  return card;
}

let taskFilter = 'all';
function renderTasks() {
  const G = (g) => tasksData.filter((t) => taskGroup(t) === g);
  const map = { active: G('active'), paused: G('paused'), failed: G('failed'), aborted: G('aborted'), completed: G('completed') };
  const sel = $('taskFilterSel');
  if (sel && sel.value !== taskFilter) sel.value = taskFilter;
  const shown = taskFilter === 'all' ? tasksData.length : map[taskFilter].length;
  $('tmCount').textContent = shown;
  $('btnTasksStopAll').disabled = !map.active.length;
  $('btnTasksClear').disabled = !(map.failed.length + map.aborted.length + map.completed.length);
  tasksList.textContent = '';
  const empty = (txt) => { const e = document.createElement('div'); e.className = 'tm-empty'; e.innerHTML = `<svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/></svg><p>${txt}</p>`; tasksList.appendChild(e); };
  if (!tasksData.length) { empty('No tasks yet.<br>AI subtitle jobs show up here. If the app closes, unfinished ones wait here as Paused so you can resume them.'); return; }
  const order = [['Running', 'active'], ['Paused', 'paused'], ['Failed', 'failed'], ['Canceled', 'aborted'], ['Completed', 'completed']];
  let any = false;
  order.forEach(([label, k]) => {
    if (taskFilter !== 'all' && taskFilter !== k) return;
    const list = map[k]; if (!list.length) return; any = true;
    if (taskFilter === 'all') { const h = document.createElement('div'); h.className = 'tm-sec'; h.textContent = label; tasksList.appendChild(h); }
    list.forEach((t) => tasksList.appendChild(taskCard(t)));
  });
  if (!any) empty('Nothing here.');
}
const taskSel = $('taskFilterSel');
if (taskSel) taskSel.addEventListener('change', () => { taskFilter = taskSel.value; renderTasks(); });

function updateTaskBadge(n) {
  const b = $('taskBadge');
  if (!b) return;
  b.textContent = n > 9 ? '9+' : n;
  b.hidden = !n;
}

async function refreshTasks() {
  try {
    const d = await (await fetch('/api/tasks')).json();
    tasksData = d.tasks || [];
    const activeCount = tasksData.filter((t) => taskGroup(t) === 'active').length;
    const queueCount = 0;
    const errorCount = tasksData.filter((t) => taskGroup(t) === 'failed').length;
    updateTaskBadge(activeCount + queueCount);
    if (currentView === 'tasks') renderTasks();
  } catch (e) {}
}

$('btnTasksStopAll').onclick = async () => {
  if (!(await astraConfirm('Everything running right now will be cancelled.', { title: 'Stop all tasks?', ok: 'Stop all', danger: true }))) return;
  await fetch('/api/tasks/stop', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: 'all' }) });
  refreshTasks();
};
if ($('btnBattery')) $('btnBattery').onclick = () => { try { window.AstraNative.openBattery(); } catch (e) {} };
$('btnTasksClear').onclick = async () => { await fetch('/api/tasks/clear', { method: 'POST' }); refreshTasks(); };
let __tkN = 0;
setInterval(() => { if (document.hidden) return; if (window.__saver && (++__tkN % 5)) return; refreshTasks(); }, 1000);
/* the running timer moves every second on its own (stopped, paused and finished tasks keep their time) */
setInterval(() => {
  if (document.hidden) return;
  if (window.__saver) return;
  document.querySelectorAll('.tc-tick').forEach((el) => { el.textContent = fmtMin(Number(el.dataset.e) + (Date.now() - Number(el.dataset.at)) / 1000); });
}, 1000);
refreshTasks();

{
  let t = null;
  const queue = () => { clearTimeout(t); t = setTimeout(saveCurrentSettings, 300); };
  ['input', 'change', 'click'].forEach((ev) => $('settingsModal').addEventListener(ev, queue, true));
  window.addEventListener('pagehide', saveCurrentSettings);
}

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */
loadSavedSettings();

// header height for the landscape side rail
(function () { const set = () => { const h = document.querySelector('.site-header'); if (h) document.documentElement.style.setProperty('--hdr-h', h.offsetHeight + 'px'); }; set(); window.addEventListener('resize', set); setTimeout(set, 600); })();

// portrait player: the secondary buttons (episodes, cast, speed, mute) sit in a strip under the picture and press the real ones
(function () {
  const wrap = document.getElementById('playerWrapper'); if (!wrap || document.getElementById('pStrip')) return;
  const strip = document.createElement('div'); strip.className = 'p-strip'; strip.id = 'pStrip';
  const defs = [['tvCastBtn', 'Cast', ''], ['speedBtn', 'Speed', ''], ['chaptersBtn', 'Chapters', ''], ['volBtn', 'Mute', '']];
  const mirror = () => defs.forEach(([id], i) => {
    const b = strip.children[i]; if (!b) return;
    if (id === 'chaptersBtn') { b.style.display = (typeof chapters !== 'undefined' && chapters.length) ? '' : 'none'; return; }   // there is no real Chapters button on the page, the strip opens the panel itself
    const src = document.getElementById(id); if (!src) { b.style.display = 'none'; return; }
    const ic = src.querySelector('svg'); const cur = b.querySelector('svg');
    if (ic && (!cur || cur.outerHTML !== ic.outerHTML)) { if (cur) cur.remove(); b.insertBefore(ic.cloneNode(true), b.firstChild); }
  });
  defs.forEach(([id, label, cls]) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.innerHTML = '<span>' + label + '</span>';
    b.onclick = () => { if (id === 'chaptersBtn') { if (typeof toggleChaptersPanel === 'function') toggleChaptersPanel(); return; } const s = document.getElementById(id); if (s) s.click(); setTimeout(mirror, 120); };
    strip.appendChild(b);
  });
  wrap.insertAdjacentElement('afterend', strip); mirror(); setInterval(mirror, 600);
})();
