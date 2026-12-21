// المتحف ثلاثي الأبعاد: محتوى القاعات من بيانات الموقع الحقيقية، والإدارة تقدر تثبّت أو تخفي أو تكتب لوحة تعريف بمصادرها
'use strict';
const fs = require('node:fs');
const path = require('node:path');

module.exports = function museum({ db, save, ar, ins, evx, hl, DATA_DIR }) {
  db.museum ??= { halls: {}, plaques: {} };
  const HALLS = { chars: 'قاعة الشخصيات', events: 'قاعة الأحداث التاريخية', sectors: 'قاعة القطاعات', moments: 'قاعة اللحظات والمقاطع' };
  const MAX = 10;
  const clean = (s, n) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, n);
  const yimg = id => `/mimg/${id}.jpg`;
  function auto() {
    const H = {};
    // الشخصيات: الأكثر ذكراً في الأرشيف
    const { E, hits } = ins.baseData();
    H.chars = E.map(e => ({ e, h: hits.get(e.key) || [] })).filter(x => x.h.length).sort((a, b) => b.h.length - a.h.length).slice(0, 30).map(({ e, h }) => {
      const top = h.slice().sort((a, b) => b.views - a.views)[0], d = (() => { try { return ar.dossier(e.key); } catch { return null; } })();
      const fact = d && d.facts.find(f => f.status === 'confirmed' && f.type !== 'alias');
      return { ref: e.key, kind: 'char', title: e.name, sub: [e.sector, `${h.length} مقطع في الأرشيف`].filter(Boolean).join(' · '), img: top ? yimg(top.id) : '', text: fact ? fact.text : (db.bios?.[(e.kind === 'fac' ? 'fac' : 'char') + ':' + e.name] || ''), sources: fact ? fact.sources : [], url: '/history/' + e.key.replace(/^p:/, 'p-'), play: top ? { t: 'y', id: top.id, title: top.title } : null };
    });
    H.events = evx.list().slice(0, 30).map(e => { const f = evx.one(e.id), first = f?.items.find(x => x.type === 'clip' || x.type === 'reel' || x.type === 'vod');
      return { ref: 'e:' + e.id, kind: 'event', title: e.title, sub: `${e.date} · ${e.n} مقطع وبث`, img: first ? (first.type === 'clip' ? yimg(first.id) : first.thumb) : '', text: e.desc, sources: f?.sources || [], url: '/e/' + e.id, play: first ? (first.type === 'clip' ? { t: 'y', id: first.id, title: first.title } : first.type === 'vod' ? { t: 'v', id: first.id, title: first.title, name: first.ch, slug: first.slug, date: first.t } : { t: 'u', url: first.url }) : null }; });
    H.sectors = (db.sectors || []).map(s => ({ ref: 's:' + s.id, kind: 'sector', title: s.name, sub: `${(s.members || []).length} عضو`, img: '', text: [s.desc, (s.members || []).filter(m => m.rank).slice(0, 4).map(m => `${m.name}: ${m.rank}`).join(' · ')].filter(Boolean).join('\n'), sources: [{ label: 'قائمة القطاع في الموقع', url: '/sectors' }], url: '/sectors', play: null }));
    const mom = hl.moments().slice(0, 15).map(m => ({ ref: 'm:' + m.id, kind: 'moment', title: m.title, sub: `من ${m.angles.length} زوايا · ${String(m.at).slice(0, 10)}`, img: m.img || '', text: 'نفس اللحظة من أكثر من بث بنفس الوقت', sources: [], url: '/m/' + m.id, play: { t: 'u', url: '/m/' + m.id } }));
    const reels = Object.values(db.kickClips || {}).filter(k => k.status === 'ready' && !k.hidden).sort((a, b) => (+b.kickViews || 0) - (+a.kickViews || 0)).slice(0, 20).map(k => ({ ref: 'k:' + k.id, kind: 'reel', title: k.title, sub: `ريل من بث ${k.name}`, img: `/kclip/${k.id}.jpg`, text: '', sources: [{ label: 'بث ' + k.name + ' على كيك', url: 'https://kick.com/' + k.slug }], url: '/r/' + k.id, play: { t: 'u', url: '/r/' + k.id } }));
    H.moments = [...mom, ...reels];
    return H;
  }
  function build(forAdmin) {
    const A = auto(), out = [];
    for (const [k, title] of Object.entries(HALLS)) {
      const cfg = db.museum.halls[k] || {}, hide = new Set(cfg.hide || []), pin = cfg.pin || [];
      let L = A[k].filter(x => forAdmin || !hide.has(x.ref));
      L.sort((a, b) => (pin.includes(b.ref) ? 1 : 0) - (pin.includes(a.ref) ? 1 : 0) || (pin.indexOf(a.ref) - pin.indexOf(b.ref)));
      L = L.map(x => { const p = db.museum.plaques[x.ref]; return p ? { ...x, text: p.text || x.text, sources: p.sources?.length ? p.sources : x.sources, custom: true } : x; });
      out.push({ key: k, title: cfg.title || title, items: forAdmin ? L.map(x => ({ ...x, hidden: hide.has(x.ref), pinned: pin.includes(x.ref) })) : L.slice(0, MAX) });
    }
    return { halls: out, max: MAX };
  }
  // صور يوتيوب المصغّرة عبر الموقع (نفس المصدر) عشان تنرسم داخل المشهد ثلاثي الأبعاد
  const MDIR = path.join(DATA_DIR, 'mimg'); fs.mkdirSync(MDIR, { recursive: true });
  async function img(req, res, name) {
    const m = /^([\w-]{11})\.jpg$/.exec(name), v = m && db.videos[m[1]];
    if (!v || v.hidden) { res.writeHead(404); return res.end(); }
    const f = path.join(MDIR, m[1] + '.jpg');
    try { if (!fs.existsSync(f)) { const r = await fetch(`https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg`); if (!r.ok) throw 0; const b = Buffer.from(await r.arrayBuffer()); if (b.length > 2e6) throw 0; fs.writeFileSync(f, b); } }
    catch { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=604800', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(f).pipe(res);
  }
  function admin(route, b, send, res) {
    const r = x => send(res, x.error ? 400 : 200, x);
    if (route === 'mu-get') return r(build(true));
    if (route === 'mu-hall') { if (!HALLS[b.hall]) return r({ error: 'مو موجود' }); const c = db.museum.halls[b.hall] ??= {}; c.title = clean(b.title, 40) || undefined; ar.audit('المتحف: اسم قاعة', c.title || HALLS[b.hall]); save(); return r({ ok: true }); }
    if (route === 'mu-flag') {
      if (!HALLS[b.hall]) return r({ error: 'مو موجود' }); const c = db.museum.halls[b.hall] ??= {}; const ref = String(b.ref || '');
      for (const k of ['hide', 'pin']) { c[k] ??= []; if (b.what === k) c[k] = c[k].includes(ref) ? c[k].filter(x => x !== ref) : [...c[k], ref]; }
      save(); return r({ ok: true });
    }
    if (route === 'mu-plaque') { const ref = String(b.ref || ''); const text = clean(b.text, 600); if (!text) { delete db.museum.plaques[ref]; save(); return r({ ok: true }); } db.museum.plaques[ref] = { text, sources: ar.sources(b.sources) }; ar.audit('المتحف: لوحة تعريف', text.slice(0, 80)); save(); return r({ ok: true }); }
    return false;
  }
  return { build, img, admin };
};
