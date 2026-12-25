// نشر الأخبار من خارج الموقع (مساعدة ليلى): POST /api/news/ingest بمفتاح سري
// المفتاح: من متغير البيئة MT_INGEST_KEY، وإذا ما انحط ينولّد تلقائياً مرة وحدة وينحفظ في ملف داخل مجلد البيانات
// المفتاح ما يطلع في الواجهة أبداً، وصاحب الموقع بس يقدر يشوفه من لوحة التحكم
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

module.exports = function ingest({ db, save, log, DATA_DIR, portal, audit }) {
  const FILE = path.join(DATA_DIR, 'ingest.key');
  db.ingest ||= { ext: {} };
  const genKey = () => 'mt_live_' + crypto.randomBytes(32).toString('base64url');
  function readKey() {
    if (process.env.MT_INGEST_KEY && process.env.MT_INGEST_KEY.length >= 24) return { key: process.env.MT_INGEST_KEY, from: 'env' };
    try { const k = fs.readFileSync(FILE, 'utf8').trim(); if (k.length >= 24) return { key: k, from: 'file' }; } catch {}
    const k = genKey();
    try { fs.writeFileSync(FILE, k + '\n', { mode: 0o600 }); log?.('🔑 انولّد مفتاح نشر الأخبار (ingest.key)'); } catch (e) { log?.('⚠️ ما قدرت أحفظ مفتاح النشر: ' + e.message); }
    return { key: k, from: 'file' };
  }
  let cur = readKey();
  // حذف نهائي لأخبار طلب صاحب الموقع حذفها (مرة وحدة). معرّفاتها الخارجية تبقى محفوظة عشان ما ترجع تنشر لو ليلى أرسلتها مرة ثانية
  const PURGE = ['858d746a8d', '092045dd50', 'cdc926e47d', '09207ac6cb'];
  db.ingest.purged ||= [];
  const todo = PURGE.filter(id => !db.ingest.purged.includes(id));
  if (todo.length) {
    const before = db.news.length;
    db.news = db.news.filter(n => !todo.includes(n.id));
    db.ingest.purged.push(...todo);
    try { portal.clearCache(); } catch {}
    save(); log?.(`🗑️ انحذفت ${before - db.news.length} أخبار نهائياً بطلب صاحب الموقع`);
  }
  const hash = s => crypto.createHash('sha256').update(String(s)).digest();
  function authOK(req) {
    const m = /^Bearer\s+(\S{24,300})\s*$/i.exec(String(req.headers.authorization || ''));
    if (!m) return false;
    return crypto.timingSafeEqual(hash(m[1]), hash(cur.key));
  }
  // حماية من التخمين: ٥ محاولات غلط من نفس العنوان في ١٠ دقايق = حظر ١٥ دقيقة
  const bad = new Map();
  const blocked = ip => { const b = bad.get(ip); return b && b.until > Date.now(); };
  const strike = ip => {
    const now = Date.now(), b = bad.get(ip) || { n: 0, t: now, until: 0 };
    if (now - b.t > 10 * 60e3) { b.n = 0; b.t = now; }
    if (++b.n >= 5) b.until = now + 15 * 60e3;
    bad.set(ip, b); if (bad.size > 5000) bad.clear();
  };

  const str = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, n);
  const url = v => { const s = str(v, 500); if (!s) return ''; try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };
  const ytId = s => (/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/.exec(s || '') || [])[1] || '';

  // تحقق عام بنفس المفتاح (يستخدمه نظام الأماكن)
  function check(req, ip) {
    if (blocked(ip)) return 429;
    if (!authOK(req)) { strike(ip); return 401; }
    return 200;
  }
  async function handle(req, res, ip, { send, readBody }) {
    if (req.method !== 'POST') return send(res, 405, { error: 'POST فقط' });
    if (blocked(ip)) return send(res, 429, { error: 'محاولات كثيرة غلط، جرّب بعد شوي' });
    if (!authOK(req)) { strike(ip); return send(res, 401, { error: 'unauthorized' }); }
    let b;
    try { b = await readBody(req); } catch { return send(res, 413, { error: 'الطلب كبير' }); }
    if (!b || typeof b !== 'object' || Array.isArray(b)) return send(res, 400, { error: 'لازم JSON' });

    const title = str(b.title, 140), body = str(b.body, 4000);
    if (!title) return send(res, 400, { error: 'title مطلوب' });
    const ext = str(b.external_id, 120);
    if (b.external_id != null && !ext) return send(res, 400, { error: 'external_id غلط' });
    // نفس الخبر وصل قبل: ما ننشر نسخة ثانية، ونرجع الخبر الأول
    if (ext && db.ingest.ext[ext]) {
      const id = db.ingest.ext[ext], live = db.news.some(n => n.id === id);
      return send(res, 200, { ok: true, duplicate: true, id, url: `https://ghamida.my/news/${id}`, ...(live ? {} : { deleted: true }) });
    }
    const chars = (Array.isArray(b.characters) ? b.characters : String(b.characters ?? '').split(/[,،\n]/)).map(x => str(x, 50)).filter(Boolean).slice(0, 15);
    const clip = url(b.clip_url), src = url(b.source_url);
    if (clip === null) return send(res, 400, { error: 'clip_url لازم يكون رابط http أو https' });
    if (src === null) return send(res, 400, { error: 'source_url لازم يكون رابط http أو https' });
    let when = b.event_time ? Date.parse(b.event_time) : NaN;
    if (b.event_time && isNaN(when)) return send(res, 400, { error: 'event_time لازم يكون تاريخ ISO مثل 2026-12-21T18:30:00+04:00' });
    const now = Date.now();
    if (isNaN(when) || when > now + 5 * 60e3) when = now;

    const id = crypto.randomBytes(5).toString('hex');
    const vid = ytId(clip);
    const n = {
      id, title, body, video: vid && db.videos?.[vid] ? vid : '', file: '', pri: '',
      date: new Date(when).toISOString(),
      ing: { at: new Date(now).toISOString(), place: str(b.place, 80), chars, sector: str(b.sector, 60), streamer: str(b.source_streamer, 60), source: src || '', clip: clip || '', yt: vid, ext },
    };
    db.news.unshift(n);
    if (ext) db.ingest.ext[ext] = id;
    // نخلي السجل محدود: آخر ٥٠٠٠ معرّف بس
    const keys = Object.keys(db.ingest.ext); if (keys.length > 5000) for (const k of keys.slice(0, keys.length - 5000)) delete db.ingest.ext[k];
    try { portal.clearCache(); } catch {}
    save();
    log?.(`📰 خبر جديد وصل من النشر الخارجي: ${title}`);
    try { audit?.('ingest', `خبر: ${title}`); } catch {}
    return send(res, 201, { ok: true, id, url: `https://ghamida.my/news/${id}` });
  }

  // صفحة «يحدث الآن»: آخر الأخبار اللي وصلت من النشر الخارجي (الأحدث أول)
  function now(limit = 60) {
    return db.news.filter(n => n.ing).sort((a, b) => (b.ing.at || b.date).localeCompare(a.ing.at || a.date)).slice(0, limit).map(publicItem);
  }
  const publicItem = n => ({ id: n.id, title: n.title, body: n.body, date: n.date, at: n.ing.at, chars: n.ing.chars, sector: n.ing.sector, streamer: n.ing.streamer, source: n.ing.source, clip: n.ing.clip, yt: n.ing.yt });

  // لوحة التحكم (صاحب الموقع بس)
  function admin(route, body) {
    if (route === 'ingest-key') return { key: cur.key, from: cur.from, endpoint: 'https://ghamida.my/api/news/ingest', count: db.news.filter(n => n.ing).length };
    if (route === 'ingest-rotate') {
      if (cur.from === 'env') return { error: 'المفتاح محطوط في متغير البيئة MT_INGEST_KEY، غيّره من هناك' };
      const k = genKey();
      try { fs.writeFileSync(FILE, k + '\n', { mode: 0o600 }); } catch (e) { return { error: 'ما قدرت أحفظ المفتاح: ' + e.message }; }
      cur = { key: k, from: 'file' };
      try { audit?.('ingest-rotate', 'تغيّر مفتاح النشر'); } catch {}
      return { ok: true, key: k, from: 'file' };
    }
    return null;
  }
  return { handle, now, admin, publicItem, check };
};
