// تفاعلات الزوار (😂🔥😮) على الأخبار والريلز، وروابط الدعوة مع ترتيب «أكثر واحد جاب ناس للبلدة»
'use strict';
const crypto = require('node:crypto');

module.exports = function social({ db, save }) {
  db.reacts ??= {};        // key → { fire, laugh, wow, who: {hash: 'fire,laugh'} }
  db.reactDay ??= {};      // يوم → { key: عدد } (عشان «أكثر خبر ولّع اليوم»)
  db.refs ??= {};          // code → { name, kh (هاش المفتاح), ip (هاش عنوان صاحبه), n, who: {hash:1}, hidden, at }
  const EM = ['fire', 'laugh', 'wow'];
  const okKey = k => /^(n|r|m):[\w-]{3,64}$/.test(k || '');
  const okCode = c => /^[a-z0-9]{6}$/.test(c || '');
  const h = s => crypto.createHash('sha256').update('mt-social|' + s).digest('hex').slice(0, 16);
  const day = () => new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
  const cleanName = s => String(s || '').replace(/https?:\/\/\S+|www\.\S+/gi, '').replace(/[<>"'`\\{}[\]|@#$%^*=+~]/g, '').replace(/\s+/g, ' ').trim().slice(0, 20);

  // ---- التفاعلات ----
  const pub = r => ({ fire: r?.fire || 0, laugh: r?.laugh || 0, wow: r?.wow || 0 });
  function counts(keys) {
    const out = {};
    for (const k of keys.filter(okKey).slice(0, 60)) out[k] = pub(db.reacts[k]);
    return out;
  }
  function react(ip, k, e) {
    if (!okKey(k) || !EM.includes(e)) return { error: 'تفاعل غلط' };
    const r = db.reacts[k] ??= { fire: 0, laugh: 0, wow: 0, who: {} };
    const me = h(ip + '|' + k), mine = new Set((r.who[me] || '').split(',').filter(Boolean));
    let on;
    if (mine.has(e)) { mine.delete(e); r[e] = Math.max(0, r[e] - 1); on = false; }
    else {
      if (Object.keys(r.who).length > 20000) return { error: 'تفاعلات كثيرة' };
      mine.add(e); r[e]++; on = true;
      const d = db.reactDay[day()] ??= {}; d[k] = (d[k] || 0) + 1;
      for (const x of Object.keys(db.reactDay)) if (x < new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10)) delete db.reactDay[x];
    }
    if (mine.size) r.who[me] = [...mine].join(','); else delete r.who[me];
    save();
    return { ok: true, on, counts: pub(r) };
  }
  // أكثر شي تفاعلوا معه اليوم (خبر أو لقطة)
  function hot() {
    const d = db.reactDay[day()] || {};
    return Object.entries(d).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => ({ k, n, counts: pub(db.reacts[k]) }));
  }

  // ---- الدعوات ----
  // الزائر يسجّل كوده أول مرة مع مفتاح سري ينحفظ في جهازه (عشان محد ثاني يغيّر اسمه)
  function refRegister(ip, code, key, name) {
    if (!okCode(code) || !/^[a-f0-9]{32}$/.test(key || '')) return { error: 'رابط غلط' };
    let r = db.refs[code];
    if (r && r.kh !== h('k|' + key)) return { error: 'هذا الكود مستخدم', code: 409 };
    if (!r) {
      if (Object.keys(db.refs).length > 100000) return { error: 'ما نقدر نسجّل الحين' };
      r = db.refs[code] = { name: '', kh: h('k|' + key), ip: h('ip|' + ip), n: 0, who: {}, at: new Date().toISOString() };
    }
    if (name !== undefined) { const nm = cleanName(name); if (nm && nm.length < 2) return { error: 'الاسم قصير' }; r.name = nm; }
    save();
    return { ok: true, n: r.n, name: r.name, rank: rankOf(code) };
  }
  // واحد دخل من رابط دعوة (مرة وحدة لكل جهاز، ومو صاحب الرابط نفسه)
  function refVisit(ip, code) {
    const r = okCode(code) && db.refs[code];
    if (!r) return { ok: false };
    const me = h('v|' + ip);
    if (r.ip === h('ip|' + ip) || r.who[me]) return { ok: false };
    for (const o of Object.values(db.refs)) if (o.who[me]) return { ok: false };   // نفس الجهاز ما ينحسب لأكثر من واحد
    if (Object.keys(r.who).length > 50000) return { ok: false };
    r.who[me] = 1; r.n++; save();
    return { ok: true, name: r.name };
  }
  const board = () => Object.entries(db.refs).filter(([, r]) => r.n > 0 && r.name && !r.hidden).sort((a, b) => b[1].n - a[1].n);
  function rankOf(code) { const i = board().findIndex(([c]) => c === code); return i < 0 ? null : i + 1; }
  function top() { return board().slice(0, 20).map(([, r], i) => ({ i: i + 1, name: r.name, n: r.n })); }
  function refMe(code, key) {
    const r = okCode(code) && db.refs[code];
    if (!r || r.kh !== h('k|' + key)) return { n: 0, name: '', rank: null };
    return { n: r.n, name: r.name, rank: rankOf(code) };
  }
  // اللوحة: إخفاء اسم مو لايق من الترتيب
  function adminList() { return Object.entries(db.refs).filter(([, r]) => r.n > 0 || r.name).sort((a, b) => b[1].n - a[1].n).slice(0, 40).map(([code, r]) => ({ code, name: r.name, n: r.n, hidden: !!r.hidden })); }
  function adminHide(code, hide) { const r = db.refs[code]; if (!r) return false; r.hidden = !!hide; save(); return true; }

  return { counts, react, hot, refRegister, refVisit, refMe, top, adminList, adminHide };
};
