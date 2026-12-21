// بلدتي الخاصة: اللي يهم الزائر (حسب متابعاته) + مزامنة بين أجهزته برمز سري بدون إيميل ولا كلمة سر
// الخصوصية: ما نحفظ أي بيانات شخصية. رمز المزامنة ينحفظ عندنا مشفّر (hash) بس، والزائر يقدر يمسح كل شي بضغطة
'use strict';
const crypto = require('node:crypto');

module.exports = function me({ db, save, rawVideos, ents, mentions, people }) {
  db.sync ??= {};   // sha256(code) → { data, rev, at }
  const H = c => crypto.createHash('sha256').update('mt-sync:' + c).digest('hex');
  const AB = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';  // بدون الحروف اللي تتلخبط (0 O 1 I L)
  const okCode = c => /^MT(-[A-HJ-NP-Z2-9]{4}){5}$/.test(c);
  const fmt = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^MT/, '').replace(/[O0]/g, 'O').slice(0, 20);
  const norm = c => { const s = fmt(c); return s.length === 20 ? 'MT-' + s.match(/.{4}/g).join('-') : ''; };
  // بيانات المزامنة: بس المفاتيح المعروفة، وكل وحدة لها حد
  const KEYS = ['mt_follow', 'mt_livef', 'mt_fav', 'mt_saved', 'mt_hist', 'mt_docprog', 'mt_vodpos', 'mt_bd', 'mt_pz', 'mt_theme', 'mt_me', 'mt_notif', 'mt_histoff'];
  function cleanData(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
    const out = {};
    for (const k of KEYS) if (k in d) { const s = JSON.stringify(d[k]); if (s && s.length <= 30000) out[k] = d[k]; }
    return JSON.stringify(out).length <= 90000 ? out : null;
  }
  const hits = new Map();
  function limited(ip, n = 30) { const h = (hits.get(ip) || []).filter(t => Date.now() - t < 600e3); if (h.length >= n) return true; h.push(Date.now()); hits.set(ip, h); if (hits.size > 5000) hits.clear(); return false; }
  function sync(op, ip, b) {
    if (limited(String(ip), op === 'new' ? 5 : 60)) return { error: 'طلبات كثيرة، جرّب بعد شوي' };
    if (op === 'new') {
      if (Object.keys(db.sync).length >= 200000) return { error: 'ما نقدر نسوي رمز الحين' };
      const c = 'MT-' + [...crypto.randomBytes(20)].map(x => AB[x % AB.length]).join('').match(/.{4}/g).join('-');
      const data = cleanData(b.data) || {};
      db.sync[H(c)] = { data, rev: 1, at: Date.now() }; save();
      return { ok: true, code: c, rev: 1 };
    }
    const c = norm(b.code); if (!okCode(c)) return { error: 'الرمز غلط، تأكد منه' };
    const rec = db.sync[H(c)];
    if (!rec) return { error: 'ما لقينا هالرمز. يمكن انمسح' };
    if (op === 'pull') return { ok: true, code: c, data: rec.data, rev: rec.rev, at: rec.at };
    if (op === 'push') {
      const data = cleanData(b.data); if (!data) return { error: 'البيانات كبيرة أو غلط' };
      if (+b.rev !== rec.rev) return { conflict: true, data: rec.data, rev: rec.rev };   // جهاز ثاني حدّث قبل: ندمج ونرجع نرسل
      rec.data = data; rec.rev++; rec.at = Date.now(); save();
      return { ok: true, rev: rec.rev };
    }
    if (op === 'delete') { delete db.sync[H(c)]; save(); return { ok: true }; }
    return { error: 'مو معروف' };
  }
  // نظافة: الرموز اللي ما انفتحت سنة كاملة تنمسح
  setInterval(() => { const old = Date.now() - 365 * 864e5; let n = 0; for (const [k, r] of Object.entries(db.sync)) if (r.at < old) { delete db.sync[k]; n++; } if (n) save(); }, 24 * 3600e3).unref();

  // ---- اللي يهمك: الأخبار والمقاطع عن الشخصيات والقطاعات اللي تتابعها ----
  const nrm = s => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  function feed(q) {
    const E = ents().filter(({ e }) => q.ents.includes(e.id)).map(({ e }) => ({ name: e.name, test: v => mentions(v, e) }));
    const P = people().filter(p => q.people.includes(p.slug) || q.sectors.includes(p.sector));
    for (const p of P) { const ks = p.keys.map(nrm).filter(Boolean); if (ks.length) E.push({ name: p.name, test: v => { const t = nrm(v.title); return ks.some(k => t.includes(k)); } }); }
    for (const s of q.sectors) { const k = nrm(s); if (k.length >= 3) E.push({ name: s, test: v => nrm(v.title).includes(k) }); }
    if (!E.length) return { news: [], clips: [], none: true };
    const why = v => [...new Set(E.filter(e => e.test(v)).map(e => e.name))].slice(0, 3);
    const news = (db.news || []).filter(n => !n.hidden).map(n => ({ n, w: why({ title: n.title + ' ' + (n.body || '') }) })).filter(x => x.w.length)
      .sort((a, b) => (b.n.date || '').localeCompare(a.n.date || '')).slice(0, 12).map(({ n, w }) => ({ id: n.id, title: n.title, date: n.date, why: w }));
    const clips = rawVideos().map(v => ({ v, w: why(v) })).filter(x => x.w.length).sort((a, b) => (b.v.publishedAt || '').localeCompare(a.v.publishedAt || '')).slice(0, 24)
      .map(({ v, w }) => ({ id: v.id, title: v.title, channelTitle: v.channelTitle, thumb: v.thumb, views: v.views || 0, publishedAt: v.publishedAt, duration: v.duration || 0, why: w }));
    return { news, clips };
  }
  const list = (v, re, n) => (Array.isArray(v) ? v : String(v || '').split(',')).map(x => String(x).trim()).filter(x => re.test(x)).slice(0, n);
  function feedQ(Q) { return { ents: list(Q.ents, /^[cf]\d{1,5}$/, 60), people: list(Q.people, /^[a-z0-9_-]{2,40}$/, 60), sectors: list(Q.sectors, /^[\u0600-\u06FF\w ]{2,40}$/, 12) }; }
  return { sync, feed: Q => feed(feedQ(Q)) };
};
