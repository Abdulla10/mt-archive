// الريلز: كلبات كيك من بثوث ميستري، تنسحب وتنحفظ في الموقع بروحها
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

module.exports = function kickClips({ db, save, log, DATA_DIR }) {
  const DIR = path.join(DATA_DIR, 'kclips');
  fs.mkdirSync(DIR, { recursive: true });
  db.kickClips ??= {};
  db.kickMTStreams ??= {};              // أرقام بثوث ميستري (عشان نعرف الكلب من بث ميستري)
  db.settings.kclipMaxGB ??= 5;         // حد مساحة الريلز
  const MT = /(^|[^a-z])(mt|mtrp|mtrd)([^a-z]|$)|ميستري|مستري|mystery\s*town/i;
  const BAD = /ريسبكت|ريسبيكت|رسبكت|respect|\brsp\b|جناز[ةه]/i;
  const SINCE = '2024-01-01';
  const state = { running: false, lastRun: null, lastError: null, found: 0 };
  const okId = id => /^[\w-]{6,64}$/.test(id || '');

  function run(cmd, args, { timeout = 60e3, capture = true } = {}) {
    return new Promise((ok, bad) => {
      const p = spawn(cmd, args, { stdio: ['ignore', capture ? 'pipe' : 'ignore', 'pipe'] });
      let out = '', err = '';
      p.stdout?.on('data', d => { out += d; if (out.length > 8e6) p.kill(); });
      p.stderr.on('data', d => { err = (err + d).slice(-2000); });
      const t = setTimeout(() => { p.kill('SIGKILL'); bad(new Error('أخذ وقت طويل')); }, timeout);
      p.on('error', e => { clearTimeout(t); bad(e); });
      p.on('close', code => { clearTimeout(t); code === 0 ? ok(out) : bad(new Error(err.trim().split('\n').pop() || 'فشل ' + cmd)); });
    });
  }
  async function getJSON(url) {
    const py = 'import sys\nfrom curl_cffi import requests\nr=requests.get(sys.argv[1],impersonate="chrome",timeout=30)\nprint(r.status_code)\nprint(r.text)';
    const out = await run('python3', ['-c', py, url]);
    const i = out.indexOf('\n'), code = +out.slice(0, i);
    if (code !== 200) throw new Error('كيك رد برقم ' + code);
    return JSON.parse(out.slice(i + 1));
  }
  // نسجّل البث إنه بث ميستري (يناديها أرشيف كيك لما يشوف بث عنوانه ميستري)
  function markStream(id, title) {
    if (id == null) return;
    const k = String(id);
    if (MT.test(title || '') && !BAD.test(title || '')) db.kickMTStreams[k] = 1;
    else if (BAD.test(title || '')) db.kickMTStreams[k] = -1;
  }
  const isoDate = s => { const d = new Date(String(s || '').replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(s || '') ? '' : 'Z')); return isNaN(d) ? '' : d.toISOString(); };

  function accept(c, name) {
    const id = String(c.id || '');
    if (!okId(id) || db.kickClips[id]) return null;
    const title = String(c.title || '').trim();
    if (BAD.test(title)) return null;
    if (c.privacy && !/public/i.test(c.privacy)) return null;
    const dur = Math.round(+c.duration || 0);
    if (dur > 90) return null;
    const created = isoDate(c.created_at || c.started_at);
    if (!created || created < SINCE) return null;
    const st = c.livestream_id != null ? db.kickMTStreams[String(c.livestream_id)] : undefined;
    if (st === -1) return null;
    // الكلب لازم يكون من بث عنوانه ميستري، أو عنوان الكلب نفسه فيه ميستري
    if (st !== 1 && !MT.test(title)) return null;
    const slug = String(c.channel?.slug || name).toLowerCase();
    return { id, slug, name, title: title.slice(0, 150) || `كلب من بث ${name}`, by: String(c.creator?.username || c.creator?.slug || '').slice(0, 40),
      duration: dur, created, kickViews: +(c.view_count ?? c.views) || 0, src: String(c.video_url || c.clip_url || ''), status: 'queued', size: 0 };
  }

  async function download(k) {
    const file = path.join(DIR, k.id + '.mp4'), tmp = path.join(DIR, k.id + '.part.mp4');
    let lastErr;
    const urls = [`https://kick.com/${k.slug}/clips/${k.id}`, k.src].filter(u => /^https:\/\/[\w.-]*kick\.com\//.test(u));
    for (const url of urls) {
      try {
        await run('yt-dlp', ['--impersonate', 'chrome', '--no-progress', '--no-part', '-f', 'best[height<=720]/best', '--remux-video', 'mp4', '-o', tmp, url], { timeout: 10 * 60e3, capture: false });
        lastErr = null; break;
      } catch (e) { lastErr = e; fs.rmSync(tmp, { force: true }); }
    }
    try {
      if (lastErr) throw lastErr;
      if (!fs.existsSync(tmp)) throw new Error('ما انحفظ الملف');
      await run('ffmpeg', ['-y', '-v', 'error', '-i', tmp, '-c', 'copy', '-movflags', '+faststart', file], { timeout: 5 * 60e3, capture: false });
      fs.rmSync(tmp, { force: true });
      await run('ffmpeg', ['-y', '-v', 'error', '-ss', String(Math.min(2, (k.duration || 4) / 2)), '-i', file, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', path.join(DIR, k.id + '.jpg')], { timeout: 60e3, capture: false }).catch(() => {});
      k.size = fs.statSync(file).size; k.status = 'ready'; delete k.error; delete k.src;
    } catch (e) {
      for (const f of [tmp, file]) fs.rmSync(f, { force: true });
      k.tries = (k.tries || 0) + 1; k.status = k.tries >= 3 ? 'failed' : 'queued'; k.error = e.message.slice(0, 200);
      state.lastError = e.message;
    }
    save();
  }
  function enforceLimit() {
    const ready = Object.values(db.kickClips).filter(k => k.status === 'ready').sort((a, b) => a.created.localeCompare(b.created));
    let used = ready.reduce((s, k) => s + (k.size || 0), 0);
    while (used > (+db.settings.kclipMaxGB || 5) * 1e9 && ready.length > 1) {
      const k = ready.shift(); used -= k.size || 0;
      for (const ext of ['mp4', 'jpg']) fs.rmSync(path.join(DIR, k.id + '.' + ext), { force: true });
      k.status = 'pruned'; k.size = 0;
    }
  }

  async function tick() {
    if (state.running || !(db.settings.kick || []).length) return;
    state.running = true;
    try {
      for (const name of db.settings.kick || []) {
        const slug = name.toLowerCase();
        let j;
        try { j = await getJSON(`https://kick.com/api/v2/channels/${encodeURIComponent(slug)}/clips?sort=date&time=all`); }
        catch (e) { state.lastError = `${name}: ${e.message}`; continue; }
        const list = Array.isArray(j) ? j : j.clips || j.data || [];
        for (const c of list) {
          const k = accept(c, name);
          if (k) { db.kickClips[k.id] = k; state.found++; log(`ريلز: كلب جديد «${k.title}» من بث ${name}`); }
        }
      }
      save();
      const q = Object.values(db.kickClips).filter(k => k.status === 'queued').sort((a, b) => b.created.localeCompare(a.created)).slice(0, 40);
      for (const k of q) await download(k);
      enforceLimit(); save();
    } catch (e) { state.lastError = e.message; }
    finally { state.running = false; state.lastRun = new Date().toISOString(); }
  }

  const pub = k => ({ id: k.id, title: k.title, name: k.name, slug: k.slug, by: k.by, auto: !!k.auto, duration: k.duration, created: k.created, views: k.kickViews });
  const ready = () => Object.values(db.kickClips).filter(k => k.status === 'ready' && !k.hidden).sort((a, b) => b.created.localeCompare(a.created));
  function list(offset = 0, first = '') {
    let all = ready();
    if (first) { const f = all.find(k => k.id === first); if (f) all = [f, ...all.filter(k => k !== f)]; }
    return { total: all.length, items: all.slice(offset, offset + 12).map(pub) };
  }
  function get(id) { const k = db.kickClips[id]; return k && k.status === 'ready' && !k.hidden ? pub(k) : null; }
  function serve(req, res, name, SEC) {
    const m = /^([\w-]{6,64})\.(mp4|jpg)$/.exec(name), k = m && db.kickClips[m[1]];
    if (!k || k.status !== 'ready' || k.hidden) { res.writeHead(404); return res.end(); }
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
  function status() {
    const all = Object.values(db.kickClips);
    return { ...state, ready: all.filter(k => k.status === 'ready' && !k.hidden).length, queued: all.filter(k => k.status === 'queued').length,
      failed: all.filter(k => k.status === 'failed').length, usedGB: +(all.reduce((s, k) => s + (k.size || 0), 0) / 1e9).toFixed(2),
      items: all.filter(k => !k.hidden && k.status !== 'pruned').sort((a, b) => b.created.localeCompare(a.created)).slice(0, 40)
        .map(k => ({ ...pub(k), status: k.status, error: k.error || '' })) };
  }
  function remove(id) {
    const k = db.kickClips[id]; if (!k) return false;
    for (const ext of ['mp4', 'jpg']) fs.rmSync(path.join(DIR, id + '.' + ext), { force: true });
    k.hidden = true; k.status = 'removed'; k.size = 0; save(); return true;
  }
  setTimeout(tick, 90e3);
  setInterval(tick, 20 * 60e3);
  return { tick, list, get, serve, status, remove, markStream };
};
