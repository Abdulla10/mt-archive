// البحث داخل كلام البثوث: تفريغ صوتي على السيرفر نفسه (whisper.cpp مفتوح المصدر، بدون أي خدمة مدفوعة)
// يشتغل بالخلفية بأولوية منخفضة، بث بث، كل ١٠ دقايق لحالها، ويكمل من وين وقف لو السيرفر رجع اشتغل
// ما يشتغل إلا إذا صاحب الموقع ركّب المحرك ونزّل النموذج وفعّله من اللوحة
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');

module.exports = function stt({ db, save, log, DATA_DIR, vods, audit }) {
  const DIR = path.join(DATA_DIR, 'stt'), MDIR = path.join(DATA_DIR, 'whisper'), VDIR = path.join(DATA_DIR, 'vods');
  fs.mkdirSync(DIR, { recursive: true }); fs.mkdirSync(MDIR, { recursive: true });
  db.settings.stt ??= { enabled: false, model: 'base', threads: Math.max(1, Math.min(2, os.cpus().length - 1)) };
  db.stt ??= {};   // uuid → { status: queued|working|done|failed, next (ثانية), dur, segs, at, err, model }
  const BIN = process.env.WHISPER_BIN || '/usr/local/bin/whisper-cli';
  const MODELS = { tiny: ['صغير جداً (سريع، دقة ضعيفة)', 75, 400], base: ['أساسي (متوازن)', 142, 500], small: ['متوسط (أدق للهجات، أبطأ)', 466, 1000] };
  const CHUNK = 600;
  const state = { busy: false, current: null, dl: null, lastErr: null };
  const modelFile = m => path.join(MDIR, `ggml-${m}.bin`);
  const engineOk = () => { try { fs.accessSync(BIN, fs.constants.X_OK); return true; } catch { return false; } };
  const modelOk = m => { try { return fs.statSync(modelFile(m)).size > MODELS[m][1] * 0.9e6; } catch { return false; } };
  const tfile = u => path.join(DIR, u + '.json');
  const sec = v => +v.duration > 0 ? +v.duration : 0;

  // ---- النصوص في الذاكرة عشان البحث يكون سريع ----
  const norm = s => String(s || '').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\u0621-\u064Aa-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const mem = new Map();  // uuid → [{s,e,t,n,ed}]
  function loadT(u) { try { const segs = JSON.parse(fs.readFileSync(tfile(u), 'utf8')); mem.set(u, segs.map(x => ({ ...x, n: norm(x.t) }))); } catch { mem.delete(u); } }
  for (const f of fs.readdirSync(DIR)) if (f.endsWith('.json')) loadT(f.slice(0, -5));
  function writeT(u, segs) { const tmp = tfile(u) + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(segs.map(({ s, e, t, ed }) => ed ? { s, e, t, ed } : { s, e, t }))); fs.renameSync(tmp, tfile(u)); mem.set(u, segs.map(x => ({ ...x, n: norm(x.t) }))); }

  function run(cmd, args, timeout) {
    return new Promise((ok, bad) => {
      const p = spawn('nice', ['-n', '15', cmd, ...args], { stdio: ['ignore', 'ignore', 'pipe'] }); let err = '';
      state.proc = p;
      p.stderr.on('data', d => { err = (err + d).slice(-1500); });
      const t = setTimeout(() => { p.kill('SIGKILL'); bad(new Error('أخذ وقت أطول من اللازم')); }, timeout);
      p.on('error', e => { clearTimeout(t); bad(e); });
      p.on('close', code => { clearTimeout(t); state.proc = null; code === 0 ? ok() : bad(new Error(err.trim().split('\n').pop() || cmd + ' فشل')); });
    });
  }
  function nextVod() {
    const L = Object.values(db.kickVods || {}).filter(v => v.status === 'saved' && !v.hidden && fs.existsSync(path.join(VDIR, v.uuid + '.mp4')))
      .filter(v => { const s = db.stt[v.uuid]; return !s || s.status === 'queued' || s.status === 'working'; })
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    return L[0] || null;
  }
  async function work() {
    const cfg = db.settings.stt;
    if (state.busy || !cfg.enabled || !engineOk() || !modelOk(cfg.model)) return;
    const v = nextVod(); if (!v) return;
    state.busy = true; state.current = v.uuid;
    const st = db.stt[v.uuid] ||= { status: 'queued', next: 0, segs: 0 };
    st.status = 'working'; st.model = cfg.model; st.dur = sec(v); save();
    const segs = st.next > 0 ? (mem.get(v.uuid) || []).map(({ s, e, t, ed }) => ({ s, e, t, ed })) : [];
    const wav = path.join(DIR, '_chunk.wav'), out = path.join(DIR, '_out');
    try {
      while (st.next < (st.dur || Infinity) && db.settings.stt.enabled) {
        try { fs.rmSync(wav, { force: true }); fs.rmSync(out + '.json', { force: true }); } catch {}
        await run('ffmpeg', ['-v', 'error', '-ss', String(st.next), '-t', String(CHUNK), '-i', path.join(VDIR, v.uuid + '.mp4'), '-vn', '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', '-y', wav], 600e3);
        if (!fs.existsSync(wav) || fs.statSync(wav).size < 2000) break;   // خلص الصوت
        await run(BIN, ['-m', modelFile(cfg.model), '-f', wav, '-l', 'ar', '-t', String(+cfg.threads || 1), '-oj', '-of', out, '-np'], 4 * 3600e3);
        const j = JSON.parse(fs.readFileSync(out + '.json', 'utf8'));
        for (const x of j.transcription || []) {
          const t = String(x.text || '').trim(); if (!t || /^\[.*\]$|^\(.*\)$/.test(t)) continue;   // [موسيقى] وأشباهها
          segs.push({ s: Math.round((st.next + x.offsets.from / 1000) * 10) / 10, e: Math.round((st.next + x.offsets.to / 1000) * 10) / 10, t: t.slice(0, 500) });
        }
        st.next += CHUNK; st.segs = segs.length; st.at = Date.now(); writeT(v.uuid, segs); save();
        if (!st.dur) { /* مدة مجهولة: نكمل لين ما يطلع صوت */ }
      }
      if (db.settings.stt.enabled) { st.status = 'done'; st.err = null; st.at = Date.now(); log?.(`🗣️ خلص تفريغ بث ${v.name}: ${segs.length} جملة`); }
      else st.status = 'queued';
    } catch (e) {
      st.err = String(e.message || e).slice(0, 300); st.fails = (st.fails || 0) + 1; state.lastErr = st.err;
      if (st.fails >= 3) st.status = 'failed'; else st.status = 'queued';
      log?.('⚠️ التفريغ الصوتي: ' + st.err);
    } finally {
      for (const f of [wav, out + '.json']) try { fs.rmSync(f, { force: true }); } catch {}
      state.busy = false; state.current = null; save();
    }
  }
  setInterval(() => { work().catch(() => {}); }, 60e3).unref();
  setTimeout(() => { work().catch(() => {}); }, 20e3).unref();

  // ---- تنزيل النموذج من مصدره الرسمي (huggingface: ggerganov/whisper.cpp) ----
  async function download(m) {
    if (!MODELS[m] || state.dl) return { error: state.dl ? 'في تنزيل شغّال' : 'نموذج مو معروف' };
    const url = `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-${m}.bin`, tmp = modelFile(m) + '.part';
    state.dl = { model: m, got: 0, total: MODELS[m][1] * 1e6, err: null };
    (async () => {
      try {
        const r = await fetch(url, { redirect: 'follow' }); if (!r.ok || !r.body) throw new Error('السيرفر ما قدر يوصل لموقع النموذج (' + r.status + ')');
        state.dl.total = +r.headers.get('content-length') || state.dl.total;
        const ws = fs.createWriteStream(tmp);
        for await (const ch of r.body) { if (!ws.write(ch)) await new Promise(ok => ws.once('drain', ok)); state.dl.got += ch.length; }
        await new Promise((ok, bad) => ws.end(e => e ? bad(e) : ok()));
        if (fs.statSync(tmp).size < MODELS[m][1] * 0.9e6) throw new Error('الملف نزل ناقص');
        fs.renameSync(tmp, modelFile(m)); audit?.('تنزيل نموذج التفريغ', m); state.dl = null;
      } catch (e) { try { fs.rmSync(tmp, { force: true }); } catch {} state.dl.err = String(e.message || e); setTimeout(() => { state.dl = null; }, 60e3); }
    })();
    return { ok: true };
  }

  // ---- البحث ----
  const vinfo = u => { const v = db.kickVods?.[u]; return v && !v.hidden && v.status === 'saved' ? { uuid: u, name: v.name, slug: v.slug, title: v.title, date: v.date, duration: sec(v) } : null; };
  function search(q, vod) {
    const nq = norm(q); if (nq.length < 2) return { error: 'اكتب كلمة أو جملة (حرفين على الأقل)' };
    const out = []; let total = 0;
    for (const [u, segs] of mem) {
      if (vod && u !== vod) continue;
      const vi = vinfo(u); if (!vi) continue;
      const hits = [];
      for (let i = 0; i < segs.length; i++) {
        const a = segs[i], b = segs[i + 1];
        if (a.n.includes(nq) || (b && !b.n.includes(nq) && (a.n + ' ' + b.n).includes(nq) && !a.n.includes(nq))) hits.push({ i, s: a.s, t: a.t, prev: segs[i - 1]?.t || '', next: b?.t || '', ed: !!a.ed });
      }
      if (hits.length) { total += hits.length; out.push({ ...vi, n: hits.length, hits: hits.slice(0, 30) }); }
    }
    out.sort((a, b) => b.n - a.n || (b.date || '').localeCompare(a.date || ''));
    return { q, total, items: out.slice(0, 60) };
  }
  function status() {
    const L = Object.values(db.kickVods || {}).filter(v => v.status === 'saved' && !v.hidden).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const cfg = db.settings.stt, ready = cfg.enabled && engineOk() && modelOk(cfg.model);
    return { ready, items: L.map(v => { const s = db.stt[v.uuid]; return { ...vinfo(v.uuid), st: s?.status === 'done' ? 'done' : s?.status === 'working' || state.current === v.uuid ? 'working' : 'pending', pct: s && v.duration ? Math.min(100, Math.round((s.next || 0) / sec(v) * 100)) : 0, segs: mem.get(v.uuid)?.length || 0 }; }) };
  }
  function segment(u, from, to) { const segs = mem.get(u); if (!segs || !vinfo(u)) return null; return { ...vinfo(u), segs: segs.filter(x => x.s >= from && x.s <= to).slice(0, 400).map(({ s, t, ed }, i) => ({ s, t, ed: !!ed })) }; }

  function admin(route, b, send, res) {
    const r = x => send(res, x.error ? 400 : 200, x);
    if (route === 'stt-status') {
      const cfg = db.settings.stt, L = Object.values(db.kickVods || {}).filter(v => v.status === 'saved');
      return send(res, 200, { cfg, engine: engineOk(), bin: BIN, models: Object.fromEntries(Object.entries(MODELS).map(([k, v]) => [k, { label: v[0], mb: v[1], ram: v[2], have: modelOk(k) }])),
        cpus: os.cpus().length, ramMB: Math.round(os.totalmem() / 1e6), freeMB: Math.round(os.freemem() / 1e6), dl: state.dl, busy: state.busy, current: state.current ? vinfo(state.current) : null, lastErr: state.lastErr,
        items: L.sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 80).map(v => ({ uuid: v.uuid, name: v.name, title: v.title, date: v.date, dur: sec(v), ...(db.stt[v.uuid] || { status: 'none' }), segs: mem.get(v.uuid)?.length || 0 })) });
    }
    if (route === 'stt-cfg') {
      const c = db.settings.stt;
      if (b.model && MODELS[b.model]) c.model = b.model;
      if (b.threads) c.threads = Math.max(1, Math.min(os.cpus().length, +b.threads || 1));
      if (typeof b.enabled === 'boolean') { if (b.enabled && !engineOk()) return r({ error: 'محرك التفريغ مو مركّب في السيرفر' }); if (b.enabled && !modelOk(c.model)) return r({ error: 'نزّل النموذج أول' }); c.enabled = b.enabled; if (!b.enabled && state.proc) try { state.proc.kill('SIGKILL'); } catch {} }
      audit?.('إعدادات التفريغ الصوتي', `${c.enabled ? 'شغّال' : 'موقف'} · ${c.model} · ${c.threads} أنوية`); save(); setTimeout(() => work().catch(() => {}), 500); return r({ ok: true });
    }
    if (route === 'stt-download') { download(String(b.model || '')).then(r); return; }
    if (route === 'stt-requeue') { const s = db.stt[b.uuid]; if (!db.kickVods?.[b.uuid]) return r({ error: 'مو موجود' }); db.stt[b.uuid] = { status: 'queued', next: b.fresh ? 0 : s?.next || 0, segs: 0 }; if (b.fresh) { try { fs.rmSync(tfile(b.uuid), { force: true }); } catch {} mem.delete(b.uuid); } save(); return r({ ok: true }); }
    if (route === 'stt-skip') { db.stt[b.uuid] = { ...(db.stt[b.uuid] || {}), status: 'failed', err: 'تم تخطيه من الإدارة' }; save(); return r({ ok: true }); }
    if (route === 'stt-segs') { const d = segment(String(b.uuid || ''), 0, 1e9); if (!d) return r({ error: 'هالبث ما له نص' }); const q = norm(b.q || ''); d.segs = d.segs.map((x, i) => ({ ...x, i })).filter(x => !q || norm(x.t).includes(q)).slice(0, 200); return r(d); }
    if (route === 'stt-seg-save') {
      const segs = mem.get(b.uuid), i = +b.i, t = String(b.text || '').replace(/[<>]/g, '').trim().slice(0, 500);
      if (!segs || !segs[i]) return r({ error: 'مو موجود' }); if (!t) return r({ error: 'النص فاضي' });
      const old = segs[i].t; segs[i] = { ...segs[i], t, ed: true }; writeT(b.uuid, segs); audit?.('تصحيح نص بث', `«${old.slice(0, 60)}» ← «${t.slice(0, 60)}»`); save(); return r({ ok: true });
    }
    return false;
  }
  return { search, status, segment, admin };
};
