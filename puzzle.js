// لغز اليوم: سؤال واحد كل يوم من بيانات البلدة الحقيقية (رتب القطاعات، دستور العدل، أرشيف المقاطع)
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

module.exports = function puzzle({ db, save, sec, buildQuiz, PUB }) {
  db.puzzle ??= {};                                    // day → { n, ok, k: {مفتاح الجهاز: 1} }
  const dayOf = t => new Date(t + 4 * 3600e3).toISOString().slice(0, 10);   // يوم الإمارات
  const today = () => dayOf(Date.now());
  function rng(seed) {
    let h = 1779033703 ^ seed.length;
    for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
    return () => { h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  }
  const shuffle = (a, r) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (a, r) => a[Math.floor(r() * a.length)];
  const opts4 = (c, wrong, r) => { const o = shuffle([c, ...shuffle([...new Set(wrong.filter(w => w !== c))], r).slice(0, 3)], r); return o.length === 4 ? { opts: o, a: o.indexOf(c) } : null; };
  let dost = null;
  const dostour = () => { try { return dost ??= JSON.parse(fs.readFileSync(path.join(PUB, 'dostour', 'data.json'), 'utf8')); } catch { return null; } };

  const gens = {
    // وش رتبة فلان؟
    rank(r) {
      const s = pick(sec.list().sectors.filter(s => new Set(s.members.map(m => m.rank).filter(Boolean)).size >= 4), r); if (!s) return null;
      const m = pick(s.members.filter(m => m.rank), r);
      const o = opts4(m.rank, s.members.map(x => x.rank).filter(Boolean), r);
      return o && { kind: 'القطاعات', q: `وش رتبة «${m.name}» في ${s.name}؟`, ...o, more: '/sectors' };
    },
    // مين صاحب هالرتبة؟ (بس الرتب اللي لها شخص واحد)
    who(r) {
      const s = pick(sec.list().sectors.filter(s => s.members.length >= 4), r); if (!s) return null;
      const cnt = {}; for (const m of s.members) if (m.rank) cnt[m.rank] = (cnt[m.rank] || 0) + 1;
      const one = s.members.filter(m => m.rank && cnt[m.rank] === 1); if (!one.length) return null;
      const m = pick(one, r);
      const o = opts4(m.name, s.members.map(x => x.name), r);
      return o && { kind: 'القطاعات', q: `مين «${m.rank}» في ${s.name}؟`, ...o, more: '/p/' + m.slug };
    },
    // دستور العدل: المادة هذي في أي باب؟
    dostour(r) {
      const d = dostour(); if (!d || !d.chapters?.length) return null;
      const ch = pick(d.chapters.filter(c => c.arts?.length), r); if (!ch) return null;
      const art = pick(ch.arts, r);
      const o = opts4(ch.title, d.chapters.map(c => c.title), r);
      return o && { kind: 'دستور العدل', q: `في دستور العدل، المادة «${art.t}» تحت أي باب؟`, ...o, more: '/dostour#p' + art.n };
    },
    // من أرشيف مقاطع ميستري
    archive(r, seed) {
      try { const q = (buildQuiz('pz-' + seed, 6) || []).find(x => x.opts?.length === 4); return q ? { kind: q.kind || 'الأرشيف', q: q.q, sub: q.sub, img: q.img, opts: q.opts, a: q.a, more: '/quiz' } : null; } catch { return null; }
    },
  };
  const ORDER = ['rank', 'dostour', 'archive', 'who', 'dostour', 'rank', 'archive'];
  const memo = new Map();
  function question(day = today()) {
    if (memo.has(day)) return memo.get(day);
    const n = Math.round(new Date(day) / 864e5), r = rng('mt-puzzle-' + day);
    let q = null;
    for (let i = 0; i < ORDER.length * 2 && !q; i++) q = gens[ORDER[(n + i) % ORDER.length]](r, day + i);
    if (q) { memo.clear(); memo.set(day, q); }
    return q;
  }
  const stats = d => { const s = db.puzzle[d] || { n: 0, ok: 0 }; return { plays: s.n, pct: s.n ? Math.round(s.ok / s.n * 100) : 0 }; };
  function get() {
    const day = today(), q = question(day);
    if (!q) return { day, none: true };
    const { a, ...pub } = q;
    return { day, ...pub, ...stats(day) };
  }
  function answer(ip, i) {
    const day = today(), q = question(day);
    if (!q) return { error: 'ما في لغز اليوم' };
    i = Math.floor(+i); if (!(i >= 0 && i < 4)) return { error: 'اختيار غلط' };
    const s = db.puzzle[day] ??= { n: 0, ok: 0, k: {} };
    const key = crypto.createHash('sha256').update(day + '|' + ip).digest('hex').slice(0, 16);
    if (!s.k[key]) { s.k[key] = 1; s.n++; if (i === q.a) s.ok++; save(); }
    for (const d of Object.keys(db.puzzle)) if (d < dayOf(Date.now() - 14 * 864e5)) delete db.puzzle[d];
    return { day, correct: i === q.a, a: q.a, more: q.more || '', ...stats(day) };
  }
  // لغز يوم معيّن مع جوابه ونتيجته (للجريدة)
  function ofDay(day) {
    const q = question(day); if (!q) return null;
    const s = db.puzzle[day] || { n: 0, ok: 0 };
    return { q: q.q, answer: q.opts[q.a], kind: q.kind, plays: s.n, pct: s.n ? Math.round(s.ok / s.n * 100) : 0 };
  }
  return { get, answer, today, ofDay };
};
