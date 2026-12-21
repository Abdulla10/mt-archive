// ذاكرة الشخصيات: سجل تاريخي لكل شخصية من كل اللي في الموقع (الملف الموثّق، الترقيات، العلاقات، الأحداث، المقاطع، البثوث، الإحصائيات)
// القاعدة: المؤكد له مصدر، وغير المؤكد مكتوب عليه. وآخر ظهور في الأرشيف مو دليل إن الشخصية طلعت من اللعبة
'use strict';
module.exports = function memory({ db, ar, ins, evx }) {
  const norm = s => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
  function streamsOf(u) {
    // بثوث وريلز الشخص نفسه (لو هو ستريمر في القطاعات واسم حسابه في كيك نفس اسمه في القائمة)، أو اللي عنوانها يذكره
    const slug = u.key.startsWith('p:') ? u.key.slice(2) : '', names = [u.name, ...(u.aliases || [])].map(norm).filter(x => x.length >= 3);
    const mine = x => (slug && String(x.slug || '').toLowerCase() === slug) || names.some(n => norm(x.title).includes(n));
    const vods = Object.values(db.kickVods || {}).filter(v => v.status === 'saved' && !v.hidden && mine(v)).sort((a, b) => (b.date || '').localeCompare(a.date || ''))
      .map(v => ({ ref: 'v:' + v.uuid, type: 'vod', id: v.uuid, title: v.title, ch: v.name, slug: v.slug, t: v.date, dur: +v.duration || 0, own: !!slug && v.slug === slug }));
    const reels = Object.values(db.kickClips || {}).filter(k => k.status === 'ready' && !k.hidden && mine(k)).sort((a, b) => (b.created || '').localeCompare(a.created || ''))
      .map(k => ({ ref: 'k:' + k.id, type: 'reel', id: k.id, title: k.title, ch: k.name, t: k.created, url: '/r/' + k.id }));
    return { vods, reels };
  }
  function build(key) {
    const U = ar.universe(), u = U.get(key); if (!u) return null;
    const d = ar.dossier(key), h = ins.history(key), hits = ins.hitsOf(key) || [];
    const { vods, reels } = streamsOf(u);
    // أول وآخر ظهور موثّق: من كل اللي في الأرشيف (مقاطع، بثوث، ريلز)
    const seen = [...hits.map(v => ({ t: v.t, what: 'مقطع', title: v.title, url: '/v/' + v.id })), ...vods.map(v => ({ t: Date.parse(v.t), what: 'بث', title: v.title, url: '/k/' + v.id })), ...reels.map(k => ({ t: Date.parse(k.t), what: 'ريل', title: k.title, url: k.url }))].filter(x => isFinite(x.t) && x.t > 0).sort((a, b) => a.t - b.t);
    const first = seen[0] || null, last = seen.at(-1) || null;
    // كل سنة كم مقطع (للرسم)
    const years = {}; for (const v of hits) { const y = new Date(v.t).getUTCFullYear(); if (y > 2000) years[y] = (years[y] || 0) + 1; }
    const facts = d.facts || [];
    const by = t => facts.filter(f => f.type === t);
    const posFacts = [...by('position'), ...by('sector')], affil = by('affil');
    const evs = (evx.list() || []).filter(e => e.people.some(p => p.key === key));
    // الخط الزمني: كل شي له تاريخ
    const T = [];
    if (first) T.push({ date: new Date(first.t).toISOString(), kind: 'seen', title: 'أول ظهور موثّق في الأرشيف', text: `${first.what}: ${first.title}`, url: first.url, ok: true });
    for (const f of facts) if (f.type !== 'alias' && f.type !== 'quote') T.push({ date: f.date || null, end: f.end || null, kind: 'fact', title: d.types[f.type], text: f.text, sources: f.sources, ok: f.status === 'confirmed' });
    for (const c of d.career) T.push({ date: c.date || null, kind: 'promo', title: c.typeName, text: [c.fromRank && 'من «' + c.fromRank + '»', c.toRank && 'إلى «' + c.toRank + '»', c.sector].filter(Boolean).join(' '), sources: c.sources, ok: true });
    for (const r of d.rels) T.push({ date: r.since || null, end: r.until || null, kind: 'rel', title: `${r.typeName} مع ${r.other}`, text: r.note || '', url: r.otherUrl, sources: r.sources, ok: !!r.ok });
    for (const e of evs) T.push({ date: e.date, kind: 'event', title: 'شارك في حدث', text: e.title, url: '/e/' + e.id, ok: true });
    if (last && last !== first) T.push({ date: new Date(last.t).toISOString(), kind: 'seen', title: 'آخر ظهور موثّق في الأرشيف', text: `${last.what}: ${last.title}`, url: last.url, ok: true });
    T.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
    const changes = (db.auditLog || []).filter(x => (x.keys || []).includes(key)).slice(0, 40).map(x => ({ at: x.at, action: x.action }));
    return {
      key, name: u.name, kind: u.kind, url: u.url, sector: u.sector || '', updated: d.updated,
      first: first && { t: new Date(first.t).toISOString(), what: first.what, title: first.title, url: first.url },
      last: last && { t: new Date(last.t).toISOString(), what: last.what, title: last.title, url: last.url },
      current: d.current, positions: [...d.career.map(c => ({ title: c.toRank || c.typeName, sector: c.sector, date: c.date, end: null, sources: c.sources, ok: true })), ...posFacts.map(f => ({ title: f.text, date: f.date, end: f.end || null, sources: f.sources, ok: f.status === 'confirmed' }))],
      affil: affil.map(f => ({ title: f.text, date: f.date, end: f.end || null, sources: f.sources, ok: f.status === 'confirmed' })),
      rels: d.rels, events: evs, quotes: by('quote').map(f => ({ text: f.text, date: f.date, sources: f.sources, ok: f.status === 'confirmed' })),
      aliases: by('alias').map(f => ({ text: f.text, ok: f.status === 'confirmed' })),
      stats: h ? { total: h.total, views: h.views, weeks: h.weeks, months: h.months, channels: h.channels, growth: h.growth, growthNote: h.growthNote } : null,
      years: Object.entries(years).sort().map(([y, n]) => ({ y: +y, n })),
      clips: h ? h.top : [], vods: vods.slice(0, 12), reels: reels.slice(0, 12),
      timeline: T, changes,
    };
  }
  return { build };
};
