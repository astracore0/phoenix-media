{
  const boot = (window.location.hash || '').replace(/^#/, '');
  if (boot.startsWith('player/')) { pendingDeepLink = boot; navigateTo(boot); }
  else navigateTo(boot && boot !== 'player' ? boot : 'home');
}
loadLibrary(true);

/* ------------------------------------------------------------------ */
/* v1.15 precise sliders: - / + buttons (hold to repeat) around every settings slider */
(function fineSliders() {
  document.querySelectorAll('input.custom-range').forEach((rng) => {
    if (rng.parentElement.classList.contains('rng-wrap') || rng.closest('.vsl-wrap')) return;
    const wrap = document.createElement('div'); wrap.className = 'rng-wrap';
    rng.parentNode.insertBefore(wrap, rng);
    const mk = (txt, dir, label) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'rng-btn'; b.textContent = txt; b.setAttribute('aria-label', label);
      const step = () => {
        const st = parseFloat(rng.step) || 1, mn = parseFloat(rng.min), mx = parseFloat(rng.max);
        const dec = (String(st).split('.')[1] || '').length;
        let v = Math.min(mx, Math.max(mn, parseFloat(rng.value) + dir * st));
        rng.value = v.toFixed(dec);
        rng.dispatchEvent(new Event('input', { bubbles: true })); rng.dispatchEvent(new Event('change', { bubbles: true }));
      };
      let t1 = null, t2 = null;
      const stop = () => { clearTimeout(t1); clearInterval(t2); };
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); step(); t1 = setTimeout(() => { t2 = setInterval(step, 70); }, 450); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, stop));
      return b;
    };
    const solo = rng.classList.contains('sync-rng');
    if (solo) wrap.classList.add('solo');
    if (!solo) wrap.appendChild(mk('−', -1, 'Decrease'));
    const hold = document.createElement('div'); hold.className = 'rng-hold';
    const hb = document.createElement('span'); hb.className = 'rng-hb'; hold.appendChild(hb); hold.appendChild(rng);
    wrap.appendChild(hold);
    if (!solo) wrap.appendChild(mk('+', 1, 'Increase'));
    const upd = () => {
      const mn = parseFloat(rng.min) || 0, mx = parseFloat(rng.max), f = ((parseFloat(rng.value) - mn) / (((isNaN(mx) ? 100 : mx) - mn) || 1));
      const row = rng.closest('.slider-row'), lab = row && row.querySelector('.val, label span[id^="lbl"]');
      hb.textContent = solo ? `${parseFloat(rng.value) > 0 ? '+' : ''}${(parseFloat(rng.value) || 0).toFixed(2)}s` : (lab && lab.textContent.trim() ? lab.textContent.trim() : rng.value);
      const w = rng.clientWidth || 0;
      if (w) hb.style.left = (8 + Math.max(0, Math.min(1, f)) * (w - 16)) + 'px';
    };
    rng.addEventListener('input', () => { upd(); requestAnimationFrame(upd); });
    rng.addEventListener('change', () => requestAnimationFrame(upd));
    try { new ResizeObserver(upd).observe(rng); } catch (e) {}
    rng._hbUpd = upd; upd();
    setInterval(() => { if (rng.offsetParent) upd(); }, 700);
  });
})();

['play', 'pause', 'seeked', 'ratechange'].forEach((ev) => video.addEventListener(ev, () => setTimeout(assSyncAnims, 0)));

// small click animations on the player buttons (arrows nudge, speaker pops)
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('#volBtn');
  if (!b) return;
  b.classList.remove('anim'); void b.offsetWidth; b.classList.add('anim');
  setTimeout(() => b.classList.remove('anim'), 450);
}, true);
video.addEventListener('volumechange', syncVolIcon);

/* ---- subtitle: save to file / remove / generate again ---- */
function vttToSrtClient(v) {
  let n = 0;
  return String(v).replace(/\r/g, '').split(/\n\n+/).map((b) => {
    const L = b.split('\n'); const i = L.findIndex((x) => x.includes('-->'));
    if (i < 0) return '';
    const t = L[i].replace(/\./g, ',').replace(/<[^>]+>/g, '');
    const txt = L.slice(i + 1).join('\n').replace(/^<(?:ass|pos|position):[^>]*>/gm, '').trim();
    return txt ? `${++n}\n${t}\n${txt}\n` : '';
  }).filter(Boolean).join('\n');
}
/* Saved things go to Download/<AppName>-subtitles and Download/<AppName>-backup (the app name comes from Settings > App name). */
function appFolder(kind) {
  let n = 'Phoenix Media';
  try { n = localStorage.getItem('astra_appname') || n; } catch (e) {}
  n = n.replace(/[^A-Za-z0-9]+/g, '') || 'PhoenixMedia';
  return n + '-' + kind;
}
const subDownload = async () => {
  const row = subTrackList.querySelector('.opt-row.selected');
  if (!row || !mainTrack.src || row.textContent.trim() === 'Off') { showToast('Pick a subtitle first', 2200); return; }
  try {
    const base = (cleanMediaTitle(activeVideoPath.split('/').pop() || 'subtitles') || 'subtitles').replace(/[\\/:*?"<>|]+/g, ' ');
    const txt = await (await fetch(mainTrack.src)).text();
    if (window.astraNativeSave) {   // app: save into Download/<AppName>-subtitles
      const where = window.astraNativeSave(`${base}.srt`, vttToSrtClient(txt), appFolder('subtitles'));
      showToast(where ? 'Subtitle saved: ' + where : 'Could not save the subtitle', 3500, where ? 'ok' : 'err');
      try { if (typeof refreshDownloads === 'function') refreshDownloads(); } catch (e) {}
      return;
    }
    const blob = new Blob([vttToSrtClient(txt)], { type: 'application/x-subrip' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${base}.srt`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    showToast('Subtitle saved (.srt)', 2200);
  } catch (e) { showToast('Could not save the subtitle', 2500); }
};
const subRemove = async () => {
  const row = subTrackList.querySelector('.opt-row.selected');
  if (!row || row.textContent.trim() === 'Off') { showToast('Nothing to remove - subtitles are off', 2200); return; }
  if (!row.dataset.aiKey && !row.dataset.extPath) { showToast('Built-in tracks cannot be removed - choose Off instead', 3000); return; }
  if (!(await astraConfirm('The selected subtitle will be removed.', { title: 'Remove subtitle?', ok: 'Remove', danger: true }))) return;
  if (row.dataset.aiKey) {
    try { const r = await fetch('/api/ai/subs/remove', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: row.dataset.aiKey }) }); const j = await r.json(); if (!r.ok) { showToast(j.error || 'Could not remove', 3000); return; } } catch (e) { showToast('Server not reachable', 2500); return; }
    aiShow(null);
  }
  row.remove();
  const off = subTrackList.querySelector('.opt-row');
  if (off) off.click();
  showToast('Subtitle removed', 2000);
  if (activeVideoPath) aiCheck(activeVideoPath, false);
};
// "Generate" turns into "Generate again" once this mode + language already has a result
(function () {
  const lbl = aiUi.gen.querySelector('span');
  const sync = (info) => { lbl.textContent = info && info.state === 'done' ? 'Generate again' : 'Generate'; };
  const _show = aiShow; aiShow = function (info) { _show(info); sync(info); };
  aiUi.gen.onclick = async () => {
    if (!activeVideoPath) return;
    const again = lbl.textContent === 'Generate again';
    if (again && !(await astraConfirm('A fresh subtitle will replace the existing one. To keep it and add another, change the mode or language first.', { title: 'Replace subtitle?', ok: 'Replace' }))) return;
    const res = await fetch('/api/ai/subs', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ file: activeVideoPath, audioTrack: activeAudioStreamIndex, lang: aiUi.lang.value, translate: aiUi.tr.checked, songs: aiUi.songs.checked, online: aiUi.online.checked, engine: curEngineKey(), fallback: curFallbackKey(), mode: aiMode, priority: true, from: Math.floor(absoluteTime() || 0), force: again }) });
    const info = await res.json();
    if (info.error) { showToast(info.error, 5000); return; }
    if (again) { const old = subTrackList.querySelector(`[data-ai-key="${info.key}"]`); if (old) old.remove(); }
    aiShow(info);
    if (info.state === 'done') { aiCheck(activeVideoPath, true); return; }
    aiStartPolling(activeVideoPath);
  };
})();
// the file picker must be visible inside fullscreen too (only the player is fullscreen): park it in the player while open
(function () {
  const m = $('subPickerModal'), home = m.parentNode;
  const place = () => { const host = document.fullscreenElement || ($('playerWrapper').classList.contains('fake-fs') ? $('playerWrapper') : null); (host || home).appendChild(m); };
  new MutationObserver(() => { if (m.classList.contains('open')) place(); else if (m.parentNode !== home) home.appendChild(m); }).observe(m, { attributes: true, attributeFilter: ['class'] });
})();

/* ===== v1.20 settings widgets (Compact Dropdown + Inline Custom Combo Box) ===== */
(function () {
  const fmtT = (sec) => (sec < 1 ? "0 s" : sec < 90 ? `${Math.round(sec)} seconds` : `${Math.floor(sec / 60)} min ${Math.round(sec % 60)} s`);
  const fmtMB = (mb) => (mb >= 1024 && mb % 1024 === 0 ? `${mb / 1024} GB` : `${mb} MB`);
  const PRESETS = [0, 1, 5, 10];
  const picks = [...document.querySelectorAll(".mem-pick")];
  const tcOf = (key) => key === "preBufMB10";
  const SAVE_ICON = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>';
  const CHEV_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';

  function noteText(key, mb) {
    const sec = bufSeconds(mb, tcOf(key)), real = tcOf(key) && mb > 0 ? Math.max(5, sec) : sec;
    return mb > 0
      ? `≈ ${fmtT(real)} of ${activeVideoPath ? "this video" : "a typical 720p video"} is loaded before it starts${sec >= 600 ? " (max 10 min)" : ""}`
      : (tcOf(key) ? "Starts after a 5 second head start" : "Starts right away");
  }

  function render(el) {
    const key = el.dataset.mem, mb = Number(prefs[key]) || 0, isCompact = el.classList.contains("compact");
    const isPreset = PRESETS.includes(mb);
    const editing = el.dataset.edit === "1" || (isCompact && !isPreset);
    el.innerHTML = "";

    const sel = document.createElement("select");
    sel.className = "pref-select";
    sel.setAttribute("aria-label", "Pre-buffer memory");
    PRESETS.forEach((p) => sel.add(new Option(p ? `${p} MB` : "Off", String(p))));
    if (!isPreset && !isCompact) sel.add(new Option(`${fmtMB(mb)} (custom)`, "cur"));
    sel.add(new Option("Custom…", "custom"));
    sel.value = editing ? "custom" : (isPreset ? String(mb) : "cur");

    const extNote = document.getElementById(`note-${key}`);
    const updateNote = (valMb) => {
      const txt = noteText(key, valMb);
      if (extNote) extNote.textContent = txt;
      const inNote = el.querySelector(".mem-note");
      if (inNote) inNote.textContent = txt;
    };

    sel.onchange = () => {
      if (sel.value === "custom") { el.dataset.edit = "1"; render(el); return; }
      if (sel.value === "cur") return;
      prefs[key] = Number(sel.value);
      el.dataset.edit = "0";
      savePrefs();
      renderAll();
    };

    if (editing) {
      const comboWrap = document.createElement("div");
      comboWrap.className = "prebuf-custom-combo";

      const box = document.createElement("div");
      box.className = "prebuf-combo-box";

      const inp = document.createElement("input");
      inp.type = "number";
      inp.min = "0";
      inp.max = "4096";
      inp.step = "1";
      inp.value = String(mb || 50);
      inp.setAttribute("aria-label", "Custom MB");
      inp.oninput = () => updateNote(Math.max(0, parseFloat(inp.value) || 0));

      const unit = document.createElement("span");
      unit.className = "prebuf-unit";
      unit.textContent = "MB";

      const arrowBtn = document.createElement("button");
      arrowBtn.type = "button";
      arrowBtn.className = "prebuf-arrow-btn";
      arrowBtn.title = "Select preset";
      arrowBtn.innerHTML = CHEV_ICON;

      el.appendChild(sel);
      box.append(inp, unit, arrowBtn);

      const saveBtn = document.createElement("button");
      saveBtn.type = "button";
      saveBtn.className = "prebuf-save-btn";
      saveBtn.title = "Save custom buffer";
      saveBtn.innerHTML = SAVE_ICON;
      saveBtn.onclick = () => {
        const n = Math.max(0, Math.round((parseFloat(inp.value) || 0) * 100) / 100);
        prefs[key] = n;
        el.dataset.edit = PRESETS.includes(n) ? "0" : "1";
        savePrefs();
        renderAll();
        showToast(`Pre-buffer saved: ${fmtMB(n)}`, 1400);
      };
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); saveBtn.click(); } });

      comboWrap.append(box, saveBtn);
      el.appendChild(comboWrap);

      requestAnimationFrame(() => {
        const csBtn = el.querySelector(".cs-btn");
        if (csBtn) {
          el.querySelector(".cs").classList.add("prebuf-hidden-cs");
          arrowBtn.onclick = (e) => { e.stopPropagation(); csBtn.click(); };
        }
      });
    } else {
      el.appendChild(sel);
    }

    if (!isCompact) {
      const note = document.createElement("div");
      note.className = "mem-note";
      el.appendChild(note);
    }
    updateNote(mb);
  }

  function renderAll() { picks.forEach((p) => render(p)); }
  picks.forEach((p) => p.addEventListener('astra-refresh', () => render(p)));
  window.renderMemPickers = renderAll;
  renderAll();
})();
// auto-play toggles inside the player settings
document.querySelectorAll('[data-pref]').forEach((el) => {
  el.checked = prefs[el.dataset.pref] !== false && !!prefs[el.dataset.pref];
  el.addEventListener('change', () => { prefs[el.dataset.pref] = el.checked; savePrefs(); const o = document.getElementById('pref' + el.dataset.pref[0].toUpperCase() + el.dataset.pref.slice(1)); if (o) o.checked = el.checked; document.querySelectorAll('[data-pref="' + el.dataset.pref + '"]').forEach((x) => { x.checked = el.checked; }); });
});
['prefAutoPlay', 'prefAutoNext'].forEach((id) => { const el = $(id); if (el) el.addEventListener('change', () => { document.querySelectorAll('[data-pref="' + id.slice(4, 5).toLowerCase() + id.slice(5) + '"]').forEach((m) => { m.checked = el.checked; }); }); });
// every Save button: store everything now (and sync to the other devices)
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('.save-btn');
  if (!b) return;
  try { saveCurrentSettings(); savePrefs(); if (typeof window.syncFlush === 'function') window.syncFlush(); } catch (x) {}
  const sp = b.querySelector('span'), old = sp ? sp.textContent : '';
  b.classList.add('saved'); if (sp) sp.textContent = 'Saved';
  setTimeout(() => { b.classList.remove('saved'); if (sp) sp.textContent = old; }, 1400);
});

// Sliders: a tap on the bar no longer jumps the value (it used to change by accident while scrolling the panel).
// Grab the round handle and drag, or use the - / + buttons. Vertical swipes scroll the panel.
(function () {
  const near = (r, e) => {
    const min = +r.min || 0, max = +r.max || 100, ratio = max > min ? (r.value - min) / (max - min) : 0;
    const box = r.getBoundingClientRect(), thumb = 24;
    return Math.abs(e.clientX - (box.left + thumb / 2 + ratio * (box.width - thumb))) <= 30;
  };
  document.addEventListener('pointerdown', (e) => {
    const r = e.target;
    if (!r || r.tagName !== 'INPUT' || r.type !== 'range' || r.id === 'timelineSlider' || !r.closest('.settings-modal, .settings-card, .prefs-card')) return;
    if (!near(r, e)) { e.preventDefault(); r.blur(); if (!window._sliderHint || Date.now() - window._sliderHint > 4000) { window._sliderHint = Date.now(); showToast('Drag the handle or use − / +', 1800); } }
  }, true);
})();

// Name tips: touch tips require a genuine stationary 650 ms hold.
// Android browsers synthesize mouseover after taps; ignore those completely.
(function () {
  const bubble = document.createElement('div');
  bubble.className = 'tip-bubble';
  document.body.appendChild(bubble);
  let timer = null, hideT = null, shown = null, startX = 0, startY = 0, activePointer = null;
  const clearHold = () => {
    clearTimeout(timer);
    timer = null;
    document.querySelectorAll('.tip-hold').forEach((x) => x.classList.remove('tip-hold'));
    activePointer = null;
  };
  const hide = () => {
    clearTimeout(hideT);
    bubble.classList.remove('on');
    shown = null;
  };
  const place = (b) => {
    bubble.textContent = b.dataset.tip;
    bubble.style.maxWidth = '220px';
    bubble.classList.add('on');
    const r = b.getBoundingClientRect(), bw = bubble.offsetWidth, bh = bubble.offsetHeight;
    let top = r.top - bh - 10;
    if (top < 6) top = r.bottom + 10;
    if (top + bh > innerHeight - 6) top = r.top - bh - 10;
    const left = Math.max(8, Math.min(innerWidth - bw - 8, r.left + r.width / 2 - bw / 2));
    bubble.style.left = left + 'px';
    bubble.style.top = Math.max(6, top) + 'px';
  };
  const show = (b) => {
    shown = b;
    place(b);
    clearTimeout(hideT);
    hideT = setTimeout(hide, 2200);
  };
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest && e.target.closest('[data-tip]');
    hide();
    clearHold();
    if (!b || e.pointerType === 'mouse') return;
    activePointer = e.pointerId;
    startX = e.clientX; startY = e.clientY;
    b.classList.add('tip-hold');
    b.style.setProperty('--tip-hold', '650ms');
    timer = setTimeout(() => {
      if (activePointer !== e.pointerId) return;
      b.classList.remove('tip-hold');
      show(b);
      window._tipJust = b;
    }, 650);
  }, true);
  document.addEventListener('pointermove', (e) => {
    if (activePointer !== null && e.pointerId === activePointer &&
        (Math.abs(e.clientX - startX) > 9 || Math.abs(e.clientY - startY) > 9)) clearHold();
  }, true);
  ['pointerup', 'pointercancel', 'scroll', 'touchmove'].forEach((ev) => {
    document.addEventListener(ev, clearHold, { capture: true, passive: true });
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-tip]');
    if (b && b === window._tipJust) {
      e.preventDefault();
      e.stopPropagation();
    }
    window._tipJust = null;
  }, true);
  document.addEventListener('contextmenu', (e) => {
    if (e.target.closest && e.target.closest('[data-tip]')) e.preventDefault();
  });
  // Physical mouse hover only. Never infer hover from pointerover/mouseover on touch devices.
  if (window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    document.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      const b = e.target.closest && e.target.closest('[data-tip]');
      if (!b) { hide(); return; }
      if (b !== shown) {
        clearTimeout(timer);
        timer = setTimeout(() => show(b), 450);
      }
    });
    document.addEventListener('pointerout', (e) => {
      if (e.pointerType === 'mouse') hide();
    });
  }
})();

/* ===== Low-memory mode (v1.21) =====
   Auto = on for phones that report <= 2 GB RAM or <= 4 cores. While it is on:
   - the home / library / history pages are emptied (thumbnails + DOM freed) when the player opens, and rebuilt when you come back
   - a video that sits paused outside the player for 90 s is unloaded (its buffer is released) and reopened at the same spot when you return
   - effects (blur, shadows, transitions) are off and the subtitle clock ticks half as often */
var videoUnloaded = false, unloadPos = 0, idleSince = 0;
function isLite() {
  const m = prefs.lite;
  if (m === 'on') return true;
  if (m === 'off') return false;
  return (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
}
function applyLite() { document.documentElement.classList.toggle('lite', isLite()); }
function liteEnterPlayer() {
  if (!isLite()) return;
  try { thumbQueue.length = 0; } catch (e) {}
  [seriesCardsGrid, $('historyGrid'), $('explorerContent')].forEach((el) => { if (el) el.replaceChildren(); });
  if (videoUnloaded && lastOpen.rel) { videoUnloaded = false; inspectMediaAndPlay(lastOpen.title, lastOpen.rel, unloadPos); }
}
function liteLeavePlayer() { idleSince = Date.now(); }
setInterval(() => {
  if (!isLite() || currentView === 'player' || videoUnloaded || !activeVideoPath || !video.getAttribute('src')) return;
  if (!video.paused) { idleSince = Date.now(); return; }
  if (Date.now() - idleSince < 90000) return;
  try {
    unloadPos = absoluteTime() || 0; videoUnloaded = true;
    video.removeAttribute('src'); video.load();
  } catch (e) { videoUnloaded = false; }
}, 10000);
applyLite();
const _lite = $('prefLite'); if (_lite) _lite.addEventListener('change', applyLite);


/* ------------------------------------------------------------------ */
/* v1.21 subtitle row actions (save / remove sit next to the name)     */
(function subRowActions() {
  const ICON_SAVE = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
  const ICON_DEL = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>';
  const mkBtn = (cls, label, icon, fn) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'row-act-btn ' + cls; b.setAttribute('aria-label', label); b.title = label; b.innerHTML = icon;
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
    return b;
  };
  function decorate() {
    subTrackList.querySelectorAll('.opt-row').forEach((row, i) => {
      if (i === 0 || row.querySelector('.row-act')) return; // first row is "Off"
      const name = document.createElement('span'); name.className = 'sub-name';
      while (row.firstChild) name.appendChild(row.firstChild);
      const act = document.createElement('span'); act.className = 'row-act';
      act.appendChild(mkBtn('ra-save', 'Save subtitle as .srt', ICON_SAVE, subDownload));
      act.appendChild(mkBtn('ra-del', 'Remove subtitle', ICON_DEL, subRemove));
      row.appendChild(name); row.appendChild(act);
    });
  }
  new MutationObserver(decorate).observe(subTrackList, { childList: true, subtree: true });
  decorate();
})();

/* ------------------------------------------------------------------ */
/* v1.21 safer sliders: a scroll or a stray tap never changes a setting */
(function safeSliders() {
  document.querySelectorAll('.settings-modal input.custom-range').forEach((rng) => {
    let startVal = null, sx = 0, sy = 0, locked = false, guard = false, engaged = false;
    const restore = () => { guard = true; rng.value = startVal; rng.dispatchEvent(new Event('input', { bubbles: true })); rng.dispatchEvent(new Event('change', { bubbles: true })); guard = false; };
    rng.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') { startVal = null; return; }
      startVal = rng.value; sx = e.clientX; sy = e.clientY; locked = false; engaged = false;
      // Only a grab on the thumb moves the value; touching the bare track is ignored
      const r = rng.getBoundingClientRect(), mn = +rng.min, mx = +rng.max;
      const thumbX = r.left + ((+rng.value - mn) / (mx - mn || 1)) * r.width;
      if (Math.abs(e.clientX - thumbX) > 28) locked = true;
    });
    rng.addEventListener('pointermove', (e) => {
      if (startVal === null || engaged) return;
      const dx = Math.abs(e.clientX - sx), dy = Math.abs(e.clientY - sy);
      if (dy > 8 && dy > dx) { locked = true; if (rng.value !== startVal) restore(); }
      else if (dx > 6) engaged = true;
    });
    rng.addEventListener('input', (e) => { if (!guard && locked && startVal !== null) { e.stopImmediatePropagation(); restore(); } }, true);
    ['pointerup', 'pointercancel'].forEach((ev) => rng.addEventListener(ev, () => { setTimeout(() => { startVal = null; locked = false; }, 0); }));
    rng.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  });
})();


/* ------------------------------------------------------------------ */
/* v1.22 custom UI: dropdowns, color picker, confirm dialog            */
(function customUI() {
  const CHEV = '<svg class="cs-chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
  const CHECK = '<svg class="cs-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
  let cur = null;
  function closePop() { if (!cur) return false; cur.menu.remove(); cur.btn.classList.remove('open'); cur.btn.setAttribute('aria-expanded', 'false'); cur = null; return true; }
  window.__closePop = closePop;
  // Rectangle of el in the coordinate space of its container (the player is rotated in fake fullscreen)
  function rectIn(el, box) {
    const r = el.getBoundingClientRect();
    if (box === document.body) return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    if (box.classList.contains('fake-fs')) {
      const inv = new DOMMatrix(getComputedStyle(box).transform).inverse();
      const p = [[r.left, r.top], [r.right, r.top], [r.left, r.bottom], [r.right, r.bottom]].map(([x, y]) => inv.transformPoint(new DOMPoint(x, y)));
      const xs = p.map((q) => q.x), ys = p.map((q) => q.y), l = Math.min(...xs), t = Math.min(...ys);
      return { left: l, top: t, right: Math.max(...xs), bottom: Math.max(...ys), width: Math.max(...xs) - l, height: Math.max(...ys) - t };
    }
    const c = box.getBoundingClientRect(), ox = c.left + box.clientLeft, oy = c.top + box.clientTop;
    return { left: r.left - ox, top: r.top - oy, right: r.right - ox, bottom: r.bottom - oy, width: r.width, height: r.height };
  }
  function openPop(btn, anchor, build, cls) {
    if (cur && cur.btn === btn) { closePop(); return; }
    closePop();
    const box = btn.closest('.player-wrapper') || document.body;
    const menu = document.createElement('div'); menu.className = 'cs-menu ' + (cls || ''); menu.setAttribute('role', 'listbox');
    menu.style.position = box === document.body ? 'fixed' : 'absolute'; menu.style.visibility = 'hidden';
    build(menu, closePop); box.appendChild(menu);
    const tr = rectIn(anchor, box);
    const cw = box === document.body ? innerWidth : box.clientWidth, ch = box === document.body ? innerHeight : box.clientHeight;
    menu.style.minWidth = Math.max(tr.width, cls === 'cc-menu' ? 0 : 150) + 'px';
    const mw = menu.offsetWidth, mh = menu.scrollHeight, below = ch - tr.bottom - 10, above = tr.top - 10;
    const down = mh <= below || below >= above, avail = Math.max(120, down ? below : above);
    menu.style.maxHeight = avail + 'px';
    const h = Math.min(mh, avail);
    menu.style.left = Math.max(8, Math.min(tr.left, cw - mw - 8)) + 'px';
    menu.style.top = (down ? tr.bottom + 6 : tr.top - h - 6) + 'px';
    menu.dataset.dir = down ? 'down' : 'up'; menu.style.visibility = '';
    btn.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); cur = { menu, btn };
    const on = menu.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' });
  }
  document.addEventListener('pointerdown', (e) => { if (cur && !cur.menu.contains(e.target) && !cur.btn.contains(e.target)) closePop(); }, true);
  document.addEventListener('scroll', (e) => { if (cur && !cur.menu.contains(e.target)) closePop(); }, true);
  window.addEventListener('resize', closePop);
  document.addEventListener('keydown', (e) => {
    if (!cur) return;
    if (e.key === 'Escape') { e.stopPropagation(); const b = cur.btn; closePop(); b.focus(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const items = [...cur.menu.querySelectorAll('.cs-opt:not(:disabled)')]; if (!items.length) return;
      e.preventDefault(); const i = items.indexOf(document.activeElement);
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    }
  }, true);

  const valDesc = (proto) => Object.getOwnPropertyDescriptor(proto, 'value');
  function enhanceSelect(sel) {
    if (sel._cs) return; sel._cs = true;
    if (sel.hasAttribute('data-pills')) {
      const g = document.createElement('div'); g.className = 'pill-group' + (sel.dataset.pills === 'scroll' ? ' scroll' : ''); g.setAttribute('role', 'radiogroup');
      sel.parentNode.insertBefore(g, sel); g.appendChild(sel); sel.classList.add('cs-native'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
      if (sel.closest('.setting-item')) sel.closest('.setting-item').classList.add('has-pills');
      const paint = () => g.querySelectorAll('.pill-opt').forEach((p) => { const on = p.dataset.v === sel.value; p.classList.toggle('active', on); p.setAttribute('aria-checked', on ? 'true' : 'false'); if (on && g.classList.contains('scroll')) { try { const x = p.offsetLeft - (g.clientWidth - p.offsetWidth) / 2; g.scrollLeft = Math.max(0, x); } catch (e) {} } });
      const build = () => {
        g.querySelectorAll('.pill-opt').forEach((p) => p.remove());
        [...sel.options].forEach((o) => {
          if (o.hidden) return;
          const p = document.createElement('button'); p.type = 'button'; p.className = 'pill-opt'; p.dataset.v = o.value; p.setAttribute('role', 'radio'); p.disabled = o.disabled;
          if (o.dataset.ok) p.insertAdjacentHTML('afterbegin', '<span class="dot-ok"></span>');
          p.appendChild(document.createTextNode(o.textContent.trim().replace(/^\u2713\s*/, '')));
          p.onclick = () => { sel.value = o.value; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); };
          g.insertBefore(p, sel);
        });
        paint();
      };
      const d = valDesc(HTMLSelectElement.prototype);
      Object.defineProperty(sel, 'value', { get() { return d.get.call(sel); }, set(v) { d.set.call(sel, v); paint(); }, configurable: true });
      sel.addEventListener('change', paint);
      try { new MutationObserver(() => build()).observe(sel, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-ok', 'disabled', 'hidden'] }); } catch (e) {}
      build();
      return;
    }
    const w = document.createElement('div'); w.className = 'cs'; w.style.cssText = sel.style.cssText; sel.style.cssText = '';
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cs-btn';
    b.setAttribute('aria-haspopup', 'listbox'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', sel.getAttribute('aria-label') || 'Choose an option');
    b.innerHTML = '<span class="cs-val"></span>' + CHEV;
    const MARK = '<svg class="cs-ok" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="8 12.5 11 15.5 16 9"/></svg>';
    sel.parentNode.insertBefore(w, sel); w.appendChild(b); w.appendChild(sel);
    sel.classList.add('cs-native'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
    const sync = () => { const o = sel.options[sel.selectedIndex]; const v = b.querySelector('.cs-val'); v.textContent = o ? o.textContent.trim() : ''; if (o && o.dataset.ok) v.insertAdjacentHTML('beforeend', ' ' + MARK); };
    const d = valDesc(HTMLSelectElement.prototype);
    Object.defineProperty(sel, 'value', { get() { return d.get.call(sel); }, set(v) { d.set.call(sel, v); sync(); }, configurable: true });
    sel.addEventListener('change', sync); sync();
    b.onclick = () => openPop(b, b, (menu) => {
      [...sel.options].forEach((o, i) => {
        if (o.hidden) return;
        const it = document.createElement('button'); it.type = 'button'; it.className = 'cs-opt' + (i === sel.selectedIndex ? ' on' : '');
        it.setAttribute('role', 'option'); it.disabled = o.disabled; it.innerHTML = '<span></span>' + CHECK; it.firstChild.textContent = o.textContent.trim(); if (o.dataset.ok) it.firstChild.insertAdjacentHTML('beforeend', ' ' + MARK);
        it.onclick = () => { sel.value = o.value; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); closePop(); b.focus(); };
        menu.appendChild(it);
      });
    });
  }
  const SWATCHES = ['#ffffff', '#fde047', '#fbbf24', '#fb923c', '#ef4444', '#f472b6', '#a78bfa', '#ffb27a', '#22d3ee', '#4ade80', '#9ca3af', '#000000'];
  function enhanceColor(inp) {
    if (inp._cs) return; inp._cs = true;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cc-btn'; b.setAttribute('aria-haspopup', 'dialog'); b.setAttribute('aria-label', 'Pick a color'); b.innerHTML = '<i></i>';
    inp.parentNode.insertBefore(b, inp); inp.classList.add('cs-native'); inp.tabIndex = -1;
    const sync = () => { b.firstChild.style.background = inp.value; };
    const d = valDesc(HTMLInputElement.prototype);
    Object.defineProperty(inp, 'value', { get() { return d.get.call(inp); }, set(v) { d.set.call(inp, v); sync(); }, configurable: true });
    sync();
    const set = (v) => { inp.value = v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); };
    b.onclick = () => openPop(b, b, (menu) => {
      const g = document.createElement('div'); g.className = 'cc-grid';
      SWATCHES.forEach((c) => {
        const s = document.createElement('button'); s.type = 'button'; s.className = 'cc-sw cs-opt' + (c === inp.value.toLowerCase() ? ' on' : ''); s.style.background = c; s.setAttribute('aria-label', c);
        s.onclick = () => { set(c); closePop(); }; g.appendChild(s);
      });
      const hex = document.createElement('input'); hex.className = 'cc-hex'; hex.maxLength = 7; hex.value = inp.value; hex.setAttribute('aria-label', 'Hex color');
      hex.oninput = () => { if (/^#[0-9a-f]{6}$/i.test(hex.value)) set(hex.value.toLowerCase()); };
      menu.appendChild(g); menu.appendChild(hex);
    }, 'cc-menu');
  }
  const scan = (root) => {
    root.querySelectorAll('select').forEach(enhanceSelect);
    root.querySelectorAll('input[type="color"]').forEach(enhanceColor);
  };
  scan(document);
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) { if (n.matches('select')) enhanceSelect(n); else if (n.matches('input[type="color"]')) enhanceColor(n); else scan(n); } }))).observe(document.body, { childList: true, subtree: true });

  // Confirm dialog (replaces the browser's confirm box)
  window.astraConfirm = (message, o = {}) => new Promise((resolve) => {
    const host = document.fullscreenElement || document.body;
    const scrim = document.createElement('div'); scrim.className = 'dlg-scrim';
    scrim.innerHTML = '<div class="dlg" role="alertdialog" aria-modal="true"><h4></h4><p></p><div class="dlg-act"><button type="button" class="pill-btn dlg-cancel">Cancel</button><button type="button" class="pill-btn dlg-ok"></button></div></div>';
    scrim.querySelector('h4').textContent = o.title || 'Are you sure?';
    scrim.querySelector('p').textContent = message || '';
    const ok = scrim.querySelector('.dlg-ok'); ok.textContent = o.ok || 'Confirm'; ok.classList.add(o.danger ? 'danger' : 'highlight');
    const done = (v) => { document.removeEventListener('keydown', key, true); scrim.classList.remove('on'); setTimeout(() => scrim.remove(), 160); resolve(v); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
    document.addEventListener('keydown', key, true);
    ok.onclick = () => done(true); scrim.querySelector('.dlg-cancel').onclick = () => done(false);
    scrim.addEventListener('pointerdown', (e) => { if (e.target === scrim) done(false); });
    host.appendChild(scrim); requestAnimationFrame(() => scrim.classList.add('on')); scrim.querySelector('.dlg-cancel').focus();
  });
})();


/* ===== v1.21.1: online AI, cover art, next/previous bar, animation switch ===== */
(function v1211() {
  /* --- online AI settings (Settings > Subtitles) --- */
  const PRESETS = { groq: { base: 'https://api.groq.com/openai/v1', models: ['whisper-large-v3', 'whisper-large-v3-turbo'] }, openai: { base: 'https://api.openai.com/v1', models: ['whisper-1'] }, custom: { base: '', models: [] } };
  const st = $('onlineAiState'), key = $('oaKey'), base = $('oaBase'), model = $('oaModel'), preset = $('oaPreset'), mSel = $('oaModelSel'), chk = $('oaCheck');
  const INFO = 'Faster and more exact than offline, and can translate. Needs internet and your own API key. The key stays on this phone.';
  const say = (t, k) => { chk.textContent = t || ''; chk.className = 'sub-note' + (k ? ' ' + k : ''); };
  function paintModels(sel) {
    const p = preset.value, custom = p === 'custom';
    mSel.innerHTML = '<option value="all">All models (best first)</option>' + PRESETS[p].models.map((m) => `<option value="${m}">${m}</option>`).join('');
    const cs = mSel.closest('.oa-f').querySelector('.cs'); if (cs) cs.style.display = custom ? 'none' : '';
    mSel.style.display = custom ? 'none' : ''; model.style.display = custom ? '' : 'none'; $('oaBaseRow').style.display = custom ? '' : 'none';
    mSel.value = sel && PRESETS[p].models.includes(sel) ? sel : 'all';
    if (custom) model.value = sel && sel !== 'all' ? sel : '';
  }
  const curModel = () => preset.value === 'custom' ? (model.value.trim() || 'all') : mSel.value;
  function applyState(c) {
    key.value = ''; key.placeholder = c.configured ? c.hint + '  (saved, type to replace)' : 'Paste key';
    preset.value = c.base === PRESETS.groq.base ? 'groq' : c.base === PRESETS.openai.base ? 'openai' : 'custom';
    base.value = c.base; paintModels(c.model);
    st.textContent = c.configured ? 'Ready · ' + (c.model === 'all' ? 'all models, best first' : c.model) : INFO;
    $('oaRemove').style.display = c.configured ? '' : 'none';
    const on = aiUi.online, row = $('aiOnlineRow');
    on.disabled = !c.configured; $('aiOnlineHint').textContent = c.configured ? '(uses your API)' : '(add key in Settings)';
    if (!c.configured) on.checked = false;
    else if (!aiLocal && !on.checked) on.checked = true;      // nothing local to fall back on
    aiUi.gen.disabled = aiUi.all.disabled = !(aiLocal || c.configured);
    row.classList.toggle('dim', !c.configured);
    if (c.configured && !aiLocal) on.checked = true;
    else if (c.configured) { try { const p = localStorage.getItem('astra_ai_engine'); if (p === 'online' && !on.checked) on.checked = true; else if (p === 'vosk' && on.checked) on.checked = false; } catch (e) {} }
    if (window.astraSyncEngine) astraSyncEngine();
  }
  function load() { return fetch('/api/ai/online').then((r) => r.json()).then(applyState).catch(() => {}); }
  preset.addEventListener('change', () => { if (PRESETS[preset.value].base) base.value = PRESETS[preset.value].base; paintModels('all'); say(''); });
  $('oaShow').onclick = () => { const show = key.type === 'password'; key.type = show ? 'text' : 'password'; $('oaShow').classList.toggle('on', show); };
  $('oaSave').onclick = async () => {
    const body = { base: base.value.trim(), model: curModel(), test: true }; if (key.value.trim()) body.key = key.value.trim();
    const btn = $('oaSave'); btn.disabled = true; say('Checking the key...', '');
    try {
      const r = await fetch('/api/ai/online', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j2 = await r.json();
      if (!r.ok) { say('✗ ' + (j2.error || 'Could not save'), 'bad'); showToast(j2.error || 'Could not save', 3000, 'err'); return; }
      key.type = 'password'; $('oaShow').classList.remove('on'); applyState(j2);
      if (j2.valid === true) { say('✓ ' + j2.checkMsg, 'good'); showToast('Key is valid and saved', 2200, 'ok'); }
      else if (j2.valid === false) say('✗ ' + j2.checkMsg, 'bad');
      else say(j2.checkMsg || 'Saved', 'warn');
      if (j2.configured && !aiUi.online.checked) { aiUi.online.checked = true; aiUi.online.dispatchEvent(new Event('change')); }
    } catch (e) { say('✗ Could not save', 'bad'); } finally { btn.disabled = false; }
  };
  $('oaRemove').onclick = async () => {
    if (!(await astraConfirm('The saved key is deleted from this device. Offline subtitles still work.', { title: 'Remove API key?', ok: 'Remove', danger: true }))) return;
    try { const r = await fetch('/api/ai/online', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clear: true }) }); applyState(await r.json()); say(''); showToast('Key removed', 1800); } catch (e) {}
  };
  paintModels('all'); if (PRESETS[preset.value].base) base.value = PRESETS[preset.value].base;
  setTimeout(load, 400);

  /* --- animation switch (Settings > Preferences; same rules as Low-memory mode) --- */
  function paintAnim() { document.documentElement.classList.toggle('no-anim', prefs.anim === false); }
  const pa = $('prefAnim');
  if (pa) { pa.checked = prefs.anim !== false; pa.onchange = () => { prefs.anim = pa.checked; savePrefs(); paintAnim(); showToast(pa.checked ? 'Animations on' : 'Animations off', 1800, pa.checked ? 'ok' : 'warn'); }; }
  paintAnim();

  /* --- next / previous --- */
  const pName = $('prevEpName'), nName = $('nextEpName'), pB = $('btnPrevEp'), nB = $('btnNextEp');
  function label(it) { if (!it) return '-'; const p = epCardParts(it); return (p.tag ? p.tag + ' \u00b7 ' : '') + p.title; }
  window.updateNavBar = function () {
    const i = currentVideoList.findIndex(isActiveItem), prev = i > 0 ? currentVideoList[i - 1] : null, next = i >= 0 ? currentVideoList[i + 1] : null;
    pB.disabled = !prev; nB.disabled = !next; pName.textContent = prev ? label(prev) : 'First episode'; nName.textContent = next ? label(next) : 'Last episode';
  };
  pB.onclick = () => playAdjacentEpisode(-1); nB.onclick = () => playAdjacentEpisode(1);
  video.addEventListener('loadedmetadata', updateNavBar);
  const oldRender = renderInlinePlaylist; renderInlinePlaylist = function () { const r = oldRender.apply(this, arguments); updateNavBar(); return r; };
  updateNavBar();

})();

/* ===== v1.24 Nav, Chapter Pill & Paused Info Overlay ===== */
(function initV124Hooks() {
  const ytCenterPauseBadge = $("ytCenterPauseBadge");
  if (ytCenterPauseBadge) ytCenterPauseBadge.onclick = (e) => { e.stopPropagation(); if (!isScreenLocked) togglePlayPause(); };
  const chLbl = $("chapterLabel");
  if (chLbl) chLbl.onclick = (e) => { e.stopPropagation(); toggleChaptersPanel(); };

  function syncPausedOverlay() {
    const paused = video.paused && !!activeVideoPath && !video.ended && !internalPause;
    const chPanel = $("chaptersPanel");
    const panelOpen = settingsModal.classList.contains("open") || playerEpisodesDrawer.classList.contains("open") || (chPanel && chPanel.classList.contains("open"));
    playerWrapper.classList.toggle("is-paused-ui", paused && !panelOpen && !isScreenLocked);
    playerWrapper.classList.toggle("vid-paused", !!activeVideoPath && video.paused);   // top-left title shows only while playing

    const fileName = (activeVideoPath || "").split("/").pop() || "";
    const { title, tag } = formatCardHeader(fileName);
    const seriesName = (curSeriesName() || title || "PHOENIX MEDIA").toUpperCase();

    if ($("pausedSeriesBadge")) $("pausedSeriesBadge").textContent = seriesName;
    if ($("pausedAnimeTitle")) $("pausedAnimeTitle").textContent = tag ? (title + " · " + tag) : title;

    const epName = findCustomEpInfo(fileName);
    if ($("pausedEpDesc")) $("pausedEpDesc").textContent = epName || "";

    if ($("pausedWatchedPill")) {
      $("pausedWatchedPill").textContent = "Watched: " + formatTime(absoluteTime()) + " / " + formatTime(getDuration());
    }

    const h = video.videoHeight;
    const qStr = h > 0 ? (h + "p") : ($("qualityValue") ? $("qualityValue").textContent : "Auto");
    const fpsStr = (typeof currentVideoFps !== "undefined" && currentVideoFps > 0) ? ("@" + (Math.round(currentVideoFps * 100) / 100) + "fps") : "";
    const bitStr = sourceIs10Bit ? "10 Bit" : "8 Bit";
    if ($("pausedTechPill")) {
      $("pausedTechPill").textContent = qStr + fpsStr + " • " + bitStr;
    }
  }
  ["play", "playing", "pause", "loadedmetadata", "emptied"].forEach((ev) => video.addEventListener(ev, syncPausedOverlay));
  new MutationObserver(syncPausedOverlay).observe(settingsModal, { attributes: true, attributeFilter: ["class"] });
  new MutationObserver(syncPausedOverlay).observe(playerEpisodesDrawer, { attributes: true, attributeFilter: ["class"] });
  if ($("chaptersPanel")) new MutationObserver(syncPausedOverlay).observe($("chaptersPanel"), { attributes: true, attributeFilter: ["class"] });
})();

/* ===== v1.21.7: Files page, quality 4K, guest mode, button tips ===== */
(function v1217() {
  /* --- guest (friend through a tunnel): hide owner-only controls --- */
  fetch('/api/whoami').then((r) => r.json()).then((d) => { if (d.guest) { document.documentElement.classList.add('guest'); } }).catch(() => {});

  /* --- Files: folder suggestions while typing, count follows the screen height --- */
  const inp = $('storagePathInputField'), box = $('pathSuggest');
  let sTimer = null, sSeq = 0;
  const maxRows = () => Math.max(3, Math.min(10, Math.floor((window.innerHeight * 0.42) / 46)));
  function hideSuggest() { box.classList.remove('open'); box.innerHTML = ''; }
  async function suggest() {
    const v = inp.value;
    const i = v.lastIndexOf('/');
    const dir = i <= 0 ? '/' : v.slice(0, i), prefix = v.slice(i + 1);
    const seq = ++sSeq;
    try {
      const r = await fetch(`/api/storage/suggest?dir=${encodeURIComponent(dir)}&prefix=${encodeURIComponent(prefix)}&max=${maxRows()}`);
      const d = await r.json();
      if (seq !== sSeq || document.activeElement !== inp) return;
      box.innerHTML = '';
      (d.items || []).forEach((it) => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ps-item'; b.setAttribute('role', 'option');
        b.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg><span></span>';
        b.querySelector('span').textContent = it.name;
        b.onpointerdown = (e) => { e.preventDefault(); inp.value = it.fullPath + '/'; hideSuggest(); exploreFolder(it.fullPath); };
        box.appendChild(b);
      });
      box.classList.toggle('open', box.children.length > 0);
    } catch (e) { hideSuggest(); }
  }
  inp.addEventListener('input', () => { clearTimeout(sTimer); sTimer = setTimeout(suggest, 120); });
  inp.addEventListener('focus', () => { clearTimeout(sTimer); sTimer = setTimeout(suggest, 60); });
  inp.addEventListener('blur', () => setTimeout(hideSuggest, 120));
  inp.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideSuggest(); if (e.key === 'Enter') hideSuggest(); });
  if (!inp.value && libraryRoot) inp.value = libraryRoot;

  /* --- quality: 1080p / 4K warning + memory estimate --- */
  const sel = $('prefQuality'), info = $('qualityInfo');
  const Q = {
    mb5: { name: '1080p capped at 5 Mbps', mem: 160, rate: '5 Mbps', pre: 40, cpu: 'a fast phone or PC' },
    fhd: { name: 'Full HD 1080p', mem: 160, rate: '8 Mbps', pre: 40, cpu: 'a fast phone or PC' },
    qhd: { name: '2K 1440p', mem: 300, rate: '12 Mbps', pre: 70, cpu: 'a fast PC (many phones cannot keep up live)' },
    uhd: { name: '4K 2160p', mem: 520, rate: '18 Mbps', pre: 120, cpu: 'a very fast PC (most phones cannot keep up live)' }
  };
  function paintQ() {
    const q = Q[prefs.quality];
    info.style.display = q ? '' : 'none';
    if (!q) return;
    const ram = navigator.deviceMemory ? ` This device reports about ${navigator.deviceMemory} GB RAM.` : '';
    $('qualityInfoTitle').textContent = q.name + ' selected';
    $('qualityInfoText').textContent = `Heavy: about ${q.mem} MB of RAM for decoding plus about ${q.rate} of data. Needs ${q.cpu}.${ram} Applies to 10-bit / HEVC videos that are converted live; 8-bit videos play at their own size.`;
  }
  sel.addEventListener('change', async () => {
    const q = Q[sel.value];
    paintQ();
    if (!q) return;
    const ok = await astraConfirm(`${q.name} needs about ${q.mem} MB of RAM and ${q.rate}. It may stutter on phones. The 10-bit pre-buffer will be raised to ${q.pre} MB so playback has a head start.`, { title: `Use ${q.name}?`, ok: 'Use it', danger: true });
    if (!ok) { prefs.quality = 'auto'; sel.value = 'auto'; savePrefs(); paintQ(); if (isTranscodingMode && activeVideoPath) seekToTargetSecond(absoluteTime(), true, true); return; }
    if ((Number(prefs.preBufMB10) || 0) < q.pre) { prefs.preBufMB10 = q.pre; savePrefs(); document.querySelectorAll('.mem-pick').forEach((p) => p.dispatchEvent(new Event('astra-refresh'))); }
    showToast(`${q.name} on: heavy on memory`, 3200, 'warn');
  });
  paintQ();

  /* --- every button explains itself on hold/hover --- */
  const TIPS = {
    bigPlayBtn: 'Play or pause', closeSubPickerModalBtn: 'Close the subtitle list', openDrawerBtn: 'Open the menu', closeDrawerBtn: 'Close the menu', btnRescanLibrary: 'Scan the library folder again for new videos',
    openClearHistoryModalBtn: 'Delete all watch history', btnTasksClear: 'Remove finished entries from the list', btnTasksStopAll: 'Stop every running job',
    btnPrevEp: 'Play the previous episode', btnNextEp: 'Play the next episode', prevEpBtn: 'Previous episode', nextEpBtn: 'Next episode',
    heroResumeBtn: 'Continue the last video where you stopped', chaptersBtn: 'Show chapters', closeEpisodesDrawerBtn: 'Close the episode list',
    btnSubDownload: 'Save this subtitle as a file', btnSubRemove: 'Remove the selected subtitle', oaSave: 'Save the online AI settings', oaRemove: 'Delete the saved API key', oaShow: 'Show or hide the key'
  };
  function tipFor(b) {
    if (TIPS[b.id]) return TIPS[b.id];
    const t = (b.getAttribute('aria-label') || b.getAttribute('title') || '').trim();
    if (t) return t;
    const sp = (b.textContent || '').replace(/\s+/g, ' ').trim();
    return sp ? sp.charAt(0).toUpperCase() + sp.slice(1) : '';
  }
  function tipAll(root) {
    root.querySelectorAll('button, .icon-btn, .pill-btn, .action-btn, .chip-preset, .mode-card').forEach((b) => {
      if (b.hasAttribute('data-tip') || b.closest('.kp, .cs-menu')) return;
      const t = tipFor(b); if (!t) return;
      b.setAttribute('data-tip', t); if (!b.getAttribute('aria-label') && !(b.textContent || '').trim()) b.setAttribute('aria-label', t);
      b.setAttribute('data-tip-pos', b.closest('.site-header, .upload-zone-bar, .folder-action-bar, .view-header') ? 'b' : 't');
    });
  }
  tipAll(document);
  let tipT = null;
  new MutationObserver(() => { clearTimeout(tipT); tipT = setTimeout(() => tipAll(document), 250); }).observe(document.body, { childList: true, subtree: true });
})();


/* ===== TV Cast & Smart TV Wi-Fi Connect ===== */
(function initTvConnect() {
  const tvBtn = $("tvCastBtn");
  const tvModal = $("tvConnectModal");
  const closeTv = $("closeTvModalBtn");
  const nativeBtn = $("btnNativeCast");
  const scanBtn = $("btnScanTvDevices");
  const devsBox = $("tvDevicesList");
  const urlsBox = $("tvUrlsList");
  if (!tvBtn || !tvModal) return;

  async function scanDevices() {
    if (!devsBox) return;
    devsBox.innerHTML = '<span style="color:var(--muted);">Scanning local Wi-Fi devices...</span>';
    try {
      const data = await (await fetch("/api/network/devices", { cache: "no-store" })).json();
      const connected = data.connected || [];
      const nearby = data.nearby || [];
      devsBox.innerHTML = "";

      connected.forEach((d) => {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;justify-content:space-between;background:var(--surface-2);padding:7px 10px;border-radius:8px;border:1px solid rgba(46,230,166,0.35);";
        row.innerHTML = `<div><b style="color:#fff;">${escapeHtml(d.label)}</b><div style="font-size:0.7rem;color:var(--muted);">${escapeHtml(d.ip)}${d.isSelf ? " (This Device)" : ""}</div></div>
          <span style="font-size:0.66rem;font-weight:800;color:var(--mint);">CONNECTED</span>`;
        devsBox.appendChild(row);
      });

      nearby.forEach((d) => {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;justify-content:space-between;background:var(--surface-2);padding:7px 10px;border-radius:8px;border:1px solid var(--line);";
        row.innerHTML = `<div><b style="color:#e2e8f0;">${escapeHtml(d.label)}</b><div style="font-size:0.7rem;color:var(--muted);">${escapeHtml(d.ip)}</div></div>
          <span style="font-size:0.66rem;font-weight:700;color:#ffb27a;">ON WI-FI</span>`;
        devsBox.appendChild(row);
      });

      if (!connected.length && !nearby.length) {
        devsBox.innerHTML = '<span style="color:var(--muted);">No other device is connected right now.</span>';
      }
    } catch (e) {
      devsBox.textContent = "Device scan failed";
    }
  }

  // In fullscreen the app hides every page element outside the player, so the window has to live inside the fullscreen element to be seen.
  function placeTvModal() {
    const fe = document.fullscreenElement;
    const want = fe && fe !== document.documentElement ? fe : document.body;
    if (tvModal.parentElement !== want) want.appendChild(tvModal);
    tvModal.classList.remove('astra-hide');
  }
  async function openTvModal() {
    placeTvModal();
    tvModal.classList.add("open");
    scanDevices();
    urlsBox.innerHTML = "Checking Wi-Fi IP...";
    try {
      const data = await (await fetch("/api/network/info")).json();
      const urls = data.urls || [];
      if (!urls.length) {
        urlsBox.innerHTML = '<span style="color:var(--muted);">Turn on Wi-Fi or the hotspot, then open this again.</span>';
        return;
      }
      urlsBox.innerHTML = "";
      urls.forEach((u) => {
        const epHash = typeof deepLinkFor === "function" && activeVideoPath ? deepLinkFor(activeVideoPath) : "";
        const fullUrl = u.url + epHash;
        const row = document.createElement("div");
        row.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;background:var(--surface-2);padding:8px 10px;border-radius:8px;border:1px solid var(--line);";
        row.innerHTML = `<code style="font-size:0.78rem;color:#ffb27a;word-break:break-all;">${escapeHtml(fullUrl)}</code>
          <button type="button" class="pill-btn highlight mini">Copy</button>`;
        row.querySelector("button").onclick = () => {
          if (navigator.clipboard) navigator.clipboard.writeText(fullUrl).catch(() => {});
          showToast("TV Link copied!", 1800);
        };
        urlsBox.appendChild(row);
      });
    } catch (e) {
      urlsBox.textContent = "Could not fetch local IP";
    }
  }

  tvBtn.onclick = (e) => {
    e.stopPropagation();
    if (isScreenLocked) return;
    openTvModal();
  };
  if (scanBtn) scanBtn.onclick = () => scanDevices();
  if (closeTv) closeTv.onclick = () => { tvModal.classList.remove("open"); setTimeout(() => { if (tvModal.parentElement !== document.body) document.body.appendChild(tvModal); }, 300); };
  tvModal.addEventListener("pointerdown", (e) => { if (e.target === tvModal) tvModal.classList.remove("open"); });

  if (nativeBtn) {
    nativeBtn.onclick = async () => {
      if (video && video.remote && typeof video.remote.prompt === "function") {
        try {
          await video.remote.prompt();
          tvModal.classList.remove("open");
          return;
        } catch (err) {}
      }
      showToast("Browser cast is not available. Open the Wi-Fi link below in the TV browser", 3500, "warn");
    };
  }
})();
