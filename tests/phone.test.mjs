// Node tests for v72 phone logic: node tests/phone.test.mjs
import assert from 'node:assert';
import { freshPhone, computeSignal, canCallPolice, phoneBatteryTick, deliverMsgs, serializePhone, restorePhone, CALL_SCRIPT } from '../www/js/phone.js';

// Signal: tunnel dead, east better, level 7 needs fuse, gate strongest
assert.equal(computeSignal({ level: 5, x: 100, z: 13 }), 0);
assert.equal(computeSignal({ level: 0, x: -65, z: -65 }), 0);
assert.ok(computeSignal({ level: 0, x: 65, z: 13 }) >= 2);
assert.equal(computeSignal({ level: 6, x: 0, z: 0, fuseIn: false }), 0);
assert.ok(computeSignal({ level: 6, x: 65, z: 13, fuseIn: true }) >= 3);
assert.equal(computeSignal({ level: 6, x: 70, z: 13, fuseIn: true, tasksDone: true }), 4);

// Call gating
const ph = freshPhone();
assert.equal(canCallPolice(ph, { level: 6, x: 65, z: 13, fuseIn: true }).ok, false); // no phone
ph.has = true;
assert.equal(canCallPolice(ph, { level: 3, x: 65, z: 13, fuseIn: false }).ok, false); // too early
assert.equal(canCallPolice(ph, { level: 6, x: 65, z: 13, fuseIn: false }).ok, false); // no power
assert.equal(canCallPolice(ph, { level: 6, x: -60, z: -60, fuseIn: true }).ok, false); // weak signal
assert.equal(canCallPolice(ph, { level: 6, x: 65, z: 13, fuseIn: true }).ok, true);  // unlocked
ph.battery = 1;
assert.equal(canCallPolice(ph, { level: 6, x: 65, z: 13, fuseIn: true }).ok, false); // dead battery
ph.battery = 64; ph.called = true;
assert.equal(canCallPolice(ph, { level: 6, x: 65, z: 13, fuseIn: true }).ok, false); // already called

// Battery drain/charge
const b = freshPhone(); b.has = true; b.open = true; b.battery = 50;
phoneBatteryTick(b, 10, {}); assert.ok(b.battery < 50 && b.battery > 47);
phoneBatteryTick(b, 10, { charging: true }); assert.ok(b.battery > 90);
b.battery = 99; phoneBatteryTick(b, 10, { charging: true }); assert.equal(b.battery, 100);

// Story messages delivered once, in progress order
const m = freshPhone(); m.has = true;
assert.equal(deliverMsgs(m, { hasPhone: true, level: 0 }).length, 1);
assert.equal(deliverMsgs(m, { hasPhone: true, level: 0 }).length, 0);
assert.ok(deliverMsgs(m, { hasPhone: true, level: 6, fuseIn: true }).length >= 3);

// Save/restore round-trip + corrupt save safety
m.called = true; m.battery = 33; m.log.push({ who: 'النجدة 122', at: '00:12', what: 'x' });
const r = restorePhone(serializePhone(m));
assert.equal(r.has, true); assert.equal(r.called, true); assert.equal(r.battery, 33);
assert.equal(r.log.length, 1); assert.ok(r.msgs.length >= 1);
assert.equal(restorePhone('not json').has, false);
assert.equal(restorePhone(null).battery, 64);

// Dialogue script shape
assert.equal(CALL_SCRIPT.length, 3);
for (const step of CALL_SCRIPT) { assert.ok(step.line.length > 5); assert.equal(step.choices.length, 2); }

console.log('phone tests: all passed');
