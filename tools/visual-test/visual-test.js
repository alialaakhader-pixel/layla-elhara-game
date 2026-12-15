// Visual smoke test for «ليالي الحارة» — serves www/, opens the game in
// headless Chromium (SwiftShader WebGL), screenshots the title screen and
// every level spawn, moves the player, and reports console errors + FPS.
//
// Usage:  npm install && npm run visual
// Env:    SHOT_DIR=path (default ./shots)  PORT=8917
const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const ROOT = path.join(__dirname, '..', '..', 'www');
const SHOTS = process.env.SHOT_DIR || path.join(__dirname, 'shots');
const PORT = +(process.env.PORT || 8917);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.css': 'text/css' };

function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rsp) => {
      const url = decodeURIComponent(req.url.split('?')[0]);
      const file = path.join(ROOT, url === '/' ? 'index.html' : url);
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { rsp.writeHead(404); return rsp.end('nf'); }
      rsp.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(rsp);
    });
    srv.listen(PORT, '127.0.0.1', () => res(srv));
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const srv = await serve();
  const errors = [], failed = [];
  let bytes = 0;
  const browser = await puppeteer.launch({
    headless: true, pipe: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--mute-audio', '--autoplay-policy=no-user-gesture-required']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 800, height: 450 });
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|fetching the script/.test(m.text())) errors.push(m.text()); }); // external version-check/SW fetches fail in network-less sandboxes
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('requestfailed', r => { if (r.url().includes('127.0.0.1')) failed.push(r.url() + ' :: ' + (r.failure() || {}).errorText); });

  const report = { levels: [], errors, failed };
  // Some sandboxed Chromium builds have no network at all; serve www/ from
  // disk through request interception so the test works either way.
  await page.setRequestInterception(true);
  page.on('request', req => {
    const u = new URL(req.url());
    if (u.hostname !== '127.0.0.1') return req.abort();
    const file = path.join(ROOT, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (file.startsWith(ROOT) && fs.existsSync(file) && !fs.statSync(file).isDirectory()) {
      const body = fs.readFileSync(file); bytes += body.length;
      return req.respond({ status: 200, contentType: MIME[path.extname(file)] || 'application/octet-stream', body });
    }
    req.respond({ status: 404, body: 'nf' });
  });
  await page.goto(`http://127.0.0.1:${PORT}/?shot=1&q=low`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__game && window.__game.LEVELS, { timeout: 30000 });
  await sleep(4000); // let GLB props stream in
  await page.screenshot({ path: path.join(SHOTS, '00-title.png') });

  // start the run, then jump level by level through the game's own hook
  await page.evaluate(() => { window.__game.begin(); });
  await sleep(1500);
  const n = await page.evaluate(() => window.__game.LEVELS.length);
  const only = (process.env.LEVELS || '').split(',').filter(Boolean).map(Number);
  for (let i = 0; i < n; i++) { if (only.length && !only.includes(i + 1)) continue;
    await page.evaluate(i => { const g = window.__game; g.startLevel(i); g.S.hp = 100; g.ghost.position.set(g.S.pos.x + 60, 0, g.S.pos.z + 60); }, i);
    await sleep(1500);
    // walk forward a little so movement/collision/render all exercise
    await page.keyboard.down('KeyW');
    await sleep(800);
    await page.keyboard.up('KeyW');
    await sleep(400);
    const info = await page.evaluate(() => {
      const g = window.__game;
      return { level: g.S.level, name: g.LEVELS[g.S.level].n, pos: [+g.S.pos.x.toFixed(1), +g.S.pos.z.toFixed(1)], fps: Math.round(window.__fps || 0), drawCalls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles };
    });
    report.levels.push(info);
    await page.screenshot({ path: path.join(SHOTS, `level-${i + 1}.png`) });
    console.log('level', i + 1, JSON.stringify(info));
  }
  // v72: phone UI in level 7 after fuse (signal + emergency app)
  try {
    const ph = await page.evaluate(() => {
      const g = window.__game; g.startLevel(6); g.S.hp = 100;
      g.phone.has = true; g.tasks.fuseIn = true; g.S.pos.set(65, 1.65, 13);
      g.phoneTick(0.1); g.phToggle(true);
      const el = document.getElementById('phone');
      return { open: g.phone.open, signal: g.phone.signal, visible: el && el.style.display, canCall: g.canCallPolice(g.phone, { level: 6, x: 65, z: 13, fuseIn: true }).ok };
    });
    await sleep(700);
    await page.screenshot({ path: path.join(SHOTS, 'phone-level7.png') });
    report.phone = ph; console.log('phone', JSON.stringify(ph));
    if (!ph.open || !ph.canCall || ph.signal < 2) errors.push('PHONE CHECK FAILED ' + JSON.stringify(ph));
  } catch (e) { errors.push('PHONE CHECK ERROR: ' + e.message); }
  report.transferMB = +(bytes / 1048576).toFixed(2);
  fs.writeFileSync(path.join(SHOTS, 'report.json'), JSON.stringify(report, null, 2));
  console.log('transferMB', report.transferMB, 'errors', errors.length, 'failed', failed.length);
  errors.slice(0, 10).forEach(e => console.log('ERR:', e));
  failed.slice(0, 10).forEach(e => console.log('FAIL:', e));
  await browser.close(); srv.close();
  process.exit(errors.length ? 2 : 0);
})().catch(e => { console.error('VISUAL TEST FAILED:', e); process.exit(1); });
