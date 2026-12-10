// أرشيف ميستري تاون — خادم بدون أي مكتبات خارجية (Node 22)
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const PORT = +process.env.PORT || 3100;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const API_KEY = process.env.YOUTUBE_API_KEY || '';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const ADMIN_PATH = '/' + (process.env.ADMIN_PATH || 'lawha').replace(/^\/+|\/+$/g, '');
const DAILY_BUDGET = +process.env.DAILY_QUOTA || 9000;       // من أصل 10000 وحدة يومياً
const FETCH_EVERY_MIN = +process.env.FETCH_EVERY_MIN || 360; // كل 6 ساعات
const BACKFILL_FROM = process.env.BACKFILL_FROM || '2019-01-01';
const YT_BASE = process.env.YT_BASE || 'https://www.googleapis.com/youtube/v3';
const DB_FILE = path.join(DATA_DIR, 'db.json');

// ---------- التخزين ----------
fs.mkdirSync(DATA_DIR, { recursive: true });
const DEFAULT_TERMS = ['مستري تاون', 'ميستري تاون', 'Mystery Town', 'MTRP', 'سيرفر مستري تاون'];
const OLD_MATCH = 'مستري|ميستري|مستيري|mystery\\s*town|mtrp|mtrd|#mt\\b';
const DEFAULT_MATCH = 'مستري|ميستري|مستيري|البلدة الغامضة|\\bmtrp\\b|\\bmtrd\\b';
// كلمات عامة ما تكفي لحالها (Mystery Town ممكن تكون قصة روبلوكس أو مقطع أجنبي)
const WEAK_RE = /mystery\s*town|#mt\b|\bmt\b|ام تي/i;
const CONTEXT_RE = /gta|fivem|five\s*m|قراند|جراند|roleplay|\brp\b|سيرفر|بث|ريسبكت|شونق|سويحل/i;
const REJECT_RE = /roblox|rblx|blox|blocky|minecraft|fortnite\s*story|scratch\s*cards?/i;
const FOREIGN_RE = /[\u0980-\u09FF\u0900-\u097F\u0E00-\u0E7F\u0B80-\u0BFF]/; // بنغالي/هندي/تايلندي/تاميل
let db = {
  videos: {},
  settings: { terms: DEFAULT_TERMS, match: DEFAULT_MATCH, channels: [], seedHandles: ['@MT_FiveM', '@1MysteryClips', '@MT_Clips7'], siteName: 'أرشيف ميستري تاون', tagline: 'كل مقاطع وأحداث السيرفر في مكان واحد.' },
  state: { lastFetch: null, lastError: null, backfill: null, backfillDone: false, log: [] },
  quota: { day: '', used: 0 },
};
try { const saved = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); db = { ...db, ...saved, settings: { ...db.settings, ...saved.settings }, state: { ...db.state, ...saved.state } }; } catch {}
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const tmp = DB_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DB_FILE);
  }, 300);
}
function log(msg) {
  db.state.log.unshift({ t: new Date().toISOString(), msg });
  db.state.log = db.state.log.slice(0, 60);
  console.log(new Date().toISOString(), msg);
  save();
}

// ---------- أدوات ----------
const decode = s => String(s || '').replace(/&(#\d+|#x[\da-f]+|quot|amp|lt|gt|apos|#39);/gi, (m, e) => {
  const map = { quot: '"', amp: '&', lt: '<', gt: '>', apos: "'" };
  if (map[e.toLowerCase()]) return map[e.toLowerCase()];
  if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1));
  return m;
});
const isoDur = d => { const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d || ''); return m ? ((+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0)) : 0; };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }); // يوتيوب يصفّر الحصة بتوقيت كاليفورنيا
function quotaLeft() { if (db.quota.day !== today()) db.quota = { day: today(), used: 0 }; return DAILY_BUDGET - db.quota.used; }
function matchRe() { try { return new RegExp(db.settings.match, 'i'); } catch { return new RegExp(DEFAULT_MATCH, 'i'); } }
if (db.settings.match === OLD_MATCH) db.settings.match = DEFAULT_MATCH;
// هل المقطع فعلاً عن سيرفر ميستري تاون؟
function isMT(text) {
  if (REJECT_RE.test(text) || FOREIGN_RE.test(text)) return false;
  if (matchRe().test(text)) return true;
  return WEAK_RE.test(text) && CONTEXT_RE.test(text);
}
// تنظيف العنوان: يشيل الهاشتاقات والحروف المكررة الطويلة
function cleanTitle(t) {
  let x = String(t || '')
    .replace(/(^|\s)#[^\s#]+/g, ' ')
    .replace(/(.)\1{3,}/gu, '$1$1$1')
    .replace(/\s*[|｜]{1,2}\s*$/, '')
    .replace(/\s{2,}/g, ' ').trim();
  return x || String(t || '').replace(/[#_]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
}
function videoIdFrom(input) {
  const s = String(input || '').trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = /(?:youtu\.be\/|v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/.exec(s);
  return m ? m[1] : null;
}

// ---------- يوتيوب ----------
async function yt(endpoint, params, cost) {
  if (!API_KEY) throw new Error('ما في مفتاح يوتيوب (YOUTUBE_API_KEY)');
  if (quotaLeft() < cost) throw new Error('خلصت حصة اليوم من يوتيوب، يكمل بكرة تلقائي');
  const url = new URL(`${YT_BASE}/${endpoint}`);
  for (const [k, v] of Object.entries({ ...params, key: API_KEY })) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
  db.quota.used += cost; save();
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const reason = body?.error?.errors?.[0]?.reason || res.status;
    if (reason === 'quotaExceeded' || reason === 'dailyLimitExceeded') db.quota.used = DAILY_BUDGET;
    throw new Error(`يوتيوب رفض الطلب: ${reason}`);
  }
  return body;
}

// يجيب التفاصيل (المدة والمشاهدات) ويخزن المقاطع
async function storeIds(ids, source, { force = false } = {}) {
  const fresh = [...new Set(ids)].filter(id => force || !db.videos[id]);
  let added = 0;
  for (let i = 0; i < fresh.length; i += 50) {
    const chunk = fresh.slice(i, i + 50);
    const r = await yt('videos', { part: 'snippet,contentDetails,statistics,status', id: chunk.join(','), maxResults: 50 }, 1);
    for (const v of r.items || []) {
      if (v.status && v.status.embeddable === false) continue; // ما يشتغل داخل المواقع
      const sn = v.snippet || {};
      const title = decode(sn.title), desc = decode(sn.description || '');
      if (!force && !isMT(title + ' ' + desc + ' ' + (sn.tags || []).join(' ') + ' ' + (sn.channelTitle || ''))) continue; // مو له علاقة بـ MT
      const old = db.videos[v.id] || {};
      const th = sn.thumbnails || {};
      db.videos[v.id] = {
        id: v.id, title, desc: desc.slice(0, 500),
        channelId: sn.channelId, channelTitle: decode(sn.channelTitle),
        publishedAt: sn.publishedAt,
        thumb: (th.maxres || th.standard || th.high || th.medium || th.default || {}).url || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
        duration: isoDur(v.contentDetails?.duration),
        views: +(v.statistics?.viewCount || 0),
        likes: +(v.statistics?.likeCount || 0),
        live: sn.liveBroadcastContent === 'live',
        hidden: old.hidden || false, pinned: old.pinned || false,
        source: old.source || source, addedAt: old.addedAt || Date.now(),
      };
      if (!old.id) added++;
    }
  }
  if (added) save();
  return added;
}

async function searchIds(q, extra = {}) {
  const r = await yt('search', { part: 'id', type: 'video', q, maxResults: 50, order: 'date', relevanceLanguage: 'ar', ...extra }, 100);
  return { ids: (r.items || []).map(i => i.id?.videoId).filter(Boolean), next: r.nextPageToken };
}

// ١) الجديد: كل كلمة بحث، أول صفحة
async function fetchNew() {
  let added = 0;
  for (const q of db.settings.terms) {
    if (quotaLeft() < 200) break;
    const { ids } = await searchIds(q);
    added += await storeIds(ids, 'search');
  }
  return added;
}

// قنوات مقترحة تنضاف تلقائياً أول مرة (القناة الرسمية وقنوات الكليبات)
async function resolveSeeds() {
  const list = db.settings.seedHandles || [];
  while (list.length && quotaLeft() > 10) {
    const h = list.shift();
    try {
      const r = await yt('channels', { part: 'snippet,contentDetails', forHandle: h }, 1);
      const c = r.items?.[0];
      if (c && !db.settings.channels.some(x => x.id === c.id)) db.settings.channels.push({ id: c.id, title: decode(c.snippet.title), uploads: c.contentDetails.relatedPlaylists.uploads, done: false });
    } catch (e) { log('ما قدرنا نضيف القناة ' + h + ': ' + e.message); }
    save();
  }
}

// ٢) قنوات الستريمرز: كل مقاطعهم (رخيص جداً) ونأخذ اللي له علاقة بـ MT
async function fetchChannels() {
  let added = 0;
  for (const ch of db.settings.channels) {
    if (!ch.uploads) continue;
    let token = '', pages = 0;
    const maxPages = ch.done ? 1 : 20; // أول مرة نسحب كل القديم
    do {
      if (quotaLeft() < 50) return added;
      const r = await yt('playlistItems', { part: 'contentDetails', playlistId: ch.uploads, maxResults: 50, pageToken: token }, 1);
      added += await storeIds((r.items || []).map(i => i.contentDetails?.videoId).filter(Boolean), 'channel');
      token = r.nextPageToken; pages++;
    } while (token && pages < maxPages);
    if (!token) ch.done = true;
    save();
  }
  return added;
}

// ٣) القديم: نمشي شهر شهر للورا لين ٢٠١٩
async function backfill() {
  if (db.state.backfillDone) return 0;
  const terms = db.settings.terms.slice(0, 3);
  let bf = db.state.backfill || { end: new Date().toISOString(), term: 0, token: '' };
  let added = 0;
  while (quotaLeft() > 2500) { // نخلي حصة لجمع الجديد باقي اليوم
    const end = new Date(bf.end);
    if (end <= new Date(BACKFILL_FROM)) { db.state.backfillDone = true; log('خلص جمع المقاطع القديمة كلها'); break; }
    const start = new Date(end); start.setMonth(start.getMonth() - 1);
    const { ids, next } = await searchIds(terms[bf.term], { publishedBefore: end.toISOString(), publishedAfter: start.toISOString(), pageToken: bf.token });
    added += await storeIds(ids, 'archive');
    if (next && ids.length === 50) bf.token = next;
    else if (bf.term + 1 < terms.length) { bf.term++; bf.token = ''; }
    else bf = { end: start.toISOString(), term: 0, token: '' };
    db.state.backfill = bf; save();
  }
  return added;
}

// صور قنوات الستريمرز (رخيصة: وحدة لكل 50 قناة)
async function fetchAvatars() {
  db.avatars ??= {};
  const counts = {};
  for (const v of Object.values(db.videos)) if (!v.hidden) counts[v.channelId] = (counts[v.channelId] || 0) + 1;
  const need = Object.keys(counts).filter(id => counts[id] >= 3 && !db.avatars[id]);
  for (let i = 0; i < need.length && quotaLeft() > 10; i += 50) {
    const r = await yt('channels', { part: 'snippet', id: need.slice(i, i + 50).join(','), maxResults: 50 }, 1);
    for (const c of r.items || []) {
      const t = c.snippet?.thumbnails || {};
      const url = (t.medium || t.high || t.default || {}).url || '';
      db.avatars[c.id] = /^https:\/\/yt3\.(ggpht|googleusercontent)\.com\//.test(url) ? url : '-';
    }
    for (const id of need.slice(i, i + 50)) db.avatars[id] ??= '-';
  }
  save();
}

// تنظيف الأرشيف من المقاطع اللي ما لها علاقة (ما يلمس اللي أضافها صاحب الموقع بيده)
function purge() {
  let n = 0;
  for (const [id, v] of Object.entries(db.videos)) {
    if (v.source === 'manual' || v.pinned) continue;
    if (!isMT(v.title + ' ' + v.desc + ' ' + v.channelTitle)) { delete db.videos[id]; n++; }
  }
  if (n) { log(`تنظيف: انشال ${n} مقطع ما له علاقة بميستري تاون`); save(); }
}
purge();

let running = false;
async function runFetch(reason) {
  if (running) return { ok: false, msg: 'الجمع شغّال الحين' };
  if (!API_KEY) { db.state.lastError = 'ما في مفتاح يوتيوب'; save(); return { ok: false, msg: db.state.lastError }; }
  running = true;
  let added = 0;
  try {
    await resolveSeeds();
    added += await fetchNew();
    added += await fetchChannels();
    added += await backfill();
    await fetchAvatars();
    db.state.lastError = null;
  } catch (e) {
    db.state.lastError = e.message;
    log('خطأ: ' + e.message);
  } finally {
    db.state.lastFetch = new Date().toISOString();
    running = false;
    log(`جمع (${reason}): انضاف ${added} مقطع جديد`);
  }
  return { ok: true, added };
}

// ---------- الاستعلام ----------
function publicVideo(v) {
  const { id, desc, channelId, channelTitle, publishedAt, thumb, duration, views, pinned, live } = v;
  const av = db.avatars?.[channelId];
  return { id, title: cleanTitle(v.title), desc, channelId, channelTitle, avatar: av && av !== '-' ? av : '', publishedAt, thumb, duration, views, pinned, live };
}
const CLIP_MAX = 180, STREAM_MIN = 900; // كليب: ٣ دقايق أو أقل — بث: ربع ساعة أو أكثر
function query({ q = '', channel = '', sort = 'new', year = '', type = '', offset = 0, limit = 24, admin = false, show = 'visible' }) {
  let list = Object.values(db.videos);
  if (!admin || show === 'visible') list = list.filter(v => !v.hidden);
  if (admin && show === 'hidden') list = Object.values(db.videos).filter(v => v.hidden);
  if (channel) list = list.filter(v => v.channelId === channel);
  if (year) list = list.filter(v => (v.publishedAt || '').startsWith(year));
  if (type === 'clips') list = list.filter(v => v.duration && v.duration <= CLIP_MAX);
  if (type === 'videos') list = list.filter(v => v.duration > CLIP_MAX && v.duration < STREAM_MIN);
  if (type === 'streams') list = list.filter(v => v.duration >= STREAM_MIN);
  if (q) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    list = list.filter(v => { const t = (v.title + ' ' + v.channelTitle + ' ' + v.desc).toLowerCase(); return words.every(w => t.includes(w)); });
  }
  const by = { new: (a, b) => b.publishedAt.localeCompare(a.publishedAt), old: (a, b) => a.publishedAt.localeCompare(b.publishedAt), views: (a, b) => b.views - a.views };
  list.sort(by[sort] || by.new);
  const total = list.length;
  offset = Math.max(0, +offset || 0); limit = Math.min(60, Math.max(1, +limit || 24));
  return { total, items: list.slice(offset, offset + limit).map(admin ? (v => v) : publicVideo) };
}
function meta() {
  const vis = Object.values(db.videos).filter(v => !v.hidden);
  const chans = {}, years = {};
  for (const v of vis) {
    chans[v.channelId] ??= { id: v.channelId, title: v.channelTitle, count: 0, views: 0 };
    chans[v.channelId].count++; chans[v.channelId].views += v.views;
    const y = (v.publishedAt || '').slice(0, 4); if (y) years[y] = (years[y] || 0) + 1;
  }
  const pinned = vis.filter(v => v.pinned).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).map(publicVideo);
  const byViews = [...vis].sort((a, b) => b.views - a.views);
  const top = byViews.slice(0, 12).map(publicVideo);
  const streams = byViews.filter(v => v.duration >= STREAM_MIN).slice(0, 12).map(publicVideo);
  const latest = [...vis].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 12).map(publicVideo);
  const types = { clips: 0, videos: 0, streams: 0 };
  for (const v of vis) { if (v.duration >= STREAM_MIN) types.streams++; else if (v.duration > CLIP_MAX) types.videos++; else if (v.duration) types.clips++; }
  const allCh = Object.values(chans);
  return {
    siteName: db.settings.siteName, tagline: db.settings.tagline,
    count: vis.length, totalViews: vis.reduce((s, v) => s + v.views, 0), types,
    streamerCount: allCh.length,
    channels: allCh.filter(c => c.count >= 3).sort((a, b) => b.count - a.count).map(c => ({ ...c, avatar: db.avatars?.[c.id] && db.avatars[c.id] !== '-' ? db.avatars[c.id] : '' })),
    years: Object.entries(years).sort((a, b) => b[0].localeCompare(a[0])).map(([y, n]) => ({ y, n })),
    pinned, top, streams, latest, lastFetch: db.state.lastFetch,
  };
}

// ---------- الدخول للوحة ----------
const sessions = new Map(); // token -> expiry
const fails = new Map();    // ip -> {n, until}
function cookies(req) { return Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(p => p[0])); }
function isAdmin(req) { const t = cookies(req).mt_admin; const exp = t && sessions.get(t); return !!exp && exp > Date.now(); }
function safeEq(a, b) { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); }

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };
const SEC = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' https://i.ytimg.com https://yt3.ggpht.com https://yt3.googleusercontent.com data:; frame-src https://www.youtube-nocookie.com https://www.youtube.com; style-src 'self' https://fonts.googleapis.com 'unsafe-inline'; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'",
};
function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  res.writeHead(code, { 'Content-Type': type, 'Content-Length': buf.length, ...SEC, ...extra });
  res.end(buf);
}
function serveFile(res, dir, rel, cache) {
  const file = path.join(dir, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(dir)) return send(res, 404, 'Not found', 'text/plain');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, { error: 'ما لقينا الصفحة' });
    send(res, 200, buf, MIME[path.extname(file)] || 'application/octet-stream', { 'Cache-Control': cache || 'no-cache' });
  });
}
function readBody(req) {
  return new Promise((ok, bad) => {
    let s = ''; req.on('data', c => { s += c; if (s.length > 1e5) { bad(new Error('كبير')); req.destroy(); } });
    req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch { ok({}); } });
  });
}
const PUB = path.join(__dirname, 'public'), ADM = path.join(__dirname, 'admin');

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    const p = u.pathname, Q = Object.fromEntries(u.searchParams);
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

    // ---- عام ----
    if (p === '/api/meta' && req.method === 'GET') return send(res, 200, meta(), undefined, { 'Cache-Control': 'public, max-age=60' });
    if (p === '/api/videos' && req.method === 'GET') return send(res, 200, query(Q), undefined, { 'Cache-Control': 'public, max-age=60' });
    if (p.startsWith('/api/video/') && req.method === 'GET') {
      const v = db.videos[p.split('/')[3]];
      return v && !v.hidden ? send(res, 200, publicVideo(v)) : send(res, 404, { error: 'المقطع مو موجود' });
    }
    if (p === '/healthz') return send(res, 200, { ok: true });

    // ---- اللوحة ----
    if (p === ADMIN_PATH) { res.writeHead(302, { Location: ADMIN_PATH + '/' }); return res.end(); }
    if (p === ADMIN_PATH + '/') return serveFile(res, ADM, 'index.html');
    if (p.startsWith(ADMIN_PATH + '/assets/')) return serveFile(res, ADM, p.slice((ADMIN_PATH + '/assets/').length));
    if (p === '/api/admin/login' && req.method === 'POST') {
      const f = fails.get(ip);
      if (f && f.until > Date.now()) return send(res, 429, { error: 'محاولات كثيرة، جرّب بعد ربع ساعة' });
      const { password } = await readBody(req);
      if (!ADMIN_PASSWORD || !safeEq(password || '', ADMIN_PASSWORD)) {
        const n = (f?.n || 0) + 1; fails.set(ip, { n, until: n >= 5 ? Date.now() + 15 * 60e3 : 0 });
        return send(res, 401, { error: 'كلمة السر غلط' });
      }
      fails.delete(ip);
      const t = crypto.randomBytes(32).toString('hex'); sessions.set(t, Date.now() + 7 * 864e5);
      const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
      return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': `mt_admin=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${secure}` });
    }
    if (p.startsWith('/api/admin/')) {
      if (!isAdmin(req)) return send(res, 401, { error: 'سجّل دخول' });
      if (req.method !== 'GET' && req.headers['x-mt'] !== '1') return send(res, 403, { error: 'طلب مرفوض' });
      const body = req.method === 'GET' ? {} : await readBody(req);
      const route = p.slice('/api/admin/'.length);

      if (route === 'logout') { sessions.delete(cookies(req).mt_admin); return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': 'mt_admin=; Path=/; Max-Age=0' }); }
      if (route === 'status') {
        const all = Object.values(db.videos);
        return send(res, 200, {
          hasKey: !!API_KEY, total: all.length, hidden: all.filter(v => v.hidden).length, pinned: all.filter(v => v.pinned).length,
          quotaUsed: quotaLeft() >= 0 ? db.quota.used : DAILY_BUDGET, quotaBudget: DAILY_BUDGET, running,
          lastFetch: db.state.lastFetch, lastError: db.state.lastError, backfill: db.state.backfill, backfillDone: db.state.backfillDone,
          backfillFrom: BACKFILL_FROM, settings: db.settings, log: db.state.log.slice(0, 25), everyMin: FETCH_EVERY_MIN,
        });
      }
      if (route === 'videos') return send(res, 200, query({ ...Q, admin: true }));
      if (route.startsWith('video/') && req.method === 'POST') {
        const v = db.videos[route.split('/')[1]]; if (!v) return send(res, 404, { error: 'ما لقيناه' });
        if ('hidden' in body) v.hidden = !!body.hidden;
        if ('pinned' in body) v.pinned = !!body.pinned;
        if (typeof body.title === 'string' && body.title.trim()) v.title = body.title.trim().slice(0, 200);
        save(); return send(res, 200, v);
      }
      if (route === 'add' && req.method === 'POST') {
        const id = videoIdFrom(body.url);
        if (!id) return send(res, 400, { error: 'الرابط مو رابط مقطع يوتيوب' });
        await storeIds([id], 'manual', { force: true });
        const v = db.videos[id];
        if (!v) return send(res, 400, { error: 'المقطع ما ينفع يشتغل داخل المواقع (صاحبه مانع)' });
        v.hidden = false; save(); return send(res, 200, v);
      }
      if (route === 'channel' && req.method === 'POST') {
        const raw = String(body.handle || '').trim();
        const m = /youtube\.com\/(?:channel\/)(UC[\w-]{22})/.exec(raw) || /^(UC[\w-]{22})$/.exec(raw);
        const h = /@([\w.\-؀-ۿ]+)/.exec(raw);
        const params = m ? { id: m[1] } : h ? { forHandle: '@' + h[1] } : { forHandle: '@' + raw.replace(/^@/, '') };
        const r = await yt('channels', { part: 'snippet,contentDetails', ...params }, 1);
        const c = r.items?.[0];
        if (!c) return send(res, 404, { error: 'ما لقينا القناة' });
        if (!db.settings.channels.some(x => x.id === c.id)) db.settings.channels.push({ id: c.id, title: decode(c.snippet.title), uploads: c.contentDetails.relatedPlaylists.uploads, done: false });
        save(); return send(res, 200, { ok: true, channels: db.settings.channels });
      }
      if (route === 'channel-remove' && req.method === 'POST') { db.settings.channels = db.settings.channels.filter(c => c.id !== body.id); save(); return send(res, 200, { ok: true }); }
      if (route === 'settings' && req.method === 'POST') {
        if (Array.isArray(body.terms)) db.settings.terms = body.terms.map(t => String(t).trim()).filter(Boolean).slice(0, 10);
        if (typeof body.match === 'string') { try { new RegExp(body.match, 'i'); db.settings.match = body.match; } catch { return send(res, 400, { error: 'كلمات الفلترة فيها خطأ' }); } }
        if (typeof body.siteName === 'string' && body.siteName.trim()) db.settings.siteName = body.siteName.trim().slice(0, 60);
        if (typeof body.tagline === 'string') db.settings.tagline = body.tagline.trim().slice(0, 140);
        save(); return send(res, 200, { ok: true, settings: db.settings });
      }
      if (route === 'fetch' && req.method === 'POST') { runFetch('يدوي'); return send(res, 200, { ok: true, msg: 'بدأ الجمع' }); }
      if (route === 'backfill-restart' && req.method === 'POST') { db.state.backfill = null; db.state.backfillDone = false; save(); return send(res, 200, { ok: true }); }
      return send(res, 404, { error: 'مو موجود' });
    }

    // ---- ملفات الموقع ----
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'مرفوض' });
    if (p === '/' || /^\/v\/[\w-]{11}$/.test(p)) return serveFile(res, PUB, 'index.html');
    return serveFile(res, PUB, p.slice(1), 'public, max-age=3600');
  } catch (e) {
    console.error(e);
    send(res, 500, { error: e.message || 'صار خطأ' });
  }
});

server.listen(PORT, () => {
  console.log(`أرشيف ميستري تاون شغّال على المنفذ ${PORT} — اللوحة على ${ADMIN_PATH}`);
  if (!ADMIN_PASSWORD) console.log('تنبيه: ما في ADMIN_PASSWORD، اللوحة مقفلة');
  setTimeout(() => runFetch('تشغيل'), 5000);
  setInterval(() => runFetch('تلقائي'), FETCH_EVERY_MIN * 60e3);
});
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { try { fs.writeFileSync(DB_FILE, JSON.stringify(db)); } catch {} process.exit(0); });
