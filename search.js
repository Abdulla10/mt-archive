// محرك البحث: فهرس واحد لكل محتوى الموقع، مع تصحيح الأخطاء الإملائية والأسماء الثانية، وفلاتر وترتيب
// الفهرس يتبنى في الذاكرة ويتحدث كل ٥ دقايق (قرابة ٣ آلاف عنصر، البحث فيه أجزاء من الثانية)
'use strict';
const fs = require('node:fs');
const path = require('node:path');

module.exports = function searchEngine({ db, portal, sectors, moments, PUB, ALIAS }) {
  // ---- توحيد الكتابة العربية ----
  const norm = s => String(s || '').toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')          // التشكيل والتطويل
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/عبد\s+/g, 'عبد');                               // «عبد الصمد» = «عبدالصمد»
  const toks = s => norm(s).replace(/[^\u0621-\u064Aa-z0-9]+/g, ' ').split(' ').filter(w => w.length >= 2);
  // نشيل «ال» و«و» و«بال» من أول الكلمة عشان «العدل» تلقى «عدل»
  const stem = w => w.length > 4 ? w.replace(/^(وال|بال|فال|كال|لل|ال)/, '') : w.length > 3 ? w.replace(/^ال/, '') : w;
  function lev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let best = i;
      for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); best = Math.min(best, cur[j]); }
      if (best > max) return max + 1; prev = cur;
    }
    return prev[b.length];
  }

  // ---- بناء الفهرس ----
  let IDX = null, builtAt = 0;
  function build() {
    const docs = [];
    const ents = portal.ents().map(({ e, kind }) => ({ id: e.id, name: e.name, kind, aliases: [...new Set([e.name, ...(e.aliases || [])])] }));
    const ppl = [];
    try {
      for (const s of sectors().sectors) for (const m of s.members) {
        const main = m.name.replace(/\(.*?\)/g, '').trim(), alt = (m.name.match(/\((.*?)\)/) || [])[1] || '';
        const keys = [main, alt, ...(ALIAS[m.slug] || [])].map(k => k.trim()).filter(k => k.split(/\s+/).length >= 2);
        ppl.push({ slug: m.slug, name: m.name, rank: m.rank, sector: s.name, keys, kick: m.kick || '' });
      }
    } catch {}
    const mentionsPeople = t => { const n = norm(t); return ppl.filter(p => p.keys.some(k => n.includes(norm(k)))).map(p => p.slug); };
    const add = d => { d.i = docs.length; d.nt = norm(d.title); d.tt = new Set(toks(d.title).flatMap(w => [w, stem(w)])); d.bt = new Set(toks(d.text || '').flatMap(w => [w, stem(w)])); docs.push(d); };
    for (const v of portal.rawVideos()) {
      const chars = ents.filter(e => portal.mentions(v, { aliases: e.aliases })).map(e => e.id);
      add({ type: 'clip', id: v.id, title: v.title, text: v.channelTitle, date: v.publishedAt, views: v.views || 0, dur: v.duration || 0, channel: v.channelTitle || '', chars, people: mentionsPeople(v.title), url: '/v/' + v.id, thumb: v.thumb });
    }
    for (const v of Object.values(db.kickVods || {})) if (v.status === 'saved' && !v.hidden)
      add({ type: 'vod', id: v.uuid, title: v.title, text: v.name, date: v.date, views: v.kickViews || 0, dur: v.duration || 0, channel: v.name, people: [v.slug, ...mentionsPeople(v.title)], chars: [], url: '/k/' + v.uuid, thumb: `/vod/${v.uuid}.jpg` });
    for (const k of Object.values(db.kickClips || {})) if (k.status === 'ready' && !k.hidden)
      add({ type: 'kclip', id: k.id, title: k.title, text: k.name + ' ' + (k.by || ''), date: k.created, views: k.kickViews || 0, dur: k.duration || 0, channel: k.name, people: [k.slug, ...mentionsPeople(k.title)], chars: [], url: '/r/' + k.id, thumb: `/kclip/${k.id}.jpg` });
    for (const n of db.news || []) add({ type: 'news', id: n.id, title: n.title, text: n.body || '', date: n.date, views: 0, dur: 0, channel: 'أخبار البلدة', people: mentionsPeople(n.title + ' ' + (n.body || '')), chars: ents.filter(e => e.aliases.some(a => norm(n.title + ' ' + n.body).includes(norm(a)))).map(e => e.id), url: '/news/' + n.id, thumb: n.file ? `/nvid/${n.file}-s.jpg` : '' });
    for (const c of db.cases || []) add({ type: 'case', id: c.id, title: c.title, text: (c.summary || '') + ' ' + (c.evidence || []).join(' '), date: c.date, views: 0, dur: 0, channel: '', people: [], chars: [], url: '/cases/' + c.id, extra: c.status });
    try { for (const m of moments()) add({ type: 'moment', id: m.id, title: m.title, text: m.angles.map(a => a.name).join(' '), date: m.at, views: 0, dur: Math.max(...m.angles.map(a => a.duration || 0)), channel: m.angles.map(a => a.name).join('، '), people: m.angles.map(a => a.slug), chars: [], url: '/m/' + m.id, thumb: m.angles[0].img }); } catch {}
    for (const p of ppl) add({ type: 'person', id: p.slug, title: p.name, text: [p.rank, p.sector, p.kick, ...p.keys].join(' '), date: '', views: 0, dur: 0, channel: '', people: [p.slug], chars: [], sector: p.sector, url: '/p/' + p.slug, extra: [p.rank, p.sector].filter(Boolean).join(' · ') });
    for (const e of ents) add({ type: 'ent', id: e.id, title: e.name, text: e.aliases.join(' '), date: '', views: 0, dur: 0, channel: '', people: [], chars: [e.id], url: '/wiki/' + e.id, extra: e.kind === 'fac' ? 'عصابة' : 'شخصية' });
    try {
      const D = JSON.parse(fs.readFileSync(path.join(PUB, 'dostour', 'data.json'), 'utf8'));
      let MF = { chap: {} }; try { MF = JSON.parse(fs.readFileSync(path.join(PUB, 'dostour', 'p', 'manifest.json'), 'utf8')); } catch {}
      const flat = b => (b || []).map(x => typeof x === 'string' ? x : [...(x.ul || []), ...(x.ol || [])].join(' ')).join(' ').replace(/\*\*/g, '');
      for (const c of D.chapters) for (const a of c.arts) add({ type: 'dostour', id: 'a' + a.n, title: `المادة ${a.n}: ${a.t}`, text: flat(a.b), date: '', views: 0, dur: 0, channel: c.title, people: [], chars: [], url: '/dostour#p' + (MF.chap?.[c.n] || 1), extra: c.title });
    } catch {}
    // الفهرس المقلوب: كلمة ← العناصر اللي فيها
    const inv = new Map();
    for (const d of docs) for (const w of new Set([...d.tt, ...d.bt])) { let s = inv.get(w); if (!s) inv.set(w, s = []); s.push(d.i); }
    const aliasMap = [];   // اسم ثاني ← الاسم الأصلي (للشخصيات والأشخاص)
    for (const e of ents) for (const a of e.aliases) if (norm(a) !== norm(e.name)) aliasMap.push({ a: norm(a), raw: a, name: e.name, ent: e.id });
    for (const p of ppl) for (const k of p.keys) if (norm(k) !== norm(p.name)) aliasMap.push({ a: norm(k), raw: k, name: p.name, person: p.slug });
    IDX = { docs, inv, vocab: [...inv.keys()], ents, ppl, aliasMap };
    builtAt = Date.now();
    return IDX;
  }
  const idx = () => (IDX && Date.now() - builtAt < 5 * 60e3 ? IDX : build());

  // كلمة من البحث ← الكلمات المطابقة في الفهرس (بالضبط، أو بداية كلمة، أو قريبة بحرف أو حرفين)
  function expand(w, I) {
    const out = new Map(), sw = stem(w);
    const put = (t, kind) => { const k = out.get(t); if (!k || rankK(kind) > rankK(k)) out.set(t, kind); };
    for (const t of I.vocab) {
      if (t === w || t === sw) put(t, 'exact');
      else if (w.length >= 3 && t.startsWith(sw)) put(t, 'prefix');
      else if (sw.length >= 5 && t.length >= 4) { const max = sw.length >= 8 ? 2 : 1; if (lev(sw, t, max) <= max) put(t, 'fuzzy'); }
    }
    return out;
  }
  const rankK = k => ({ exact: 3, prefix: 2, fuzzy: 1 }[k] || 0);

  const TYPE_W = { person: 1.6, ent: 1.5, news: 1.3, moment: 1.2, dostour: 1.1, case: 1.1, clip: 1, vod: 1, kclip: 1 };
  function run(o) {
    const I = idx();
    const q = String(o.q || '').slice(0, 80);
    let words = toks(q);
    // الاسم الثاني: إذا البحث كله اسم ثاني لشخص، نضيف الشخص نفسه
    const nq = norm(q).trim();
    const al = nq.length >= 3 ? I.aliasMap.filter(x => x.a.includes(nq) || (nq.length >= 5 && lev(nq, x.a, 2) <= 2)) : [];
    let cand = null; const why = new Map(), score = new Map(), hl = new Set();
    if (words.length) {
      for (const w of words.slice(0, 6)) {
        const ex = expand(w, I), hit = new Map();
        for (const [t, kind] of ex) for (const i of I.inv.get(t) || []) {
          const d = I.docs[i], inTitle = d.tt.has(t);
          const sc = rankK(kind) * (inTitle ? 3 : 1);
          if (!hit.has(i) || hit.get(i).sc < sc) hit.set(i, { sc, t, kind, inTitle });
        }
        for (const [t] of ex) hl.add(t);
        cand = cand ? new Map([...cand].filter(([i]) => hit.has(i)).map(([i, v]) => [i, [...v, hit.get(i)]])) : new Map([...hit].map(([i, h]) => [i, [h]]));
      }
    } else cand = new Map();
    // نتائج الاسم الثاني: كل محتوى يذكر الشخص بأي اسم من أسمائه
    for (const x of al) for (const d of I.docs) {
      const ok = x.ent ? d.chars.includes(x.ent) || (d.type === 'ent' && d.id === x.ent) : d.people.includes(x.person);
      if (!ok) continue;
      if (!cand.has(d.i)) cand.set(d.i, []);
      why.set(d.i, `يذكر «${x.name}» (اسمه الثاني «${x.raw}»)`);
      cand.get(d.i).push({ sc: 6, alias: true });
    }
    // الفلاتر
    let list = [...cand.keys()].map(i => I.docs[i]);
    const T = String(o.type || ''); if (T) list = list.filter(d => T.split(',').includes(d.type));
    if (o.char) { const c = String(o.char); list = list.filter(d => d.chars.includes(c) || d.people.includes(c)); }
    if (o.sector) { const set = new Set(I.ppl.filter(p => p.sector === o.sector).map(p => p.slug)); list = list.filter(d => d.sector === o.sector || d.people.some(p => set.has(p))); }
    if (o.channel) { const c = norm(o.channel); list = list.filter(d => norm(d.channel) === c); }
    if (o.from) list = list.filter(d => d.date && d.date.slice(0, 10) >= o.from);
    if (o.to) list = list.filter(d => d.date && d.date.slice(0, 10) <= o.to);
    if (+o.minViews) list = list.filter(d => d.views >= +o.minViews);
    if (o.dur === 'short') list = list.filter(d => d.dur && d.dur <= 180);
    else if (o.dur === 'mid') list = list.filter(d => d.dur > 180 && d.dur < 900);
    else if (o.dur === 'long') list = list.filter(d => d.dur >= 900);
    // الدرجة وسبب الظهور
    for (const d of list) {
      const hs = cand.get(d.i) || [];
      let s = hs.reduce((a, h) => a + h.sc, 0) * (TYPE_W[d.type] || 1);
      if (d.nt === nq) s += 20; else if (nq && d.nt.startsWith(nq)) s += 8;
      score.set(d.i, s);
      if (!why.has(d.i)) {
        const w = hs.filter(h => !h.alias);
        const fz = w.find(h => h.kind === 'fuzzy'), inT = w.every(h => h.inTitle);
        why.set(d.i, fz ? `كلمة قريبة من بحثك: «${fz.t}»` : inT ? 'الكلمة في العنوان' : d.type === 'dostour' ? 'الكلمة في نص المادة' : d.type === 'news' ? 'الكلمة في نص الخبر' : d.type === 'person' || d.type === 'ent' ? 'اسم ثاني أو رتبة أو قطاع' : 'الكلمة في القناة أو الوصف');
      }
    }
    const S = o.sort || 'rel';
    list.sort(S === 'new' ? (a, b) => (b.date || '').localeCompare(a.date || '') : S === 'old' ? (a, b) => (a.date || '9').localeCompare(b.date || '9') : S === 'views' ? (a, b) => b.views - a.views : (a, b) => score.get(b.i) - score.get(a.i) || (b.date || '').localeCompare(a.date || ''));
    const counts = {}; for (const d of list) counts[d.type] = (counts[d.type] || 0) + 1;
    const off = Math.max(0, +o.offset || 0), lim = Math.min(60, Math.max(1, +o.limit || 24));
    const vids = new Map(portal.rawVideos().map(v => [v.id, v]));
    const items = list.slice(off, off + lim).map(d => ({ type: d.type, id: d.id, title: d.title, url: d.url, date: d.date || '', views: d.views, dur: d.dur, channel: d.channel, thumb: d.thumb || '', extra: d.extra || '', why: why.get(d.i), snip: snip(d, [...hl]), ...(d.type === 'clip' ? { v: pubVid(vids.get(d.id)) } : {}) }));
    return { q, total: list.length, counts, offset: off, items, hl: [...hl].slice(0, 40), alias: al.slice(0, 3).map(x => ({ raw: x.raw, name: x.name })) };
  }
  let pubVid = v => v;
  function snip(d, hl) {
    if (!d.text || d.type === 'clip' || d.type === 'person' || d.type === 'ent') return '';
    const n = norm(d.text); let at = -1;
    for (const t of hl) { const k = n.indexOf(t); if (k >= 0 && (at < 0 || k < at)) at = k; }
    if (at < 0) return '';
    const a = Math.max(0, at - 50);
    return (a ? '…' : '') + d.text.slice(a, at + 110).trim() + (at + 110 < d.text.length ? '…' : '');
  }
  // اقتراحات فورية وأنت تكتب
  function suggest(q) {
    const I = idx(), nq = norm(q).trim(); if (nq.length < 2) return [];
    const pick = I.docs.filter(d => ['person', 'ent', 'dostour', 'news', 'moment'].includes(d.type) && (d.nt.includes(nq) || d.bt.has(nq) && d.type !== 'dostour'));
    const al = I.aliasMap.filter(x => x.a.includes(nq)).map(x => ({ type: x.person ? 'person' : 'ent', title: x.name, sub: `اسمه الثاني: ${x.raw}`, q: x.raw }));
    const chans = [...new Set(I.docs.filter(d => d.type === 'clip' && norm(d.channel).includes(nq)).map(d => d.channel))].slice(0, 3).map(c => ({ type: 'channel', title: c, sub: 'قناة', q: c }));
    const rank = d => (d.nt.startsWith(nq) ? 0 : 1) + ({ person: 0, ent: .1, moment: .3, news: .4, dostour: .5 }[d.type] || 1);
    const seen = new Set(), uniq = x => { const k = x.type + '|' + x.title; if (seen.has(k)) return false; seen.add(k); return true; };
    return [...al.filter(uniq), ...pick.sort((a, b) => rank(a) - rank(b)).slice(0, 8).map(d => ({ type: d.type, title: d.title, sub: d.extra || '', url: d.url })), ...chans].filter(uniq).slice(0, 9);
  }
  // خيارات الفلاتر (من البيانات الحقيقية)
  function facets() {
    const I = idx(), ch = {};
    for (const d of I.docs) if ((d.type === 'clip' || d.type === 'vod' || d.type === 'kclip') && d.channel) ch[d.channel] = (ch[d.channel] || 0) + 1;
    return {
      chars: [...I.ppl.map(p => ({ id: p.slug, name: p.name, g: p.sector })), ...I.ents.map(e => ({ id: e.id, name: e.name, g: e.kind === 'fac' ? 'العصابات' : 'شخصيات الموسوعة' }))],
      sectors: [...new Set(I.ppl.map(p => p.sector))],
      channels: Object.entries(ch).sort((a, b) => b[1] - a[1]).slice(0, 80).map(([n, c]) => ({ name: n, n: c })),
    };
  }
  return { run, suggest, facets, setPub: f => { pubVid = f; }, rebuild: () => { IDX = null; } };
};
