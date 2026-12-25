// v75: دورة صبح/ليل داخل عالم اللعبة — ٧ أيام لعب، مش وقت حقيقي.
// يوم اللعبة الكامل = DAY_LEN ثانية لعب فعلية.
export const DAY_LEN = 480;          // ٨ دقايق لعب = يوم كامل جوه اللعبة
export const MAX_DAY = 7;
export const START_HOUR = 17;        // تبدأ قبل المغرب، أول ليلة قريبة

export function freshDayNight() {
  return { day: 1, hour: START_HOUR, fatigue: 18, slept: 0, nightmares: 0 };
}
export function clampDay(d) { return Math.max(1, Math.min(MAX_DAY, d | 0 || 1)); }

// 0 = ليل كامل، 1 = نهار كامل (شروق ٦، غروب ١٨، انتقال ناعم)
export function dayFactor(hour) {
  const h = ((hour % 24) + 24) % 24;
  const s = Math.sin((h - 6) / 12 * Math.PI);       // ذروة الضهر
  return Math.max(0, Math.min(1, s * 1.6));
}
export function isNight(hour) { return dayFactor(hour) < 0.25; }
export function phaseName(hour) {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 5 && h < 7) return 'الفجر';
  if (h >= 7 && h < 12) return 'الصبح';
  if (h >= 12 && h < 16) return 'الضهر';
  if (h >= 16 && h < 18.5) return 'العصر';
  if (h >= 18.5 && h < 20) return 'المغرب';
  if (h >= 20 || h < 2) return 'الليل';
  return 'آخر الليل';
}
export function fmtClock(hour) {
  const h = Math.floor(((hour % 24) + 24) % 24);
  const m = Math.floor((((hour % 1) + 1) % 1) * 60);
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}
// قوة الوحش: أضعف بالنهار، وكل يوم من السبعة أخطر من اللي قبله
export function ghostScale(day, hour) {
  const df = dayFactor(hour);
  return (0.62 + 0.38 * (1 - df)) * (1 + (clampDay(day) - 1) * 0.07);
}
export function sightScale(day, hour) {
  return (0.55 + 0.45 * (1 - dayFactor(hour))) * (1 + (clampDay(day) - 1) * 0.04);
}
// تقدم الوقت والتعب. يرجع أحداث: 'dawn' | 'dusk' | 'newday' | 'collapse'
export function tickDayNight(dn, dt, opts = {}) {
  const ev = [];
  const prevH = dn.hour, prevNight = isNight(prevH);
  // v142: الغروب بيتمطّل — آخر ٤٠ دقيقة قبل المغرب بتعدّي أبطأ ١١ مرة، فالضلمة بتقع في أول دقيقة ونص
  // بدل ما اللاعب يدخل على نهار ميت ثانية واحدة وخلاص.
  const duskSlow = (dn.hour >= 16.9 && dn.hour < 17.62) ? 0.09 : 1;
  dn.hour += dt * 24 / DAY_LEN * duskSlow;
  if (dn.hour >= 24) {
    dn.hour -= 24;
    if (dn.day < MAX_DAY) { dn.day++; ev.push('newday'); }
  }
  const nowNight = isNight(dn.hour);
  if (prevNight && !nowNight) ev.push('dawn');
  if (!prevNight && nowNight) ev.push('dusk');
  if (opts.sleeping) dn.fatigue = Math.max(0, dn.fatigue - dt * 9);
  else {
    const rate = (100 / (DAY_LEN * 0.8)) * (nowNight ? 1.35 : 0.8) * (opts.sprinting ? 1.5 : 1);
    dn.fatigue = Math.min(100, dn.fatigue + dt * rate);
    if (dn.fatigue >= 100 && !dn._collapsed) { dn._collapsed = 1; ev.push('collapse'); }
    if (dn.fatigue < 70) dn._collapsed = 0;
  }
  return ev;
}
// النوم: يقدّم الوقت لصبح اليوم اللي بعده (٧ الصبح) ويصفّر التعب.
// يرجع احتمال كابوس (بيزيد مع الأيام).
export function sleepAdvance(dn) {
  const wasNight = isNight(dn.hour);
  if (dn.hour >= 7 && dn.day < MAX_DAY) dn.day++;
  dn.hour = 7;
  dn.fatigue = 0; dn._collapsed = 0; dn.slept++;
  return { nightmareChance: Math.min(0.85, 0.3 + dn.day * 0.06 + (wasNight ? 0.1 : 0)) };
}
export function serializeDN(dn) { return { day: dn.day, hour: +dn.hour.toFixed(2), fatigue: Math.round(dn.fatigue), slept: dn.slept || 0 }; }
export function restoreDN(dn, c) {
  if (!c) return dn;
  dn.day = clampDay(c.day); dn.hour = ((+c.hour || START_HOUR) % 24 + 24) % 24;
  dn.fatigue = Math.max(0, Math.min(100, +c.fatigue || 0)); dn.slept = c.slept || 0;
  return dn;
}
