// v73: محرك فيزياء إجرائي خفيف مكتوب للعبة (بدون مكتبة خارجية — حجم صفر تقريبًا
// ومناسب للموبايل). أجسام دائرية في المستوى الأفقي + ارتفاع: جاذبية، ارتداد،
// احتكاك أرضي، دوران/انقلاب، تصادم مع صناديق AABB الثابتة ومع بعضها.
// المنطق نقي وقابل للاختبار في Node (tests/physics.test.mjs).

export const GRAV = 9.8;

// جسم ديناميكي: pos/vel ثلاثي، r نصف قطر أفقي، h ارتفاع، mass، rest ارتداد، fric احتكاك
export function makeBody(o = {}) {
  return {
    x: o.x || 0, y: o.y == null ? (o.h || 1) / 2 : o.y, z: o.z || 0,
    vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0,
    r: o.r || .4, h: o.h || 1, mass: o.mass || 1,
    rest: o.rest == null ? .25 : o.rest, fric: o.fric == null ? 2.2 : o.fric,
    yaw: o.yaw || 0, vyaw: 0, tipX: 0, tipZ: 0, vTipX: 0, vTipZ: 0,
    kind: o.kind || 'crate', asleep: false, impact: 0, home: { x: o.x || 0, z: o.z || 0 },
  };
}

// خطوة واحدة. colliders: [{x0,x1,z0,z1}] صناديق ثابتة. wind: {x,z} تسارع هواء.
// ترجع أكبر قوة اصطدام حصلت في الخطوة (لأصوات الاصطدام والضوضاء).
export function stepBody(b, dt, colliders = [], wind = null) {
  if (b.asleep) return 0;
  dt = Math.min(dt, 1 / 30);
  let impact = 0;
  if (wind) { const k = dt / Math.max(.4, b.mass); b.vx += wind.x * k; b.vz += wind.z * k; }
  b.vy -= GRAV * dt;
  b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
  const floorY = b.h / 2;
  if (b.y <= floorY) {
    b.y = floorY;
    if (b.vy < -1.2) { impact = Math.max(impact, -b.vy); b.vy = -b.vy * b.rest; b.vTipX += (Math.random() - .5) * impact * .35; b.vTipZ += (Math.random() - .5) * impact * .35; }
    else b.vy = 0;
    // احتكاك أرضي + دوران تدريجي مع الحركة
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 0) {
      const dec = Math.min(sp, b.fric * dt * (b.kind === 'barrel' || b.kind === 'can' ? .45 : 1));
      b.vx -= b.vx / sp * dec; b.vz -= b.vz / sp * dec;
      b.vyaw += ((b.vx * Math.cos(b.yaw) - b.vz * Math.sin(b.yaw)) * .12 - b.vyaw) * Math.min(1, dt * 3);
      if (b.kind === 'barrel' || b.kind === 'can') { b.vTipZ += (sp * .55 - Math.abs(b.vTipZ)) * dt * 2 * Math.sign(b.vx || 1); }
    }
  }
  // تصادم دائرة × AABB ثابت
  for (const c of colliders) {
    if (c.x1 > 1e8) continue;
    const nx = Math.max(c.x0, Math.min(c.x1, b.x)), nz = Math.max(c.z0, Math.min(c.z1, b.z));
    let dx = b.x - nx, dz = b.z - nz; const d2 = dx * dx + dz * dz;
    if (d2 >= b.r * b.r) continue;
    let d = Math.sqrt(d2);
    if (d < 1e-4) { // المركز جوه الصندوق: ادفع لأقرب ضلع
      const opts = [[b.x - c.x0, -1, 0], [c.x1 - b.x, 1, 0], [b.z - c.z0, 0, -1], [c.z1 - b.z, 0, 1]].sort((a, q) => a[0] - q[0]);
      dx = opts[0][1]; dz = opts[0][2]; d = 1;
      b.x += dx * (opts[0][0] + b.r); b.z += dz * (opts[0][0] + b.r);
    } else { b.x = nx + dx / d * b.r; b.z = nz + dz / d * b.r; dx /= d; dz /= d; }
    const vn = b.vx * dx + b.vz * dz;
    if (vn < 0) {
      impact = Math.max(impact, -vn);
      b.vx -= (1 + b.rest) * vn * dx; b.vz -= (1 + b.rest) * vn * dz;
      b.vyaw += (Math.random() - .5) * -vn * .8;
    }
  }
  b.yaw += b.vyaw * dt; b.vyaw *= Math.max(0, 1 - dt * 1.6);
  // انقلاب مرن يرجع لوضعه (كرسي/صندوق يميل ويرجع، برميل يتدحرج)
  const stiff = b.kind === 'barrel' ? 2.2 : 14;
  b.vTipX += (-b.tipX * stiff - b.vTipX * 3.2) * dt;
  b.vTipZ += (-b.tipZ * stiff - b.vTipZ * 3.2) * dt;
  b.tipX = Math.max(-1.2, Math.min(1.2, b.tipX + b.vTipX * dt));
  b.tipZ = Math.max(-1.2, Math.min(1.2, b.tipZ + b.vTipZ * dt));
  const speed = Math.hypot(b.vx, b.vz) + Math.abs(b.vy);
  if (speed < .06 && b.y <= floorY + .01) { b.vx = b.vz = 0; b.asleep = true; }
  b.impact = impact;
  return impact;
}

// تصادم جسمين ديناميكيين (دفع متبادل حسب الكتلة)
export function collidePair(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, rr2 = a.r + b.r;
  const d2 = dx * dx + dz * dz;
  if (d2 >= rr2 * rr2 || d2 < 1e-6) return 0;
  const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, pen = rr2 - d;
  const total = a.mass + b.mass;
  a.x -= nx * pen * (b.mass / total); a.z -= nz * pen * (b.mass / total);
  b.x += nx * pen * (a.mass / total); b.z += nz * pen * (a.mass / total);
  const rvx = b.vx - a.vx, rvz = b.vz - a.vz, vn = rvx * nx + rvz * nz;
  if (vn >= 0) return 0;
  const rest = Math.min(a.rest, b.rest) + .1;
  const j = -(1 + rest) * vn / (1 / a.mass + 1 / b.mass);
  a.vx -= j / a.mass * nx; a.vz -= j / a.mass * nz;
  b.vx += j / b.mass * nx; b.vz += j / b.mass * nz;
  a.asleep = b.asleep = false;
  a.vyaw += (Math.random() - .5) * Math.abs(vn); b.vyaw += (Math.random() - .5) * Math.abs(vn);
  return Math.abs(vn);
}

// دفع من كيان متحرك (اللاعب/الوحش): سرعة الكيان تنتقل للجسم حسب كتلته
export function pushBy(b, ex, ez, evx, evz, er = .45) {
  const dx = b.x - ex, dz = b.z - ez, rr2 = b.r + er;
  const d2 = dx * dx + dz * dz;
  if (d2 >= rr2 * rr2 || d2 < 1e-6) return 0;
  const d = Math.sqrt(d2), nx = dx / d, nz = dz / d;
  b.x = ex + nx * rr2; b.z = ez + nz * rr2;
  const push = Math.max(0, evx * nx + evz * nz);
  const k = 2.2 / (1 + b.mass * .55);
  b.vx += (nx * push * k + evx * .25 / b.mass);
  b.vz += (nz * push * k + evz * .25 / b.mass);
  if (push > 2.4 && b.mass < 3) { b.vy = Math.max(b.vy, push * .28); b.vTipX += (Math.random() - .5) * push * .5; }
  b.vyaw += (Math.random() - .5) * push * .7;
  b.asleep = false;
  return push;
}

// ---------- رياح: اتجاه بيلف ببطء، شدة أساسية + هبّات ----------
export function makeWind(seed = 1) {
  let s = seed >>> 0 || 1;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  return { t: 0, dir: rnd() * 6.283, base: 1.1, gust: 0, gustT: 6 + rnd() * 10, strength: 1.1, x: 0, z: 0, gusting: false, rnd };
}
export function stepWind(w, dt, danger = 0) {
  w.t += dt;
  w.dir += Math.sin(w.t * .05) * .12 * dt + Math.sin(w.t * .013 + 2) * .05 * dt;
  w.gustT -= dt;
  if (w.gustT <= 0) { w.gust = 2.2 + w.rnd() * 3.4 + danger * 2; w.gustT = 9 + w.rnd() * 16 - danger * 4; }
  w.gust = Math.max(0, w.gust - dt * 1.15);
  const wave = Math.sin(w.t * .7) * .35 + Math.sin(w.t * 1.9 + 1.3) * .18;
  w.strength = Math.max(.15, w.base + wave + w.gust + danger * .8);
  w.gusting = w.gust > 1.4;
  w.x = Math.sin(w.dir) * w.strength;
  w.z = Math.cos(w.dir) * w.strength;
  return w;
}
// هبّة مرعبة فورية (لأحداث الخوف/قطع الكهربا)
export function windGust(w, amount = 4) { w.gust = Math.max(w.gust, amount); return w; }

// باب بمفصلة: زاوية + سرعة زاوية، نابض للوضع المستهدف، عزم رياح، حدود واصطدام
export function makeDoor(o = {}) { return { a: o.a || 0, va: 0, target: o.target || 0, min: o.min == null ? -.12 : o.min, max: o.max == null ? 1.65 : o.max, slam: 0 }; }
export function stepDoor(d, dt, windTorque = 0) {
  d.va += ((d.target - d.a) * 5.2 - d.va * 2.6 + windTorque) * dt;
  d.a += d.va * dt;
  d.slam = 0;
  if (d.a < d.min) { if (d.va < -.7) d.slam = -d.va; d.a = d.min; d.va = -d.va * .22; }
  if (d.a > d.max) { if (d.va > .7) d.slam = d.va; d.a = d.max; d.va = -d.va * .22; }
  return d;
}

// بندول لمبة معلقة تحت الرياح
export function makePendulum(o = {}) { return { ax: 0, az: 0, vx: 0, vz: 0, len: o.len || 1 }; }
export function stepPendulum(p, dt, wind) {
  const g = GRAV / p.len;
  p.vx += (-g * p.ax - p.vx * .55 + (wind ? wind.z * .16 : 0)) * dt;
  p.vz += (-g * p.az - p.vz * .55 + (wind ? wind.x * .16 : 0)) * dt;
  p.ax += p.vx * dt; p.az += p.vz * dt;
  return p;
}
