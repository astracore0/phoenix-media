# Native shim contract

`android/app/src/main/assets/native-shim.js` lets the web UI in `public/` run on the native player (Media3 / FFmpeg) without the web code knowing. It only does anything when the app injects `window.AstraNative`. In a normal browser it exits at once.

When you change the web player (`public/js/*.js`) or the native player (`MainActivity.kt`, `NativeControls.kt`), run `node tests/shim.test.js` (needs `npx playwright`). It loads the real page with a fake `AstraNative` and checks every row below.

## What the shim fakes

| Web side (what the page calls) | What the shim does | Native call |
|---|---|---|
| `video.src = ".../stream?file=..."` | starts playback, fires `loadstart` | `N.play(path, audioIndex)` |
| `video.play()` / `video.pause()` | updates `paused`, fires `play` / `pause` | `N.resume()` / `N.pause()` |
| `video.currentTime = x` | `seeking` until native reports the time (2.5 s safety) | `N.seek(x)` |
| `video.volume`, `muted`, `playbackRate` | stored, fires `volumechange` / `ratechange` | `N.volume`, `N.speed` |
| `video.duration`, `buffered`, `videoWidth/Height`, `readyState`, `ended` | read from state sent by native | none |
| `el.requestFullscreen()` / `document.exitFullscreen()` | CSS fullscreen: adds `.astra-fs` to the element, `html.astra-fs-on`, hides every other page part with `.astra-hide`, fires `fullscreenchange` | `syncRect()` |
| `screen.orientation.lock/unlock` | rotates the app | `N.orientation('landscape' / 'unspecified')` |
| `fetch('/api/...')` | answered by the app, response comes back through `__astraResp` | `N.api(id, method, url, body)` |
| `localStorage` writes | mirrored into app storage | `N.kvSet / kvDel / kvClear` |
| `#mainTrack.track` / `.src` | fake subtitle track filled by `astraSetSubs` | `N.subTrack(index)` |

## What native calls back into the page

`__astraState(o)` (time, duration, buffer, size, paused, ended), `__astraEvt(name, o)` (`loadedmetadata`, `canplay`, `seeked`, `resize`, `error`, ...), `__astraPaused(bool)`, `__astraResp(id, status, text)`, `__astraSyncRect()`, `__astraViewport(w)`.

## Rules that keep it working

1. The native picture sits under the page. `syncRect()` reports `#playerWrapper`'s rectangle in document coordinates (`N.rect`). While fullscreen the wrapper must be pinned with `position: fixed; inset: 0` (CSS `.astra-fs`), otherwise the web layer and the native picture drift apart.
2. The shim has no `getVideoPlaybackQuality` on purpose, so the page never runs its frame-count checks on the native player.
3. A new `<video>` property or method that the web code starts using must be added to `astraMakeVideo` and to `tests/shim.test.js`, or it will be `undefined` in the app only.
