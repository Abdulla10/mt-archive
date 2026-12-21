// الأرشيف الموثّق: ملف كل شخصية، سجل الترقيات والتعيينات، وشبكة العلاقات
// القاعدة: ما ينعرض شي كحقيقة إلا إذا له مصدر وصاحب الموقع اعتمده. الباقي ينعرض «غير مؤكد» أو ما ينعرض
'use strict';
const crypto = require('node:crypto');

module.exports = function archive({ db, save, log, people, ents, rawVideos, mentions, actor = () => '' }) {
  db.dossier ??= {};     // key → { facts: [...], updated }
  db.promos ??= [];      // سجل الترقيات
  db.rels ??= [];        // العلاقات
  db.auditLog ??= [];    // سجل تعديلات الإدارة
  const id = () => crypto.randomBytes(5).toString('hex');
  const now = () => new Date().toISOString();
  const clean = (s, n = 300) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, n);
  const okDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : '';
  // المصادر: «العنوان | الرابط» في كل سطر. الرابط لازم https أو رابط داخل الموقع
  function sources(v) {
    const lines = Array.isArray(v) ? v : String(v || '').split('\n');
    return lines.map(l => typeof l === 'object' ? l : (([t, u]) => ({ label: clean(u ? t : '', 120), url: clean(u || t, 400) }))(String(l).split('|').map(x => x.trim())))
      .filter(s => /^https:\/\/[^\s]+$/.test(s.url) || /^\/[\w\-/#?=&%.]*$/.test(s.url)).slice(0, 10)
      .map(s => ({ label: s.label || (s.url.startsWith('/') ? 'من الموقع' : new URL(s.url).hostname.replace(/^www\./, '')), url: s.url }));
  }
  function audit(action, detail, keys) { db.auditLog.unshift({ at: now(), action, detail: clean(detail, 300), by: actor(), ...(keys ? { keys: [].concat(keys).filter(Boolean) } : {}) }); db.auditLog.length = Math.min(db.auditLog.length, 500); }

  // ---- كل الأشخاص والجهات في مكان واحد ----
  // c1 / f2 = شخصيات وعصابات الموسوعة، p:slug = أعضاء القطاعات
  function universe() {
    const out = new Map();
    for (const { e, kind } of ents()) out.set(e.id, { key: e.id, name: e.name, kind, url: '/wiki/' + e.id, aliases: e.aliases || [] });
    for (const p of people()) out.set('p:' + p.slug, { key: 'p:' + p.slug, name: p.name, kind: 'person', url: '/p/' + p.slug, rank: p.rank, sector: p.sector, aliases: p.keys || [] });
    return out;
  }
  const okKey = (k, U = universe()) => U.has(k);

  // ================= ملف الشخصية =================
  const FACT = { history: 'تاريخه في البلدة', event: 'حدث مهم', alias: 'اسم ثاني', sector: 'انضمام لقطاع', position: 'منصب', affil: 'انتماء لجهة أو عصابة', quote: 'عبارة مشهورة', note: 'معلومة' };
  function dossier(key) {
    const U = universe(), u = U.get(key); if (!u) return null;
    const d = db.dossier[key] || { facts: [] };
    const slug = key.startsWith('p:') ? key.slice(2) : null;
    const career = db.promos.filter(p => p.status === 'approved' && p.person === key).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const rels = db.rels.filter(r => r.a === key || r.b === key).map(r => ({ ...pubRel(r, U), other: U.get(r.a === key ? r.b : r.a)?.name || '', otherUrl: U.get(r.a === key ? r.b : r.a)?.url || '' }));
    return {
      key, name: u.name, kind: u.kind, url: u.url,
      current: u.rank ? { rank: u.rank, sector: u.sector, src: 'قائمة أعضاء القطاع في الموقع' } : null,
      facts: (d.facts || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || '')),
      career: career.map(pubPromo),
      rels,
      updated: [d.updated, ...career.map(c => c.reviewedAt), ...db.rels.filter(r => r.a === key || r.b === key).map(r => r.updated)].filter(Boolean).sort().pop() || null,
      types: FACT,
    };
  }
  function factSave(b) {
    const U = universe(), key = String(b.key || '');
    if (!okKey(key, U)) return { error: 'الشخصية مو موجودة' };
    const text = clean(b.text, 600); if (text.length < 3) return { error: 'اكتب المعلومة' };
    const type = FACT[b.type] ? b.type : 'note';
    const src = sources(b.sources);
    if (type === 'quote' && !src.length) return { error: 'العبارة لازم يكون لها مصدر (المقطع اللي انقالت فيه)، عشان ما ننسب كلام لأحد بدون دليل' };
    const status = b.status === 'confirmed' && src.length ? 'confirmed' : 'unconfirmed';
    if (b.status === 'confirmed' && !src.length) return { error: 'المعلومة المؤكدة لازم يكون لها مصدر (رابط)' };
    const d = db.dossier[key] ??= { facts: [] };
    const ex = d.facts.find(f => f.id === b.id);
    const f = { id: ex?.id || id(), type, date: okDate(b.date), end: okDate(b.end), text, sources: src, status, at: ex?.at || now(), edited: ex ? now() : undefined };
    if (ex) Object.assign(ex, f); else d.facts.push(f);
    d.updated = now(); audit(ex ? 'تعديل معلومة' : 'إضافة معلومة', `${U.get(key).name}: ${text}`, key); save();
    return { ok: true };
  }
  function factDelete(b) {
    const d = db.dossier[String(b.key || '')]; if (!d) return { error: 'مو موجود' };
    const f = d.facts.find(x => x.id === b.id); if (!f) return { error: 'مو موجود' };
    d.facts = d.facts.filter(x => x.id !== b.id); d.updated = now(); audit('حذف معلومة', f.text, b.key); save(); return { ok: true };
  }

  // ================= سجل الترقيات والتعيينات =================
  const PT = { promotion: 'ترقية', appoint: 'تعيين', resign: 'استقالة', dismiss: 'إقالة', transfer: 'نقل بين القطاعات', change: 'تغيير رتبة', join: 'انضمام', leave: 'خروج من القطاع' };
  const pubPromo = p => ({ id: p.id, person: p.person, name: p.name, type: p.type, typeName: PT[p.type] || p.type, sector: p.sector, fromSector: p.fromSector || '', fromRank: p.fromRank || '', toRank: p.toRank || '', date: p.date || '', sources: p.sources || [], auto: !!p.auto, note: p.note || '' });
  // يلقط التغييرات لما تتعدل قائمة أي قطاع (من اللوحة أو من ملف الأعضاء) ويحطها «تنتظر مراجعة»
  function snapshot() { const m = {}; for (const s of db.sectors || []) for (const x of s.members) m[x.slug] = { name: x.name, sector: s.name, rank: x.rank || '' }; return m; }
  function detect(before, after) {
    const out = [];
    for (const [slug, a] of Object.entries(after)) {
      const b = before[slug];
      if (!b) out.push({ type: 'join', slug, name: a.name, sector: a.sector, toRank: a.rank });
      else if (b.sector !== a.sector) out.push({ type: 'transfer', slug, name: a.name, sector: a.sector, fromSector: b.sector, fromRank: b.rank, toRank: a.rank });
      else if (b.rank !== a.rank) out.push({ type: 'change', slug, name: a.name, sector: a.sector, fromRank: b.rank, toRank: a.rank });
    }
    for (const [slug, b] of Object.entries(before)) if (!after[slug]) out.push({ type: 'leave', slug, name: b.name, sector: b.sector, fromRank: b.rank });
    for (const c of out) db.promos.unshift({ id: id(), person: 'p:' + c.slug, name: c.name, type: c.type, sector: c.sector, fromSector: c.fromSector || '', fromRank: c.fromRank || '', toRank: c.toRank || '', date: new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10), sources: [], status: 'pending', auto: true, createdAt: now() });
    if (out.length) { db.promos.length = Math.min(db.promos.length, 3000); log(`سجل الترقيات: ${out.length} تغيير جديد ينتظر مراجعتك`); save(); }
    return out.length;
  }
  function promoSave(b) {
    const U = universe(), key = String(b.person || '');
    if (!okKey(key, U)) return { error: 'اختار الشخص' };
    const type = PT[b.type] ? b.type : null; if (!type) return { error: 'اختار نوع التغيير' };
    const src = sources(b.sources);
    const ex = db.promos.find(p => p.id === b.id);
    const approve = b.status === 'approved';
    if (approve && !src.length) return { error: 'ما نعتمد أي تغيير بدون مصدر. حط رابط يثبته' };
    const p = { person: key, name: U.get(key).name, type, sector: clean(b.sector, 40), fromSector: clean(b.fromSector, 40), fromRank: clean(b.fromRank, 40), toRank: clean(b.toRank, 40), date: okDate(b.date), note: clean(b.note, 300), sources: src, status: approve ? 'approved' : b.status === 'rejected' ? 'rejected' : 'pending' };
    if (approve) p.reviewedAt = now();
    if (ex) Object.assign(ex, p); else db.promos.unshift({ id: id(), ...p, auto: false, createdAt: now() });
    audit(approve ? 'اعتماد تغيير منصب' : 'حفظ تغيير منصب', `${p.name}: ${PT[type]} ${p.fromRank ? 'من ' + p.fromRank : ''} ${p.toRank ? 'إلى ' + p.toRank : ''}`, p.person); save();
    return { ok: true };
  }
  function promoDelete(b) { const p = db.promos.find(x => x.id === b.id); if (!p) return { error: 'مو موجود' }; db.promos = db.promos.filter(x => x.id !== b.id); audit('حذف تغيير منصب', p.name, p.person); save(); return { ok: true }; }
  function promos(q = {}) {
    let L = db.promos.filter(p => p.status === 'approved');
    if (q.person) L = L.filter(p => p.person === q.person);
    if (q.sector) L = L.filter(p => p.sector === q.sector || p.fromSector === q.sector);
    if (q.type) L = L.filter(p => p.type === q.type);
    if (okDate(q.from)) L = L.filter(p => (p.date || '') >= q.from);
    if (okDate(q.to)) L = L.filter(p => (p.date || '') <= q.to);
    if (q.rank) { const r = String(q.rank); L = L.filter(p => (p.fromRank + ' ' + p.toRank).includes(r)); }
    L = L.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const U = universe();
    return { items: L.slice(0, 300).map(p => ({ ...pubPromo(p), url: U.get(p.person)?.url || '' })), total: L.length, types: PT,
      sectors: [...new Set((db.sectors || []).map(s => s.name))], people: [...U.values()].filter(u => u.kind === 'person').map(u => ({ key: u.key, name: u.name })) };
  }

  // ================= شبكة العلاقات =================
  const RT = { ally: 'تحالف', friend: 'صداقة', dispute: 'خلاف', enemy: 'عداوة', admin: 'علاقة إدارية', member: 'انتماء' };
  const pubRel = (r, U) => ({ id: r.id, a: r.a, b: r.b, aName: U.get(r.a)?.name || '', bName: U.get(r.b)?.name || '', aUrl: U.get(r.a)?.url || '', bUrl: U.get(r.b)?.url || '', type: r.type, typeName: RT[r.type], status: r.status, since: r.since || '', until: r.until || '', note: r.note || '', sources: r.sources || [], ok: r.ok, updated: r.updated });
  function relSave(b) {
    const U = universe(), a = String(b.a || ''), c = String(b.b || '');
    if (!okKey(a, U) || !okKey(c, U) || a === c) return { error: 'اختار شخصيتين مختلفتين' };
    if (!RT[b.type]) return { error: 'اختار نوع العلاقة' };
    const src = sources(b.sources);
    const ok = !!b.ok && src.length > 0;
    if (b.ok && !src.length) return { error: 'العلاقة المؤكدة لازم يكون لها مصدر (مقطع أو بث يثبتها)' };
    const ex = db.rels.find(r => r.id === b.id);
    const r = { a, b: c, type: b.type, status: b.status === 'past' ? 'past' : 'current', since: okDate(b.since), until: okDate(b.until), note: clean(b.note, 300), sources: src, ok, updated: now() };
    if (ex) Object.assign(ex, r); else db.rels.push({ id: id(), ...r });
    audit(ex ? 'تعديل علاقة' : 'إضافة علاقة', `${U.get(a).name} ↔ ${U.get(c).name}: ${RT[b.type]}`, [a, c]); save();
    return { ok: true };
  }
  function relDelete(b) { const r = db.rels.find(x => x.id === b.id); if (!r) return { error: 'مو موجود' }; db.rels = db.rels.filter(x => x.id !== b.id); audit('حذف علاقة', r.a + ' ↔ ' + r.b, [r.a, r.b]); save(); return { ok: true }; }
  // الظهور المشترك: كم مقطع اسمين انكتبوا في نفس العنوان. مو دليل على علاقة، ينعرض منفصل وواضح
  let coCache = null, coAt = 0;
  function coAppear() {
    if (coCache && Date.now() - coAt < 10 * 60e3) return coCache;
    const list = ents().map(({ e }) => e), vids = rawVideos(), pairs = new Map();
    const hits = vids.map(v => list.filter(e => mentions(v, e)).map(e => e.id)).filter(h => h.length > 1);
    for (const h of hits) for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) { const k = [h[i], h[j]].sort().join('|'); pairs.set(k, (pairs.get(k) || 0) + 1); }
    coCache = [...pairs].filter(([, n]) => n >= 3).map(([k, n]) => { const [a, b] = k.split('|'); return { a, b, n }; }).sort((x, y) => y.n - x.n).slice(0, 80);
    coAt = Date.now(); return coCache;
  }
  function graph() {
    const U = universe();
    const rels = db.rels.map(r => pubRel(r, U)).filter(r => r.aName && r.bName);
    const co = coAppear().map(c => ({ ...c, aName: U.get(c.a)?.name || '', bName: U.get(c.b)?.name || '', aUrl: U.get(c.a)?.url, bUrl: U.get(c.b)?.url })).filter(c => c.aName && c.bName);
    const used = new Set([...rels.flatMap(r => [r.a, r.b]), ...co.flatMap(c => [c.a, c.b])]);
    return { nodes: [...used].map(k => { const u = U.get(k); return { key: k, name: u.name, kind: u.kind, url: u.url, sector: u.sector || '' }; }), rels, co, types: RT };
  }

  // ---- اللوحة ----
  function admin(route, body, send, res) {
    const r = x => send(res, x.error ? 400 : 200, x);
    if (route === 'ar-universe') return send(res, 200, { items: [...universe().values()].map(u => ({ key: u.key, name: u.name, kind: u.kind, sector: u.sector || '' })), facts: FACT, promoTypes: PT, relTypes: RT });
    if (route === 'ar-dossier') { const d = dossier(String(body.key || '')); return d ? send(res, 200, d) : send(res, 404, { error: 'مو موجود' }); }
    if (route === 'ar-fact-save') return r(factSave(body));
    if (route === 'ar-fact-delete') return r(factDelete(body));
    if (route === 'ar-promos') return send(res, 200, { pending: db.promos.filter(p => p.status === 'pending').slice(0, 100).map(p => ({ ...pubPromo(p), status: p.status })), recent: db.promos.filter(p => p.status !== 'pending').slice(0, 40).map(p => ({ ...pubPromo(p), status: p.status })) });
    if (route === 'ar-promo-save') return r(promoSave(body));
    if (route === 'ar-promo-delete') return r(promoDelete(body));
    if (route === 'ar-rels') { const U = universe(); return send(res, 200, { items: db.rels.map(x => pubRel(x, U)) }); }
    if (route === 'ar-rel-save') return r(relSave(body));
    if (route === 'ar-rel-delete') return r(relDelete(body));
    if (route === 'ar-audit') return send(res, 200, { items: db.auditLog.slice(0, 200) });
    return false;
  }
  return { dossier, promos, graph, detect, snapshot, admin, audit, universe, sources };
};
