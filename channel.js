// قناة «البلدة الغامضة» على كيك: السيرفر يبث بروحه ٢٤ ساعة من لقطات الموقع وأخباره
// كل مقطع يتحوّل لنفس الشكل (٧٢٠ أو ٤٨٠) ومعه رسومات القناة، ويندفع في أنبوب واحد يرسل لكيك
'use strict';
// البث المباشر: إذا آخر فحص قديم (السيرفر توقف أو كيك ما رد) ما نعرض بثوث قديمة كأنها شغالة
const kickFresh = db => (db.kickLive && Date.now() - Date.parse(db.kickLive.at) < 12 * 60e3) ? (db.kickLive.items || []) : [];
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

module.exports = function channel({ db, save, log, DATA_DIR, FONTS, puzzle }) {
  const TMP = path.join(DATA_DIR, 'channel'); fs.mkdirSync(TMP, { recursive: true });
  db.channel ??= { on: false, url: '', key: '', q: 720 };
  const C = db.channel;
  const st = { running: false, since: null, now: null, played: 0, lastError: null, cycle: 0 };
  let relay = null, cur = null, stopping = false, tOff = 0, queue = [], nSince = 0;

  const okUrl = u => /^rtmps?:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/.test(u || '');
  const okKey = k => /^[\w.?=&:-]{8,200}$/.test(k || '');
  const assEsc = s => String(s ?? '').replace(/[{}\\]/g, '').replace(/\r?\n/g, ' ').slice(0, 140);
  const t2 = s => { s = Math.max(0, s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = (s % 60).toFixed(2); return `${h}:${String(m).padStart(2, '0')}:${x.padStart(5, '0')}`; };

  // ---- المحتوى: لقطات الريلز + فيديوهات الأخبار + لحظات من كل الزوايا ----
  function items() {
    const out = [];
    for (const k of Object.values(db.kickClips || {})) if (k.status === 'ready' && !k.hidden) out.push({ kind: 'clip', file: path.join(DATA_DIR, 'kclips', k.id + '.mp4'), title: k.title, by: k.name, dur: k.duration || 30 });
    for (const n of db.news || []) { const v = n.file && db.newsVids?.[n.file]; if (v && v.status === 'ready') out.push({ kind: 'news', file: path.join(DATA_DIR, 'news', n.file + '.mp4'), title: n.title, by: 'أخبار البلدة', dur: v.duration || 30 }); }
    for (const g of Object.values(db.moments || {})) if (g.status === 'published' && g.angles?.[0]) out.push({ kind: 'clip', file: path.join(DATA_DIR, 'kclips', g.angles[0].id + '.mp4'), title: g.title, by: g.angles[0].name, dur: g.angles[0].duration || 60 });
    return out.filter(x => fs.existsSync(x.file));
  }
  function buildQueue() {
    const a = items(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    const q = []; const slides = ['live', 'puzzle', 'site'];
    a.forEach((x, i) => { q.push(x); if (i % 4 === 3) q.push({ kind: 'slide', slide: slides[(st.cycle + i) % 3], dur: 14 }); });
    if (!q.length) q.push({ kind: 'slide', slide: 'site', dur: 20 }, { kind: 'slide', slide: 'live', dur: 15 }, { kind: 'slide', slide: 'puzzle', dur: 18 });
    st.cycle++; return q;
  }

  // ---- رسومات القناة (ملف ASS يرسمه ffmpeg بخط عربي صحيح) ----
  function ass(it, dur) {
    const live = kickFresh(db), news = (db.news || []).slice().sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 6).map(n => n.title);
    const tick = assEsc([...news, 'كل شي عن ميستري تاون في ghamida.my', 'حل لغز اليوم وكبّر سلسلتك'].join('   ◆   ')).slice(0, 320);
    const E = [];
    // كل نص عربي يتغلّف باتجاه من اليمين (عشان الكلمات الإنجليزية والأرقام ما تلخبط الترتيب)
    const ev = (a, b, style, txt) => { if (style !== 'Bar') txt = txt.replace(/^((?:\{[^}]*\})?)(.*)$/s, (m, tg, body) => tg + '\u202B' + body + '\u202C'); E.push(`Dialogue: 0,${t2(a)},${t2(b)},${style},,0,0,0,,${txt}`); };
    const end = dur + 1;
    // شريط الأخبار تحت: يمشي من اليسار لليمين (عربي)
    ev(0, end, 'Bar', '{\\an7\\pos(0,668)\\p1}m 0 0 l 1280 0 l 1280 52 l 0 52{\\p0}');
    // الشريط يكمل من مكانه بين المقاطع (محسوب من وقت القناة كله)، سرعته ١١٠ بكسل بالثانية
    const tw = tick.length * 13, span = tw + 1280, TL = span / 110;
    let ph = ((tOff * 110) % span) / 110, s0 = 0;
    while (s0 < end) { const rem = TL - ph, x0 = -tw + ph * 110; ev(s0, s0 + rem, 'Tick', `{\\an4\\move(${Math.round(x0)},694,1280,694)}${tick}`); s0 += rem; ph = 0; }
    ev(0, end, 'Brand', '{\\an6\\pos(1266,694)}قناة البلدة الغامضة');
    ev(0, end, 'Url', '{\\an4\\pos(14,30)}ghamida.my');
    ev(0, end, 'Live', `{\\an9\\pos(1262,14)}مباشر · ${live.length ? live.length + ' يبثون الحين في ميستري' : 'قناة البلدة الغامضة'}`);
    if (it.kind !== 'slide') {
      ev(0, Math.min(end, 9), 'Title', `{\\an3\\pos(1262,640)\\fad(400,400)}${assEsc(it.title)}`);
      ev(0, end, 'By', `{\\an3\\pos(1262,${Math.min(end, 9) > 0 ? 600 : 640})\\fad(400,0)}${it.kind === 'news' ? 'أخبار البلدة' : 'من بث ' + assEsc(it.by) + ' على كيك · الحقوق لصاحب البث'}`);
    } else if (it.slide === 'live') {
      ev(0, end, 'Big', `{\\an5\\pos(640,150)\\fad(300,300)}${live.length ? 'يبثون الحين في ميستري' : 'ما في أحد يبث الحين'}`);
      live.slice(0, 5).forEach((k, i) => ev(.3 + i * .25, end, 'Row', `{\\an5\\pos(640,${250 + i * 78})\\fad(300,300)}${assEsc(k.name)}  ·  ${Number(k.viewers || 0).toLocaleString('en')} مشاهد`));
      ev(0, end, 'Small', '{\\an5\\pos(640,640)}تابعهم كلهم في ghamida.my/live');
    } else if (it.slide === 'puzzle') {
      let q = null; try { q = puzzle.get(); } catch {}
      if (q && !q.none) {
        ev(0, end, 'Small', '{\\an5\\pos(640,70)}لغز اليوم');
        ev(0, end, 'Q', `{\\an5\\pos(640,170)\\fad(300,300)}${assEsc(q.q)}`);
        q.opts.forEach((o, i) => ev(.4 + i * .3, end, 'Row', `{\\an5\\pos(640,${300 + i * 72})\\fad(300,300)}${assEsc(o)}`));
        ev(0, end, 'Small', '{\\an5\\pos(640,630)}جاوب في ghamida.my/puzzle وكبّر سلسلتك');
      } else ev(0, end, 'Big', '{\\an5\\pos(640,330)}لغز جديد كل يوم في ghamida.my');
    } else {
      ev(0, end, 'Big', '{\\an5\\pos(640,250)\\fad(400,400)}البلدة الغامضة');
      ev(.5, end, 'Row', '{\\an5\\pos(640,350)\\fad(400,400)}كل شي عن ميستري تاون: البث، الأخبار، اللقطات، الدستور');
      ev(1, end, 'Q', '{\\an5\\pos(640,460)\\fad(400,400)}ghamida.my');
    }
    const S = (n, size, col, back, bs, outl, al) => `Style: ${n},Noto Kufi Arabic ExtraBold,${size},${col},${col},${bs === 3 ? back : '&H00000000'},${back},0,0,0,0,100,100,0,0,${bs},${outl},0,${al},20,20,20,1`;
    return `[Script Info]\nScriptType: v4.00+\nPlayResX: 1280\nPlayResY: 720\nWrapStyle: 2\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n` + [
      S('Bar', 20, '&H22100C04', '&H00000000', 1, 0, 7), S('Tick', 24, '&H00FFFFFF', '&H00000000', 1, 0, 4), S('Brand', 26, '&H00FFFFFF', '&H006E9F0E', 3, 14, 6),
      S('Url', 26, '&H0076C7E8', '&HAA000000', 3, 8, 4), S('Live', 24, '&H00FFFFFF', '&H004D48E5', 3, 9, 9),
      S('Title', 40, '&H00FFFFFF', '&H330C1004', 3, 12, 3), S('By', 24, '&H0076C7E8', '&H330C1004', 3, 8, 3),
      S('Big', 64, '&H0076C7E8', '&H00000000', 1, 2, 5), S('Q', 46, '&H00FFFFFF', '&H00000000', 1, 2, 5), S('Row', 38, '&H00FFFFFF', '&H66000000', 3, 12, 5), S('Small', 28, '&H00B8C79D', '&H00000000', 1, 0, 5),
    ].join('\n') + `\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${E.join('\n')}\n`;
  }

  function run(cmd, args, opts = {}) { return spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'], ...opts }); }
  const W = () => (+C.q === 480 ? [854, 480, '1200k'] : [1280, 720, '2500k']);

  function hasAudio(file) {
    return new Promise(ok => { const p = run('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', file]); let o = ''; p.stdout.on('data', d => o += d); p.on('close', () => ok(!!o.trim())); p.on('error', () => ok(false)); });
  }
  function probeDur(file) {
    return new Promise(ok => { const p = run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]); let o = ''; p.stdout.on('data', d => o += d); p.on('close', () => ok(+o.trim() || 0)); p.on('error', () => ok(0)); });
  }

  // مقطع واحد → MPEG-TS بنفس الإعدادات، يندفع في أنبوب القناة
  async function encode(it) {
    const [w, h, br] = W();
    let dur = it.dur, inputs, vmap, amap;
    const assFile = path.join(TMP, 'now.ass');
    if (it.kind === 'slide') {
      inputs = ['-f', 'lavfi', '-i', `color=c=0x0c1004:s=1280x720:r=30:d=${dur}`, '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo'];
      vmap = '[0:v]'; amap = '1:a';
    } else {
      dur = (await probeDur(it.file)) || it.dur;
      const au = await hasAudio(it.file);
      inputs = ['-i', it.file, ...(au ? [] : ['-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo'])];
      vmap = '[0:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,fps=30'; amap = au ? '0:a:0' : '1:a';
    }
    fs.writeFileSync(assFile, ass(it, dur));
    const vf = `${vmap},ass=${assFile.replace(/[:\\']/g, '\\$&')}:fontsdir=${FONTS.replace(/[:\\']/g, '\\$&')}${w !== 1280 ? `,scale=${w}:${h}` : ''}[v]`;
    const args = ['-hide_banner', '-v', 'error', '-re', ...inputs, '-filter_complex', vf, '-map', '[v]', '-map', amap, '-t', String(dur),
      '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency', '-b:v', br, '-maxrate', br, '-bufsize', String(parseInt(br) * 2) + 'k', '-pix_fmt', 'yuv420p', '-g', '60', '-keyint_min', '60', '-sc_threshold', '0',
      '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2', '-output_ts_offset', tOff.toFixed(3), '-muxdelay', '0', '-f', 'mpegts', 'pipe:1'];
    return new Promise(ok => {
      const p = cur = run('ffmpeg', args);
      let err = '';
      p.stderr.on('data', d => { err = (err + d).slice(-600); });
      p.stdout.on('data', d => { if (relay && relay.stdin.writable) relay.stdin.write(d); });
      p.on('close', code => { cur = null; tOff += dur; if (code && !stopping) st.lastError = 'مقطع ما اشتغل: ' + (err.trim().split('\n').pop() || code); ok(); });
      p.on('error', e => { cur = null; st.lastError = e.message; ok(); });
    });
  }

  function startRelay() {
    const dest = process.env.CHANNEL_TEST_OUT || (C.url.replace(/\/+$/, '') + '/' + C.key);   // للتجربة بس: ملف بدل كيك
    relay = run('ffmpeg', ['-hide_banner', '-v', 'error', '-fflags', '+genpts+igndts', '-f', 'mpegts', '-i', 'pipe:0', '-c', 'copy', '-f', 'flv', '-flvflags', 'no_duration_filesize', dest]);
    let err = '';
    relay.stderr.on('data', d => { err = (err + d).slice(-600); });
    relay.stdin.on('error', () => {});
    relay.on('close', code => {
      relay = null;
      if (stopping) return;
      st.lastError = 'انقطع الاتصال بكيك' + (err.trim() ? ': ' + err.trim().split('\n').pop().replace(C.key, '***') : '') + '، نرجع نحاول بعد ٣٠ ثانية';
      log('القناة: ' + st.lastError);
      try { cur?.kill('SIGKILL'); } catch {}
      setTimeout(() => { if (C.on && !stopping) loop(); }, 30e3);
    });
  }

  async function loop() {
    if (st.running) return;
    if (!C.on || !okUrl(C.url) || !okKey(C.key)) return;
    st.running = true; stopping = false; st.since = new Date().toISOString(); tOff = 0; nSince = 0;
    startRelay();
    log('القناة: بدأ البث على كيك');
    while (C.on && relay && !stopping) {
      if (!queue.length) queue = buildQueue();
      const it = queue.shift();
      st.now = it.kind === 'slide' ? { slide: it.slide } : { title: it.title, by: it.by };
      await encode(it);
      st.played++; nSince++;
    }
    st.running = false; st.now = null;
    try { relay?.stdin.end(); } catch {}
  }
  function stop() {
    stopping = true; C.on = false; save();
    try { cur?.kill('SIGKILL'); } catch {}
    try { relay?.stdin.end(); relay?.kill('SIGTERM'); } catch {}
    st.running = false; st.now = null; log('القناة: وقف البث');
  }

  // ---- اللوحة ----
  function status() {
    return { on: !!C.on, running: st.running, since: st.since, now: st.now, played: st.played, lastError: st.lastError, url: C.url, hasKey: !!C.key, q: +C.q || 720, items: items().length };
  }
  function setup(b) {
    if (b.url !== undefined) { const u = String(b.url).trim(); if (u && !okUrl(u)) return { error: 'رابط البث غلط، لازم يبدأ بـ rtmps://' }; C.url = u; }
    if (b.key) { const k = String(b.key).trim(); if (!okKey(k)) return { error: 'مفتاح البث غلط' }; C.key = k; }
    if (b.q !== undefined) C.q = +b.q === 480 ? 480 : 720;
    save(); return { ok: true };
  }
  function toggle(on) {
    if (on) {
      if (!okUrl(C.url) || !okKey(C.key)) return { error: 'حط رابط البث ومفتاحه أول' };
      C.on = true; st.lastError = null; save(); loop(); return { ok: true };
    }
    stop(); return { ok: true };
  }
  // ملف تجربة: ١٠ ثواني من شكل القناة (بدون بث)، عشان تشوف الشكل قبل لا تشغّل
  function preview() {
    return new Promise(ok => {
      const it = queue[0] || buildQueue()[0];
      const out = path.join(TMP, 'preview.jpg'), assFile = path.join(TMP, 'pv.ass');
      fs.writeFileSync(assFile, ass(it, 12));
      const inp = it.kind === 'slide' ? ['-f', 'lavfi', '-i', 'color=c=0x0c1004:s=1280x720:r=30:d=4'] : ['-ss', '3', '-i', it.file];
      const vf = `${it.kind === 'slide' ? '[0:v]' : '[0:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1'},ass=${assFile.replace(/[:\\']/g, '\\$&')}:fontsdir=${FONTS.replace(/[:\\']/g, '\\$&')}`;
      const p = run('ffmpeg', ['-v', 'error', '-y', ...inp, '-filter_complex', vf, '-ss', '2', '-frames:v', '1', '-q:v', '3', out]);
      p.on('close', c => ok(c === 0 ? out : null)); p.on('error', () => ok(null));
    });
  }
  if (C.on) setTimeout(loop, 30e3);   // بعد تشغيل السيرفر نرجع نبث لو كانت شغّالة
  return { status, setup, toggle, preview, _ass: ass };
};
