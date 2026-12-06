// Bridge between the native player controls (NativeControls.kt) and the web player.
// Native controls call window.astraNc.*; when a page panel (settings sheet, episode list, cast) closes
// they are brought back with AstraNative.ncResume().
(function () {
  const $ = (id) => document.getElementById(id);
  const vid = () => $('videoElement');
  window.astraNc = {
    next() { const b = $('btnNextEp'); if (b) b.click(); },
    prev() { const b = $('btnPrevEp'); if (b) b.click(); },
    back() { try { if (typeof toggleFullscreen === 'function') toggleFullscreen(); } catch (e) {} },
    // play / seek go through the web player so its state (pause screen, history, subtitles) stays in step
    toggle() { const v = vid(); if (!v) return; if (v.paused) v.play(); else v.pause(); },
    seekBy(sec) { const v = vid(); if (!v) return; const d = isFinite(v.duration) ? v.duration : 1e9; v.currentTime = Math.max(0, Math.min(d, v.currentTime + sec)); },
    seekTo(sec) { const v = vid(); if (v) v.currentTime = Math.max(0, sec); },
    mute() { const v = vid(); if (v) v.muted = !v.muted; },
    cast() { const b = $('tvCastBtn'); if (b) b.click(); },
    // open one of the page's panels: video / subs / episodes
    panel(name) {
      const sm = $('settingsModal'), dr = $('playerEpisodesDrawer');
      if (name === 'episodes') { if (dr) dr.classList.add('open'); return; }
      if (name === 'chapters') { const cp = $('chaptersPanel'); if (cp) cp.classList.add('open'); return; }
      if (!sm) return;
      ensureUi(sm);
      setView(name === 'subs' ? 'subs' : 'video');
      sm.classList.add('open');
    },
    info() {
      const t = $('playerCurrentTitle'), m = $('topMetaLine'), q = $('qualityReadout'), v = vid();
      return { t: t ? t.textContent.trim() : '', s: m ? m.textContent.trim() : '', q: q ? q.textContent.trim() : '', m: !!(v && v.muted), k: this.skipLabel() };
    },
    // chapters for the native seekbar: [{s: start seconds, t: title}]
    chapters() { try { return (typeof chapters !== 'undefined' ? chapters : []).map((c) => ({ s: c.start, t: c.title })); } catch (e) { return []; } },
    // the page's "Skip opening / ending" or "Next chapter" button, shown natively instead
    skipLabel() {
      const a = $('skipOpBtn'), b = $('skipChapterBtn');
      const vis = (x) => x && x.style.display !== 'none';
      if (vis(a)) { const t = $('skipOpText'); return (t && t.textContent.trim()) || 'Skip'; }
      if (vis(b) && typeof navMode !== 'undefined' && navMode === 'chapter') return 'Next chapter';
      return '';
    },
    skip() { const a = $('skipOpBtn'), b = $('skipChapterBtn'); const vis = (x) => x && x.style.display !== 'none'; if (vis(a)) a.click(); else if (vis(b)) b.click(); },
    title() { return this.info().t; }
  };
  // ---- settings panel as a streaming-app menu: one view at a time (video / filters / subs / ai / eq) ----
  const TITLES = { video: 'Video', filters: 'Filters', subs: 'Audio & Subtitles', ai: 'AI subtitles', eq: 'Audio equalizer' };
  const BACK = { filters: 'video', ai: 'subs', eq: 'subs' };
  const CHEV = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';
  function act(label, hint, go, id) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'nc-act'; if (id) b.id = id;
    b.innerHTML = '<span class="nc-act-t"><b>' + label + '</b><small>' + hint + '</small></span>' + CHEV;
    b.onclick = (e) => { e.stopPropagation(); go(); };
    return b;
  }
  function setView(v) {
    const sm = $('settingsModal'); if (!sm) return;
    sm.dataset.ncView = v;
    const t = sm.querySelector('.nc-title'); if (t) t.textContent = TITLES[v] || '';
    const back = sm.querySelector('.nc-back'); if (back) back.style.display = BACK[v] ? '' : 'none';
    const sc = sm.querySelector('.modal-body, .tab-scroll'); if (sc) sc.scrollTop = 0; sm.scrollTop = 0;
    if (v === 'video') {
      const q = $('qList'); // direct-play videos have no quality list: say so instead of showing an empty card
      let note = $('ncQNote');
      if (!note) { note = document.createElement('p'); note.id = 'ncQNote'; note.className = 'ai-hint'; q.parentNode.insertBefore(note, q.nextSibling); }
      const empty = !q || !q.children.length;
      note.textContent = empty ? 'Original quality: this video plays directly, no conversion.' : '';
      note.style.display = empty ? '' : 'none';
    }
  }
  function ensureUi(sm) {
    if (sm.querySelector('.nc-head')) return;
    const head = document.createElement('div'); head.className = 'nc-head';
    head.innerHTML = '<button type="button" class="nc-back" aria-label="Back"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 6l-6 6 6 6"/></svg></button><span class="nc-title"></span><button type="button" class="nc-x" aria-label="Close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
    sm.insertBefore(head, sm.firstChild);
    head.querySelector('.nc-back').onclick = (e) => { e.stopPropagation(); setView(BACK[sm.dataset.ncView] || 'video'); };
    head.querySelector('.nc-x').onclick = (e) => { e.stopPropagation(); sm.classList.remove('open'); };
    // Video: quality card, then Advanced view and Filters
    const tq = $('tabQuality');
    if (tq) {
      const box = document.createElement('div'); box.className = 'nc-acts nc-video-acts';
      box.appendChild(act('Advanced view', 'Frames, resolution and decoder, live', () => { const q = $('qualityReadout'); if (q) q.click(); }));
      box.appendChild(act('Filters', 'Presets, sharpness, brightness, colour', () => setView('filters')));
      tq.appendChild(box);
    }
    // Audio & Subtitles: AI subtitles and equalizer open below as their own views
    const ts = $('tabSubs'), ta = $('tabAudio');
    if (ts) { const box = document.createElement('div'); box.className = 'nc-acts nc-subs-acts'; box.appendChild(act('AI subtitles', 'Make subtitles from the audio', () => setView('ai'))); const c = ts.querySelector('.card'); if (c) c.after(box); else ts.appendChild(box);
      const h6 = ts.querySelector('.card .card-head h6'); if (h6) h6.textContent = 'Subtitles'; }
    if (ta) { const h6 = ta.querySelector('.card .card-head h6'); if (h6) h6.textContent = 'Audio';
      const box = document.createElement('div'); box.className = 'nc-acts nc-audio-acts'; box.appendChild(act('Audio equalizer', 'Bands, reverb, boost, surround', () => setView('eq'))); ta.appendChild(box); }
  }
  const sm = $('settingsModal'), dr = $('playerEpisodesDrawer'), cm = document.getElementById('tvConnectModal');
  const check = () => {
    const cp = $('chaptersPanel');
    const open = (sm && sm.classList.contains('open')) || (dr && dr.classList.contains('open')) || (cm && cm.classList.contains('open')) || (cp && cp.classList.contains('open'));
    if (!open && document.documentElement.classList.contains('astra-nc')) { try { AstraNative.ncResume(); } catch (e) {} }
  };
  [sm, dr, cm, $('chaptersPanel')].forEach((el) => { if (el) new MutationObserver(check).observe(el, { attributes: true, attributeFilter: ['class'] }); });
})();

// ---- Native settings pages: rows are read from the web settings, changes set the same control ----
(function () {
  astraNc.section = function (sec) {
    const out = [];
    document.querySelectorAll('#view-settings .settings-card[data-sec="' + sec + '"]').forEach((card) => {
      if (card.classList.contains('gone') || card.style.display === 'none') return;
      card.querySelectorAll('.setting-item').forEach((item) => {
        if (item.style.display === 'none' || item.classList.contains('web-only') || item.classList.contains('host-only')) return;
        const el = item.querySelector('input[type=checkbox][id], select[id]');
        if (!el) return;
        const h = item.querySelector('h5'), p = item.querySelector('p');
        const row = { id: el.id, title: h ? h.textContent.trim() : el.id, desc: p ? p.textContent.trim() : '' };
        if (el.type === 'checkbox') { row.type = 'toggle'; row.value = el.checked; }
        else { row.type = 'choice'; row.value = el.value; row.options = Array.from(el.options).map((o) => [o.value, o.textContent.trim()]); }
        out.push(row);
      });
    });
    return out;
  };
  astraNc.setPref = function (id, v) {
    const el = document.getElementById(id); if (!el) return;
    if (el.type === 'checkbox') el.checked = (v === 'true' || v === true); else el.value = v;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  // Settings hub rows open the native page for sections that have one.
  const home = document.getElementById('setHome');
  if (home) home.addEventListener('click', (e) => {
    const b = e.target.closest('.set-row'); if (!b) return;
    try { if (window.AstraNative && AstraNative.openScreen && AstraNative.openScreen(b.dataset.sec)) { e.stopImmediatePropagation(); e.preventDefault(); } } catch (x) {}
  }, true);
})();
