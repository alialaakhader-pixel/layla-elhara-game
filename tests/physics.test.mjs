import assert from 'node:assert';
import { makeBody, stepBody, collidePair, pushBy, makeWind, stepWind, windGust, makeDoor, stepDoor, makePendulum, stepPendulum } from '../www/js/physics.js';

// جاذبية + ارتداد + سكون
let b = makeBody({ x: 0, y: 3, z: 0, h: 1, rest: .4 });
let maxImpact = 0;
for (let i = 0; i < 600; i++) maxImpact = Math.max(maxImpact, stepBody(b, 1 / 60, []));
assert.ok(maxImpact > 3, 'impact on landing');
assert.ok(Math.abs(b.y - .5) < .01, 'rests on floor');
assert.ok(b.asleep, 'sleeps when still');

// احتكاك يوقف الانزلاق
b = makeBody({ x: 0, z: 0, h: .8, vx: 4 });
for (let i = 0; i < 600; i++) stepBody(b, 1 / 60, []);
assert.ok(b.x > 1 && b.x < 8, 'slides then friction stops: ' + b.x);
assert.ok(b.asleep);

// تصادم حائط AABB وارتداد
b = makeBody({ x: 0, z: 0, h: .8, r: .4, vx: 6, rest: .5, fric: .1 });
const wall = [{ x0: 2, x1: 3, z0: -5, z1: 5 }];
let hit = 0;
for (let i = 0; i < 300; i++) hit = Math.max(hit, stepBody(b, 1 / 60, wall));
assert.ok(hit > 3, 'wall impact reported');
assert.ok(b.x < 2, 'does not pass wall: ' + b.x);

// دفع اللاعب: الخفيف يتحرك أكتر من التقيل
const light = makeBody({ x: .6, z: 0, mass: .6 }), heavy = makeBody({ x: .6, z: 0, mass: 8 });
pushBy(light, 0, 0, 5, 0); pushBy(heavy, 0, 0, 5, 0);
assert.ok(Math.hypot(light.vx, light.vz) > Math.hypot(heavy.vx, heavy.vz) * 1.8, 'mass matters');
assert.ok(!light.asleep);

// تصادم جسمين: زخم ينتقل
const a1 = makeBody({ x: 0, z: 0, vx: 4, mass: 1 }), a2 = makeBody({ x: .7, z: 0, mass: 1 });
const imp = collidePair(a1, a2);
assert.ok(imp > 2 && a2.vx > 1 && a1.vx < a2.vx, 'pair collision transfers momentum');

// رياح: شدة موجبة، هبّة ترفعها، اتجاه يتغير مع الوقت
const w = makeWind(42);
for (let i = 0; i < 600; i++) stepWind(w, 1 / 60, 0);
assert.ok(w.strength > 0 && Number.isFinite(w.x) && Number.isFinite(w.z));
const before = w.strength; windGust(w, 5); stepWind(w, 1 / 60, 0);
assert.ok(w.strength > before + 2 && w.gusting, 'gust raises strength');
const dir0 = w.dir;
for (let i = 0; i < 3600; i++) stepWind(w, 1 / 60, .5);
assert.ok(Math.abs(w.dir - dir0) > .01, 'direction drifts');

// رياح تحرك جسم خفيف على الأرض
b = makeBody({ x: 0, z: 0, h: .3, mass: .3, fric: .4, kind: 'can' });
for (let i = 0; i < 300; i++) { b.asleep = false; stepBody(b, 1 / 60, [], { x: 3, z: 0 }); }
assert.ok(b.x > .3, 'wind pushes light body: ' + b.x);

// باب: نابض يوصل للهدف، وحدود وخبط
const d = makeDoor({ a: 0, target: 1.2 });
for (let i = 0; i < 600; i++) stepDoor(d, 1 / 60, 0);
assert.ok(Math.abs(d.a - 1.2) < .05, 'door settles at target');
const d2 = makeDoor({ a: .2, target: 0 }); d2.va = -4;
let slam = 0;
for (let i = 0; i < 120; i++) { stepDoor(d2, 1 / 60, 0); slam = Math.max(slam, d2.slam); }
assert.ok(slam > .7 && d2.a >= d2.min - .001, 'door slams at limit');

// بندول لمبة يتأرجح مع الرياح ويرجع
const p = makePendulum({ len: 1 });
for (let i = 0; i < 300; i++) stepPendulum(p, 1 / 60, { x: 4, z: 0 });
assert.ok(Math.abs(p.az) > .03, 'pendulum swings in wind');

console.log('physics tests OK');
