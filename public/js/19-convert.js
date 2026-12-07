/* Convert: make a copy of a video that this phone plays smoothly (H.264, 8-bit, optional fps / size / filters).
   Only in the app. Options are saved and shared by the video sheet and Settings > Player. The work is done by Converter.kt. */
(function () {
  if (!window.AstraNative) return;
  const KEY = 'astra_conv';
  const DEF = { fps: 30, height: 0, quality: 'balanced', filters: false };
  const load = () => { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return Object.assign({}, DEF); } };
  const save = (o) => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} };
  const GROUPS = [
    ['fps', 'Frame rate', [[0, 'Keep'], [30, '30 fps'], [24, '24 fps']], '60 fps videos drop every other frame, evenly, so motion stays smooth.'],
    ['height', 'Size', [[0, 'Keep'], [1080, '1080p'], [720, '720p'], [480, '480p']], 'Smaller is lighter for weak phones.'],
    ['quality', 'Quality', [['low', 'Small file'], ['balanced', 'Balanced'], ['high', 'Best']], 'Higher quality means a bigger file and a longer wait.']
  ];
  const filtersChanged = () => { try { const v = currentFilterValues(); return v.b !== 100 || v.c !== 100 || v.s !== 100; } catch (e) { return false; } };

  function build(rel) {
    const o = load();
    const el = document.createElement('div'); el.className = 'cv-box';
    el.innerHTML = '<div class="cv-t">Convert for this phone</div><div class="cv-info" data-i>' + (rel ? 'Checking this phone…' : 'Output is H.264, 8-bit: every phone plays it in hardware.') + '</div>' +
      GROUPS.map(([k, label, opts, hint]) => '<div class="cv-g"><span>' + label + '</span><div class="cv-seg" data-k="' + k + '">' +
        opts.map(([v, t]) => '<button type="button" data-v="' + v + '"' + (String(o[k]) === String(v) ? ' class="on"' : '') + '>' + t + '</button>').join('') + '</div><small>' + hint + '</small></div>').join('') +
      '<div class="cv-g"><span>Picture filters</span><div class="cv-seg" data-k="filters"><button type="button" data-v="0"' + (!o.filters ? ' class="on"' : '') + '>Off</button><button type="button" data-v="1"' + (o.filters ? ' class="on"' : '') + '>Bake in current</button></div><small>Brightness, contrast and saturation from the Filter menu are saved into the copy.</small></div>' +
      (rel ? '<button type="button" class="cv-go">Convert this video</button>' : '');
    el.querySelectorAll('.cv-seg').forEach((seg) => seg.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      seg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      const cur = load(), k = seg.dataset.k, v = b.dataset.v;
      cur[k] = k === 'quality' ? v : k === 'filters' ? v === '1' : Number(v);
      save(cur);
    }));
    if (rel) {
      fetch('/api/convert/probe?file=' + encodeURIComponent(rel)).then((r) => r.json()).then((p) => {
        const i = el.querySelector('[data-i]'); if (!i) return;
        if (p.error) { i.textContent = p.error; return; }
        i.innerHTML = '<b>' + (p.codec || '').toUpperCase() + (p.tenBit ? ' 10-bit' : '') + ' · ' + p.width + '×' + p.height + (p.fps ? ' · ' + p.fps + ' fps' : '') + '</b><br>' + escapeHtml(p.advice || '');
        el.classList.toggle('cv-warn', !p.smooth);
      }).catch(() => {});
      el.querySelector('.cv-go').onclick = async (e) => {
        const btn = e.currentTarget, cur = load(); btn.disabled = true;
        const body = { file: rel, fps: cur.fps, height: cur.height, quality: cur.quality };
        if (cur.filters && filtersChanged()) { const v = currentFilterValues(); body.filters = { b: v.b, c: v.c, s: v.s }; }
        try {
          const r = await fetch('/api/convert/start', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
          const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Failed');
          showToast('Converting. Watch it in Tasks.', 3500, 'ok'); try { refreshTasks(); } catch (x) {}
        } catch (err) { showToast('Could not start: ' + err.message, 5000, 'err'); }
        btn.disabled = false;
      };
    }
    return el;
  }

  const orig = window.openVideoDetails;
  if (typeof orig === 'function') {
    window.openVideoDetails = function (item) {
      const r = orig.apply(this, arguments);
      try {
        const sc = document.querySelector('.vd-scrim'), body = sc && sc.querySelector('#vdBody');
        if (body) body.insertBefore(build(item.relPath || item.fullPath || ''), body.firstChild);
      } catch (e) {}
      return r;
    };
  }

  /* Settings > Player: the same options, to set by hand without a video open */
  document.addEventListener('DOMContentLoaded', () => {
    const anchor = document.querySelector('#view-settings .settings-card[data-sec="player"]');
    if (!anchor) return;
    const card = document.createElement('div'); card.className = 'settings-card'; card.dataset.sec = 'player';
    card.appendChild(build(''));
    anchor.parentNode.insertBefore(card, anchor.nextSibling);
  });
})();
