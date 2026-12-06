/* ===== v2.11.2: Pro Engine info + "Playback stats" (quality@fps) ===== */
(function () {
  const N = () => window.AstraNative;
  let last = null, prev = null, realFps = 0, timer = null;
  function readStats() {
    let o = {};
    try { if (N() && N().playerStats) o = JSON.parse(N().playerStats() || '{}'); } catch (e) {}
    if (!o.vw && video && video.videoWidth) {           // plain browser player
      o.vw = video.videoWidth; o.vh = video.videoHeight; o.speed = video.playbackRate; o.pos = video.currentTime; o.web = true;
      try { const q = video.getVideoPlaybackQuality(); o.rendered = q.totalVideoFrames - q.droppedVideoFrames; o.dropped = q.droppedVideoFrames; } catch (e) {}
      try { const b = video.buffered; o.ahead = b.length ? Math.max(0, b.end(b.length - 1) - video.currentTime) : 0; } catch (e) {}
    }
    const now = performance.now();
    if (prev && o.rendered != null && prev.rendered != null && now > prev.t && o.rendered >= prev.rendered && !video.paused) realFps = (o.rendered - prev.rendered) / ((now - prev.t) / 1000);
    else if (video.paused) realFps = 0;
    prev = { t: now, rendered: o.rendered }; last = o;
    if (o.fps > 0 && (!currentVideoFps || Math.abs(currentVideoFps - o.fps) > 0.01)) { currentVideoFps = o.fps; try { syncTopHudBadges(); } catch (e) {} }
    return o;
  }
  setInterval(() => { if (currentView === 'player' && !document.hidden && window.AstraNative && activeVideoPath) readStats(); }, 2000);

  function fmtBr(b) { return b > 0 ? (b >= 1e6 ? (b / 1e6).toFixed(1) + ' Mbps' : Math.round(b / 1e3) + ' Kbps') : '—'; }
  function mimeName(m, c) { const t = String(m || '').split('/').pop().replace('x-', '').toUpperCase(); return (t || '—') + (c ? ' (' + c + ')' : ''); }
  function depth(o) { const hdr = o.tr === 6 ? ' HDR (PQ)' : o.tr === 7 ? ' HDR (HLG)' : ''; return (o.bits > 0 ? o.bits + '-bit' : (sourceIs10Bit ? '10-bit' : '8-bit')) + hdr; }
  function row(k, v, cls) { return '<div class="ps-row' + (cls ? ' ' + cls : '') + '"><span>' + k + '</span><b>' + v + '</b></div>'; }
  function overlay(html, wire, global) {
    document.querySelectorAll('.ps-scrim').forEach((x) => { x.remove(); });
    const bd = document.createElement('div'); bd.className = 'ps-scrim';
    bd.innerHTML = '<div class="ps-sheet"><div class="ps-grab"></div>' + html + '</div>';
    if (global) bd.classList.add('ps-global');
    (document.fullscreenElement || (global ? document.body : playerWrapper) || document.body).appendChild(bd);
    const sh = bd.firstChild;
    if (!global) try { playerWrapper.classList.add('ps-open'); } catch (e) {}
    const close = () => { clearInterval(timer); try { playerWrapper.classList.remove('ps-open'); } catch (e) {} bd.classList.remove('on'); sh.style.transform = ''; setTimeout(() => bd.remove(), 260); };
    bd.addEventListener('click', (e) => { if (e.target === bd || e.target.closest('.ps-x')) close(); });
    ['pointerdown', 'touchstart'].forEach((n) => bd.addEventListener(n, (e) => e.stopPropagation()));
    // drag down to close (only when the list is scrolled to the top)
    let y0 = 0, dy = 0, drag = false, t0 = 0;
    const body = () => sh.querySelector('.ps-body');
    sh.addEventListener('touchstart', (e) => { const b = body(); y0 = e.touches[0].clientY; dy = 0; t0 = Date.now(); drag = !b || b.scrollTop <= 0 || !!e.target.closest('.ps-grab, .ps-head'); sh.style.transition = 'none'; }, { passive: true });
    sh.addEventListener('touchmove', (e) => {
      if (!drag) return; dy = e.touches[0].clientY - y0;
      if (dy > 0) { const b = body(); if (b && b.scrollTop > 0 && !e.target.closest('.ps-grab, .ps-head')) return; sh.style.transform = 'translateY(' + dy + 'px)'; bd.style.setProperty('--dim', Math.max(0, 1 - dy / 320)); if (e.cancelable) e.preventDefault(); }
    }, { passive: false });
    sh.addEventListener('touchend', () => {
      sh.style.transition = ''; bd.style.removeProperty('--dim');
      if (drag && (dy > 90 || (dy > 30 && Date.now() - t0 < 250))) { sh.style.transform = 'translateY(110%)'; close(); } else sh.style.transform = '';
      drag = false;
    });
    requestAnimationFrame(() => bd.classList.add('on'));
    wire && wire(bd); return bd;
  }
  const head = (badge, title) => '<div class="ps-head"><div><div class="upg-badge">' + badge + '</div><h3>' + title + '</h3></div><button type="button" class="icon-btn mini ps-x" aria-label="Close"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button></div>';
  window.astraSheet = (html, wire, global) => overlay(html, wire, global); window.astraSheetHead = head;

  function statsBody(o) {
    const total = (o.rendered || 0) + (o.dropped || 0) + (o.skipped || 0);
    const dropPct = total > 0 ? (((o.dropped || 0) + (o.skipped || 0)) / total * 100) : 0;
    const ahead = Math.max(0, o.ahead || 0), pct = Math.min(100, ahead / 60 * 100);
    const fps = o.fps > 0 ? (Math.round(o.fps * 100) / 100) : (currentVideoFps || 0);
    const smooth = realFps > 0 && fps > 0 ? Math.min(100, realFps / fps * 100) : 0;
    let h = '<div class="ps-sec">Video</div>';
    h += row('Resolution', o.vw ? o.vw + '×' + o.vh + (fps ? ' @ ' + fps + ' fps' : '') : '—');
    h += row('Codec', mimeName(o.vmime, o.vcodec));
    h += row('Bitrate', fmtBr(o.vbr));
    h += row('Colour', depth(o));
    h += '<div class="ps-sec">Frames</div>';
    h += row('Shown', (o.rendered != null ? o.rendered.toLocaleString() : '—'));
    h += row('Dropped', (o.dropped != null ? o.dropped.toLocaleString() : '—') + (total > 0 ? '  ·  ' + dropPct.toFixed(1) + '%' : ''), dropPct > 5 ? 'bad' : dropPct > 1 ? 'warn' : '');
    if (o.skipped != null) h += row('Skipped', o.skipped.toLocaleString());
    if (o.maxConsec != null) h += row('Worst drop streak', o.maxConsec + ' frames');
    h += row('Playing at', realFps > 0 ? realFps.toFixed(1) + ' fps' + (smooth ? '  ·  ' + Math.round(smooth) + '% of source' : '') : (video.paused ? 'Paused' : '—'));
    h += '<div class="ps-sec">Buffer &amp; speed</div>';
    h += '<div class="ps-row"><span>Loaded ahead</span><b>' + ahead.toFixed(1) + ' s</b></div><div class="ps-meter"><i style="width:' + pct.toFixed(0) + '%"></i></div>';
    h += row('Playback speed', (o.speed || 1) + '×');
    h += row('Position', formatTime(o.pos || 0));
    if (o.amime) { h += '<div class="ps-sec">Audio</div>'; h += row('Codec', mimeName(o.amime, o.acodec)); h += row('Channels', (o.ach || '—') + (o.asr ? '  ·  ' + (o.asr / 1000) + ' kHz' : '')); if (o.abr > 0) h += row('Bitrate', fmtBr(o.abr)); }
    const dm = { auto: 'Auto (phone chip first, FFmpeg if it cannot)', hw: 'Phone chip only', sw: 'FFmpeg software first' }[prefs.decoder] || 'Auto';
    h += '<div class="ps-sec">Engine</div>' + row('Decoder mode', dm);
    if (o.vdec) h += row('Video decoded by', (/ffmpeg|libav/i.test(o.vdec) ? 'FFmpeg (software)' : (/^(c2\.android|omx\.google)/i.test(o.vdec) ? 'Phone software decoder' : 'Phone chip (hardware)')) + '  ·  ' + o.vdec);
    return h;
  }
  window.openPlaybackStats = function () {
    if (document.querySelector('.ps-card')) return;
    const bd = overlay(head('LIVE', 'Playback stats') + '<div class="ps-body"></div><div class="ps-foot">Updates every second \u00b7 swipe down to close</div>');
    const body = bd.querySelector('.ps-body');
    const tick = () => { body.innerHTML = statsBody(readStats()); };
    tick(); timer = setInterval(tick, 1000);
  };
  window.openEngineInfo = function () {
    const o = readStats(); let info = {}; try { info = JSON.parse(N().appInfo()); } catch (e) {}
    const nat = !!N();
    const dm = { auto: 'Auto', hw: 'Phone chip only', sw: 'FFmpeg first' }[prefs.decoder] || 'Auto';
    let h = '<div class="ps-sec">What it is</div><p class="ps-p">' + (nat
      ? 'Phoenix Media plays video with its own native player (Media3 ExoPlayer). It uses your phone\'s hardware video decoder first and the built-in FFmpeg software decoders when the chip cannot play a stream, for example 10-bit HEVC.'
      : 'This is the browser player. Videos your browser cannot play are converted on the fly by the Phoenix Media server.') + '</p>';
    h += '<div class="ps-sec">Right now</div>';
    h += row('Player', nat ? 'Native (Media3)' : 'Browser + server');
    h += row('Decoder mode', dm);
    if (o.vw) { h += row('Video', o.vw + '×' + o.vh + (o.fps > 0 ? '@' + (Math.round(o.fps * 100) / 100) : '') + ' · ' + mimeName(o.vmime)); h += row('Colour', depth(o)); }
    if (o.amime) h += row('Audio', mimeName(o.amime));
    if (info.device) { h += '<div class="ps-sec">This phone</div>'; h += row('Device', info.device); h += row('Android', info.android); h += row('CPU', info.abi); h += row('Memory', info.ram); }
    h += '<p class="ps-p dim">Change the decoder in Settings &gt; Player.</p>';
    overlay(head('ENGINE', 'Pro Engine') + '<div class="ps-body">' + h + '</div>', null, true);
  };
  const eb = $('streamProfileBadge'); if (eb) { eb.style.cursor = 'pointer'; eb.addEventListener('click', openEngineInfo); }
  const qr = $('qualityReadout'); if (qr) { qr.classList.add('qr-click'); qr.addEventListener('click', (e) => { e.stopPropagation(); openPlaybackStats(); }); }
})();

/* ===== v2.12.0: Video details sheet + delete to Recycle bin (30 days) ===== */
function showVideoInfoPopup(item, folderHint) { openVideoDetails(item, folderHint); }

(function () {
  const $q = (r, sel) => r.querySelector(sel);
  const ICON = {
    play: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>',
    copy: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>',
    trash: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6"/></svg>',
    x: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    restore: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>'
  };
  const bytes = (n) => { n = Number(n) || 0; return n >= 1073741824 ? (n / 1073741824).toFixed(2) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B'; };
  const rate = (b) => b > 0 ? (b >= 1e6 ? (b / 1e6).toFixed(1) + ' Mbps' : Math.round(b / 1e3) + ' Kbps') : '';
  const VC = { 'video/avc': 'H.264 (AVC)', 'video/hevc': 'H.265 (HEVC)', 'video/av01': 'AV1', 'video/x-vnd.on2.vp9': 'VP9', 'video/x-vnd.on2.vp8': 'VP8', 'video/mp4v-es': 'MPEG-4', 'video/mpeg2': 'MPEG-2', 'video/dolby-vision': 'Dolby Vision' };
  const AC = { 'audio/mp4a-latm': 'AAC', 'audio/ac3': 'Dolby Digital (AC-3)', 'audio/eac3': 'Dolby Digital Plus', 'audio/opus': 'Opus', 'audio/vorbis': 'Vorbis', 'audio/flac': 'FLAC', 'audio/mpeg': 'MP3', 'audio/true-hd': 'Dolby TrueHD', 'audio/vnd.dts': 'DTS', 'audio/vnd.dts.hd': 'DTS-HD', 'audio/raw': 'PCM' };
  const codecName = (m, map) => map[m] || String(m || '').split('/').pop().replace(/^x-/, '').toUpperCase() || '—';
  const chName = (c) => c === 1 ? 'Mono' : c === 2 ? 'Stereo' : c === 6 ? '5.1' : c === 8 ? '7.1' : c > 0 ? c + ' ch' : '';
  const resName = (h) => h >= 2000 ? '4K' : h >= 1400 ? '1440p' : h >= 1000 ? '1080p' : h >= 700 ? '720p' : h >= 460 ? '480p' : h > 0 ? h + 'p' : '';
  const ago = (t) => { const d = Date.now() - Number(t); if (!(d > 0)) return ''; const m = d / 60000; return m < 2 ? 'just now' : m < 60 ? Math.round(m) + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; };
  const dateStr = (t) => t ? new Date(Number(t)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const row = (k, v) => v ? '<div class="vd-row"><span>' + k + '</span><b>' + escapeHtml(String(v)) + '</b></div>' : '';

  function snack(msg, actLabel, act) {
    let el = document.getElementById('vdSnack'); if (el) el.remove();
    el = document.createElement('div'); el.id = 'vdSnack'; el.className = 'vd-snack';
    el.innerHTML = '<span>' + escapeHtml(msg) + '</span>' + (actLabel ? '<button type="button">' + escapeHtml(actLabel) + '</button>' : '');
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('on'));
    const kill = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 250); };
    if (actLabel) el.querySelector('button').onclick = () => { kill(); act(); };
    setTimeout(kill, 7000);
  }
  async function jpost(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    let j = {}; try { j = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error(j.error || 'Failed');
    return j;
  }
  function refreshAfterChange() { try { loadLibrary(true); } catch (e) {} try { if ($('explorerContent') && currentView === 'library') exploreFolder(); } catch (e) {} updateBinBadge(); }

  /* drag the sheet down to close it (only from the top of the list, or from the handle) */
  function swipeClose(scrim, sheet, close) {
    let y0 = 0, dy = 0, drag = false, t0 = 0;
    sheet.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; dy = 0; t0 = Date.now(); drag = sheet.scrollTop <= 0 || !!e.target.closest('.vd-grab'); sheet.style.transition = 'none'; }, { passive: true });
    sheet.addEventListener('touchmove', (e) => {
      if (!drag) return; dy = e.touches[0].clientY - y0;
      if (dy > 0 && (sheet.scrollTop <= 0 || e.target.closest('.vd-grab'))) { sheet.style.transform = 'translateY(' + dy + 'px)'; scrim.style.background = 'rgba(0,0,0,' + (0.62 * Math.max(0, 1 - dy / 380)).toFixed(2) + ')'; if (e.cancelable) e.preventDefault(); }
      else if (dy < 0) { drag = false; sheet.style.transform = ''; }
    }, { passive: false });
    sheet.addEventListener('touchend', () => {
      sheet.style.transition = ''; scrim.style.background = '';
      if (drag && (dy > 90 || (dy > 30 && Date.now() - t0 < 250))) { sheet.style.transform = 'translateY(110%)'; close(); } else sheet.style.transform = '';
      drag = false;
    });
  }

  /* ---------- the sheet ---------- */
  window.openVideoDetails = function (item, folderHint) {
    document.querySelectorAll('.vd-scrim').forEach((x) => x.remove());
    const rel = item.relPath || item.fullPath || '';
    const name = item.name || rel.split('/').pop() || 'Video';
    const { title, tag } = formatCardHeader(item);
    const h = historyCache[rel] || historyCache[item.fullPath] || null;
    const folder = folderHint || findFolderForPath(rel, name) || 'Storage';
    const full = item.fullPath || (libraryRoot ? libraryRoot.replace(/\/$/, '') + '/' + rel : rel);
    const ext = (name.includes('.') ? name.split('.').pop() : '').toUpperCase();
    const pct = h && h.dur ? Math.max(0, Math.min(100, Number(h.percent) || Math.round(h.time / h.dur * 100))) : 0;
    const watched = h && pct >= 95;
    const scrim = document.createElement('div'); scrim.className = 'vd-scrim';
    scrim.innerHTML = `
      <div class="vd-sheet" role="dialog" aria-modal="true">
        <div class="vd-grab"></div>
        <button type="button" class="vd-x" aria-label="Close">${ICON.x}</button>
        <div class="vd-hero"><div class="vd-thumb"></div><div class="vd-fade"></div>
          <div class="vd-hero-t"><div class="vd-title">${escapeHtml(title)}</div>${tag ? '<div class="vd-tag">' + escapeHtml(tag) + '</div>' : ''}</div></div>
        <div class="vd-chips" id="vdChips">${ext ? '<span>' + escapeHtml(ext) + '</span>' : ''}${item.size ? '<span>' + escapeHtml(String(item.size)) + '</span>' : ''}</div>
        <div class="vd-prog">
          <div class="vd-bar"><i style="width:${pct}%"></i></div>
          <div class="vd-prog-t">${h && h.dur ? escapeHtml(formatTime(h.time) + ' / ' + formatTime(h.dur)) + ' · ' + (watched ? '✓ Watched' : pct + '%') : 'Not watched yet'}</div>
        </div>
        <div class="vd-acts">
          <button type="button" class="vd-act main vd-play">${ICON.play}<span>${h && h.time > 30 && !watched ? 'Resume' : watched ? 'Play again' : 'Play'}</span></button>
          <button type="button" class="vd-act vd-copy">${ICON.copy}<span>Copy path</span></button>
          <button type="button" class="vd-act danger vd-del">${ICON.trash}<span>Delete</span></button>
        </div>
        <div class="vd-body" id="vdBody">
          <div class="vd-sec">File</div>
          ${row('Name', name)}${row('Folder', folder)}${row('Size', item.size)}${row('Modified', dateStr(item.mtime))}${row('Container', ext)}
          <div id="vdMedia"><div class="vd-skel"></div><div class="vd-skel s"></div><div class="vd-skel"></div></div>
          ${h ? '<div class="vd-sec">Watching</div>' + row('Progress', h.dur ? formatTime(h.time) + ' of ' + formatTime(h.dur) + ' (' + pct + '%)' : '') + row('Last played', h.updated ? ago(h.updated) : '') : ''}
          <div class="vd-sec">Location</div>
          <div class="vd-path">${escapeHtml(full)}</div>
        </div>
      </div>`;
    const close = () => { scrim.classList.remove('on'); setTimeout(() => scrim.remove(), 220); };
    $q(scrim, '.vd-x').onclick = close;
    scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) close(); });
    $q(scrim, '.vd-copy').onclick = () => { try { navigator.clipboard.writeText(full); } catch (e) {} showToast('Path copied', 1500, 'ok'); };
    $q(scrim, '.vd-play').onclick = () => { close(); inspectMediaAndPlay(name, rel, h && !watched ? resumeStartTime(h) : 0); navigateTo('player'); };
    $q(scrim, '.vd-del').onclick = () => confirmDelete(name, rel, close);
    (document.fullscreenElement || document.body).appendChild(scrim);
    swipeClose(scrim, $q(scrim, '.vd-sheet'), close);
    attachThumb($q(scrim, '.vd-thumb'), rel, 'video', name);
    requestAnimationFrame(() => scrim.classList.add('on'));

    // what is inside the file
    fetch('/api/media/info?file=' + encodeURIComponent(rel)).then((r) => r.ok ? r.json() : null).then((m) => {
      if (!m || !document.body.contains(scrim)) { const e = $q(scrim, '#vdMedia'); if (e) e.innerHTML = ''; return; }
      const v = (m.video || [])[0] || {};
      const chips = [];
      if (ext) chips.push(ext);
      if (v.h) chips.push(resName(v.h));
      if (v.mime) chips.push(codecName(v.mime, VC).replace(/ \(.*\)/, ''));
      if (v.bits === 10) chips.push('10-bit');
      if (v.fps > 0) chips.push(Math.round(v.fps * 100) / 100 + ' fps');
      if (item.size) chips.push(String(item.size));
      $q(scrim, '#vdChips').innerHTML = chips.map((c) => '<span>' + escapeHtml(c) + '</span>').join('');
      let html = '';
      if (m.duration) html += row('Duration', formatTime(m.duration));
      if (m.bitrate) html += row('Overall bitrate', rate(m.bitrate));
      if (v.mime) {
        html += '<div class="vd-sec">Video</div>';
        html += row('Quality', v.w && v.h ? v.w + '×' + v.h + (resName(v.h) ? ' (' + resName(v.h) + ')' : '') : '');
        html += row('Codec', codecName(v.mime, VC));
        html += row('Frame rate', v.fps > 0 ? Math.round(v.fps * 100) / 100 + ' fps' : '');
        html += row('Colour depth', v.bits > 0 ? v.bits + '-bit' : '');
        html += row('Video bitrate', rate(v.br));
      }
      const au = m.audio || [];
      if (au.length) {
        html += '<div class="vd-sec">Audio' + (au.length > 1 ? ' · ' + au.length + ' tracks' : '') + '</div>';
        au.forEach((a, i) => { html += row(au.length > 1 ? 'Track ' + (i + 1) : 'Track', [a.lang && a.lang !== 'Unknown' ? a.lang : '', codecName(a.mime, AC), chName(a.ch), a.sr ? Math.round(a.sr / 100) / 10 + ' kHz' : '', rate(a.br)].filter(Boolean).join(' · ')); });
      }
      if (m.subs || m.chapters) {
        html += '<div class="vd-sec">Extras</div>';
        html += row('Subtitles inside file', m.subs ? m.subs + (m.subs === 1 ? ' track' : ' tracks') : '');
        html += row('Chapters', m.chapters ? String(m.chapters) : '');
      }
      $q(scrim, '#vdMedia').innerHTML = html;
    }).catch(() => { const e = $q(scrim, '#vdMedia'); if (e) e.innerHTML = ''; });
  };

  /* ---------- delete -> Recycle bin ---------- */
  function confirmDelete(name, rel, closeSheet) {
    const sc = document.createElement('div'); sc.className = 'dlg-scrim vd-confirm';
    sc.innerHTML = `<div class="dlg" role="alertdialog"><h4>Move to Recycle bin?</h4>
      <p><b>${escapeHtml(name)}</b> and its subtitle files will wait in the Recycle bin for <b>30 days</b>, then they are deleted for good. Until then you can restore it from <b>Files &rsaquo; Recycle bin</b>.</p>
      <div class="dlg-act"><button type="button" class="pill-btn vc-no">Cancel</button><button type="button" class="pill-btn danger vc-yes">Move to bin</button></div></div>`;
    document.body.appendChild(sc);
    const shut = () => { sc.classList.remove('on'); setTimeout(() => sc.remove(), 180); };
    $q(sc, '.vc-no').onclick = shut;
    sc.addEventListener('pointerdown', (e) => { if (e.target === sc) shut(); });
    $q(sc, '.vc-yes').onclick = async (e) => {
      e.target.disabled = true; e.target.textContent = 'Moving…';
      try {
        const r = await jpost('/api/trash/move', { file: rel });
        shut(); closeSheet && closeSheet();
        try { delete historyCache[rel]; } catch (er) {}
        refreshAfterChange();
        snack('Moved to Recycle bin · kept 30 days', 'Undo', async () => { try { await jpost('/api/trash/restore', { id: r.id }); showToast('Restored', 1800, 'ok'); refreshAfterChange(); } catch (er) { showToast(er.message, 3000, 'err'); } });
      } catch (er) { shut(); showToast(er.message || 'Could not delete', 3500, 'err'); }
    };
    requestAnimationFrame(() => sc.classList.add('on'));
  }

  /* ---------- Recycle bin ---------- */
  const daysTxt = (d) => d <= 0 ? 'Deleting today' : d === 1 ? '1 day left' : d + ' days left';
  async function binData() { try { const r = await fetch('/api/trash/list'); return r.ok ? await r.json() : null; } catch (e) { return null; } }
  window.updateBinBadge = async function () {
    const d = await binData(); const b = $('fmBinCount'); const t = $('binSetSub');
    const n = d && d.items ? d.items.length : 0;
    if (b) { b.textContent = n; b.style.display = n ? '' : 'none'; }
    if (t) t.textContent = n ? n + (n === 1 ? ' video' : ' videos') + ' · ' + bytes(d.bytes) + ' · removed for good after 30 days' : 'Empty. Deleted videos wait here for 30 days';
  };
  window.openRecycleBin = async function () {
    document.querySelectorAll('.vd-scrim').forEach((x) => x.remove());
    const scrim = document.createElement('div'); scrim.className = 'vd-scrim';
    scrim.innerHTML = `<div class="vd-sheet bin" role="dialog" aria-modal="true"><div class="vd-grab"></div>
      <button type="button" class="vd-x" aria-label="Close">${ICON.x}</button>
      <div class="vd-bin-head"><div class="vd-bin-ic">${ICON.trash}</div><div><h3>Recycle bin</h3><p id="binSum">Loading…</p></div></div>
      <div class="vd-bin-note">Deleted videos stay here for 30 days. After that they are removed for good and cannot be recovered.</div>
      <div class="vd-bin-list" id="binList"></div>
      <div class="vd-bin-foot"><button type="button" class="pill-btn danger" id="binEmpty">Empty bin</button></div></div>`;
    const close = () => { scrim.classList.remove('on'); setTimeout(() => scrim.remove(), 220); };
    $q(scrim, '.vd-x').onclick = close;
    scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) close(); });
    document.body.appendChild(scrim); requestAnimationFrame(() => scrim.classList.add('on'));
    swipeClose(scrim, $q(scrim, '.vd-sheet'), close);
    const list = $q(scrim, '#binList'), sum = $q(scrim, '#binSum'), emp = $q(scrim, '#binEmpty');
    async function draw() {
      const d = await binData();
      if (!d) { sum.textContent = 'The bin is only in the Android app'; list.innerHTML = ''; emp.style.display = 'none'; return; }
      const items = d.items || [];
      sum.textContent = items.length ? items.length + (items.length === 1 ? ' video' : ' videos') + ' · ' + bytes(d.bytes) : 'Nothing here';
      emp.style.display = items.length ? '' : 'none';
      list.innerHTML = items.length ? items.map((it) => `<div class="vd-bin-item" data-id="${escapeHtml(it.id)}">
          <div class="bi-main"><div class="bi-name">${escapeHtml(it.name)}</div>
          <div class="bi-meta">${bytes(it.size)} · deleted ${ago(it.deletedAt) || 'today'}</div>
          <div class="bi-where">${escapeHtml((it.orig || '').replace(/\/[^\/]*$/, ''))}</div></div>
          <span class="bi-left${it.daysLeft <= 3 ? ' hot' : it.daysLeft <= 7 ? ' warm' : ''}">${daysTxt(it.daysLeft)}</span>
          <div class="bi-acts"><button type="button" class="pill-btn highlight bi-restore">${ICON.restore}<span>Restore</span></button><button type="button" class="pill-btn danger bi-del">Delete forever</button></div></div>`).join('')
        : '<div class="vd-bin-empty">' + ICON.trash + '<p>The bin is empty</p></div>';
      updateBinBadge();
    }
    list.addEventListener('click', async (e) => {
      const it = e.target.closest('.vd-bin-item'); if (!it) return; const id = it.dataset.id;
      const rb = e.target.closest('.bi-restore'), db = e.target.closest('.bi-del');
      if (rb) { rb.disabled = true; try { const r = await jpost('/api/trash/restore', { id }); showToast({ title: 'Restored', sub: String(r.path || '').replace(/^.*\//, '') }, 2600, 'ok'); refreshAfterChange(); } catch (er) { showToast(er.message, 3500, 'err'); } draw(); }
      if (db) {
        if (db.dataset.sure) { db.disabled = true; try { await jpost('/api/trash/delete', { id }); } catch (er) {} draw(); }
        else { db.dataset.sure = '1'; db.textContent = 'Sure? Tap again'; setTimeout(() => { if (document.body.contains(db)) { delete db.dataset.sure; db.textContent = 'Delete forever'; } }, 3000); }
      }
    });
    emp.onclick = () => {
      if (emp.dataset.sure) { emp.disabled = true; jpost('/api/trash/empty').then(() => { emp.disabled = false; delete emp.dataset.sure; emp.textContent = 'Empty bin'; draw(); }); }
      else { emp.dataset.sure = '1'; emp.textContent = 'Delete everything forever?'; setTimeout(() => { delete emp.dataset.sure; emp.textContent = 'Empty bin'; }, 3500); }
    };
    draw();
  };
  const bb = $('fmBin'); if (bb) bb.addEventListener('click', openRecycleBin);
  const sb = $('binSetBtn'); if (sb) sb.addEventListener('click', openRecycleBin);
  setTimeout(updateBinBadge, 2500);
})();

/* quality readout -> Playback stats: listen at the document so nothing in the player can swallow the tap */
(function () {
  let t0 = 0;
  const hit = (e) => {
    const el = e.target && e.target.closest && e.target.closest('#qualityReadout');
    if (!el) return;
    const now = Date.now(); if (now - t0 < 450) return; t0 = now;
    e.stopPropagation(); e.preventDefault && e.preventDefault();
    try { openPlaybackStats(); } catch (er) { try { showToast('Stats not available: ' + er.message, 3000, 'err'); } catch (x) {} }
  };
  ['pointerup', 'click'].forEach((n) => document.addEventListener(n, hit, true));
  const q = $('qualityReadout'); if (q) { q.setAttribute('role', 'button'); q.setAttribute('aria-label', 'Playback stats'); }
})();

/* ===== v2.12.2: volume slider (0-100%, fine at the low end) ===== */
(function () {
  const btn = $('volBtn'); if (!btn || $('volRange')) return;
  const wrap = document.createElement('div'); wrap.className = 'vol-wrap';
  wrap.innerHTML = '<input type="range" id="volRange" class="vol-range" min="0" max="100" step="1" value="100" aria-label="Volume"><span class="vol-bub" id="volBub">100%</span>';
  btn.insertAdjacentElement('afterend', wrap);
  const rng = $('volRange'), bub = $('volBub');
  // slider position -> gain: squared, so the first half of the slider is very quiet (phones whose lowest volume step is still loud)
  const toGain = (p) => Math.pow(p / 100, 2), toPos = (g) => Math.round(Math.sqrt(Math.max(0, Math.min(1, g))) * 100);
  const paint = () => { const p = Number(rng.value); rng.style.setProperty('--p', p + '%'); bub.textContent = p + '%'; };
  let dragging = false, hideT = 0;
  const showBub = () => { bub.classList.add('on'); clearTimeout(hideT); hideT = setTimeout(() => bub.classList.remove('on'), 900); };
  rng.addEventListener('input', () => {
    if (isScreenLocked) return;
    const p = Number(rng.value);
    try { if (video.muted && p > 0) video.muted = false; } catch (e) {}
    video.volume = toGain(p); paint(); showBub();
  });
  ['pointerdown', 'touchstart', 'click', 'pointerup'].forEach((n) => rng.addEventListener(n, (e) => e.stopPropagation(), { passive: true }));
  rng.addEventListener('pointerdown', () => { dragging = true; showBub(); });
  ['pointerup', 'pointercancel'].forEach((n) => rng.addEventListener(n, () => { dragging = false; }));
  const sync = () => { if (dragging) return; rng.value = video.muted ? 0 : toPos(video.volume); paint(); };
  video.addEventListener('volumechange', sync);
  sync(); setTimeout(sync, 1200);
})();


/* v2.12.6 task details: tap a task to see what it is doing, and view the subtitle file made so far */
(function taskInfo() {
  const clock = (sec) => { sec = Math.max(0, Math.round(sec || 0)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), r = sec % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(r).padStart(2, '0'); };
  const find = (id) => tasksData.find((t) => t.id === id);
  const step = (st, title, sub) => '<div class="tk-step ' + st + '"><i>' + (st === 'done' ? '&#10003;' : st === 'run' ? '' : '&middot;') + '</i><div><b>' + title + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</div></div>';
  function body(t) {
    const grp = taskGroup(t), inf = t.info || {}, done = grp === 'completed', live = grp === 'active';
    const word = { active: 'Running', paused: 'Paused', failed: 'Failed', aborted: 'Canceled', completed: 'Completed' }[grp];
    let h = '<div class="ps-row"><span>Status</span><b>' + (t.state === 'queued' ? 'Waiting in line' : word) + '</b></div>'
      + '<div class="ps-row"><span>Time</span><b>' + fmtMin(t.elapsed || 0) + '</b></div>'
      + '<div class="ps-row"><span>Progress</span><b>' + Math.round(t.pct == null ? (done ? 100 : 0) : t.pct) + '%</b></div>'
      + '<div class="ps-meter"><i style="width:' + Math.round(t.pct == null ? (done ? 100 : 0) : t.pct) + '%"></i></div>';
    if (t.type === 'ai') {
      const st = inf.stage || '';
      const audioOk = done || (st && st !== 'audio');
      const modelOk = done || inf.modelOk;
      const tot = inf.audTotal || 0, dn = done ? tot : Math.min(inf.audDone || 0, tot || 1e9);
      h += '<div class="ps-sec">What the AI is doing</div><div class="tk-steps">'
        + step(audioOk ? 'done' : live ? 'run' : 'wait', 'Audio read from the video')
        + step(modelOk ? 'done' : (live && audioOk) ? 'run' : 'wait', modelOk ? 'AI model loaded' : 'Loading the AI model', inf.model ? escapeHtml(inf.model) : '')
        + step(done ? 'done' : (live && modelOk) ? 'run' : 'wait', 'Voice sent to the AI', tot ? clock(dn) + ' of ' + clock(tot) : (modelOk ? '' : 'Starts after the model is loaded'))
        + step(done ? 'done' : (inf.lines ? 'run' : 'wait'), 'Subtitles generated', (inf.lines || 0) + ' lines' + (inf.lastText && !done ? '<em>&ldquo;' + escapeHtml(inf.lastText) + '&rdquo;</em>' : ''))
        + '</div>';
      if (t.msg) h += '<p class="ps-p dim">' + escapeHtml(t.msg) + '</p>';
      if (inf.hasPart || inf.lines) h += '<button type="button" class="pill-btn highlight tk-view" data-act="file">' + (done ? 'View subtitle file' : 'View file made so far (incomplete)') + '</button>';
      if (t.file) h += '<button type="button" class="pill-btn tk-view" data-act="open">Open video</button>';
    } else {
      if (t.speed) h += '<div class="ps-row"><span>Speed</span><b>' + t.speed.toFixed(2) + 'x</b></div>';
      if (t.height) h += '<div class="ps-row"><span>Quality</span><b>' + t.height + 'p</b></div>';
      if (t.msg) h += '<p class="ps-p dim">' + escapeHtml(t.msg) + '</p>';
    }
    return h;
  }
  function openInfo(id) {
    const t0 = find(id); if (!t0 || !window.astraSheet) return;
    const bd = astraSheet(astraSheetHead(t0.type === 'ai' ? 'AI SUBTITLES' : 'TASK', escapeHtml(cleanMediaTitle(t0.title || t0.file || ''))) + '<div class="ps-body"></div>', null, true);
    const bodyEl = bd.querySelector('.ps-body');
    const paint = () => { if (!document.body.contains(bd)) { clearInterval(iv); return; } const t = find(id); if (t) { const sc = bodyEl.scrollTop; bodyEl.innerHTML = body(t); bodyEl.scrollTop = sc; } };
    const iv = setInterval(paint, 1000); paint();
    bd.addEventListener('click', (e) => {
      const b = e.target.closest('.tk-view'); if (!b) return;
      const t = find(id); if (!t) return;
      if (b.dataset.act === 'open') { bd.querySelector('.ps-x').click(); openByPath(t.file); }
      else openFile(id);
    });
  }
  function openFile(id) {
    const t0 = find(id); if (!t0) return;
    const bd = astraSheet(astraSheetHead('SUBTITLE FILE', escapeHtml(cleanMediaTitle(t0.title || ''))) + '<div class="ps-body"><pre class="tk-file">Loading…</pre></div><div class="ps-foot"></div>', null, true);
    const pre = bd.querySelector('.tk-file'), foot = bd.querySelector('.ps-foot'), scroller = bd.querySelector('.ps-body');
    let first = true;
    const load = async () => {
      if (!document.body.contains(bd)) { clearInterval(iv); return; }
      const t = find(id) || t0, key = t.info && t.info.key; if (!key) return;
      try {
        const r = await fetch('/api/ai/subs/vtt?key=' + key); const txt = r.ok ? await r.text() : 'Nothing generated yet.';
        const stick = first || scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 30;
        pre.textContent = txt.trim() || 'Nothing generated yet.'; first = false;
        if (stick) scroller.scrollTop = scroller.scrollHeight;
        foot.textContent = taskGroup(t) === 'completed' ? 'Finished file' : 'Incomplete: still being made. Updates by itself.';
      } catch (e) {}
    };
    const iv = setInterval(load, 2000); load();
  }
  tasksList.addEventListener('click', (e) => {
    if (e.target.closest('.tc-btns')) return;
    const c = e.target.closest('.tcard'); if (c && c.dataset.id) openInfo(c.dataset.id);
  });
})();


/* v2.12.11 audio channels: stereo / mono / left / right (native player) */
(function () {
  const KEY = 'astra_chan', chips = document.getElementById('chanChips'); if (!chips) return;
  let cur = 'stereo'; try { cur = localStorage.getItem(KEY) || 'stereo'; } catch (e) {}
  const apply = () => {
    chips.querySelectorAll('[data-chan]').forEach((b) => b.classList.toggle('active', b.dataset.chan === cur));
    try { if (window.AstraNative && AstraNative.channels) AstraNative.channels(cur); } catch (e) {}
  };
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('[data-chan]'); if (!b) return;
    cur = b.dataset.chan; try { localStorage.setItem(KEY, cur); } catch (er) {}
    apply();
  });
  apply();
})();


/* ------------------------------------------------------------------ */
/* 2.13.0: swipe gestures, next-episode countdown, A-B repeat, bookmarks, PiP */
/* ------------------------------------------------------------------ */
(function () {
  const N = () => window.AstraNative;
  const inFs = () => !!document.fullscreenElement || document.body.classList.contains('fake-fs-on');

  /* --- swipe: left = brightness, right = volume (fullscreen only) --- */
  const hud = document.createElement('div');
  hud.className = 'gest-v';
  hud.innerHTML = '<span class="gv-ic"></span><div class="gv-bar"><i></i></div><b class="gv-n"></b>';
  playerWrapper.appendChild(hud);
  const IC = {
    b: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    v: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>'
  };
  let hudT = 0;
  const showHud = (label, frac) => {
    const left = label === 'Brightness';
    hud.classList.toggle('left', !left); hud.classList.toggle('right', left);   // bar shows on the opposite side of the finger
    hud.querySelector('.gv-ic').innerHTML = left ? IC.b : IC.v;
    hud.querySelector('i').style.height = Math.round(frac * 100) + '%';
    hud.querySelector('.gv-n').textContent = Math.round(frac * 100) + '%';
    hud.classList.add('show'); clearTimeout(hudT); hudT = setTimeout(() => hud.classList.remove('show'), 700);
  };
  let bright = -1, soft = null;
  const setBright = (v) => {
    bright = Math.max(0.02, Math.min(1, v));
    if (N() && N().brightness) { try { N().brightness(bright); } catch (e) {} }
    else {
      if (!soft) { soft = document.createElement('div'); soft.className = 'gest-dim'; playerWrapper.appendChild(soft); }
      soft.style.opacity = String(1 - bright);
    }
  };
  const getBright = () => {
    if (bright >= 0) return bright;
    try { if (N() && N().getBrightness) return Number(N().getBrightness()) || 0.5; } catch (e) {}
    return 1;
  };
  let g = null, swiped = false;
  ['touchLeft', 'touchRight'].forEach((id) => {
    const z = $(id); if (!z) return;
    const side = id === 'touchLeft' ? 'l' : 'r';
    z.addEventListener('pointerdown', (e) => {
      if (!prefs.swipeGest || !inFs() || isScreenLocked || e.pointerType === 'mouse' || window.__astraPinch) return;
      g = { y: e.clientY, x: e.clientX, on: false, id: e.pointerId, h: Math.max(160, z.getBoundingClientRect().height),
            start: side === 'l' ? getBright() : (video.muted ? 0 : video.volume) };
    });
    z.addEventListener('pointermove', (e) => {
      if (!g || e.pointerId !== g.id || window.__astraPinch) return;
      const dy = g.y - e.clientY, dx = e.clientX - g.x;
      if (!g.on) {
        if (Math.abs(dy) < 16 || Math.abs(dy) < Math.abs(dx) * 1.4) return;
        g.on = true; try { z.setPointerCapture(e.pointerId); } catch (er) {}
      }
      const v = Math.max(0, Math.min(1, g.start + dy / (g.h * 1.3)));
      if (side === 'l') { setBright(v); showHud('Brightness', Math.max(0.02, v)); }
      else { if (video.muted && v > 0) video.muted = false; video.volume = v; showHud('Volume', v); }
    });
    const end = () => { if (g && g.on) { swiped = true; setTimeout(() => { swiped = false; }, 350); } g = null; };
    z.addEventListener('pointerup', end); z.addEventListener('pointercancel', end);
    z.addEventListener('click', (e) => { if (swiped) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  });

  /* --- next episode countdown --- */
  const cd = document.createElement('div');
  cd.className = 'next-cd';
  cd.innerHTML = '<div class="nc-t"><small>Next episode in <b class="nc-n">5</b></small><span class="nc-name"></span></div><button type="button" class="pill-btn nc-cancel">Cancel</button><button type="button" class="pill-btn highlight nc-now">Play now</button>';
  playerWrapper.appendChild(cd);
  let cdTimer = 0;
  const stopCd = () => { clearInterval(cdTimer); cdTimer = 0; cd.classList.remove('show'); };
  window.astraNextCountdown = () => {
    const idx = currentVideoList.findIndex(isActiveItem);
    const nx = idx === -1 ? null : currentVideoList[idx + 1];
    if (!nx) return;
    if (!prefs.nextCount) { playAdjacentEpisode(1, true); return; }
    let n = 5;
    cd.querySelector('.nc-n').textContent = n;
    cd.querySelector('.nc-name').textContent = nx.name || '';
    cd.classList.add('show');
    clearInterval(cdTimer);
    cdTimer = setInterval(() => {
      n--;
      if (n <= 0) { stopCd(); playAdjacentEpisode(1, true); return; }
      cd.querySelector('.nc-n').textContent = n;
    }, 1000);
  };
  cd.querySelector('.nc-cancel').onclick = (e) => { e.stopPropagation(); stopCd(); };
  cd.querySelector('.nc-now').onclick = (e) => { e.stopPropagation(); stopCd(); playAdjacentEpisode(1, true); };
  video.addEventListener('play', stopCd);
  video.addEventListener('loadstart', stopCd);

  /* --- A-B repeat --- */
  let A = null, B = null;
  const fmt = (t) => { t = Math.max(0, Math.floor(t)); const h = Math.floor(t / 3600), m = Math.floor(t % 3600 / 60), s = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
  const abState = () => { const el = $('abState'); if (el) el.textContent = A == null ? 'Off' : (B == null ? 'A ' + fmt(A) : fmt(A) + ' → ' + fmt(B)); };
  $('abSetA').onclick = () => { A = absoluteTime(); if (B != null && B <= A) B = null; abState(); showToast('A set: ' + fmt(A), 1400); };
  $('abSetB').onclick = () => { if (A == null) { showToast('Set A first', 1600); return; } const t = absoluteTime(); if (t <= A + 0.5) { showToast('B must be after A', 1600); return; } B = t; abState(); showToast('Looping ' + fmt(A) + ' to ' + fmt(B), 1800); };
  $('abClear').onclick = () => { A = B = null; abState(); };
  video.addEventListener('timeupdate', () => {
    if (A != null && B != null) { const t = absoluteTime(); if (t >= B || t < A - 1) { seekToTargetSecond(A, true); } }
  });
  video.addEventListener('loadstart', () => { A = B = null; abState(); });

  /* --- bookmarks (per video, stored on this phone) --- */
  const bmKey = () => 'astra_bm:' + (activeVideoPath || '');
  const bmGet = () => { try { return JSON.parse(localStorage.getItem(bmKey()) || '[]'); } catch (e) { return []; } };
  const bmSet = (a) => { try { localStorage.setItem(bmKey(), JSON.stringify(a)); } catch (e) {} };
  const bmDraw = () => {
    const list = bmGet().sort((a, b) => a.t - b.t), box = $('bmList');
    $('bmCount').textContent = list.length;
    box.innerHTML = '';
    list.forEach((b) => {
      const r = document.createElement('div'); r.className = 'bm-row';
      const go = document.createElement('button'); go.type = 'button'; go.className = 'bm-go'; go.textContent = fmt(b.t) + (b.n ? '  ' + b.n : '');
      go.onclick = () => { seekToTargetSecond(b.t); };
      const del = document.createElement('button'); del.type = 'button'; del.className = 'bm-del'; del.setAttribute('aria-label', 'Delete bookmark'); del.textContent = '×';
      del.onclick = () => { bmSet(bmGet().filter((x) => x.t !== b.t)); bmDraw(); };
      r.append(go, del); box.appendChild(r);
    });
  };
  $('bmAdd').onclick = () => {
    if (!activeVideoPath) { showToast('Play a video first', 1600); return; }
    const t = Math.floor(absoluteTime()), a = bmGet();
    if (!a.some((x) => Math.abs(x.t - t) < 2)) a.push({ t });
    bmSet(a); bmDraw(); showToast('Bookmark added at ' + fmt(t), 1400);
  };
  video.addEventListener('loadedmetadata', bmDraw);
  bmDraw();

  /* --- picture in picture --- */
  const pipBtn = $('pipBtn');
  if (pipBtn) pipBtn.onclick = (e) => {
    e.stopPropagation();
    let ok = false; try { ok = N() && N().pip && N().pip(); } catch (er) {}
    if (!ok) showToast('Picture-in-picture is not available here', 2200);
  };
  const syncPip = () => { try { if (N() && N().pipAuto) N().pipAuto(prefs.pip !== false); } catch (e) {} };
  syncPip(); const pp = $('prefPip'); if (pp) pp.addEventListener('change', syncPip);
  const bu = $('prefBgUpdate'), syncBu = () => { try { if (N() && N().bgUpdate) N().bgUpdate(prefs.bgUpdate !== false); } catch (e) {} };
  if (bu) bu.addEventListener('change', syncBu);

  /* --- embedded subtitle style → native subtitle view --- */
  const pushSub = () => {
    if (!(N() && N().subStyle)) return;
    try {
      const size = parseFloat($('rngSubSize').value) * (parseFloat($('rngSubScale').value) / 100) * 0.8;
      const bgOp = parseInt($('rngSubBgOp').value, 10) || 0;
      const edge = ($('chkSubBorder').checked && parseFloat($('rngSubOutline').value) > 0) ? 1 : ($('chkSubShadow').checked ? 2 : 0);
      N().subStyle(size, $('colSubText').value, $('colSubBgCol').value || '#000000', bgOp, edge, $('colSubBorder').value, $('chkSubBold').checked, parseFloat($('rngSubPos').value) || 0);
    } catch (e) {}
  };
  document.querySelectorAll('#tabSubs input, #tabSubs select').forEach((el) => { el.addEventListener('input', pushSub); el.addEventListener('change', pushSub); });
  setTimeout(pushSub, 1500);
  video.addEventListener('loadedmetadata', () => setTimeout(pushSub, 300));
})();
