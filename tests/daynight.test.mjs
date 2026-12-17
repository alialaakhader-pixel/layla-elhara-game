import assert from 'node:assert';
import { freshDayNight, dayFactor, isNight, phaseName, fmtClock, ghostScale, tickDayNight, sleepAdvance, serializeDN, restoreDN, DAY_LEN } from '../www/js/daynight.js';

assert.equal(dayFactor(12), 1, 'noon full day');
assert.equal(dayFactor(0), 0, 'midnight night');
assert.ok(isNight(23) && !isNight(10));
assert.equal(phaseName(8), 'الصبح'); assert.equal(phaseName(23), 'الليل');
assert.equal(fmtClock(7.5), '07:30'); assert.equal(fmtClock(23.99), '23:59');
assert.ok(ghostScale(1, 12) < ghostScale(1, 0), 'ghost weaker by day');
assert.ok(ghostScale(7, 0) > ghostScale(1, 0), 'day7 scarier');

const dn = freshDayNight();
assert.equal(dn.day, 1);
let ev = tickDayNight(dn, DAY_LEN / 24 * 8); // +8h -> 01:00 next day
assert.equal(dn.day, 2); assert.ok(ev.includes('newday'));
assert.ok(dn.fatigue > 18, 'fatigue grows awake');

const dn2 = freshDayNight(); dn2.hour = 22;
const r = sleepAdvance(dn2);
assert.equal(dn2.hour, 7); assert.equal(dn2.day, 2); assert.equal(dn2.fatigue, 0);
assert.ok(r.nightmareChance > 0.3 && r.nightmareChance <= 0.85);

const dn3 = freshDayNight(); dn3.day = 7; dn3.hour = 23;
tickDayNight(dn3, DAY_LEN / 24 * 3);
assert.equal(dn3.day, 7, 'caps at day 7');

const dn4 = freshDayNight(); dn4.fatigue = 99.9;
ev = tickDayNight(dn4, 5);
assert.ok(ev.includes('collapse'), 'exhaustion collapse');

const dn5 = restoreDN(freshDayNight(), serializeDN(dn2));
assert.equal(dn5.day, 2); assert.equal(dn5.hour, 7);
console.log('daynight.test OK');
