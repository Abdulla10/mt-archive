// محرك إعادة بناء الأحداث: يجمع كل اللي صوّر نفس الحدث (مقاطع يوتيوب، ريلز كيك، بثوث محفوظة، لحظات من كل الزوايا)
// المحرك «يقترح» بس، مع درجة ثقة وأسبابها. ما ينربط أي مقطع بالحدث للزوار إلا بعد ما الإدارة توافق
// المزامنة الدقيقة: للبثوث المحفوظة بس، لأن عندنا وقت بداية البث بالثانية. باقي المقاطع ينكتب عليها «توقيت تقريبي»
'use strict';
const crypto = require('node:crypto');

module.exports = function events({ db, save, ar, rawVideos, mentions, ents, people, hl, publicVideo, detected, fpGroup = () => null }) {
  db.events ??= [];
  const id = () => crypto.randomBytes(5).toString('hex');
  const clean = (s, n = 300) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, n);
  const H = 3600e3, DAY = 24 * H;
  const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\u0621-\u064Aa-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const STOP = new Set('ميستري مستري تاون town mystery mt mtrp mtrd gta قراند رول بلاي rp fivem بث مباشر live الحلقه حلقه جزء part في من على الى الي عن مع و او ثم هذا هذي هذه اللي يا لا ما كل بعد قبل اقوى افضل اكثر شي جديد اول ثاني اخر مره ضد عند لين بين انا انت هو هي ليش وش كيف'.split(' '));
  const toks = s => [...new Set(norm(s).split(' ').map(w => w.replace(/^(وال|بال|ال)/, '')).filter(w => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w)))];
  const jac = (a, b) => { const A = new Set(a), B = new Set(b); if (!A.size || !B.size) return 0; let n = 0; for (const x of A) if (B.has(x)) n++; return n / (A.size + B.size - n); };
  const okRef = r => /^(y:[\w-]{11}|k:[\w-]{3,64}|v:[0-9a-f-]{36}|m:mg-[a-f0-9]{10})$/.test(r || '');
  const pct = x => Math.max(0, Math.min(100, Math.round(x)));
  const toISO = s => { if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s || '')) return null; const t = Date.parse(s + ':00+04:00'); return isFinite(t) ? new Date(t).toISOString() : null; };  // المدخل بتوقيت الإمارات

  // ---- معلومات أي مرجع (مقطع/ريل/بث/لحظة) ----
  function info(ref) {
    const [k, v] = [ref.slice(0, 1), ref.slice(2)];
    if (k === 'y') { const x = db.videos[v]; return x && !x.hidden ? { ref, type: 'clip', id: v, title: x.title, ch: x.channelTitle, t: x.publishedAt, views: x.views || 0, dur: x.duration || 0, thumb: x.thumb, url: '/v/' + v } : null; }
    if (k === 'k') { const x = db.kickClips?.[v]; return x && x.status === 'ready' && !x.hidden ? { ref, type: 'reel', id: v, title: x.title, ch: x.name, slug: x.slug, t: x.created, dur: +x.duration || 0, thumb: `/kclip/${v}.jpg`, url: '/r/' + v } : null; }
    if (k === 'v') { const x = db.kickVods?.[v]; return x && x.status === 'saved' && !x.hidden ? { ref, type: 'vod', id: v, title: x.title, ch: x.name, slug: x.slug, t: x.date, dur: +x.duration || 0, thumb: `/vod/${v}.jpg`, url: '/k/' + v } : null; }
    if (k === 'm') { const x = hl.moment(v); return x ? { ref, type: 'moment', id: v, title: x.title, ch: x.angles.map(a => a.name).join('، '), t: x.at, dur: 75, thumb: x.img || '', url: '/m/' + v, angles: x.angles.length } : null; }
    return null;
  }
  // ---- المشاركين: أسماؤهم وكلماتهم ----
  function who(keys) {
    const U = ar.universe();
    return keys.map(k => U.get(k)).filter(Boolean).map(u => ({ key: u.key, name: u.name, url: u.url, sector: u.sector || '', terms: [u.name, ...(u.aliases || [])].map(norm).filter(x => x.length >= 3) }));
  }
  function windowOf(e) {
    const ts = (e.stages || []).map(s => Date.parse(s.at)).filter(isFinite);
    if (ts.length) return { a: Math.min(...ts) - 3 * H, b: Math.max(...ts) + 3 * H, exact: true };
    const d = Date.parse((e.date || '') + 'T00:00:00+04:00'); if (!isFinite(d)) return null;
    return { a: d - 6 * H, b: d + 30 * H, exact: false };
  }
  // وين الحدث داخل البث المحفوظ (بالثانية) لكل مرحلة لها وقت
  function vodSync(e, vi) {
    const st = Date.parse(vi.t); if (!isFinite(st) || !vi.dur) return [];
    return (e.stages || []).filter(s => s.at).map(s => ({ stage: s.id, sec: Math.round((Date.parse(s.at) - st) / 1000) })).filter(x => x.sec >= 0 && x.sec <= vi.dur);
  }

  // ---- الاقتراح: نجمع المرشحين ونحسب درجة الثقة مع الأسباب ----
  function suggest(e) {
    const W = windowOf(e); if (!W) return { error: 'حط تاريخ للحدث أول' };
    const P = who(e.ents || []), T = toks([e.title, e.desc, ...(e.stages || []).map(s => s.title)].join(' '));
    const have = new Set([...(e.links || []).map(l => l.ref), ...(e.videoIds || []).map(v => 'y:' + v)]), rej = new Set(e.rejected || []);
    const det = (detected() || []).filter(d => d.status !== 'dismissed' && jac(T, toks((d.labels || []).join(' '))) > 0.2);
    const detIds = new Set(det.flatMap(d => (d.clips || []).map(c => c.id)));
    const out = [];
    const score = (ref, title, t, extra = []) => {
      if (have.has(ref) || rej.has(ref)) return;
      const why = [...extra]; let s = extra.reduce((x, r) => x + r[1], 0);
      const nt = norm(title), names = P.filter(p => p.terms.some(x => nt.includes(x)));
      if (names.length) { s += Math.min(45, 25 + 10 * (names.length - 1)); why.push(['العنوان يذكر ' + names.map(p => p.name).join(' و'), 0]); }
      const ov = T.filter(w => nt.includes(w));
      if (ov.length) { s += Math.min(30, ov.length * 12); why.push([`كلمات مشتركة مع الحدث: ${ov.slice(0, 4).join('، ')}`, 0]); }
      if (detIds.has(ref.slice(2)) || detIds.has(ref)) { s += 10; why.push(['ضمن موضوع انتشر في نفس الوقت (اكتشاف الأحداث)', 0]); }
      if (!names.length && !ov.length && !extra.some(x => x[2])) return;   // بدون أي رابط حقيقي ما نقترحه، حتى لو الوقت قريب
      if (s >= 35) out.push({ ref, conf: pct(s), why: why.map(x => x[0]) });
    };
    for (const v of rawVideos()) {
      const t = Date.parse(v.publishedAt); if (!(t >= W.a - 2 * H && t <= W.b + 5 * DAY)) continue;
      score('y:' + v.id, v.title, t, [[t <= W.b + DAY ? 'نزل بنفس يوم الحدث أو اليوم اللي بعده' : 'نزل خلال أيام من الحدث', t <= W.b + DAY ? 15 : 5]]);
    }
    for (const k of Object.values(db.kickClips || {})) {
      if (k.status !== 'ready' || k.hidden) continue;
      const t = Date.parse(k.created); if (!(t >= W.a && t <= W.b + 2 * H)) continue;
      const pl = P.some(p => p.terms.includes(norm(k.name)) || p.terms.includes(norm(k.slug)));
      score('k:' + k.id, k.title, t, [['انقطع من بث وقت الحدث', W.exact ? 25 : 15], ...(pl ? [['الستريمر من المشاركين', 20, true]] : [])]);
    }
    for (const v of Object.values(db.kickVods || {})) {
      if (v.status !== 'saved' || v.hidden) continue;
      const a = Date.parse(v.date), b = a + (+v.duration || 0) * 1000; if (!(a <= W.b && b >= W.a)) continue;
      const sync = vodSync(e, { t: v.date, dur: +v.duration || 0 }), pl = P.some(p => p.terms.includes(norm(v.name)) || p.terms.includes(norm(v.slug)));
      score('v:' + v.uuid, v.title, a, [[sync.length ? `البث كان شغّال وقت الحدث (نعرف اللحظة بالثانية في ${sync.length} مرحلة)` : 'البث كان شغّال في يوم الحدث', sync.length ? 35 : 15, sync.length > 0], ...(pl ? [['صاحب البث من المشاركين', 25, true]] : [])]);
    }
    for (const m of hl.moments()) {
      const t = Date.parse(m.at); if (!(t >= W.a && t <= W.b)) continue;
      score('m:' + m.id, m.title, t, [['لحظة من كل الزوايا تسجّلت وقت الحدث', W.exact ? 30 : 15, W.exact]]);
    }
    out.sort((a, b) => b.conf - a.conf);
    e.sugs = out.slice(0, 40); e.sugAt = new Date().toISOString(); save();
    return { ok: true, n: e.sugs.length };
  }

  // ---- المقاطع المكررة داخل الحدث (نفس المقطع منزّل أكثر من مرة) ----
  function dupGroups(items) {
    const ys = items.filter(x => x.type === 'clip'), G = [], used = new Set();
    for (let i = 0; i < ys.length; i++) {
      if (used.has(i)) continue; const g = [ys[i]]; used.add(i);
      const ti = toks(ys[i].title);
      for (let j = i + 1; j < ys.length; j++) {
        if (used.has(j)) continue; const tj = toks(ys[j].title), dd = Math.abs((ys[i].dur || 0) - (ys[j].dur || 0));
        if (norm(ys[i].title) === norm(ys[j].title) || (ys[i].dur && dd <= 2 && jac(ti, tj) >= 0.5) || jac(ti, tj) >= 0.85) { g.push(ys[j]); used.add(j); }
      }
      if (g.length > 1) G.push(g.sort((a, b) => b.views - a.views).map(x => x.ref));
    }
    // بالبصمة الرقمية: المقاطع اللي طلعت نفس المحتوى (حتى لو بعنوان ثاني) تتجمّع، والأنسب للعرض أول وحدة
    for (const x of items) {
      if (G.some(g => g.includes(x.ref))) continue;
      const fg = fpGroup(x.ref); if (!fg) continue;
      const here = items.filter(y => fg.refs.includes(y.ref) && !G.some(g => g.includes(y.ref))).map(y => y.ref);
      if (here.length > 1) G.push(here.sort((a, b) => (b === fg.primary) - (a === fg.primary)));
    }
    return G;
  }

  // ---- اللي ينعرض للزوار ----
  const isPub = e => e.published !== false && e.title;
  function card(e) {
    const L = links(e), cov = L.find(x => x.thumb);
    return { id: e.id, title: e.title, date: e.date, desc: clean(e.desc, 220), n: L.length, stages: (e.stages || []).length, thumb: cov?.thumb || '', people: who(e.ents || []).map(({ key, name, url }) => ({ key, name, url })) };
  }
  function links(e) {
    const L = [];
    for (const v of e.videoIds || []) { const i = info('y:' + v); if (i) L.push({ ...i, conf: 100, by: 'admin', stage: (e.stageOf || {})['y:' + v] || '' }); }
    for (const l of e.links || []) { if (L.some(x => x.ref === l.ref)) continue; const i = info(l.ref); if (i) L.push({ ...i, conf: l.conf, why: l.why || [], by: l.by, stage: l.stage || '' }); }
    return L.sort((a, b) => (a.t || '').localeCompare(b.t || ''));
  }
  function full(e) {
    const L = links(e), P = who(e.ents || []);
    for (const x of L) if (x.type === 'vod') x.sync = vodSync(e, x);
    const stages = (e.stages || []).slice().sort((a, b) => (a.at || '9').localeCompare(b.at || '9')).map(s => ({ id: s.id, title: s.title, at: s.at, desc: s.desc, sources: s.sources || [] }));
    return { ...card(e), desc: e.desc || '', people: P.map(({ key, name, url, sector }) => ({ key, name, url, sector })), sectors: [...new Set(P.map(p => p.sector).filter(Boolean))],
      stages, items: L.map(({ ref, type, id, title, ch, slug, t, dur, thumb, url, views, conf, why, by, stage, sync, angles }) => ({ ref, type, id, title, ch, slug, t, dur, thumb, url, views, conf, why, by, stage, sync, angles })),
      dups: dupGroups(L), sources: e.sources || [], exact: (e.stages || []).some(s => s.at) };
  }
  const list = () => db.events.filter(isPub).sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(card);
  const one = eid => { const e = db.events.find(x => x.id === eid); return e && isPub(e) ? full(e) : null; };

  // ---- اللوحة ----
  function admin(route, b, send, res) {
    const r = x => send(res, x.error ? 400 : 200, x), E = () => db.events.find(x => x.id === b.id);
    if (route === 'rx-get') { const e = E(); if (!e) return r({ error: 'مو موجود' }); return r({ ...full(e), published: e.published !== false, ents: e.ents || [], rawStages: e.stages || [], sugs: (e.sugs || []).map(s => ({ ...s, ...(info(s.ref) || { missing: true }) })), sugAt: e.sugAt || null, rejected: (e.rejected || []).length, detected: (detected() || []).filter(d => d.status !== 'dismissed').slice(0, 20).map(d => ({ id: d.id, label: d.label, n: d.n, found: d.found })) }); }
    if (route === 'rx-meta') { const e = E(); if (!e) return r({ error: 'مو موجود' }); const U = ar.universe(); e.ents = [...new Set((b.ents || []).filter(k => U.has(k)))].slice(0, 30); e.sources = ar.sources(b.sources); e.published = !!b.published; ar.audit('تعديل حدث', e.title); save(); return r({ ok: true }); }
    if (route === 'rx-stage-save') {
      const e = E(); if (!e) return r({ error: 'مو موجود' }); const t = clean(b.title, 120); if (t.length < 2) return r({ error: 'اكتب عنوان المرحلة' });
      const at = b.at ? toISO(b.at) : null; if (b.at && !at) return r({ error: 'الوقت غلط' });
      e.stages ??= []; let s = b.sid ? e.stages.find(x => x.id === b.sid) : null; if (!s) { s = { id: id() }; e.stages.push(s); }
      Object.assign(s, { title: t, at, desc: clean(b.desc, 1500), sources: ar.sources(b.sources) }); ar.audit('مرحلة حدث', `${e.title}: ${t}`); save(); return r({ ok: true });
    }
    if (route === 'rx-stage-delete') { const e = E(); if (!e) return r({ error: 'مو موجود' }); e.stages = (e.stages || []).filter(s => s.id !== b.sid); for (const l of e.links || []) if (l.stage === b.sid) l.stage = ''; save(); return r({ ok: true }); }
    if (route === 'rx-suggest') { const e = E(); if (!e) return r({ error: 'مو موجود' }); return r(suggest(e)); }
    if (route === 'rx-accept') {
      const e = E(); if (!e || !okRef(b.ref) || !info(b.ref)) return r({ error: 'مو موجود' });
      const sg = (e.sugs || []).find(s => s.ref === b.ref); e.links ??= [];
      if (!e.links.some(l => l.ref === b.ref)) e.links.push({ ref: b.ref, conf: sg ? sg.conf : 100, why: sg ? sg.why : [], by: sg ? 'auto' : 'admin', stage: '' });
      e.sugs = (e.sugs || []).filter(s => s.ref !== b.ref); ar.audit('ربط مقطع بحدث', `${e.title}: ${info(b.ref).title}`); save(); return r({ ok: true });
    }
    if (route === 'rx-reject') { const e = E(); if (!e) return r({ error: 'مو موجود' }); e.rejected = [...new Set([...(e.rejected || []), b.ref])].slice(-500); e.sugs = (e.sugs || []).filter(s => s.ref !== b.ref); save(); return r({ ok: true }); }
    if (route === 'rx-unlink') { const e = E(); if (!e) return r({ error: 'مو موجود' }); e.links = (e.links || []).filter(l => l.ref !== b.ref); if (b.ref.startsWith('y:')) e.videoIds = (e.videoIds || []).filter(v => 'y:' + v !== b.ref); ar.audit('فك مقطع من حدث', e.title); save(); return r({ ok: true }); }
    if (route === 'rx-link-stage') { const e = E(); if (!e) return r({ error: 'مو موجود' }); const sid = (e.stages || []).some(s => s.id === b.sid) ? b.sid : ''; const l = (e.links || []).find(x => x.ref === b.ref); if (l) l.stage = sid; else if (b.ref.startsWith('y:')) { e.stageOf ??= {}; e.stageOf[b.ref] = sid; } save(); return r({ ok: true }); }
    if (route === 'rx-add-ref') { const e = E(); if (!e) return r({ error: 'مو موجود' }); const ref = String(b.ref || '').trim(); if (!okRef(ref) || !info(ref)) return r({ error: 'ما لقينا هالمقطع في الموقع' }); e.links ??= []; if (!e.links.some(l => l.ref === ref)) e.links.push({ ref, conf: 100, why: [], by: 'admin', stage: '' }); save(); return r({ ok: true }); }
    if (route === 'rx-from-detected') {
      const d = (detected() || []).find(x => x.id === b.did); if (!d) return r({ error: 'مو موجود' });
      const e = { id: id(), createdAt: Date.now(), title: clean(d.label, 120), date: new Date(Date.parse(d.first || d.found) + 4 * H).toISOString().slice(0, 10), desc: '', videoIds: [], links: [], published: false, fromDetected: d.id };
      e.sugs = (d.clips || []).map(c => c.id.startsWith('k:') ? c.id : 'y:' + c.id).filter(x => info(x)).map(ref => ({ ref, conf: 50, why: ['من الموضوع المكتشف «' + d.label + '»'] }));
      db.events.push(e); d.status = 'approved'; ar.audit('حدث من الاكتشاف التلقائي', e.title); save(); return r({ ok: true, id: e.id });
    }
    return false;
  }
  return { list, one, admin, info };
};
