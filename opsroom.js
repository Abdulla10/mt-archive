// غرفة العمليات الإعلامية: مراقبة بثوث ستريمرز ميستري وتحويل كلامهم لنص (whisper.cpp مفتوح المصدر على السيرفر نفسه)، واكتشاف الأخبار المحتملة، وبناء القصة، ومسودات للنشر
// القواعد: ما ننشر شي تلقائياً، وما نعتمد دردشة الجمهور أبد (ما نقراها أصلاً)، وما نخترع كلام: المقاطع الصامتة أو المشكوك فيها تنرمى، وكل جملة معها درجة ثقة
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

module.exports = function opsroom({ db, save, log, DATA_DIR, ar, sec, clips, audit }) {
  const D = path.join(DATA_DIR, 'or'), LIVE = path.join(D, 'live'), WDIR = path.join(DATA_DIR, 'whisper'), VDIR = path.join(DATA_DIR, 'vods');
  for (const d of [D, LIVE, WDIR]) fs.mkdirSync(d, { recursive: true });
  db.or ??= {}; db.or.sess ??= {}; db.or.cands ??= []; db.or.stories ??= []; db.or.drafts ??= {}; db.or.errors ??= []; db.or.vodDone ??= {}; db.or.dict ??= null;
  const cpus = os.cpus().length;
  db.settings.or ??= { on: true, model: cpus >= 4 ? 'small-q5_1' : 'base-q5_1', threads: Math.max(1, Math.min(4, cpus - 1)), maxLive: 1, vodOn: true, exclude: [] };
  const C = () => db.settings.or;
  const BIN = process.env.WHISPER_BIN || '/usr/local/bin/whisper-cli';
  const MODELS = { 'base-q5_1': ['أساسي مضغوط (أسرع)', 57], 'small-q5_1': ['متوسط مضغوط (أدق للهجات)', 181], base: ['أساسي', 142], small: ['متوسط (أدق، أثقل)', 466] };
  const modelFile = m => path.join(WDIR, `ggml-${m}.bin`);
  const engineOk = () => { try { fs.accessSync(BIN, fs.constants.X_OK); return true; } catch { return false; } };
  const modelOk = m => { try { return fs.statSync(modelFile(m)).size > MODELS[m][1] * 0.9e6; } catch { return false; } };
  const ready = () => C().on && engineOk() && modelOk(C().model);
  const now = () => new Date().toISOString();
  const id = (n = 5) => crypto.randomBytes(n).toString('hex');
  const err = (where, e) => { const m = String(e?.message || e).slice(0, 300); db.or.errors.unshift({ at: now(), where, msg: m }); db.or.errors.length = Math.min(db.or.errors.length, 100); log?.(`⚠️ غرفة العمليات (${where}): ${m}`); };
  const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\u0621-\u064Aa-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

  // ================= القاموس (قابل للتعديل من اللوحة) =================
  const DEF_DICT = {
    cats: {
      decision: { label: 'قرار أو تصريح', words: ['قررنا', 'قررت', 'قرار', 'نعلن', 'أعلن', 'اعلان رسمي', 'بيان', 'رسميا', 'رسمياً', 'من اليوم', 'ابتداء من'] },
      meeting: { label: 'اجتماع مهم', words: ['اجتماع', 'اجتمعنا', 'نجتمع', 'جلسة', 'اجتماع طارئ', 'مجلس'] },
      promotion: { label: 'ترقية أو تعيين', words: ['ترقية', 'ترقيت', 'ترقى', 'رقوني', 'رقيناه', 'تعيين', 'تعين', 'عينوني', 'عيناه', 'استلم منصب', 'صار نائب', 'صار مدير', 'صار قائد'] },
      resignation: { label: 'استقالة أو إقالة', words: ['استقالة', 'استقلت', 'استقال', 'فصلوه', 'فصلوني', 'انفصل', 'طردوه', 'طردوني', 'اقالة', 'إقالة', 'شالوه من', 'سحبوا منه'] },
      court: { label: 'محاكمة أو قضية', words: ['محكمة', 'محاكمة', 'القاضي', 'حكم عليه', 'انحكم', 'سجن', 'قضية', 'مذكرة', 'اعتقال', 'انعتقل', 'المتهم', 'شاهد'] },
      sector: { label: 'تغيّر في القطاعات', words: ['انتقلت', 'نقلوني', 'نقلوه', 'دخلت القطاع', 'طلعت من القطاع', 'انضم', 'انضميت', 'قطاع جديد'] },
      alliance: { label: 'تحالف أو خلاف', words: ['تحالف', 'حلف', 'اتفاق', 'اتفقنا', 'صلح', 'حرب', 'عداوة', 'خيانة', 'خاين', 'خانونا', 'تهديد', 'هدنة'] },
      surprise: { label: 'حدث مفاجئ أو إعلان', words: ['عاجل', 'خبر عاجل', 'مفاجأة', 'انفجار', 'اقتحام', 'مداهمة', 'هجوم', 'انقلاب', 'اغتيال'] },
    },
    joke: ['ههه', 'هههه', 'امزح', 'أمزح', 'اهزر', 'مزح', 'نكتة', 'طقطقة', 'اسولف', 'لووول', 'lol'],
    hypo: ['لو', 'تخيل', 'افرض', 'يمكن', 'ممكن', 'اذا', 'إذا'],
    neg: ['ما', 'مو', 'ماراح', 'مارح', 'ليس', 'كذب', 'اشاعة', 'إشاعة', 'غير صحيح', 'ابد'],
    announce: ['رسميا', 'رسمياً', 'نعلن', 'أعلن', 'بيان', 'تأكيد', 'أأكد', 'اكيد'],
    aliases: [],   // «الاسم: اسم ثاني، اسم ثالث»
  };
  const dict = () => db.or.dict || DEF_DICT;
  let dictC = null, dictAt = 0;
  function compiled() {
    if (dictC && Date.now() - dictAt < 300e3) return dictC;
    const d = dict(), U = ar.universe(), names = [];
    for (const u of U.values()) for (const n of [u.name, ...(u.aliases || [])]) { const k = norm(n); if (k.length >= 3) names.push({ k, key: u.key, name: u.name, kind: u.kind }); }
    for (const l of d.aliases || []) { const [a, b] = String(l).split(/[:：]/); if (!b) continue; const base = [...U.values()].find(u => u.name === a.trim()); for (const x of b.split(/[،,]/)) { const k = norm(x); if (k.length >= 3) names.push({ k, key: base?.key || null, name: a.trim(), kind: 'alias' }); } }
    const sectors = (db.sectors || []).map(s => ({ k: norm(s.name), name: s.name })).filter(s => s.k.length >= 3);
    const ranks = [...new Set((db.sectors || []).flatMap(s => (s.members || []).map(m => m.rank)).filter(Boolean))].map(r => ({ k: norm(r), name: r })).filter(r => r.k.length >= 3);
    const cats = Object.entries(d.cats).map(([k, c]) => ({ key: k, label: c.label, words: c.words.map(norm).filter(Boolean) }));
    dictC = { names, sectors, ranks, cats, joke: d.joke.map(norm), hypo: d.hypo.map(norm), neg: d.neg.map(norm), announce: d.announce.map(norm) }; dictAt = Date.now();
    return dictC;
  }
  const hasW = (t, w) => (' ' + t + ' ').includes(' ' + w + ' ') || (w.length >= 5 && t.includes(w));

  // ================= الجلسات والنصوص =================
  const segFile = s => path.join(D, s + '.jsonl');
  const mem = new Map();   // sess → [{t, off, text, n, conf}]
  function segs(sid) {
    if (mem.has(sid)) return mem.get(sid);
    const L = []; try { for (const l of fs.readFileSync(segFile(sid), 'utf8').split('\n')) if (l) { const x = JSON.parse(l); L.push({ ...x, n: norm(x.text) }); } } catch {}
    mem.set(sid, L); if (mem.size > 120) mem.delete(mem.keys().next().value); return L;
  }
  function addSegs(sid, list) {
    if (!list.length) return; fs.appendFileSync(segFile(sid), list.map(x => JSON.stringify({ t: x.t, off: x.off, text: x.text, conf: x.conf })).join('\n') + '\n');
    const L = segs(sid); for (const x of list) L.push({ ...x, n: norm(x.text) });
    const s = db.or.sess[sid]; if (s) { s.n = (s.n || 0) + list.length; s.last = now(); }
  }
  function sessFor(slug, name, title, since) {
    const t = Date.parse(since) || Date.now(), sid = `${slug}-${Math.floor(t / 1000)}`;
    db.or.sess[sid] ??= { id: sid, slug, name, title, since: new Date(t).toISOString(), kind: 'live', n: 0, chunks: 0, vod: null, created: now() };
    return db.or.sess[sid];
  }
  // ربط جلسة البث المباشر بالبث المحفوظ لما ينحفظ (نفس الستريمر ووقت البداية قريب)
  function linkVods() {
    for (const s of Object.values(db.or.sess)) {
      if (s.kind !== 'live' || s.vod) continue;
      const v = Object.values(db.kickVods || {}).find(v => v.status === 'saved' && v.slug?.toLowerCase() === s.slug && Math.abs(Date.parse(v.date) - Date.parse(s.since)) < 15 * 60e3);
      if (v) { s.vod = v.uuid; s.vodStart = v.date; }
    }
  }

  // ================= تشغيل الأوامر =================
  function run(cmd, args, timeout, nice = 12) {
    return new Promise((ok, bad) => {
      const p = spawn('nice', ['-n', String(nice), cmd, ...args], { stdio: ['ignore', 'ignore', 'pipe'] }); let e = '';
      p.stderr.on('data', d => { e = (e + d).slice(-1200); });
      const t = setTimeout(() => { p.kill('SIGKILL'); bad(new Error('أخذ وقت أطول من اللازم')); }, timeout);
      p.on('error', x => { clearTimeout(t); bad(x); }); p.on('close', c => { clearTimeout(t); c === 0 ? ok() : bad(new Error(e.trim().split('\n').pop() || cmd + ' فشل')); });
    });
  }
  // الصمت ما نرسله للمحرك أبد (عشان ما «يألف» كلام)
  function loud(wav) {
    try { const b = fs.readFileSync(wav); let s = 0, n = 0; for (let o = 44; o + 1 < b.length; o += 16) { const v = b.readInt16LE(o); s += v * v; n++; } return n ? Math.sqrt(s / n) : 0; } catch { return 0; }
  }
  const HALLU = /(اشترك(وا|و)? ?(في|ب) ?ال?قنا[ةه]|لا تنس(وا|ى)? (الاشتراك|تشترك)|ترجمة نانسي|شكرا (لكم )?(على|لل) ?مشاهدة|موسيقى|^[\s\p{P}\p{S}]*$|subscribe|thanks for watching)/iu;
  async function transcribe(wav, base) {
    const out = path.join(D, '_w' + id(3));
    try {
      await run(BIN, ['-m', modelFile(C().model), '-f', wav, '-l', 'ar', '-t', String(+C().threads || 1), '-ojf', '-of', out, '-np', '-sns', '-mc', '0'], 10 * 60e3, 10);
      const j = JSON.parse(fs.readFileSync(out + '.json', 'utf8')), L = [];
      let prev = '';
      for (const x of j.transcription || []) {
        const text = String(x.text || '').trim(); if (!text || HALLU.test(text) || text === prev) continue;
        const toks = (x.tokens || []).filter(t => !/^\[_|^<\|/.test(t.text || '') && typeof t.p === 'number');
        const conf = toks.length ? toks.reduce((s, t) => s + t.p, 0) / toks.length : 0.5;
        if (conf < 0.3) continue;   // المحرك مو متأكد: نرميها بدل ما نكتب كلام ما انقال
        prev = text; L.push({ s: base + x.offsets.from / 1000, e: base + x.offsets.to / 1000, text: text.slice(0, 400), conf: Math.round(conf * 100) / 100 });
      }
      return L;
    } finally { try { fs.rmSync(out + '.json', { force: true }); } catch {} }
  }

  // ================= المراقبة المباشرة =================
  const caps = new Map(), lastStart = new Map();   // slug → { p, sid, dir, start, idx, url, restarts }
  let lastItems = [], lastPb = {};
  function onPoll(items, pb) {
    lastItems = items; lastPb = pb || {};
    if (!ready()) { for (const s of [...caps.keys()]) stopCap(s, 'المحرك موقف'); return; }
    const want = items.filter(k => pb?.[k.slug] && !(C().exclude || []).includes(k.slug)).sort((a, b) => b.viewers - a.viewers).slice(0, Math.max(0, +C().maxLive || 0));
    const ws = new Set(want.map(k => k.slug));
    for (const s of [...caps.keys()]) if (!ws.has(s)) stopCap(s, 'البث خلص أو انشال من المراقبة');
    for (const k of want) if (!caps.has(k.slug) && Date.now() - (lastStart.get(k.slug) || 0) > 60e3) { lastStart.set(k.slug, Date.now()); startCap(k, pb[k.slug]); }
  }
  function startCap(k, url) {
    const s = sessFor(k.slug, k.name, k.title, k.since), dir = path.join(LIVE, s.id); fs.mkdirSync(dir, { recursive: true });
    const start = Date.now(), first = s.seq = (s.seq || 0) + 1000;   // كل اتصال جديد يبدأ ترقيم جديد، عشان ما تتلخبط الملفات
    const p = spawn('nice', ['-n', '8', 'ffmpeg', '-nostdin', '-v', 'error', '-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_delay_max', '20', '-i', url, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-f', 'segment', '-segment_time', '30', '-segment_start_number', String(first), path.join(dir, '%06d.wav')], { stdio: ['ignore', 'ignore', 'pipe'] });
    let e = ''; p.stderr.on('data', d => { e = (e + d).slice(-600); });
    const c = { p, sid: s.id, dir, start, first, url, slug: k.slug, restarts: (caps.get(k.slug)?.restarts || 0) };
    caps.set(k.slug, c); s.monitoring = true; log?.(`🎧 غرفة العمليات: بدأنا نسمع بث ${k.name}`);
    p.on('close', code => {
      if (caps.get(k.slug) !== c) return; caps.delete(k.slug); s.monitoring = false;
      if (c.stopped) return;
      // انقطع الاتصال: نرجع نشبك بروحنا لو البث للحين شغّال (بحد أقصى)
      if (e) err('سماع ' + k.name, e.split('\n').pop());
      if (c.restarts < 20 && lastItems.some(x => x.slug === k.slug) && lastPb[k.slug]) setTimeout(() => { if (!caps.has(k.slug) && ready()) { const n = lastItems.find(x => x.slug === k.slug); if (n) { startCap(n, lastPb[k.slug]); const cc = caps.get(k.slug); if (cc) cc.restarts = c.restarts + 1; } } }, 15e3);
    });
    save();
  }
  function stopCap(slug, why) { const c = caps.get(slug); if (!c) return; c.stopped = true; try { c.p.kill('SIGTERM'); } catch {} caps.delete(slug); const s = db.or.sess[c.sid]; if (s) s.monitoring = false; log?.(`🎧 وقفنا سماع ${slug}: ${why}`); save(); }

  // ================= الطابور (البث المباشر أول، وبعدين البثوث المحفوظة لما يفضى) =================
  const state = { busy: false, cur: null, rtf: null, lag: 0, processed: 0 };
  function liveJobs() {
    const L = [];
    for (const sd of fs.readdirSync(LIVE)) {
      const dir = path.join(LIVE, sd); let fl; try { fl = fs.readdirSync(dir).filter(f => /^\d{6}\.wav$/.test(f)).sort(); } catch { continue; }
      const c = [...caps.values()].find(x => x.sid === sd);
      for (const f of fl) {
        if (c && f === fl[fl.length - 1]) continue;   // آخر ملف للحين ينكتب
        L.push({ kind: 'live', sid: sd, file: path.join(dir, f), idx: +f.slice(0, 6) });
      }
    }
    return L.sort((a, b) => a.idx - b.idx);
  }
  function vodJob() {
    if (!C().vodOn) return null;
    const v = Object.values(db.kickVods || {}).filter(v => v.status === 'saved' && !v.hidden && !(C().exclude || []).includes(String(v.slug).toLowerCase()) && fs.existsSync(path.join(VDIR, v.uuid + '.mp4')))
      .filter(v => { const d = db.or.vodDone[v.uuid]; return !d || (!d.done && (d.fails || 0) < 3); })
      // البث اللي انسمع مباشر ما نعيده
      .filter(v => !Object.values(db.or.sess).some(s => s.vod === v.uuid && s.n > 0))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
    if (!v) return null;
    const d = db.or.vodDone[v.uuid] ??= { next: 0, done: false };
    return { kind: 'vod', v, d };
  }
  async function tick() {
    if (state.busy || !ready()) return;
    const L = liveJobs(); state.lag = L.length * 30;
    const job = L[0] || vodJob(); if (!job) return;
    state.busy = true;
    const t0 = Date.now();
    try {
      if (job.kind === 'live') {
        state.cur = { kind: 'live', sid: job.sid };
        const s = db.or.sess[job.sid], c = [...caps.values()].find(x => x.sid === job.sid);
        // وقت الملف: من وقت بداية السماع + رقمه × ٣٠ ثانية
        let chunkStart; try { const st = fs.statSync(job.file); chunkStart = st.mtimeMs - (st.size - 44) / 32000 * 1000; } catch { chunkStart = Date.now() - 30e3; }   // وقت نهاية الكتابة ناقص مدة الملف
        const off = s ? Math.max(0, (chunkStart - Date.parse(s.since)) / 1000) : 0;
        let list = [];
        if (loud(job.file) > 120) list = await transcribe(job.file, off);
        fs.rmSync(job.file, { force: true });
        if (s) { s.chunks = (s.chunks || 0) + 1; addSegs(job.sid, list.map(x => ({ t: Date.parse(s.since) + x.s * 1000, off: Math.round(x.s), text: x.text, conf: x.conf }))); detect(job.sid, list.length); }
        state.rtf = Math.round((Date.now() - t0) / 300) / 100;   // كم ثانية معالجة لكل ثانية صوت (أقل من ١ = يلحق على البث)
      } else {
        const { v, d } = job, sid = 'v-' + v.uuid, dur = +v.duration || 0;
        state.cur = { kind: 'vod', sid, pct: dur ? Math.round(d.next / dur * 100) : 0 };
        db.or.sess[sid] ??= { id: sid, slug: String(v.slug).toLowerCase(), name: v.name, title: v.title, since: v.date, kind: 'vod', vod: v.uuid, vodStart: v.date, n: 0, chunks: 0, created: now() };
        const wav = path.join(D, '_v' + id(3) + '.wav');
        try {
          await run('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(d.next), '-t', '30', '-i', path.join(VDIR, v.uuid + '.mp4'), '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-y', wav], 120e3, 12);
          if (!fs.existsSync(wav) || fs.statSync(wav).size < 4000) { d.done = true; }
          else {
            const list = loud(wav) > 120 ? await transcribe(wav, d.next) : [];
            addSegs(sid, list.map(x => ({ t: Date.parse(v.date) + x.s * 1000, off: Math.round(x.s), text: x.text, conf: x.conf }))); detect(sid, list.length);
            d.next += 30; db.or.sess[sid].chunks++; if (dur && d.next >= dur) d.done = true;
          }
        } finally { try { fs.rmSync(wav, { force: true }); } catch {} }
      }
      state.processed++;
    } catch (e) {
      err(job.kind === 'live' ? 'تحويل بث مباشر' : 'تحويل بث محفوظ', e);
      if (job.kind === 'vod') { job.d.fails = (job.d.fails || 0) + 1; job.d.next += 30; }
      else try { fs.renameSync(job.file, job.file + '.bad'); } catch {}
    } finally { state.busy = false; state.cur = null; save(); }
  }
  setInterval(() => { tick().catch(e => err('الطابور', e)); }, +process.env.OR_TICK_MS || 3000).unref();
  setInterval(() => { try { linkVods(); } catch {} }, 5 * 60e3).unref();
  // تنظيف: ملفات الصوت المعلّقة أقدم من يوم
  setInterval(() => { const cut = Date.now() - 864e5; for (const sd of fs.readdirSync(LIVE)) { const dir = path.join(LIVE, sd); try { for (const f of fs.readdirSync(dir)) { const p = path.join(dir, f); if (fs.statSync(p).mtimeMs < cut) fs.rmSync(p, { force: true }); } if (!fs.readdirSync(dir).length && ![...caps.values()].some(c => c.sid === sd)) fs.rmdirSync(dir); } catch {} } }, 3600e3).unref();

  // ================= اكتشاف الأخبار المحتملة (بالسياق، مو بمجرد كلمة) =================
  function detect(sid, nNew) {
    if (!nNew) return;
    const s = db.or.sess[sid], L = segs(sid), X = compiled();
    for (let i = Math.max(0, L.length - nNew); i < L.length; i++) {
      // الجملة نفسها أول: المزح والنفي والأسماء من نفس الجملة، والجملة اللي قبلها وبعدها بس لو الجملة ما فيها اسم
      const seg = L[i], win = [L[i - 1], seg, L[i + 1]].filter(x => x && Math.abs(x.off - seg.off) <= 15), wt = seg.n, near = win.map(x => x.n).join(' ');
      const matchedCats = X.cats.filter(c => c.words.some(w => hasW(seg.n, w)));
      const specific = matchedCats.filter(c => c.key !== 'decision' && c.key !== 'surprise');
      for (const c of (specific.length ? specific : matchedCats)) {   // لو الجملة ترقية وقرار بنفس الوقت، نخلي الأدق
        const hit = c.words.filter(w => hasW(seg.n, w)); if (!hit.length) continue;
        let names = [...new Map(X.names.filter(n => hasW(wt, n.k)).map(n => [n.key || n.name, n])).values()], nearName = false;
        if (!names.length) { names = [...new Map(X.names.filter(n => hasW(near, n.k)).map(n => [n.key || n.name, n])).values()]; nearName = names.length > 0; }
        const secs = X.sectors.filter(x => hasW(wt, x.k) || hasW(near, x.k)), rnks = X.ranks.filter(x => hasW(wt, x.k));
        const why = [`كلمة «${hit[0]}» (${c.label})`]; let sc = 30;
        if (names.length) { sc += nearName ? 10 : 20; why.push((nearName ? 'انذكر قبلها أو بعدها: ' : 'ذكر ') + names.slice(0, 3).map(n => n.name).join('، ')); }
        if (secs.length) { sc += 10; why.push('ذكر ' + secs[0].name); }
        if (rnks.length && (c.key === 'promotion' || c.key === 'resignation' || c.key === 'sector')) { sc += 10; why.push('ذكر رتبة: ' + rnks[0].name); }
        if (X.announce.some(w => hasW(wt, w) && !hit.includes(w))) { sc += 10; why.push('صيغة إعلان أو تأكيد'); }
        const joke = X.joke.some(w => wt.includes(w)) || /ههه|😂|🤣/.test(seg.text), hypo = X.hypo.some(w => hasW(seg.n, w)) || /[؟?]/.test(seg.text);
        const neg = X.neg.some(w => { const i2 = seg.n.indexOf(' ' + w + ' '); const j = seg.n.indexOf(hit[0]); return i2 >= 0 && j > i2 && j - i2 < 25; });
        if (joke) { sc -= 25; why.push('⚠️ فيه ضحك أو مزح'); }
        if (hypo) { sc -= 15; why.push('⚠️ كلام افتراضي أو سؤال'); }
        if (neg) { sc -= 10; why.push('⚠️ فيه نفي'); }
        if (seg.conf < 0.5) { sc -= 15; why.push(`⚠️ التفريغ مو واضح (ثقة ${Math.round(seg.conf * 100)}٪)`); }
        if (sc < 40) continue;
        if (db.or.cands.some(x => x.sess === sid && x.cat === c.key && Math.abs(x.off - seg.off) < 60)) continue;   // نفس الشي انلقط قبل شوي
        const cd = { id: id(), sess: sid, slug: s.slug, name: s.name, at: new Date(seg.t).toISOString(), off: seg.off, text: win.map(x => x.text).join(' … '), line: seg.text, matched: [...hit, ...names.map(n => n.name), ...secs.map(x => x.name), ...rnks.map(x => x.name)].slice(0, 10), keys: names.map(n => n.key).filter(Boolean), names: names.map(n => n.name), cat: c.key, catLabel: c.label, conf: Math.max(0, Math.min(100, sc)), asr: seg.conf, neg, joke, hypo, why, status: 'pending', found: now() };
        db.or.cands.unshift(cd); db.or.cands.length = Math.min(db.or.cands.length, 3000);
        story(cd);
      }
    }
  }
  // ================= بناء القصة: نربط اللي يخص نفس الحدث من بثوث مختلفة =================
  function story(cd) {
    const t = Date.parse(cd.at);
    let st = db.or.stories.find(x => x.cat === cd.cat && Math.abs(Date.parse(x.last) - t) < 6 * 3600e3 && (cd.names.length ? x.names.some(n => cd.names.includes(n)) : x.names.length === 0 && x.slugs.includes(cd.slug)));
    if (!st) { st = { id: id(), cat: cd.cat, catLabel: cd.catLabel, title: `${cd.catLabel}${cd.names.length ? ': ' + cd.names.slice(0, 2).join(' و') : ''}`, names: [], slugs: [], items: [], first: cd.at, last: cd.at, status: 'open', created: now() }; db.or.stories.unshift(st); db.or.stories.length = Math.min(db.or.stories.length, 500); }
    st.items.push(cd.id); cd.story = st.id; st.names = [...new Set([...st.names, ...cd.names])]; st.slugs = [...new Set([...st.slugs, cd.slug])];
    if (cd.at < st.first) st.first = cd.at; if (cd.at > st.last) st.last = cd.at;
    // نفس الكلام من أكثر من ستريمر = أقوى
    if (st.slugs.length >= 2) for (const i of st.items) { const x = db.or.cands.find(c => c.id === i); if (x && !x.corr) { x.corr = true; x.conf = Math.min(100, x.conf + 15); x.why.push('✓ انذكر في أكثر من بث'); } }
  }
  function storyView(st) {
    const items = st.items.map(i => db.or.cands.find(c => c.id === i)).filter(Boolean).sort((a, b) => a.at.localeCompare(b.at)).map(c => ({ ...c, link: link(c) }));
    const conflicts = [], live = items.filter(x => x.status !== 'rejected');
    if (live.some(x => x.neg) && live.some(x => !x.neg)) conflicts.push('في بثوث تأكد وفي بثوث تنفي');
    const cats = new Set(live.map(x => x.cat)); if (cats.has('promotion') && cats.has('resignation')) conflicts.push('ترقية واستقالة/إقالة لنفس الأشخاص بنفس الفترة');
    const missing = [];
    if (!st.names.length) missing.push('ما نعرف مين المعني بالضبط (ما انذكر اسم)');
    if (st.slugs.length < 2) missing.push('مصدر واحد بس، ما تأكد من بث ثاني');
    if ((st.cat === 'promotion' || st.cat === 'resignation') && !live.some(x => x.matched.some(m => compiled().ranks.some(r => r.name === m)))) missing.push('الرتبة أو المنصب مو واضح');
    if (live.some(x => x.asr < 0.6)) missing.push('بعض الكلام مو واضح في الصوت');
    const byStreamer = {}; for (const x of live) (byStreamer[x.name] ||= []).push({ line: x.line, at: x.at, link: x.link, conf: x.conf });
    return { ...st, items, conflicts, missing, byStreamer, conf: live.length ? Math.max(...live.map(x => x.conf)) : 0 };
  }
  // رابط اللحظة: لو البث انحفظ في الموقع نفتحه على الثانية، وإلا رابط البث في كيك
  function link(c) {
    const s = db.or.sess[c.sess]; if (!s) return { url: 'https://kick.com/' + c.slug, exact: false };
    if (s.vod) { const shift = s.vodStart ? (Date.parse(s.since) - Date.parse(s.vodStart)) / 1000 : 0; return { url: `/k/${s.vod}?t=${Math.max(0, Math.round(c.off + shift))}`, exact: true, vod: s.vod, t: Math.max(0, Math.round(c.off + shift)) }; }
    return { url: 'https://kick.com/' + c.slug, exact: false, live: !!s.monitoring };
  }

  // ================= المحرر الإعلامي: مسودة من الكلام اللي انقال فعلاً (بدون ما نضيف شي من عندنا) =================
  const hm = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
  const dAr = iso => new Intl.DateTimeFormat('ar-AE-u-nu-latn', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dubai' }).format(new Date(iso));
  function draft(sid) {
    const st = db.or.stories.find(x => x.id === sid); if (!st) return null;
    const v = storyView(st), ok = v.items.filter(x => x.status !== 'rejected'), main = ok.slice().sort((a, b) => b.conf - a.conf)[0];
    if (!main) return null;
    const who = st.names.length ? st.names.slice(0, 2).join(' و') : '';
    const T = { promotion: `${who ? who + ': ' : ''}ترقية أو تعيين جديد في البلدة`, resignation: `${who ? who + ': ' : ''}استقالة أو إقالة`, court: `${who ? 'قضية ' + who : 'قضية جديدة'} في البلدة`, meeting: `اجتماع مهم${who ? ' بحضور ' + who : ''}`, decision: `قرار جديد${who ? ' من ' + who : ''}`, sector: `تغيير في القطاعات${who ? ': ' + who : ''}`, alliance: `${who ? who + ': ' : ''}تحالف أو خلاف جديد`, surprise: `عاجل من البلدة${who ? ': ' + who : ''}` }[st.cat] || st.title;
    const quotes = ok.slice(0, 6).map(x => ({ who: x.name, line: x.line, when: dAr(x.at), at: hm(x.link.t ?? x.off), url: x.link.url }));
    const uncertain = v.missing.length || v.conflicts.length ? `\n\n⚠️ غير مؤكد: ${[...v.conflicts, ...v.missing].join('، ')}.` : '';
    const short = `حسب بث ${main.name} (${dAr(main.at)})، انذكر: «${main.line}»${st.slugs.length > 1 ? `. والكلام نفسه انذكر في بث ${ok.filter(x => x.name !== main.name).map(x => x.name).filter((x, i, a) => a.indexOf(x) === i).join(' و')}` : ''}.${uncertain}`;
    const long = `${T}\n\n${ok.map(x => `• ${dAr(x.at)} — في بث ${x.name} (الدقيقة ${hm(x.link.t ?? x.off)}): «${x.line}»`).join('\n')}${uncertain}\n\nالمصادر:\n${ok.map(x => `- بث ${x.name}: ${x.link.exact ? 'https://ghamida.my' + x.link.url : x.link.url}`).filter((x, i, a) => a.indexOf(x) === i).join('\n')}`;
    let x = `${T}\n«${main.line.slice(0, 140)}»\n— بث ${main.name}${v.missing.length ? '\n(غير مؤكد)' : ''}\n#ميستري_تاون #البلدة_الغامضة`;
    if (x.length > 270) x = x.slice(0, 267) + '…';
    const timeline = ok.map(x2 => ({ when: dAr(x2.at), who: x2.name, line: x2.line, url: x2.link.url }));
    const ex = db.or.drafts[sid];
    return { auto: { title: T, short, long, x, quotes, timeline }, saved: ex || null, story: v };
  }

  // ================= البحث داخل البثوث المفهرسة =================
  function search(q, f = {}) {
    const nq = norm(q); if (nq.length < 2) return { error: 'اكتب كلمتين على الأقل' };
    const out = []; let total = 0;
    for (const s of Object.values(db.or.sess)) {
      if (f.slug && s.slug !== f.slug) continue;
      if (f.from && s.since.slice(0, 10) < f.from) continue; if (f.to && s.since.slice(0, 10) > f.to) continue;
      const L = segs(s.id), hits = [];
      for (let i = 0; i < L.length; i++) if (L[i].n.includes(nq) || (L[i + 1] && (L[i].n + ' ' + L[i + 1].n).includes(nq) && !L[i + 1].n.includes(nq))) hits.push({ off: L[i].off, at: new Date(L[i].t).toISOString(), text: L[i].text, prev: L[i - 1]?.text || '', next: L[i + 1]?.text || '', conf: L[i].conf, link: link({ sess: s.id, slug: s.slug, off: L[i].off }) });
      if (hits.length) { total += hits.length; out.push({ sid: s.id, name: s.name, slug: s.slug, title: s.title, since: s.since, kind: s.kind, live: !!s.monitoring, n: hits.length, hits: hits.slice(0, 40) }); }
    }
    return { total, items: out.sort((a, b) => b.since.localeCompare(a.since)).slice(0, 60) };
  }

  // ================= تنزيل النموذج من مصدره الرسمي =================
  let dl = null;
  async function download(m) {
    if (!MODELS[m]) return { error: 'نموذج مو معروف' }; if (dl) return { error: 'في تنزيل شغّال' };
    const tmp = modelFile(m) + '.part'; dl = { m, got: 0, total: MODELS[m][1] * 1e6 };
    (async () => {
      try {
        const r = await fetch(`https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-${m}.bin`); if (!r.ok || !r.body) throw new Error('ما قدرنا نوصل لموقع النموذج (' + r.status + ')');
        dl.total = +r.headers.get('content-length') || dl.total; const ws = fs.createWriteStream(tmp);
        for await (const ch of r.body) { if (!ws.write(ch)) await new Promise(o => ws.once('drain', o)); dl.got += ch.length; }
        await new Promise((o, b) => ws.end(e => e ? b(e) : o()));
        if (fs.statSync(tmp).size < MODELS[m][1] * 0.9e6) throw new Error('الملف نزل ناقص');
        fs.renameSync(tmp, modelFile(m)); log?.('🎧 نزل نموذج التفريغ ' + m); dl = null;
      } catch (e) { try { fs.rmSync(tmp, { force: true }); } catch {} err('تنزيل النموذج', e); dl.err = String(e.message); setTimeout(() => { dl = null; }, 60e3); }
    })();
    return { ok: true };
  }
  // أول مرة: لو المحرك مركّب وما في نموذج، ننزّل النموذج الافتراضي بروحنا (موافقة صاحب الموقع على التركيب)
  setTimeout(() => { if (engineOk() && !Object.keys(MODELS).some(modelOk) && C().on) download(C().model); }, 60e3).unref();

  // ================= اللوحة =================
  function status() {
    const sess = Object.values(db.or.sess).sort((a, b) => (b.last || b.since).localeCompare(a.last || a.since));
    return { cfg: C(), engine: engineOk(), bin: BIN, models: Object.fromEntries(Object.entries(MODELS).map(([k, v]) => [k, { label: v[0], mb: v[1], have: modelOk(k) }])), dl, ready: ready(),
      cpus, state: { ...state }, caps: [...caps.values()].map(c => ({ slug: c.slug, sid: c.sid, since: new Date(c.start).toISOString(), restarts: c.restarts })),
      live: lastItems.map(k => ({ slug: k.slug, name: k.name, title: k.title, viewers: k.viewers, since: k.since, playable: !!lastPb[k.slug], monitored: caps.has(k.slug), excluded: (C().exclude || []).includes(k.slug) })),
      sess: sess.slice(0, 40).map(s => ({ ...s, vodPct: s.kind === 'vod' && db.or.vodDone[s.vod] ? (db.or.vodDone[s.vod].done ? 100 : null) : null })),
      vodQueue: Object.values(db.kickVods || {}).filter(v => v.status === 'saved' && !v.hidden && !db.or.vodDone[v.uuid]?.done).length,
      counts: { pending: db.or.cands.filter(c => c.status === 'pending').length, stories: db.or.stories.filter(s => s.status === 'open').length, sess: Object.keys(db.or.sess).length },
      errors: db.or.errors.slice(0, 20) };
  }
  function admin(route, b, send, res) {
    const r = x => send(res, x.error ? 400 : 200, x);
    if (route === 'or-status') return r(status());
    if (route === 'or-feed') {   // آخر الكلام المستخرج (للشاشة الحية)
      const sid = String(b.sid || ''), s = db.or.sess[sid]; if (!s) return r({ items: [] });
      const L = segs(sid), since = +b.since || 0; return r({ sess: s, items: L.filter(x => x.t > since).slice(-200).map(({ t, off, text, conf }) => ({ t, off, text, conf })) });
    }
    if (route === 'or-cands') { const L = db.or.cands.filter(c => !b.status || c.status === b.status).slice(0, 150).map(c => ({ ...c, link: link(c) })); return r({ items: L }); }
    if (route === 'or-cand-set') { const c = db.or.cands.find(x => x.id === b.id); if (!c) return r({ error: 'مو موجود' }); c.status = ['approved', 'rejected', 'pending'].includes(b.status) ? b.status : 'pending'; c.reviewedAt = now(); audit?.('غرفة العمليات: مراجعة', `${c.catLabel} · ${c.status}`); save(); return r({ ok: true }); }
    if (route === 'or-stories') return r({ items: db.or.stories.filter(s => !b.status || s.status === b.status).slice(0, 80).map(storyView) });
    if (route === 'or-story-set') { const s = db.or.stories.find(x => x.id === b.id); if (!s) return r({ error: 'مو موجود' }); if (b.title) s.title = String(b.title).replace(/[<>]/g, '').slice(0, 140); if (['open', 'closed', 'dismissed'].includes(b.status)) s.status = b.status; save(); return r({ ok: true }); }
    if (route === 'or-story-merge') { const a = db.or.stories.find(x => x.id === b.a), c = db.or.stories.find(x => x.id === b.b); if (!a || !c || a === c) return r({ error: 'مو موجود' }); for (const i of c.items) { const cd = db.or.cands.find(x => x.id === i); if (cd) cd.story = a.id; } a.items = [...new Set([...a.items, ...c.items])]; a.names = [...new Set([...a.names, ...c.names])]; a.slugs = [...new Set([...a.slugs, ...c.slugs])]; if (c.first < a.first) a.first = c.first; if (c.last > a.last) a.last = c.last; db.or.stories = db.or.stories.filter(x => x !== c); save(); return r({ ok: true }); }
    if (route === 'or-draft') { const d = draft(String(b.id || '')); return d ? r(d) : r({ error: 'القصة ما فيها شي معتمد أو مو موجودة' }); }
    if (route === 'or-draft-save') { const s = db.or.stories.find(x => x.id === b.id); if (!s) return r({ error: 'مو موجود' }); const c = (k, n) => String(b[k] || '').replace(/[<>]/g, '').slice(0, n); db.or.drafts[s.id] = { title: c('title', 200), short: c('short', 2000), long: c('long', 8000), x: c('x', 300), updated: now() }; audit?.('غرفة العمليات: مسودة', s.title); save(); return r({ ok: true }); }
    if (route === 'or-search') return r(search(String(b.q || '').slice(0, 120), { slug: String(b.slug || ''), from: String(b.from || ''), to: String(b.to || '') }));
    if (route === 'or-cut') {   // قص لقطة من البث المحفوظ (نفس نظام اللقطات الموجود)
      const c = db.or.cands.find(x => x.id === b.id); if (!c) return r({ error: 'مو موجود' }); const L = link(c); if (!L.exact) return r({ error: 'البث للحين ما انحفظ في الموقع، القص يصير بعد ما ينحفظ' });
      const x = clips.create({ uuid: L.vod, start: +b.start, end: +b.end, title: String(b.title || c.catLabel).slice(0, 80) }, 'admin-or'); if (x.error) return r(x); c.clip = x.id; save(); return r({ ok: true, id: x.id });
    }
    if (route === 'or-dict') return r({ dict: dict(), def: DEF_DICT });
    // ↓ للمالك بس (إعدادات واستهلاك موارد)
    if (route === 'orc-dict-save') { const d = b.dict; if (!d || typeof d !== 'object' || !d.cats) return r({ error: 'القاموس غلط' }); const cl = a => (Array.isArray(a) ? a : []).map(x => String(x).replace(/[<>]/g, '').trim().slice(0, 80)).filter(Boolean).slice(0, 300); const cats = {}; for (const [k, c] of Object.entries(d.cats)) if (/^[a-z]{2,20}$/.test(k)) cats[k] = { label: String(c.label || k).slice(0, 40), words: cl(c.words) }; db.or.dict = { cats, joke: cl(d.joke), hypo: cl(d.hypo), neg: cl(d.neg), announce: cl(d.announce), aliases: cl(d.aliases) }; dictC = null; audit?.('غرفة العمليات: القاموس', 'تعديل'); save(); return r({ ok: true }); }
    if (route === 'orc-dict-reset') { db.or.dict = null; dictC = null; save(); return r({ ok: true }); }
    if (route === 'orc-cfg') {
      const c = C();
      if (typeof b.on === 'boolean') c.on = b.on; if (typeof b.vodOn === 'boolean') c.vodOn = b.vodOn;
      if (MODELS[b.model]) c.model = b.model; if (b.threads) c.threads = Math.max(1, Math.min(cpus, +b.threads | 0));
      if (b.maxLive !== undefined) c.maxLive = Math.max(0, Math.min(4, +b.maxLive | 0));
      if (typeof b.exclude === 'string' && b.exclude) { const s = b.exclude.toLowerCase(); c.exclude = c.exclude.includes(s) ? c.exclude.filter(x => x !== s) : [...c.exclude, s]; if (caps.has(s)) stopCap(s, 'انشال من المراقبة'); }
      if (!c.on) for (const s of [...caps.keys()]) stopCap(s, 'الإدارة وقّفت النظام');
      audit?.('غرفة العمليات: الإعدادات', JSON.stringify({ on: c.on, model: c.model, maxLive: c.maxLive, vodOn: c.vodOn })); save(); onPoll(lastItems, lastPb); return r({ ok: true });
    }
    if (route === 'orc-download') { download(String(b.model || C().model)).then(r); return; }
    if (route === 'orc-test') {   // «جرّب على بث واحد»: ناخذ أول بث محفوظ (أو المختار) ونحوّل أول ٣ دقايق بس عشان تشوف النتيجة
      if (!ready()) return r({ error: !engineOk() ? 'المحرك مو مركّب للحين (انتظر التحديث)' : !modelOk(C().model) ? 'النموذج للحين ما نزل' : 'النظام موقف' });
      const v = db.kickVods?.[b.uuid] || Object.values(db.kickVods || {}).filter(x => x.status === 'saved' && !x.hidden).sort((a, c) => c.date.localeCompare(a.date))[0];
      if (!v) return r({ error: 'ما في بثوث محفوظة' });
      (async () => {
        const wav = path.join(D, '_t' + id(3) + '.wav'), t0 = Date.now();
        try { await run('ffmpeg', ['-nostdin', '-v', 'error', '-ss', String(+b.start || 0), '-t', '180', '-i', path.join(VDIR, v.uuid + '.mp4'), '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', '-y', wav], 120e3, 5);
          const list = await transcribe(wav, +b.start || 0); db.or.lastTest = { at: now(), vod: v.uuid, name: v.name, title: v.title, secs: Math.round((Date.now() - t0) / 1000), rtf: Math.round((Date.now() - t0) / 1800) / 100, model: C().model, segs: list };
        } catch (e) { db.or.lastTest = { at: now(), error: String(e.message), vod: v.uuid, name: v.name }; err('التجربة', e); }
        finally { try { fs.rmSync(wav, { force: true }); } catch {} save(); }
      })();
      return r({ ok: true, started: true, name: v.name });
    }
    if (route === 'or-test-result') return r({ test: db.or.lastTest || null });
    return false;
  }
  // للاختبار المحلي بس (متغيّر بيئة): بث مباشر وهمي
  if (process.env.OR_FAKE_LIVE) { try { const f = JSON.parse(process.env.OR_FAKE_LIVE); setInterval(() => onPoll([{ slug: f.slug, name: f.name, title: 'MT تجربة', viewers: 10, since: f.since }], { [f.slug]: f.url }), 5000).unref(); } catch {} }
  return { onPoll, admin, search, status };
};
