import * as THREE from './three.module.min.js';
import { GLTFLoader } from './GLTFLoader.js';

const $ = id => document.getElementById(id);
const isTouch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const params = new URLSearchParams(location.search);

// ---------- seeded rng ----------
let seed = 1337;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const rr = (a, b) => a + rnd() * (b - a);

// ---------- renderer ----------
const canvas = $('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('shot') });
renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.5 : 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const FOG = new THREE.Color(0x120c14);
scene.background = FOG;
scene.fog = new THREE.FogExp2(0x08060b, 0.052);
const camera = new THREE.PerspectiveCamera(72, 1, 0.1, 400);
camera.rotation.order = 'YXZ';
scene.add(camera);
const vmScene = new THREE.Scene();
const vmCam = new THREE.PerspectiveCamera(58, 1, .01, 6);
const vmRoot = new THREE.Group(); vmScene.add(vmRoot);
let armsReady = false, armsHolder = null, armsBaseY = 0, armsT = 0;
const ARM = { span: +(params.get('asp') || .34), x: +(params.get('ax') || .24), y: +(params.get('ay') || -.30), z: +(params.get('az') || -.76), rx: +(params.get('arx') || .35), ry: +(params.get('ary') || -.40), torch: +(params.get('atr') || 2.4), rot: +(params.get('atrr') || 0), ty: +(params.get('aty') || -.02), tz: +(params.get('atz') || -.16), len: +(params.get('atl') || 1.6) };
vmScene.add(new THREE.AmbientLight(0x9aa6b4, 1.15));
const vmKey = new THREE.PointLight(0xffe8c8, 2.6, 6, 2); vmKey.position.set(.25, .25, .35); vmScene.add(vmKey);
const vmRim = new THREE.PointLight(0xbcd8ff, 2.1, 4, 2); vmRim.position.set(-.34, .26, .12); vmScene.add(vmRim);
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); vmCam.aspect = camera.aspect; vmCam.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ---------- grain overlay ----------
const gctx = $('grain').getContext('2d');
function grain() {
  const d = gctx.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  gctx.putImageData(d, 0, 0);
}

// ---------- textures ----------
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function noise(ctx, w, h, n, a) { for (let i = 0; i < n; i++) { const v = (Math.random() * 255) | 0; ctx.fillStyle = `rgba(${v},${v},${v},${a})`; ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } }
function tex(c, rx = 1, ry = 1, srgb = true) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }

function asphaltTex() {
  const [c, x] = cv(512, 512); x.fillStyle = '#2a2a2c'; x.fillRect(0, 0, 512, 512); noise(x, 512, 512, 9000, .22);
  x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) { x.beginPath(); let px = Math.random() * 512, py = Math.random() * 512; x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += rr(-30, 30); py += rr(-30, 30); x.lineTo(px, py); } x.stroke(); }
  for (let i = 0; i < 10; i++) { const g = x.createRadialGradient(0, 0, 2, 0, 0, rr(20, 60)); g.addColorStop(0, 'rgba(10,12,14,.7)'); g.addColorStop(1, 'rgba(10,12,14,0)'); x.save(); x.translate(Math.random() * 512, Math.random() * 512); x.fillStyle = g; x.fillRect(-70, -70, 140, 140); x.restore(); }
  return tex(c, 60, 60);
}
const WALL_COLORS = ['#a9916c', '#8d7a5c', '#b39a78', '#7e8a7c', '#9a6f55', '#a58c8c', '#8f9a9d'];
function facadeTex(col, floors, ph, noWin) {
  const W = 512, H = 128 * floors; const [c, x] = cv(W, H); const [e, ex] = cv(W, H);
  const drawWin = () => {
    ex.fillStyle = '#000'; ex.fillRect(0, 0, W, H);
    if (noWin) return;
    for (let f = 0; f < floors; f++) for (let k = 0; k < 4; k++) {
      const wx = 28 + k * 122, wy = f * 128 + 26, ww = 66, wh = 78;
      const gr = x.createLinearGradient(0, wy + wh, 0, wy + wh + 74);
      gr.addColorStop(0, 'rgba(16,12,8,.55)'); gr.addColorStop(1, 'rgba(16,12,8,0)');
      x.fillStyle = gr; x.fillRect(wx - 12, wy + wh + 4, ww + 24, 74);
      x.fillStyle = '#4b3b2a'; x.fillRect(wx - 7, wy - 7, ww + 14, wh + 14);
      const lit = Math.random() < .3;
      if (lit) {
        const lg = x.createRadialGradient(wx + ww / 2, wy + wh / 2, 3, wx + ww / 2, wy + wh / 2, ww * .95);
        lg.addColorStop(0, '#ffe8bc'); lg.addColorStop(.4, '#e0a049'); lg.addColorStop(1, '#8a5620');
        x.fillStyle = lg; x.fillRect(wx, wy, ww, wh);
        const sp = x.createRadialGradient(wx + ww / 2, wy + wh / 2, ww * .35, wx + ww / 2, wy + wh / 2, ww * 1.6);
        sp.addColorStop(0, 'rgba(255,175,85,.32)'); sp.addColorStop(1, 'rgba(255,150,60,0)');
        x.fillStyle = sp; x.fillRect(wx - 64, wy - 64, ww + 128, wh + 128);
        ex.fillStyle = '#c8811f'; ex.fillRect(wx, wy, ww, wh);
      } else { x.fillStyle = '#05080b'; x.fillRect(wx, wy, ww, wh); }
      x.fillStyle = '#3a2a1a'; x.fillRect(wx + ww / 2 - 2, wy, 4, wh); x.fillRect(wx, wy + wh / 2 - 2, ww, 4);
      if (Math.random() < .45) { x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(wx, wy + wh, ww, 34); }
      if (Math.random() < .4) { x.fillStyle = '#6b4a2e'; x.fillRect(wx - 10, wy + wh + 2, ww + 20, 6); }
    }
  };
  const finish = () => {
    // keep the original seeded stain pass so the procedural world stays identical
    x.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 25; i++) { x.fillRect(Math.random() * W, H - rr(10, 70), rr(10, 60), 90); }
    const g2 = x.createLinearGradient(0, H, 0, H - 128 * 1.7);
    g2.addColorStop(0, 'rgba(9,7,5,.88)'); g2.addColorStop(.35, 'rgba(13,10,8,.55)'); g2.addColorStop(1, 'rgba(15,12,9,0)');
    x.fillStyle = g2; x.fillRect(0, H - 128 * 2.2, W, 128 * 2.2);
    x.fillStyle = 'rgba(9,8,6,.55)'; x.fillRect(0, H - 24, W, 24);
    const mr = (a, b) => a + Math.random() * (b - a);
    for (let i = 0; i < 10; i++) { x.fillStyle = `rgba(${mr(150, 205) | 0},${mr(140, 195) | 0},${mr(118, 172) | 0},${mr(.07, .2).toFixed(2)})`; x.fillRect(Math.random() * W, Math.random() * H, mr(30, 96), mr(20, 76)); }
    for (let i = 0; i < 8; i++) { x.strokeStyle = 'rgba(18,14,10,.42)'; x.lineWidth = mr(.6, 1.7); x.beginPath(); let px2 = Math.random() * W, py2 = Math.random() * H; x.moveTo(px2, py2); for (let k = 0; k < 4; k++) { px2 += mr(-16, 16); py2 += mr(8, 36); x.lineTo(px2, py2); } x.stroke(); }
  };
  const streaks = () => { for (let i = 0; i < 40; i++) { const px = Math.random() * W; x.fillStyle = `rgba(20,15,10,${rr(.05, .18).toFixed(2)})`; x.fillRect(px, 0, rr(2, 14), H); } };
  const base = (img) => {
    x.globalAlpha = 1; x.clearRect(0, 0, W, H);
    if (img) {
      const S = 256;
      for (let ty = 0; ty < Math.ceil(H / S); ty++) for (let tx = 0; tx < Math.ceil(W / S); tx++) x.drawImage(img, tx * S, ty * S, S, S);
      x.globalAlpha = .42; x.fillStyle = col; x.fillRect(0, 0, W, H); x.globalAlpha = 1;
    } else { x.fillStyle = col; x.fillRect(0, 0, W, H); }
    noise(x, W, H, 14000, .2);
  };
  base(null); streaks(); drawWin(); finish();
  const tm = tex(c), te = tex(e);
  if (ph) { const im = new Image(); im.onload = () => { base(im); streaks(); drawWin(); finish(); tm.needsUpdate = true; te.needsUpdate = true; }; im.src = ph; }
  return [tm, te];
}
function woodTex() { const [c, x] = cv(128, 128); x.fillStyle = '#3d2a1b'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 20; i++) { x.fillStyle = `rgba(0,0,0,${rr(.1, .4)})`; x.fillRect(i * 6.4, 0, 2, 128); } noise(x, 128, 128, 800, .15); return tex(c); }

const asphalt = new THREE.MeshStandardMaterial({ map: phTex('cobblestone_floor_08', 90, 90), color: 0xb4b4b4, roughness: .92, metalness: .02 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), asphalt);
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const facadeMats = [];
const FACADE_PH = ['tex/painted_plaster_wall.jpg', 'tex/worn_plaster_wall.jpg', 'tex/yellow_plaster.jpg', 'tex/red_plaster_weathered.jpg', 'tex/concrete_wall_006.jpg', 'tex/plastered_wall_02.jpg', 'tex/rough_plaster_brick.jpg'];
for (let i = 0; i < 7; i++) {
  const floors = 3 + (i % 3);
  const [m, e] = facadeTex(WALL_COLORS[i], floors, FACADE_PH[i], true);
  facadeMats.push({ mat: new THREE.MeshStandardMaterial({ map: m, emissiveMap: e, emissive: 0xffffff, emissiveIntensity: 1.3, roughness: .95 }), floors });
}
const roofMat = new THREE.MeshStandardMaterial({ map: phTex('concrete_wall_006', 3, 3), color: 0x4a4a4a, roughness: 1 });
const wood = new THREE.MeshStandardMaterial({ map: phTex('wood_planks', 2, 2), color: 0x9a7a52, roughness: .92 });
const metal = new THREE.MeshStandardMaterial({ map: phTex('rusty_metal', 2, 2), color: 0x8a8e92, roughness: .62, metalness: .55 });
const dark = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 1 });

// ---------- world ----------
const colliders = []; // {x0,x1,z0,z1}
function addBox(cx, cz, w, d, mat, h = 1, y0 = 0, collide = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(cx, y0 + h / 2, cz); scene.add(m);
  if (collide) colliders.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });
  return m;
}
const STEP = 26, HALF = 74;

const haloT = (() => { const [c, x] = cv(128, 128); const g = x.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.15, 'rgba(230,240,255,.55)'); g.addColorStop(1, 'rgba(200,220,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
function halo(x, y, z, size, color = 0xdfeaff) { const o = new THREE.Object3D(); o.position.set(x, y, z); scene.add(o); return o; }
const lamps = [];
const streetC = []; for (let i = 0; i < 6; i++) streetC.push((i - 3) * STEP + 13);
const START = { x: streetC[0], z: streetC[0] };
const GATE = { x: HALF - 2, z: streetC[3] };

const parapetGeo = new THREE.BoxGeometry(1, .7, 1), parapetMat = new THREE.MeshStandardMaterial({ color: 0x6b5a44, roughness: 1 });
// ---------- تفاصيل مبنية بالهندسة (مش رسم على الحيطة) + InstancedMesh ----------
const INST = { reveal: [], glass: [], lit: [], sill: [], trim: [], wood: [], litGlow: [] };
function instPush(arr, x, y, z, sx, sy, sz, ry) {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry || 0, 0)), new THREE.Vector3(sx, sy, sz));
  arr.push(m);
}
const instMats = {
  reveal: new THREE.MeshStandardMaterial({ color: 0x171513, roughness: .95 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x0a0d10, roughness: .18, metalness: .55 }),
  lit: new THREE.MeshStandardMaterial({ color: 0xe8b060, emissive: 0xd08a2a, emissiveIntensity: 1.8, roughness: .5 }),
  sill: new THREE.MeshStandardMaterial({ map: phTex('preconcrete_wall_001', 1, 1), color: 0x9a948a, roughness: .9 }),
  trim: new THREE.MeshStandardMaterial({ map: phTex('painted_plaster_wall', 2, 1), color: 0xb0a692, roughness: .95 }),
  wood: new THREE.MeshStandardMaterial({ map: phTex('wood_planks', 1, 1), color: 0x6d4d2e, roughness: .9 }),
  litGlow: new THREE.MeshBasicMaterial({ color: 0xffb45a, transparent: true, opacity: .42, blending: THREE.AdditiveBlending, depthWrite: false })
};
let instMeshes = [];
function buildInstances() {
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const plane = new THREE.PlaneGeometry(1, 1);
  const mk = (arr, geo, mat) => {
    if (!arr.length) return;
    const im = new THREE.InstancedMesh(geo, mat, arr.length);
    for (let i = 0; i < arr.length; i++) im.setMatrixAt(i, arr[i]);
    im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; im.matrixAutoUpdate = false;
    scene.add(im); instMeshes.push(im);
  };
  mk(INST.reveal, unitBox, instMats.reveal);
  mk(INST.glass, plane, instMats.glass);
  mk(INST.lit, plane, instMats.lit);
  mk(INST.sill, unitBox, instMats.sill);
  mk(INST.trim, unitBox, instMats.trim);
  mk(INST.wood, unitBox, instMats.wood);
}
const pipeGeo = new THREE.CylinderGeometry(.09, .09, 1, 6), winGlowGeo = new THREE.PlaneGeometry(1.05, 1.35);
const litMat = new THREE.MeshBasicMaterial({ color: 0xffc987, transparent: true, opacity: .92 });
const shopGeo = new THREE.PlaneGeometry(2.6, 2.4), shopMat = new THREE.MeshStandardMaterial({ color: 0x5a5a52, roughness: .8, metalness: .5 });
const signGeo = new THREE.PlaneGeometry(2.4, .5);
const signMats = [0x8a2a20, 0x1f4a6a, 0x2a5a2a].map(c => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: .4, roughness: 1 }));
function building(cx, cz, w, d) {
  const f = facadeMats[(rnd() * 7) | 0]; const h = f.floors * 3.6;
  const mats = [f.mat, f.mat, roofMat, roofMat, f.mat, f.mat];
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats); m.position.set(cx, h / 2, cz); scene.add(m);
  colliders.push({ x0: cx - w / 2, x1: cx + w / 2, z0: cz - d / 2, z1: cz + d / 2 });
  const pitch = 2.85, WY = 1.95, WH = 1.42;
  for (let face = 0; face < 4; face++) {
    const horiz = face < 2, len = horiz ? w : d;
    const n = Math.max(1, Math.round(len / pitch)), step = len / n;
    const nrm = face === 0 ? [0, 1] : face === 1 ? [0, -1] : face === 2 ? [1, 0] : [-1, 0];
    const ry = face === 0 ? 0 : face === 1 ? Math.PI : face === 2 ? Math.PI / 2 : -Math.PI / 2;
    const bx = cx + nrm[0] * (w / 2), bz = cz + nrm[1] * (d / 2);
    for (let fl = 1; fl < f.floors; fl++) {
      const y = fl * 3.6 + WY;
      for (let k = 0; k < n; k++) {
        const off = -len / 2 + step * (k + .5);
        const px = horiz ? bx + off : bx, pz = horiz ? bz : bz + off;
        if (rnd() < .08) continue;
        const o = .06, WD = .16, gf = o + WD / 2;
        instPush(INST.reveal, px + nrm[0] * o, y, pz + nrm[1] * o, 1.22, WH + .26, WD, ry);
        instPush(INST.wood, px + nrm[0] * (gf + .004), y, pz + nrm[1] * (gf + .004), 1.1, WH + .12, .06, ry);
        const lit = rnd() < (fl === 1 ? .55 : .28);
        instPush(lit ? INST.lit : INST.glass, px + nrm[0] * (gf + .042), y, pz + nrm[1] * (gf + .042), .94, WH, 1, ry);
        if (lit) instPush(INST.litGlow, px + nrm[0] * (gf + .1), y, pz + nrm[1] * (gf + .1), 1.95, 2.45, 1, ry);
        instPush(INST.sill, px + nrm[0] * (o + .03), y - WH / 2 - .12, pz + nrm[1] * (o + .03), 1.34, .11, .3, ry);
        if (rnd() < .3) instPush(INST.wood, px + nrm[0] * (o + .02), y + WH / 2 + .18, pz + nrm[1] * (o + .02), 1.36, .12, .32, ry);
      }
    }
    for (let fl = 1; fl < f.floors; fl++) instPush(INST.trim, cx, fl * 3.6, cz, horiz ? w + .26 : .26, .16, horiz ? .26 : d + .26, 0);
  }
  instPush(INST.sill, cx, .34, cz, w + .14, .68, d + .14, 0);
  instPush(INST.trim, cx, h - .12, cz, w + .44, .26, d + .44, 0);
  instPush(INST.trim, cx, h + .02, cz, w + .28, .16, d + .28, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) instPush(INST.trim, cx + sx * (w / 2 - .12), h / 2, cz + sz * (d / 2 - .12), .46, h, .46, 0);
  // mashrabiya balconies
  for (let k = 0; k < 2; k++) if (rnd() < .6) {
    const side = rnd() < .5 ? 1 : -1, ax = rnd() < .5; const fl = 1 + ((rnd() * (f.floors - 1)) | 0);
    const bx = ax ? cx + rr(-w / 3, w / 3) : cx + side * (w / 2 + .5), bz = ax ? cz + side * (d / 2 + .5) : cz + rr(-d / 3, d / 3);
    const b = new THREE.Mesh(new THREE.BoxGeometry(ax ? 2.6 : 1.1, 1.8, ax ? 1.1 : 2.6), wood); b.position.set(bx, fl * 3.6 + 1.2, bz); scene.add(b);
  }
  // water tank on roof
  if (rnd() < .5) { const t = new THREE.Mesh(new THREE.CylinderGeometry(.8, .8, 1.4, 10), metal); t.position.set(cx + rr(-w / 4, w / 4), h + .7, cz + rr(-d / 4, d / 4)); scene.add(t); }
  // facelift: AC units on facades
  for (let k = 0; k < 2; k++) if (rnd() < .75) {
    const ax = rnd() < .5, side = rnd() < .5 ? 1 : -1;
    const ac = new THREE.Mesh(new THREE.BoxGeometry(.9, .6, .5), metal);
    ac.position.set(ax ? cx + rr(-w / 3, w / 3) : cx + side * (w / 2 + .28), rr(2.4, Math.max(2.6, h - 1)), ax ? cz + side * (d / 2 + .28) : cz + rr(-d / 3, d / 3));
    scene.add(ac);
  }
  // satellite dish on roof
  if (rnd() < .6) { const dsh = new THREE.Mesh(new THREE.SphereGeometry(.55, 10, 6, 0, 6.3, 0, 1.2), metal); dsh.rotation.x = -1; dsh.position.set(cx + rr(-w / 4, w / 4), h + .8, cz + rr(-d / 4, d / 4)); scene.add(dsh); const pole = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .9, 6), metal); pole.position.set(dsh.position.x, h + .4, dsh.position.z); scene.add(pole); }
  // ground floor awning
  if (rnd() < .45) { const aw = new THREE.Mesh(new THREE.BoxGeometry(w * .55, .08, 1.3), new THREE.MeshStandardMaterial({ color: [0x7a2020, 0x205a3a, 0x2a3a6a, 0x6a5a20][(rnd() * 4) | 0], roughness: 1, side: THREE.DoubleSide })); const side = rnd() < .5 ? 1 : -1; aw.position.set(cx + rr(-w / 8, w / 8), 3.15, cz + side * (d / 2 + .65)); aw.rotation.x = side * .18; scene.add(aw); }
  // --- تفاصيل الواجهة: سور سطح، ماسورة، شباك منور، لوحة محل ---
  if (rnd() < .72) {
    for (const sd of [-1, 1]) {
      const px = new THREE.Mesh(parapetGeo, parapetMat); px.scale.set(w, 1, .18); px.position.set(cx, h + .35, cz + sd * (d / 2 - .09)); scene.add(px);
      const pz = new THREE.Mesh(parapetGeo, parapetMat); pz.scale.set(.18, 1, d); pz.position.set(cx + sd * (w / 2 - .09), h + .35, cz); scene.add(pz);
    }
    const pipe = new THREE.Mesh(pipeGeo, metal); pipe.scale.y = h; pipe.position.set(cx + (rnd() < .5 ? -1 : 1) * (w / 2 + .1), h / 2, cz + rr(-d / 3, d / 3)); scene.add(pipe);
    const sd2 = rnd() < .5 ? 1 : -1;
    const lit = new THREE.Mesh(winGlowGeo, litMat); lit.position.set(cx + rr(-w / 3, w / 3), rr(2.2, Math.max(2.4, h - 1.2)), cz + sd2 * (d / 2 + .06)); lit.rotation.y = sd2 > 0 ? 0 : Math.PI; scene.add(lit);
    if (rnd() < .55) {
      const sd3 = rnd() < .5 ? 1 : -1;
      const sh = new THREE.Mesh(shopGeo, shopMat); sh.position.set(cx + rr(-w / 4, w / 4), 1.4, cz + sd3 * (d / 2 + .05)); sh.rotation.y = sd3 > 0 ? 0 : Math.PI; scene.add(sh);
      const sg = new THREE.Mesh(signGeo, signMats[(rnd() * 3) | 0]); sg.position.set(sh.position.x, 3.05, cz + sd3 * (d / 2 + .09)); sg.rotation.y = sh.rotation.y; scene.add(sg);
    }
  }
}
const LAMPI = { pole: [], arm: [], bulb: [] };
function lamp(x, z) {
  instPush(LAMPI.pole, x, 2.5, z, 1, 1, 1, 0);
  instPush(LAMPI.arm, x + .4, 5, z, 1, 1, 1, 0);
  const lo = rnd() < .85;
  const idx = LAMPI.bulb.length;
  instPush(LAMPI.bulb, x + .8, 4.9, z, 1, 1, 1, 0);
  const hl = halo(x + .8, 4.9, z, 5); hl.visible = lo;
  lamps.push({ x: x + .8, z, y: 4.7, on: lo, i: idx, bulb: { visible: lo }, t: rnd() * 10 });
  colliders.push({ x0: x - .15, x1: x + .15, z0: z - .15, z1: z + .15 });
}
let lampBulbIM = null;
const _lampCol = new THREE.Color();
function setLampBulb(i, on) {
  if (!lampBulbIM || i === undefined) return;
  lampBulbIM.setColorAt(i, _lampCol.setHex(on ? 0xf2f7ff : 0x10151a));
  if (lampBulbIM.instanceColor) lampBulbIM.instanceColor.needsUpdate = true;
}
function buildLampInstances() {
  const mk = (arr, geo, mat) => { if (!arr.length) return null; const im = new THREE.InstancedMesh(geo, mat, arr.length); for (let i = 0; i < arr.length; i++) im.setMatrixAt(i, arr[i]); im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; scene.add(im); return im; };
  mk(LAMPI.pole, new THREE.CylinderGeometry(.07, .1, 5, 6), metal);
  mk(LAMPI.arm, new THREE.BoxGeometry(.9, .08, .08), metal);
  lampBulbIM = mk(LAMPI.bulb, new THREE.SphereGeometry(.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  for (const l of lamps) if (l.i !== undefined) setLampBulb(l.i, l.on);
}
const carSpots = []; const procCars = []; let carGeo = null;
const swayers = [];
function swayTick(dt) { const t = S.t; for (const s of swayers) s.m.rotation[s.ax] = s.base + Math.sin(t * s.sp + s.ph) * s.amp; }
function car(x, z, rot) {
  carSpots.push({ x, z, rot });
  const g = new THREE.Group(); const col = [0x4a2a22, 0x2c3b46, 0x40423a, 0x59503a][(rnd() * 4) | 0];
  const bm = new THREE.MeshStandardMaterial({ color: col, roughness: .6, metalness: .4 });
  if (!carGeo) {
    const P = [[-2.12, .26], [-2.16, .58], [-1.62, .74], [-.92, 1.30], [.42, 1.36], [1.06, .84], [1.94, .70], [2.10, .34], [1.98, .20], [-1.98, .20]];
    const sh = new THREE.Shape(); sh.moveTo(P[0][0], P[0][1]); for (let i = 1; i < P.length; i++) sh.lineTo(P[i][0], P[i][1]); sh.closePath();
    carGeo = new THREE.ExtrudeGeometry(sh, { depth: 1.56, bevelEnabled: true, bevelSize: .07, bevelThickness: .07, bevelSegments: 2, curveSegments: 4 });
    carGeo.translate(0, 0, -.78); carGeo.computeVertexNormals();
  }
  const b = new THREE.Mesh(carGeo, bm); b.position.y = .18; g.add(b);
  const gl = new THREE.Mesh(new THREE.BoxGeometry(1.72, .42, 1.42), new THREE.MeshStandardMaterial({ color: 0x050709, roughness: .18, metalness: .9 })); gl.position.set(-.24, 1.24, 0); g.add(gl);
  const chrome = new THREE.MeshStandardMaterial({ color: 0xb9c0c8, metalness: .55, roughness: .3 });
  for (const sgn of [1, -1]) {
    for (const dz of [.52, -.52]) {
      const hl = new THREE.Mesh(new THREE.CircleGeometry(.15, 12), new THREE.MeshStandardMaterial({ color: 0xf2e6c0, emissive: 0x6a5620, emissiveIntensity: .6, roughness: .25 }));
      hl.position.set(2.13 * sgn, .64, dz); hl.rotation.y = sgn > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(hl);
    }
    const strip = new THREE.Mesh(new THREE.BoxGeometry(.09, .13, 1.52), chrome); strip.position.set(2.1 * sgn, .42, 0); g.add(strip);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(.05, .17, .44), new THREE.MeshStandardMaterial({ color: 0xd6d1c2, roughness: .8 })); plate.position.set(2.14 * sgn, .55, 0); g.add(plate);
  }
  const winTrim = new THREE.Mesh(new THREE.BoxGeometry(1.86, .06, 1.54), chrome); winTrim.position.set(-.24, 1.46, 0); g.add(winTrim);
  const bump = new THREE.Mesh(new THREE.BoxGeometry(.22, .18, 1.5), dark); bump.position.set(2.02, .46, 0); g.add(bump);
  const bump2 = bump.clone(); bump2.position.x = -2.04; g.add(bump2);
  for (const wx of [-1.4, 1.4]) for (const wz of [-.9, .9]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, .25, 10), dark); w.rotation.x = Math.PI / 2; w.position.set(wx, .35, wz); g.add(w); }
  g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g); procCars.push(g);
  const c = Math.abs(Math.cos(rot)) > .5; const hw = c ? 2.3 : 1.1, hd = c ? 1.1 : 2.3;
  colliders.push({ x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd });
}
const PROPS = [];
const CRATES = [];
function crateAt(x, z, s, ry) {
  CRATES.push({ x, z, s });
  const c = Math.cos(ry), sn = Math.sin(ry);
  const put = (lx, ly, lz, sx, sy, sz) => instPush(INST.wood, x + lx * c + lz * sn, ly, z - lx * sn + lz * c, sx, sy, sz, ry);
  const t = .06;
  put(0, s / 2, s / 2, s, s, t); put(0, s / 2, -s / 2, s, s, t);
  put(s / 2, s / 2, 0, t, s, s); put(-s / 2, s / 2, 0, t, s, s);
  for (const ax of [-1, 1]) for (const az of [-1, 1]) put(ax * (s / 2 - .02), s / 2, az * (s / 2 - .02), .09, s * 1.01, .09);
  put(0, s * .18, s / 2 + .01, s * .96, .09, .05); put(0, s * .82, s / 2 + .01, s * .96, .09, .05);
  colliders.push({ x0: x - s / 2, x1: x + s / 2, z0: z - s / 2, z1: z + s / 2 });
}
function crate(x, z) { const s = rr(.8, 1.4); crateAt(x, z, s, rr(0, 3.14)); }
function barrel(x, z) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, 1, 10), new THREE.MeshStandardMaterial({ color: 0x5a2a1a, roughness: .7, metalness: .5 })); m.position.set(x, .5, z); scene.add(m); PROPS.push({ m }); colliders.push({ x0: x - .45, x1: x + .45, z0: z - .45, z1: z + .45 }); }
function mosque(cx, cz) {
  const stone = new THREE.MeshStandardMaterial({ color: 0xa89d84, roughness: .95 });
  addBox(cx, cz, 14, 14, stone, 7);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4.5, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6b7f73, roughness: .5, metalness: .3 })); dome.position.set(cx, 7, cz); scene.add(dome);
  const mn = new THREE.Mesh(new THREE.CylinderGeometry(.7, .9, 20, 10), stone); mn.position.set(cx + 6, 10, cz + 6); scene.add(mn);
  colliders.push({ x0: cx + 5.1, x1: cx + 6.9, z0: cz + 5.1, z1: cz + 6.9 });
  const top = new THREE.Mesh(new THREE.ConeGeometry(1, 3, 10), new THREE.MeshStandardMaterial({ color: 0x6b7f73 })); top.position.set(cx + 6, 21.5, cz + 6); scene.add(top);
  const l = new THREE.PointLight(0x44ff77, 30, 40, 2); l.position.set(cx + 6, 17, cz + 6); scene.add(l);
}

const SPAWN = { l1: [-65, -65], l2: [-13, 39], l3: [13, -13], l4: [79.5, 13] };
const SPAWN_PTS = Object.values(SPAWN);
const nearSpawn = (x, z, r) => SPAWN_PTS.some(p => Math.hypot(x - p[0], z - p[1]) < (r || 7));
const blockCenters = []; for (let i = 0; i < 5; i++) blockCenters.push((i - 2) * STEP);
const lotSpots = []; const mhSpots = []; const mosqueAt = [1, 4]; const SPECIAL = new Set(['0,1', '0,4', '3,0', '4,3']);
for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
  const cx = blockCenters[i], cz = blockCenters[j];
  if (i === mosqueAt[0] && j === mosqueAt[1]) { mosque(cx, cz); continue; }
  if (SPECIAL.has(i + ',' + j)) continue;
  const r = rnd();
  if (r < .09) { // empty lot with junk
    lotSpots.push([cx, cz]);
    for (let k = 0; k < 4; k++) { const jx = cx + rr(-6, 6), jz = cz + rr(-6, 6); if (!nearSpawn(jx, jz)) crate(jx, jz); }
    if (!nearSpawn(cx + 3, cz - 2)) barrel(cx + 3, cz - 2); continue;
  }
  if (r < .55) { if (rnd() < .3) mhSpots.push([cx, cz, rr(0, 6.28)]); else building(cx, cz, 18, 18); }
  else if (r < .8) { building(cx - 5.5, cz, 7.0, 18); building(cx + 5.5, cz, 7.0, 18); }
  else { building(cx, cz - 5.5, 18, 7.0); building(cx, cz + 5.5, 18, 7.0); }
}
// outer wall
const wallMat = new THREE.MeshStandardMaterial({ map: phTex('rough_plaster_brick', 6, 2), color: 0x3a3d44, roughness: 1 });
addBox(0, -HALF - 1, 2 * HALF + 4, 2, wallMat, 14); addBox(0, HALF + 1, 2 * HALF + 4, 2, wallMat, 14);
addBox(-HALF - 1, 0, 2, 2 * HALF, wallMat, 14);
addBox(HALF + 1, (-HALF + (GATE.z - 4)) / 2, 2, GATE.z - 4 + HALF, wallMat, 14);
addBox(HALF + 1, (GATE.z + 4 + HALF) / 2, 2, HALF - GATE.z - 4, wallMat, 14);

// gate (closed until all talismans)
const gateMat = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: .8, metalness: .3 });
function buildGate() {
  const g = new THREE.Group();
  const woodA = new THREE.MeshStandardMaterial({ color: 0x6b4a2c, roughness: .95 });
  const woodB = new THREE.MeshStandardMaterial({ color: 0x5c3f24, roughness: .95 });
  const iron = new THREE.MeshStandardMaterial({ color: 0x2c2c33, metalness: .75, roughness: .5 });
  for (const sz of [-2, 2]) {
    for (let i = 0; i < 8; i++) {
      const pl = new THREE.Mesh(new THREE.BoxGeometry(.3, 7.0, .44), i % 2 ? woodA : woodB);
      pl.position.set(0, 3.55, sz - 1.72 + i * .49); g.add(pl);
    }
    for (const y of [1.0, 3.55, 6.2]) { const band = new THREE.Mesh(new THREE.BoxGeometry(.42, .26, 3.95), iron); band.position.set(0, y, sz); g.add(band); }
    for (let i = 0; i < 9; i++) { const st = new THREE.Mesh(new THREE.SphereGeometry(.075, 8, 6), iron); st.position.set(.22, 1.0 + (i % 3) * 2.6, sz - 1.6 + (i * .42)); g.add(st); }
  }
  const lint = new THREE.Mesh(new THREE.BoxGeometry(1.1, .55, 8.5), new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 1 })); lint.position.set(0, 7.45, 0); g.add(lint);
  const lock = new THREE.Mesh(new THREE.BoxGeometry(.34, .5, .34), iron); lock.position.set(-.34, 3.4, 0); g.add(lock);
  const shackle = new THREE.Mesh(new THREE.TorusGeometry(.11, .03, 6, 12), iron); shackle.position.set(-.34, 3.72, 0); shackle.rotation.y = Math.PI / 2; g.add(shackle);
  g.position.set(HALF + 1, 0, GATE.z); scene.add(g); return g;
}
const gateMesh = buildGate();
const gateCol = { x0: HALF, x1: HALF + 2, z0: GATE.z - 4, z1: GATE.z + 4 }; colliders.push(gateCol);
const gateLight = new THREE.PointLight(0xff3322, 25, 30, 2); gateLight.position.set(HALF - 4, 4, GATE.z); scene.add(gateLight);

// props along streets
for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
  const sx = streetC[i], sz = streetC[j];
  lamp(sx - 4.4, sz - 4.4);
  if (rnd() < .5) lamp(sx + 4.4, sz + 4.4);
}
for (let n = 0; n < 22; n++) {
  const alongX = rnd() < .5; const sc = streetC[(rnd() * 6) | 0]; const t = rr(-68, 68); const off = rr(2.2, 3.4) * (rnd() < .5 ? 1 : -1);
  const x = alongX ? t : sc + off, z = alongX ? sc + off : t;
  if (nearSpawn(x, z, 8)) continue;
  if (rnd() < .45) car(x, z, alongX ? 0 : Math.PI / 2); else if (rnd() < .5) crate(x, z); else barrel(x, z);
}
// ---------- small real props ----------
function clayJar(x, z, sc = 1, y0 = 0) {
  const m = new THREE.MeshStandardMaterial({ color: 0x8a5533, roughness: .95 });
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.3 * sc, .2 * sc, .5 * sc, 12), m); body.position.y = .25 * sc; g.add(body);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.15 * sc, .22 * sc, .2 * sc, 12), m); neck.position.y = .57 * sc; g.add(neck);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.16 * sc, .026 * sc, 6, 12), m); rim.rotation.x = Math.PI / 2; rim.position.y = .68 * sc; g.add(rim);
  g.position.set(x, y0, z); scene.add(g); return g;
}
function sack(x, z, y0 = 0, rot = 0) {
  const m = new THREE.MeshStandardMaterial({ color: 0x9a8a63, roughness: 1 });
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(.3, .36, .72, 9), m); b.position.y = .36; g.add(b);
  const top = new THREE.Mesh(new THREE.SphereGeometry(.3, 9, 6), m); top.scale.y = .5; top.position.y = .72; g.add(top);
  g.position.set(x, y0, z); g.rotation.y = rot; scene.add(g); return g;
}
function pipeRun(x, y, z, len, rotY = 0) {
  const m = new THREE.MeshStandardMaterial({ color: 0x4a4640, metalness: .6, roughness: .6 });
  const p = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, len, 8), m);
  p.rotation.z = Math.PI / 2; p.rotation.y = rotY; p.position.set(x, y, z); scene.add(p);
  for (const t of [-len / 2 + .4, len / 2 - .4]) { const br = new THREE.Mesh(new THREE.TorusGeometry(.1, .03, 6, 10), m); br.position.set(x + Math.cos(rotY) * t, y - .12, z + Math.sin(rotY) * t); br.rotation.y = rotY; scene.add(br); }
  return p;
}
function wallClock(x, y, z, rotY) {
  const g = new THREE.Group();
  const face = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .05, 18), new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: .8 }));
  face.rotation.x = Math.PI / 2; g.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.22, .028, 6, 18), metal); g.add(rim);
  for (const [a, l] of [[0, .13], [Math.PI / 2, .09]]) { const h = new THREE.Mesh(new THREE.BoxGeometry(.012, l, .012), dark); h.position.set(Math.sin(a) * l / 2, Math.cos(a) * l / 2, .035); h.rotation.z = -a; g.add(h); }
  g.position.set(x, y, z); g.rotation.y = rotY; scene.add(g); return g;
}
function teaTray(x, y, z) {
  const g = new THREE.Group();
  const tray = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .03, 16), metal); g.add(tray);
  for (const [dx, dz] of [[-.12, .08], [.12, .08], [0, -.12]]) { const gl = new THREE.Mesh(new THREE.CylinderGeometry(.045, .035, .09, 10), new THREE.MeshStandardMaterial({ color: 0xcfd8dc, roughness: .3 })); gl.position.set(dx, .06, dz); g.add(gl); }
  const pot = new THREE.Mesh(new THREE.SphereGeometry(.11, 12, 8), metal); pot.scale.y = .8; pot.position.set(0, .08, .12); g.add(pot);
  g.position.set(x, y, z); scene.add(g); return g;
}
// ---------- street life: food cart + lanterns + chair ----------
const LANT = [], CART = [];
let texWarm = null, texDark = null;
function glowTex(warm) {
  if (warm && texWarm) return texWarm; if (!warm && texDark) return texDark;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); const gd = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  if (warm) { gd.addColorStop(0, 'rgba(255,214,160,1)'); gd.addColorStop(.35, 'rgba(255,160,70,.55)'); gd.addColorStop(1, 'rgba(255,120,30,0)'); }
  else { gd.addColorStop(0, 'rgba(0,0,0,.85)'); gd.addColorStop(.55, 'rgba(0,0,0,.45)'); gd.addColorStop(1, 'rgba(0,0,0,0)'); }
  x.fillStyle = gd; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); if (warm) texWarm = t; else texDark = t; return t;
}
function foodCart(x, z, rot) {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x54606c, metalness: .35, roughness: .65 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, .9, 1.1), steel); body.position.y = .85; g.add(body);
  const top = new THREE.Mesh(new THREE.BoxGeometry(2.12, .08, 1.22), metal); top.position.y = 1.33; g.add(top);
  for (const sx of [-.72, .72]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .12, 14), new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: .9 })); w.rotation.z = Math.PI / 2; w.position.set(sx, .42, .62); g.add(w); }
  for (const [dx, dz] of [[-.9, -.45], [.9, -.45], [-.9, .45], [.9, .45]]) { const p2 = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 1.5, 6), metal); p2.position.set(dx, 2.05, dz); g.add(p2); }
  const can = new THREE.Mesh(new THREE.BoxGeometry(2.25, .06, 1.3), new THREE.MeshStandardMaterial({ color: 0x8a2a2a, roughness: 1, side: THREE.DoubleSide })); can.position.y = 2.8; g.add(can);
  for (const dx of [-.55, .1, .7]) { const pot = new THREE.Mesh(new THREE.CylinderGeometry(.22, .2, .3, 12), metal); pot.position.set(dx, 1.52, .12); g.add(pot); }
  const gl = new THREE.PointLight(0xffb060, 10, 14, 1.8); gl.position.set(0, 2.05, -.15); g.add(gl);
  const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(.075, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); lampBulb.position.set(0, 2.12, -.1); g.add(lampBulb);
  CART.push({ l: gl, g, ph: rr(0, 6.3) });
  g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
  colliders.push({ x0: x - 1.15, x1: x + 1.15, z0: z - .85, z1: z + .85 });
  return g;
}
function falus(x, y, z, rot) {
  const g = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: 0x6a5424, metalness: .6, roughness: .5 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.16, .22, .5, 8), new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xff9a3c, emissiveIntensity: .9, roughness: .4, transparent: true, opacity: .92 })); g.add(body);
  const capT = new THREE.Mesh(new THREE.ConeGeometry(.2, .18, 8), frame); capT.position.y = .33; g.add(capT);
  const capB = new THREE.Mesh(new THREE.ConeGeometry(.24, .14, 8), frame); capB.rotation.x = Math.PI; capB.position.y = -.31; g.add(capB);
  const l = new THREE.PointLight(0xffb060, 15, 22, 1.55); l.position.y = .05; g.add(l); l.userData.base = 15;
  LANT.push({ l, g, body, ph: rr(0, 6.3) });
  const wire = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 9, 4), new THREE.MeshBasicMaterial({ color: 0x8a8578 })); wire.rotation.z = Math.PI / 2; wire.position.y = .42; g.add(wire);
  const link = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, .3, 4), new THREE.MeshBasicMaterial({ color: 0x8a8578 })); link.position.y = .28; g.add(link);
  g.position.set(x, y, z); g.rotation.y = rot; scene.add(g); return g;
}
function woodChair(x, z, rot) {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(.5, .06, .48), wood); seat.position.y = .45; g.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(.5, .55, .06), wood); back.position.set(0, .74, -.21); g.add(back);
  for (const [dx, dz] of [[-.21, -.2], [.21, -.2], [-.21, .2], [.21, .2]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(.05, .45, .05), wood); l.position.set(dx, .22, dz); g.add(l); }
  g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
  PROPS.push({ m: g });
  return g;
}
// laundry lines across streets (instanced: 2 draw calls instead of 130)
{
  const L = [];
  for (let n = 0; n < 26; n++) { const alongX = rnd() < .5; const sc = streetC[(rnd() * 6) | 0]; const t = rr(-80, 80); const y = rr(5.4, 7.6); L.push({ alongX, sc, t, y }); }
  const lineM = new THREE.InstancedMesh(new THREE.BoxGeometry(8, .02, .02), dark, L.length);
  const clothM = new THREE.InstancedMesh(new THREE.PlaneGeometry(.62, .95), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .95, emissive: 0x24241e, emissiveIntensity: 1 }), L.length * 4);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(1, 1, 1), p3 = new THREE.Vector3(), eu = new THREE.Euler();
  const cols = [0xbdbdab, 0x9c6262, 0x6b7d95, 0xa89a6a]; const cc = new THREE.Color();
  let ci = 0;
  for (let i2 = 0; i2 < L.length; i2++) {
    const l = L[i2];
    p3.set(l.alongX ? l.t : l.sc, l.y, l.alongX ? l.sc : l.t);
    eu.set(0, l.alongX ? 0 : Math.PI / 2, 0); q.setFromEuler(eu);
    m4.compose(p3, q, s3); lineM.setMatrixAt(i2, m4);
    for (let k = 0; k < 4; k++) {
      p3.set(p3.x + (l.alongX ? 0 : 0), l.y - .5, p3.z);
      p3.x = (l.alongX ? l.t : l.sc) + (l.alongX ? 0 : -3 + k * 2);
      p3.z = (l.alongX ? l.sc : l.t) + (l.alongX ? -3 + k * 2 : 0);
      eu.set(0, l.alongX ? Math.PI / 2 : 0, 0); q.setFromEuler(eu);
      m4.compose(p3, q, s3); clothM.setMatrixAt(ci, m4);
      cc.setHex(cols[k % 3]); clothM.setColorAt(ci, cc); ci++;
    }
  }
  lineM.instanceMatrix.needsUpdate = true; clothM.instanceMatrix.needsUpdate = true; if (clothM.instanceColor) clothM.instanceColor.needsUpdate = true;
  scene.add(lineM); scene.add(clothM);
}
// street life: carts, lanterns, chairs
{ for (const [ax, az] of [[-7, 7], [45, 19], [-33, -7], [19, -33]]) { let done = false; for (let k = 0; k < 50 && !done; k++) { const a = k * 2.399, rad = 1.6 + k * .4; const x = ax + Math.cos(a) * rad, z = az + Math.sin(a) * rad; if (safeFree(x, z)) { foodCart(x, z, rr(0, 3.1)); done = true; } } } }
for (const [lx, lz, ly] of [[-13, 13, 3.1], [13, 13, 3.1], [39, 13, 3.1], [-13, -13, 3.1]]) falus(lx, ly, lz, rr(0, 3));
woodChair(22.2, -50.6, 1.2); woodChair(-49.2, -22.6, -0.6);
// stars + moon
{ const g = new THREE.BufferGeometry(); const p = []; for (let i = 0; i < 700; i++) { const a = rnd() * Math.PI * 2, e = rr(.1, 1.4); p.push(Math.cos(a) * Math.cos(e) * 300, Math.sin(e) * 300, Math.sin(a) * Math.cos(e) * 300); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xbbc8ff, size: 1.2, fog: false }))); }
const moon = new THREE.Mesh(new THREE.SphereGeometry(10, 20, 12), new THREE.MeshBasicMaterial({ color: 0xe8e4d0, fog: false })); moon.position.set(-120, 160, -200); scene.add(moon);
const moonLight = new THREE.DirectionalLight(0x7f9be0, .4); moonLight.position.set(-120, 160, -200); scene.add(moonLight);
const hemiL = new THREE.HemisphereLight(0x2a3a5c, 0x141010, .34); scene.add(hemiL);

// lamp light pool
const pool = []; for (let i = 0; i < 5; i++) { const l = new THREE.PointLight(0xdbe6ff, 0, 26, 2); scene.add(l); pool.push(l); }

// flashlight
const flash = new THREE.SpotLight(0xfff2d6, 210, 70, .62, .5, 1.2);
flash.castShadow = true; flash.shadow.mapSize.set(isTouch ? 512 : 1024, isTouch ? 512 : 1024); flash.shadow.bias = -0.0004; flash.shadow.camera.near = .3; flash.shadow.camera.far = 50;
camera.add(flash); flash.position.set(.38, -.28, .1); camera.add(flash.target); flash.target.position.set(.25, -.3, -5);
let flashOn = true;

function faceTex() { const [c, x] = cv(128, 160); const g = x.createRadialGradient(64, 80, 10, 64, 80, 80); g.addColorStop(0, '#c9c2b2'); g.addColorStop(1, '#6f6a60'); x.fillStyle = g; x.fillRect(0, 0, 128, 160); noise(x, 128, 160, 1500, .25);
  x.fillStyle = '#050403'; x.beginPath(); x.ellipse(42, 62, 19, 26, -.15, 0, 7); x.fill(); x.beginPath(); x.ellipse(86, 62, 19, 26, .15, 0, 7); x.fill();
  for (const ex of [42, 86]) { const gg = x.createRadialGradient(ex, 64, 1, ex, 64, 14); gg.addColorStop(0, '#fff'); gg.addColorStop(.5, 'rgba(255,255,255,.95)'); gg.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gg; x.beginPath(); x.arc(ex, 64, 14, 0, 7); x.fill(); }
  x.fillStyle = '#030202'; x.beginPath(); x.ellipse(64, 124, 20, 30, 0, 0, 7); x.fill(); x.fillStyle = '#bbb'; for (let i = 0; i < 6; i++) x.fillRect(48 + i * 6, 96, 4, 7);
  x.strokeStyle = 'rgba(40,10,10,.6)'; x.lineWidth = 1.5; for (let i = 0; i < 8; i++) { x.beginPath(); let px = rr(10, 118), py = rr(10, 150); x.moveTo(px, py); for (let k = 0; k < 5; k++) { px += rr(-12, 12); py += rr(-12, 12); x.lineTo(px, py); } x.stroke(); }
  x.fillStyle = 'rgba(120,0,0,.5)'; x.fillRect(40, 85, 3, 40); x.fillRect(86, 85, 3, 55); x.globalCompositeOperation = 'destination-in'; x.fillStyle = '#000'; x.beginPath(); x.ellipse(64, 80, 58, 76, 0, 0, 7); x.fill(); return tex(c); }
const faceMat = new THREE.MeshBasicMaterial({ map: faceTex(), transparent: true, alphaTest: .5 });

function dressUp(g, headY, sc) { const tm = new THREE.MeshStandardMaterial({ color: 0x9c8c6a, roughness: 1, emissive: 0x1a1608 }); const t = new THREE.Mesh(new THREE.SphereGeometry(.2 * sc, 14, 10, 0, 6.3, 0, 1.9), tm); t.position.set(0, headY + .06 * sc, -.01 * sc); t.scale.y = .8; g.add(t); for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.19 * sc, .04 * sc, 6, 14), tm); r.rotation.x = Math.PI / 2 + (i - 1) * .25; r.position.set(0, headY + (.06 + i * .04) * sc, 0); g.add(r); } const hr = new THREE.Mesh(new THREE.CylinderGeometry(.2 * sc, .32 * sc, 1.3 * sc, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0x030303, roughness: 1, side: THREE.DoubleSide })); hr.position.set(0, headY - .6 * sc, -.08 * sc); g.add(hr); for (const sd of [-1, 1]) for (let k = 0; k < 3; k++) { const c = new THREE.Mesh(new THREE.ConeGeometry(.012 * sc, .12 * sc, 4), new THREE.MeshStandardMaterial({ color: 0x1c1a16 })); c.position.set(sd * (.32 * sc * (headY > 2.5 ? 1.5 : 1) + (k - 1) * .03), headY * .5, .55 * sc); c.rotation.x = Math.PI / 2; g.add(c); } }

// ---------- enemy ----------
const ghost = new THREE.Group();
{
  const skin = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.35, .6, 2.6, 10), skin); body.position.y = 1.5; ghost.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.34, 12, 10), skin); head.position.y = 3.05; head.scale.y = 1.3; ghost.add(head);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(.06, .05, 2.4, 6), skin); arm.position.set(s * .55, 1.7, .15); arm.rotation.z = s * .12; arm.rotation.x = -.25; ghost.add(arm); (ghost.userData.arms = ghost.userData.arms || []).push(arm);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.06, 6, 6), new THREE.MeshBasicMaterial({ color: 0xff2a1a })); eye.position.set(s * .13, 3.1, .3); ghost.add(eye);
  }
  const el = new THREE.PointLight(0xff2010, 3, 9, 2); el.position.set(0, 3.1, .6); ghost.add(el);
  const veil = new THREE.Mesh(new THREE.ConeGeometry(.9, 2.2, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0x070707, roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: .9 })); veil.position.y = 1.1; veil.rotation.x = Math.PI; ghost.add(veil);
}
{ ghost.traverse(o => { if (o.isMesh && o.material && o.material.color && o.material.color.getHex() === 0x050505) o.material = new THREE.MeshStandardMaterial({ color: 0x6f6858, roughness: 1, emissive: 0x0d0c08 }); }); const fp = new THREE.Mesh(new THREE.PlaneGeometry(.62, .78), faceMat); fp.position.set(0, 3.08, .32); ghost.add(fp); dressUp(ghost, 3.05, 1.9); }
scene.add(ghost);

// ---------- Dedra car model (CC-BY-4.0) ----------
new GLTFLoader().load('car/car.gltf', g => {
  const proto = g.scene;
  proto.traverse(m => { if (m.isMesh && m.material) { m.material.metalness = 0; m.material.roughness = .85; m.castShadow = true; } });
  const box = new THREE.Box3().setFromObject(proto); const size = box.getSize(new THREE.Vector3());
  const sc = 4.3 / Math.max(size.x, size.z);
  for (const sp of carSpots) {
    const w = new THREE.Group(); const inst = proto.clone();
    const inner = new THREE.Group(); inner.add(inst);
    inst.scale.setScalar(sc);
    const b2 = new THREE.Box3().setFromObject(inst); const sz = b2.getSize(new THREE.Vector3());
    if (sz.z > sz.x) inst.rotation.y = Math.PI / 2;
    const b3 = new THREE.Box3().setFromObject(inner);
    const c0 = b3.getCenter(new THREE.Vector3());
    inst.position.x -= c0.x; inst.position.z -= c0.z; inst.position.y -= b3.min.y;
    w.add(inner); w.position.set(sp.x, 0, sp.z); w.rotation.y = sp.rot;
    scene.add(w);
  }
  // hide procedural car bodies once the real model is in
  for (const g2 of procCars) g2.visible = false;
}, undefined, e => console.log('car gltf failed', e));
kkProps();
loadProps2();

// ---------- user-sent Sketchfab props (CC-BY): room, dumpster, kiosk, Moroccan house ----------
function placeGLB(url, target, spots, collideHW) {
  new GLTFLoader().load(url, g => {
    const proto = g.scene;
    proto.traverse(m => { if (m.isMesh && m.material) { m.material.metalness = Math.min(m.material.metalness || 0, .3); m.castShadow = true; } });
    const box = new THREE.Box3().setFromObject(proto); const size = box.getSize(new THREE.Vector3());
    const sc = target / Math.max(size.x, size.z);
    for (const sp of spots) {
      const w = new THREE.Group(); const inner = new THREE.Group();
      const inst = proto.clone(); inner.add(inst);
      inst.scale.setScalar(sc);
      const b3 = new THREE.Box3().setFromObject(inner); const c0 = b3.getCenter(new THREE.Vector3());
      inst.position.x -= c0.x; inst.position.z -= c0.z; inst.position.y -= b3.min.y + .04;
      w.add(inner); w.position.set(sp[0], 0, sp[1]); w.rotation.y = sp[2] || 0;
      scene.add(w);
      if (collideHW) { const hw = collideHW[0], hd = collideHW[1]; colliders.push({ x0: sp[0] - hw, x1: sp[0] + hw, z0: sp[1] - hd, z1: sp[1] + hd }); }
    }
  }, undefined, e => console.log('prop2 failed', url));
}
function loadProps2() {
  // dumpsters on street edges
  placeGLB('dumpster/scene.gltf', 2.5, [[-10, -30, 1.57], [36, 8, 0], [62, 62, 0], [-62, 20, 1.57]], [1.2, 1.2]);
  // coffee kiosks: near start crossing and outside the cemetery gate
  placeGLB('kiosk/scene.gltf', 3, [[-62, -61.5, .8], [46, 42.5, 2.6]], [1.5, .9]);
  // abandoned brick room + Moroccan house on empty junk lots
  const lots = lotSpots.length ? lotSpots : [[-52, -78]];
  placeGLB('room/scene.gltf', 10, [[lots[lots.length - 1][0], lots[lots.length - 1][1], 0]], null);
  const mhAll = mhSpots.slice(0, 6);
  if (lots.length) mhAll.push([lots[0][0], lots[0][1], .4]);
  placeGLB('mhouse/scene.gltf', 14, mhAll, [6, 5.5]);
}

// ---------- KayKit CC0 props: graveyard dressing + house/school furniture ----------
function kkProps() {
  const L = new GLTFLoader();
  const defs = [];
  const K = n => 'kk/' + n + '.gltf';
  const graves = [[44, 20, .1], [50, 20, -.15], [56, 20, .2], [62, 20, 0], [44, 26, -.1], [50, 26, .15], [56, 26, 0], [62, 26, .1]];
  defs.push({ u: K('grave_A'), s: 1.5, spots: graves.slice(0, 3) });
  defs.push({ u: K('grave_B'), s: 1.5, spots: graves.slice(3, 6) });
  defs.push({ u: K('gravestone'), s: 1.5, spots: [graves[6]] });
  defs.push({ u: K('gravemarker_A'), s: 1.5, spots: [graves[7]] });
  defs.push({ u: K('gravemarker_B'), s: 1.5, spots: [[47, 32, .3]] });
  defs.push({ u: K('grave_A_destroyed'), s: 1.5, spots: [[60, 31, .8]] });
  defs.push({ u: K('crypt'), s: 1.3, spots: [[58, 17, 3.14]] });
  defs.push({ u: K('coffin'), s: 1.3, spots: [[44.5, 34, .5]] });
  defs.push({ u: K('shrine_candles'), s: 1.2, spots: [[55, 34, -.4]] });
  defs.push({ u: K('candle_triple'), s: 1.2, spots: [[46, 34, 0]] });
  defs.push({ u: K('ribcage'), s: 1.2, spots: [[52, 22, 1.1]] });
  defs.push({ u: K('bone_A'), s: 1.2, spots: [[49, 30, .4], [58, 24, 2.2]] });
  defs.push({ u: K('skull'), s: 1.2, spots: [[51, 37.5, .2]] });
  defs.push({ u: K('lantern_standing'), s: 1.2, spots: [[50, 36.5, 0]] });
  defs.push({ u: K('pumpkin_orange_jackolantern'), s: 1.2, spots: [[54, 37.6, -.3]] });
  defs.push({ u: K('tree_dead_large'), s: 1.2, spots: [[42, 16, .3]] });
  defs.push({ u: K('tree_dead_medium'), s: 1.2, spots: [[63, 34, 1.2]] });
  defs.push({ u: K('tree_dead_small'), s: 1.2, spots: [[48, 15.5, 2]] });
  defs.push({ u: K('arch_gate'), s: 1.4, spots: [[52, 39.2, 0]] });
  const fA = [], fB = [];
  for (let i = 0; i < 11; i++) { fA.push([43 + i * 2, 39.2, 0]); fB.push([43 + i * 2, 12.8, 0]); }
  defs.push({ u: K('fence'), s: 1.4, spots: fA });
  defs.push({ u: K('fence'), s: 1.4, spots: fB });
  defs.push({ u: K('fence_pillar'), s: 1.4, spots: [[41.4, 39.2, 0], [62.9, 39.2, 0], [41.4, 12.8, 0], [62.9, 12.8, 0]] });
  const F = n => 'kf/' + n + '.gltf';
  // house H2 interior (26,-52)
  defs.push({ u: F('rug_rectangle_A'), s: 1.6, y: .13, spots: [[25, -53.5, 0]] });
  defs.push({ u: F('armchair'), s: 1.3, y: .13, spots: [[22.5, -55.5, .8]] });
  defs.push({ u: F('table_medium'), s: 1.3, y: .13, spots: [[25, -55, 0]] });
  defs.push({ u: F('book_set'), s: 1.1, y: .92, spots: [[25, -55, .3]] });
  defs.push({ u: F('chair_A_wood'), s: 1.3, y: .13, spots: [[27.5, -54.5, -1.8]] });
  defs.push({ u: F('shelf_B_large'), s: 1.3, y: .13, spots: [[30.5, -56.5, 3.14]] });
  defs.push({ u: F('lamp_standing'), s: 1.3, y: .13, spots: [[21.5, -48.5, 0]] });
  defs.push({ u: F('pictureframe_medium'), s: 1.2, y: 1.6, spots: [[26, -56.8, 0]] });
  // house H1 interior (-78,52)
  defs.push({ u: F('couch'), s: 1.3, y: .13, spots: [[-55, 49.5, .9]] });
  defs.push({ u: F('cabinet_medium'), s: 1.3, y: .13, spots: [[-48, 48.5, 2.2]] });
  defs.push({ u: F('rug_rectangle_A'), s: 1.6, y: .13, spots: [[-52, 51, .3]] });
  defs.push({ u: F('chair_A_wood'), s: 1.3, y: .13, spots: [[-49.5, 53.5, -2.4]] });
  defs.push({ u: F('lamp_standing'), s: 1.3, y: .13, spots: [[-56, 55.5, 0]] });
  // school desks (26,91)
  const dk = [];
  [[-56, -30], [-52, -30], [-48, -30], [-56, -23], [-52, -23], [-48, -23]].forEach(([x, z]) => dk.push([x, z, 0]));
  defs.push({ u: F('table_medium'), s: 1.2, y: .13, spots: dk });
  defs.push({ u: F('chair_A_wood'), s: 1.2, y: .13, spots: [[-56, -28, 3.14], [-52, -28, 3.14], [-48, -28, 3.1], [-52, -21, 3.2]] });
  defs.push({ u: F('pictureframe_medium'), s: 1.2, y: 1.7, spots: [[-52, -32.8, 0]] });
  defs.forEach(d => L.load(d.u, g => {
    d.spots.forEach(sp => {
      const m2 = g.scene.clone(true);
      m2.position.set(sp[0], d.y || 0, sp[1]);
      m2.rotation.y = sp[2] || 0;
      m2.scale.setScalar(d.s || 1);
      scene.add(m2);
    });
  }, undefined, e => console.log('kk prop failed', d.u)));
}

// ---------- enterable places ----------
function plasterTex(col) { const [c, x] = cv(256, 256); x.fillStyle = col; x.fillRect(0, 0, 256, 256); noise(x, 256, 256, 5000, .18); for (let i = 0; i < 12; i++) { const g = x.createRadialGradient(0, 0, 2, 0, 0, rr(20, 60)); g.addColorStop(0, 'rgba(40,30,15,.45)'); g.addColorStop(1, 'rgba(40,30,15,0)'); x.save(); x.translate(Math.random() * 256, Math.random() * 256); x.fillStyle = g; x.fillRect(-70, -70, 140, 140); x.restore(); } return tex(c, 3, 1); }
function floorTexF(a, b) { const [c, x] = cv(256, 256); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? a : b; x.fillRect(i * 32, j * 32, 32, 32); } noise(x, 256, 256, 4000, .25); x.strokeStyle = 'rgba(0,0,0,.4)'; for (let i = 0; i < 8; i++) { x.strokeRect(i * 32, 0, 1, 256); x.strokeRect(0, i * 32, 256, 1); } return tex(c, 6, 6); }
function photoTex(url, rx, ry) { const t = new THREE.TextureLoader().load(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; return t; }
function phTex(name, rx = 1, ry = 1) { return photoTex('tex/' + name + '.jpg', rx, ry); }
function dirtTex() { return phTex('dirt', 6, 6); }
function dirtTexOld() { const [c, x] = cv(256, 256); x.fillStyle = '#2b2a1c'; x.fillRect(0, 0, 256, 256); noise(x, 256, 256, 9000, .3); for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(${30 + Math.random() * 30},${50 + Math.random() * 40},20,.5)`; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 5); } return tex(c, 8, 8); }
const plasters = {
  school: new THREE.MeshStandardMaterial({ map: phTex('concrete_wall_006', 3, 1), color: 0x9a9a86, roughness: 1 }),
  ruin: new THREE.MeshStandardMaterial({ map: phTex('rough_plaster_brick', 3, 1), color: 0x8e897c, roughness: 1 }),
  house: new THREE.MeshStandardMaterial({ map: phTex('painted_plaster_wall', 3, 1), color: 0xa89572, roughness: 1 }),
  stone: new THREE.MeshStandardMaterial({ map: phTex('preconcrete_wall_001', 3, 1), color: 0x8e8c84, roughness: 1 })
};
function floorPlane(cx, cz, w, d, mat, y = .03) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat); m.rotation.x = -Math.PI / 2; m.position.set(cx, y, cz); m.receiveShadow = true; scene.add(m); }
// wall along a side with door gaps: side n(-z) s(+z) w(-x) e(+x); doors: [{p:offset along wall, w:width}]
function wallSide(cx, cz, w, d, h, mat, side, doors = [], t = .4, ceilY = 0) {
  const alongX = side === 'n' || side === 's'; const len = alongX ? w : d; const fx = side === 'e' ? cx + w / 2 : side === 'w' ? cx - w / 2 : cx; const fz = side === 's' ? cz + d / 2 : side === 'n' ? cz - d / 2 : cz;
  const segs = []; let cur = -len / 2; for (const dr of doors.slice().sort((a, b) => a.p - b.p)) { segs.push([cur, dr.p - dr.w / 2]); cur = dr.p + dr.w / 2; } segs.push([cur, len / 2]);
  for (const [a, b] of segs) if (b - a > .05) { const l = b - a, o = (a + b) / 2; if (alongX) addBox(fx + o, fz, l, t, mat, h); else addBox(fx, fz + o, t, l, mat, h); }
  for (const dr of doors) { const l = dr.w; if (alongX) addBox(fx + dr.p, fz, l, t, mat, h - 2.6, 2.6, false); else addBox(fx, fz + dr.p, t, l, mat, h - 2.6, 2.6, false); }
}
function shell(cx, cz, w, d, h, mat, doors, roof = true, ceilMat) { for (const s of ['n', 's', 'e', 'w']) wallSide(cx, cz, w, d, h, mat, s, doors[s] || []); if (roof) { const r = new THREE.Mesh(new THREE.BoxGeometry(w + .6, .4, d + .6), roofMat); r.position.set(cx, h + .2, cz); scene.add(r); } }
function ilamp(x, y, z, on = true) { lamps.push({ x, y, z, on, bulb: { visible: true }, t: rnd() * 10 }); }
const doors = [];
function door(x, z, rot, open = .9) {
  const piv = new THREE.Group(); piv.position.set(x, 0, z); piv.rotation.y = rot + open * .3; piv.userData.base = rot; scene.add(piv);
  const g = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.5, .08), wood); g.geometry.translate(.5, 1.25, 0); piv.add(g);
  doors.push({ piv, x, z, open, a: open * .3, snd: 0 });
}
function doorTick(dt) {
  for (const d of doors) {
    const dist = Math.hypot(d.x - S.pos.x, d.z - S.pos.z);
    const want = dist < 4.2 ? d.open : d.open * .3;
    const prev = d.a;
    d.a += (want - d.a) * Math.min(1, dt * (dist < 4.2 ? 3.4 : 1.4));
    d.piv.rotation.y = d.piv.userData.base + d.a;
    d.snd -= dt;
    if (Math.abs(d.a - prev) > .003 && d.snd <= 0 && dist < 14 && AC) { d.snd = 1.6; sfxDoor(want > d.a); }
  }
}
const TVS = [];
function tvSet(x, z, rot) {
  const g = new THREE.Group();
  const wt = new THREE.MeshStandardMaterial({ map: phTex('wood_planks', 1, 1), color: 0x8a6a46, roughness: .9 });
  const top = new THREE.Mesh(new THREE.BoxGeometry(.94, .06, .6), wt); top.position.y = .5; g.add(top);
  for (const sx of [-.4, .4]) for (const sz of [-.24, .24]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.03, .025, .5, 6), wt); l.position.set(sx, .25, sz); g.add(l); }
  const body = new THREE.Mesh(new THREE.BoxGeometry(.64, .52, .44), new THREE.MeshStandardMaterial({ color: 0x2b2824, roughness: .8 })); body.position.y = .8; g.add(body);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.47, .35), new THREE.MeshStandardMaterial({ color: 0x090b0e, roughness: .22, metalness: .35, emissive: 0x04070a }));
  scr.position.set(0, .8, .226); g.add(scr); TVS.push({ scr, g });
  for (const i of [-1, 1]) { const k = new THREE.Mesh(new THREE.CylinderGeometry(.028, .028, .03, 8), metal); k.rotation.x = Math.PI / 2; k.position.set(.2 + i * .055, .68, .226); g.add(k); }
  for (const sd of [-1, 1]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .36, 4), metal); a.position.set(sd * .09, 1.13, -.02); a.rotation.z = sd * .55; g.add(a); }
  g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
  colliders.push({ x0: x - .5, x1: x + .5, z0: z - .35, z1: z + .35 });
  return g;
}
function desk(x, z, rot = 0) {
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.BoxGeometry(1.1, .06, .6), wood); t.position.y = .75; g.add(t);
  for (const [dx, dz] of [[-.5, -.25], [.5, -.25], [-.5, .25], [.5, .25]]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(.07, .75, .07), metal); l.position.set(dx, .37, dz); g.add(l);
    const f = new THREE.Mesh(new THREE.BoxGeometry(.1, .03, .1), metal); f.position.set(dx, .015, dz); g.add(f);
  }
  const sb = new THREE.Mesh(new THREE.BoxGeometry(1.0, .04, .04), metal); sb.position.set(0, .18, -.25); g.add(sb);
  g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
  colliders.push({ x0: x - .55, x1: x + .55, z0: z - .3, z1: z + .3 });
}
function board(x, y, z, rot, w, h, col, label) { const [c, ctx] = cv(512, 256); ctx.fillStyle = col; ctx.fillRect(0, 0, 512, 256); noise(ctx, 512, 256, 3000, .2); if (label) { ctx.fillStyle = 'rgba(235,235,225,.85)'; ctx.font = 'bold 44px Tahoma'; ctx.textAlign = 'center'; ctx.direction = 'rtl'; label.split('\n').forEach((l, i) => ctx.fillText(l, 256, 80 + i * 64)); } const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex(c), roughness: 1 })); m.position.set(x, y, z); m.rotation.y = rot; scene.add(m); return m; }
const bedSpots = [];
function bed(x, z, rot) {
  bedSpots.push({ x, z });
  const g = new THREE.Group();
  for (const sx of [-.46, .46]) for (const sz of [-.95, .95]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.045, .035, .28, 8), wood); l.position.set(sx, .14, sz); g.add(l); }
  const fr = new THREE.Mesh(new THREE.BoxGeometry(1.08, .16, 2.06), wood); fr.position.y = .34; g.add(fr);
  const mt = new THREE.Mesh(new THREE.BoxGeometry(1.0, .26, 1.96), new THREE.MeshStandardMaterial({ color: 0x6b5a4a, roughness: 1 })); mt.position.y = .55; g.add(mt);
  const bl = new THREE.Mesh(new THREE.BoxGeometry(1.04, .13, 1.32), new THREE.MeshStandardMaterial({ color: 0x453b4e, roughness: 1 })); bl.position.set(0, .72, .34); bl.rotation.x = .02; g.add(bl);
  for (const sx of [-.24, .24]) { const p = new THREE.Mesh(new THREE.SphereGeometry(.22, 10, 8), new THREE.MeshStandardMaterial({ color: 0xb9b2a2, roughness: 1 })); p.scale.set(1, .48, .78); p.position.set(sx, .72, -.76); g.add(p); }
  const hb = new THREE.Mesh(new THREE.BoxGeometry(1.14, .92, .1), wood); hb.position.set(0, .76, -1.04); g.add(hb);
  const hc = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1.14, 8), wood); hc.rotation.z = Math.PI / 2; hc.position.set(0, 1.22, -1.04); g.add(hc);
  g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
  const c = Math.abs(Math.sin(rot)) > .5; colliders.push({ x0: x - (c ? 1.05 : .55), x1: x + (c ? 1.05 : .55), z0: z - (c ? .55 : 1.05), z1: z + (c ? .55 : 1.05) });
}
function tomb(x, z, rot) { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(.7, rr(.8, 1.4), .18), plasters.stone); b.position.y = b.geometry.parameters.height / 2; g.add(b); const base = new THREE.Mesh(new THREE.BoxGeometry(.8, .25, 1.8), plasters.stone); base.position.set(0, .12, .9); g.add(base); g.position.set(x, 0, z); g.rotation.y = rot; g.rotation.z = rr(-.08, .08); scene.add(g); colliders.push({ x0: x - .4, x1: x + .4, z0: z - .3, z1: z + .3 }); }
function deadTree(x, z) { const m = new THREE.MeshStandardMaterial({ color: 0x1a140e, roughness: 1 }); const t = new THREE.Mesh(new THREE.CylinderGeometry(.15, .3, 5, 6), m); t.position.set(x, 2.5, z); scene.add(t); for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(.03, .08, 2.2, 5), m); const a = rnd() * 6.28; b.position.set(x + Math.cos(a) * .8, 4 + rnd() * 1.2, z + Math.sin(a) * .8); b.rotation.set(Math.sin(a) * 1, 0, -Math.cos(a) * 1); scene.add(b); } colliders.push({ x0: x - .3, x1: x + .3, z0: z - .3, z1: z + .3 }); }

// --- mirrors (planar reflection + wipeable fog) ---
const mirrors = []; const virtCam = new THREE.PerspectiveCamera();
const avatar = new THREE.Group(); { const sk = new THREE.MeshStandardMaterial({ color: 0xd2b49a, roughness: .8 }); const cl = new THREE.MeshStandardMaterial({ color: 0x2a3a4a, roughness: 1 }); const b = new THREE.Mesh(new THREE.CylinderGeometry(.22, .26, .8, 10), cl); b.position.y = 1.15; avatar.add(b); const lg = new THREE.Mesh(new THREE.CylinderGeometry(.2, .17, .8, 10), new THREE.MeshStandardMaterial({ color: 0x1a1a22 })); lg.position.y = .4; avatar.add(lg); const h = new THREE.Mesh(new THREE.SphereGeometry(.16, 14, 12), sk); h.position.y = 1.78; h.scale.y = 1.15; avatar.add(h); const hair = new THREE.Mesh(new THREE.SphereGeometry(.17, 14, 8, 0, 6.3, 0, 1.3), new THREE.MeshStandardMaterial({ color: 0x0a0a0a })); hair.position.y = 1.8; avatar.add(hair); for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.02, 6, 6), dark); e.position.set(s * .06, 1.8, .14); avatar.add(e); const a = new THREE.Mesh(new THREE.CylinderGeometry(.05, .045, .7, 6), cl); a.position.set(s * .3, 1.2, .1); a.rotation.x = -.5; avatar.add(a); } avatar.visible = false; scene.add(avatar); }
const mGhost = ghost.clone(); mGhost.traverse(o => { if (o.isLight) o.intensity = 0; }); const _lights = []; mGhost.traverse(o => { if (o.isLight) _lights.push(o); }); _lights.forEach(o => o.parent.remove(o)); mGhost.visible = false; scene.add(mGhost);

// ---------- user-provided ghost model (ghost.glb) ----------
function autoRig(root) {
  root.updateMatrixWorld(true);
  let src = null;
  root.traverse(m => { if (m.isMesh && !src) src = m; });
  if (!src) return null;
  const geo = src.geometry.clone();
  geo.applyMatrix4(src.matrixWorld);
  const posA = geo.attributes.position;
  const n = posA.count;
  // joints in raw model space (bbox y -0.5..0.5)
  const J = {
    hips: [0, -0.05, 0], legL: [-0.09, -0.05, 0], legL2: [-0.10, -0.28, 0], legR: [0.09, -0.05, 0], legR2: [0.10, -0.28, 0],
    spine: [0, 0.12, 0], chest: [0, 0.24, 0], head: [0, 0.36, 0],
    armL: [-0.15, 0.24, 0.04], armL2: [-0.20, 0.15, 0.19], armR: [0.15, 0.24, 0.04], armR2: [0.20, 0.15, 0.19]
  };
  const SEG = [
    [0, [0, -0.12, 0], [0, 0.02, 0]],
    [1, [-0.09, -0.05, 0], [-0.10, -0.28, 0]],
    [2, [-0.10, -0.28, 0], [-0.11, -0.5, -0.02]],
    [3, [0.09, -0.05, 0], [0.10, -0.28, 0]],
    [4, [0.10, -0.28, 0], [0.11, -0.5, -0.02]],
    [5, [0, 0.02, 0], [0, 0.17, 0]],
    [6, [0, 0.17, 0], [0, 0.29, 0]],
    [7, [0, 0.30, 0], [0, 0.5, 0]],
    [8, [-0.15, 0.24, 0.04], [-0.20, 0.15, 0.19]],
    [9, [-0.20, 0.15, 0.19], [-0.26, 0.05, 0.34]],
    [10, [0.15, 0.24, 0.04], [0.20, 0.15, 0.19]],
    [11, [0.20, 0.15, 0.19], [0.26, 0.05, 0.34]],
  ];
  function dSeg(px, py, pz, a, b) {
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const l2 = abx * abx + aby * aby + abz * abz || 1e-9;
    let t = ((px - a[0]) * abx + (py - a[1]) * aby + (pz - a[2]) * abz) / l2;
    t = Math.max(0, Math.min(1, t));
    const dx = px - (a[0] + abx * t), dy = py - (a[1] + aby * t), dz = pz - (a[2] + abz * t);
    return dx * dx + dy * dy + dz * dz;
  }
  const si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const ws = new Float64Array(SEG.length);
  for (let i = 0; i < n; i++) {
    const px = posA.getX(i), py = posA.getY(i), pz = posA.getZ(i);
    let b1 = -1, b2 = -1, w1 = 0, w2 = 0;
    for (const [bi, a, b] of SEG) {
      const d2 = dSeg(px, py, pz, a, b);
      const w = 1 / Math.pow(d2 + 1e-4, 3);
      if (w > w1) { w2 = w1; b2 = b1; w1 = w; b1 = bi; }
      else if (w > w2) { w2 = w; b2 = bi; }
    }
    const tot = w1 + w2 || 1;
    si[i * 4] = b1; si[i * 4 + 1] = b2 < 0 ? b1 : b2;
    sw[i * 4] = w1 / tot; sw[i * 4 + 1] = b2 < 0 ? 0 : w2 / tot;
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  const mk = (name, par) => { const b = new THREE.Bone(); b.name = name; const jp = J[name]; const pp = par ? J[par.name] : [0, 0, 0]; b.position.set(jp[0] - pp[0], jp[1] - pp[1], jp[2] - pp[2]); if (par) par.add(b); return b; };
  const hips = mk('hips', null);
  const legL = mk('legL', hips), legL2 = mk('legL2', legL), legR = mk('legR', hips), legR2 = mk('legR2', legR);
  const spine = mk('spine', hips), chest = mk('chest', spine);
  const head = mk('head', chest), armL = mk('armL', chest), armL2 = mk('armL2', armL), armR = mk('armR', chest), armR2 = mk('armR2', armR);
  const sm = new THREE.SkinnedMesh(geo, src.material);
  sm.castShadow = true; sm.frustumCulled = false;
  sm.add(hips);
  sm.updateMatrixWorld(true);
  sm.bind(new THREE.Skeleton([hips, legL, legL2, legR, legR2, spine, chest, head, armL, armL2, armR, armR2]));
  const G = new THREE.Group();
  G.add(sm);
  G.userData.bones = { hips, legL, legL2, legR, legR2, spine, chest, head, armL, armL2, armR, armR2 };
  return G;
}
let ghostModel = null;
function prepGhostModel(o) {
  o.traverse(m => { if (m.isMesh && m.material) { m.castShadow = true; m.material.metalness = 0; m.material.roughness = 1; m.material.emissive = new THREE.Color(0x000000); if (m.material.color) m.material.color.multiplyScalar(.42); if (m.material.map) m.material.map.colorSpace = THREE.SRGBColorSpace; } });
  const b = new THREE.Box3().setFromObject(o); const h = b.max.y - b.min.y; const s = 2.65 / h;
  o.scale.setScalar(s); o.position.y = -b.min.y * s;
  return o;
}
let eyeGlowTex = null;
function eyeGlowTexture() { if (eyeGlowTex) return eyeGlowTex; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gd = x.createRadialGradient(32, 32, 0, 32, 32, 32); gd.addColorStop(0, 'rgba(255,70,35,1)'); gd.addColorStop(.32, 'rgba(255,40,18,.6)'); gd.addColorStop(1, 'rgba(255,0,0,0)'); x.fillStyle = gd; x.fillRect(0, 0, 64, 64); eyeGlowTex = new THREE.CanvasTexture(c); return eyeGlowTex; }
function addGhostEyes(g) { for (const sx of [-1, 1]) { const eye = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2a12 })); eye.position.set(sx * .15, 2.3, .3); g.add(eye); } }
function normGhostRoot(o) {
  const b = new THREE.Box3().setFromObject(o); const h = Math.max(1e-4, b.max.y - b.min.y);
  o.scale.setScalar(1 / h); o.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(o); const c = b2.getCenter(new THREE.Vector3());
  o.position.x -= c.x; o.position.y -= c.y; o.position.z -= c.z; o.updateMatrixWorld(true);
  return o;
}
new GLTFLoader().load('creature.glb', g => {
  ghostModel = normGhostRoot(g.scene);
  [...ghost.children].forEach(c => { if (!c.isLight) ghost.remove(c); });
  ghost.traverse(o => { if (o.isLight) o.position.set(0, 2.35, .7); });
  let rigged = null;
  try { rigged = autoRig(ghostModel); } catch (e) { console.log('autorig failed', e); }
  ghost.add(prepGhostModel(rigged || ghostModel)); addGhostEyes(ghost);
  if (rigged) ghost.userData.bones = rigged.userData.bones;
  [...mGhost.children].forEach(c => { if (!c.isLight) mGhost.remove(c); });
  mGhost.add(prepGhostModel(ghostModel.clone())); addGhostEyes(mGhost);
}, undefined, e => console.log('creature.glb failed, procedural fallback', e));
// ---------- figures walking in the street (user-provided models, procedurally rigged) ----------
function unitize(o) {
  const b0 = new THREE.Box3().setFromObject(o); const s0 = b0.getSize(new THREE.Vector3());
  if (s0.z > s0.y * 1.25) { o.rotation.x = -Math.PI / 2; o.updateMatrixWorld(true); }
  const b1 = new THREE.Box3().setFromObject(o); const s1 = b1.getSize(new THREE.Vector3());
  o.scale.multiplyScalar(1 / Math.max(1e-4, s1.y)); o.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(o); const c = b2.getCenter(new THREE.Vector3());
  o.position.x -= c.x; o.position.y -= c.y; o.position.z -= c.z; o.updateMatrixWorld(true);
  return o;
}
function prepPerson(o, h) {
  const b = new THREE.Box3().setFromObject(o); const s = h / Math.max(1e-4, b.max.y - b.min.y);
  o.scale.multiplyScalar(s); o.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(o); o.position.y -= b2.min.y;
  o.traverse(m => { if (m.isMesh && m.material) { m.castShadow = true; if (m.material.color) m.material.color.multiplyScalar(.75); m.material.metalness = Math.min(.15, m.material.metalness || 0); m.material.roughness = Math.max(.85, m.material.roughness || 1); } });
  return o;
}
function spotFree(x, z, r) { for (const c of colliders) if (x > c.x0 - r && x < c.x1 + r && z > c.z0 - r && z < c.z1 + r) return false; return true; }
function freeSpot(x, z, r) { if (spotFree(x, z, r)) return [x, z]; for (let k = 1; k <= 8; k++) { const dz = (k % 2 ? 1 : -1) * 3 * Math.ceil(k / 2); if (spotFree(x, z + dz, r)) return [x, z + dz]; } return null; }
const FIGURES = [];
const PEOPLE = [
  { f: 'people/gangsta.glb', a: [-65, -58], b: [-65, -46], h: 1.72, sp: 1.05, hero: true },
  { f: 'people/japan.glb', a: [-52, -63.5], b: [-52, -63.5], h: 1.68, sp: 0, still: true },
  { f: 'people/nexmora.glb', a: [-65, -26], b: [-65, -14], h: 1.95, sp: 1.15 },
];
function loadPeople() { for (const P of PEOPLE) {
  new GLTFLoader().load(P.f, g => {
    const o = unitize(g.scene);
    let rig = null;
    try { rig = autoRig(o); } catch (e) { console.log('rig failed ' + P.f, e); }
    const grp = new THREE.Group(); grp.add(prepPerson(rig || o, P.h)); scene.add(grp);
    const s0 = freeSpot(P.a[0], P.a[1], 1.1) || P.a, s1 = freeSpot(P.b[0], P.b[1], 1.1) || P.b;
    grp.position.set(s0[0], 0, s0[1]);
    FIGURES.push({ grp, bones: P.still ? null : (rig ? rig.userData.bones : null), a: s0, b: s1, sp: P.sp, still: !!P.still, hero: !!P.hero, mode: 'walk', modeT: 0, gestT: 3, gest: 0, u: FIGURES.length * .37, dir: 1, ph: FIGURES.length * 2.1 });
  }, undefined, e => console.log(P.f + ' failed', e));
} }
window.__loadPeople = loadPeople;

// ---------- Gangsta: وقفة ومشي احترافي + مشهد الإغراء (إيحائي فقط، من غير أي محتوى صريح) ----------
const lureLight = new THREE.PointLight(0xff2436, 0, 15, 2); lureLight.position.set(0, 1.85, 0); lureLight.visible = false; scene.add(lureLight);
function heroTick(F, dt) {
  const B = F.bones, G = F.grp.position;
  F.mode = F.mode || 'walk'; F.modeT = (F.modeT || 0) + dt;
  F.gestT = (F.gestT || 0) - dt; F.gest = F.gest || 0;
  const pd = Math.hypot(S.pos.x - G.x, S.pos.z - G.z);
  const L = S.lure || (S.lure = { st: 0, t: 0 });
  const want = (pd < 9.5 || L.st === 1 || L.st === 2) ? 'idle' : 'walk';
  if (want !== F.mode) { F.mode = want; F.modeT = 0; }
  const k = Math.min(1, F.modeT / .8), t = S.t || 0;
  if (F.mode === 'idle') {
    const sway = Math.sin(t * .8) * .5 + .5, breath = Math.sin(t * 1.5);
    F.grp.rotation.y = Math.atan2(S.pos.x - G.x, S.pos.z - G.z);
    F.grp.position.y = Math.sin(t * 1.5) * .006;
    if (!B) return;
    const e = k;
    B.hips.rotation.z = (-.05 - sway * .045) * e; B.hips.rotation.y = .1 * e;
    B.spine.rotation.z = (.045 + sway * .03) * e; B.spine.rotation.y = .06 * e;
    B.chest.rotation.x = (-.02 + breath * .014) * e; B.chest.rotation.y = -.14 * e;
    B.head.rotation.y = Math.sin(t * .5) * .1 * e; B.head.rotation.x = .02 * e;
    B.legL.rotation.x = (-.05 + sway * .04) * e; B.legR.rotation.x = (.11 - sway * .05) * e;
    B.legL.rotation.z = -.05 * e; B.legR.rotation.z = .07 * e;
    B.legL2.rotation.x = .07 * e; B.legR2.rotation.x = .03 * e;
    const beck = L.st === 1 ? (Math.sin(t * 4.2) * .5 + .5) : 0;
    if (F.gestT <= 0 && L.st !== 1) { F.gestT = rr(7, 12); F.gest = 1; }
    if (F.gest > 0) F.gest = Math.max(0, F.gest - dt * .7);
    const gl = Math.sin((1 - F.gest) * Math.PI) * F.gest;
    B.armR.rotation.x = (-.95 - gl * .55 - beck * .5) * e;
    B.armR2.rotation.x = (-1.15 + gl * .35 - beck * .35) * e;
    B.armR.rotation.z = (-.16 - beck * .12) * e;
    B.armL.rotation.x = (-.25 - breath * .03) * e;
    B.armL2.rotation.x = -.35 * e;
    B.armL.rotation.z = .12 * e;
  } else {
    const ax = F.a[0], az = F.a[1], bx = F.b[0], bz = F.b[1];
    const len = Math.hypot(bx - ax, bz - az) || 1;
    F.u += (F.sp * dt / len) * F.dir;
    if (F.u >= 1) { F.u = 1; F.dir = -1; } else if (F.u <= 0) { F.u = 0; F.dir = 1; }
    F.grp.position.set(ax + (bx - ax) * F.u, 0, az + (bz - az) * F.u);
    F.grp.rotation.y = Math.atan2((bx - ax) * F.dir, (bz - az) * F.dir);
    F.ph += F.sp * dt * 3.2;
    const s1 = Math.sin(F.ph), c1 = Math.cos(F.ph);
    F.grp.position.y = -Math.abs(s1) * .03;
    if (!B) return;
    B.legL.rotation.x = s1 * .46; B.legR.rotation.x = -s1 * .46;
    B.legL2.rotation.x = Math.max(0, -s1) * .62; B.legR2.rotation.x = Math.max(0, s1) * .62;
    B.armL.rotation.x = -s1 * .38; B.armR.rotation.x = -s1 * .5 - .35;
    B.armL2.rotation.x = -.25 - Math.max(0, s1) * .2; B.armR2.rotation.x = -.9 - Math.max(0, -s1) * .15;
    B.armL.rotation.z = .1; B.armR.rotation.z = -.14;
    B.hips.rotation.y = s1 * .09; B.chest.rotation.y = -s1 * .11;
    B.chest.rotation.x = .05 + c1 * .015; B.head.rotation.x = -.04; B.head.rotation.y = s1 * .03;
    B.hips.rotation.z = c1 * .02;
  }
}
function lureSfx(kind) {
  if (!AC) return;
  if (kind === 'whisper') { sfxNoise(1.4, .1, 1500, 'bandpass', 2.5); tone(320, .8, 'sine', .05, 240); }
  else if (kind === 'pulse') { tone(58, .5, 'sine', .16, 46); sfxNoise(.4, .05, 700, 'lowpass'); }
  else if (kind === 'gasp') { tone(880, .5, 'triangle', .12, 320); sfxNoise(.5, .12, 2200, 'bandpass', 2); }
}
function hallu() {
  if (!S.run || S.over || !mGhost) return;
  const a = S.yaw + (rnd() < .5 ? -1 : 1) * rr(.75, 1.25), d = rr(9, 16);
  mGhost.position.set(clampG(S.pos.x - Math.sin(a) * d, 'x'), 0, clampG(S.pos.z - Math.cos(a) * d, 'z'));
  mGhost.rotation.y = Math.atan2(S.pos.x - mGhost.position.x, S.pos.z - mGhost.position.z);
  mGhost.userData.hT = 1.8; mGhost.scale.setScalar(1); mGhost.visible = true;
  tone(140, 1.4, 'sine', .07, 88); sfxNoise(1.2, .06, 1300, 'bandpass', 2);
  say(['في حاجة واقفة هناك...', 'شفتها؟ متبصش...', 'مين ده؟'][(rnd() * 3) | 0], 2400);
}
function devilReveal(G) {
  const bx = G.x + Math.sin(S.yaw) * 2.6, bz = G.z + Math.cos(S.yaw) * 2.6;
  ghost.position.set(bx, 0, bz); S.gState = 'chase'; S.loseT = 0; S.invT = 0;
  S.lastSeen = { x: S.pos.x, z: S.pos.z }; S.scare = 1; S.shake = 1;
  scream(); roar(); burst(1.2, .9, 2200, 'highpass');
  const fl = $('flash'); if (fl) fl.style.opacity = 1;
  S.danger = 1;
  hpHit(12);
  say('الشيطان طلع! اجري!', 4000);
}
function tickLure(dt) {
  const F = FIGURES.find(f => f.hero); if (!F || !F.grp || !S.run || S.over) return;
  const L = S.lure || (S.lure = { st: 0, t: 0 });
  if (L.cd > 0) L.cd -= dt;
  const G = F.grp.position;
  const d = Math.hypot(S.pos.x - G.x, S.pos.z - G.z);
  if (L.st === 0) {
    if (d < 8.5 && (S.level || 0) === 0 && !(L.cd > 0)) { L.st = 1; L.t = 0; L.pulse = 0; lureLight.visible = true; lureLight.position.set(G.x, 1.85, G.z); lureLight.intensity = 2.2; lureSfx('whisper'); say('قرّب... متخافش مني', 3600); }
  } else if (L.st === 1) {
    L.t += dt; lureLight.intensity = 1.6 + Math.sin(L.t * 2.6) * .7;
    L.pulse = (L.pulse || 0) - dt; if (L.pulse <= 0) { L.pulse = 1.5; lureSfx('pulse'); }
    if (!L.said2 && L.t > 3.5) { L.said2 = 1; say('تعالى... أنا لوحدي', 3000); }
    if (d < 2.7 && L.t > 6) { L.st = 2; L.t = 0; lureSfx('gasp'); say('قربت أوي...', 1400); }
    else if (L.t > 26) { L.st = 3; lureLight.visible = false; }
  } else if (L.st === 2) {
    L.t += dt;
    if (L.t > .5) { L.st = 3; lureLight.visible = false; devilReveal(G); }
  }
}

// ---------- كيانات أنثوية مقنعة (المرحلة 2): إيحائي فني، قناع وهمس وحركة بطيئة ----------
const MASKED = [];
function makeMasked(o) {
  const g = new THREE.Group();
  const cloth = new THREE.MeshBasicMaterial({ color: 0x0d0a12 });
  const skin = new THREE.MeshStandardMaterial({ color: 0x9a8672, roughness: 1 });
  const dress = new THREE.Mesh(new THREE.CylinderGeometry(.20, .37, 1.42, 16), cloth); dress.position.y = .71; g.add(dress);
  const hips = new THREE.Mesh(new THREE.SphereGeometry(.215, 12, 10), cloth); hips.position.y = 1.08; hips.scale.set(1, .82, .86); g.add(hips);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(.19, .25, .52, 12), cloth); torso.position.y = 1.36; g.add(torso);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, .1, 8), skin); neck.position.y = 1.63; g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.115, 14, 12), skin); head.position.y = 1.75; head.scale.set(.92, 1.1, .95); g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(.132, 14, 10, 0, 6.3, 0, 2.0), new THREE.MeshStandardMaterial({ color: 0x0a0a0c, roughness: 1, side: THREE.DoubleSide })); hair.position.y = 1.755; g.add(hair);
  const arms = [];
  for (const sd of [-1, 1]) {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(.045, .052, .56, 8), cloth); a.position.set(sd * .23, 1.33, 0); a.rotation.z = sd * .1; g.add(a); arms.push(a);
    const f = new THREE.Mesh(new THREE.CylinderGeometry(.038, .045, .48, 8), cloth); f.position.set(sd * .27, .96, .02); f.rotation.z = sd * .05; g.add(f);
    const h = new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), skin); h.position.set(sd * .285, .71, .03); g.add(h);
  }
  const [mc, mx2] = cv(256, 256);
  mx2.clearRect(0, 0, 256, 256);
  mx2.fillStyle = o.maskCol || '#ded6c6';
  mx2.beginPath(); mx2.ellipse(128, 128, 92, 122, 0, 0, 6.3); mx2.fill();
  mx2.strokeStyle = 'rgba(45,34,26,.5)'; mx2.lineWidth = 3;
  for (const q of [[62, 44, 116, 152], [152, 30, 134, 122], [128, 152, 92, 238], [172, 92, 214, 158]]) { mx2.beginPath(); mx2.moveTo(q[0], q[1]); mx2.lineTo(q[2], q[3]); mx2.stroke(); }
  mx2.fillStyle = '#050506';
  mx2.beginPath(); mx2.ellipse(92, 110, 34, 22, -.06, 0, 6.3); mx2.fill();
  mx2.beginPath(); mx2.ellipse(164, 110, 34, 22, .06, 0, 6.3); mx2.fill();
  mx2.strokeStyle = 'rgba(24,12,12,.8)'; mx2.lineWidth = 4; mx2.beginPath(); mx2.moveTo(102, 190); mx2.quadraticCurveTo(128, 204, 154, 190); mx2.stroke();
  const maskM = new THREE.Mesh(new THREE.PlaneGeometry(.34, .42), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(mc), transparent: true, roughness: .85, side: THREE.DoubleSide }));
  maskM.position.set(0, 1.75, .115); g.add(maskM);
  const eyes = [];
  for (const sd of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.028, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3a18 })); e.position.set(sd * .072, 1.765, .1); e.visible = false; g.add(e); eyes.push(e); }
  const voidFace = new THREE.Mesh(new THREE.SphereGeometry(.121, 12, 10), new THREE.MeshBasicMaterial({ color: 0x05040a })); voidFace.position.set(0, 1.75, .05); voidFace.visible = false; g.add(voidFace);
  const rim = new THREE.PointLight(0xff2233, .9, 4, 2); rim.position.set(0, 1.5, -1.05); g.add(rim);
  g.position.set(o.x, 0, o.z); g.rotation.y = o.yaw || 0; scene.add(g);
  const M = { g, maskM, eyes, voidFace, arms, rim, kind: o.kind, home: { x: o.x, z: o.z }, to: o.to || null, t: 0, ph: rr(0, 6.3), st: 0, slip: 0, cd: 0, said: 0, followT: 0 };
  MASKED.push(M); return M;
}
function maskSfx(kind) {
  if (!AC) return;
  if (kind === 'whisper') { sfxNoise(1.6, .09, 1400, 'bandpass', 2.2); tone(300, .9, 'sine', .045, 210); }
  if (kind === 'slip') { sfxNoise(.6, .3, 2600, 'highpass'); tone(150, 1.6, 'sawtooth', .12, 62); }
  if (kind === 'shriek') { tone(720, .7, 'sawtooth', .1, 240); sfxNoise(.8, .18, 3200, 'highpass'); }
}
function tickMasked(dt) {
  if (!S.run || S.over) return;
  for (const M of MASKED) {
    const G = M.g.position;
    const d = Math.hypot(S.pos.x - G.x, S.pos.z - G.z);
    if (M.cd > 0) M.cd -= dt;
    M.t += dt;
    M.g.rotation.z = Math.sin(M.t * .5 + M.ph) * .03;
    M.g.position.y = Math.sin(M.t * .45 + M.ph) * .012;
    M.arms[0].rotation.x = Math.sin(M.t * .6) * .13;
    M.arms[1].rotation.x = -Math.sin(M.t * .6) * .13;
    if (d > 42) { if (M.g.visible) M.g.visible = false; continue; }
    if (!M.g.visible) { M.g.visible = true; M.st = 0; M.slip = 0; M.maskM.position.y = 1.75; M.voidFace.visible = false; M.eyes.forEach(e => e.visible = false); }
    // القناع بيتزحلق
    if (M.slip > 0) {
      M.slip += dt;
      const k = Math.min(1, M.slip / 1.5);
      M.maskM.position.y = 1.75 - k * .3; M.maskM.rotation.x = k * .5;
      if (k > .45) { M.voidFace.visible = true; M.eyes.forEach(e => e.visible = true); }
      M.rim.intensity = 2.4 + Math.sin(M.t * 22) * 1.6;
      if (M.slip > 3.4) { M.slip = 0; M.st = 4; M.cd = 45; M.g.visible = false; M.rim.intensity = 1.5; }
      continue;
    }
    if (M.kind === 'lure') {
      const want = Math.atan2(S.pos.x - G.x, S.pos.z - G.z);
      let da = ((want - M.g.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      M.g.rotation.y += da * Math.min(1, dt * 1.4);
      if (!M.said && d < 13) { M.said = 1; speak('يوسف'); say('حد ناداك باسمك...', 2600); maskSfx('whisper'); }
      if (M.st === 0 && d < 3.4) { M.st = 1; say('قربت منها... القناع بيتحرك', 2400); maskSfx('whisper'); }
      if (M.st === 1 && M.t > 1.2) {
        M.slip = .01; maskSfx('slip'); scream(); burst(.9, .6, 1600, 'highpass');
        S.san = Math.max(0, (S.san == null ? 100 : S.san) - 34); S.scare = 1; S.shake = .8; S.maskTouch = 1;
        say('وش مفيش ورا القناع. مفيش. بس عينين بتبصلك', 4200);
      }
    } else if (M.kind === 'pull') {
      if (M.to && d < 11 && M.st < 2) {
        M.st = 1;
        const tx = M.to.x - G.x, tz = M.to.z - G.z, tl = Math.hypot(tx, tz) || 1;
        if (tl > 1.2) { G.x += (tx / tl) * 1.0 * dt; G.z += (tz / tl) * 1.0 * dt; M.g.rotation.y = Math.atan2(tx, tz); }
        else M.st = 2;
        if (Math.hypot(S.pos.x - G.x, S.pos.z - G.z) < 4.2) { M.followT += dt; if (M.followT > 1.2) { M.followT = 0; S.san = Math.max(0, (S.san == null ? 100 : S.san) - 2.5); maskSfx('whisper'); if (!M.said) { M.said = 1; say('بتلف تبصلك وتشاور... تعالَ', 2600); } } }
      }
    } else if (M.kind === 'chase') {
      if (d < 9.5 && M.cd <= 0) {
        const tx = S.pos.x - G.x, tz = S.pos.z - G.z, tl = Math.hypot(tx, tz) || 1;
        G.x += (tx / tl) * 1.55 * dt; G.z += (tz / tl) * 1.55 * dt; M.g.rotation.y = Math.atan2(tx, tz);
        M.rim.intensity = 2 + Math.sin(M.t * 9) * .8;
        if (d < 1.3) {
          M.cd = 13; M.g.visible = false; maskSfx('shriek'); scream();
          S.san = Math.max(0, (S.san == null ? 100 : S.san) - 14); S.maskTouch = 1; hpHit(9);
          say('لمستك. إيدها ساقعة', 2600);
        }
      }
    }
  }
}

let figLast = 0;
function tickFigures(now) {
  const t = now / 1000; const dt = Math.min(.05, figLast ? t - figLast : .016); figLast = t;
  for (const F of FIGURES) {
    if (F.hero) { heroTick(F, dt); continue; }
    if (F.still) { F.grp.rotation.y = Math.atan2(S.pos.x - F.grp.position.x, S.pos.z - F.grp.position.z) + Math.PI; continue; }
    const ax = F.a[0], az = F.a[1], bx = F.b[0], bz = F.b[1];
    const len = Math.hypot(bx - ax, bz - az) || 1;
    F.u += (F.sp * dt / len) * F.dir;
    if (F.u >= 1) { F.u = 1; F.dir = -1; } else if (F.u <= 0) { F.u = 0; F.dir = 1; }
    const x = ax + (bx - ax) * F.u, z = az + (bz - az) * F.u;
    F.grp.position.set(x, 0, z);
    F.grp.rotation.y = Math.atan2((bx - ax) * F.dir, (bz - az) * F.dir);
    F.ph += F.sp * dt * 3.4;
    F.grp.position.y = -Math.abs(Math.sin(F.ph)) * .028;
    const B = F.bones; if (!B) continue;
    const s1 = Math.sin(F.ph);
    B.legL.rotation.x = s1 * .42; B.legR.rotation.x = -s1 * .42;
    B.legL2.rotation.x = Math.max(0, -s1) * .55; B.legR2.rotation.x = Math.max(0, s1) * .55;
    B.armL.rotation.x = -s1 * .34; B.armR.rotation.x = s1 * .34;
    B.armL2.rotation.x = -.22 - Math.max(0, s1) * .18; B.armR2.rotation.x = -.22 - Math.max(0, -s1) * .18;
    B.hips.rotation.y = s1 * .07; B.chest.rotation.y = -s1 * .07;
    B.chest.rotation.x = .04; B.head.rotation.x = -.03;
  }
  tickLure(dt);
  tickMasked(dt);
  requestAnimationFrame(tickFigures);
}
requestAnimationFrame(tickFigures);
const mirrorVert = 'varying vec4 vP; varying vec2 vU; uniform mat4 tm; void main(){ vU=uv; vP=tm*vec4(position,1.0); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);} ';
const mirrorFrag = 'uniform sampler2D map; uniform sampler2D fog; varying vec4 vP; varying vec2 vU; void main(){ vec3 r=texture2DProj(map,vP).rgb*vec3(.78,.86,.82); vec4 f=texture2D(fog,vU); float edge=smoothstep(0.0,.04,vU.x)*smoothstep(0.0,.04,vU.y)*smoothstep(0.0,.04,1.0-vU.x)*smoothstep(0.0,.04,1.0-vU.y); vec3 c=mix(r,f.rgb*.55,f.a); gl_FragColor=vec4(c*(.6+.4*edge),1.0);\n #include <tonemapping_fragment>\n #include <colorspace_fragment>\n }';
function makeMirror(x, y, z, rot, w = 1.4, h = 2) {
  const rt = new THREE.WebGLRenderTarget(isTouch ? 256 : 512, isTouch ? 384 : 768); const [fc, fx] = cv(128, 192); fx.fillStyle = 'rgba(205,215,220,0.96)'; fx.fillRect(0, 0, 128, 192); const fogT = new THREE.CanvasTexture(fc);
  const tm = new THREE.Matrix4(); const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: rt.texture }, fog: { value: fogT }, tm: { value: tm } }, vertexShader: mirrorVert, fragmentShader: mirrorFrag });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); mesh.position.set(x, y, z); mesh.rotation.y = rot; scene.add(mesh); mesh.updateMatrixWorld();
  const fr = new THREE.Mesh(new THREE.BoxGeometry(w + .25, h + .25, .08), wood); fr.position.copy(mesh.position); fr.rotation.y = rot; fr.translateZ(-.05); scene.add(fr);
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(mesh.quaternion);
  const M = { mesh, rt, fx, fogT, tm, n, ctx: fx, w, h, t: 0 }; mirrors.push(M); return M;
}
const clipPl = new THREE.Plane(); const mirrorFill = new THREE.PointLight(0xdfe8ff, 0, 9, 1.5); scene.add(mirrorFill);
const _v = new THREE.Vector3(), _l = new THREE.Vector3(), _t = new THREE.Vector3(), _rm = new THREE.Matrix4();
function renderMirror(M) {
  const mp = M.mesh.position; _rm.extractRotation(M.mesh.matrixWorld);
  _v.copy(mp).sub(camera.position).reflect(M.n).negate().add(mp);
  _rm.extractRotation(camera.matrixWorld); _l.set(0, 0, -1).applyMatrix4(_rm).add(camera.position); _t.copy(mp).sub(_l).reflect(M.n).negate().add(mp);
  virtCam.position.copy(_v); virtCam.up.set(0, 1, 0).applyMatrix4(_rm).reflect(M.n); virtCam.lookAt(_t); virtCam.far = 80; virtCam.near = .1; virtCam.fov = camera.fov; virtCam.aspect = M.w / M.h; virtCam.updateProjectionMatrix(); virtCam.updateMatrixWorld(); virtCam.matrixWorldInverse.copy(virtCam.matrixWorld).invert();
  M.tm.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(virtCam.projectionMatrix).multiply(virtCam.matrixWorldInverse).multiply(M.mesh.matrixWorld);
  M.mesh.visible = false; avatar.visible = true; avatar.position.set(S.pos.x, 0, S.pos.z); avatar.rotation.y = S.yaw + Math.PI;
  mGhost.visible = S.danger > .25 || (S.t % 23) < 2.5; mGhost.position.set(S.pos.x - Math.sin(S.yaw) * 2.4, 0, S.pos.z - Math.cos(S.yaw) * 2.4); mGhost.rotation.y = S.yaw;
  mirrorFill.position.set(S.pos.x + M.n.x * 1.2, 2.2, S.pos.z + M.n.z * 1.2); mirrorFill.intensity = 14; clipPl.setFromNormalAndCoplanarPoint(M.n, mp); clipPl.constant -= .03; renderer.clippingPlanes = [clipPl]; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(M.rt); renderer.clear(); renderer.render(scene, virtCam); renderer.clippingPlanes = []; renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = true; mirrorFill.intensity = 0;
  M.mesh.visible = true; avatar.visible = false; mGhost.visible = false;
}
const ray = new THREE.Raycaster(); let wiping = false, wipeX = .5, wipeY = .5; let wipeMirror = null;
function wipeAt(M, ndcX, ndcY) { ray.setFromCamera({ x: ndcX, y: ndcY }, camera); const hit = ray.intersectObject(M.mesh)[0]; if (!hit || !hit.uv) return; const px = hit.uv.x * 128, py = (1 - hit.uv.y) * 192; M.fx.save(); M.fx.globalCompositeOperation = 'destination-out'; const g = M.fx.createRadialGradient(px, py, 2, px, py, 16); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); M.fx.fillStyle = g; M.fx.fillRect(px - 20, py - 20, 40, 40); M.fx.restore(); M.fogT.needsUpdate = true; if (AC && Math.random() < .3) burst(.12, .08, 3000, 'highpass'); }
let mirF = 0;
function mirrorTick(dt) {
  let best = null, bd = 14; for (const M of mirrors) { const d = Math.hypot(M.mesh.position.x - S.pos.x, M.mesh.position.z - S.pos.z); const side = (S.pos.x - M.mesh.position.x) * M.n.x + (S.pos.z - M.mesh.position.z) * M.n.z; if (d < bd && side > 0) { bd = d; best = M; } }
  mirF++; if (best && (Q.mir || 1) && mirF % (Q.mir || 1) === 0) renderMirror(best);
  if (best) { best.t++; if (best.t % 6 === 0) { best.fx.fillStyle = 'rgba(205,215,220,0.012)'; best.fx.fillRect(0, 0, 128, 192); best.fogT.needsUpdate = true; } }
  wipeMirror = null; if (best && bd < 3.6) { camera.getWorldDirection(_v); _l.set(best.mesh.position.x - S.pos.x, 0, best.mesh.position.z - S.pos.z).normalize(); if (_v.x * _l.x + _v.z * _l.z > .75) wipeMirror = best; }
  if (wipeMirror && wiping) wipeAt(wipeMirror, wipeX, wipeY);
  const hint = $('hintWipe'); if (hint) hint.style.display = wipeMirror ? 'block' : 'none';
}
addEventListener('mousedown', e => { if (e.button === 0) { wiping = true; wipeX = 0; wipeY = 0; } }); addEventListener('mouseup', () => wiping = false);


function gable(cx, cz, w, d, y0, rise, mat, alongX = true) { const sh = new THREE.Shape(); const hw = (alongX ? d : w) / 2 + .4; sh.moveTo(-hw, 0); sh.lineTo(hw, 0); sh.lineTo(0, rise); sh.closePath(); const len = (alongX ? w : d) + .8; const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }); g.translate(0, 0, -len / 2); const m = new THREE.Mesh(g, mat); m.position.set(cx, y0, cz); if (alongX) m.rotation.y = Math.PI / 2; scene.add(m); return m; }
function chimney(x, y, z) { const c = new THREE.Mesh(new THREE.BoxGeometry(.8, 2.6, .8), plasters.ruin); c.position.set(x, y + 1.3, z); scene.add(c); }
function arcTex(base) { const [c, x] = cv(256, 128); x.fillStyle = base; x.fillRect(0, 0, 256, 128); noise(x, 256, 128, 4000, .2); for (const px of [64, 192]) { x.fillStyle = 'rgba(15,15,12,.75)'; x.beginPath(); x.moveTo(px - 26, 128); x.lineTo(px - 26, 56); x.arc(px, 56, 26, Math.PI, 0); x.lineTo(px + 26, 128); x.fill(); x.strokeStyle = 'rgba(210,210,200,.5)'; x.lineWidth = 3; x.stroke(); } x.fillStyle = 'rgba(0,0,0,.35)'; for (let i = 0; i < 6; i++) x.fillRect(Math.random() * 256, 0, 6, 128); return tex(c); }
const tombMats = ['#8d8a80', '#a89a72', '#7b8078'].map(c => new THREE.MeshStandardMaterial({ map: arcTex(c), roughness: 1 }));
function tombHouse(x, z, w, d) { const h = rr(1.2, 1.8); const m = tombMats[(rnd() * 3) | 0]; addBox(x, z, w, d, m, h); const cap = new THREE.Mesh(new THREE.BoxGeometry(w + .2, .15, d + .2), plasters.stone); cap.position.set(x, h + .07, z); scene.add(cap); }
function palm(x, z) { const t = new THREE.Mesh(new THREE.CylinderGeometry(.18, .28, 7, 8), new THREE.MeshStandardMaterial({ color: 0x3a2e20, roughness: 1 })); t.position.set(x, 3.5, z); scene.add(t); const fm = new THREE.MeshStandardMaterial({ color: 0x2f5a2a, roughness: .9, side: THREE.DoubleSide }); for (let i = 0; i < 9; i++) { const f = new THREE.Mesh(new THREE.PlaneGeometry(.7, 3.6), fm); const a = i / 9 * 6.28; f.position.set(x + Math.cos(a) * 1.3, 7.2, z + Math.sin(a) * 1.3); f.rotation.set(-1 + .1, -a + Math.PI / 2, 0); f.rotation.order = 'YXZ'; f.rotation.set(-1.0, -a + Math.PI / 2, 0); scene.add(f); swayers.push({ m: f, ax: 'x', base: -1.0, amp: .055, sp: 1.5 + rnd(), ph: rnd() * 6.28 }); } const gl = new THREE.PointLight(0x55ff77, 12, 16, 2); gl.position.set(x, 5.5, z); scene.add(gl); colliders.push({ x0: x - .3, x1: x + .3, z0: z - .3, z1: z + .3 }); }
// ===== SCHOOL (-52,-26) =====
const SCH = { x: blockCenters[0], z: blockCenters[1] };
{ const { x: cx, z: cz } = SCH, w = 18, d = 16, h = 4.6; shell(cx, cz, w, d, h, plasters.school, { s: [{ p: -3, w: 2 }, { p: 5, w: 2 }] });
  floorPlane(cx, cz, w - .6, d - .6, new THREE.MeshStandardMaterial({ map: floorTexF('#3a3a30', '#2c2c24'), roughness: .8 }));
  wallSide(cx, cz + 2.6, w, 0, h, plasters.school, 'n', [{ p: -6, w: 1.6 }, { p: 0, w: 1.6 }, { p: 6, w: 1.6 }], .3);
  for (let i = 0; i < 3; i++) for (let r = 0; r < 3; r++) for (const k of [-1, 1]) desk(cx - 6 + i * 6 + k * 1.3, cz - 6.2 + r * 1.8, rnd() < .3 ? rr(-.4, .4) : 0);
  board(cx - 6, 1.9, cz - d / 2 + .25, 0, 3.4, 1.4, '#16251d', 'اللي بيرجع... بيتحاسب\n٩٣');
  board(cx, 1.9, cz - d / 2 + .25, 0, 3.4, 1.4, '#16251d', '');
  board(cx + 6, 1.9, cz - d / 2 + .25, 0, 3.4, 1.4, '#16251d', 'مااااتبصش ورا');
  ilamp(cx - 6, 3.6, cz - 4, true); ilamp(cx + 5, 3.6, cz - 4, false); ilamp(cx, 3.4, cz + 5.5, true);
  makeMirror(cx - 8.7, 1.5, cz + 5.5, Math.PI / 2, 1.2, 1.8); // bathroom mirror at west wall
  door(cx - 3 - 1, cz + d / 2, Math.PI, .9);
  for (let k = 0; k < 6; k++) { const bx = cx - 7.5 + k * 3 + (k > 1 ? 1.2 : 0); const pl = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.5, .08), wood); pl.position.set(bx + (k===1||k===2?0:0), 1.9, cz + d / 2 + .25); if (Math.abs(bx - (cx - 3)) > 1.8 && Math.abs(bx - (cx + 5)) > 1.8) scene.add(pl); }
  gable(cx, cz, w, d, h + .4, 1.8, roofMat, true); chimney(cx + 6, h + 1, cz - 3); halo(cx + 9.5, 3, cz + d / 2 + 1, 2.5, 0xffe8c0); }
// ===== KHARABA (-78,52) =====
const KHA = { x: blockCenters[0], z: blockCenters[4] };
{ const { x: cx, z: cz } = KHA; for (const s of ['n', 's', 'e', 'w']) { wallSide(cx, cz, 14, 14, rr(2.4, 4), plasters.ruin, s, [{ p: rr(-3, 3), w: 2 }, { p: rr(-5, 5) , w: 1.3 }]); }
  floorPlane(cx, cz, 13.4, 13.4, new THREE.MeshStandardMaterial({ map: dirtTex(), roughness: 1 }));
  for (let i = 0; i < 14; i++) { const s = rr(.3, 1); const m = new THREE.Mesh(new THREE.BoxGeometry(s, s * .6, s), plasters.ruin); m.position.set(cx + rr(-6, 6), s * .3, cz + rr(-6, 6)); m.rotation.y = rr(0, 3); scene.add(m); }
  addBox(cx - 2, cz + 1, .3, 6, plasters.ruin, 2.2); addBox(cx + 3, cz - 2, 5, .3, plasters.ruin, 1.6);
  bed(cx - 5, cz + 4, 0.3); ilamp(cx, 3, cz, true); gable(cx - 3.5, cz - 3, 7, 7, 3.2, 2.6, roofMat, true); chimney(cx + 2, 5, cz - 5); chimney(cx - 5, 4.6, cz - 1); halo(cx + 6.9, 2, cz + 1, 3, 0xff6a3a); }
// ===== GRANDMA'S HOUSE (26,-52) =====
const GRA = { x: blockCenters[3], z: blockCenters[0] };
{ const { x: cx, z: cz } = GRA, w = 14, d = 12, h = 3.6; shell(cx, cz, w, d, h, plasters.house, { w: [{ p: 0, w: 1.6 }] });
  floorPlane(cx, cz, w - .6, d - .6, new THREE.MeshStandardMaterial({ map: floorTexF('#5a4030', '#4a3426'), roughness: .75 }));
  wallSide(cx + 1, cz, 0, d, h, plasters.house, 'e', [{ p: 2, w: 1.5 }], .3); // inner wall (e side of zero-width box at cx+1)
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4, 3), new THREE.MeshStandardMaterial({ color: 0x6a2a2a, roughness: 1 })); rug.rotation.x = -Math.PI / 2; rug.position.set(cx - 3.5, .05, cz); scene.add(rug);
  bed(cx + 4.5, cz - 3.5, Math.PI / 2); { const cm = new THREE.MeshStandardMaterial({ color: 0x4a3a2a, roughness: 1 });
    const cg = new THREE.Group();
    for (const sx of [-1.1, 1.1]) for (const sz of [-.34, .34]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(.05, .04, .22, 8), wood); l.position.set(sx, .11, sz); cg.add(l); }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.5, .3, .9), cm); seat.position.y = .36; cg.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.5, .8, .22), cm); back.position.set(0, .72, -.36); back.rotation.x = -.1; cg.add(back);
    for (const sx of [-1.19, 1.19]) { const arm = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .92, 10), cm); arm.rotation.x = Math.PI / 2; arm.position.set(sx, .55, 0); cg.add(arm); }
    for (const sx of [-.8, 0, .8]) { const cu = new THREE.Mesh(new THREE.SphereGeometry(.3, 10, 8), new THREE.MeshStandardMaterial({ color: 0x5a4732, roughness: 1 })); cu.scale.set(1, .42, 1.25); cu.position.set(sx, .56, .06); cg.add(cu); }
    cg.position.set(cx - 5, 0, cz + 3.5); cg.rotation.y = Math.PI / 2; scene.add(cg); colliders.push({ x0: cx - 5.5, x1: cx - 4.5, z0: cz + 2.2, z1: cz + 4.8 }); }
  const tv = tvSet(cx - 6.2, cz - 2, Math.PI / 2);
  clayJar(cx - 5.6, cz + 4.4, 1.05); wallClock(cx + 1, 2.25, cz + 1.6, -Math.PI / 2); teaTray(cx - 5.0, .52, cz + 3.2); const pic = board(cx + 6.8, 1.8, cz + 3, -Math.PI / 2, 1, 1.3, '#2a2018', 'جدتي\nأم السيد');
  ilamp(cx - 3, 2.6, cz, true); ilamp(cx + 4, 2.4, cz - 2, false);
  makeMirror(cx + .8, 1.5, cz - 4.5, -Math.PI / 2, 1.2, 1.9); // hall mirror facing -x? placed on inner wall
  door(cx - w / 2, cz - .8, -Math.PI / 2, .5); }
// ===== CEMETERY (52,26) =====
const CEM = { x: blockCenters[4], z: blockCenters[3] };
{ const { x: cx, z: cz } = CEM; floorPlane(cx, cz, 18, 18, new THREE.MeshStandardMaterial({ map: dirtTex(), roughness: 1 }), .02);
  const fence = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: .5, metalness: .8 }); wallSide(cx, cz, 17.6, 17.6, 1.4, fence, 'n', [], .15); wallSide(cx, cz, 17.6, 17.6, 1.4, fence, 'e', [], .15); wallSide(cx, cz, 17.6, 17.6, 1.4, fence, 's', [], .15); wallSide(cx, cz, 17.6, 17.6, 1.4, fence, 'w', [{ p: 0, w: 3 }], .15);
  for (const [dx, dz] of [[-6, -6.2], [-1.6, -6.2], [3.2, -6.2], [-6, -2.4], [-1.6, -2.4], [6.4, -2.4], [-6, 3], [-6, 6.8], [-1.6, 7], [6.4, 7.2]]) tombHouse(cx + dx, cz + dz, 3.2, 1.8);
  for (let k = 0; k < 8; k++) tomb(cx + rr(-7, 7), cz + (rnd() < .5 ? rr(-.9, .9) : rr(7.5, 8.3)) * (rnd() < .5 ? 1 : 1), rr(-.15, .15));
  palm(cx + 7.5, cz + 1.2); lamp(cx - 8.2, cz - 1.2); lamp(cx + 1.5, cz + 8.5);
  deadTree(cx - 7, cz - 7); deadTree(cx + 7, cz - 6); deadTree(cx - 6, cz + 7.5);
  const mx = cx + 3, mz = cz + 3.5; shell(mx, mz, 5, 5, 3.4, plasters.stone, { w: [{ p: 0, w: 1.5 }] }); floorPlane(mx, mz, 4.6, 4.6, new THREE.MeshStandardMaterial({ map: floorTexF('#2a2a28', '#222220'), roughness: .8 })); addBox(mx + 1, mz, 1, 2, plasters.stone, .8);
  ilamp(mx, 2.6, mz, true); const cl = new THREE.PointLight(0x66ffa0, 6, 22, 2); cl.position.set(cx, 3, cz); scene.add(cl); }
const specials = new Set(['1,2', '0,5', '4,1', '5,4']);
const talismanSpots = [[SCH.x - 4, SCH.z - 5], [KHA.x + 3, KHA.z - 3], [GRA.x - 3, GRA.z - 1], [CEM.x + 3, CEM.z + 3.5], [streetC[5], streetC[0]], [120, 13]];



// ---------- interior details ----------
function sconce(x, y, z, rot) { const b = new THREE.Mesh(new THREE.SphereGeometry(.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); b.position.set(x, y, z); scene.add(b); halo(x, y, z, 1.6, 0xffcf90); ilamp(x, y, z, true); }
function windowPane(x, y, z, rot, w = 1.1, h = 1.5) { const g = new THREE.Group(); const [c, ctx] = cv(128, 160); ctx.fillStyle = '#b8c8e8'; ctx.fillRect(0, 0, 128, 160); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(0, 0, 128, 160); ctx.strokeStyle = '#1a1410'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, 122, 154); ctx.beginPath(); ctx.moveTo(64, 0); ctx.lineTo(64, 160); ctx.moveTo(0, 80); ctx.lineTo(128, 80); ctx.stroke(); ctx.fillStyle = 'rgba(210,205,190,.55)'; ctx.fillRect(0, 0, 30, 160); ctx.fillRect(98, 0, 30, 160); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex(c), color: 0x7a8aa8 })); g.add(m); g.position.set(x, y, z); g.rotation.y = rot; scene.add(g); }
const hideSpots = [];
// ---------- safe spots (أماكن حماية) ----------
const SAFE = [];
function safeSpot(x, z, r = 3.4) {
  SAFE.push({ x, z, r });
  const l = new THREE.PointLight(0x74d29a, 1.5, 11, 1.8); l.position.set(x, 1.7, z); scene.add(l);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(.16, .17, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0x24322a, roughness: .75, metalness: .25, side: THREE.DoubleSide }));
  shade.position.set(x, 2.12, z); scene.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.055, 10, 8), new THREE.MeshBasicMaterial({ color: 0xa8f0c0 })); bulb.position.set(x, 2.02, z); scene.add(bulb);
  const hook = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .34, 5), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: .8 })); hook.position.set(x, 2.34, z); scene.add(hook);
}
function safeFree(x, z) { return !colliders.some(c => x > c.x0 - .7 && x < c.x1 + .7 && z > c.z0 - .7 && z < c.z1 + .7); }
function safeAround(ax, az, r = 3.4) { for (let k = 0; k < 60; k++) { const a = k * 2.399, rad = 1.2 + k * .45; const x = ax + Math.cos(a) * rad, z = az + Math.sin(a) * rad; if (safeFree(x, z)) { safeSpot(x, z, r); return; } } }
let safeBuilt = false;
function buildSafe() { if (safeBuilt) return; safeBuilt = true; safeAround(-26, 52 + 9, 3.6); safeAround(26, -52 + 8, 3.4); safeAround(-52, -26 + 8, 3.4); }
function inSafe() { for (const s of SAFE) if (Math.hypot(s.x - S.pos.x, s.z - S.pos.z) < s.r) return s; return null; }
// ---------- 4 keys for the hara gate ----------
const KEYS = [];
function makeKey(x, z) {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8b25a, metalness: .8, roughness: .35, emissive: 0x241a05 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.085, .026, 8, 16), gold); ring.position.y = .3; g.add(ring);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .3, 8), gold); shaft.position.y = .1; g.add(shaft);
  for (const [dy, w] of [[.04, .085], [-.02, .06]]) { const t = new THREE.Mesh(new THREE.BoxGeometry(w, .03, .02), gold); t.position.set(w / 2 + .01, dy, 0); g.add(t); }
  const l = new THREE.PointLight(0xffd68a, .45, 4.5, 2); l.position.y = .3; g.add(l);
  g.position.set(x, .55, z); scene.add(g);
  KEYS.push({ g, x, z, got: false, ph: rr(0, 6.3) });
}
function buildKeys() {
  if (KEYS.length) return;
  for (const [ax, az] of [[-52, -26], [26, -52], [-52, 52], [52, 26]]) {
    let done = false;
    for (let k = 0; k < 70 && !done; k++) { const a = k * 2.399, rad = 2.5 + k * .4; const x = ax + Math.cos(a) * rad, z = az + Math.sin(a) * rad; if (safeFree(x, z)) { makeKey(x, z); done = true; } }
  }
}
function keysGot() { let n = 0; for (const k of KEYS) if (k.got) n++; return n; }
function keyTick(dt) { buildKeys(); for (const k of KEYS) { if (k.got) continue; k.g.rotation.y += dt * 1.5; k.g.position.y = .55 + Math.sin((S.t + k.ph) * 2) * .07; } }
function tryGate() {
  if (S.gOpen) { say('الباب مفتوح، امشي', 2000); return; }
  if ((S.level || 0) === 6) {
    if (!tasksDone()) { say('البوابة مش هتفتح: ' + tasksMissing(), 4200); burst(.3, .2, 600, 'lowpass'); return; }
    openGate(); return;
  }
  const n = S.keys || 0;
  if (n < 4) { say(`باب الحارة مقفول — معاك ${n} من 4 مفاتيح`, 3500); burst(.3, .2, 600, 'lowpass'); return; }
  openGate();
}
function wardrobe(x, z, rot) {
  hideSpots.push({ x, z }); const m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.2, .6), wood); m.position.set(x, 1.1, z); m.rotation.y = rot; scene.add(m); const c = Math.abs(Math.sin(rot)) > .5; colliders.push({ x0: x - (c ? .3 : .7), x1: x + (c ? .3 : .7), z0: z - (c ? .7 : .3), z1: z + (c ? .7 : .3) }); }
function nightstand(x, z) { addBox(x, z, .5, .5, wood, .55); const l = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); l.position.set(x, .7, z); scene.add(l); halo(x, .7, z, 1.2, 0xffcf90); ilamp(x, .9, z, rnd() < .7); }
const rocker = new THREE.Group(); { const sm = wood; const seat = new THREE.Mesh(new THREE.BoxGeometry(.6, .06, .55), sm); seat.position.y = .45; rocker.add(seat); const back = new THREE.Mesh(new THREE.BoxGeometry(.6, .8, .05), sm); back.position.set(0, .85, -.27); back.rotation.x = -.15; rocker.add(back); for (const sx of [-.28, .28]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.5, .025, 5, 14, 1.2), sm); r.rotation.set(0, Math.PI / 2, Math.PI / 2 + .6); r.position.set(sx, .05, 0); rocker.add(r); const l = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .45, 5), sm); l.position.set(sx, .22, .2); rocker.add(l); } rocker.position.set(GRA.x - 2.2, 0, GRA.z - 3.5); rocker.rotation.y = .6; scene.add(rocker); }
// grandma house: second bedroom items + rocker + sconces + windows
wardrobe(GRA.x + 6.4, GRA.z + 1, -Math.PI / 2); nightstand(GRA.x + 4.5, GRA.z - 2.3); nightstand(GRA.x + 4.5, GRA.z + -4.7 + .0);
sconce(GRA.x - 6.7, 1.9, GRA.z + 3.2, 0); windowPane(GRA.x - 2, 1.8, GRA.z + 6 - .22, Math.PI, 1.2, 1.6); windowPane(GRA.x + 3, 1.8, GRA.z + 6 - .22, Math.PI, 1.2, 1.6);
// extra hiding spots around the map (one near every level objective)
wardrobe(-43.5, -33, 0); wardrobe(33.5, -43, Math.PI / 2); wardrobe(43.5, 33.5, 0);
wardrobe(-43, 45.5, Math.PI / 2); wardrobe(57.5, -57.5, 0); wardrobe(-6.5, 6.5, Math.PI / 2);
// kharaba bedroom + school windows/sconces
nightstand(KHA.x - 3.2, KHA.z + 4.2); wardrobe(KHA.x + 6.6, KHA.z + 3, -Math.PI / 2); sconce(KHA.x - 6.8, 1.9, KHA.z, Math.PI / 2);
windowPane(SCH.x + 5, 2.2, SCH.z - 8 + .22, 0, 1.6, 1.4); windowPane(SCH.x - 3, 2.2, SCH.z - 8 + .22, 0, 1.6, 1.4);
sconce(SCH.x, 3, SCH.z + 7.7, 0); wardrobe(SCH.x + 6.3, SCH.z + 3, -Math.PI / 2);
for (let i = 0; i < 40; i++) { const P = [[SCH, 8, 7], [KHA, 6, 6], [GRA, 6, 5]][i % 3]; const b = new THREE.Mesh(new THREE.BoxGeometry(rr(.15, .5), .02, rr(.15, .4)), new THREE.MeshStandardMaterial({ color: 0x2a2620, roughness: 1 })); b.position.set(P[0].x + rr(-P[1], P[1]), .05, P[0].z + rr(-P[2], P[2])); b.rotation.y = rr(0, 3); scene.add(b); }
// bedrooms list (for the map)
const BEDROOMS = [[GRA.x + 4.5, GRA.z - 3.5], [KHA.x - 5, KHA.z + 4]];

// ---------- spirits inside the houses ----------

function makeSpirit(dress, scale = 1) {
  const g = new THREE.Group();
  const dm = new THREE.MeshStandardMaterial({ color: dress, roughness: 1, emissive: 0x111111, side: THREE.DoubleSide });
  const skin = new THREE.MeshStandardMaterial({ color: 0xbfb8aa, roughness: .9, emissive: 0x151513 });
  // hip = الجذع والجلابية
  const hip = new THREE.Group(); g.add(hip);
  const body = new THREE.Mesh(new THREE.ConeGeometry(.5, 1.5, 12, 1, true), dm); body.position.y = .85; hip.add(body);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(.2, .3, .6, 10), dm); torso.position.y = 1.6; hip.add(torso);
  // neck = الرقبة والراس والحجاب
  const neck = new THREE.Group(); neck.position.y = 2.0; hip.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.17, 14, 12), skin); head.position.y = .1; head.scale.y = 1.2; neck.add(head);
  const hair = new THREE.Mesh(new THREE.CylinderGeometry(.19, .3, 1.1, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1, side: THREE.DoubleSide })); hair.position.set(0, -.25, -.06); neck.add(hair);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.19, 12, 8, 0, 6.3, 0, 1.6), new THREE.MeshStandardMaterial({ color: 0x050505 })); cap.position.set(0, .03, -.03); neck.add(cap);
  for (const x of [-.07, .07]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 6), dark); e.scale.set(1, 1.5, .6); e.position.set(x, .02, .15); neck.add(e); }
  const mo = new THREE.Mesh(new THREE.SphereGeometry(.045, 8, 6), dark); mo.scale.set(.9, 2.2, .5); mo.position.set(0, -.07, .155); neck.add(mo);
  const fp = new THREE.Mesh(new THREE.PlaneGeometry(.3, .38), faceMat); fp.position.set(0, 0, .165); fp.userData.face = 1; neck.add(fp);
  dressUp(neck, 0, 1);
  // الإيدين: كل واحدة pivot عند الكتف
  const arms = [];
  for (const sd of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(sd * .32, 1.35, .22); sh.rotation.set(-.9, 0, sd * -.15); hip.add(sh);
    const a = new THREE.Mesh(new THREE.CylinderGeometry(.055, .04, 1.1, 6), dm); a.position.y = -.55; sh.add(a);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(.05, 6, 5), skin); hand.position.y = -1.12; sh.add(hand);
    arms.push(sh);
  }
  g.scale.setScalar(scale);
  g.userData.p = { hip, neck, arms, body };
  g.userData.ph = Math.random() * 6.28;
  scene.add(g); return g;
}
function spiritAnim(g, dt, moving, speed = 1) {
  const p = g.userData.p; if (!p) return;
  g.userData.ph = (g.userData.ph || 0) + dt * (moving ? 6.4 * speed : 1.15);
  const ph = g.userData.ph, s1 = Math.sin(ph), c1 = Math.cos(ph);
  const amp = moving ? .52 : .055;
  p.arms[0].rotation.x = -.9 + s1 * amp;
  p.arms[1].rotation.x = -.9 - s1 * amp;
  p.hip.position.y = moving ? Math.abs(c1) * .045 : Math.sin(ph * .8) * .008;
  p.hip.rotation.z = moving ? s1 * .055 : 0;
  p.hip.rotation.y = moving ? c1 * .045 : 0;
  p.neck.rotation.x = moving ? -.05 + s1 * .045 : s1 * .02;
  p.neck.rotation.z = moving ? -s1 * .035 : 0;
  p.body.scale.y = 1 + (moving ? Math.abs(c1) * .02 : 0);
}
const spirits = [];
function addSpirit(x, z, rotY, dress, name, line, opts = {}) { const m = makeSpirit(dress, opts.scale || 1); m.position.set(x, 0, z); m.rotation.y = rotY; if (opts.crouch) m.scale.y = .62; spirits.push({ m, x, z, rotY, line, state: 0, t: 0, name, home: m.position.clone() }); }
addSpirit(SCH.x + 5, SCH.z - 6.8, 0, 0x232326, 'school', 'ماتسبنيش لوحدي', {});
addSpirit(KHA.x + 1.5, KHA.z + 3, 3.1, 0x1c1c20, 'kharaba', 'كنت مستنيك', { crouch: true });
addSpirit(GRA.x - 5.6, GRA.z + 1.4, -1.57, 0x17171b, 'grandma', 'يا يوسف... تعالى', {});
addSpirit(CEM.x - 2, CEM.z - 2, 3.1, 0x232326, 'cemetery', 'ده مكانك', {});

// ---------- تفاصيل جو الرعب: كتابة على الحيطة، جثث وآثار دم، مخابي إضافية ----------
const vanishFigs = [];
function makeVanish() { const m = makeSpirit(0x8f8a7c, 1.04); m.visible = false; scene.add(m); vanishFigs.push({ m, litT: 0, cool: 4 }); }
makeVanish(); makeVanish();
const wallSigns = [];
const WALL_LINES = ['متبصش وراك', 'هي شايفاني', 'الست مش ستك', 'يوسف ارجع', 'مفيش خروج من هنا', 'اللي سمع كلامها مارجعش'];
function wallSignMesh(x, z, rotY, text) {
  const g = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.3, .14), new THREE.MeshStandardMaterial({ color: 0x120f0d, roughness: 1 }));
  panel.position.y = 1.15; g.add(panel);
  const [cc, cx] = cv(512, 384);
  cx.clearRect(0, 0, 512, 384);
  cx.font = 'bold 76px Tahoma'; cx.textAlign = 'center'; cx.direction = 'rtl';
  cx.fillStyle = 'rgba(198,26,26,1)';
  cx.fillText(text, 256, 200);
  const tt = new THREE.CanvasTexture(cc); tt.needsUpdate = true;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.95), new THREE.MeshBasicMaterial({ map: tt, transparent: true, opacity: .6 }));
  face.position.set(0, 1.2, .081); g.add(face);
  g.position.set(x, 0, z); g.rotation.y = rotY; scene.add(g);
  colliders.push({ x0: x - 1.4, x1: x + 1.4, z0: z - .3, z1: z + .3 });
  wallSigns.push({ m: face, x, z });
}
{
  const spots = [[streetC[1] + 9, streetC[0] - 9], [streetC[3] - 10, streetC[4] + 8], [SCH.x - 8, SCH.z + 6], [KHA.x + 7, KHA.z - 6], [GRA.x + 6, GRA.z + 5], [CEM.x - 6, CEM.z + 6]];
  spots.forEach((sp, i) => { const f = freeSpot(sp[0], sp[1], 1.6); if (f) wallSignMesh(f[0], f[1], Math.atan2(streetC[2] - f[0], streetC[2] - f[1]), WALL_LINES[i]); });
}
function corpseAt(x, z, rotY) {
  const g = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: 0x39352f, roughness: 1 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.2, .24, 1.0, 8), cloth); body.rotation.z = Math.PI / 2; body.position.y = .2; g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.16, 10, 8), new THREE.MeshStandardMaterial({ color: 0x9a8a74, roughness: 1 })); head.position.set(.62, .22, 0); g.add(head);
  for (const sd of [-1, 1]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(.09, .08, .72, 6), cloth); leg.rotation.z = Math.PI / 2; leg.rotation.y = sd * .12; leg.position.set(-.72, .16, sd * .16); g.add(leg); }
  const [bc, bx] = cv(128, 128);
  const gr = bx.createRadialGradient(64, 64, 4, 64, 64, 60); gr.addColorStop(0, 'rgba(92,8,8,.85)'); gr.addColorStop(1, 'rgba(60,4,4,0)');
  bx.fillStyle = gr; bx.fillRect(0, 0, 128, 128);
  const bl = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), transparent: true, opacity: .9, depthWrite: false }));
  bl.rotation.x = -Math.PI / 2; bl.position.set(-.3, .012, 0); g.add(bl);
  g.position.set(x, 0, z); g.rotation.y = rotY; scene.add(g);
}
[[streetC[2] + 12, streetC[1] - 12], [KHA.x - 9, KHA.z + 9], [CEM.x + 8, CEM.z - 8], [GRA.x - 7, GRA.z - 7]].forEach((sp, i) => { const f = freeSpot(sp[0], sp[1], 1.2); if (f) corpseAt(f[0], f[1], i * 1.3); });
[[streetC[1] - 8, streetC[2] + 8], [streetC[4] - 8, streetC[3] + 7], [SCH.x + 9, SCH.z + 9]].forEach((sp, i) => { const f = freeSpot(sp[0], sp[1], 1.3); if (f) wardrobe(f[0], f[1], i % 2 ? Math.PI / 2 : 0); });

// ---------- مناطق جديدة: قبو تحت الأرض + سطح بيت ----------
const ZONES = { base: { x: 210, z: 210, gy: -3.2 }, roof: { x: 210, z: 120, gy: 12 } };
const zoneProps = [];
function zoneLabel(x, y, z, rotY, text, color) {
  const [cc, cx] = cv(512, 176);
  cx.clearRect(0, 0, 512, 176);
  cx.font = 'bold 44px Tahoma'; cx.textAlign = 'center'; cx.direction = 'rtl';
  cx.fillStyle = color || 'rgba(190,190,170,.9)';
  const lines = [''];
  for (const w of text.split(' ')) {
    const t = lines[lines.length - 1] ? lines[lines.length - 1] + ' ' + w : w;
    if (cx.measureText(t).width > 480 && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = t;
  }
  lines.slice(0, 2).forEach((l, i) => cx.fillText(l, 256, lines.length > 1 ? 78 + i * 56 : 108));
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, .756), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cc), transparent: true, opacity: .92, side: THREE.DoubleSide, fog: false }));
  m.position.set(x, y, z); m.rotation.y = rotY; scene.add(m);
}
function buildZones() {
  const B = ZONES.base, R = ZONES.roof;
  const stone = new THREE.MeshStandardMaterial({ color: 0x3a2f24, roughness: 1 });
  const darkStone = new THREE.MeshStandardMaterial({ color: 0x2e261d, roughness: 1 });
  // ---- القبو ----
  const bf = new THREE.Mesh(new THREE.BoxGeometry(22, .3, 22), darkStone); bf.position.set(B.x, B.gy - .15, B.z); scene.add(bf);
  for (const e of [[0, -11, 22, 1], [0, 11, 22, 1], [-11, 0, 1, 22], [11, 0, 1, 22]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(e[2], 3.6, e[3]), stone);
    m.position.set(B.x + e[0], B.gy + 1.8, B.z + e[1]); scene.add(m);
    colliders.push({ x0: B.x + e[0] - e[2] / 2, x1: B.x + e[0] + e[2] / 2, z0: B.z + e[1] - e[3] / 2, z1: B.z + e[1] + e[3] / 2 });
  }
  const bceil = new THREE.Mesh(new THREE.BoxGeometry(22, .3, 22), stone); bceil.position.set(B.x, B.gy + 3.6, B.z); scene.add(bceil);
  for (const d of [[-6.5, -6.5], [6.5, 6.5], [0, 0], [-7, 7]]) { const l = new THREE.PointLight(0xffa05a, 22, 28, 2); l.position.set(B.x + d[0], B.gy + 2.6, B.z + d[1]); scene.add(l); }
  for (const d of [[-6.5, -6.5], [6.5, 6.5], [0, 0], [-7, 7]]) { const st = new THREE.Mesh(new THREE.CylinderGeometry(.14, .14, .6, 6), new THREE.MeshBasicMaterial({ color: 0xffc184 })); st.position.set(B.x + d[0], B.gy + .3, B.z + d[1]); scene.add(st); }
  // مشاعل على الحيطة
  for (const d of [[0, -10.6, 0], [0, 10.6, Math.PI], [-10.6, 0, Math.PI / 2], [10.6, 0, -Math.PI / 2]]) {
    const ho = new THREE.Group();
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.08, .08, .5), metal); arm.position.set(0, 2.5, .25); ho.add(arm);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(.13, .45, 7), new THREE.MeshBasicMaterial({ color: 0xff9a3c })); fl.position.set(0, 2.75, .48); ho.add(fl);
    const gl = new THREE.PointLight(0xff8a3a, 7, 11, 2); gl.position.set(0, 2.75, .6); ho.add(gl);
    ho.position.set(B.x + d[0], B.gy, B.z + d[1]); ho.rotation.y = d[2]; scene.add(ho);
  }
  // صناديق وبراميل
  for (const d of [[-7.4, 3.6, 1.1], [-6.0, 5.4, .9], [6.6, -5.6, 1.2], [4.4, 7.2, 1.0]]) crateAt(B.x + d[0], B.z + d[1], d[2], d[0] * .7);
  for (const d of [[-8.6, -3.2], [8.4, 4.8]]) { const br = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, 1.15, 10), metal); br.position.set(B.x + d[0], B.gy + .58, B.z + d[1]); scene.add(br); }
  // جرار وخيش ومواسير وحبكة نور
  for (let i = 0; i < 5; i++) clayJar(B.x - 7.4 + i * 1.15, B.z - 9.5 + (i % 2) * .35, .9 + (i % 3) * .12, B.gy);
  sack(B.x + 6.6, B.z - 8.4, B.gy, .4); sack(B.x + 7.5, B.z - 7.6, B.gy, 1.1); sack(B.x + 5.9, B.z - 7.9, B.gy, -.5);
  pipeRun(B.x, B.gy + 3.32, B.z - 4.2, 13); pipeRun(B.x + 3, B.gy + 3.32, B.z + 5.4, 11);
  { const wire = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 1.1, 5), dark); wire.position.set(B.x - 2.5, B.gy + 3.0, B.z + 2.2); scene.add(wire);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.11, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); bulb.position.set(B.x - 2.5, B.gy + 2.42, B.z + 2.2); scene.add(bulb);
    const bl = new THREE.PointLight(0xffc98a, 9, 10, 2); bl.position.set(B.x - 2.5, B.gy + 2.3, B.z + 2.2); scene.add(bl); }
  corpseAt(B.x - 3, B.z + 4, .7);
  zoneLabel(B.x, B.gy + 1.7, B.z - 10.9, 0, 'اللي نزل هنا مطلعش', 'rgba(180,30,30,.95)');
  // ladder up out of the basement
  const lad = new THREE.Group();
  for (const sd of [-1, 1]) { const r1 = new THREE.Mesh(new THREE.BoxGeometry(.09, 3.2, .09), wood); r1.position.set(sd * .3, 1.6, 0); lad.add(r1); }
  for (let i = 0; i < 7; i++) { const st2 = new THREE.Mesh(new THREE.BoxGeometry(.7, .07, .07), wood); st2.position.set(0, .3 + i * .45, 0); lad.add(st2); }
  lad.position.set(B.x + 9, B.gy, B.z - 9); scene.add(lad);
  zoneProps.push({ x: B.x + 9, z: B.z - 9, back: true, label: 'اطلع من السلم' });
  // ---- السطح ----
  const rf = new THREE.Mesh(new THREE.BoxGeometry(18, .4, 18), new THREE.MeshStandardMaterial({ color: 0x3a332c, roughness: 1 }));
  rf.position.set(R.x, R.gy - .2, R.z); scene.add(rf);
  for (const e of [[0, -9, 18, .6], [0, 9, 18, .6], [-9, 0, .6, 18], [9, 0, .6, 18]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(e[2], 1.1, e[3]), parapetMat);
    m.position.set(R.x + e[0], R.gy + .55, R.z + e[1]); scene.add(m);
    colliders.push({ x0: R.x + e[0] - e[2] / 2, x1: R.x + e[0] + e[2] / 2, z0: R.z + e[1] - e[3] / 2, z1: R.z + e[1] + e[3] / 2 });
  }
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2, 12), metal); tank.position.set(R.x + 4, R.gy + 1, R.z - 4); scene.add(tank);
  const rl = new THREE.PointLight(0xffd9a0, 13, 30, 2); rl.position.set(R.x, R.gy + 2.4, R.z); scene.add(rl);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd9a0 })); bulb.position.set(R.x, R.gy + 2.3, R.z); scene.add(bulb);
  // street far below, so the roof reads as high up
  const below = new THREE.Mesh(new THREE.BoxGeometry(160, .2, 160), new THREE.MeshStandardMaterial({ color: 0x0c0a09, roughness: 1 }));
  below.position.set(R.x, 0, R.z); scene.add(below);
  for (const d of [[-14, 6], [10, -12], [-8, -16]]) { const pl = new THREE.PointLight(0x9fb4ff, 4, 22, 2); pl.position.set(R.x + d[0], 4.5, R.z + d[1]); scene.add(pl); }
  // حبل غسيل على السطح
  for (const sd of [-1, 1]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 2.5, 6), metal); pole.position.set(R.x + sd * 6, R.gy + 1.25, R.z + 5.6); scene.add(pole); }
  const cline = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, 12, 4), new THREE.MeshBasicMaterial({ color: 0xbdb6a4 })); cline.rotation.z = Math.PI / 2; cline.position.set(R.x, R.gy + 2.4, R.z + 5.6); scene.add(cline);
  [[-3.6, 0x8d7f6a], [-1.2, 0x6f6357], [1.6, 0x9a8b74], [4.0, 0x5d554b]].forEach(([dx, cc]) => {
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.5), new THREE.MeshStandardMaterial({ color: cc, roughness: 1, side: THREE.DoubleSide }));
    cl.position.set(R.x + dx, R.gy + 1.6, R.z + 5.6); cl.rotation.y = .05; scene.add(cl);
  });
  // برج حمام + هوائيات + دكة
  { const pg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.1, 1.6), new THREE.MeshStandardMaterial({ color: 0x6d5a44, roughness: 1 })); body.position.y = 1.05; pg.add(body);
    const roofT = new THREE.Mesh(new THREE.ConeGeometry(1.5, .9, 4), new THREE.MeshStandardMaterial({ color: 0x4a3d2e, roughness: 1 })); roofT.position.y = 2.5; roofT.rotation.y = Math.PI / 4; pg.add(roofT);
    for (let i = 0; i < 9; i++) { const h = new THREE.Mesh(new THREE.BoxGeometry(.22, .22, .1), new THREE.MeshStandardMaterial({ color: 0x14100c, roughness: 1 })); h.position.set(-.62 + (i % 3) * .62, .55 + Math.floor(i / 3) * .55, .81); pg.add(h); }
    for (let i = 0; i < 4; i++) { const pi = new THREE.Mesh(new THREE.SphereGeometry(.09, 8, 6), new THREE.MeshStandardMaterial({ color: 0x9a9a96, roughness: .9 })); pi.scale.set(1, .8, 1.5); pi.position.set(-1.2 + i * .8, .28, .5 + (i % 2) * .3); pg.add(pi); }
    pg.position.set(R.x + 5.6, R.gy, R.z - 6.2); pg.rotation.y = -.5; scene.add(pg);
    colliders.push({ x0: R.x + 4.4, x1: R.x + 6.8, z0: R.z - 7.4, z1: R.z - 5.0 }); }
  for (const d of [[-6.6, 3.4], [6.2, 4.2]]) { const pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 3.4, 6), metal); pole.position.set(R.x + d[0], R.gy + 1.7, R.z + d[1]); scene.add(pole);
    for (let i = 0; i < 3; i++) { const bar = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, 1.1 - i * .2, 5), metal); bar.rotation.z = Math.PI / 2; bar.position.set(R.x + d[0], R.gy + 2.2 + i * .45, R.z + d[1]); scene.add(bar); } }
  { const bench = new THREE.Group(); const seat = new THREE.Mesh(new THREE.BoxGeometry(1.7, .08, .5), wood); seat.position.y = .45; bench.add(seat);
    for (const sx of [-.75, .75]) { const lg = new THREE.Mesh(new THREE.BoxGeometry(.1, .45, .45), wood); lg.position.set(sx, .22, 0); bench.add(lg); }
    bench.position.set(R.x - 6.2, R.gy, R.z + 2.2); bench.rotation.y = .4; scene.add(bench); }
  // أوضة السلم (بيت الدرج) على السطح
  const bh = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 3), new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 1 })); bh.position.set(R.x - 3.6, R.gy + 1.3, R.z - 4.6); scene.add(bh);
  colliders.push({ x0: R.x - 5.3, x1: R.x - 1.9, z0: R.z - 6.1, z1: R.z - 3.1 });
  const bdoor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.9), new THREE.MeshStandardMaterial({ color: 0x1d1712, roughness: 1 })); bdoor.position.set(R.x - 1.88, R.gy + .95, R.z - 4.6); bdoor.rotation.y = Math.PI / 2; scene.add(bdoor);
  // طبق دش
  const dish = new THREE.Mesh(new THREE.SphereGeometry(.85, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8a8a86, roughness: .8, side: THREE.DoubleSide })); dish.rotation.set(Math.PI * .68, 0, .5); dish.position.set(R.x + 5.4, R.gy + 1.5, R.z + 3.4); scene.add(dish);
  // بيوت الحارة تحت السطح
  for (const d of [[-26, 30, 16, 14], [22, 34, 14, 18], [-30, -24, 18, 12], [30, -30, 12, 16]]) {
    const bl = new THREE.Mesh(new THREE.BoxGeometry(d[2], 7, d[3]), new THREE.MeshStandardMaterial({ color: 0x1b1714, roughness: 1 }));
    bl.position.set(R.x + d[0], 3.5, R.z + d[1]); scene.add(bl);
  }
  corpseAt(R.x - 2, R.z + 3, 2.1);
  zoneLabel(R.x, R.gy + 1.4, R.z - 8.6, 0, 'من هنا شايفة كل حاجة', 'rgba(190,190,170,.9)');
  zoneProps.push({ x: R.x - 7, z: R.z + 7, back: true, label: 'انزل من السلم' });
  const rladder = new THREE.Group();
  for (const sd of [-1, 1]) { const r1 = new THREE.Mesh(new THREE.BoxGeometry(.09, 3.2, .09), wood); r1.position.set(sd * .3, 1.6, 0); rladder.add(r1); }
  for (let i = 0; i < 7; i++) { const st3 = new THREE.Mesh(new THREE.BoxGeometry(.7, .07, .07), wood); st3.position.set(0, .3 + i * .45, 0); rladder.add(st3); }
  rladder.position.set(R.x - 7, R.gy, R.z + 7); scene.add(rladder);
}
buildZones();
{ const s1 = freeSpot(KHA.x + 13, KHA.z + 4, 2.6); if (s1) makeMasked({ x: s1[0], z: s1[1], kind: 'lure', cloth: 0x1b1420, maskCol: '#e2dac9' });
  const s2 = freeSpot(GRA.x - 13, GRA.z + 2, 2.6); if (s2) makeMasked({ x: s2[0], z: s2[1], kind: 'pull', cloth: 0x120f18, maskCol: '#0d0d10', to: { x: CEM.x - 13, z: CEM.z + 13 } });
  const s3 = freeSpot(CEM.x + 13, CEM.z - 3, 2.6); if (s3) makeMasked({ x: s3[0], z: s3[1], kind: 'chase', cloth: 0x1d1618, maskCol: '#cfc7b6' }); }
// props in the town that lead to the zones
function zoneEntrance(x, z, zone, label, col) {
  const g = new THREE.Group();
  const hatch = new THREE.Mesh(new THREE.BoxGeometry(1.5, .12, 1.5), new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 1 }));
  hatch.position.y = .06; g.add(hatch);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(1.7, .18, .12), wood); rim.position.set(0, .12, -.8); g.add(rim);
  const ring = new THREE.Object3D(); ring.position.y = .04; g.add(ring);
  const gl2 = new THREE.PointLight(0xff5a33, 3.4, 7.5, 2); gl2.position.set(0, 1.1, 0); g.add(gl2);
  g.position.set(x, 0, z); scene.add(g);
  zoneProps.push({ x, z, zone, label, tx: x, tz: z, ring });
  zoneLabel(x, 1.5, z - .1, Math.PI, label, col || 'rgba(210,210,190,.95)');
  return g;
}
{ const a1 = freeSpot(KHA.x + 13, KHA.z - 5, 2.4); if (a1) zoneEntrance(a1[0], a1[1], 'base', 'فتحة القبو — اضغط زر الايد');
  const a2 = freeSpot(SCH.x - 13, SCH.z - 5, 2.4); if (a2) zoneEntrance(a2[0], a2[1], 'roof', 'سلم السطح — اضغط زر الايد'); }
function useZone(zp) {
  if (zp.zone) {
    const Z = ZONES[zp.zone];
    S.zoneBack = { x: S.pos.x, z: S.pos.z };
    S.pos.set(Z.x, 1.65, Z.z); S.gy = Z.gy; S.san = Math.max(0, (S.san == null ? 100 : S.san) - 6);
    burst(.6, .3, 700, 'lowpass');
    say(zp.zone === 'base' ? 'قبو تحت الأرض... الهوا تقيل هنا' : 'السطح... الحارة كلها تحت رجلك', 3500);
  } else if (zp.back) {
    const b = S.zoneBack || { x: streetC[0], z: streetC[0] };
    S.pos.set(b.x, 1.65, b.z); S.gy = 0;
    burst(.5, .25, 800, 'lowpass'); say('رجعت للحارة', 2200);
  }
}


function nearestHide(x, z) { let best = null, bd = 1e9; for (const sp of hideSpots) { const dd = Math.hypot(sp.x - x, sp.z - z); if (dd < bd) { bd = dd; best = sp; } } return best; }
function spiritTick(dt) {
  for (const sp of spirits) {
    const d = Math.hypot(sp.m.position.x - S.pos.x, sp.m.position.z - S.pos.z);
    if (sp.state === 0) { sp.m.visible = true; sp.m.position.copy(sp.home); sp.m.rotation.y = sp.rotY; spiritAnim(sp.m, dt, false); if (d < 5) { sp.state = 1; sp.t = 0; S.scare = 1; if (AC) { burst(.7, .7, 2500, 'highpass'); tone(520, .9, 'sawtooth', .3, 90); } speak(sp.line); say('في حد جوه البيت...', 2500); } }
    else if (sp.state === 1) { sp.t += dt; spiritAnim(sp.m, dt, true, 1);
      sp.stepT = (sp.stepT || 0) - dt; if (sp.stepT <= 0 && d < 15 && AC) { sp.stepT = .52; burst(.09, .1, 320, 'lowpass'); tone(58, .16, 'sine', .16); } sp.m.rotation.y = Math.atan2(S.pos.x - sp.m.position.x, S.pos.z - sp.m.position.z); const dir = _v.set(S.pos.x - sp.m.position.x, 0, S.pos.z - sp.m.position.z).normalize(); if (d > 1.6) { sp.m.position.x += dir.x * 2.2 * dt; sp.m.position.z += dir.z * 2.2 * dt; } S.danger = Math.max(S.danger, .7); if (d < 2.2 || sp.t > 2.6) { sp.state = 2; sp.t = 0; sp.hide = nearestHide(sp.m.position.x, sp.m.position.z); } }
    else if (sp.state === 2) { sp.t += dt; spiritAnim(sp.m, dt, true, 1.4);
      const hx = sp.hide ? sp.hide.x : sp.home.x, hz = sp.hide ? sp.hide.z : sp.home.z;
      const hd = Math.hypot(hx - sp.m.position.x, hz - sp.m.position.z);
      sp.m.rotation.y = Math.atan2(hx - sp.m.position.x, hz - sp.m.position.z);
      if (hd > .9) { const k = Math.min(hd, 3.6 * dt); sp.m.position.x += (hx - sp.m.position.x) / hd * k; sp.m.position.z += (hz - sp.m.position.z) / hd * k; }
      if (hd <= .95 || sp.t > 3.5) { sp.state = 3; sp.t = 0; sp.m.visible = false; }
    }
    else if (sp.state === 3) { sp.t += dt; if (d > 20 && sp.t > 12) { sp.state = 0; sp.t = 0; sp.m.visible = true; sp.m.position.copy(sp.home); } }
    else if (sp.state === 2) { sp.t += dt; if (d > 22 && sp.t > 6) sp.state = 0; }
  }
}

var _x; const jumper = makeSpirit(0x7e7666, 1.2); jumper.visible = false; let J = { st: 0, t: 0, next: 28 };
function scream() { if (!AC) return; burst(1.1, .9, 2800, 'highpass'); tone(1400, 1, 'sawtooth', .5, 160); tone(700, .9, 'square', .25, 90); const o = AC.createOscillator(), g = AC.createGain(), f = AC.createBiquadFilter(); o.type = 'sawtooth'; f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(900, AC.currentTime); f.frequency.exponentialRampToValueAtTime(3200, AC.currentTime + .8); o.frequency.value = 330; g.gain.setValueAtTime(.5, AC.currentTime); g.gain.exponentialRampToValueAtTime(.001, AC.currentTime + 1.1); o.connect(f).connect(g).connect(master); o.start(); o.stop(AC.currentTime + 1.2); }
function setFigOpacity(g, o) { g.traverse(m => { if (!m.material) return; const mats = Array.isArray(m.material) ? m.material : [m.material]; for (const mm of mats) { if (mm.userData.baseOp === undefined) mm.userData.baseOp = mm.opacity; mm.transparent = true; mm.opacity = mm.userData.baseOp * o; } }); }
function jumperTick(dt) {
  if (J.st === 0) { J.next -= dt; if (J.next <= 0) { // يظهر من ورا اللاعب مش في وشه
      const a = S.yaw + Math.PI + rr(-1.0, 1.0); const dd = 8 + rnd() * 3; const p = new THREE.Vector3(S.pos.x - Math.sin(a) * dd, 0, S.pos.z - Math.cos(a) * dd); const q = p.clone(); collide(q, .5); if (q.distanceTo(p) > .05) { J.next = 3; return; }
      jumper.position.copy(p); jumper.visible = true; jumper.rotation.y = Math.atan2(S.pos.x - p.x, S.pos.z - p.z); J.st = 1; J.t = 0; J.fade = 0; setFigOpacity(jumper, 0); S.scare = Math.max(S.scare, .5); if (AC) { burst(.35, .9, 4000, 'highpass'); tone(110, .5, 'sawtooth', .5, 40); } } }
  else if (J.st === 1) { J.t += dt; const jp2 = jumper.userData.p; if (jp2) { jp2.arms[0].rotation.x = -2.5; jp2.arms[1].rotation.x = -2.5; jp2.neck.rotation.x = -.25; } S.danger = 1; jumper.rotation.y = Math.atan2(S.pos.x - jumper.position.x, S.pos.z - jumper.position.z); if (J.t > .55) { J.st = 2; scream(); } }
  else if (J.st === 2) { J.t += dt; spiritAnim(jumper, dt, true, 1.7); const jp = jumper.userData.p; if (jp) { jp.arms[0].rotation.x = -1.9 + Math.sin(J.t * 22) * .5; jp.arms[1].rotation.x = -1.9 - Math.sin(J.t * 22) * .5; } const dx = S.pos.x - jumper.position.x, dz = S.pos.z - jumper.position.z, d = Math.hypot(dx, dz); const sp = 11; if (d > 1.1) { jumper.position.x += dx / d * sp * dt; jumper.position.z += dz / d * sp * dt; } jumper.position.y = Math.sin(J.t * 30) * .05; if (d <= 1.15 || J.t > 1.6) { J.st = 3; J.t = 0; jumper.visible = false; S.scare = 1; $('flash').style.opacity = 1; S.shake = .6; } }
  else if (J.st === 3) { J.t += dt; if (J.t > 1) { J.st = 0; J.next = rr(45, 85); } }
  if (J.fade !== undefined && J.fade < 1) { J.fade = Math.min(1, J.fade + dt * 2.2); setFigOpacity(jumper, J.fade); }
  if (S.shake > 0) { S.shake -= dt; camera.rotation.x += (Math.random() - .5) * .08 * S.shake; camera.rotation.y += (Math.random() - .5) * .08 * S.shake; }
}

// ---------- graveyard rise scene (\u0623\u0628\u0648 \u0639\u0645\u0627\u0645\u0629 \u0637\u0627\u0644\u0639 \u0645\u0646 \u0627\u0644\u0642\u0628\u0631) ----------
const RISE = { st: 0, t: 0, spot: new THREE.Vector3(CEM.x - 3, 0, CEM.z + 1) };
let riseG = null, risePts = null, crackM = null, moundM = null;
{
  const [cc, cx2] = cv(256, 256); cx2.clearRect(0, 0, 256, 256);
  cx2.strokeStyle = 'rgba(8,5,3,.95)'; cx2.lineWidth = 5; cx2.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const a0 = i / 9 * 6.28 + rr(-.2, .2); cx2.beginPath(); cx2.moveTo(128 + Math.cos(a0) * 10, 128 + Math.sin(a0) * 10); let rad = 10; for (let k = 0; k < 6; k++) { rad += rr(8, 20); const wob = rr(-.35, .35); cx2.lineTo(128 + Math.cos(a0 + wob) * rad, 128 + Math.sin(a0 + wob) * rad); } cx2.stroke(); }
  const grd = cx2.createRadialGradient(128, 128, 4, 128, 128, 40); grd.addColorStop(0, 'rgba(5,3,2,.98)'); grd.addColorStop(1, 'rgba(5,3,2,0)'); cx2.fillStyle = grd; cx2.beginPath(); cx2.arc(128, 128, 44, 0, 7); cx2.fill();
  crackM = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: tex(cc), transparent: true, depthWrite: false }));
  crackM.rotation.x = -Math.PI / 2; crackM.position.set(RISE.spot.x, .045, RISE.spot.z); crackM.visible = false; scene.add(crackM);
  moundM = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 8, 0, 6.3, 0, 1.2), new THREE.MeshStandardMaterial({ map: dirtTex(), roughness: 1 }));
  moundM.scale.y = 0; moundM.position.set(RISE.spot.x, 0, RISE.spot.z); scene.add(moundM);
  const N = 260; const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
  for (let k = 0; k < N; k++) pos[k * 3 + 1] = -50;
  const [pc, pxc] = cv(32, 32); const pg = pxc.createRadialGradient(16, 16, 1, 16, 16, 16); pg.addColorStop(0, 'rgba(255,255,255,1)'); pg.addColorStop(1, 'rgba(255,255,255,0)'); pxc.fillStyle = pg; pxc.fillRect(0, 0, 32, 32);
  const pgeo = new THREE.BufferGeometry(); pgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  risePts = new THREE.Points(pgeo, new THREE.PointsMaterial({ size: .22, map: tex(pc), color: 0x6b5136, transparent: true, opacity: .95, depthWrite: false }));
  risePts.visible = false; risePts.frustumCulled = false; risePts.userData = { pos, vel, life, N, next: 0 }; scene.add(risePts);
}
function spawnDirt(n, pow) { const u = risePts.userData; for (let i = 0; i < n; i++) { const k = u.next = (u.next + 1) % u.N; const a = rnd() * 6.28, r = rnd() * 1.1;
  u.pos[k * 3] = RISE.spot.x + Math.cos(a) * r; u.pos[k * 3 + 1] = rr(.1, .5); u.pos[k * 3 + 2] = RISE.spot.z + Math.sin(a) * r;
  u.vel[k * 3] = Math.cos(a) * rr(.2, 1.6) * pow; u.vel[k * 3 + 1] = rr(2.5, 6.5) * pow; u.vel[k * 3 + 2] = Math.sin(a) * rr(.2, 1.6) * pow; u.life[k] = rr(.8, 1.6); } }
function riseStart() { if (RISE.st) return; RISE.st = 1; RISE.t = 0; crackM.visible = true; crackM.scale.setScalar(.2);
  const _inner = ghostModel ? prepGhostModel(ghostModel.clone()) : mGhost.clone();
  if (!ghostModel) { const ll = []; _inner.traverse(o => { if (o.isLight) ll.push(o); }); ll.forEach(o => { o.intensity = 3; }); }
  riseG = new THREE.Group(); riseG.add(_inner);
  addGhostEyes(riseG);
  const el2 = new THREE.PointLight(0xff2010, 3, 9, 2); el2.position.set(0, 2.35, .7); riseG.add(el2);
  riseG.position.set(RISE.spot.x, -2.7, RISE.spot.z); riseG.rotation.y = rr(0, 6.28); scene.add(riseG);
  if (AC) { burst(2.2, .8, 160, 'lowpass'); tone(38, 2.4, 'sine', .5, 30); tone(90, 1.2, 'sawtooth', .2, 45); }
  S.shake = 1.2; S.scare = .6;
  say('\u0627\u0644\u0623\u0631\u0636 \u0628\u062a\u062a\u0634\u0642\u0642... \u0641\u064a \u062d\u0627\u062c\u0629 \u0637\u0627\u0644\u0639\u0629 \u0645\u0646 \u0627\u0644\u0642\u0628\u0631!', 5000); speak('\u0627\u0637\u0644\u0639 \u0627\u062c\u0631\u064a');
}
function riseTick(dt) { if (!RISE.st) return; RISE.t += dt; const t = RISE.t;
  if (RISE.st === 1) {
    crackM.scale.setScalar(Math.min(1, .2 + t * 1.2));
    moundM.scale.y = Math.min(.55, t * .3); moundM.scale.x = moundM.scale.z = Math.min(1, .3 + t * .8);
    if (t < 3.2) spawnDirt(9, t < .8 ? 1.5 : 1);
    S.shake = Math.max(S.shake, t < 2.5 ? .8 : 0);
    if (t > 1.2 && riseG) { const k = Math.min(1, (t - 1.2) / 4.2); const e = 1 - (1 - k) * (1 - k); riseG.position.y = -2.7 + e * 2.7; riseG.rotation.y += dt * .15 * (1 - k); }
    if (t > 5.6) { RISE.st = 2; ghost.position.set(RISE.spot.x, 0, RISE.spot.z); gtimer = 0; if (riseG) { scene.remove(riseG); riseG = null; } scream(); S.danger = 1; }
  }
  const u = risePts.userData; let any = false;
  for (let k = 0; k < u.N; k++) { if (u.life[k] <= 0) continue; any = true; u.life[k] -= dt; u.vel[k * 3 + 1] -= 9.8 * dt;
    u.pos[k * 3] += u.vel[k * 3] * dt; u.pos[k * 3 + 1] += u.vel[k * 3 + 1] * dt; u.pos[k * 3 + 2] += u.vel[k * 3 + 2] * dt;
    if (u.pos[k * 3 + 1] < .02) { u.pos[k * 3 + 1] = .02; u.vel[k * 3 + 1] *= -.25; u.vel[k * 3] *= .6; u.vel[k * 3 + 2] *= .6; }
    if (u.life[k] <= 0) u.pos[k * 3 + 1] = -50; }
  risePts.visible = any; if (any) risePts.geometry.attributes.position.needsUpdate = true;
}

// ---------- talismans ----------
const talismans = [];
const tPositions = talismanSpots.map(p => [p[0], p[1]]);
// battery pickups
const batSpots = [[-52, -13], [-39, 52], [26, -39], [39, 26], [-13, 13], [13, 65], [90, 13], [131, 13]];
const batItems = [];
const batGroup = (() => {
  const g = new THREE.Group();
  const sleeveTex = (() => { const [c, x] = cv(64, 128); x.fillStyle = '#1d3a24'; x.fillRect(0, 0, 64, 128); x.fillStyle = '#0f1f14'; x.fillRect(0, 0, 64, 10); x.fillRect(0, 118, 64, 10);
    x.fillStyle = '#c8d8b0'; x.fillRect(6, 46, 52, 4); x.fillRect(6, 82, 52, 4);
    x.fillStyle = '#9ad86a'; x.beginPath(); x.moveTo(34, 34); x.lineTo(22, 66); x.lineTo(31, 66); x.lineTo(26, 94); x.lineTo(42, 58); x.lineTo(32, 58); x.closePath(); x.fill();
    for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(0,0,0,${(.05 + Math.random() * .18).toFixed(2)})`; x.fillRect(Math.random() * 64, Math.random() * 128, 1 + Math.random() * 4, 1 + Math.random() * 6); }
    return tex(c); })();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.105, .105, .30, 16), new THREE.MeshStandardMaterial({ map: sleeveTex, color: 0xffffff, roughness: .5, metalness: .25, emissive: 0x123d1c, emissiveIntensity: .55 }));
  g.add(body);
  const capT = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .035, 14), new THREE.MeshStandardMaterial({ color: 0x9aa2a8, roughness: .3, metalness: .95 })); capT.position.y = .166; g.add(capT);
  const capB = new THREE.Mesh(new THREE.CylinderGeometry(.105, .105, .022, 16), new THREE.MeshStandardMaterial({ color: 0x8b9399, roughness: .35, metalness: .9 })); capB.position.y = -.16; g.add(capB);
  return g;
})();
for (const [bx, bz] of batSpots) { const bm = batGroup.clone(); bm.position.set(bx, .6, bz); bm.rotation.z = .06; scene.add(bm); batItems.push({ m: bm, got: false }); }
const tGeo = new THREE.OctahedronGeometry(.35, 0);
for (const [x, z] of tPositions) {
  const m = new THREE.Mesh(tGeo, new THREE.MeshBasicMaterial({ color: 0x7dffe0 })); m.position.set(x, 1.3, z);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, 40, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x66ffd8, transparent: true, opacity: .16, fog: false, depthWrite: false })); beam.position.y = 20 - 1.3; m.add(beam);
  const l = new THREE.PointLight(0x66ffd8, 14, 14, 2); m.add(l); scene.add(m); talismans.push({ m, got: false });
}

// ---------- CC0 props: Polygonal Mind Egyptian pack (tomb-chaser-1) ----------
const pmLights = [];
{ const pm = (f, x, z, ry, targetH) => new GLTFLoader().load('pmind/' + f, g => {
    const m = g.scene; const bb = new THREE.Box3().setFromObject(m);
    const h = Math.max(.01, bb.max.y - bb.min.y); const sc = targetH / h;
    m.scale.setScalar(sc); m.position.set(x, -bb.min.y * sc, z); m.rotation.y = ry || 0;
    m.traverse(o => { if (o.isMesh) o.castShadow = false; });
    scene.add(m);
  });
  // statues
  pm('GodAnubis_Art.glb', CEM.x + 2.5, CEM.z, .35, 2.6);
  pm('GodBastet_Art.glb', KHA.x - 4.5, KHA.z - 3, -.5, 1.9);
  // canopic jars
  pm('Jar01_Art.glb', CEM.x - 3, CEM.z + 4.2, .3, .9);
  pm('Jar01_Art.glb', CEM.x - 2.1, CEM.z + 5.3, 1.1, .8);
  pm('Jar01_Art.glb', KHA.x + 2.5, KHA.z + 4.5, .7, .85);
  // torches + flickering light
  for (const [tx, tz] of [[CEM.x - 7.5, CEM.z + 7], [CEM.x + 8, CEM.z - 4], [KHA.x + 5, KHA.z + 5.5]]) {
    pm('FireTorch01_Art.glb', tx, tz, 0, 1.5);
    const L = new THREE.PointLight(0xff7a2a, 5, 11, 2); L.position.set(tx, 1.5, tz); scene.add(L); pmLights.push(L);
  }
}

// ---------- CC0 props: KayKit Halloween Bits (kaylousberg.com) ----------
{ const put = (n, x, z, ry, sc) => new GLTFLoader().load('skel/' + n + '.gltf', g => {
    const m = g.scene; m.position.set(x, 0, z); m.rotation.y = ry || 0; m.scale.setScalar(sc || 1); scene.add(m);
  });
  const P = [
    ['gravestone', 45.5, 19.5, .3, .55], ['gravestone', 47.5, 32, -.4, .55], ['gravestone', 58.5, 19, .8, .55], ['gravestone', 59.5, 33, -.2, .55],
    ['gravemarker_A', 43.5, 27.5, .5, .6], ['gravemarker_A', 61, 23, -.7, .6],
    ['bone_A', 50, 24, .9, .8], ['bone_A', 55.5, 30.5, 2.1, .8], ['bone_A', 48.5, 34, .2, .8],
    ['lantern_standing', 42.5, 23, 0, .7], ['lantern_standing', 61.5, 30, 0, .7],
    ['tree_dead_small', 42, 34, .4, .8], ['tree_dead_small', 62, 36, 1.2, .8]
  ];
  for (const [n, x, z, r2, sc] of P) put(n, x, z, r2, sc);
}

// ---------- second enemy: عظام المقابر (KayKit Skeleton, CC0) ----------
const skel = new THREE.Group(); skel.position.set(CEM.x - 4.5, -1.5, CEM.z + 4.5); scene.add(skel);
window.__skel = skel;
window.__skelSize = () => { const b = new THREE.Box3().setFromObject(skel); return JSON.stringify({ h: +(b.max.y - b.min.y).toFixed(2), minY: +b.min.y.toFixed(2) }); };
window.__skelPose = (n, t) => { if (!skelMixer) return; playSkel(n, 0); skelMixer.update(t || .4); };
window.__skelDbg = () => JSON.stringify({ cur: skelCur && skelCur.getClip().name, w: skelCur && +skelCur.getEffectiveWeight().toFixed(2), t: skelCur && +skelCur.time.toFixed(2), st: skelState, y: +skel.position.y.toFixed(2) });
window.__skelForce = (st) => { skelState = st; skel.position.y = 0; if (st === 'chase') playSkel('Running_A', .2); };
let skelMixer = null, skelActions = {}, skelCur = null, skelReady = false, skelState = 'buried', skelAtkCd = 0, skelRiseT = 0, skelHomeCd = 0;
const SKEL_HOME = { x: CEM.x - 4.5, z: CEM.z + 4.5 };
new GLTFLoader().load('skel/skeleton.glb', g => {
  const m = g.scene;
  const bb = new THREE.Box3().setFromObject(m); const hh = Math.max(.01, bb.max.y - bb.min.y);
  const sc = 1.75 / hh; m.scale.setScalar(sc); m.position.y = -bb.min.y * sc;
  m.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  skel.add(m);
  skelMixer = new THREE.AnimationMixer(m);
  for (const c of g.animations) skelActions[c.name] = skelMixer.clipAction(c);
  skelMixer.addEventListener('finished', () => { if (skelState === 'chase') playSkel('Walking_A', .2); });
  playSkel('Skeletons_Inactive_Floor_Pose', 0);
  skelReady = true;
});
function playSkel(name, fade, once) {
  const a = skelActions[name]; if (!a || a === skelCur) return;
  a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
  a.clampWhenFinished = !!once; a.enabled = true; a.setEffectiveWeight(1);
  if (skelCur) a.crossFadeFrom(skelCur, fade === undefined ? .3 : fade, false);
  a.play(); skelCur = a;
}
function skelHit(d) {
  if (S.inv > 0 || S.over || inSafe()) return;
  S.hp -= d; updHp(); S.inv = 2.6; S.scare = 1; S.shake = 1; $('flash').style.opacity = 1;
  burst(.7, .6, 2400, 'bandpass'); tone(420, .7, 'sawtooth', .35, 90);
  if (S.hp <= 0) { endGame(false); return; }
  say('العضم ضربك! ابعد عنه...', 3000);
}
function skelAwake() {
  if (!skelReady || skelState !== 'buried' || skelHomeCd > 0) return;
  skelState = 'rise'; skelRiseT = 1.7; skel.position.y = -1.5;
  playSkel('Skeletons_Awaken_Floor', .1, true); scream(); burst(.8, .7, 1400, 'lowpass');
  S.scare = Math.max(S.scare, .85); say('حاجة بتطلع من التراب!', 3500);
}

// ---------- نفق المترو المهجور (Modular Subway Tunnels pack) ----------
const TUN_LEVEL = 5;
const TUN = { x0: 76, x1: 144.2, z: 13, halfW: 2.455, end: 144.2, group: null, ready: false, loading: false, tier: null, waitResume: false };
const HB = { x0: -69, x1: 69, z0: -69, z1: 69 };
const TUNB = { x0: 77.6, x1: 143.4, z0: 10.9, z1: 15.1 };
const tunCols = [
  { x0: 76, x1: 77.6, z0: 9, z1: 10.55 }, { x0: 76, x1: 77.6, z0: 15.45, z1: 17 },
  { x0: 76, x1: 144.2, z0: 10.2, z1: 10.6 }, { x0: 76, x1: 144.2, z0: 15.4, z1: 15.8 },
  { x0: 109.2, x1: 116.1, z0: 10.7, z1: 13.15 }, { x0: 116.2, x1: 122.9, z0: 10.7, z1: 13.2 },
  { x0: 144.2, x1: 145.4, z0: 9, z1: 10.55 }, { x0: 144.2, x1: 145.4, z0: 15.45, z1: 17 }
];
const tunGateCol = { x0: 144.0, x1: 145.4, z0: 10.5, z1: 15.5 };
colliders.push(tunGateCol, ...tunCols);
const tunExitLight = new THREE.PointLight(0xff3322, 7, 26, 2); tunExitLight.position.set(143.2, 2.6, 13); scene.add(tunExitLight);
let tunLampsDone = false;
function tunnelLamps() {
  if (tunLampsDone) return; tunLampsDone = true;
  for (let x = 82; x < 144; x += 12) {
    const on = x !== 106;
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(.11, 6, 5), new THREE.MeshBasicMaterial({ color: 0xffd9a0 }));
    bulb.position.set(x, 3.92, 13); scene.add(bulb);
    const hl = halo(x, 3.92, 13, 2.4, 0xffcf90); hl.visible = on;
    lamps.push({ x, y: 3.92, z: 13, on, bulb, t: rnd() * 10 });
  }
}
function tunnelTier() { return curQual === 'low' ? 'low' : 'full'; }
function loadTunnel(tier) {
  tier = tier || tunnelTier();
  if (TUN.loading || (TUN.ready && TUN.tier === tier)) return;
  TUN.loading = true; TUN.tier = tier;
  new GLTFLoader().load('tunnel-' + tier + '.glb', g => {
    const grp = g.scene;
    grp.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = false; o.receiveShadow = true;
      if (o.material) { o.material.vertexColors = true; o.material.roughness = .95; o.material.metalness = .05; }
    });
    if (TUN.group) scene.remove(TUN.group);
    TUN.group = grp; scene.add(grp); TUN.ready = true; TUN.loading = false;
    tunnelLamps();
    if (TUN.waitResume) { TUN.waitResume = false; clock.getDelta(); say('النفق جاهز... اجرى!', 5000); }
  }, undefined, err => { TUN.loading = false; TUN.waitResume = false; console.warn('tunnel load failed', err); });
}
function prepareTunnel() {
  if (!TUN.ready || TUN.tier !== tunnelTier()) { TUN.waitResume = true; loadTunnel(); say('استنى لحظة... النفق بيجهز', 6000); }
}
function openTunnelExit() {
  S.tunOpen = true; tunGateCol.x0 = 1e9; tunGateCol.x1 = 1e9 + 1;
  tunExitLight.color.set(0x66ff88); tunExitLight.intensity = 55;
  say('الباب الأخير اتفتح... اجرى!', 6000); speak('اجري');
}

// ---------- health / hide / sleep ----------
function updHp() { const b = $('hpb'); if (!b) return; b.style.width = Math.max(0, S.hp) + '%'; b.style.background = S.hp > 55 ? 'linear-gradient(90deg,#3d7a34,#7cc46a)' : S.hp > 25 ? 'linear-gradient(90deg,#7a5a08,#d8a022)' : 'linear-gradient(90deg,#6d130c,#c0392b)'; const w = $('hpw'); if (w) w.style.opacity = (S.hp >= 99.5 && !S.hidden) ? '0' : '1'; }
const gB = () => (S.level === TUN_LEVEL ? TUNB : HB);
function clampG(v, ax) { const b = gB(); return Math.max(ax === 'x' ? b.x0 : b.z0, Math.min(ax === 'x' ? b.x1 : b.z1, v)); }
function ghostFlee(dist) { const a = S.yaw + Math.PI + rr(-.8, .8); ghost.position.set(clampG(S.pos.x + Math.sin(a) * dist, 'x'), 0, clampG(S.pos.z + Math.cos(a) * dist, 'z')); }
function hpHit(d, fromHide) { S.atkT = .9; scream();
  if (S.inv > 0 || S.over) return;
  if (inSafe()) { S.inv = 1.2; say('مش هيقرب منك هنا', 2200); return; }
  S.hp -= d; updHp(); S.inv = 3; S.scare = 1; S.shake = 1; $('flash').style.opacity = 1;
  burst(.9, .9, 3200, 'highpass'); tone(700, .8, 'sawtooth', .4, 110); scream();
  if (S.sleeping) wakeUp(true);
  if (S.hp <= 0) { endGame(false); return; }
  say(fromHide ? 'فتح الدولاب عليك! اتجرحت، اجري!' : 'مسكك واتجرحت! اجري...', 3500);
  ghostFlee(34);
}
function enterHide(sp) { if (typeof sfxCloth === 'function') sfxCloth();
  S.hidden = true; S.seenHide = S.danger > .45; S.hideSpot = sp;
  $('hideov').style.display = 'block';
  say(S.seenHide ? 'شافك وإنت داخل... الدولاب مش هيحميك كتير' : 'اتخبيت. اهدى ومتتحركش', 3000);
  if (AC) burst(.4, .5, 500, 'lowpass');
}
function exitHide() { if (!S.hidden) return; if (typeof sfxCloth === 'function') sfxCloth(); S.hidden = false; S.seenHide = false; $('hideov').style.display = 'none'; say('خرجت من الدولاب', 1500); }
function startSleep(sp) {
  if (S.danger > .25) { say('مستحيل تنام وهي جنبك!', 2500); return; }
  S.sleeping = true; S.sleepT = 0; $('sleepov').style.opacity = 1;
  say('نمت... صوت الحارة بيبعد', 3000); if (AC) { burst(1.5, .2, 300, 'lowpass'); }
}
function wakeUp(scare) {
  S.sleeping = false; $('sleepov').style.opacity = 0;
  if (scare) { S.scare = 1; say('صحيت مرعوب!', 2500); }
  else { S.stam = 1; say('صحيت... رجعت لكامل قوتك', 3000); }
}
function actTrigger() {
  if (!S.run || S.over) return;
  if (S.hidden) { exitHide(); return; }
  if (S.sleeping) return;
  if (taskInteract()) return;
  buildKeys();
  for (const k of KEYS) if (!k.got && Math.hypot(k.g.position.x - S.pos.x, k.g.position.z - S.pos.z) < 2.2) { k.got = true; k.g.visible = false; S.keys = (S.keys || 0) + 1; updHud(); sfxPickup(); say(`مفتاح باب الحارة: ${S.keys} من 4`, 3000); if (S.keys >= 4) { say('معاك الأربع مفاتيح... روح للباب الشرقي', 5200); tone(660, .5, 'sine', .25, 990); } return; }
  if (Math.hypot(S.pos.x - GATE.x, S.pos.z - GATE.z) < 4.2) { tryGate(); return; }
  for (const zp of zoneProps) if (Math.hypot(zp.x - S.pos.x, zp.z - S.pos.z) < 2.2) { useZone(zp); return; }
  for (const [idx, t] of talismans.entries()) if (!t.got && t.m.visible && Math.hypot(t.m.position.x - S.pos.x, t.m.position.z - S.pos.z) < 2.3) { startChant(idx); return; }
  for (const sp of hideSpots) if (Math.hypot(sp.x - S.pos.x, sp.z - S.pos.z) < 1.7) { enterHide(sp); return; }
  for (const sp of bedSpots) if (Math.hypot(sp.x - S.pos.x, sp.z - S.pos.z) < 1.7) { startSleep(sp); return; }
}
function actTick() {
  buildSafe(); buildKeys();
  const b = $('act'); let lab = '';
  if (S.hidden) lab = 'اخرج';
  else if (S.sleeping) lab = '';
  else { lab = taskLabel(); if (!lab) for (const zp of zoneProps) if (Math.hypot(zp.x - S.pos.x, zp.z - S.pos.z) < 2.2) { lab = zp.back ? 'اطلع' : 'انزل'; break; }
    if (!lab) for (const [idx, t] of talismans.entries()) if (!t.got && t.m.visible && Math.hypot(t.m.position.x - S.pos.x, t.m.position.z - S.pos.z) < 2.3) { lab = 'خد'; break; }
    if (!lab) for (const k of KEYS) if (!k.got && Math.hypot(k.g.position.x - S.pos.x, k.g.position.z - S.pos.z) < 2.2) { lab = 'خد المفتاح'; break; }
    if (!lab && Math.hypot(S.pos.x - GATE.x, S.pos.z - GATE.z) < 4.2) lab = S.gOpen ? 'اطلع' : 'افتح الباب';
    if (!lab) for (const sp of hideSpots) if (Math.hypot(sp.x - S.pos.x, sp.z - S.pos.z) < 1.7) { lab = 'اختبى'; break; }
    if (!lab) for (const sp of bedSpots) if (Math.hypot(sp.x - S.pos.x, sp.z - S.pos.z) < 1.7) { lab = 'نام'; break; } }
  b.innerHTML = lab ? '✋ ' + lab : '✋'; b.style.display = S.run && !S.over ? 'flex' : 'none'; b.classList.toggle('on', !!lab);
}
$('act').addEventListener('touchstart', e => { e.preventDefault(); S.actHeld = true; actTrigger(); }, { passive: false });
$('act').addEventListener('touchend', e => { e.preventDefault(); S.actHeld = false; }, { passive: false });
$('act').addEventListener('click', actTrigger);

// ---------- audio ----------
let AC, master, droneG, windG, breathG, heart = { next: 0 }, voiceOK = 'speechSynthesis' in window;
const SCENE_AUD = {
  hara: { d: .1, w: .085, b: 0, sc: [0, 3, 5, 7, 10], base: 110, v: .03, gap: [3.4, 5.6] },
  house: { d: .17, w: .028, b: .028, sc: [0, 1, 3, 5, 8], base: 82.4, v: .038, gap: [2.6, 4.4] },
  cellar: { d: .23, w: .008, b: .06, sc: [0, 1, 6, 7], base: 55, v: .045, gap: [3.2, 5.2] }
};
let curScene = '', sceneFade = 0;
function musicScene() { if (S.gy < -1) return 'cellar'; for (const h of [[26, -52], [-52, 52], [-52, -26], [-26, 52], [-78, 52]]) if (Math.hypot(S.pos.x - h[0], S.pos.z - h[1]) < 9.5) return 'house'; return 'hara'; }
function sceneTick(dt) {
  if (!AC || !S.run || S.over) return;
  const sc = musicScene();
  if (sc === curScene) return;
  curScene = sc; const A = SCENE_AUD[sc]; const t = AC.currentTime;
  for (const [g, val] of [[droneG, A.d], [windG, A.w], [breathG, A.b]]) { if (!g) continue; try { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(val, t, .8); } catch (e) { g.gain.value = val; } }
}
let tvSt = { on: 0, cd: 9 };
function tvTick(dt) {
  if (!S.run || S.over || !TVS.length) return;
  if (tvSt.on > 0) {
    tvSt.on -= dt;
    const f = .3 + Math.random() * .7;
    for (const t of TVS) { t.scr.material.emissive.setHex(0x9fd8ff); t.scr.material.emissiveIntensity = f * 2.4; }
    if (Math.random() < dt * 14 && AC) sfxNoise(.07, .05, 3200, 'highpass');
    if (tvSt.on <= 0) for (const t of TVS) { t.scr.material.emissiveIntensity = 1; t.scr.material.emissive.setHex(0x04070a); }
    return;
  }
  tvSt.cd -= dt;
  if (tvSt.cd > 0) return;
  for (const t of TVS) {
    const d = Math.hypot(t.g.position.x - S.pos.x, t.g.position.z - S.pos.z);
    if (d < 7) {
      tvSt.on = 2.6; tvSt.cd = 26; S.scare = Math.max(S.scare, .5);
      if (AC) { burst(.5, .12, 2200, 'bandpass'); tone(70, .9, 'sawtooth', .12, 50); }
      say('التليفزيون فتح لوحده...', 2600); break;
    }
  }
}
function musicTick(dt) {
  if (!AC || !S.run || S.over) return;
  S.musicT = (S.musicT || 0) - dt;
  if (S.musicT > 0) return;
  const A = SCENE_AUD[curScene] || SCENE_AUD.hara;
  S.musicT = rr(A.gap[0], A.gap[1]) * (1 - S.danger * .35);
  const base = A.base * Math.pow(2, (A.sc[(rnd() * A.sc.length) | 0] + (rnd() < .35 ? 12 : 0)) / 12);
  const v = A.v + S.danger * .03;
  tone(base, 2.6, 'sine', v, base * .995);
  tone(base * 2, 1.8, 'triangle', v * .35, base * 1.99);
  if (rnd() < .3) tone(base * 3, 1.2, 'sine', v * .2, base * 2.9);
}
function ambTick(dt) {
  if (!AC || !S.run || S.over) return;
  S.ambT = (S.ambT || 0) - dt;
  if (S.ambT > 0) return;
  S.ambT = rr(7, 15);
  const lv = S.level || 0;
  const pool = lv === 0 ? ['dog', 'door', 'kids', 'cry'] : lv === 1 ? ['crow', 'cry', 'adhan'] : lv === 2 ? ['metal', 'kids', 'door'] : lv === 3 ? ['owl', 'cry', 'adhan'] : lv === 4 ? ['wind', 'kids', 'door'] : lv === 5 ? ['drip', 'adhan', 'cry'] : ['train', 'electric', 'cry', 'door'];
  const kind = pool[(rnd() * pool.length) | 0];
  if (kind === 'dog') { tone(320, .18, 'square', .05, 240); setTimeout(() => tone(300, .16, 'square', .04, 220), 260); setTimeout(() => tone(280, .2, 'square', .035, 200), 520); }
  else if (kind === 'door') { sfxNoise(1.1, .05, 420, 'bandpass', 3); tone(90, 1, 'sawtooth', .03, 60); }
  else if (kind === 'crow') { tone(1100, .12, 'sawtooth', .04, 700); setTimeout(() => tone(980, .14, 'sawtooth', .03, 620), 180); }
  else if (kind === 'metal') { tone(520, .3, 'square', .03, 380); sfxNoise(.4, .04, 2400, 'bandpass', 4); }
  else if (kind === 'owl') { tone(420, .5, 'sine', .05, 360); setTimeout(() => tone(400, .45, 'sine', .04, 340), 600); }
  else if (kind === 'drip') { tone(1500, .12, 'sine', .05, 900); sfxNoise(.2, .03, 1800, 'bandpass', 3); }
  else if (kind === 'adhan') { tone(330, 2.6, 'sine', .05, 300); setTimeout(() => tone(392, 2.2, 'sine', .04, 350), 900); setTimeout(() => tone(294, 2.8, 'sine', .035, 250), 2100); sfxNoise(3, .04, 600, 'lowpass'); }
  else if (kind === 'cry') { tone(560, 1.6, 'triangle', .05, 430); setTimeout(() => tone(520, 1.4, 'triangle', .04, 400), 700); setTimeout(() => tone(600, 1.1, 'triangle', .03, 470), 1500); }
  else if (kind === 'kids') { for (let i = 0; i < 5; i++) setTimeout(() => tone(760 + rnd() * 320, .14, 'triangle', .035, 600), i * 260); }
  else if (kind === 'train') { sfxNoise(3.2, .07, 180, 'lowpass'); tone(48, 3, 'sine', .08, 36); setTimeout(() => tone(620, .5, 'sine', .025, 540), 1400); }
  else if (kind === 'electric') { sfxNoise(.7, .05, 4200, 'highpass'); tone(120, .7, 'square', .025); setTimeout(() => sfxNoise(.3, .04, 5000, 'highpass'), 320); }
  else { sfxNoise(1.6, .05, 700, 'lowpass'); }
}
['pointerdown', 'touchstart', 'keydown'].forEach(ev => addEventListener(ev, () => { if (AC && AC.state === 'suspended') AC.resume(); }, { passive: true }));
function initAudio() {
  if (AC) { AC.resume(); return; }
  AC = new (window.AudioContext || window.webkitAudioContext)(); master = AC.createGain(); master.gain.value = .9 * SET.vol; master.connect(AC.destination);
  const nb = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const wind = AC.createBufferSource(); wind.buffer = nb; wind.loop = true; const wf = AC.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 380; wf.Q.value = .7; windG = AC.createGain(); windG.gain.value = .09;
  wind.connect(wf).connect(windG).connect(master); wind.start();
  const lfo = AC.createOscillator(); lfo.frequency.value = .13; const lg = AC.createGain(); lg.gain.value = 220; lfo.connect(lg).connect(wf.frequency); lfo.start();
  droneG = AC.createGain(); droneG.gain.value = .12; droneG.connect(master);
  for (const f of [41, 55.2, 82.8]) { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const of = AC.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 160; o.connect(of).connect(droneG); o.start(); }
  breathG = AC.createGain(); breathG.gain.value = 0; breathG.connect(master);
  const bs = AC.createBufferSource(); bs.buffer = nb; bs.loop = true;
  const bf = AC.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 520; bf.Q.value = 1.2;
  bs.connect(bf).connect(breathG); bs.start();
  const blfo = AC.createOscillator(); blfo.frequency.value = .6; const blg = AC.createGain(); blg.gain.value = .1; blfo.connect(blg).connect(breathG.gain); blfo.start();
  window._noise = nb;
}
function tone(f, dur, type = 'sine', vol = .3, f2) { if (!AC) return; const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, AC.currentTime); if (f2) o.frequency.exponentialRampToValueAtTime(f2, AC.currentTime + dur); g.gain.setValueAtTime(vol, AC.currentTime); g.gain.exponentialRampToValueAtTime(.001, AC.currentTime + dur); o.connect(g).connect(master); o.start(); o.stop(AC.currentTime + dur); }
function burst(dur, vol, freq = 1200, type = 'lowpass') { if (!AC) return; const s = AC.createBufferSource(); s.buffer = window._noise; const f = AC.createBiquadFilter(); f.type = type; f.frequency.value = freq; const g = AC.createGain(); g.gain.setValueAtTime(vol, AC.currentTime); g.gain.exponentialRampToValueAtTime(.001, AC.currentTime + dur); s.connect(f).connect(g).connect(master); s.start(AC.currentTime, Math.random()); s.stop(AC.currentTime + dur); }
const thump = v => { tone(60, .18, 'sine', .55 * v, 38); setTimeout(() => tone(52, .2, 'sine', .4 * v, 34), 140); };
function roar() { if (!AC) return; tone(72, .85, 'sawtooth', .3, 40); tone(108, .6, 'square', .1, 62); burst(.7, .22, 340, 'lowpass'); }
function startChant(idx) { if (!S.run || S.over || S.chant) return; S.chant = { idx, t: 0, need: 2.6, x: S.pos.x, z: S.pos.z }; S.ritualNoise = 5; roar(); say('اتلو الحجاب... واقف مكانك', 2600); }
// ---------- SFX: كل الأصوات مولّدة برمجيًا بـ WebAudio (مفيش ملفات صوت) ----------
function env(g, t0, a, d, peak) { g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(.0008, t0 + a + d); }
function sfxTone(f, dur, type, vol, f2, delay) { if (!AC) return; const t0 = AC.currentTime + (delay || 0); const o = AC.createOscillator(), g = AC.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t0); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur); env(g, t0, .006, dur, vol); o.connect(g).connect(master); o.start(t0); o.stop(t0 + dur + .08); }
function sfxNoise(dur, vol, freq, type, q, delay) { if (!AC || !window._noise) return; const t0 = AC.currentTime + (delay || 0); const s2 = AC.createBufferSource(); s2.buffer = window._noise; s2.loop = true; const f = AC.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq || 900; f.Q.value = q || 1; const g = AC.createGain(); env(g, t0, .005, dur, vol); s2.connect(f).connect(g).connect(master); s2.start(t0); s2.stop(t0 + dur + .08); }
function step(run) { if (!AC) return;
  sfxTone(run ? 56 : 70, run ? .17 : .13, 'sine', run ? .34 : .21, run ? 38 : 50);
  sfxNoise(run ? .12 : .09, run ? .17 : .1, run ? 430 : 760, 'bandpass', 1.1);
  if (Math.random() < .45) sfxNoise(.05, run ? .07 : .04, 2500, 'highpass', .8, .012);
}
function sfxPickup() { sfxTone(880, .45, 'triangle', .16, 1320); sfxTone(1320, .85, 'sine', .1, 1760, .06); sfxNoise(.3, .07, 3200, 'highpass', .7, .02); }
function sfxInteract() { sfxNoise(.06, .15, 1500, 'bandpass', 1.5); sfxTone(215, .1, 'square', .05, 155); }
function sfxFlash(on) { sfxNoise(.035, .18, 2300, 'bandpass', 2); sfxTone(on ? 880 : 660, .05, 'square', .045, on ? 1250 : 480); }
function sfxUI() { sfxTone(520, .08, 'triangle', .07, 700); }
function sfxCloth() { sfxNoise(.3, .11, 1150, 'bandpass', .7); sfxNoise(.22, .06, 620, 'lowpass', .6, .05); }
function sfxDoor(opening) { sfxTone(opening ? 92 : 128, .6, 'sawtooth', .045, opening ? 168 : 78); sfxNoise(.55, .065, 880, 'bandpass', 2.4); sfxTone(78, .13, 'sine', .16, 52, .5); }
// ---------- غبار في نور الكشاف ----------
const dustN = 420, dustGeo = new THREE.BufferGeometry(), dustPos = new Float32Array(dustN * 3), dustVel = new Float32Array(dustN * 3);
for (let i = 0; i < dustN; i++) { dustPos[i*3] = rr(-8, 8); dustPos[i*3+1] = rr(-1.8, 6); dustPos[i*3+2] = rr(-8, 8); dustVel[i*3] = rr(-.09, .09); dustVel[i*3+1] = rr(-.05, .035); dustVel[i*3+2] = rr(-.09, .09); }
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dustSoft = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,242,214,1)'); g.addColorStop(.35, 'rgba(255,235,200,.45)'); g.addColorStop(1, 'rgba(255,228,190,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
const dustMat = new THREE.PointsMaterial({ color: 0xffeed0, map: dustSoft, size: .07, transparent: true, opacity: .3, depthWrite: false, blending: THREE.AdditiveBlending });
const dust = new THREE.Points(dustGeo, dustMat); dust.frustumCulled = false; dust.visible = false; scene.add(dust);
function dustTick(dt) {
  return;
  const a = dustGeo.attributes.position.array;
  for (let i = 0; i < dustN; i++) { const k = i * 3;
    a[k] += dustVel[k] * dt; a[k+1] += dustVel[k+1] * dt; a[k+2] += dustVel[k+2] * dt;
    if (a[k] > 9) a[k] = -9; else if (a[k] < -9) a[k] = 9;
    if (a[k+1] < -1.8) a[k+1] = 6; else if (a[k+1] > 6) a[k+1] = -1.8;
    if (a[k+2] > 9) a[k+2] = -9; else if (a[k+2] < -9) a[k+2] = 9; }
  dustGeo.attributes.position.needsUpdate = true;
  let bx = camera.position.x, bz = camera.position.z, near = 1e9;
  for (const L of LANT) { const d = (L.g.position.x - camera.position.x) ** 2 + (L.g.position.z - camera.position.z) ** 2; if (d < near) { near = d; bx = L.g.position.x; bz = L.g.position.z; } }
  const lit = near < 150;
  dust.position.set(bx, 0, bz);
  dustMat.opacity = lit ? .3 : (flashOn && S.bat > 0 ? .14 : .05);
}
function speak(t) { if (!voiceOK) return; try { const u = new SpeechSynthesisUtterance(t); u.lang = 'ar-EG'; u.pitch = .2; u.rate = .7; u.volume = .55; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { } }

const STORY = ['على السبورة: «سنة ٩٣ المدرسة ولعت... والبواب قفل الباب من بره». أول حتة من الحجاب. الحجاب مش بتاع ستك، ده أقدم منها.','دفتر في الخرابة: «أم السيد جت تستشيره، وطلع اسمها في الورق قبل ما تتولد». الخرابة كانت بتاعة حد قبله.','في أوضة ستك: صورة مقلوبة، وفيها وش مقنع واقف وراها. نفس القناع اللي شوفته. الحجاب بقى تقيل في إيدك.','على الشاهد في المقابر اسمك، وتحته اسم تاني مكتوب بنفس الخط. الضريح مش بتاع ستك. ده بتاع اللي كانت بتخاف منه.','آخر حتة. الحجاب اتكمل. البوابة الشرقية قدامك، وورا الضلمة حاجة بتستنى تشوف هتعمل إيه.'];
// ---------- state ----------

const NET = { on: false, host: false, conn: null, rp: null, gp: null, acc: 0, send(m) { try { if (this.conn && this.conn.open) this.conn.send(m); } catch (e) { } }, tick(dt) { this.acc += dt; if (this.acc < .1) return; this.acc = 0; this.send({ t: 'p', x: S.pos.x, z: S.pos.z, y: S.yaw }); if (this.host) this.send({ t: 'g', x: ghost.position.x, z: ghost.position.z }); } };
// ---------- v69: الصعوبة والإعدادات (مكان واحد لضبط التوازن) ----------
const DIFFS = {
  easy:   { n: 'سهل',  speed: .82, sight: .72, hear: .65, search: .6,  drain: .7 },
  normal: { n: 'عادي', speed: 1,   sight: 1,   hear: 1,   search: 1,   drain: 1 },
  hard:   { n: 'صعب',  speed: 1.16, sight: 1.28, hear: 1.35, search: 1.6, drain: 1.3 }
};
const SET = { diff: 'normal', vol: .9, sens: 1 };
try {
  const d0 = localStorage.getItem('hara-diff'); if (DIFFS[d0]) SET.diff = d0;
  const v0 = parseFloat(localStorage.getItem('hara-vol')); if (v0 >= 0 && v0 <= 1) SET.vol = v0;
  const s0 = parseFloat(localStorage.getItem('hara-sens')); if (s0 >= .4 && s0 <= 2) SET.sens = s0;
} catch (e) { }
const DIFF = () => DIFFS[SET.diff] || DIFFS.normal;
function fmtTime(sec) { sec = Math.max(0, Math.round(sec || 0)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
function bestTime(diff) { try { const v = parseFloat(localStorage.getItem('hara-best-' + diff)); return v > 0 ? v : 0; } catch (e) { return 0; } }
function updBestLbl() { const el = $('bestLbl'); if (!el) return; const b = bestTime(SET.diff); el.textContent = b ? ('أفضل وقت نجاة (' + DIFF().n + '): ' + fmtTime(b)) : ''; }
function applySettings() {
  try { localStorage.setItem('hara-diff', SET.diff); localStorage.setItem('hara-vol', String(SET.vol)); localStorage.setItem('hara-sens', String(SET.sens)); } catch (e) { }
  if (typeof master !== 'undefined' && master) master.gain.value = .9 * SET.vol;
  for (const id of ['vol', 'vol2']) { const el = $(id); if (el) el.value = Math.round(SET.vol * 100); }
  for (const id of ['sens', 'sens2']) { const el = $(id); if (el) el.value = Math.round(SET.sens * 100); }
  const dd = $('diff'); if (dd) dd.value = SET.diff;
  updBestLbl();
}
const S = { bat: 100, run: false, over: false, hp: 100, inv: 0, hidden: false, seenHide: false, sleeping: false, sleepT: 0, roamX: 0, roamZ: 0, roamT: 0, yaw: 0, pitch: 0, pos: new THREE.Vector3(START.x, 1.65, START.z), vel: new THREE.Vector3(), got: 0, keys: 0, stam: 1, bob: 0, stepT: 0, gOpen: false, scare: 0, t: 0, danger: 0, whisperT: 20 };

// ---------- مخرج الرعب: أحداث بتحصل في اللعبة ----------
let scareCd = 26, flickT = 0, SCARESP = null;
const scareAnim = [];
// ---------- ميزانية الإضاءة (أكبر سبب بطء على الموبايل) + دقة متغيرة ----------
const BUDGET_LIGHTS = [];
let lightT = 0, perfAcc = 0, perfN = 0;
function collectBudgetLights() {
  scene.traverse(o => { if (o.isPointLight && o.parent === scene) BUDGET_LIGHTS.push(o); });
}
function lightBudget() {
  const N = 10;
  if (BUDGET_LIGHTS.length <= N) return;
  const cp = camera.position;
  for (const l of BUDGET_LIGHTS) l.userData.d = l.position.distanceToSquared(cp);
  BUDGET_LIGHTS.sort((a, b) => a.userData.d - b.userData.d);
  for (let i = 0; i < BUDGET_LIGHTS.length; i++) BUDGET_LIGHTS[i].visible = i < N;
}
let budgetReady = false;
function perfTick(dt) {
  if (!budgetReady) { budgetReady = true; buildInstances(); buildLampInstances(); collectBudgetLights(); lightBudget(); }
  lightT -= dt;
  if (lightT <= 0) { lightT = .35; lightBudget(); }
  perfAcc += dt; perfN++;
  if (perfAcc >= 2.5) {
    const avg = perfAcc / perfN; perfAcc = 0; perfN = 0;
    const cur = renderer.getPixelRatio();
    const maxPr = Math.min(window.devicePixelRatio || 1, (Q && Q.pr) || 1.5);
    if (avg > .045 && cur > .62) { renderer.setPixelRatio(Math.max(.6, cur - .12)); resize(); }
    else if (avg < .021 && cur < maxPr - .05) { renderer.setPixelRatio(Math.min(maxPr, cur + .1)); resize(); }
  }
}
function scareTick(dt) {
  if (!S.run || S.over) return;
  for (let i = scareAnim.length - 1; i >= 0; i--) {
    const a = scareAnim[i]; a.t += dt; const k = Math.min(1, a.t / a.dur);
    if (a.m) {
      a.m.position.x = a.x0 + (a.x1 - a.x0) * k; a.m.position.z = a.z0 + (a.z1 - a.z0) * k;
      if (a.rot) a.m.rotation.y = a.r0 + (a.r1 - a.r0) * k;
    }
    if (k >= 1) { if (a.done) a.done(); scareAnim.splice(i, 1); }
  }
  if (flickT > 0) flickT -= dt;
  if (window.__scareNow) { window.__scareNow = 0; scareCd = 0; }
  scareCd -= dt;
  if (scareCd > 0) return;
  const san = S.san == null ? 100 : S.san;
  scareCd = rr(20, 42) * (san < 55 ? .62 : 1);
  const roll = Math.random();
  if (roll < .2) scareSlide(); else if (roll < .4) scareApparition(); else if (roll < .55) scareSlam(); else if (roll < .68) scareFlicker(); else if (roll < .78) scareSteps(); else if (roll < .9) scareFaceFlash(); else if (roll < .96) scareShadowPass(); else scareDoorCreak();
}
function scareSlide() {
  const cand = PROPS.filter(p => { const d = Math.hypot(p.m.position.x - S.pos.x, p.m.position.z - S.pos.z); return d > 2.4 && d < 15; });
  if (!cand.length) return scareSlam();
  const p = cand[(Math.random() * cand.length) | 0];
  const a = Math.atan2(p.m.position.x - S.pos.x, p.m.position.z - S.pos.z) + rr(-.7, .7), d = rr(1.1, 2.0);
  scareAnim.push({ m: p.m, t: 0, dur: .55, x0: p.m.position.x, z0: p.m.position.z, x1: p.m.position.x + Math.sin(a) * d, z1: p.m.position.z + Math.cos(a) * d, rot: true, r0: p.m.rotation.y, r1: p.m.rotation.y + rr(-.6, .6) });
  sfxNoise(.75, .1, 540, 'bandpass', 1.7); tone(118, .55, 'sawtooth', .07, 68);
  S.scare = Math.max(S.scare, .34);
}
function scareApparition() {
  if (!SCARESP) {
    SCARESP = makeSpirit(0xcfc6b2, 1.06);
    SCARESP.traverse(o => { if (o.isMesh && o.material && o.material.emissive) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0x2e2c26); o.material.emissiveIntensity = 1; } });
    const pl = new THREE.PointLight(0xffd9c0, 6, 7, 2); pl.position.set(0, 1.5, .4); SCARESP.add(pl);
    SCARESP.visible = false; scene.add(SCARESP);
  }
  let px = null, pz = null, pa = 0;
  for (let i = 0; i < 10; i++) {
    const a = S.yaw + Math.PI + rr(-1.5, 1.5), r = rr(5, 8.5);
    const x = clampG(S.pos.x + Math.sin(a) * r, 'x'), z = clampG(S.pos.z + Math.cos(a) * r, 'z');
    if (spotFree(x, z, .9)) { px = x; pz = z; pa = a; break; }
  }
  if (px === null) return scareSlam();
  SCARESP.position.set(px, 0, pz);
  SCARESP.rotation.y = pa + Math.PI; SCARESP.visible = true;
  tone(300, 1.4, 'sine', .05, 205); sfxNoise(1.25, .05, 1650, 'bandpass', 2);
  S.danger = Math.max(S.danger, .45); S.scare = Math.max(S.scare, .3);
  setTimeout(() => { if (SCARESP && !window.__holdSpirit) SCARESP.visible = false; }, 2600);
}
function scareSlam() {
  const a = S.yaw + rr(-1.0, 1.0), x = S.pos.x + Math.sin(a) * 3.1, z = S.pos.z + Math.cos(a) * 3.1;
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.2, .1), wood);
  door.position.set(x, 1.1, z);
  const r0 = a + Math.PI / 2 - 1.05; door.rotation.y = r0;
  scene.add(door);
  scareAnim.push({ m: door, t: 0, dur: .16, x0: x, z0: z, x1: x, z1: z, rot: true, r0, r1: r0 + 1.05, done: () => setTimeout(() => scene.remove(door), 1500) });
  sfxNoise(.5, .24, 300, 'lowpass'); tone(82, .5, 'sawtooth', .2, 44);
  S.scare = Math.max(S.scare, .8);
}
let FACEFL = null, SHADOWP = null;
function scareShadowPass() {
  if (!SHADOWP) {
    const [c, x] = cv(128, 160);
    const g = x.createRadialGradient(64, 90, 6, 64, 80, 78);
    g.addColorStop(0, 'rgba(0,0,0,.96)'); g.addColorStop(.5, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 160);
    x.fillStyle = 'rgba(0,0,0,.9)'; x.beginPath(); x.ellipse(64, 44, 19, 23, 0, 0, 6.3); x.fill();
    SHADOWP = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 3.1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: .92 }));
    SHADOWP.visible = false; scene.add(SHADOWP);
  }
  const a = S.yaw + Math.PI, side = rr(-1, 1);
  const cx0 = S.pos.x + Math.sin(a) * 4.4, cz0 = S.pos.z + Math.cos(a) * 4.4;
  const ox = Math.cos(a) * 2.5 * side, oz = -Math.sin(a) * 2.5 * side;
  SHADOWP.position.set(cx0 + ox, 1.5, cz0 + oz); SHADOWP.lookAt(camera.position); SHADOWP.visible = true;
  scareAnim.push({ m: SHADOWP, t: 0, dur: 1.15, x0: cx0 + ox, z0: cz0 + oz, x1: cx0 - ox, z1: cz0 - oz, rot: false, done: () => { SHADOWP.visible = false; } });
  sfxNoise(1.1, .05, 900, 'bandpass', 2); tone(70, .9, 'sine', .06, 48);
  S.scare = Math.max(S.scare, .45);
}
function scareDoorCreak() {
  const a = S.yaw + rr(-.9, .9), x = S.pos.x + Math.sin(a) * 3.4, z = S.pos.z + Math.cos(a) * 3.4;
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.2, .1), wood);
  door.position.set(x, 1.1, z);
  const r0 = a + Math.PI / 2 - .15; door.rotation.y = r0; scene.add(door);
  scareAnim.push({ m: door, t: 0, dur: 1.3, x0: x, z0: z, x1: x, z1: z, rot: true, r0, r1: r0 - 1.0, done: () => setTimeout(() => scene.remove(door), 900) });
  sfxNoise(1.3, .1, 1800, 'bandpass', 6); tone(240, 1.2, 'sawtooth', .04, 150);
  S.danger = Math.max(S.danger, .3);
}
function scareSteps() {
  for (let i = 0; i < 5; i++) setTimeout(() => { sfxNoise(.12, .13, 480, 'bandpass', 1.2); tone(60, .13, 'sine', .13, 38); }, i * 340);
  S.danger = Math.max(S.danger, .32);
}
function scareFaceFlash() {
  if (!FACEFL) { FACEFL = new THREE.Mesh(new THREE.PlaneGeometry(.72, .92), faceMat.clone()); FACEFL.visible = false; scene.add(FACEFL); }
  const a = S.yaw + Math.PI + rr(-.35, .35), r = rr(7, 11);
  const x = clampG(S.pos.x + Math.sin(a) * r, 'x'), z = clampG(S.pos.z + Math.cos(a) * r, 'z');
  FACEFL.position.set(x, 1.62, z); FACEFL.lookAt(camera.position); FACEFL.visible = true;
  tone(1500, .26, 'sawtooth', .055, 620); sfxNoise(.32, .12, 3000, 'highpass');
  S.scare = Math.max(S.scare, .7);
  setTimeout(() => { if (FACEFL && !window.__holdFace) FACEFL.visible = false; }, 430);
}
function scareFlicker() {
  for (const L of lamps) { if (L.on) { L.on0 = true; L.on = false; setLampBulb(L.i, false); } }
  flickT = 1.4;
  sfxNoise(1.1, .06, 240, 'lowpass'); tone(58, 1.25, 'sine', .1, 40);
  setTimeout(() => { for (const L of lamps) { if (L.on0) { L.on = true; setLampBulb(L.i, true); } } }, 1400);
}
const keys = {}; const mv = { x: 0, y: 0 }; let sprintBtn = false;
const msgEl = $('msg'); let msgT;
function say(t, ms = 3500) { msgEl.textContent = t; msgEl.style.opacity = 1; clearTimeout(msgT); msgT = setTimeout(() => msgEl.style.opacity = 0, ms); }
function updBat() { const el = $('batb'); if (el) { el.style.width = S.bat + '%'; el.style.background = S.bat < 20 ? 'linear-gradient(90deg,#7a1208,#e04a2a)' : S.bat < 50 ? 'linear-gradient(90deg,#7a5a08,#e0a52a)' : 'linear-gradient(90deg,#5a6a2a,#a9c04a)'; } }
function updHud() { const LV = LEVELS[S.level || 0];
  if ((S.level || 0) === 6) { $('hTal').textContent = `${LV.n} · المهام: ${tasksCount()}/3 · 🥫 ${S.cans == null ? 3 : S.cans}`;
    const o = $('obj'); if (o) o.textContent = '🎯 ' + taskObjectiveText(); return; }
  $('hTal').textContent = `${LV.n} · الحجب: ${S.got}/${LV.need} · المفاتيح: ${S.keys || 0}/4 · 🥫 ${S.cans == null ? 3 : S.cans}`;
  const o = $('obj'); if (o) o.textContent = '🎯 ' + LV.obj + (S.got >= LV.need && LV.end === 'gate' ? ' — البوابة مفتوحة، اجري!' : ''); }

function resetGame() {
  S.hp = 100; S.inv = 0; S.hidden = false; S.seenHide = false; S.sleeping = false; $('hideov').style.display = 'none'; $('sleepov').style.opacity = 0; updHp();
  S.pos.set(START.x, 1.65, START.z); S.yaw = -Math.PI / 4 * 0 + Math.PI / 2 * 0; S.pitch = 0; S.crouch = false; S.crouchTgl = false; S.eye = 1.65; const _cb = $('crouchBtn'); if (_cb) _cb.classList.remove('on'); if (S.cans == null) S.cans = 3; S.got = 0; S.keys = 0; S.gOpen = false; S.over = false; S.stam = 1; S.t = 0; S.scare = 0; J.st = 0; J.next = 28; jumper.visible = false;
  talismans.forEach(t => { t.got = false; t.m.visible = true; });
  RISE.st = 0; RISE.t = 0; if (riseG) { scene.remove(riseG); riseG = null; } crackM.visible = false; moundM.scale.set(1, 0, 1); risePts.userData.life.fill(0); risePts.visible = false;
  gateCol.x0 = HALF; gateCol.x1 = HALF + 2; gateMesh.position.y = 0; gateLight.color.set(0xff3322);
  resetTasks(); S.blackT = 26; S.blackK = 1; S.tunOpen = false; tunGateCol.x0 = 144.0; tunGateCol.x1 = 145.4; tunExitLight.color.set(0xff3322); tunExitLight.intensity = 7;
  const far = tPositions.reduce((a, p) => Math.hypot(p[0] - START.x, p[1] - START.z) > Math.hypot(a[0] - START.x, a[1] - START.z) ? p : a);
  ghost.position.set(streetC[3], 0, streetC[4]); ghostSpeed = 2.1; S.gState = 'patrol'; S.roamT = 0; S.loseT = 0; updHud();
}
let ghostSpeed = 2.6;

// ---------- levels: 3 لفلات، قصة قصيرة + هدف واضح لكل لفل ----------
const LEVELS = [
  { n: 'المستوى 1 — الشارع', obj: 'هات حجاب الشارع', need: 1, ts: [4], spawn: SPAWN.l1, yaw: Math.PI, gs: 1, drain: .42, end: 'next',
    fog: [0x0d0a12, .037], skel: false,
    story: 'ست الحارة «أم السيد» اختفت من سنين، وكل ليلة بتدور على اللي ياخد مكانها. أول حجاب في الشارع... خده ومتركضش.' },
  { n: 'المستوى 2 — المدرسة المهجورة', obj: 'حجاب جوه المدرسة اللي ولعت', need: 1, ts: [0], spawn: SPAWN.l3, yaw: Math.PI, gs: 1.1, drain: .5, end: 'next',
    fog: [0x0c0b10, .045], skel: false,
    story: 'المدرسة اللي ولعت سنة ٩٣. السبورة لسه مكتوبة، والحجاب في آخر الفصل.' },
  { n: 'المستوى 3 — الخرابة', obj: 'حجاب في الخرابة', need: 1, ts: [1], spawn: SPAWN.l2, gs: 1.2, drain: .52, end: 'next',
    fog: [0x120c0c, .048], skel: false,
    story: 'الخرابة اللي ورا بيت ستك. اللي كان ساكن فيها مطلعش منها.' },
  { n: 'المستوى 4 — بيت الست', obj: 'حجاب في أوضة أم السيد', need: 1, ts: [2], spawn: SPAWN.l3, yaw: Math.PI, gs: 1.32, drain: .55, end: 'next',
    fog: [0x140b0b, .05], skel: false,
    story: 'أوضة أم السيد زي ما هي. الصور مقلوبة، والكرسي بيتحرك لوحده.' },
  { n: 'المستوى 5 — المقابر', obj: 'آخر حجاب عند الضريح، وبعدها البوابة الشرقية', need: 1, ts: [3], spawn: SPAWN.l2, yaw: 0, gs: 1.42, drain: .55, end: 'gate',
    fog: [0x0a1712, .052], skel: true,
    story: 'آخر حجاب مدفون عند الضريح. خده واجري للبوابة الشرقية... ومتبصلش وراك.' },
  { n: 'المستوى 6 — البوابة الشرقية', obj: 'اهرب من الباب اللي في آخر النفق', need: 0, ts: [], spawn: SPAWN.l4, gs: 1.34, drain: .5, end: 'tunnel',
    fog: [0x07080b, .058], skel: false,
    story: 'البوابة طلعت على نفق مترو مهجور. الحجب الخمسة اتكملوا... والباب اللي في آخر النفق هو خلاصك.' },
  { n: 'المستوى 7 — ليلة الرجوع', obj: 'رجّع الكهربا، شغّل صندوق الموسيقى، وشيل العارضة عن البوابة', need: 0, ts: [], spawn: [65, 13], yaw: Math.PI / 2, gs: 1.45, drain: .58, end: 'gate',
    fog: [0x0a0d14, .055], skel: false,
    story: 'طلعت من النفق... لقيت نفسك في الحارة من تاني، والبوابة مقفولة بعارضة حديد وقفل كهربا. دي ليلة الرجوع: فيوز يرجّع النور، صندوق موسيقى يصحّي الدرج، وعتلة تشيل العارضة. وهي سامعة كل حاجة.' }
];
function showLevelCard(LV) {
  const c = $('lvlcard'); if (!c) return;
  $('lvlT').textContent = LV.n; $('lvlO').textContent = LV.obj;
  c.classList.add('show'); clearTimeout(showLevelCard._t);
  showLevelCard._t = setTimeout(() => c.classList.remove('show'), 4600);
}
function openGate() {
  if ((S.level || 0) !== 6 && (S.keys || 0) < 4) { say(`الباب مقفول — ناقصك ${4 - (S.keys || 0)} مفاتيح`, 4000); burst(.35, .2, 600, 'lowpass'); return; }
  S.gOpen = true; gateCol.x0 = 1e9; gateCol.x1 = 1e9 + 1; gateMesh.position.y = 12; gateLight.color.set(0x66ff88);
  say((S.level || 0) === 6 ? 'البوابة اتفتحت بجد المرة دي... اجري ومتبصش وراك!' : 'البوابة الشرقية اتفتحت، اجري!', 6000); speak('اجري');
}
function skelReset() {
  skelState = 'buried'; skelHomeCd = .5; skelAtkCd = 0;
  skel.position.set(SKEL_HOME.x, -1.5, SKEL_HOME.z);
  if (skelReady) playSkel('Skeletons_Inactive_Floor_Pose', .2);
}
function startLevel(i) {
  S.level = Math.max(0, Math.min(LEVELS.length - 1, i)); S.retryLevel = S.level;
  try { localStorage.setItem('hara-lv', String(S.level)); } catch (e) { }
  resetGame();
  const LV = LEVELS[S.level];
  scene.fog.color.setHex(LV.fog[0]); scene.fog.density = LV.fog[1];
  S.pos.set(LV.spawn[0], 1.65, LV.spawn[1]);
  S.bat = 100; updBat();
  talismans.forEach((t, k) => { const on = LV.ts.indexOf(k) >= 0; t.got = !on; t.m.visible = on; });
  S.got = 0; S.nextT = 0; setupTasksForLevel(); S.cans = Math.min(3, (S.cans == null ? 3 : S.cans) + (S.level > 0 ? 1 : 0)); updHud();
  if (LV.yaw != null) S.yaw = LV.yaw;
  if (S.level === TUN_LEVEL) { S.yaw = -Math.PI / 2; prepareTunnel(); }
  if (LV.end === 'tunnel') openTunnelExit();
  skelReset();
  if (LV.skel) { skelState = 'chase'; skel.position.set(SKEL_HOME.x, 0, SKEL_HOME.z); if (skelReady) playSkel('Walking_A', .3); }
  S.lure = { st: 0, t: 0, cd: 5 }; S.gy = 0; S.zoneBack = null; S.san = 100; S.stareT = 0; S.sanWarn = 0; S.sanT = 4; if (mGhost) mGhost.visible = false; if (typeof lureLight !== 'undefined') lureLight.visible = false;
  showLevelCard(LV);
  say(LV.story, 7000);
}

function segBlocked(ax, az, bx, bz) {
  for (const c of colliders) {
    const dx = bx - ax, dz = bz - az;
    let t0 = 0, t1 = 1;
    if (Math.abs(dx) < 1e-9) { if (ax < c.x0 || ax > c.x1) continue; }
    else { let ta = (c.x0 - ax) / dx, tb = (c.x1 - ax) / dx; if (ta > tb) { const tt = ta; ta = tb; tb = tt; } t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) continue; }
    if (Math.abs(dz) < 1e-9) { if (az < c.z0 || az > c.z1) continue; }
    else { let ta = (c.z0 - az) / dz, tb = (c.z1 - az) / dz; if (ta > tb) { const tt = ta; ta = tb; tb = tt; } t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) continue; }
    return true;
  }
  return false;
}
function collide(p, r) {
  for (let it = 0; it < 2; it++) for (const c of colliders) {
    const nx = Math.max(c.x0, Math.min(p.x, c.x1)), nz = Math.max(c.z0, Math.min(p.z, c.z1));
    const dx = p.x - nx, dz = p.z - nz; const d2 = dx * dx + dz * dz;
    if (d2 < r * r) {
      if (d2 > 1e-8) { const d = Math.sqrt(d2), k = (r - d) / d; p.x += dx * k; p.z += dz * k; }
      else { const l = p.x - c.x0, rgt = c.x1 - p.x, t = p.z - c.z0, b = c.z1 - p.z; const m = Math.min(l, rgt, t, b); if (m === l) p.x = c.x0 - r; else if (m === rgt) p.x = c.x1 + r; else if (m === t) p.z = c.z0 - r; else p.z = c.z1 + r; }
    }
  }
}

function endGame(win, fromNet) {
  if (!fromNet) NET.send({ t: 'end', win });
  S.over = true; S.run = false; S.retryLevel = win ? 0 : (S.level || 0); if (document.pointerLockElement) document.exitPointerLock();
  $('over').style.display = 'flex'; $('hud').style.display = 'none'; $('stam').style.display = 'none'; $('mini').style.display = 'none'; $('hpw').style.display = 'none'; $('hideov').style.display = 'none'; $('sleepov').style.opacity = 0; $('act').style.display = 'none'; $('joy').style.display = $('run').style.display = 'none';
  let t = win ? 'نجيت... المرة دي' : 'خلصت عليك';
  let pr = win ? 'عديت البوابة وسمعتها بتصرخ وراك. بس الحارة عمرها ما بتنسى حد.' : 'ماكنش المفروض تبصلها. الحارة ابتلعتك زي اللي قبلك.';
  if (win && S.maskTouch && (S.san == null || S.san) < 35) { t = 'طلعت... بس مش لوحدك'; pr = 'عديت البوابة، والقناع عدى معاك. حاجة منك فضلت هناك، وحاجة منها فضلت فيك. ده كان تمن النجاة.'; }
  else if (win && S.maskTouch) { t = 'نجيت، وفي إيدك حاجة مش بتاعتك'; pr = 'شفت اللي ورا القناع وفضلت ماشي. الحارة سابتك تعدي، بس اللي شفته مش هيسيبك.'; }
  else if (!win && S.maskTouch) { t = 'القناع قرب أوي'; pr = 'لمستك، وكل حاجة بعد كده بقت بطيئة. الحارة خدت اللي عايزاه.'; }
  if (win && (S.level || 0) === 6) { t = 'ليلة الرجوع خلصت'; pr = 'رجّعت النور، وسمّعتها اللحن، وشلت العارضة بإيدك. البوابة قفلت وراك والفجر بيطلع على الحارة... بس صندوق الموسيقى لسه بيغني لوحده.'; }
  else if (win && (S.keys || 0) >= 4) { t = 'رجعت بيتك الأصلي'; pr = 'فتحت باب الحارة بالأربع مفاتيح ومشيت، ووصلت بيتك. الحارة فضلت وراك، بس هي عمرها ما بتنسى حد.'; }
  $('oT').textContent = t; $('oT').style.color = win ? '#c9b27a' : '#b3261e';
  let timeLine = '';
  if (S.runT > 0) {
    timeLine = win ? ('وقت النجاة: ' + fmtTime(S.runT) + ' · الصعوبة: ' + DIFF().n) : ('صمدت: ' + fmtTime(S.runT) + ' · الصعوبة: ' + DIFF().n);
    if (win && S.fullRun) {
      const prev = bestTime(SET.diff);
      if (!prev || S.runT < prev) { try { localStorage.setItem('hara-best-' + SET.diff, String(Math.round(S.runT))); } catch (e) { } timeLine += prev ? ' · رقم قياسي جديد! 🏆' : ' · أول نجاة كاملة! 🏆'; }
      else timeLine += ' · أفضل وقت: ' + fmtTime(prev);
    }
  }
  $('oP').textContent = pr + (timeLine ? '\n' + timeLine : '');
  $('oP').style.whiteSpace = 'pre-line';
  const ob = $('obj'); if (ob) ob.style.display = 'none'; const nz = $('noise'); if (nz) nz.style.display = 'none';
  for (const id of ['crouchBtn', 'throwBtn']) { const b2 = $(id); if (b2) b2.style.display = 'none'; }
  if (win) { tone(330, 1.2, 'sine', .3); tone(495, 1.6, 'sine', .25); } 
}

// ---------- v69: علبة تشتيت + تلميح هدف + مؤشر ضوضاء ----------
const canProj = [];
function throwCan() {
  if (!S.run || S.over || S.hidden || S.sleeping) return;
  if ((S.cans || 0) <= 0) { say('مفيش علب معاك... دور على علبة تانية', 2200); return; }
  S.cans--; updHud();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .16, 10), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: .8, roughness: .35 }));
  const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw);
  m.position.set(S.pos.x + fx * .5, 1.45, S.pos.z + fz * .5); scene.add(m);
  canProj.push({ m, vx: fx * 9, vz: fz * 9, vy: 3.2, landed: false, t: 0 });
  if (AC) sfxNoise(.18, .08, 1600, 'bandpass', 1.2);
  say('رميت علبة... الصوت هيشدها بعيد', 1800);
}
function canTick(dt) {
  for (let i = canProj.length - 1; i >= 0; i--) {
    const c = canProj[i]; c.t += dt;
    if (!c.landed) {
      c.vy -= 9.8 * dt;
      c.m.position.x += c.vx * dt; c.m.position.z += c.vz * dt; c.m.position.y += c.vy * dt;
      c.m.rotation.x += dt * 9; c.m.rotation.z += dt * 7;
      if (c.m.position.y <= .09) {
        c.m.position.y = .09; c.landed = true;
        if (AC) { tone(1150, .22, 'square', .12, 700); tone(760, .3, 'square', .08, 480); sfxNoise(.16, .14, 2600, 'bandpass', 2.5); }
        // الصوت بيكشف مكان العلبة بس، مش مكان اللاعب
        const gd = Math.hypot(c.m.position.x - ghost.position.x, c.m.position.z - ghost.position.z);
        if (gd < 36 * DIFF().hear && S.gState !== 'chase') {
          S.gState = 'investigate'; S.invT = 11 * DIFF().search;
          S.lastSeen = { x: c.m.position.x, z: c.m.position.z };
          say('سمعت العلبة... رايحة تشوف', 2400);
        }
      }
    } else if (c.t > 9) { scene.remove(c.m); canProj.splice(i, 1); }
  }
}
function hintObj() {
  const LV = LEVELS[S.level || 0];
  if ((S.level || 0) === 6) { const t = taskHintTarget(); if (t) { const dx = t.x - S.pos.x, dz = t.z - S.pos.z, d = Math.round(Math.hypot(dx, dz));
    const dirs = ['شمال', 'شمال شرق', 'شرق', 'جنوب شرق', 'جنوب', 'جنوب غرب', 'غرب', 'شمال غرب'];
    const dir = dirs[Math.round(((Math.atan2(dx, -dz) * 180 / Math.PI) + 360) % 360 / 45) % 8];
    say('🎯 ' + taskObjectiveText() + ' — ' + t.what + ' ناحية ' + dir + '، حوالي ' + d + ' متر', 4200); return; } }
  let tx = null, tz = null, what = '';
  for (const t of talismans) if (!t.got && t.m.visible) { tx = t.m.position.x; tz = t.m.position.z; what = 'الحجاب'; break; }
  if (tx === null && LV.end === 'gate') { tx = GATE.x; tz = GATE.z; what = 'البوابة الشرقية'; }
  if (tx === null && LV.end === 'tunnel') { tx = 144; tz = 13; what = 'باب آخر النفق'; }
  if (tx === null) { say('🎯 ' + LV.obj, 3500); return; }
  const dx = tx - S.pos.x, dz = tz - S.pos.z, d = Math.round(Math.hypot(dx, dz));
  const dirs = ['شمال', 'شمال شرق', 'شرق', 'جنوب شرق', 'جنوب', 'جنوب غرب', 'غرب', 'شمال غرب'];
  const ang = Math.atan2(dx, -dz);
  const dir = dirs[Math.round(((ang * 180 / Math.PI) + 360) % 360 / 45) % 8];
  say('🎯 ' + LV.obj + ' — ' + what + ' ناحية ' + dir + '، حوالي ' + d + ' متر', 4200);
}
let noiseT = 0;
function noiseTick(dt, speed, sprinting) {
  noiseT -= dt; if (noiseT > 0) return; noiseT = .25;
  const el = $('noise'); if (!el || !S.run || S.over) return;
  let lab, col;
  if (S.hidden || S.sleeping) { lab = '🤫 مختفي'; col = '#8fe3a8'; }
  else if (speed < .4) { lab = '🤫 ساكت'; col = '#8fe3a8'; }
  else if (S.crouch) { lab = '🔈 خطوات خفيفة'; col = '#b9c7c0'; }
  else if (sprinting) { lab = '🔊 صوتك عالي — هتسمعك!'; col = '#ff9a8a'; }
  else { lab = '🔉 خطوات مسموعة'; col = '#e8d9b0'; }
  if (el.textContent !== lab) { el.textContent = lab; el.style.color = col; }
}
// ---------- v70: مهام ليلة الرجوع (فيوز + صندوق موسيقى + عارضة/عتلة) + أجواء ----------
const TASK_POS = { fuse: [-13, 65], fuseBox: [70.4, 7.6], music: [39, -39], crowbar: [-39, -13], bar: [71.6, 13], gate: [GATE.x, GATE.z] };
const taskGroup = new THREE.Group(); scene.add(taskGroup);
const _tGold = new THREE.MeshStandardMaterial({ color: 0xd8b25a, metalness: .8, roughness: .35, emissive: 0x2a1d05 });
const _tIron = new THREE.MeshStandardMaterial({ color: 0x3a3d44, metalness: .8, roughness: .45 });
function _glowDot(parent, y, color) { const l = new THREE.PointLight(color, 3.2, 7, 2); l.position.y = y; parent.add(l); return l; }
// الفيوز
const fuseMesh = new THREE.Group();
{ const body = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .34, 10), new THREE.MeshStandardMaterial({ color: 0xf2e3b0, emissive: 0x554411, roughness: .4 }));
  body.rotation.z = Math.PI / 2; fuseMesh.add(body);
  for (const sx of [-.2, .2]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(.085, .085, .07, 10), _tGold); cap.rotation.z = Math.PI / 2; cap.position.x = sx; fuseMesh.add(cap); }
  _glowDot(fuseMesh, .15, 0xffd68a); fuseMesh.position.set(TASK_POS.fuse[0], .75, TASK_POS.fuse[1]); taskGroup.add(fuseMesh); }
// لوحة الكهربا جنب البوابة
const fuseBoxMesh = new THREE.Group(); let fuseBoxLight = null;
{ const box = new THREE.Mesh(new THREE.BoxGeometry(.55, .8, .22), _tIron); box.position.y = 1.35; fuseBoxMesh.add(box);
  const slot = new THREE.Mesh(new THREE.BoxGeometry(.3, .1, .05), dark); slot.position.set(0, 1.35, -.13); fuseBoxMesh.add(slot);
  const lampM = new THREE.Mesh(new THREE.SphereGeometry(.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff3322 })); lampM.position.set(0, 1.72, -.13); fuseBoxMesh.add(lampM); fuseBoxMesh.userData.lamp = lampM;
  fuseBoxLight = _glowDot(fuseBoxMesh, 1.6, 0xff4433);
  fuseBoxMesh.position.set(TASK_POS.fuseBox[0], 0, TASK_POS.fuseBox[1]); fuseBoxMesh.rotation.y = Math.PI / 2; taskGroup.add(fuseBoxMesh); }
// صندوق الموسيقى + الدرج + المفتاح الأخير
const musicMesh = new THREE.Group(); let musicCrank = null, musicDrawer = null, finalKeyMesh = null;
{ const base = new THREE.Mesh(new THREE.BoxGeometry(.85, .5, .6), wood); base.position.y = .55; musicMesh.add(base);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(.9, .08, .65), _tGold); lid.position.y = .84; musicMesh.add(lid);
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.1, .08, .8), wood); table.position.y = .28; musicMesh.add(table);
  for (const [lx, lz] of [[-.45, -.3], [.45, -.3], [-.45, .3], [.45, .3]]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(.07, .3, .07), wood); leg.position.set(lx, .14, lz); musicMesh.add(leg); }
  musicCrank = new THREE.Group();
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .34, 6), _tGold); arm.rotation.z = Math.PI / 2; arm.position.x = .17; musicCrank.add(arm);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .16, 6), wood); grip.rotation.x = Math.PI / 2; grip.position.set(.34, 0, .08); musicCrank.add(grip);
  musicCrank.position.set(.45, .55, 0); musicMesh.add(musicCrank);
  musicDrawer = new THREE.Mesh(new THREE.BoxGeometry(.6, .16, .45), wood); musicDrawer.position.set(0, .38, .32); musicMesh.add(musicDrawer);
  _glowDot(musicMesh, 1.05, 0xffc987);
  musicMesh.position.set(TASK_POS.music[0], 0, TASK_POS.music[1]); taskGroup.add(musicMesh);
  finalKeyMesh = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(.11, .032, 8, 16), _tGold); ring.position.y = .38; finalKeyMesh.add(ring);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .38, 8), _tGold); shaft.position.y = .12; finalKeyMesh.add(shaft);
  const tooth = new THREE.Mesh(new THREE.BoxGeometry(.11, .04, .025), _tGold); tooth.position.set(.06, .02, 0); finalKeyMesh.add(tooth);
  _glowDot(finalKeyMesh, .4, 0xffd68a);
  finalKeyMesh.position.set(TASK_POS.music[0] + 1.15, .55, TASK_POS.music[1]); finalKeyMesh.visible = false; taskGroup.add(finalKeyMesh); }
// العتلة
const crowbarMesh = new THREE.Group();
{ const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .85, 8), new THREE.MeshStandardMaterial({ color: 0xb03a2a, metalness: .6, roughness: .45 }));
  shaft.rotation.z = Math.PI / 2.6; crowbarMesh.add(shaft);
  const claw = new THREE.Mesh(new THREE.TorusGeometry(.13, .032, 6, 10, 1.9), _tIron); claw.position.set(.34, .22, 0); claw.rotation.z = -.6; crowbarMesh.add(claw);
  _glowDot(crowbarMesh, .2, 0xff9a7a);
  crowbarMesh.position.set(TASK_POS.crowbar[0], .55, TASK_POS.crowbar[1]); taskGroup.add(crowbarMesh); }
// العارضة الحديد على البوابة
const barMesh = new THREE.Group();
{ const bar = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 7.6, 10), _tIron); bar.rotation.x = Math.PI / 2; barMesh.add(bar);
  for (const sz of [-3.2, 3.2]) { const bracket = new THREE.Mesh(new THREE.BoxGeometry(.3, .5, .3), _tIron); bracket.position.set(0, 0, sz); barMesh.add(bracket); }
  barMesh.position.set(HALF + .35, 1.55, GATE.z); taskGroup.add(barMesh); }
taskGroup.visible = false;

function freshTasks() { return { fuseGot: false, fuseIn: false, musicState: 0, musicT: 0, noteI: 0, noteT: 0, finalKey: false, crowbarGot: false, barOff: false, pry: 0, pryNoiseT: 0 }; }
function resetTasks() {
  S.tasks = freshTasks();
  fuseMesh.visible = true; crowbarMesh.visible = true; finalKeyMesh.visible = false;
  musicDrawer.position.z = .32; musicCrank.rotation.x = 0;
  barMesh.visible = true; barMesh.position.set(HALF + .35, 1.55, GATE.z); barMesh.rotation.set(0, 0, 0);
  fuseBoxMesh.userData.lamp.material.color.set(0xff3322); if (fuseBoxLight) fuseBoxLight.color.set(0xff4433);
}
function setupTasksForLevel() { taskGroup.visible = (S.level || 0) === 6; }
function tasksCount() { const T = S.tasks || freshTasks(); return (T.fuseIn ? 1 : 0) + (T.finalKey ? 1 : 0) + (T.barOff ? 1 : 0); }
function tasksDone() { return tasksCount() >= 3; }
function tasksMissing() { const T = S.tasks || freshTasks(); const m = [];
  if (!T.fuseIn) m.push(T.fuseGot ? 'ركّب الفيوز في لوحة الكهربا جنب البوابة' : 'هات الفيوز وركّبه');
  if (!T.finalKey) m.push(T.musicState === 2 ? 'خد المفتاح الأخير من درج صندوق الموسيقى' : 'شغّل صندوق الموسيقى وخد المفتاح');
  if (!T.barOff) m.push(T.crowbarGot ? 'شيل العارضة بالعتلة (امسك E)' : 'هات العتلة وشيل العارضة');
  return m.join(' · '); }
function taskObjectiveText() { if (tasksDone()) return 'التلات مهام خلصوا — افتح البوابة الشرقية واجري!';
  const T = S.tasks || freshTasks();
  return `ليلة الرجوع: ${T.fuseIn ? '✅' : '⚡'} كهربا · ${T.finalKey ? '✅' : '🎵'} مفتاح · ${T.barOff ? '✅' : '🔩'} عارضة — ${tasksMissing()}`; }
function taskHintTarget() { const T = S.tasks || freshTasks();
  if (!T.fuseGot && !T.fuseIn) return { x: TASK_POS.fuse[0], z: TASK_POS.fuse[1], what: 'الفيوز' };
  if (T.fuseGot && !T.fuseIn) return { x: TASK_POS.fuseBox[0], z: TASK_POS.fuseBox[1], what: 'لوحة الكهربا' };
  if (T.musicState === 0) return { x: TASK_POS.music[0], z: TASK_POS.music[1], what: 'صندوق الموسيقى' };
  if (!T.finalKey) return { x: TASK_POS.music[0] + 1.15, z: TASK_POS.music[1], what: 'المفتاح الأخير' };
  if (!T.crowbarGot && !T.barOff) return { x: TASK_POS.crowbar[0], z: TASK_POS.crowbar[1], what: 'العتلة' };
  if (!T.barOff) return { x: TASK_POS.bar[0], z: TASK_POS.bar[1], what: 'العارضة على البوابة' };
  return { x: GATE.x, z: GATE.z, what: 'البوابة الشرقية' }; }
function attractGhost(x, z, label) {
  const gd = Math.hypot(x - ghost.position.x, z - ghost.position.z);
  if (gd < 44 * DIFF().hear && S.gState !== 'chase') {
    S.gState = 'investigate'; S.invT = 12 * DIFF().search; S.lastSeen = { x, z };
    if (label) say(label, 2600);
  }
}
const _near = (p, r) => Math.hypot(S.pos.x - p[0], S.pos.z - p[1]) < r;
function taskLabel() {
  if ((S.level || 0) !== 6) return '';
  const T = S.tasks || freshTasks();
  if (!T.fuseGot && !T.fuseIn && _near(TASK_POS.fuse, 2.3)) return 'خد الفيوز';
  if (T.fuseGot && !T.fuseIn && _near(TASK_POS.fuseBox, 2.4)) return 'ركّب الفيوز';
  if (T.musicState === 0 && _near(TASK_POS.music, 2.4)) return 'دوّر صندوق الموسيقى';
  if (T.musicState === 2 && !T.finalKey && Math.hypot(S.pos.x - finalKeyMesh.position.x, S.pos.z - finalKeyMesh.position.z) < 2.3) return 'خد المفتاح الأخير';
  if (!T.crowbarGot && !T.barOff && _near(TASK_POS.crowbar, 2.3)) return 'خد العتلة';
  if (T.crowbarGot && !T.barOff && _near(TASK_POS.bar, 3.4)) return 'امسك: شيل العارضة';
  if (!T.crowbarGot && !T.barOff && _near(TASK_POS.bar, 3.4)) return 'عارضة حديد — محتاجة عتلة';
  return '';
}
function taskInteract() {
  if ((S.level || 0) !== 6 || !S.run || S.over || S.hidden || S.sleeping) return false;
  const T = S.tasks || (S.tasks = freshTasks());
  if (!T.fuseGot && !T.fuseIn && _near(TASK_POS.fuse, 2.3)) {
    T.fuseGot = true; fuseMesh.visible = false; sfxPickup(); updHud();
    say('فيوز! لوحة الكهربا جنب البوابة الشرقية — ركّبه هناك', 4200); return true; }
  if (T.fuseGot && !T.fuseIn && _near(TASK_POS.fuseBox, 2.4)) {
    T.fuseIn = true; fuseBoxMesh.userData.lamp.material.color.set(0x66ff88); if (fuseBoxLight) fuseBoxLight.color.set(0x66ff88);
    gateLight.color.set(0xffaa33); S.blackT = Math.min(S.blackT || 26, 7);
    if (AC) { sfxNoise(.5, .16, 4200, 'highpass'); tone(120, 1.1, 'square', .07); tone(660, .5, 'sine', .16, 990, .25); }
    updHud(); say('الكهربا رجعت... والقفل بقى صاحي. فاضل ' + (3 - tasksCount()) + ' مهمة', 4500);
    if (tasksDone()) say('كله جاهز! افتح البوابة واجري!', 5000);
    return true; }
  if (T.musicState === 0 && _near(TASK_POS.music, 2.4)) {
    T.musicState = 1; T.musicT = 7; T.noteI = 0; T.noteT = 0; updHud();
    say('الصندوق بيغني... اللحن هيشدها هنا. ابعد وارجع للمفتاح', 4800);
    attractGhost(TASK_POS.music[0], TASK_POS.music[1], 'سمعت اللحن... جاية على الصندوق');
    return true; }
  if (T.musicState === 2 && !T.finalKey && Math.hypot(S.pos.x - finalKeyMesh.position.x, S.pos.z - finalKeyMesh.position.z) < 2.3) {
    T.finalKey = true; finalKeyMesh.visible = false; S.keys = 4; sfxPickup(); updHud();
    say('المفتاح الأخير! ' + (tasksDone() ? 'افتح البوابة واجري!' : 'فاضل ' + (3 - tasksCount()) + ' مهمة'), 4500); return true; }
  if (!T.crowbarGot && !T.barOff && _near(TASK_POS.crowbar, 2.3)) {
    T.crowbarGot = true; crowbarMesh.visible = false; sfxPickup(); updHud();
    say('عتلة! روح للعارضة على البوابة وامسك E عشان تشيلها — هتعمل دوشة', 4800); return true; }
  if (!T.barOff && _near(TASK_POS.bar, 3.4)) {
    if (!T.crowbarGot) { say('عارضة حديد تقيلة... محتاجة عتلة. دور عليها في الحارة', 3800); burst(.25, .18, 500, 'lowpass'); return true; }
    return true; // الإمساك بيكمّل في taskTick
  }
  return false;
}
const MUSIC_NOTES = [659.25, 783.99, 987.77, 783.99, 880, 659.25, 587.33, 659.25, 523.25, 587.33, 659.25, 493.88];
function taskTick(dt) {
  if ((S.level || 0) !== 6) return;
  const T = S.tasks || (S.tasks = freshTasks());
  fuseMesh.rotation.y += dt * 1.6; fuseMesh.position.y = .75 + Math.sin(S.t * 2.2) * .08;
  crowbarMesh.rotation.y += dt * 1.2; crowbarMesh.position.y = .55 + Math.sin(S.t * 2 + 2) * .07;
  if (finalKeyMesh.visible) { finalKeyMesh.rotation.y += dt * 1.8; finalKeyMesh.position.y = .55 + Math.sin(S.t * 2.4) * .08; }
  if (T.musicState === 1) {
    T.musicT -= dt; T.noteT -= dt; musicCrank.rotation.x += dt * 7;
    if (T.noteT <= 0 && AC) {
      T.noteT = .58;
      const d = Math.hypot(S.pos.x - TASK_POS.music[0], S.pos.z - TASK_POS.music[1]);
      const vol = Math.max(.015, .17 / (1 + d * .12));
      const f = MUSIC_NOTES[T.noteI % MUSIC_NOTES.length] * (1 - (7 - T.musicT) * .006);
      sfxTone(f, .9, 'sine', vol); sfxTone(f * 2, .5, 'triangle', vol * .35);
      T.noteI++;
    }
    if (T.musicT < 3.5 && !T.musicAttracted2) { T.musicAttracted2 = true; attractGhost(TASK_POS.music[0], TASK_POS.music[1]); }
    if (T.musicT <= 0) {
      T.musicState = 2; finalKeyMesh.visible = true; updHud();
      if (AC) { sfxNoise(.4, .12, 900, 'bandpass', 2); tone(440, .6, 'triangle', .12, 660); }
      say('الدرج اتفتح! المفتاح الأخير ظهر جنب الصندوق', 4800);
    }
  }
  if (T.musicState === 2 && musicDrawer.position.z < .62) musicDrawer.position.z = Math.min(.62, musicDrawer.position.z + dt * .35);
  // شيل العارضة بالإمساك: تقدّم + دوشة بتجذب الوحش
  const holding = (keys.KeyE || S.actHeld) && T.crowbarGot && !T.barOff && _near(TASK_POS.bar, 3.4) && !S.hidden && !S.sleeping;
  const cw = $('chantw'), cb = $('chantb');
  if (holding) {
    const need = 3.2 / DIFF().speed;
    T.pry = Math.min(1, T.pry + dt / need);
    barMesh.rotation.z = Math.sin(S.t * 26) * .02 * T.pry; barMesh.position.y = 1.55 + T.pry * .22;
    T.pryNoiseT -= dt;
    if (T.pryNoiseT <= 0) {
      T.pryNoiseT = .85;
      if (AC) { sfxTone(140 + T.pry * 90, .5, 'sawtooth', .09, 90); sfxNoise(.35, .13, 1500, 'bandpass', 3); }
      attractGhost(TASK_POS.bar[0], TASK_POS.bar[1], 'صوت العارضة فضحك... جاية على البوابة');
    }
    if (cw) cw.style.display = 'block'; if (cb) cb.style.width = (T.pry * 100).toFixed(1) + '%';
    if (T.pry >= 1) {
      T.barOff = true; barMesh.rotation.z = .5; barMesh.position.y = .35;
      if (AC) { tone(520, .7, 'square', .16, 300); sfxNoise(.8, .25, 900, 'lowpass'); }
      attractGhost(TASK_POS.bar[0], TASK_POS.bar[1]);
      updHud(); say(tasksDone() ? 'العارضة وقعت! افتح البوابة واجري!' : 'العارضة وقعت! فاضل ' + (3 - tasksCount()) + ' مهمة', 4800);
    }
  } else if (!S.chant && cw) cw.style.display = 'none';
}
// ---------- v70 أجواء: انقطاع كهربا، ضباب بيتنفس، خطوات وحش مكانية، موسيقى مطاردة ----------
function sfxSpatial(x, z, dur, vol, freq, type) {
  if (!AC || !window._noise) return;
  const dx = x - S.pos.x, dz = z - S.pos.z, d = Math.hypot(dx, dz);
  const g = AC.createGain(); g.gain.value = vol / (1 + d * .16);
  let node = g;
  if (AC.createStereoPanner) { const pan = AC.createStereoPanner(); const rel = Math.atan2(dx, dz) - (S.yaw + Math.PI); pan.pan.value = Math.max(-1, Math.min(1, Math.sin(rel))); g.connect(pan); node = pan; }
  node.connect(master);
  const src = AC.createBufferSource(); src.buffer = window._noise; src.loop = true;
  const f = AC.createBiquadFilter(); f.type = type || 'lowpass'; f.frequency.value = freq || 320;
  src.connect(f).connect(g); src.start(AC.currentTime, Math.random()); src.stop(AC.currentTime + dur);
}
let ghostStepT = 0, tensionT = 0, tensionI = 0, prevGState = '';
function ghostStepTick(dt, dist) {
  if (!AC || dist > 40) return;
  ghostStepT -= dt; if (ghostStepT > 0) return;
  const chase = S.gState === 'chase';
  ghostStepT = chase ? .4 : S.gState === 'patrol' ? .85 : .6;
  sfxSpatial(ghost.position.x, ghost.position.z, .16, chase ? .5 : .34, chase ? 420 : 300, 'lowpass');
  if (Math.random() < .4) sfxSpatial(ghost.position.x, ghost.position.z, .1, .12, 1900, 'bandpass');
}
function tensionTick(dt, dist) {
  if (!AC) return;
  if (S.gState === 'chase' && prevGState !== 'chase') { tone(1174, 1.4, 'sawtooth', .05, 880); tone(1108, 1.4, 'sawtooth', .04, 830); }
  prevGState = S.gState;
  if (S.danger < .32 && S.gState !== 'chase') return;
  tensionT -= dt; if (tensionT > 0) return;
  const dn = Math.max(S.danger, S.gState === 'chase' ? .75 : 0);
  tensionT = .98 - dn * .48; tensionI++;
  const base = tensionI % 2 ? 55 : 58.27;
  tone(base, .55, 'sawtooth', .05 + dn * .1, base * .99);
  tone(base * 1.5, .5, 'triangle', .03 + dn * .06);
  if (dn > .65 && tensionI % 4 === 0) tone(932, .7, 'sine', .035, 880);
}
function atmoTick(dt, dist) {
  const LV = LEVELS[S.level || 0];
  if (LV && scene.fog) scene.fog.density = LV.fog[1] * (1 + Math.sin(S.t * .07) * .1 + S.danger * .16);
  S.blackT = (S.blackT == null ? 26 : S.blackT) - dt;
  if (S.blackT <= 0 && S.run && !S.over) {
    S.blackT = rr(26, 46) * (1 - S.danger * .4); S.blackDur = rr(1.1, 1.9);
    if (AC) { tone(220, .9, 'sawtooth', .06, 55); sfxNoise(.6, .08, 3600, 'highpass'); }
    if (Math.random() < .55) say('الكهربا قطعت...', 2400);
    S.scare = Math.max(S.scare, .3);
  }
  if (S.blackDur > 0) { S.blackDur -= dt; S.blackK = .16 + Math.random() * .14; }
  else S.blackK = Math.min(1, (S.blackK == null ? 1 : S.blackK) + dt * 2.2);
}

// ---------- input ----------
addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'KeyC' && S.run && !S.over) { S.crouchTgl = !S.crouchTgl; } if (e.code === 'KeyG') throwCan(); if (e.code === 'KeyH' && S.run && !S.over) hintObj(); if (e.code === 'KeyF') { flashOn = !flashOn; if (typeof sfxFlash === 'function') sfxFlash(flashOn); if (flashOn && S.bat <= 0) { flashOn = false; say('مفيش بطارية'); } } if (e.code === 'KeyE') actTrigger(); if ((e.code === 'KeyP' || e.code === 'Escape') && S.run && !S.over) doPause(); });
addEventListener('keyup', e => keys[e.code] = false);
document.addEventListener('mousemove', e => { if (document.pointerLockElement === canvas && S.run) { S.yaw -= e.movementX * .0022 * SET.sens; S.pitch = Math.max(-1.4, Math.min(1.4, S.pitch - e.movementY * .0022 * SET.sens)); } });
canvas.addEventListener('click', () => { if (S.run && !isTouch && !document.pointerLockElement) { try { const r = canvas.requestPointerLock?.(); if (r && r.catch) r.catch(() => { }); } catch (e) { } } });
const joy = $('joy'), knob = joy.firstElementChild; let joyId = null, lookId = null, lastX = 0, lastY = 0;
addEventListener('touchstart', e => {
  for (const t of e.changedTouches) {
    if (!S.run) continue;
    const r = joy.getBoundingClientRect();
    if (t.target.id === 'run') { sprintBtn = true; continue; }
    if (joyId === null && t.clientX < innerWidth * .42 && t.clientY > innerHeight * .35) { joyId = t.identifier; } else if (lookId === null) { lookId = t.identifier; lastX = t.clientX; lastY = t.clientY; if (wipeMirror) { wiping = true; wipeX = t.clientX / innerWidth * 2 - 1; wipeY = -(t.clientY / innerHeight * 2 - 1); } }
  }
}, { passive: false });
addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier === joyId) { const r = joy.getBoundingClientRect(); let dx = t.clientX - (r.left + 65), dy = t.clientY - (r.top + 65); const l = Math.hypot(dx, dy), m = 55; if (l > m) { dx = dx / l * m; dy = dy / l * m; } mv.x = dx / m; mv.y = dy / m; knob.style.transform = `translate(${dx}px,${dy}px)`; }
    else if (t.identifier === lookId && wiping) { wipeX = t.clientX / innerWidth * 2 - 1; wipeY = -(t.clientY / innerHeight * 2 - 1); }
    else if (t.identifier === lookId) { S.yaw -= (t.clientX - lastX) * .0055 * SET.sens; S.pitch = Math.max(-1.4, Math.min(1.4, S.pitch - (t.clientY - lastY) * .0055 * SET.sens)); lastX = t.clientX; lastY = t.clientY; }
  }
}, { passive: false });
addEventListener('touchend', e => {
  for (const t of e.changedTouches) {
    if (t.identifier === joyId) { joyId = null; mv.x = mv.y = 0; knob.style.transform = ''; }
    if (t.identifier === lookId) { lookId = null; wiping = false; }
  }
  if (!e.touches.length) sprintBtn = false; else { sprintBtn = [...e.touches].some(t => t.target.id === 'run'); }
});
$('run').addEventListener('touchstart', () => sprintBtn = true); $('run').addEventListener('touchend', () => sprintBtn = false);

function fsGo() { try { const el = document.documentElement; if (!document.fullscreenElement && el.requestFullscreen) return el.requestFullscreen({ navigationUI: 'hide' }).then(() => { try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => { }); } catch (e) { } }).catch(() => { }); } catch (e) { } return Promise.resolve(); }
window.__fsGo = fsGo;
function begin() { window.__playStarted = true; try { window.__loadPeople && window.__loadPeople(); } catch (e) { } try { if (window.__updRot) window.__updRot(); } catch (e) { } try { if (isTouch) fsGo(); } catch (e) { } try { if (isTouch && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => { }); } catch (e) { }
  initAudio(); applySettings(); S.fullRun = !(S.retryLevel > 0); if (S.fullRun) S.runT = 0; S.cans = 3; startLevel(S.retryLevel || 0); $('title').style.display = 'none'; $('over').style.display = 'none';
  $('hud').style.display = 'flex'; $('stam').style.display = 'block'; const _o = $('obj'); if (_o) _o.style.display = 'block'; const _n = $('noise'); if (_n) _n.style.display = 'block'; updHud(); $('mini').style.display = 'block'; $('hpw').style.display = 'block'; S.run = true;
  if (isTouch) { $('joy').style.display = 'block'; $('run').style.display = 'flex'; for (const id of ['crouchBtn', 'throwBtn']) { const b2 = $(id); if (b2) b2.style.display = 'flex'; } document.documentElement.requestFullscreen?.().catch(() => { }); } else canvas.requestPointerLock?.();
  say('هات الحجب... وماتبصلش وراك.', 4500); setTimeout(() => speak('هي صاحية'), 6000);
}
$('start').addEventListener('click', begin); $('again').addEventListener('click', begin);
{ const dd = $('diff'); if (dd) dd.addEventListener('change', e => { if (DIFFS[e.target.value]) { SET.diff = e.target.value; applySettings(); } });
  for (const id of ['vol', 'vol2']) { const el = $(id); if (el) el.addEventListener('input', e => { SET.vol = Math.max(0, Math.min(1, e.target.value / 100)); applySettings(); }); }
  for (const id of ['sens', 'sens2']) { const el = $(id); if (el) el.addEventListener('input', e => { SET.sens = Math.max(.4, Math.min(2, e.target.value / 100)); applySettings(); }); }
  const cb = $('crouchBtn'); if (cb) cb.addEventListener('touchstart', e => { e.preventDefault(); S.crouchTgl = !S.crouchTgl; cb.classList.toggle('on', !!S.crouchTgl); }, { passive: false });
  const tb = $('throwBtn'); if (tb) tb.addEventListener('touchstart', e => { e.preventDefault(); throwCan(); }, { passive: false });
  applySettings(); }


const mm = $('mini'), mctx = mm.getContext('2d'); const MS = mm.width / 210; const mapBase = (() => { const c = document.createElement('canvas'); c.width = c.height = mm.width; const x = c.getContext('2d'); x.fillStyle = '#0a0c10'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#3b3f46'; for (const k of colliders) { if (k.x1 > 1e8) continue; x.fillRect((k.x0 + 105) * MS, (k.z0 + 105) * MS, Math.max(1, (k.x1 - k.x0) * MS), Math.max(1, (k.z1 - k.z0) * MS)); }
  const lab = (p, t, col) => { x.fillStyle = col; x.globalAlpha = .35; x.fillRect((p.x - 8 + 105) * MS, (p.z - 8 + 105) * MS, 16 * MS, 16 * MS); x.globalAlpha = 1; x.fillStyle = '#fff'; x.font = '9px Tahoma'; x.textAlign = 'center'; x.fillText(t, (p.x + 105) * MS, (p.z + 105) * MS + 3); };
  lab(SCH, 'مدرسة', '#caa'); lab(KHA, 'خرابة', '#a96'); lab(GRA, 'بيت ستك', '#9c8'); lab(CEM, 'مقابر', '#8ac');
  x.fillStyle = '#e8d070'; for (const b of BEDROOMS) { x.fillText('🛏', (b[0] + 105) * MS, (b[1] + 105) * MS + 3); }
  x.fillStyle = '#d33'; x.fillRect((GATE.x + 105) * MS - 3, (GATE.z - 4 + 105) * MS, 4, 8 * MS); return c; })();
function drawMiniTunnel() {
  const w = mm.width, h = mm.height, X0 = 74, X1 = 147, Z0 = 8, Z1 = 18;
  const mx = v => (v - X0) / (X1 - X0) * w, mz = v => (v - Z0) / (Z1 - Z0) * h;
  mctx.fillStyle = '#0a0c10'; mctx.fillRect(0, 0, w, h);
  mctx.fillStyle = '#3b3f46'; mctx.fillRect(mx(76), mz(10.55), Math.max(1, mx(144.2) - mx(76)), Math.max(1, mz(15.45) - mz(10.55)));
  mctx.fillStyle = '#5a6068';
  for (const c of tunCols) if (c.x0 < 1e8) mctx.fillRect(mx(c.x0), mz(c.z0), Math.max(1, mx(c.x1) - mx(c.x0)), Math.max(1, mz(c.z1) - mz(c.z0)));
  mctx.fillStyle = S.tunOpen ? '#6ffcd8' : '#d33'; mctx.fillRect(mx(144.2) - 2, mz(13) - 5, 4, 10);
  for (const t of talismans) if (!t.got && t.m.visible && t.m.position.x > 70) { mctx.fillStyle = '#6ffcd8'; mctx.beginPath(); mctx.arc(mx(t.m.position.x), mz(t.m.position.z), 3, 0, 7); mctx.fill(); }
  if (S.danger > .4) { mctx.fillStyle = '#f33'; mctx.beginPath(); mctx.arc(mx(ghost.position.x), mz(ghost.position.z), 3, 0, 7); mctx.fill(); }
  mctx.save(); mctx.translate(mx(S.pos.x), mz(S.pos.z)); mctx.rotate(-S.yaw); mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.moveTo(0, -6); mctx.lineTo(4, 5); mctx.lineTo(-4, 5); mctx.closePath(); mctx.fill(); mctx.restore();
}
function drawMini() {
  if (S.level === TUN_LEVEL) return drawMiniTunnel();
  mctx.drawImage(mapBase, 0, 0); for (const t of talismans) if (!t.got && t.m.visible) { mctx.fillStyle = '#6ffcd8'; mctx.beginPath(); mctx.arc((t.m.position.x + 105) * MS, (t.m.position.z + 105) * MS, 3, 0, 7); mctx.fill(); }
  if (S.danger > .4) { mctx.fillStyle = '#f33'; mctx.beginPath(); mctx.arc((ghost.position.x + 105) * MS, (ghost.position.z + 105) * MS, 3, 0, 7); mctx.fill(); }
  mctx.save(); mctx.translate((S.pos.x + 105) * MS, (S.pos.z + 105) * MS); mctx.rotate(-S.yaw + Math.PI); mctx.fillStyle = '#fff'; mctx.beginPath(); mctx.moveTo(0, -6); mctx.lineTo(4, 5); mctx.lineTo(-4, 5); mctx.closePath(); mctx.fill(); mctx.restore(); }


// ---------- quality presets ----------
const QUAL = { low: { pr: .75, sh: 0, grain: 0, lamps: 2, mir: 0, lant: 1, cart: 1 }, medium: { pr: 1, sh: 512, grain: 0, lamps: 3, mir: 2, lant: 2, cart: 2 }, high: { pr: 1.5, sh: 1024, grain: 1, lamps: 5, mir: 1, lant: 3, cart: 3 }, ultra: { pr: 2, sh: 2048, grain: 1, lamps: 5, mir: 1, lant: 3, cart: 3 } };
let Q = QUAL.high;
let curQual = 'high';
function applyQuality(name) { curQual = name; Q = QUAL[name] || QUAL.high; renderer.setPixelRatio(Math.min(devicePixelRatio, Q.pr)); resize(); flash.castShadow = Q.sh > 0; if (Q.sh) { flash.shadow.mapSize.set(Q.sh, Q.sh); if (flash.shadow.map) { flash.shadow.map.dispose(); flash.shadow.map = null; } } $('grain').style.display = Q.grain ? 'block' : 'none'; try { localStorage.setItem('hara-q', name); } catch (e) { } }
{ let sv = null; try { sv = localStorage.getItem('hara-q'); } catch (e) { } const d = params.get('q') || sv || (isTouch ? 'medium' : 'high'); $('qual').value = QUAL[d] ? d : 'high'; applyQuality($('qual').value); }
$('qual').addEventListener('change', e => applyQuality(e.target.value));
document.addEventListener('click', e => { if (e.target && e.target.closest && e.target.closest('button') && typeof sfxUI === 'function') sfxUI(); }, true);
let fpsAcc = 0, fpsN = 0; window.__fps = 0; let lampT = 0, lampNear = [];

// ---------- loop ----------
const clock = new THREE.Clock(); let gtimer = 0;
const fwd = new THREE.Vector3(), rgt = new THREE.Vector3(), tmp = new THREE.Vector3();

function pickup(idx, net) { const t = talismans[idx]; if (t.got) return; t.got = true; t.m.visible = false; S.got++; updHud(); sfxPickup(); S.scare = .15; if (!net) NET.send({ t: 'got', i: idx }); if (idx === 3) riseStart();
  const LV = LEVELS[S.level || 0];
  if (S.got >= LV.need) {
    if (LV.end === 'gate') openGate();
    else if (LV.end === 'tunnel') openTunnelExit();
    else { say('خلصت ' + LV.n + '! استعد...', 3000); S.nextT = 2.4; }
  }
  else say(STORY[idx] + `  (فاضل ${Math.max(0, LV.need - S.got)})`, 8000); }
function update(dt) {
  S.t += dt; if (S.run && !S.over) S.runT = (S.runT || 0) + dt; canTick(dt);
  // movement
  let ix = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + mv.x;
  let iz = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0) + mv.y;
  if (S.hidden || S.sleeping) { ix = 0; iz = 0; mv.x = mv.y = 0; }
  S.inv = Math.max(0, S.inv - dt);
  if (S.hp < 100 && S.danger < .2 && !S.sleeping) { S.hp = Math.min(100, S.hp + dt * 1.1); updHp(); }
  if (S.sleeping) { S.sleepT += dt; S.hp = Math.min(100, S.hp + dt * 17); updHp(); S.stam = Math.min(1, S.stam + dt * .3); if (S.sleepT > 6) { const sc2 = rnd() < .3; if (sc2) { const a2 = S.yaw + Math.PI; ghost.position.set(clampG(S.pos.x + Math.sin(a2) * 16, 'x'), 0, clampG(S.pos.z + Math.cos(a2) * 16, 'z')); S.danger = .5; speak('صحيت؟'); } wakeUp(sc2); } }
  actTick();
  const il = Math.hypot(ix, iz); if (il > 1) { ix /= il; iz /= il; }
  S.crouch = !!(S.crouchTgl || keys.ControlLeft || keys.ControlRight) && !S.hidden && !S.sleeping;
  const wantRun = !S.crouch && (keys.ShiftLeft || keys.ShiftRight || sprintBtn) && il > .1 && S.stam > .05;
  const sp = S.crouch ? 1.7 : wantRun ? 6.2 : 3.4;
  S.stam = Math.max(0, Math.min(1, S.stam + (wantRun ? -.22 : .12) * dt)); if (S.stam < .02) sprintBtn = false;
  const sy = Math.sin(S.yaw), cy = Math.cos(S.yaw);
  const tx = (ix * cy + iz * sy) * sp, tz = (-ix * sy + iz * cy) * sp;
  S.vel.x += (tx - S.vel.x) * Math.min(1, dt * 10); S.vel.z += (tz - S.vel.z) * Math.min(1, dt * 10);
  S.pos.x += S.vel.x * dt; S.pos.z += S.vel.z * dt; collide(S.pos, .45);
  const speed = Math.hypot(S.vel.x, S.vel.z);
  S.bob += speed * dt * (wantRun ? 2.35 : 2.0); S.stepT -= dt * speed; if (S.stepT <= 0 && speed > 1) { step(wantRun); S.stepT = wantRun ? 1.45 : 1.9; }
  // sprint feel: FOV kick + stronger bob + roll
  S.fovK = (S.fovK || 0) + ((wantRun && speed > 2 ? 1 : 0) - (S.fovK || 0)) * Math.min(1, dt * 4.5);
  const bobK = Math.min(1, speed / 3), bobA = .045 + S.fovK * .04;
  S.eye = (S.eye == null ? 1.65 : S.eye) + ((S.crouch ? 1.02 : 1.65) - (S.eye == null ? 1.65 : S.eye)) * Math.min(1, dt * 8);
  camera.position.set(S.pos.x, (S.gy || 0) + S.eye + Math.sin(S.bob * 2) * bobA * bobK * (S.crouch ? .4 : 1) - S.fovK * .035, S.pos.z);
  camera.rotation.set(S.pitch + Math.sin(S.bob * 2) * .004 * S.fovK, S.yaw, Math.sin(S.bob) * (.006 + S.fovK * .011) * bobK);
  { const fovT = 72 + S.fovK * 9; if (Math.abs(camera.fov - fovT) > .05) { camera.fov = fovT; camera.updateProjectionMatrix(); } }
  // ghost AI
  const dx = S.pos.x - ghost.position.x, dz = S.pos.z - ghost.position.z; const dist = Math.hypot(dx, dz);
  let mdx = dx, mdz = dz, mdist = dist;
  // --- ghost AI: patrol <-> investigate -> chase -> search (sight, hearing, flashlight beam) ---
  S.gState = S.gState || 'chase';
  S.loseT = S.loseT || 0; S.invT = S.invT || 0; S.searchA = S.searchA || 0;
  S.ritualNoise = Math.max(0, (S.ritualNoise || 0) - dt);
  S.gThink = (S.gThink || 0) - dt;
  if (S.gThink <= 0) {
    S.gThink = .25;
    const blocked = segBlocked(ghost.position.x, ghost.position.z, S.pos.x, S.pos.z);
    const sprinting = !S.crouch && (keys.ShiftLeft || keys.ShiftRight || sprintBtn);
    const moving = Math.hypot(S.vel.x, S.vel.z) > .5;
    // السمع: الجري عالي، المشي متوسط، الانحناء خفيف جدًا — والحيطة بتكتم الصوت
    let hearR = (S.ritualNoise > 0 ? 26 : !moving ? 0 : sprinting ? 22 : S.crouch ? 4.5 : 11) * DIFF().hear;
    if (blocked && S.ritualNoise <= 0) hearR *= .45;
    const heard = !S.hidden && dist < hearR;
    let lit = false;
    if (flashOn && S.bat > 0 && !S.hidden && dist < 22 && !blocked && dist > .1) {
      const fx2 = -Math.sin(S.yaw), fz2 = -Math.cos(S.yaw);
      const tx2 = (ghost.position.x - S.pos.x) / dist, tz2 = (ghost.position.z - S.pos.z) / dist;
      lit = (tx2 * fx2 + tz2 * fz2) > .9;
    }
    // الرؤية: خط نظر + مجال رؤية قدامها (أو قرب شديد)، مش من ورا حيطة ولا من ضهرها
    const gFaceX = Math.sin(ghost.rotation.y), gFaceZ = Math.cos(ghost.rotation.y);
    const toPX = dist > .1 ? dx / dist : 0, toPZ = dist > .1 ? dz / dist : 0;
    const inFov = (gFaceX * toPX + gFaceZ * toPZ) > .3;
    const seen = !S.hidden && !blocked && dist < 30 * DIFF().sight && (inFov || dist < 6);
    const alert = seen || lit;
    if (S.gState !== 'chase') {
      if (!alert && !heard && !S.hidden && !blocked && dist > 17 && dist < 42 && rnd() < .3) { S.gState = 'stalk'; S.stalkT = 0; }
      else if (alert || (heard && dist < 7)) { S.gState = 'chase'; S.loseT = 0; S.invT = 0; S.scare = Math.max(S.scare, .5); roar(); burst(.5, .5, 1800, 'highpass'); say(lit ? 'نورك فضحك!' : seen ? 'شافك!' : 'سمعك!'); }
      else if (heard && S.gState !== 'investigate') {
        // سمعت صوت: تروح لمكان الصوت تحقق، مش عارفة مكانك الحالي
        S.gState = 'investigate'; S.invT = 11 * DIFF().search;
        S.lastSeen = { x: S.pos.x, z: S.pos.z };
        say('سمعت خطواتك... جاية تشوف', 2400);
      }
    } else {
      if ((!blocked && !S.hidden) || dist < 8) { S.loseT = 0; S.lastSeen = { x: S.pos.x, z: S.pos.z }; }
      else S.loseT += .25;
      if (S.loseT > 4 && dist > 12) { S.gState = 'investigate'; S.invT = 13 * DIFF().search; if (!S.lastSeen) S.lastSeen = { x: S.pos.x, z: S.pos.z }; say('الوحش بيدور عليك', 2600); }
    }
  }
  if (S.gState === 'patrol' || (S.hidden && !S.seenHide)) { S.roamT -= dt; if (S.roamT <= 0) { S.roamT = rr(6, 11); const aa = rnd() * 6.28; S.roamX = Math.max(-66, Math.min(66, ghost.position.x + Math.sin(aa) * 35)); S.roamZ = Math.max(-66, Math.min(66, ghost.position.z + Math.cos(aa) * 35)); }
    mdx = S.roamX - ghost.position.x; mdz = S.roamZ - ghost.position.z; mdist = Math.hypot(mdx, mdz); }
  if (S.gState === 'stalk') {
    const want = 13;
    const toward = dist > want ? 1 : -1;
    mdx = dx * toward; mdz = dz * toward; mdist = Math.abs(dist - want) || .1;
    S.stalkT = (S.stalkT || 0) + dt;
    if (S.stareT > 1.2) {
      const a = Math.random() * 6.28;
      ghost.position.set(clampG(S.pos.x + Math.sin(a) * 46, 'x'), 0, clampG(S.pos.z + Math.cos(a) * 46, 'z'));
      S.gState = 'patrol'; S.stalkT = 0; S.san = Math.max(0, (S.san == null ? 100 : S.san) - 9);
      burst(.5, .5, 2000, 'highpass'); tone(160, .7, 'sine', .12, 70);
      say('اختفت لما بصيت لها...', 2800);
    } else if (S.stalkT > 15) { S.gState = 'patrol'; S.stalkT = 0; }
  }
  if (S.gState === 'investigate' || S.gState === 'search') {
    S.invT -= dt;
    const lx = S.lastSeen ? S.lastSeen.x : ghost.position.x, lz = S.lastSeen ? S.lastSeen.z : ghost.position.z;
    const ld = Math.hypot(lx - ghost.position.x, lz - ghost.position.z);
    if (ld > 1.6) { mdx = lx - ghost.position.x; mdz = lz - ghost.position.z; mdist = ld; }
    else { if (S.gState === 'investigate') { S.gState = 'search'; S.searchA = ghost.rotation.y; } mdist = 0; }
    if (S.invT <= 0) { S.gState = 'patrol'; S.roamT = 0; }
  }
  if (NET.on && NET.host && NET.rp) { const rx = NET.rp.x - ghost.position.x, rz = NET.rp.z - ghost.position.z, rd = Math.hypot(rx, rz); if (rd < dist) { mdx = rx; mdz = rz; mdist = rd; } if (rd < 1.5) { NET.send({ t: 'end', win: false }); endGame(false, true); return; } }
  ghostSpeed = (S.gState === 'chase' ? 2.6 + S.got * .45 : S.gState === 'patrol' ? 2.1 : S.gState === 'stalk' ? 1.95 : 2.45) * (LEVELS[S.level || 0].gs || 1) * DIFF().speed; const gs = mdist < 55 ? ghostSpeed : ghostSpeed * .6;
  if (NET.on && !NET.host) { if (NET.gp) { ghost.position.x += (NET.gp.x - ghost.position.x) * Math.min(1, dt * 8); ghost.position.z += (NET.gp.z - ghost.position.z) * Math.min(1, dt * 8); } }
  else if (mdist > 1.1) { tmp.set(mdx / mdist, 0, mdz / mdist); const gp = ghost.position.clone(); gp.x += tmp.x * gs * dt; gp.z += tmp.z * gs * dt; const before = gp.clone(); collide(gp, .5);
    if (Math.hypot(gp.x - before.x, gp.z - before.z) > .01) { const alt = ghost.position.clone(); alt.x += -tmp.z * gs * dt * .9; alt.z += tmp.x * gs * dt * .9; collide(alt, .5); gp.copy(alt); }
    ghost.position.x = gp.x; ghost.position.z = gp.z; }
  if (S.gState === 'search') { S.searchA += dt * 1.1; ghost.rotation.y = S.searchA; }
  else if (S.gState === 'chase' || S.gState === 'stalk') ghost.rotation.y = Math.atan2(dx, dz);
  else if (mdist > 1.1) { const wantA = Math.atan2(mdx, mdz); let da = wantA - ghost.rotation.y; while (da > Math.PI) da -= Math.PI * 2; while (da < -Math.PI) da += Math.PI * 2; ghost.rotation.y += da * Math.min(1, dt * 3.2); }
  ghost.position.y = Math.sin(S.t * 2) * .08;
  ghost.rotation.z = Math.sin(S.t * 1.3) * .05;
  const reach = Math.max(0, 1 - dist / 12);
  S.gPhase = (S.gPhase || 0) + (S.gState === 'patrol' ? 2.1 : gs) * dt * 2.2;
  { const B = ghost.userData.bones; if (B) {
    const ph = S.gPhase;
    if (S.atkT > 0) {
      // attack: raise both arms then swipe down
      S.atkT -= dt;
      const p2 = 1 - Math.max(0, S.atkT) / .9;
      const raise = p2 < .4 ? p2 / .4 : 1;
      const swipe = p2 < .4 ? 0 : (p2 - .4) / .6;
      const ax = -1.5 * raise + 2.1 * swipe;
      B.armL.rotation.x = ax; B.armR.rotation.x = ax;
      B.armL2.rotation.x = -.4 * raise; B.armR2.rotation.x = -.4 * raise;
      B.armL.rotation.z = .3 * raise - .2 * swipe; B.armR.rotation.z = -.3 * raise + .2 * swipe;
      B.chest.rotation.x = -.18 * raise + .38 * swipe;
      B.head.rotation.x = -.15 * raise + .3 * swipe;
      B.legL.rotation.x = .25; B.legR.rotation.x = -.3;
      B.legL2.rotation.x = .2; B.legR2.rotation.x = .35;
    } else {
      B.legL.rotation.x = Math.sin(ph) * .5;
      B.legR.rotation.x = -Math.sin(ph) * .5;
      B.legL2.rotation.x = Math.max(0, -Math.sin(ph)) * .65;
      B.legR2.rotation.x = Math.max(0, Math.sin(ph)) * .65;
      B.armL.rotation.x = Math.sin(ph) * .14 - reach * .3;
      B.armR.rotation.x = -Math.sin(ph) * .14 - reach * .3;
      B.armL2.rotation.x = -.18 + Math.sin(ph) * .08 - reach * .2;
      B.armR2.rotation.x = -.18 - Math.sin(ph) * .08 - reach * .2;
      B.armL.rotation.z = .06 + Math.sin(ph) * .05;
      B.armR.rotation.z = -.06 - Math.sin(ph) * .05;
      B.spine.rotation.z = Math.sin(ph) * .05;
      B.chest.rotation.x = .06 + Math.sin(ph * 2) * .03;
      B.head.rotation.x = .1 + Math.sin(ph * 2) * .04;
    }
  } }
  if (ghost.userData.arms) for (const ga of ghost.userData.arms) ga.rotation.x = -.25 - reach * 1.1 + Math.sin(S.t * 3) * .08;
  { const gl2 = ghost.children.find(c => c.isPointLight); if (gl2) gl2.intensity = 2 + reach * 4 + Math.random() * reach * 3; }
  for (let i = 0; i < pmLights.length; i++) pmLights[i].intensity = 4.4 + Math.sin(S.t * 6.5 + i * 2.1) * 1.1 + Math.random() * .7;
  gtimer += dt;
  if (!(NET.on && !NET.host) && mdist > 70 && gtimer > 8) { gtimer = 0; const a = S.yaw + Math.PI + rr(-1.2, 1.2); ghost.position.set(S.pos.x + Math.sin(a) * 38, 0, S.pos.z + Math.cos(a) * 38); ghost.position.x = clampG(ghost.position.x, 'x'); ghost.position.z = clampG(ghost.position.z, 'z'); }
  S.danger = Math.max(0, Math.min(1, 1 - (dist - 4) / 36));

  for (const M2 of MASKED) { if (!M2.g.visible) continue; const md2 = Math.hypot(S.pos.x - M2.g.position.x, S.pos.z - M2.g.position.z); if (md2 < 24) S.danger = Math.max(S.danger, Math.min(1, (24 - md2) / 15)); }
  if (S.san != null && S.san < 45) S.danger = Math.max(S.danger, (45 - S.san) / 90);
  { const sf = inSafe(); if (sf) { S.danger = Math.min(S.danger * .25, .1); S.safeT = (S.safeT || 0) + (1 / 60); if (S.hp < 100) { S.hp = Math.min(100, S.hp + .05); updHp(); } if (!S.safeMsg || S.t - S.safeMsg > 9) { S.safeMsg = S.t; say('أنت في أمان هنا... بس متطولش', 2400); } const gd = Math.hypot(ghost.position.x - sf.x, ghost.position.z - sf.z); if (gd < sf.r + 1.2) { const a = Math.atan2(ghost.position.z - sf.z, ghost.position.x - sf.x) || .7; ghost.position.x = sf.x + Math.cos(a) * (sf.r + 2.4); ghost.position.z = sf.z + Math.sin(a) * (sf.r + 2.4); } } }
  // battery drain + pickups
  if (flashOn) { S.bat = Math.max(0, S.bat - dt * (LEVELS[S.level || 0].drain || .45) * DIFF().drain); if (S.bat <= 0) { flashOn = false; say('الكشاف فصل! لقّط بطارية'); } if (S.bat < 20 && Math.random() < dt * 3) S.scare = Math.max(S.scare, .12); }
  for (const b2 of batItems) { if (b2.got) continue; b2.m.rotation.y += dt * 2; b2.m.position.y = .6 + Math.sin(S.t * 2.4 + b2.m.position.x) * .1; if (Math.hypot(b2.m.position.x - S.pos.x, b2.m.position.z - S.pos.z) < 1.7) { b2.got = true; scene.remove(b2.m); S.bat = Math.min(100, S.bat + 60); tone(740, .18, 'sine', .35, 1180); say('بطارية! الكشاف اشتغل تاني'); updBat(); } }
  // skeleton guardian AI
  if (skelReady && skelMixer) {
    skelMixer.update(dt); skel.userData.st = skelState;
    skelHomeCd = Math.max(0, skelHomeCd - dt);
    const sdx = S.pos.x - skel.position.x, sdz = S.pos.z - skel.position.z, sdist = Math.hypot(sdx, sdz);
    const homeD = Math.hypot(S.pos.x - CEM.x, S.pos.z - CEM.z);
    if (skelState === 'buried') { if (!S.over && S.run && homeD < 16 && ((LEVELS[S.level || 0].skel) || S.danger > .3)) skelAwake(); }
    else if (skelState === 'rise') {
      skelRiseT -= dt; skel.position.y = -1.5 + (1 - Math.max(0, skelRiseT) / 1.7) * 1.5;
      if (skelRiseT <= 0) { skelState = 'chase'; playSkel('Walking_A', .4); }
    } else if (skelState === 'chase' || skelState === 'return') {
      if (S.over) { skelState = 'wait'; playSkel('Idle', .3); }
      else if (skelState === 'chase' && homeD > 42) { skelState = 'return'; playSkel('Walking_A', .3); }
      if (skelState === 'return') {
        const hdx = SKEL_HOME.x - skel.position.x, hdz = SKEL_HOME.z - skel.position.z, hd = Math.hypot(hdx, hdz);
        if (hd < 1.5) { skelState = 'buried'; skel.position.y = -1.5; skelHomeCd = 12; playSkel('Skeletons_Inactive_Floor_Pose', .3); }
        else { const v = new THREE.Vector3(skel.position.x + hdx / hd * 2.2 * dt, 0, skel.position.z + hdz / hd * 2.2 * dt); collide(v, .45); skel.position.x = v.x; skel.position.z = v.z; skel.rotation.y = Math.atan2(hdx, hdz); }
      } else if (sdist > 1.7) {
        const sp = sdist < 9 ? 3.05 : 2.15;
        playSkel(sdist < 9 ? 'Running_A' : 'Walking_A', .3);
        const v = new THREE.Vector3(skel.position.x + sdx / sdist * sp * dt, 0, skel.position.z + sdz / sdist * sp * dt);
        collide(v, .45); skel.position.x = v.x; skel.position.z = v.z; skel.rotation.y = Math.atan2(sdx, sdz);
      } else {
        skelAtkCd -= dt;
        if (skelAtkCd <= 0 && !S.hidden) { skelAtkCd = 1.9; playSkel('1H_Melee_Attack_Chop', .12, true); skelHit(16); }
        else if (skelAtkCd <= 0) { skelAtkCd = 1.9; playSkel('Taunt', .2, true); }
      }
    }
  }
  // heartbeat
  S.hbT = (S.hbT || 0) - dt;
  {
    if (S.hbT <= 0) {
      const dn = Math.max(0, Math.min(1, S.danger));
      const hv = Math.min(1, .1 + dn * 1.15);
      thump(hv); setTimeout(() => thump(hv * .62), 150);
      S.hbT = 2.05 - dn * 1.62 - (S.stam < .25 ? .12 : 0);
      if (dn > .6) burst(.45, .03 + dn * .05, 900, 'bandpass');
    }
  }
  taskTick(dt); atmoTick(dt, dist); tensionTick(dt, dist); ghostStepTick(dt, dist);
  scareTick(dt); perfTick(dt); farFigTick(dt); followTick(dt); noiseTick(dt, speed, wantRun);
  if (droneG) { const _A = SCENE_AUD[curScene] || SCENE_AUD.hara; droneG.gain.value = _A.d + S.danger * .28; windG.gain.value = _A.w + Math.sin(S.t * .3) * .03; }
  if (breathG) breathG.gain.value = (SCENE_AUD[curScene] || SCENE_AUD.hara).b + .015 + S.danger * S.danger * .55 + (1 - (S.stam || 1)) * .12 + (speed > 2.4 ? .05 : 0);
  musicTick(dt); ambTick(dt); sceneTick(dt); keyTick(dt); tvTick(dt);
  // looking at ghost close = scare shake
  camera.getWorldDirection(fwd); const toG = tmp.set(-dx, 0, -dz).normalize(); const look = fwd.dot(toG);
  S.spotCd = (S.spotCd || 0) - dt;
  if (look > .65 && dist < 14 && S.danger > .35 && S.spotCd <= 0 && !S.hidden) { S.spotCd = 16; S.scare = Math.max(S.scare, .55); burst(.45, .55, 2600, 'highpass'); tone(190, .5, 'sawtooth', .3, 55); }
  { const vo = $('vigr'); if (vo) vo.style.opacity = Math.max(S.danger * .7, (1 - (S.san == null ? 100 : S.san) / 100) * .45).toFixed(2); }
  { const dm = 1 - .55 * Math.max(0, Math.min(1, (S.danger - .2) / .8)); hemiL.intensity = .34 * dm * (S.blackK == null ? 1 : S.blackK); moonLight.intensity = .4 * dm * (S.blackK == null ? 1 : S.blackK); }

  // ---------- Sanity (الرعب النفسي) ----------
  if (S.stareT === undefined) S.stareT = 0;
  if (look > .8 && dist < 22 && !S.hidden) S.stareT += dt; else S.stareT = Math.max(0, S.stareT - dt * 2);
  {
    if (S.san == null) S.san = 100;
    let dr = 0;
    if (S.danger > .3) dr += (S.danger - .3) * 1.7;
    if (S.stareT > .5) dr += 2.4;
    if (S.bat <= 0) dr += .55;
    if (S.hidden) dr -= .8;
    if (S.sleeping) dr -= 2;
    S.san = Math.max(0, Math.min(100, S.san - dr * dt + (dr <= 0 ? dt * .9 : 0)));
    const sk = 1 - S.san / 100;
    S.sanT = (S.sanT || 0) - dt;
    if (S.san < 55 && S.sanT <= 0) { S.sanT = rr(10, 20) * (.4 + S.san / 100); hallu(); }
    const cvEl = $('c');
    if (cvEl) { const f = sk > .1 ? 'blur(' + (sk * 2.6).toFixed(2) + 'px) saturate(' + (1 - sk * .55).toFixed(2) + ') contrast(' + (1 + sk * .3).toFixed(2) + ')' : ''; if (cvEl.dataset.f !== f) { cvEl.style.filter = f; cvEl.dataset.f = f; } }
    const sb = $('sanb'); if (sb) sb.style.width = S.san.toFixed(0) + '%';
    if (S.san < 30 && !S.sanWarn) { S.sanWarn = 1; say('عقلك مش معاك... اهدى شوية', 3000); speak('يوسف'); }
    if (S.san > 55) S.sanWarn = 0;
  }
  // ---------- أشكال بتظهر في نور الكشاف وتختفي لما تبص تاني ----------
  for (const V of vanishFigs) {
    V.cool = Math.max(0, (V.cool || 0) - dt);
    const vx = V.m.position.x - S.pos.x, vz = V.m.position.z - S.pos.z, vd = Math.hypot(vx, vz);
    let vlook = 0;
    if (vd > .1) vlook = (vx / vd) * (-Math.sin(S.yaw)) + (vz / vd) * (-Math.cos(S.yaw));
    const litNow = flashOn && vd > 5.5 && vd < 26 && vlook > .92 && !S.hidden;
    if (!V.m.visible) { if (litNow && V.cool <= 0) { V.m.visible = true; V.litT = 0; tone(300, .5, 'sine', .05, 200); } }
    else {
      if (litNow) V.litT += dt; else V.litT = Math.max(0, V.litT - dt * .5);
      V.m.rotation.y = Math.atan2(S.pos.x - V.m.position.x, S.pos.z - V.m.position.z);
      if (V.litT > 1.3) {
        V.m.visible = false; V.cool = rr(7, 13);
        S.san = Math.max(0, (S.san == null ? 100 : S.san) - 6);
        burst(.4, .4, 2200, 'highpass'); say('كانت واقفة هنا... مش موجودة', 2600);
        const a2 = Math.random() * 6.28, d2 = rr(12, 22);
        V.m.position.set(clampG(S.pos.x + Math.sin(a2) * d2, 'x'), 0, clampG(S.pos.z + Math.cos(a2) * d2, 'z'));
      }
    }
  }
  if (wallSigns && wallSigns.length) for (const ws of wallSigns) {
    const dd = Math.hypot(ws.x - S.pos.x, ws.z - S.pos.z);
    const lit = flashOn && dd < 11;
    const o = lit ? .92 + Math.sin(S.t * 2.5) * .06 : .45;
    if (ws.m.material.opacity !== o) ws.m.material.opacity = o;
  }
  if (mGhost.visible) { mGhost.userData.hT = (mGhost.userData.hT || 0) - dt; const kk = Math.max(0, mGhost.userData.hT / 1.8); mGhost.scale.setScalar(.55 + kk * .45); if (mGhost.userData.hT <= 0) mGhost.visible = false; }
  const shake = S.danger > .5 && look > .6 ? (S.danger - .5) * .02 : 0;
  const sh2 = S.danger * S.danger * .014; camera.rotation.x += (Math.random() - .5) * sh2; camera.rotation.y += (Math.random() - .5) * sh2; camera.rotation.x += (Math.random() - .5) * shake; camera.rotation.y += (Math.random() - .5) * shake;
  $('flash').style.opacity = Math.max(0, S.scare -= dt * 2) * .6;
  if (S.danger > .6 && Math.random() < dt * 2) S.scare = .25;
  if (dist < 1.5 && !S.hidden && S.inv <= 0) { hpHit(34); if (S.over) return; }
  if (S.hidden && S.seenHide && dist < 2.2 && S.inv <= 0) { exitHide(); hpHit(25, true); if (S.over) return; }
  spiritTick(dt); jumperTick(dt); riseTick(dt); doorTick(dt); swayTick(dt); dustTick(dt);
  if (S.nextT > 0) { S.nextT -= dt; if (S.nextT <= 0) { startLevel((S.level || 0) + 1); return; } }
  // whispers
  S.whisperT -= dt; if (S.whisperT <= 0) { S.whisperT = rr(35, 70) * (1 - S.danger * .75); speak(['وراااك', 'ماتمشيش', 'هتفضل معانا', 'شايفاك'][(rnd() * 4) | 0]); }
  // talismans
  let near = null, nd = 1e9;
  S.chantHintT = Math.max(0, (S.chantHintT || 0) - dt);
  for (const [idx, t] of talismans.entries()) { if (t.got || !t.m.visible) continue; t.m.rotation.y += dt * 1.5; t.m.position.y = 1.3 + Math.sin(S.t * 2 + t.m.position.x) * .15; const d = Math.hypot(t.m.position.x - S.pos.x, t.m.position.z - S.pos.z); if (d < nd) { nd = d; near = t; }
    if (d < 2.3 && !S.chant && !(S.chantHintT > 0)) { S.chantHintT = 15; say('اضغط ✋ واقف مكانك عشان تفك الحجاب', 3200); } }
  // --- ritual chant: stay still 2.6s, the noise pulls the monster to you ---
  if (S.chant) { const C = S.chant, tt = talismans[C.idx];
    if (!tt || tt.got || !tt.m.visible) S.chant = null;
    else if (Math.hypot(S.pos.x - C.x, S.pos.z - C.z) > 1.1) { S.chant = null; say('التلاوة اتقطعت! لازم تفضل واقف', 2600); }
    else { C.t += dt; S.ritualNoise = Math.max(S.ritualNoise || 0, .6);
      const cb = $('chantb'); if (cb) cb.style.width = Math.min(100, C.t / C.need * 100).toFixed(1) + '%';
      if (Math.random() < dt * 7) tone(200 + C.t * 170, .13, 'triangle', .09);
      if (C.t >= C.need) { S.chant = null; pickup(C.idx); tone(880, .55, 'sine', .3, 1400); tone(1320, .4, 'sine', .18, 1760); say('الحجاب اتفك!', 3000); } } }
  { const cw = $('chantw'); if (cw) cw.style.display = (S.chant || ((S.level || 0) === 6 && S.tasks && S.tasks.pry > 0 && !S.tasks.barOff && (keys.KeyE || S.actHeld))) ? 'block' : 'none'; }
  const tgt = S.tunOpen ? { x: TUN.end - 1.2, z: TUN.z } : S.gOpen ? { x: GATE.x, z: GATE.z } : near ? { x: near.m.position.x, z: near.m.position.z } : { x: GATE.x, z: GATE.z };
  const d2g = Math.hypot(tgt.x - S.pos.x, tgt.z - S.pos.z);
  const ang = Math.atan2(tgt.x - S.pos.x, tgt.z - S.pos.z) - (S.yaw + Math.PI);
  $('arrow').style.transform = `rotate(${ -((Math.atan2(-(tgt.x - S.pos.x), -(tgt.z - S.pos.z)) - S.yaw)) }rad)`;
  $('hDist').textContent = `${S.tunOpen ? 'الباب' : S.gOpen ? 'البوابة' : 'أقرب حجاب'}: ${Math.round(d2g)}م`;
  if (S.gOpen && S.pos.x > HALF - 1.5 && Math.abs(S.pos.z - GATE.z) < 4) {
    if ((S.level || 0) < LEVELS.length - 1) startLevel((S.level || 0) + 1); else endGame(true);
    return;
  }
  if (S.tunOpen && S.pos.x > TUN.end - 1.6) { if ((S.level || 0) === TUN_LEVEL) { say('النفق خلص... بس الحارة لسه مخلصتش', 5000); startLevel(6); } else endGame(true); return; }
  NET.tick(dt);
  if (((update.n = (update.n || 0) + 1) % 8) === 0) drawMini();
  $('stam').firstElementChild.style.width = (S.stam * 100) + '%'; $('stam').style.display = (S.stam < .995 || sprintBtn) ? 'block' : 'none';
}
function doPause() { if (!S.run || S.over) return; S.run = false; S.hold = true; $('pauseov').style.display = 'flex'; try { document.exitPointerLock(); } catch (e) { } }
function doResume() { $('pauseov').style.display = 'none'; S.hold = false; S.run = true; clock.getDelta(); }
if ($('flashBtn')) $('flashBtn').addEventListener('click', () => { flashOn = !flashOn; if (typeof sfxFlash === 'function') sfxFlash(flashOn); if (flashOn && S.bat <= 0) { flashOn = false; say('مفيش بطارية'); } });
if ($('pauseBtn')) { $('pauseBtn').addEventListener('click', () => { if (S.run && !S.over) doPause(); }); $('pResume').addEventListener('click', doResume); $('pRestart').addEventListener('click', () => location.reload()); }

function nightTick(px, pz) {
  const chase = S.gState === 'chase';
  const bl = (chase && Math.random() < .22) ? .12 : 1;
  for (const L of LANT) { L.g.rotation.z = Math.sin(S.t * .8 + L.ph) * .055; L.g.rotation.x = Math.cos(S.t * .62 + L.ph) * .035; }
  if (LANT.length) {
    const ln = LANT.map(L => ({ L, d: (L.g.position.x - px) ** 2 + (L.g.position.z - pz) ** 2 })).sort((a, b) => a.d - b.d);
    ln.forEach((n, i) => {
      const L = n.L, on = i < (Q.lant || 2);
      const f = on ? ((Math.sin(S.t * 9 + L.ph * 5) > .96) ? .35 : 1) * bl : 0;
      L.l.intensity = 6.4 * f;
      if (L.spr) L.spr.material.opacity = .22 + .66 * f;
      if (L.poolG) L.poolG.material.opacity = .42 * f;
      if (L.body) L.body.material.emissiveIntensity = .3 + .85 * f;
    });
  }
  if (CART.length) {
    const cn = CART.map(C => ({ C, d: (C.g.position.x - px) ** 2 + (C.g.position.z - pz) ** 2 })).sort((a, b) => a.d - b.d);
    cn.forEach((n, i) => {
      const C = n.C, on = i < (Q.cart || 2);
      const f = on ? bl * ((Math.sin(S.t * 11 + C.ph * 4) > .94) ? .5 : 1) : 0;
      C.l.intensity = 7 * f;
      if (C.spr) C.spr.material.opacity = .2 + .62 * f;
      if (C.blob) C.blob.material.opacity = .18 + .4 * f;
    });
  }
}
let farFig = null, farFigT = 20, farFigShow = 0;
function farFigTick(dt) {
  if (!S.run || !ghostModel) return;
  if (!farFig) {
    farFig = new THREE.Group();
    const m = prepGhostModel(ghostModel.clone());
    m.traverse(o => { if (o.isMesh || o.isSkinnedMesh) { o.material = new THREE.MeshStandardMaterial({ color: 0x04050a, roughness: 1, metalness: 0 }); o.castShadow = false; } });
    farFig.add(m); farFig.visible = false; scene.add(farFig);
  }
  if (farFigShow > 0) {
    farFigShow -= dt;
    const d = Math.hypot(farFig.position.x - S.pos.x, farFig.position.z - S.pos.z);
    if (farFigShow <= 0 || d < 15) { farFig.visible = false; farFigShow = 0; farFigT = rr(26, 48); }
  } else {
    farFigT -= dt;
    if (farFigT <= 0) {
      const a = S.yaw + rr(-.45, .45), d = rr(26, 40);
      farFig.position.set(S.pos.x + Math.sin(a) * d, 0, S.pos.z + Math.cos(a) * d);
      farFig.rotation.y = a + Math.PI; farFig.visible = true; farFigShow = rr(4, 7);
      if (AC) { sfxNoise(2.4, .05, 240, 'bandpass', .7); tone(46, 1.8, 'sine', .05); }
    }
  }
}
let folT = 0, folSteps = 0;
function followTick(dt) {
  if (!S.run || !AC) return;
  const mv = Math.min(1, Math.abs(S.fovK || 0) * 3);
  if (mv > .2) { folT -= dt; if (folT <= 0) { folT = rr(.52, .78); burst(.07, .055, 360, 'lowpass'); tone(58, .1, 'sine', .06); folSteps = 2; } }
  else if (folSteps > 0) { folT -= dt; if (folT <= 0) { folT = rr(.6, .9); folSteps--; burst(.07, .045, 320, 'lowpass'); } }
}
function frame() {
  const dt = Math.min(clock.getDelta(), .05);
  if (S.run) { S.fpsT = (S.fpsT || 0) + dt; S.fpsN = (S.fpsN || 0) + 1; if (S.fpsT > 4) { const fps = S.fpsN / S.fpsT; S.fpsT = 0; S.fpsN = 0; const order = ['low', 'medium', 'high', 'ultra']; const ci = order.indexOf(curQual); if (fps < 24 && ci > 0) { applyQuality(order[ci - 1]); say('خفّضنا الجودة تلقائيًا عشان السلاسة'); } } }
  if (S.run && !TUN.waitResume) update(dt);
  if (S.run) cullTick(dt);
  else if (!S.hold) { camera.position.set(START.x, 1.65, START.z); S.t += dt; camera.rotation.set(0, S.t * .05 + 1, 0); }
  if (S.run) { camera.updateMatrixWorld(); if ((frame.n = (frame.n || 0) + 1) % 2 === 0) mirrorTick(dt * 2); }
  // lights
  flash.intensity = (flashOn && S.bat > 0) ? (210 * (S.danger > .45 && Math.random() < S.danger * .25 ? .15 : 1) * (S.bat < 20 && Math.random() < .12 ? .25 : 1) * (S.danger > .7 && Math.random() < .18 ? .2 : 1)) : 0;
  flash.position.x = .38 + Math.sin(S.bob * 2) * .015; flash.position.y = -.28 + Math.abs(Math.cos(S.bob * 2)) * .02;
  const px = camera.position.x, pz = camera.position.z;
  fpsAcc += dt; fpsN++; if (fpsAcc > 2) { window.__fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }
  lampT -= dt; if (lampT <= 0) { lampT = .15; lampNear = lamps.map(l => ({ l, d: (l.x - px) ** 2 + (l.z - pz) ** 2 })).sort((a, b) => a.d - b.d).slice(0, 5); }
  lampNear.forEach((n, i) => { const L = pool[i], l = n.l; if (i >= Q.lamps) { L.intensity = 0; return; } L.position.set(l.x, l.y, l.z); const fl = (Math.sin(S.t * 13 + l.t * 7) > .93 || Math.sin(S.t * 3.1 + l.t) > .985) ? 0 : 1; L.intensity = l.on ? 68 * fl * (S.blackK == null ? 1 : S.blackK) : 0; });
  lamps.forEach(l => setLampBulb(l.i, l.on));
  nightTick(px, pz);
  rocker.rotation.z = Math.sin(S.t * 1.3) * .08;
  gateLight.intensity = 22 + Math.sin(S.t * 5) * 8;
  renderer.render(scene, camera);
  if (armsReady && S.run && !S.over) { armsTick(dt); renderer.autoClear = false; renderer.clearDepth(); renderer.render(vmScene, vmCam); renderer.autoClear = true; }
  if (Q.grain && ((frame.n = (frame.n || 0) + 1) % 3) === 0) grain();
  requestAnimationFrame(frame);
}
resetGame(); frame();
setTimeout(() => { if (!TUN.ready) loadTunnel(); }, 7000);

// ---------- online 2 players (WebRTC via PeerJS free signaling) ----------
const remoteAv = avatar.clone(); remoteAv.visible = false; remoteAv.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.material.emissive = new THREE.Color(0x221100); } }); scene.add(remoteAv);
const remoteLight = new THREE.PointLight(0xffd08a, 0, 7, 2); remoteAv.add(remoteLight); remoteLight.position.set(0, 1.8, .5);
const netStat = $('netStat'); const setStat = t => { netStat.textContent = t; };
function onConn(c) {
  NET.conn = c; NET.on = true;
  c.on('open', () => { setStat(NET.host ? 'صاحبك دخل! دوس ابدأ' : 'اتوصلت بالغرفة. استنى المضيف يبدأ...'); if (NET.host) { $('start').textContent = 'ابدأ اللعب (أونلاين)'; } });
  c.on('data', m => {
    if (m.t === 'p') { NET.rp = { x: m.x, z: m.z, y: m.y }; remoteAv.visible = true; remoteAv.position.set(m.x, 0, m.z); remoteAv.rotation.y = m.y + Math.PI; remoteLight.intensity = 6; }
    else if (m.t === 'g') NET.gp = { x: m.x, z: m.z };
    else if (m.t === 'got') pickup(m.i, true);
    else if (m.t === 'end') { if (S.run) endGame(m.win, true); }
    else if (m.t === 'start') { $('title').style.display = 'flex'; $('start').style.display = 'inline-block'; $('start').textContent = 'صاحبك بدأ، ادخل!'; setStat('جاهز'); }
  });
  c.on('close', () => { setStat('صاحبك فصل'); remoteAv.visible = false; NET.rp = null; NET.on = false; NET.conn = null; });
}
function loadPeer() { return new Promise((res, rej) => { if (window.Peer) return res(); const sc = document.createElement('script'); sc.src = 'peerjs.min.js'; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc); }); }
$('mkRoom').addEventListener('click', async () => {
  try { await loadPeer(); } catch (e) { return setStat('مفيش نت'); }
  const code = String((Math.random() * 9000 + 1000) | 0); const peer = new Peer('hara-' + code); NET.host = true; NET.peer = peer;
  setStat('بعمل الغرفة...'); peer.on('open', () => setStat('كود الغرفة: ' + code + '  (ابعته لصاحبك)')); peer.on('connection', onConn); peer.on('error', e => setStat('خطأ: ' + e.type));
});
$('joRoom').addEventListener('click', async () => {
  const code = $('roomCode').value.trim(); if (!code) return setStat('اكتب الكود');
  try { await loadPeer(); } catch (e) { return setStat('مفيش نت'); }
  const peer = new Peer(); NET.host = false; NET.peer = peer; setStat('بتوصل...');
  peer.on('open', () => onConn(peer.connect('hara-' + code, { reliable: true }))); peer.on('error', e => setStat('خطأ: ' + e.type));
});
{ let svLv = -1; try { svLv = parseInt(localStorage.getItem('hara-lv') || '-1', 10); } catch (e) { }
  if (svLv > 0 && svLv < LEVELS.length) {
    $('resumeLv').textContent = String(svLv + 1);
    $('resumeRow').style.display = 'block';
    $('resumeGo').addEventListener('click', () => { S.retryLevel = svLv; begin(); });
    $('resumeNew').addEventListener('click', () => { S.retryLevel = 0; try { localStorage.removeItem('hara-lv'); } catch (e) { } $('resumeRow').style.display = 'none'; begin(); });
  } }
try {
  const cb = $('creditsBtn'), cs = $('credits');
  const close = () => { cs.style.display = 'none'; };
  if (cb) cb.addEventListener('click', () => { cs.style.display = 'flex'; cs.scrollTop = 0; });
  [$('creditsX'), $('creditsX2')].forEach(x => { if (x) x.addEventListener('click', close); });
} catch (e) { }
const _begin = begin; $('start').replaceWith($('start').cloneNode(true));
$('start').addEventListener('click', () => { if (NET.on && NET.host) NET.send({ t: 'start' }); begin(); });

// ---------- distance culling: only what is in view and near is drawn ----------
const cullList = []; let cullT = 0;
function buildCullList() {
  const keep = new Set();
  const mark = o => { if (o) o.traverse(x => keep.add(x)); };
  [ghost, jumper, avatar, remoteAv, mGhost, crackM, risePts, dust].forEach(mark);
  talismans.forEach(t => mark(t.m)); mirrors.forEach(M => mark(M.mesh));
  if (TUN.group) mark(TUN.group);
  const wp = new THREE.Vector3();
  for (const o of scene.children.slice()) {
    if (keep.has(o)) continue;
    if (!o.isMesh && !o.isSprite) continue;
    const m = o.material;
    if (m && m.fog === false) continue;
    if (o.isMesh && o.geometry) { o.geometry.computeBoundingSphere(); const bs = o.geometry.boundingSphere; if (!bs || bs.radius > 30) continue; }
    o.getWorldPosition(wp); o.userData.cx = wp.x; o.userData.cz = wp.z; cullList.push(o);
  }
}
function cullTick(dt) {
  cullT -= dt; if (cullT > 0) return; cullT = .25;
  const R = Math.min(130, Math.max(42, 2.2 / (scene.fog.density || .04))), R2 = R * R;
  const cx = camera.position.x, cz = camera.position.z;
  for (let i = 0; i < cullList.length; i++) {
    const o = cullList[i], dx = o.userData.cx - cx, dz = o.userData.cz - cz;
    if (dx * dx + dz * dz < R2) { if (o.userData.culled) { o.visible = true; o.userData.culled = 0; } }
    else if (o.visible) { o.visible = false; o.userData.culled = 1; }
  }
}
buildCullList();
// ---------- first-person arms (view model, own camera so it never clips walls) ----------
function loadArms() {
  if (armsReady || loadArms.busy) return; loadArms.busy = true;
  new GLTFLoader().load('arms/arms.gltf', g => {
    const root = g.scene;
    const skinDetail = (mat) => {
      const W = 512, H = 512; const [c, x] = cv(W, H);
      const img = mat.map && mat.map.image;
      if (img) { try { x.drawImage(img, 0, 0, W, H); } catch (e) { x.fillStyle = '#d8a888'; x.fillRect(0, 0, W, H); } }
      else { x.fillStyle = '#d8a888'; x.fillRect(0, 0, W, H); }
      const d = x.getImageData(0, 0, W, H), a = d.data;
      for (let i = 0; i < a.length; i += 4) {
        const r = a[i], gg = a[i + 1], bb = a[i + 2];
        const skin = r > gg && gg >= bb && r > 70;
        if (skin) {
          const m = (Math.random() - .5) * 26;
          a[i] = Math.max(0, Math.min(255, r + m)); a[i + 1] = Math.max(0, Math.min(255, gg + m * .82)); a[i + 2] = Math.max(0, Math.min(255, bb + m * .62));
          if (Math.random() < .05) { a[i] -= 12; a[i + 1] -= 16; a[i + 2] -= 12; }
        } else {
          const idx = i >> 2, px = idx % W, py = (idx / W) | 0;
          const w = ((px & 3) < 2 ? 7 : -7) + ((py & 3) < 2 ? 4 : -4);
          a[i] = Math.max(0, Math.min(255, r + w)); a[i + 1] = Math.max(0, Math.min(255, gg + w)); a[i + 2] = Math.max(0, Math.min(255, bb + w));
        }
      }
      x.putImageData(d, 0, 0);
      x.strokeStyle = 'rgba(88,38,26,.17)';
      for (let i = 0; i < 30; i++) { x.lineWidth = .5 + Math.random() * 1.3; x.beginPath(); let px = Math.random() * W, py = Math.random() * H; x.moveTo(px, py); for (let k = 0; k < 3; k++) { px += (Math.random() - .5) * 52; py += (Math.random() - .5) * 40; x.lineTo(px, py); } x.stroke(); }
      const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
      const m2 = mat.clone(); m2.map = t; m2.color = new THREE.Color(0xffffff); m2.metalness = 0; m2.roughness = .56;
      m2.emissive = new THREE.Color(0x241009); m2.emissiveIntensity = .62; m2.needsUpdate = true;
      return m2;
    };
    root.traverse(o => { if (o.isMesh || o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; if (o.material) { o.material = skinDetail(o.material); } } });
    const nailMat = new THREE.MeshStandardMaterial({ color: 0xf2d6c0, roughness: .28, metalness: 0 });
    const knuckleMat = new THREE.MeshStandardMaterial({ color: 0xd2a184, roughness: .6, metalness: 0 });
    const tipBones = [], baseBones = [];
    root.traverse(o => { if (!o.isBone) return; if (/Finger_\dR_end/i.test(o.name)) tipBones.push(o); else if (/Finger_\d2R_/i.test(o.name)) baseBones.push(o); });
    for (const bn of tipBones) { const n = new THREE.Mesh(new THREE.BoxGeometry(.0115, .0035, .015), nailMat); bn.add(n); }
    for (const bn of baseBones) { const k = new THREE.Mesh(new THREE.SphereGeometry(.0072, 8, 6), knuckleMat); k.position.y = .004; bn.add(k); }
    // one static pose from the model's own clips, then hand animation on top
    if (g.animations && g.animations.length) {
      const clip = g.animations.find(a => new RegExp(params.get('pose') || 'fist', 'i').test(a.name)) || g.animations[0];
      const mx = new THREE.AnimationMixer(root); mx.clipAction(clip).play(); mx.update(0.5);
    }
    root.rotation.y = Math.PI; root.updateMatrixWorld(true);   // the export faces +Z; turn it to face the camera
    // the rig's origin sits at the character's feet, so place it by the hands, not by a bounding box
    const handOf = re => { let b = null; root.traverse(o => { if (!b && re.test(o.name)) b = o; }); return b; };
    const bL = handOf(/Hand[._]?L/i), bR = handOf(/Hand[._]?R/i);
    const pL = new THREE.Vector3(), pR = new THREE.Vector3();
    root.scale.setScalar(1); root.updateMatrixWorld(true);
    if (bL) bL.getWorldPosition(pL); if (bR) bR.getWorldPosition(pR);
    const span0 = (bL && bR) ? pL.distanceTo(pR) : 1;
    const sc = ARM.span / Math.max(span0, .0001);
    root.scale.setScalar(sc); root.updateMatrixWorld(true);
    if (bL) bL.getWorldPosition(pL); if (bR) bR.getWorldPosition(pR);
    const mid = (bL && bR) ? pL.clone().add(pR).multiplyScalar(.5) : new THREE.Vector3();
    const skinned = []; root.traverse(o => { if (o.isSkinnedMesh) skinned.push(o); });
    const hideIdx = params.has('hide') ? +params.get('hide') : 0;   // the pair is modelled as two arm meshes; keep the right arm
    { const h = skinned[hideIdx]; if (h) h.visible = false; }
    // flashlight in the hand that reads as the player's right (the model is turned 180 degrees)
    const torch = new THREE.Group();
    const steelTex = (() => { const [c, x] = cv(128, 128); x.fillStyle = '#8e949a'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 190; i++) { const v = 120 + ((Math.random() * 80) | 0); x.strokeStyle = `rgba(${v},${v + 4},${v + 8},${(.18 + Math.random() * .5).toFixed(2)})`; x.lineWidth = .3 + Math.random() * 1.1; x.beginPath(); const y = Math.random() * 128; x.moveTo(0, y); x.lineTo(128, y + (Math.random() - .5) * 4); x.stroke(); } return tex(c, 2, 1); })();
    const knurlTex = (() => { const [c, x] = cv(64, 64); x.fillStyle = '#232529'; x.fillRect(0, 0, 64, 64); for (let i = 0; i < 64; i += 3) { x.fillStyle = i % 6 ? 'rgba(190,200,210,.20)' : 'rgba(0,0,0,.55)'; x.fillRect(i, 0, 1.4, 64); } for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(0,0,0,${(.1 + Math.random() * .3).toFixed(2)})`; x.fillRect(Math.random() * 64, Math.random() * 64, 1 + Math.random() * 3, 1 + Math.random() * 2); } return tex(c, 3, 1); })();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(.020, .024, .15, 16), new THREE.MeshStandardMaterial({ map: knurlTex, color: 0x2b2e33, roughness: .46, metalness: .8 }));
    body.rotation.x = Math.PI / 2; torch.add(body);
    const head = new THREE.Mesh(new THREE.CylinderGeometry(.030, .024, .032, 18), new THREE.MeshStandardMaterial({ map: steelTex, color: 0xc2cad2, roughness: .28, metalness: .55 }));
    head.rotation.x = Math.PI / 2; head.position.z = -.088; torch.add(head);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(.0285, .0038, 8, 22), new THREE.MeshStandardMaterial({ color: 0xdfe7ee, roughness: .12, metalness: .7 }));
    bezel.position.z = -.103; torch.add(bezel);
    const spine = new THREE.Mesh(new THREE.BoxGeometry(.009, .005, .13), new THREE.MeshStandardMaterial({ color: 0x0a0b0d, roughness: .55, metalness: .35 }));
    spine.position.set(0, .021, -.01); torch.add(spine);
    const grip = new THREE.Mesh(new THREE.TorusGeometry(.021, .0035, 6, 16), new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: .8, metalness: .2 }));
    grip.position.z = .05; grip.rotation.x = Math.PI / 2; torch.add(grip);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(.026, .026, .008, 16), new THREE.MeshStandardMaterial({ color: 0xfff6e2, emissive: 0xffeec2, emissiveIntensity: 2.6, roughness: .25 }));
    lens.rotation.x = Math.PI / 2; lens.position.z = -.106; torch.add(lens);
    torch.position.set(0, ARM.ty, ARM.tz); torch.rotation.y = ARM.rot; torch.scale.set(ARM.torch, ARM.torch, ARM.torch * ARM.len);
    armsHolder = new THREE.Group();
    // pivot at the visible hand so the sway and the aim tilt rotate the arm the way a view model should
    const visMesh = skinned.find(m => m.visible) || skinned[0];
    const handPos = (params.get('hand') || 'R') === 'L' ? pL : pR;
    root.position.set(-handPos.x, -handPos.y, -handPos.z);
    const pivot = new THREE.Group(); pivot.add(root); pivot.add(torch);
    armsHolder.add(pivot);
    armsBaseY = ARM.y; armsHolder.position.set(ARM.x, ARM.y, ARM.z);
    armsHolder.rotation.set(ARM.rx, ARM.ry, 0);
    vmRoot.add(armsHolder);
    armsReady = true; loadArms.busy = false;
  }, undefined, e => { loadArms.busy = false; console.warn('arms load failed', e); });
}
function armsTick(dt) {
  if (!armsReady || !armsHolder) return;
  armsT += dt;
  const mv = Math.min(1, Math.abs(S.fovK) * 2.2);
  armsHolder.position.y = armsBaseY + Math.sin(S.bob * 2) * (.004 + mv * .012);
  armsHolder.position.x = .02 + Math.sin(S.bob) * (.002 + mv * .006);
  armsHolder.rotation.z = Math.sin(S.bob) * (.004 + mv * .01);
  armsHolder.rotation.x = .06 + Math.sin(S.bob * 2 + 1) * (.002 + mv * .006) - S.pitch * .06;
}
window.__game = { DIFFS, SET, DIFF, throwCan, hintObj, get tasks() { return S.tasks; }, tasksDone, tasksMissing, taskInteract, taskTick, atmoTick, fmtTime, bestTime, renderer, get SAFE() { return SAFE; }, inSafe, get J() { return J; }, get spirits() { return spirits; }, get KEYS() { return KEYS; }, keysGot, tryGate, get tvSt() { return tvSt; }, get TVS() { return TVS; }, get audio() { return { droneG, windG, breathG, get scene() { return curScene; }, musicScene, AC }; }, get jumper() { return jumper; }, cullList, vmScene, vmCam, loadArms, get armsReady() { return armsReady; }, get armsHolder() { return armsHolder; }, get armsRoot() { return armsHolder && armsHolder.children[0]; }, S, camera, ghost, talismans, begin, tPositions, TUN, loadTunnel, LEVELS_END: 1, RISE, riseStart, carSpots, hideSpots, bedSpots, actTrigger, lotSpots, showLevelCard, startLevel, LEVELS, scene, get FIGURES() { return FIGURES; }, get wallSigns() { return wallSigns; }, get vanishFigs() { return vanishFigs; }, get hideSpots() { return hideSpots; }, colliders, zoneProps, ZONES, MASKED, get lampList() { return lamps; }, get crates() { return CRATES; }, get LANT() { return LANT; }, farFigTest: () => { farFigT = 0; }, get farFig() { return farFig; }, get CART() { return CART; }, get SCARE() { return { shadow: scareShadowPass, creak: scareDoorCreak, steps: scareSteps, face: scareFaceFlash, sp: () => SCARESP ? { x: +SCARESP.position.x.toFixed(1), z: +SCARESP.position.z.toFixed(1), v: SCARESP.visible, kids: SCARESP.children.length, sc: SCARESP.scale.x } : null, apparition: scareApparition, slam: scareSlam, slide: scareSlide, flicker: scareFlicker, props: PROPS }; } };
if (params.has('auto')) { begin(); }
setTimeout(() => { if (S.run) loadArms(); }, 2500);
if (params.has('jump')) J.next = .2;
if (params.has('rise')) setTimeout(() => riseStart(), 600);
if (params.has('clearfog')) mirrors.forEach(M => { M.fx.clearRect(0, 0, 128, 192); M.fogT.needsUpdate = true; });
if (params.has('at')) { const [x, z, y] = params.get('at').split(',').map(Number); S.pos.set(x, 1.65, z); S.yaw = y || 0; ghost.position.set(x + 60, 0, z + 60); }
if (params.has('showghost')) { J.st = 9; const a = S.yaw; jumper.position.set(S.pos.x - Math.sin(a) * 3.2, 0, S.pos.z - Math.cos(a) * 3.2); jumper.rotation.y = a + Math.PI; jumper.visible = true; ghost.position.set(S.pos.x - Math.sin(a + .5) * 6.5, 0, S.pos.z - Math.cos(a + .5) * 6.5); ghost.rotation.y = a + Math.PI; }


// ---------- in-app update check ----------
const GAME_VERSION = 30;
if ($('verLbl')) $('verLbl').textContent = '\u0625\u0635\u062f\u0627\u0631 ' + GAME_VERSION;
fetch('https://layla-elhara-ellool.vercel.app/version.json?ts=' + Date.now()).then(r => r.json()).then(v => {
  if (v && v.v > GAME_VERSION && v.apk) {
    const b = $('updBtn'); if (!b) return; b.style.display = 'inline-block';
    b.onclick = () => { const P = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Browser; if (P && P.open) P.open({ url: v.apk }); else window.open(v.apk, '_blank'); };
  }
}).catch(() => { });
