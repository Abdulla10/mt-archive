// إحصائيات الزوار (لصاحب الموقع بس، تطلع في لوحة التحكم)
// ما نحفظ رقم أي جهاز (IP): نحسب الزائر بكود مشفّر يتغيّر كل يوم
'use strict';
const crypto = require('node:crypto');

module.exports = function stats({ db, save }) {
  db.stats ??= { days: {}, today: null };
  const BOT = /bot|crawl|spider|preview|facebookexternalhit|whatsapp|telegram|slack|discord|curl|wget|python|headless|lighthouse/i;
  const DAY = () => new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10); // توقيت الإمارات
  const online = new Map();
  let seen = new Set();

  function today() {
    const d = DAY();
    let t = db.stats.today;
    if (!t || t.date !== d) {
      t = db.stats.today = { date: d, salt: crypto.randomBytes(16).toString('hex'), seen: [] };
      seen = new Set();
      // نخلي آخر ٤٠٠ يوم بس
      const keys = Object.keys(db.stats.days).sort();
      while (keys.length > 400) delete db.stats.days[keys.shift()];
    } else if (!seen.size && t.seen.length) seen = new Set(t.seen);
    return db.stats.days[d] ??= { views: 0, uniq: 0, pages: {}, refs: {}, dev: {}, hours: {} };
  }
  const SECTIONS = new Set(['wiki', 'quiz', 'reels', 'live', 'news', 'kick', 'multi', 'clips', 'c', 'r', 'k', 'v', 'versus', 'timeline', 'streamers', 'streamer']);
  function section(p) {
    const s = String(p || '/').split('/')[1] || '';
    return s === '' ? 'home' : SECTIONS.has(s) ? s : 'other';
  }
  function source(ref, own) {
    let h = '';
    try { h = new URL(ref).hostname.replace(/^www\.|^m\.|^mobile\./, ''); } catch { return 'direct'; }
    if (!h || h === own) return null;
    if (/(^|\.)x\.com$|t\.co$|twitter\.com$/.test(h)) return 'x';
    if (/google\./.test(h)) return 'google';
    if (/bing\.|duckduckgo|yahoo/.test(h)) return 'search';
    if (/whatsapp/.test(h)) return 'whatsapp';
    if (/snapchat/.test(h)) return 'snapchat';
    if (/tiktok/.test(h)) return 'tiktok';
    if (/instagram/.test(h)) return 'instagram';
    if (/youtube|youtu\.be/.test(h)) return 'youtube';
    if (/kick\.com/.test(h)) return 'kick';
    if (/discord/.test(h)) return 'discord';
    if (/la3bak\.com/.test(h)) return 'old';
    return h.slice(0, 40);
  }
  function hit(req, ip, body) {
    const ua = String(req.headers['user-agent'] || '');
    if (!ua || BOT.test(ua)) return;
    const d = today(), t = db.stats.today;
    const id = crypto.createHash('sha256').update(t.salt + ip + ua).digest('base64url').slice(0, 16);
    online.set(id, Date.now());
    if (body.ping) return;
    if (!seen.has(id)) {
      if (seen.size >= 100000) return;
      seen.add(id); t.seen.push(id); d.uniq++;
      const dev = /iphone|ipad|android|mobile/i.test(ua) ? 'mobile' : 'desktop';
      d.dev[dev] = (d.dev[dev] || 0) + 1;
      const own = String(req.headers.host || '').replace(/^www\./, '').split(':')[0];
      const src = body.ref ? source(String(body.ref).slice(0, 300), own) : 'direct';
      if (src) d.refs[src] = (d.refs[src] || 0) + 1;
    }
    d.views++;
    const s = section(body.p); d.pages[s] = (d.pages[s] || 0) + 1;
    const h = new Date(Date.now() + 4 * 3600e3).getUTCHours(); d.hours[h] = (d.hours[h] || 0) + 1;
    save();
  }
  function nowOnline() {
    const cut = Date.now() - 5 * 60e3; let n = 0;
    for (const [k, v] of online) { if (v < cut) online.delete(k); else n++; }
    return n;
  }
  function report() {
    today();
    const days = db.stats.days, keys = Object.keys(days).sort();
    const last = n => keys.slice(-n).map(k => days[k]);
    const sum = (arr, f) => arr.reduce((a, x) => a + (x[f] || 0), 0);
    const merge = (arr, f) => { const o = {}; for (const x of arr) for (const [k, v] of Object.entries(x[f] || {})) o[k] = (o[k] || 0) + v; return o; };
    const d = days[DAY()] || {};
    const w = last(7), m = last(30);
    // نرسم آخر ٣٠ يوم (حتى الأيام اللي ما فيها زوار)
    const chart = [];
    for (let i = 29; i >= 0; i--) {
      const k = new Date(Date.now() + 4 * 3600e3 - i * 86400e3).toISOString().slice(0, 10);
      chart.push({ date: k, uniq: days[k]?.uniq || 0, views: days[k]?.views || 0 });
    }
    return {
      online: nowOnline(),
      today: { uniq: d.uniq || 0, views: d.views || 0 },
      week: { uniq: sum(w, 'uniq'), views: sum(w, 'views') },
      month: { uniq: sum(m, 'uniq'), views: sum(m, 'views') },
      all: { uniq: sum(Object.values(days), 'uniq'), views: sum(Object.values(days), 'views'), since: keys[0] || DAY() },
      chart,
      pages: merge(w, 'pages'), refs: merge(w, 'refs'), dev: merge(w, 'dev'), hours: merge(w, 'hours'),
    };
  }
  return { hit, report };
};
