// لعبة المحققين: ألغاز يكتبها صاحب الموقع عن قصص البلدة، والزوار يحلونها ويجمعون نقاط ورتب
// لعبة خيالية من قصص الرول بلاي، مو تحقيق حقيقي
// الجواب الصح ما يطلع للمتصفح أبداً، وكل لاعب له محاولة وحدة لكل لغز
'use strict';
const crypto = require('node:crypto');

module.exports = function detective({ db, save, publicVideo }) {
  db.det ??= { puzzles: [], players: {} };
  const RANKS = [[0, 'متدرب'], [20, 'محقق مبتدئ'], [60, 'محقق ميداني'], [120, 'محقق محترف'], [200, 'محقق جنائي'],
    [320, 'محقق خاص'], [480, 'كبير المحققين'], [700, 'رئيس الاستخبارات'], [1000, 'المحقق الأسطوري'], [1500, 'شبح البلدة']];
  const PTS = { 'سهل': 10, 'متوسط': 20, 'صعب': 35 };
  const BAD = /https?:|www\.|\.com|ريسبكت|respect|جناز[ةه]/i;
  const joins = new Map();
  // ألغاز أولى مبنية على عناوين مقاطع حقيقية في الأرشيف، الجواب مأخوذ من العنوان نفسه (تنضاف مرة وحدة)
  if (!db.state.detSeed) {
    const SEED = [
      ['المداهمة الكبرى', 'سهل', '2024-04-16', 'في ١٦ أبريل ٢٠٢٤ نزل مقطع من قناة SXB صار من أكثر مقاطع ميستري مشاهدة، عنوانه يتكلم عن مداهمة على مستري تاون. شوف الدليل.', 'حسب عنوان المقطع، مين اللي قرر يداهم مستري تاون؟', ['كيلر تشاندلر', 'فلاديمير انتونيوس', 'عبدالصمد القرشي', 'سعدون سعد'], 0, ['اسمه في أول العنوان'], 'عنوان المقطع: «كيلر تشاندلر قرر يداهم مستري تاون 😡🔥 (شبيب خاين 😨)».', ['vcmSA4Wh7tI']],
      ['الخاين في المداهمة', 'متوسط', '2024-04-17', 'نفس يوم المداهمة الكبرى نزل أكثر من مقطع عنها، وكلها تذكر إن في واحد خان. الأدلة قدامك.', 'حسب عناوين المقاطع، مين انوصف بإنه «خاين»؟', ['شبيب', 'فاندام', 'شايمون', 'مستر تي'], 0, ['الاسم مكتوب بين قوسين في العنوان', 'اسمه يبدأ بحرف الشين'], 'العنوانين يقولون: «(شبيب خاين)».', ['vcmSA4Wh7tI', '2V6Sg4r9ktE']],
      ['خطف في السكراب', 'متوسط', '2025-11-24', 'في ٢٤ نوفمبر ٢٠٢٥ نزل مقطعين من قناة Saif Ahmad عن خطف صار بين عصابة السكراب والـ CIA.', 'حسب الأدلة، فاندام لما خطف أحد أعضاء السكراب، وش طلب منه؟', ['يجيب شايمون', 'يسلّم سلاحه', 'يترك العصابة', 'يدفع فدية'], 0, ['الجواب اسم شخص', 'نفس الاسم اللي مع فاندام في مقاطع ثانية'], 'عنوان المقطع: «قام فاندام بخطف أحد أعضاء السكراب و طلب منه احضار شايمون».', ['QUdnrwKhsA8', 'W-ADez5ftkU']],
      ['عضو جديد', 'سهل', '2025-12-11', 'في ١١ ديسمبر ٢٠٢٥ انتشر مقطع عن انضمام شخصية معروفة لجهة جديدة.', 'حسب عنوان المقطع، بكر باكور انضم لأي جهة؟', ['CIA', 'IAA', 'السوات', 'السكراب جانق'], 0, ['جهة اسمها ٣ حروف إنجليزية'], 'عنوان المقطع: «انضمام بكر باكور الCIA».', ['otjg5Lxa618']],
      ['البيان الرسمي', 'صعب', '2026-12-11', 'في ١١ ديسمبر ٢٠٢٦ نزل من قناة MT_KAIDO مقطعين ورا بعض: تصريح، وبعده بشوي بيان رسمي من جهة IAA.', 'حسب عنوان مقطع البيان، مين «الرئيس المكلف» في IAA؟', ['عبدالله الشمري', 'أسامة فايز', 'ألفا', 'علي الهاشمي'], 0, ['مو هو صاحب التصريح', 'اسم عائلته الشمري'], 'عنوان المقطع: «بيان رسمي من IAA الرئيس المكلف عبدالله الشمري».', ['ihGFZ0FFXTU', 'zELh5YE3dK4']],
      ['الغدر', 'متوسط', '2026-08-09', 'في صيف ٢٠٢٦ نزّلت قناة CIA-osamah مقاطع عن أحداث صارت لها، منها غدر، ومنها قبض ومحاكمة.', 'حسب عنوان المقطع، من أي عصابة انغدر؟', ['السكراب', 'الفاميليا', 'عصابة فنجال', 'السوات'], 0, ['نفس العصابة اللي خطفت الـ CIA قبل'], 'عنوان المقطع: «انغدر من عصابة السكراب».', ['e-v31HDelaI', 'xJ9XMGbWE0o']],
      ['سيارة الهاشمي', 'سهل', '2025-10-11', 'في ١١ أكتوبر ٢٠٢٥ نزّلت قناة LevelOne مقطع عن سيارة علي الهاشمي.', 'حسب عنوان المقطع، وش صار لسيارة الهاشمي؟', ['أخذوها رايح جاي', 'انحرقت', 'انصادت في مداهمة', 'باعها'], 0, ['العنوان فيه «ههه»'], 'عنوان المقطع: «سيارة الهاشمي اخذوها رايح جاي ههه».', ['F701hzRwLBw']],
    ];
    for (const [title, diff, date, story, question, options, answer, hints, explain, videos] of SEED) {
      const v = videos.filter(id => db.videos[id]); if (!v.length) continue;
      // نخلط الخيارات عشان الجواب الصح ما يكون دايماً أول واحد
      const right = options[answer], opts = [...options];
      for (let i = opts.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [opts[i], opts[j]] = [opts[j], opts[i]]; }
      db.det.puzzles.push({ id: 'z' + crypto.randomBytes(4).toString('hex'), title, diff, date, story, question, options: opts, answer: opts.indexOf(right), hints, explain: explain + ' (الجواب مأخوذ من عنوان المقطع نفسه)', videos: v, caseId: '', active: true, created: new Date().toISOString(), solvedBy: 0, tries: 0 });
    }
    db.state.detSeed = 1; save();
  }
  const hashTok = t => crypto.createHash('sha256').update(String(t)).digest('hex');
  const rankOf = pts => { let r = 0; RANKS.forEach(([p], i) => { if (pts >= p) r = i; }); return { n: r + 1, name: RANKS[r][1], next: RANKS[r + 1] ? { name: RANKS[r + 1][1], at: RANKS[r + 1][0] } : null }; };
  const player = tok => { if (!/^[a-f0-9]{48}$/.test(tok || '')) return null; return db.det.players[hashTok(tok)] || null; };
  function badges(p) {
    const s = Object.values(p.solved || {}), ok = s.filter(x => x.ok);
    const out = [];
    if (ok.length >= 1) out.push({ k: 'first', name: 'أول قضية', icon: '🔎' });
    if (ok.length >= 5) out.push({ k: 'five', name: '٥ قضايا محلولة', icon: '🗂️' });
    if (ok.length >= 15) out.push({ k: 'fifteen', name: '١٥ قضية محلولة', icon: '🏅' });
    if (ok.some(x => !x.hints)) out.push({ k: 'clean', name: 'حلّها بدون تلميح', icon: '🧠' });
    if (ok.some(x => x.diff === 'صعب')) out.push({ k: 'hard', name: 'حل قضية صعبة', icon: '💀' });
    if (ok.length >= 3 && ok.length === s.length) out.push({ k: 'perfect', name: 'ما غلط ولا مرة', icon: '🎯' });
    return out;
  }
  const vids = ids => ids.map(id => db.videos[id]).filter(v => v && !v.hidden).map(v => { const o = publicVideo(v); delete o.desc; return o; });
  function pubPuzzle(z, p, full) {
    const st = p && p.solved[z.id], used = (p && p.hints[z.id]) || 0;
    const o = { id: z.id, title: z.title, diff: z.diff, pts: PTS[z.diff], date: z.date, hintsN: z.hints.length, solvedBy: z.solvedBy || 0, tries: z.tries || 0,
      done: st ? { ok: st.ok, pts: st.pts } : null, caseId: z.caseId || '' };
    if (full) Object.assign(o, { story: z.story, question: z.question, options: z.options, hints: z.hints.slice(0, st ? z.hints.length : used), used,
      videos: vids(z.videos), answer: st ? z.answer : undefined, explain: st ? z.explain : undefined });
    return o;
  }
  const active = () => db.det.puzzles.filter(z => z.active).sort((a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created));
  function board() {
    return Object.values(db.det.players).filter(p => p.pts > 0).sort((a, b) => b.pts - a.pts || a.at.localeCompare(b.at)).slice(0, 50)
      .map((p, i) => ({ i: i + 1, name: p.name, pts: p.pts, rank: rankOf(p.pts).name, solved: Object.values(p.solved).filter(x => x.ok).length }));
  }
  function me(p) { return p ? { name: p.name, pts: p.pts, rank: rankOf(p.pts), badges: badges(p), solved: Object.values(p.solved).filter(x => x.ok).length, played: Object.keys(p.solved).length } : null; }

  async function route(req, res, p, Q, ip, h) {
    const { send, readBody } = h;
    if (req.method === 'GET' && p === '/api/det') {
      const pl = player(req.headers['x-det']);
      return send(res, 200, { puzzles: active().map(z => pubPuzzle(z, pl, false)), board: board(), me: me(pl), ranks: RANKS.map(([at, name]) => ({ at, name })) }, undefined, { 'Cache-Control': 'no-store' });
    }
    if (req.method === 'GET' && /^\/api\/det\/z[a-f0-9]{8}$/.test(p)) {
      const z = db.det.puzzles.find(x => x.id === p.slice(9) && x.active); if (!z) return send(res, 404, { error: 'القضية مو موجودة' });
      return send(res, 200, pubPuzzle(z, player(req.headers['x-det']), true), undefined, { 'Cache-Control': 'no-store' });
    }
    if (req.method !== 'POST' || !p.startsWith('/api/det/')) return false;
    if (req.headers['x-mt'] !== '1') return send(res, 403, { error: 'طلب مرفوض' });
    const b = await readBody(req);
    if (p === '/api/det/join') {
      const name = String(b.name || '').replace(/\s+/g, ' ').trim().slice(0, 20);
      if (name.length < 2) return send(res, 400, { error: 'اكتب اسم المحقق (حرفين أو أكثر)' });
      if (BAD.test(name)) return send(res, 400, { error: 'الاسم فيه كلام ممنوع' });
      if (Object.values(db.det.players).some(x => x.name === name)) return send(res, 400, { error: 'هالاسم مأخوذ، اختار اسم ثاني' });
      const now = Date.now(), list = (joins.get(ip) || []).filter(t => now - t < 864e5);
      if (list.length >= 3) return send(res, 429, { error: 'سوّيت ملفات كثيرة اليوم' });
      list.push(now); joins.set(ip, list);
      const tok = crypto.randomBytes(24).toString('hex');
      db.det.players[hashTok(tok)] = { name, pts: 0, solved: {}, hints: {}, at: new Date().toISOString() };
      save(); return send(res, 200, { token: tok, me: me(db.det.players[hashTok(tok)]) });
    }
    const pl = player(b.token); if (!pl) return send(res, 401, { error: 'سوّ ملف محقق أول' });
    const z = db.det.puzzles.find(x => x.id === String(b.id) && x.active); if (!z) return send(res, 404, { error: 'القضية مو موجودة' });
    if (p === '/api/det/hint') {
      if (pl.solved[z.id]) return send(res, 400, { error: 'خلصت هالقضية' });
      const used = pl.hints[z.id] || 0; if (used >= z.hints.length) return send(res, 400, { error: 'ما في تلميحات ثانية' });
      pl.hints[z.id] = used + 1; save();
      return send(res, 200, { hints: z.hints.slice(0, used + 1), used: used + 1 });
    }
    if (p === '/api/det/answer') {
      if (pl.solved[z.id]) return send(res, 400, { error: 'جاوبت على هالقضية من قبل' });
      const i = Number(b.choice); if (!Number.isInteger(i) || i < 0 || i >= z.options.length) return send(res, 400, { error: 'اختار جواب' });
      const used = pl.hints[z.id] || 0, ok = i === z.answer;
      const pts = ok ? Math.max(Math.round(PTS[z.diff] * 0.25), Math.round(PTS[z.diff] * (1 - 0.25 * used))) : 0;
      pl.solved[z.id] = { ok, pts, hints: used, diff: z.diff, at: new Date().toISOString() };
      pl.pts += pts; z.tries = (z.tries || 0) + 1; if (ok) z.solvedBy = (z.solvedBy || 0) + 1;
      save();
      return send(res, 200, { ok, pts, answer: z.answer, explain: z.explain, me: me(pl) });
    }
    return send(res, 404, { error: 'مو موجود' });
  }

  // ---------- اللوحة ----------
  const ytId = s => (/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/.exec(s) || /^\s*([\w-]{11})\s*$/.exec(s) || [])[1];
  function admin(route, body, res, send) {
    if (route === 'det') return send(res, 200, { puzzles: [...db.det.puzzles].sort((a, b) => b.created.localeCompare(a.created)), players: Object.keys(db.det.players).length, cases: (db.cases || []).map(c => ({ id: c.id, title: c.title })) });
    if (route === 'det-save') {
      const t = (x, n) => String(x || '').trim().slice(0, n);
      const title = t(body.title, 100), story = t(body.story, 3000), question = t(body.question, 300), explain = t(body.explain, 1500);
      const options = (body.options || []).map(o => t(o, 100)).filter(Boolean).slice(0, 5);
      const hints = String(body.hints || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 3).map(x => x.slice(0, 300));
      const answer = Number(body.answer), diff = PTS[body.diff] ? body.diff : 'متوسط';
      if (!title || !story || !question) return send(res, 400, { error: 'اكتب العنوان والقصة والسؤال' });
      if (options.length < 2) return send(res, 400, { error: 'اكتب خيارين على الأقل' });
      if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) return send(res, 400, { error: 'اختار الجواب الصح' });
      const lines = String(body.videos || '').split(/\s+/).filter(Boolean), videos = [], bad = [];
      for (const l of lines) { const id = ytId(l); if (id && db.videos[id]) { if (!videos.includes(id)) videos.push(id); } else bad.push(l); }
      if (bad.length) return send(res, 400, { error: 'هذي الروابط مو في أرشيف الموقع: ' + bad.slice(0, 3).join(' ، ') });
      const caseId = (db.cases || []).some(c => c.id === body.caseId) ? body.caseId : '';
      const date = /^\d{4}-\d{2}-\d{2}$/.test(body.date || '') ? body.date : new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
      const ex = db.det.puzzles.find(z => z.id === body.id);
      const data = { title, story, question, options, answer, hints, diff, explain, videos, caseId, date, active: body.active !== false };
      if (ex) {
        // إذا تغيّر الجواب بعد ما ناس جاوبت، ما نغيّر نقاطهم (نحفظ اللي صار)
        Object.assign(ex, data);
      } else db.det.puzzles.push({ id: 'z' + crypto.randomBytes(4).toString('hex'), ...data, created: new Date().toISOString(), solvedBy: 0, tries: 0 });
      save(); return send(res, 200, { ok: true });
    }
    if (route === 'det-delete') { db.det.puzzles = db.det.puzzles.filter(z => z.id !== body.id); save(); return send(res, 200, { ok: true }); }
    return false;
  }
  return { route, admin };
};
