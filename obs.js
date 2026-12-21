// المرصد الإعلامي: إحصائيات نشاط الأرشيف (مقاطع، مشاهدات، قنوات، قطاعات، أحداث، بثوث) بفترات ومقارنة وتصدير CSV
// تنبيه مهم في كل مكان: «المشاهدات» = مجموع أرقام المشاهدة لمقاطع يوتيوب (مو عدد أشخاص). ما عندنا عدد المشاهدين الفريدين لأي مقطع
'use strict';
module.exports = function obs({ db, save, ins, evx, log, kickLast = () => null }) {
  db.obsHist ??= {};   // يوم → لقطة يومية لأرقام الأرشيف
  const DAY = 864e5, PER = { day: 1, week: 7, month: 30, year: 365 };
  const dayOf = t => new Date(t + 4 * 3600e3).toISOString().slice(0, 10);   // اليوم بتوقيت الإمارات
  const vodsAll = () => Object.values(db.kickVods || {}).filter(v => v.status === 'saved' && !v.hidden).map(v => ({ t: Date.parse(v.date), dur: +v.duration || 0, name: v.name, slug: v.slug }));
  function sectorOfName() { const m = new Map(); for (const s of db.sectors || []) for (const x of s.members || []) m.set('p:' + x.slug, s.name); return m; }
  function window(period) { const d = PER[period] || 7, now = Date.now(); return { a: now - d * DAY, b: now, pa: now - 2 * d * DAY, d }; }
  function buckets(period, W) {
    // اليوم: ٢٤ ساعة · الأسبوع والشهر: أيام · السنة: ١٢ شهر
    if (period === 'day') return Array.from({ length: 24 }, (_, i) => { const b = W.b - (23 - i) * 3600e3; return { a: b - 3600e3, b, lbl: new Date(b + 4 * 3600e3).toISOString().slice(11, 13) + ':00' }; });
    if (period === 'year') { const now = new Date(); return Array.from({ length: 12 }, (_, i) => { const a = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1), b = Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 10 + i, 1); return { a, b, lbl: new Date(a).toISOString().slice(0, 7) }; }); }
    return Array.from({ length: W.d }, (_, i) => { const b = W.b - (W.d - 1 - i) * DAY; return { a: b - DAY, b, lbl: dayOf(b - 1) }; });
  }
  function report(period = 'week', f = {}) {
    if (!PER[period]) period = 'week';
    const W = window(period), { E, vids, hits } = ins.baseData();
    const V = f.ch ? vids.filter(v => v.ch === f.ch) : vids;
    const inA = v => v.t >= W.a && v.t < W.b, inP = v => v.t >= W.pa && v.t < W.a;
    const sum = L => L.reduce((s, v) => s + (v.views || 0), 0);
    const cur = V.filter(inA), prev = V.filter(inP);
    const vods = vodsAll(), vc = vods.filter(inA), vp = vods.filter(inP);
    const streamSessions = (a, b) => Object.values(db.streamLog || {}).reduce((s, L) => s + (L.s || []).filter(t => t >= a && t < b).length, 0);
    const kpi = [
      { k: 'clips', label: 'مقاطع جديدة نزلت', cur: cur.length, prev: prev.length },
      { k: 'views', label: 'مشاهدات مجمّعة للمقاطع الجديدة', cur: sum(cur), prev: sum(prev), note: 'مجموع أرقام المشاهدة على يوتيوب للمقاطع اللي نزلت في الفترة، مو عدد أشخاص' },
      { k: 'channels', label: 'قنوات نشطة', cur: new Set(cur.map(v => v.ch)).size, prev: new Set(prev.map(v => v.ch)).size },
      { k: 'live', label: 'بثوث مباشرة انرصدت', cur: streamSessions(W.a, W.b), prev: streamSessions(W.pa, W.a), note: 'عدد مرات بداية بث لستريمرز ميستري على كيك (نسجّلها آخر ٤٥ يوم بس)' },
      { k: 'vods', label: 'بثوث انحفظت في الموقع', cur: vc.length, prev: vp.length },
      { k: 'hours', label: 'ساعات البثوث المحفوظة', cur: Math.round(vc.reduce((s, v) => s + v.dur, 0) / 360) / 10, prev: Math.round(vp.reduce((s, v) => s + v.dur, 0) / 360) / 10 },
    ];
    // الشخصيات (من المؤشر) + فلتر القطاع
    const secOf = sectorOfName();
    const seenSig = new Set(), uniqE = E.filter(e => { const k = (hits.get(e.key) || []).map(v => v.id).sort().join(','); if (!k) return true; if (seenSig.has(k)) return false; seenSig.add(k); return true; });
    let chars = uniqE.map(e => { const h = (hits.get(e.key) || []).filter(v => !f.ch || v.ch === f.ch); const c = h.filter(inA), p = h.filter(inP); return { key: e.key, name: e.name, url: e.url, sector: secOf.get(e.key) || '', clips: c.length, prevClips: p.length, views: sum(c), channels: new Set(c.map(v => v.ch)).size }; }).filter(r => r.clips || r.prevClips);
    if (f.sector) chars = chars.filter(r => r.sector === f.sector);
    chars.sort((a, b) => b.clips - a.clips || b.views - a.views);
    // القطاعات: مجموع مقاطع أعضائها (المقطع ينحسب مرة وحدة للقطاع) + المقاطع اللي تذكر اسم القطاع
    const SS = new Map();
    for (const s of db.sectors || []) {
      const keys = (s.members || []).map(m => 'p:' + m.slug), n = String(s.name || '').toLowerCase();
      const set = new Map(); for (const k of keys) for (const v of hits.get(k) || []) set.set(v.id, v);
      if (n.length >= 3) for (const v of V) if (String(v.title).toLowerCase().includes(n)) set.set(v.id, v);
      const L = [...set.values()].filter(v => !f.ch || v.ch === f.ch);
      SS.set(s.name, { name: s.name, members: keys.length, clips: L.filter(inA).length, prevClips: L.filter(inP).length, views: sum(L.filter(inA)) });
    }
    const sectors = [...SS.values()].filter(x => x.clips || x.prevClips).sort((a, b) => b.clips - a.clips);
    // القنوات
    const CH = new Map(); for (const v of cur) { const c = CH.get(v.ch) || { name: v.ch, clips: 0, views: 0 }; c.clips++; c.views += v.views || 0; CH.set(v.ch, c); }
    const pch = new Map(); for (const v of prev) pch.set(v.ch, (pch.get(v.ch) || 0) + 1);
    const channels = [...CH.values()].map(c => ({ ...c, avg: Math.round(c.views / c.clips), prevClips: pch.get(c.name) || 0 })).sort((a, b) => b.clips - a.clips);
    // الأحداث: الأحداث المنشورة اللي تاريخها في الفترة + المواضيع اللي ارتفعت فجأة
    const events = evx.list().filter(e => { const t = Date.parse(e.date + 'T12:00:00+04:00'); return t >= W.a - DAY && t < W.b; }).sort((a, b) => b.n - a.n).map(e => ({ id: e.id, title: e.title, date: e.date, n: e.n }));
    const spikes = (db.detected || []).filter(d => { const t = Date.parse(d.found); return t >= W.a && t < W.b && d.status !== 'dismissed'; }).map(d => ({ label: d.label, n: d.n, chans: d.chans, level: d.level, first: d.first, status: d.status }));
    // السلاسل الزمنية للرسوم
    const B = buckets(period, W);
    const series = B.map(x => { const L = V.filter(v => v.t >= x.a && v.t < x.b), VV = vods.filter(v => v.t >= x.a && v.t < x.b); return { lbl: x.lbl, clips: L.length, views: sum(L), vods: VV.length, hours: Math.round(VV.reduce((s, v) => s + v.dur, 0) / 360) / 10 }; });
    const hist = Object.keys(db.obsHist).sort().slice(-60).map(d => ({ day: d, ...db.obsHist[d] }));
    return { period, filters: f, from: new Date(W.a).toISOString(), to: new Date(W.b).toISOString(), kpi, chars: chars.slice(0, 30), sectors, channels: channels.slice(0, 30), events, spikes, series, hist,
      chList: [...new Set(vids.map(v => v.ch))].sort(), secList: (db.sectors || []).map(s => s.name),
      updated: { youtube: db.state.lastFetch || null, kick: kickLast(), snapshot: Object.keys(db.obsHist).sort().pop() || null } };
  }
  // لقطة يومية (سجل تاريخي حقيقي: نقدر نشوف كيف تغيّرت الأرقام يوم بيوم)
  function snap() {
    const d = dayOf(Date.now()); if (db.obsHist[d]) return;
    const { vids } = ins.baseData(), vods = vodsAll();
    db.obsHist[d] = { clips: vids.length, views: vids.reduce((s, v) => s + (v.views || 0), 0), channels: new Set(vids.map(v => v.ch)).size, vods: vods.length, hours: Math.round(vods.reduce((s, v) => s + v.dur, 0) / 360) / 10, reels: Object.values(db.kickClips || {}).filter(k => k.status === 'ready' && !k.hidden).length };
    const ks = Object.keys(db.obsHist).sort(); for (const k of ks.slice(0, Math.max(0, ks.length - 800))) delete db.obsHist[k];
    save();
  }
  setTimeout(() => { try { snap(); } catch (e) { log?.('⚠️ المرصد: ' + e.message); } }, 90e3).unref();
  setInterval(() => { try { snap(); } catch {} }, 3600e3).unref();
  // CSV (مع BOM عشان الإكسل يقرا العربي صح)
  function csv(period, f, type) {
    const r = report(period, f), q = x => { const s = String(x ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const T = {
      chars: [['الشخصية', 'القطاع', 'مقاطع الفترة', 'مقاطع الفترة السابقة', 'قنوات', 'مشاهدات مجمّعة'], r.chars.map(x => [x.name, x.sector, x.clips, x.prevClips, x.channels, x.views])],
      sectors: [['القطاع', 'الأعضاء', 'مقاطع الفترة', 'مقاطع الفترة السابقة', 'مشاهدات مجمّعة'], r.sectors.map(x => [x.name, x.members, x.clips, x.prevClips, x.views])],
      channels: [['القناة', 'مقاطع الفترة', 'مقاطع الفترة السابقة', 'مشاهدات مجمّعة', 'متوسط المشاهدات'], r.channels.map(x => [x.name, x.clips, x.prevClips, x.views, x.avg])],
      series: [['الفترة', 'مقاطع', 'مشاهدات مجمّعة', 'بثوث محفوظة', 'ساعات'], r.series.map(x => [x.lbl, x.clips, x.views, x.vods, x.hours])],
      history: [['اليوم', 'إجمالي المقاطع', 'إجمالي المشاهدات المجمّعة', 'قنوات', 'بثوث محفوظة', 'ساعات', 'ريلز'], r.hist.map(x => [x.day, x.clips, x.views, x.channels, x.vods, x.hours, x.reels])],
    }[type] || null;
    if (!T) return null;
    return '\ufeff' + [T[0], ...T[1]].map(row => row.map(q).join(',')).join('\r\n') + '\r\n';
  }
  return { report, csv, snap };
};
