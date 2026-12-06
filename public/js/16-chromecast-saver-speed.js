/* 2.14.2: playback saver. While a video plays in the app, background work (task polling, animations, blur) is turned down. */
(function () {
  const root = document.documentElement;
  const upd = () => {
    const on = !!(window.AstraNative && activeVideoPath && !video.paused && !video.ended && currentView === 'player' && !document.hidden);
    if (on === !!window.__saver) return;
    window.__saver = on; root.classList.toggle('saver', on);
  };
  ['play', 'playing', 'pause', 'ended', 'emptied'].forEach((e) => video.addEventListener(e, upd));
  setInterval(upd, 2000);
})();


/* ------------------------------------------------------------------ */
/* 2.15.0: vertical speed slider + colour picker                       */
/* ------------------------------------------------------------------ */
(function speedSlider() {
  const r = $('spdRange'); if (!r) return;
  const fmt = (v) => (Math.round(v * 100) / 100) + 'x';
  const paint = () => {
    r.value = Math.max(0.25, Math.min(2, playbackSpeed)); setRangeFill(r);
    $('spdVal').textContent = fmt(playbackSpeed);
    document.querySelectorAll('#spdLbl button').forEach((b) => b.classList.toggle('on', Math.abs(Number(b.dataset.v) - playbackSpeed) < 0.001));
    const t = $('speedBtnTxt'); if (t) t.textContent = fmt(playbackSpeed);
    const sb = $('speedBtn'); if (sb) sb.classList.toggle('is-fast', playbackSpeed !== 1);
  };
  const orig = setPlaybackSpeed;
  setPlaybackSpeed = function (rate, announce) { orig(rate, announce); paint(); };
  r.addEventListener('input', () => {
    let v = Number(r.value); const n = Math.round(v * 4) / 4;
    if (Math.abs(n - v) < 0.03) v = n;
    orig(v, false); paint();
  });
  r.addEventListener('change', () => { try { saveCurrentSettings(); } catch (e) {} });
  document.querySelectorAll('#spdLbl button').forEach((b) => { b.onclick = () => setPlaybackSpeed(b.dataset.v); });
  const sb = $('speedBtn');
  if (sb) sb.onclick = (e) => {
    e.stopPropagation();
    settingsModal.classList.add('open');
    const tab = document.querySelector('.tab-btn[data-target="tabSpeed"]'); if (tab) tab.click();
    resetHideTimer();
  };
  const lbl = $('spdLbl');
  const layout = () => {
    if (!r.offsetParent) return;
    const a = r.getBoundingClientRect(), b = lbl.getBoundingClientRect(); if (!a.width || !b.width) return;
    const k = b.width / lbl.offsetWidth || 1;   // the menu is scaled a little while it opens
    const btns = lbl.querySelectorAll('button');
    btns.forEach((x, i) => { x.style.left = (((a.left - b.left) + 8 + i * (a.width - 16) / 7) / k) + 'px'; });
  };
  setInterval(layout, 600); window.addEventListener('resize', layout);
  paint(); setTimeout(layout, 300);
})();

(function colourPicker() {
  const hex2rgb = (h) => { h = String(h || '').replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return isNaN(n) || h.length !== 6 ? [255, 255, 255] : [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgb2hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const rgb2hsv = (r, g, b) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; } return [h, mx ? d / mx : 0, mx]; };
  const hsv2rgb = (h, s, v) => { const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c; let r = 0, g = 0, b = 0; if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x]; else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x]; return [(r + m) * 255, (g + m) * 255, (b + m) * 255]; };
  const PRESETS = ['#ffffff', '#ffe066', '#ffd166', '#ff9f43', '#ff5c5c', '#ff6fae', '#c77dff', '#6ea8ff', '#4dd0e1', '#5ee3a1', '#a3a3a3', '#000000'];
  function openPicker(input) {
    const start = input.value || '#ffffff';
    const bd = astraSheet(astraSheetHead('COLOUR', 'Custom colour') +
      '<div class="ps-body"><div class="cp-row"><span class="cp-prev"></span><input type="text" class="cp-hex" maxlength="7" spellcheck="false" autocomplete="off"></div>' +
      '<div class="cp-area"><div class="cp-sv"><i class="cp-h1"></i></div><div class="cp-hue"><i class="cp-h2"></i></div></div>' +
      '<div class="cp-pre"></div><div class="cp-act"><button type="button" class="pill-btn cp-cancel">Cancel</button><button type="button" class="pill-btn highlight cp-ok">Use colour</button></div></div>', null, true);
    const sv = bd.querySelector('.cp-sv'), hue = bd.querySelector('.cp-hue'), h1 = bd.querySelector('.cp-h1'), h2 = bd.querySelector('.cp-h2'), hex = bd.querySelector('.cp-hex'), prev = bd.querySelector('.cp-prev');
    let [h, s, v] = rgb2hsv(...hex2rgb(start));
    const cur = () => rgb2hex(...hsv2rgb(h, s, v));
    const paint = (fromHex) => {
      const c = cur();
      sv.style.background = 'linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,hsl(' + h + ',100%,50%))';
      h1.style.left = (s * 100) + '%'; h1.style.top = ((1 - v) * 100) + '%'; h1.style.background = c;
      h2.style.top = (h / 360 * 100) + '%'; h2.style.background = 'hsl(' + h + ',100%,50%)';
      prev.style.background = c; if (!fromHex) hex.value = c;
      input.value = c; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const drag = (el, fn) => {
      const f = (e) => { const r = el.getBoundingClientRect(); fn(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))); };
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (er) {} el._d = true; f(e); });
      el.addEventListener('pointermove', (e) => { if (el._d) f(e); });
      ['pointerup', 'pointercancel'].forEach((n) => el.addEventListener(n, () => { el._d = false; }));
    };
    drag(sv, (x, y) => { s = x; v = 1 - y; paint(); });
    drag(hue, (x, y) => { h = y * 359.9; paint(); });
    hex.addEventListener('input', () => { if (/^#[0-9a-fA-F]{6}$/.test(hex.value)) { [h, s, v] = rgb2hsv(...hex2rgb(hex.value)); paint(true); } });
    const pre = bd.querySelector('.cp-pre');
    PRESETS.forEach((c) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'cp-sw'; b.style.background = c; b.setAttribute('aria-label', c); b.onclick = () => { [h, s, v] = rgb2hsv(...hex2rgb(c)); paint(); }; pre.appendChild(b); });
    const close = () => { const x = bd.closest('.ps-scrim') || bd; x.remove(); };
    bd.querySelector('.cp-cancel').onclick = () => { input.value = start; input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); close(); };
    bd.querySelector('.cp-ok').onclick = close;
    paint();
  }
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('input[type="color"]');
    if (t) { e.preventDefault(); e.stopPropagation(); openPicker(t); }
  }, true);
})();


/* While a slider in the player settings is dragged, everything except that slider fades, so the picture and the value stay visible. */
(function peek() {
  const m = settingsModal; if (!m) return;
  let marked = [];
  const clear = () => { marked.forEach(([el, c]) => el.classList.remove(c)); marked = []; m.classList.remove('peek'); };
  m.addEventListener('pointerdown', (e) => {
    const r = e.target.closest && e.target.closest('input[type="range"]'); if (!r) return;
    const keep = r.closest('.slider-row') || r.parentElement.parentElement || r.parentElement;
    clear(); m.classList.add('peek');
    let el = keep;
    keep.classList.add('peek-keep'); marked.push([keep, 'peek-keep']);
    while (el && el !== m) {
      const p = el.parentElement; if (!p) break;
      Array.from(p.children).forEach((s) => { if (s !== el) { s.classList.add('peek-dim'); marked.push([s, 'peek-dim']); } });
      if (p !== m) { p.classList.add('peek-anc'); marked.push([p, 'peek-anc']); }
      el = p;
    }
  });
  ['pointerup', 'pointercancel'].forEach((n) => document.addEventListener(n, () => { if (marked.length) clear(); }));
})();


/* Cast menu: tabs */
(function castTabs() {
  const modal = $('tvConnectModal'); if (!modal) return;
  const tabs = modal.querySelectorAll('.cast-tab'), panes = modal.querySelectorAll('.cast-pane');
  const show = (id) => {
    tabs.forEach((t) => t.classList.toggle('active', t.dataset.pane === id));
    panes.forEach((p) => { p.hidden = p.dataset.pane !== id; });
  };
  tabs.forEach((t) => t.addEventListener('click', () => show(t.dataset.pane)));
  new MutationObserver(() => { if (modal.classList.contains('open')) { const first = window.AstraNative ? 'cc' : 'dlna'; show(first); } }).observe(modal, { attributes: true, attributeFilter: ['class'] });
  const sub = $('castSub'), now = $('ccNow');
  setInterval(() => { if (sub && modal.classList.contains('open')) sub.textContent = now && now.style.display !== 'none' ? 'Connected to ' + (($('ccName') || {}).textContent || 'Chromecast') : 'Phone and TV on the same Wi-Fi'; }, 1000);
})();


/* ------------------------------------------------------------------ */
/* 2.19.0: pinch zoom (per video), volume boost, replay button, screenshot */
/* ------------------------------------------------------------------ */
(function () {
  const N = () => window.AstraNative;
  const ZK = 'astra_zoom';
  const zoomStore = () => { try { return JSON.parse(localStorage.getItem(ZK) || '{}') || {}; } catch (e) { return {}; } };
  const saveZoom = (path, z) => {
    if (!path) return;
    const m = zoomStore();
    if (z.s <= 1.01) delete m[path]; else m[path] = { s: +z.s.toFixed(3), x: Math.round(z.x), y: Math.round(z.y) };
    const keys = Object.keys(m); if (keys.length > 200) delete m[keys[0]];
    try { localStorage.setItem(ZK, JSON.stringify(m)); } catch (e) {}
  };
  let Z = { s: 1, x: 0, y: 0 };
  const pill = document.createElement('button');
  pill.type = 'button'; pill.className = 'zoom-pill';
  playerWrapper.appendChild(pill);
  const limits = () => { const w = playerWrapper.clientWidth, h = playerWrapper.clientHeight; return { mx: (Z.s - 1) * w / 2, my: (Z.s - 1) * h / 2 }; };
  const apply = (persist) => {
    const L = limits();
    Z.x = Math.max(-L.mx, Math.min(L.mx, Z.x)); Z.y = Math.max(-L.my, Math.min(L.my, Z.y));
    if (N() && N().zoom) { try { N().zoom(Z.s, Z.x, Z.y); } catch (e) {} }
    else { try { video.style.transformOrigin = 'center'; video.style.transform = Z.s === 1 ? '' : 'translate(' + Z.x + 'px,' + Z.y + 'px) scale(' + Z.s + ')'; } catch (e) {} }
    pill.classList.toggle('show', Z.s > 1.01);
    pill.textContent = Z.s.toFixed(1) + '×  ✕';
    if (persist) saveZoom(activeVideoPath, Z);
  };
  const reset = () => { Z = { s: 1, x: 0, y: 0 }; apply(true); };
  pill.addEventListener('click', (e) => { e.stopPropagation(); reset(); });
  // each video keeps its own zoom: restore it when the video loads (a video with no saved zoom starts at 1x)
  const restore = () => { const m = zoomStore()[activeVideoPath]; Z = m ? { s: m.s, x: m.x, y: m.y } : { s: 1, x: 0, y: 0 }; apply(false); };
  video.addEventListener('loadstart', () => { Z = { s: 1, x: 0, y: 0 }; apply(false); });
  video.addEventListener('loadedmetadata', restore);

  let P = null, suppressUntil = 0;
  const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const mid = (t) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
  playerWrapper.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2 && activeVideoPath && !isScreenLocked) {
      const m = mid(e.touches);
      P = { d: dist(e.touches), s: Z.s, x: Z.x, y: Z.y, mx: m.x, my: m.y };
      window.__astraPinch = true;
    }
  }, { passive: true, capture: true });
  playerWrapper.addEventListener('touchmove', (e) => {
    if (!P || e.touches.length !== 2) return;
    e.preventDefault();
    const m = mid(e.touches);
    Z.s = Math.max(1, Math.min(5, P.s * dist(e.touches) / (P.d || 1)));
    Z.x = P.x + (m.x - P.mx); Z.y = P.y + (m.y - P.my);
    if (Z.s <= 1.01) { Z.x = 0; Z.y = 0; }
    apply(false);
  }, { passive: false, capture: true });
  const endPinch = (e) => {
    if (!P || (e.touches && e.touches.length >= 2)) return;
    P = null; apply(true);
    suppressUntil = Date.now() + 400;
    setTimeout(() => { window.__astraPinch = false; }, 400);
  };
  playerWrapper.addEventListener('touchend', endPinch, { passive: true, capture: true });
  playerWrapper.addEventListener('touchcancel', endPinch, { passive: true, capture: true });
  playerWrapper.addEventListener('click', (e) => { if (Date.now() < suppressUntil) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);

  /* --- replay button when the video ends and no next episode starts --- */
  const rp = document.createElement('button');
  rp.type = 'button'; rp.className = 'replay-btn'; rp.setAttribute('aria-label', 'Replay');
  rp.innerHTML = '<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>';
  playerWrapper.appendChild(rp);
  const hideRp = () => rp.classList.remove('show');
  video.addEventListener('ended', () => {
    setTimeout(() => {
      const idx = currentVideoList.findIndex(isActiveItem);
      const hasNext = idx !== -1 && !!currentVideoList[idx + 1];
      const counting = !!document.querySelector('.next-cd.show');
      if (!(prefs.autoNext && hasNext) && !counting && activeVideoPath) { rp.classList.add('show'); try { manualCenterPlay.style.display = 'none'; } catch (e) {} }
    }, 60);
  });
  ['play', 'playing', 'loadstart', 'seeking'].forEach((n) => video.addEventListener(n, hideRp));
  rp.addEventListener('click', (e) => { e.stopPropagation(); hideRp(); try { seekToTargetSecond(0, true); } catch (er) { video.currentTime = 0; } try { video.play(); } catch (er) {} });

  /* --- volume boost (app) --- */
  const br = $('boostRange'), bv = $('boostVal');
  if (br) {
    const paint = () => { const v = Number(br.value); bv.textContent = v ? '+' + v + '%' : 'Off'; try { setRangeFill && setRangeFill(br); } catch (e) {} };
    const push = () => { try { if (N() && N().boost) N().boost(Number(br.value)); } catch (e) {} };
    try { br.value = localStorage.getItem('astra_boost') || '0'; } catch (e) {}
    br.addEventListener('input', () => { try { localStorage.setItem('astra_boost', br.value); } catch (e) {} paint(); push(); });
    paint(); push(); setTimeout(push, 1500);
  }

  /* --- screenshot (app) --- */
  const sb = $('shotBtn');
  if (sb) sb.onclick = () => {
    if (!activeVideoPath) { showToast('Play a video first', 1600); return; }
    let name = '';
    try { name = N() && N().screenshot ? N().screenshot(absoluteTime()) : ''; } catch (e) {}
    showToast(name ? 'Saved to Pictures / PhoenixMedia' : 'Could not save the frame', 2200, name ? 'ok' : 'err');
  };
})();
