// قسم «أدوات»: أدوات عامة تجيب زوار من برا ميستري، وكل أرقامها حقيقية من مصدرها الرسمي
// 1) فحص سيرفر FiveM + أكبر السيرفرات العربية (من قائمة Cfx.re الرسمية)
// 2) إحصائيات أي ستريمر كيك (من كيك نفسه)
// 3) مين يبث الحين من العرب في كيك
// 4) مولّد شخصية RP (في المتصفح، ما يحتاج سيرفر)
// 5) كاشف التسريب: الإيميل (XposedOrNot) وكلمة المرور (Pwned Passwords بطريقة ما ترسل الكلمة نفسها)
'use strict';
const { spawn } = require('node:child_process');

module.exports = function tools({ db, log }) {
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
  let arab = { at: null, servers: [], totalPlayers: 0, totalServers: 0, scanned: 0 }, arabBusy = false;
  async function scanArab() {
    if (arabBusy) return; arabBusy = true;
    const keep = []; let scanned = 0;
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
          if (sv && (/^ar(-|$)/i.test(sv.vars.locale || '') || isArab(sv.hostname + ' ' + (sv.vars.sv_projectName || '')))) keep.push(sv);
          off += hdr + len;
        }
        if (off) buf = buf.subarray(off);
      };
      for await (const chunk of r.body) { buf = buf.length ? Buffer.concat([buf, chunk]) : Buffer.from(chunk); take(); }
      if (scanned < 100) throw new Error('القائمة جات ناقصة');
      keep.sort((a, b) => b.clients - a.clients);
      arab = {
        at: new Date().toISOString(), scanned, totalServers: keep.length, totalPlayers: keep.reduce((n, s) => n + s.clients, 0),
        servers: keep.slice(0, 60).map(s => ({ code: s.code, name: clean(s.vars.sv_projectName || s.hostname).slice(0, 100), clients: s.clients, max: s.max, upvotes: s.upvotes,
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
  }
  async function arabKickLive() {
    if (!arabLive.at || Date.now() - Date.parse(arabLive.at) > 5 * 60e3) {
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

  // ================= الطرق =================
  async function api(p, Q, ip, send, res, extra) {
    const go = async (kind, max, fn) => {
      if (limited(ip, kind, max)) return send(res, 429, { error: 'فحوصات كثيرة، استنى دقيقة وجرّب' });
      try { const v = await fn(); return send(res, v?.status || 200, v, undefined, { 'Cache-Control': 'no-store' }); }
      catch (e) { log?.('أدوات: ' + e.message); return send(res, 502, { error: 'المصدر ما رد الحين، جرّب بعد شوي' }); }
    };
    if (p === '/api/tools/fivem') return go('fm', 20, () => fivemServer(Q.q));
    if (p === '/api/tools/fivem-arab') return send(res, 200, arab.at && Date.now() - Date.parse(arab.at) < 60 * 60e3 ? arab : { ...arab, servers: [], stale: true }, undefined, { 'Cache-Control': 'public, max-age=120' });
    if (p === '/api/tools/kick') return go('ks', 12, () => kickStreamer(Q.q, extra));
    if (p === '/api/tools/kick-arab') return go('ka', 30, () => arabKickLive());
    if (p === '/api/tools/breach') return go('br', 6, () => breachEmail(Q.email));
    if (/^\/api\/tools\/pwned\/[0-9A-Fa-f]{5}$/.test(p)) return go('pw', 15, () => pwnedRange(p.slice(-5)));
    return false;
  }
  return { api };
};
