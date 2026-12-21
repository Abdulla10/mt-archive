// جريدة البلدة الصباحية: كل يوم الساعة ٨ الصبح (توقيت الإمارات) يطلع عدد عن أمس
// كل اللي فيها من بيانات الموقع الحقيقية: البثوث (كل ٣ دقايق)، الأخبار، اللقطات، التفاعلات، اللغز
'use strict';
module.exports = function gazette({ db, save, log, puzzle, moments, sectors }) {
  db.gazette ??= {};       // يوم → العدد
  db.dayStats ??= {};      // يوم → { slug: { name, polls, peak }, _town: { peak, at } }
  const dayOf = t => new Date(t + 4 * 3600e3).toISOString().slice(0, 10);
  const today = () => dayOf(Date.now());
  const prevDay = d => new Date(Date.parse(d + 'T00:00:00Z') - 864e5).toISOString().slice(0, 10);
  const inDay = (iso, d) => iso && dayOf(Date.parse(iso)) === d;

  // كل فحص لكيك (كل ٣ دقايق): نسجّل مين يبث وكم مشاهد
  function sample(items) {
    const d = today(), S = db.dayStats[d] ??= {};
    let town = 0;
    for (const k of items) {
      const x = S[k.slug] ??= { name: k.name, polls: 0, peak: 0 };
      x.name = k.name; x.polls++; x.peak = Math.max(x.peak, k.viewers || 0); town += k.viewers || 0;
    }
    const T = S._town ??= { peak: 0, at: null, n: 0 };
    if (town > T.peak) { T.peak = town; T.at = new Date().toISOString(); T.n = items.length; }
    for (const k of Object.keys(db.dayStats)) if (k < dayOf(Date.now() - 20 * 864e5)) delete db.dayStats[k];
  }

  function build(d) {
    const S = db.dayStats[d] || {};
    const sec = {}; try { for (const s of sectors().sectors) for (const m of s.members) sec[m.slug] = { rank: m.rank, sector: s.name }; } catch {}
    const streamers = Object.entries(S).filter(([k]) => k !== '_town').map(([slug, x]) => ({ slug, name: x.name, mins: x.polls * 3, peak: x.peak, ...(sec[slug] || {}) }))
      .sort((a, b) => b.mins - a.mins || b.peak - a.peak);
    const news = (db.news || []).filter(n => inDay(n.date, d)).map(n => ({ id: n.id, title: n.title, file: n.file && db.newsVids?.[n.file]?.status === 'ready' ? n.file : null }));
    const reels = Object.values(db.kickClips || {}).filter(k => k.status === 'ready' && !k.hidden && inDay(k.created, d));
    const moms = moments().filter(m => inDay(m.at, d)).map(m => ({ id: m.id, title: m.title, n: m.angles.length, img: m.angles[0].id, names: m.angles.map(a => a.name) }));
    const R = db.reactDay?.[d] || {};
    const hot = Object.entries(R).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => {
      const id = k.slice(2);
      if (k[0] === 'n') { const x = (db.news || []).find(y => y.id === id); return x && { title: x.title, url: '/news/' + id, n }; }
      if (k[0] === 'm') { const x = moments().find(y => y.id === id); return x && { title: x.title, url: '/m/' + id, n }; }
      const x = db.kickClips?.[id]; return x && x.status === 'ready' && !x.hidden && { title: x.title, url: '/r/' + id, n };
    }).filter(Boolean);
    let pz = null; try { pz = puzzle.ofDay(d); } catch {}
    if (pz && !pz.plays) pz = null;
    const town = S._town && S._town.peak ? S._town : null;
    if (!streamers.length && !news.length && !reels.length && !moms.length && !hot.length && !pz) return null;
    // العنوان الرئيسي: من أقوى شي حقيقي صار
    let headline, lead = null;
    if (moms[0]) { headline = moms[0].title; lead = { type: 'moment', id: moms[0].id, img: `/mvid/${moms[0].img}.jpg`, sub: `نفس اللحظة من ${moms[0].n} زوايا: ${moms[0].names.join('، ')}` }; }
    else if (news[0]) { headline = news[0].title; lead = { type: 'news', id: news[0].id, img: news[0].file ? `/nvid/${news[0].file}.jpg` : null }; }
    else if (streamers[0]) { const t = streamers[0]; headline = `${t.name} يتصدّر بثوث ميستري بـ ${hrs(t.mins)}`; lead = { type: 'streamer', slug: t.slug, sub: `وأعلى عدد مشاهدين وصل له ${t.peak.toLocaleString('en')}` }; }
    else headline = 'البلدة أمس بالأرقام';
    const no = Object.keys(db.gazette).filter(k => k < d).length + 1;
    return { day: d, no, at: new Date().toISOString(), headline, lead, streamers: streamers.slice(0, 8), streamersTotal: streamers.length, town, news, reels: { n: reels.length, auto: reels.filter(k => k.auto).length }, moments: moms, hot, puzzle: pz };
  }
  const hrs = m => { const h = Math.floor(m / 60), H = h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h <= 10 ? h + ' ساعات' : h + ' ساعة'; return m >= 60 ? `${H}${m % 60 >= 15 ? ` و${m % 60} دقيقة` : ''}` : `${m} دقيقة`; };

  // الساعة ٨ الصبح نطلع عدد أمس (مرة وحدة)
  function tick() {
    const now = new Date(Date.now() + 4 * 3600e3);
    if (now.getUTCHours() < 8) return;
    const y = prevDay(today());
    if (db.gazette[y] !== undefined) return;
    const g = build(y);
    db.gazette[y] = g || false;
    for (const k of Object.keys(db.gazette)) if (k < dayOf(Date.now() - 90 * 864e5)) delete db.gazette[k];
    save(); if (g) log(`جريدة البلدة: نزل العدد ${g.no} (${y})`);
  }
  setInterval(tick, 10 * 60e3); setTimeout(tick, 30e3);

  const issues = () => Object.entries(db.gazette).filter(([, g]) => g).map(([d, g]) => ({ day: d, no: g.no, headline: g.headline })).sort((a, b) => b.day.localeCompare(a.day));
  function get(d) {
    if (d && db.gazette[d]) return db.gazette[d];
    if (!d) { const l = issues()[0]; if (l) return db.gazette[l.day]; }
    return null;
  }
  // طبعة اليوم لين الحين (قبل لا ينزل العدد الرسمي بكرة)
  function draft() { const g = build(today()); return g && { ...g, draft: true }; }
  return { sample, get, issues, draft, build };
};
