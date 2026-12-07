/* LEGACY STUBS (never called, referenced a removed hidden view) - disabled
// Save last played video state on play / timeupdate
function saveLastPlayedState(file, time, title) {
  try {
    localStorage.setItem('astra_last_file', file);
    localStorage.setItem('astra_last_time', time);
    localStorage.setItem('astra_last_title', title);
  } catch (e) {}
}

// Restore last played video on page load if available
window.addEventListener('DOMContentLoaded', () => {
  try {
    const lastFile = localStorage.getItem('astra_last_file');
    const lastTime = localStorage.getItem('astra_last_time');
    if (lastFile && typeof loadVideo === 'function' && !window.location.hash.includes('play=')) {
      // Optional: auto load last video or prepare player state
      console.log("Restoring last played state for:", lastFile);
    }
  } catch (e) {}
});


// Persistent Player State Across Reloads and Hash Changes
function saveActivePlayerState(file, title, time, season, episode) {
  try {
    localStorage.setItem('astra_active_file', file || '');
    localStorage.setItem('astra_active_title', title || '');
    localStorage.setItem('astra_active_time', time || 0);
    localStorage.setItem('astra_active_season', season || '');
  } catch(e) {}
}

window.addEventListener('load', () => {
  try {
    const savedFile = localStorage.getItem('astra_active_file');
    const savedTime = localStorage.getItem('astra_active_time');
    if (savedFile && window.location.hash.includes('player') && typeof loadVideo === 'function') {
      // Restore if returning to player
      console.log("Restoring active player state for:", savedFile);
    }
  } catch(e) {}
});


// Playlist Detail View Controller
function openPlaylistView(playlistData) {
  const homeView = document.getElementById('home-view') || document.querySelector('.home-container');
  const playerView = document.getElementById('player-view') || document.querySelector('.player-container');
  const playlistView = document.getElementById('playlist-view');

  if (homeView) homeView.style.display = 'none';
  if (playerView) playerView.style.display = 'none';
  if (playlistView) playlistView.style.display = 'block';

  // Populate Header
  document.getElementById('pl-title').textContent = playlistData.name || 'Unknown Anime';
  if (playlistData.thumbnail) {
    document.getElementById('pl-thumbnail').src = playlistData.thumbnail;
  }

  // Setup Season Tabs & Episodes Grid logic here
  console.log("Opened playlist overview for:", playlistData.name);
}

document.addEventListener('click', (e) => {
  const card = e.target.closest('.playlist-card, .anime-card');
  if (card && typeof openPlaylistView === 'function') {
    // Intercept default direct play and open overview instead
    // e.preventDefault();
    // openPlaylistView({ name: card.dataset.title, thumbnail: card.querySelector('img')?.src });
  }
});


// Hide/Show View Controller
function showView(viewName) {
  const homeView = document.getElementById('home-view') || document.querySelector('.home-container');
  const playerView = document.getElementById('player-view') || document.getElementById('player') || document.querySelector('.player-container');
  const overviewView = document.getElementById('playlist-view') || document.getElementById('overview');

  // Default states
  if (homeView) homeView.style.display = 'none';
  if (playerView) playerView.style.display = 'none';
  if (overviewView) overviewView.style.display = 'none';

  if (viewName === 'home' && homeView) {
    homeView.style.display = 'block';
  } else if (viewName === 'player' && playerView) {
    playerView.style.display = 'block';
  } else if (viewName === 'overview' && overviewView) {
    overviewView.style.display = 'block';
  }
}


// Dedicated Playlist Overview Controller
function openPlaylistOverview(folderName, episodes) {
  console.log("Opening playlist overview for:", folderName);
  const overviewView = document.getElementById('playlist-view');
  if (overviewView) {
    overviewView.style.display = 'block';
  } else {
    alert("Playlist view container missing!");
    return;
  }

  const titleEl = document.getElementById('pl-title');
  const thumbEl = document.getElementById('pl-thumbnail');
  const gridEl = document.getElementById('pl-episodes-grid');

  if (titleEl) titleEl.textContent = folderName;
  
  const firstEp = episodes && episodes[0];
  if (firstEp && thumbEl && typeof attachThumb === 'function') {
    attachThumb(thumbEl, firstEp.relPath || firstEp.fullPath, 'series', folderName);
  }

  if (gridEl && episodes) {
    gridEl.innerHTML = '';
    episodes.forEach((ep) => {
      const epCard = document.createElement('div');
      epCard.style.cssText = "background: #1f2937; padding: 10px; border-radius: 8px; cursor: pointer;";
      const { title } = formatCardHeader(ep.name);
      epCard.innerHTML = `<div style="font-size: 13px; color: #fff; font-weight: 500;">${title}</div>`;
      epCard.onclick = () => {
        if (overviewView) overviewView.style.display = 'none';
        if (typeof inspectMediaAndPlay === 'function') {
          inspectMediaAndPlay(ep.name, ep.relPath || ep.fullPath, 0);
        }
      };
      gridEl.appendChild(epCard);
    });
  }

  const backBtn = document.getElementById('back-to-home');
  if (backBtn) {
    backBtn.onclick = () => {
      if (overviewView) overviewView.style.display = 'none';
    };
  }
}
*/
/* ===== Quality tab (only while a 10-bit / HEVC video is being converted live) + one-line reverb dropdown ===== */
(function () {
  try {
    const QOPTS = [
      ['auto', 'Auto', 'adapts to your phone'],
      ['uhd', '4K', '2160p · very heavy'],
      ['qhd', '2K', '1440p · heavy'],
      ['mb5', '1080p 5 Mbps', 'best quality at 5 Mbps'],
      ['fhd', '1080p', 'heavy'],
      ['balanced', '720p', 'balanced'],
      ['fast', '480p', 'fast'],
      ['low', '360p', 'lightest']
    ];
    const LBL = { low: '360p', fast: '480p', balanced: '720p', quality: '720p+', mb5: '1080p·5M', fhd: '1080p', qhd: '2K', uhd: '4K' };
    const tabBtn = $('tabBtnQuality'), list = $('qList'), now = $('qNow'), sel = $('prefQuality');
    if (!tabBtn || !list || !sel) return;
    QOPTS.forEach(([k, name, sub]) => {
      const b = document.createElement('div'); b.className = 'opt-row'; b.dataset.q = k;
      b.innerHTML = '<span class="sub-name"></span><span class="qsub"></span>';
      b.firstChild.textContent = name; b.lastChild.textContent = sub;
      b.onclick = () => {
        sel.value = k;
        sel.dispatchEvent(new Event('change', { bubbles: true }));   // saves, asks for heavy ones, restarts the stream
        paint();
        setTimeout(paint, 400);
      };
      list.appendChild(b);
    });
    function paint() {
      const cur = prefs.quality === 'quality' ? 'balanced' : prefs.quality;
      list.querySelectorAll('.opt-row').forEach((r) => r.classList.toggle('selected', r.dataset.q === cur));
      let q = ''; try { q = effectiveQuality(); } catch (e) {}
      now.textContent = q ? 'Now: ' + (LBL[q] || q) : '';
    }
    function sync() {
      const show = !!(isTranscodingMode && isCurrentFile10Bit);
      if (tabBtn.style.display !== (show ? '' : 'none')) {
        tabBtn.style.display = show ? '' : 'none';
        if (!show && tabBtn.classList.contains('active')) {
          const f = document.querySelector('.modal-tabs .tab-btn[data-target="tabFilters"]'); if (f) f.click();
        }
      }
      if (show) paint();
    }
    sel.addEventListener('change', () => setTimeout(paint, 300));
    setInterval(sync, 600);
    sync(); paint();
  } catch (e) { console.warn('quality tab', e); }
})();


/* App name: you can rename "Phoenix Media" (top bar, page title, welcome text). Saved on this device. */
(function () {
  const KEY = 'astra_appname', DEF = 'Phoenix Media';
  const get = () => { try { return (localStorage.getItem(KEY) || '').trim() || DEF; } catch (e) { return DEF; } };
  function apply() {
    const name = get(), w = name.split(/\s+/), last = w.length > 1 ? w.pop() : '', first = w.join(' ');
    document.title = name;
    document.querySelectorAll('.logo-text').forEach((el) => {
      el.textContent = first.toUpperCase() + (last ? ' ' : '');
      if (last) { const sp = document.createElement('span'); sp.textContent = last.toUpperCase(); el.appendChild(sp); }
    });
    const pn = document.getElementById('setProfName'), av = document.getElementById('setAv'); if (pn) pn.textContent = name; if (av) av.textContent = name.charAt(0).toUpperCase();
    const wl = document.querySelector('.c1-welcome'); if (wl) wl.textContent = 'Welcome back to ' + (name === DEF ? 'Phoenix' : name);
  }
  const inp = document.getElementById('prefAppName'), rst = document.getElementById('prefAppNameReset');
  if (inp) { inp.value = get() === DEF ? '' : get(); inp.addEventListener('input', () => { try { localStorage.setItem(KEY, inp.value.trim()); } catch (e) {} apply(); }); }
  const ic = document.getElementById('prefAppNameIcon');
  if (ic) ic.onclick = () => { if (window.AstraNative && AstraNative.pinShortcut) AstraNative.pinShortcut(get()); else showToast('Only available in the app', 2500); };
  if (rst) rst.onclick = () => { try { localStorage.removeItem(KEY); } catch (e) {} if (inp) inp.value = ''; apply(); };
  apply();
})();


/* Center Previous / Play-Pause / Next: shown and hidden together with the other controls. */
(function () {
  const c = $('centerOverlay'), cp = $('cPlayBtn'), pv = $('cPrevBtn'), nx = $('cNextBtn');
  if (!c || !cp) return;
  cp.onclick = () => { if (isScreenLocked) return; playBtn.onclick(); };
  pv.onclick = () => { if (!isScreenLocked) playAdjacentEpisode(-1); };
  nx.onclick = () => { if (!isScreenLocked) playAdjacentEpisode(1); };
  const sync = () => {
    const playing = playBtn.classList.contains('playing');
    c.classList.toggle('hidden', isScreenLocked || (playing && bottomOverlay.classList.contains('hidden')));   // paused: the three buttons stay visible
    cp.classList.toggle('playing', playBtn.classList.contains('playing'));
  };
  new MutationObserver(sync).observe(bottomOverlay, { attributes: true, attributeFilter: ['class'] });
  new MutationObserver(sync).observe(playBtn, { attributes: true, attributeFilter: ['class'] });
  setInterval(sync, 400);
  sync();
})();


/* Fullscreen / landscape: keep the page from scrolling so the player never ends up half off screen. */
(function () {
  const root = document.documentElement;
  const inPlayer = () => !!document.fullscreenElement || document.body.classList.contains('fake-fs-on') ||
    (!window.AstraNative && window.innerWidth > window.innerHeight && !playerWrapper.classList.contains('no-video') && video && !video.paused);
  let locked = false;
  function sync() {
    const on = inPlayer();
    if (on === locked) return;
    locked = on;
    root.classList.toggle('player-locked', on);
    try { if (typeof applyFill === 'function') applyFill(); } catch (e) {}
    try { if (window.AstraNative && AstraNative.playerFs) AstraNative.playerFs(on); } catch (e) {}
    if (on) { window.scrollTo(0, 0); try { playerWrapper.scrollIntoView({ block: 'start' }); } catch (e) {} }
  }
  window.addEventListener('scroll', () => { if (locked) window.scrollTo(0, 0); }, { passive: true });
  window.addEventListener('resize', sync);
  document.addEventListener('fullscreenchange', sync);
  new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  setInterval(sync, 700);
})();

/* ===== Settings: offline speech models + where files are saved (app) ===== */
(function () {
  const LANG = { en: 'English', ja: 'Japanese', hi: 'Hindi', zh: 'Chinese', ko: 'Korean', ru: 'Russian', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', pt: 'Portuguese', tr: 'Turkish', uk: 'Ukrainian', 'whisper-tiny': 'Whisper Tiny (all languages)', 'whisper-base': 'Whisper Base (all languages)' };
  const list = $('modelsList'), loc = $('locList');
  if (!list || !loc) return;
  const mb = (b) => b >= 1073741824 ? (b / 1073741824).toFixed(2) + ' GB' : Math.max(0.1, b / 1048576).toFixed(b < 10485760 ? 1 : 0) + ' MB';
  const post = (u, body) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) }).then((r) => r.json());
  let timer = null;
  const mSel = $('modelSel'), mBtn = $('modelBtn'), mNote = $('modelNote'), mBar = $('modelBar');
  const IC_DL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
  const IC_DEL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>';
  const IC_X = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  let models = [], selKey = 'en';
  try { selKey = localStorage.getItem('astra_model_sel') || 'en'; } catch (e) {}
  function paintModel() {
    const m = models.find((x) => x.key === selKey);
    if (!m) { mBtn.style.display = 'none'; mNote.textContent = ''; mBar.hidden = true; return; }
    mBtn.style.display = '';
    const busy = m.state === 'downloading';
    mBtn.dataset.act = busy ? 'cancel' : m.installed ? 'delete' : 'download';
    mBtn.className = 'pill-btn sub-act ' + (m.installed && !busy ? 'danger' : busy ? '' : 'highlight');
    mBtn.innerHTML = busy ? IC_X + 'Cancel' : m.installed ? IC_DEL + 'Delete' : IC_DL + 'Download';
    mBar.hidden = !busy; if (busy) mBar.firstElementChild.style.width = (m.pct || 0) + '%';
    mNote.className = 'sub-note' + (m.state === 'error' ? ' bad' : '');
    mNote.textContent = busy ? 'Downloading ' + (m.pct || 0) + '%' : m.state === 'error' ? (m.msg || 'Download failed') : m.installed ? 'Installed · ' + mb(m.bytes || 0) : 'Not downloaded · about ' + m.sizeMB + ' MB';
  }
  async function renderModels() {
    if (!window.AstraNative || !mSel) return;
    let data; try { data = await (await fetch('/api/ai/models')).json(); } catch (e) { return; }
    models = data.models || [];
    if (!models.some((m) => m.key === selKey) && models.length) selKey = models[0].key;
    mSel.innerHTML = models.map((m) => `<option value="${m.key}"${m.installed ? ' data-ok="1"' : ''}>${LANG[m.key] || m.key}</option>`).join('');
    mSel.value = selKey;
    paintModel();
    clearTimeout(timer);
    if (models.some((m) => m.state === 'downloading')) timer = setTimeout(renderModels, 900);
    else if (window.astraEngineReload) astraEngineReload();
  }
  if (mSel) mSel.addEventListener('change', () => { selKey = mSel.value; try { localStorage.setItem('astra_model_sel', selKey); } catch (e) {} paintModel(); });
  if (mBtn) mBtn.addEventListener('click', async () => {
    const k = selKey, act = mBtn.dataset.act; if (!act) return;
    if (act === 'delete' && !(await astraConfirm('You can download it again later.', { title: 'Delete the ' + (LANG[k] || k) + ' speech model?', ok: 'Delete', danger: true }))) return;
    await post('/api/ai/models/' + act, { key: k }).catch(() => {});
    renderModels();
  });
  async function renderLoc() {
    if (!window.AstraNative) { $('locCard').style.display = 'none'; return; }
    let d; try { d = await (await fetch('/api/storage/locations')).json(); } catch (e) { return; }
    const row = (t, o, clear) => { o = o || {}; return `<div class="setting-item loc-row"><div><h5>${t}</h5><p class="loc-path">${escapeHtml(o.path)}</p></div><span class="loc-size">${mb(o.bytes || 0)}</span>${clear ? `<button class="pill-btn danger" data-clear="${clear}">Clear</button>` : ''}</div>`};
    loc.innerHTML = row('History, profile, settings', (d || {}).data) + row('AI subtitles', (d || {}).subtitles, 'subs') + row('Speech models (delete in AI subtitles)', (d || {}).models) + row('Thumbnail cache', (d || {}).cache, 'cache');
  }
  const dl = $('dlList');
  async function renderDownloads() {
    if (!window.AstraNative || !dl) { const c = $('dlCard'); if (c && !window.AstraNative) c.style.display = 'none'; return; }
    const parts = [];
    for (const kind of ['subtitles', 'backup']) {
      const folder = appFolder(kind);
      let d; try { d = await (await fetch('/api/downloads/list?folder=' + encodeURIComponent(folder))).json(); } catch (e) { d = {}; }
      const files = d.files || [];
      parts.push(`<div class="setting-item dl-head"><div><h5>${kind === 'subtitles' ? 'Subtitles' : 'Backups'}</h5><p class="loc-path">Download/${escapeHtml(folder)}</p></div>${files.length ? `<button class="pill-btn danger" data-dl="all" data-f="${escapeHtml(folder)}">Delete all</button>` : ''}</div>`);
      if (!files.length) parts.push('<div class="empty-hint">Nothing saved yet</div>');
      files.forEach((f) => parts.push(`<div class="setting-item loc-row"><div><h5 class="dl-name">${escapeHtml(f.name)}</h5><p>${mb(f.bytes)}</p></div><button class="pill-btn danger" data-dl="one" data-f="${escapeHtml(folder)}" data-n="${escapeHtml(f.name)}">Delete</button></div>`));
    }
    dl.innerHTML = parts.join('');
  }
  window.refreshDownloads = renderDownloads;
  if (dl) dl.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-dl]'); if (!b) return;
    const all = b.dataset.dl === 'all';
    if (!(await astraConfirm(all ? 'Every file in this folder will be deleted.' : b.dataset.n, { title: all ? 'Delete all files?' : 'Delete this file?', ok: 'Delete', danger: true }))) return;
    await post('/api/downloads/delete', { folder: b.dataset.f, name: b.dataset.n || '', all }).catch(() => {});
    renderDownloads(); renderLoc();
  });
  loc.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-clear]'); if (!b) return;
    const what = b.dataset.clear;
    if (!(await astraConfirm(what === 'subs' ? 'The AI subtitles you made will be removed (you can make them again).' : 'Thumbnails are made again when needed.', { title: 'Clear this?', ok: 'Clear', danger: true }))) return;
    await post(what === 'subs' ? '/api/ai/subs/clear' : '/api/cache/clear', {}).catch(() => {});
    renderLoc();
  });
  const refresh = () => { renderModels(); renderLoc(); renderDownloads(); };
  window.addEventListener('astra-sec', (e) => { if (e.detail === 'subs' || e.detail === 'storage') refresh(); });
  const sv = $('headerSettingsBtn'); if (sv) sv.addEventListener('click', () => setTimeout(refresh, 300));
  refresh();
})();


/* ---- Theme: accent color + pure black background ---- */
(function () {
  const root = document.documentElement;
  const get = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  const apply = () => {
    if (get('astra_phoenix_theme', '') !== '2') { set('astra_accent', 'ruby'); set('astra_phoenix_theme', '2'); }   // one-time: everyone starts with the dark Phoenix theme (red accent)
    root.dataset.accent = get('astra_accent', 'ruby');
    root.classList.toggle('amoled', get('astra_amoled', '0') === '1');
    document.querySelectorAll('#accentSwatches .swatch').forEach((b) => b.classList.toggle('on', b.dataset.accent === root.dataset.accent));
    const cb = document.getElementById('prefAmoled'); if (cb) cb.checked = root.classList.contains('amoled');
  };
  apply();
  document.querySelectorAll('#accentSwatches .swatch').forEach((b) => { b.onclick = () => { set('astra_accent', b.dataset.accent); apply(); }; });
  const cb = document.getElementById('prefAmoled');
  if (cb) cb.addEventListener('change', () => { set('astra_amoled', cb.checked ? '1' : '0'); apply(); });
})();

/* ---- Sliders: filled from the neutral point, value bubble while dragging ---- */
(function () {
  const bub = document.createElement('div'); bub.className = 'rng-bubble'; document.body.appendChild(bub);
  let active = null;
  const place = () => {
    if (!active) return;
    const r = active.getBoundingClientRect(), min = parseFloat(active.min) || 0, max = parseFloat(active.max);
    const ratio = (parseFloat(active.value) - min) / ((isNaN(max) ? 100 : max) - min || 1);
    const lab = active.closest('.slider-row') && active.closest('.slider-row').querySelector('.val');
    bub.textContent = lab ? lab.textContent : active.value;
    const w = bub.offsetWidth, x = r.left + 8 + (r.width - 16) * ratio;
    bub.style.left = Math.max(w / 2 + 6, Math.min(innerWidth - w / 2 - 6, x)) + 'px';
    bub.style.top = Math.max(6, r.top - 30) + 'px';
  };
  const show = (e) => { const r = e.target; if (r.matches && r.matches('input.custom-range')) { active = r; bub.classList.add('on'); requestAnimationFrame(place); } };
  const hide = () => { active = null; bub.classList.remove('on'); };
  document.addEventListener('pointerdown', show, true);
  document.addEventListener('touchstart', show, { capture: true, passive: true });
  document.addEventListener('input', (e) => { if (active && e.target === active) requestAnimationFrame(place); }, true);
  ['pointerup', 'pointercancel', 'touchend', 'touchcancel'].forEach((n) => document.addEventListener(n, hide, true));
})();


/* ---- Settings > App info + update check ---- */
const REPO = 'astracore0/phoenix-media';
