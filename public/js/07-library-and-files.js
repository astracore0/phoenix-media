/* File details like a file manager: NEW tag, size, date and "played 3 days ago". */
function agoText(ts) {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 90) return 'just now';
  if (s < 3600) return Math.round(s / 60) + ' min ago';
  if (s < 86400) return Math.round(s / 3600) + ' h ago';
  const d = Math.round(s / 86400);
  return d === 1 ? 'yesterday' : d + ' days ago';
}
function fileChips(item) {
  const out = [];
  if (!item || prefs.listChips === false) return out;
  const m = Number(item.mtime) || 0;
  if (m && prefs.newDays > 0 && Date.now() - m < prefs.newDays * 86400000) out.push('NEW');
  if (item.size) out.push(item.size);
  if (m) { try { out.push(new Date(m).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })); } catch (e) {} }
  const h = historyCache[item.relPath] || historyCache[item.fullPath];
  if (h && Number(h.updated) > 0) out.push('Played ' + agoText(Number(h.updated)));
  return out;
}
function subLine(item) {
  const label = progressLabel(item);
  const parts = prefs.listChips === false ? [item.size, label] : [...fileChips(item), label];
  return escapeHtml(parts.filter(Boolean).join(' · '));
}

// Season column of the episode panel: every season folder of this series (one button when there is only one)
function renderEpSeasons() {
  const box = document.getElementById('epSeasons'); if (!box) return;
  box.innerHTML = '';
  const seasons = seasonSiblings();
  const here = currentPathTokens.join(' / ');
  const mk = (label, key, active) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ep-season' + (active ? ' active' : ''); b.textContent = label;
    if (key) b.onclick = () => { currentPathTokens = key.split(' / '); currentVideoList = fullLibrary[key]; renderInlinePlaylist(); renderFloatingEpisodes(); };
    box.appendChild(b);
  };
  if (seasons.length > 1) seasons.forEach((k) => mk(seasonLabel(k), k, k === here));
  else mk(seasons.length ? seasonLabel(seasons[0]) : (currentPathTokens.length ? seasonLabel(here) : 'Episodes'), null, true);
}

function renderFloatingEpisodes() {
  renderEpSeasons();
  episodesDrawerList.innerHTML = '';
  const pBtn = $("prevEpBtn"), nBtn = $("nextEpBtn");
  const activeIdx = currentVideoList.findIndex(isActiveItem);
  if (pBtn) pBtn.disabled = activeIdx <= 0;
  if (nBtn) nBtn.disabled = activeIdx < 0 || activeIdx >= currentVideoList.length - 1;
  if (currentVideoList.length === 0) {
    episodesDrawerList.innerHTML = '<div class="empty-hint">No queue active. Pick a series from dashboard!</div>';
    return;
  }
  currentVideoList.forEach((item) => {
    const row = document.createElement('div');
    const isPlaying = isActiveItem(item);
    const rel = item.relPath || item.fullPath;
    const h = historyCache[item.relPath] || historyCache[item.fullPath];
    const pct = h ? Math.min(100, Number(h.percent) || 0) : 0;
    row.className = `drawer-ep-row drawer-ep-card ${isPlaying ? 'active' : ''}`;
    row.innerHTML = `
      <div class="drawer-ep-thumb history-thumb">${(() => { const t = epCardParts(item).tag; return t ? `<span class="c1-s-chip">${escapeHtml(t)}</span>` : ''; })()}${pct > 0 ? `<div class="history-bar" style="width:${pct}%"></div>` : ''}</div>
      <div class="drawer-ep-meta">
        <div class="drawer-ep-top">
          ${isPlaying ? '<span class="watching-pill">WATCHING</span>' : ''}
          <div class="drawer-ep-title">${escapeHtml((() => { const m = parseMedia(item.name || ''); return m.ep != null ? 'Episode ' + m.ep : cleanMediaTitle(item.name); })())}</div>
        </div>
        <div class="drawer-ep-sub">${subLine(item)}</div>
      </div>`;
    row.onclick = () => {
      inspectMediaAndPlay(item.name, rel, 0);
      playerEpisodesDrawer.classList.remove('open');
      renderInlinePlaylist();
    };
    episodesDrawerList.appendChild(row);
    attachThumb(row.querySelector('.drawer-ep-thumb'), rel, 'video', item.name);
  });
}

// Episode label for a card: "S1 E3" from the file name, else "Episode N", else the cleaned name.
function epCardLabel(item) {
  const n = item.name || '';
  let m = /S(\d{1,2})\s*[ ._-]?E(?:P)?\s?(\d{1,4})/i.exec(n) || /(\d{1,2})x(\d{2,4})/i.exec(n);
  if (m) return `Episode s${+m[1]} e${+m[2]}`;
  m = /(?:episode|ep|e)\s*\.?\s*(\d{1,4})/i.exec(n) || /\s-\s(\d{1,4})(?:v\d)?(?=\s|\[|\(|$)/.exec(n);
  return m ? `Episode ${+m[1]}` : cleanMediaTitle(n);
}
// Season folders that belong to the same anime as the open folder: "Naruto / Season 1", "Naruto / Season 2" ...
function seasonSiblings() {
  if (currentPathTokens.length < 2) return [];
  const parent = currentPathTokens.slice(0, -1).join(' / ');
  return Object.keys(fullLibrary).filter((k) => k.split(' / ').slice(0, -1).join(' / ') === parent && k.split(' / ').length === currentPathTokens.length)
    .sort((x, y) => x.localeCompare(y, undefined, { numeric: true }));
}
function seasonLabel(key) {
  const last = key.split(' / ').pop();
  const m = /^(?:s|season)\s*0*(\d+)$/i.exec(last.trim());
  return m ? `Season ${m[1]}` : last;
}
var IC_FILM = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="18" rx="3"/><path d="M7 3v18M17 3v18M2 9h5M17 9h5M2 15h5M17 15h5"/></svg>';
var IC_SEASON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
function updatePlayerEmptyState() {
  const w = $('playerWrapper');
  if (w) w.classList.toggle('no-video', !activeVideoPath);
}
// "The Eminence in Shadow / The Eminence in Shadow S01" -> { name: "The Eminence in Shadow", label: "Season 1" }
function seasonInfo(key) {
  const tokens = key.split(' / '), last = tokens[tokens.length - 1] || '';
  const m = /(?:season|\bs)[\s._-]*0*(\d{1,2})\b/i.exec(last);
  return { name: tokens[0] || last, label: m ? `Season ${+m[1]}` : last };
}
// Card text: title, plus S1E2 only when the file name really has it ("E5" when only the episode is known)
function epCardParts(item) {
  const p = parseMedia(item.name || '');
  const z = (n) => String(n).padStart(2, '0');
  const tag = p.ep == null ? '' : (p.season != null ? `S${z(p.season)}E${z(p.ep)}` : `E${z(p.ep)}`);
  return { title: p.title || cleanMediaTitle(item.name), tag };
}
function renderInlinePlaylist() {
  updatePlayerEmptyState();
  playerInlinePlaylist.innerHTML = '';
  const seasonSlot = $('playerSeasons'); seasonSlot.innerHTML = '';
  if (currentVideoList.length === 0) {
    playerInlinePlaylist.innerHTML = '<div class="empty-hint">Select a series to view episodes</div>';
    return;
  }
  const n = currentVideoList.length;
  playerShelfTitle.innerHTML = IC_FILM + '<span></span><small></small>';
  playerShelfTitle.querySelector('span').textContent = curSeriesName() || 'Active Queue';
  playerShelfTitle.querySelector('small').textContent = `${n} ${n === 1 ? 'video' : 'videos'}`;

  // Season boxes: series name (bigger) over "Season N" (smaller), scrolling sideways
  const seasons = seasonSiblings();
  if (seasons.length > 0) {
    const row = document.createElement('div'); row.className = 'season-row';
    const here = currentPathTokens.join(' / ');
    seasons.forEach((k) => {
      const info = seasonInfo(k);
      const bt = document.createElement('button');
      bt.className = 'season-box' + (k === here ? ' active' : '');
      bt.innerHTML = '<span class="sb-name"></span><span class="sb-sub">' + IC_SEASON + '<span></span></span>';
      bt.querySelector('.sb-name').textContent = info.name;
      bt.querySelector('.sb-sub span').textContent = info.label;
      bt.title = `${info.name} \u00b7 ${info.label}`;
      bt.onclick = () => { currentPathTokens = k.split(' / '); currentVideoList = fullLibrary[k]; renderInlinePlaylist(); renderFloatingEpisodes(); };
      row.appendChild(bt);
    });
    seasonSlot.appendChild(row);
    const on = row.querySelector('.active'); if (on) requestAnimationFrame(() => { row.scrollLeft = Math.max(0, on.offsetLeft - 16); });
  }

  const list = document.createElement('div');
  list.className = 'q-list q-v';
  currentVideoList.forEach((item) => {
    const isPlaying = isActiveItem(item);
    const rel = item.relPath || item.fullPath;
    const { title, tag } = formatCardHeader(item);
    const desc = getCardDescription(item);
    const card = document.createElement('div');
    card.className = `q-card bordered-media-card${isPlaying ? ' playing' : ''}`;
    card.innerHTML = `
      <div class="q-thumb history-thumb">${tag ? `<span class="c1-s-chip">${escapeHtml(tag)}</span>` : ''}${isPlaying ? '<span class="q-now"><i></i><i></i><i></i>Playing</span>' : ''}</div>
      <div class="media-card-body">
        <div class="q-name"><span class="q-title"></span></div>
        <div class="media-card-desc"></div>
      </div>`;
    { const pm = parseMedia(item.name || ''); card.querySelector('.q-title').textContent = pm.ep != null ? 'Episode ' + pm.ep : title; }
    card.querySelector('.media-card-desc').textContent = desc;
    card.title = cleanMediaTitle(item.name);
    card.onclick = () => { inspectMediaAndPlay(item.name, rel, 0); renderInlinePlaylist(); };
    bindHoldVideoInfo(card, item, currentPathTokens.join(" / "));
    list.appendChild(card);
    attachThumb(card.querySelector('.q-thumb'), rel, 'video', item.name);
  });
  playerInlinePlaylist.appendChild(list);
}

/* ------------------------------------------------------------------ */
/* Subtitle file picker                                                */
/* ------------------------------------------------------------------ */
function playingFolder() {
  const p = activeVideoPath || ''; const i = p.lastIndexOf('/');
  if (i <= 0) return '';
  const d = p.slice(0, i);
  return d.startsWith('/') ? d : (libraryRoot ? libraryRoot.replace(/\/$/, '') + '/' + d : '');
}
async function openSubFolderPicker(dir = '') {
  const modal = $('subPickerModal');
  // In fullscreen the player covers the page: the picker must live inside the fullscreen element to be seen.
  const host = toastHost();
  if (modal.parentNode !== host) host.appendChild(modal);
  modal.style.zIndex = host === document.body ? '' : '700';
  try { closePanels(); } catch (e) {}
  modal.style.pointerEvents = 'auto';
  modal.classList.add('open');
  const list = $('subPickerList');
  try {
    const targetDir = dir || playingFolder() || currentBrowsingDir || '';
    const res = await fetch(`/api/storage/explore?dir=${encodeURIComponent(targetDir)}`);
    const data = await res.json();
    if (!res.ok || !data.folders) throw new Error(data.error || 'Cannot read folder');
    if (subPickerPathInputField) subPickerPathInputField.value = data.current;
    list.innerHTML = '';

    const upRow = document.createElement('div');
    upRow.className = 'explorer-row';
    upRow.innerHTML = '<div class="row-left"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg><div class="row-title">Parent folder</div></div><span class="row-badge">Up</span>';
    upRow.onclick = () => openSubFolderPicker(data.parent || data.current);
    list.appendChild(upRow);

    data.folders.forEach((f) => {
      const row = document.createElement('div');
      row.className = 'explorer-row';
      row.innerHTML = `<div class="row-left"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#ff8a3d" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg><div class="row-title">${escapeHtml(f.name)}</div></div><span class="row-badge">Open</span>`;
      row.onclick = () => openSubFolderPicker(f.fullPath);
      list.appendChild(row);
    });

    if (!data.files.some((f) => f.type === 'sub') && !data.folders.length) { const e = document.createElement('div'); e.className = 'empty-hint'; e.textContent = 'No subtitle files in this folder'; list.appendChild(e); }
    data.files.filter((f) => f.type === 'sub').forEach((f) => {
      const row = document.createElement('div');
      row.className = 'explorer-row';
      row.innerHTML = `<div class="row-left"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 12h4M13 12h5M6 15.5h7"/></svg><div class="row-title">${escapeHtml(f.name)}${f.size ? `<small class="row-sub">${escapeHtml(f.size)}</small>` : ''}</div></div><span class="row-badge">Select</span>`;
      row.onclick = () => {
        addExternalSubtitle(f.name, f.fullPath);
        $('subPickerModal').classList.remove('open');
      };
      list.appendChild(row);
    });
  } catch (e) {
    list.innerHTML = `<div class="empty-hint">${escapeHtml(e.message || 'Cannot read folder')}</div>`;
  }
}

$('btnAttachSubtitleFolder').onclick = () => $('btnOpenSubPickerModal').click();
/* In fullscreen the folder picker can hide behind the player, so use the phone's own file chooser there */
(function () {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.srt,.vtt,.ass,.ssa,text/*,application/x-subrip'; inp.style.display = 'none'; document.body.appendChild(inp);
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; inp.value = ''; if (!f) return;
    try {
      const text = await f.text();
      const r = await fetch('/api/subs/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: f.name, text }) });
      const d = await r.json(); if (!r.ok || !d.path) throw new Error(d.error || 'Could not read the file');
      addExternalSubtitle(d.name || f.name, d.path); showToast({ title: 'Subtitle added', sub: f.name }, 2500, 'ok');
    } catch (e) { showToast(e.message || 'Could not add the subtitle', 3500); }
  };
  const inFs = () => !!(fakeFs || (document.fullscreenElement && document.fullscreenElement !== document.documentElement));
  $('btnOpenSubPickerModal').onclick = () => { if (inFs()) { try { closePanels(); } catch (e) {} inp.click(); } else openSubFolderPicker(); };
})();
['pointerdown', 'click', 'touchstart'].forEach((t) => $('subPickerModal').addEventListener(t, (e) => e.stopPropagation()));
$('closeSubPickerModalBtn').onclick = () => $('subPickerModal').classList.remove('open');

if (btnGoSubPickerInput && subPickerPathInputField) {
  btnGoSubPickerInput.onclick = () => {
    const p = subPickerPathInputField.value.trim();
    if (p) openSubFolderPicker(p);
  };
  subPickerPathInputField.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const p = subPickerPathInputField.value.trim();
      if (p) openSubFolderPicker(p);
    }
  });
}

/* ------------------------------------------------------------------ */
/* Folder explorer                                                     */
/* ------------------------------------------------------------------ */
let fmData = null;
const FM_IC = {
  folder: '<svg class="fm-ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ff8a3d" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
  video: '<svg class="fm-ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><polygon points="10 9 16 12 10 15 10 9" fill="#a78bfa"/></svg>',
  sub: '<svg class="fm-ic" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M6 12h4M13 12h5M6 15.5h7"/></svg>',
  chev: '<svg class="fm-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 6 15 12 9 18"/></svg>'
};
const fmHidden = () => { try { return localStorage.getItem('astra_show_hidden') === '1'; } catch (e) { return false; } };
function fmNameHtml(name) {
  const i = name.lastIndexOf('.');
  const a = i > 0 && name.length - i <= 6 ? name.slice(0, i) : name, b = a === name ? '' : name.slice(i);
  return `<span class="fn-a">${escapeHtml(a)}</span><span class="fn-b">${escapeHtml(b)}</span>`;
}
// NEW badge for playlists: "NEW" when every video in it is new, "NEW 3" when some videos were added recently
function newBadgeText(mtimes, total) {
  if (!prefs.newDays || prefs.newDays <= 0 || !mtimes || !mtimes.length) return '';
  const lim = Date.now() - prefs.newDays * 86400000;
  const n = mtimes.filter((m) => Number(m) > lim).length;
  if (!n) return '';
  return n >= (total || mtimes.length) ? 'NEW' : 'NEW ' + n;
}
function fmCounts(c) {
  if (!c) return '';
  const p = [];
  if (c.nf) p.push(c.nf + (c.nf === 1 ? ' folder' : ' folders'));
  if (c.nv) p.push(c.nv + (c.nv === 1 ? ' video' : ' videos'));
  if (c.ns) p.push(c.ns + (c.ns === 1 ? ' subtitle' : ' subtitles'));
  const nb = newBadgeText(c.mt, c.nv);
  return (nb ? `<b class="fm-new">${nb}</b>` : '') + (p.length ? p.join(' \u00b7 ') : 'Empty');
}
let fmSearchRes = null, fmSearchTimer = 0, fmSearchSeq = 0;
function fmPermCard() {
  try { if (!(window.AstraNative && AstraNative.hasStorage) || AstraNative.hasStorage()) return ''; } catch (e) { return ''; }
  return '<div class="fm-perm"><b>Storage access is off</b><span>Phoenix Media needs "All files access" to show your videos and folders.</span><button type="button" class="pill-btn highlight" id="fmGrant">Grant permission</button></div>';
}
function fmBindPerm(container) { const b = container.querySelector('#fmGrant'); if (b) b.onclick = () => { try { AstraNative.grantStorage(); } catch (e) {} }; }
function renderExplorer() {
  const container = $('explorerContent'); if (!fmData) return;
  const qq = ($('fmSearch').value || '').trim().toLowerCase();
  if (qq.length >= 2 && fmSearchRes && fmSearchRes.q === qq) { renderSearchResults(container, fmSearchRes.data); return; }
  const data = fmData, q = ($('fmSearch').value || '').trim().toLowerCase(), showHid = fmHidden();
  const ok = (n) => (showHid || !n.startsWith('.')) && (!q || n.toLowerCase().includes(q));
  const folders = data.folders.filter((f) => ok(f.name)), files = data.files.filter((f) => ok(f.name));
  const videosHere = data.files.filter((f) => f.type === 'video');
  container.innerHTML = '';
  folders.forEach((f) => {
    const row = document.createElement('div');
    row.className = 'explorer-row fm-row';
    row.innerHTML = `${FM_IC.folder}<div class="fm-main"><div class="fm-name">${fmNameHtml(f.name).replace('class="fn-a"', 'class="fn-a full"')}</div><div class="fm-meta">${fmCounts(f.counts)}</div></div>${FM_IC.chev}`;
    row.onclick = () => { $('fmSearch').value = ''; fmSearchRes = null; exploreFolder(f.fullPath); };
    container.appendChild(row);
  });
  files.forEach((f) => {
    const isVid = f.type === 'video';
    const row = document.createElement('div');
    row.className = 'explorer-row fm-row';
    const ext = (f.name.includes('.') ? f.name.split('.').pop() : '').toUpperCase();
    const m = Number(f.mtime) || 0;
    const isNew = m && prefs.newDays > 0 && Date.now() - m < prefs.newDays * 86400000;
    const h = isVid ? (historyCache[f.relPath] || historyCache[f.fullPath]) : null;
    const meta = [];
    if (f.size) meta.push('Size: ' + escapeHtml(f.size));
    if (m) { try { meta.push(new Date(m).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })); } catch (e) {} }
    if (ext) meta.push(ext);
    if (h && Number(h.updated) > 0) meta.push('Played ' + agoText(Number(h.updated)));
    row.innerHTML = `${isVid ? FM_IC.video : FM_IC.sub}<div class="fm-main"><div class="fm-name">${fmNameHtml(f.name)}</div><div class="fm-meta">${isNew ? '<b class="fm-new">NEW</b>' : ''}${meta.join(' · ')}</div></div>`;
    row.onclick = () => {
      if (isVid) playFromExplorer(f, videosHere, data.current);
      else { addExternalSubtitle(f.name, f.fullPath); showToast(`Subtitle attached: ${f.name}`, 2000); }
    };
    if (isVid) bindHoldVideoInfo(row, f, data.current);
    container.appendChild(row);
  });
  if (!folders.length && !files.length) container.innerHTML = `<div class="empty-hint">${q ? 'Nothing matches your search' : 'No folders, videos or subtitles here'}</div>`;
  const pc = fmPermCard(); if (pc) { container.insertAdjacentHTML('afterbegin', pc); fmBindPerm(container); }
}
function renderSearchResults(container, d) {
  container.innerHTML = '';
  const hid = fmHidden(); const folders = d.folders || [], files = d.files || [];
  const where = (pth) => escapeHtml(String(pth || '').replace(/^\/storage\/emulated\/0\/?/, '') || 'Phone storage');
  folders.forEach((f) => {
    const row = document.createElement('div'); row.className = 'explorer-row fm-row';
    row.innerHTML = `${FM_IC.folder}<div class="fm-main"><div class="fm-name">${fmNameHtml(f.name).replace('class="fn-a"', 'class="fn-a full"')}</div><div class="fm-meta">${fmCounts(f.counts)}</div><div class="fm-meta fm-where">in ${where(f.parent)}</div></div>${FM_IC.chev}`;
    row.onclick = () => { $('fmSearch').value = ''; fmSearchRes = null; exploreFolder(f.fullPath); };
    container.appendChild(row);
  });
  files.forEach((f) => {
    const isVid = f.type === 'video'; const row = document.createElement('div'); row.className = 'explorer-row fm-row';
    row.innerHTML = `${isVid ? FM_IC.video : FM_IC.sub}<div class="fm-main"><div class="fm-name">${fmNameHtml(f.name)}</div><div class="fm-meta">${escapeHtml(f.size || '')}</div><div class="fm-meta fm-where">in ${where(f.parent)}</div></div>`;
    row.onclick = () => {
      if (isVid) { playFromExplorer(f, [f], f.parent); }
      else { addExternalSubtitle(f.name, f.fullPath); showToast(`Subtitle attached: ${f.name}`, 2000); }
    };
    if (isVid) bindHoldVideoInfo(row, f, f.parent);
    container.appendChild(row);
  });
  if (!folders.length && !files.length) container.innerHTML = '<div class="empty-hint">Nothing found in the whole storage</div>';
  else container.insertAdjacentHTML('afterbegin', `<div class="fm-found">${folders.length} folders \u00b7 ${files.length} files found in all storage</div>`);
}
function fmRunSearch() {
  const q = ($('fmSearch').value || '').trim().toLowerCase();
  clearTimeout(fmSearchTimer);
  if (q.length < 2) { fmSearchRes = null; renderExplorer(); return; }
  fmSearchTimer = setTimeout(async () => {
    const seq = ++fmSearchSeq;
    try {
      const r = await fetch(`/api/storage/search?q=${encodeURIComponent(q)}&hidden=${fmHidden() ? 1 : 0}`);
      const d = await r.json();
      if (seq !== fmSearchSeq || ($('fmSearch').value || '').trim().toLowerCase() !== q) return;
      fmSearchRes = { q, data: d }; renderExplorer();
    } catch (e) {}
  }, 350);
}
/* Shadow copy of folder listings: a folder opens at once from the last saved listing (with its "updated" time),
   then the phone looks again in the background and only redraws when something changed. */
const FM_CACHE_KEY = 'astra_fm_cache_v1', FM_CACHE_MAX = 40;
function fmCacheAll() { try { return JSON.parse(localStorage.getItem(FM_CACHE_KEY) || '{}') || {}; } catch (e) { return {}; } }
function fmCacheGet(dir) { const e = fmCacheAll()[dir || '']; return e && e.data ? e : null; }
function fmCachePut(dir, data) {
  const all = fmCacheAll();
  all[dir || ''] = { t: Date.now(), data };
  const keys = Object.keys(all);
  if (keys.length > FM_CACHE_MAX) keys.sort((x, y) => all[x].t - all[y].t).slice(0, keys.length - FM_CACHE_MAX).forEach((k) => { delete all[k]; });
  for (let i = 0; i < 6; i++) {   // storage full: drop the oldest listing and retry
    try { localStorage.setItem(FM_CACHE_KEY, JSON.stringify(all)); return; } catch (e) {
      const k = Object.keys(all).sort((x, y) => all[x].t - all[y].t)[0]; if (!k) return; delete all[k];
    }
  }
}
function fmAgo(t) {
  const m = Math.floor((Date.now() - t) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return m + ' min ago';
  const h = Math.floor(m / 60); if (h < 24) return h + ' h ago';
  return Math.floor(h / 24) + ' d ago';
}
let fmSeq = 0;
function fmStamp(txt, busy) {
  const el = $('fmStamp'); if (!el) return;
  el.textContent = txt; el.classList.toggle('busy', !!busy); el.hidden = !txt;
}
function fmApply(data) {
  currentBrowsingDir = data.current;
  currentParentDir = data.parent || '';
  if (storagePathInputField) storagePathInputField.value = data.current;
  $('fmCrumb').textContent = data.current;
  fmData = data;
  renderExplorer();
}
async function exploreFolder(dirPath = '') {
  const container = $('explorerContent');
  const targetDir = dirPath || currentBrowsingDir || '';
  const seq = ++fmSeq;
  const cached = fmCacheGet(targetDir);
  if (cached) { fmApply(cached.data); fmStamp('Updated ' + fmAgo(cached.t) + ' \u00b7 checking for new files...', true); }
  else { fmData = null; container.innerHTML = '<div class="fm-loading"><i></i><span>Loading files...</span></div>'; fmStamp('', false); }
  try {
    const res = await fetch(`/api/storage/explore?dir=${encodeURIComponent(targetDir)}`);
    const data = await res.json();
    if (seq !== fmSeq) return;   // another folder was opened meanwhile
    if (!res.ok || !data.folders) throw new Error(data.error || 'Cannot read folder');
    const same = cached && JSON.stringify(cached.data) === JSON.stringify(data);
    fmCachePut(targetDir, data); if (data.current && data.current !== targetDir) fmCachePut(data.current, data);
    if (!same) fmApply(data); else { currentBrowsingDir = data.current; currentParentDir = data.parent || ''; }
    fmStamp('Updated just now', false);
  } catch (e) {
    if (seq !== fmSeq) return;
    if (cached) { fmStamp('Showing saved list \u00b7 updated ' + fmAgo(cached.t) + ' (could not refresh)', false); return; }
    fmData = null; fmStamp('', false);
    container.innerHTML = fmPermCard() + `<div class="empty-hint">${escapeHtml(e.message || 'Cannot read folder')}</div>`;
    fmBindPerm(container);
  }
}
{
  const sb = $('fmShowHidden');
  const paint = () => { sb.setAttribute('aria-pressed', fmHidden() ? 'true' : 'false'); sb.classList.toggle('on', fmHidden()); };
  paint();
  sb.onclick = () => { try { localStorage.setItem('astra_show_hidden', fmHidden() ? '0' : '1'); } catch (e) {} paint(); renderExplorer(); };
  $('fmSearch').addEventListener('input', () => { renderExplorer(); fmRunSearch(); });
}

function playFromExplorer(file, videosHere, folderPath) {
  // Prefer the library entry (keeps one history key per episode and the proper series queue).
  const folder = findFolderForPath(file.fullPath);
  if (folder !== null) {
    currentPathTokens = folder === 'Anime Root' ? [] : folder.split(' / ');
    currentVideoList = fullLibrary[folder];
    const item = currentVideoList.find((v) => v.fullPath === file.fullPath);
    inspectMediaAndPlay(item.name, item.relPath || item.fullPath, 0);
  } else {
    currentPathTokens = [folderPath.split('/').filter(Boolean).pop() || 'Storage'];
    currentVideoList = videosHere.map((v) => ({ name: v.name, relPath: v.fullPath, fullPath: v.fullPath, size: '' }));
    inspectMediaAndPlay(file.name, file.fullPath, 0);
  }
  navigateTo('player');
}

if (btnGoPathInput && storagePathInputField) {
  btnGoPathInput.onclick = () => {
    const p = storagePathInputField.value.trim();
    if (p) exploreFolder(p);
  };
  storagePathInputField.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const p = storagePathInputField.value.trim();
      if (p) exploreFolder(p);
    }
  });
}

$('btnStorageGoParent').onclick = () => {
  if (currentParentDir && currentParentDir !== currentBrowsingDir) {
    exploreFolder(currentParentDir);
  } else if (currentBrowsingDir) {
    const parts = currentBrowsingDir.split('/').filter(Boolean);
    parts.pop();
    exploreFolder('/' + parts.join('/'));
  }
};

$('btnSetAsMediaRoot').onclick = async () => {
  if (!currentBrowsingDir) return;
  try {
    const res = await fetch('/api/settings/root', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPath: currentBrowsingDir })
    });
    const data = await res.json();
    if (data.success) {
      libraryRoot = data.root;
      fullLibrary = data.library || {};
      await loadCustomThumbs();
      renderDashboard();
      renderHistory();
      const eps = Object.values(fullLibrary).reduce((n, list) => n + list.length, 0);
      showToast(`Media root set — ${eps} episode${eps === 1 ? '' : 's'} found`);
    } else {
      showToast(data.message || 'Could not set media root');
    }
  } catch (e) {
    showToast('Could not reach the server');
  }
};

$('btnPickFolderBrowse').onclick = () => {
  exploreFolder(libraryRoot || currentBrowsingDir || '');
  navigateTo('library');
};

/* ------------------------------------------------------------------ */
/* Hardware telemetry (1.5s pulse + Linear/Raycast style HUD graph)   */
/* ------------------------------------------------------------------ */
const ramDataPoints = new Array(32).fill(0);
if ($('fmStamp')) $('fmStamp').onclick = () => exploreFolder(currentBrowsingDir || '');
