// قص لقطة: الزوار يقصون لقطة قصيرة من بث محفوظ ويشاركونها
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

module.exports = function clips({ db, save, log, DATA_DIR }) {
  const DIR = path.join(DATA_DIR, 'clips'), VODS = path.join(DATA_DIR, 'vods');
  fs.mkdirSync(DIR, { recursive: true });
  db.clips ??= {};
  const MIN = 5, MAX = 90, MAX_GB = 3;
  const BAD = /ريسبكت|ريسبيكت|رسبكت|respect|\brsp\b|جناز[ةه]|https?:|www\.|\.com/i;
  const queue = [], hits = new Map();
  let busy = false;
  // اللقطات اللي كانت تنقص لما طفى السيرفر نرجعها للطابور
  for (const c of Object.values(db.clips)) if (c.status === 'working') { c.status = 'queued'; queue.push(c.id); }

  function ffmpeg(args) {
    return new Promise((ok, bad) => {
      const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = ''; p.stderr.on('data', d => { err = (err + d).slice(-1000); });
      const t = setTimeout(() => p.kill('SIGKILL'), 180e3);
      p.on('error', e => { clearTimeout(t); bad(e); });
      p.on('close', code => { clearTimeout(t); code === 0 ? ok() : bad(new Error(err.trim().split('\n').pop() || 'فشل القص')); });
    });
  }
  // إذا اللقطات زادت عن الحد نحذف الأقدم
  function enforceLimit() {
    const ready = Object.values(db.clips).filter(c => c.status === 'ready').sort((a, b) => a.created.localeCompare(b.created));
    let used = ready.reduce((s, c) => s + (c.size || 0), 0);
    while (used > MAX_GB * 1e9 && ready.length) {
      const c = ready.shift(); used -= c.size || 0; drop(c.id);
    }
  }
  function drop(id) {
    for (const ext of ['mp4', 'jpg']) fs.rmSync(path.join(DIR, id + '.' + ext), { force: true });
    delete db.clips[id];
  }
  async function work() {
    if (busy) return; busy = true;
    while (queue.length) {
      const c = db.clips[queue.shift()]; if (!c) continue;
      c.status = 'working'; save();
      const src = path.join(VODS, c.uuid + '.mp4'), out = path.join(DIR, c.id + '.mp4');
      try {
        await ffmpeg(['-ss', String(c.start), '-i', src, '-t', String(c.end - c.start), '-map', '0:v:0', '-map', '0:a:0?',
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out]);
        await ffmpeg(['-ss', String(Math.min(1, (c.end - c.start) / 2)), '-i', out, '-frames:v', '1', '-q:v', '4', path.join(DIR, c.id + '.jpg')]).catch(() => {});
        c.size = fs.statSync(out).size; c.status = 'ready'; delete c.error;
        log(`لقطة جديدة «${c.title}» من بث ${c.name}`);
        enforceLimit();
      } catch (e) {
        c.status = 'failed'; c.error = e.message; fs.rmSync(out, { force: true });
        log(`فشل قص لقطة: ${e.message}`);
      }
      save();
    }
    busy = false;
  }

  // طلب قص جديد
  function create(body, ip) {
    const v = (db.kickVods || {})[String(body.uuid || '')];
    if (!v || v.status !== 'saved' || v.hidden) return { error: 'البث مو موجود' };
    const start = Math.round(+body.start * 10) / 10, end = Math.round(+body.end * 10) / 10;
    if (!isFinite(start) || !isFinite(end) || start < 0 || end > (v.duration || 0) + 1) return { error: 'الوقت غلط' };
    if (end - start < MIN) return { error: `اللقطة لازم تكون ${MIN} ثواني أو أكثر` };
    if (end - start > MAX) return { error: `أطول لقطة ${MAX} ثانية` };
    const title = String(body.title || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (title && BAD.test(title)) return { error: 'العنوان فيه كلام ممنوع أو رابط' };
    // ما نقص نفس اللقطة مرتين
    const same = Object.values(db.clips).find(c => c.uuid === v.uuid && c.start === start && c.end === end && c.status !== 'failed');
    if (same) return { id: same.id };
    const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < 3600e3);
    if (list.length >= 10) return { error: 'قصّيت لقطات كثيرة، جرّب بعد ساعة', code: 429 };
    if (queue.length >= 20) return { error: 'في لقطات كثيرة تنقص الحين، جرّب بعد شوي', code: 429 };
    list.push(now); hits.set(ip, list);
    const id = crypto.randomBytes(6).toString('base64url').replace(/[-_]/g, 'x').slice(0, 8);
    db.clips[id] = { id, uuid: v.uuid, name: v.name, slug: v.slug, vodTitle: v.title, title: title || `لقطة من بث ${v.name}`,
      start, end, created: new Date().toISOString(), status: 'queued', views: 0 };
    queue.push(id); save(); work();
    return { id };
  }
  const pub = c => ({ id: c.id, title: c.title, name: c.name, slug: c.slug, vodTitle: c.vodTitle, uuid: c.uuid, start: c.start, dur: Math.round(c.end - c.start), created: c.created, status: c.status, views: c.views || 0 });
  function get(id) { const c = db.clips[id]; return c && !c.hidden ? pub(c) : null; }
  function list(offset = 0) {
    return Object.values(db.clips).filter(c => c.status === 'ready' && !c.hidden)
      .sort((a, b) => b.created.localeCompare(a.created)).slice(offset, offset + 24).map(pub);
  }
  function serve(req, res, name, SEC) {
    const m = /^([\w]{8})\.(mp4|jpg)$/.exec(name), c = m && db.clips[m[1]];
    if (!c || c.status !== 'ready' || c.hidden) { res.writeHead(404); return res.end(); }
    const file = path.join(DIR, name);
    let st; try { st = fs.statSync(file); } catch { res.writeHead(404); return res.end(); }
    const base = { ...SEC, 'Content-Type': m[2] === 'mp4' ? 'video/mp4' : 'image/jpeg', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=604800' };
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
  function view(id) { const c = db.clips[id]; if (c && c.status === 'ready') { c.views = (c.views || 0) + 1; save(); } }
  // للوحة التحكم
  function admin() {
    return Object.values(db.clips).sort((a, b) => b.created.localeCompare(a.created)).slice(0, 60)
      .map(c => ({ ...pub(c), size: c.size || 0, error: c.error || '' }));
  }
  function remove(id) { if (!db.clips[id]) return false; drop(id); save(); return true; }
  return { create, get, list, serve, view, admin, remove, raw: id => db.clips[id] };
};
