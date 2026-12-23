// قسم «أدوات»: أدوات عامة تجيب زوار من برا ميستري، وكل أرقامها حقيقية من مصدرها الرسمي
// 1) فحص سيرفر FiveM + أكبر السيرفرات العربية (من قائمة Cfx.re الرسمية)
// 2) إحصائيات أي ستريمر كيك (من كيك نفسه)
// 3) مين يبث الحين من العرب في كيك
// 4) مولّد شخصية RP (في المتصفح، ما يحتاج سيرفر)
// 5) كاشف التسريب: الإيميل (XposedOrNot) وكلمة المرور (Pwned Passwords بطريقة ما ترسل الكلمة نفسها)
'use strict';
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

module.exports = function tools({ db, log, DATA_DIR, push }) {
  // ملفات منفصلة عن قاعدة البيانات (عشان ما تكبر db.json)
  const FILE = n => DATA_DIR ? path.join(DATA_DIR, n) : null;
  const load = (n, d) => { try { const f = FILE(n); return f && fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d; } catch { return d; } };
  const store = (n, v) => { try { const f = FILE(n); if (!f) return; fs.writeFileSync(f + '.tmp', JSON.stringify(v)); fs.renameSync(f + '.tmp', f); } catch (e) { log?.('أدوات: ما قدرت أحفظ ' + n + ': ' + e.message); } };

  const UA = 'Mozilla/5.0 (compatible; GhamidaTools/1.0; +https://ghamida.my)';
  const cache = new Map();   // مفتاح ← { t, v }
  const inflight = new Map();
  async function cached(key, ms, fn) {
    const c = cache.get(key);
    if (c && Date.now() - c.t < ms) return c.v;
    if (inflight.has(key)) return inflight.get(key);
    const p = (async () => { try { const v = await fn(); cache.set(key, { t: Date.now(), v }); if (cache.size > 3000) cache.delete(cache.keys().next().value); return v; } finally { inflight.delete(key); } })();
    inflight.set(key, p); return p;
  }
  // حد لكل زائر: عشان ما أحد يستهلك المصادر المجانية
  const hits = new Map();
  function limited(ip, kind, max, perMs = 60e3) {
    const k = kind + ':' + ip, now = Date.now(), a = (hits.get(k) || []).filter(t => now - t < perMs);
    a.push(now); hits.set(k, a);
    if (hits.size > 20000) hits.clear();
    return a.length > max;
  }
  async function fetchJSON(url, { timeout = 15e3, headers = {} } = {}) {
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(timeout) });
    return { status: r.status, body: r.status === 204 ? null : await r.text() };
  }
  // كيك يحجب الطلبات العادية، فنطلب كأننا متصفح كروم (نفس طريقة أرشيف كيك)
  function kickJSON(url) {
    return new Promise((ok, bad) => {
      const py = 'import sys\nfrom curl_cffi import requests\nr=requests.get(sys.argv[1],impersonate="chrome",timeout=25)\nprint(r.status_code)\nprint(r.text)';
      const p = spawn('python3', ['-c', py, url], { stdio: ['ignore', 'pipe', 'pipe'] });
      let out = ''; p.stdout.on('data', d => { out += d; if (out.length > 8e6) p.kill(); });
      const t = setTimeout(() => { p.kill('SIGKILL'); bad(new Error('كيك تأخر بالرد')); }, 35e3);
      p.on('error', e => { clearTimeout(t); bad(e); });
      p.on('close', () => {
        clearTimeout(t);
        const i = out.indexOf('\n'), code = +out.slice(0, i);
        if (code === 404) return ok(null);
        if (code !== 200) return bad(new Error('كيك رد برقم ' + (code || '؟')));
        try { ok(JSON.parse(out.slice(i + 1))); } catch { bad(new Error('رد كيك مو مفهوم')); }
      });
    });
  }
  const clean = s => String(s || '').replace(/\^[0-9]/g, '').replace(/~[a-z]~/gi, '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
  const safeUrl = (u, hosts) => { try { const x = new URL(String(u)); return x.protocol === 'https:' && hosts.test(x.hostname) ? x.href : ''; } catch { return ''; } };
  const isArab = s => /[\u0600-\u06FF]/.test(s);

  // ================= 1) FiveM =================
  const CFX = 'https://frontend.cfx-services.net/api/servers';
  const ICON_HOST = /^(cfx-server-metadata\.cfx-services\.net|servers-live\.fivem\.net)$/;
  function cfxCode(q) {
    q = String(q || '').trim();
    const m = q.match(/cfx\.re\/join\/([a-z0-9]{4,8})/i) || q.match(/^([a-z0-9]{4,8})$/i);
    return m ? m[1].toLowerCase() : '';
  }
  function shapeServer(code, d, lastSeen) {
    const v = d.vars || {};
    const seen = lastSeen ? Date.parse(lastSeen) : 0;
    return {
      code, name: clean(v.sv_projectName || d.hostname).slice(0, 120), host: clean(d.hostname).slice(0, 200),
      desc: clean(v.sv_projectDesc).slice(0, 300), clients: +d.clients || 0, max: +(d.sv_maxclients || d.svMaxclients || v.sv_maxClients) || 0,
      locale: String(v.locale || '').slice(0, 10), tags: String(v.tags || '').split(',').map(t => t.trim()).filter(Boolean).slice(0, 10),
      discord: safeUrl(v.discord_link || v.Discord || '', /^(discord\.gg|discord\.com|www\.discord\.com)$/),
      icon: safeUrl(v.icon_url, ICON_HOST), banner: safeUrl(v.banner_detail, ICON_HOST),
      peak: +v.peak_players || 0, upvotes: +d.upvotePower || 0, resources: Array.isArray(d.resources) ? d.resources.length : 0,
      game: v.gamename === 'rdr3' ? 'RedM' : 'FiveM', onesync: v.onesync_enabled === 'true',
      online: seen ? Date.now() - seen < 15 * 60e3 : (+d.clients >= 0), lastSeen: lastSeen || null,
      join: 'https://cfx.re/join/' + code,
    };
  }
  async function fivemServer(q) {
    const code = cfxCode(q);
    if (!code) return { error: 'اكتب كود السيرفر (٦ حروف) أو رابط cfx.re/join/...', status: 400 };
    return cached('fm:' + code, 60e3, async () => {
      const r = await fetchJSON(`${CFX}/single/${code}`);
      if (r.status === 404 || /not found/i.test(r.body || '')) return { error: 'ما لقينا سيرفر بهذا الكود. تأكد منه، أو يمكن السيرفر مقفل الحين.', status: 404 };
      if (r.status !== 200) throw new Error('قائمة FiveM ما ردّت (' + r.status + ')');
      const j = JSON.parse(r.body);
      if (!j?.Data) return { error: 'ما لقينا سيرفر بهذا الكود', status: 404 };
      H.look[code] = Date.now();   // من الحين نسجّل هالسيرفر أسبوع
      return { server: shapeServer(code, j.Data, j.Data.lastSeen), at: new Date().toISOString() };
    });
  }

  // قراءة قائمة السيرفرات الكاملة (protobuf) وتصفية العربية
  function pbFields(buf, start, end, want) {
    const out = {}; let i = start;
    const varint = () => { let x = 0, s = 0, b; do { b = buf[i++]; x += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80 && i < end); return x; };
    while (i < end) {
      const key = varint(), f = Math.floor(key / 8), wt = key & 7;
      if (wt === 0) { const v = varint(); if (want[f]) out[f] = v; }
      else if (wt === 2) { const len = varint(), s = i; i += len; if (i > end) break; if (want[f] === 'm') (out[f] ||= []).push([s, i]); else if (want[f]) out[f] = [s, i]; }
      else if (wt === 1) i += 8; else if (wt === 5) i += 4; else break;
    }
    return out;
  }
  const str = (buf, r) => r ? buf.toString('utf8', r[0], r[1]) : '';
  function decodeServer(buf, s, e) {
    const top = pbFields(buf, s, e, { 1: 's', 2: 's' });
    if (!top[1] || !top[2]) return null;
    const code = str(buf, top[1]);
    const d = pbFields(buf, top[2][0], top[2][1], { 1: 1, 2: 1, 4: 's', 12: 'm', 17: 1 });
    const vars = {};
    for (const [a, b] of d[12] || []) { const kv = pbFields(buf, a, b, { 1: 's', 2: 's' }); const k = str(buf, kv[1]); if (/^(locale|sv_projectName|sv_projectDesc|icon_url|tags|discord_link|gamename)$/.test(k)) vars[k] = str(buf, kv[2]); }
    return { code, clients: d[2] || 0, max: d[1] || 0, hostname: str(buf, d[4]), upvotes: d[17] || 0, vars };
  }
  // ---- سجل السيرفرات: متوسط اللاعبين لكل ساعة (١٤ يوم) + أعلى رقم + ترتيب كل ساعة (٣ أيام) ----
  const H = load('fivem-hist.json', { servers: {}, ranks: [], up: {} });
  H.servers ||= {}; H.ranks ||= []; H.up ||= {}; H.look ||= {};
  const hourKey = t => new Date(t).toISOString().slice(0, 13);   // UTC
  function record(keep, seenNow, watch) {
    const now = Date.now(), hk = hourKey(now);
    const track = keep.slice(0, 400);
    for (const sv of seenNow.values()) if (!track.includes(sv)) track.push(sv);
    for (const sv of track) {
      const r = H.servers[sv.code] ||= { h: {} };
      r.n = clean(sv.vars.sv_projectName || sv.hostname).slice(0, 100); r.i = safeUrl(sv.vars.icon_url, ICON_HOST); r.g = sv.vars.gamename === 'rdr3' ? 'RedM' : 'FiveM'; r.m = sv.max;
      const b = r.h[hk] ||= [0, 0]; b[0] += sv.clients; b[1]++;
      if (!r.pk || sv.clients > r.pk[0]) r.pk = [sv.clients, new Date(now).toISOString()];
      r.seen = new Date(now).toISOString();
    }
    // نحذف الساعات الأقدم من ١٤ يوم، والسيرفرات اللي ما ظهرت ٣٠ يوم
    const cut = hourKey(now - 14 * 864e5);
    for (const [code, r] of Object.entries(H.servers)) {
      for (const k of Object.keys(r.h)) if (k < cut) delete r.h[k];
      if (Date.parse(r.seen || 0) < now - 30 * 864e5) delete H.servers[code];
    }
    // ترتيب كل ساعة (أول ٢٠٠)
    if (!H.ranks.length || H.ranks.at(-1).t.slice(0, 13) !== hk) H.ranks.push({ t: new Date(now).toISOString(), top: keep.slice(0, 200).map(s => s.code) });
    else H.ranks[H.ranks.length - 1] = { t: H.ranks.at(-1).t, top: keep.slice(0, 200).map(s => s.code) };
    H.ranks = H.ranks.filter(r => Date.parse(r.t) > now - 3 * 864e5);
    // تنبيه «السيرفر فتح»: كان طافي (ما ظهر في القائمة ٣٠ دقيقة أو أكثر) ورجع
    for (const code of watch) {
      const sv = seenNow.get(code), st = H.up[code] ||= { on: null, since: null };
      if (sv && st.on === false && Date.now() - Date.parse(st.since) >= 30 * 60e3) onBack(code, sv);
      if (sv && st.on !== true) { st.on = true; st.since = new Date(now).toISOString(); }
      if (!sv && st.on !== false) { st.on = false; st.since = new Date(now).toISOString(); }
    }
    for (const code of Object.keys(H.up)) if (!watch.has(code)) delete H.up[code];
    store('fivem-hist.json', H);
  }
  function rankAgo(hours) {
    const target = Date.now() - hours * 3600e3;
    let best = null; for (const r of H.ranks) if (Date.parse(r.t) <= target + 30 * 60e3) best = r;
    if (!best || Date.now() - Date.parse(best.t) < (hours - 3) * 3600e3) return null;
    return Object.fromEntries(best.top.map((c, i) => [c, i + 1]));
  }
  function fivemHist(q) {
    const code = cfxCode(q); const r = code && H.servers[code];
    if (!r) return { error: 'بدأنا نسجّل هالسيرفر من الحين. ارجع بعد ساعات وتلقى سجل اللاعبين، وبعد يوم تلقى أوقات الزحمة.', status: 404 };
    const hours = Object.entries(r.h).sort((a, b) => a[0].localeCompare(b[0])).map(([k, [sum, n]]) => [k + ':00:00Z', Math.round(sum / n)]);
    return { code, name: r.n, icon: r.i, game: r.g, max: r.m || 0, peak: r.pk ? { clients: r.pk[0], at: r.pk[1] } : null, hours, since: hours[0]?.[0] || null };
  }
  // المتابَعين (من أجهزة فعّلت التنبيه)
  const followedCodes = () => [...new Set((db.push?.subs || []).flatMap(x => x.fivem || []))].slice(0, 500);
  function onBack(code, sv) {
    const name = clean(sv.vars.sv_projectName || sv.hostname).slice(0, 60) || code;
    push?.sendWhere(x => (x.fivem || []).includes(code), { title: '🟢 السيرفر فتح!', body: `${name} رجع يشتغل الحين · ${sv.clients} لاعب`, url: '/tools/fivem?q=' + code, tag: 'fm-' + code }).catch(() => {});
    log?.(`أدوات: سيرفر ${name} رجع يشتغل، نبهنا المتابعين`);
  }
  function setFollow(endpoint, codes) {
    const x = (db.push?.subs || []).find(y => y.endpoint === endpoint); if (!x) return false;
    x.fivem = [...new Set((codes || []).map(c => cfxCode(c)).filter(Boolean))].slice(0, 20);
    return true;
  }
  let arab = { at: null, servers: [], totalPlayers: 0, totalServers: 0, scanned: 0 }, arabBusy = false;
  async function scanArab() {
    if (arabBusy) return; arabBusy = true;
    const keep = []; let scanned = 0;
    const watch = new Set(followedCodes()), seenNow = new Map();
    const looked = new Set(Object.entries(H.look).filter(([, t]) => Date.now() - t < 7 * 864e5).map(([c]) => c).slice(-300));
    for (const c of Object.keys(H.look)) if (!looked.has(c)) delete H.look[c];
    try {
      const r = await fetch(`${CFX}/streamRedir/`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(120e3) });
      if (!r.ok || !r.body) throw new Error('قائمة FiveM ما ردّت (' + r.status + ')');
      let buf = Buffer.alloc(0), mode = null;
      const take = () => {
        let off = 0;
        for (;;) {
          if (buf.length - off < 5) break;
          if (!mode) mode = buf[off + 4] === 0x0a ? 'u32' : 'var';
          let len, hdr;
          if (mode === 'u32') { len = buf.readUInt32LE(off); hdr = 4; }
          else { len = 0; let sft = 0, j = off, b; do { b = buf[j++]; len += (b & 0x7f) * 2 ** sft; sft += 7; } while (b & 0x80 && j < buf.length); hdr = j - off; }
          if (len > 4e6) throw new Error('شكل القائمة تغيّر');
          if (buf.length - off < hdr + len) break;
          const sv = decodeServer(buf, off + hdr, off + hdr + len); scanned++;
          if (sv && (watch.has(sv.code) || looked.has(sv.code))) seenNow.set(sv.code, sv);
          if (sv && (/^ar(-|$)/i.test(sv.vars.locale || '') || isArab(sv.hostname + ' ' + (sv.vars.sv_projectName || '')))) keep.push(sv);
          off += hdr + len;
        }
        if (off) buf = buf.subarray(off);
      };
      for await (const chunk of r.body) { buf = buf.length ? Buffer.concat([buf, chunk]) : Buffer.from(chunk); take(); }
      if (scanned < 100) throw new Error('القائمة جات ناقصة');
      keep.sort((a, b) => b.clients - a.clients);
      record(keep, seenNow, watch);
      arab = {
        at: new Date().toISOString(), scanned, totalServers: keep.length, totalPlayers: keep.reduce((n, s) => n + s.clients, 0),
        servers: keep.slice(0, 60).map((s, i) => ({ code: s.code, name: clean(s.vars.sv_projectName || s.hostname).slice(0, 100), clients: s.clients, max: s.max, upvotes: s.upvotes, rank: i + 1,
          locale: s.vars.locale || '', icon: safeUrl(s.vars.icon_url, ICON_HOST), game: s.vars.gamename === 'rdr3' ? 'RedM' : 'FiveM' })),
      };
    } catch (e) { log?.('أدوات FiveM: ' + e.message); }
    finally { arabBusy = false; }
  }
  setTimeout(scanArab, 45e3);
  setInterval(scanArab, 15 * 60e3);

  // ================= 2) ستريمر كيك =================
  const MT = /(^|[^a-z])(mt|mtrp|mtrd)([^a-z]|$)|ميستري|مستري|mystery\s*town/i;
  async function kickStreamer(slugIn, extra) {
    const slug = String(slugIn || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?kick\.com\//i, '').split(/[/?#]/)[0].toLowerCase();
    if (!/^[a-z0-9_-]{2,30}$/.test(slug)) return { error: 'اكتب اسم القناة في كيك (مثل majah92) أو رابطها', status: 400 };
    return cached('ks:' + slug, 3 * 60e3, async () => {
      const c = await kickJSON(`https://kick.com/api/v2/channels/${slug}`);
      if (!c || !c.slug) return { error: 'ما لقينا قناة بهذا الاسم في كيك', status: 404 };
      let vids = [];
      try { const v = await kickJSON(`https://kick.com/api/v2/channels/${slug}/videos`); vids = Array.isArray(v) ? v : []; } catch {}
      const ls = c.livestream;
      const past = vids.slice(0, 30).map(v => ({ title: clean(v.session_title).slice(0, 140), date: v.start_time || v.created_at || null, duration: Math.round((v.duration || 0) / 1000), views: +v.views || +v.viewer_count || 0, category: v.categories?.[0]?.name || '' }));
      const totalSec = past.reduce((n, v) => n + v.duration, 0);
      const cats = {}; for (const v of past) if (v.category) cats[v.category] = (cats[v.category] || 0) + 1;
      const u = c.user || {};
      const social = {};
      for (const k of ['instagram', 'twitter', 'youtube', 'tiktok', 'discord']) { const x = String(u[k] || '').trim().replace(/^@/, ''); if (x && x.length < 80 && !/\s/.test(x)) social[k] = x; }
      return {
        at: new Date().toISOString(),
        sched: vids.slice(0, 100).map(v => [v.start_time || v.created_at || null, Math.round((v.duration || 0) / 1000)]).filter(x => x[0] && x[1] > 0),
        channel: {
          slug: c.slug, name: clean(u.username || c.slug), verified: !!c.verified, bio: clean(u.bio).slice(0, 400),
          pic: safeUrl(u.profile_pic, /^files\.kick\.com$/), followers: +c.followers_count || 0, banned: !!c.is_banned,
          created: c.chatroom?.created_at || null, social,
          live: ls && ls.is_live !== false ? { title: clean(ls.session_title).slice(0, 160), viewers: +ls.viewer_count || 0, since: ls.start_time || ls.created_at || null, category: ls.categories?.[0]?.name || '', lang: ls.language || '' } : null,
          recent: (c.recent_categories || []).slice(0, 5).map(x => x.name).filter(Boolean),
        },
        streams: {
          count: past.length, hours: Math.round(totalSec / 360) / 10, avgHours: past.length ? Math.round(totalSec / past.length / 360) / 10 : 0,
          mt: past.filter(v => MT.test(v.title)).length, topCategories: Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n, k]) => ({ name: n, count: k })),
          list: past.slice(0, 10),
        },
        mystery: extra ? extra(c.slug) : null,
      };
    });
  }

  // ================= 3) العرب اللي يبثون الحين في كيك =================
  let arabLive = { at: null, items: [] }, liveBusy = null;
  async function scanArabLive() {
    const items = new Map();
    for (let page = 1; page <= 15; page++) {
      const r = await kickJSON(`https://kick.com/stream/livestreams/ar?page=${page}&limit=100&sort=desc`);
      const list = Array.isArray(r?.data) ? r.data : [];
      for (const ls of list) {
        if (ls.is_live === false || !/arab/i.test(ls.language || '')) continue;
        if (/slots|casino|gambl/i.test(ls.categories?.[0]?.name || '')) continue; // بثوث القمار ما نعرضها
        const ch = ls.channel || {}, slug = String(ch.slug || '').toLowerCase();
        if (!slug || items.has(slug)) continue;
        items.set(slug, { slug, name: clean(ch.user?.username || slug).slice(0, 40), title: clean(ls.session_title).slice(0, 140), viewers: +ls.viewer_count || 0,
          since: ls.start_time || ls.created_at || null, category: ls.categories?.[0]?.name || 'بدون تصنيف', mature: !!ls.is_mature,
          pic: safeUrl(ch.user?.profilepic, /^files\.kick\.com$/), thumb: safeUrl(ls.thumbnail?.src, /^(images|web)\.kick\.com$/) });
      }
      if (!list.length || (list.at(-1)?.viewer_count || 0) < 30) break;
    }
    const all = [...items.values()].sort((a, b) => b.viewers - a.viewers);
    if (!all.length) throw new Error('كيك ما رجّع بثوث');
    arabLive = { at: new Date().toISOString(), items: all.slice(0, 200), total: all.length, viewers: all.reduce((n, x) => n + x.viewers, 0) };
    weekAdd(all);
  }
  // ---- الترتيب الأسبوعي: كل ١٠ دقايق نضيف دقايق البث ومشاهديه لكل ستريمر ولعبة ----
  const W = load('kick-week.json', { weeks: {}, last: null, since: null });
  W.weeks ||= {};
  // الأسبوع يبدأ السبت ٠٠:٠٠ بتوقيت مكة (UTC+3)
  function weekOf(t) {
    const d = new Date(t + 3 * 3600e3); const day = (d.getUTCDay() + 1) % 7; // السبت = 0
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day)).toISOString().slice(0, 10);   // تاريخ السبت بتوقيت مكة
  }
  function weekAdd(all) {
    const now = Date.now();
    const mins = W.last ? Math.min(15, Math.max(1, (now - Date.parse(W.last)) / 60e3)) : 10;
    W.last = new Date(now).toISOString(); W.since ||= W.last;
    const wk = W.weeks[weekOf(now)] ||= { s: {}, c: {} };
    for (const x of all) {
      const r = wk.s[x.slug] ||= { n: x.name, m: 0, v: 0, pk: 0, p: x.pic, c: {} };
      r.n = x.name; if (x.pic) r.p = x.pic;
      r.m += mins; r.v += x.viewers * mins; r.pk = Math.max(r.pk, x.viewers); r.c[x.category] = (r.c[x.category] || 0) + mins;
      const c = wk.c[x.category] ||= { v: 0, m: 0, ch: {} };
      c.v += x.viewers * mins; c.m += mins; c.ch[x.slug] = 1;
    }
    // نخلي آخر ٦ أسابيع بس، ونشيل الصغار من الأسابيع القديمة
    const keys = Object.keys(W.weeks).sort(); while (keys.length > 6) delete W.weeks[keys.shift()];
    store('kick-week.json', W);
  }
  function kickTop(which) {
    const keys = Object.keys(W.weeks).sort();
    const key = which === 'prev' ? keys.at(-2) : keys.at(-1);
    const wk = key && W.weeks[key];
    if (!wk) return { week: null, streamers: [], games: [], since: W.since };
    const streamers = Object.entries(wk.s).map(([slug, r]) => ({ slug, name: r.n, pic: r.p || '', hours: Math.round(r.m / 6) / 10, watch: Math.round(r.v / 60), avg: r.m ? Math.round(r.v / r.m) : 0, peak: r.pk,
      game: Object.entries(r.c).sort((a, b) => b[1] - a[1])[0]?.[0] || '' }));
    const all = streamers.length;
    streamers.splice(0, streamers.length, ...streamers.filter(x => x.hours >= 0.5));
    const games = Object.entries(wk.c).map(([name, c]) => ({ name, watch: Math.round(c.v / 60), hours: Math.round(c.m / 6) / 10, channels: Object.keys(c.ch).length })).sort((a, b) => b.watch - a.watch).slice(0, 15);
    return {
      week: key, end: new Date(Date.parse(key + 'T00:00:00+03:00') + 7 * 864e5 - 60e3).toISOString(), since: W.since, hasPrev: keys.length > 1 && which !== 'prev',
      byWatch: [...streamers].sort((a, b) => b.watch - a.watch).slice(0, 30),
      byHours: [...streamers].sort((a, b) => b.hours - a.hours).slice(0, 15),
      byPeak: [...streamers].sort((a, b) => b.peak - a.peak).slice(0, 15),
      games, totalStreamers: all,
    };
  }
  setTimeout(() => { liveBusy ||= scanArabLive().catch(e => log?.('أدوات كيك: ' + e.message)).finally(() => { liveBusy = null; }); }, 90e3);
  setInterval(() => { if (!liveBusy) liveBusy = scanArabLive().catch(e => log?.('أدوات كيك: ' + e.message)).finally(() => { liveBusy = null; }); }, 10 * 60e3);
  async function arabKickLive() {
    if (!arabLive.at || Date.now() - Date.parse(arabLive.at) > 12 * 60e3) {
      liveBusy ||= scanArabLive().catch(e => log?.('أدوات كيك: ' + e.message)).finally(() => { liveBusy = null; });
      if (!arabLive.at) await liveBusy;
    }
    // بعد ١٥ دقيقة بدون تحديث ما نعرض القائمة كأنها الحين
    if (!arabLive.at || Date.now() - Date.parse(arabLive.at) > 15 * 60e3) return { at: null, items: [], error: 'ما قدرنا نجيب البثوث من كيك الحين، جرّب بعد شوي' };
    return arabLive;
  }

  // ================= 5) كاشف التسريب =================
  async function breachEmail(emailIn) {
    const email = String(emailIn || '').trim().toLowerCase();
    if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) return { error: 'اكتب إيميل صحيح', status: 400 };
    // ما نحفظ الإيميل ولا نسجله، الكاش في الذاكرة بس ١٠ دقايق
    return cached('br:' + email, 10 * 60e3, async () => {
      const r = await fetchJSON(`https://api.xposedornot.com/v1/breach-analytics?email=${encodeURIComponent(email)}`, { timeout: 20e3 });
      if (r.status === 404) return { found: false, breaches: [] };
      if (r.status === 429) return { error: 'خدمة الفحص مشغولة، جرّب بعد دقيقة', status: 429 };
      if (r.status !== 200) throw new Error('خدمة الفحص ما ردّت (' + r.status + ')');
      let j; try { j = JSON.parse(r.body); } catch { throw new Error('رد خدمة الفحص مو مفهوم'); }
      const list = j?.ExposedBreaches?.breaches_details || [];
      if (!list.length) return { found: false, breaches: [] };
      return {
        found: true, risk: j.BreachMetrics?.risk?.[0] || null,
        breaches: list.slice(0, 300).map(b => ({ name: String(b.breach || '').slice(0, 80), domain: String(b.domain || '').slice(0, 80), year: String(b.xposed_date || '').slice(0, 4),
          records: +b.xposed_records || 0, data: String(b.xposed_data || '').split(';').map(x => x.trim()).filter(Boolean).slice(0, 15),
          password: String(b.password_risk || ''), verified: b.verified === 'Yes' })),
      };
    });
  }
  async function pwnedRange(prefix) {
    prefix = String(prefix || '').toUpperCase();
    if (!/^[0-9A-F]{5}$/.test(prefix)) return { error: 'طلب مو صحيح', status: 400 };
    return cached('pw:' + prefix, 60 * 60e3, async () => {
      const r = await fetchJSON(`https://api.pwnedpasswords.com/range/${prefix}`, { headers: { Accept: 'text/plain', 'Add-Padding': 'true' } });
      if (r.status !== 200) throw new Error('خدمة فحص كلمات المرور ما ردّت (' + r.status + ')');
      return { text: r.body };
    });
  }

  // ================= فحص الروابط =================
  const dns = require('node:dns').promises, net = require('node:net');
  const keyFile = () => FILE('safebrowsing.key');
  let sbKey = (() => { try { return (process.env.MT_SAFEBROWSING_KEY || fs.readFileSync(keyFile(), 'utf8')).trim(); } catch { return ''; } })();
  const OFFICIAL = { discord: ['discord.com', 'discord.gg', 'discordapp.com', 'discord.new', 'discordapp.net'], steam: ['steamcommunity.com', 'steampowered.com', 'steamstatic.com', 'steam.tv'],
    kick: ['kick.com'], twitch: ['twitch.tv'], youtube: ['youtube.com', 'youtu.be'], google: ['google.com', 'goo.gl', 'g.co'], apple: ['apple.com', 'icloud.com'], microsoft: ['microsoft.com', 'live.com', 'outlook.com'],
    instagram: ['instagram.com'], snapchat: ['snapchat.com'], tiktok: ['tiktok.com'], twitter: ['twitter.com', 'x.com', 't.co'], paypal: ['paypal.com', 'paypal.me'], epicgames: ['epicgames.com'], roblox: ['roblox.com'],
    fivem: ['fivem.net', 'cfx.re'], rockstar: ['rockstargames.com'], whatsapp: ['whatsapp.com', 'wa.me'], telegram: ['telegram.org', 't.me'], facebook: ['facebook.com', 'fb.com', 'fb.me'], netflix: ['netflix.com'], amazon: ['amazon.com', 'amazon.ae', 'amazon.sa'] };
  const SHORT = /^(bit\.ly|tinyurl\.com|cutt\.ly|t\.ly|is\.gd|rb\.gy|shorturl\.at|ow\.ly|tiny\.cc|rebrand\.ly|s\.id|v\.gd|shorturl\.asia|bit\.do|t2m\.io)$/;
  const RISKY_TLD = /\.(zip|mov|xyz|top|click|gift|gifts|cam|rest|loan|work|country|kim|men|tk|ml|ga|cf|gq|cfd|sbs|lol|quest|monster)$/;
  const lev = (a, b) => { const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return 9; const d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; };
  const isPrivate = ip => net.isIPv4(ip) ? /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip) : /^(::1|fc|fd|fe80|::ffff:(10|127|192\.168)\.)/i.test(ip);
  async function expand(u) {   // نفتح الروابط المختصرة بس (بدون ما نفتح الصفحة نفسها)
    let cur = u;
    for (let i = 0; i < 5; i++) {
      const h = new URL(cur).hostname; if (!SHORT.test(h)) break;
      const ips = await dns.lookup(h, { all: true }).catch(() => []); if (!ips.length || ips.some(x => isPrivate(x.address))) break;
      const r = await fetch(cur, { method: 'HEAD', redirect: 'manual', headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(8e3) }).catch(() => null);
      const loc = r && r.headers.get('location'); if (!loc) break;
      try { cur = new URL(loc, cur).href; } catch { break; }
    }
    return cur;
  }
  function inspect(u) {
    const x = new URL(u), host = x.hostname.toLowerCase().replace(/\.$/, ''), flags = [];
    const base = host.split('.').slice(-2).join('.');
    const isOfficial = Object.values(OFFICIAL).flat().some(d => host === d || host.endsWith('.' + d));
    if (x.protocol !== 'https:') flags.push(['warn', 'الرابط مو مشفّر (http). لا تكتب فيه أي بيانات.']);
    if (net.isIP(host)) flags.push(['bad', 'الرابط رقم IP بدل اسم موقع، وهذا شائع في روابط النصب.']);
    if (/(^|\.)xn--/.test(host)) flags.push(['bad', 'اسم الموقع فيه حروف مموّهة (Punycode) ممكن تقلّد اسم موقع معروف.']);
    if (x.username || x.password || /@/.test(x.href.split('?')[0].replace(/^https?:\/\//, '').split('/')[0])) flags.push(['bad', 'الرابط فيه علامة @ قبل اسم الموقع، وهذي حيلة تخفي الموقع الحقيقي.']);
    if (!isOfficial) {
      for (const [brand, doms] of Object.entries(OFFICIAL)) {
        const label = base.split('.')[0];
        const near = doms.some(d => { const dl = d.split('.')[0]; return dl.length >= 4 && label !== dl && lev(label, dl) <= (dl.length >= 7 ? 2 : 1); });
        if (near) { flags.push(['bad', `اسم الموقع قريب جداً من ${doms[0]} بس مو هو. هذي طريقة معروفة لسرقة الحسابات.`]); break; }
        if (brand.length >= 5 && host.includes(brand)) { flags.push(['warn', `الرابط فيه اسم ${brand} بس مو موقعه الرسمي (${doms[0]}). تأكد قبل لا تدخل أي بيانات.`]); break; }
      }
    }
    if (RISKY_TLD.test(host)) flags.push(['warn', 'نهاية اسم الموقع من النهايات اللي تنستخدم كثير في روابط النصب.']);
    if (/nitro|free-?gift|giveaway|airdrop|claim|verify-?account|steam-?gift|login-?verify/i.test(x.pathname + x.search + host) && !isOfficial) flags.push(['warn', 'الرابط فيه كلمات مثل «هدية» أو «نيترو مجاني» أو «تحقق من حسابك»، وهذي أشهر طعوم النصب.']);
    if (SHORT.test(host)) flags.push(['warn', 'هذا رابط مختصر، وما قدرنا نعرف وين يوديك بالضبط.']);
    return { host, official: isOfficial, flags };
  }
  async function linkCheck(raw) {
    let s = String(raw || '').trim().slice(0, 2000);
    if (!s) return { error: 'الصق الرابط', status: 400 };
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s;
    let u; try { u = new URL(s); } catch { return { error: 'هذا مو رابط صحيح', status: 400 }; }
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return { error: 'هذا مو رابط موقع صحيح', status: 400 };
    return cached('lk:' + u.href, 30 * 60e3, async () => {
      const final = await expand(u.href).catch(() => u.href);
      const ins = inspect(final);
      let google = null;
      if (sbKey) {
        try {
          const r = await fetch('https://safebrowsing.googleapis.com/v4/threatMatches:find?key=' + encodeURIComponent(sbKey), { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10e3),
            body: JSON.stringify({ client: { clientId: 'ghamida', clientVersion: '1.0' }, threatInfo: { threatTypes: ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE', 'POTENTIALLY_HARMFUL_APPLICATION'], platformTypes: ['ANY_PLATFORM'], threatEntryTypes: ['URL'], threatEntries: [...new Set([u.href, final])].map(url => ({ url })) } }) });
          if (r.ok) { const j = await r.json(); google = { checked: true, threats: [...new Set((j.matches || []).map(m => m.threatType))] }; }
          else log?.('فحص الروابط: قوقل رد برقم ' + r.status);
        } catch (e) { log?.('فحص الروابط: ' + e.message); }
      }
      const bad = (google?.threats.length || 0) + ins.flags.filter(f => f[0] === 'bad').length;
      const warn = ins.flags.filter(f => f[0] === 'warn').length;
      return { url: u.href, final: final !== u.href ? final : null, host: ins.host, official: ins.official, flags: ins.flags, google: google || { checked: false, threats: [] },
        level: bad ? 'bad' : warn ? 'warn' : 'ok' };
    });
  }
  function admin(route, body) {
    if (route === 'sb-key') return { set: !!sbKey, from: process.env.MT_SAFEBROWSING_KEY ? 'env' : 'file' };
    if (route === 'sb-key-set') {
      const k = String(body?.key || '').trim();
      if (k && !/^[A-Za-z0-9_-]{30,60}$/.test(k)) return { error: 'شكل المفتاح مو صحيح. مفاتيح قوقل تبدأ عادة بـ AIza' };
      try { if (k) fs.writeFileSync(keyFile(), k + '\n', { mode: 0o600 }); else fs.rmSync(keyFile(), { force: true }); } catch (e) { return { error: 'ما قدرت أحفظ المفتاح: ' + e.message }; }
      sbKey = k; cache.clear();
      return { ok: true, set: !!k };
    }
    return null;
  }

  // ================= الطرق =================
  async function api(p, Q, ip, send, res, extra) {
    const go = async (kind, max, fn) => {
      if (limited(ip, kind, max)) return send(res, 429, { error: 'فحوصات كثيرة، استنى دقيقة وجرّب' });
      try { const v = await fn(); return send(res, v?.status || 200, v, undefined, { 'Cache-Control': 'no-store' }); }
      catch (e) { log?.('أدوات: ' + e.message); return send(res, 502, { error: 'المصدر ما رد الحين، جرّب بعد شوي' }); }
    };
    if (p === '/api/tools/fivem') return go('fm', 20, () => fivemServer(Q.q));
    if (p === '/api/tools/fivem-arab') {
      if (!arab.at || Date.now() - Date.parse(arab.at) > 60 * 60e3) return send(res, 200, { ...arab, servers: [], stale: true });
      const prev = rankAgo(24), hk = hourKey(Date.now() - 24 * 3600e3);
      const ago = code => { const b = H.servers[code]?.h[hk]; return b ? Math.round(b[0] / b[1]) : null; };
      const servers = arab.servers.map(s => ({ ...s, prevRank: prev ? prev[s.code] || 0 : null, ago: ago(s.code) }));
      // الطالعين والنازلين: فرق اللاعبين عن نفس الساعة أمس
      const moves = Object.entries(H.servers).map(([code, r]) => { const now = r.h[hourKey(Date.now())] || r.h[hourKey(Date.now() - 3600e3)]; const a = ago(code); return now && a !== null && a >= 20 ? { code, name: r.n, icon: r.i, now: Math.round(now[0] / now[1]), ago: a } : null; }).filter(Boolean).map(x => ({ ...x, diff: x.now - x.ago }));
      return send(res, 200, { ...arab, servers, hasPrev: !!prev,
        up: moves.filter(x => x.diff > 0).sort((a, b) => b.diff - a.diff).slice(0, 5), down: moves.filter(x => x.diff < 0).sort((a, b) => a.diff - b.diff).slice(0, 5) }, undefined, { 'Cache-Control': 'public, max-age=120' });
    }
    if (p === '/api/tools/fivem-hist') return go('fh', 30, () => fivemHist(Q.q));
    if (p === '/api/tools/kick') return go('ks', 12, () => kickStreamer(Q.q, extra));
    if (p === '/api/tools/kick-arab') return go('ka', 30, () => arabKickLive());
    if (p === '/api/tools/kick-top') return send(res, 200, kickTop(Q.w), undefined, { 'Cache-Control': 'public, max-age=300' });
    if (p === '/api/tools/breach') return go('br', 6, () => breachEmail(Q.email));
    if (p === '/api/tools/link') return go('lk', 10, () => linkCheck(Q.url));
    if (/^\/api\/tools\/pwned\/[0-9A-Fa-f]{5}$/.test(p)) return go('pw', 15, () => pwnedRange(p.slice(-5)));
    return false;
  }
  return { api, setFollow, admin, _scan: () => scanArab(), _week: weekOf, _H: H };
};
