// حقيقة أم إشاعة + وثائقيات البلدة
// القاعدة: ما ينعرض شي كحقيقة بدون مصدر، والإدارة تراجع كل شي قبل النشر. الأجزاء اللي ما لها مصدر تنعرض «بدون مصدر» ولا تنكتب كأنها صارت
'use strict';
const crypto = require('node:crypto');

module.exports = function truth({ db, save, ar, rawVideos, kickClips, mentions, ents }) {
  db.claims ??= [];     // الأخبار المفحوصة
  db.factReqs ??= [];   // طلبات التحقق والبلاغات من الزوار
  db.docs ??= [];       // الوثائقيات
  const id = () => crypto.randomBytes(5).toString('hex');
  const now = () => new Date().toISOString();
  const clean = (s, n = 300) => String(s ?? '').replace(/[<>]/g, '').trim().slice(0, n);
  const okDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d : '';

  // ---- المقاطع: رابط يوتيوب أو رقمه، أو ريل من الموقع /r/<id> ----
  function clipIds(v) {
    const lines = Array.isArray(v) ? v : String(v || '').split(/[\n,]+/);
    const out = [];
    for (let l of lines) {
      l = String(l).trim(); if (!l) continue;
      let m = l.match(/\/r\/([\w-]{3,40})/); if (m) { out.push('k:' + m[1]); continue; }
      if (/^k:[\w-]{3,40}$/.test(l)) { out.push(l); continue; }
      m = l.match(/(?:v=|youtu\.be\/|shorts\/|live\/)([\w-]{11})/) || l.match(/^([\w-]{11})$/); if (m) out.push(m[1]);
    }
    return [...new Set(out)].slice(0, 30);
  }
  function clipInfo(cid) {
    if (cid.startsWith('k:')) { const k = kickClips()?.[cid.slice(2)]; return k && k.status === 'ready' && !k.hidden ? { id: cid, title: k.title, url: '/r/' + cid.slice(2), thumb: '/kclip/' + cid.slice(2) + '.jpg', ch: k.name || 'Kick', t: k.created || null } : null; }
    const v = db.videos[cid]; return v && !v.hidden ? { id: cid, title: v.title, url: '/v/' + cid, thumb: v.thumb, ch: v.channelTitle || '', t: v.publishedAt || null, views: v.views || 0 } : null;
  }
  const clips = ids => (ids || []).map(clipInfo).filter(Boolean);
  const keys = (v, U) => [...new Set((Array.isArray(v) ? v : String(v || '').split(',')).map(x => String(x).trim()).filter(k => U.has(k)))].slice(0, 30);
  const who = (ks, U) => ks.map(k => U.get(k)).filter(Boolean).map(u => ({ key: u.key, name: u.name, url: u.url }));

  // ================= حقيقة أم إشاعة =================
  const ST = { confirmed: 'مؤكد', unconfirmed: 'غير مؤكد', false: 'خاطئ', checking: 'قيد التحقق', incomplete: 'معلومات ناقصة' };
  function pubClaim(c, U = ar.universe(), full = false) {
    const o = { id: c.id, title: c.title, status: c.status, label: ST[c.status], reason: c.reason, checkedAt: c.checkedAt, created: c.created, people: who(c.ents || [], U), srcN: c.sources.length, clipN: (c.clips || []).length };
    if (full) Object.assign(o, { claim: c.claim, sources: c.sources, clips: clips(c.clips), history: (c.history || []).map(h => ({ at: h.at, status: h.status, label: ST[h.status], reason: h.reason })) });
    return o;
  }
  function claims(q = {}) {
    const U = ar.universe(); let L = db.claims.filter(c => c.published);
    if (ST[q.status]) L = L.filter(c => c.status === q.status);
    const counts = Object.fromEntries(Object.keys(ST).map(k => [k, db.claims.filter(c => c.published && c.status === k).length]));
    return { items: L.sort((a, b) => (b.checkedAt || '').localeCompare(a.checkedAt || '')).slice(0, 200).map(c => pubClaim(c, U)), counts, types: ST };
  }
  function claim(cid) { const c = db.claims.find(x => x.id === cid && x.published); return c ? pubClaim(c, ar.universe(), true) : null; }
  function claimSave(b) {
    const U = ar.universe(), ex = b.id ? db.claims.find(x => x.id === b.id) : null;
    const title = clean(b.title, 160), text = clean(b.claim, 1500), status = ST[b.status] ? b.status : 'checking', reason = clean(b.reason, 1500);
    if (title.length < 4) return { error: 'اكتب الخبر اللي نتحقق منه' };
    const src = ar.sources(b.sources), cl = clipIds(b.clips).filter(c => clipInfo(c));
    if ((status === 'confirmed' || status === 'false') && !src.length && !cl.length) return { error: 'التصنيف «مؤكد» أو «خاطئ» لازم له مصدر أو مقطع واحد على الأقل' };
    if (b.published && !reason) return { error: 'قبل النشر اكتب سبب التصنيف' };
    const c = ex || { id: id(), created: now(), history: [] };
    const changed = !ex || ex.status !== status || ex.reason !== reason;
    Object.assign(c, { title, claim: text, status, reason, sources: src, clips: cl, ents: keys(b.ents, U), published: !!b.published });
    if (changed) { c.checkedAt = now(); c.history.unshift({ at: c.checkedAt, status, reason }); c.history.length = Math.min(c.history.length, 50); }
    if (!ex) db.claims.unshift(c);
    if (b.fromReq) { const r = db.factReqs.find(x => x.id === b.fromReq); if (r) { r.status = 'done'; r.claim = c.id; } }
    ar.audit(ex ? 'تعديل خبر (حقيقة أم إشاعة)' : 'إضافة خبر (حقيقة أم إشاعة)', `${title}: ${ST[status]}${c.published ? ' — منشور' : ''}`); save();
    return { ok: true, id: c.id };
  }
  function claimDelete(b) { const c = db.claims.find(x => x.id === b.id); if (!c) return { error: 'مو موجود' }; db.claims = db.claims.filter(x => x.id !== b.id); ar.audit('حذف خبر (حقيقة أم إشاعة)', c.title); save(); return { ok: true }; }
  // طلبات الزوار: تحقق من خبر، أو بلاغ إن معلومة غلط
  const reqHits = new Map();
  function request(ip, b) {
    const k = String(ip), h = (reqHits.get(k) || []).filter(t => Date.now() - t < 3600e3);
    if (h.length >= 4) return { error: 'وصلت الحد، جرّب بعد ساعة' };
    const kind = ['report', 'remove'].includes(b.kind) ? b.kind : 'check', text = clean(b.text, 800), link = clean(b.link, 400);
    if (text.length < 8) return { error: 'اكتب التفاصيل (٨ أحرف على الأقل)' };
    if (link && !/^https:\/\/\S+$/.test(link)) return { error: 'الرابط لازم يبدأ بـ https' };
    let target = '';
    if (kind !== 'check') { target = clean(b.target, 200); if (!/^\/[\w\-/#?=&%.]*$/.test(target)) target = ''; }
    h.push(Date.now()); reqHits.set(k, h);
    if (db.factReqs.filter(r => r.status === 'new').length >= 500) return { error: 'الطلبات كثيرة الحين، جرّب بعدين' };
    db.factReqs.unshift({ id: id(), kind, text, link, target, at: now(), status: 'new' }); db.factReqs.length = Math.min(db.factReqs.length, 1000); save();
    return { ok: true };
  }

  // ================= وثائقيات البلدة =================
  const CAT = { crime: 'جرائم وقضايا', sector: 'القطاعات', gang: 'العصابات', event: 'أحداث كبرى', person: 'شخصيات', other: 'أخرى' };
  function chaptersOf(d) {
    // الفصول اللي لها تاريخ تترتب زمنياً، واللي بدون تاريخ تبقى بمكانها
    const dated = d.chapters.filter(c => c.date).sort((a, b) => a.date.localeCompare(b.date)); let i = 0;
    return d.chapters.map(c => c.date ? dated[i++] : c);
  }
  function pubDoc(d, U = ar.universe(), full = false) {
    const ch = chaptersOf(d), allClips = [...new Set(ch.flatMap(c => c.clips || []))], cover = d.cover || allClips.find(c => clipInfo(c)) || '';
    const dates = ch.map(c => c.date).filter(Boolean).sort();
    const o = { id: d.id, title: d.title, cat: d.cat, catLabel: CAT[d.cat], summary: d.summary, cover: cover ? clipInfo(cover)?.thumb || '' : '', chN: ch.length, gapN: ch.filter(c => c.gap).length, from: dates[0] || null, to: dates.at(-1) || null, updated: d.updated };
    if (full) {
      const ek = new Set([...(d.ents || []), ...ch.flatMap(c => c.ents || [])]);
      o.people = who([...ek], U);
      o.chapters = ch.map(c => ({ id: c.id, title: c.title, date: c.date, gap: !!c.gap, text: c.text, sources: c.sources, clips: clips(c.clips), people: who(c.ents || [], U) }));
      o.related = db.docs.filter(x => x.published && x.id !== d.id).map(x => ({ x, s: (x.cat === d.cat ? 1 : 0) + [...new Set([...(x.ents || []), ...x.chapters.flatMap(c => c.ents || [])])].filter(k => ek.has(k)).length * 2 })).filter(r => r.s).sort((a, b) => b.s - a.s).slice(0, 4).map(r => pubDoc(r.x, U));
    }
    return o;
  }
  function docs(q = {}) {
    const U = ar.universe(); let L = db.docs.filter(d => d.published);
    if (CAT[q.cat]) L = L.filter(d => d.cat === q.cat);
    return { items: L.sort((a, b) => (b.updated || '').localeCompare(a.updated || '')).map(d => pubDoc(d, U)), cats: CAT, counts: Object.fromEntries(Object.keys(CAT).map(k => [k, db.docs.filter(d => d.published && d.cat === k).length])) };
  }
  function doc(did) { const d = db.docs.find(x => x.id === did && x.published); return d ? pubDoc(d, ar.universe(), true) : null; }
  function docSave(b) {
    const U = ar.universe(), ex = b.id ? db.docs.find(x => x.id === b.id) : null;
    const title = clean(b.title, 140); if (title.length < 3) return { error: 'اكتب عنوان الوثائقي' };
    const d = ex || { id: id(), chapters: [], created: now() };
    const cv = clipIds(b.cover)[0] || '';
    Object.assign(d, { title, cat: CAT[b.cat] ? b.cat : 'other', summary: clean(b.summary, 800), ents: keys(b.ents, U), cover: cv && clipInfo(cv) ? cv : '', updated: now() });
    if (b.published && !d.chapters.length) return { error: 'ضيف فصل واحد على الأقل قبل النشر' };
    if (b.published && d.chapters.every(c => c.gap)) return { error: 'كل الفصول بدون مصادر، ما ينفع ينتشر' };
    d.published = !!b.published;
    if (!ex) db.docs.unshift(d);
    ar.audit(ex ? 'تعديل وثائقي' : 'إضافة وثائقي', title + (d.published ? ' — منشور' : '')); save();
    return { ok: true, id: d.id };
  }
  function chapterSave(b) {
    const U = ar.universe(), d = db.docs.find(x => x.id === b.doc); if (!d) return { error: 'الوثائقي مو موجود' };
    const ex = b.id ? d.chapters.find(c => c.id === b.id) : null;
    const title = clean(b.title, 140); if (title.length < 2) return { error: 'اكتب عنوان الفصل' };
    const src = ar.sources(b.sources), cl = clipIds(b.clips).filter(c => clipInfo(c)), text = clean(b.text, 3000), gap = !!b.gap;
    // فصل فيه وصف لازم له مصدر أو مقطع. اللي ما له مصدر يصير «فجوة» وينعرض واضح إنه بدون مصدر
    if (!gap && !src.length && !cl.length) return { error: 'هالفصل ما له مصدر ولا مقطع. ضيف مصدر، أو علّمه «بدون مصدر» عشان ينعرض للزوار إنه غير موثق' };
    const c = ex || { id: id() };
    Object.assign(c, { title, date: okDate(b.date), text, sources: src, clips: cl, ents: keys(b.ents, U), gap: gap && !src.length && !cl.length });
    if (!ex) { const at = Math.max(0, Math.min(d.chapters.length, +b.at || d.chapters.length)); d.chapters.splice(at, 0, c); }
    d.updated = now(); ar.audit(ex ? 'تعديل فصل' : 'إضافة فصل', `${d.title}: ${title}`); save();
    return { ok: true, id: c.id };
  }
  function chapterDelete(b) {
    const d = db.docs.find(x => x.id === b.doc), c = d?.chapters.find(x => x.id === b.id); if (!c) return { error: 'مو موجود' };
    d.chapters = d.chapters.filter(x => x.id !== b.id); if (!d.chapters.length) d.published = false;
    d.updated = now(); ar.audit('حذف فصل', `${d.title}: ${c.title}`); save(); return { ok: true };
  }
  function chapterMove(b) {
    const d = db.docs.find(x => x.id === b.doc), i = d?.chapters.findIndex(x => x.id === b.id); if (!d || i < 0) return { error: 'مو موجود' };
    const j = i + (b.dir === 'up' ? -1 : 1); if (j < 0 || j >= d.chapters.length) return { ok: true };
    [d.chapters[i], d.chapters[j]] = [d.chapters[j], d.chapters[i]]; save(); return { ok: true };
  }
  function docDelete(b) { const d = db.docs.find(x => x.id === b.id); if (!d) return { error: 'مو موجود' }; db.docs = db.docs.filter(x => x.id !== b.id); ar.audit('حذف وثائقي', d.title); save(); return { ok: true }; }

  // ---- اللوحة ----
  function admin(route, body, send, res) {
    const r = x => send(res, x.error ? 400 : 200, x);
    if (route === 'tr-claims') { const U = ar.universe(); return send(res, 200, { items: db.claims.map(c => ({ ...pubClaim(c, U, true), published: c.published, ents: c.ents || [], clipIds: c.clips || [] })), types: ST, reqs: db.factReqs.filter(x => x.status === 'new').slice(0, 100), reqDone: db.factReqs.filter(x => x.status !== 'new').length }); }
    if (route === 'tr-claim-save') return r(claimSave(body));
    if (route === 'tr-claim-delete') return r(claimDelete(body));
    if (route === 'tr-req-set') { const q = db.factReqs.find(x => x.id === body.id); if (!q) return r({ error: 'مو موجود' }); q.status = body.status === 'dismissed' ? 'dismissed' : 'done'; save(); return r({ ok: true }); }
    if (route === 'tr-docs') { const U = ar.universe(); return send(res, 200, { items: db.docs.map(d => ({ ...pubDoc(d, U, true), published: d.published, ents: d.ents || [], coverId: d.cover || '', raw: d.chapters.map(c => ({ ...c })) })), cats: CAT }); }
    if (route === 'tr-doc-save') return r(docSave(body));
    if (route === 'tr-doc-delete') return r(docDelete(body));
    if (route === 'tr-ch-save') return r(chapterSave(body));
    if (route === 'tr-ch-delete') return r(chapterDelete(body));
    if (route === 'tr-ch-move') return r(chapterMove(body));
    if (route === 'tr-clip') return send(res, 200, { items: clipIds(body.q).map(c => clipInfo(c) || { id: c, missing: true }) });
    return false;
  }
  return { claims, claim, request, docs, doc, admin, ST, CAT };
};
