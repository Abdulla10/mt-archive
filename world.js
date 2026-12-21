// Mystery World — عالم البلدة الغامضة: آلة الزمن + مؤشر تأثير الأحداث + أماكن المدينة ثلاثية الأبعاد
// القواعد:
//  - ما ننسب معلومة حديثة لتاريخ قديم. كل شي له تاريخ سريان أو تاريخ تسجيل، واللي ما نعرفه ينكتب «غير موثّق»
//  - المدينة ثلاثية الأبعاد رمزية (تصميمنا)، مو خريطة اللعبة. مكان أي مقر ينحط بس لما ليلى أو الإدارة تحطه، مع مصدره
//  - مؤشر التأثير معادلة معلنة من أرقام حقيقية، والارتباط الزمني بين حدثين مو دليل إن الأول سبب الثاني
'use strict';
const crypto = require('node:crypto');

module.exports = function world({ db, save, log, ar, ins, evx, portal, auth, actor = () => '' }) {
  db.world ??= {};
  const W = db.world;
  W.places ??= [];        // أماكن المدينة
  W.links ??= [];         // روابط موثّقة بين الأحداث (تضيفها الإدارة)
  W.hist ??= [];          // سجل التغييرات التاريخي (ما ينمسح، بس ينضاف له وينصحح)
  W.vh ??= {};            // مشاهدات مقاطع الأحداث يوم بيوم (عشان نحسب النمو)
  W.evPlace ??= {};       // حدث → مكان
  W.review ??= {};        // ملاحظات مراجعة مؤشر التأثير
  W.ext ??= {};           // external_id للأماكن من ليلى
  const id = () => crypto.randomBytes(5).toString('hex');
  const nowISO = () => new Date().toISOString();
  const clean = (s, n = 300) => String(s ?? '').replace(/[<>\u0000-\u001F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const DAY = 864e5, TZ = 4 * 3600e3;
  const okDay = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && isFinite(Date.parse(d + 'T00:00:00Z')) ? d : '';
  const dayOf = t => new Date((typeof t === 'number' ? t : Date.parse(t)) + TZ).toISOString().slice(0, 10);
  const endOf = d => Date.parse(d + 'T23:59:59.999+04:00');
  const startOf = d => Date.parse(d + 'T00:00:00+04:00');
  const today = () => dayOf(Date.now());
  const urlOk = u => /^https:\/\/[^\s<>"]{4,400}$/.test(u || '') || /^\/[\w\-/#?=&%.]{1,200}$/.test(u || '');

  // ================= سجل التغييرات التاريخي =================
  // كل تغيير: القيمة السابقة، الجديدة، تاريخ السريان، تاريخ التسجيل، المصدر، حالة التحقق، وسجل التصحيحات
  function hist(e) {
    const h = { id: id(), ent: e.ent, key: e.key, name: clean(e.name, 80), field: e.field, prev: e.prev ?? null, next: e.next ?? null,
      effective: okDay(e.effective) || '', exact: !!e.exact, recorded: nowISO(), source: (e.source || []).filter(s => urlOk(s.url)).slice(0, 6),
      verified: ['confirmed', 'unconfirmed', 'rejected'].includes(e.verified) ? e.verified : 'unconfirmed', by: e.by || actor() || 'النظام', corrections: [] };
    W.hist.unshift(h); if (W.hist.length > 20000) W.hist.length = 20000;
    return h;
  }
  // تصحيح سطر في السجل: القيمة القديمة تنحفظ في «التصحيحات» وما تنمسح
  function histCorrect(b) {
    const h = W.hist.find(x => x.id === b.id); if (!h) return { error: 'مو موجود' };
    const ch = {};
    if (b.effective !== undefined) { const d = okDay(b.effective); if (b.effective && !d) return { error: 'التاريخ غلط' }; if (d !== h.effective) ch.effective = [h.effective, d]; }
    if (b.verified && b.verified !== h.verified) { if (!['confirmed', 'unconfirmed', 'rejected'].includes(b.verified)) return { error: 'الحالة غلط' }; ch.verified = [h.verified, b.verified]; }
    if (b.source !== undefined) { const s = ar.sources(b.source); ch.source = [h.source, s]; }
    if (b.exact !== undefined && !!b.exact !== h.exact) ch.exact = [h.exact, !!b.exact];
    if (!Object.keys(ch).length) return { ok: true };
    if (ch.verified?.[1] === 'confirmed' && !(ch.source ? ch.source[1] : h.source).length) return { error: 'ما نأكد أي تغيير بدون مصدر' };
    h.corrections.push({ at: nowISO(), by: actor() || 'الإدارة', note: clean(b.note, 200), changes: ch });
    for (const [k, [, v]] of Object.entries(ch)) h[k] = v;
    ar.audit('تصحيح سجل تاريخي', `${h.name}: ${Object.keys(ch).join('، ')}`); save();
    return { ok: true };
  }

  // ---- قوائم القطاعات: نسجل أي تغيير فيها (بدل ما القديم يضيع) ----
  const snap = () => { const m = {}; for (const s of db.sectors || []) for (const x of s.members) m[x.slug] = { name: x.name, sector: s.name, rank: x.rank || '' }; return m; };
  if (!W.base) {
    // بداية التوثيق: أول تغيير سجّله الموقع في القوائم، أو اليوم
    const firstAuto = (db.promos || []).filter(p => p.auto && p.createdAt).map(p => p.createdAt).sort()[0];
    W.base = { at: firstAuto || nowISO(), started: nowISO() };
    W.lastSnap = snap(); save();
  }
  function watchSectors() {
    const cur = snap(), prev = W.lastSnap || {};
    let n = 0;
    for (const [slug, a] of Object.entries(cur)) {
      const b = prev[slug];
      if (!b) { hist({ ent: 'member', key: 'p:' + slug, name: a.name, field: 'join', prev: null, next: { sector: a.sector, rank: a.rank }, effective: today(), by: 'قائمة القطاع' }); n++; }
      else if (b.sector !== a.sector || b.rank !== a.rank) { hist({ ent: 'member', key: 'p:' + slug, name: a.name, field: b.sector !== a.sector ? 'transfer' : 'rank', prev: { sector: b.sector, rank: b.rank }, next: { sector: a.sector, rank: a.rank }, effective: today(), by: 'قائمة القطاع' }); n++; }
    }
    for (const [slug, b] of Object.entries(prev)) if (!cur[slug]) { hist({ ent: 'member', key: 'p:' + slug, name: b.name, field: 'leave', prev: { sector: b.sector, rank: b.rank }, next: null, effective: today(), by: 'قائمة القطاع' }); n++; }
    W.lastSnap = cur;
    if (n) { log?.(`🕰️ آلة الزمن: سجّلنا ${n} تغيير في قوائم القطاعات`); save(); }
  }

  // أعضاء القطاعات في تاريخ معيّن: نرجع من القائمة الحالية لورا ونلغي التغييرات اللي صارت بعد التاريخ
  function membersAt(d) {
    const baseDay = dayOf(W.base.at);
    if (d < baseDay) return { documented: false, since: baseDay, sectors: [] };
    const m = JSON.parse(JSON.stringify(snap()));
    const undo = [
      ...W.hist.filter(h => h.ent === 'member' && h.verified !== 'rejected' && (h.effective || dayOf(h.recorded)) > d).map(h => ({ slug: h.key.slice(2), name: h.name, prev: h.prev, at: h.recorded })),
      // التغييرات اللي سجّلها نظام الترقيات قبل ما تبدأ آلة الزمن
      ...(db.promos || []).filter(p => p.auto && p.status !== 'rejected' && p.createdAt && p.createdAt < W.base.started && dayOf(p.createdAt) > d)
        .map(p => ({ slug: p.person.slice(2), name: p.name, prev: p.type === 'join' ? null : { sector: p.fromSector || p.sector, rank: p.fromRank }, at: p.createdAt })),
    ].sort((a, b) => b.at.localeCompare(a.at));
    for (const u of undo) { if (u.prev) m[u.slug] = { name: u.name, ...u.prev }; else delete m[u.slug]; }
    const by = {};
    for (const [slug, x] of Object.entries(m)) (by[x.sector] ??= []).push({ slug, name: x.name, rank: x.rank, url: '/p/' + slug });
    return { documented: true, since: baseDay, sectors: Object.entries(by).map(([name, members]) => ({ name, members })) };
  }
  // المناصب المعروفة في تاريخ معيّن: من سجل الترقيات المعتمد (بمصادره) والملفات الموثّقة
  function positionsAt(d) {
    const U = ar.universe(), out = new Map();
    for (const p of (db.promos || []).filter(p => p.status === 'approved' && p.date && p.date <= d).sort((a, b) => a.date.localeCompare(b.date))) {
      if (['leave', 'resign', 'dismiss'].includes(p.type)) { out.delete(p.person); continue; }
      out.set(p.person, { key: p.person, name: U.get(p.person)?.name || p.name, url: U.get(p.person)?.url || '', rank: p.toRank || '', sector: p.sector || '', since: p.date, sources: p.sources || [], from: 'سجل الترقيات' });
    }
    for (const [key, dd] of Object.entries(db.dossier || {})) for (const f of dd.facts || []) {
      if (f.type !== 'position' || !f.date || f.date > d || (f.end && f.end < d) || f.status !== 'confirmed') continue;
      if (!out.has(key)) out.set(key, { key, name: U.get(key)?.name || '', url: U.get(key)?.url || '', rank: f.text, sector: '', since: f.date, sources: f.sources || [], from: 'الملف الموثّق' });
    }
    return [...out.values()].filter(x => x.name);
  }

  // ================= حالة البلدة في تاريخ =================
  const vids = () => portal.rawVideos();
  function coverage() {
    const V = vids().map(v => Date.parse(v.publishedAt)).filter(isFinite).sort((a, b) => a - b);
    const vods = Object.values(db.kickVods || {}).filter(v => v.status === 'saved' && !v.hidden).map(v => Date.parse(v.date)).filter(isFinite).sort((a, b) => a - b);
    const news = (db.news || []).map(n => Date.parse(n.date)).filter(isFinite).sort((a, b) => a - b);
    return { first: V[0] ? dayOf(V[0]) : null, last: today(), clipsFrom: V[0] ? dayOf(V[0]) : null, vodsFrom: vods[0] ? dayOf(vods[0]) : null, newsFrom: news[0] ? dayOf(news[0]) : null, membersFrom: dayOf(W.base.at) };
  }
  const SCALE = { day: 1, week: 7, month: 30 };
  function at(d, scale) {
    if (!SCALE[scale]) scale = 'week';
    d = okDay(d) || today(); if (d > today()) d = today();
    const span = SCALE[scale] || 7, b = endOf(d), a = b - span * DAY;
    const inWin = t => { const x = Date.parse(t); return x > a && x <= b; };
    const V = vids(), U = ar.universe();
    const winV = V.filter(v => inWin(v.publishedAt));
    const upTo = V.filter(v => Date.parse(v.publishedAt) <= b);
    // الشخصيات النشطة: اللي انذكرت في مقاطع الفترة
    const base = ins.baseData?.() || null;
    let active = [];
    if (base) active = base.E.map(e => ({ e, n: (base.hits.get(e.key) || []).filter(v => v.t > a && v.t <= b).length })).filter(x => x.n).sort((x, y) => y.n - x.n).slice(0, 24)
      .map(({ e, n }) => ({ key: e.key, name: e.name, url: e.url, kind: e.kind, sector: e.sector || '', clips: n }));
    const vods = Object.values(db.kickVods || {}).filter(v => v.status === 'saved' && !v.hidden && inWin(v.date)).sort((x, y) => (y.date || '').localeCompare(x.date || ''))
      .slice(0, 12).map(v => ({ uuid: v.uuid, title: v.title, name: v.name, slug: v.slug, date: v.date, duration: +v.duration || 0 }));
    const news = (db.news || []).filter(n => inWin(n.date)).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 20).map(n => ({ id: n.id, title: n.title, date: n.date, place: n.ing?.place || '' }));
    const evs = (evx.list() || []).filter(e => e.date && e.date <= d && e.date > dayOf(a)).map(e => ({ ...e, place: W.evPlace[e.id] || '' }));
    const rels = (db.rels || []).filter(r => r.since && r.since <= d && (!r.until || r.until >= d)).map(r => ({ a: U.get(r.a)?.name || '', b: U.get(r.b)?.name || '', aUrl: U.get(r.a)?.url, bUrl: U.get(r.b)?.url, type: r.type, ok: !!r.ok, since: r.since, until: r.until || '', sources: r.sources || [] })).filter(r => r.a && r.b);
    const undated = (db.rels || []).filter(r => !r.since).length;
    const places = W.places.filter(p => p.status !== 'hidden' && (!p.since || p.since <= d) && (!p.until || p.until >= d)).map(pubPlace);
    const ch = new Set(upTo.map(v => v.channelId || v.channelTitle));
    // المشاهدات التاريخية: بس إذا عندنا لقطة محفوظة لذاك اليوم (المشاهدات الحالية مو نفس مشاهدات ذاك اليوم)
    const oh = db.obsHist?.[d];
    return {
      date: d, scale, span, today: today(), coverage: coverage(),
      members: membersAt(d), positions: positionsAt(d), active, news, events: evs, rels, undatedRels: undated, places,
      clips: winV.sort((x, y) => (y.views || 0) - (x.views || 0)).slice(0, 12).map(v => ({ id: v.id, title: v.title, ch: v.channelTitle, thumb: v.thumb, publishedAt: v.publishedAt, views: v.views || 0 })),
      vods,
      stats: { clipsUpTo: upTo.length, channelsUpTo: ch.size, clipsInWindow: winV.length, newsUpTo: (db.news || []).filter(n => Date.parse(n.date) <= b).length, vodsUpTo: Object.values(db.kickVods || {}).filter(v => v.status === 'saved' && !v.hidden && Date.parse(v.date) <= b).length, viewsSnap: oh ? (oh.views ?? oh.v ?? null) : null },
    };
  }
  // مقارنة تاريخين
  function diff(a, b) {
    a = okDay(a); b = okDay(b); if (!a || !b) return { error: 'اختار تاريخين' };
    if (a > b) [a, b] = [b, a];
    const A = at(a, 'day'), B = at(b, 'day');
    const flat = M => new Map(M.sectors.flatMap(s => s.members.map(m => [m.slug, { ...m, sector: s.name }])));
    const ma = flat(A.members), mb = flat(B.members), members = [];
    if (A.members.documented && B.members.documented) {
      for (const [k, x] of mb) { const y = ma.get(k); if (!y) members.push({ type: 'join', name: x.name, url: x.url, to: x }); else if (y.rank !== x.rank || y.sector !== x.sector) members.push({ type: y.sector !== x.sector ? 'transfer' : 'rank', name: x.name, url: x.url, from: y, to: x }); }
      for (const [k, y] of ma) if (!mb.has(k)) members.push({ type: 'leave', name: y.name, url: y.url, from: y });
    }
    const pa = new Map(A.positions.map(p => [p.key, p])), positions = [];
    for (const p of B.positions) { const o = pa.get(p.key); if (!o || o.rank !== p.rank) positions.push({ name: p.name, url: p.url, from: o?.rank || '', to: p.rank, since: p.since, sources: p.sources }); }
    const ta = endOf(a), tb = endOf(b), between = t => { const x = Date.parse(t); return x > ta && x <= tb; };
    const V = vids();
    const evs = (evx.list() || []).filter(e => e.date > a && e.date <= b);
    const rels = (db.rels || []).filter(r => r.since && r.since > a && r.since <= b);
    const U = ar.universe();
    return {
      a, b, membersDocumented: A.members.documented && B.members.documented, membersFrom: A.coverage.membersFrom,
      members, positions,
      events: evs, news: (db.news || []).filter(n => between(n.date)).sort((x, y) => y.date.localeCompare(x.date)).slice(0, 30).map(n => ({ id: n.id, title: n.title, date: n.date })),
      rels: rels.map(r => ({ a: U.get(r.a)?.name || '', b: U.get(r.b)?.name || '', type: r.type, since: r.since, ok: !!r.ok })),
      places: { added: B.places.filter(p => !A.places.some(q => q.id === p.id)), removed: A.places.filter(p => !B.places.some(q => q.id === p.id)) },
      stats: { a: A.stats, b: B.stats, clipsBetween: V.filter(v => between(v.publishedAt)).length },
    };
  }
  // التقويم: كم شي موثّق في كل يوم من السنة
  function days(y) {
    y = /^\d{4}$/.test(y || '') ? y : today().slice(0, 4);
    const out = {}, add = (t, k) => { const d = dayOf(t); if (d.startsWith(y)) (out[d] ??= { c: 0, n: 0, e: 0, v: 0 })[k]++; };
    for (const v of vids()) if (v.publishedAt) add(v.publishedAt, 'c');
    for (const n of db.news || []) if (n.date) add(n.date, 'n');
    for (const e of evx.list() || []) if (e.date) { const d = e.date; if (d.startsWith(y)) (out[d] ??= { c: 0, n: 0, e: 0, v: 0 }).e++; }
    for (const v of Object.values(db.kickVods || {})) if (v.status === 'saved' && !v.hidden && v.date) add(v.date, 'v');
    return { year: y, days: out };
  }

  // ================= الأماكن =================
  const KIND = { hq: 'مقر قطاع', hospital: 'مستشفى', court: 'محكمة', police: 'مركز شرطة', gov: 'مبنى حكومي', gang: 'منطقة عصابة', public: 'مكان عام', other: 'مكان' };
  const LOT = /^([A-Ja-j])(10|[1-9])$/;
  // المدينة مقسومة شبكة ١٠×١٠ (أعمدة A إلى J وصفوف 1 إلى 10). كل خانة ١٠ وحدات
  const lotToXZ = l => { const m = LOT.exec(l || ''); if (!m) return null; return { x: (m[1].toUpperCase().charCodeAt(0) - 65) * 10 + 5, z: (+m[2] - 1) * 10 + 5 }; };
  const xzToLot = (x, z) => String.fromCharCode(65 + Math.min(9, Math.max(0, Math.floor(x / 10)))) + (Math.min(9, Math.max(0, Math.floor(z / 10))) + 1);
  const pubPlace = p => ({ id: p.id, name: p.name, kind: p.kind, kindName: KIND[p.kind] || 'مكان', sector: p.sector || '', x: p.x, z: p.z, lot: xzToLot(p.x, p.z), desc: p.desc || '', sources: p.sources || [], status: p.status, by: p.by, since: p.since || '', until: p.until || '', updated: p.updated });
  function placeSave(b, by) {
    const name = clean(b.name, 60); if (name.length < 2) return { error: 'اكتب اسم المكان' };
    let x = +b.x, z = +b.z;
    if (b.lot) { const xz = lotToXZ(String(b.lot).trim()); if (!xz) return { error: 'الخانة لازم تكون مثل C4 (حرف من A إلى J ورقم من 1 إلى 10)' }; ({ x, z } = xz); }
    if (!isFinite(x) || !isFinite(z) || x < 0 || x > 100 || z < 0 || z > 100) return { error: 'المكان لازم يكون بين 0 و 100 (أو خانة مثل C4)' };
    const src = (b.sources ? ar.sources(b.sources) : []).concat(urlOk(b.source_url) ? [{ label: clean(b.source_label || 'المصدر', 60), url: b.source_url }] : []).slice(0, 6);
    const ex = b.id ? W.places.find(p => p.id === b.id) : null;
    const status = b.status === 'confirmed' ? (src.length ? 'confirmed' : null) : b.status === 'hidden' ? 'hidden' : 'unconfirmed';
    if (!status) return { error: 'المكان المؤكد لازم يكون له مصدر' };
    const p = { name, kind: KIND[b.kind] ? b.kind : 'other', sector: clean(b.sector, 40), x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10, desc: clean(b.desc, 500), sources: src, status, since: okDay(b.since), until: okDay(b.until), updated: nowISO() };
    if (ex) {
      const prev = { x: ex.x, z: ex.z, name: ex.name, kind: ex.kind, status: ex.status };
      Object.assign(ex, p);
      if (prev.x !== p.x || prev.z !== p.z || prev.name !== p.name || prev.status !== p.status) hist({ ent: 'place', key: ex.id, name: p.name, field: 'update', prev, next: { x: p.x, z: p.z, name: p.name, kind: p.kind, status: p.status }, effective: p.since || today(), source: src, verified: p.status === 'confirmed' ? 'confirmed' : 'unconfirmed', by });
    } else {
      const np = { id: id(), ...p, by, created: nowISO() }; W.places.push(np);
      hist({ ent: 'place', key: np.id, name: p.name, field: 'add', prev: null, next: { x: p.x, z: p.z, kind: p.kind, sector: p.sector }, effective: p.since || today(), source: src, verified: p.status === 'confirmed' ? 'confirmed' : 'unconfirmed', by });
      if (b.external_id) W.ext[clean(b.external_id, 120)] = np.id;
      b.id = np.id;
    }
    if (b.event_id && db.events?.some(e => e.id === b.event_id)) W.evPlace[b.event_id] = b.id;
    save(); return { ok: true, id: b.id };
  }
  function placeDelete(pid) {
    const p = W.places.find(x => x.id === pid); if (!p) return { error: 'مو موجود' };
    W.places = W.places.filter(x => x.id !== pid);
    for (const [e, v] of Object.entries(W.evPlace)) if (v === pid) delete W.evPlace[e];
    hist({ ent: 'place', key: pid, name: p.name, field: 'remove', prev: { x: p.x, z: p.z, kind: p.kind }, next: null, effective: today(), verified: 'confirmed' });
    ar.audit('حذف مكان', p.name); save(); return { ok: true };
  }
  // ليلى: POST /api/places/ingest بنفس مفتاح الأخبار
  async function ingestPlace(req, res, ip, { send, readBody }) {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST فقط' });
    const code = auth(req, ip); if (code !== 200) return send(res, code, { error: code === 429 ? 'محاولات كثيرة غلط' : 'unauthorized' });
    let b; try { b = await readBody(req); } catch { return send(res, 413, { error: 'الطلب كبير' }); }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return send(res, 400, { error: 'لازم JSON' });
    const ext = clean(b.external_id, 120);
    const body = { name: b.name, kind: b.kind, sector: b.sector, lot: b.lot, x: b.x, z: b.z, desc: b.description ?? b.desc, source_url: b.source_url, since: b.since, event_id: b.event_id, external_id: ext, status: 'unconfirmed' };
    const upd = !!(ext && W.ext[ext] && W.places.some(p => p.id === W.ext[ext]));
    if (upd) body.id = W.ext[ext];          // نفس المكان: تحديث بدل نسخة ثانية
    const r = placeSave(body, 'ليلى');
    if (r.error) return send(res, 400, r);
    log?.(`📍 مكان ${upd ? 'تحدّث' : 'جديد'} من ليلى: ${clean(b.name, 60)}`);
    return send(res, upd ? 200 : 201, { ok: true, id: r.id, updated: upd, url: `https://ghamida.my/world?p=${r.id}` });
  }

  // ================= مؤشر تأثير الأحداث =================
  const FORMULA = {
    text: 'المؤشر (٠–١٠٠) = متوسط موزون للعناصر المتوفرة بس: انتشار المقاطع ٢٠٪، نمو المشاهدات ١٥٪، المصادر المستقلة ٢٠٪، حجم النشاط الإعلامي ٢٠٪، التغييرات الموثّقة ٢٥٪. العنصر اللي ما له بيانات ينشال وتتوزع نسبته على الباقي.',
    parts: [
      ['clips', 'انتشار المقاطع', 20, 'كل مقطع أو ريل أو بث مربوط بالحدث = ١٠ نقاط (أقصى ١٠٠)'],
      ['growth', 'نمو المشاهدات', 15, 'نسبة زيادة مشاهدات مقاطع الحدث من أول قياس محفوظ (أقصى ١٠٠). تحتاج يومين قياس على الأقل'],
      ['sources', 'المصادر المستقلة', 20, 'كل قناة أو ستريمر مختلف = ٢٠ نقطة (أقصى ١٠٠)'],
      ['activity', 'حجم النشاط الإعلامي', 20, 'مقاطع الأرشيف اللي ذكرت أشخاص الحدث خلال ٧ أيام بعده: كل مقطع = ٥ نقاط (أقصى ١٠٠)'],
      ['changes', 'التغييرات الموثّقة', 25, 'تغييرات مناصب معتمدة لأشخاص الحدث خلال ٣٠ يوم بعده + روابط موثّقة لأحداث لاحقة: كل وحدة = ٢٥ نقطة (أقصى ١٠٠)'],
    ],
    note: 'الانتشار الإعلامي (أول ٤ عناصر) يقيس كم انتشر الحدث، و«الأثر داخل القصة» (العنصر الأخير) يقيس التغييرات الموثّقة اللي صارت بعده. وقوع حدث بعد حدث ثاني مو دليل إن الأول سبب الثاني.',
  };
  function trackViews() {
    const d = today(), want = new Set();
    for (const e of db.events || []) { for (const v of e.videoIds || []) want.add(v); for (const l of e.links || []) if (String(l.ref).startsWith('y:')) want.add(l.ref.slice(2)); }
    for (const v of want) { const x = db.videos?.[v]; if (!x) continue; const h = W.vh[v] ??= {}; h[d] = x.views || 0; const ks = Object.keys(h).sort(); for (const k of ks.slice(0, Math.max(0, ks.length - 90))) delete h[k]; }
    for (const v of Object.keys(W.vh)) if (!want.has(v)) delete W.vh[v];
  }
  function impactOf(full) {
    const items = full.items || [], keys = (full.people || []).map(p => p.key), d = full.date;
    const C = items.length, K = new Set(items.map(x => x.ch).filter(Boolean)).size;
    const V = items.filter(x => x.type === 'clip').reduce((s, x) => s + (x.views || 0), 0);
    // النمو: من أقدم قياس محفوظ لين اليوم
    let g0 = 0, g1 = 0, days = 0;
    for (const x of items.filter(x => x.type === 'clip')) { const h = W.vh[x.id]; if (!h) continue; const ks = Object.keys(h).sort(); if (ks.length < 2) continue; g0 += h[ks[0]]; g1 += h[ks.at(-1)]; days = Math.max(days, (Date.parse(ks.at(-1)) - Date.parse(ks[0])) / DAY); }
    const growth = g0 > 0 && days >= 1 ? (g1 - g0) / g0 * 100 : null;
    // قبل وبعد: مقاطع الأرشيف اللي ذكرت أشخاص الحدث
    let before = 0, after = 0;
    const base = ins.baseData?.();
    if (base && d && keys.length) {
      const t0 = startOf(d), seen = new Set();
      for (const k of keys) for (const v of base.hits.get(k) || []) { if (seen.has(v.id)) continue; seen.add(v.id); if (v.t >= t0 - 7 * DAY && v.t < t0) before++; else if (v.t >= t0 && v.t < t0 + 8 * DAY) after++; }
    }
    const changes = d ? (db.promos || []).filter(p => p.status === 'approved' && keys.includes(p.person) && p.date >= d && p.date <= dayOf(startOf(d) + 30 * DAY)).map(p => ({ name: p.name, type: p.type, fromRank: p.fromRank, toRank: p.toRank, date: p.date, sources: p.sources })) : [];
    const docLinks = W.links.filter(l => l.a === full.id && l.status === 'approved');
    const S = {
      clips: Math.min(100, C * 10),
      growth: growth === null ? null : Math.min(100, Math.max(0, Math.round(growth))),
      sources: Math.min(100, K * 20),
      activity: base && keys.length ? Math.min(100, after * 5) : null,
      changes: Math.min(100, (changes.length + docLinks.length) * 25),
    };
    let sw = 0, ss = 0, mw = 0, ms = 0;
    for (const [k, , w] of FORMULA.parts) { if (S[k] === null) continue; sw += w; ss += w * S[k]; if (k !== 'changes') { mw += w; ms += w * S[k]; } }
    return {
      score: sw ? Math.round(ss / sw) : 0, media: mw ? Math.round(ms / mw) : 0, story: S.changes, parts: S,
      raw: { clips: C, sources: K, views: V, growth: growth === null ? null : Math.round(growth * 10) / 10, growthDays: Math.round(days), before, after, changes, docLinks: docLinks.length },
      review: W.review[full.id] || null,
    };
  }
  const RT = { led_to: 'أدّى إلى', continues: 'تكملة لـ', response: 'ردّ على', related: 'مرتبط بـ' };
  let impCache = null, impAt = 0;
  function impact() {
    if (impCache && Date.now() - impAt < 3 * 60e3) return impCache;
    const L = (evx.list() || []).map(c => evx.one(c.id)).filter(Boolean);
    const nodes = L.map(e => ({ id: e.id, title: e.title, date: e.date, thumb: e.thumb, people: e.people.map(p => ({ key: p.key, name: p.name, url: p.url, sector: p.sector || '' })), sectors: e.sectors || [], place: W.evPlace[e.id] || '', ...impactOf(e) }))
      .filter(n => !n.review?.hidden);
    const byId = new Map(nodes.map(n => [n.id, n]));
    const edges = W.links.filter(l => l.status === 'approved' && byId.has(l.a) && byId.has(l.b)).map(l => ({ id: l.id, a: l.a, b: l.b, type: l.type, typeName: RT[l.type], conf: l.conf, note: l.note, sources: l.sources, documented: true }));
    // اقتراحات: نفس الأشخاص خلال ٤٥ يوم. مكتوب عليها إنها مو دليل سببية
    for (const x of nodes) for (const y of nodes) {
      if (x.id === y.id || !x.date || !y.date || y.date <= x.date) continue;
      const gap = (Date.parse(y.date) - Date.parse(x.date)) / DAY; if (gap > 45) continue;
      const shared = x.people.filter(p => y.people.some(q => q.key === p.key));
      if (!shared.length || edges.some(e => (e.a === x.id && e.b === y.id) || (e.a === y.id && e.b === x.id))) continue;
      edges.push({ id: 's-' + x.id + '-' + y.id, a: x.id, b: y.id, type: 'related', typeName: 'نفس الأشخاص', conf: Math.min(80, 25 + shared.length * 15 + (gap <= 7 ? 10 : 0)), documented: false,
        note: `نفس الأشخاص (${shared.map(p => p.name).join('، ')}) بعد ${Math.round(gap)} يوم. هذا ارتباط بالأشخاص والوقت بس، مو دليل إن الأول سبب الثاني`, sources: [], shared: shared.map(p => p.name) });
    }
    impCache = { nodes, edges, formula: FORMULA, types: RT, at: nowISO() }; impAt = Date.now();
    return impCache;
  }
  function linkSave(b) {
    const ids = new Set((db.events || []).map(e => e.id));
    if (!ids.has(b.a) || !ids.has(b.b) || b.a === b.b) return { error: 'اختار حدثين مختلفين' };
    if (!RT[b.type]) return { error: 'اختار نوع الرابط' };
    const ea = db.events.find(e => e.id === b.a), eb = db.events.find(e => e.id === b.b);
    if (b.type !== 'related' && ea.date && eb.date && eb.date < ea.date) return { error: 'الحدث الثاني قبل الأول بالتاريخ، فما يصير «' + RT[b.type] + '». اعكسهم أو اختار «مرتبط بـ»' };
    const src = ar.sources(b.sources); if (!src.length) return { error: 'الرابط بين حدثين لازم يكون له دليل (مصدر)' };
    const ex = b.id ? W.links.find(l => l.id === b.id) : null;
    const l = { a: b.a, b: b.b, type: b.type, conf: Math.max(0, Math.min(100, +b.conf || 50)), note: clean(b.note, 300), sources: src, status: 'approved', updated: nowISO(), by: actor() };
    if (ex) { hist({ ent: 'link', key: ex.id, name: 'رابط بين حدثين', field: 'update', prev: { type: ex.type, conf: ex.conf }, next: { type: l.type, conf: l.conf }, source: src, verified: 'confirmed', effective: today() }); Object.assign(ex, l); }
    else { const nl = { id: id(), ...l }; W.links.push(nl); hist({ ent: 'link', key: nl.id, name: 'رابط بين حدثين', field: 'add', next: { a: l.a, b: l.b, type: l.type }, source: src, verified: 'confirmed', effective: today() }); }
    impCache = null; ar.audit('رابط بين حدثين', `${RT[b.type]}`); save(); return { ok: true };
  }

  // ---- تشغيل دوري ----
  const tick = () => { try { watchSectors(); trackViews(); save(); } catch (e) { log?.('⚠️ آلة الزمن: ' + e.message); } };
  setTimeout(tick, 45e3).unref?.();
  setInterval(tick, 30 * 60e3).unref?.();

  // ---- أداء: نقيس وقت كل طلب ثقيل ----
  const perf = {};
  const timed = (k, f) => { const t = Date.now(); try { return f(); } finally { const ms = Date.now() - t; const p = perf[k] ??= { n: 0, ms: 0, max: 0 }; p.n++; p.ms += ms; p.max = Math.max(p.max, ms); } };
  const cacheMap = new Map();
  const cached = (k, ms, f) => { const c = cacheMap.get(k); if (c && Date.now() - c.t < ms) return c.v; const v = f(); cacheMap.set(k, { t: Date.now(), v }); if (cacheMap.size > 300) cacheMap.delete(cacheMap.keys().next().value); return v; };

  // ================= الطلبات العامة =================
  function api(p, q, send, res) {
    const ok = (x, age = 60) => send(res, x.error ? 400 : 200, x, undefined, { 'Cache-Control': `public, max-age=${age}` });
    if (p === '/api/world/at') return ok(timed('at', () => cached('at|' + q.get('d') + '|' + q.get('s'), 60e3, () => at(q.get('d'), q.get('s')))));
    if (p === '/api/world/diff') return ok(timed('diff', () => cached('df|' + q.get('a') + '|' + q.get('b'), 60e3, () => diff(q.get('a'), q.get('b')))));
    if (p === '/api/world/days') return ok(timed('days', () => cached('dy|' + q.get('y'), 10 * 60e3, () => days(q.get('y')))), 600);
    if (p === '/api/world/impact') return ok(timed('impact', impact), 120);
    if (p === '/api/world/places') return ok({ places: W.places.filter(x => x.status !== 'hidden').map(pubPlace), kinds: KIND, grid: { cols: 'ABCDEFGHIJ', rows: 10, cell: 10 }, evPlace: W.evPlace }, 60);
    if (p === '/api/world/meta') return ok({ coverage: coverage(), formula: FORMULA, kinds: KIND, linkTypes: RT, sectors: (db.sectors || []).map(s => s.name) }, 300);
    return false;
  }

  // ================= اللوحة =================
  function admin(route, b, send, res) {
    const r = x => send(res, x.error ? 400 : 200, x);
    if (route === 'wd-places') return r({ items: W.places.map(pubPlace), kinds: KIND, events: (db.events || []).map(e => ({ id: e.id, title: e.title, date: e.date })), evPlace: W.evPlace });
    if (route === 'wd-place-save') { const x = placeSave(b, actor() || 'الإدارة'); if (!x.error) ar.audit('حفظ مكان', clean(b.name, 60)); return r(x); }
    if (route === 'wd-place-delete') return r(placeDelete(b.id));
    if (route === 'wd-ev-place') { if (!(db.events || []).some(e => e.id === b.event)) return r({ error: 'الحدث مو موجود' }); if (b.place && !W.places.some(p => p.id === b.place)) return r({ error: 'المكان مو موجود' }); if (b.place) W.evPlace[b.event] = b.place; else delete W.evPlace[b.event]; impCache = null; save(); return r({ ok: true }); }
    if (route === 'wd-hist') { const q = String(b.q || ''); return r({ items: W.hist.filter(h => !q || h.name.includes(q) || h.field.includes(q)).slice(0, 200), base: W.base }); }
    if (route === 'wd-hist-correct') return r(histCorrect(b));
    if (route === 'wd-links') return r({ items: W.links, types: RT, events: (db.events || []).map(e => ({ id: e.id, title: e.title, date: e.date })) });
    if (route === 'wd-link-save') return r(linkSave(b));
    if (route === 'wd-link-delete') { const l = W.links.find(x => x.id === b.id); if (!l) return r({ error: 'مو موجود' }); W.links = W.links.filter(x => x.id !== b.id); hist({ ent: 'link', key: l.id, name: 'رابط بين حدثين', field: 'remove', prev: { a: l.a, b: l.b, type: l.type }, verified: 'confirmed', effective: today() }); impCache = null; save(); return r({ ok: true }); }
    if (route === 'wd-impact') { impCache = null; return r(impact()); }
    if (route === 'wd-review') { if (!(db.events || []).some(e => e.id === b.id)) return r({ error: 'مو موجود' }); W.review[b.id] = { note: clean(b.note, 300), hidden: !!b.hidden, by: actor(), at: nowISO() }; impCache = null; ar.audit('مراجعة مؤشر تأثير', clean(b.note, 80)); save(); return r({ ok: true }); }
    if (route === 'wd-perf') return r({ perf, places: W.places.length, hist: W.hist.length, links: W.links.length, tracked: Object.keys(W.vh).length, base: W.base });
    return false;
  }
  return { api, admin, ingestPlace, impact, at, diff, days, coverage, KIND, lotToXZ, xzToLot };
};
