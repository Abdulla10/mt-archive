// مباشر القطاعات: صاحب الموقع يكتب القطاعات ومين في كل قطاع (اسم الشخصية + قناة كيك + حساب إكس)
// والموقع يوضح مين يبث الحين من كل قطاع
'use strict';
// البث المباشر: إذا آخر فحص قديم (السيرفر توقف أو كيك ما رد) ما نعرض بثوث قديمة كأنها شغالة
const kickFresh = db => (db.kickLive && Date.now() - Date.parse(db.kickLive.at) < 12 * 60e3) ? (db.kickLive.items || []) : [];
const crypto = require('node:crypto');

module.exports = function sectors({ db, save }) {
  db.sectors ??= [];
  const slugOk = s => /^[a-z0-9_-]{2,40}$/.test(s);
  const xOk = s => /^[A-Za-z0-9_]{1,30}$/.test(s);

  // كل قنوات القطاعات (عشان فحص «مين يبث الحين» يشملهم)
  const slugs = () => [...new Map(db.sectors.flatMap(s => s.members).map(m => [m.slug, { name: m.name, slug: m.slug }])).values()];

  function list() {
    const lv = Object.fromEntries(kickFresh(db).map(k => [k.slug, k]));
    const out = db.sectors.map(s => {
      // اللي يبثون أول (الأكثر مشاهدين)، والباقي بنفس ترتيب الرتب المكتوب
      const members = s.members.map((m, i) => { const l = lv[m.slug]; return { i, name: m.name, slug: m.slug, x: m.x || '', rank: m.rank || '', pic: db.kickPics?.[m.slug] || '', live: !!l, title: l ? l.title : '', viewers: l ? l.viewers : 0, thumb: l ? l.thumb || '' : '' }; })
        .sort((a, b) => b.live - a.live || (a.live ? b.viewers - a.viewers : a.i - b.i));
      return { id: s.id, name: s.name, desc: s.desc || '', members, live: members.filter(m => m.live).length, viewers: members.reduce((n, m) => n + m.viewers, 0) };
    });
    return { at: db.kickLive?.at || null, sectors: out, live: out.reduce((n, s) => n + s.live, 0), total: out.reduce((n, s) => n + s.members.length, 0) };
  }

  // سطر لكل عضو: اسم الشخصية | قناة كيك | حساب إكس (اختياري)
  function parse(text) {
    const members = [], bad = [];
    for (const raw of String(text || '').split('\n').slice(0, 150)) {
      const line = raw.trim(); if (!line) continue;
      const [name, kick, x, rank] = line.split('|').map(t => t.trim());
      const slug = String(kick || '').replace(/^https?:\/\/(www\.)?kick\.com\//i, '').replace(/\/.*$/, '').toLowerCase();
      const xh = String(x || '').replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, '');
      if (!name || name.length > 40 || !slugOk(slug) || (xh && !xOk(xh))) { bad.push(line); continue; }
      members.push({ name, slug, kick: String(kick).replace(/^https?:\/\/(www\.)?kick\.com\//i, '').replace(/\/.*$/, ''), x: xh, rank: String(rank || '').slice(0, 40) });
    }
    return { members, bad };
  }

  function admin(route, body, send, res) {
    if (route === 'sectors') return send(res, 200, db.sectors.map(s => ({ ...s, text: s.members.map(m => (m.rank ? [m.name, m.kick || m.slug, m.x || '', m.rank] : [m.name, m.kick || m.slug, m.x].filter(Boolean)).join(' | ')).join('\n') })));
    if (route === 'sector-save') {
      const name = String(body.name || '').trim().slice(0, 40), desc = String(body.desc || '').trim().slice(0, 140);
      if (!name) return send(res, 400, { error: 'اكتب اسم القطاع' });
      const { members, bad } = parse(body.members);
      if (bad.length) return send(res, 400, { error: 'هالأسطر فيها غلط: ' + bad.slice(0, 3).join(' ، ') + ' — الطريقة: الاسم | قناة كيك | حساب إكس' });
      const ex = db.sectors.find(s => s.id === body.id);
      if (ex) Object.assign(ex, { name, desc, members });
      else db.sectors.push({ id: crypto.randomBytes(4).toString('hex'), name, desc, members });
      save(); return send(res, 200, { ok: true });
    }
    if (route === 'sector-delete') { db.sectors = db.sectors.filter(s => s.id !== body.id); save(); return send(res, 200, { ok: true }); }
    if (route === 'sector-move') {
      const i = db.sectors.findIndex(s => s.id === body.id), j = i + (body.dir === 'up' ? -1 : 1);
      if (i >= 0 && j >= 0 && j < db.sectors.length) { [db.sectors[i], db.sectors[j]] = [db.sectors[j], db.sectors[i]]; save(); }
      return send(res, 200, { ok: true });
    }
    return false;
  }
  // قطاعات جاهزة مع الكود (لصاحب الموقع): تنضاف أو تتحدث حسب الاسم لما يتغير رقم النسخة
  try {
    const f = require('node:path').join(__dirname, 'media', 'sectors-seed.json');
    const seed = JSON.parse(require('node:fs').readFileSync(f, 'utf8'));
    // كل قطاع له رقم نسخة لحاله: نحدّث بس القطاع اللي تغيّرت نسخته (ما نلمس تعديلات لوحة التحكم على الباقي)
    const revs = db.state.sectorSeedRevs ??= {};
    if (db.state.sectorSeedRev && !Object.keys(revs).length) for (const s of seed.sectors) if (!s.rev) revs[s.name] = db.state.sectorSeedRev;
    let changed = false;
    for (const s of seed.sectors) {
      const r = s.rev || seed.rev; if (!r || revs[s.name] === r) continue;
      const { members, bad } = parse(s.members); if (bad.length) console.error('sector seed bad', bad);
      const ex = db.sectors.find(x => x.name === s.name);
      if (ex) Object.assign(ex, { desc: s.desc || '', members });
      else db.sectors.push({ id: crypto.randomBytes(4).toString('hex'), name: s.name, desc: s.desc || '', members });
      revs[s.name] = r; changed = true;
    }
    if (changed) save();
  } catch (e) { if (e.code !== 'ENOENT') console.error('sector seed', e.message); }
  return { list, slugs, admin };
};
