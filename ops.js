// تشغيل الموقع: حسابات فريق الإدارة وصلاحياتهم، النسخ الاحتياطية، ومراقبة المهام الخلفية
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');

// الصلاحيات: ٣ = المالك (كل شي)، ٢ = محرر (المحتوى)، ١ = مراجع (التحقق والاعتماد بس)
const LV = { owner: 3, editor: 2, reviewer: 1 };
const ROLE = { editor: 'محرر محتوى', reviewer: 'مراجع وتحقق' };
const R1 = /^(status|logout|whoami|ar-(universe|dossier|promos|promo-save|rels|audit)|tr-.+|ev-(list|set)|dup-(status|set|primary)|hl-(status|reels|publish|reject|moment-publish|moment-reject))$/;
const R2 = /^(news-.+|ar-.+|ev-run|cases|case-.+|det|det-.+|bf|bf-.+|quiz-.+|bio|characters|factions|events?|event-delete|clips|clip-remove|approve|add|hl-moment-create|kclip-status|kclip-remove|sectors|sector-(save|move|delete)|rx-.+|vd-.+|tm-.+|mu-.+)$/;
const need = route => R1.test(route) ? 1 : R2.test(route) ? 2 : 3;

module.exports = function ops({ db, save, log, DATA_DIR, DB_FILE, audit, jobs }) {
  db.team ??= [];
  const BDIR = path.join(DATA_DIR, 'backups'); fs.mkdirSync(BDIR, { recursive: true });
  const hash = (pw, salt) => crypto.scryptSync(String(pw), salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  const pub = m => ({ id: m.id, name: m.name, user: m.user, role: m.role, roleName: ROLE[m.role], off: !!m.off, created: m.created, last: m.last || null });
  function login(user, pw) {
    const m = db.team.find(x => x.user === String(user || '').trim().toLowerCase());
    if (!m || m.off) { hash(pw || 'x', 'dummy-salt-to-keep-timing'); return null; }
    const h = Buffer.from(hash(pw, m.salt), 'hex'), w = Buffer.from(m.hash, 'hex');
    if (h.length !== w.length || !crypto.timingSafeEqual(h, w)) return null;
    m.last = new Date().toISOString(); save();
    return { id: m.id, name: m.name, role: m.role };
  }
  const alive = who => who.role === 'owner' || db.team.some(m => m.id === who.id && !m.off && m.role === who.role);
  const allowed = (who, route) => alive(who) && (LV[who.role] || 0) >= need(route);
  function teamSave(b) {
    const name = String(b.name || '').replace(/[<>]/g, '').trim().slice(0, 40), user = String(b.user || '').trim().toLowerCase(), role = ROLE[b.role] ? b.role : '';
    if (name.length < 2) return { error: 'اكتب الاسم' };
    if (!/^[a-z0-9_.-]{3,24}$/.test(user)) return { error: 'اسم الدخول: حروف إنجليزية صغيرة أو أرقام (٣ إلى ٢٤)' };
    if (!role) return { error: 'اختار الصلاحية' };
    const ex = b.id ? db.team.find(x => x.id === b.id) : null;
    if (db.team.some(x => x.user === user && x !== ex)) return { error: 'اسم الدخول مستخدم' };
    if (!ex && !b.password) return { error: 'اكتب كلمة سر' };
    if (b.password && String(b.password).length < 10) return { error: 'كلمة السر لازم ١٠ أحرف أو أكثر' };
    const m = ex || { id: crypto.randomBytes(5).toString('hex'), created: new Date().toISOString() };
    Object.assign(m, { name, user, role });
    if (b.password) { m.salt = crypto.randomBytes(16).toString('hex'); m.hash = hash(b.password, m.salt); }
    if (!ex) db.team.push(m);
    audit(ex ? 'تعديل حساب في الفريق' : 'إضافة حساب للفريق', `${name} (${ROLE[role]})${b.password && ex ? ' · كلمة سر جديدة' : ''}`); save();
    return { ok: true };
  }

  // ---- النسخ الاحتياطية: كل يوم نسخة مضغوطة، ونحتفظ بآخر ١٤ ----
  function backupNow(why = 'تلقائي') {
    const name = `db-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json.gz`;
    try { fs.writeFileSync(path.join(BDIR, name), zlib.gzipSync(JSON.stringify(db))); } catch (e) { log('⚠️ فشلت النسخة الاحتياطية: ' + e.message); return { error: 'فشلت: ' + e.message }; }
    const L = fs.readdirSync(BDIR).filter(f => /^db-.*\.json\.gz$/.test(f)).sort();
    for (const f of L.slice(0, Math.max(0, L.length - 14))) try { fs.rmSync(path.join(BDIR, f)); } catch {}
    db.state.lastBackup = new Date().toISOString(); save(); if (why !== 'تلقائي') audit('نسخة احتياطية', why);
    return { ok: true, name };
  }
  const backups = () => fs.readdirSync(BDIR).filter(f => /^db-.*\.json\.gz$/.test(f)).sort().reverse().map(f => ({ name: f, size: fs.statSync(path.join(BDIR, f)).size, at: fs.statSync(path.join(BDIR, f)).mtime }));
  setInterval(() => { const l = Date.parse(db.state.lastBackup || 0) || 0; if (Date.now() - l > 23 * 3600e3) backupNow(); }, 3600e3).unref();
  setTimeout(() => { if (!db.state.lastBackup) backupNow(); }, 120e3).unref();

  function admin(route, b, send, res, who) {
    const r = x => send(res, x.error ? 400 : 200, x);
    if (route === 'whoami') return r({ name: who.name, role: who.role, roleName: who.role === 'owner' ? 'المالك' : ROLE[who.role] });
    if (route === 'team-list') return r({ items: db.team.map(pub), roles: ROLE });
    if (route === 'team-save') return r(teamSave(b));
    if (route === 'team-off') { const m = db.team.find(x => x.id === b.id); if (!m) return r({ error: 'مو موجود' }); m.off = !m.off; audit(m.off ? 'إيقاف حساب' : 'تفعيل حساب', m.name); save(); return r({ ok: true }); }
    if (route === 'team-delete') { const m = db.team.find(x => x.id === b.id); if (!m) return r({ error: 'مو موجود' }); db.team = db.team.filter(x => x.id !== b.id); audit('حذف حساب من الفريق', m.name); save(); return r({ ok: true }); }
    if (route === 'backup-list') return r({ items: backups(), last: db.state.lastBackup || null });
    if (route === 'backup-now') return r(backupNow('يدوي من اللوحة'));
    if (route === 'jobs') {
      let J = []; try { J = jobs(); } catch {}
      const errs = (db.state.log || []).filter(x => /⚠️|فشل|خطأ|error|failed/i.test(x.msg)).slice(0, 30);
      return r({ jobs: J, errors: errs, backup: db.state.lastBackup || null, uptime: Math.round(process.uptime()), mem: Math.round(process.memoryUsage().rss / 1e6) });
    }
    return false;
  }
  return { login, allowed, need, admin, backupNow };
};
