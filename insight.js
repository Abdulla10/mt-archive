// مؤشر النفوذ (الانتشار الإعلامي للشخصيات في الأرشيف) + اكتشاف الأحداث المهمة
// كل الأرقام من المقاطع الحقيقية في الأرشيف. المؤشر يقيس الانتشار، مو القوة داخل اللعبة
'use strict';
const crypto = require('node:crypto');

module.exports = function insight({ db, save, log, rawVideos, ents, mentions, people, kickClips }) {
  db.inflSnap ??= {};   // يوم → { key: إجمالي مشاهدات كل مقاطعه } (عشان نحسب نمو المشاهدات مع الوقت)
  // الأحداث المكتشفة لها قائمة خاصة (db.detected)، مو نفس «الأحداث الكبيرة» اللي يكتبها صاحب الموقع (db.events)
  db.detected ??= [];
  if (Array.isArray(db.events) && db.events.some(e => e && (e.topic || e.status))) {
    db.detected.push(...db.events.filter(e => e && (e.topic || e.status)));
    db.events = db.events.filter(e => !(e && (e.topic || e.status)));
    save();
  }
  const DAY = 864e5;
  const dayOf = t => new Date(t + 4 * 3600e3).toISOString().slice(0, 10);
  const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/عبد\s+/g, 'عبد');

  // ---- مين يذكره كل مقطع ----
  let cache = null, cacheAt = 0;
  function base() {
    if (cache && Date.now() - cacheAt < 5 * 60e3) return cache;
    const E = ents().map(({ e, kind }) => ({ key: e.id, name: e.name, kind, url: '/wiki/' + e.id, test: v => mentions(v, e) }));
    for (const p of people()) {
      const ks = p.keys.map(norm).filter(Boolean); if (!ks.length) continue;
      E.push({ key: 'p:' + p.slug, name: p.name, kind: 'person', url: '/p/' + p.slug, sector: p.sector, test: v => { const t = norm(v.title); return ks.some(k => t.includes(k)); } });
    }
    const vids = rawVideos().map(v => ({ id: v.id, title: v.title, ch: v.channelTitle || v.channelId, views: v.views || 0, t: Date.parse(v.publishedAt) || 0, thumb: v.thumb }));
    const hits = new Map(E.map(e => [e.key, []]));
    for (const v of vids) for (const e of E) if (e.test(v)) hits.get(e.key).push(v);
    cache = { E, vids, hits }; cacheAt = Date.now();
    return cache;
  }

  // ---- المعادلة (مكتوبة للزوار في الصفحة) ----
  // النقاط = (المقاطع الجديدة × ٣) + (القنوات المختلفة × ٢) + (لوغاريتم مشاهدات المقاطع الجديدة × ٤)
  const FORMULA = 'النقاط = (عدد المقاطع الجديدة × ٣) + (عدد القنوات المختلفة اللي نزّلت عنه × ٢) + (لوغاريتم مجموع مشاهدات هالمقاطع × ٤)';
  function metrics(list, a, b) {
    const L = list.filter(v => v.t >= a && v.t < b);
    const C = L.length, K = new Set(L.map(v => v.ch)).size, V = L.reduce((s, v) => s + v.views, 0);
    return { C, K, V, score: Math.round((C * 3 + K * 2 + Math.log10(V + 1) * 4) * 10) / 10, top: L.sort((x, y) => y.views - x.views)[0] || null };
  }
  const PER = { day: 1, week: 7, month: 30 };
  function ranking(period = 'week') {
    const days = PER[period] || 7, { E, vids, hits } = base(), now = Date.now();
    const a = now - days * DAY, pa = a - days * DAY;
    const allNow = vids.filter(v => v.t >= a).length, allPrev = vids.filter(v => v.t >= pa && v.t < a).length;
    const rows = E.map(e => {
      const h = hits.get(e.key), cur = metrics(h, a, now), prev = metrics(h, pa, a);
      return { key: e.key, name: e.name, kind: e.kind, url: e.url, sector: e.sector || '', cur, prev, share: allNow ? Math.round(cur.C / allNow * 1000) / 10 : 0, chans: [...new Set(h.filter(v => v.t >= a).map(v => v.ch))].slice(0, 5) };
    }).filter(r => r.cur.C || r.prev.C);
    const seen = new Set(), dupe = new Set();
    for (const r of rows) { const k = hits.get(r.key).map(v => v.id).sort().join(','); if (seen.has(k)) dupe.add(r.key); else seen.add(k); }
    const rankBy = k => { const s = rows.filter(r => !dupe.has(r.key) && r[k].C).sort((x, y) => y[k].score - x[k].score); return new Map(s.map((r, i) => [r.key, i + 1])); };
    const rc = rankBy('cur'), rp = rankBy('prev');
    // اسمين يطابقون نفس المقاطع بالضبط = ما نقدر نفرّقهم من البيانات، نعرضهم مرة وحدة
    const uniq = rows.filter(r => !dupe.has(r.key));
    const out = uniq.filter(r => r.cur.C).map(r => ({ ...r, rank: rc.get(r.key), prevRank: rp.get(r.key) || null, why: reasons(r, period) }))
      .sort((x, y) => x.rank - y.rank).slice(0, 50);
    return { period, days, formula: FORMULA, total: allNow, totalPrev: allPrev, items: out, growth: growthNote(), updated: new Date(cacheAt).toISOString() };
  }
  // أسباب تغيّر الترتيب (من الأرقام نفسها)
  function reasons(r, period) {
    const w = [], p = { day: 'أمس', week: 'الأسبوع اللي قبل', month: 'الشهر اللي قبل' }[period];
    if (r.cur.C !== r.prev.C) w.push(`المقاطع الجديدة ${r.cur.C > r.prev.C ? 'زادت' : 'نقصت'} من ${r.prev.C} إلى ${r.cur.C} مقارنة بـ${p}`);
    if (r.cur.K !== r.prev.K) w.push(`القنوات اللي نزّلت عنه ${r.cur.K > r.prev.K ? 'زادت' : 'نقصت'} من ${r.prev.K} إلى ${r.cur.K}`);
    if (r.cur.top && r.cur.top.views >= 1000) w.push(`أقوى مقطع: «${r.cur.top.title}» بـ ${r.cur.top.views.toLocaleString('en')} مشاهدة`);
    if (!r.prev.C) w.push(`ما كان له مقاطع في ${p}`);
    return w.slice(0, 3);
  }
  // نمو المشاهدات: نحتاج صور يومية لمجموع المشاهدات (نبدأ نجمعها من أول يوم يشتغل فيه المؤشر)
  function snapshot() {
    const d = dayOf(Date.now()); if (db.inflSnap[d]) return;
    const { E, hits } = base(), snap = {};
    for (const e of E) { const h = hits.get(e.key); if (h.length) snap[e.key] = h.reduce((s, v) => s + v.views, 0); }
    db.inflSnap[d] = snap;
    for (const k of Object.keys(db.inflSnap)) if (k < dayOf(Date.now() - 400 * DAY)) delete db.inflSnap[k];
    save();
  }
  function growthNote() { const n = Object.keys(db.inflSnap).length; return n >= 8 ? null : `نمو المشاهدات يحتاج أسبوع من البيانات اليومية. عندنا الحين ${n} يوم، ويكتمل بعد ${8 - n} يوم.`; }
  function viewGrowth(key) {
    const days = Object.keys(db.inflSnap).sort(); if (days.length < 2) return null;
    const last = days[days.length - 1], wk = days.filter(d => d <= dayOf(Date.parse(last) - 7 * DAY)).pop();
    if (!wk) return null;
    const a = db.inflSnap[wk][key] || 0, b = db.inflSnap[last][key] || 0;
    return { from: wk, to: last, a, b, pct: a ? Math.round((b - a) / a * 1000) / 10 : null };
  }
  // صفحة الإحصائيات التاريخية لشخصية
  function history(key) {
    const { E, hits } = base(), e = E.find(x => x.key === key); if (!e) return null;
    const h = hits.get(key), now = new Date();
    const weeks = []; for (let i = 11; i >= 0; i--) { const b = Date.now() - i * 7 * DAY, a = b - 7 * DAY, m = metrics(h, a, b); weeks.push({ end: dayOf(b), ...m, top: undefined }); }
    const months = []; for (let i = 11; i >= 0; i--) { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)), d2 = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)); const m = metrics(h, +d, +d2); months.push({ month: d.toISOString().slice(0, 7), ...m, top: undefined }); }
    const ch = {}; for (const v of h) ch[v.ch] = (ch[v.ch] || 0) + 1;
    return { key, name: e.name, kind: e.kind, url: e.url, total: h.length, views: h.reduce((s, v) => s + v.views, 0), first: h.length ? new Date(Math.min(...h.map(v => v.t))).toISOString() : null,
      weeks, months, channels: Object.entries(ch).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, n]) => ({ name, n })),
      top: h.slice().sort((a, b) => b.views - a.views).slice(0, 6).map(v => ({ id: v.id, title: v.title, views: v.views, ch: v.ch, t: new Date(v.t).toISOString(), thumb: v.thumb })),
      growth: viewGrowth(key), growthNote: growthNote(), formula: FORMULA };
  }

  // ================= اكتشاف الأحداث =================
  // نراقب آخر ٤٨ ساعة: إذا موضوع (شخصية أو كلمة) ارتفعت مقاطعه فجأة مقارنة بمعدّله، ومن أكثر من قناة، نقترحه حدث
  const STOP = new Set('ميستري مستري ميستيري تاون town mystery mt mtrp mtrd gta قراند جي تي اي رول بلاي rp fivem بث مباشر live الحلقه حلقه جزء part ep في من على الى الي عن مع و او ثم هذا هذي هذه اللي يا لا ما كل بعد قبل اقوى افضل اكثر شي شيء جديد جديده اول ثاني اخر مره ضد عند لين بين انا انت هو هي احنا ليش وش كيف'.split(' '));
  const words = t => [...new Set(norm(t).replace(/[^\u0621-\u064Aa-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w) && !/^\d+$/.test(w)).map(w => w.replace(/^(وال|بال|ال)/, '')).filter(w => w.length >= 3))];
  function detect() {
    db.state.lastDetect = new Date().toISOString();
    const { E, vids } = base(), now = Date.now(), win = now - 48 * 3600e3, baseA = now - 16 * DAY;
    const extra = Object.values(kickClips() || {}).filter(k => k.status === 'ready' && !k.hidden).map(k => ({ id: 'k:' + k.id, title: k.title, ch: k.name, views: k.kickViews || 0, t: Date.parse(k.created) || 0 }));
    const all = [...vids, ...extra];
    const recent = all.filter(v => v.t >= win), older = all.filter(v => v.t >= baseA && v.t < win);
    // المواضيع: الشخصيات + الكلمات المتكررة
    const topics = new Map();
    const add = (k, label, kind, v) => { let x = topics.get(k); if (!x) topics.set(k, x = { k, label, kind, now: [], old: 0 }); x.now.push(v); };
    for (const v of recent) { for (const e of E) if (e.test(v.id.startsWith('k:') ? { title: v.title } : v)) add('e:' + e.key, e.name, 'شخصية', v); for (const w of words(v.title)) add('w:' + w, w, 'كلمة', v); }
    for (const v of older) { for (const [k, x] of topics) { if (k.startsWith('w:') ? words(v.title).includes(k.slice(2)) : E.find(e => 'e:' + e.key === k)?.test(v.id.startsWith('k:') ? { title: v.title } : v)) x.old++; } }
    const found = [];
    for (const x of topics.values()) {
      const n = x.now.length, chans = new Set(x.now.map(v => v.ch)).size, rate = x.old / 14 * 2; // المعدّل الطبيعي لكل ٤٨ ساعة
      if (n < 3 || chans < 2 || n < Math.max(3, rate * 2.5)) continue;
      const first = Math.min(...x.now.map(v => v.t)), hours = Math.max(1, (now - first) / 3600e3);
      const views = x.now.reduce((s, v) => s + v.views, 0);
      const level = n >= 8 && chans >= 4 ? 'عالي' : n >= 5 && chans >= 3 ? 'متوسط' : 'منخفض';
      found.push({ topic: x.k, label: x.label, kind: x.kind, clips: x.now.sort((a, b) => a.t - b.t).map(v => ({ id: v.id, title: v.title, ch: v.ch, views: v.views, t: new Date(v.t).toISOString() })), n, chans, base: Math.round(rate * 10) / 10, first: new Date(first).toISOString(), speed: Math.round(n / hours * 10) / 10, views, level });
    }
    // نجمع المواضيع اللي نفس المقاطع تقريباً (عشان ما يتكرر نفس الحدث)
    found.sort((a, b) => b.n - a.n || b.chans - a.chans);
    const merged = [];
    for (const f of found) {
      const ids = new Set(f.clips.map(c => c.id));
      const m = merged.find(g => { const gi = new Set(g.clips.map(c => c.id)); const inter = [...ids].filter(i => gi.has(i)).length; return inter / Math.min(ids.size, gi.size) >= .6; });
      if (m) { m.labels.push(f.label); continue; }
      merged.push({ ...f, labels: [f.label] });
    }
    let added = 0;
    for (const g of merged.slice(0, 10)) {
      const ids = new Set(g.clips.map(c => c.id));
      const ex = db.detected.find(e => Date.now() - Date.parse(e.found) < 72 * 3600e3 && (e.topic === g.topic || e.clips.filter(c => ids.has(c.id)).length / Math.min(ids.size, e.clips.length) >= .5));
      if (ex) { if (ex.status === 'suggested') Object.assign(ex, { clips: g.clips.slice(0, 30), n: g.n, chans: g.chans, speed: g.speed, views: g.views, level: g.level, labels: [...new Set([...ex.labels, ...g.labels])].slice(0, 6), updated: new Date().toISOString() }); continue; }
      db.detected.unshift({ id: crypto.randomBytes(5).toString('hex'), topic: g.topic, label: g.label, labels: g.labels.slice(0, 6), kind: g.kind, clips: g.clips.slice(0, 30), n: g.n, chans: g.chans, base: g.base, first: g.first, speed: g.speed, views: g.views, level: g.level, status: 'suggested', found: new Date().toISOString() });
      added++;
    }
    db.detected = db.detected.filter(e => e.status !== 'suggested' || Date.now() - Date.parse(e.found) < 7 * DAY).slice(0, 300);
    if (added) { log(`اكتشاف الأحداث: ${added} حدث جديد ينتظر مراجعتك`); }
    save();
    return added;
  }
  setInterval(() => { try { snapshot(); detect(); } catch (e) { log('اكتشاف الأحداث: ' + e.message); } }, 30 * 60e3);
  setTimeout(() => { try { snapshot(); detect(); } catch (e) { log('اكتشاف الأحداث: ' + e.message); } }, 60e3);

  function admin(route, body, send, res) {
    if (route === 'ev-list') return send(res, 200, { items: db.detected.slice(0, 60) });
    if (route === 'ev-run') { const n = detect(); return send(res, 200, { ok: true, added: n }); }
    if (route === 'ev-set') {
      const e = db.detected.find(x => x.id === body.id); if (!e) return send(res, 404, { error: 'مو موجود' });
      if (!['approved', 'dismissed', 'suggested'].includes(body.status)) return send(res, 400, { error: 'حالة غلط' });
      e.status = body.status; e.note = String(body.note || '').slice(0, 300); e.reviewed = new Date().toISOString(); save();
      return send(res, 200, { ok: true });
    }
    return false;
  }
  const hitsOf = key => { const { hits } = base(); return hits.get(key) || null; };
  const baseData = () => base();
  return { ranking, history, hitsOf, baseData, detect, snapshot, admin, formula: FORMULA, invalidate: () => { cache = null; } };
};
