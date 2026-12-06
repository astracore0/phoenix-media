/* Versions look like 2.10.38 (stable), 2.10.38-beta.1, 2.10.38-alpha.2 or 2.10.38-experiment.1 */
const verNums = (t) => { const m = String(t || '').match(/(\d+(?:\.\d+){1,3})/); return m ? m[1].split('.').map(Number) : null; };
const RANK = { experiment: 0, alpha: 1, beta: 2, stable: 3 };
function verInfo(t) {
  const nums = verNums(t); if (!nums) return null;
  const m = String(t).match(/-\s*(experiment|experimental|exp|alpha|beta|rc)[.\-]?(\d+)?/i);
  let ch = 'stable'; if (m) { const w = m[1].toLowerCase(); ch = w === 'rc' ? 'beta' : (w === 'exp' || w === 'experimental') ? 'experiment' : w; }
  return { nums, ch, n: m && m[2] ? Number(m[2]) : 0 };
}
const verCmp = (a, b) => {
  for (let i = 0; i < Math.max(a.nums.length, b.nums.length); i++) { const d = (a.nums[i] || 0) - (b.nums[i] || 0); if (d) return d > 0 ? 1 : -1; }
  if (a.ch !== b.ch) return RANK[a.ch] > RANK[b.ch] ? 1 : -1;
  return a.n === b.n ? 0 : a.n > b.n ? 1 : -1;
};
const updChannel = () => { try { const c = localStorage.getItem('astra_upd_channel'); return RANK[c] != null ? c : 'stable'; } catch (e) { return 'stable'; } };
/* The newest version number is also read from the repo itself, so the app can tell you about a new build even when no GitHub release was published (releases are manual). */
async function repoLatest() {
  try {
    const h = { Accept: 'application/vnd.github.raw+json' };
    const [g, c] = await Promise.all([fetch(`https://api.github.com/repos/${REPO}/contents/android/app/build.gradle.kts`, { headers: h }), fetch(`https://api.github.com/repos/${REPO}/contents/CHANGELOG.md`, { headers: h })]);
    if (!g.ok) return null;
    const m = (await g.text()).match(/versionName\s*=\s*"([^"]+)"/); if (!m) return null;
    const ver = m[1]; let body = '';
    if (c.ok) { const t = await c.text(); const i = t.indexOf('## ' + ver); if (i >= 0) { const j = t.indexOf('\n## ', i + 3); body = t.slice(i, j < 0 ? undefined : j).split('\n').slice(1).join('\n').trim(); } }
    return { tag_name: 'v' + ver, body, assets: [], html_url: `https://github.com/${REPO}/releases`, fromRepo: true };
  } catch (e) { return null; }
}
async function newestUpdate(rel, minRank) {
  let top = rel[0];
  const rp = await repoLatest();
  if (rp) { const v = verInfo(rp.tag_name); if (v && RANK[v.ch] >= minRank && (!top || verCmp(v, verInfo(top.tag_name)) > 0)) top = rp; }
  return top;
}
/* Update button: opens the release page on GitHub, where the APK can be downloaded. The app does not install anything itself. */
function astraInstall(apkUrl, pageUrl) {
  const u = pageUrl || 'https://github.com/astracore0/phoenix-media/releases';
  try { window.AstraNative.openUrl(u); } catch (e) { window.open(u, '_blank'); }
}
window.astraUpd = () => {};
let aboutInfo = {};
function paintUpdate(u) {
  const box = $('updBox'); if (!box) return;
  box.innerHTML = u.html;
  const dl = box.querySelector('[data-url]'); if (dl) dl.onclick = () => { if (dl.id === 'updInstall') astraInstall(dl.dataset.apk, dl.dataset.url); else { try { window.AstraNative.openUrl(dl.dataset.url); } catch (e) { window.open(dl.dataset.url, '_blank'); } } };
  const ck = box.querySelector('#updCheck'); if (ck) ck.onclick = () => checkUpdate(true);
}
async function checkUpdate(manual) {
  const cur = verInfo(aboutInfo.version);
  const btn = '<button type="button" class="pill-btn" id="updCheck">Check for updates</button>';
  if (!cur) { paintUpdate({ html: '<p class="sub-note">Update check works in the Android app.</p>' }); return; }
  paintUpdate({ html: '<p class="sub-note">Checking...</p>' });
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=30`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok && r.status !== 404 && !(await repoLatest())) throw new Error('GitHub answered ' + r.status);
    const minRank = RANK[updChannel()];   // stable only sees stable; beta also sees beta; alpha sees alpha+; experimental sees everything
    const rel = (r.ok ? await r.json() : []).filter((x) => { if (x.draft) return false; const v = verInfo(x.tag_name); return v && RANK[v.ch] >= minRank; });
    rel.sort((x, y) => verCmp(verInfo(y.tag_name), verInfo(x.tag_name)));
    try { localStorage.setItem('astra_upd_checked', String(Date.now())); } catch (e) {}
    const top = await newestUpdate(rel, minRank);
    const when = new Date().toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    if (top && cur && verCmp(verInfo(top.tag_name), cur) > 0) {
      const apks = (top.assets || []).filter((x) => /\.apk$/i.test(x.name));
      const abi = String((aboutInfo && aboutInfo.abi) || '');
      const want = /^arm64/.test(abi) ? 'arm64' : /^armeabi/.test(abi) ? 'arm32' : 'universal';
      const apk = apks.find((x) => x.name.includes('-' + want + '.')) || apks.find((x) => x.name.includes('-universal.')) || apks[0];
      const notes = escapeHtml((top.body || '').replace(/\*\*/g, '').split('\n').filter(Boolean).slice(0, 6).join('\n'));
      paintUpdate({ html: `<div class="upd-new"><b>New version ${escapeHtml(top.tag_name.replace(/^v/i, ''))} is available</b><span>You have ${escapeHtml(aboutInfo.version)}</span></div><pre class="upd-notes">${notes}</pre><div class="sub-row"><button type="button" class="pill-btn highlight sub-act" id="updInstall" data-apk="${escapeHtml(apk ? apk.browser_download_url : '')}" data-url="${escapeHtml(top.html_url)}">Download</button>${btn}</div>` });
    } else paintUpdate({ html: `<p class="sub-note good">You are on the newest version</p><p class="sub-note">Checked ${when}</p>${btn}` });
  } catch (e) {
    paintUpdate({ html: `<p class="sub-note bad">Could not check for updates (${escapeHtml(e.message || 'no internet')})</p>${btn}` });
  }
}
function loadAbout() {
  const box = $('aboutList'); if (!box) return;
  let info = {};
  try { info = JSON.parse(window.AstraNative.appInfo()); } catch (e) { info = { note: 'Running in a browser' }; }
  aboutInfo = info;
  const appName = ($('headerLogoBtn') && $('headerLogoBtn').textContent.trim()) || 'Phoenix Media';
  const rows = [['App', appName], ['Version', info.version && info.code ? info.version + ' (build ' + info.code + ')' : info.version], ['Last updated', info.updated], ['Developer', 'AstraCore'], ['Package', info.pkg], ['Android', info.android], ['Device', info.device], ['CPU', info.abi], ['Memory', info.ram], ['Last chapter scan', info.chap], ['Data folder', info.dataDir], ['First installed', info.installed], ['Note', info.note]];
  box.innerHTML = rows.filter((r) => r[1]).map((r) => `<div class="about-row"><span>${escapeHtml(r[0])}</span><b>${escapeHtml(String(r[1]))}</b></div>`).join('');
  $('aboutName').textContent = appName;
  { const lg = $('abLogo'), src = document.querySelector('.logo-mark'); if (lg && src && !lg.firstChild) { lg.innerHTML = src.outerHTML; const sv = lg.firstChild; sv.setAttribute('width', '64'); sv.setAttribute('height', '64'); } }
  { const pd = $('perfDrop'); if (pd && !pd.dataset.b) { pd.dataset.b = '1'; pd.querySelector('.cl-head').onclick = () => pd.classList.toggle('open'); } }
  const lic = $('licList'); if (lic && !lic.dataset.done) { lic.dataset.done = '1'; lic.innerHTML = [['Phoenix Media','MIT'],['AndroidX Media3 (ExoPlayer)','Apache-2.0'],['FFmpeg decoders via NextLib','LGPL-2.1+'],['Vosk speech recognition','Apache-2.0'],['JNA','Apache-2.0 / LGPL-2.1'],['whisper.cpp models','MIT']].map((r) => `<div class="about-row"><span>${r[0]}</span><b>${r[1]}</b></div>`).join(''); }
  $('aboutVer').textContent = info.version ? 'Version ' + info.version + (info.code ? ' \u00b7 build ' + info.code : '') : '';
  let last = 0; try { last = Number(localStorage.getItem('astra_upd_checked')) || 0; } catch (e) {}
  if (!$('updBox').dataset.done || Date.now() - last > 6 * 3600e3) { $('updBox').dataset.done = '1'; checkUpdate(false); }
}
(function () {
  const sel = $('updChannel'); if (!sel) return;
  sel.value = updChannel();
  sel.addEventListener('change', () => { try { localStorage.setItem('astra_upd_channel', sel.value); } catch (e) {} showToast({ title: 'Update channel: ' + sel.options[sel.selectedIndex].text.replace('Channel: ', '') }, 2200, 'info'); checkUpdate(true); });
})();
if ($('btnGithub')) $('btnGithub').onclick = () => { try { window.AstraNative.openUrl('https://github.com/' + REPO); } catch (e) { window.open('https://github.com/' + REPO, '_blank'); } };


/* ===== Watch stats: time actually spent playing, kept on this device ===== */
const WLOG_KEY = 'astra_watch_log';
const dayKey = (d) => { const x = d || new Date(); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
function wlogSync() { try { window.AstraNative.watchLog(JSON.stringify(wlog)); } catch (e) {} }
function wlogGet() { try { return JSON.parse(localStorage.getItem(WLOG_KEY) || '{}') || {}; } catch (e) { return {}; } }
let wlog = wlogGet(), wlogLast = 0, wlogDirty = 0;
video.addEventListener('timeupdate', () => {
  const now = Date.now();
  if (!video.paused && wlogLast && now - wlogLast < 2500 && now - wlogLast > 0) {
    const k = dayKey(); wlog[k] = (wlog[k] || 0) + (now - wlogLast) / 1000; wlogDirty += now - wlogLast;
    if (wlogDirty > 15000) { wlogDirty = 0; try { localStorage.setItem(WLOG_KEY, JSON.stringify(wlog)); } catch (e) {} wlogSync(); }
  }
  wlogLast = video.paused ? 0 : now;
});
['pause', 'ended'].forEach((ev) => video.addEventListener(ev, () => { wlogLast = 0; try { localStorage.setItem(WLOG_KEY, JSON.stringify(wlog)); } catch (e) {} wlogSync(); }));
setTimeout(wlogSync, 3000);
function fmtHM(sec) {
  sec = Math.max(0, Math.round(sec));
  if (sec < 60) return sec + 's';
  const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}
async function renderStats() {
  try { const r = await fetch('/api/history'); historyCache = await r.json(); } catch (e) {}
  wlog = wlogGet();
  const today = dayKey();
  const days = []; for (let i = 6; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i); days.push({ k: dayKey(d), l: d.toLocaleDateString(undefined, { weekday: 'short' }) }); }
  const week = days.reduce((s, d) => s + (wlog[d.k] || 0), 0);
  const logTotal = Object.values(wlog).reduce((s, v) => s + v, 0);
  const items = Object.entries(historyCache || {});
  const histTotal = items.reduce((s, [, v]) => s + (Number(v.time) || 0), 0);
  let streak = 0; for (let i = 0; i < 400; i++) { const d = new Date(); d.setDate(d.getDate() - i); if ((wlog[dayKey(d)] || 0) >= 60) streak++; else if (i === 0) continue; else break; }
  $('stToday').textContent = fmtHM(wlog[today] || 0);
  $('stWeek').textContent = fmtHM(week);
  $('stTotal').textContent = fmtHM(Math.max(logTotal, histTotal));
  $('stStreak').textContent = streak + (streak === 1 ? ' day' : ' days');
  $('stDone').textContent = items.filter(([, v]) => (Number(v.percent) || 0) >= 90).length;
  $('stStarted').textContent = items.length;
  const max = Math.max(60, ...days.map((d) => wlog[d.k] || 0));
  $('stBars').innerHTML = days.map((d) => { const v = wlog[d.k] || 0; return `<div class="st-bar${d.k === today ? ' now' : ''}"><em>${v >= 60 ? fmtHM(v) : ''}</em><i style="--h:${(v / max).toFixed(3)}"></i><span>${d.l.slice(0, 3)}</span></div>`; }).join('');
  const by = {};
  items.forEach(([k, v]) => { const f = findFolderForPath(k, v.name); const name = f ? seasonInfo(f).name : cleanMediaTitle(v.name || k); by[name] = (by[name] || 0) + (Number(v.time) || 0); });
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const topMax = top.length ? top[0][1] || 1 : 1;
  $('stTop').innerHTML = top.length ? top.map(([n, t], i) => `<div class="st-row"><span class="st-n">${i + 1}</span><div class="st-t"><b>${escapeHtml(n)}</b><div class="st-meter"><i style="width:${Math.round(t / topMax * 100)}%"></i></div></div><span class="st-v">${fmtHM(t)}</span></div>`).join('') : '<p class="ai-hint">Watch something and your top series show up here.</p>';
}


/* ===== Cinematic series page ===== */
function closeSeriesPage() {
  const p = $('seriesPage'); if (!p || !p.classList.contains('open')) return false;
  p.classList.remove('open'); document.documentElement.classList.remove('series-open'); return true;
}
function playFromSeries(folder, eps, ep, time) {
  if (ep && ep._fold) { folder = ep._fold; eps = eps.filter((x) => x._fold === folder); }
  currentPathTokens = folder === 'Anime Root' ? [] : folder.split(' / ');
  currentVideoList = eps;
  renderInlinePlaylist();
  closeSeriesPage();
  inspectMediaAndPlay(ep.name, ep.relPath || ep.fullPath, time || 0);
  navigateTo('player');
}
async function openSeriesPage(folder, eps, name, isYt) {
  let p = $('seriesPage');
  if (!p) { p = document.createElement('div'); p.id = 'seriesPage'; document.body.appendChild(p); }
  const hist = (e) => historyCache[e.relPath] || historyCache[e.fullPath];
  const done = eps.filter((e) => (Number(hist(e) && hist(e).percent) || 0) >= 85).length;
  const start = pickSeriesStart(eps);
  const started = !!hist(start.ep) && (start.time > 0 || done > 0);
  const ep = start.ep, parts = epCardParts(ep);
  const seasonOf = (e) => { if (e._season != null) return e._season; const s = parseMedia(e.name || '').season; return s == null ? 0 : Number(s) || 0; };
  const seasons = [...new Set(eps.map(seasonOf))].sort((x, y) => x - y);
  let curSeason = seasons.includes(seasonOf(ep)) ? seasonOf(ep) : seasons[0];
  const IC_CAL = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';
  const IC_FILM = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="7" y1="3" x2="7" y2="21"/><line x1="17" y1="3" x2="17" y2="21"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="7.5" x2="7" y2="7.5"/><line x1="3" y1="16.5" x2="7" y2="16.5"/><line x1="17" y1="7.5" x2="21" y2="7.5"/><line x1="17" y1="16.5" x2="21" y2="16.5"/></svg>';
  p.innerHTML = `
    <div class="sp-hero"><div class="sp-cover" id="spCover"></div><div class="sp-fade"></div>
      <button class="sp-back" id="spBack" aria-label="Back"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg></button>
      <div class="sp-head"><h2>${escapeHtml(name)}</h2><div class="sp-chips" id="spChips"><span>${eps.length} ${eps.length === 1 ? 'video' : 'episodes'}</span><span>${done}/${eps.length} watched</span></div>
        <button class="sp-play" id="spPlay"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="7 4 20 12 7 20"/></svg><span>${started ? 'Resume' : 'Play'} ${escapeHtml(parts.tag || '')}</span></button>
        <p class="sp-syn" id="spSyn"></p>
      </div>
    </div>
    <div class="sp-body">
      <div class="sp-sec"><span class="sp-film">${IC_FILM}</span><h3>${escapeHtml(name)}</h3><em id="spCount"></em></div>
      <div class="sp-seasons" id="spSeasons"></div>
      <div class="sp-eps" id="spEps"></div>
    </div>`;
  $('spBack').onclick = closeSeriesPage;
  $('spPlay').onclick = () => playFromSeries(folder, eps, ep, start.time);
  const list = $('spEps'), tabs = $('spSeasons');
  const fillEps = () => {
    list.innerHTML = '';
    const shown = eps.filter((e) => seasons.length < 2 || seasonOf(e) === curSeason);
    $('spCount').textContent = `${shown.length} ${shown.length === 1 ? 'video' : 'videos'}`;
    shown.forEach((e, i) => {
      const h = hist(e), pct = Math.min(100, Number(h && h.percent) || 0), pr = epCardParts(e);
      const row = document.createElement('button'); row.type = 'button'; row.className = 'sp-ep' + (pct >= 85 ? ' done' : ''); row.style.animationDelay = Math.min(i, 8) * 0.03 + 's';
      row.innerHTML = `<span class="sp-th">${pr.tag ? `<span class="c1-s-chip">${escapeHtml(pr.tag)}</span>` : ''}${pct >= 85 ? '<span class="c1-new-ic ok"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>' : ''}</span><span class="sp-tx"><span class="sp-l1"><b>${escapeHtml((() => { const m = parseMedia(e.name || ''); return m.ep != null ? 'Episode ' + m.ep : (pr.title || pr.tag); })())}</b></span><small>${escapeHtml(e.size || '')}${pct >= 85 ? ' \u00b7 \u2713 Watched' : pct > 0 ? ' \u00b7 ' + pct + '%' : ''}</small><i class="sp-bar"><u style="width:${pct}%"></u></i></span>`;
      row.onclick = () => playFromSeries(folder, eps, e, resumeStartTime(h || {}));
      list.appendChild(row);
      const th = row.querySelector('.sp-th'); th.classList.add('sp-ph'); th.dataset.ph = pr.tag || (cleanMediaTitle(e.name || '').trim()[0] || '\u25b6').toUpperCase();
      attachThumb(th, e.relPath || e.fullPath, 'episode', e.name);
    });
  };
  const fillTabs = () => {
    if (seasons.length < 2) { tabs.hidden = true; return; }
    tabs.innerHTML = '';
    seasons.forEach((s) => {
      const t = document.createElement('button'); t.type = 'button'; t.className = 'sp-season' + (s === curSeason ? ' on' : '');
      t.innerHTML = `<b>Season ${s || 1}</b><span>${IC_CAL}${seasonOf(eps.find((e) => seasonOf(e) === s) || eps[0]) ? "" : ""}${eps.filter((e) => seasonOf(e) === s).length} episodes</span>`;
      t.onclick = () => { curSeason = s; fillTabs(); fillEps(); };
      tabs.appendChild(t);
    });
  };
  fillTabs(); fillEps();
  p.classList.add('open'); p.scrollTop = 0; document.documentElement.classList.add('series-open');
  attachThumb($('spCover'), eps[0].relPath || eps[0].fullPath, 'series', folder);
  $('spCover').classList.add('sp-cover-el');
  if (prefs.networkMode === 'online' && !isYt) {
    const meta = await fetchOnlineArtwork(folder);
    if (meta && p.classList.contains('open')) {
      if (meta.localUrl) { const c = $('spCover'); c.classList.remove('text-cover'); c.style.backgroundImage = `url("${meta.localUrl}")`; c.classList.add('has-img'); }
      const inf = meta.info || {}, chips = $('spChips');
      if (inf.score > 0) chips.insertAdjacentHTML('afterbegin', `<span class="sp-score">\u2605 ${Number(inf.score).toFixed(1)}</span>`);
      if (inf.year) chips.insertAdjacentHTML('beforeend', `<span>${inf.year}</span>`);
      (inf.genres || []).slice(0, 3).forEach((g) => chips.insertAdjacentHTML('beforeend', `<span>${escapeHtml(g)}</span>`));
      if (meta.synopsis) { const sn = $('spSyn'); sn.textContent = meta.synopsis; sn.onclick = () => sn.classList.toggle('open'); sn.classList.add('has'); }
    }
  }
}


/* ===== Home screen shortcuts and widget entry points ===== */
window.astraGo = function (where) {
  if (where === 'home') { navigateTo('home'); return true; }
  if (where === 'stats') { navigateTo('settings'); try { window.astraSetSec('stats'); } catch (e) {} return true; }
  if (where === 'files') { navigateTo('files'); return true; }
  if (where === 'tasks') { navigateTo('tasks'); return true; }
  if (where === 'resume') {
    if (!sessionRestoreDone) return false;
    const keys = Object.keys(historyCache || {}).sort((a, b) => (historyCache[b].updated || 0) - (historyCache[a].updated || 0));
    const k = keys[0];
    if (!k) { navigateTo('home'); return true; }
    const it = historyCache[k];
    loadQueueFor(k, it.name);
    inspectMediaAndPlay(it.name, k, resumeStartTime(it));
    navigateTo('player');
    return true;
  }
  return false;
};
/* "Open with Phoenix Media" from a file manager: play that file */
window.astraOpenFile = function (path) {
  if (!sessionRestoreDone) return false;
  const name = String(path).split('/').pop();
  try { loadQueueFor(path, name); } catch (e) {}
  inspectMediaAndPlay(name, path, 0);
  navigateTo('player');
  return true;
};
document.querySelectorAll('#goShortcuts [data-go]').forEach((b) => b.addEventListener('click', () => {
  if (window.AstraNative && AstraNative.pinGo) AstraNative.pinGo(b.dataset.label, b.dataset.go); else showToast('Only available in the app', 2500);
}));


/* ===== Cast to TV over DLNA (app) ===== */
(function initDlna() {
  const list = $('dlnaList'), scan = $('btnDlnaScan'), now = $('dlnaNow'), txt = $('dlnaTxt'), pp = $('dlnaPP'), stop = $('dlnaStop');
  if (!list || !scan) return;
  let casting = null, poll = null, paused = false;
  const post = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}) }).then((r) => r.json());
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  function paint(st) {
    if (!casting) { now.style.display = 'none'; return; }
    now.style.display = 'flex';
    txt.textContent = `Casting to ${casting}` + (st && st.dur ? ` \u00b7 ${mmss(st.pos)} / ${mmss(st.dur)}` : '');
    pp.textContent = paused ? 'Play' : 'Pause';
  }
  function endCast(seekLocal) {
    clearInterval(poll); poll = null; casting = null; paint();
    if (seekLocal > 0) { try { video.currentTime = seekLocal; } catch (e) {} }
  }
  scan.onclick = async () => {
    list.textContent = 'Looking for TVs (about 4 seconds)...';
    try {
      const d = await fetch('/api/cast/devices', { cache: 'no-store' }).then((r) => r.json());
      const devs = d.devices || [];
      if (!devs.length) { list.innerHTML = '<span style="color:var(--muted)">No TV found. Check the Wi-Fi and that the TV allows media/DLNA casting.</span>'; return; }
      list.innerHTML = '';
      devs.forEach((dv) => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--surface-2);padding:7px 10px;border-radius:8px;border:1px solid var(--line);';
        row.innerHTML = `<b style="color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(dv.name)}</b><button type="button" class="pill-btn highlight mini">Cast</button>`;
        row.querySelector('button').onclick = async () => {
          if (!activeVideoPath) return showToast('Open a video first', 2200);
          const t = Math.floor(video.currentTime || 0);
          showToast('Sending to ' + dv.name + '...', 2000);
          const r = await post('/api/cast/play', { dev: dv.id, file: activeVideoPath, title: (currentVideoList.find(isActiveItem) || {}).name || 'Video', time: t }).catch(() => ({ ok: false }));
          if (!r.ok) return showToast(r.error || 'Could not cast', 3500, 'err');
          video.pause(); casting = r.name; paused = false; paint();
          clearInterval(poll);
          poll = setInterval(async () => {
            const st = await fetch('/api/cast/status', { cache: 'no-store' }).then((x) => x.json()).catch(() => null);
            if (!st || !st.active) return endCast(0);
            paused = st.state === 'PAUSED_PLAYBACK'; paint(st);
            if (st.state === 'STOPPED' && st.pos > 5) endCast(st.pos);
          }, 3000);
        };
        list.appendChild(row);
      });
    } catch (e) { list.textContent = 'Scan failed'; }
  };
  pp.onclick = async () => { await post('/api/cast/ctl', { action: paused ? 'play' : 'pause' }); paused = !paused; paint(); };
  stop.onclick = async () => {
    const st = await fetch('/api/cast/status').then((x) => x.json()).catch(() => null);
    await post('/api/cast/ctl', { action: 'stop' });
    endCast(st && st.pos > 0 ? st.pos : 0);
    showToast('Stopped casting. Continue on the phone', 2200);
  };
})();


/* ===== Which AI model makes the subtitles ===== */
function curEngineKey() {
  if (aiUi.online.checked) return '';
  try { const p = localStorage.getItem('astra_ai_engine') || ''; return /^whisper-/.test(p) ? p : ''; } catch (e) { return ''; }
}
function curFallbackKey() {
  try { const v = localStorage.getItem('astra_ai_fallback') || ''; return v; } catch (e) { return ''; }
}
(function initEngine() {
  const TXT = {
    vosk: 'Runs on this phone, no internet. Pick the language under Download offline models.',
    whisper: 'Whisper runs on this phone, no internet. More accurate than Vosk and can translate to English, but slower. Needs the model downloaded.',
    online: 'Sends the audio to your online service (your API key). Usually the most accurate. Needs internet.'
  };
  let caps = { whisper: false }, installed = {};
  async function load() {
    try { caps = await fetch('/api/ai/capabilities').then((r) => r.json()); } catch (e) {}
    try { const m = await fetch('/api/ai/models').then((r) => r.json()); installed = {}; (m.models || m || []).forEach((x) => { if (x && x.key) installed[x.key] = !!x.installed; }); } catch (e) {}
    sync();
  }
  function sync() {
    const on = aiUi.online, cfg = !on.disabled;
    let pref = ''; try { pref = localStorage.getItem('astra_ai_engine') || ''; } catch (e) {}
    const cur = on.checked && cfg ? 'online' : (/^whisper-/.test(pref) && caps.whisper && installed[pref] ? pref : 'vosk');
    const wl = (k, n) => `<option value="${k}"${caps.whisper && installed[k] ? '' : ' disabled'}>Offline \u00b7 ${n}${!caps.whisper ? ' (not in this build)' : installed[k] ? '' : ' (download first)'}</option>`;
    [$('aiEngine'), $('engineSel')].forEach((s) => {
      if (!s) return;
      s.innerHTML = '<option value="vosk">Offline \u00b7 Vosk (fast, basic)</option>' + wl('whisper-tiny', 'Whisper Tiny') + wl('whisper-base', 'Whisper Base')
        + '<option value="online"' + (cfg ? '' : ' disabled') + '>Online \u00b7 your API key' + (cfg ? '' : ' (add a key first)') + '</option>';
      s.value = cur;
    });
    const fb = curFallbackKey();
    const wl2 = (k, n) => `<option value="${k}"${caps.whisper && installed[k] ? '' : ' disabled'}>Backup \u00b7 ${n}${!caps.whisper ? ' (not in this build)' : installed[k] ? '' : ' (download first)'}</option>`;
    [$('aiEngine2'), $('engineSel2')].forEach((s) => {
      if (!s) return;
      s.innerHTML = '<option value="">Backup model: none</option><option value="vosk">Backup \u00b7 Offline Vosk</option>' + wl2('whisper-tiny', 'Whisper Tiny') + wl2('whisper-base', 'Whisper Base')
        + '<option value="online"' + (cfg ? '' : ' disabled') + '>Backup \u00b7 Online (your API key)</option>';
      s.value = [...s.options].some((o) => o.value === fb && !o.disabled) ? fb : '';
    });
    const txt = TXT[cur === 'online' ? 'online' : /^whisper/.test(cur) ? 'whisper' : 'vosk'];
    const n = $('engineNote'); if (n) n.textContent = txt;
    if (aiUi.hint) aiUi.hint.textContent = txt;
  }
  window.astraSyncEngine = sync;
  [$('aiEngine'), $('engineSel')].forEach((s) => {
    if (!s) return;
    s.addEventListener('change', () => {
      const v = s.value;
      try { localStorage.setItem('astra_ai_engine', v); } catch (e) {}
      aiUi.online.checked = v === 'online';
      aiUi.online.dispatchEvent(new Event('change'));
      sync();
    });
  });
  [$('aiEngine2'), $('engineSel2')].forEach((s) => {
    if (!s) return;
    s.addEventListener('change', () => { try { localStorage.setItem('astra_ai_fallback', s.value); } catch (e) {} sync(); showToast(s.value ? 'Backup model saved: used if the first one fails' : 'Backup model: none', 2200); });
  });
  window.astraEngineReload = load;
  load();
})();


/* ===== Battery warnings as toasts (app) ===== */
(function initBatteryToast() {
  let last = 0;
  function check(why) {
    try {
      if (!(window.AstraNative && AstraNative.batteryInfo)) return;
      if (Date.now() - last < 30 * 60 * 1000) return;
      const b = JSON.parse(AstraNative.batteryInfo() || '{}');
      if (b.saver) { last = Date.now(); showToast({ title: 'Battery saver is on', sub: 'Android can slow or stop AI tasks while it is on' }, 6000, 'warn'); }
      else if (b.ignoring === false && why === 'task') { last = Date.now(); showToast({ title: 'Battery optimization is on', sub: 'Tasks may stop when the screen is off. Settings > General > Battery' }, 6500, 'warn'); }
    } catch (e) {}
  }
  setTimeout(() => check('start'), 6000);
  window.astraBatteryCheck = check;
})();

// on/off switches: put the I / O marks inside every switch
function rockerMarks(root) {
  (root || document).querySelectorAll('label.switch > span:not(.rk-done), i.tgl:not(.rk-done)').forEach((s) => {
    s.classList.add('rk-done');
    s.insertAdjacentHTML('afterbegin', '<b class="rk">I</b><b class="rk">O</b>');
  });
}
rockerMarks();
new MutationObserver(() => rockerMarks()).observe(document.body, { childList: true, subtree: true });

// Presets set slider values from code (no input event): repaint the coloured line and the bubble right away.
(function () {
  const d = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  if (!d || !d.set) return;
  Object.defineProperty(HTMLInputElement.prototype, 'value', {
    configurable: true, enumerable: d.enumerable,
    get() { return d.get.call(this); },
    set(v) {
      d.set.call(this, v);
      if (this.type === 'range' && this.classList && this.classList.contains('custom-range')) {
        try { setRangeFill(this); if (this._hbUpd) this._hbUpd(); } catch (e) {}
      }
    },
  });
  // the bubble and line also catch up when a panel is opened
  setInterval(() => { document.querySelectorAll('input.custom-range').forEach((r) => { if (r.offsetParent) { setRangeFill(r); if (r._hbUpd) r._hbUpd(); } }); }, 400);
})();

// Subtitles settings: show the chosen language / model pack name next to the download button
(function () {
  const sel = document.getElementById('modelSel'), t = document.getElementById('packTitle');
  if (!sel || !t) return;
  const upd = () => { const o = sel.options[sel.selectedIndex]; t.textContent = o ? o.textContent.trim().replace(/^\u2713\s*/, '') : ''; };
  sel.addEventListener('change', upd);
  new MutationObserver(upd).observe(sel, { childList: true, subtree: true });
  setInterval(upd, 800); upd();
})();

// play / pause feedback: a big icon pops in the middle whenever playback starts or stops, and the play button icon turns over
(function () {
  const c = $('rippleCenter'); if (!c) return;
  let last = 0;
  const pop = (playing) => {
    if (c.classList.contains('on') || document.documentElement.classList.contains('series-open')) return;
    if (!video.duration || video.ended || Date.now() - last < 250 || !playerWrapper.offsetParent) return;
    last = Date.now();
    c.querySelector('.dt-icon').innerHTML = playing ? IC_PLAY : IC_PAUSE;
    c.classList.remove('on'); void c.offsetWidth; c.classList.add('on');
    clearTimeout(c._t); c._t = setTimeout(() => c.classList.remove('on'), 650);
  };
  video.addEventListener('play', () => pop(true));
  video.addEventListener('pause', () => pop(false));
  const pb = $('playBtn');
  if (pb) { let was = pb.classList.contains('playing'); new MutationObserver(() => { const now = pb.classList.contains('playing'); if (now === was) return; was = now; pb.classList.remove('flip'); void pb.offsetWidth; pb.classList.add('flip'); }).observe(pb, { attributes: true, attributeFilter: ['class'] }); }
})();

/* ===== v2.11.1: "Update the app" prompt on every open + "What's new" after an update ===== */
(function () {
  let info = null; try { info = JSON.parse(window.AstraNative.appInfo()); } catch (e) { return; }
  if (!info || !info.version) return;
  const cur = verInfo(info.version); if (!cur) return;
  const lsGet = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  function dlg(html, wire) {
    const bd = document.createElement('div'); bd.className = 'modal-backdrop open upg-bd';
    bd.innerHTML = '<div class="modal-dialog-card upg-card">' + html + '</div>'; document.body.appendChild(bd);
    const close = () => { bd.classList.remove('open'); setTimeout(() => bd.remove(), 200); };
    bd.addEventListener('click', (e) => { if (e.target === bd) close(); });
    wire(bd, close); return bd;
  }
  /* tiny markdown: "- item", "  - sub item", **bold** */
  function notesHtml(md) {
    let out = '', depth = 0;
    String(md || '').split('\n').forEach((raw) => {
      const m = raw.match(/^(\s*)[-*]\s+(.*)$/); if (!m) return;
      const d = m[1].length >= 2 ? 1 : 0;
      while (depth < d + 1) { out += '<ul>'; depth++; }
      while (depth > d + 1) { out += '</ul>'; depth--; }
      out += '<li>' + escapeHtml(m[2]).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>') + '</li>';
    });
    while (depth-- > 0) out += '</ul>';
    return out;
  }
  async function whatsNew() {
    const seen = lsGet('astra_seen_ver');
    if (seen === info.version) return false;
    const prev = seen ? verInfo(seen) : null;
    lsSet('astra_seen_ver', info.version);
    let md = ''; try { const r = await fetch('changelog.md'); if (r.ok) md = await r.text(); } catch (e) {}
    if (!md) return false;
    const parts = md.split(/^## /m).slice(1).map((blk) => { const nl = blk.indexOf('\n'); return { v: blk.slice(0, nl).replace(/\(.*?\)/g, '').trim(), body: blk.slice(nl + 1) }; });
    const pick = parts.filter((x) => { const v = verInfo(x.v); return v && verCmp(v, cur) <= 0 && (!prev || verCmp(v, prev) > 0); }).slice(0, 4);
    if (!pick.length) return false;
    const body = pick.map((x) => (pick.length > 1 ? '<h5>' + escapeHtml(x.v) + '</h5>' : '') + notesHtml(x.body)).join('');
    dlg('<div class="upg-badge">UPDATED</div><h3>What\'s new in ' + escapeHtml(info.version) + '</h3><div class="upg-notes">' + body + '</div><button type="button" class="pill-btn highlight upg-ok">Got it</button>',
      (bd, close) => { bd.querySelector('.upg-ok').onclick = close; });
    return true;
  }
  async function updatePrompt() {
    try {
      const r = await fetch('https://api.github.com/repos/' + REPO + '/releases?per_page=30', { headers: { Accept: 'application/vnd.github+json' } });
      const minRank = RANK[updChannel()];
      const rel = (r.ok ? await r.json() : []).filter((x) => { if (x.draft) return false; const v = verInfo(x.tag_name); return v && RANK[v.ch] >= minRank; });
      rel.sort((x, y) => verCmp(verInfo(y.tag_name), verInfo(x.tag_name)));
      const top = await newestUpdate(rel, minRank); if (!top || verCmp(verInfo(top.tag_name), cur) <= 0) return;
      const apks = (top.assets || []).filter((x) => /\.apk$/i.test(x.name));
      const abi = String(info.abi || '');
      const want = /^arm64/.test(abi) ? 'arm64' : /^armeabi/.test(abi) ? 'arm32' : 'universal';
      const apk = apks.find((x) => x.name.includes('-' + want + '.')) || apks.find((x) => x.name.includes('-universal.')) || apks[0];
      const url = apk ? apk.browser_download_url : top.html_url;
      const ver = top.tag_name.replace(/^v/i, '');
      if (lsGet('astra_upd_notified') !== ver) { lsSet('astra_upd_notified', ver); try { window.AstraNative.notifyUpdate('Phoenix Media ' + ver + ' is available', 'Open the app to update.'); } catch (e) {} }
      dlg('<div class="upg-badge">UPDATE</div><h3>New version available</h3><p class="upg-sub">Version <b>' + escapeHtml(ver) + '</b> is ready. You have ' + escapeHtml(info.version) + '.</p><div class="upg-notes">' + notesHtml(top.body) + '</div><div class="upg-btns"><button type="button" class="pill-btn upg-later">Later</button><button type="button" class="pill-btn highlight upg-go">Download</button></div>',
        (bd, close) => {
          bd.querySelector('.upg-later').onclick = close;
          bd.querySelector('.upg-go').onclick = () => { close(); astraInstall(apk ? apk.browser_download_url : '', top.html_url); };
        });
    } catch (e) {}
  }
  setTimeout(async () => { const shown = await whatsNew(); if (!shown) updatePrompt(); }, 3500);
})();
