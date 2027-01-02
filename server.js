// أرشيف مستري تاون — خادم بدون أي مكتبات خارجية (Node 22)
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
const CONTEXT_RE = /gta|fivem|five\s*m|قراند|جراند|roleplay|\brp\b|سيرفر|بث|شونق|سويحل/i;
const RESPECT_RE = /ريسبكت|ريسبيكت|رسبكت|respect|\brsp\b|جناز[ةه]/i; // سيرفر ريسبكت: ما نبيه أبد
const REJECT_RE = /roblox|rblx|blox|blocky|minecraft|fortnite\s*story|scratch\s*cards?/i;
const FOREIGN_RE = /[\u0980-\u09FF\u0900-\u097F\u0E00-\u0E7F\u0B80-\u0BFF]/; // بنغالي/هندي/تايلندي/تاميل
let db = {
  videos: {},
  settings: { terms: DEFAULT_TERMS, match: DEFAULT_MATCH, channels: [], seedHandles: ['@MT_FiveM', '@1MysteryClips', '@MT_Clips7'], siteName: 'أرشيف مستري تاون', tagline: 'كل مقاطع وأحداث السيرفر في مكان واحد.' },
  state: { lastFetch: null, lastError: null, backfill: null, backfillDone: false, log: [] },
  quota: { day: '', used: 0 },
};
try { const saved = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); db = { ...db, ...saved, settings: { ...db.settings, ...saved.settings }, state: { ...db.state, ...saved.state } }; } catch {}
// بيانات المميزات الجديدة
// أسماء من عناوين مقاطع مستري الحقيقية. الموقع ما يعرض أي اسم إلا إذا عنده ٣ مقاطع أو أكثر عنوانها يذكر مستري والاسم
const DEFAULT_CHARS = [
  ['عبدالصمد القرشي', 'عبدالصمد,عبد الصمد,القرشي'], ['كيلر تشاندلر', 'كيلر,تشاندلر,chandler'],
  ['فلاديمير انتونيوس', 'فلاديمير,فلادمير,انتونيوس,انتنيوس'], ['ألفا', 'الفا,ألفا,الكساندر ماهون'],
  ['فراس أبو فهدة', 'ابو فهدة,ابو فهده,أبو فهدة,ابوفهده,ابوفهدة'], ['أنتوني ديلاني', 'ديلاني,ديلايني'],
  ['جهاد الأطرش', 'الاطرش,الأطرش'], ['علي الهاشمي', 'الهاشمي'], ['مجه أبو عكفة', 'مجه,ابو عكفة,ابو عكفه'],
  ['عبدالرحمن القحطاني', 'عبدالرحمن القحطاني'], ['ليل ويزي', 'ليل ويزي,ليلوزي'], ['لطام الدوسري', 'لطام'],
  ['أبو هزاع', 'ابو هزاع,أبو هزاع'], ['أسامة فايز', 'اسامة فايز,اسامه فايز'], ['المحصن', 'المحصن'],
  ['بكر باكور', 'بكر باكور,بكر_باكور,بكر بكور'], ['سعدون سعد', 'سعدون'], ['عيدروس', 'عيدروس'], ['حوما', 'حوما'],
].map(([name, a], i) => ({ id: 'c' + (i + 1), name, aliases: a.split(',') }));
const DEFAULT_FACTIONS = [
  ['CIA', 'cia,سي اي ايه'], ['IAA', 'iaa'], ['السكراب جانق', 'سكراب,scrab,scrap'], ['السوات', 'سوات,swat'],
  ['الشرطة LSPD', 'lspd,الشرطه,الشرطة'], ['السيكرت سيرفس', 'سيكرت سيرفس,secret service'], ['النوماد', 'النوماد,nomad'],
].map(([name, a], i) => ({ id: 'f' + (i + 1), name, aliases: a.split(',') }));
if ((db.state.entVer || 0) < 2) { db.characters = DEFAULT_CHARS; db.factions = DEFAULT_FACTIONS; db.state.entVer = 2; }
db.factions ??= DEFAULT_FACTIONS;
db.weekly ??= {};
db.hall ??= [];
db.live ??= { at: null, items: [] };
db.events ??= [];
db.characters ??= DEFAULT_CHARS;
db.characters = db.characters.filter(c => !/فواز|جناز|ماثيو|كافح|سايكو|ليون/.test(c.name)); // فواز جنازة (طلب صاحب الموقع) + شخصيات سيرفر ريسبكت مو مستري
// ستريمرز مستري الكبار: قنواتهم فيها محتوى ثاني، فناخذ منها بس مقاطع القراند (حتى لو العنوان ما يذكر مستري)
db.settings.gtaHandles ??= [];
db.settings.gtaSeeded ??= [];
// ما نعتمد على قنوات الستريمرز بدون اسم مستري في العنوان (طلب صاحب الموقع: حقيقي ١٠٠٪ بس)
db.settings.gtaHandles = []; db.settings.gtaChannels = [];
if (db.settings.kick) db.settings.kick = db.settings.kick.filter(n => n.toLowerCase() !== 'iabdullahh');
// طلب صاحب الموقع (٢٠ ديسمبر): إضافة Fatima لقائمة ستريمرز كيك، مرة وحدة
if (db.settings.kick && !db.state.kickAddFatima) { if (!db.settings.kick.some(n => n.toLowerCase() === 'fatima')) db.settings.kick.push('Fatima'); db.state.kickAddFatima = 1; }
db.settings.channels = (db.settings.channels || []).filter(c => !c.gta);
if (!db.state.forefill) db.state.backfillDone = false; // نبدأ نجمع من ٢٠١٩ للأمام
db.likes ??= {};
db.likeKeys ??= {};
db.avatars ??= {};
// رابط الدعم (Ko-fi) — ينحط مرة وحدة، وبعدها يتغيّر من اللوحة
if (!db.state.supVer) { db.settings.supportUrl ||= 'https://ko-fi.com/mtapex_'; db.state.supVer = 1; }
const SALT = (() => { db.state.salt ??= crypto.randomBytes(16).toString('hex'); return db.state.salt; })();

let saveTimer = null;
// الحفظ مرة كل ٥ ثواني بالكثير، عشان السيرفر ما يثقل لما يكثر الزوار
let RESTORING = false;   // وقت استرجاع نسخة احتياطية ما نحفظ شي فوقها
function save() {
  if (saveTimer || RESTORING) return;
  saveTimer = setTimeout(() => {
    saveTimer = null; if (RESTORING) return;
    try {
      const tmp = DB_FILE + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(db));
      fs.renameSync(tmp, DB_FILE);
    } catch (e) { console.error('فشل الحفظ', e.message); }
  }, 5000);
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
// هل المقطع فعلاً عن سيرفر مستري تاون؟ (فلتر صارم)
// الدليل لازم يكون في العنوان أو الوصف — الهاشتاقات المخفية واسم القناة وحدهم ما يكفون
const AR_RE = /[\u0600-\u06FF]{2,}/;
const MT_TITLE_RE = /mystery\s*town|mysterytown/i;
const GTA_RE = /gta|fivem|five\s*m|قراند|جراند|roleplay|\brp\b/i;
const MT_CHANNEL_RE = /(^|[^a-z])mt([^a-z]|$)|ميستري|مستري|mystery\s*(town|clips)/i;
function strongIn(t) { return matchRe().test(t); }
let trustCache = null, trustAt = 0;
function trustedChannels() {
  if (trustCache && Date.now() - trustAt < 60000) return trustCache;
  const n = {};
  for (const v of Object.values(db.videos)) if (!v.dup && strongIn(v.title || '')) n[v.channelId] = (n[v.channelId] || 0) + 1;
  const set = new Set(Object.keys(n).filter(k => n[k] >= 3));
  for (const c of db.settings.channels || []) set.add(c.id);
  for (const id of db.settings.gtaChannels || []) set.delete(id);
  trustCache = set; trustAt = Date.now();
  return set;
}
const GTA_WORDS = /قراند|جراند|\bgta\b|gta\s*5|الحيا[ةه] الواقعي[ةه]|رول ?بلاي|roleplay|fivem|سيرفر|السوات|عصاب[ةه]|مداهم[ةه]|الشرط[ةه]|مستري|ميستري|\bmt\b|كيلر|تشاندلر|فلاديمير|ليل ويزي|عبد ?الصمد|القرشي|ماثيو ستانلي|لطام/i;
const isGtaChannel = id => (db.settings.gtaChannels || []).includes(id);
function isMT({ title = '', desc = '', tags = '', channelId = '', channelTitle = '' }) {
  if (RESPECT_RE.test(title)) return false;
  if ((db.settings.banned || []).includes(channelId)) return false;
  const all = `${title} ${desc} ${tags} ${channelTitle}`;
  if (REJECT_RE.test(all) || FOREIGN_RE.test(all)) return false;
  const arTitle = AR_RE.test(title);
  // 1) العنوان نفسه فيه مستري/مستري/MTRP
  if (strongIn(title)) return true;
  // 2) العنوان فيه Mystery Town ومعه سياق قراند أو كلام عربي
  if (MT_TITLE_RE.test(title) && (GTA_RE.test(title + ' ' + desc) || AR_RE.test(title + ' ' + desc))) return true;
  // من هني وطالع: لازم العنوان يكون عربي (الإنجليزي والإيموجي بس يترفض)
  if (!arTitle) return false;
  // 3) عنوان عربي والوصف يذكر مستري تاون
  if (strongIn(desc)) return true;
  // 4) عنوان عربي فيه MT/ام تي ومعه سياق قراند/سيرفر
  if (WEAK_RE.test(title) && CONTEXT_RE.test(title + ' ' + desc)) return true;
  // 5) قناة معروفة إنها لمستري (متابَعة، أو اسمها فيه MT، أو عندها 3 مقاطع مؤكدة)
  if (trustedChannels().has(channelId) || MT_CHANNEL_RE.test(channelTitle)) return true;
  return false;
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
      if (!force && !isMT({ title, desc, tags: (sn.tags || []).join(' '), channelId: sn.channelId, channelTitle: decode(sn.channelTitle || '') })) continue; // مو له علاقة بـ MT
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

// قنوات الستريمرز الكبار (مثل شونق): نجيب رقم القناة ونسحب كل مقاطعها، والفلتر ياخذ القراند بس
async function resolveGta() {
  const hs = db.settings.gtaHandles || [];
  while (hs.length && quotaLeft() > 10) {
    const h = hs.shift();
    try {
      const r = await yt('channels', { part: 'snippet', forHandle: h }, 1);
      const c = r.items?.[0];
      if (c && !db.settings.gtaChannels.includes(c.id)) db.settings.gtaChannels.push(c.id);
    } catch (e) { log('ما قدرنا نضيف ' + h + ': ' + e.message); }
  }
  for (const id of db.settings.gtaChannels) {
    if (db.settings.channels.some(c => c.id === id)) continue;
    const v = Object.values(db.videos).find(x => x.channelId === id);
    db.settings.channels.push({ id, title: v ? v.channelTitle : id, uploads: 'UU' + id.slice(2), done: false, gta: true });
  }
  save();
}

// القنوات اللي الموقع اعتمدها تلقائي لمستري: نسحب كل مقاطعها القديمة والجديدة
function addTrustedChannels() {
  let n = 0;
  for (const id of portal.approvedIds()) {
    if (!/^UC[\w-]{22}$/.test(id) || db.settings.channels.some(c => c.id === id)) continue;
    if ((db.settings.banned || []).includes(id) || (db.settings.unapproved || []).includes(id)) continue;
    const v = Object.values(db.videos).find(x => x.channelId === id);
    db.settings.channels.push({ id, title: v ? v.channelTitle : id, uploads: 'UU' + id.slice(2), done: false, auto: true });
    n++;
  }
  if (n) { log(`انضافت ${n} قناة مستري تلقائي، وبينسحب كل أرشيفها`); save(); }
}

// ٢) قنوات الستريمرز: كل مقاطعهم (رخيص جداً) ونأخذ اللي له علاقة بـ MT
async function fetchChannels() {
  let added = 0;
  for (const ch of db.settings.channels) {
    if (!ch.uploads) continue;
    // القناة الجديدة: نسحب كل مقاطعها من أول مقطع، ونكمل من وين وقفنا لو خلصت الحصة
    let token = ch.done ? '' : (ch.token || ''), pages = 0;
    const maxPages = ch.done ? 1 : 40;
    do {
      if (quotaLeft() < 50) { if (!ch.done) ch.token = token; save(); return added; }
      let r;
      try { r = await yt('playlistItems', { part: 'contentDetails', playlistId: ch.uploads, maxResults: 50, pageToken: token }, 1); }
      catch (e) { log('قناة ' + (ch.title || ch.id) + ': ' + e.message); ch.done = true; break; }
      added += await storeIds((r.items || []).map(i => i.contentDetails?.videoId).filter(Boolean), 'channel');
      token = r.nextPageToken; pages++;
    } while (token && pages < maxPages);
    if (!ch.done) { if (token) ch.token = token; else { ch.done = true; delete ch.token; } }
    save();
  }
  return added;
}

// ٣) القديم: نمشي شهر شهر للورا لين ٢٠١٩
async function backfill() {
  if (db.state.backfillDone) return 0;
  const terms = db.settings.terms.slice(0, 3);
  let bf = db.state.backfill || { end: new Date().toISOString(), term: 0, token: '' };
  // مؤشر ثاني يبدأ من أول السيرفر (يوليو ٢٠١٩) ويمشي للأمام، عشان السنين القديمة تتعبى بسرعة
  let ff = db.state.forefill || { start: '2024-01-01T00:00:00Z', term: 0, token: '' };
  if (ff.start < '2024-01-01') ff = { start: '2024-01-01T00:00:00Z', term: 0, token: '' }; // السنين قبل ٢٠٢٤ ما نبيها
  let added = 0, turn = 0;
  while (quotaLeft() > 2500) { // نخلي حصة لجمع الجديد والبث المباشر
    if (new Date(ff.start) >= new Date(bf.end)) { db.state.backfillDone = true; log('خلص جمع المقاطع القديمة كلها من ٢٠١٩ لين اليوم'); break; }
    const old = turn++ % 3 !== 2; // مرتين للقديم ومرة للأحدث
    const cur = old ? ff : bf;
    let a, b;
    if (old) { a = new Date(cur.start); b = new Date(a); b.setMonth(b.getMonth() + 1); }
    else { b = new Date(cur.end); a = new Date(b); a.setMonth(a.getMonth() - 1); }
    const { ids, next } = await searchIds(terms[cur.term], { publishedBefore: b.toISOString(), publishedAfter: a.toISOString(), pageToken: cur.token });
    added += await storeIds(ids, 'archive');
    if (next && ids.length >= 45) cur.token = next;
    else if (cur.term + 1 < terms.length) { cur.term++; cur.token = ''; }
    else if (old) ff = { start: b.toISOString(), term: 0, token: '' };
    else bf = { end: a.toISOString(), term: 0, token: '' };
    db.state.backfill = bf; db.state.forefill = ff; save();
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
    if (v.source === 'manual' || v.pinned || (v.hidden && !v.dup)) continue; // اللي خفيته بيدك يظل مخفي وما يرجع
    if (!isMT(v)) { delete db.videos[id]; n++; }
  }
  if (n) { log(`تنظيف: انشال ${n} مقطع ما له علاقة بمستري تاون`); save(); }
}
purge();

// ---------- منع تكرار نفس المقطع من قنوات مختلفة ----------
// نفس المقطع لو انرفع من أكثر من قناة (الستريمر وصفحات الكليبات): نخلي الأقدم (الأصلي) ونخفي الباقي
const normT = t => cleanTitle(t).toLowerCase()
  .replace(/[\u064B-\u065F\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
function sameClip(a, b) {
  if (!a.duration || !b.duration || Math.abs(a.duration - b.duration) > 2) return false;
  const x = normT(a.title), y = normT(b.title);
  if (x.length < 6 || y.length < 6) return false;
  const nx = (x.match(/\d+/g) || []).join(','), ny = (y.match(/\d+/g) || []).join(',');
  if (nx !== ny) return false; // جزء 2 غير جزء 3، والمقطع غير الجزء الثاني
  if (x === y || (x.length >= 12 && (x.includes(y) || y.includes(x)))) return true;
  const A = new Set(x.split(' ')), B = new Set(y.split(' '));
  const inter = [...A].filter(w => B.has(w)).length;
  return inter / Math.max(A.size, B.size) >= 0.8;
}
function dedupe() {
  const list = Object.values(db.videos).filter(v => !v.dup && v.duration).sort((a, b) => (a.publishedAt || '').localeCompare(b.publishedAt || ''));
  const byDur = new Map();
  let n = 0;
  for (const v of list) {
    let orig = null;
    for (let d = v.duration - 2; d <= v.duration + 2 && !orig; d++) for (const o of byDur.get(d) || []) if (o.channelId !== v.channelId && sameClip(o, v)) { orig = o; break; }
    if (orig && v.source !== 'manual' && !v.pinned) {
      v.dup = orig.id; v.hidden = true; n++;
      orig.views = Math.max(orig.views, v.views); // نخلي أعلى رقم مشاهدات
      continue;
    }
    if (!byDur.has(v.duration)) byDur.set(v.duration, []);
    byDur.get(v.duration).push(v);
  }
  if (n) { log(`منع التكرار: انخفى ${n} مقطع مكرر من قنوات ثانية`); save(); }
  return n;
}
dedupe();

let running = false;
async function runFetch(reason) {
  if (running) return { ok: false, msg: 'الجمع شغّال الحين' };
  if (!API_KEY) { db.state.lastError = 'ما في مفتاح يوتيوب'; save(); return { ok: false, msg: db.state.lastError }; }
  running = true;
  let added = 0;
  try {
    await resolveSeeds();
    await resolveGta();
    addTrustedChannels();
    added += await fetchNew();
    added += await fetchChannels();
    added += await backfill();
    dedupe();
    await fetchAvatars();
    await refreshStats();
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

// ---------- التصنيفات والشخصيات والترند ----------
const CATS = [
  { id: 'chase', name: 'مطاردات', re: /مطارد|هروب|هرب|تهريب|chase/i },
  { id: 'raid', name: 'مداهمات وحروب', re: /مداهم|اقتحام|هجوم|غزو|raid|حرب|معرك/i },
  { id: 'gang', name: 'عصابات', re: /عصاب|قانق|جانق|gang|كارتيل|مافيا|كتيب/i },
  { id: 'police', name: 'الشرطة', re: /شرط|بوليس|lspd|police|سوات|swat|عسكر|ضابط|المحقق|قسم ال/i },
  { id: 'kill', name: 'اغتيالات وإعدامات', re: /اغتي|اعدام|إعدام|قتل|تصفي|اختطاف|خطف/i },
  { id: 'heist', name: 'سرقات', re: /سرق|سطو|بنك|heist|مجوهرات/i },
  { id: 'funny', name: 'مواقف مضحكة', re: /هه|😂|🤣|ضحك|مضحك|funny|طيح/i },
];
const PLACES = [
  { id: 'bank', name: 'البنك المركزي', x: 47, y: 46, re: /بنك|فليكا|fleeca|باسيفيك|pacific/i },
  { id: 'pd', name: 'قسم الشرطة', x: 58, y: 54, re: /قسم الشرط|مركز الشرط|mrpd/i },
  { id: 'hospital', name: 'المستشفى', x: 40, y: 58, re: /مستشفى|المستشفى|pillbox/i },
  { id: 'court', name: 'المحكمة', x: 52, y: 38, re: /محكم|القاضي|محاكم|بلدي/i },
  { id: 'jewel', name: 'محل المجوهرات', x: 34, y: 42, re: /مجوهرات|jewel/i },
  { id: 'airport', name: 'المطار', x: 30, y: 82, re: /(^|\s)(ال)?مطار($|[\s.,!؟?])|airport/i },
  { id: 'port', name: 'الميناء', x: 64, y: 84, re: /ميناء|دوكس|سفين|\bport\b/i },
  { id: 'prison', name: 'السجن', x: 74, y: 30, re: /سجن|السجن|مسجون|بولينبروك|bolingbroke/i },
  { id: 'desert', name: 'الصحراء وساندي', x: 62, y: 16, re: /صحرا|ساندي|sandy|باليتو|paleto/i },
  { id: 'mountain', name: 'الجبل', x: 24, y: 18, re: /جبل|تشيلياد|chiliad/i },
];
const catOf = v => { const t = cleanTitle(v.title); return CATS.filter(c => c.re.test(t)).map(c => c.id); };
const charHit = (v, ch) => { const t = cleanTitle(v.title).toLowerCase(); return ch.aliases.some(a => a && t.includes(a.toLowerCase())); };
const dayKey = () => new Date().toISOString().slice(0, 10);
const dubaiMD = d => new Date(new Date(d).getTime() + 4 * 3600e3).toISOString().slice(5, 10);

// تحديث المشاهدات للمقاطع الجديدة عشان نعرف الترند (رخيص: وحدة لكل 50 مقطع)
async function refreshStats() {
  const now = Date.now();
  const list = Object.values(db.videos)
    .filter(v => !v.hidden && now - new Date(v.publishedAt).getTime() < 45 * 864e5)
    .filter(v => !(v.vh || []).some(([d]) => d === dayKey()))
    .slice(0, 600);
  for (let i = 0; i < list.length && quotaLeft() > 100; i += 50) {
    const chunk = list.slice(i, i + 50);
    const r = await yt('videos', { part: 'statistics', id: chunk.map(v => v.id).join(','), maxResults: 50 }, 1);
    for (const it of r.items || []) {
      const v = db.videos[it.id]; if (!v) continue;
      v.views = +(it.statistics?.viewCount || v.views);
      v.vh = [...(v.vh || []).filter(([d]) => d !== dayKey()), [dayKey(), v.views]].slice(-10);
    }
  }
  save();
}
function trendScore(v) {
  const age = (Date.now() - new Date(v.publishedAt).getTime()) / 864e5;
  if (age > 30) return 0;
  const old = (v.vh || []).find(([d]) => (Date.now() - new Date(d).getTime()) / 864e5 >= 5);
  if (old) return v.views - old[1];
  return age <= 14 ? v.views / Math.max(1, age) : 0;
}

// ---------- مقطع الأسبوع ----------
function weekKey(t = Date.now()) {
  const d = new Date(t + 4 * 3600e3); // توقيت الإمارات
  const day = (d.getUTCDay() + 1) % 7; // الأسبوع يبدأ السبت
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}
function finalizeWeeks() {
  const cur = weekKey();
  for (const [k, w] of Object.entries(db.weekly)) {
    if (k === cur || w.done) continue;
    const ranked = w.candidates.filter(id => db.videos[id]).map(id => [id, w.votes[id] || 0]).sort((a, b) => b[1] - a[1] || (db.videos[b[0]].views - db.videos[a[0]].views));
    if (ranked.length) db.hall.unshift({ week: k, id: ranked[0][0], votes: ranked[0][1], total: Object.values(w.votes).reduce((s, n) => s + n, 0) });
    w.done = true; w.voters = {};
  }
  for (const k of Object.keys(db.weekly)) if (db.weekly[k].done && k < weekKey(Date.now() - 60 * 864e5)) delete db.weekly[k];
}
function currentWeek() {
  finalizeWeeks();
  const k = weekKey();
  if (!db.weekly[k]) {
    const vis = Object.values(db.videos).filter(v => !v.hidden);
    let pool = vis.map(v => [v, trendScore(v)]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).map(([v]) => v);
    if (pool.length < 5) pool = [...pool, ...vis.filter(v => Date.now() - new Date(v.publishedAt).getTime() < 30 * 864e5).sort((a, b) => b.views - a.views)];
    if (pool.length < 5) pool = [...pool, ...[...vis].sort((a, b) => b.views - a.views)];
    const ids = [...new Set(pool.map(v => v.id))].slice(0, 5);
    if (ids.length < 2) return null;
    db.weekly[k] = { candidates: ids, votes: {}, voters: {} };
    save();
  }
  return { key: k, ...db.weekly[k] };
}

// ---------- مباشر الحين (كل ساعة، 100 وحدة) ----------
async function checkLive() {
  if (!API_KEY || quotaLeft() < 400) return;
  try {
    const r = await yt('search', { part: 'snippet', type: 'video', eventType: 'live', q: 'ميستري تاون|مستري تاون|MTRP', maxResults: 25, relevanceLanguage: 'ar' }, 100);
    db.live = {
      at: new Date().toISOString(),
      items: (r.items || []).filter(i => i.id?.videoId && isMT({ title: decode(i.snippet?.title), desc: decode(i.snippet?.description), channelId: i.snippet?.channelId, channelTitle: decode(i.snippet?.channelTitle) }))
        .map(i => ({ id: i.id.videoId, title: cleanTitle(decode(i.snippet.title)), channelId: i.snippet.channelId, channelTitle: decode(i.snippet.channelTitle), thumb: (i.snippet.thumbnails?.high || i.snippet.thumbnails?.medium || {}).url || '' }))
        .slice(0, 12),
    };
    save(); bust();
  } catch (e) { log('مباشر الحين: ' + e.message); }
}

// ---------- الاستعلام ----------
function publicVideo(v) {
  const { id, desc, channelId, channelTitle, publishedAt, thumb, duration, views, pinned, live } = v;
  const av = db.avatars?.[channelId];
  return { id, title: cleanTitle(v.title), desc, channelId, channelTitle, avatar: av && av !== '-' ? av : '', publishedAt, thumb, duration, views, pinned, live, likes: db.likes[id] || 0 };
}
const CLIP_MAX = 180, STREAM_MIN = 900; // كليب: ٣ دقايق أو أقل — بث: ربع ساعة أو أكثر
function query({ q = '', channel = '', sort = 'new', year = '', type = '', cat = '', char = '', fac = '', place = '', ids = '', month = '', offset = 0, limit = 24, admin = false, show = 'visible' }) {
  let list = Object.values(db.videos);
  if (!admin || show === 'visible') list = list.filter(v => !v.hidden);
  if (admin && show === 'hidden') list = Object.values(db.videos).filter(v => v.hidden);
  if (channel) list = list.filter(v => v.channelId === channel);
  if (year) list = list.filter(v => (v.publishedAt || '').startsWith(year));
  if (/^\d{4}-\d{2}$/.test(month)) list = list.filter(v => (v.publishedAt || '').startsWith(month));
  if (type === 'clips') list = list.filter(v => v.duration && v.duration <= CLIP_MAX);
  if (type === 'videos') list = list.filter(v => v.duration > CLIP_MAX && v.duration < STREAM_MIN);
  if (type === 'streams') list = list.filter(v => v.duration >= STREAM_MIN);
  if (cat) { const c = CATS.find(x => x.id === cat); if (c) list = list.filter(v => c.re.test(cleanTitle(v.title))); }
  if (char) { const c = db.characters.find(x => x.id === char); if (c) list = list.filter(v => charHit(v, c)); }
  if (fac) { const c = db.factions.find(x => x.id === fac); if (c) list = list.filter(v => charHit(v, c)); }
  if (place) { const c = PLACES.find(x => x.id === place); if (c) list = list.filter(v => c.re.test(cleanTitle(v.title))); }
  if (ids) { const want = String(ids).split(',').filter(id => /^[\w-]{11}$/.test(id)).slice(0, 100); const order = new Map(want.map((id, i) => [id, i])); list = list.filter(v => order.has(v.id)); if (sort === 'saved') { list.sort((a, b) => order.get(b.id) - order.get(a.id)); } }
  if (q) {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    list = list.filter(v => { const t = (v.title + ' ' + v.channelTitle + ' ' + v.desc).toLowerCase(); return words.every(w => t.includes(w)); });
  }
  const by = { new: (a, b) => b.publishedAt.localeCompare(a.publishedAt), old: (a, b) => a.publishedAt.localeCompare(b.publishedAt), views: (a, b) => b.views - a.views, likes: (a, b) => (db.likes[b.id] || 0) - (db.likes[a.id] || 0) || b.views - a.views };
  if (sort !== 'saved') list.sort(by[sort] || by.new);
  const total = list.length;
  offset = Math.max(0, +offset || 0); limit = Math.min(60, Math.max(1, +limit || 24));
  return { total, items: list.slice(offset, offset + limit).map(admin ? (v => v) : publicVideo) };
}
let metaCache = null, metaAt = 0;
const bust = () => { metaCache = null; };
function meta() {
  if (metaCache && Date.now() - metaAt < 30e3) return metaCache;
  metaCache = buildMeta(); metaAt = Date.now();
  return metaCache;
}
function buildMeta() {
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
  const trending = vis.map(v => [v, trendScore(v)]).filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([v]) => publicVideo(v));
  const md = dubaiMD(Date.now()), yr = new Date().getFullYear();
  const onThisDay = vis.filter(v => v.publishedAt && dubaiMD(v.publishedAt) === md && +v.publishedAt.slice(0, 4) < yr)
    .sort((a, b) => b.views - a.views).slice(0, 12).map(publicVideo);
  const loved = vis.filter(v => db.likes[v.id] > 0).sort((a, b) => db.likes[b.id] - db.likes[a.id] || b.views - a.views).slice(0, 12).map(publicVideo);
  const categories = CATS.map(c => ({ id: c.id, name: c.name, count: vis.filter(v => c.re.test(cleanTitle(v.title))).length })).filter(c => c.count);
  const characters = db.characters.map(c => {
    const hits = vis.filter(v => charHit(v, c)).sort((a, b) => b.views - a.views);
    return { id: c.id, name: c.name, count: hits.length, thumb: hits[0]?.thumb || '' };
  }).filter(c => c.count).sort((a, b) => b.count - a.count);
  const events = db.events.filter(e => e.published !== false && e.title).sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(eventCard);
  const groupCards = list => list.map(c => {
    const hits = vis.filter(v => charHit(v, c)).sort((a, b) => b.views - a.views);
    return { id: c.id, name: c.name, count: hits.length, thumb: hits[0]?.thumb || '' };
  }).filter(c => c.count).sort((a, b) => b.count - a.count);
  const factions = groupCards(db.factions);
  const places = PLACES.map(pl => ({ id: pl.id, name: pl.name, x: pl.x, y: pl.y, count: vis.filter(v => pl.re.test(cleanTitle(v.title))).length }));
  const wk = currentWeek();
  const week = wk && { key: wk.key, total: Object.values(wk.votes).reduce((s, n) => s + n, 0), candidates: wk.candidates.map(id => db.videos[id]).filter(Boolean).map(v => ({ ...publicVideo(v), votes: wk.votes[v.id] || 0 })) };
  const hall = db.hall.slice(0, 30).map(h => db.videos[h.id] && { week: h.week, votes: h.votes, total: h.total, video: publicVideo(db.videos[h.id]) }).filter(Boolean);
  // الأرقام القياسية
  const rec = [];
  const longest = vis.reduce((m, v) => v.duration > (m?.duration || 0) ? v : m, null);
  const mostViewed = vis.reduce((m, v) => v.views > (m?.views || 0) ? v : m, null);
  const mostLiked = vis.reduce((m, v) => (db.likes[v.id] || 0) > (db.likes[m?.id] || 0) ? v : m, null);
  const topActive = allCh.reduce((m, c) => c.count > (m?.count || 0) ? c : m, null);
  const topViewsCh = allCh.reduce((m, c) => c.views > (m?.views || 0) ? c : m, null);
  const months = {}; for (const v of vis) { const k = (v.publishedAt || '').slice(0, 7); if (k) months[k] = (months[k] || 0) + 1; }
  const busy = Object.entries(months).sort((a, b) => b[1] - a[1])[0];
  const bigEvent = events.reduce((m, e) => e.count > (m?.count || 0) ? e : m, null);
  if (mostViewed) rec.push({ k: 'views', label: 'أكثر مقطع مشاهدة', value: mostViewed.views, unit: 'مشاهدة', video: publicVideo(mostViewed) });
  if (longest) rec.push({ k: 'long', label: 'أطول بث', value: longest.duration, unit: 'duration', video: publicVideo(longest) });
  if (mostLiked && db.likes[mostLiked.id]) rec.push({ k: 'likes', label: 'أكثر مقطع حبّه الجمهور', value: db.likes[mostLiked.id], unit: 'قلب', video: publicVideo(mostLiked) });
  if (topActive) rec.push({ k: 'active', label: 'أنشط قناة', value: topActive.count, unit: 'مقطع', channel: { id: topActive.id, title: topActive.title, avatar: db.avatars[topActive.id] !== '-' ? db.avatars[topActive.id] || '' : '' } });
  if (topViewsCh) rec.push({ k: 'chviews', label: 'أكثر قناة مشاهدات', value: topViewsCh.views, unit: 'مشاهدة', channel: { id: topViewsCh.id, title: topViewsCh.title, avatar: db.avatars[topViewsCh.id] !== '-' ? db.avatars[topViewsCh.id] || '' : '' } });
  if (busy) rec.push({ k: 'month', label: 'أكثر شهر فيه أحداث', value: busy[1], unit: 'مقطع', month: busy[0] });
  if (bigEvent?.count) rec.push({ k: 'event', label: 'أكبر حدث', value: bigEvent.count, unit: 'مقطع', event: bigEvent });
  return {
    siteName: db.settings.siteName, tagline: db.settings.tagline,
    count: vis.length, totalViews: vis.reduce((s, v) => s + v.views, 0), types,
    streamerCount: allCh.length,
    channels: allCh.filter(c => c.count >= 3).sort((a, b) => b.count - a.count).map(c => ({ ...c, avatar: db.avatars?.[c.id] && db.avatars[c.id] !== '-' ? db.avatars[c.id] : '' })),
    years: Object.entries(years).sort((a, b) => b[0].localeCompare(a[0])).map(([y, n]) => ({ y, n })),
    pinned, top, streams, latest, trending, onThisDay, loved, categories, characters, events, factions, places, week, hall, records: rec,
    live: Date.now() - new Date(db.live.at || 0).getTime() < 2 * 3600e3 ? db.live.items : [], lastFetch: db.state.lastFetch,
  };
}

// ---------- رحلة عبر الزمن ----------
const yearCache = new Map();
function yearPage(y) {
  const c = yearCache.get(y);
  if (c && Date.now() - c.at < 120e3) return c.data;
  const vis = Object.values(db.videos).filter(v => !v.hidden && (v.publishedAt || '').startsWith(y));
  const chans = new Set(vis.map(v => v.channelId));
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = `${y}-${String(i + 1).padStart(2, '0')}`;
    return { m, count: vis.filter(v => v.publishedAt.startsWith(m)).length };
  });
  const groups = list => list.map(g => ({ id: g.id, name: g.name, count: vis.filter(v => charHit(v, g)).length })).filter(g => g.count).sort((a, b) => b.count - a.count).slice(0, 8);
  const data = {
    year: y, count: vis.length, views: vis.reduce((s, v) => s + v.views, 0), streamers: chans.size,
    events: db.events.filter(e => e.published !== false && e.title && (e.date || '').startsWith(y)).sort((a, b) => a.date.localeCompare(b.date)).map(eventCard),
    top: [...vis].sort((a, b) => b.views - a.views).slice(0, 12).map(publicVideo),
    characters: groups(db.characters), factions: groups(db.factions), months,
    busiest: months.reduce((m, x) => x.count > (m?.count || 0) ? x : m, null),
  };
  yearCache.set(y, { at: Date.now(), data });
  return data;
}

// ---------- الأحداث ----------
function eventCard(e) {
  const vids = (e.videoIds || []).map(id => db.videos[id]).filter(v => v && !v.hidden);
  const cover = db.videos[e.cover] && !db.videos[e.cover].hidden ? db.videos[e.cover] : [...vids].sort((a, b) => b.views - a.views)[0];
  return { id: e.id, title: e.title, date: e.date, desc: e.desc || '', count: vids.length, thumb: cover?.thumb || '' };
}
function eventFull(e) {
  const vids = (e.videoIds || []).map(id => db.videos[id]).filter(v => v && !v.hidden)
    .sort((a, b) => (a.publishedAt || '').localeCompare(b.publishedAt || ''));
  return { ...eventCard(e), videos: vids.map(publicVideo) };
}

// ---------- الإعجاب ----------
const likeRate = new Map(); // ip -> {n, day}
function likeKey(ip, id) { return crypto.createHash('sha256').update(SALT + ip + id).digest('hex').slice(0, 20); }

// ---------- الدخول للوحة ----------
const sessions = new Map(); // token -> expiry
const fails = new Map();    // ip -> {n, until}
function cookies(req) { return Object.fromEntries((req.headers.cookie || '').split(';').map(c => c.trim().split('=')).filter(p => p[0])); }
function sessOf(req) { const t = cookies(req).mt_admin, x = t && sessions.get(t); return x && x.exp > Date.now() ? x.who : null; }
function isAdmin(req) { return !!sessOf(req); }
const ACTOR = { name: 'المالك' };
function safeEq(a, b) { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); }

// ---------- HTTP ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2' };
const SEC = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN',
  // حماية إضافية: الاتصال الآمن دايماً، وما في صلاحيات كاميرا/مايك/موقع، وعزل النافذة
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), serial=(), hid=(), interest-cohort=()',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups', 'X-Permitted-Cross-Domain-Policies': 'none', 'X-DNS-Prefetch-Control': 'off',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' https://cfx-server-metadata.cfx-services.net https://servers-live.fivem.net https://files.kick.com https://images.kick.com https://web.kick.com https://i.ytimg.com https://yt3.ggpht.com https://yt3.googleusercontent.com data:; media-src 'self' blob:; frame-src https://www.youtube-nocookie.com https://www.youtube.com https://player.kick.com; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self' https://www.youtube.com https://s.ytimg.com; connect-src 'self'; worker-src 'self'; manifest-src 'self'",
};
const zlib = require('node:zlib');
function send(res, code, body, type = 'application/json; charset=utf-8', extra = {}) {
  let buf = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
  const h = { 'Content-Type': type, ...SEC, ...extra };
  // الردود النصية الكبيرة تنضغط (أخف على النت بأكثر من النص)
  if (res._gz && buf.length > 1024 && /json|text|javascript|svg|xml/.test(type)) { buf = zlib.gzipSync(buf, { level: 6 }); h['Content-Encoding'] = 'gzip'; h['Vary'] = 'Accept-Encoding'; }
  h['Content-Length'] = buf.length;
  res.writeHead(code, h);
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
const portal = require('./portal.js')({ db, save, publicVideo, strongIn, cleanTitle, STREAM_MIN });
const push = require('./push.js')({ db, save, log });
const det = require('./detective.js')({ db, save, publicVideo });
const bf = require('./blackfiles.js')({ db, save, publicVideo, log });
const nv = require('./newsvid.js')({ db, save, log, DATA_DIR, MEDIA_DIR: path.join(__dirname, 'media') });
const clips = require('./clips.js')({ db, save, log, DATA_DIR });
const stats = require('./stats.js')({ db, save });
// تنبيه المتابعين: كل ١٠ دقايق نشيّك على المقاطع الجديدة، وكل جهاز يجيه تنبيه واحد عن الشخصيات اللي يتابعها
setInterval(async () => {
  try {
    const last = db.state.watchAt || Date.now(); db.state.watchAt = Date.now();
    const fresh = portal.newSince(last); if (!fresh.length) return;
    const n = await push.sendEach(s => {
      const f = new Set(s.follows), hits = fresh.filter(x => x.ents.some(e => f.has(e.id)));
      if (!hits.length) return null;
      const names = [...new Set(hits.flatMap(x => x.ents.filter(e => f.has(e.id)).map(e => e.name)))].slice(0, 3).join('، ');
      return hits.length === 1
        ? { title: `🎭 مقطع جديد عن ${names}`, body: hits[0].v.title, url: '/v/' + hits[0].v.id, tag: 'watch' }
        : { title: `🎭 ${hits.length} مقاطع جديدة عن ${names}`, body: hits[0].v.title, url: '/watch', tag: 'watch' };
    });
    if (n) log(`تنبيه المتابعين وصل ${n} جهاز`);
    save();
  } catch (e) { console.error('watch', e.message); }
}, 10 * 60e3);
// تنبيه «عاجل» لكل خبر جديد ينزل في قسم الأخبار (مرة وحدة لكل خبر، والأخبار القديمة ما تنبّه)
{ const k = db.news.length; db.news = db.news.filter(n => n.id !== '7979e349e1'); if (db.news.length !== k) save(); } // حذف خبر «حسابنا الجديد على X» (طلب صاحب الموقع)
db.state.newsPushed ??= db.news.map(n => n.id);
setInterval(async () => {
  try {
    const fresh = db.news.filter(n => !db.state.newsPushed.includes(n.id) && Date.now() - new Date(n.date) < 3 * 864e5);
    for (const n of db.news) if (!db.state.newsPushed.includes(n.id)) db.state.newsPushed.push(n.id);
    db.state.newsPushed = db.state.newsPushed.slice(-500);
    if (!fresh.length) return save();
    fresh.sort((a, b) => new Date(b.date) - new Date(a.date));
    const one = fresh.length === 1;
    await push.broadcast({ title: one ? '📰 عاجل من البلدة' : `📰 ${fresh.length} أخبار جديدة من البلدة`, body: fresh[0].title, url: one ? '/news/' + fresh[0].id : '/news', tag: 'news' });
    log(`تنبيه أخبار: ${fresh.length} خبر`); save();
  } catch (e) { console.error('news push', e.message); }
}, 60e3);
const kclips = require('./kclips.js')({ db, save, log, DATA_DIR });
const sec = require('./sectors.js')({ db, save });
const toolsM = require('./tools.js')({ db, log, DATA_DIR, push });
const cutM = require('./cutter.js')({ log, DATA_DIR, MEDIA_DIR: path.join(__dirname, 'media') });
const hl = require('./highlights.js')({ db, save, log, DATA_DIR });
const pz = require('./puzzle.js')({ db, save, sec, buildQuiz: (...a) => portal.buildQuiz(...a), PUB });
const soc = require('./social.js')({ db, save });
// الأشخاص (أعضاء القطاعات) بأسمائهم الثانية
const PALIAS = { majah92: ['أبو عكفة'] };
function peopleList() {
  const out = [];
  for (const s of sec.list().sectors) for (const m of s.members) {
    const main = m.name.replace(/\(.*?\)/g, '').trim(), alt = (m.name.match(/\((.*?)\)/) || [])[1] || '';
    const keys = [main, alt, ...(PALIAS[m.slug] || [])].map(k => k.trim()).filter(k => k.split(/\s+/).length >= 2);
    out.push({ slug: m.slug, name: m.name, rank: m.rank, sector: s.name, keys });
  }
  return out;
}
const ar = require('./archive.js')({ db, save, log, actor: () => ACTOR.name, people: peopleList, ents: () => portal.ents(), rawVideos: () => portal.rawVideos(), mentions: (v, e) => portal.mentions(v, e) });
// تغييرات الرتب: نقارن قائمة القطاعات بآخر نسخة شفناها (أول مرة بس نحفظ النسخة بدون ما نسجل شي)
function syncPromos() { const cur = ar.snapshot(); if (db.state.secSnap) ar.detect(db.state.secSnap, cur); db.state.secSnap = cur; save(); }
syncPromos();
const ins = require('./insight.js')({ db, save, log, rawVideos: () => portal.rawVideos(), ents: () => portal.ents(), mentions: (v, e) => portal.mentions(v, e), people: peopleList, kickClips: () => db.kickClips });
const tr = require('./truth.js')({ db, save, ar, rawVideos: () => portal.rawVideos(), kickClips: () => db.kickClips, mentions: (v, e) => portal.mentions(v, e), ents: () => portal.ents() });
const mine = require('./me.js')({ db, save, rawVideos: () => portal.rawVideos(), ents: () => portal.ents(), mentions: (v, e) => portal.mentions(v, e), people: peopleList });
const dupM = require('./dup.js')({ db, save, log, DATA_DIR, rawVideos: () => portal.rawVideos() });
const evx = require('./events.js')({ db, save, ar, rawVideos: () => portal.rawVideos(), mentions: (v, e) => portal.mentions(v, e), ents: () => portal.ents(), people: peopleList, hl, publicVideo, detected: () => db.detected, fpGroup: ref => dupM.groupOf(ref) });
const strm = require('./streams.js')({ db, save, ar, sec, evx, DATA_DIR, cutOf: ref => dupM.cutOf(ref) });
const obsM = require('./obs.js')({ db, save, ins, evx, log, kickLast: () => kick.status().lastRun });
const teamsM = require('./teams.js')({ db, save, buildQuiz: (sd, n) => portal.buildQuiz(sd, n), SALT });
const muM = require('./museum.js')({ db, save, ar, ins, evx, hl, DATA_DIR });
const ingM = require('./ingest.js')({ db, save, log, DATA_DIR, portal, audit: (x, y) => ar.audit(x, y) });
const wM = require('./world.js')({ db, save, log, ar, ins, evx, portal, auth: (req, ip) => ingM.check(req, ip), actor: () => ACTOR.name });
const memM = require('./memory.js')({ db, ar, ins, evx });
const seoM = require('./seo.js')({ db, portal, tr, ins, sec, peopleList, hl, evx, memM });
const ops = require('./ops.js')({ db, save, log, DATA_DIR, DB_FILE, onRestore: () => { RESTORING = true; }, audit: (a, d) => ar.audit(a, d), jobs: () => {
  const K = kick.status(), C = kclips.status(), H = hl.status(), CH = ch.status();
  const at = x => x ? new Date(x).toISOString() : null;
  return [
    { k: 'يوتيوب: جمع المقاطع', ok: !db.state.lastError, last: db.state.lastFetch, err: db.state.lastError || null, run: !!running },
    { k: 'كيك: حفظ البثوث', ok: !K.lastError, last: at(K.lastRun), err: K.lastError || null, run: !!K.running, note: `${K.saved} محفوظ · ${K.queued} بالدور · ${K.failed} فشل · ${K.usedGB}/${K.maxGB} غيغا` },
    { k: 'كيك: الريلز (الكلبات)', ok: !C.lastError, last: at(C.lastRun), err: C.lastError || null, run: !!C.running, note: `${C.ready} جاهز · ${C.queued} بالدور · ${C.failed} فشل` },
    { k: 'اللقطات التلقائية', ok: !H.lastError, err: H.lastError || null, note: H.on ? 'شغّالة' : 'موقفة' },
    { k: 'قناة البلدة على كيك', ok: !CH.lastError, err: CH.lastError || null, run: !!CH.running, note: CH.on ? 'مفعّلة' : 'موقفة' },
    { k: 'اكتشاف الأحداث', ok: true, last: db.state.lastDetect || null, note: `${(db.detected || []).filter(e => e.status === 'suggested').length} حدث ينتظر المراجعة` },
    { k: 'بصمات المقاطع (كشف المكرر)', ok: true, note: db.settings.dupOn ? `محلّل ${Object.values(db.fp || {}).filter(f => !f.err).length} · ${(db.dups?.pairs || []).filter(p => p.status === 'review').length} تنتظر مراجعة` : 'موقف' },
    { k: 'النسخ الاحتياطية', ok: !!db.state.lastBackup, last: db.state.lastBackup || null, note: 'كل يوم نسخة، نحتفظ بآخر ١٤' },
  ];
} });
const srch = require('./search.js')({ db, portal, sectors: () => sec.list(), moments: () => hl.moments(), PUB, ALIAS: { majah92: ['أبو عكفة'] } });
srch.setPub(v => v && publicVideo(v));
portal.setMoments(() => { try { return hl.moments(); } catch { return []; } });
const fCache = new Map();
const fCached = (k, ttl, fn) => { const c = fCache.get(k); if (c && Date.now() - c.at < ttl) return c.v; if (fCache.size > 400) fCache.clear(); const v = fn(); fCache.set(k, { v, at: Date.now() }); return v; };
const ch = require('./channel.js')({ db, save, log, DATA_DIR, FONTS: path.join(__dirname, 'media', 'fonts'), puzzle: pz });
// سجل البثوث: كل بث مستري بدأ (عشان «جديد من آخر زيارة»)
db.streamLog ??= {};
function logStreams(items) {
  const cut = Date.now() - 45 * 864e5;
  for (const k of items) {
    const raw = String(k.since || ''); let t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(raw) ? raw.replace(' ', 'T') : raw.replace(' ', 'T') + 'Z');
    if (!t) continue;
    const L = db.streamLog[k.slug] ??= { name: k.name, s: [] };
    L.name = k.name;
    if (!L.s.includes(t)) L.s.push(t);
    L.s = L.s.filter(x => x > cut).slice(-80);
  }
}
function sinceInfo(t) {
  const news = db.news.filter(n => Date.parse(n.date) > t).sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const reels = Object.values(db.kickClips || {}).filter(k => k.status === 'ready' && !k.hidden && Date.parse(k.created) > t);
  const streams = Object.entries(db.streamLog).map(([slug, L]) => ({ slug, name: L.name, n: L.s.filter(x => x > t).length })).filter(x => x.n).sort((a, b) => b.n - a.n);
  return { news: news.length, newsTop: news.slice(0, 3).map(n => ({ id: n.id, title: n.title })), reels: reels.length, auto: reels.filter(k => k.auto).length,
    streams: streams.slice(0, 5), streamsTotal: streams.reduce((s, x) => s + x.n, 0), streamers: streams.length };
}
let hlPb = {};
const kick = require('./kick.js')({ db, save, log, DATA_DIR, onStream: kclips.markStream, onPoll: (items, pb) => { hlPb = pb; hl.sample(items, pb); logStreams(items); }, extra: sec.slugs, onLive: (k, main) => {
  // قنوات الأرشيف: تنبيه لكل الأجهزة. أعضاء القطاعات: بس للي ضغط «نبّهني لما يبث» في صفحته
  if (main) push.broadcast({ title: `🔴 ${k.name} بدأ بث مستري`, body: k.title, url: '/live?kick=' + encodeURIComponent(k.slug), tag: 'live-' + k.slug });
  else { const m = sec.slugs().find(x => x.slug === k.slug); push.sendWhere(s => (s.live || []).includes(k.slug), { title: `🔴 ${m ? m.name : k.name} بدأ يبث الحين`, body: k.title, url: '/p/' + encodeURIComponent(k.slug), tag: 'live-' + k.slug }); }
} });

// صفحة المشاركة: نحط صورة المقطع وعنوانه في الرابط عشان يطلع حلو في واتساب وإكس
const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let indexTpl = null;
function sharePage(req, res, info) {
  try { indexTpl ??= fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'); } catch { return serveFile(res, PUB, 'index.html'); }
  const base = 'https://ghamida.my';   // الرابط الأساسي ثابت، ما ناخذه من الطلب
  const image = info.image || '/img/og-frame.png', img = image.startsWith('http') ? image : base + image;
  const full = info.path === '/' || info.generic ? info.title : `${info.title} — البلدة الغامضة`;
  const desc = String(info.desc || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  const tags = `<link rel="canonical" href="${escH(base + info.path)}">${info.noindex ? '<meta name="robots" content="noindex, follow">' : ''}
<meta property="og:type" content="${info.type || 'website'}"><meta property="og:site_name" content="البلدة الغامضة"><meta property="og:locale" content="ar_AR">
<meta property="og:title" content="${escH(info.title)}"><meta property="og:description" content="${escH(desc)}">
<meta property="og:image" content="${escH(img)}"><meta property="og:url" content="${escH(base + info.path)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escH(info.title)}"><meta name="twitter:description" content="${escH(desc)}"><meta name="twitter:image" content="${escH(img)}">
${info.preload && /^(\/nvid\/[\w-]+\.webp|https:\/\/i\.ytimg\.com\/[\w/.-]+)$/.test(info.preload) ? `<link rel="preload" as="image" href="${escH(info.preload)}" fetchpriority="high">` : ''}
${(info.ld || []).map(x => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('\n')}`;
  // نسخة نصية بسيطة للصفحة داخل الصفحة نفسها (لمحركات البحث واللي متصفحهم بدون جافاسكربت). الموقع يبدلها أول ما يشتغل
  const body = `<div class="wrap ssr"><h1>${escH(info.title)}</h1>${desc ? `<p>${escH(desc)}</p>` : ''}${(info.links || []).length ? `<ul>${info.links.map(([u, t]) => `<li><a href="${escH(u)}">${escH(t)}</a></li>`).join('')}</ul>` : ''}</div>`;
  const html = indexTpl.replace(/<title>[^<]*<\/title>/, `<title>${escH(full)}</title>\n${tags}`)
    .replace(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${escH(desc)}">`)
    .replace('<main id="view" tabindex="-1"></main>', `<main id="view" tabindex="-1">${body}</main>`);
  return send(res, info.status || 200, html, 'text/html; charset=utf-8', { 'Cache-Control': 'no-cache', 'X-MT-Shell': '1', ...(info.noindex ? { 'X-Robots-Tag': 'noindex, follow' } : {}) });
}
function seoPage(req, res, p) {
  const m = seoM.meta(p);
  if (!m) return sharePage(req, res, { title: 'الصفحة مو موجودة', desc: 'الرابط هذا مو موجود في البلدة الغامضة.', path: p, noindex: true, status: 404 });
  return sharePage(req, res, { ...m, path: m.generic ? p : p });
}

// ---- عناوين Cloudflare الرسمية (cloudflare.com/ips) ----
const CF4 = ['173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22']
  .map(c => { const [a, b] = c.split('/'); return [a.split('.').reduce((n, x) => n * 256 + +x, 0), 2 ** (32 - +b)]; });
const CF6 = ['2400:cb00:', '2606:4700:', '2803:f800:', '2405:b500:', '2405:8100:', '2a06:98c', '2a06:98d', '2a06:98e', '2a06:98f', '2c0f:f248:'];
function isCF(ip) {
  ip = String(ip).replace(/^::ffff:/, '').toLowerCase();
  if (ip.includes(':')) return CF6.some(p => ip.startsWith(p));
  const n = ip.split('.').reduce((n, x) => n * 256 + +x, 0);
  return CF4.some(([a, size]) => n >= a && n < a + size);
}

// ---- سجل الحماية: أحداث مشبوهة تطلع في لوحة التحكم ----
db.secLog ??= [];
const secNote = new Map(); // ما نكرر نفس التنبيه لنفس الجهاز أكثر من مرة كل ١٠ دقايق
function secLog(type, ip, detail = '') {
  const k = type + '|' + ip, last = secNote.get(k) || 0;
  if (Date.now() - last < 10 * 60e3) return; secNote.set(k, Date.now());
  db.secLog.unshift({ t: new Date().toISOString(), type, ip: String(ip).slice(0, 45), detail: String(detail).slice(0, 120) });
  db.secLog.length = Math.min(db.secLog.length, 300); save();
}
// ---- حماية من الإغراق: حد لطلبات /api من نفس الجهاز ----
const flood = new Map(), FLOOD_MAX = 600, FLOOD_WIN = 60e3, FLOOD_BLOCK = 60e3;
setInterval(() => { const now = Date.now(); for (const [k, v] of flood) if (now - v.t > FLOOD_WIN && v.until < now) flood.delete(k); for (const [k, v] of secNote) if (now - v > 3600e3) secNote.delete(k); }, 5 * 60e3).unref();
function flooded(ip) {
  const now = Date.now(); let f = flood.get(ip);
  if (!f || now - f.t > FLOOD_WIN) { f = { t: now, n: 0, until: f?.until || 0 }; flood.set(ip, f); }
  if (f.until > now) return true;
  if (++f.n > FLOOD_MAX) { f.until = now + FLOOD_BLOCK; secLog('flood', ip, `${f.n} طلب في دقيقة`); return true; }
  return false;
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    const p = u.pathname, Q = Object.fromEntries(u.searchParams);
    if (p.startsWith('/api/') || p.startsWith(ADMIN_PATH)) res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res._gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    // عنوان الزائر الحقيقي: آخر عنوان في السلسلة (يضيفه nginx نفسه، الزائر ما يقدر يزوّره)
    let ip = (req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',').pop() || req.socket.remoteAddress || '').trim();
    // إذا الطلب جاي من Cloudflare، الزائر الحقيقي في CF-Connecting-IP (ما نصدقه إلا إذا الطلب فعلاً من Cloudflare)
    if (req.headers['cf-connecting-ip'] && isCF(ip)) ip = String(req.headers['cf-connecting-ip']).trim().slice(0, 45);
    if (p.startsWith('/api/') && !p.startsWith('/api/admin/news-upload') && !/^\/api\/cutter\/(s|f)\//.test(p) && flooded(ip)) return send(res, 429, { error: 'طلبات كثيرة، استنى دقيقة وجرّب' });

    if (p === '/api/hit' && req.method === 'POST') {
      if (req.headers['x-mt'] === '1') { try { stats.hit(req, ip, await readBody(req)); } catch {} }
      res.writeHead(204, SEC); return res.end();
    }
    // ---- الإشعارات ----
    if (p === '/api/push/key' && req.method === 'GET') return send(res, 200, { key: push.publicKey });
    if ((p === '/api/push/sub' || p === '/api/push/unsub' || p === '/api/push/follows' || p === '/api/push/live' || p === '/api/push/fivem') && req.method === 'POST') {
      if (req.headers['x-mt'] !== '1') return send(res, 403, { error: 'طلب مرفوض' });
      const b = await readBody(req);
      if (p === '/api/push/unsub') { push.unsubscribe(String(b.endpoint || '')); return send(res, 200, { ok: true }); }
      if (p === '/api/push/fivem') { if (!toolsM.setFollow(String(b.endpoint || ''), b.fivem)) return send(res, 404, { error: 'فعّل التنبيه أول' }); save(); return send(res, 200, { ok: true }); }
      if (p === '/api/push/live') return push.setLive(String(b.endpoint || ''), b.live) ? send(res, 200, { ok: true }) : send(res, 404, { error: 'فعّل التنبيه أول' });
      if (p === '/api/push/follows') return push.setFollows(String(b.endpoint || ''), b.follows) ? send(res, 200, { ok: true }) : send(res, 404, { error: 'فعّل التنبيه أول' });
      return push.subscribe(b) ? send(res, 200, { ok: true }) : send(res, 400, { error: 'ما قدرنا نفعّل التنبيه' });
    }
    if (p === '/sitemap.xml') return send(res, 200, seoM.sitemap(), 'application/xml; charset=utf-8', { 'Cache-Control': 'public, max-age=3600' });
    if (p === '/robots.txt') return send(res, 200, `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /me\nDisallow: /search\n\nSitemap: https://ghamida.my/sitemap.xml\n`, 'text/plain; charset=utf-8', { 'Cache-Control': 'public, max-age=86400' });
    if (p === '/sw.js') return send(res, 200, fs.readFileSync(path.join(PUB, 'sw.js')), 'text/javascript; charset=utf-8', { 'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' });
    // ---- روابط المشاركة ----
    if (/^\/v\/[\w-]{11}$/.test(p)) {
      const v = db.videos[p.slice(3)];
      if (v && portal.verified(v)) return sharePage(req, res, { type: 'video.other', ld: [{ '@context': 'https://schema.org', '@type': 'VideoObject', name: cleanTitle(v.title), description: `${v.channelTitle} · مقطع من سيرفر مستري تاون`, thumbnailUrl: v.thumb, uploadDate: v.publishedAt, embedUrl: 'https://www.youtube-nocookie.com/embed/' + v.id, interactionStatistic: { '@type': 'InteractionCounter', interactionType: { '@type': 'WatchAction' }, userInteractionCount: v.views || 0 } }], title: cleanTitle(v.title), desc: `${v.channelTitle} · مقطع من سيرفر مستري تاون`, image: v.thumb, path: p });
    }
    if (/^\/k\/[0-9a-f-]{36}$/.test(p)) {
      const v = (db.kickVods || {})[p.slice(3)];
      if (v && v.status === 'saved' && !v.hidden) return sharePage(req, res, { title: v.title, desc: `بث ${v.name} على كيك · محفوظ في أرشيف البلدة الغامضة`, image: `/vod/${v.uuid}.jpg`, path: p });
      return sharePage(req, res, { title: 'البث هذا مو موجود', desc: 'البث هذا مو محفوظ في الموقع، ممكن انشال بطلب صاحبه أو انحذف عشان المساحة.', path: p, noindex: true, status: 404 });
    }
    if (/^\/c\/\w{8}$/.test(p)) {
      const c = clips.get(p.slice(3));
      if (c && c.status === 'ready') return sharePage(req, res, { title: c.title, desc: `لقطة من بث ${c.name} على كيك · الحقوق لصاحب البث`, image: `/clipf/${c.id}.jpg`, path: p });
    }
    // صفحة شخصية: صورة مشاركة فيها اسمه ورتبته (مرسومة مسبقاً في public/og/p)
    if (/^\/p\/[a-z0-9_-]{2,40}$/.test(p)) {
      const slug = p.slice(3), m = sec.slugs().find(x => x.slug === slug);
      if (m) { const ogf = path.join(PUB, 'og', 'p', slug + '.jpg'); const row = sec.list().sectors.flatMap(s => s.members.map(x => ({ ...x, sector: s.name }))).find(x => x.slug === slug) || {};
        return sharePage(req, res, { title: m.name + (row.rank ? ' — ' + row.rank : ''), desc: `${row.sector || 'مستري تاون'} · صفحته في البلدة الغامضة: بثوثه وأخباره، وتنبيه لما يبث`, image: fs.existsSync(ogf) ? `/og/p/${slug}.jpg` : '/img/og-frame.png', path: p }); }
    }
    if (p === '/dostour') return sharePage(req, res, { title: 'دستور العدل — وزارة العدل · لوس سانتوس', desc: 'الدستور كامل: 13 باباً و85 مادة. اقرأه وقلّب صفحاته مثل الكتاب في البلدة الغامضة.', image: '/dostour/og.jpg', path: p });
    // نشر الأخبار من خارج الموقع (بمفتاح سري) + صفحة «يحدث الآن»
    if (p === '/api/news/ingest') return ingM.handle(req, res, ip, { send, readBody });
    if (p === '/api/places/ingest') return wM.ingestPlace(req, res, ip, { send, readBody });
    if (p.startsWith('/api/world/') && req.method === 'GET') { const r = wM.api(p, u.searchParams, send, res); if (r !== false) return; }
    // أداة قص مقاطع البثوث
    if (p.startsWith('/api/cutter/')) return cutM.handle(req, res, p, ip, { send, readBody });
    // قسم الأدوات (FiveM، كيك، كاشف التسريب)
    if (p.startsWith('/api/tools/') && req.method === 'GET') {
      const r = await toolsM.api(p, u.searchParams && Object.fromEntries(u.searchParams), ip, send, res, slug => {
        const row = sec.list().sectors.flatMap(s => s.members.map(m => ({ ...m, sector: s.name }))).find(m => m.slug === slug);
        const arch = (db.settings.kick || []).some(n => n.toLowerCase() === slug);
        return row || arch ? { name: row?.name || '', rank: row?.rank || '', sector: row?.sector || '', page: row ? '/p/' + slug : '/kick' } : null;
      });
      if (r !== false) return;
    }
    if (p === '/api/now' && req.method === 'GET') return send(res, 200, { items: ingM.now() }, undefined, { 'Cache-Control': 'no-cache' });
    if (p === '/api/sectors' && req.method === 'GET') return send(res, 200, sec.list(), undefined, { 'Cache-Control': 'public, max-age=30' });
    if (/^\/news\/[\w-]{3,20}$/.test(p)) {
      const n = db.news.find(x => x.id === p.slice(6));
      if (n) {
        const f = n.file && db.newsVids?.[n.file]?.status === 'ready' ? n.file : '';
        const yt = !f && n.video && db.videos[n.video] ? db.videos[n.video].thumb : '';
        return sharePage(req, res, { type: 'article', ld: [{ '@context': 'https://schema.org', '@type': 'NewsArticle', headline: n.title.slice(0, 110), datePublished: n.date, inLanguage: 'ar', publisher: { '@type': 'Organization', name: 'البلدة الغامضة', url: 'https://ghamida.my' } }], title: n.title, desc: String(n.body || 'خبر من البلدة الغامضة').replace(/\s+/g, ' ').slice(0, 160), image: f ? `/nvid/${f}-og.jpg` : yt || '/img/og-frame.png', path: p });
      }
      // خبر محذوف أو غلط: 404 حقيقي
      return sharePage(req, res, { title: 'الخبر مو موجود', desc: 'الخبر هذا مو موجود في البلدة الغامضة.', path: p, noindex: true, status: 404 });
    }
    if (/^\/m\/mg-[a-f0-9]{10}$/.test(p)) {
      const m = hl.moment(p.slice(3));
      if (m) return sharePage(req, res, { title: m.title, desc: `🎥 نفس اللحظة من ${m.angles.length} زوايا: ${m.angles.map(a => a.name).join('، ')}`, image: m.angles[0].img, path: p });
      return serveFile(res, PUB, 'index.html');
    }
    if (/^\/r\/[\w-]{6,64}$/.test(p)) {
      const k = kclips.get(p.slice(3));
      if (k) return sharePage(req, res, { title: k.title, desc: `كلب من بث ${k.name} على كيك · الحقوق لصاحب البث`, image: `/kclip/${k.id}.jpg`, path: p });
      return serveFile(res, PUB, 'index.html');
    }
    // ---- الريلز (كلبات كيك) ----
    if (p.startsWith('/kclip/') && (req.method === 'GET' || req.method === 'HEAD')) return kclips.serve(req, res, p.slice(7), SEC);
    if (p === '/api/reels' && req.method === 'GET') {
      const first = /^[\w-]{6,64}$/.test(Q.first || '') ? Q.first : '';
      return send(res, 200, kclips.list(Math.max(0, Math.min(5000, parseInt(Q.offset) || 0)), first), undefined, { 'Cache-Control': first ? 'no-cache' : 'public, max-age=60' });
    }
    if (p.startsWith('/nvid/') && (req.method === 'GET' || req.method === 'HEAD')) return nv.serve(req, res, p.slice(6), SEC);
    // ---- اللقطات ----
    if (p.startsWith('/clipf/') && (req.method === 'GET' || req.method === 'HEAD')) return clips.serve(req, res, p.slice(7), SEC);
    if (p === '/api/clips' && req.method === 'GET') return send(res, 200, clips.list(Math.max(0, Math.min(2000, +Q.offset || 0))), undefined, { 'Cache-Control': 'public, max-age=30' });
    if (p === '/api/clip' && req.method === 'POST') {
      if (req.headers['x-mt'] !== '1') return send(res, 403, { error: 'طلب مرفوض' });
      const r = clips.create(await readBody(req), ip);
      return send(res, r.error ? (r.code || 400) : 200, r);
    }
    if (/^\/api\/clip\/\w{8}$/.test(p) && req.method === 'GET') {
      const id = p.slice(10);
      if (Q.view === '1') clips.view(id);
      const c = clips.get(id);
      if (!c) return send(res, 404, { error: 'اللقطة مو موجودة' });
      return send(res, 200, c, undefined, { 'Cache-Control': 'no-cache' });
    }
    // ---- أرشيف بثوث كيك ----
    if (p.startsWith('/vod/') && (req.method === 'GET' || req.method === 'HEAD')) return kick.serve(req, res, p.slice(5), SEC);
    // ---- لغز اليوم ----
    if (p === '/api/puzzle' && req.method === 'GET') return send(res, 200, pz.get(), undefined, { 'Cache-Control': 'no-cache' });
    if (p === '/api/puzzle' && req.method === 'POST') {
      if (req.headers['x-mt'] !== '1') return send(res, 403, { error: 'طلب مرفوض' });
      const r = pz.answer(ip, (await readBody(req)).i);
      if (!r.error) { const u = teamsM.who(cookies(req).mt_u); if (u) r.team = teamsM.onPuzzle(u, ip, r); }
      return send(res, r.error ? 400 : 200, r);
    }
    // ---- لحظات من كل الزوايا ----
    if (p.startsWith('/mvid/') && (req.method === 'GET' || req.method === 'HEAD')) return hl.serveMoment(req, res, p.slice(6), SEC);
    if (p === '/api/moments' && req.method === 'GET') return send(res, 200, { items: hl.moments() }, undefined, { 'Cache-Control': 'public, max-age=60' });
    if (/^\/api\/moment\/mg-[a-f0-9]{10}$/.test(p) && req.method === 'GET') { const m = hl.moment(p.slice(12)); return m ? send(res, 200, m, undefined, { 'Cache-Control': 'public, max-age=60' }) : send(res, 404, { error: 'اللحظة مو موجودة' }); }
    // ---- الأرشيف الموثّق ----
    if (p === '/api/dossier' && req.method === 'GET') { const d = ar.dossier(String(Q.key || '')); return d ? send(res, 200, d, undefined, { 'Cache-Control': 'public, max-age=60' }) : send(res, 404, { error: 'مو موجود' }); }
    if (p === '/api/promos' && req.method === 'GET') return send(res, 200, ar.promos(Q), undefined, { 'Cache-Control': 'public, max-age=60' });
    if (/^\/api\/history\/([cf]\d{1,5}|p-[a-z0-9_-]{2,40})$/.test(p) && req.method === 'GET') { const k = p.slice(13).replace(/^p-/, 'p:'); const d = fCached('hist:' + k, 60e3, () => memM.build(k)); return d ? send(res, 200, d, undefined, { 'Cache-Control': 'public, max-age=60' }) : send(res, 404, { error: 'الشخصية مو موجودة' }); }
    if (p === '/api/streams' && req.method === 'GET') return send(res, 200, strm.list(Q), undefined, { 'Cache-Control': 'public, max-age=60' });
    if (/^\/api\/streams\/[0-9a-f-]{36}$/.test(p) && req.method === 'GET') { const d = strm.one(p.slice(13)); return d ? send(res, 200, d, undefined, { 'Cache-Control': 'public, max-age=60' }) : send(res, 404, { error: 'البث هذا مو موجود أو انشال' }); }
    if (p.startsWith('/vodsub/') && req.method === 'GET') return strm.serveSub(res, p.slice(8));
    if ((p === '/api/observatory' || p === '/api/observatory.csv') && req.method === 'GET') {
      const per = ['day', 'week', 'month', 'year'].includes(Q.period) ? Q.period : 'week', f = { ch: String(Q.ch || '').slice(0, 80), sector: String(Q.sector || '').slice(0, 60) };
      if (p.endsWith('.csv')) { const c = obsM.csv(per, f, String(Q.type || '')); return c ? send(res, 200, c, 'text/csv; charset=utf-8', { 'Content-Disposition': `attachment; filename="ghamida-${encodeURIComponent(String(Q.type))}-${per}.csv"`, 'Cache-Control': 'no-cache' }) : send(res, 400, { error: 'نوع التقرير غلط' }); }
      return send(res, 200, fCached('obs:' + per + ':' + f.ch + ':' + f.sector, 60e3, () => obsM.report(per, f)), undefined, { 'Cache-Control': 'public, max-age=60' });
    }
    // ---- حسابات الزوار والفصائل الجماعية ----
    if (p.startsWith('/api/u/') || p.startsWith('/api/teams')) {
      const NS = { 'Cache-Control': 'no-store' }, me = teamsM.who(cookies(req).mt_u);
      const ck = t => `mt_u=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${t ? 60 * 86400 : 0}${req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`;
      if (req.method === 'POST' && req.headers['x-mt'] !== '1') return send(res, 403, { error: 'طلب مرفوض' });
      const b = req.method === 'POST' ? await readBody(req) : {}, out = (x, h = {}) => send(res, x.error ? 400 : 200, x, undefined, { ...NS, ...h });
      if (p === '/api/u/me' && req.method === 'GET') return out({ user: teamsM.pubUser(me), icons: teamsM.ICONS, colors: teamsM.COLORS });
      if ((p === '/api/u/signup' || p === '/api/u/login') && req.method === 'POST') { const r = p.endsWith('signup') ? teamsM.signup(ip, b) : teamsM.login(ip, b); if (r.error) return out(r); return out({ ok: true, user: r.user }, { 'Set-Cookie': ck(r.token) }); }
      if (p === '/api/u/logout' && req.method === 'POST') { teamsM.logout(cookies(req).mt_u); return out({ ok: true }, { 'Set-Cookie': ck('') }); }
      if (p === '/api/teams' && req.method === 'GET') return out(teamsM.ranking(Q.scope === 'all' ? 'all' : 'week'));
      if (/^\/api\/teams\/[a-f0-9]{10}$/.test(p) && req.method === 'GET') { const d = teamsM.page(p.slice(11), me); return d ? out(d) : send(res, 404, { error: 'الفريق مو موجود' }, undefined, NS); }
      if (p === '/api/teams/report' && req.method === 'POST') return out(teamsM.report(me, ip, b));
      if (!me) return send(res, 401, { error: 'سجّل دخول أول' }, undefined, NS);
      if (p === '/api/u/delete' && req.method === 'POST') { const chk = teamsM.login(ip, { user: me.name, pass: b.pass }); if (chk.error) return out({ error: 'كلمة السر غلط' }); teamsM.logout(chk.token); teamsM.deleteMe(me); return out({ ok: true }, { 'Set-Cookie': ck('') }); }
      if (p === '/api/teams/quiz' && req.method === 'GET') return out(teamsM.quizStart(me));
      if (p === '/api/teams/quiz' && req.method === 'POST') return out(teamsM.quizAnswer(me, ip, b));
      const act = { '/api/teams/create': 'create', '/api/teams/join': 'join', '/api/teams/leave': 'leave', '/api/teams/manage': 'manage' }[p];
      if (act && req.method === 'POST') return out(teamsM[act](me, b));
      return send(res, 404, { error: 'مو موجود' }, undefined, NS);
    }
    if (p === '/api/museum' && req.method === 'GET') return send(res, 200, fCached('museum', 120e3, () => muM.build(false)), undefined, { 'Cache-Control': 'public, max-age=120' });
    if (p.startsWith('/mimg/') && req.method === 'GET') return muM.img(req, res, p.slice(6));
    if (p === '/api/events' && req.method === 'GET') return send(res, 200, { items: evx.list() }, undefined, { 'Cache-Control': 'public, max-age=60' });
    if (/^\/api\/events\/[a-f0-9]{10}$/.test(p) && req.method === 'GET') { const e = evx.one(p.slice(12)); return e ? send(res, 200, e, undefined, { 'Cache-Control': 'public, max-age=60' }) : send(res, 404, { error: 'الحدث مو موجود' }); }
    if (p === '/api/myfeed' && req.method === 'GET') return send(res, 200, mine.feed(Q), undefined, { 'Cache-Control': 'public, max-age=120' });
    if (/^\/api\/sync\/(new|pull|push|delete)$/.test(p) && req.method === 'POST') { if (req.headers['x-mt'] !== '1') return send(res, 403, { error: 'طلب مرفوض' }); const r = mine.sync(p.slice(10), ip, await readBody(req)); return send(res, r.error ? 400 : 200, r, undefined, { 'Cache-Control': 'no-store' }); }
    if (p === '/api/facts' && req.method === 'GET') return send(res, 200, tr.claims({ status: String(Q.status || '') }), undefined, { 'Cache-Control': 'public, max-age=60' });
    if (p.startsWith('/api/facts/') && req.method === 'GET') { const c = tr.claim(p.slice(11)); return c ? send(res, 200, c, undefined, { 'Cache-Control': 'public, max-age=60' }) : send(res, 404, { error: 'مو موجود' }); }
    if (p === '/api/fact-request' && req.method === 'POST') { if (req.headers['x-mt'] !== '1') return send(res, 403, { error: 'طلب مرفوض' }); const r = tr.request(ip, await readBody(req)); return send(res, r.error ? 400 : 200, r); }
    if (p === '/api/docs' && req.method === 'GET') return send(res, 200, tr.docs({ cat: String(Q.cat || '') }), undefined, { 'Cache-Control': 'public, max-age=60' });
    if (p.startsWith('/api/docs/') && req.method === 'GET') { const d = tr.doc(p.slice(10)); return d ? send(res, 200, d, undefined, { 'Cache-Control': 'public, max-age=60' }) : send(res, 404, { error: 'مو موجود' }); }
    if (p === '/api/relations' && req.method === 'GET') return send(res, 200, ar.graph(), undefined, { 'Cache-Control': 'public, max-age=120' });
    // ---- مؤشر النفوذ ----
    if (p === '/api/influence' && req.method === 'GET') { const per = ['day', 'week', 'month'].includes(Q.period) ? Q.period : 'week'; return send(res, 200, fCached('infl:' + per, 120e3, () => ins.ranking(per)), undefined, { 'Cache-Control': 'public, max-age=120' }); }
    if (p.startsWith('/api/influence/') && req.method === 'GET') { const k = p.slice(15).replace(/^p-/, 'p:'); if (!/^([cf]\d+|p:[a-z0-9_-]{2,40})$/.test(k)) return send(res, 404, { error: 'مو موجود' }); const h = fCached('ih:' + k, 120e3, () => ins.history(k)); return h ? send(res, 200, h, undefined, { 'Cache-Control': 'public, max-age=120' }) : send(res, 404, { error: 'مو موجود' }); }
    // ---- البحث المتطوّر ----
    if (p === '/api/find' && req.method === 'GET') {
      const o = {}; for (const k of ['q', 'type', 'char', 'sector', 'channel', 'from', 'to', 'minViews', 'dur', 'sort', 'offset', 'limit']) if (Q[k]) o[k] = String(Q[k]).slice(0, 80);
      if (o.from && !/^\d{4}-\d{2}-\d{2}$/.test(o.from)) delete o.from; if (o.to && !/^\d{4}-\d{2}-\d{2}$/.test(o.to)) delete o.to;
      return send(res, 200, fCached('f:' + JSON.stringify(o), 60e3, () => srch.run(o)), undefined, { 'Cache-Control': 'public, max-age=60' });
    }
    if (p === '/api/suggest' && req.method === 'GET') return send(res, 200, { items: srch.suggest(String(Q.q || '').slice(0, 60)) }, undefined, { 'Cache-Control': 'public, max-age=120' });
    if (p === '/api/find/facets' && req.method === 'GET') return send(res, 200, fCached('facets', 300e3, () => srch.facets()), undefined, { 'Cache-Control': 'public, max-age=300' });
    // ---- التفاعلات ----
    if (p === '/api/reacts' && req.method === 'GET') return send(res, 200, soc.counts(String(Q.k || '').split(',')), undefined, { 'Cache-Control': 'no-cache' });
    if (p === '/api/react' && req.method === 'POST') {
      if (req.headers['x-mt'] !== '1') return send(res, 403, { error: 'طلب مرفوض' });
      const b = await readBody(req), r = soc.react(ip, String(b.k || ''), String(b.e || ''));
      return send(res, r.error ? 400 : 200, r);
    }
    if (p === '/api/hot' && req.method === 'GET') {
      const items = soc.hot().map(x => {
        const id = x.k.slice(2);
        if (x.k[0] === 'n') { const n = db.news.find(y => y.id === id); return n && { ...x, type: 'news', id, title: n.title, url: '/news/' + id }; }
        if (x.k[0] === 'm') { const m = hl.moment(id); return m && { ...x, type: 'moment', id, title: m.title, url: '/m/' + id }; }
        const k = db.kickClips?.[id]; return k && k.status === 'ready' && !k.hidden && { ...x, type: 'reel', id, title: k.title, url: '/r/' + id };
      }).filter(Boolean);
      return send(res, 200, { items }, undefined, { 'Cache-Control': 'public, max-age=30' });
    }
    // ---- الدعوات ----
    if (p.startsWith('/api/ref/') && req.method === 'POST') {
      if (req.headers['x-mt'] !== '1') return send(res, 403, { error: 'طلب مرفوض' });
      const b = await readBody(req);
      if (p === '/api/ref/register') { const r = soc.refRegister(ip, String(b.code || ''), String(b.key || ''), b.name); return send(res, r.error ? (r.code || 400) : 200, r); }
      if (p === '/api/ref/visit') return send(res, 200, soc.refVisit(ip, String(b.code || '')));
      if (p === '/api/ref/me') return send(res, 200, soc.refMe(String(b.code || ''), String(b.key || '')));
    }
    if (p === '/api/ref/top' && req.method === 'GET') return send(res, 200, { top: soc.top() }, undefined, { 'Cache-Control': 'public, max-age=30' });
    // ---- جديد من آخر زيارة ----
    if (p === '/api/since' && req.method === 'GET') {
      const t = Math.floor(+Q.t / 60e3) * 60e3;
      if (!(t > Date.now() - 60 * 864e5 && t < Date.now())) return send(res, 400, { error: 'وقت غلط' });
      return send(res, 200, sinceInfo(t), undefined, { 'Cache-Control': 'public, max-age=60' });
    }
    if (p === '/api/kickvods' && req.method === 'GET') return send(res, 200, kick.list(), undefined, { 'Cache-Control': 'public, max-age=60' });
    // ---- البوابة: موسوعة، تحدّي، مباشر، أخبار ----
    if (p.startsWith('/api/bf')) { const r = await bf.route(req, res, p, Q, ip, { send, readBody }); if (r !== false) return; }
    if (p.startsWith('/api/det')) { const r = await det.route(req, res, p, Q, ip, { send, readBody }); if (r !== false) return; }
    if (p.startsWith('/api/') && !p.startsWith('/api/admin/')) {
      const r = await portal.route(req, res, p, Q, ip, { send, readBody, likeKey });
      if (r !== false) return;
    }
    // ---- عام ----
    if (p === '/api/support' && req.method === 'GET') return send(res, 200, { url: db.settings.supportUrl || '' }, undefined, { 'Cache-Control': 'public, max-age=60' });
    if (p === '/api/meta' && req.method === 'GET') return send(res, 200, meta(), undefined, { 'Cache-Control': 'public, max-age=60' });
    if (p === '/api/videos' && req.method === 'GET') return send(res, 200, query(Q), undefined, { 'Cache-Control': 'public, max-age=60' });
    if (p.startsWith('/api/video/') && req.method === 'GET') {
      const v = db.videos[p.split('/')[3]];
      return v && !v.hidden ? send(res, 200, publicVideo(v)) : send(res, 404, { error: 'المقطع مو موجود' });
    }
    if (p === '/healthz') return send(res, 200, { ok: true });
    if (p.startsWith('/api/event/') && req.method === 'GET') {
      const e = db.events.find(x => x.id === p.split('/')[3] && x.published !== false);
      return e ? send(res, 200, eventFull(e)) : send(res, 404, { error: 'الحدث مو موجود' });
    }
    if (/^\/api\/year\/\d{4}$/.test(p) && req.method === 'GET') return send(res, 200, yearPage(p.slice(10)), undefined, { 'Cache-Control': 'public, max-age=120' });
    if (p.startsWith('/api/streamer/') && req.method === 'GET') {
      const id = p.split('/')[3];
      const vids = Object.values(db.videos).filter(v => !v.hidden && v.channelId === id);
      if (!vids.length) return send(res, 404, { error: 'القناة مو موجودة' });
      const byDate = [...vids].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
      const av = db.avatars[id];
      return send(res, 200, {
        id, title: vids[0].channelTitle, avatar: av && av !== '-' ? av : '', count: vids.length,
        views: vids.reduce((s, v) => s + v.views, 0), likes: vids.reduce((s, v) => s + (db.likes[v.id] || 0), 0),
        first: publicVideo(byDate[0]), last: publicVideo(byDate.at(-1)),
        top: [...vids].sort((a, b) => b.views - a.views).slice(0, 12).map(publicVideo),
        streams: vids.filter(v => v.duration >= STREAM_MIN).length, clips: vids.filter(v => v.duration && v.duration <= CLIP_MAX).length,
      }, undefined, { 'Cache-Control': 'public, max-age=60' });
    }
    if (p === '/api/vote' && req.method === 'POST') {
      if (req.headers['x-mt'] !== '1') return send(res, 403, { error: 'طلب مرفوض' });
      const { id } = await readBody(req);
      const w = currentWeek(); if (!w) return send(res, 400, { error: 'ما في تصويت هالأسبوع' });
      const wk = db.weekly[w.key];
      if (!wk.candidates.includes(id)) return send(res, 400, { error: 'المقطع مو من المرشحين' });
      const k = likeKey(ip, 'vote' + w.key), prev = wk.voters[k];
      if (prev === id) return send(res, 200, { ok: true, votes: wk.votes, mine: id });
      if (prev) wk.votes[prev] = Math.max(0, (wk.votes[prev] || 1) - 1);
      wk.voters[k] = id; wk.votes[id] = (wk.votes[id] || 0) + 1;
      save(); bust();
      return send(res, 200, { ok: true, votes: wk.votes, mine: id });
    }
    if (p.startsWith('/api/like/') && req.method === 'POST') {
      if (req.headers['x-mt'] !== '1') return send(res, 403, { error: 'طلب مرفوض' });
      const id = p.split('/')[3], v = db.videos[id];
      if (!v || v.hidden) return send(res, 404, { error: 'المقطع مو موجود' });
      const r = likeRate.get(ip) || { n: 0, day: dayKey() };
      if (r.day !== dayKey()) { r.n = 0; r.day = dayKey(); }
      if (++r.n > 300) return send(res, 429, { error: 'كثير، جرّب بكرة' });
      likeRate.set(ip, r);
      const { on } = await readBody(req), k = likeKey(ip, id);
      if (on && !db.likeKeys[k]) { db.likeKeys[k] = 1; db.likes[id] = (db.likes[id] || 0) + 1; }
      if (!on && db.likeKeys[k]) { delete db.likeKeys[k]; db.likes[id] = Math.max(0, (db.likes[id] || 1) - 1); }
      save(); bust();
      return send(res, 200, { likes: db.likes[id] || 0 });
    }

    // ---- اللوحة ----
    if (p === ADMIN_PATH) { res.writeHead(302, { Location: ADMIN_PATH + '/' }); return res.end(); }
    if (p === ADMIN_PATH + '/') return serveFile(res, ADM, 'index.html');
    if (p.startsWith(ADMIN_PATH + '/assets/')) return serveFile(res, ADM, p.slice((ADMIN_PATH + '/assets/').length));
    if (p === '/api/admin/login' && req.method === 'POST') {
      const f = fails.get(ip);
      if (f && f.until > Date.now()) { secLog('admin-locked-try', ip, 'يحاول وهو مقفول'); return send(res, 429, { error: 'محاولات كثيرة، جرّب بعد ربع ساعة' }); }
      const { password, user } = await readBody(req);
      // بدون اسم دخول = المالك (كلمة السر اللي في إعدادات السيرفر). باسم دخول = حساب من فريق الإدارة
      const who = user ? ops.login(user, password) : (ADMIN_PASSWORD && safeEq(password || '', ADMIN_PASSWORD) ? { id: 'owner', name: 'المالك', role: 'owner' } : null);
      if (!who) {
        const n = (f?.n || 0) + 1; fails.set(ip, { n, until: n >= 5 ? Date.now() + 15 * 60e3 : 0 });
        if (n >= 5) secLog('admin-lock', ip, 'انقفل ربع ساعة بعد ٥ محاولات غلط'); else if (n >= 2) secLog('admin-fail', ip, `كلمة سر غلط (${n})`);
        return send(res, 401, { error: 'كلمة السر غلط' });
      }
      fails.delete(ip); secLog('admin-login', ip, 'دخول ناجح للوحة التحكم' + (who.role === 'owner' ? '' : ` (${who.name})`));
      const t = crypto.randomBytes(32).toString('hex'); sessions.set(t, { exp: Date.now() + (who.role === 'owner' ? 7 : 1) * 864e5, who });
      if (sessions.size > 500) for (const [k, v] of sessions) if (v.exp < Date.now()) sessions.delete(k);
      const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
      return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': `mt_admin=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${secure}` });
    }
    if (p.startsWith('/api/admin/')) {
      const who = sessOf(req);
      if (!who) return send(res, 401, { error: 'سجّل دخول' });
      if (req.method !== 'GET' && req.headers['x-mt'] !== '1') return send(res, 403, { error: 'طلب مرفوض' });
      { const rt = p.slice('/api/admin/'.length), rr = rt === 'news-upload' || rt === 'news-vid' ? 'news-save' : rt;
        if (!ops.allowed(who, rr)) { if (!(who.role !== 'owner' && !ops.allowed(who, 'status'))) return send(res, 403, { error: 'ما عندك صلاحية لهالشي' }); sessions.delete(cookies(req).mt_admin); return send(res, 401, { error: 'سجّل دخول' }); } }
      ACTOR.name = who.name;
      // رفع فيديو خبر على أجزاء (الجسم ملف، مو JSON)
      if (p === '/api/admin/news-upload' && req.method === 'POST') return nv.upload(req, res, Q, send);
      if (p === '/api/admin/news-vid' && req.method === 'GET') return send(res, 200, nv.status(String(Q.id || '')) || { status: 'missing' });
      const body = req.method === 'GET' ? {} : await readBody(req);
      const route = p.slice('/api/admin/'.length);
      if (route === 'news-delete') { const n = db.news.find(x => x.id === body.id); if (n && n.file) nv.remove(n.file); }

      if (route === 'logout') { sessions.delete(cookies(req).mt_admin); return send(res, 200, { ok: true }, undefined, { 'Set-Cookie': 'mt_admin=; Path=/; Max-Age=0' }); }
      if (route === 'status') {
        const all = Object.values(db.videos);
        return send(res, 200, {
          hasKey: !!API_KEY, total: all.length, hidden: all.filter(v => v.hidden).length, pinned: all.filter(v => v.pinned).length,
          quotaUsed: quotaLeft() >= 0 ? db.quota.used : DAILY_BUDGET, quotaBudget: DAILY_BUDGET, running,
          lastFetch: db.state.lastFetch, lastError: db.state.lastError, backfill: db.state.backfill, backfillDone: db.state.backfillDone,
          backfillFrom: BACKFILL_FROM, settings: db.settings, characters: db.characters, factions: db.factions, log: db.state.log.slice(0, 25), everyMin: FETCH_EVERY_MIN,
        });
      }
      if (route === 'videos') return send(res, 200, query({ ...Q, admin: true }));
      if (route.startsWith('video/') && req.method === 'POST') {
        const v = db.videos[route.split('/')[1]]; if (!v) return send(res, 404, { error: 'ما لقيناه' });
        if ('hidden' in body) v.hidden = !!body.hidden;
        if ('pinned' in body) v.pinned = !!body.pinned;
        if (typeof body.title === 'string' && body.title.trim()) v.title = body.title.trim().slice(0, 200);
        save(); bust(); return send(res, 200, v);
      }
      if (route === 'ban-channel' && req.method === 'POST') {
        const cid = String(body.channelId || ''); if (!/^UC[\w-]{22}$/.test(cid)) return send(res, 400, { error: 'قناة غلط' });
        db.settings.banned = [...new Set([...(db.settings.banned || []), cid])];
        db.settings.channels = (db.settings.channels || []).filter(c => c.id !== cid);
        let n = 0; for (const [id, v] of Object.entries(db.videos)) if (v.channelId === cid && !v.pinned) { delete db.videos[id]; n++; }
        trustCache = null; save(); bust(); log(`حظر قناة: انشال ${n} مقطع`); return send(res, 200, { ok: true, removed: n });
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
      if (route === 'channel-remove' && req.method === 'POST') { db.settings.channels = db.settings.channels.filter(c => c.id !== body.id); db.settings.unapproved = [...new Set([...(db.settings.unapproved || []), String(body.id)])]; portal.clearCache(); save(); return send(res, 200, { ok: true }); }
      if (route === 'settings' && req.method === 'POST') {
        if (Array.isArray(body.terms)) db.settings.terms = body.terms.map(t => String(t).trim()).filter(Boolean).slice(0, 10);
        if (typeof body.match === 'string') { try { new RegExp(body.match, 'i'); db.settings.match = body.match; } catch { return send(res, 400, { error: 'كلمات الفلترة فيها خطأ' }); } }
        if (typeof body.siteName === 'string' && body.siteName.trim()) db.settings.siteName = body.siteName.trim().slice(0, 60);
        if (typeof body.tagline === 'string') db.settings.tagline = body.tagline.trim().slice(0, 140);
        save(); return send(res, 200, { ok: true, settings: db.settings });
      }
      if (route === 'fetch' && req.method === 'POST') { runFetch('يدوي'); return send(res, 200, { ok: true, msg: 'بدأ الجمع' }); }
      if (route === 'events' && req.method === 'GET') return send(res, 200, { events: [...db.events].sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(e => ({ ...e, videos: (e.videoIds || []).map(id => db.videos[id]).filter(Boolean).map(publicVideo) })) });
      if (route === 'event' && req.method === 'POST') {
        const title = String(body.title || '').trim().slice(0, 120);
        if (!title) return send(res, 400, { error: 'اكتب اسم الحدث' });
        const date = /^\d{4}-\d{2}-\d{2}$/.test(body.date || '') ? body.date : dayKey();
        const ids = [...new Set((Array.isArray(body.videoIds) ? body.videoIds : []).filter(id => /^[\w-]{11}$/.test(id)))].slice(0, 200);
        const missing = ids.filter(id => !db.videos[id]);
        if (missing.length) await storeIds(missing, 'manual', { force: true });
        const videoIds = ids.filter(id => db.videos[id]);
        let e = db.events.find(x => x.id === body.id);
        if (!e) { e = { id: crypto.randomBytes(5).toString('hex'), createdAt: Date.now() }; db.events.push(e); }
        Object.assign(e, { title, date, desc: String(body.desc || '').trim().slice(0, 1500), videoIds, cover: videoIds.includes(body.cover) ? body.cover : videoIds[0] || '' });
        save(); bust(); return send(res, 200, { ok: true, event: e });
      }
      if (route === 'event-delete' && req.method === 'POST') { db.events = db.events.filter(e => e.id !== body.id); save(); bust(); return send(res, 200, { ok: true }); }
      if (route === 'characters' && req.method === 'POST') {
        if (!Array.isArray(body.list)) return send(res, 400, { error: 'بيانات غلط' });
        db.characters = body.list.map(c => ({ name: String(c.name || '').trim().slice(0, 60), aliases: String(c.aliases || c.name || '').split(/[,،]/).map(a => a.trim()).filter(Boolean).slice(0, 10) }))
          .filter(c => c.name).slice(0, 60).map((c, i) => ({ id: 'c' + (i + 1), ...c, aliases: c.aliases.length ? c.aliases : [c.name] }));
        save(); bust(); return send(res, 200, { ok: true, characters: db.characters });
      }
      if (route === 'factions' && req.method === 'POST') {
        if (!Array.isArray(body.list)) return send(res, 400, { error: 'بيانات غلط' });
        db.factions = body.list.map(c => ({ name: String(c.name || '').trim().slice(0, 60), aliases: String(c.aliases || c.name || '').split(/[,،]/).map(a => a.trim()).filter(Boolean).slice(0, 10) }))
          .filter(c => c.name).slice(0, 60).map((c, i) => ({ id: 'f' + (i + 1), ...c, aliases: c.aliases.length ? c.aliases : [c.name] }));
        save(); bust(); return send(res, 200, { ok: true, factions: db.factions });
      }
      { const r = portal.admin(route, body, res, send); if (r !== false) return; }
      { const r = det.admin(route, body, res, send); if (r !== false) return; }
      { const r = bf.admin(route, body, res, send); if (r !== false) return; }
      { const r = sec.admin(route, body, send, res); if (r !== false) { if (/^sector-(save|delete)$/.test(route)) syncPromos(); return; } }
      { const r = ar.admin(route, body, send, res); if (r !== false) return; }
      { const r = ins.admin(route, body, send, res); if (r !== false) return; }
      { const r = tr.admin(route, body, send, res); if (r !== false) return; }
      { const r = ops.admin(route, body, send, res, who); if (r !== false) return; }
      { const r = evx.admin(route, body, send, res); if (r !== false) return; }
      { const r = strm.admin(route, body, send, res); if (r !== false) return; }
      { const r = dupM.admin(route, body, send, res); if (r !== false) return; }
      { const r = teamsM.admin(route, body, send, res); if (r !== false) return; }
      { const r = muM.admin(route, body, send, res); if (r !== false) return; }
      { const r = ingM.admin(route, body); if (r) return send(res, r.error ? 400 : 200, r, undefined, { 'Cache-Control': 'no-store' }); }
      { const r = toolsM.admin(route, body); if (r) return send(res, r.error ? 400 : 200, r, undefined, { 'Cache-Control': 'no-store' }); }
      { const r = wM.admin(route, body, send, res); if (r !== false) return; }
      if (route === 'kick-status') return send(res, 200, { ...kick.status(), pushSubs: push.count() });
      if (route === 'push-test' && req.method === 'POST') { const n = await push.broadcast({ title: '🔔 تجربة من البلدة الغامضة', body: 'التنبيهات شغّالة', url: '/live', tag: 'test' }); return send(res, 200, { ok: true, sent: n }); }
      if (route === 'support' && req.method === 'POST') {
        let u = String(body.url || '').trim().replace(/^http:\/\//i, 'https://');
        if (u && !/^https:\/\//i.test(u)) u = 'https://' + u;
        u = u.replace(/\/+$/, '');
        if (u && !/^https:\/\/(www\.)?ko-fi\.com\/[\w-]{2,60}$/i.test(u)) return send(res, 400, { error: 'الرابط لازم يكون رابط صفحتك في Ko-fi، مثل ko-fi.com/ghamida' });
        db.settings.supportUrl = u; save(); return send(res, 200, { ok: true, url: u });
      }
      if (route === 'stats') return send(res, 200, stats.report());
      if (route === 'security') return send(res, 200, { log: db.secLog.slice(0, 100) });
      if (route === 'security-clear') { db.secLog = []; save(); return send(res, 200, { ok: true }); }
      if (route === 'kclip-status') return send(res, 200, kclips.status());
      // ---- قناة البلدة على كيك ----
      if (route === 'ch-status') return send(res, 200, ch.status());
      if (route === 'ch-setup' && req.method === 'POST') { const r = ch.setup(body); return send(res, r.error ? 400 : 200, r); }
      if (route === 'ch-toggle' && req.method === 'POST') { const r = ch.toggle(!!body.on); return send(res, r.error ? 400 : 200, r); }
      if (route === 'ch-preview' && req.method === 'GET') {
        const f = await ch.preview(); if (!f) return send(res, 500, { error: 'ما قدرت أسوي صورة التجربة' });
        res.writeHead(200, { ...SEC, 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' }); return fs.createReadStream(f).pipe(res);
      }
      if (route === 'refs') return send(res, 200, { list: soc.adminList() });
      if (route === 'ref-hide' && req.method === 'POST') return send(res, soc.adminHide(String(body.code || ''), body.hide) ? 200 : 404, { ok: true });
      // ---- اللقطات التلقائية ----
      if (route.startsWith('hl-file/') && (req.method === 'GET' || req.method === 'HEAD')) return hl.serve(req, res, route.slice(8), SEC);
      if (route === 'hl-status') return send(res, 200, hl.status(db.kickLive?.items || []));
      if (route === 'hl-toggle' && req.method === 'POST') { db.settings.hlOn = !!body.on; save(); return send(res, 200, { ok: true }); }
      if (route === 'hl-publish' && req.method === 'POST') { const r = hl.publish(String(body.id || ''), body.title); return send(res, r.error ? (r.code || 400) : 200, r); }
      if (route === 'hl-moment-publish' && req.method === 'POST') { const r = hl.publishMoment(String(body.id || ''), Array.isArray(body.ids) ? body.ids.map(String) : [], body.title); return send(res, r.error ? (r.code || 400) : 200, r); }
      if (route === 'hl-moment-create' && req.method === 'POST') { const r = hl.createMoment(body.title, body.angles, body.synced); return send(res, r.error ? 400 : 200, r); }
      if (route === 'hl-reels' && req.method === 'GET') return send(res, 200, { items: Object.values(db.kickClips || {}).filter(k => k.status === 'ready' && !k.hidden).sort((a, b) => (b.created || '').localeCompare(a.created || '')).slice(0, 120).map(k => ({ id: k.id, title: k.title, name: k.name, created: k.created, duration: k.duration })) });
      if (route === 'hl-moment-reject' && req.method === 'POST') { const r = hl.rejectMoment(String(body.id || '')); return send(res, r.error ? (r.code || 400) : 200, r); }
      if (route === 'hl-reject' && req.method === 'POST') { const r = hl.reject(String(body.id || '')); return send(res, r.error ? (r.code || 400) : 200, r); }
      if (route === 'hl-record' && req.method === 'POST') {
        const k = (db.kickLive?.items || []).find(x => x.slug === String(body.slug || ''));
        if (!k) return send(res, 404, { error: 'هذا الستريمر مو باث الحين' });
        const r = body.all ? await hl.recordMoment(k, db.kickLive?.items || [], hlPb, 'لحظة يدوية من اللوحة', true) : await hl.record(k, hlPb[k.slug], 'تسجيل يدوي من اللوحة', true);
        return send(res, r.error ? 400 : 200, r);
      }
      if (route === 'kclip-run' && req.method === 'POST') { kclips.tick(); return send(res, 200, { ok: true }); }
      if (route === 'kclip-remove' && req.method === 'POST') return send(res, kclips.remove(String(body.id || '')) ? 200 : 404, { ok: true });
      if (route === 'clips') return send(res, 200, clips.admin());
      if (route === 'clip-remove' && req.method === 'POST') return send(res, clips.remove(String(body.id || '')) ? 200 : 404, { ok: true });
      if (route === 'kick-run' && req.method === 'POST') { kick.tick(); return send(res, 200, { ok: true }); }
      if (route === 'kick-remove' && req.method === 'POST') return send(res, kick.remove(String(body.uuid || '')) ? 200 : 404, { ok: true });
      if (route === 'backfill-restart' && req.method === 'POST') { db.state.backfill = null; db.state.backfillDone = false; save(); return send(res, 200, { ok: true }); }
      return send(res, 404, { error: 'مو موجود' });
    }

    // ---- ملفات الموقع ----
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'مرفوض' });
    if (/^\/(wiki|quiz|live|news|versus|timeline|streamers|streamer|kick|reels|k|multi|cases|radar|watch|search|memory|detective|blackfiles|sections|play|sectors|dostour|p|puzzle|id|match|badges|invite|theme|influence|me|studio|privacy|xp|terms|history|streams|observatory|now|world|tools|today)(\/[\w-]{1,30}(\/\d{4})?)?$/.test(p)) return seoPage(req, res, p);
    if (p === '/') return seoPage(req, res, p);
    if (/^\/e\/[a-f0-9]{10}$/.test(p)) return seoPage(req, res, p);
    if (/^\/v\/[\w-]{11}$/.test(p) || /^\/s\/UC[\w-]{22}$/.test(p)) return serveFile(res, PUB, 'index.html');
    return serveFile(res, PUB, p.slice(1), u.searchParams.has('v') || /^\/fonts\/.+\.woff2$/.test(p) ? 'public, max-age=31536000, immutable' : /\.(jpe?g|png|webp|svg|woff2?)$/.test(p) ? 'public, max-age=86400' : 'public, max-age=3600');
  } catch (e) {
    console.error(e);
    // رسايلنا العربية تطلع للمستخدم، أما أخطاء النظام (مسارات ملفات وتفاصيل داخلية) ما تبين لأحد
    const m = String(e.message || ''); send(res, 500, { error: /[\u0600-\u06FF]/.test(m) ? m : 'صار خطأ، جرّب مرة ثانية' });
  }
});

server.listen(PORT, () => {
  console.log(`أرشيف مستري تاون شغّال على المنفذ ${PORT} — اللوحة على ${ADMIN_PATH}`);
  if (!ADMIN_PASSWORD) console.log('تنبيه: ما في ADMIN_PASSWORD، اللوحة مقفلة');
  setTimeout(() => runFetch('تشغيل'), 5000);
  setInterval(() => runFetch('تلقائي'), FETCH_EVERY_MIN * 60e3);
  setTimeout(checkLive, 20e3);
  setInterval(checkLive, 60 * 60e3);
});
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { if (!RESTORING) { try { fs.writeFileSync(DB_FILE, JSON.stringify(db)); } catch {} } process.exit(0); });
