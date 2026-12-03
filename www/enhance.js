// =====================================================================
//  enhance.js  —  طبقة التطوير السينمائي للعبة "ليلة الحارة"
//  تعمل فوق game.js الأصلي بدون المساس بأي نظام لعب (حركة/ألغاز/مطاردة/أونلاين).
//  أوقفها بالكامل:  ?fx=off   |  شغّلها تاني:  ?fx=on
// =====================================================================
import * as THREE from './three.module.min.js';

(function () {
'use strict';

const params = new URLSearchParams(location.search);
const LS = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } },
  del(k) { try { localStorage.removeItem(k); } catch (e) { } }
};
if (params.get('fx') === 'on') LS.del('hara-fx-off');
if (params.get('fx') === 'off' || LS.get('hara-fx-off') === '1') { console.info('[FX] disabled'); return; }

const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const log = (...a) => console.info('[FX]', ...a);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rand = (a, b) => a + Math.random() * (b - a);
const expk = (k, dt) => 1 - Math.exp(-k * dt);

// ---------------------------------------------------------------------
//  إعدادات الجودة  LOW / MEDIUM / HIGH / ULTRA / CINEMATIC  (تتغير لحظياً)
// ---------------------------------------------------------------------
const TIERS = {
  low:       { post: false, bloom: false, msaa: 0, moon: 0,    dust: 0,    mist: 0, beam: false, mb: false, clouds: false, env: false, scale: 1,   hair: false, grade: 1,   ca: 1,   grain: 1 },
  medium:    { post: true,  bloom: false, msaa: 0, moon: 0,    dust: 160,  mist: 1, beam: false, mb: false, clouds: false, env: true,  scale: .9,  hair: true,  grade: 1,   ca: 1,   grain: 1 },
  high:      { post: true,  bloom: true,  msaa: 2, moon: 1024, dust: 500,  mist: 2, beam: true,  mb: true,  clouds: true,  env: true,  scale: 1,   hair: true,  grade: 1,   ca: 1,   grain: 1 },
  ultra:     { post: true,  bloom: true,  msaa: 4, moon: 2048, dust: 900,  mist: 3, beam: true,  mb: true,  clouds: true,  env: true,  scale: 1,   hair: true,  grade: 1.1, ca: 1.2, grain: 1.1 },
  cinematic: { post: true,  bloom: true,  msaa: 4, moon: 2048, dust: 1400, mist: 3, beam: true,  mb: true,  clouds: true,  env: true,  scale: 1,   hair: true,  grade: 1.3, ca: 1.7, grain: 1.5 }
};
const TIER_LABEL = { low: 'LOW', medium: 'MEDIUM', high: 'HIGH', ultra: 'ULTRA', cinematic: 'CINEMATIC' };

// ---------------------------------------------------------------------
//  حالة عامة
// ---------------------------------------------------------------------
const FX = { tier: 'high', T: TIERS.high, inited: false, failed: false, G: null, r: null, scene: null, cam: null };
let renderScale = 1, tierScaleCap = 1;
let envTex = null, maxAniso = 4;
const extras = [];            // كل ما أضفناه للمشهد (علشان نقدر نخفيه عند أي فشل)
const WIND = { t: { value: 0 }, w: { value: new THREE.Vector2(.6, .2) } };

// ---------------------------------------------------------------------
//  توليد خرائط PBR (Normal + Roughness) من خامات الـ canvas الموجودة في اللعبة
// ---------------------------------------------------------------------
function lumaField(img) {
  const n = img.width * img.height, d = img.data, L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = (d[i * 4] * .299 + d[i * 4 + 1] * .587 + d[i * 4 + 2] * .114) / 255;
  return L;
}
function blurField(L, w, h, rad) {
  if (rad <= 0) return L;
  const T = new Float32Array(L.length), O = new Float32Array(L.length), n = rad * 2 + 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -rad; k <= rad; k++) s += L[y * w + ((x + k + w) % w)]; T[y * w + x] = s / n; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let k = -rad; k <= rad; k++) s += T[((y + k + h) % h) * w + x]; O[y * w + x] = s / n; }
  return O;
}
function makeMaps(src, o) {
  const w = src.width, h = src.height;
  const img = src.getContext('2d').getImageData(0, 0, w, h);
  const L0 = lumaField(img), H1 = blurField(L0, w, h, o.blur || 1), Lb = o.roughBlur ? blurField(L0, w, h, o.roughBlur) : L0;
  const nc = document.createElement('canvas'); nc.width = w; nc.height = h;
  const rc = document.createElement('canvas'); rc.width = w; rc.height = h;
  const nx_ = nc.getContext('2d'), rx_ = rc.getContext('2d');
  const nd = nx_.createImageData(w, h), rd = rx_.createImageData(w, h);
  const s = (o.str || 1.5) * 4;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const xm = (x - 1 + w) % w, xp = (x + 1) % w, ym = (y - 1 + h) % h, yp = (y + 1) % h, k = y * w + x, i = k * 4;
    let nx = -(H1[y * w + xp] - H1[y * w + xm]) * s, ny = -(H1[ym * w + x] - H1[yp * w + x]) * s, nz = 1;
    const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1); nx *= inv; ny *= inv; nz *= inv;
    nd.data[i] = (nx * .5 + .5) * 255; nd.data[i + 1] = (ny * .5 + .5) * 255; nd.data[i + 2] = (nz * .5 + .5) * 255; nd.data[i + 3] = 255;
    const rv = clamp(o.rough(L0[k], Lb[k]), .06, 1) * 255; rd.data[i] = rd.data[i + 1] = rd.data[i + 2] = rv; rd.data[i + 3] = 255;
  }
  nx_.putImageData(nd, 0, 0); rx_.putImageData(rd, 0, 0);
  return { nc, rc };
}
function dataTex(c, like) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = like ? like.wrapS : THREE.RepeatWrapping; t.wrapT = like ? like.wrapT : THREE.RepeatWrapping;
  if (like) t.repeat.copy(like.repeat);
  t.anisotropy = maxAniso; t.colorSpace = THREE.NoColorSpace;
  return t;
}
const RECIPES = {
  asphalt: { blur: 1, str: 2.4, roughBlur: 5, rough: (l, lb) => .16 + smooth(.09, .14, lb) * .74 + (l - lb) * .6 },        // بقع مبللة لامعة + أسفلت خشن
  facade:  { blur: 1, str: 1.7, roughBlur: 1, rough: (l, lb) => lb < .045 ? .12 : .88 - (l - .4) * .25 },                  // الشبابيك زجاج لامع، الحيطة خشنة
  wood:    { blur: 1, str: 2.8, rough: l => .62 + l * .3 },
  arc:     { blur: 1, str: 2.2, rough: l => l < .09 ? .45 : .9 - (l - .4) * .3 },
  board:   { blur: 1, str: .7, rough: l => .8 + l * .12 },
  generic: { blur: 1, str: 1.5, rough: l => .9 - (l - .45) * .3 }
};
function kindOf(m) {
  const mp = m.map; if (!mp || !mp.image || !mp.image.getContext) return null;
  const w = mp.image.width, h = mp.image.height;
  if (mp.repeat.x >= 50) return 'asphalt';
  if (m.emissiveMap) return 'facade';
  if (w === 128 && h === 128) return 'wood';
  if (w === 256 && h === 128) return 'arc';
  if (w === 512 && h === 256) return 'board';
  return 'generic';
}
function ironBars(c) {                      // بوابات حديد صدئة داخل أقواس المقابر
  const x = c.getContext('2d');
  for (const px of [64, 192]) {
    x.save(); x.beginPath(); x.moveTo(px - 26, 128); x.lineTo(px - 26, 56); x.arc(px, 56, 26, Math.PI, 0); x.lineTo(px + 26, 128); x.closePath(); x.clip();
    x.strokeStyle = 'rgba(78,42,24,.95)'; x.lineWidth = 2.2;
    for (let i = -24; i <= 24; i += 6) { x.beginPath(); x.moveTo(px + i, 30); x.lineTo(px + i, 128); x.stroke(); }
    x.lineWidth = 2.8; for (const yy of [62, 96]) { x.beginPath(); x.moveTo(px - 26, yy); x.lineTo(px + 26, yy); x.stroke(); }
    x.fillStyle = 'rgba(160,86,32,.5)'; for (let i = 0; i < 70; i++) x.fillRect(px - 26 + Math.random() * 52, 30 + Math.random() * 98, 1.6, 1.6);
    x.restore();
  }
}
function upgradeMaterials(scene, T) {
  const seen = new Set(), cache = new Map(), ironDone = new Set();
  scene.traverse(o => {
    if (!o.isMesh) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => {
      if (!m || seen.has(m) || !m.isMeshStandardMaterial) return; seen.add(m);
      const kind = kindOf(m);
      if (kind) {
        const key = m.map.uuid; let mp = cache.get(key);
        if (!mp) {
          if (kind === 'arc' && !ironDone.has(m.map.image)) { ironBars(m.map.image); m.map.needsUpdate = true; ironDone.add(m.map.image); }
          const r = makeMaps(m.map.image, RECIPES[kind]);
          mp = { n: dataTex(r.nc, m.map), r: dataTex(r.rc, m.map) }; cache.set(key, mp);
        }
        m.normalMap = mp.n; m.roughnessMap = mp.r; m.roughness = 1; m.normalScale.set(1, 1);
      }
      if (envTex) { m.envMap = envTex; m.envMapIntensity = kind === 'asphalt' ? 1.1 : .75; }
      m.needsUpdate = true;
    });
  });
  return seen.size;
}

// ---------------------------------------------------------------------
//  بيئة انعكاس (Image-Based Lighting) مبنية من سماء الحارة: قمر بارد + مصابيح دافئة
// ---------------------------------------------------------------------
function buildEnv(r) {
  const es = new THREE.Scene();
  const g = new THREE.SphereGeometry(50, 32, 16), pos = g.attributes.position, col = [];
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 50, up = Math.max(0, y), dn = Math.max(0, -y), hz = 1 - Math.abs(y);
    col.push(.012 + .02 * up + .07 * Math.pow(hz, 6) + .006 * dn, .02 + .03 * up + .065 * Math.pow(hz, 6) + .006 * dn, .045 + .06 * up + .09 * Math.pow(hz, 6) + .008 * dn);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  es.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const moon = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.6, 7.5) }));
  moon.position.set(-24, 33, -40); es.add(moon);
  for (let i = 0; i < 9; i++) {                         // مصابيح الحارة بعيد (دافئة)
    const a = i / 9 * 6.283 + .3, b = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.9, .8) }));
    b.position.set(Math.cos(a) * 44, 2 + (i % 3) * 3, Math.sin(a) * 44); es.add(b);
  }
  const pm = new THREE.PMREMGenerator(r);
  const rt = pm.fromScene(es, .02); pm.dispose();
  g.dispose();
  return rt.texture;
}

// ---------------------------------------------------------------------
//  العفريت الواقعي (نفس الهوية: عمامة + جلباب ممزق + شعر طويل أسود + عيون بيضا + أنياب)
// ---------------------------------------------------------------------
function cvs(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function blobAt(x, px, py, r, rgb, a) { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2); }
function speckle(x, w, h, n, a) { for (let i = 0; i < n; i++) { const v = (Math.random() * 255) | 0; x.fillStyle = `rgba(${v},${v},${v},${a})`; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6); } }
function vein(x, w, h, sx, sy, len, a) {
  x.strokeStyle = `rgba(70,28,44,${a})`; x.lineWidth = 1 + Math.random() * 1.2; let px = sx, py = sy, ang = Math.random() * 6.28;
  x.beginPath(); x.moveTo(px, py);
  for (let i = 0; i < len; i++) { ang += rand(-.7, .7); px += Math.cos(ang) * rand(6, 14); py += Math.sin(ang) * rand(6, 14); x.lineTo(px, py); if (Math.random() < .12) { x.stroke(); vein(x, w, h, px, py, (len / 2) | 0, a * .8); x.beginPath(); x.moveTo(px, py); } }
  x.stroke();
}
function pbrFor(canvas, recipe, repeat) {
  const base = new THREE.CanvasTexture(canvas); base.wrapS = base.wrapT = THREE.RepeatWrapping; base.anisotropy = maxAniso; base.colorSpace = THREE.SRGBColorSpace;
  if (repeat) base.repeat.set(repeat[0], repeat[1]);
  const m = makeMaps(canvas, recipe);
  return { map: base, normalMap: dataTex(m.nc, base), roughnessMap: dataTex(m.rc, base) };
}
// --- جلد (أسود مخضر شاحب، عروق، بقع) ---
function skinTexture(size) {
  const [c, x] = cvs(size, size); const g = x.createLinearGradient(0, 0, 0, size); g.addColorStop(0, '#9d998b'); g.addColorStop(1, '#78746a'); x.fillStyle = g; x.fillRect(0, 0, size, size);
  const tints = ['86,76,98', '104,126,98', '140,100,92', '40,40,46'];
  for (let i = 0; i < size / 2; i++) blobAt(x, Math.random() * size, Math.random() * size, rand(14, 52), tints[i % 4], rand(.05, .16));
  for (let i = 0; i < 9; i++) vein(x, size, size, Math.random() * size, Math.random() * size, 9, .32);
  speckle(x, size, size, size * 18, .1);
  return c;
}
// --- وش العفريت: ألبيدو + إيميسيف للعيون + فتحة الفم ---
const FACE_W = .56, FACE_H = .82;
function faceTextures() {
  const W = 512, H = 640; const [c, x] = cvs(W, H);
  const rg = x.createRadialGradient(256, 300, 40, 256, 320, 330); rg.addColorStop(0, '#bab5a5'); rg.addColorStop(.7, '#8a8678'); rg.addColorStop(1, '#5b584f'); x.fillStyle = rg; x.fillRect(0, 0, W, H);
  const tints = ['96,80,104', '110,132,102', '150,104,96', '30,30,36'];
  for (let i = 0; i < 190; i++) blobAt(x, rand(40, 470), rand(20, 620), rand(10, 46), tints[i % 4], rand(.05, .15));
  for (let i = 0; i < 16; i++) vein(x, W, H, rand(60, 450), rand(80, 520), 10, .34);
  x.lineCap = 'round';
  x.strokeStyle = 'rgba(30,18,18,.5)'; x.lineWidth = 3;                                   // تجاعيد الجبهة
  for (let i = 0; i < 5; i++) { const yy = 74 + i * 24; x.beginPath(); x.moveTo(110, yy + rand(-4, 4)); x.quadraticCurveTo(256, yy - 18 + rand(-6, 6), 402, yy + rand(-4, 4)); x.stroke(); }
  x.lineWidth = 2.4; for (const s of [-1, 1]) {                                           // تجاعيد جانب العين + خطوط الأنف والفم
    for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(256 + s * 150, 240 + i * 14); x.lineTo(256 + s * (205 + i * 8), 220 + i * 26); x.stroke(); }
    x.beginPath(); x.moveTo(256 + s * 52, 360); x.quadraticCurveTo(256 + s * 120, 430, 256 + s * 110, 520); x.stroke();
    x.beginPath(); x.moveTo(256 + s * 95, 300); x.quadraticCurveTo(256 + s * 150, 330, 256 + s * 160, 380); x.stroke();
  }
  for (const s of [-1, 1]) {                                                              // محاجر العين الغايرة
    blobAt(x, 256 + s * 96, 250, 96, '6,4,6', .95); blobAt(x, 256 + s * 96, 252, 62, '2,1,2', .95);
    blobAt(x, 256 + s * 120, 360, 70, '20,16,18', .35);                                   // غور الخد
  }
  x.fillStyle = 'rgba(8,4,4,.8)'; x.beginPath(); x.ellipse(256, 468, 112, 66, 0, 0, 7); x.fill();   // حوالين الفم
  x.strokeStyle = 'rgba(48,18,20,.7)'; x.lineWidth = 3; for (let i = 0; i < 22; i++) { const a = rand(0, 6.28); x.beginPath(); x.moveTo(256 + Math.cos(a) * 108, 468 + Math.sin(a) * 62); x.lineTo(256 + Math.cos(a) * rand(124, 150), 468 + Math.sin(a) * rand(76, 100)); x.stroke(); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {                                  // نزيف خفيف من الفم والعين
    const px = 256 + s * rand(40, 110), g2 = x.createLinearGradient(0, 480, 0, 600); g2.addColorStop(0, 'rgba(70,10,10,.55)'); g2.addColorStop(1, 'rgba(70,10,10,0)');
    x.fillStyle = g2; x.fillRect(px, 490, rand(2, 5), rand(50, 110));
  }
  speckle(x, W, H, 9000, .1);
  const n = makeMaps(c, { blur: 1, str: 2.6, rough: l => .55 + (1 - l) * .3 });
  // قناع الألفا (حواف ناعمة) + فتحة الفم (نجوف حقيقي خلفها)
  x.save(); x.globalCompositeOperation = 'destination-in'; x.translate(256, 320); x.scale(1, 1.25);
  const mg = x.createRadialGradient(0, 0, 150, 0, 0, 262); mg.addColorStop(0, 'rgba(0,0,0,1)'); mg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = mg; x.fillRect(-300, -400, 600, 800); x.restore();
  x.save(); x.globalCompositeOperation = 'destination-out'; x.translate(256, 470);
  const hg = x.createRadialGradient(0, 0, 40, 0, 0, 100); hg.addColorStop(0, 'rgba(0,0,0,1)'); hg.addColorStop(.85, 'rgba(0,0,0,1)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
  x.scale(1.0, .56); x.fillStyle = hg; x.fillRect(-110, -110, 220, 220); x.restore();
  // إيميسيف: عيون بيضا مضيئة
  const [e, ex] = cvs(W, H); ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
  for (const s of [-1, 1]) {
    const cx = 256 + s * 96, cy = 252;
    blobAt(ex, cx, cy, 70, '120,150,190', .55);
    ex.fillStyle = '#fff'; ex.beginPath(); ex.ellipse(cx, cy, 30, 38, s * .18, 0, 7); ex.fill();
    blobAt(ex, cx, cy, 34, '255,255,255', 1);
    ex.fillStyle = 'rgba(0,0,0,.9)'; ex.beginPath(); ex.ellipse(cx + s * 2, cy + 4, 4, 10, 0, 0, 7); ex.fill();   // بؤبؤ دبوس
    ex.fillStyle = 'rgba(255,255,255,.95)'; ex.beginPath(); ex.arc(cx - 9, cy - 13, 5, 0, 7); ex.fill();            // لمعة انعكاس
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = maxAniso;
  const em = new THREE.CanvasTexture(e); em.colorSpace = THREE.SRGBColorSpace;
  const nm = dataTex(n.nc), rm = dataTex(n.rc);
  [nm, rm].forEach(t => { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; });
  return { map, em, nm, rm };
}
// --- جلباب ممزق وقذر (ألفا للتمزيق عند الحافة) ---
function robeTexture(tint, size) {
  const W = size, H = size; const [c, x] = cvs(W, H);
  x.fillStyle = tint; x.fillRect(0, 0, W, H);
  x.globalAlpha = .1; for (let i = 0; i < H; i += 2) { x.fillStyle = i % 4 ? '#000' : '#fff'; x.fillRect(0, i, W, 1); }       // نسيج
  x.globalAlpha = .08; for (let i = 0; i < W; i += 3) { x.fillStyle = i % 6 ? '#000' : '#fff'; x.fillRect(i, 0, 1, H); } x.globalAlpha = 1;
  for (let i = 0; i < 30; i++) { const px = Math.random() * W; x.fillStyle = `rgba(20,16,10,${rand(.05, .2)})`; x.fillRect(px, 0, rand(3, 22), H); }    // ثنايا
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(10,8,6,.65)'); g.addColorStop(.35, 'rgba(10,8,6,.18)'); g.addColorStop(1, 'rgba(10,8,6,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);   // تراب أسفل
  for (let i = 0; i < 40; i++) blobAt(x, rand(0, W), rand(0, H), rand(10, 50), i % 4 ? '30,22,14' : '72,22,16', rand(.12, .32));
  for (let i = 0; i < 14; i++) { const g2 = x.createLinearGradient(0, 0, 0, H * .6); const px = rand(0, W); g2.addColorStop(0, 'rgba(70,14,10,0)'); g2.addColorStop(.3, 'rgba(70,14,10,.45)'); g2.addColorStop(1, 'rgba(70,14,10,0)'); x.fillStyle = g2; x.fillRect(px, H * .1, rand(2, 6), H * .6); }
  speckle(x, W, H, W * 14, .1);
  const n = makeMaps(c, { blur: 1, str: 2.2, rough: l => .93 - l * .1 });
  x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000';          // تمزيقات الحافة السفلية + شقوق
  for (let i = 0; i < 26; i++) { const px = (i / 26) * W + rand(-8, 8), hh = rand(.03, .22) * H; x.beginPath(); x.moveTo(px - rand(6, 20), H + 2); x.lineTo(px + rand(-6, 6), H - hh); x.lineTo(px + rand(6, 20), H + 2); x.fill(); }
  for (let i = 0; i < 7; i++) { const px = rand(0, W), py = rand(.45, .9) * H; x.beginPath(); x.moveTo(px, py); x.lineTo(px + rand(-6, 6), py + rand(20, 80)); x.lineTo(px + rand(2, 9), py + rand(10, 60)); x.fill(); }
  x.globalCompositeOperation = 'source-over';
  const map = new THREE.CanvasTexture(c); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = maxAniso; map.colorSpace = THREE.SRGBColorSpace;
  return { map, normalMap: dataTex(n.nc, map), roughnessMap: dataTex(n.rc, map) };
}
function turbanTexture() {
  const [c, x] = cvs(256, 256); x.fillStyle = '#9c8f74'; x.fillRect(0, 0, 256, 256);
  for (let i = -256; i < 512; i += 14) { x.strokeStyle = i % 28 ? 'rgba(30,24,16,.4)' : 'rgba(210,196,160,.22)'; x.lineWidth = 6; x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 190, 256); x.stroke(); }
  for (let i = 0; i < 26; i++) blobAt(x, rand(0, 256), rand(0, 256), rand(10, 38), i % 3 ? '36,26,16' : '70,22,16', rand(.15, .35));
  speckle(x, 256, 256, 3000, .12);
  return pbrFor(c, { blur: 1, str: 2.8, rough: l => .94 - l * .08 });
}
function hairTexture() {
  const [c, x] = cvs(64, 256); x.clearRect(0, 0, 64, 256);
  const g = x.createLinearGradient(0, 0, 64, 0); g.addColorStop(0, 'rgba(8,8,10,0)'); g.addColorStop(.3, 'rgba(14,14,18,1)'); g.addColorStop(.55, 'rgba(46,46,56,1)'); g.addColorStop(.75, 'rgba(12,12,14,1)'); g.addColorStop(1, 'rgba(8,8,10,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 256);
  x.globalCompositeOperation = 'destination-in'; const v = x.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(.8, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = v; x.fillRect(0, 0, 64, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// --- تضاريس الوش الحقيقية (جبهة، أنف، محاجر، خدود غايرة، فك) ---
const SK_R = .335, SK_YS = 1.3;
function relief(x, y) {
  const gs = (a, b, s) => Math.exp(-(a * a + b * b) / (s * s));
  let z = .05 * gs(x, y - .02, .05) * (y > -.12 ? 1 : .6);                       // الأنف
  z += .03 * Math.exp(-Math.pow((y - .16) / .035, 2)) * Math.max(0, 1 - Math.pow(x / .2, 2));   // حاجب بارز
  z -= .052 * (gs(x - .11, y - .095, .065) + gs(x + .11, y - .095, .065));      // محاجر
  z -= .034 * (gs(x - .16, y + .07, .075) + gs(x + .16, y + .07, .075));        // خدود غايرة
  z -= .022 * gs(x, y + .19, .1);                                                // حوالين الفم
  z += .022 * gs(x, y + .33, .07);                                               // دقن
  return z;
}
const skullZ = (x, y) => Math.sqrt(Math.max(0, SK_R * SK_R - x * x - (y / SK_YS) * (y / SK_YS)));
function skullGeometry() {
  const g = new THREE.SphereGeometry(SK_R, 64, 48); g.scale(1, SK_YS, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (z > 0) p.setZ(i, z + relief(x, y) * smooth(0, .09, z)); }
  g.computeVertexNormals(); return g;
}
function plateGeometry() {
  const g = new THREE.PlaneGeometry(FACE_W, FACE_H, 44, 56), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, skullZ(x, y) + relief(x, y) + .008); }
  g.computeVertexNormals(); return g;
}

// --- بناء الشعر كشرائط منحنية (draw-call واحد) ---
function hairGeometry(n, lenMin, lenMax, headY, covers) {
  const pos = [], uv = [], idx = [], SEG = 10;
  for (let s = 0; s < n; s++) {
    const side = Math.random() < .5 ? 1 : -1, phi = (covers ? rand(70, 100) : rand(100, 180)) * Math.PI / 180 * side * (Math.random() < .5 ? 1 : 1);
    const y0 = headY + rand(-.08, .2), len = rand(lenMin, lenMax), w = rand(.022, .05);
    const rr0 = .30 + Math.random() * .03, drift = rand(.04, .16), wob = rand(.5, 2.2), ph = rand(0, 6.28);
    let prev = null;
    for (let k = 0; k <= SEG; k++) {
      const t = k / SEG, y = y0 - t * len;
      const rad = Math.max(rr0 + .09 * Math.sin(t * 2.6) + .1 * t, .22 + .1 * Math.min(1, t * 4)) + drift * t;
      const a = phi + Math.sin(t * wob * 3 + ph) * .08 * t + (side * .15 * t);
      const cx = Math.sin(a) * rad, cz = Math.cos(a) * rad * (Math.abs(a) < 1.9 ? 1.05 : .95);
      const dirx = Math.sin(a), dirz = Math.cos(a);
      const tx = prev ? cx - prev[0] : 0, ty = prev ? y - prev[1] : -1, tz = prev ? cz - prev[2] : 0;
      let wx = -dirz, wz = dirx; const wl = Math.hypot(wx, wz) || 1; wx = wx / wl * w * (1 - t * .4); wz = wz / wl * w * (1 - t * .4);
      const vi = pos.length / 3; pos.push(cx - wx, y, cz - wz, cx + wx, y, cz + wz); uv.push(0, t, 1, t);
      if (k > 0) idx.push(vi - 2, vi - 1, vi, vi - 1, vi + 1, vi);
      prev = [cx, y, cz];
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function windify(m, mode, k) {
  const ks = k.toFixed(3);
  m.onBeforeCompile = sh => {
    sh.uniforms.uT = WIND.t; sh.uniforms.uWind = WIND.w;
    sh.vertexShader = 'uniform float uT;\nuniform vec2 uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n' +
      'float fw = ' + (mode === 'hem' ? '(1.0-uv.y)' : 'uv.y') + ';\n fw = fw*fw;\n' +
      'float wph = transformed.y*3.1 + transformed.x*2.3;\n' +
      'transformed.x += (sin(uT*1.7+wph)*0.045 + uWind.x*0.09*(0.7+0.3*sin(uT*0.6+wph)))*fw*' + ks + ';\n' +
      'transformed.z += (cos(uT*1.3+wph*1.4)*0.04 + uWind.y*0.09)*fw*' + ks + ';');
  };
  m.customProgramCacheKey = () => 'wind' + mode + ks;
}
function sh(m, g) { m.castShadow = true; m.receiveShadow = true; return m; }

// ---------------------------------------------------------------------
//  تجميع الشخصية. opts: {monster, dress(THREE.Color hex), size}
// ---------------------------------------------------------------------
function buildFigure(opts) {
  const monster = !!opts.monster, T = FX.T;
  const rig = { root: new THREE.Group(), s: { tw: 1, ty: 0, tx: 0, tz: 0, snapT: 0, reach: 0, phase: Math.random() * 6, jaw: 0 }, ph: Math.random() * 6, fingers: [], detail: [], windMats: [] };
  const root = rig.root, body = new THREE.Group(); root.add(body); rig.body = body;
  const skinC = skinTexture(256), skin = new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff }, pbrFor(skinC, { blur: 1, str: 1.8, rough: l => .62 + (1 - l) * .25 })));
  const robeSize = monster ? 512 : 256, rt = robeTexture(opts.dress || '#9c8f78', robeSize);
  const robeM = new THREE.MeshStandardMaterial(Object.assign({ side: THREE.DoubleSide, alphaTest: .45, color: 0xffffff }, rt)); windify(robeM, 'hem', monster ? 1.0 : .8); rig.windMats.push(robeM);

  // ---- الجلباب (Lathe + ثنايا + انحناء كتاف) ----
  const prof = [[.84, 0], [.74, .35], [.62, .85], [.5, 1.35], [.42, 1.85], [.36, 2.25], [.33, 2.52], [.29, 2.66], [.15, 2.76]].map(a => new THREE.Vector2(a[0], a[1]));
  const sp = new THREE.SplineCurve(prof).getPoints(30);
  const rg = new THREE.LatheGeometry(sp, 48), rp = rg.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), th = Math.atan2(x, z), f = 1 + .05 * Math.sin(7 * th + y * 3) + .035 * Math.sin(13 * th - y * 5) + .03 * Math.sin(3 * th + y * 1.3);
    rp.setXYZ(i, x * f, y, z * f + .1 * Math.pow(y / 2.7, 2.2));
  }
  rg.computeVertexNormals();
  const robe = sh(new THREE.Mesh(rg, robeM)); body.add(robe); rig.robe = robe;

  // ---- رقبة + راس ----
  const neck = sh(new THREE.Mesh(new THREE.CylinderGeometry(.075, .1, .42, 12), skin)); neck.position.set(0, 2.82, .1); body.add(neck);
  const head = new THREE.Group(); head.position.set(0, 2.82, .12); body.add(head); rig.head = head;
  const hc = new THREE.Group(); hc.position.y = .27; head.add(hc);                    // مركز الراس
  const skull = sh(new THREE.Mesh(skullGeometry(), skin)); hc.add(skull);
  const ft = faceTextures();
  const faceM = new THREE.MeshStandardMaterial({ map: ft.map, normalMap: ft.nm, roughnessMap: ft.rm, roughness: 1, emissiveMap: ft.em, emissive: 0xffffff, emissiveIntensity: 1.6, transparent: true, alphaTest: .03, depthWrite: true });
  const plate = new THREE.Mesh(plateGeometry(), faceM); plate.receiveShadow = true; hc.add(plate); rig.faceM = faceM;
  // ---- نجوف الفم + أسنان + فك سفلي متحرك ----
  const mz = skullZ(0, -.19) + relief(0, -.19);
  const cav = new THREE.Mesh(new THREE.SphereGeometry(.11, 18, 12), new THREE.MeshBasicMaterial({ color: 0x120303 })); cav.scale.set(1.05, .78, .62); cav.position.set(0, -.19, mz - .06); hc.add(cav);
  const toothM = new THREE.MeshStandardMaterial({ color: 0xcfc4a0, roughness: .42, metalness: 0 });
  const upT = new THREE.Group(), jaw = new THREE.Group(), loT = new THREE.Group(); jaw.position.set(0, -.17, mz - .045); hc.add(jaw); rig.jaw = jaw;
  upT.position.set(0, -.145, mz - .018); hc.add(upT);
  const mkTooth = (h, rTop, rBot) => { const g = new THREE.CylinderGeometry(rTop, rBot, h, 5); g.translate(0, -h / 2, 0); return g; };
  for (let i = 0; i < 11; i++) {
    const u = (i - 5) / 5, fang = (i === 1 || i === 9);
    const t = new THREE.Mesh(mkTooth(fang ? .062 : rand(.026, .042), .012, .003), toothM); t.position.set(u * .092, -Math.abs(u) * .012, Math.abs(u) * -.03); t.rotation.z = u * .05; upT.add(t);
    const l = new THREE.Mesh(mkTooth(rand(.02, .04), .012, .004), toothM); l.rotation.x = Math.PI; l.position.set(u * .082, -.05 - Math.abs(u) * .008, Math.abs(u) * -.028); l.rotation.z = -u * .05; loT.add(l);
  }
  loT.position.set(0, 0, 0); jaw.add(loT); rig.detail.push(upT, jaw);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(.05, 10, 8), new THREE.MeshStandardMaterial({ color: 0x3c1010, roughness: .5 })); tongue.scale.set(1.4, .4, 1.2); tongue.position.set(0, -.07, -.035); jaw.add(tongue);
  // ---- عيون: إضاءة باردة ----
  rig.eyeLight = null; if (monster) { const eyeLight = new THREE.PointLight(0xcfe2ff, 2.2, 8, 2); eyeLight.position.set(0, 0, .5); hc.add(eyeLight); rig.eyeLight = eyeLight; }
  // ---- عمامة (للعفريت فقط) ----
  if (monster) {
    const tt = turbanTexture(), tm = new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff, side: THREE.DoubleSide }, tt));
    const tg = new THREE.SphereGeometry(.375, 48, 24, 0, Math.PI * 2, 0, 1.05); tg.scale(1, 1.14, 1.04);
    const tp = tg.attributes.position;
    for (let i = 0; i < tp.count; i++) { const x = tp.getX(i), y = tp.getY(i), z = tp.getZ(i), th = Math.atan2(x, z), f = 1 + .03 * Math.sin(th * 5 + y * 18) + .02 * Math.sin(th * 9 - y * 25); tp.setXYZ(i, x * f, y, z * f); }
    tg.computeVertexNormals(); const turban = sh(new THREE.Mesh(tg, tm)); turban.position.set(0, .05, -.01); hc.add(turban);
    for (let i = 0; i < 3; i++) { const tr = new THREE.TorusGeometry(.345 - i * .015, .042, 10, 48); tr.scale(1, 1, 1.04); const m = sh(new THREE.Mesh(tr, tm)); m.rotation.x = Math.PI / 2 + (i - 1) * .22; m.rotation.z = (i - 1) * .12; m.position.set(0, .16 + i * .055 - .02 * i * i, 0); hc.add(m); }
    const tailG = new THREE.PlaneGeometry(.17, .9, 3, 10); tailG.translate(0, -.45, 0); const tl = new THREE.Mesh(tailG, tm.clone()); windify(tl.material, 'root', 1.4); tl.material.alphaTest = 0; tl.position.set(.2, .15, -.2); tl.rotation.set(.1, -.5, -.12); hc.add(tl);
  }
  // ---- شعر طويل أسود ----
  const hairT = hairTexture();
  const hairM = new THREE.MeshStandardMaterial({ map: hairT, alphaTest: .32, side: THREE.DoubleSide, roughness: .38, metalness: 0, color: 0xffffff }); windify(hairM, 'root', monster ? 1.2 : 1.0);
  const hairBack = new THREE.Mesh(new THREE.CylinderGeometry(.22, .36, monster ? 2.05 : 1.6, 18, 8, true), new THREE.MeshStandardMaterial({ map: hairT, alphaTest: .32, side: THREE.DoubleSide, roughness: .5, color: 0x6a6a74 })); windify(hairBack.material, 'hem', 1.0);
  hairBack.position.set(0, -.62, -.1); hairBack.castShadow = true; hc.add(hairBack);
  const nStr = monster ? 120 : 80;
  const hg = hairGeometry(Math.round(nStr * .65), monster ? 1.1 : .8, monster ? 2.6 : 1.8, 0, false); const hair = new THREE.Mesh(hg, hairM); hair.castShadow = true; hc.add(hair); rig.detail.push(hair);
  const hg2 = hairGeometry(Math.round(nStr * .25), .5, 1.4, 0, true); const hair2 = new THREE.Mesh(hg2, hairM); hc.add(hair2); rig.detail.push(hair2);
  hair.position.z = hair2.position.z = -.02; rig.windMats.push(hairM, hairBack.material);

  // ---- اليدين + الأصابع + المخالب ----
  const clawM = new THREE.MeshStandardMaterial({ color: 0xb9ab88, roughness: .38 });
  function makeArm(s, reaching) {
    const sho = new THREE.Group(); sho.position.set(s * .43, 2.62, .06); body.add(sho);
    const up = new THREE.Group(); sho.add(up);
    const bare = sh(new THREE.Mesh(new THREE.CapsuleGeometry(.05, .66, 4, 10), skin)); bare.position.y = -.38; up.add(bare);
    const sl = new THREE.CylinderGeometry(.135, .108, .78, 14, 1, true); sl.translate(0, -.39, 0); const sleeve = sh(new THREE.Mesh(sl, robeM)); up.add(sleeve);
    const fore = new THREE.Group(); fore.position.y = -.8; up.add(fore);
    const fb = sh(new THREE.Mesh(new THREE.CapsuleGeometry(.04, .66, 4, 10), skin)); fb.position.y = -.4; fore.add(fb);
    const fs = new THREE.CylinderGeometry(.105, .082, .38, 12, 1, true); fs.translate(0, -.19, 0); const fsl = sh(new THREE.Mesh(fs, robeM)); fore.add(fsl);
    const hand = new THREE.Group(); hand.position.y = -.84; fore.add(hand);
    const palm = sh(new THREE.Mesh(new THREE.CapsuleGeometry(.048, .08, 4, 8), skin)); palm.scale.set(1.5, 1, .5); palm.position.y = -.07; hand.add(palm);
    const fingerGroup = new THREE.Group(); hand.add(fingerGroup); rig.detail.push(fingerGroup);
    const fl = [];
    for (let f = 0; f < 5; f++) {
      const thumb = f === 0, lens = thumb ? [.1, .09, .07] : [.15 + (f === 2 ? .03 : 0), .12, .1], rs = thumb ? [.015, .013, .011] : [.014, .012, .01];
      const j0 = new THREE.Group(); j0.position.set((thumb ? s * -1 : 1) * (thumb ? .075 : (-.06 + (f - 1) * .04) * s * -1 * -1), thumb ? -.05 : -.13, 0); if (thumb) j0.rotation.z = s * .7; else j0.rotation.z = (f - 2.5) * .07 * s * -1;
      let parent = j0; const joints = [];
      for (let j = 0; j < 3; j++) {
        const gj = new THREE.CylinderGeometry(rs[j], rs[j] * .85, lens[j], 7); gj.translate(0, -lens[j] / 2, 0);
        const seg = sh(new THREE.Mesh(gj, skin)); const jg = new THREE.Group(); jg.add(seg); if (j > 0) jg.position.y = -lens[j - 1]; parent.add(jg); joints.push(jg); parent = jg;
        if (j === 2) { const cg = new THREE.ConeGeometry(.0105, .105, 6); cg.translate(0, .0525, 0); cg.rotateZ(Math.PI); const claw = sh(new THREE.Mesh(cg, clawM)); claw.position.y = -lens[2]; claw.rotation.x = -.1; jg.add(claw); }
      }
      fingerGroup.add(j0); fl.push(joints);
    }
    rig.fingers.push(fl);
    return { sho, up, fore, hand, s };
  }
  rig.armR = makeArm(-1, true); rig.armL = makeArm(1, false);
  rig.armR.up.rotation.set(-.55, 0, .1); rig.armL.up.rotation.set(-.22, 0, -.08);   // وضع افتراضي: اليمين ممدودة (زي الصورة المرجعية)
  rig.armR.fore.rotation.x = -.3; rig.armL.fore.rotation.x = -.45;
  // ---- ضبط الحجم ----
  const sc = opts.size || 1; root.scale.setScalar(sc);

  return rig;
}

// ---------------------------------------------------------------------
//  حركة الشخصية: تنفس، حركة راس غير طبيعية، فك، أصابع مستقلة، ميل أثناء المطاردة
// ---------------------------------------------------------------------
function animFigure(rig, dt, t, c) {
  const s = rig.s, danger = c.danger, speed = c.speed;
  const br = Math.sin(t * 1.15 + rig.ph) * .5 + .5;
  rig.robe.scale.set(1 + br * .014, 1 + br * .004, 1 + br * .02);
  rig.armR.sho.position.y = 2.62 + br * .012; rig.armL.sho.position.y = 2.62 + br * .012;
  // راس: تشنجات مفاجئة + انجراف بطيء
  s.tw -= dt;
  if (s.tw <= 0) { s.tw = rand(.5, 3.4) * (1.35 - danger * .75); const big = Math.random() < .36; s.ty = big ? rand(-.75, .75) : rand(-.22, .22); s.tx = big ? rand(-.2, .4) : rand(-.1, .18); s.tz = big ? rand(-.55, .55) : rand(-.14, .14); s.snapT = big ? .14 : 0; }
  const k = s.snapT > 0 ? (s.snapT -= dt, 26) : 1.5, a = expk(k, dt);
  rig.head.rotation.y += (s.ty - rig.head.rotation.y) * a; rig.head.rotation.x += (s.tx - rig.head.rotation.x) * a; rig.head.rotation.z += (s.tz - rig.head.rotation.z) * a;
  // فك
  const tgtJ = danger > .5 ? .85 + Math.sin(t * 31) * .08 : .08 + Math.pow(Math.sin(t * .7 + rig.ph) * .5 + .5, 4) * .5;
  s.jaw += (tgtJ - s.jaw) * expk(danger > .5 ? 14 : 3, dt);
  rig.jaw.rotation.x = s.jaw * .42; rig.jaw.position.y = -.17 - s.jaw * .045;
  // عيون
  rig.faceM.emissiveIntensity = 1.5 + Math.sin(t * 23 + rig.ph) * .12 + (Math.random() < .03 ? -.7 : 0) + danger * .6;
  if (rig.eyeLight) rig.eyeLight.intensity = 1.8 + danger * 3.5;
  // أصابع مستقلة
  s.reach += ((c.chase ? 1 : 0) - s.reach) * expk(2.2, dt);
  const curlBase = [.25, .5, .35];
  for (let hI = 0; hI < 2; hI++) for (let f = 0; f < 5; f++) for (let j = 0; j < 3; j++) {
    const open = hI === 0 ? 1 - s.reach * .55 : .85;
    rig.fingers[hI][f][j].rotation.x = curlBase[j] * (.55 + .6 * open) + Math.sin(t * (1.1 + f * .37) + f * 1.7 + j + hI) * .2 + Math.sin(t * 8 + f * 3) * .035 * danger;
  }
  // دراعين
  const R = rig.armR, Lr = rig.armL;
  R.up.rotation.x = lerp(-.5, -1.25, s.reach) + Math.sin(t * .8) * .035; R.fore.rotation.x = lerp(-.3, -.42, s.reach) + Math.sin(t * 1.3 + 1) * .03;
  Lr.up.rotation.x = -.22 + Math.sin(t * .7 + 1.2) * .045 - speed * .02; Lr.fore.rotation.x = -.45 + Math.sin(t * .9) * .05;
  // ميل ومشية طايرة
  s.phase += speed * dt * 1.7;
  rig.body.rotation.x += (clamp(speed * .042, 0, .22) - rig.body.rotation.x) * expk(3, dt);
  rig.body.rotation.z = Math.sin(s.phase) * .025 * clamp(speed, 0, 3) + Math.sin(t * .5 + rig.ph) * .012;
  rig.body.position.y = Math.abs(Math.sin(s.phase)) * .035 * clamp(speed / 2.6, 0, 1);
  return s.phase;
}
function figureLOD(rig, near) { if (rig._near === near) return; rig._near = near; rig.detail.forEach(o => o.visible = near); }

// ---------------------------------------------------------------------
//  الغلاف الجوي: سماء + غبار + ضباب أرضي + شعاع كشاف حجمي
// ---------------------------------------------------------------------
const ATM = {};
function noiseTexture() {            // ضوضاء قابلة للتكرار (periodic value noise)
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), d = x.createImageData(N, N);
  const oct = []; for (const g of [8, 16, 32]) { const lat = new Float32Array(g * g); for (let i = 0; i < lat.length; i++) lat[i] = Math.random(); oct.push([g, lat]); }
  const sm = t => t * t * (3 - 2 * t);
  for (let y = 0; y < N; y++) for (let xx = 0; xx < N; xx++) {
    let v = 0, amp = .55, tot = 0;
    for (const [g, lat] of oct) {
      const fx = xx / N * g, fy = y / N * g, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0), x1 = (x0 + 1) % g, y1 = (y0 + 1) % g;
      const a = lat[y0 % g * g + x0 % g], b = lat[y0 % g * g + x1], cc = lat[y1 * g + x0 % g], dd = lat[y1 * g + x1];
      v += (lerp(lerp(a, b, tx), lerp(cc, dd, tx), ty)) * amp; tot += amp; amp *= .5;
    }
    v /= tot; const i = (y * N + xx) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = v * 255; d.data[i + 3] = 255;
  }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; return t;
}
function buildAtmosphere(scene, cam, T) {
  const noiseT = noiseTexture(); ATM.noiseT = noiseT;
  const flashU = { uFlashPos: { value: new THREE.Vector3() }, uFlashDir: { value: new THREE.Vector3(0, 0, -1) }, uFlashOn: { value: 1 }, uCos: { value: Math.cos(.5) } };
  ATM.flashU = flashU;
  // --- سماء متدرجة + هالة القمر + سحب رقيقة ---
  const skyM = new THREE.ShaderMaterial({
    uniforms: { uMoon: { value: new THREE.Vector3(-120, 160, -200).normalize() }, uT: { value: 0 }, uCloud: { value: T.clouds ? 1 : 0 }, tN: { value: noiseT } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 uMoon; uniform float uT; uniform float uCloud; uniform sampler2D tN; varying vec3 vD;\n' +
      'void main(){ vec3 d = normalize(vD); float h = clamp(d.y,-0.1,1.0);\n' +
      ' vec3 zen = vec3(0.004,0.008,0.022); vec3 hor = vec3(0.030,0.040,0.070);\n' +
      ' vec3 c = mix(hor, zen, pow(clamp(h,0.0,1.0),0.55));\n' +
      ' c += vec3(0.050,0.030,0.020)*pow(1.0-clamp(abs(h),0.0,1.0),9.0);\n' +   // وهج مدينة قريب من الأفق
      ' float md = max(dot(d,uMoon),0.0); c += vec3(0.30,0.36,0.50)*pow(md,90.0)*0.8 + vec3(0.06,0.08,0.13)*pow(md,6.0);\n' +
      ' if(uCloud>0.5 && d.y>0.02){ vec2 uv = d.xz/(d.y+0.35)*0.9 + vec2(uT*0.004, uT*0.0015); float n = texture2D(tN,uv).r*0.65+texture2D(tN,uv*2.7).r*0.35;\n' +
      '  float cl = smoothstep(0.50,0.78,n)*smoothstep(0.0,0.25,d.y); c = mix(c, vec3(0.035,0.045,0.075)+vec3(0.20,0.24,0.32)*pow(md,3.0), cl*0.75); }\n' +
      ' gl_FragColor = vec4(c,1.0); }',
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(330, 32, 16), skyM); sky.renderOrder = -100; sky.frustumCulled = false; scene.add(sky); ATM.sky = sky; extras.push(sky);

  // --- غبار وحطام طاير (GPU بالكامل، بيتأثر بالرياح وبشعاع الكشاف) ---
  const dustCount = 1400, geo = new THREE.BufferGeometry(), ap = new Float32Array(dustCount * 3), sd = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) { ap[i * 3] = Math.random(); ap[i * 3 + 1] = Math.random(); ap[i * 3 + 2] = Math.random(); sd[i] = Math.random(); }
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(dustCount * 3), 3)); geo.setAttribute('aPos', new THREE.BufferAttribute(ap, 3)); geo.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1));
  const dustM = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(26, 10, 26) }, uWind: WIND.w, uPx: { value: 600 } }, flashU),
    vertexShader: 'uniform float uT; uniform vec3 uCam; uniform vec3 uBox; uniform vec2 uWind; uniform float uPx; uniform vec3 uFlashPos; uniform vec3 uFlashDir; uniform float uCos; uniform float uFlashOn;\n' +
      'attribute vec3 aPos; attribute float aSeed; varying float vA;\n' +
      'void main(){ vec3 p = aPos*uBox + vec3(uWind.x*uT*0.35 + sin(uT*0.3+aSeed*20.0)*0.4, -uT*0.05*(0.3+aSeed) + sin(uT*0.5+aSeed*9.0)*0.2, uWind.y*uT*0.35 + cos(uT*0.27+aSeed*17.0)*0.4);\n' +
      ' vec3 rel = mod(p - uCam + uBox*0.5, uBox) - uBox*0.5; rel.y = mod(p.y - uCam.y*0.0 + 5.0, 10.0) - 0.2; vec3 world = vec3(uCam.x+rel.x, rel.y, uCam.z+rel.z);\n' +
      ' vec4 mv = viewMatrix*vec4(world,1.0); gl_Position = projectionMatrix*mv;\n' +
      ' float d = length(world-uCam);\n' +
      ' gl_PointSize = clamp(uPx*(0.012+0.022*aSeed)/max(-mv.z,0.1), 1.0, 9.0);\n' +
      ' vec3 toP = world-uFlashPos; float dl = length(toP)+0.001; float cn = dot(toP/dl,uFlashDir);\n' +
      ' float cone = smoothstep(uCos, uCos+0.14, cn)*exp(-dl*0.05)*uFlashOn;\n' +
      ' float fade = smoothstep(13.0, 6.0, d)*smoothstep(0.0, 1.0, d);\n' +
      ' vA = (0.05 + cone*1.1)*fade*(0.55+0.45*sin(uT*2.0+aSeed*50.0)); }',
    fragmentShader: 'varying float vA; void main(){ float r = length(gl_PointCoord-0.5)*2.0; float a = smoothstep(1.0,0.15,r)*vA; gl_FragColor = vec4(vec3(1.0,0.94,0.82)*a, a); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  });
  const dust = new THREE.Points(geo, dustM); dust.frustumCulled = false; dust.renderOrder = 5; scene.add(dust); ATM.dust = dust; ATM.dustGeo = geo; extras.push(dust);

  // --- ضباب أرضي منخفض بطبقات (مش كثيف: بيحافظ على تفاصيل البيئة) ---
  ATM.mist = [];
  [[.25, .045, .12, 1.0], [.85, .06, .085, 1.7], [1.5, .035, .06, 2.4]].forEach((cfg, i) => {
    const m = new THREE.ShaderMaterial({
      uniforms: Object.assign({ tN: { value: noiseT }, uT: { value: 0 }, uWind: WIND.w, uCam: { value: new THREE.Vector3() }, uSc: { value: cfg[1] }, uDens: { value: cfg[2] }, uSpd: { value: cfg[3] }, uCol: { value: new THREE.Vector3(.20, .24, .32) } }, flashU),
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: 'uniform sampler2D tN; uniform float uT; uniform vec2 uWind; uniform vec3 uCam; uniform float uSc; uniform float uDens; uniform float uSpd; uniform vec3 uCol; uniform vec3 uFlashPos; uniform vec3 uFlashDir; uniform float uCos; uniform float uFlashOn; varying vec3 vW;\n' +
        'void main(){ vec2 uv = vW.xz*uSc + uWind*uT*0.012*uSpd; float n = texture2D(tN,uv).r*0.6 + texture2D(tN,uv*2.3+0.37-uWind*uT*0.008*uSpd).r*0.4;\n' +
        ' float d = length(vW.xz-uCam.xz); float edge = smoothstep(58.0,16.0,d)*smoothstep(0.4,2.2,d);\n' +
        ' vec3 toP = vW-uFlashPos; float dl = length(toP)+0.001; float cn = dot(toP/dl,uFlashDir); float cone = smoothstep(uCos,uCos+0.2,cn)*exp(-dl*0.07)*uFlashOn;\n' +
        ' float a = smoothstep(0.38,0.86,n)*edge*uDens; vec3 col = uCol*0.5 + vec3(1.0,0.86,0.66)*cone*2.2; gl_FragColor = vec4(col*a, a); }',
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(130, 130), m); pl.rotation.x = -Math.PI / 2; pl.position.y = cfg[0]; pl.frustumCulled = false; pl.renderOrder = 4 + i;
    scene.add(pl); ATM.mist.push(pl); extras.push(pl);
  });

  // --- شعاع الكشاف الحجمي ---
  const L = 17, bg = new THREE.ConeGeometry(Math.tan(.5) * L, L, 28, 1, true); bg.translate(0, -L / 2, 0); bg.rotateX(Math.PI / 2);
  const beamM = new THREE.ShaderMaterial({
    uniforms: { uI: { value: 1 }, uT: { value: 0 }, uL: { value: L } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; varying float vZ; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vV = -mv.xyz; vN = normalMatrix*normal; vZ = -position.z; gl_Position = projectionMatrix*mv; }',
    fragmentShader: 'uniform float uI; uniform float uT; uniform float uL; varying vec3 vN; varying vec3 vV; varying float vZ;\n' +
      'void main(){ float e = pow(abs(dot(normalize(vN),normalize(vV))),1.6); float t = clamp(vZ/uL,0.0,1.0); float a = e*pow(1.0-t,1.4)*smoothstep(0.0,0.05,t)*0.055*uI*(0.92+0.08*sin(uT*37.0)); gl_FragColor = vec4(vec3(1.0,0.93,0.8)*a, a); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  });
  const beam = new THREE.Mesh(bg, beamM); beam.frustumCulled = false; beam.renderOrder = 6; cam.add(beam); ATM.beam = beam; extras.push(beam);
}

// ---------------------------------------------------------------------
//  إضاءة: تجميع الأضواء الثابتة البعيدة في Pool (تقليل تكلفة الشيدر) + ألوان دافئة للمصابيح
// ---------------------------------------------------------------------
const LM = { src: [], slots: [], pool: [], poolLamps: [] };
function visibleChain(o) { for (let p = o; p; p = p.parent) if (p.visible === false && p !== o) return false; return true; }
function setupLights(scene, cam, G) {
  scene.traverse(o => {
    if (o.isPointLight) {
      const hx = o.color.getHex();
      if (hx === 0xdbe6ff && o.distance === 26) { o.color.setHex(0xffd49a); LM.poolLamps.push(o); return; }   // مصابيح الشارع -> أصفر دافئ
      if (o.distance >= 14 && o.parent && o.userData.__fxSkip !== true) { LM.src.push({ light: o, id: LM.src.length }); }
    }
    if (o.isSprite && o.material && o.material.color && o.material.color.getHex() === 0xdfeaff) o.material.color.setHex(0xffd9a0);   // هالات المصابيح
    if (o.isMesh && o.material && o.material.isMeshBasicMaterial && o.material.color.getHex() === 0xf2f7ff) o.material.color.setHex(0xfff0cc);
    if (o.isDirectionalLight) FX.moon = o;
    if (o.isHemisphereLight) o.intensity *= 1.0;
  });
  LM.src.forEach(s => { s.light.visible = false; });
  for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffffff, 0, 30, 2); scene.add(l); LM.pool.push(l); LM.slots.push({ id: -1, cur: 0 }); extras.push(l); }
}
function addVirtualLight(pos, color, range, fn) { LM.src.push({ virt: true, pos: pos.clone(), color: new THREE.Color(color), range, fn, id: LM.src.length }); }
const _lp = new THREE.Vector3();
function updateLights(dt, cam) {
  const cands = [];
  for (const s of LM.src) {
    let pos, range, inten, col;
    if (s.virt) { pos = s.pos; range = s.range; inten = s.fn(); col = s.color; }
    else { if (!visibleChain(s.light.parent)) continue; s.light.getWorldPosition(_lp); pos = _lp; range = s.light.distance; inten = s.light.intensity; col = s.light.color; }
    if (inten <= 0.01) continue;
    const d = cam.position.distanceTo(pos), score = d / range;
    if (score > 1.25) continue;
    cands.push({ s, score, pos: pos.clone(), range, inten, col });
  }
  const keep = new Set(); const slotCand = new Array(LM.slots.length).fill(null);
  LM.slots.forEach((sl, i) => { const c = cands.find(c => c.s.id === sl.id); if (c) { slotCand[i] = c; keep.add(c.s.id); } });
  cands.sort((a, b) => a.score - b.score);
  for (let i = 0; i < LM.slots.length; i++) if (!slotCand[i]) { const c = cands.find(c => !keep.has(c.s.id)); if (c) { slotCand[i] = c; keep.add(c.s.id); LM.slots[i].id = c.s.id; LM.slots[i].cur = 0; } else LM.slots[i].id = -1; }
  LM.slots.forEach((sl, i) => {
    const l = LM.pool[i], c = slotCand[i];
    sl.cur += ((c ? 1 : 0) - sl.cur) * expk(6, dt);
    if (c) { l.position.copy(c.pos); l.color.copy(c.col); l.distance = c.range; l.intensity = c.inten * sl.cur * (c.s.virt ? 1 : 1); }
    else l.intensity = sl.cur > .01 ? l.intensity * sl.cur : 0;
  });
}

// ---------------------------------------------------------------------
//  تفاصيل البيئة المصرية: شواهد بنقوش عربية، تلفزيون CRT، فلورسنت، ستائر، سوايا/غسيل
// ---------------------------------------------------------------------
const ENV = { sway: [], tv: null, tubes: [] };
const TOMB_TEXT = [['كل نفس ذائقة الموت', 'المرحوم الحاج عبد الله', '١٣٨٧ هـ'], ['بسم الله الرحمن الرحيم', 'المرحومة فاطمة أحمد', '١٤٠٢ هـ'], ['إنا لله وإنا إليه راجعون', 'المرحوم محمود السيد', '١٣٩٣ هـ'], ['رحمة الله عليه', 'عائلة أبو العلا', '١٣٦٥ هـ']];
function stelaFace(lines, w, h) {
  const W = 256, H = Math.round(256 * h / w); const [c, x] = cvs(W, H);
  x.fillStyle = '#7d7a70'; x.fillRect(0, 0, W, H); for (let i = 0; i < 26; i++) blobAt(x, rand(0, W), rand(0, H), rand(10, 40), i % 2 ? '40,36,28' : '150,146,130', rand(.1, .25));
  for (let i = 0; i < 9; i++) { x.strokeStyle = 'rgba(30,26,20,.55)'; x.lineWidth = 1.3; x.beginPath(); let px = rand(0, W), py = rand(0, H * .4); x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += rand(-14, 14); py += rand(6, 22); x.lineTo(px, py); } x.stroke(); }
  speckle(x, W, H, 2500, .16);
  x.textAlign = 'center'; x.direction = 'rtl'; x.fillStyle = 'rgba(18,16,12,.82)';
  lines.forEach((t, i) => { x.font = (i === 1 ? 'bold 25px' : '21px') + ' Tahoma, Arial'; x.fillText(t, W / 2, H * .3 + i * H * .22); });
  const m = makeMaps(c, { blur: 1, str: 3.0, rough: l => .92 - l * .15 });
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = maxAniso;
  const nm = new THREE.CanvasTexture(m.nc); nm.colorSpace = THREE.NoColorSpace; const rm = new THREE.CanvasTexture(m.rc); rm.colorSpace = THREE.NoColorSpace;
  return new THREE.MeshStandardMaterial({ map, normalMap: nm, roughnessMap: rm, roughness: 1, envMap: envTex, envMapIntensity: .6 });
}
function enhanceEnvironment(scene, G) {
  // شواهد القبور: نقوش وأسماء عربية على الوش الأمامي
  let ti = 0;
  scene.traverse(o => {
    if (!o.isMesh || !o.geometry || o.geometry.type !== 'BoxGeometry') return;
    const p = o.geometry.parameters; if (!(Math.abs(p.width - .7) < 1e-6 && Math.abs(p.depth - .18) < 1e-6) || Array.isArray(o.material)) return;
    const side = o.material, face = stelaFace(TOMB_TEXT[ti++ % TOMB_TEXT.length], p.width, p.height);
    o.material = [side, side, side, side, face, face];
  });
  // غسيل بيتحرك + سعف النخل بيتهز مع الرياح
  scene.traverse(o => {
    if (!o.isMesh || !o.geometry || o.geometry.type !== 'PlaneGeometry') return; const p = o.geometry.parameters;
    if (Math.abs(p.width - .7) < 1e-6 && Math.abs(p.height - 1) < 1e-6) ENV.sway.push({ m: o, k: 1, ph: rand(0, 6.28), bx: o.rotation.x });
    else if (Math.abs(p.width - .7) < 1e-6 && Math.abs(p.height - 3.6) < 1e-6) ENV.sway.push({ m: o, k: .35, ph: rand(0, 6.28), bx: o.rotation.x });
  });
  // تلفزيون CRT في بيت الجدة (مع تشويش وإضاءة زرقا بتخطف)
  const [tc, tx] = cvs(64, 48); const tvTex = new THREE.CanvasTexture(tc); tvTex.colorSpace = THREE.SRGBColorSpace;
  const screenM = new THREE.MeshBasicMaterial({ map: tvTex, color: new THREE.Color(1.7, 1.8, 2.2) });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(.58, .46), screenM); screen.position.set(20.16, .6, -54); screen.rotation.y = Math.PI / 2; scene.add(screen);
  const bez = new THREE.Mesh(new THREE.BoxGeometry(.04, .54, .68), new THREE.MeshStandardMaterial({ color: 0x1b1b19, roughness: .5, envMap: envTex, envMapIntensity: .6 })); bez.position.set(20.17, .6, -54); scene.add(bez);
  for (const s of [-1, 1]) { const ant = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .7, 4), new THREE.MeshStandardMaterial({ color: 0x9a9a98, metalness: .9, roughness: .3 })); ant.position.set(19.8, 1.22, -54 + s * .18); ant.rotation.x = s * .5; scene.add(ant); }
  ENV.tv = { tx, tvTex, screenM, t: 0 }; extras.push(screen, bez);
  addVirtualLight(new THREE.Vector3(20.6, .8, -54), 0x7aa8ff, 9, () => 5.5 * (G.S && G.S.run ? (Math.random() < .08 ? .35 : 1) : 0));
  // ستائر متربة على شبابيك بيت الجدة
  const [cc, cx] = cvs(64, 128); cx.fillStyle = '#6e5e48'; cx.fillRect(0, 0, 64, 128); for (let i = 0; i < 64; i += 4) { cx.fillStyle = `rgba(0,0,0,${(i % 8) ? .28 : .08})`; cx.fillRect(i, 0, 2, 128); } const cg = cx.createLinearGradient(0, 0, 0, 128); cg.addColorStop(0, 'rgba(0,0,0,0)'); cg.addColorStop(1, 'rgba(18,12,6,.55)'); cx.fillStyle = cg; cx.fillRect(0, 0, 64, 128); speckle(cx, 64, 128, 500, .14);
  const cm = pbrFor(cc, { blur: 1, str: 2.6, rough: () => .95 });
  const curtainM = new THREE.MeshStandardMaterial(Object.assign({ side: THREE.DoubleSide, color: 0xffffff }, cm));
  for (const wx of [24, 29]) for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.PlaneGeometry(.42, 1.95), curtainM); c.position.set(wx + s * .78, 1.72, -46.38); c.rotation.y = Math.PI; c.receiveShadow = true; scene.add(c); ENV.sway.push({ m: c, k: .3, ph: rand(0, 6.28), bx: 0, kz: 1 }); extras.push(c); }
  // لمبات فلورسنت المدرسة (بتومض مع الإضاءة الفعلية)
  const tubeM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.3, 2.1) });
  for (const [x, y, z] of [[-58, 3.6, -30], [-47, 3.6, -30], [-52, 3.4, -20.5]]) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, 1.2, 8), tubeM.clone()); t.rotation.z = Math.PI / 2; t.position.set(x, y + .12, z); scene.add(t);
    const hold = new THREE.Mesh(new THREE.BoxGeometry(1.3, .05, .16), new THREE.MeshStandardMaterial({ color: 0x555550, roughness: .6 })); hold.position.set(x, y + .17, z); scene.add(hold);
    ENV.tubes.push({ m: t, p: new THREE.Vector3(x, y, z) }); extras.push(t, hold);
  }
}
function updateEnvironment(dt, t, cam, G) {
  const wind = .6 + .4 * Math.sin(t * .23) + Math.max(0, Math.sin(t * .7)) * .5;
  for (const s of ENV.sway) {
    if (Math.abs(s.m.position.x - cam.position.x) > 40 || Math.abs(s.m.position.z - cam.position.z) > 40) continue;
    if (s.kz) { s.m.rotation.x = Math.sin(t * 1.1 + s.ph) * .02 * wind; continue; }
    s.m.rotation.z = Math.sin(t * 1.8 + s.ph) * .16 * s.k * wind; s.m.rotation.x = s.bx + Math.sin(t * 1.3 + s.ph * 2) * .08 * s.k * wind;
  }
  const tv = ENV.tv;
  if (tv && G.S) {
    const d = Math.hypot(cam.position.x - 20.2, cam.position.z + 54);
    if (d < 16 && (tv.t = (tv.t + 1) % 2) === 0) {
      const id = tv.tx.createImageData(64, 48), roll = (t * 40) % 48;
      for (let y = 0; y < 48; y++) for (let x = 0; x < 64; x++) { const v = Math.random() * 190 + (Math.abs(y - roll) < 3 ? 60 : 0), i = (y * 64 + x) * 4; id.data[i] = v * .9; id.data[i + 1] = v; id.data[i + 2] = Math.min(255, v * 1.15); id.data[i + 3] = 255; }
      tv.tx.putImageData(id, 0, 0); tv.tvTex.needsUpdate = true;
    }
  }
  // فلورسنت: يتزامن مع أقرب مصباح فعلي من الـ pool
  for (const tb of ENV.tubes) {
    let v = null; for (const L of LM.poolLamps) if (L.position.distanceToSquared(tb.p) < .25) { v = L.intensity > 1 ? 1 : .04; break; }
    if (v === null) v = (Math.sin(t * 13 + tb.p.x) > .93) ? .05 : 1;
    tb.m.material.color.setRGB(2.2 * v + .03, 2.3 * v + .03, 2.1 * v + .03);
  }
}

// ---------------------------------------------------------------------
//  المعالجة السينمائية: HDR → ACES فيلمي + تدرج لوني + Bloom + CA + حبيبات + Vignette + Motion blur + Glitch
// ---------------------------------------------------------------------
const POST = {};
const FS_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.0,1.0); }';
const COMP_F = [
  'uniform sampler2D tScene; uniform sampler2D tBloom; uniform float uBloom; uniform float uExp; uniform float uT; uniform float uDanger; uniform float uScare;',
  'uniform float uGrain; uniform float uCA; uniform float uGrade; uniform vec2 uMB; uniform float uMBon; uniform float uVig; uniform float uSat; uniform vec2 uRes;',
  'varying vec2 vUv;',
  'float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }',
  'vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }',
  'vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(c,vec3(1.0/2.4))-0.055, step(0.0031308,c)); }',
  'void main(){',
  ' vec2 uv = vUv; vec2 c = uv-0.5;',
  ' float gl = smoothstep(0.62,1.0,uDanger)*step(0.93,hash(vec2(floor(uT*14.0),3.0)));',
  ' uv.x += gl*(hash(vec2(floor(uv.y*70.0),floor(uT*30.0)))-0.5)*0.03;',
  ' float ca = (0.0007+0.0045*uDanger*uDanger+0.012*uScare)*uCA*(0.4+dot(c,c)*4.0);',
  ' vec3 col;',
  ' if(uMBon>0.5){ vec3 acc = vec3(0.0); for(int i=0;i<5;i++){ float f = float(i)/4.0-0.5; vec2 o = uMB*f; acc.r += texture2D(tScene,uv+o+c*ca).r; acc.g += texture2D(tScene,uv+o).g; acc.b += texture2D(tScene,uv+o-c*ca).b; } col = acc/5.0; }',
  ' else { col.r = texture2D(tScene,uv+c*ca).r; col.g = texture2D(tScene,uv).g; col.b = texture2D(tScene,uv-c*ca).b; }',
  ' col += texture2D(tBloom,uv).rgb*uBloom;',
  ' col *= uExp;',
  ' float l = dot(col,vec3(0.2126,0.7152,0.0722));',
  ' col = mix(col, col*vec3(0.90,1.0,1.16), (1.0-smoothstep(0.0,0.35,l))*0.55*uGrade);',
  ' col = mix(col, col*vec3(1.08,1.0,0.88), smoothstep(0.35,1.6,l)*0.45*uGrade);',
  ' col *= clamp(1.0-dot(c,c)*uVig,0.0,1.0);',
  ' col = aces(col);',
  ' float l2 = dot(col,vec3(0.2126,0.7152,0.0722)); col = mix(vec3(l2),col,uSat);',
  ' col = toSRGB(col);',
  ' float n = hash(uv*uRes+fract(uT)*100.0)-0.5; col += n*uGrain*(1.0-l2*0.6);',
  ' gl_FragColor = vec4(col,1.0); }'
].join('\n');
const BRIGHT_F = 'uniform sampler2D tScene; uniform vec2 uTexel; uniform float uTh; varying vec2 vUv;\n' +
  'void main(){ vec3 c = (texture2D(tScene,vUv+uTexel*vec2(-1.0,-1.0)).rgb+texture2D(tScene,vUv+uTexel*vec2(1.0,-1.0)).rgb+texture2D(tScene,vUv+uTexel*vec2(-1.0,1.0)).rgb+texture2D(tScene,vUv+uTexel*vec2(1.0,1.0)).rgb)*0.25;\n' +
  ' float m = max(c.r,max(c.g,c.b)); float w = max(m-uTh,0.0)/(m+0.0001); gl_FragColor = vec4(c*w,1.0); }';
const BLUR_F = 'uniform sampler2D tIn; uniform vec2 uDir; varying vec2 vUv;\n' +
  'void main(){ vec3 s = texture2D(tIn,vUv).rgb*0.2270; vec2 o1 = uDir*1.3846; vec2 o2 = uDir*3.2308;\n' +
  ' s += (texture2D(tIn,vUv+o1).rgb+texture2D(tIn,vUv-o1).rgb)*0.3162; s += (texture2D(tIn,vUv+o2).rgb+texture2D(tIn,vUv-o2).rgb)*0.0703; gl_FragColor = vec4(s,1.0); }';

function buildPost() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const mk = (frag, uniforms) => new THREE.ShaderMaterial({ uniforms, vertexShader: FS_V, fragmentShader: frag, depthTest: false, depthWrite: false });
  POST.bright = mk(BRIGHT_F, { tScene: { value: null }, uTexel: { value: new THREE.Vector2() }, uTh: { value: 1.05 } });
  POST.blur = mk(BLUR_F, { tIn: { value: null }, uDir: { value: new THREE.Vector2() } });
  POST.comp = mk(COMP_F, {
    tScene: { value: null }, tBloom: { value: null }, uBloom: { value: .24 }, uExp: { value: 1.15 }, uT: { value: 0 }, uDanger: { value: 0 }, uScare: { value: 0 },
    uGrain: { value: .035 }, uCA: { value: 1 }, uGrade: { value: 1 }, uMB: { value: new THREE.Vector2() }, uMBon: { value: 0 }, uVig: { value: 1.1 }, uSat: { value: .92 }, uRes: { value: new THREE.Vector2(1024, 1024) }
  });
  POST.mesh = new THREE.Mesh(geo, POST.comp); POST.mesh.frustumCulled = false;
  POST.scene = new THREE.Scene(); POST.scene.add(POST.mesh); POST.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
}
const _sz = new THREE.Vector2();
function ensureTargets(r) {
  r.getDrawingBufferSize(_sz);
  const w = Math.max(2, Math.floor(_sz.x * renderScale)), h = Math.max(2, Math.floor(_sz.y * renderScale));
  const T = FX.T, msaa = Math.min(T.msaa, isTouch ? 2 : 4), key = w + 'x' + h + 'm' + msaa;
  if (POST.key === key && POST.rt) return;
  ['rt', 'bA', 'bB'].forEach(k => { if (POST[k]) POST[k].dispose(); });
  const hf = r.capabilities.isWebGL2 !== false && (r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float'));
  const type = hf ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const base = { type, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, stencilBuffer: false };
  POST.rt = new THREE.WebGLRenderTarget(w, h, Object.assign({ samples: msaa }, base));
  const bw = Math.max(2, w >> 2), bh = Math.max(2, h >> 2);
  POST.bA = new THREE.WebGLRenderTarget(bw, bh, Object.assign({}, base, { depthBuffer: false }));
  POST.bB = new THREE.WebGLRenderTarget(bw, bh, Object.assign({}, base, { depthBuffer: false }));
  POST.key = key; POST.w = w; POST.h = h; POST.hdr = hf;
}

// ---------------------------------------------------------------------
//  حالة اللعبة + تأثيرات الكاميرا والكشاف
// ---------------------------------------------------------------------
const ST = { last: performance.now(), t: 0, frame: 0, fovBase: 72, fovCur: 0, lagX: 0, lagY: 0, lastYaw: 0, lastPitch: 0, expo: 1.15, ema: 1 / 60, slow: 0, fast: 0, dangerS: 0, scareS: 0, mbx: 0, mby: 0, gSpeed: 0, gPrev: null, gPhase: 0, sav: {} };
const _fv = new THREE.Vector3(), _fq = new THREE.Quaternion(), _up = new THREE.Vector3(0, 0, -1), _gp = new THREE.Vector3();
function camPre(dt, cam, G) {
  const S = G.S, t = ST.t, sv = ST.sav;
  sv.rx = cam.rotation.x; sv.ry = cam.rotation.y; sv.rz = cam.rotation.z; sv.px = cam.position.x; sv.py = cam.position.y; sv.pz = cam.position.z;
  ST.dangerS += (clamp(S.danger || 0, 0, 1) - ST.dangerS) * expk(5, dt); ST.scareS += (clamp(S.scare || 0, 0, 1) - ST.scareS) * expk(10, dt);   // S.scare عدّاد بيروح سالب في اللعبة
  if (!S.run) return;
  const spd = Math.hypot(S.vel.x, S.vel.z), idle = 1 - Math.min(1, spd / 3), dg = ST.dangerS;
  // تنفس + تمايل خفيف
  let rx = Math.sin(t * .9) * .0013 * idle + Math.sin(t * .37) * .0006, ry = Math.sin(t * .6 + 1) * .0011 * idle, rz = Math.sin(t * .55) * .0016 * idle;
  // رعشة الخوف
  const tr = dg * dg * .0022; rx += (Math.sin(t * 43) + Math.sin(t * 61 + 1.3)) * tr; ry += (Math.sin(t * 37 + .7) + Math.sin(t * 53)) * tr; rz += Math.sin(t * 29) * tr * 1.5;
  // ميلان على الجنب مع الحركة الجانبية
  const sy = Math.sin(S.yaw), cy = Math.cos(S.yaw), lateral = S.vel.x * cy - S.vel.z * sy; rz -= lateral * .0022;
  // خطوات العفريت التقيلة: اهتزاز مرتبط بمسافته وإيقاع مشيته
  const gd = Math.hypot(G.ghost.position.x - S.pos.x, G.ghost.position.z - S.pos.z);
  if (gd < 28 && ST.gSpeed > .6) { const pulse = Math.pow(Math.abs(Math.sin(ST.gPhase)), 10) * (1 - gd / 28); rx -= pulse * .0045; cam.position.y -= pulse * .03; }
  cam.rotation.x += rx; cam.rotation.y += ry; cam.rotation.z += rz;
  // FOV: اندفاع الجري + توتر
  const tf = (spd > 5 ? 4.5 : 0) + dg * 2.2; ST.fovCur += (tf - ST.fovCur) * expk(5, dt);
  const nf = ST.fovBase + ST.fovCur; if (Math.abs(cam.fov - nf) > .03) { cam.fov = nf; cam.updateProjectionMatrix(); }
  // سرعة الدوران → blur خفيف + تأخر الكشاف
  const dyaw = Math.atan2(Math.sin(cam.rotation.y - ST.lastYaw), Math.cos(cam.rotation.y - ST.lastYaw)), dpit = cam.rotation.x - ST.lastPitch;
  ST.lastYaw = cam.rotation.y; ST.lastPitch = cam.rotation.x;
  const vy = dyaw / Math.max(dt, .004), vp = dpit / Math.max(dt, .004);
  const fh = 2 * Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect);
  ST.mbx += (clamp(-dyaw / fh, -.012, .012) * .55 - ST.mbx) * expk(20, dt); ST.mby += (clamp(dpit / (cam.fov * Math.PI / 180), -.012, .012) * .55 - ST.mby) * expk(20, dt);
  ST.lagX += (clamp(vy * .028, -.55, .55) - ST.lagX) * expk(9, dt); ST.lagY += (clamp(-vp * .028, -.4, .4) - ST.lagY) * expk(9, dt);
}
function camPost(cam) { const s = ST.sav; cam.rotation.set(s.rx, s.ry, s.rz); cam.position.set(s.px, s.py, s.pz); }
function flashPre(dt, cam, G) {
  const fl = FX.flash; if (!fl) return; const S = G.S, t = ST.t, dg = ST.dangerS, bob = S.bob || 0;
  const spd = Math.hypot(S.vel.x, S.vel.z), mv = Math.min(1, spd / 3);
  fl.position.set(.2 + Math.sin(bob) * .012 * mv + Math.sin(t * .8) * .0025, -.15 + Math.sin(bob * 2) * .014 * mv + Math.sin(t * 1.1) * .0025, 0);
  const jit = dg * dg * .05;
  fl.target.position.set(ST.lagX + Math.sin(bob) * .03 * mv + (Math.sin(t * 47) + Math.sin(t * 31)) * jit, ST.lagY + Math.sin(bob * 2) * .035 * mv + (Math.sin(t * 41)) * jit, -5);
  if (S.run && (ST.scareS > .25 || (S.danger > .8 && Math.random() < .15))) fl.intensity *= (Math.random() < .5 ? .12 : .6);   // الكشاف بيرعش وقت الخطر
  // يغذّي شيدر الغبار/الضباب/الشعاع بنفس اتجاه الكشاف
  cam.updateMatrixWorld(true);
  fl.getWorldPosition(_fv); ATM.flashU.uFlashPos.value.copy(_fv);
  const tw = new THREE.Vector3(); fl.target.getWorldPosition(tw); ATM.flashU.uFlashDir.value.copy(tw.sub(_fv).normalize());
  ATM.flashU.uFlashOn.value = fl.intensity > 1 ? 1 : 0;
  if (ATM.beam) { ATM.beam.position.copy(fl.position); _fq.setFromUnitVectors(_up, new THREE.Vector3().copy(fl.target.position).sub(fl.position).normalize()); ATM.beam.quaternion.copy(_fq); ATM.beam.material.uniforms.uI.value = fl.intensity > 1 ? 1 : 0; ATM.beam.material.uniforms.uT.value = t; }
}

// ---------------------------------------------------------------------
//  إعداد/تطبيق الجودة
// ---------------------------------------------------------------------
function applyTier(name) {
  if (!TIERS[name]) name = 'high';
  FX.tier = name; const T = FX.T = Object.assign({}, TIERS[name]);
  if (isTouch) { T.moon = 0; T.msaa = Math.min(T.msaa, 2); T.dust = Math.min(T.dust, 600); T.mist = Math.min(T.mist, 2); }
  tierScaleCap = T.scale; renderScale = Math.min(renderScale, tierScaleCap) || tierScaleCap; if (name !== FX.lastTier) renderScale = tierScaleCap; FX.lastTier = name;
  LS.set('hara-fx', name);
  const sel = document.getElementById('fxq'); if (sel && sel.value !== name) sel.value = name;
  if (!FX.inited) return;
  const r = FX.r, scene = FX.scene;
  r.toneMapping = T.post ? THREE.NoToneMapping : FX.origTM; r.toneMappingExposure = T.post ? 1 : FX.origExposure;
  const vig = document.getElementById('vig'), gr = document.getElementById('grain'); if (vig) vig.style.display = T.post ? 'none' : '';
  FX.hideGrain = T.post;
  if (ATM.dustGeo) { ATM.dustGeo.setDrawRange(0, T.dust); ATM.dust.visible = T.dust > 0; }
  ATM.mist.forEach((m, i) => m.visible = i < T.mist);
  if (ATM.beam) ATM.beam.visible = T.beam; if (ATM.sky) ATM.sky.material.uniforms.uCloud.value = T.clouds ? 1 : 0;
  setupMoon(scene, T);
  POST.key = null;
  if (FX.ghostRig) figureLOD(FX.ghostRig, true);
  log('tier →', TIER_LABEL[name]);
}
function setupMoon(scene, T) {
  const m = FX.moon; if (!m) return;
  if (T.moon > 0) {
    m.castShadow = true; m.shadow.mapSize.set(T.moon, T.moon); if (m.shadow.map) { m.shadow.map.dispose(); m.shadow.map = null; }
    const c = m.shadow.camera; c.left = -48; c.right = 48; c.top = 48; c.bottom = -48; c.near = 10; c.far = 330; c.updateProjectionMatrix();
    m.shadow.bias = -.0006; m.shadow.normalBias = .06; m.intensity = .62; if (!m.target.parent) scene.add(m.target);
  } else { m.castShadow = false; m.intensity = .4; }
}
function shadowFlags(scene) {
  scene.traverse(o => {
    if (!o.isMesh || o === ATM.sky) return;
    const m = o.material, std = Array.isArray(m) ? m.every(x => x && x.isMeshStandardMaterial) : (m && m.isMeshStandardMaterial);
    if (!std) return;
    const g = o.geometry && o.geometry.parameters;
    if (g && g.width === 260 && g.height === 260) { o.receiveShadow = true; return; }   // الأرض
    o.receiveShadow = true;
    const tiny = o.geometry && o.geometry.type === 'PlaneGeometry';
    if (!tiny && !(o.material.side === THREE.DoubleSide && o.geometry.type === 'PlaneGeometry')) o.castShadow = true;
  });
}

// ---------------------------------------------------------------------
//  تهيئة كل شيء (بعد ما اللعبة تبدأ ترسم أول إطارات)
// ---------------------------------------------------------------------
function rebuildCharacters(scene, G) {
  const ghost = G.ghost, oldN = ghost.children.length, clearG = g => { while (g.children.length) { const c = g.children[0]; g.remove(c); c.traverse(o => { if (o.geometry) o.geometry.dispose(); }); } };
  let mG = null; scene.children.forEach(o => { if (o !== ghost && o.isGroup && o.children.length === oldN - 1 && o.children[0] && o.children[0].geometry && o.children[0].geometry.type === 'CylinderGeometry') mG = o; });
  clearG(ghost);
  const monster = buildFigure({ monster: true, dress: '#a99d86', size: 1 }); ghost.add(monster.root); FX.ghostRig = monster;
  if (mG) { clearG(mG); const cl = monster.root.clone(true); const lights = []; cl.traverse(o => { if (o.isLight) lights.push(o); }); lights.forEach(l => l.parent.remove(l)); mG.add(cl); FX.mirrorGhost = mG; }
  FX.figs = [];
  scene.children.slice().forEach(g => {
    if (!g.isGroup || !g.children.some(c => c.userData && c.userData.face === 1)) return;
    const body = g.children[0], col = body && body.material && body.material.color ? '#' + body.material.color.getHexString() : '#8a8472';
    clearG(g); const rig = buildFigure({ monster: false, dress: col, size: .62 }); g.add(rig.root); FX.figs.push({ g, rig });
  });
  log('characters rebuilt: monster + ' + FX.figs.length + ' spirits (mirror ghost: ' + !!mG + ')');
}
function updateFigures(dt, t, cam, G) {
  const S = G.S, g = G.ghost, rig = FX.ghostRig; if (!rig) return;
  if (ST.gPrev) { const sp = Math.hypot(g.position.x - ST.gPrev.x, g.position.z - ST.gPrev.z) / Math.max(dt, .004); ST.gSpeed += (clamp(sp, 0, 8) - ST.gSpeed) * expk(4, dt); ST.gPrev.set(g.position.x, 0, g.position.z); } else ST.gPrev = new THREE.Vector3(g.position.x, 0, g.position.z);
  const d = cam.position.distanceTo(_gp.set(g.position.x, 1.6, g.position.z)), near = d < 46;
  figureLOD(rig, near);
  if (near || ST.frame % 3 === 0) ST.gPhase = animFigure(rig, near ? dt : dt * 3, t, { speed: ST.gSpeed, danger: ST.dangerS, chase: S.run && (S.danger > .22 || d < 32), monster: true });
  for (const f of FX.figs || []) {
    if (!f.g.visible) continue;
    const dd = Math.hypot(f.g.position.x - cam.position.x, f.g.position.z - cam.position.z); if (dd > 40) continue;
    figureLOD(f.rig, dd < 26); animFigure(f.rig, dt, t, { speed: 0, danger: dd < 7 ? .85 : .08, chase: dd < 12, monster: false });
  }
}
function initAll(r, scene, cam) {
  const G = window.__game; FX.G = G; FX.r = r; FX.scene = scene; FX.cam = cam;
  maxAniso = Math.min(8, r.capabilities.getMaxAnisotropy ? r.capabilities.getMaxAnisotropy() : 4);
  FX.origTM = r.toneMapping; FX.origExposure = r.toneMappingExposure; ST.fovBase = cam.fov; ST.lastYaw = cam.rotation.y; ST.lastPitch = cam.rotation.x;
  FX.flash = cam.children.find(c => c.isSpotLight) || null;
  const step = (name, f) => { try { f(); log('✓', name); } catch (e) { console.warn('[FX] step failed:', name, e); FX.stepErrors = (FX.stepErrors || 0) + 1; } };
  step('env', () => { if (FX.T.env) envTex = buildEnv(r); });
  step('lights', () => setupLights(scene, cam, G));
  step('materials', () => { const n = upgradeMaterials(scene, FX.T); log('materials upgraded:', n); });
  step('characters', () => rebuildCharacters(scene, G));
  step('environment', () => enhanceEnvironment(scene, G));
  step('atmosphere', () => buildAtmosphere(scene, cam, FX.T));
  step('shadows', () => shadowFlags(scene));
  step('fog', () => { if (scene.fog) { scene.fog.color.setHex(0x0f121a); scene.fog.density = .027; FX.fogBase = scene.fog.density; } });
  step('post', buildPost);
  FX.inited = true;
  applyTier(FX.tier);
  FX.watch = 8;
}
function fail(e, reload) {
  if (FX.failed) return; FX.failed = true; console.warn('[FX] disabled for this session:', e);
  try { const r = FX.r; r.setRenderTarget(null); r.toneMapping = FX.origTM; r.toneMappingExposure = FX.origExposure; } catch (x) { }
  extras.forEach(o => { o.visible = false; });
  try { const v = document.getElementById('vig'); if (v) v.style.display = ''; if (FX.moon) FX.moon.castShadow = false; if (LM.src) LM.src.forEach(s => { if (!s.virt) s.light.visible = true; }); } catch (x) { }
  if (reload) { LS.set('hara-fx-off', '1'); if (!(FX.G && FX.G.S && FX.G.S.run)) setTimeout(() => location.reload(), 250); }
}

// ---------------------------------------------------------------------
//  الإطار الواحد
// ---------------------------------------------------------------------
let busy = false, mainCam = null;
function onFrame(r, scene, cam, orig) {
  ST.frame++;
  if (!FX.inited) { if (ST.frame >= 3 && window.__game && window.__game.ghost) { try { initAll(r, scene, cam); } catch (e) { fail(e, true); } } return orig.call(r, scene, cam); }
  const G = FX.G, T = FX.T, now = performance.now(); let dt = (now - ST.last) / 1000; ST.last = now; dt = clamp(dt, .001, .05); ST.t += dt; const t = ST.t, S = G.S;
  // رياح
  WIND.t.value = t; const gust = Math.max(0, Math.sin(t * .31) * Math.sin(t * .73));
  WIND.w.value.set((.55 + .35 * Math.sin(t * .17)) * (1 + gust * 1.3), (.2 + .3 * Math.cos(t * .13)) * (1 + gust));
  camPre(dt, cam, G); flashPre(dt, cam, G);
  try { updateLights(dt, cam); updateEnvironment(dt, t, cam, G); updateFigures(dt, t, cam, G); } catch (e) { console.warn('[FX] update error', e); }
  // ضباب يتفاعل مع الخطر
  if (scene.fog && FX.fogBase) scene.fog.density = FX.fogBase * (1 + ST.dangerS * .28);
  // قمر: ظل يتبع اللاعب
  if (FX.moon && T.moon > 0 && !isTouch) { const m = FX.moon, px = Math.round(cam.position.x / 2) * 2, pz = Math.round(cam.position.z / 2) * 2; m.target.position.set(px, 0, pz); m.position.set(px - 120 * .5625, 160 * .5625, pz - 200 * .5625); m.target.updateMatrixWorld(); }
  // غلاف جوي
  const cp = cam.position;
  if (ATM.sky) { ATM.sky.position.copy(cp); ATM.sky.material.uniforms.uT.value = t; }
  if (ATM.dust && ATM.dust.visible) { const u = ATM.dust.material.uniforms; u.uT.value = t; u.uCam.value.copy(cp); r.getDrawingBufferSize(_sz); u.uPx.value = _sz.y / (2 * Math.tan(cam.fov * Math.PI / 360)); }
  for (const m of ATM.mist) if (m.visible) { m.position.x = cp.x; m.position.z = cp.z; const u = m.material.uniforms; u.uT.value = t; u.uCam.value.copy(cp); }
  if (FX.hideGrain) { const gr = document.getElementById('grain'); if (gr && gr.style.display !== 'none') gr.style.display = 'none'; }
  // تكيّف التعريض (تقريبي): ضلمة = عين بتتفتح، قرب مصباح = بتتقفل
  let lum = 0; for (const L of LM.poolLamps) if (L.intensity > 1) lum += L.intensity / (1 + L.position.distanceToSquared(cp) / 25);
  const et = clamp(1.5 - lum * .012, 1.05, 1.5); ST.expo += (et - ST.expo) * expk(.9, dt);
  // حاكم الأداء: دقة ديناميكية
  ST.ema += (dt - ST.ema) * .05;
  if (T.post) {
    if (ST.ema > 1 / 36) { if (++ST.slow > 80) { ST.slow = 0; if (renderScale > .6) renderScale = Math.max(.6, renderScale - .1); else if (FX.bloomOn !== false) { FX.bloomOn = false; log('perf: bloom off'); } else FX.mbOff = true; } ST.fast = 0; }
    else if (ST.ema < 1 / 56) { if (++ST.fast > 360) { ST.fast = 0; if (renderScale < tierScaleCap) renderScale = Math.min(tierScaleCap, renderScale + .05); } ST.slow = 0; } else { ST.slow = Math.max(0, ST.slow - 1); }
  }
  // رسم
  if (!T.post) { orig.call(r, scene, cam); camPost(cam); watchdog(r); return; }
  ensureTargets(r);
  r.setRenderTarget(POST.rt); orig.call(r, scene, cam);
  const bloomOn = T.bloom && FX.bloomOn !== false;
  if (bloomOn) {
    POST.mesh.material = POST.bright; POST.bright.uniforms.tScene.value = POST.rt.texture; POST.bright.uniforms.uTexel.value.set(1.5 / POST.w, 1.5 / POST.h);
    r.setRenderTarget(POST.bA); orig.call(r, POST.scene, POST.cam);
    POST.mesh.material = POST.blur; const bw = POST.bA.width, bh = POST.bA.height;
    POST.blur.uniforms.tIn.value = POST.bA.texture; POST.blur.uniforms.uDir.value.set(1.6 / bw, 0); r.setRenderTarget(POST.bB); orig.call(r, POST.scene, POST.cam);
    POST.blur.uniforms.tIn.value = POST.bB.texture; POST.blur.uniforms.uDir.value.set(0, 1.6 / bh); r.setRenderTarget(POST.bA); orig.call(r, POST.scene, POST.cam);
  }
  const u = POST.comp.uniforms; r.getDrawingBufferSize(_sz);
  u.tScene.value = POST.rt.texture; u.tBloom.value = POST.bA.texture; u.uBloom.value = bloomOn ? .24 * (T.grade > 1.2 ? 1.5 : 1) : 0;
  u.uExp.value = ST.expo * (1 + ST.scareS * .3); u.uT.value = t; u.uDanger.value = ST.dangerS; u.uScare.value = ST.scareS;
  u.uGrain.value = (.03 + .02 * ST.dangerS) * T.grain; u.uCA.value = T.ca; u.uGrade.value = T.grade; u.uVig.value = 1.05 + ST.dangerS * .6 + ST.scareS * .25; u.uSat.value = .93 - ST.dangerS * .28; u.uRes.value.set(_sz.x, _sz.y);
  const mbOn = T.mb && !FX.mbOff && S.run; u.uMBon.value = mbOn ? 1 : 0; u.uMB.value.set(mbOn ? ST.mbx : 0, mbOn ? ST.mby : 0);
  POST.mesh.material = POST.comp; r.setRenderTarget(null); orig.call(r, POST.scene, POST.cam);
  camPost(cam); watchdog(r);
}
function watchdog(r) {
  if (FX.watch > 0 && --FX.watch === 0) {
    let bad = 0; try { (r.info.programs || []).forEach(p => { if (p.diagnostics && p.diagnostics.runnable === false) bad++; }); } catch (e) { }
    if (bad) { fail('shader programs failed: ' + bad, true); }
    else log('✓ watchdog: كل الشيدرز اشتغلت — tier=' + TIER_LABEL[FX.tier]);
  }
}

// ---------------------------------------------------------------------
//  ربط مع WebGLRenderer (بدون لمس game.js)
// ---------------------------------------------------------------------
const R0 = window.__game && window.__game.renderer;
if (!R0) { console.warn('[FX] renderer not exposed by game.js — FX idle'); }
else {
  const origRender = R0.render;      // في three.js الدالة instance method مش prototype
  R0.render = function (scene, cam) {
    if (busy || FX.failed || this.getRenderTarget() !== null) return origRender.call(this, scene, cam);
    if (!mainCam) mainCam = cam;
    if (cam !== mainCam) return origRender.call(this, scene, cam);
    busy = true;
    try { onFrame(this, scene, cam, origRender); }
    catch (e) { fail(e, !FX.inited || ST.frame < 600); try { this.setRenderTarget(null); camPost(cam); } catch (x) { } origRender.call(this, scene, cam); }
    finally { busy = false; }
  };
}
// أي خطأ شيدر من three → ارجع للنسخة الأصلية تلقائياً
const _ce = console.error;
console.error = function () { try { if (FX.inited && !FX.failed && /WebGLProgram|Shader Error/i.test(String(arguments[0]))) fail('three shader error', true); } catch (e) { } return _ce.apply(console, arguments); };

// ---------------------------------------------------------------------
//  واجهة اختيار الجودة في شاشة البداية
// ---------------------------------------------------------------------
(function ui() {
  const q = document.getElementById('qual'); if (!q || !q.parentElement) return;
  const saved = LS.get('hara-fx'), gq = q.value;
  FX.tier = TIERS[saved] ? saved : (TIERS[gq] ? gq : (isTouch ? 'medium' : 'high'));
  applyTier(FX.tier);
  const w = document.createElement('div'); w.style.cssText = 'margin-top:8px;font-size:14px;color:#c9b27a';
  w.innerHTML = 'جرافيك سينمائي: <select id="fxq" style="background:#111;color:#fff;padding:4px;border-radius:6px">' +
    Object.keys(TIERS).map(k => '<option value="' + k + '">' + TIER_LABEL[k] + '</option>').join('') + '</select>';
  q.parentElement.insertAdjacentElement('afterend', w);
  const sel = w.querySelector('select'); sel.value = FX.tier; sel.addEventListener('change', e => applyTier(e.target.value));
  q.addEventListener('change', e => { if (TIERS[e.target.value] && FX.tier !== 'cinematic') applyTier(e.target.value); });
})();
window.__fx = { FX, ST, applyTier, TIERS, off() { LS.set('hara-fx-off', '1'); location.reload(); } };
log('loaded — tier=' + TIER_LABEL[FX.tier]);
})();
