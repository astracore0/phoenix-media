let fakeFs = false;          // CSS rotation active (works with phone auto-rotate OFF)
let switchingFs = false;
function toastHost() {
  if (fakeFs) return playerWrapper;
  const f = document.fullscreenElement;
  return (f && f !== document.documentElement) ? f : document.body;
}
let rotatedLandscape = false;
function setFakeFs(on) {
  fakeFs = on;
  playerWrapper.classList.toggle('fake-fs', on);
  document.body.classList.toggle('fake-fs-on', on);
  const t = $('astraToast');
  if (t) { const host = toastHost(); if (t.parentNode !== host) host.appendChild(t); }
  resetHideTimer();
}
async function enterLandscape() {
  rotatedLandscape = true;
  if (screen.orientation && screen.orientation.lock) {
    try { await screen.orientation.lock('landscape'); } catch (e) { /* refused: fall through to CSS rotation */ }
  }
  // the app rotates the real screen (slowly on some phones): never fall back to CSS rotation, it left a tiny player in a landscape page
  if (window.AstraNative) return;
  await new Promise((r) => setTimeout(r, 250));
  if (window.innerHeight > window.innerWidth) {
    // Still portrait: Chrome forbids transforms on the fullscreen element itself, so make the
    // whole page the fullscreen element and rotate the player inside it.
    switchingFs = true;
    try {
      if (document.fullscreenElement === playerWrapper) await document.exitFullscreen();
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    } catch (e) { /* fullscreen refused: still rotate inside the page */ }
    switchingFs = false;
    setFakeFs(true);
  }
}
function leaveLandscape() {
  rotatedLandscape = false;
  setFakeFs(false);
  try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) {}
}
async function toggleFullscreen() {
  if (isScreenLocked) return;
  if (!document.fullscreenElement && !fakeFs) {
    await playerWrapper.requestFullscreen().catch(() => {});
    if (prefs.fsRotate) await enterLandscape();
  } else {
    leaveLandscape();
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
  }
}
fsBtn.onclick = toggleFullscreen;
// Phone physically rotated (or window resized) while the CSS rotation was on: drop it.
// (ignored while typing: the on-screen keyboard shrinks the window and must not drop us out of fullscreen)
const isTyping = () => { const a = document.activeElement; return !!a && (a.tagName === 'INPUT' && !/^(range|checkbox|color|radio|button)$/.test(a.type) || a.tagName === 'TEXTAREA'); };
let resizeT = null;
window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(() => { if (isTyping()) return; if (fakeFs && window.innerWidth > window.innerHeight) { setFakeFs(false); rotatedLandscape = false; } }, 180); });
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && fakeFs) leaveLandscape(); });

// Also covers leaving fullscreen with the system back gesture.
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && !switchingFs) { rotatedLandscape = false; setFakeFs(false); }
  if (!document.fullscreenElement && screen.orientation && screen.orientation.unlock) {
    try { screen.orientation.unlock(); } catch (e) {}
  }
});

playBtn.onclick = () => {
  if (isScreenLocked) return;
  initWebAudio();
  togglePlayPause();
};

function syncVolIcon() {
  const off = video.muted || video.volume === 0;
  volBtn.classList.toggle('muted', off);
}
function toggleMute() {
  video.muted = !video.muted;
  syncVolIcon();
}
// Remember volume / mute between sessions (debounced)
let volSaveTimer = null;
video.addEventListener('volumechange', () => {
  clearTimeout(volSaveTimer);
  volSaveTimer = setTimeout(saveCurrentSettings, 400);
});

/* ---- Playback speed ---- */
function setPlaybackSpeed(rate, announce = true) {
  playbackSpeed = clamp(Number(rate) || 1, 0.25, 4);
  video.defaultPlaybackRate = playbackSpeed;
  video.playbackRate = playbackSpeed;
  document.querySelectorAll('[data-speed]').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.speed) === playbackSpeed);
  });
  if (announce) { showToast(`Speed ${playbackSpeed}×`, 1200); saveCurrentSettings(); }
}
document.querySelectorAll('[data-speed]').forEach((btn) => {
  btn.onclick = () => setPlaybackSpeed(btn.dataset.speed);
});
const SPEED_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
function stepSpeed(dir) {
  let i = SPEED_STEPS.findIndex((v) => v >= playbackSpeed - 1e-6);
  if (i === -1) i = SPEED_STEPS.length - 1;
  setPlaybackSpeed(SPEED_STEPS[clamp(i + dir, 0, SPEED_STEPS.length - 1)]);
}

/* ---- Subtitle delay ---- */
const fmtDelay = (d) => `${d > 0 ? '+' : ''}${d.toFixed(2)} s`;
function setSubDelay(sec, announce = false, persist = announce) {
  subDelay = clamp(Math.round((Number(sec) || 0) * 100) / 100, -600, 600);
  if (rngSubDelay) rngSubDelay.value = clamp(subDelay, -10, 10);
  const inp = $('subSyncVal');
  if (inp && document.activeElement !== inp) inp.value = fmtDelay(subDelay);
  if (persist && activeVideoPath) vpSet(activeVideoPath, { delay: subDelay });
  activeSubSignature = '\u0000';
  updateSubtitleDisplay();
  if (announce) showToast(`Subtitle delay ${fmtDelay(subDelay)}`, 1200);
}
// "1.35", "+1,5", "-0.4s", "0:2.5" (minutes:seconds)
function parseDelay(txt) {
  let t = String(txt).trim().toLowerCase().replace(/s$/, '').replace(',', '.').replace(/\s+/g, '');
  if (!t) return null;
  const neg = t.startsWith('-'); t = t.replace(/^[+-]/, '');
  const parts = t.split(':'); let v = 0;
  if (parts.length === 2) v = (parseFloat(parts[0]) || 0) * 60 + (parseFloat(parts[1]) || 0); else v = parseFloat(t);
  return isFinite(v) ? (neg ? -v : v) : null;
}
(function () {
  const inp = $('subSyncVal'); if (!inp) return;
  inp.addEventListener('focus', () => { inp.value = subDelay.toFixed(2); setTimeout(() => { try { inp.select(); } catch (e) {} }, 0); });
  const commit = () => { const v = parseDelay(inp.value); if (v !== null) setSubDelay(v, true); inp.value = fmtDelay(subDelay); };
  inp.addEventListener('blur', commit);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
  const hold = (id, dir) => {
    const b = $(id); if (!b) return; let t1 = null, t2 = null;
    const stop = () => { clearTimeout(t1); clearInterval(t2); t1 = t2 = null; };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); setSubDelay(subDelay + dir * 0.1, false, true); t1 = setTimeout(() => { t2 = setInterval(() => setSubDelay(subDelay + dir * 0.1, false, true), 90); }, 380); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => b.addEventListener(ev, stop));
  };
  hold('subSyncMinus', -1); hold('subSyncPlus', 1);
  const rs = $('subSyncReset'); if (rs) rs.onclick = () => setSubDelay(0, true);
})();
if (rngSubDelay) rngSubDelay.addEventListener('input', (e) => setSubDelay(e.target.value, false, true));

volBtn.onclick = () => {
  if (isScreenLocked) return;
  toggleMute();
};

rwBtn.onclick = () => { if (!isScreenLocked) playAdjacentEpisode(-1); };      // bottom row: previous / next episode (double-tap the picture to jump 10 s)
ffBtn.onclick = () => { if (!isScreenLocked) playAdjacentEpisode(1); };
bigPlayBtn.onclick = () => {
  if (isScreenLocked) return;
  manualCenterPlay.style.display = 'none';
  initWebAudio();
  notifyStreamResume();
  video.play().catch(() => {});
};

lockBtn.onclick = (e) => {
  e.stopPropagation();
  isScreenLocked = !isScreenLocked;
  playerWrapper.classList.toggle('is-locked', isScreenLocked);

  lockBtn.classList.toggle("is-locked-btn", isScreenLocked);
  lockBtn.innerHTML = isScreenLocked
    ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg><span id="lockBtnText">LOCKED</span>'
    : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg><span id="lockBtnText">LOCK</span>';

  if (isScreenLocked) {
    settingsModal.classList.remove('open');
    playerEpisodesDrawer.classList.remove('open');
    bottomOverlay.classList.add('hidden');
    document.querySelectorAll('.top-title-group, .btn-group, .timeline-box').forEach((el) => { el.style.pointerEvents = 'none'; });
  } else {
    document.querySelectorAll('.top-title-group, .btn-group, .timeline-box').forEach((el) => { el.style.pointerEvents = 'auto'; });
    resetHideTimer();
  }
};

/* ---- every panel closes: ×, tap outside, Escape ---- */
const panelScrim = $('panelScrim');
const slidePanels = () => [settingsModal, playerEpisodesDrawer, $('chaptersPanel')];
function closePanels() { slidePanels().forEach((p) => p && p.classList.remove('open')); }
function syncScrim() { panelScrim.classList.toggle('show', slidePanels().some((p) => p && p.classList.contains('open'))); }
if (panelScrim) {
  panelScrim.addEventListener('click', (e) => { e.stopPropagation(); closePanels(); });
  const mo = new MutationObserver(syncScrim);
  slidePanels().forEach((p) => p && mo.observe(p, { attributes: true, attributeFilter: ['class'] }));
}
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePanels(); });
const closeSettingsBtn = $('closeSettingsBtn');
if (closeSettingsBtn) closeSettingsBtn.onclick = (e) => { e.stopPropagation(); settingsModal.classList.remove('open'); };
settingsBtn.onclick = (e) => {
  if (e) e.stopPropagation();
  if (isScreenLocked) return;
  playerEpisodesDrawer.classList.remove('open');
  settingsModal.classList.toggle('open');
  resetHideTimer();
};

let hideTimer = null;
function resetHideTimer() {
  if (isScreenLocked) {
    topOverlay.classList.remove('hidden');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      topOverlay.classList.add('hidden');
    }, 5000);
    return;
  }

  topOverlay.classList.remove('hidden');
  bottomOverlay.classList.remove('hidden');
  playerWrapper.classList.remove('hud-hidden');
  clearTimeout(hideTimer);

  hideTimer = setTimeout(() => {
    if (settingsModal.classList.contains('open') || playerEpisodesDrawer.classList.contains('open') || $('chaptersPanel').classList.contains('open')) return;
    topOverlay.classList.add('hidden');
    bottomOverlay.classList.add('hidden');
    playerWrapper.classList.add('hud-hidden');
  }, 5000);
}

// Touch taps on the video are handled by the tap zones (show/hide toggle). If the wrapper also
// revealed the controls on touchstart, the zone's single-tap toggle would instantly hide them again.
playerWrapper.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') resetHideTimer(); });
[settingsModal, playerEpisodesDrawer, $('chaptersPanel'), panelScrim].forEach((el) => {
  if (!el) return;
  ['pointerdown', 'click'].forEach((ev) => el.addEventListener(ev, (e) => e.stopPropagation()));
});
[topOverlay, bottomOverlay, settingsModal, playerEpisodesDrawer, $('chaptersPanel')].forEach((el) => {
  ['pointerdown', 'click'].forEach((evt) => el.addEventListener(evt, resetHideTimer));
});

floatingEpisodesBtn.onclick = (e) => {
  if (e) e.stopPropagation();
  if (isScreenLocked) return;
  settingsModal.classList.remove('open');
  renderFloatingEpisodes();
  playerEpisodesDrawer.classList.toggle('open');
  resetHideTimer();
  const active = episodesDrawerList.querySelector('.drawer-ep-row.active');
  if (active && playerEpisodesDrawer.classList.contains('open')) {
    active.scrollIntoView({ block: 'center' });
  }
};
closeEpisodesDrawerBtn.onclick = () => playerEpisodesDrawer.classList.remove('open');

/* Keyboard shortcuts (desktop / external keyboard) */
document.addEventListener('keydown', (e) => {
  if (currentView !== 'player' || e.ctrlKey || e.metaKey || e.altKey) return;
  const tag = e.target && e.target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
  if (isScreenLocked) return;

  let handled = true;
  switch (e.key) {
    case ' ':
    case 'k':
    case 'K': togglePlayPause(); break;
    case 'ArrowLeft':
    case 'j':
    case 'J': seekToTargetSecond(Math.max(0, absoluteTime() - prefs.seekStep)); break;
    case 'ArrowRight':
    case 'l':
    case 'L': seekToTargetSecond(Math.min((getDuration() || 99999) - 2, absoluteTime() + prefs.seekStep)); break;
    case 'ArrowUp': video.volume = clamp(video.volume + 0.1, 0, 1); break;
    case 'ArrowDown': video.volume = clamp(video.volume - 0.1, 0, 1); break;
    case 'm':
    case 'M': toggleMute(); break;
    case 'f':
    case 'F': toggleFullscreen(); break;
    case 'n':
    case 'N': playAdjacentEpisode(1); break;
    case 'p':
    case 'P': playAdjacentEpisode(-1); break;
    case 'Escape': settingsModal.classList.remove('open'); playerEpisodesDrawer.classList.remove('open'); $('chaptersPanel').classList.remove('open'); break;
    case ',': stepChapter(-1); break;
    case '.': stepChapter(1); break;
    case 'c':
    case 'C': toggleChaptersPanel(); break;
    case ']': stepSpeed(1); break;
    case '[': stepSpeed(-1); break;
    case 'z':
    case 'Z': setSubDelay(subDelay - 0.1, true); break;
    case 'x':
    case 'X': setSubDelay(subDelay + 0.1, true); break;
    default: handled = false;
  }
  if (handled) {
    e.preventDefault();
    resetHideTimer();
  }
});


/* ===== v1.25 Card Format (Title • S0E0 | + Description) & Long-Press Video Info ===== */
let customDescriptions = {};
fetch('/api/descriptions').then((r) => r.json()).then((d) => {
  customDescriptions = d || {};
  if (typeof renderInlinePlaylist === 'function') renderInlinePlaylist();
  if (typeof updateActiveEpisodeDescription === 'function') updateActiveEpisodeDescription();
}).catch(() => {});

function findCustomEpInfo(item) {
  if (typeof customDescriptions === "undefined" || !customDescriptions) return "";
  const name = typeof item === "string" ? item : (item && item.name) || "";
  const p = parseMedia(name);
  if (p.ep == null) return "";
  const normTitle = (p.title || "").toLowerCase();
  const seriesKey = Object.keys(customDescriptions).find((k) => normTitle.includes(k.toLowerCase()));
  if (!seriesKey) return "";
  const sKey = String(p.season || 1);
  const seasonObj = customDescriptions[seriesKey] && customDescriptions[seriesKey][sKey];
  const val = seasonObj && seasonObj[String(p.ep)];
  if (!val) return "";
  return typeof val === "string" ? val : (val.title || "");
}

function updateActiveEpisodeDescription() {
  const fileName = (activeVideoPath || "").split("/").pop() || "";
  const text = findCustomEpInfo(fileName) || "";
  const topEl = $("playerCurrentDesc");
  const pauseEl = $("pausedEpDesc");
  if (topEl) topEl.textContent = text;
  if (pauseEl) pauseEl.textContent = text;
}

function formatCardHeader(item) {
  const name = typeof item === "string" ? item : (item.name || "");
  const p = parseMedia(name);
  const pad = (n) => String(n).padStart(2, "0");
  const tag = p.ep == null ? "" : (p.season != null ? `S${pad(p.season)}E${pad(p.ep)}` : `E${pad(p.ep)}`);
  return { title: String(p.title || cleanMediaTitle(name)).replace(/[\s\u2022\u00b7\-\u2013\u2014_.]+$/, ''), tag };
}

function getCardDescription(item) {
  const epName = findCustomEpInfo(item);
  if (epName) return epName;
  if (!item || typeof item === "string") return "Local media stream";
  const parts = [];
  const p = parseMedia(item.name || "");
  if (p.tags && p.tags.length) parts.push(p.tags.slice(0, 2).join(" · "));
  if (prefs.listChips === false) { if (item.size) parts.push(item.size); }
  else parts.push(...fileChips(item));
  const prog = progressLabel(item);
  if (prog) parts.push(prog);
  return parts.length ? parts.join(" • ") : "Ready to play";
}

/* OLD video info popup (replaced by openVideoDetails, never called) - disabled
function showVideoInfoPopupOld(item, folderHint) {
  const old = document.getElementById("astraVidInfoModal");
  if (old) old.remove();
  const rel = item.relPath || item.fullPath || "";
  const name = item.name || rel.split("/").pop() || "Video";
  const { title, tag } = formatCardHeader(item);
  const h = historyCache[rel] || historyCache[item.fullPath] || null;
  const progStr = h && h.dur ? `${formatTime(h.time)} / ${formatTime(h.dur)} (${h.percent || 0}%)` : "Not watched yet";
  const folder = folderHint || findFolderForPath(rel, name) || "Storage";

  const host = document.fullscreenElement || document.body;
  const scrim = document.createElement("div");
  scrim.id = "astraVidInfoModal";
  scrim.className = "dlg-scrim";
  scrim.innerHTML = `
    <div class="dlg vid-info-dlg" role="dialog" aria-modal="true">
      <div class="vid-info-thumb"></div>
      <div class="vid-info-head">
        <span class="vid-info-title">${escapeHtml(title)}</span>
        ${tag ? `<span class="vid-info-tag">• ${escapeHtml(tag)} |</span>` : ""}
      </div>
      <p class="vid-info-desc">${escapeHtml(getCardDescription(item))}</p>
      <div class="vid-info-grid">
        <div><b>Folder:</b> <span>${escapeHtml(folder)}</span></div>
        <div><b>File:</b> <span>${escapeHtml(name)}</span></div>
        <div><b>Progress:</b> <span>${escapeHtml(progStr)}</span></div>
        ${item.size ? `<div><b>Size:</b> <span>${escapeHtml(String(item.size))}${item.mtime ? ' \u00b7 ' + escapeHtml(new Date(Number(item.mtime)).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })) : ''}</span></div>` : ''}
        <div><b>Format:</b> <span>${escapeHtml((name.includes('.') ? name.split('.').pop() : '').toUpperCase() || '-')}</span></div>
      </div>
      <div class="dlg-act" style="margin-top:14px;">
        <button type="button" class="pill-btn vi-copy">Copy path</button>
        <button type="button" class="pill-btn vi-close">Close</button>
        <button type="button" class="pill-btn highlight vi-play">Play Video</button>
      </div>
    </div>`;
  const close = () => { scrim.classList.remove("on"); setTimeout(() => scrim.remove(), 160); };
  scrim.querySelector(".vi-close").onclick = close;
  scrim.querySelector(".vi-copy").onclick = () => { const full = item.fullPath || (libraryRoot ? libraryRoot.replace(/\/$/, '') + '/' + rel : rel); try { navigator.clipboard.writeText(full); showToast('Path copied', 1500, 'ok'); } catch (e) { showToast(full, 4000); } };
  scrim.querySelector(".vi-play").onclick = () => {
    close();
    inspectMediaAndPlay(name, rel, h ? resumeStartTime(h) : 0);
    navigateTo("player");
  };
  scrim.addEventListener("pointerdown", (e) => { if (e.target === scrim) close(); });
  host.appendChild(scrim);
  attachThumb(scrim.querySelector(".vid-info-thumb"), rel, "video", name);
  requestAnimationFrame(() => scrim.classList.add("on"));
}
*/

function bindHoldVideoInfo(el, item, folderHint) {
  let holdTimer = null, moved = false, held = false;
  el.addEventListener("pointerdown", (e) => {
    if (e.button && e.button !== 0) return;
    moved = false; held = false;
    holdTimer = setTimeout(() => {
      held = true;
      if (navigator.vibrate) try { navigator.vibrate(25); } catch (_) {}
      showVideoInfoPopup(item, folderHint);
    }, 520);
  });
  el.addEventListener("pointermove", () => { moved = true; clearTimeout(holdTimer); });
  ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => {
    el.addEventListener(ev, () => clearTimeout(holdTimer));
  });
  el.addEventListener("click", (e) => {
    if (held) { e.preventDefault(); e.stopImmediatePropagation(); held = false; }
  }, true);
}

/* ------------------------------------------------------------------ */
/* Episode lists                                                       */
/* ------------------------------------------------------------------ */
function progressLabel(item) {
  const h = historyCache[item.relPath] || historyCache[item.fullPath];
  if (!h) return '';
  const pct = Number(h.percent) || 0;
  if (pct >= 97) return '✓ Watched';
  return pct > 0 ? `${pct}% watched` : '';
}
