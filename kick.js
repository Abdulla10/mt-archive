// أرشيف بثوث كيك: يحفظ بثوث ستريمرز ميستري (اللي عنوانها فيه MT) في الموقع للأبد
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

module.exports = function kickArchive({ db, save, log, DATA_DIR, onLive = () => {}, onStream = () => {}, onPoll = () => {}, extra = () => [] }) {
  const DIR = path.join(DATA_DIR, 'vods');
  fs.mkdirSync(DIR, { recursive: true });
  db.kickVods ??= {};
  db.settings.kickQuality ??= 480;      // أعلى دقة نحفظها (توفير مساحة)
  if ((db.state.kickCfgVer || 0) < 1) { db.settings.kickQuality = 480; db.state.kickCfgVer = 1; } // طلب صاحب الموقع: 480
  if ((db.state.kickCfgVer || 0) < 2) { // طلب صاحب الموقع: إضافة قناة 3bdulla لقسم البثوث (مرة وحدة، وبعدها التحكم من اللوحة)
    db.settings.kick ??= [];
    if (!db.settings.kick.some(n => String(n).toLowerCase() === '3bdulla')) db.settings.kick.push('3bdulla');
    db.state.kickCfgVer = 2;
  }
  db.settings.kickMaxGB ??= 30;         // حد أرشيف البثوث: إذا زاد ينحذف أقدم بث
  db.settings.kickMinFreeGB ??= 8;      // نوقف الحفظ إذا المساحة الفاضية أقل من كذا
  const MT = /(^|[^a-z])(mt|mtrp|mtrd)([^a-z]|$)|ميستري|مستري|mystery\s*town/i;
  const state = { running: false, current: null, lastRun: null, lastError: null };

  function run(cmd, args, { timeout = 60e3, capture = true } = {}) {
    return new Promise((ok, bad) => {
      const p = spawn(cmd, args, { stdio: ['ignore', capture ? 'pipe' : 'ignore', 'pipe'] });
      let out = '', err = '';
      p.stdout?.on('data', d => { out += d; if (out.length > 5e6) p.kill(); });
      p.stderr.on('data', d => { err = (err + d).slice(-2000); });
      const t = setTimeout(() => { p.kill('SIGKILL'); bad(new Error('أخذ وقت طويل')); }, timeout);
      p.on('error', e => { clearTimeout(t); bad(e); });
      p.on('close', code => { clearTimeout(t); code === 0 ? ok(out) : bad(new Error(err.trim().split('\n').pop() || 'فشل ' + cmd)); });
    });
  }
  // كيك يحجب الطلبات العادية، فنطلب كأننا متصفح كروم
  async function getJSON(url) {
    const py = 'import sys\nfrom curl_cffi import requests\nr=requests.get(sys.argv[1],impersonate="chrome",timeout=30)\nprint(r.status_code)\nprint(r.text)';
    const out = await run('python3', ['-c', py, url]);
    const i = out.indexOf('\n'), code = +out.slice(0, i);
    if (code !== 200) throw new Error('كيك رد برقم ' + code);
    return JSON.parse(out.slice(i + 1));
  }
  // إذا الأرشيف زاد عن الحد، نحذف أقدم بث (ويظل مسجل عشان ما ينحفظ مرة ثانية)
  function enforceLimit() {
    const max = (+db.settings.kickMaxGB || 30) * 1e9;
    const saved = Object.values(db.kickVods).filter(v => v.status === 'saved').sort((a, b) => a.date.localeCompare(b.date));
    let used = saved.reduce((s, v) => s + (v.size || 0), 0);
    while (used > max && saved.length > 1) {
      const v = saved.shift();
      for (const ext of ['mp4', 'jpg']) fs.rmSync(path.join(DIR, v.uuid + '.' + ext), { force: true });
      used -= v.size || 0; v.status = 'pruned'; v.size = 0;
      log(`كيك: الأرشيف وصل الحد، انحذف أقدم بث «${v.title}» (${v.name})`);
    }
    save();
  }
  function freeGB() {
    try { const s = fs.statfsSync(DIR); return (s.bavail * s.bsize) / 1e9; } catch { return 999; }
  }
  const usedGB = () => Object.values(db.kickVods).reduce((s, v) => s + (v.size || 0), 0) / 1e9;

  async function scan() {
    for (const name of db.settings.kick || []) {
      const slug = name.toLowerCase();
      let list;
      try { list = await getJSON(`https://kick.com/api/v2/channels/${encodeURIComponent(slug)}/videos`); }
      catch (e) { state.lastError = `${name}: ${e.message}`; log(`كيك ${name}: ${e.message}`); continue; }
      for (const s of Array.isArray(list) ? list : []) {
        onStream(s.id, s.session_title);
        const uuid = s.video?.uuid;
        if (!uuid || !/^[0-9a-f-]{36}$/.test(uuid)) continue;
        const live = s.is_live || !s.duration; // البث للحين شغّال: ننتظر لين يخلص عشان ننحفظه كامل
        const ex = db.kickVods[uuid];
        if (ex) {
          // بث انحفظ وهو للحين شغّال (ناقص): نعيد حفظه كامل بعد ما خلص
          if (!live && !ex.duration && (ex.status === 'saved' || ex.status === 'failed')) {
            for (const ext of ['mp4', 'jpg']) fs.rmSync(path.join(DIR, uuid + '.' + ext), { force: true });
            Object.assign(ex, { duration: Math.round(s.duration / 1000), kickViews: s.views || 0, status: 'queued', size: 0, tries: 0 });
            log(`كيك: بث «${ex.title}» انحفظ ناقص، بنعيد حفظه كامل`);
          }
          continue;
        }
        if (live) continue;
        if (!MT.test(s.session_title || '') || /ريسبكت|ريسبيكت|رسبكت|respect|\brsp\b|جناز[ةه]/i.test(s.session_title || '')) continue; // بس بثوث ميستري، بدون ريسبكت
        db.kickVods[uuid] = {
          uuid, slug, name, title: String(s.session_title || '').slice(0, 200),
          date: (s.start_time || s.created_at || '').replace(' ', 'T') + 'Z',
          duration: Math.round((s.duration || 0) / 1000), kickViews: s.views || 0,
          category: s.categories?.[0]?.name || '', status: 'queued', size: 0,
        };
        log(`كيك: انضاف للحفظ «${s.session_title}» من ${name}`);
      }
      save();
    }
  }

  async function download(v) {
    const file = path.join(DIR, v.uuid + '.mp4'), tmp = file + '.part';
    v.status = 'downloading'; state.current = v.uuid; save();
    const q = +db.settings.kickQuality || 720;
    try {
      let lastErr;
      for (const url of [`https://kick.com/${v.slug}/videos/${v.uuid}`, `https://kick.com/video/${v.uuid}`]) {
        try {
          await run('yt-dlp', ['--impersonate', 'chrome', '--no-progress', '--no-part', '-N', '4',
            '-f', `best[height<=${q}]/best`, '--remux-video', 'mp4', '-o', tmp, url], { timeout: 10 * 3600e3, capture: false });
          lastErr = null; break;
        } catch (e) { lastErr = e; }
      }
      if (lastErr) throw lastErr;
      const got = fs.existsSync(tmp) ? tmp : fs.existsSync(tmp + '.mp4') ? tmp + '.mp4' : null;
      if (!got) throw new Error('ما انحفظ الملف');
      await run('ffmpeg', ['-y', '-v', 'error', '-i', got, '-c', 'copy', '-movflags', '+faststart', file], { timeout: 3600e3, capture: false });
      fs.rmSync(got, { force: true });
      const at = Math.min(600, Math.max(5, Math.floor((v.duration || 60) / 3)));
      await run('ffmpeg', ['-y', '-v', 'error', '-ss', String(at), '-i', file, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', path.join(DIR, v.uuid + '.jpg')], { timeout: 120e3, capture: false }).catch(() => {});
      v.size = fs.statSync(file).size; v.status = 'saved'; v.savedAt = new Date().toISOString();
      log(`كيك: انحفظ «${v.title}» (${(v.size / 1e9).toFixed(1)} جيجا)`);
      enforceLimit();
    } catch (e) {
      for (const f of [tmp, tmp + '.mp4', file]) fs.rmSync(f, { force: true });
      v.tries = (v.tries || 0) + 1;
      v.status = v.tries >= 3 ? 'failed' : 'queued';
      v.error = e.message.slice(0, 200);
      state.lastError = e.message; log(`كيك: فشل حفظ «${v.title}»: ${e.message}`);
    } finally { state.current = null; save(); }
  }

  async function tick() {
    if (state.running || !(db.settings.kick || []).length) return;
    state.running = true;
    try {
      enforceLimit();
      await scan();
      for (const v of Object.values(db.kickVods).filter(x => x.status === 'queued' || x.status === 'downloading').sort((a, b) => b.date.localeCompare(a.date))) {
        if (freeGB() < db.settings.kickMinFreeGB) { state.lastError = 'المساحة الفاضية قليلة، وقفنا الحفظ لين تزيد مساحة السيرفر'; log('كيك: ' + state.lastError); break; }
        await download(v);
      }
    } catch (e) { state.lastError = e.message; }
    finally { state.running = false; state.lastRun = new Date().toISOString(); }
  }

  // ملف الفيديو مع دعم التقديم والتأخير (Range)
  function serve(req, res, name, SEC) {
    const m = /^([0-9a-f-]{36})\.(mp4|jpg)$/.exec(name);
    const v = m && db.kickVods[m[1]];
    if (!v || v.status !== 'saved' || v.hidden) { res.writeHead(404); return res.end(); }
    const file = path.join(DIR, name);
    let st; try { st = fs.statSync(file); } catch { res.writeHead(404); return res.end(); }
    const type = m[2] === 'mp4' ? 'video/mp4' : 'image/jpeg';
    const base = { ...SEC, 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=604800' };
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

  function list() {
    return Object.values(db.kickVods).filter(v => v.status === 'saved' && !v.hidden)
      .sort((a, b) => b.date.localeCompare(a.date))
      .map(({ uuid, slug, name, title, date, duration, kickViews, category }) => ({ uuid, slug, name, title, date, duration, kickViews, category }));
  }
  function status() {
    const all = Object.values(db.kickVods);
    return { ...state, saved: all.filter(v => v.status === 'saved').length, queued: all.filter(v => v.status === 'queued').length,
      failed: all.filter(v => v.status === 'failed').length, usedGB: +usedGB().toFixed(1), freeGB: +freeGB().toFixed(1), maxGB: +db.settings.kickMaxGB || 30, quality: (+db.settings.kickQuality || 480) + 'p',
      items: all.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40) };
  }
  function remove(uuid) {
    const v = db.kickVods[uuid]; if (!v) return false;
    for (const ext of ['mp4', 'jpg']) fs.rmSync(path.join(DIR, uuid + '.' + ext), { force: true });
    v.status = 'removed'; v.hidden = true; v.size = 0; save(); return true;
  }

  // مين يبث الحين من ستريمرز ميستري (للشريط العاجل)، كل ٣ دقايق
  const BAD = /ريسبكت|ريسبيكت|رسبكت|respect|\brsp\b|جناز[ةه]/i;
  async function pollLive() {
    const items = [], pb = {};
    // قنوات الأرشيف + قنوات القطاعات (بدون تكرار)
    const main = new Set((db.settings.kick || []).map(n => n.toLowerCase()));
    const all = [...(db.settings.kick || []).map(n => ({ name: n, slug: n.toLowerCase() })), ...extra().filter(e => !main.has(e.slug))];
    for (const { name, slug } of [...new Map(all.map(e => [e.slug, e])).values()]) {
      try {
        const c = await getJSON(`https://kick.com/api/v2/channels/${encodeURIComponent(slug)}`);
        const ls = c.livestream;
        // صورة حساب الستريمر في كيك (تطلع في صفحته وفي القطاعات)
        const pic = c.user?.profile_pic;
        if (typeof pic === 'string' && /^https:\/\/files\.kick\.com\//.test(pic)) (db.kickPics ??= {})[slug] = pic;
        if (ls) onStream(ls.id, ls.session_title);
        if (ls && ls.is_live !== false && MT.test(ls.session_title || '') && !BAD.test(ls.session_title || '')) {
          if (typeof c.playback_url === 'string') pb[slug] = c.playback_url; // رابط البث (للقطات التلقائية، ما يطلع للزوار)
          items.push({ name, slug, title: String(ls.session_title).slice(0, 160), viewers: ls.viewer_count || 0, since: ls.start_time || ls.created_at || null,
            // صورة البث: من كيك نفسه (الرابط يتغير، فنقبل الشكلين ونرجع لرابط القناة)
            thumb: /^https:\/\/(images|web)\.kick\.com\//.test(ls.thumbnail?.url || ls.thumbnail?.src || '') ? (ls.thumbnail.url || ls.thumbnail.src) : (c.id ? `https://web.kick.com/api/v1/channels/${+c.id}/thumbnail.jpeg?height=720` : '') });
        }
      } catch {}
    }
    // اكتشاف: أي أحد يبث ميستري الحين في قسم GTA بكيك، حتى لو مو في قائمتنا
    try {
      const seen = new Set(items.map(x => x.slug));
      for (let page = 1; page <= 8; page++) {
        const r = await getJSON(`https://kick.com/stream/livestreams/ar?page=${page}&limit=100&subcategory=grand-theft-auto-v&sort=desc`);
        const list = Array.isArray(r?.data) ? r.data : [];
        for (const ls of list) {
          const ch = ls.channel || {}, slug = String(ch.slug || '').toLowerCase(), t = String(ls.session_title || '');
          if (!slug || seen.has(slug) || ls.is_live === false || !MT.test(t) || BAD.test(t)) continue;
          // عنوان واضح لميستري (!MT أو MTRP أو اسم السيرفر)، أو بث عربي فيه MT
          if (!/!\s*mt([^a-z]|$)|mtrp|mtrd|ميستري|مستري|mystery\s*town/i.test(t) && !/arab/i.test(ls.language || '')) continue;
          seen.add(slug);
          const pic = ch.user?.profilepic;
          if (typeof pic === 'string' && /^https:\/\/files\.kick\.com\//.test(pic)) (db.kickPics ??= {})[slug] = pic;
          if (typeof ch.playback_url === 'string') pb[slug] = ch.playback_url;
          items.push({ name: String(ch.user?.username || slug).slice(0, 40), slug, title: t.slice(0, 160), viewers: ls.viewer_count || 0, since: ls.start_time || ls.created_at || null,
            thumb: /^https:\/\/(images|web)\.kick\.com\//.test(ls.thumbnail?.src || '') ? ls.thumbnail.src : (ch.id ? `https://web.kick.com/api/v1/channels/${+ch.id}/thumbnail.jpeg?height=720` : ''), found: true });
        }
        if (!list.length || (list.at(-1)?.viewer_count || 0) < 5) break;
      }
    } catch (e) { log?.('اكتشاف بثوث ميستري: ' + e.message); }
    // تنبيه للي بدأ بث جديد (مو أول فحص بعد تشغيل السيرفر، ومرة وحدة كل ٣ ساعات لكل ستريمر)
    db.kickNotified ??= {};
    const before = new Set((db.kickLive?.items || []).map(x => x.slug));
    if (db.kickLive) for (const k of items) {
      if (before.has(k.slug) || Date.now() - (db.kickNotified[k.slug] || 0) < 3 * 3600e3) continue;
      db.kickNotified[k.slug] = Date.now(); onLive(k, main.has(k.slug)); // main = قنوات الأرشيف (تنبيه للكل)
    }
    db.kickLive = { at: new Date().toISOString(), items: items.sort((a, b) => b.viewers - a.viewers) };
    save();
    try { onPoll(items, pb); } catch (e) { log('لقطات تلقائية: ' + e.message); }
  }
  setTimeout(pollLive, 20e3);
  setInterval(pollLive, 3 * 60e3);
  setTimeout(tick, 60e3);
  setInterval(tick, 30 * 60e3);
  return { list, status, serve, remove, tick };
};
