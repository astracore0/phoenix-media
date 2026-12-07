// Checks the Convert UI (js/19-convert.js) against a fake native bridge. Run: node tests/convert.test.js
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..', 'public');
const shim = fs.readFileSync(path.join(__dirname, '..', 'android/app/src/main/assets/native-shim.js'), 'utf8');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(''); } else { r.setHeader('Content-Type', types[path.extname(f)] || 'application/octet-stream'); r.end(d); } }); });
let fail = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fail++; };
(async () => {
  await new Promise((r) => srv.listen(0, r));
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 360, height: 780 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message + ' @ ' + String(e.stack).split('\n')[1]));
  await p.addInitScript(() => {
    window.__api = [];
    window.AstraNative = new Proxy({ viewportWidth: () => '360', kvAll: () => '{}',
      api: (id, m, u, body) => { window.__api.push([m, u, body]); let out = '{}';
        if (u.startsWith('/api/convert/probe')) out = JSON.stringify({ codec: 'hevc', width: 1920, height: 1080, fps: 60, tenBit: true, hwDecode: false, swDecode: true, smooth: false, advice: 'This phone plays it with software decoding, so it can stutter.' });
        if (u.startsWith('/api/convert/start')) out = JSON.stringify({ id: 'cv:1', state: 'running' });
        if (u.startsWith('/api/tasks')) out = JSON.stringify({ tasks: [] });
        if (u.startsWith('/api/library')) out = '{}';
        setTimeout(() => window.__astraResp(id, 200, out), 0); } },
      { get: (t, k) => (k in t ? t[k] : () => '') });
  });
  await p.addInitScript(shim);
  await p.goto('http://localhost:' + srv.address().port + '/index.html'); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => !!document.querySelector('#view-settings .cv-box')), 'Settings > Player has the Convert options');
  await p.evaluate(() => openVideoDetails({ name: 'Ep 01.mkv', relPath: 'Show/Ep 01.mkv', size: '1.2 GB' }));
  await p.waitForTimeout(600);
  ok(await p.evaluate(() => !!document.querySelector('.vd-sheet .cv-box .cv-go')), 'video sheet has the Convert button');
  const info = await p.evaluate(() => document.querySelector('.vd-sheet .cv-info').textContent);
  ok(/HEVC 10-bit/.test(info) && /60 fps/.test(info) && /stutter/.test(info), 'phone check shown: ' + info.slice(0, 60));
  await p.click('.vd-sheet .cv-seg[data-k="fps"] button[data-v="24"]');
  await p.click('.vd-sheet .cv-seg[data-k="height"] button[data-v="720"]');
  await p.click('.vd-sheet .cv-seg[data-k="quality"] button[data-v="high"]');
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('astra_conv')));
  ok(saved.fps === 24 && saved.height === 720 && saved.quality === 'high', 'options are saved: ' + JSON.stringify(saved));
  await p.click('.vd-sheet .cv-go'); await p.waitForTimeout(400);
  const call = await p.evaluate(() => window.__api.find((c) => c[1].startsWith('/api/convert/start')));
  const body = call && JSON.parse(call[2]);
  ok(body && body.file === 'Show/Ep 01.mkv' && body.fps === 24 && body.height === 720 && body.quality === 'high', 'start request: ' + (call && call[2]));
  await p.screenshot({ path: process.env.SHOT || '/tmp/convert.png' });
  ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); srv.close(); process.exit(fail ? 1 : 0);
})();
