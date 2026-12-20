// Behaviour checks + frames for «ليالي الحارة» in one browser run.
// node frames.js '<json>'
const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const ROOT = path.join(__dirname, '..', '..', 'www');
const SHOTS = process.env.SHOT_DIR || path.join(__dirname, 'shots');
const PORT = +(process.env.PORT || 8941);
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
  await page.setViewport({ width: 1280, height: 720 });
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|fetching the script/.test(m.text())) errors.push(m.text().slice(0, 300)); });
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
  await sleep(1500);
  await page.evaluate(() => { window.__game.begin(); });
  await sleep(1500);

  const report = { errors };
  const flush = () => fs.writeFileSync(path.join(SHOTS, 'report.json'), JSON.stringify(report, null, 1));

  // ---- behaviour: watch/teleport, director, save, audio ----
  report.behaviour = await page.evaluate(() => {
    const g = window.__game, out = {};
    g.startLevel(0); g.S.hp = 100;
    // teleport-when-unseen
    try {
      g.watchTest(); g.watchKeep(false);
      g.ghost.position.set(g.S.pos.x + 4, 0, g.S.pos.z + 4);
      const before = { x: g.ghost.position.x, z: g.ghost.position.z };
      const r1 = g.watchTryRelocate();
      out.teleport = { ok: !!(r1 && r1.ok), moved: +(Math.hypot(g.ghost.position.x - before.x, g.ghost.position.z - before.z)).toFixed(2), moves: r1 && r1.moves };
    } catch (e) { out.teleport = { error: e.message }; }
    // director states
    try {
      g.S.danger = 0; g.watchNoise(.9); g.watchTest();
      out.director = { phase: g.watchState.phase, state: g.S.gState, watchVis: g.watchInfo.vis };
    } catch (e) { out.director = { error: e.message }; }
    // save / restore
    try {
      g.S.pos.set(7, 1.65, -9); g.S.keys = 2; g.saveCheckpoint();
      const raw = localStorage.getItem('hara-ckpt');
      g.S.pos.set(0, 1.65, 0);
      g.restoreCheckpoint && g.restoreCheckpoint();
      out.save = { stored: !!raw, len: raw ? raw.length : 0, posAfter: [+g.S.pos.x.toFixed(1), +g.S.pos.z.toFixed(1)] };
    } catch (e) { out.save = { error: e.message }; }
    // audio graph
    try { out.audio = { ctx: !!(g.audio && g.audio.AC), state: g.audio && g.audio.AC && g.audio.AC.state, drone: !!(g.audio && g.audio.droneG), wind: !!(g.audio && g.audio.windG) }; } catch (e) { out.audio = { error: e.message }; }
    // PBR maps actually bound?
    const mats = [];
    g.scene.traverse(o => { if (o.isMesh && o.material && o.material.map && o.material.normalMap && mats.length < 4) mats.push({ n: o.material.name || o.geometry.type, nm: !!o.material.normalMap, rm: !!o.material.roughnessMap, ao: !!o.material.aoMap }); });
    out.pbr = mats;
    out.creature = { kids: g.ghost.children.length, mat: (g.ghost.children.find(c => c.isMesh) || {}).material && g.ghost.children.find(c => c.isMesh).material.type };
    return out;
  });

  flush();
  console.log(JSON.stringify(report.behaviour, null, 1).slice(0, 1800));
  // ---- frames ----
  const shots = spec.shots || [];
  for (const s of shots) {
    await page.evaluate(s => { const g = window.__game; try { localStorage.removeItem('hara-ckpt'); } catch (e) { } g.startLevel(s.level || 0); }, s);
    await sleep(1200);
    await page.evaluate(s => {
      const g = window.__game;
      g.S.hp = 100; g.S.san = 100; g.S.danger = s.danger || 0;
      g.S.pos.set(s.pos[0], 1.65, s.pos[1]);
      g.S.yaw = s.yaw == null ? 0 : s.yaw; g.S.pitch = s.pitch || 0;
      if (s.hour != null) { g.DN.hour = s.hour; g.dnApply(); }
      if (window.__pin) clearInterval(window.__pin);
      if (s.ghost) {
        g.ghost.position.set(s.ghost[0], 0, s.ghost[1]);
        g.S.gState = 'patrol'; g.S.roamT = 999;
        g.ghost.rotation.y = Math.atan2(g.S.pos.x - s.ghost[0], g.S.pos.z - s.ghost[1]);
        window.__pin = setInterval(() => {
          g.ghost.position.set(s.ghost[0], 0, s.ghost[1]);
          g.S.roamT = 999; g.S.pos.set(s.pos[0], 1.65, s.pos[1]); g.S.yaw = s.yaw == null ? 0 : s.yaw; g.S.pitch = s.pitch || 0;
          if (s.hour != null && Math.abs(g.DN.hour - s.hour) > 0.1) { g.DN.hour = s.hour; g.dnApply(); }
        }, 16);
      }
    }, s);
    await sleep(s.settle || 1800);
    const out = path.join(SHOTS, s.out + '.png');
    await page.screenshot({ path: out });
    report[s.out] = await page.evaluate(() => { const g = window.__game; return { calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles, pos: [+g.S.pos.x.toFixed(1), +g.S.pos.z.toFixed(1)], hour: +g.DN.hour.toFixed(1), ghost: [+g.ghost.position.x.toFixed(1), +g.ghost.position.z.toFixed(1)], gkids: g.ghost.children.length }; });
    console.log('shot', out, JSON.stringify(report[s.out])); flush();
  }
  console.log(JSON.stringify(report, null, 1).slice(0, 2600));
  await browser.close(); srv.close();
})().catch(e => { console.error('FRAMES FAILED:', e.message); process.exit(1); });
