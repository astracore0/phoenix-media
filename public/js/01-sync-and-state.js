
function formatPlayerTitle(title, epInfo) {
  return `<span style="color: #ffffff;">${title}</span> <span style="color: #9ca3af;">•</span> <span style="color: #ff8a3d;">${epInfo}</span>`;
}

'use strict';

/* ---- v1.14 multi-device sync: settings are kept on the server and shared by every device ---- */
const SYNC_KEYS = ['astra_prefs', 'astra_saved_filters', 'astra_video_prefs', 'astra_user_settings'];
const syncStamps = (() => { try { return JSON.parse(localStorage.getItem('astra_sync_t') || '{}') || {}; } catch (e) { return {}; } })();
const rawSet = Storage.prototype.setItem;
function syncStampSave() { try { rawSet.call(localStorage, 'astra_sync_t', JSON.stringify(syncStamps)); } catch (e) {} }
let syncPending = {}, syncTimer = null, syncApplying = false;
const syncDirty = (() => { try { return JSON.parse(localStorage.getItem('astra_sync_d') || '{}') || {}; } catch (e) { return {}; } })();   // changed here, not yet confirmed by the server
function syncDirtySave() { try { rawSet.call(localStorage, 'astra_sync_d', JSON.stringify(syncDirty)); } catch (e) {} }
function syncPush() {
  syncTimer = null;
  const changes = syncPending; syncPending = {};
  if (!Object.keys(changes).length) return;
  fetch('/api/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ changes }), keepalive: true })
    .then((r) => r.json()).then((d) => { Object.keys(changes).forEach((k) => { if (d.keys && d.keys[k] && d.keys[k].v === changes[k].v) syncStamps[k] = d.keys[k].t; delete syncDirty[k]; }); syncStampSave(); syncDirtySave(); })
    .catch(() => {
    Object.keys(changes).forEach((k) => { if (!syncPending[k]) syncPending[k] = changes[k]; });       // retry with the next change
  });
}
Storage.prototype.setItem = function (k, v) {
  rawSet.call(this, k, v);
  if (this === localStorage && !syncApplying && SYNC_KEYS.includes(k)) {
    syncPending[k] = { v: String(v) }; syncDirty[k] = 1; syncDirtySave();
    clearTimeout(syncTimer); syncTimer = setTimeout(syncPush, 600);
  }
};
// Adopt whatever is newer on the server; send up whatever this device has that is newer. Returns true if local data changed.
function syncMerge(keys) {
  let changed = false; const up = {};
  syncApplying = true;
  SYNC_KEYS.forEach((k) => {
    const sv = keys[k], lt = syncStamps[k] || 0, lv = localStorage.getItem(k);
    if (sv && sv.t > lt && !syncDirty[k]) { if (lv !== sv.v) { rawSet.call(localStorage, k, sv.v); changed = true; } syncStamps[k] = sv.t; }
    else if (lv !== null && (!sv || sv.v !== lv)) up[k] = { v: lv };
    else if (sv && sv.v === lv) delete syncDirty[k];
  });
  syncApplying = false; syncStampSave();
  if (Object.keys(up).length) fetch('/api/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ changes: up }) })
    .then((r) => r.json()).then((d) => { Object.keys(up).forEach((k) => { if (d.keys && d.keys[k]) syncStamps[k] = d.keys[k].t; delete syncDirty[k]; }); syncStampSave(); syncDirtySave(); }).catch(() => {});
  return changed;
}
window.addEventListener('pagehide', () => { if (Object.keys(syncPending).length) syncPush(); });
window.syncFlush = () => { if (Object.keys(syncPending).length) syncPush(); };
(function syncStart() {                       // blocking on purpose: settings must be in place before the page reads them
  try {
    const x = new XMLHttpRequest(); x.open('GET', '/api/profile', false); x.send();
    if (x.status === 200) syncMerge(JSON.parse(x.responseText).keys || {});
  } catch (e) {}
})();

const $ = (id) => document.getElementById(id);

const video = window.astraMakeVideo ? window.astraMakeVideo($('videoElement')) : $('videoElement');
const glCanvas = $('glCanvas');
const playerWrapper = $('playerWrapper');
const topOverlay = $('topOverlay');
const bottomOverlay = $('bottomOverlay');
const timelineSlider = $('timelineSlider');
const trackPlayed = $('trackPlayed');
const trackBuffer = $('trackBuffer');
const timeLabel = $('timeLabel');
const playBtn = $('playBtn');
const playIconSvg = $('playIconSvg');
const volBtn = $('volBtn');
const volIconSvg = $('volIconSvg');
const rwBtn = $('rwBtn');
const ffBtn = $('ffBtn');
const fsBtn = $('fsBtn');
const lockBtn = $('lockBtn');
const playerCurrentTitle = $('playerCurrentTitle');
const playerCurrentFolder = $('playerCurrentFolder');
const playerResBadge = $('playerResBadge');
const streamModeBadge = $('streamModeBadge');
const sourceModePill = $('sourceModePill');
const playerDurationBadge = $('playerDurationBadge');
const settingsBtn = $('settingsBtn');
const settingsModal = $('settingsModal');
const manualCenterPlay = $('manualCenterPlay');
const bigPlayBtn = $('bigPlayBtn');
const mainTrack = $('mainTrack');
const playerBufferingIndicator = $('playerBufferingIndicator');
const probeLoadingText = $('probeLoadingText');
const subDisplayBox = $('subDisplayBox');

const heroTitle = $('heroTitle');
const heroSynopsis = $('heroSynopsis');
const heroProgressPill = $('heroProgressPill');
const heroResumeBtn = $('heroResumeBtn');
const heroResumeLabel = $('heroResumeLabel');

const audioTrackList = $('audioTrackList');
const subTrackList = $('subTrackList');
const ramGraphCanvas = $('ramGraphCanvas');
const ramStatsText = $('ramStatsText');

const playerEpisodesDrawer = $('playerEpisodesDrawer');
const floatingEpisodesBtn = $('floatingEpisodesBtn');
const closeEpisodesDrawerBtn = $('closeEpisodesDrawerBtn');
const episodesDrawerList = $('episodesDrawerList');
const epDrawerFolderName = $('epDrawerFolderName');
const playerInlinePlaylist = $('playerInlinePlaylist');
const playerShelfTitle = $('playerShelfTitle');

const seriesCardsGrid = $('seriesCardsGrid');
const historyGrid = $('historyGrid');
const homeQuickSearch = $('homeQuickSearch');

const storagePathInputField = $('storagePathInputField');
const btnGoPathInput = $('btnGoPathInput');
const subPickerPathInputField = $('subPickerPathInputField');
const btnGoSubPickerInput = $('btnGoSubPickerInput');

const rngSubDelay = $('rngSubDelay');
const eqBassSlider = $('eqBass');
const eqTrebleSlider = $('eqTreble');

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */
let fullLibrary = {};
let libraryRoot = '';
let currentPathTokens = [];
let currentVideoList = [];
let forcePauseOnce = false;
let activeVideoPath = '';
let historyCache = {};
let currentExplicitDuration = 0;
let currentVideoFps = 0;
let lastRecordedTime = 0;
let currentBrowsingDir = '';
let currentParentDir = '';
let activeAudioStreamIndex = '0:a:0';
let isTranscodingMode = false;
const TC_SID = Math.random().toString(36).slice(2, 10);   // identifies THIS page's stream to the server
let transcodeBaseOffset = 0;
let isCurrentFile10Bit = false;   // true = the transcoder must re-encode the picture (real 10-bit, or compatibility mode)
let sourceIs10Bit = false;        // what the FILE really is (used for the 8-bit/10-bit readout)
let compatMode = false;
let nativeFallbackTried = false;
let preferredDefaultLang = 'auto';
let preferredSubLang = '';
let isScreenLocked = false;
let isScrubbing = false;
let currentView = '';
let playToken = 0;
let sessionRestoreDone = false;
let subsOn = false;
let subDelay = 0;          // seconds; + = subtitles appear later
let playbackSpeed = 1;
const PREF_DEFAULTS = { v: 4, networkMode: "offline", thumbQuality: "360p", seekStep: 10, quality: 'auto', lite: 'auto', anim: true, preBuffer: 0, preBufMB8: 0, preBufMB10: 0, autoPlay: true, autoSkip: false, autoNext: true, uiNav: true, perf: 'fast', floatResume: true, listChips: true, newDays: 3, decoder: 'auto', uiChapter: true, uiCast: true, uiLock: true, uiQuality: true, thumbs: true, fsRotate: true, fsFill: false, hwEnc: 'off', swipeGest: true, pip: true, nextCount: true, bgUpdate: true };
const prefs = Object.assign({}, PREF_DEFAULTS);
try {
  const saved = JSON.parse(localStorage.getItem('astra_prefs') || '{}');
  // v3: back to the v1.3 transcoder defaults (720p software x264, no pre-buffer wait) once.
  const migrated = saved.v !== 4;
  if (migrated) { delete saved.quality; delete saved.preBuffer; delete saved.hwEnc; saved.v = 4; saved.fsRotate = true; }   // one-time migration; stamping v=4 stops it wiping the quality choice on every load
  Object.assign(prefs, saved);
  prefs.v = 4;
  if (migrated) try { localStorage.setItem('astra_prefs', JSON.stringify(prefs)); } catch (e) {}
} catch (e) {}
// v2: fullscreen always goes landscape by default (the old default was off)
function savePrefs() { try { localStorage.setItem('astra_prefs', JSON.stringify(prefs)); } catch (e) {} }
let internalPause = false;
let qualityOverride = null;
// Auto resolution mode: start at 720p, step down when the phone cannot decode in real time.
const AUTO_LEVELS = ['balanced', 'fast', 'low'];
let autoLevel = 0;
function effectiveQuality() { return qualityOverride || (prefs.quality === 'auto' ? AUTO_LEVELS[autoLevel] : prefs.quality); }
// 10-bit HEVC is re-encoded live: always keep a 5 s head start so playback does not stutter right away.
// Pre-buffer is set in memory (MB); the player turns it into seconds using this video's own data rate.
let currentFileBytes = 0;
const TC_BYTES_PER_SEC = { low: 90e3, fast: 150e3, balanced: 250e3, quality: 500e3, mb5: 625e3, fhd: 1e6, qhd: 1.6e6, uhd: 2.3e6 };
function estBytesPerSec() {
  const tc = isTranscodingMode && isCurrentFile10Bit;
  if (tc) return TC_BYTES_PER_SEC[effectiveQuality()] || 250e3;
  const d = getDuration && getDuration();
  return currentFileBytes > 0 && d > 0 ? currentFileBytes / d : 450e3;            // typical 720p anime when no file is open
}
function bufSeconds(mb, tc) {
  const bps = tc ? (TC_BYTES_PER_SEC[effectiveQuality()] || 250e3) : estBytesPerSec();
  return mb > 0 ? Math.min(600, (mb * 1048576) / bps) : 0;
}
function needBuf() {
  const tc = isTranscodingMode && isCurrentFile10Bit;
  const sec = bufSeconds(tc ? prefs.preBufMB10 : prefs.preBufMB8, tc);
  return tc ? Math.max(5, sec) : Math.min(sec, 20);            // 8-bit is light: never hold playback back for long
}
let startWatch = null;
let sleepTimerId = null;
let sleepAtEnd = false;

let audioCtx = null, audioSrcNode = null, delayNode = null, bassFilter = null, trebleFilter = null;
let currentAudioOffset = 0.0;
let eqOn = true, eqBands = [0, 0, 0, 0, 0], eqBoost = 0, eqVirt = 0, eqReverb = 'none', eqPreset = 'flat';
let eqNodes = [], eqBoostNode = null, fxSplit = null, fxMerge = null, fxGain = {}, fxDry = null, fxWet = null, fxMaster = null, fxConv = null, fxConvWired = false;

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */
function escapeHtml(str) {
  return String(str == null ? '' : str).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function lsGet(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
function lsSet(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* storage full / blocked */ }
}
function lsRemove(key) {
  try { localStorage.removeItem(key); } catch (e) {}
}

/* Per-episode memory: chosen subtitle and subtitle delay, kept for the last 300 episodes */
const VP_KEY = 'astra_video_prefs';
function vpAll() { try { return JSON.parse(lsGet(VP_KEY) || '{}') || {}; } catch (e) { return {}; } }
function vpGet(p) { return (p && vpAll()[p]) || {}; }
function vpSet(p, patch) {
  if (!p) return;
  const all = vpAll();
  all[p] = Object.assign({}, all[p], patch, { t: Date.now() });
  const keys = Object.keys(all);
  if (keys.length > 300) keys.sort((a, b) => (all[a].t || 0) - (all[b].t || 0)).slice(0, keys.length - 300).forEach((k) => delete all[k]);
  lsSet(VP_KEY, JSON.stringify(all));
}

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

let toastTimer = null;
/* toast colours v2 */
// ok = green (done), warn = yellow (careful / nothing happened), err = red (failed), info = theme blue (working / neutral)
function toastKind(msg) {
  const m = String(msg).toLowerCase();
  if (/online mode|offline mode/.test(m)) return 'info';
  if (/built-in tracks|nothing to remove|pick a subtitle|froze|ended early|no subtitle|last episode|first episode|switching to|drag the/.test(m)) return 'warn';
  if (/fail|error|could not|couldn.t|cannot|can.t|not found|not reachable|unreachable|rejected|denied|refused|no space|no video data|crash|went wrong/.test(m)) return 'err';
  if (/warn|slow|retry|retrying|busy|waiting|missing|needs|please|not set|cleared|removed|deleted|cancel|stopp|paused|heavy|no internet|offline|animations off|key removed|\boff\b/.test(m)) return 'warn';
  if (/saved|copied|generated|attached|added|rescanned|root set|found|queued|animations on|synchron|updated|applied|enabled|done|ready|complete|success|\bon\b/.test(m)) return 'ok';
  if (/^(nothing|no messages|idle|all good)/.test(m)) return 'gray';
  return 'info';
}

function formatOldEnglishNotice(rawMsg) {
  const s = String(rawMsg || '').trim();
  const low = s.toLowerCase();

  const rules = [
    [/subtitle could not be loaded/i, 'Failed to load the subtitle', 'The requested subtitle scroll could not be retrieved.'],
    [/loading subtitle/i, 'Summoning the subtitle scroll', 'Preparing text synchronization for this chapter.'],
    [/subtitle saved/i, 'Subtitle scroll inscribed', 'Saved safely unto thy local storage (.srt).'],
    [/subtitle removed/i, 'Subtitle scroll banished', 'Removed from the active reel.'],
    [/subtitle attached/i, 'Subtitle scroll bound', 'External text track linked to this motion picture.'],
    [/subtitles generated/i, 'Transcription hath concluded', 'All spoken lines have been inscribed successfully.'],
    [/subtitle generation failed/i, 'Failed to transcribe speech', 'The scribe encountered an error whilst listening.'],
    [/subtitle delay/i, 'Subtitle timing adjusted', s],
    [/drag the white handle/i, 'Grasp the white orb to seek', 'Direct tapping upon the bar is warded against misclicks.'],
    [/this is the last episode/i, 'Thou hast reached the final chapter', 'No further episodes remain within this tome.'],
    [/this is the first episode/i, 'Thou art at the very beginning', 'No prior episodes precede this chapter.'],
    [/watch history cleared/i, 'Chronicles wiped clean', 'All prior watch records have been expunged.'],
    [/library rescanned/i, 'Archives surveyed anew', s.replace(/^Library rescanned\s*[—-]\s*/i, '')],
    [/media root set/i, 'Sanctuary root appointed', s.replace(/^Media root set\s*[—-]\s*/i, '')],
    [/tv link copied/i, 'Vessel address copied', 'Paste this link into thy Smart TV browser to begin.'],
    [/device scan failed/i, 'Scouting the realm failed', 'Unable to survey nearby network vessels.'],
    [/playback failed/i, 'Failed to render motion picture', 'The file may be missing or of an unyielding format.'],
    [/format not supported natively/i, 'Engaging live transmutation', 'Native playback failed; converting stream via engine.'],
    [/no picture from this video/i, 'Engaging visual transmutation', 'Audio detected without picture; converting stream.'],
    [/picture froze/i, 'Mending frozen frame', 'Restarting the stream to restore smooth motion.'],
    [/stream ended early/i, 'The stream halted prematurely', 'Seek slightly or press Play to resume thy journey.'],
    [/could not reach the server/i, 'The server doth not answer', 'Verify thy local host connection and try once more.'],
    [/thumbnail cache cleared/i, 'Portraits purged', 'All cached thumbnails have been cleared.'],
    [/settings updated from another device/i, 'Configuration synchronized', 'Updated preferences received from a companion device.'],
    [/saved filter/i, 'Visual filter preserved', s],
    [/filter:/i, 'Visual filter applied', s],
    [/speed /i, 'Tempo altered', s],
    [/animations on/i, 'Motion flourishes enabled', 'Interface transitions are now active.'],
    [/animations off/i, 'Motion flourishes quelled', 'Reduced motion for swifter performance.'],
    [/online ai saved/i, 'Cloud scribe configured', 'Thy API credentials have been safely stored.'],
    [/key removed/i, 'Credentials expunged', 'API key removed; local scribe shall be used.'],
    [/sleep timer: paused/i, 'Slumber timer elapsed', 'Playback hath been paused as thou commanded.'],
    [/skipped /i, 'Chapter bypassed', s]
  ];

  for (const [re, title, sub] of rules) {
    if (re.test(s)) return { title, sub };
  }

  // Fallback for any other dynamic message
  if (low.includes('failed') || low.includes('could not') || low.includes('error')) {
    return { title: s, sub: 'An unforeseen fault occurred during this task.' };
  }
  return { title: s, sub: '' };
}

const TOAST_ICONS = {
  info: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.6v.01"/></svg>',
  ok: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 12.4l2.6 2.6L16 9.4"/></svg>',
  warn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 4.2L2.8 17.5A2 2 0 0 0 4.5 20.5h15a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4"/><path d="M12 17v.01"/></svg>',
  err: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/></svg>',
  gray: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.6v.01"/></svg>'
};
function showToast(message, ms = 3400, kind) {
  let el = $('astraToast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'astraToast';
    el.className = 'astra-toast';
    el.setAttribute('role', 'status');
    el.innerHTML = '<span class="at-ico"></span><div class="at-text"><b class="at-title"></b><span class="at-sub"></span></div><button type="button" class="at-x" aria-label="Close notification"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div class="at-bar-wrap"><i class="at-bar"></i></div>';
    el.querySelector('.at-x').addEventListener('click', (ev) => { ev.stopPropagation(); clearTimeout(toastTimer); el.classList.remove('show'); });
    ['pointerdown', 'touchstart'].forEach((t) => el.addEventListener(t, (ev) => ev.stopPropagation()));
  }
  const host = toastHost();
  if (el.parentNode !== host) host.appendChild(el);

  const { title, sub } = (message && typeof message === 'object') ? message : formatOldEnglishNotice(message);
  el.querySelector('.at-title').textContent = title;
  el.querySelector('.at-sub').textContent = sub || '';

  const k = kind || (message && typeof message === 'object' ? 'info' : toastKind(message));
  el.dataset.kind = k;
  el.querySelector('.at-ico').innerHTML = TOAST_ICONS[k] || TOAST_ICONS.info;

  const bar = el.querySelector('.at-bar');
  el.classList.remove('show');
  bar.style.animation = 'none';
  void el.offsetWidth;
  bar.style.animation = `atBar ${ms}ms linear forwards`;
  el.classList.add('show');

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

function formatTime(s) {
  if (!Number.isFinite(s) || s <= 0) return '00:00';
  const total = Math.floor(s);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60).toString().padStart(2, '0');
  const sec = (total % 60).toString().padStart(2, '0');
  return h > 0 ? `${h}:${m}:${sec}` : `${m}:${sec}`;
}

/* "[AWI] Darling in the FranXX - S01E22 [720p] [Multi-Audio]" -> { title, season, ep, tags } */
function parseMedia(fileName) {
  const base = String(fileName || '').replace(/\.(mp4|mkv|webm|avi|mov|ts|m4v)$/i, '');
  const tags = [];
  base.replace(/[\[(]([^\])]{2,40})[\])]/g, (m, inner) => {
    if (/\d{3,4}p|audio|dub|\bsubs?\b|hevc|x26[45]|10.?bit|web|bd|blu|hdr/i.test(inner) && !/^\s*s\d+\s*e\d+\s*$/i.test(inner)) tags.push(inner.trim());
    return m;
  });
  let s = base.replace(/[._]+/g, ' ');
  let season = null, ep = null, m;
  if ((m = /(?:^|[\s\[(])S(\d{1,2})\s*[ .\-]?E(?:P)?\s?(\d{1,4})(?=$|[\s\])\-])/i.exec(s)) || (m = /(?:^|[\s\[(])(\d{1,2})x(\d{2,4})(?=$|[\s\])])/i.exec(s))) {
    season = +m[1]; ep = +m[2]; s = s.replace(m[0], ' ');
  } else if ((m = /(?:^|[\s\[(\-])(?:episode|ep|e)\s*\.?\s*(\d{1,4})(?=$|[\s\])\-])/i.exec(s))) {
    ep = +m[1]; s = s.replace(m[0], ' ');
  } else if ((m = /\s-\s(\d{1,4})(?:v\d)?(?=\s|\[|\(|$)/.exec(s))) {
    ep = +m[1]; s = s.replace(m[0], ' ');
  }
  let title = s.replace(/\[.*?\]|\(.*?\)/g, ' ')
    .replace(/(\b1080p|\b720p|\b480p|AMZN|WEB-DL|\bAAC\b|H264|H\.264|x264|HEVC|x265|Multi Audio|Multimovies).*/i, '')
    .replace(/[\[\]()]/g, ' ').replace(/\s[-\u2013:]\s/g, ' ').replace(/[\s\-\u2013:]+$/g, '').replace(/^[\s\-\u2013:]+/g, '').replace(/\s+/g, ' ').trim();
  if (!title) title = base.replace(/[\[\]()._]+/g, ' ').replace(/\s+/g, ' ').trim();
  return { title, season, ep, tags };
}
function cleanMediaTitle(fileName) {
  if (!fileName) return 'Unknown Title';
  const p = parseMedia(fileName);
  const pad = (n) => String(n).padStart(2, '0');
  const label = p.ep == null ? '' : (p.season != null ? ` \u00b7 S${pad(p.season)}E${pad(p.ep)}` : ` \u00b7 Ep ${p.ep}`);
  return (p.title || 'Unknown Title') + label;
}

// Real duration in seconds, or 0 when unknown (fragmented MP4 reports Infinity).
function getDuration() {
  // the app's player (ExoPlayer) reports the real length; file metadata is only the fallback
  const nd = window.AstraNative ? video.duration : NaN;
  const d = (Number.isFinite(nd) && nd > 0) ? nd : (currentExplicitDuration || video.duration);
  return Number.isFinite(d) && d > 0 ? d : 0;
}

// Playback position in the original file (transcoded streams restart at 0).
function absoluteTime() {
  return isTranscodingMode ? (transcodeBaseOffset + video.currentTime) : video.currentTime;
}

/* ------------------------------------------------------------------ */
/* Web Audio (A/V offset + EQ)                                         */
/* ------------------------------------------------------------------ */
// Once a media element is routed through Web Audio it is silent while the
// AudioContext is suspended, so every user gesture / play event resumes it.
function resumeAudio() {
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
}
['pointerdown', 'keydown', 'touchend'].forEach((evt) => {
  document.addEventListener(evt, resumeAudio, { passive: true });
});

// The Web Audio chain (delay + EQ) costs CPU on every audio frame, so it is only built when it is really used.
/* ===== Sound engine: 5-band equalizer, bass boost, virtualizer, reverb ===== */
const EQ_BANDS = [60, 230, 910, 3600, 14000];
