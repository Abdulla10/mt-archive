// النشر التلقائي في حساب إكس (بدون روابط عشان التكلفة تكون أقل شي)
'use strict';
const crypto = require('node:crypto');

module.exports = function xPoster({ db, save, log, topClipToday }) {
  db.settings.x ??= { on: false, live: true, daily: true };
  db.xlog ??= { day: '', count: 0, dailyDone: '', last: [] };
  const DAY_CAP = 20; // حد أعلى للتغريدات باليوم (حماية من المصاريف)
  const enc = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  const dubaiDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dubai' });
  const dubaiHour = () => +new Date().toLocaleString('en-GB', { timeZone: 'Asia/Dubai', hour: '2-digit', hour12: false });
  const keys = () => db.settings.x;
  const ready = () => { const k = keys(); return !!(k.apiKey && k.apiSecret && k.token && k.tokenSecret); };

  // نشيل أي شي يشبه رابط من النص، لأن التغريدة اللي فيها رابط تكلف أكثر بوايد
  const noLinks = t => String(t || '').replace(/https?:\/\/\S+/gi, '').replace(/\bwww\.\S+/gi, '')
    .replace(/\b[\w-]+\.(com|net|org|gg|tv|sa|ae|io|me|co|ly|link|app|xyz)\b\S*/gi, '').replace(/@\w+/g, '').replace(/[ \t]{2,}/g, ' ').trim();

  function authHeader(url) {
    const k = keys();
    const p = { oauth_consumer_key: k.apiKey, oauth_nonce: crypto.randomBytes(16).toString('hex'), oauth_signature_method: 'HMAC-SHA1',
      oauth_timestamp: String(Math.floor(Date.now() / 1000)), oauth_token: k.token, oauth_version: '1.0' };
    const params = Object.keys(p).sort().map(n => `${enc(n)}=${enc(p[n])}`).join('&');
    const base = ['POST', enc(url), enc(params)].join('&');
    p.oauth_signature = crypto.createHmac('sha1', `${enc(k.apiSecret)}&${enc(k.tokenSecret)}`).update(base).digest('base64');
    return 'OAuth ' + Object.keys(p).sort().map(n => `${enc(n)}="${enc(p[n])}"`).join(', ');
  }

  async function post(text, { force = false } = {}) {
    if (!ready()) return { ok: false, error: 'مفاتيح إكس مو محطوطة' };
    if (!force && !keys().on) return { ok: false, error: 'النشر التلقائي مقفّل' };
    const day = dubaiDay();
    if (db.xlog.day !== day) { db.xlog.day = day; db.xlog.count = 0; }
    if (db.xlog.count >= DAY_CAP) return { ok: false, error: 'وصلنا حد التغريدات اليوم' };
    const body = noLinks(text).slice(0, 270);
    const url = 'https://api.x.com/2/tweets';
    try {
      const r = await fetch(url, { method: 'POST', headers: { Authorization: authHeader(url), 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: body }), signal: AbortSignal.timeout(20e3) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const msg = j.detail || j.title || (j.errors && j.errors[0] && j.errors[0].message) || ('رد برقم ' + r.status);
        log('إكس: ما انشرت التغريدة: ' + msg);
        return { ok: false, error: msg };
      }
      db.xlog.count++; db.xlog.last.unshift({ at: new Date().toISOString(), text: body }); db.xlog.last = db.xlog.last.slice(0, 15); save();
      log('إكس: انشرت تغريدة');
      return { ok: true, id: j.data && j.data.id };
    } catch (e) { log('إكس: ' + e.message); return { ok: false, error: e.message }; }
  }

  function onLive(k) {
    if (!keys().live) return;
    post(`🔴 ${k.name} بدأ بث ميستري تاون الحين\n«${k.title}»\n\n🔗 الرابط في البايو\n#ميستري_تاون #MT`);
  }

  // أكثر مقطع انشاف اليوم: الساعة ٩ الليل بتوقيت الإمارات، مرة باليوم
  setInterval(() => {
    if (!keys().on || !keys().daily || !ready()) return;
    const day = dubaiDay();
    if (db.xlog.dailyDone === day || dubaiHour() < 21) return;
    const v = topClipToday();
    db.xlog.dailyDone = day; save();
    if (v) post(`🎬 أكثر مقطع انشاف اليوم عن ميستري تاون\n«${v.title}» — ${v.channelTitle}\n\n🔗 الرابط في البايو\n#ميستري_تاون #MT`);
  }, 10 * 60e3).unref();

  function setKeys(b) {
    const k = keys();
    for (const f of ['apiKey', 'apiSecret', 'token', 'tokenSecret']) {
      const v = String(b[f] || '').trim();
      if (v) { if (!/^[\w\-]{10,120}$/.test(v)) return 'مفتاح غلط: تأكد إنك نسخته كامل'; k[f] = v; }
    }
    for (const f of ['on', 'live', 'daily']) if (f in b) k[f] = !!b[f];
    save(); return null;
  }
  function status() { const k = keys(); return { ready: ready(), on: k.on, live: k.live, daily: k.daily, today: db.xlog.day === dubaiDay() ? db.xlog.count : 0, cap: DAY_CAP, last: db.xlog.last.slice(0, 5) }; }

  return { onLive, post, setKeys, status };
};
