function findFolderForPath(p, rawName) {
  const folders = Object.keys(fullLibrary);
  // Exact path match first; file name is only a last-resort fallback (names repeat across series).
  const byPath = folders.find((f) => fullLibrary[f].some((v) => v.relPath === p || v.fullPath === p));
  if (byPath !== undefined) return byPath;
  if (rawName) {
    const byName = folders.find((f) => fullLibrary[f].some((v) => v.name === rawName));
    if (byName !== undefined) return byName;
  }
  return null;
}

function resetTimelineUI() {
  isScrubbing = false;
  timelineSlider.value = 0;
  trackPlayed.style.width = '0%';
  trackBuffer.style.width = '0%';
  timeLabel.textContent = '00:00 / 00:00';
  playerDurationBadge.textContent = '--:--';
}

function updateMediaSession() {
  if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: playerCurrentTitle.textContent,
      artist: currentPathTokens.join(' / ') || 'Phoenix Media',
      album: 'Phoenix Media'
    });
  } catch (e) {}
}

function setupMediaSessionHandlers() {
  if (!('mediaSession' in navigator)) return;
  const set = (action, fn) => { try { navigator.mediaSession.setActionHandler(action, fn); } catch (e) {} };
  set('play', () => { initWebAudio(); notifyStreamResume(); video.play().catch(() => {}); });
  set('pause', () => { video.pause(); });
  set('previoustrack', () => playAdjacentEpisode(-1));
  set('nexttrack', () => playAdjacentEpisode(1));
  set('seekbackward', () => seekToTargetSecond(Math.max(0, absoluteTime() - prefs.seekStep)));
  set('seekforward', () => seekToTargetSecond(absoluteTime() + prefs.seekStep));
}
setupMediaSessionHandlers();

function playAdjacentEpisode(step, auto = false) {
  const idx = currentVideoList.findIndex(isActiveItem);
  const next = idx === -1 ? null : currentVideoList[idx + step];
  if (!next) {
    if (!auto) showToast(step > 0 ? 'This is the last episode' : 'This is the first episode');
    return;
  }
  inspectMediaAndPlay(next.name, next.relPath || next.fullPath, 0);
}

// While an episode plays, quietly ready the next one: ffprobe result cached on the server and its first MB read into the OS cache.
let warmedNext = '';
function warmNextEpisode() {
  try {
    const idx = currentVideoList.findIndex(isActiveItem);
    const nx = idx === -1 ? null : currentVideoList[idx + 1];
    const rel = nx && (nx.relPath || nx.fullPath);
    if (!rel || rel === warmedNext) return;
    warmedNext = rel;
    fetch(`/api/video/metadata?file=${encodeURIComponent(rel)}`).catch(() => {});
    fetch(`/stream?file=${encodeURIComponent(rel)}`, { headers: { Range: 'bytes=0-1048575' } }).then((r) => r.arrayBuffer()).catch(() => {});
  } catch (e) {}
}

var lastOpen = { title: '', rel: '' };
async function inspectMediaAndPlay(rawTitle, relPath, seekTime = 0) {
  lastOpen = { title: rawTitle, rel: relPath }; videoUnloaded = false;
  autoLevel = 0; autoSlowHits = 0;
  const token = ++playToken;
  seekTime = Number(seekTime) > 0 ? Number(seekTime) : 0;

  // Fresh state for the new file (nothing may leak over from the previous episode).
  activeVideoPath = relPath;
  updatePlayerEmptyState();
  setChapters([]);
  nativeFallbackTried = false;
  compatMode = false;
  isCurrentFile10Bit = false;
  sourceIs10Bit = false;
  frameStuck = 0;
  isTranscodingMode = false;
  currentExplicitDuration = 0;
  activeAudioStreamIndex = '0:a:0';
  transcodeBaseOffset = 0;
  lastRecordedTime = 0;
  manualCenterPlay.style.display = 'none';
  resetSubtitleState();
  resetTimelineUI();
  setSubDelay(0);

  const hdr = formatCardHeader(rawTitle);
  setTopTitle(hdr.title, hdr.tag);
  updateActiveEpisodeDescription();

  if (!currentVideoList.some(isActiveItem)) {
    const folder = findFolderForPath(relPath, rawTitle);
    if (folder !== null) {
      currentPathTokens = folder === 'Anime Root' ? [] : folder.split(' / ');
      currentVideoList = fullLibrary[folder];
    }
  }

  const rootBase = (libraryRoot || '').split('/').filter(Boolean).pop() || 'Storage';
  const subPath = currentPathTokens.join(' / ');
  const folderLabel = subPath ? (rootBase + ' / ' + subPath) : rootBase;
  playerCurrentFolder.textContent = folderLabel;
  if (epDrawerFolderName) epDrawerFolderName.textContent = folderLabel;
  renderFloatingEpisodes();
  renderInlinePlaylist();
  updateMediaSession();
  syncDeepLink(relPath);
  syncOnlineArtworkForActive();

  probeLoadingText.textContent = 'Scanning audio & subtitles...';
  playerBufferingIndicator.classList.add('show');

  let meta = null;
  try {
    const res = await fetch(`/api/video/metadata?file=${encodeURIComponent(relPath)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    meta = await res.json();
  } catch (e) {
    meta = null;
  }
  if (token !== playToken) return; // another episode was requested meanwhile

  let useTranscode = false;
  if (meta) {
    currentExplicitDuration = Number(meta.duration) || 0;
    currentVideoFps = Number(meta.videoFps) || 0;
    currentFileBytes = Number(meta.size) || 0;
    playerDurationBadge.textContent = formatTime(currentExplicitDuration);
    updateTopMeta();
    isCurrentFile10Bit = !!meta.is10BitHevc;
    sourceIs10Bit = isCurrentFile10Bit;
    // sticky mode: if this episode once needed the transcoder, it starts there every time (no flipping back to direct)
    if (!isCurrentFile10Bit && vpGet(relPath).tc) { compatMode = true; isCurrentFile10Bit = true; }
    setChapters(meta.chapters || []);

    audioTrackList.innerHTML = '';
    let selectedTrackIndex = 0;
    const audioTracks = meta.audioTracks || [];

    if (preferredDefaultLang !== 'auto' && audioTracks.length > 0) {
      const matchIdx = audioTracks.findIndex((t) => (t.lang || '').includes(preferredDefaultLang) || (t.title || '').toLowerCase().includes(preferredDefaultLang));
      if (matchIdx !== -1) selectedTrackIndex = matchIdx;
    }

    audioTracks.forEach((t, idx) => {
      const isSelected = (idx === selectedTrackIndex);
      const row = document.createElement('div');
      row.className = `opt-row ${isSelected ? 'selected' : ''}`;
      row.textContent = `${t.title} (${String(t.codec || 'aac').toUpperCase()})`;
      row.onclick = () => {
        if (t.streamIndex === activeAudioStreamIndex) return; // already playing this track
        selectOptRow(audioTrackList, row);
        activeAudioStreamIndex = t.streamIndex;
        if (window.astraNativeAudio) { window.astraNativeAudio(idx); showToast('Audio: ' + t.title, 1500, 'info'); return; }   // app: switch inside the player, no conversion
        startTranscodeAt(absoluteTime());
      };
      audioTrackList.appendChild(row);
      if (isSelected) activeAudioStreamIndex = t.streamIndex;
    });

    buildSubtitleList(meta.subtitleTracks || [], relPath);

    useTranscode = !window.AstraNative && (isCurrentFile10Bit || selectedTrackIndex > 0);
  } else {
    audioTrackList.innerHTML = '<div class="opt-row selected">Default Track</div>';
    buildSubtitleList([], relPath);
  }

  if (useTranscode) {
    isTranscodingMode = true;
    transcodeBaseOffset = seekTime;
    updateStreamBadges();
    probeLoadingText.textContent = 'Starting transcoder…';
    video.src = transcodeUrl(seekTime);
    armStartWatch();
  } else {
    isTranscodingMode = false;
    updateStreamBadges();
    video.src = `/stream?file=${encodeURIComponent(relPath)}`;
  }

  savePlaybackState();
  finalizePlayback(seekTime);
}

function finalizePlayback(seekTime) {
  initWebAudio();
  setupSubtitleCues();
  loadSavedSettings();
  initWebAudio();   // only if a saved EQ / audio delay needs it

  video.onloadedmetadata = () => {
    video.playbackRate = playbackSpeed;
    playerBufferingIndicator.classList.remove('show');
    const dur = getDuration();
    if (!isTranscodingMode && seekTime > 0 && seekTime < dur - 5) {
      video.currentTime = seekTime;
    }
    playerDurationBadge.textContent = formatTime(dur);
    updateTopMeta();
    const h = video.videoHeight;
    playerResBadge.textContent = h >= 1080 ? '1080p' : h >= 720 ? '720p' : h > 0 ? `${h}p` : 'Auto';
    updateQualityReadout();
    setTimeout(warmNextEpisode, 15000);
    if (isTranscodingMode && needBuf() > 0 && !internalPause) { video.pause(); startRebuffer(); }
    else if (prefs.autoPlay === false || forcePauseOnce) { forcePauseOnce = false; video.pause(); manualCenterPlay.style.display = 'flex'; updatePlayButtonIcon(false); }
    else video.play().catch(() => { manualCenterPlay.style.display = 'flex'; });
    resetHideTimer();
  };
}

/* ------------------------------------------------------------------ */
/* <video> events                                                      */
/* ------------------------------------------------------------------ */
video.addEventListener('canplay', () => { playerBufferingIndicator.classList.remove('show'); });
video.addEventListener('waiting', () => {
  if (isTranscodingMode && !video.paused && !internalPause && needBuf() > 0 && !isScrubbing) { startRebuffer(); return; }
  if (!video.paused) {
    probeLoadingText.textContent = 'Buffering...';
    playerBufferingIndicator.classList.add('show');
  }
});
video.addEventListener('play', () => {
  manualCenterPlay.style.display = 'none';
  resumeAudio();
  notifyStreamResume(); // wakes a paused (frozen) transcoder no matter how playback started
});
video.addEventListener('playing', () => {
  armPictureWatch();
  playerBufferingIndicator.classList.remove('show');
  manualCenterPlay.style.display = 'none';
  updatePlayButtonIcon(true);
});
video.addEventListener('pause', () => {
  if (internalPause) return;
  // paused by the user: big play button in the middle of the picture
  setTimeout(() => { if (video.paused && !video.ended && !isScreenLocked && activeVideoPath) manualCenterPlay.style.display = 'flex'; }, 120);
  updatePlayButtonIcon(false);
  notifyStreamPause();
});

video.addEventListener('ended', () => {
  const dur = getDuration();
  const nearEnd = !dur || absoluteTime() >= dur - 20;
  if (!nearEnd) {
    // A transcoded stream that dies early also fires "ended" - don't skip the episode.
    showToast('Stream ended early. Seek or press play to continue.', 4000);
    return;
  }
  if (activeVideoPath && dur) {
    syncHistoryToServer(activeVideoPath, playerCurrentTitle.textContent, dur, dur);
  }
  if (sleepAtEnd) { sleepAtEnd = false; setSleep(0); showToast('Sleep timer: stopped', 3000); return; }
  if (prefs.autoNext) { if (window.astraNextCountdown) window.astraNextCountdown(); else playAdjacentEpisode(1, true); } // auto-play next episode
});

function fallbackToTranscode(msg) {
  if (window.AstraNative) return false;               // the app decodes natively: no server transcoder to fall back to (frame counters are not available there)
  if (isTranscodingMode || nativeFallbackTried) return false;
  nativeFallbackTried = true;
  compatMode = true;
  isCurrentFile10Bit = true; // forces full video transcode to H.264
  try { vpSet(activeVideoPath, { tc: 1 }); } catch (e) {}      // remember: stay on the transcoder for this episode
  showToast(msg, 4000);
  startTranscodeAt(video.currentTime || 0);
  return true;
}
// Some phones "play" HEVC as sound only (decoder missing): no picture => switch to the transcoder.
let pictureWatch = null;
function armPictureWatch() {
  clearTimeout(pictureWatch);
  if (window.AstraNative || isTranscodingMode || nativeFallbackTried) return;
  const token = playToken;
  pictureWatch = setTimeout(() => {
    if (token !== playToken || isTranscodingMode || video.paused || video.currentTime < 0.5) return;
    let frames = 1;
    try { const q = video.getVideoPlaybackQuality && video.getVideoPlaybackQuality(); if (q) frames = q.totalVideoFrames; } catch (e) {}
    if (video.videoWidth === 0 || frames === 0) fallbackToTranscode('No picture from this video — switching to compatibility transcode');
  }, 3500);
}

/* v1.15 automatic mode switching: a frozen picture (sound keeps going) restarts the stream, or moves direct play to the transcoder.
   Once an episode has needed the transcoder it stays there (sticky, saved per episode). */
let frameStuck = 0, frameLast = -1, timeLast = -1, fixTimes = [];
setInterval(() => {
  try {
    if (window.AstraNative || !activeVideoPath || video.paused || video.seeking || video.ended || document.hidden || internalPause || video.readyState < 3 || !video.getVideoPlaybackQuality) { frameStuck = 0; frameLast = -1; return; }
    const f = video.getVideoPlaybackQuality().totalVideoFrames, t = video.currentTime;
    if (frameLast >= 0 && f === frameLast && t - timeLast > 0.6) frameStuck++; else frameStuck = 0;
    frameLast = f; timeLast = t;
    if (frameStuck < 3) return;
    frameStuck = 0; frameLast = -1;
    if (!isTranscodingMode) { fallbackToTranscode('Picture froze — switching to compatibility mode'); return; }
    const now = Date.now(); fixTimes = fixTimes.filter((x) => now - x < 120000);
    if (fixTimes.length >= 3) return;                                   // do not loop forever
    fixTimes.push(now);
    showToast('Picture froze — restarting the stream', 2500);
    startTranscodeAt(absoluteTime(), 'Fixing frozen picture...');
  } catch (e) {}
}, 1000);
video.addEventListener('error', () => {
  if (!activeVideoPath || !video.getAttribute('src')) return;
  playerBufferingIndicator.classList.remove('show');

  // The browser could not play the file natively (HEVC, odd codecs, ...): retry once through the transcoder.
  if (fallbackToTranscode('Format not supported natively — switching to compatibility transcode')) return;
  showToast('Playback failed. The file may be missing or unsupported.', 4500);
});

function updatePlayButtonIcon(isPlaying) {
  playBtn.classList.toggle('playing', !!isPlaying);   // the two icons morph in CSS
}

function updateBufferLine() {
  const dur = getDuration();
  if (!dur || !video.buffered.length || !trackBuffer) return;

  for (let i = video.buffered.length - 1; i >= 0; i--) {
    if (video.buffered.start(i) <= video.currentTime) {
      const bufferEnd = isTranscodingMode ? (transcodeBaseOffset + video.buffered.end(i)) : video.buffered.end(i);
      const bufferPercent = Math.min(100, (bufferEnd / dur) * 100);
      trackBuffer.style.width = `${bufferPercent}%`;
      break;
    }
  }
}

video.addEventListener('progress', updateBufferLine);

video.addEventListener('timeupdate', () => {
  const dur = getDuration();
  if (!dur) return;

  const currentExactSec = absoluteTime();
  if (!isScrubbing) {
    let shown = currentExactSec;
    if (seekPending) { if (Date.now() > seekPending.until || Math.abs(currentExactSec - seekPending.sec) < 1.5) seekPending = null; else shown = seekPending.sec; }
    seekCtl.paint(shown, dur, false, true);
  }

  updateBufferLine();
  updateSubtitleDisplay();
  onChapterTick(currentExactSec);

  const currentSec = Math.floor(currentExactSec);
  if (currentSec > 0 && Math.abs(currentSec - lastRecordedTime) >= 3 && activeVideoPath) {
    lastRecordedTime = currentSec;
    savePlaybackState();
    syncHistoryToServer(activeVideoPath, playerCurrentTitle.textContent, currentExactSec, dur);
  }
});

// Subtitle timing needs finer resolution than timeupdate's ~4 Hz.
let subTick = 0;
setInterval(() => {
  if (!video.paused && subsOn && (!isLite() || (subTick++ & 1) === 0)) updateSubtitleDisplay();
}, 120);


/* ===== Safe Seekbar (Thumb-Drag Only on Touch + Undo Seek) ===== */
let lastSeekOrigin = null;
let undoSeekTimer = null;
function recordSeekOrigin(prevSec) {
  if (!Number.isFinite(prevSec) || prevSec < 0) return;
  lastSeekOrigin = prevSec;
  const uBtn = $("undoSeekBtn");
  if (uBtn) {
    uBtn.textContent = "↺ Undo " + formatTime(prevSec);
    uBtn.style.display = "inline-flex";
    clearTimeout(undoSeekTimer);
    undoSeekTimer = setTimeout(() => { uBtn.style.display = "none"; }, 6000);
  }
}
const undoBtnEl = $("undoSeekBtn");
if (undoBtnEl) {
  undoBtnEl.onclick = (e) => {
    e.stopPropagation();
    if (lastSeekOrigin != null) {
      const target = lastSeekOrigin;
      lastSeekOrigin = null;
      undoBtnEl.style.display = "none";
      seekToTargetSecond(target, true);
    }
  };
}

/* ===== Seek bar (rebuilt in 2.10.13): one tall touch area, tap or drag. The picture seeks only when you let go. ===== */
let lastSnappedChapterStart = -1;
let seekPending = null;                                         // after letting go, keep showing the target until the player arrives
const seekCtl = (function () {
  const hit = $('seekHit'), wrap = document.querySelector('.custom-track-wrapper'), box = wrap && wrap.closest('.timeline-box');
  if (!hit || !wrap || !box) return { paint() {} };
  const bubble = document.createElement('div'); bubble.className = 'seek-bubble'; wrap.appendChild(bubble);
  const prev = document.createElement('div'); prev.className = 'seek-prev'; prev.innerHTML = '<img alt="">'; wrap.appendChild(prev);
  const pimg = prev.firstChild; let pKey = '', pT = 0;
  pimg.onerror = () => { prev.classList.remove('has'); };
  pimg.onload = () => { prev.classList.add('has'); };
  const showPreview = (sec, left) => {
    if (!(window.AstraNative && activeVideoPath) || isTranscodingMode) return;
    prev.style.left = clamp(left, 82, Math.max(82, (wrap.clientWidth || 1) - 82)) + 'px';
    const k = Math.floor(sec / 2) * 2;
    if (String(k) === pKey) return;
    const now = Date.now(); if (now - pT < 110) return;       // not on every pixel
    pKey = String(k); pT = now;
    pimg.src = '/api/frame?file=' + encodeURIComponent(activeVideoPath) + '&t=' + k;
  };
  let target = 0, pid = null;
  const paint = (sec, dur, snapped, live) => {
    const pct = clamp((sec / dur) * 100, 0, 100);
    timelineSlider.value = pct; trackPlayed.style.width = pct + '%';
    timeLabel.textContent = `${formatTime(sec)} / ${formatTime(dur)}`;
    if (live) return;                                                         // normal playback: only the bar and the time
    bubble.textContent = formatTime(sec);
    bubble.style.left = clamp((pct / 100) * (wrap.clientWidth || 1), 26, Math.max(26, (wrap.clientWidth || 1) - 26)) + 'px';
    showPreview(sec, (pct / 100) * (wrap.clientWidth || 1));
    const ch = chapterAt(sec);
    if (chapterLabel) { chapterLabel.textContent = ch ? ch.title : ''; chapterLabel.style.display = ch ? 'inline-flex' : 'none'; chapterLabel.classList.toggle('snapped', !!snapped); }
  };
  const move = (e) => {
    const dur = getDuration(); if (!dur) return;
    const r = wrap.getBoundingClientRect();
    let sec = clamp((e.clientX - r.left) / (r.width || 1), 0, 1) * dur, snapped = false;
    if (Array.isArray(chapters) && chapters.length) {                         // magnetic lock onto chapter starts
      const win = dur * 0.015;
      for (let i = 0; i < chapters.length; i++) if (Math.abs(sec - chapters[i].start) <= win) { sec = chapters[i].start; snapped = true; break; }
    }
    if (snapped && lastSnappedChapterStart !== sec) { lastSnappedChapterStart = sec; if (navigator.vibrate) try { navigator.vibrate(12); } catch (_) {} }
    if (!snapped) lastSnappedChapterStart = -1;
    target = sec; paint(sec, dur, snapped);
  };
  const end = (commit) => {
    if (pid === null) return;
    pid = null; isScrubbing = false; box.classList.remove('scrubbing'); pKey = ''; prev.classList.remove('has');
    if (chapterLabel) chapterLabel.classList.remove('snapped');
    if (commit && !isScreenLocked && getDuration()) { seekPending = { sec: target, until: Date.now() + 1800 }; seekToTargetSecond(target); }
  };
  hit.addEventListener('pointerdown', (e) => {
    if (isScreenLocked || !getDuration()) return;
    e.preventDefault(); e.stopPropagation();
    pid = e.pointerId; try { hit.setPointerCapture(pid); } catch (_) {}
    isScrubbing = true; seekPending = null; box.classList.add('scrubbing'); move(e);
  });
  hit.addEventListener('pointermove', (e) => { if (pid !== null && e.pointerId === pid) { e.preventDefault(); move(e); } });
  hit.addEventListener('pointerup', (e) => { if (e.pointerId === pid) end(true); });
  hit.addEventListener('pointercancel', () => end(false));
  hit.addEventListener('lostpointercapture', () => end(true));
  return { paint };
})();

/* ------------------------------------------------------------------ */
/* Player controls                                                     */
/* ------------------------------------------------------------------ */
