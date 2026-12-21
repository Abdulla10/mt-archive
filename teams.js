// الفصائل الجماعية لجمهور الموقع (ترفيه داخل الموقع بس، مو فصائل رسمية في السيرفر، وبدون عملات ولا مشتريات)
// حسابات بسيطة: اسم مستخدم وكلمة سر بس (بدون إيميل ولا رقم)
// النقاط من نتائج حقيقية يتحقق منها السيرفر: لغز اليوم + مسابقة الأسبوع. وكل نتيجة تنحسب مرة وحدة
'use strict';
const crypto = require('node:crypto');

module.exports = function teams({ db, save, buildQuiz, SALT }) {
  db.users ??= {}; db.teams ??= {}; db.teamCredits ??= {}; db.teamReports ??= []; db.userSess ??= {};
  const id = (n = 6) => crypto.randomBytes(n).toString('hex');
  const now = () => new Date().toISOString();
  const H = s => crypto.createHash('sha256').update(String(s)).digest('hex');
  const ipk = ip => H(SALT + '|u|' + ip).slice(0, 16);
  const scrypt = (pw, salt) => crypto.scryptSync(String(pw), salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  const dayOf = t => new Date(t + 4 * 3600e3).toISOString().slice(0, 10);
  const weekOf = t => { const d = new Date(t + 4 * 3600e3); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7)); const w1 = new Date(Date.UTC(d.getUTCFullYear(), 0, 4)); return d.getUTCFullYear() + '-W' + String(1 + Math.round(((d - w1) / 864e5 - 3 + ((w1.getUTCDay() + 6) % 7)) / 7)).padStart(2, '0'); };
  const BAD = /(كس|زب|شرموط|قحب|منيك|نيك|خول|لوطي|fuck|shit|bitch|porn|sex|nigg)/i;   // أسماء مسيئة
  const ICONS = ['🦅', '🐺', '🦁', '🐍', '🦂', '🦈', '🐉', '🦉', '⚔️', '🛡️', '👑', '💀', '🔥', '⚡', '🌙', '⭐', '🎯', '🧩', '🕵️', '🚔', '🏴', '🏹', '🗝️', '💎'];
  const COLORS = ['#0e9f6e', '#e9b949', '#d64545', '#2f7fe0', '#8b5cf6', '#ef7d2d', '#14b8a6', '#e11d74'];
  const PTS = { puzzle: 10, groupDay: 20, quizQ: 5, activeWeek: 50 };
  const MAX = 30;
  const okName = s => /^[\u0621-\u064A\u0660-\u0669a-zA-Z0-9 _.-]{3,24}$/.test(s) && !BAD.test(s);

  // ================= الحسابات =================
  const hits = new Map();
  function limited(key, n, ms) { const L = (hits.get(key) || []).filter(t => Date.now() - t < ms); if (L.length >= n) return true; L.push(Date.now()); hits.set(key, L); if (hits.size > 20000) hits.clear(); return false; }
  const pubUser = u => u && { id: u.id, name: u.display, team: u.team || null, created: u.created };
  function signup(ip, b) {
    const user = String(b.user || '').trim(), pass = String(b.pass || '');
    if (!/^[a-zA-Z0-9_.]{3,20}$/.test(user)) return { error: 'اسم المستخدم: حروف إنجليزية أو أرقام (٣ إلى ٢٠)، بدون مسافات' };
    if (BAD.test(user)) return { error: 'اختار اسم ثاني' };
    if (pass.length < 8) return { error: 'كلمة السر لازم ٨ أحرف أو أكثر' };
    if (pass.toLowerCase() === user.toLowerCase()) return { error: 'كلمة السر لازم تكون غير اسم المستخدم' };
    const k = ipk(ip);
    if (limited('su:' + k, 3, 864e5)) return { error: 'سويت حسابات كثيرة اليوم من نفس الجهاز' };
    if (Object.values(db.users).some(u => u.name === user.toLowerCase())) return { error: 'الاسم مأخوذ، جرّب غيره' };
    const salt = id(16), u = { id: id(), name: user.toLowerCase(), display: user, salt, hash: scrypt(pass, salt), created: now(), ipk: k };
    db.users[u.id] = u; save();
    return { ok: true, token: newSess(u.id), user: pubUser(u) };
  }
  function login(ip, b) {
    const k = ipk(ip); if (limited('li:' + k, 10, 15 * 60e3)) return { error: 'محاولات كثيرة، جرّب بعد ربع ساعة' };
    const u = Object.values(db.users).find(x => x.name === String(b.user || '').trim().toLowerCase());
    const h = scrypt(b.pass || '', u ? u.salt : 'x-dummy-salt');
    if (!u || !crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(u.hash, 'hex'))) return { error: 'اسم المستخدم أو كلمة السر غلط' };
    if (u.banned) return { error: 'الحساب موقوف' };
    return { ok: true, token: newSess(u.id), user: pubUser(u) };
  }
  function newSess(uid) {
    const t = id(24); db.userSess[H(t)] = { uid, exp: Date.now() + 60 * 864e5 };
    for (const [k, s] of Object.entries(db.userSess)) if (s.exp < Date.now()) delete db.userSess[k];
    save(); return t;
  }
  function who(token) { if (!token || !/^[a-f0-9]{48}$/.test(token)) return null; const s = db.userSess[H(token)]; if (!s || s.exp < Date.now()) return null; const u = db.users[s.uid]; return u && !u.banned ? u : null; }
  function logout(token) { if (token) delete db.userSess[H(token)]; save(); return { ok: true }; }
  function deleteMe(u) {
    if (u.team) leave(u);
    for (const [k, s] of Object.entries(db.userSess)) if (s.uid === u.id) delete db.userSess[k];
    delete db.users[u.id]; save(); return { ok: true };
  }

  // ================= الفرق =================
  const T = tid => { const t = db.teams[tid]; return t && !t.deleted ? t : null; };
  const role = (t, uid) => t.leader === uid ? 'leader' : t.deputy === uid ? 'deputy' : t.members.includes(uid) ? 'member' : null;
  const RN = { leader: 'القائد', deputy: 'النائب', member: 'عضو' };
  function logT(t, text, pts = 0) { t.log.unshift({ at: now(), text, pts }); t.log.length = Math.min(t.log.length, 200); }
  function addPts(t, pts, text) { const w = weekOf(Date.now()); t.points.total += pts; t.points.weeks[w] = (t.points.weeks[w] || 0) + pts; logT(t, text, pts); }
  function create(u, b) {
    if (u.team) return { error: 'أنت في فريق. اطلع منه أول' };
    if (Date.now() - Date.parse(u.lastTeamChange || 0) < 24 * 3600e3) return { error: 'تقدر تسوي أو تدخل فريق بعد ٢٤ ساعة من آخر تغيير' };
    const name = String(b.name || '').replace(/\s+/g, ' ').trim();
    if (!okName(name)) return { error: 'اسم الفريق: ٣ إلى ٢٤ حرف، بدون رموز أو كلام مسيء' };
    if (Object.values(db.teams).some(t => !t.deleted && t.name.toLowerCase() === name.toLowerCase())) return { error: 'في فريق بنفس الاسم' };
    const desc = String(b.desc || '').replace(/[<>]/g, '').trim().slice(0, 200); if (BAD.test(desc)) return { error: 'الوصف فيه كلام مسيء' };
    const t = { id: id(5), name, icon: ICONS.includes(b.icon) ? b.icon : ICONS[0], color: COLORS.includes(b.color) ? b.color : COLORS[0], desc, leader: u.id, deputy: null, members: [u.id], joined: { [u.id]: now() }, code: id(4), created: now(), points: { total: 0, weeks: {} }, log: [] };
    logT(t, `${u.display} أسس الفريق`); db.teams[t.id] = t; u.team = t.id; u.lastTeamChange = now(); save();
    return { ok: true, id: t.id };
  }
  function join(u, b) {
    if (u.team) return { error: 'أنت في فريق. اطلع منه أول' };
    if (Date.now() - Date.parse(u.lastTeamChange || 0) < 24 * 3600e3) return { error: 'تقدر تدخل فريق بعد ٢٤ ساعة من آخر تغيير' };
    const t = Object.values(db.teams).find(x => !x.deleted && x.code === String(b.code || '').trim().toLowerCase()); if (!t) return { error: 'رمز الدعوة غلط أو انتهى' };
    if (t.members.length >= MAX) return { error: `الفريق مليان (${MAX} عضو)` };
    t.members.push(u.id); t.joined[u.id] = now(); logT(t, `${u.display} انضم للفريق`); u.team = t.id; u.lastTeamChange = now(); save();
    return { ok: true, id: t.id };
  }
  function leave(u) {
    const t = T(u.team); u.team = null; u.lastTeamChange = now(); if (!t) { save(); return { ok: true }; }
    t.members = t.members.filter(x => x !== u.id); delete t.joined[u.id]; logT(t, `${u.display} طلع من الفريق`);
    if (t.deputy === u.id) t.deputy = null;
    if (t.leader === u.id) {
      const next = t.deputy || t.members.slice().sort((a, b) => (t.joined[a] || '').localeCompare(t.joined[b] || ''))[0];
      if (next) { t.leader = next; if (t.deputy === next) t.deputy = null; logT(t, `${db.users[next]?.display || 'عضو'} صار القائد`); } else t.deleted = now();
    }
    save(); return { ok: true };
  }
  function manage(u, b) {
    const t = T(u.team); if (!t) return { error: 'أنت مو في فريق' };
    const r = role(t, u.id), target = String(b.uid || ''), tr = role(t, target), tn = db.users[target]?.display || 'عضو';
    if (b.action === 'code') { if (r === 'member') return { error: 'للقائد والنائب بس' }; t.code = id(4); save(); return { ok: true, code: t.code }; }
    if (b.action === 'kick') { if (r === 'member' || !tr || tr === 'leader' || (r === 'deputy' && tr === 'deputy') || target === u.id) return { error: 'ما تقدر' }; t.members = t.members.filter(x => x !== target); delete t.joined[target]; if (t.deputy === target) t.deputy = null; const v = db.users[target]; if (v) { v.team = null; v.lastTeamChange = now(); } logT(t, `${tn} انطلع من الفريق`); save(); return { ok: true }; }
    if (r !== 'leader') return { error: 'للقائد بس' };
    if (b.action === 'deputy') { if (!tr || target === u.id) return { error: 'ما تقدر' }; t.deputy = t.deputy === target ? null : target; logT(t, t.deputy ? `${tn} صار النائب` : `${tn} ما عاد النائب`); save(); return { ok: true }; }
    if (b.action === 'transfer') { if (!tr || target === u.id) return { error: 'ما تقدر' }; t.leader = target; if (t.deputy === target) t.deputy = u.id; logT(t, `${tn} صار القائد`); save(); return { ok: true }; }
    if (b.action === 'edit') {
      const name = String(b.name || t.name).replace(/\s+/g, ' ').trim(); if (!okName(name)) return { error: 'الاسم غلط أو فيه كلام مسيء' };
      if (Object.values(db.teams).some(x => !x.deleted && x !== t && x.name.toLowerCase() === name.toLowerCase())) return { error: 'في فريق بنفس الاسم' };
      const desc = String(b.desc ?? t.desc).replace(/[<>]/g, '').trim().slice(0, 200); if (BAD.test(desc)) return { error: 'الوصف فيه كلام مسيء' };
      Object.assign(t, { name, desc, icon: ICONS.includes(b.icon) ? b.icon : t.icon, color: COLORS.includes(b.color) ? b.color : t.color }); save(); return { ok: true };
    }
    return { error: 'مو معروف' };
  }

  // ================= النقاط (من نتائج حقيقية بس) =================
  // يحتسب للفريق بس إذا: الحساب عمره ساعة أو أكثر، وانضم للفريق قبل بداية اليوم، والنتيجة ما انحسبت قبل، وما تجاوز نفس الجهاز ٣ حسابات باليوم
  function eligible(u, t, ip) {
    if (Date.now() - Date.parse(u.created) < 3600e3) return 'الحساب جديد (أقل من ساعة)، النتيجة ما تنحسب للفريق';
    const today = Date.parse(dayOf(Date.now()) + 'T00:00:00+04:00');
    if (Date.parse(t.joined[u.id] || 0) > today) return 'انضميت للفريق اليوم، نتائجك تنحسب من بكرة';
    const k = 'ip|' + ipk(ip) + '|' + dayOf(Date.now()), n = db.teamCredits[k] || [];
    if (!n.includes(u.id) && n.length >= 3) return 'أكثر من ٣ حسابات من نفس الجهاز اليوم، النتيجة ما تنحسب';
    if (!n.includes(u.id)) db.teamCredits[k] = [...n, u.id];
    return null;
  }
  function onPuzzle(u, ip, r) {
    // ينادى بعد ما السيرفر يتحقق من جواب لغز اليوم
    if (!u || !u.team || r.error) return null; const t = T(u.team); if (!t) return null;
    const key = `pz|${u.id}|${r.day}`; if (db.teamCredits[key]) return { already: true };
    db.teamCredits[key] = r.correct ? 1 : -1;
    if (!r.correct) { save(); return { pts: 0 }; }
    const why = eligible(u, t, ip); if (why) { save(); return { pts: 0, note: why }; }
    addPts(t, PTS.puzzle, `${u.display} حل لغز اليوم`);
    // تحدي جماعي يومي: إذا ٣ أعضاء أو أكثر حلّوا لغز اليوم صح
    const solved = t.members.filter(m => db.teamCredits[`pz|${m}|${r.day}`] === 1).length, gk = `grp|${t.id}|${r.day}`;
    if (solved >= 3 && !db.teamCredits[gk]) { db.teamCredits[gk] = 1; addPts(t, PTS.groupDay, `🎯 تحدي اليوم الجماعي: ${solved} أعضاء حلّوا اللغز`); }
    // تحدي الأسبوع: الفريق حل اللغز في ٥ أيام مختلفة من الأسبوع
    const w = weekOf(Date.now()), days = new Set(Object.keys(db.teamCredits).filter(k => k.startsWith('pz|') && db.teamCredits[k] === 1 && t.members.includes(k.split('|')[1]) && weekOf(Date.parse(k.split('|')[2] + 'T12:00:00+04:00')) === w).map(k => k.split('|')[2]));
    const wk = `wk|${t.id}|${w}`; if (days.size >= 5 && !db.teamCredits[wk]) { db.teamCredits[wk] = 1; addPts(t, PTS.activeWeek, '🏆 تحدي الأسبوع: الفريق حل اللغز ٥ أيام'); }
    prune(); save(); return { pts: PTS.puzzle };
  }
  function prune() { const cut = dayOf(Date.now() - 21 * 864e5); for (const k of Object.keys(db.teamCredits)) { const d = (k.match(/\d{4}-\d{2}-\d{2}/) || [])[0]; if (d && d < cut) delete db.teamCredits[k]; } }
  // مسابقة الأسبوع: نفس الأسئلة للكل (من أرشيف الموقع)، مرة وحدة لكل حساب، والتصحيح في السيرفر
  const quizS = new Map();
  function quizStart(u) {
    const w = weekOf(Date.now()), key = `qz|${u.id}|${w}`;
    if (db.teamCredits[key] !== undefined) return { done: true, score: db.teamCredits[key], week: w };
    const qs = buildQuiz('teams-' + w, 10); if (qs.length < 5) return { error: 'الأرشيف للحين ما فيه مقاطع كافية للمسابقة' };
    for (const [k, s] of quizS) if (Date.now() - s.start > 30 * 60e3) quizS.delete(k);
    const sid = id(9); quizS.set(sid, { uid: u.id, w, qs, ans: [], start: Date.now(), last: Date.now() });
    return { sid, week: w, total: qs.length, questions: qs.map(({ a, ...q }) => q) };
  }
  function quizAnswer(u, ip, b) {
    const s = quizS.get(String(b.sid || '')); if (!s || s.uid !== u.id) return { error: 'الجلسة انتهت، ابدأ من جديد' };
    const n = Math.floor(+b.n), i = Math.floor(+b.i); if (n !== s.ans.length || !(i >= 0 && i < 4)) return { error: 'ترتيب الأسئلة غلط' };
    if (Date.now() - s.last < 1200) return { error: 'بسرعة! خذ وقتك' };   // أسرع من ثانية = غالباً برنامج
    s.last = Date.now(); const ok = i === s.qs[n].a; s.ans.push(ok);
    const out = { correct: ok, a: s.qs[n].a, done: s.ans.length >= s.qs.length };
    if (out.done) {
      quizS.delete(String(b.sid)); const score = s.ans.filter(Boolean).length, key = `qz|${u.id}|${s.w}`;
      if (db.teamCredits[key] === undefined) {
        db.teamCredits[key] = score; out.score = score;
        const t = u.team && T(u.team);
        if (t && score) { const why = eligible(u, t, ip); if (why) out.note = why; else { addPts(t, score * PTS.quizQ, `${u.display} جاب ${score} من ${s.qs.length} في مسابقة الأسبوع`); out.pts = score * PTS.quizQ; } }
        save();
      }
    }
    return out;
  }

  // ================= العرض =================
  const card = t => ({ id: t.id, name: t.name, icon: t.icon, color: t.color, desc: t.desc, n: t.members.length, total: t.points.total, week: t.points.weeks[weekOf(Date.now())] || 0 });
  function ranking(scope = 'week') {
    const L = Object.values(db.teams).filter(t => !t.deleted && !t.hidden).map(card).sort(scope === 'all' ? (a, b) => b.total - a.total : (a, b) => b.week - a.week || b.total - a.total);
    return { scope, week: weekOf(Date.now()), items: L.slice(0, 100), points: PTS, total: L.length };
  }
  function page(tid, viewer) {
    const t = T(tid); if (!t || t.hidden) return null;
    const r = viewer ? role(t, viewer.id) : null, today = dayOf(Date.now()), w = weekOf(Date.now());
    const mem = t.members.map(m => ({ id: m, name: db.users[m]?.display || '—', role: role(t, m), roleName: RN[role(t, m)], since: t.joined[m], today: db.teamCredits[`pz|${m}|${today}`] === 1, quiz: db.teamCredits[`qz|${m}|${w}`] ?? null }))
      .sort((a, b) => ({ leader: 0, deputy: 1, member: 2 }[a.role] - { leader: 0, deputy: 1, member: 2 }[b.role]));
    const rank = Object.values(db.teams).filter(x => !x.deleted && !x.hidden).sort((a, b) => (b.points.weeks[w] || 0) - (a.points.weeks[w] || 0) || b.points.total - a.points.total).findIndex(x => x.id === t.id) + 1;
    return { ...card(t), created: t.created, rank, members: mem, log: t.log.slice(0, 40), my: r, roleName: r ? RN[r] : null, code: r && r !== 'member' ? t.code : null,
      challenges: { today: { solved: mem.filter(m => m.today).length, need: 3, done: !!db.teamCredits[`grp|${t.id}|${today}`] }, week: { days: new Set(Object.keys(db.teamCredits).filter(k => k.startsWith('pz|') && db.teamCredits[k] === 1 && t.members.includes(k.split('|')[1]) && weekOf(Date.parse(k.split('|')[2] + 'T12:00:00+04:00')) === w).map(k => k.split('|')[2])).size, need: 5, done: !!db.teamCredits[`wk|${t.id}|${w}`] } },
      maxMembers: MAX, points: PTS };
  }
  function report(u, ip, b) {
    if (limited('rp:' + ipk(ip), 5, 3600e3)) return { error: 'بلاغات كثيرة، جرّب بعد ساعة' };
    const t = T(String(b.tid || '')); if (!t) return { error: 'الفريق مو موجود' };
    const why = String(b.why || '').replace(/[<>]/g, '').trim().slice(0, 300); if (why.length < 5) return { error: 'اكتب سبب البلاغ' };
    db.teamReports.unshift({ id: id(4), tid: t.id, name: t.name, why, by: u ? u.display : null, at: now(), status: 'new' }); db.teamReports.length = Math.min(db.teamReports.length, 500); save();
    return { ok: true };
  }
  function admin(route, b, send, res) {
    const r = x => send(res, x.error ? 400 : 200, x);
    if (route === 'tm-list') return r({ teams: Object.values(db.teams).filter(t => !t.deleted).map(t => ({ ...card(t), hidden: !!t.hidden, leader: db.users[t.leader]?.display, members: t.members.map(m => ({ id: m, name: db.users[m]?.display, banned: !!db.users[m]?.banned })) })), reports: db.teamReports.filter(x => x.status === 'new'), users: Object.keys(db.users).length });
    if (route === 'tm-hide') { const t = T(b.tid); if (!t) return r({ error: 'مو موجود' }); t.hidden = !t.hidden; save(); return r({ ok: true }); }
    if (route === 'tm-rename') { const t = T(b.tid); if (!t) return r({ error: 'مو موجود' }); const n = String(b.name || '').trim(); if (!okName(n)) return r({ error: 'الاسم غلط' }); t.name = n; if (b.clearDesc) t.desc = ''; logT(t, 'الإدارة عدّلت اسم الفريق'); save(); return r({ ok: true }); }
    if (route === 'tm-delete') { const t = T(b.tid); if (!t) return r({ error: 'مو موجود' }); for (const m of t.members) if (db.users[m]) db.users[m].team = null; t.deleted = now(); save(); return r({ ok: true }); }
    if (route === 'tm-kick') { const t = T(b.tid), u = db.users[b.uid]; if (!t || !u) return r({ error: 'مو موجود' }); if (t.leader === u.id && t.members.length > 1) return r({ error: 'هذا القائد، احذف الفريق أو خلّه ينقل القيادة' }); leave(u); return r({ ok: true }); }
    if (route === 'tm-ban') { const u = db.users[b.uid]; if (!u) return r({ error: 'مو موجود' }); u.banned = !u.banned; if (u.banned) { if (u.team) leave(u); for (const [k, s] of Object.entries(db.userSess)) if (s.uid === u.id) delete db.userSess[k]; } save(); return r({ ok: true }); }
    if (route === 'tm-report') { const x = db.teamReports.find(q => q.id === b.id); if (!x) return r({ error: 'مو موجود' }); x.status = 'done'; save(); return r({ ok: true }); }
    return false;
  }
  return { signup, login, logout, who, deleteMe, create, join, leave, manage, onPuzzle, quizStart, quizAnswer, ranking, page, report, admin, pubUser, ICONS, COLORS };
};
