// محرك اكتشاف المقاطع المكررة بالبصمة الرقمية
// • الملفات اللي الموقع يملكها (البثوث المحفوظة، الريلز، اللقطات التلقائية، فيديوهات الأخبار): بصمة لكل ثانية من الصورة (Perceptual Hash) + بصمة صوتية
// • مقاطع يوتيوب: ما ننزّلها أبد. نحسب بصمة صورتها المصغّرة العامة بس، مع المدة والعنوان
// • ما ينحذف أي مقطع. المتشابه جداً يتجمّع، والمشكوك فيه يروح للإدارة تراجعه
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

module.exports = function dup({ db, save, log, DATA_DIR, rawVideos }) {
  db.fp ??= {};                       // ref → { sig, at, dur, n, step, th, err }
  db.dups ??= { pairs: [] };          // أزواج متشابهة
  db.settings.dupOn ??= true;
  const FDIR = path.join(DATA_DIR, 'fp'); fs.mkdirSync(FDIR, { recursive: true });
  const P = { vod: path.join(DATA_DIR, 'vods'), kclip: path.join(DATA_DIR, 'kclips'), news: path.join(DATA_DIR, 'news') };
  const state = { busy: false, current: null, lastErr: null, done: 0 };
  const fkey = ref => ref.replace(/[^\w-]/g, '_');

  // ---- أدوات ----
  function run(args, { timeout = 30 * 60e3, input = null, max = 64e6 } = {}) {
    return new Promise((ok, bad) => {
      const p = spawn('nice', ['-n', '17', 'ffmpeg', '-v', 'error', ...args], { stdio: [input ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
      const out = []; let n = 0, err = '';
      p.stdout.on('data', d => { n += d.length; if (n > max) { p.kill('SIGKILL'); return; } out.push(d); });
      p.stderr.on('data', d => { err = (err + d).slice(-800); });
      const t = setTimeout(() => { p.kill('SIGKILL'); bad(new Error('أخذ وقت طويل')); }, timeout);
      p.on('error', e => { clearTimeout(t); bad(e); });
      p.on('close', c => { clearTimeout(t); c === 0 ? ok(Buffer.concat(out)) : bad(new Error(err.trim().split('\n').pop() || 'ffmpeg فشل')); });
      if (input) { p.stdin.on('error', () => {}); p.stdin.end(input); }
    });
  }
  // dHash: ٩×٨ رمادي → ٦٤ بت (نقارن كل بكسل باللي جنبه). نقص ١٠٪ من كل طرف عشان العلامات المائية والشعارات
  const VF = step => `fps=1/${step},crop=iw*0.8:ih*0.8,scale=9:8:flags=area,format=gray`;
  function dhashes(buf) {
    const out = [];
    for (let o = 0; o + 72 <= buf.length; o += 72) {
      let hi = 0, lo = 0, mn = 255, mx = 0;
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const a = buf[o + y * 9 + x], b = buf[o + y * 9 + x + 1], bit = a > b ? 1 : 0, i = y * 8 + x;
        if (i < 32) hi = (hi << 1 | bit) >>> 0; else lo = (lo << 1 | bit) >>> 0;
        mn = Math.min(mn, a); mx = Math.max(mx, a);
      }
      out.push(mx - mn < 12 ? null : [hi, lo]);   // إطار شبه فاضي (أسود/أبيض) ما نعتمد عليه
    }
    return out;
  }
  const pop = x => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
  const ham = (a, b) => pop((a[0] ^ b[0]) >>> 0) + pop((a[1] ^ b[1]) >>> 0);
  // بصمة صوتية: قوة الصوت كل ربع ثانية، وبعدين هل زادت ولا نقصت (بت لكل ربع ثانية)
  function audioBits(pcm) {
    const W = 1000, e = [];   // 4000 عينة بالثانية × ٠٫٢٥
    for (let o = 0; o + W * 2 <= pcm.length; o += W * 2) { let s = 0; for (let i = 0; i < W; i++) { const v = pcm.readInt16LE(o + i * 2); s += v * v; } e.push(Math.sqrt(s / W)); }
    const bits = []; for (let i = 1; i < e.length; i++) bits.push(e[i] > e[i - 1] * 1.02 ? 1 : e[i] < e[i - 1] * 0.98 ? 0 : 2);   // ٢ = ثابت تقريباً
    return { bits, quiet: e.filter(x => x < 60).length / Math.max(1, e.length) };
  }

  // ---- اللي نحلله ----
  function items() {
    const L = [];
    for (const v of Object.values(db.kickVods || {})) if (v.status === 'saved' && !v.hidden) L.push({ ref: 'v:' + v.uuid, kind: 'vod', file: path.join(P.vod, v.uuid + '.mp4'), step: 2, slug: v.slug, title: v.title, dur: +v.duration || 0 });
    for (const k of Object.values(db.kickClips || {})) if (k.status === 'ready' && !k.hidden) L.push({ ref: 'k:' + k.id, kind: 'reel', file: path.join(P.kclip, k.id + '.mp4'), step: 1, slug: k.slug, title: k.title, dur: +k.duration || 0 });
    for (const n of db.news || []) { const f = n.file && db.newsVids?.[n.file]; if (f && f.status === 'ready') L.push({ ref: 'n:' + n.file, kind: 'news', file: path.join(P.news, n.file + '.mp4'), step: 1, title: n.title, newsId: n.id }); }
    for (const v of rawVideos()) if (v.thumb) L.push({ ref: 'y:' + v.id, kind: 'yt', thumb: String(v.thumb).replace(/\/(default|mqdefault|sddefault|maxresdefault)\.jpg/, '/hqdefault.jpg'), title: v.title, dur: v.duration || 0, ch: v.channelTitle, views: v.views || 0 });
    return L;
  }
  function sigOf(it) { if (it.kind === 'yt') return it.thumb; try { const s = fs.statSync(it.file); return s.size + ':' + Math.floor(s.mtimeMs); } catch { return null; } }
  const mem = new Map();   // ref → { fr, au }
  function load(ref) {
    if (mem.has(ref)) return mem.get(ref);
    try { const d = JSON.parse(fs.readFileSync(path.join(FDIR, fkey(ref) + '.json'), 'utf8')); const x = { fr: d.fr.map(h => h ? [parseInt(h.slice(0, 8), 16) >>> 0, parseInt(h.slice(8), 16) >>> 0] : null), au: d.au || [] }; if (mem.size > 400) mem.clear(); mem.set(ref, x); return x; } catch { return null; }
  }
  const hex = h => h ? h[0].toString(16).padStart(8, '0') + h[1].toString(16).padStart(8, '0') : null;
  async function analyze(it) {
    if (it.kind === 'yt') {
      const r = await fetch(it.thumb); if (!r.ok) throw new Error('الصورة المصغّرة مو متوفرة (' + r.status + ')');
      const img = Buffer.from(await r.arrayBuffer());
      // صور يوتيوب المصغّرة فيها أشرطة سودا فوق وتحت، نقصها
      const raw = await run(['-i', 'pipe:0', '-vf', 'crop=iw:ih*0.75,crop=iw*0.8:ih*0.8,scale=9:8:flags=area,format=gray', '-frames:v', '1', '-f', 'rawvideo', 'pipe:1'], { input: img, timeout: 30e3 });
      const h = dhashes(raw)[0]; return { th: hex(h), n: 0 };
    }
    if (!fs.existsSync(it.file)) throw new Error('الملف مو موجود');
    const fr = dhashes(await run(['-i', it.file, '-an', '-vf', VF(it.step), '-f', 'rawvideo', 'pipe:1'], { max: 4e6 }));
    let au = [];
    try { au = audioBits(await run(['-i', it.file, '-vn', '-ac', '1', '-ar', '4000', '-f', 's16le', 'pipe:1'], { max: 240e6 })).bits; } catch {}   // بعض الملفات بدون صوت
    fs.writeFileSync(path.join(FDIR, fkey(it.ref) + '.json'), JSON.stringify({ fr: fr.map(hex), au }));
    mem.set(it.ref, { fr, au });
    return { n: fr.length };
  }

  // ---- المقارنة ----
  // نلقى أحسن إزاحة زمنية تطابق فيها إطارات المقطع القصير إطارات الطويل (يكشف المقطوع والمعاد رفعه وحتى لو بجودة أو علامة ثانية)
  function align(A, B) {   // A: { fr, au, step } القصير، B: الطويل
    const good = A.fr.map((h, i) => ({ h, t: i * A.step })).filter(x => x.h);
    if (good.length < 5) return null;
    const lim = Math.max(3, B.fr.length * 0.05), votes = new Map();
    // الإطار اللي يتكرر واجد في الفيديو الطويل (شاشة ثابتة، قائمة) ما يحدد المكان، فما نعطيه صوت
    for (const a of good) {
      const hits = []; B.fr.forEach((h, j) => { if (h && ham(a.h, h) <= 10) hits.push(j); });
      if (!hits.length || hits.length > lim) continue;
      for (const j of hits) { const off = Math.round(j * B.step - a.t); votes.set(off, (votes.get(off) || 0) + 1); }
    }
    const cand = new Map();
    const add = (o, why) => { if (!cand.has(o)) cand.set(o, why); };
    [...votes.entries()].map(([o]) => [o, (votes.get(o) || 0) + (votes.get(o - 1) || 0) + (votes.get(o + 1) || 0)]).sort((x, y) => y[1] - x[1]).slice(0, 5).forEach(([o]) => add(o, 'frames'));
    // والصوت يحدد المكان بعد (مقارنة البصمة الصوتية على كل الإزاحات)
    const AU = A.au.filter(x => x !== 2).length;
    if (A.au.length >= 20 && AU >= 12 && B.au.length >= A.au.length) {
      const sc = [];
      for (let o4 = 0; o4 + A.au.length <= B.au.length; o4++) { let ag = 0, n = 0; for (let i = 0; i < A.au.length; i++) { const x = A.au[i], y = B.au[i + o4]; if (x === 2 || y === 2) continue; n++; if (x === y) ag++; } if (n >= 12) sc.push([o4, ag / n]); }
      sc.sort((x, y) => y[1] - x[1]).slice(0, 3).forEach(([o4]) => add(Math.round(o4 / 4), 'audio'));
    }
    if (!cand.size) return null;
    let best = null;
    for (const off of cand.keys()) {
      let m = 0; for (const a of good) { const j = Math.round((a.t + off) / B.step); const c = [B.fr[j], B.fr[j - 1], B.fr[j + 1]].filter(Boolean); if (c.some(h => ham(a.h, h) <= 12)) m++; }
      const ratio = m / good.length;
      let audio = null;
      if (A.au.length > 20 && B.au.length > 20) { let agree = 0, n = 0; const o4 = off * 4; for (let i = 0; i < A.au.length; i++) { const j = i + o4; if (j < 0 || j >= B.au.length || A.au[i] === 2 || B.au[j] === 2) continue; n++; if (A.au[i] === B.au[j]) agree++; } if (n >= 20) audio = agree / n; }
      const r = { offset: off, ratio, frames: good.length, matched: m, audio, informative: votes.size > 0 };
      const sc = scoreOf(r); if (!best || sc > best.sc) best = { ...r, sc };
    }
    return best;
  }
  function scoreOf(al) {
    const a = al.audio === null ? null : Math.max(0, (al.audio - 0.5) * 2);
    return Math.round(a === null ? al.ratio * 100 : al.ratio * 70 + a * 30);
  }
  const norm = s => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\u0621-\u064Aa-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w.length > 2);
  const jac = (a, b) => { const A = new Set(norm(a)), B = new Set(norm(b)); if (!A.size || !B.size) return 0; let n = 0; for (const x of A) if (B.has(x)) n++; return n / (A.size + B.size - n); };
  function addPair(a, b, score, why, extra = {}) {
    const [x, y] = [a, b].sort(), id = crypto.createHash('sha1').update(x + '|' + y).digest('hex').slice(0, 10);
    const ex = db.dups.pairs.find(p => p.id === id);
    if (ex) { if (ex.status === 'confirmed' || ex.status === 'rejected') return; Object.assign(ex, { score, why, ...extra, at: new Date().toISOString() }); }
    else db.dups.pairs.push({ id, a: x, b: y, score, why, ...extra, status: score >= 90 ? 'auto' : 'review', at: new Date().toISOString() });
    if (db.dups.pairs.length > 5000) db.dups.pairs = db.dups.pairs.filter(p => p.status !== 'review' || p.score >= 70).slice(-5000);
  }
  function compare(it, all) {
    if (it.kind === 'yt') {
      const me = db.fp[it.ref]; if (!me?.th) return;
      const h = [parseInt(me.th.slice(0, 8), 16) >>> 0, parseInt(me.th.slice(8), 16) >>> 0];
      for (const o of all) {
        if (o.kind !== 'yt' || o.ref === it.ref) continue; const f = db.fp[o.ref]; if (!f?.th) continue;
        const d = ham(h, [parseInt(f.th.slice(0, 8), 16) >>> 0, parseInt(f.th.slice(8), 16) >>> 0]); if (d > 6) continue;
        const dd = it.dur && o.dur ? Math.abs(it.dur - o.dur) / Math.max(it.dur, o.dur) : null, tj = jac(it.title, o.title);
        if (dd !== null && dd > 0.05) continue;   // مدة مختلفة واجد = غالباً نفس الصورة المصغّرة بس مقطع ثاني
        const why = [`الصورة المصغّرة متطابقة ${Math.round((64 - d) / 64 * 100)}٪`];
        if (dd !== null) why.push(dd < 0.01 ? 'نفس المدة' : 'المدة متقاربة جداً');
        if (tj < 0.5) why.push('العنوان مختلف (ممكن انغيّر)'); else why.push('العنوان متشابه');
        if (it.ch !== o.ch) why.push('قناة ثانية (ممكن إعادة رفع)');
        const score = Math.round((64 - d) / 64 * 60 + (dd === null ? 10 : dd < 0.01 ? 30 : 20) + Math.min(10, tj * 10));
        addPair(it.ref, o.ref, Math.min(100, score), why, { kind: 'thumb' });
      }
      return;
    }
    const A = load(it.ref); if (!A) return;
    const mine = { ...A, step: it.step };
    for (const o of all) {
      if (o.ref === it.ref || o.kind === 'yt' || !db.fp[o.ref] || db.fp[o.ref].err) continue;
      if (it.kind === 'vod' && o.kind === 'vod') continue;            // بثين كاملين ما نقارنهم ببعض
      if (((o.kind === 'vod' && it.kind === 'reel') || (it.kind === 'vod' && o.kind === 'reel')) && o.slug && it.slug && String(o.slug).toLowerCase() !== String(it.slug).toLowerCase()) continue;   // الريل نقارنه ببثوث نفس الستريمر بس
      const B = load(o.ref); if (!B) continue;
      const other = { ...B, step: o.step };
      const [S, L, sRef, lRef] = (A.fr.length * it.step) <= (B.fr.length * o.step) ? [mine, other, it, o] : [other, mine, o, it];
      const al = align(S, L); if (!al || al.matched < 5 || al.ratio < 0.55) continue;
      const score = al.audio === null && !al.informative ? Math.min(60, scoreOf(al)) : scoreOf(al), why = [`${Math.round(al.ratio * 100)}٪ من الإطارات متطابقة`, al.audio === null ? 'ما في صوت كافي للمقارنة' : `الصوت متطابق ${Math.round(al.audio * 100)}٪`];
      if (lRef.kind === 'vod') why.push(`مقطوع من البث عند الثانية ${al.offset}`);
      else if (Math.abs((S.fr.length * S.step) - (L.fr.length * L.step)) > 3) why.push('واحد منهم مقصوص من الثاني');
      if (sRef.slug && lRef.slug && sRef.slug !== lRef.slug) why.push('من حساب مختلف');
      addPair(sRef.ref, lRef.ref, score, why, { kind: lRef.kind === 'vod' ? 'cut' : 'frames', offset: lRef.kind === 'vod' ? al.offset : null, inside: lRef.ref });
    }
  }

  // ---- الطابور بالخلفية: عنصر واحد كل مرة، وما نعيد تحليل شي ما تغيّر ----
  async function tick() {
    if (state.busy || !db.settings.dupOn) return;
    const all = items(), order = { reel: 0, news: 1, yt: 2, vod: 3 };
    const todo = all.filter(it => { const f = db.fp[it.ref], s = sigOf(it); return s && (!f || f.sig !== s) && !(f?.err && f.sig === s && (f.tries || 0) >= 3); }).sort((a, b) => order[a.kind] - order[b.kind]);
    const it = todo[0]; if (!it) return;
    state.busy = true; state.current = it.ref;
    const s = sigOf(it), old = db.fp[it.ref];
    try {
      const r = await analyze(it);
      db.fp[it.ref] = { sig: s, at: new Date().toISOString(), kind: it.kind, step: it.step || 0, ...r };
      compare(it, all); state.done++;
    } catch (e) {
      state.lastErr = `${it.ref}: ${e.message}`;
      db.fp[it.ref] = { sig: s, at: new Date().toISOString(), kind: it.kind, err: String(e.message).slice(0, 200), tries: (old?.sig === s ? old.tries || 0 : 0) + 1 };
    } finally { state.busy = false; state.current = null; save(); }
  }
  setInterval(() => { tick().catch(() => {}); }, +process.env.DUP_TICK_MS || 8e3).unref();

  // ---- المجموعات: المؤكد والآلي القوي بس ----
  function groups() {
    const par = new Map(), f = x => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; }, add = x => { if (!par.has(x)) par.set(x, x); };
    for (const p of db.dups.pairs) { if (p.kind === 'cut' || !(p.status === 'confirmed' || p.status === 'auto')) continue; add(p.a); add(p.b); par.set(f(p.a), f(p.b)); }
    const G = new Map(); for (const x of par.keys()) { const r = f(x); G.set(r, [...(G.get(r) || []), x]); }
    return [...G.values()].filter(g => g.length > 1);
  }
  function best(g) {
    // الأنسب للعرض: المتوفر، وبعدين الأكثر مشاهدة (يوتيوب) أو الأطول (ريلز)، والإدارة تقدر تختار بنفسها
    const pick = db.dups.primary?.[g.slice().sort().join('|')]; if (pick && g.includes(pick)) return pick;
    const score = r => { if (r.startsWith('y:')) { const v = db.videos[r.slice(2)]; return v && !v.hidden ? 1e9 + (v.views || 0) : 0; } if (r.startsWith('k:')) { const k = db.kickClips?.[r.slice(2)]; return k && k.status === 'ready' && !k.hidden ? 1e6 + (+k.duration || 0) : 0; } return 1; };
    return g.slice().sort((a, b) => score(b) - score(a))[0];
  }
  const groupOf = ref => { const g = groups().find(x => x.includes(ref)); return g ? { refs: g, primary: best(g) } : null; };
  // الريل مقطوع من أي بث وعند أي ثانية (بالبصمة، دقيق)
  const cutOf = ref => { const p = db.dups.pairs.find(x => x.kind === 'cut' && (x.a === ref || x.b === ref) && x.status !== 'rejected' && x.score >= 70); return p ? { vod: p.inside.slice(2), t: p.offset, score: p.score } : null; };

  function info(ref) {
    const k = ref.slice(0, 1), v = ref.slice(2);
    if (k === 'y') { const x = db.videos[v]; return x ? { ref, title: x.title, sub: x.channelTitle + ' · ' + (x.views || 0) + ' مشاهدة', thumb: x.thumb, url: 'https://youtu.be/' + v, hidden: !!x.hidden } : { ref, title: v, missing: true }; }
    if (k === 'k') { const x = db.kickClips?.[v]; return x ? { ref, title: x.title, sub: 'ريل · ' + x.name, thumb: `/kclip/${v}.jpg`, url: '/r/' + v } : { ref, title: v, missing: true }; }
    if (k === 'v') { const x = db.kickVods?.[v]; return x ? { ref, title: x.title, sub: 'بث محفوظ · ' + x.name, thumb: `/vod/${v}.jpg`, url: '/k/' + v } : { ref, title: v, missing: true }; }
    if (k === 'n') { const n = (db.news || []).find(x => x.file === v); return n ? { ref, title: n.title, sub: 'فيديو خبر', thumb: `/nvid/${v}-s.webp`, url: '/news/' + n.id } : { ref, title: v, missing: true }; }
    return { ref, title: ref, missing: true };
  }
  function admin(route, b, send, res) {
    const r = x => send(res, x.error ? 400 : 200, x);
    if (route === 'dup-status') {
      const all = items(), fp = db.fp, done = all.filter(i => fp[i.ref] && !fp[i.ref].err && fp[i.ref].sig === sigOf(i)).length;
      const by = k => { const L = all.filter(i => i.kind === k); return { total: L.length, done: L.filter(i => fp[i.ref] && !fp[i.ref].err && fp[i.ref].sig === sigOf(i)).length }; };
      return r({ on: db.settings.dupOn, busy: state.busy, current: state.current, lastErr: state.lastErr, total: all.length, done, kinds: { reel: by('reel'), news: by('news'), yt: by('yt'), vod: by('vod') }, errors: Object.entries(fp).filter(([, f]) => f.err).slice(0, 20).map(([k, f]) => ({ ref: k, err: f.err, tries: f.tries })),
        review: db.dups.pairs.filter(p => p.status === 'review').sort((a, b) => b.score - a.score).slice(0, 40).map(p => ({ ...p, A: info(p.a), B: info(p.b) })),
        groups: groups().slice(0, 40).map(g => ({ refs: g.map(info), primary: best(g) })), cuts: db.dups.pairs.filter(p => p.kind === 'cut' && p.status !== 'rejected').length });
    }
    if (route === 'dup-toggle') { db.settings.dupOn = !!b.on; save(); return r({ ok: true }); }
    if (route === 'dup-set') { const p = db.dups.pairs.find(x => x.id === b.id); if (!p) return r({ error: 'مو موجود' }); p.status = b.status === 'confirmed' ? 'confirmed' : 'rejected'; p.reviewedAt = new Date().toISOString(); save(); return r({ ok: true }); }
    if (route === 'dup-primary') { const g = groups().find(x => x.includes(b.ref)); if (!g) return r({ error: 'مو موجود' }); db.dups.primary ??= {}; db.dups.primary[g.slice().sort().join('|')] = b.ref; save(); return r({ ok: true }); }
    if (route === 'dup-retry') { for (const f of Object.values(db.fp)) if (f.err) { f.tries = 0; f.sig = ''; } save(); return r({ ok: true }); }
    return false;
  }
  return { admin, groupOf, cutOf, groups, best, _align: align, _tick: tick };
};
