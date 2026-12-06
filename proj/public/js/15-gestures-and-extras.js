/* ------------------------------------------------------------------ */
/* 2.14.0: online search (AniList): info, score, episodes, synopsis    */
/* ------------------------------------------------------------------ */
(function () {
  const btn = $('btnOnlineSearch'); if (!btn) return;
  const clean = (t) => String(t || '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  async function search(q) {
    const query = 'query($q:String){Page(perPage:12){media(search:$q,type:ANIME,sort:SEARCH_MATCH){id title{romaji english} coverImage{medium} format episodes seasonYear averageScore genres description(asHtml:false) siteUrl status}}}';
    const r = await fetch('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ query, variables: { q } }) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return ((await r.json()).data || {}).Page.media || [];
  }
  function open(initial) {
    const bd = astraSheet(astraSheetHead('ONLINE', 'Search online') +
      '<div class="ps-body"><div class="os-box"><input type="search" class="os-in" placeholder="Anime name" autocomplete="off"><button type="button" class="pill-btn highlight os-go">Search</button></div><div class="os-res"><p class="sub-note">Looks up anime on AniList: score, episodes, genres and synopsis. Needs internet.</p></div></div>', null, true);
    const inp = bd.querySelector('.os-in'), res = bd.querySelector('.os-res');
    const run = async () => {
      const q = inp.value.trim(); if (q.length < 2) return;
      res.innerHTML = '<p class="sub-note">Searching...</p>';
      try {
        const list = await search(q);
        if (!list.length) { res.innerHTML = '<p class="sub-note">Nothing found.</p>'; return; }
        res.innerHTML = '';
        list.forEach((m) => {
          const el = document.createElement('div'); el.className = 'os-item';
          const t = m.title.english || m.title.romaji || '';
          const meta = [m.format && m.format.replace(/_/g, ' '), m.seasonYear, m.episodes ? m.episodes + ' eps' : '', m.averageScore ? '\u2605 ' + (m.averageScore / 10).toFixed(1) : ''].filter(Boolean).join(' \u00b7 ');
          el.innerHTML = '<img alt="" loading="lazy" src="' + escapeHtml((m.coverImage || {}).medium || '') + '"><div class="os-t"><b>' + escapeHtml(t) + '</b>' + (m.title.romaji && m.title.romaji !== t ? '<small>' + escapeHtml(m.title.romaji) + '</small>' : '') + '<small>' + escapeHtml(meta) + '</small><small>' + escapeHtml((m.genres || []).slice(0, 4).join(', ')) + '</small><p>' + escapeHtml(clean(m.description).slice(0, 220)) + '</p><button type="button" class="pill-btn mini os-open">Open on AniList</button></div>';
          el.querySelector('.os-open').onclick = () => { try { window.AstraNative.openUrl(m.siteUrl); } catch (e) { window.open(m.siteUrl, '_blank'); } };
          res.appendChild(el);
        });
      } catch (e) { res.innerHTML = '<p class="sub-note">Could not search. Check the internet connection.</p>'; }
    };
    bd.querySelector('.os-go').onclick = run;
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
    if (initial) { inp.value = initial; run(); } else setTimeout(() => inp.focus(), 300);
  }
  btn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); open(($('homeQuickSearch').value || '').trim()); };
})();


/* ===== Chromecast UI (app) ===== */
(function initChromecast() {
  const box = $('ccBox'); if (!box) return;
  const list = $('ccList'), now = $('ccNow'), nameEl = $('ccName'), stEl = $('ccState'), scan = $('ccScan');
  const post = (u, b) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b || {}) }).then((r) => r.json());
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const STATE = { 1: 'Idle', 2: 'Playing', 3: 'Paused', 4: 'Buffering', 5: 'Loading' };
  let timer = null, scanning = false, st = null;
  async function refresh() {
    st = await fetch('/api/chromecast/status', { cache: 'no-store' }).then((r) => r.json()).catch(() => null);
    if (st && st.connected) {
      now.style.display = 'block'; list.style.display = 'none';
      nameEl.textContent = st.name || 'Chromecast';
      stEl.textContent = (STATE[st.state] || 'Connected') + (st.dur ? ` \u00b7 ${mmss(st.pos || 0)} / ${mmss(st.dur)}` : '');
      $('ccPP').textContent = st.state === 3 ? 'Play' : 'Pause';
      return;
    }
    now.style.display = 'none'; list.style.display = '';
    const d = await fetch('/api/chromecast/devices', { cache: 'no-store' }).then((r) => r.json()).catch(() => ({ devices: [] }));
    const devs = d.devices || [];
    if (!devs.length) { list.innerHTML = scanning ? '<span style="color:var(--muted)">Looking for devices...</span>' : '<span style="color:var(--muted)">' + escapeHtml(d.error || (st && st.error) || 'No device found. Check the how-to above.') + '</span>'; return; }
    list.innerHTML = '';
    devs.forEach((dv) => {
      const row = document.createElement('div'); row.className = 'cc-row';
      row.innerHTML = '<b>' + escapeHtml(dv.name) + '</b><button type="button" class="pill-btn highlight mini">' + (dv.connecting ? 'Connecting...' : 'Connect') + '</button>';
      row.querySelector('button').onclick = async () => { await post('/api/chromecast/connect', { id: dv.id }); showToast('Connecting to ' + dv.name + '...', 2200); setTimeout(refresh, 1500); };
      list.appendChild(row);
    });
  }
  function begin() { if (timer) return; timer = setInterval(refresh, 2000); refresh(); }
  function end() { clearInterval(timer); timer = null; scanning = false; post('/api/chromecast/scan', { on: false }).catch(() => {}); }
  scan.onclick = async () => { scanning = true; list.style.display = ''; list.textContent = 'Looking for devices...'; const r = await post('/api/chromecast/scan', { on: true }).catch(() => ({ ok: false })); if (!r.ok) { list.textContent = r.error || 'Chromecast is not available on this phone'; return; } begin(); };
  $('ccCast').onclick = async () => {
    if (!activeVideoPath) return showToast('Open a video first', 2200);
    const r = await post('/api/chromecast/play', { file: activeVideoPath, title: (currentVideoList.find(isActiveItem) || {}).name || 'Video', time: Math.floor(video.currentTime || 0) }).catch(() => ({ ok: false }));
    if (!r.ok) return showToast(r.error || 'Could not cast', 3500, 'err');
    video.pause(); showToast('Casting to ' + (r.name || 'Chromecast'), 2200);
  };
  $('ccPP').onclick = async () => { await post('/api/chromecast/ctl', { action: st && st.state === 3 ? 'play' : 'pause' }); setTimeout(refresh, 400); };
  $('ccStop').onclick = async () => {
    const pos = st && st.pos > 0 ? st.pos : 0;
    await post('/api/chromecast/ctl', { action: 'stop' });
    if (pos > 3) { try { video.currentTime = pos; } catch (e) {} }
    showToast('Stopped. Continue on the phone', 2200); setTimeout(refresh, 400);
  };
  $('ccOff').onclick = async () => { await post('/api/chromecast/disconnect'); showToast('Disconnected', 1600); setTimeout(refresh, 600); };
  const modal = $('tvConnectModal');
  new MutationObserver(() => { if (modal.classList.contains('open')) { if (window.AstraNative) { scanning = true; post('/api/chromecast/scan', { on: true }).then(() => begin()).catch(() => {}); } } else end(); }).observe(modal, { attributes: true, attributeFilter: ['class'] });
})();
