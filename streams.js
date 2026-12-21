// أرشيف البثوث التفاعلي: فصول لكل بث (من الإدارة)، علامات تلقائية للحظات المهمة، فلاتر، وترجمة نصية لو انضافت
// العلامات التلقائية من أشياء حقيقية بس: ريلز انقطعت من نفس البث، لحظات «من كل الزوايا» تسجلت منه، ومراحل الأحداث المتزامنة معه
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

module.exports = function streams({ db, save, ar, sec, evx, DATA_DIR, cutOf = () => null }) {
  db.vodMeta ??= {};   // uuid → { chapters: [{id, t, title, ents}], subs }
  const SDIR = path.join(DATA_DIR, 'subs'); fs.mkdirSync(SDIR, { recursive: true });
  const clean = (s, n = 200) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, n);
  const okU = u => /^[0-9a-f-]{36}$/.test(u || '');
  const vod = u => { const v = db.kickVods?.[u]; return v && v.status === 'saved' && !v.hidden ? v : null; };
  const dur = v => +v.duration || 0;
  // الستريمر ← الشخص وقطاعه (من قوائم القطاعات)
  function personOf(slug) {
    const s = String(slug || '').toLowerCase();
    for (const x of db.sectors || []) for (const m of x.members || []) if (String(m.slug).toLowerCase() === s) return { key: 'p:' + m.slug, name: m.name, sector: x.name, rank: m.rank || '' };
    return null;
  }
  function markers(u) {
    const v = vod(u); if (!v) return [];
    const a = Date.parse(v.date), D = dur(v), out = [];
    if (!isFinite(a) || !D) return out;
    const inside = s => s >= 0 && s <= D;
    for (const k of Object.values(db.kickClips || {})) {
      if (k.status !== 'ready' || k.hidden || String(k.slug).toLowerCase() !== String(v.slug).toLowerCase()) continue;
      const c = cutOf('k:' + k.id), exact = c && c.vod === u;   // البصمة تعطينا الثانية بالضبط
      const s = exact ? c.t : Math.round((Date.parse(k.created) - a) / 1000 - (+k.duration || 30)); if (!inside(s)) continue;
      out.push({ t: s, kind: 'reel', title: k.title, why: `ريل قصّه ${k.by || 'متابع'} من نفس البث` + (exact ? ' (الوقت من بصمة الفيديو)' : ''), url: '/r/' + k.id, approx: !exact });
    }
    for (const m of Object.values(db.moments || {})) {
      if (m.status !== 'published') continue;
      const ang = (m.angles || []).find(x => String(x.slug).toLowerCase() === String(v.slug).toLowerCase()); if (!ang) continue;
      const s = Math.round((Date.parse(m.at) - a) / 1000); if (!inside(s)) continue;
      out.push({ t: s, kind: 'moment', title: m.title, why: `لحظة تسجّلت من ${(m.angles || []).length} بثوث بنفس الوقت`, url: '/m/' + m.id, approx: false });
    }
    for (const e of evx.list()) {
      const f = evx.one(e.id); if (!f) continue;
      const it = f.items.find(x => x.type === 'vod' && x.id === u); if (!it) continue;
      for (const sy of it.sync || []) { const st = f.stages.find(x => x.id === sy.stage); out.push({ t: sy.sec, kind: 'event', title: `${e.title}: ${st ? st.title : ''}`, why: 'مرحلة من حدث متزامنة مع وقت البث', url: '/e/' + e.id + '#st-' + sy.stage, approx: false }); }
    }
    return out.sort((x, y) => x.t - y.t);
  }
  function chapters(u) {
    const U = ar.universe();
    const D = +(db.kickVods?.[u]?.duration) || Infinity;
    return ((db.vodMeta[u] || {}).chapters || []).filter(c => c.t <= D).slice().sort((a, b) => a.t - b.t).map(c => ({ id: c.id, t: c.t, title: c.title, people: (c.ents || []).map(k => U.get(k)).filter(Boolean).map(x => ({ key: x.key, name: x.name, url: x.url })) }));
  }
  function card(v) {
    const p = personOf(v.slug), meta = db.vodMeta[v.uuid] || {};
    return { uuid: v.uuid, slug: v.slug, name: v.name, title: v.title, date: v.date, duration: dur(v), kickViews: +v.kickViews || 0, person: p, chN: (meta.chapters || []).length, subs: !!meta.subs };
  }
  function list(q = {}) {
    let L = Object.values(db.kickVods || {}).filter(v => v.status === 'saved' && !v.hidden).map(card);
    const all = L;
    if (q.ch) L = L.filter(v => v.slug === q.ch);
    if (q.sector) L = L.filter(v => v.person?.sector === q.sector);
    if (/^\d{4}-\d{2}-\d{2}$/.test(q.from || '')) L = L.filter(v => v.date.slice(0, 10) >= q.from);
    if (/^\d{4}-\d{2}-\d{2}$/.test(q.to || '')) L = L.filter(v => v.date.slice(0, 10) <= q.to);
    if (q.len === 's') L = L.filter(v => v.duration < 3600); else if (q.len === 'm') L = L.filter(v => v.duration >= 3600 && v.duration < 3 * 3600); else if (q.len === 'l') L = L.filter(v => v.duration >= 3 * 3600);
    if (q.q) { const n = String(q.q).toLowerCase(); L = L.filter(v => (v.title + ' ' + v.name).toLowerCase().includes(n)); }
    const S = { old: (a, b) => a.date.localeCompare(b.date), long: (a, b) => b.duration - a.duration, views: (a, b) => b.kickViews - a.kickViews };
    L.sort(S[q.sort] || ((a, b) => b.date.localeCompare(a.date)));
    return { total: L.length, items: L.slice(0, 200), channels: [...new Map(all.map(v => [v.slug, { slug: v.slug, name: v.name }])).values()], sectors: [...new Set(all.map(v => v.person?.sector).filter(Boolean))] };
  }
  function one(u) {
    const v = vod(u); if (!v) return null;
    const events = evx.list().filter(e => { const f = evx.one(e.id); return f && f.items.some(x => x.type === 'vod' && x.id === u); }).map(e => ({ id: e.id, title: e.title, date: e.date }));
    const more = Object.values(db.kickVods).filter(x => x.status === 'saved' && !x.hidden && x.uuid !== u && x.slug === v.slug).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6).map(card);
    return { ...card(v), chapters: chapters(u), markers: markers(u), events, more };
  }
  // ترجمة: نقبل SRT أو VTT ونحفظها VTT
  function toVtt(txt) {
    let s = String(txt || '').replace(/\r/g, '').trim(); if (!s) return '';
    if (!/^WEBVTT/.test(s)) s = 'WEBVTT\n\n' + s.replace(/^\d+\n(?=\d{2}:\d{2})/gm, '').replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
    return s.replace(/<(?!\/?[biuc]\b|v\s)[^>]*>/g, '').slice(0, 2e6);
  }
  function serveSub(res, name) {
    const m = /^([0-9a-f-]{36})\.vtt$/.exec(name); if (!m || !vod(m[1]) || !(db.vodMeta[m[1]] || {}).subs) { res.writeHead(404); return res.end(); }
    fs.readFile(path.join(SDIR, m[1] + '.vtt'), (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'Content-Type': 'text/vtt; charset=utf-8', 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' }); res.end(b); });
  }
  function admin(route, b, send, res) {
    const r = x => send(res, x.error ? 400 : 200, x);
    if (route === 'vd-list') return r({ items: Object.values(db.kickVods || {}).filter(v => v.status === 'saved').sort((a, b) => b.date.localeCompare(a.date)).map(v => ({ uuid: v.uuid, name: v.name, title: v.title, date: v.date, duration: dur(v), chN: ((db.vodMeta[v.uuid] || {}).chapters || []).length, subs: !!(db.vodMeta[v.uuid] || {}).subs })) });
    if (route === 'vd-get') { if (!okU(b.uuid) || !vod(b.uuid)) return r({ error: 'مو موجود' }); const m = db.vodMeta[b.uuid] || {}; return r({ ...one(b.uuid), raw: m.chapters || [] }); }
    if (route === 'vd-ch-save') {
      const v = okU(b.uuid) && vod(b.uuid); if (!v) return r({ error: 'مو موجود' });
      const t = Math.round(+b.t); if (!(t >= 0 && t <= dur(v))) return r({ error: 'الوقت لازم يكون داخل مدة البث' });
      const title = clean(b.title, 120); if (title.length < 2) return r({ error: 'اكتب عنوان الفصل' });
      const U = ar.universe(), m = db.vodMeta[b.uuid] ??= { chapters: [] }; m.chapters ??= [];
      let c = b.cid ? m.chapters.find(x => x.id === b.cid) : null; if (!c) { c = { id: crypto.randomBytes(4).toString('hex') }; m.chapters.push(c); }
      Object.assign(c, { t, title, ents: [...new Set((b.ents || []).filter(k => U.has(k)))].slice(0, 12) }); ar.audit('فصل بث', `${v.name}: ${title}`); save(); return r({ ok: true });
    }
    if (route === 'vd-ch-delete') { const m = db.vodMeta[b.uuid]; if (!m) return r({ error: 'مو موجود' }); m.chapters = (m.chapters || []).filter(c => c.id !== b.cid); save(); return r({ ok: true }); }
    if (route === 'vd-subs') {
      const v = okU(b.uuid) && vod(b.uuid); if (!v) return r({ error: 'مو موجود' });
      const m = db.vodMeta[b.uuid] ??= { chapters: [] }, f = path.join(SDIR, b.uuid + '.vtt');
      if (!String(b.text || '').trim()) { try { fs.rmSync(f, { force: true }); } catch {} m.subs = false; save(); return r({ ok: true, removed: true }); }
      const vt = toVtt(b.text); if (!/-->/.test(vt)) return r({ error: 'الملف مو ترجمة صحيحة (SRT أو VTT)' });
      fs.writeFileSync(f, vt); m.subs = true; ar.audit('ترجمة بث', v.name); save(); return r({ ok: true });
    }
    return false;
  }
  return { list, one, admin, serveSub };
};
