// v101: بحث الأدراج والأوراق القصصية والباب السري — منطق نقي قابل للاختبار
export const NOTES = [
  { id: 'n1', title: 'ورقة جدتي', text: '«اللي يقرا تلات ورقات من ورقي، المكتبة هتتحرك له. أنا ما خبّيتش الدهب... خبّيت الطريق.»' },
  { id: 'n2', title: 'ورقة المدرسة', text: '«٩٣ مش رقم. ٩٣ هو عدد اللي عدّوا البوابة ورجعوا. اللي بعده... ما رجعش.»' },
  { id: 'n3', title: 'ورقة الخرابة', text: '«نمت هنا ليلة واحدة. صحيت لقيت هدومي مطوية جنبي وحد بيتنفس ورا الحيطة.»' },
  { id: 'n4', title: 'ورقة المقابر', text: '«القبر اللي من غير اسم مش فاضي. هو بس مستني الاسم ييجي لوحده.»' },
  { id: 'n5', title: 'ورقة القبو', text: '«من بيت الست للقبو ومن القبو للبيت. هي كانت بتنزل كل ليلة... وترجع أصغر.»' },
  { id: 'n6', title: 'ورقة السطح', text: '«من فوق شايفة كل حاجة: مين بيجري، ومين واقف وراه ومش باين.»' },
];
export const DRAWER_LOOT = {
  d1: { kind: 'battery', amount: 60, msg: 'بطارية في الدرج! الكشاف اتشحن' },
  d2: { kind: 'can', amount: 1, msg: 'علبة معدن في الدرج — تنفع تشتيت' },
  d3: { kind: 'sanity', amount: 30, msg: 'سبحة وريحة بخور... عقلك هدى شوية' },
  d4: { kind: 'hp', amount: 25, msg: 'أكل ودواء في الدرج — صحتك رجعت' },
  d5: { kind: 'scare', amount: 0, msg: 'الدرج فاضي... بس في صورة وشك وانت نايم' },
  d6: { kind: 'battery', amount: 60, msg: 'بطارية في درج القبو! الكشاف اتشحن' },
};
export const SECRET_NOTES_NEEDED = 3;
export function freshSearch() { return { drawers: [], notes: [], secret: false }; }
export function serializeSearch(s) { return JSON.stringify({ drawers: s.drawers, notes: s.notes, secret: !!s.secret }); }
export function restoreSearch(raw) {
  const s = freshSearch();
  try {
    const c = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!c) return s;
    if (Array.isArray(c.drawers)) s.drawers = c.drawers.filter(id => DRAWER_LOOT[id]);
    if (Array.isArray(c.notes)) s.notes = c.notes.filter(id => NOTES.some(n => n.id === id));
    s.secret = !!c.secret;
  } catch (e) { }
  return s;
}
export function searchDrawer(s, id) {
  if (!DRAWER_LOOT[id] || s.drawers.includes(id)) return null;
  s.drawers.push(id);
  return DRAWER_LOOT[id];
}
export function readNote(s, id) {
  const n = NOTES.find(x => x.id === id);
  if (!n || s.notes.includes(id)) return null;
  s.notes.push(id);
  return n;
}
export function canOpenSecret(s) { return s.notes.length >= SECRET_NOTES_NEEDED; }
export function searchProgress(s) {
  return { drawers: s.drawers.length, drawersTotal: Object.keys(DRAWER_LOOT).length, notes: s.notes.length, notesTotal: NOTES.length, secret: !!s.secret };
}
