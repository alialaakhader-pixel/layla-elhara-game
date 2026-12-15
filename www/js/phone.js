// Smartphone system (v72) — pure logic, no DOM, so Node tests can import it.
// Signal depends on where the player stands and on story progress (fuse/power).
// The police call is a fictional in-game simulation only — never a real call.

export function freshPhone() {
  return {
    has: false, open: false, battery: 64, signal: 0, app: 'home',
    called: false, policeComing: false, policeArrived: false,
    msgs: [], log: [], seen: {}
  };
}

// ctx: { level, x, z, fuseIn, tasksDone }
export function computeSignal(ctx) {
  const { level = 0, x = 0, z = 0, fuseIn = false, tasksDone = false } = ctx || {};
  if (level === 5) return 0; // metro tunnel: dead zone
  let s = 0;
  const gateD = Math.hypot(x - 74, z - 13);       // eastern gate = way out / open sky
  const east = x > 40;                             // near windows / east edge
  if (level === 6) {
    // Laylat El-Rogou3: no power = almost no network. Fuse restores it.
    s = fuseIn ? 1 : (gateD < 18 ? 1 : 0);
    if (fuseIn && gateD < 42) s = 2;
    if (fuseIn && gateD < 26) s = 3;
    if (tasksDone && gateD < 30) s = 4;
    if (fuseIn && east && s < 3) s = 3;
    return Math.max(0, Math.min(4, s));
  }
  // Earlier levels: weak, better outdoors on the east side / near the gate.
  s = east ? 1 : 0;
  if (gateD < 22) s = 2;
  if (level >= 4 && gateD < 14) s = 2;
  return s;
}

export function canCallPolice(ph, ctx) {
  if (!ph || !ph.has) return { ok: false, why: 'معاكش موبايل لسه — دوّر عليه في الشارع أول ما تبدأ' };
  if (ph.battery <= 2) return { ok: false, why: 'بطارية الموبايل فاضية — اشحنه عند لوحة الكهربا بعد ما ترجّع الفيوز' };
  if (ph.called) return { ok: false, why: 'كلمت النجدة خلاص — المساعدة في الطريق' };
  const sig = computeSignal(ctx);
  if ((ctx.level || 0) < 6) return { ok: false, why: 'الشبكة ضعيفة والحارة قافلة عليك — المكالمة مش هتكمل قبل ليلة الرجوع' };
  if (!ctx.fuseIn) return { ok: false, why: 'مفيش شبكة من غير كهربا — ركّب الفيوز الأول عشان البرج يصحى' };
  if (sig < 2) return { ok: false, why: 'الإشارة ضعيفة هنا — قرّب من البوابة الشرقية أو الشبابيك' };
  return { ok: true, why: '' };
}

// Battery: drains while open / phone torch on; charges near the fuse panel once power is back.
export function phoneBatteryTick(ph, dt, opts = {}) {
  if (!ph || !ph.has) return ph;
  if (opts.charging) ph.battery = Math.min(100, ph.battery + dt * 4.5);
  else if (ph.open) ph.battery = Math.max(0, ph.battery - dt * (opts.torch ? .55 : .16));
  else ph.battery = Math.max(0, ph.battery - dt * .008);
  return ph;
}

export const CONTACTS = [
  { id: 'police', name: 'النجدة', num: '122', icon: '🚨' },
  { id: 'grandma', name: 'ستي أم السيد', num: '0100 ••• 93', icon: '👵' },
  { id: 'neighbor', name: 'عم حسنين — جار الحارة', num: '0111 ••• 47', icon: '🧔' },
  { id: 'unknown', name: 'رقم مجهول', num: 'غير معروف', icon: '❓' }
];

// Story messages unlocked by progress flags; returns newly delivered ones.
export const STORY_MSGS = [
  { id: 'm0', from: 'عم حسنين', when: c => c.hasPhone, text: 'يوسف؟ إنت رجعت الحارة؟ يا ابني اخرج قبل نص الليل... ومتردش على اللي بينادي باسمك.' },
  { id: 'm1', from: 'رقم مجهول', when: c => c.level >= 2, text: 'الحجاب مش هيحميك. هي عارفة إنت فين من صوت خطواتك.' },
  { id: 'm2', from: 'ستي أم السيد', when: c => c.level >= 4, text: 'لو وصلتك الرسالة دي يبقى أنا لسه هنا. كمّل الحجب... ومتفتحش باب أوضتي بعد ما تسمع الخبط.' },
  { id: 'm3', from: 'رقم مجهول', when: c => c.level >= 6, text: 'رجعت تاني؟ البوابة مقفولة والكهربا ميتة. رجّع النور... يمكن الشبكة ترجع معاه.' },
  { id: 'm4', from: 'عم حسنين', when: c => c.fuseIn, text: 'النور رجع في الحارة! الشبكة بدأت تظهر عندي. لو قدرت تكلّم النجدة، قرّب من البوابة الشرقية.' }
];
export function deliverMsgs(ph, ctx) {
  const fresh = [];
  for (const m of STORY_MSGS) {
    if (!ph.seen[m.id] && m.when(ctx)) {
      ph.seen[m.id] = 1;
      const msg = { from: m.from, text: m.text, at: ctx.clock || '' };
      ph.msgs.push(msg); fresh.push(msg);
    }
  }
  return fresh;
}

// Police call dialogue tree (fictional simulation). Each step: line + 2 choices.
export const CALL_SCRIPT = [
  { who: 'موظف النجدة', line: 'النجدة، أقدر أساعدك إزاي؟', choices: ['أنا محبوس في حارة قديمة وفي حد بيطاردني', 'في ست عجوزة مختفية وأنا بدوّر عليها'] },
  { who: 'موظف النجدة', line: 'اهدا يا فندم. إنت فين بالظبط؟ الحارة دي اسمها إيه؟', choices: ['حارة النور، عند البوابة الشرقية', 'مش عارف... الشوارع كلها شبه بعض والضباب نازل'] },
  { who: 'موظف النجدة', line: 'تمام، حددنا موقعك من الإشارة. عربية جاية على البوابة الشرقية. خليك قريب منها ومتقفلش الخط... إيه الصوت اللي وراك ده؟', choices: ['هي قربت! هجري على البوابة', 'الصوت ده... صندوق موسيقى بيغني لوحده'] }
];
export const CALL_END = 'الخط قطع... بس صوت سرينة بعيد بدأ يقرب من بره الحارة.';

export function serializePhone(ph) {
  return JSON.stringify({ has: !!ph.has, battery: Math.round(ph.battery), called: !!ph.called, policeComing: !!ph.policeComing, policeArrived: !!ph.policeArrived, msgs: ph.msgs, log: ph.log, seen: ph.seen });
}
export function restorePhone(json) {
  const ph = freshPhone();
  try {
    const d = JSON.parse(json || '{}');
    if (d && typeof d === 'object') {
      ph.has = !!d.has; ph.called = !!d.called; ph.policeComing = !!d.policeComing; ph.policeArrived = !!d.policeArrived;
      if (typeof d.battery === 'number') ph.battery = Math.max(0, Math.min(100, d.battery));
      if (Array.isArray(d.msgs)) ph.msgs = d.msgs.slice(-30);
      if (Array.isArray(d.log)) ph.log = d.log.slice(-20);
      if (d.seen && typeof d.seen === 'object') ph.seen = d.seen;
    }
  } catch (e) { }
  return ph;
}
