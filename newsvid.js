// فيديوهات الأخبار: صاحب الموقع يرفع مقطع من جواله (على أجزاء صغيرة)، والسيرفر يجهّزه للتشغيل على كل الأجهزة
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

module.exports = function newsVid({ db, save, log, DATA_DIR, MEDIA_DIR }) {
  const DIR = path.join(DATA_DIR, 'news'), TMP = path.join(DIR, 'tmp');
  fs.mkdirSync(TMP, { recursive: true });
  db.newsVids ??= {};
  const MAX = 500 * 1024 * 1024, CHUNK = 1000 * 1024;
  const ok = id => /^n[a-f0-9]{10}$/.test(id || '');
  const queue = []; let busy = false;

  function run(args, timeout = 30 * 60e3) {
    return new Promise((res, rej) => {
      const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = ''; p.stderr.on('data', d => { err = (err + d).slice(-800); });
      const t = setTimeout(() => p.kill('SIGKILL'), timeout);
      p.on('error', e => { clearTimeout(t); rej(e); });
      p.on('close', c => { clearTimeout(t); c === 0 ? res() : rej(new Error(err.trim().split('\n').pop() || 'فشل التجهيز')); });
    });
  }
  function probe(file) {
    return new Promise(res => {
      const p = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_name,codec_type', '-of', 'json', file]);
      let o = ''; p.stdout.on('data', d => { o += d; });
      p.on('close', () => { try { const j = JSON.parse(o); res({ dur: +j.format.duration || 0, v: (j.streams || []).find(s => s.codec_type === 'video')?.codec_name, a: (j.streams || []).find(s => s.codec_type === 'audio')?.codec_name }); } catch { res({ dur: 0 }); } });
      p.on('error', () => res({ dur: 0 }));
    });
  }
  // نحوله لـ mp4 (H.264) عشان يشتغل على الآيفون والأندرويد والكمبيوتر، ونطلع منه صورة
  async function work() {
    if (busy) return; busy = true;
    while (queue.length) {
      const id = queue.shift(), m = db.newsVids[id]; if (!m) continue;
      const src = path.join(TMP, id + '.up'), out = path.join(DIR, id + '.mp4');
      try {
        const info = await probe(src);
        if (!info.v) throw new Error('الملف مو فيديو');
        if (info.v === 'h264' && (!info.a || info.a === 'aac')) await run(['-i', src, '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', '-movflags', '+faststart', out]);
        else await run(['-i', src, '-map', '0:v:0', '-map', '0:a:0?', '-vf', "scale='min(1280,iw)':-2", '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '25', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', out]);
        await run(['-ss', String(Math.min(3, (info.dur || 2) / 2)), '-i', out, '-frames:v', '1', '-vf', 'scale=960:-2', '-q:v', '4', path.join(DIR, id + '.jpg')]).catch(() => {});
        Object.assign(m, { status: 'ready', size: fs.statSync(out).size, duration: Math.round(info.dur), error: '' });
        log(`فيديو خبر جاهز (${Math.round(m.size / 1e6)} ميجا)`);
      } catch (e) { m.status = 'failed'; m.error = e.message; fs.rmSync(out, { force: true }); }
      fs.rmSync(src, { force: true }); save();
    }
    busy = false;
  }
  // رفع جزء: الجزء الأول يبدأ الملف، وآخر جزء يبدأ التجهيز
  async function upload(req, res, q, send) {
    const i = +q.i, total = +q.total, size = +q.size;
    if (!Number.isInteger(i) || !Number.isInteger(total) || i < 0 || total < 1 || i >= total || total > Math.ceil(MAX / (CHUNK / 2))) return send(res, 400, { error: 'طلب غلط' });
    if (!(size > 0 && size <= MAX)) return send(res, 400, { error: 'الفيديو أكبر من ٥٠٠ ميجا' });
    let id = q.id;
    if (i === 0) { id = 'n' + crypto.randomBytes(5).toString('hex'); db.newsVids[id] = { id, status: 'uploading', got: 0, size, at: new Date().toISOString() }; }
    const m = ok(id) && db.newsVids[id]; if (!m || m.status !== 'uploading') return send(res, 400, { error: 'الرفع انقطع، ابدأ من جديد' });
    if (i !== (m.next || 0)) return send(res, 409, { error: 'جزء مو بالترتيب', next: m.next || 0 });
    const file = path.join(TMP, id + '.up');
    let n = 0;
    try {
      await new Promise((ok2, bad) => {
        const w = fs.createWriteStream(file, { flags: i === 0 ? 'w' : 'a' });
        req.on('data', c => { n += c.length; if (n > CHUNK || m.got + n > MAX) { bad(new Error('كبير')); req.destroy(); w.destroy(); } else w.write(c); });
        req.on('end', () => w.end(ok2)); req.on('error', bad); w.on('error', bad);
      });
    } catch (e) { return send(res, 413, { error: 'الجزء كبير' }); }
    m.got += n; m.next = i + 1;
    if (i === total - 1) { m.status = 'processing'; queue.push(id); save(); work(); }
    return send(res, 200, { id, next: m.next, status: m.status });
  }
  const status = id => { const m = ok(id) && db.newsVids[id]; return m ? { id, status: m.status, duration: m.duration || 0, error: m.error || '' } : null; };
  const pub = id => { const m = ok(id) && db.newsVids[id]; return m && m.status === 'ready' ? { id, duration: m.duration } : null; };
  function remove(id) { if (!ok(id)) return; fs.rmSync(path.join(DIR, id + '-og.jpg'), { force: true }); fs.rmSync(path.join(DIR, id + '-s.jpg'), { force: true }); fs.rmSync(path.join(DIR, id + '-s.webp'), { force: true }); for (const e of ['mp4', 'jpg', 'webp']) fs.rmSync(path.join(DIR, id + '.' + e), { force: true }); delete db.newsVids[id]; }
  // صورة المشاركة (إكس وواتساب): لقطة من الفيديو داخل إطار البلدة الغامضة، تنسوى مرة وحدة
  const FRAME = path.join(__dirname, 'public', 'img', 'og-frame.png');
  const ogBusy = new Map();
  function og(id) {
    const out = path.join(DIR, id + '-og.jpg'), src = path.join(DIR, id + '.jpg');
    if (fs.existsSync(out)) return Promise.resolve(out);
    if (!fs.existsSync(src) || !fs.existsSync(FRAME)) return Promise.resolve(null);
    if (!ogBusy.has(id)) ogBusy.set(id, run(['-i', src, '-i', FRAME, '-filter_complex', '[0]scale=1200:630:force_original_aspect_ratio=increase,crop=1200:630[a];[a][1]overlay', '-q:v', '3', out], 30e3)
      .then(() => out, () => null).finally(() => ogBusy.delete(id)));
    return ogBusy.get(id);
  }
  // صورة صغيرة (640) للقوائم، أخف بوايد على الجوال
  const smBusy = new Map();
  function small(id) {
    const out = path.join(DIR, id + '-s.jpg'), src = path.join(DIR, id + '.jpg');
    if (fs.existsSync(out)) return Promise.resolve(out);
    if (!fs.existsSync(src)) return Promise.resolve(null);
    if (!smBusy.has(id)) smBusy.set(id, run(['-i', src, '-vf', 'scale=640:-2', '-q:v', '5', out], 30e3).then(() => out, () => null).finally(() => smBusy.delete(id)));
    return smBusy.get(id);
  }
  // نسخة WebP (أخف بحوالي الثلث بنفس الوضوح)
  const wpBusy = new Map();
  function webp(id, sm) {
    const out = path.join(DIR, id + (sm ? '-s' : '') + '.webp'), src = path.join(DIR, id + '.jpg');
    if (fs.existsSync(out)) return Promise.resolve(out);
    if (!fs.existsSync(src)) return Promise.resolve(null);
    const k = id + sm;
    if (!wpBusy.has(k)) wpBusy.set(k, run(['-i', src, ...(sm ? ['-vf', 'scale=640:-2'] : []), '-c:v', 'libwebp', '-quality', '78', out], 30e3).then(() => out, () => null).finally(() => wpBusy.delete(k)));
    return wpBusy.get(k);
  }
  async function serve(req, res, name, SEC) {
    const wp = /^(n[a-f0-9]{10})(-s)?\.webp$/.exec(name);
    if (wp && db.newsVids[wp[1]]?.status === 'ready') {
      let f = await webp(wp[1], !!wp[2]), type = 'image/webp';
      if (!f) { f = path.join(DIR, wp[1] + '.jpg'); type = 'image/jpeg'; }   // إذا ما قدرنا نحوّل، نرسل الأصلية
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { ...SEC, 'Content-Type': type, 'Cache-Control': 'public, max-age=604800' }); return fs.createReadStream(f).pipe(res);
    }
    const sm1 = /^(n[a-f0-9]{10})-s\.jpg$/.exec(name);
    if (sm1 && db.newsVids[sm1[1]]?.status === 'ready') {
      const f = await small(sm1[1]); if (!f) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { ...SEC, 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=604800' }); return fs.createReadStream(f).pipe(res);
    }
    const og1 = /^(n[a-f0-9]{10})-og\.jpg$/.exec(name);
    if (og1 && db.newsVids[og1[1]]?.status === 'ready') {
      const f = await og(og1[1]); if (!f) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { ...SEC, 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400' }); return fs.createReadStream(f).pipe(res);
    }
    const mm = /^(n[a-f0-9]{10})\.(mp4|jpg)$/.exec(name), m = mm && db.newsVids[mm[1]];
    if (!m || m.status !== 'ready') { res.writeHead(404); return res.end(); }
    const file = path.join(DIR, name); let st; try { st = fs.statSync(file); } catch { res.writeHead(404); return res.end(); }
    const base = { ...SEC, 'Content-Type': mm[2] === 'mp4' ? 'video/mp4' : 'image/jpeg', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=604800' };
    const r = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (r && mm[2] === 'mp4') {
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
  // أخبار جاهزة مع الكود (فيديو في مجلد media) تنضاف مرة وحدة
  try {
    const seedFile = path.join(MEDIA_DIR, 'news-seed.json');
    if (fs.existsSync(seedFile)) {
      db.state.newsSeeded ??= [];
      db.state.newsSeedRev ??= {};
      for (const s of JSON.parse(fs.readFileSync(seedFile, 'utf8'))) {
        if (db.state.newsSeeded.includes(s.key)) {
          // نسخة أحدث من نفس الفيديو (مثلاً بدقة أعلى): نبدّل الملف بدون ما نكرر الخبر
          if (s.rev && db.state.newsSeedRev[s.key] !== s.rev) {
            const n = db.news.find(x => x.title === s.title && x.file);
            if (n && db.newsVids[n.file]) {
              fs.copyFileSync(path.join(MEDIA_DIR, s.video), path.join(DIR, n.file + '.mp4'));
              if (s.thumb) fs.copyFileSync(path.join(MEDIA_DIR, s.thumb), path.join(DIR, n.file + '.jpg'));
              fs.rmSync(path.join(DIR, n.file + '-og.jpg'), { force: true }); fs.rmSync(path.join(DIR, n.file + '-s.jpg'), { force: true });
              db.newsVids[n.file].size = fs.statSync(path.join(DIR, n.file + '.mp4')).size;
            }
            db.state.newsSeedRev[s.key] = s.rev;
          }
          continue;
        }
        db.state.newsSeedRev[s.key] = s.rev || 1;
        const id = 'n' + crypto.randomBytes(5).toString('hex');
        fs.copyFileSync(path.join(MEDIA_DIR, s.video), path.join(DIR, id + '.mp4'));
        if (s.thumb) fs.copyFileSync(path.join(MEDIA_DIR, s.thumb), path.join(DIR, id + '.jpg'));
        db.newsVids[id] = { id, status: 'ready', size: fs.statSync(path.join(DIR, id + '.mp4')).size, duration: s.duration || 0, at: new Date().toISOString() };
        db.news.unshift({ id: crypto.randomBytes(5).toString('hex'), title: s.title, body: s.body, video: '', file: id, date: s.date || new Date().toISOString() });
        db.state.newsSeeded.push(s.key);
      }
      save();
    }
  } catch (e) { console.error('news seed', e.message); }
  // نظافة: رفع ما كمل من يوم يتمسح
  setInterval(() => { for (const m of Object.values(db.newsVids)) if (m.status === 'uploading' && Date.now() - new Date(m.at) > 864e5) { fs.rmSync(path.join(TMP, m.id + '.up'), { force: true }); delete db.newsVids[m.id]; } }, 3600e3);
  return { upload, status, pub, remove, serve };
};
