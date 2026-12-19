// إشعارات الويب (Web Push) بدون مكتبات: مفاتيح VAPID + تشفير aes128gcm (RFC 8291 و RFC 8292)
'use strict';
const crypto = require('node:crypto');

const b64u = buf => Buffer.from(buf).toString('base64url');
const unb64u = s => Buffer.from(String(s), 'base64url');
// نرسل بس لخدمات الإشعارات المعروفة (حماية من إرسال طلبات لأي عنوان)
const ALLOWED = /^https:\/\/([a-z0-9-]+\.)*(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)(\/|$)/i;

module.exports = function push({ db, save, log }) {
  db.push ??= { subs: [] };
  if (!db.push.vapid) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    db.push.vapid = { pub: publicKey.export({ format: 'jwk' }), priv: privateKey.export({ format: 'jwk' }) };
    save();
  }
  const privKey = crypto.createPrivateKey({ key: db.push.vapid.priv, format: 'jwk' });
  const pubRaw = Buffer.concat([Buffer.from([4]), unb64u(db.push.vapid.pub.x), unb64u(db.push.vapid.pub.y)]);
  const publicKey = b64u(pubRaw);

  function vapidJWT(endpoint) {
    const aud = new URL(endpoint).origin;
    const head = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
    const body = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:admin@la3bak.com' }));
    const sig = crypto.sign('sha256', Buffer.from(head + '.' + body), { key: privKey, dsaEncoding: 'ieee-p1363' });
    return head + '.' + body + '.' + b64u(sig);
  }

  function encrypt(sub, payload) {
    const uaPub = unb64u(sub.keys.p256dh), auth = unb64u(sub.keys.auth);
    const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
    const asPub = ecdh.getPublicKey();
    const shared = ecdh.computeSecret(uaPub);
    const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub]);
    const ikm = Buffer.from(crypto.hkdfSync('sha256', shared, auth, keyInfo, 32));
    const salt = crypto.randomBytes(16);
    const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
    const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
    const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
    const ct = Buffer.concat([c.update(Buffer.concat([Buffer.from(payload), Buffer.from([2])])), c.final(), c.getAuthTag()]);
    const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
    return Buffer.concat([salt, rs, Buffer.from([asPub.length]), asPub, ct]);
  }

  async function sendOne(sub, data) {
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: { TTL: '3600', Urgency: 'high', 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream',
        Authorization: `vapid t=${vapidJWT(sub.endpoint)}, k=${publicKey}` },
      body: encrypt(sub, JSON.stringify(data)),
      signal: AbortSignal.timeout(15e3),
    });
    return res.status;
  }

  async function broadcast(data) {
    const subs = [...db.push.subs];
    let ok = 0, gone = 0;
    for (let i = 0; i < subs.length; i += 20) {
      await Promise.all(subs.slice(i, i + 20).map(async s => {
        try {
          const st = await sendOne(s, data);
          if (st === 404 || st === 410) { db.push.subs = db.push.subs.filter(x => x.endpoint !== s.endpoint); gone++; }
          else if (st < 300) ok++;
        } catch {}
      }));
    }
    if (gone) save();
    log(`تنبيه: «${data.title}» وصل ${ok} جهاز`);
    return ok;
  }

  function subscribe(b) {
    const s = b && b.endpoint && b.keys && b.keys.p256dh && b.keys.auth ? b : null;
    if (!s || !ALLOWED.test(s.endpoint) || s.endpoint.length > 1000) return false;
    if (unb64u(s.keys.p256dh).length !== 65 || unb64u(s.keys.auth).length !== 16) return false;
    db.push.subs = db.push.subs.filter(x => x.endpoint !== s.endpoint);
    db.push.subs.push({ endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth }, at: new Date().toISOString() });
    if (db.push.subs.length > 20000) db.push.subs.shift();
    save(); return true;
  }
  function unsubscribe(endpoint) { db.push.subs = db.push.subs.filter(x => x.endpoint !== endpoint); save(); }

  // المتابعات: كل جهاز يحفظ الشخصيات والعصابات اللي يتابعها، ويجيه تنبيه بس عنهم
  function setFollows(endpoint, ids) {
    const s = db.push.subs.find(x => x.endpoint === endpoint); if (!s) return false;
    s.follows = [...new Set((ids || []).map(String).filter(id => /^[cf]\d{1,5}$/.test(id)))].slice(0, 60);
    save(); return true;
  }
  // «نبّهني لما يبث»: كل جهاز يحفظ قنوات كيك اللي يبي ينبهه لما تبدأ بث
  function setLive(endpoint, slugs) {
    const s = db.push.subs.find(x => x.endpoint === endpoint); if (!s) return false;
    s.live = [...new Set((slugs || []).map(x => String(x).toLowerCase()).filter(x => /^[a-z0-9_-]{2,40}$/.test(x)))].slice(0, 80);
    save(); return true;
  }
  async function sendWhere(pick, data) {
    let ok = 0, gone = 0;
    const subs = db.push.subs.filter(pick);
    for (let i = 0; i < subs.length; i += 20) {
      await Promise.all(subs.slice(i, i + 20).map(async s => {
        try { const st = await sendOne(s, data);
          if (st === 404 || st === 410) { db.push.subs = db.push.subs.filter(x => x.endpoint !== s.endpoint); gone++; } else if (st < 300) ok++; } catch {}
      }));
    }
    if (gone) save();
    if (ok) log(`تنبيه: «${data.title}» وصل ${ok} جهاز`);
    return ok;
  }
  async function sendEach(fn) {
    let ok = 0, gone = 0;
    const subs = db.push.subs.filter(s => (s.follows || []).length);
    for (let i = 0; i < subs.length; i += 20) {
      await Promise.all(subs.slice(i, i + 20).map(async s => {
        const data = fn(s); if (!data) return;
        try { const st = await sendOne(s, data);
          if (st === 404 || st === 410) { db.push.subs = db.push.subs.filter(x => x.endpoint !== s.endpoint); gone++; } else if (st < 300) ok++; } catch {}
      }));
    }
    if (gone) save();
    return ok;
  }
  return { publicKey, subscribe, unsubscribe, broadcast, setFollows, setLive, sendWhere, sendEach, count: () => db.push.subs.length, followers: () => db.push.subs.filter(s => (s.follows || []).length).length };
};
