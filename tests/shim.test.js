// Loads the real page with a fake AstraNative and checks the shim contract (docs/NATIVE-SHIM.md).
// Run:  node tests/shim.test.js   (needs playwright, and a static server is started here)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..', 'public');
const shim = fs.readFileSync(path.join(__dirname, '..', 'android/app/src/main/assets/native-shim.js'), 'utf8');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => {
  const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]);
  fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(''); } else { r.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream'); r.end(d); } });
});
let fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
(async () => {
  await new Promise((r) => srv.listen(0, r));
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 360, height: 780 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + ' @ ' + String(e.stack).split('\n')[1]));
  await p.addInitScript(() => {
    window.__calls = [];
    const rec = (n) => (...a) => { window.__calls.push([n, ...a]); return ''; };
    window.AstraNative = new Proxy({ viewportWidth: () => '360', kvAll: () => '{}', api: (id, m, u) => { window.__calls.push(['api', m, u]); setTimeout(() => window.__astraResp(id, 200, '[]'), 0); } },
      { get: (t, k) => (k in t ? t[k] : rec(String(k))) });
  });
  await p.addInitScript(shim);
  await p.goto('http://localhost:' + srv.address().port + '/index.html'); await p.waitForTimeout(1200);
  const calls = () => p.evaluate(() => window.__calls.map((c) => c[0]));
  ok(await p.evaluate(() => document.documentElement.classList.contains('astra-native')), 'astra-native class set');
  ok(await p.evaluate(() => typeof video.play === 'function' && !(video instanceof HTMLVideoElement)), 'video is the stand-in, not the real element');
  const ev = await p.evaluate(async () => {
    const seen = []; ['play', 'pause', 'seeking', 'volumechange', 'ratechange', 'loadstart'].forEach((n) => video.addEventListener(n, () => seen.push(n)));
    video.src = '/stream?file=' + encodeURIComponent('/a/b.mkv'); video.play(); video.pause(); video.currentTime = 12; video.volume = 0.5; video.playbackRate = 1.5;
    return { seen, t: video.currentTime, paused: video.paused, seeking: video.seeking, rate: video.playbackRate };
  });
  ok(['loadstart', 'play', 'pause', 'seeking', 'volumechange', 'ratechange'].every((n) => ev.seen.includes(n)), 'events fired: ' + ev.seen.join(','));
  ok(ev.t === 12 && ev.paused && ev.seeking && ev.rate === 1.5, 'state follows the calls');
  const c = await calls();
  ['play', 'resume', 'pause', 'seek', 'volume', 'speed'].forEach((n) => ok(c.includes(n), 'native got N.' + n));
  const st = await p.evaluate(async () => { window.__astraState({ t: 12.2, d: 100, b: 30, w: 1280, h: 720, paused: true }); await new Promise((r) => setTimeout(r, 50)); return { seeking: video.seeking, d: video.duration, w: video.videoWidth }; });
  ok(!st.seeking && st.d === 100 && st.w === 1280, 'native state clears seeking and sets duration/size');
  const fs = await p.evaluate(async () => {
    navigateTo('player'); await new Promise((r) => setTimeout(r, 300));
    const w = document.getElementById('playerWrapper'); let fired = 0; document.addEventListener('fullscreenchange', () => fired++);
    await w.requestFullscreen(); await new Promise((r) => setTimeout(r, 60));
    const on = { cls: w.classList.contains('astra-fs'), html: document.documentElement.classList.contains('astra-fs-on'), el: document.fullscreenElement === w, pos: getComputedStyle(w).position, r: w.getBoundingClientRect().toJSON() };
    await document.exitFullscreen(); await new Promise((r) => setTimeout(r, 60));
    return { on, off: !document.fullscreenElement && !w.classList.contains('astra-fs'), fired };
  });
  ok(fs.on.cls && fs.on.html && fs.on.el, 'requestFullscreen sets .astra-fs, html.astra-fs-on and fullscreenElement');
  ok(fs.on.pos === 'fixed' && fs.on.r.left === 0 && fs.on.r.top === 0 && fs.on.r.width === 360 && fs.on.r.height === 780, 'fullscreen wrapper is pinned to the whole screen');
  ok(fs.off && fs.fired >= 2, 'exitFullscreen clears it and fullscreenchange fired');
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); srv.close(); process.exit(fail ? 1 : 0);
})();
