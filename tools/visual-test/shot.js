// Frame capture for «ليالي الحارة» — serves www/, drives the game's own hooks
// (window.__game) and screenshots the normal player camera.
// Usage: node shot.js '<json spec>'
// spec: { q:'high', level:0, pos:[x,z], yaw:0, ghost:[x,z]|null, out:'name', settle:ms }
const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const ROOT = path.join(__dirname, '..', '..', 'www');
const SHOTS = process.env.SHOT_DIR || path.join(__dirname, 'shots');
const PORT = +(process.env.PORT || 8931);
const spec = JSON.parse(process.argv[2] || '{}');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.css': 'text/css', '.b64': 'text/plain' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const srv = http.createServer((req, rsp) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    const f = path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { rsp.writeHead(404); return rsp.end('nf'); }
    rsp.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(rsp);
  });
  await new Promise(r => srv.listen(PORT, '127.0.0.1', r));
  const errors = [];
  const browser = await puppeteer.launch({
    headless: true, pipe: true, executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage', '--mute-audio', '--autoplay-policy=no-user-gesture-required']
  });
  const page = await browser.newPage();
  await page.setViewport({ width: +(spec.w || 1280), height: +(spec.h || 720) });
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|fetching the script/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  await page.setRequestInterception(true);
  page.on('request', req => {
    let u; try { u = new URL(req.url()); } catch (e) { return req.abort(); }
    if (u.hostname !== '127.0.0.1') return req.abort();
    const f = path.join(ROOT, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
    if (f.startsWith(ROOT) && fs.existsSync(f) && !fs.statSync(f).isDirectory()) {
      return req.respond({ status: 200, contentType: MIME[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) });
    }
    req.respond({ status: 404, body: 'nf' });
  });
  await page.goto(`http://127.0.0.1:${PORT}/?shot=1&q=${spec.q || 'high'}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__game && window.__game.LEVELS, { timeout: 30000 });
  await sleep(1200);
  await page.evaluate(() => { window.__game.begin(); });
  await sleep(1200);
  await page.evaluate(s => {
    const g = window.__game;
    g.startLevel(s.level || 0);
    g.S.hp = 100; g.S.san = 100; g.S.danger = 0;
    g.S.pos.set(s.pos[0], 1.65, s.pos[1]);
    g.S.yaw = s.yaw == null ? 0 : s.yaw; g.S.pitch = s.pitch || 0;
    if (s.ghost) {
      g.ghost.position.set(s.ghost[0], 0, s.ghost[1]);
      g.S.gState = 'patrol'; g.S.roamT = 999; g.S.roamX = s.ghost[0]; g.S.roamZ = s.ghost[1];
      g.ghost.rotation.y = Math.atan2(g.S.pos.x - s.ghost[0], g.S.pos.z - s.ghost[1]);
      // hold the creature still for the frame
      window.__pin = setInterval(() => { g.ghost.position.set(s.ghost[0], 0, s.ghost[1]); g.S.roamT = 999; g.S.pos.set(s.pos[0], 1.65, s.pos[1]); g.S.yaw = s.yaw == null ? 0 : s.yaw; }, 16);
    }
    if (s.lamps) window.__pin2 = setInterval(() => { g.S.blackK = 1; }, 16);
    if (s.hour != null) { g.DN.hour = s.hour; g.dnApply(); }
  }, spec);
  await sleep(spec.settle || 2500);
  const info = await page.evaluate(() => {
    const g = window.__game;
    const gp = g.ghost.position;
    const kids = [];
    g.ghost.traverse(o => { if (o.isMesh) kids.push({ n: o.name || '', t: o.geometry && o.geometry.type, vis: o.visible, mat: o.material && o.material.type }); });
    return { ghostKids: kids.length, ghostSample: kids.slice(0, 4), ghostVis: g.ghost.visible, level: g.S.level, pos: [+g.S.pos.x.toFixed(1), +g.S.pos.z.toFixed(1)], yaw: +g.S.yaw.toFixed(2), ghost: [+gp.x.toFixed(1), +gp.z.toFixed(1)], gState: g.S.gState, calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles, fog: [g.scene.fog.color.getHexString(), +g.scene.fog.density.toFixed(3)], hour: g.DN.hour };
  });
  const out = path.join(SHOTS, (spec.out || 'frame') + '.png');
  await page.screenshot({ path: out });
  console.log(JSON.stringify({ out, info, errors: errors.slice(0, 8) }));
  await browser.close(); srv.close();
})().catch(e => { console.error('SHOT FAILED:', e.message); process.exit(1); });
