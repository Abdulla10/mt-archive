// لقطات تلقائية: لما يقفز عدد المشاهدين فجأة في بث ميستري، نسجّل دقيقة من البث نفسه
// وتنتظر في لوحة التحكم لين صاحب الموقع يوافق، وبعدها تنزل في الريلز
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

module.exports = function highlights({ db, save, log, DATA_DIR }) {
  const DIR = path.join(DATA_DIR, 'kclips');          // نفس مجلد الريلز، عشان النشر يكون نقل بسيط
  fs.mkdirSync(DIR, { recursive: true });
  db.highlights ??= {};
  db.hlLast ??= {};
  db.settings.hlOn ??= true;
  const LEN = 75;                 // طول اللقطة بالثواني
  const COOL = 45 * 60e3;         // ما نسجّل لنفس الستريمر أكثر من مرة كل ٤٥ دقيقة
  const MAX_PENDING = 30;         // إذا تكدّست لقطات ما انراجعت، نوقف لين تراجعها
  const hist = new Map();         // slug → { since, s: [عدد المشاهدين في كل فحص] }
  const recording = new Set();
  const state = { lastError: null };
  const okId = id => /^hl-[a-f0-9]{10}$/.test(id || '');

  function run(cmd, args, { timeout = 60e3, capture = true } = {}) {
    return new Promise((ok, bad) => {
      const p = spawn(cmd, args, { stdio: ['ignore', capture ? 'pipe' : 'ignore', 'pipe'] });
      let out = '', err = '';
      p.stdout?.on('data', d => { out += d; if (out.length > 2e6) p.kill(); });
      p.stderr.on('data', d => { err = (err + d).slice(-2000); });
      const t = setTimeout(() => { p.kill('SIGKILL'); bad(new Error('أخذ وقت طويل')); }, timeout);
      p.on('error', e => { clearTimeout(t); bad(e); });
      p.on('close', code => { clearTimeout(t); code === 0 ? ok(out) : bad(new Error(err.trim().split('\n').pop() || 'فشل ' + cmd)); });
    });
  }
  async function getText(url) {
    const py = 'import sys\nfrom curl_cffi import requests\nr=requests.get(sys.argv[1],impersonate="chrome",timeout=20)\nprint(r.status_code)\nprint(r.text)';
    const out = await run('python3', ['-c', py, url], { timeout: 30e3 });
    const i = out.indexOf('\n');
    if (+out.slice(0, i) !== 200) throw new Error('رابط البث رد برقم ' + out.slice(0, i));
    return out.slice(i + 1);
  }
  // من قائمة جودات البث نختار أعلى جودة لين ٧٢٠
  function pickVariant(master, base) {
    const lines = master.split(/\r?\n/), v = [];
    for (let i = 0; i < lines.length; i++) {
      const m = /^#EXT-X-STREAM-INF:(.*)$/.exec(lines[i]); if (!m) continue;
      const h = +(/RESOLUTION=\d+x(\d+)/.exec(m[1]) || [])[1] || 0;
      const u = (lines[i + 1] || '').trim(); if (!u || u.startsWith('#')) continue;
      v.push({ h, url: new URL(u, base).href });
    }
    if (!v.length) return base;                       // الرابط نفسه قائمة مقاطع، مو قائمة جودات
    const ok = v.filter(x => x.h && x.h <= 720).sort((a, b) => b.h - a.h);
    return (ok[0] || v.sort((a, b) => a.h - b.h)[0]).url;
  }
  const freeGB = () => { try { const s = fs.statfsSync(DIR); return (s.bavail * s.bsize) / 1e9; } catch { return 999; } };
  const pending = () => Object.values(db.highlights).filter(h => h.status === 'pending' || h.status === 'recording');

  async function record(k, playback, why, manual = false, group = null) {
    if (recording.has(k.slug)) return { error: 'يسجّل لقطة له الحين' };
    if (!/^https?:\/\/[\w.:-]+\//.test(playback || '')) return { error: 'ما لقينا رابط البث' };
    if (freeGB() < 3) return { error: 'مساحة السيرفر قليلة' };
    const id = 'hl-' + crypto.randomBytes(5).toString('hex');
    const h = db.highlights[id] = { id, slug: k.slug, name: k.name, title: String(k.title || '').slice(0, 150), at: new Date().toISOString(),
      viewers: k.viewers || 0, why, manual, status: 'recording', size: 0, ...(group ? { group } : {}) };
    recording.add(k.slug); db.hlLast[k.slug] = Date.now(); save();
    log(`لقطة تلقائية: بدأ التسجيل من بث ${k.name} (${why})`);
    const file = path.join(DIR, id + '.mp4'), tmp = path.join(DIR, id + '.part.mp4');
    (async () => {
      try {
        let src = playback;
        try { src = pickVariant(await getText(playback), playback); } catch {}
        var recAt = Date.now();   // متى بدأ التسجيل فعلاً (عشان نزامن الزوايا)
        // نبدأ من أقدم جزء متوفر في البث المباشر، عشان نلحق اللي صار قبل ثواني
        await run('ffmpeg', ['-y', '-v', 'error', '-user_agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36',
          '-live_start_index', '0', '-i', src, '-t', String(LEN), '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', '-movflags', '+faststart', tmp], { timeout: (LEN + 90) * 1e3, capture: false });
        const size = fs.statSync(tmp).size;
        if (size < 200e3) throw new Error('اللقطة طلعت فاضية');
        fs.renameSync(tmp, file);
        await run('ffmpeg', ['-y', '-v', 'error', '-ss', '20', '-i', file, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', path.join(DIR, id + '.jpg')], { timeout: 60e3, capture: false })
          .catch(() => run('ffmpeg', ['-y', '-v', 'error', '-i', file, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', path.join(DIR, id + '.jpg')], { timeout: 60e3, capture: false }).catch(() => {}));
        let dur = LEN;
        try { dur = Math.round(+(await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file])).trim()) || LEN; } catch {}
        Object.assign(h, { status: 'pending', size: fs.statSync(file).size, duration: dur, rec: recAt });
        log(`لقطة تلقائية: جاهزة للمراجعة من بث ${k.name}`);
      } catch (e) {
        for (const f of [tmp, file]) fs.rmSync(f, { force: true });
        Object.assign(h, { status: 'failed', error: e.message.slice(0, 200) });
        state.lastError = e.message; log(`لقطة تلقائية: فشل التسجيل من بث ${k.name}: ${e.message}`);
      } finally { recording.delete(k.slug); save(); }
    })();
    return { ok: true, id };
  }

  db.moments ??= {};
  function recordMoment(lead, items, pb, why, manual = false) {
    const live = [lead, ...items.filter(x => x.slug !== lead.slug).sort((a, b) => b.viewers - a.viewers)].filter(x => pb[x.slug] && !recording.has(x.slug)).slice(0, 6);
    if (live.length < 2) return record(lead, pb[lead.slug], why, manual);
    const gid = 'mg-' + crypto.randomBytes(5).toString('hex');
    db.moments[gid] = { id: gid, at: new Date().toISOString(), why, lead: lead.slug, status: 'recording', title: String(lead.title || '').slice(0, 150) };
    for (const k of live) record(k, pb[k.slug], why, manual, gid);
    db.hlLast[lead.slug] = Date.now(); save();
    return { ok: true, id: gid, angles: live.length };
  }
  const angles = gid => Object.values(db.highlights).filter(h => h.group === gid);

  // كل فحص لكيك (كل ٣ دقايق): نقارن عدد المشاهدين بآخر الفحوص
  function sample(items, pb) {
    const live = new Set(); let ch0 = false;
    for (const k of items) {
      live.add(k.slug);
      let x = hist.get(k.slug);
      if (!x || x.since !== k.since) hist.set(k.slug, x = { since: k.since, s: [] });
      const prev = x.s.slice(-3), cur = k.viewers || 0;
      x.s.push(cur); if (x.s.length > 12) x.s.shift();
      if (db.settings.hlOn === false || prev.length < 3) continue;
      const age = k.since ? Date.now() - new Date(k.since).getTime() : 0;
      if (!(age > 15 * 60e3)) continue;                       // أول البث المشاهدين يزيدون طبيعي
      const top = Math.max(...prev);
      if (top < 30 || cur - top < Math.max(60, top * 0.25)) continue;
      if (Date.now() - (db.hlLast[k.slug] || 0) < COOL || recording.size >= 2 || pending().length >= MAX_PENDING) continue;
      if (Date.now() - (db.state.hlMomentLast || 0) < 20 * 60e3) continue;
      db.state.hlMomentLast = Date.now();
      recordMoment(k, items, pb, `المشاهدين قفزوا من ${top} إلى ${cur}`);
    }
    for (const s of hist.keys()) if (!live.has(s)) hist.delete(s);
    for (const g of Object.values(db.moments)) if (g.status === 'recording' && !angles(g.id).some(h => h.status === 'recording')) { g.status = angles(g.id).some(h => h.status === 'pending') ? 'pending' : 'failed'; ch0 = true; }
    // لقطة ما انراجعت أسبوع كامل تنحذف
    let ch = ch0;
    for (const h of Object.values(db.highlights)) {
      if (h.status === 'pending' && Date.now() - new Date(h.at).getTime() > 7 * 864e5) { drop(h); ch = true; }
      if ((h.status === 'failed' || h.status === 'rejected') && Date.now() - new Date(h.at).getTime() > 3 * 864e5) { delete db.highlights[h.id]; ch = true; }
    }
    for (const g of Object.values(db.moments)) if (g.status !== 'published' && g.status !== 'recording' && Date.now() - Date.parse(g.at) > 8 * 864e5) { for (const h of angles(g.id)) drop(h); delete db.moments[g.id]; ch = true; }
    if (ch) save();
  }
  function drop(h) { for (const ext of ['mp4', 'jpg']) fs.rmSync(path.join(DIR, h.id + '.' + ext), { force: true }); h.status = 'rejected'; h.size = 0; }

  // نشر: اللقطة تنتقل للريلز
  function publish(id, title) {
    const h = db.highlights[id];
    if (!okId(id) || !h || h.status !== 'pending') return { error: 'اللقطة مو موجودة', code: 404 };
    title = String(title || '').trim().slice(0, 150) || h.title || `لقطة من بث ${h.name}`;
    db.kickClips[id] = { id, slug: h.slug, name: h.name, title, by: '', auto: true, duration: h.duration || LEN, created: h.at, kickViews: 0, status: 'ready', size: h.size };
    h.status = 'published'; save();
    log(`لقطة تلقائية: انشرت في الريلز «${title}»`);
    return { ok: true };
  }
  function publishMoment(gid, ids, title) {
    const g = db.moments[gid];
    if (!g || !['pending', 'recording'].includes(g.status)) return { error: 'اللحظة مو موجودة', code: 404 };
    const pick = angles(gid).filter(h => h.status === 'pending' && ids.includes(h.id));
    if (pick.length < 2) return { error: 'اختار زاويتين على الأقل' };
    const t0 = Math.min(...pick.map(h => h.rec || Date.parse(h.at)));
    g.angles = pick.map(h => ({ id: h.id, slug: h.slug, name: h.name, duration: h.duration || LEN, off: Math.max(0, Math.round(((h.rec || t0) - t0) / 100) / 10) }));
    g.title = String(title || '').trim().slice(0, 150) || g.title || 'لحظة من كل الزوايا';
    g.status = 'published'; g.pubAt = new Date().toISOString(); g.synced = true;
    for (const h of pick) h.status = 'moment';
    for (const h of angles(gid)) if (h.status === 'pending') drop(h);
    save(); log(`لحظة من كل الزوايا انشرت «${g.title}» (${pick.length} زوايا)`);
    return { ok: true, id: gid };
  }
  // لحظة من لقطات موجودة في الريلز (يربطها صاحب الموقع بيده بعد ما يتأكد إنها نفس المشهد)
  function createMoment(title, list, synced) {
    const ok = (Array.isArray(list) ? list : []).map(x => ({ k: db.kickClips?.[String(x.id || '')], off: Math.max(0, Math.min(600, +x.off || 0)) })).filter(x => x.k && x.k.status === 'ready' && !x.k.hidden);
    if (ok.length < 2) return { error: 'اختار لقطتين على الأقل' };
    if (new Set(ok.map(x => x.k.id)).size !== ok.length) return { error: 'نفس اللقطة مكررة' };
    title = String(title || '').trim().slice(0, 150); if (!title) return { error: 'اكتب عنوان اللحظة' };
    const gid = 'mg-' + crypto.randomBytes(5).toString('hex');
    db.moments[gid] = { id: gid, at: ok.map(x => x.k.created).sort()[0] || new Date().toISOString(), why: 'ربط يدوي من اللوحة', title, status: 'published', pubAt: new Date().toISOString(), synced: !!synced,
      angles: ok.map(x => ({ id: x.k.id, slug: x.k.slug, name: x.k.name, duration: x.k.duration || 60, off: x.off, src: `/kclip/${x.k.id}.mp4`, img: `/kclip/${x.k.id}.jpg` })) };
    save(); log(`لحظة من كل الزوايا انربطت يدوياً «${title}» (${ok.length} زوايا)`);
    return { ok: true, id: gid };
  }
  function rejectMoment(gid) {
    const g = db.moments[gid]; if (!g) return { error: 'اللحظة مو موجودة', code: 404 };
    if (angles(gid).some(h => h.status === 'recording')) return { error: 'استنى لين يخلص التسجيل' };
    for (const h of angles(gid)) drop(h);
    if (g.status === 'published') for (const a of g.angles || []) if (!a.src) { fs.rmSync(path.join(DIR, a.id + '.mp4'), { force: true }); fs.rmSync(path.join(DIR, a.id + '.jpg'), { force: true }); }
    delete db.moments[gid]; save(); return { ok: true };
  }
  const pubM = g => ({ id: g.id, title: g.title, at: g.at, synced: g.synced !== false, angles: g.angles.map(a => ({ ...a, src: a.src || `/mvid/${a.id}.mp4`, img: a.img || `/mvid/${a.id}.jpg` })) });
  function moments() { return Object.values(db.moments).filter(g => g.status === 'published').sort((a, b) => b.at.localeCompare(a.at)).slice(0, 60).map(pubM); }
  function moment(id) { const g = db.moments[id]; return g && g.status === 'published' ? pubM(g) : null; }
  // ملفات زوايا اللحظات المنشورة (للزوار)
  function serveMoment(req, res, name, SEC) {
    const m = /^(hl-[a-f0-9]{10})\.(mp4|jpg)$/.exec(name), h = m && db.highlights[m[1]];
    if (!h || h.status !== 'moment' || db.moments[h.group]?.status !== 'published') { res.writeHead(404); return res.end(); }
    return sendFile(req, res, name, m[2], SEC, 'public, max-age=604800');
  }
  function reject(id) {
    const h = db.highlights[id];
    if (!okId(id) || !h) return { error: 'اللقطة مو موجودة', code: 404 };
    if (h.status === 'recording') return { error: 'استنى لين يخلص التسجيل' };
    drop(h); save(); return { ok: true };
  }
  // للوحة التحكم بس: مشاهدة اللقطة قبل النشر
  function serve(req, res, name, SEC) {
    const m = /^(hl-[a-f0-9]{10})\.(mp4|jpg)$/.exec(name), h = m && db.highlights[m[1]];
    if (!h || !['pending', 'moment'].includes(h.status)) { res.writeHead(404); return res.end(); }
    return sendFile(req, res, name, m[2], SEC, 'private, no-store');
  }
  function sendFile(req, res, name, ext, SEC, cache) {
    const m = [0, 0, ext];
    const file = path.join(DIR, name);
    let st; try { st = fs.statSync(file); } catch { res.writeHead(404); return res.end(); }
    const base = { ...SEC, 'Content-Type': m[2] === 'mp4' ? 'video/mp4' : 'image/jpeg', 'Accept-Ranges': 'bytes', 'Cache-Control': cache };
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (r && m[2] === 'mp4') {
      let a = r[1] ? +r[1] : st.size - +r[2], b = r[1] && r[2] ? +r[2] : st.size - 1;
      if (isNaN(a) || a < 0 || a >= st.size || b < a) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      b = Math.min(b, st.size - 1);
      res.writeHead(206, { ...base, 'Content-Range': `bytes ${a}-${b}/${st.size}`, 'Content-Length': b - a + 1 });
      return fs.createReadStream(file, { start: a, end: b }).pipe(res);
    }
    res.writeHead(200, { ...base, 'Content-Length': st.size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  }
  function status(liveItems = []) {
    const all = Object.values(db.highlights).sort((a, b) => b.at.localeCompare(a.at));
    return { on: db.settings.hlOn !== false, lastError: state.lastError,
      items: all.filter(h => !h.group && ['pending', 'recording', 'failed'].includes(h.status)).slice(0, 40),
      groups: Object.values(db.moments).filter(g => g.status !== 'published').sort((a, b) => b.at.localeCompare(a.at)).slice(0, 15).map(g => ({ ...g, angles: angles(g.id).filter(h => h.status !== 'rejected') })),
      momentsPublished: Object.values(db.moments).filter(g => g.status === 'published').map(g => ({ id: g.id, title: g.title, at: g.at, n: g.angles.length })).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20),
      published: all.filter(h => h.status === 'published').length,
      live: liveItems.map(k => ({ slug: k.slug, name: k.name, viewers: k.viewers, rec: recording.has(k.slug) })) };
  }
  return { sample, record, recordMoment, publish, reject, serve, status, publishMoment, rejectMoment, createMoment, moments, moment, serveMoment };
};
