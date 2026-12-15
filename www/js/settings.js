// Difficulty + player settings — one place for balance tuning (v69),
// extracted from game.js in v71 (no behavior change).
export const DIFFS = {
  easy:   { n: 'سهل',  speed: .82, sight: .72, hear: .65, search: .6,  drain: .7 },
  normal: { n: 'عادي', speed: 1,   sight: 1,   hear: 1,   search: 1,   drain: 1 },
  hard:   { n: 'صعب',  speed: 1.16, sight: 1.28, hear: 1.35, search: 1.6, drain: 1.3 }
};
export const SET = { diff: 'normal', vol: .9, sens: 1 };
try {
  const d0 = localStorage.getItem('hara-diff'); if (DIFFS[d0]) SET.diff = d0;
  const v0 = parseFloat(localStorage.getItem('hara-vol')); if (v0 >= 0 && v0 <= 1) SET.vol = v0;
  const s0 = parseFloat(localStorage.getItem('hara-sens')); if (s0 >= .4 && s0 <= 2) SET.sens = s0;
} catch (e) { }
export const DIFF = () => DIFFS[SET.diff] || DIFFS.normal;
export function fmtTime(sec) { sec = Math.max(0, Math.round(sec || 0)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
export function bestTime(diff) { try { const v = parseFloat(localStorage.getItem('hara-best-' + diff)); return v > 0 ? v : 0; } catch (e) { return 0; } }
export function saveSettings() {
  try { localStorage.setItem('hara-diff', SET.diff); localStorage.setItem('hara-vol', String(SET.vol)); localStorage.setItem('hara-sens', String(SET.sens)); } catch (e) { }
}
