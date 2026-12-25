// أداة «قص مقاطع البثوث»: الزائر يلصق رابط كيك (بث مباشر، إعادة بث، كلب) ويقص منه لين ٣ دقايق
// - المعاينة تمر من السيرفر (كيك ما يسمح لمتصفح موقع ثاني يشغّل ملفاته مباشرة)
// - القص الفعلي بـ ffmpeg على السيرفر، دقة إطار بإطار (نعيد الترميز)، وبعدها الملف ينحذف
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

module.exports = function cutter({ log, DATA_DIR, MEDIA_DIR }) {
  const DIR = path.join(DATA_DIR, 'cutter');
  fs.rmSync(DIR, { recursive: true, force: true });
  fs.mkdirSync(DIR, { recursive: true });
  const MUSIC = path.join(MEDIA_DIR, 'cutter-music.m4a');
  const MAX_LEN = 180, MIN_LEN = 2;
  const CUTS_PER_HOUR = 8, RESOLVES_PER_HOUR = 40, SEGS_PER_HOUR = 6000;
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

  const diag = []; const note = t => { diag.push(new Date().toISOString().slice(11, 19) + ' ' + String(t).slice(0, 300)); if (diag.length > 30) diag.shift(); };
  const CRASH = path.join(DATA_DIR, 'cutter-crash.txt');
  // ---------- أدوات صغيرة ----------
  class E extends Error { constructor(msg, status = 400) { super(msg); this.status = status; } }
  function run(cmd, args, { timeout = 60e3, onOut } = {}) {
    return new Promise((ok, bad) => {
      const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
      let out = '', err = '';
      p.stdout.on('data', d => { if (onOut) onOut(String(d)); else { out += d; if (out.length > 3e7) p.kill('SIGKILL'); } });
      p.stderr.on('data', d => { err = (err + d).slice(-3000); });
      const t = setTimeout(() => { p.kill('SIGKILL'); bad(new Error('timeout')); }, timeout);
      p.on('error', e => { clearTimeout(t); bad(e); });
      p.on('close', code => { clearTimeout(t); code === 0 ? ok(out) : bad(new Error(err.trim().split('\n').slice(-3).join(' | ') || `${cmd} ${code}`)); });
    });
  }
  async function kickJSON(url) {
    const py = 'import sys\nfrom curl_cffi import requests\nr=requests.get(sys.argv[1],impersonate="chrome",timeout=25)\nprint(r.status_code)\nprint(r.text)';
    const out = await run('python3', ['-c', py, url], { timeout: 40e3 });
    const i = out.indexOf('\n'), code = +out.slice(0, i);
    if (code === 404) throw new E('ما لقينا هالقناة أو المقطع في كيك. تأكد من الرابط', 404);
    if (code !== 200) throw new E('كيك ما رد علينا الحين، جرب بعد شوي', 502);
    return JSON.parse(out.slice(i + 1));
  }
  const hits = new Map();
  function limited(key, max, win = 3600e3) {
    const now = Date.now(), a = (hits.get(key) || []).filter(t => now - t < win);
    if (a.length >= max) { hits.set(key, a); return Math.ceil((win - (now - a[0])) / 60e3); }
    a.push(now); hits.set(key, a); return 0;
  }
  setInterval(() => { const now = Date.now(); for (const [k, a] of hits) if (!a.some(t => now - t < 3600e3)) hits.delete(k); }, 600e3).unref();

  // ---------- فهم الرابط ----------
  const SLUG = '[A-Za-z0-9_-]{2,40}', UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', CLIP = 'clip_[A-Za-z0-9]{10,40}';
  function classify(raw) {
    let s = String(raw || '').trim();
    if (!s) throw new E('الصق رابط من كيك');
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    let u; try { u = new URL(s); } catch { throw new E('هذا مو رابط. الصق رابط بث أو مقطع من كيك'); }
    if (!/^(www\.|m\.)?kick\.com$/i.test(u.hostname)) throw new E('الأداة تشتغل مع روابط كيك (kick.com) بس');
    const p = u.pathname.replace(/\/+$/, '');
    const clipQ = u.searchParams.get('clip');
    let m;
    if (clipQ && new RegExp(`^${CLIP}$`).test(clipQ)) return { kind: 'clip', id: clipQ, slug: (p.match(new RegExp(`^/(${SLUG})`)) || [])[1] || '' };
    if ((m = p.match(new RegExp(`^/(${SLUG})/clips/(${CLIP})$`)))) return { kind: 'clip', id: m[2], slug: m[1] };
    if ((m = p.match(new RegExp(`^/clips/(${CLIP})$`)))) return { kind: 'clip', id: m[1], slug: '' };
    if ((m = p.match(new RegExp(`^/(${SLUG})/videos/(${UUID})$`, 'i')))) return { kind: 'vod', id: m[2].toLowerCase(), slug: m[1] };
    if ((m = p.match(new RegExp(`^/videos?/(${UUID})$`, 'i')))) return { kind: 'vod', id: m[1].toLowerCase(), slug: '' };
    if ((m = p.match(new RegExp(`^/(${SLUG})$`))) && !/^(categories|category|browse|following|search|clips|videos|video|dashboard|settings|login|signup)$/i.test(m[1])) return { kind: 'live', id: '', slug: m[1].toLowerCase() };
    throw new E('ما عرفنا هالرابط. الصق رابط قناة باثة، أو رابط إعادة بث (videos)، أو رابط كلب (clips)');
  }

  // ---------- قراءة ملفات البث (m3u8) ----------
  async function fetchText(url, headers) {
    let r;
    try { r = await fetch(url, { headers, signal: AbortSignal.timeout(20e3) }); } catch { r = null; }
    if (r && r.ok) return await r.text();
    // احتياط: نفس طلب المتصفح (بعض روابط كيك ما ترد إلا عليه)
    const py = 'import sys\nfrom curl_cffi import requests\nr=requests.get(sys.argv[1],impersonate="chrome",timeout=20)\nprint(r.status_code)\nprint(r.text)';
    const out = await run('python3', ['-c', py, url], { timeout: 30e3 });
    const i = out.indexOf('\n');
    if (+out.slice(0, i) !== 200) throw new E('ملف البث مو متاح الحين', 502);
    return out.slice(i + 1);
  }
  function parseMedia(text, base) {
    const segs = []; let dur = 0, map = null, last = 0, ended = /#EXT-X-ENDLIST/.test(text), variants = [];
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const L = lines[i].trim(); if (!L) continue;
      if (L.startsWith('#EXT-X-STREAM-INF')) {
        const h = +((L.match(/RESOLUTION=\d+x(\d+)/) || [])[1] || 0), bw = +((L.match(/BANDWIDTH=(\d+)/) || [])[1] || 0);
        let j = i + 1; while (j < lines.length && (!lines[j].trim() || lines[j].startsWith('#'))) j++;
        if (lines[j]) variants.push({ height: h, bw, url: new URL(lines[j].trim(), base).href });
        i = j; continue;
      }
      if (L.startsWith('#EXTINF:')) { last = parseFloat(L.slice(8)) || 0; continue; }
      if (L.startsWith('#EXT-X-MAP:')) { const mm = L.match(/URI="([^"]+)"/); if (mm) map = new URL(mm[1], base).href; continue; }
      if (L.startsWith('#EXT-X-KEY') && !/METHOD=NONE/.test(L)) throw new E('هالبث مشفّر وما نقدر نقصه', 422);
      if (L.startsWith('#')) continue;
      segs.push({ url: new URL(L, base).href, dur: last }); dur += last; last = 0;
    }
    return { segs, dur, map, ended, variants };
  }

  // ---------- جلسات المعاينة ----------
  const toks = new Map();   // tok → { ..., variants:[{height,url,kind}], prev:{url, kind}, segs, map, at }
  const TOK_TTL = 3 * 3600e3;
  setInterval(() => { const now = Date.now(); for (const [k, t] of toks) if (now - t.at > TOK_TTL) toks.delete(k); }, 300e3).unref();

  async function ytJSON(url) {
    let out;
    note('yt-dlp ' + url);
    try { out = await run('yt-dlp', ['--impersonate', 'chrome', '--no-warnings', '--no-playlist', '--skip-download', '-O', '%(.{title,duration,uploader,channel,uploader_id,thumbnail,http_headers,is_live})j', '-O', '%(formats.:.{url,height,protocol,fps,vcodec})j', url], { timeout: 75e3 }); }
    catch (e) {
      const m = e.message || '';
      log?.(`قص المقاطع: yt-dlp فشل مع ${url}: ${m.slice(0, 200)}`); note('yt-dlp: ' + m);
      if (/404|not found|does not exist|Unable to find/i.test(m)) throw new E('ما لقينا هالمقطع في كيك. يمكن انحذف أو الرابط غلط', 404);
      if (/private|subscriber/i.test(m)) throw new E('هالمقطع خاص أو للمشتركين بس', 403);
      throw new E('ما قدرنا نجيب الفيديو من كيك الحين، جرب بعد شوي', 502);
    }
    const lines = out.trim().split('\n').filter(Boolean);
    if (lines.length < 2) throw new E('ما قدرنا نجيب الفيديو من كيك الحين، جرب بعد شوي', 502);
    const j = JSON.parse(lines[lines.length - 2]); j.formats = JSON.parse(lines[lines.length - 1]) || [];
    note('yt-dlp ok: ' + (j.formats || []).length + ' formats, dur ' + j.duration);
    return j;
  }

  async function resolve(raw, ip) {
    const wait = limited('r:' + ip, RESOLVES_PER_HOUR);
    if (wait) throw new E(`جربت روابط كثير. ارجع بعد ${wait} دقيقة`, 429);
    const c = classify(raw);
    let target, info = { kind: c.kind, slug: c.slug };
    if (c.kind === 'live') {
      const ch = await kickJSON(`https://kick.com/api/v2/channels/${encodeURIComponent(c.slug)}`);
      if (!ch.livestream) throw new E(`${ch.user?.username || c.slug} مو باث الحين. الصق رابط إعادة بث من قسم Videos في قناته`, 404);
      info.channel = ch.user?.username || c.slug;
      info.title = String(ch.livestream.session_title || '').slice(0, 200);
      // البث المباشر نقصّه من تسجيله اللي كيك يسويه وهو شغّال (عشان تقدر ترجع لأي دقيقة فيه)
      let vid = null;
      try {
        const list = await kickJSON(`https://kick.com/api/v2/channels/${encodeURIComponent(c.slug)}/videos`);
        const cur = (Array.isArray(list) ? list : []).find(v => v.is_live && v.video?.uuid);
        vid = cur?.video?.uuid;
      } catch {}
      target = vid ? `https://kick.com/${c.slug}/videos/${vid}` : `https://kick.com/${c.slug}`;
      info.fallback = `https://kick.com/${c.slug}`;
      info.live = true;
    } else if (c.kind === 'vod') {
      let slug = c.slug;
      if (!slug) { try { const v = await kickJSON(`https://kick.com/api/v1/video/${c.id}`); slug = v.livestream?.channel?.slug || v.livestream?.channel?.user?.username || ''; } catch {} }
      info.slug = slug;
      if (!slug) throw new E('الصق رابط إعادة البث كامل من قسم Videos في القناة (لازم يكون فيه اسم القناة، مثل kick.com/اسم-القناة/videos/…)');
      target = `https://kick.com/${slug}/videos/${c.id}`;
    }
    else target = c.slug ? `https://kick.com/${c.slug}/clips/${c.id}` : `https://kick.com/${c.id}`;
    if (c.kind === 'clip' && !c.slug) {
      const j = await kickJSON(`https://kick.com/api/v2/clips/${c.id}`);
      const slug = j.clip?.channel?.slug; if (!slug) throw new E('ما لقينا هالكلب', 404);
      target = `https://kick.com/${slug}/clips/${c.id}`; info.slug = slug;
    }
    let j;
    try { j = await ytJSON(target); }
    catch (e) { if (!info.fallback || target === info.fallback) throw e; j = await ytJSON(info.fallback); }
    delete info.fallback;
    const headers = { 'User-Agent': UA, Referer: 'https://kick.com/', Origin: 'https://kick.com', ...(j.http_headers || {}) };
    delete headers['Accept-Encoding'];
    const fmts = (j.formats || []).filter(f => f.url && (f.vcodec !== 'none' || !f.vcodec) && (process.env.CUTTER_ALLOW_HTTP ? /^https?:\/\// : /^https:\/\//).test(f.url));
    if (!fmts.length) throw new E('ما لقينا فيديو قابل للتشغيل في هالرابط', 422);
    const kindOf = f => (/m3u8/.test(f.protocol || '') || /\.m3u8(\?|$)/.test(f.url)) ? 'hls' : 'file';
    const variants = fmts.map(f => ({ height: +f.height || 0, url: f.url, kind: kindOf(f), fps: +f.fps || 0 }))
      .sort((a, b) => a.height - b.height);
    // المعاينة: أقل دقة من ٣٦٠ وفوق (أخف على النت)، والقص بالدقة اللي يختارها
    const prev = variants.find(v => v.height >= 360 && v.height <= 540) || variants.find(v => v.height >= 360) || variants[variants.length - 1];
    const tok = crypto.randomBytes(12).toString('base64url');
    const T = { tok, ip, at: Date.now(), headers, variants, prev, info: { ...info, slug: info.slug || j.channel || j.uploader_id || '', channel: info.channel || j.uploader || j.channel || '', title: info.title || String(j.title || '').slice(0, 200) }, thumb: /^https:\/\/[\w.-]*kick\.com\//.test(j.thumbnail || '') ? j.thumbnail : '' };
    let duration = +j.duration || 0;
    if (prev.kind === 'hls') {
      const pl = parseMedia(await fetchText(prev.url, headers), prev.url);
      if (pl.variants.length) { // رابط رئيسي: ننزل لملف الدقة نفسها
        const v = pl.variants.find(x => x.height >= 360 && x.height <= 540) || pl.variants[0];
        prev.url = v.url;
        Object.assign(pl, parseMedia(await fetchText(v.url, headers), v.url));
      }
      if (!pl.segs.length) throw new E('البث فاضي أو مو متاح الحين', 422);
      Object.assign(T, { segs: pl.segs, map: pl.map, plAt: Date.now() });
      duration = pl.dur || duration; T.ended = pl.ended;
    }
    if (!(duration > 0)) throw new E('ما قدرنا نعرف مدة الفيديو', 422);
    T.duration = duration;
    toks.set(tok, T);
    const qualities = [...new Set(variants.map(v => v.height).filter(h => h >= 360))].sort((a, b) => b - a);
    return { tok, ...T.info, live: !!info.live, duration: Math.floor(duration * 10) / 10, thumb: T.thumb, maxHeight: qualities[0] || 0,
      qualities: qualities.filter(h => [1080, 720, 480].includes(h) || h === qualities[0]).slice(0, 3),
      preview: prev.kind === 'hls' ? `/api/cutter/p/${tok}.m3u8` : `/api/cutter/f/${tok}`, previewKind: prev.kind };
  }

  // ملف المعاينة (m3u8) بروابط تمر من عندنا. للبث المباشر نحدّثه كل ١٠ ثواني
  async function playlist(T) {
    if (!T.ended && Date.now() - (T.plAt || 0) > 10e3) {
      try { const pl = parseMedia(await fetchText(T.prev.url, T.headers), T.prev.url); if (pl.segs.length) { T.segs = pl.segs; T.map = pl.map; T.duration = pl.dur; T.ended = pl.ended; T.plAt = Date.now(); } } catch {}
    }
    const td = Math.ceil(Math.max(...T.segs.map(s => s.dur), 1));
    let out = `#EXTM3U\n#EXT-X-VERSION:${T.map ? 7 : 3}\n#EXT-X-TARGETDURATION:${td}\n#EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:${T.ended ? 'VOD' : 'EVENT'}\n`;
    if (T.map) out += `#EXT-X-MAP:URI="/api/cutter/s/${T.tok}/map"\n`;
    T.segs.forEach((s, i) => { out += `#EXTINF:${s.dur.toFixed(3)},\n/api/cutter/s/${T.tok}/${i}\n`; });
    if (T.ended) out += '#EXT-X-ENDLIST\n';
    return out;
  }
  async function pipeUp(url, T, req, res, type) {
    const h = { ...T.headers }; if (req.headers.range) h.Range = req.headers.range;
    let r;
    try { r = await fetch(url, { headers: h, signal: AbortSignal.timeout(30e3) }); } catch { r = null; }
    if (!r || !(r.ok || r.status === 206)) { res.writeHead(502, { 'Content-Type': 'text/plain' }); return res.end('upstream'); }
    const hd = { 'Content-Type': type || r.headers.get('content-type') || 'application/octet-stream', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' };
    for (const k of ['content-length', 'content-range', 'accept-ranges']) { const v = r.headers.get(k); if (v) hd[k] = v; }
    res.writeHead(r.status, hd);
    const rd = r.body.getReader();
    req.on('close', () => rd.cancel().catch(() => {}));
    try { for (;;) { const { done, value } = await rd.read(); if (done) break; if (!res.write(value)) await new Promise(ok => res.once('drain', ok)); } } catch {}
    res.end();
  }

  // ---------- القص ----------
  const jobs = new Map(); const queue = []; let busy = false;
  function sweep() {
    const now = Date.now();
    for (const [id, j] of jobs) {
      const old = now - j.at > 30 * 60e3 || (j.dlAt && now - j.dlAt > 3 * 60e3);
      if (old) { if (j.file) fs.rmSync(j.file, { force: true }); jobs.delete(id); }
    }
    try { for (const f of fs.readdirSync(DIR)) { const p = path.join(DIR, f); if (now - fs.statSync(p).mtimeMs > 40 * 60e3) fs.rmSync(p, { force: true }); } } catch {}
  }
  setInterval(sweep, 60e3).unref();

  function startCut(b, ip) {
    const T = toks.get(String(b.tok || ''));
    if (!T) throw new E('انتهت صلاحية الفيديو. الصق الرابط مرة ثانية', 410);
    const s = +b.start, e = +b.end;
    if (!Number.isFinite(s) || !Number.isFinite(e) || s < 0 || e <= s) throw new E('حدد بداية ونهاية صحيحة');
    const len = e - s;
    if (len > MAX_LEN + 0.05) throw new E('أطول مقطع ٣ دقايق');
    if (len < MIN_LEN) throw new E('المقطع لازم يكون ثانيتين أو أكثر');
    if (e > T.duration + 1) throw new E('النهاية بعد آخر الفيديو');
    const audio = ['orig', 'mute', 'music'].includes(b.audio) ? b.audio : 'orig';
    if (audio === 'music' && !fs.existsSync(MUSIC)) throw new E('الموسيقى الحرة مو متاحة الحين، اختر «بدون صوت»', 503);
    if ([...jobs.values()].some(j => j.ip === ip && (j.status === 'queued' || j.status === 'working'))) throw new E('عندك مقطع للحين يتجهز، انتظره يخلص');
    if (queue.length >= 6) throw new E('الأداة عليها ضغط الحين، جرب بعد دقيقة', 503);
    const wait = limited('c:' + ip, CUTS_PER_HOUR);
    if (wait) throw new E(`وصلت حد القص (${CUTS_PER_HOUR} مقاطع بالساعة). ارجع بعد ${wait} دقيقة`, 429);
    const want = +b.quality || 1080;
    const vs = T.variants.filter(v => v.height && v.height <= want);
    const src = vs[vs.length - 1] || T.variants[0];
    const id = crypto.randomBytes(10).toString('base64url');
    const job = { id, ip, at: Date.now(), status: 'queued', pct: 0, s, e, len, audio, src, T, height: src.height };
    jobs.set(id, job); queue.push(job); pump();
    return { id, position: queue.length };
  }

  async function pump() {
    if (busy) return;
    const job = queue.shift(); if (!job) return;
    busy = true; job.status = 'working';
    try { await doCut(job); job.status = 'done'; }
    catch (e) {
      note('cut fail: ' + e.message); job.status = 'error'; if (job.file) fs.rmSync(job.file, { force: true }); job.file = null;
      job.err = e instanceof E ? e.message : 'ما قدرنا نقص المقطع. يمكن كيك ما سمح بالتحميل الحين، جرب مرة ثانية';
      log?.(`قص المقاطع: فشل (${job.T.info.slug}): ${String(e.message).slice(0, 300)}`);
    } finally { busy = false; job.T = { info: job.T.info, duration: job.T.duration }; pump(); }
  }

  async function doCut(job) {
    const { T, s, len, src, audio } = job;
    const file = path.join(DIR, job.id + '.mp4');
    const hdr = Object.entries(T.headers).filter(([k]) => !/^(range|host)$/i.test(k)).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n';
    // نبدأ قبل البداية بشوي (سريع) وبعدها نقص بدقة إطار
    const pre = Math.min(s, 15);
    const args = ['-y', '-hide_banner', '-v', 'error', '-nostdin', '-progress', 'pipe:1'];
    const netIn = ['-headers', hdr, '-rw_timeout', '20000000', '-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '5'];
    if (src.kind === 'hls') args.push(...netIn, '-http_persistent', '0', '-ss', String(s - pre), '-i', src.url);
    else args.push(...netIn, '-ss', String(s - pre), '-i', src.url);
    if (audio === 'music') args.push('-stream_loop', '-1', '-i', MUSIC);
    if (audio === 'mute') args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000');
    args.push('-ss', String(pre), '-t', len.toFixed(3));
    const fps = src.fps > 0 ? src.fps : 30;
    const vf = [src.height > 1080 ? 'scale=-2:1080' : null, 'format=yuv420p'].filter(Boolean).join(',');
    args.push('-map', '0:v:0');
    if (audio === 'orig') args.push('-map', '0:a:0?');
    else args.push('-map', '1:a:0');
    args.push('-vf', vf, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '19', '-profile:v', 'high', '-g', String(Math.round(fps * 2)), '-threads', '2', '-x264-params', 'rc-lookahead=20');
    args.push('-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2');
    if (audio === 'music') args.push('-af', `afade=t=in:d=0.6,afade=t=out:st=${Math.max(0, len - 1.2).toFixed(2)}:d=1.2,volume=0.85`);
    if (audio !== 'orig') args.push('-shortest');
    args.push('-movflags', '+faststart', '-map_metadata', '-1', '-metadata', 'comment=ghamida.my', file);
    job.file = file;
    await run('ffmpeg', args, {
      timeout: 15 * 60e3,
      onOut: t => { const m = t.match(/out_time_(?:us|ms)=(\d+)/g); if (m) { const us = +m[m.length - 1].split('=')[1]; job.pct = Math.max(job.pct, Math.min(99, Math.round(us / 1e6 / len * 100))); } },
    });
    // نتأكد إن الملف سليم ومدته صح
    const pr = JSON.parse(await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration,size:stream=codec_type,width,height', '-of', 'json', file], { timeout: 30e3 }));
    const d = +pr.format?.duration || 0, v = (pr.streams || []).find(x => x.codec_type === 'video');
    if (!v || d < Math.min(len, 1) * 0.9) throw new Error(`ملف ناقص: ${d}s`);
    Object.assign(job, { pct: 100, dur: Math.round(d * 100) / 100, size: +pr.format.size || fs.statSync(file).size, w: v.width, h: v.height });
    log?.(`قص المقاطع: مقطع ${job.dur}ث (${v.width}x${v.height}) من ${T.info.slug || '?'}`);
  }

  function jobView(j) {
    const pos = queue.indexOf(j);
    return { id: j.id, status: j.status, pct: j.pct, position: pos >= 0 ? pos + 1 : 0, error: j.err || undefined,
      ...(j.status === 'done' ? { duration: j.dur, size: j.size, width: j.w, height: j.h, url: `/api/cutter/dl/${j.id}` } : {}) };
  }
  function download(j, req, res) {
    if (!j.file || !fs.existsSync(j.file)) { res.writeHead(410, { 'Content-Type': 'application/json; charset=utf-8' }); return res.end(JSON.stringify({ error: 'الملف انحذف. قص المقطع مرة ثانية' })); }
    const size = fs.statSync(j.file).size;
    const name = `ghamida-${(j.T.info.slug || 'kick').replace(/[^\w-]/g, '')}-${Math.floor(j.s / 60)}m${String(Math.floor(j.s % 60)).padStart(2, '0')}s.mp4`;
    const base = { 'Content-Type': 'video/mp4', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store', 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff' };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    let a = 0, b = size - 1, code = 200;
    if (m && (m[1] || m[2])) { a = m[1] ? +m[1] : size - +m[2]; b = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1; code = 206; base['Content-Range'] = `bytes ${a}-${b}/${size}`; }
    res.writeHead(code, { ...base, 'Content-Length': b - a + 1 });
    const st = fs.createReadStream(j.file, { start: a, end: b });
    st.pipe(res);
    // بعد التحميل الكامل ينحذف الملف (نعطي ٣ دقايق احتياط لو الجوال طلبه مرة ثانية)
    res.on('finish', () => { if (b === size - 1) j.dlAt = Date.now(); });
  }

  // ---------- الطلبات ----------
  async function handle(req, res, p, ip, { send, readBody }) {
    const J = (code, body) => send(res, code, body, undefined, { 'Cache-Control': 'no-store' });
    try {
      if (p === '/api/cutter/resolve' && req.method === 'POST') { const b = await readBody(req); return J(200, await resolve(b.url, ip)); }
      if (p === '/api/cutter/resolve' && req.method === 'GET') { const q = new URL(req.url, 'http://x').searchParams.get('url'); return J(200, await resolve(q, ip)); }
      if (p === '/api/cutter/cut' && req.method === 'POST') { const b = await readBody(req); return J(200, startCut(b, ip)); }
      if (p === '/api/cutter/diag') { let crash = ''; try { crash = fs.readFileSync(CRASH, 'utf8').slice(-2000); } catch {} return J(200, { up: Math.round(process.uptime()), mem: Math.round(process.memoryUsage().rss / 1e6), jobs: jobs.size, queue: queue.length, errors: diag.filter(x => / (err|cut fail|yt-dlp:) /.test(x)).map(x => x.replace(/https?:\/\/\S+/g, '[رابط]')).slice(-10), crash: crash.replace(/https?:\/\/\S+/g, '[رابط]') }); }
      let m;
      if ((m = p.match(/^\/api\/cutter\/job\/([\w-]{10,20})$/))) { const j = jobs.get(m[1]); if (!j || j.ip !== ip) return J(404, { error: 'ما لقينا هالطلب' }); return J(200, jobView(j)); }
      if ((m = p.match(/^\/api\/cutter\/dl\/([\w-]{10,20})$/))) { const j = jobs.get(m[1]); if (!j || j.status !== 'done') return J(404, { error: 'الملف مو موجود أو انحذف' }); return download(j, req, res); }
      if ((m = p.match(/^\/api\/cutter\/p\/([\w-]{10,20})\.m3u8$/))) {
        const T = toks.get(m[1]); if (!T || !T.segs) return J(410, { error: 'انتهت الصلاحية' });
        T.at = Date.now();
        const body = await playlist(T);
        res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body) });
        return res.end(body);
      }
      if ((m = p.match(/^\/api\/cutter\/s\/([\w-]{10,20})\/(map|\d{1,6})$/))) {
        const T = toks.get(m[1]); if (!T || !T.segs) return J(410, { error: 'انتهت الصلاحية' });
        if (limited('s:' + ip, SEGS_PER_HOUR)) return J(429, { error: 'كثير' });
        const url = m[2] === 'map' ? T.map : T.segs[+m[2]]?.url;
        if (!url) return J(404, { error: 'مو موجود' });
        return pipeUp(url, T, req, res, m[2] === 'map' ? 'video/mp4' : /\.ts(\?|$)/.test(url) ? 'video/mp2t' : undefined);
      }
      if ((m = p.match(/^\/api\/cutter\/f\/([\w-]{10,20})$/))) {
        const T = toks.get(m[1]); if (!T || T.prev.kind !== 'file') return J(410, { error: 'انتهت الصلاحية' });
        if (limited('s:' + ip, SEGS_PER_HOUR)) return J(429, { error: 'كثير' });
        return pipeUp(T.prev.url, T, req, res, 'video/mp4');
      }
      return J(404, { error: 'مو موجود' });
    } catch (e) {
      note('err ' + (e.status || '') + ' ' + e.message); if (!(e instanceof E)) log?.(`قص المقاطع: خطأ: ${e.message}`);
      if (res.headersSent) return res.end();
      return J(e instanceof E ? e.status : 500, { error: e instanceof E ? e.message : 'صار خطأ، جرب مرة ثانية' });
    }
  }
  process.on('uncaughtException', e => { try { fs.writeFileSync(CRASH, new Date().toISOString() + ' ' + (e && e.stack || e)); } catch {} console.error(e); process.exit(1); });
  return { handle, _classify: classify, _parse: parseMedia };
};
