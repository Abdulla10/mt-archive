// الملفات السوداء: أرشيف ألغاز وملفات بخمس مستويات سرية
// - كل شي يتقرر في السيرفر: الصلاحية، فتح الملف، صحة الجواب، النقاط، الرتبة
// - محتوى الملف المقفل ما يطلع من السيرفر أبداً، والجواب الصح ما يطلع للمتصفح
// - الملف إما «موثّق» (مبني على مقاطع حقيقية في الأرشيف) أو «خيالي» (قصة ترفيهية من الموقع) ومكتوب عليه واضح
// - اللاعب نفس ملف المحقق في لعبة المحققين (توكن واحد)
'use strict';
const crypto = require('node:crypto');

module.exports = function blackfiles({ db, save, publicVideo, log }) {
  db.det ??= { puzzles: [], players: {} };
  db.bf ??= { files: [], evidence: [], missions: [], log: [] };
  const RANKS = [[0, 'مجهول'], [10, 'مراقب'], [20, 'عميل مبتدئ'], [40, 'عميل ميداني'], [70, 'محلل استخبارات'],
    [110, 'محقق سري'], [160, 'عميل الظل'], [230, 'العميل الأسود'], [320, 'شبح البلدة'], [450, 'المجهول الأعظم']];
  const LEVELS = ['', 'ملفات عامة', 'ملفات مقيدة', 'ملفات سرية', 'ملفات شديدة السرية', 'الملفات السوداء المحظورة'];
  const TYPES = { base64: 'Base64', caesar: 'شفرة قيصر', binary: 'ثنائي Binary', hex: 'Hexadecimal', morse: 'شفرة مورس', vigenere: 'شفرة فيجنير', text: 'سؤال' };
  const STATUS = ['مفتوح', 'مغلق', 'قيد التحقيق', 'غير مكتمل', 'مؤرشف'];
  const hashTok = t => crypto.createHash('sha256').update(String(t)).digest('hex');
  const player = tok => (/^[a-f0-9]{48}$/.test(tok || '') && db.det.players[hashTok(tok)]) || null;
  const bfOf = p => (p.bf ??= { xp: 0, files: {}, tries: {}, hints: {}, ev: {}, missions: {} });
  const rankOf = xp => { let r = 0; RANKS.forEach(([a], i) => { if (xp >= a) r = i; }); return { n: r + 1, name: RANKS[r][1], next: RANKS[r + 1] ? { name: RANKS[r + 1][1], at: RANKS[r + 1][0] } : null }; };
  const norm = s => String(s || '').normalize('NFKC').toUpperCase().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\s\-_.،,]+/g, '');

  // ---------- محرك الشفرات (يولّد النص المشفّر من الجواب، في السيرفر) ----------
  const MORSE = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..', 0: '-----', 1: '.----', 2: '..---', 3: '...--', 4: '....-', 5: '.....', 6: '-....', 7: '--...', 8: '---..', 9: '----.' };
  const shift = (s, k) => s.replace(/[A-Z]/g, c => String.fromCharCode((c.charCodeAt(0) - 65 + k + 26) % 26 + 65));
  function encode(type, plain, key) {
    const P = String(plain).toUpperCase();
    switch (type) {
      case 'base64': return Buffer.from(String(plain), 'utf8').toString('base64');
      case 'caesar': return shift(P, +key || 3);
      case 'binary': return [...Buffer.from(P, 'utf8')].map(b => b.toString(2).padStart(8, '0')).join(' ');
      case 'hex': return Buffer.from(P, 'utf8').toString('hex').toUpperCase().replace(/(..)/g, '$1 ').trim();
      case 'morse': return P.split('').map(c => c === ' ' ? '/' : MORSE[c] || '').join(' ');
      case 'vigenere': { const K = String(key || 'KEY').toUpperCase().replace(/[^A-Z]/g, '') || 'KEY'; let j = 0;
        return P.replace(/[A-Z]/g, c => shift(c, K.charCodeAt(j++ % K.length) - 65)); }
      default: return '';
    }
  }
  const latinOnly = ['caesar', 'morse', 'vigenere'];

  // ---------- محتوى أوّلي (مرة وحدة) ----------
  // الملفات «الموثّقة» مبنية على عناوين مقاطع حقيقية في الأرشيف، والجواب مأخوذ من العنوان
  if (!db.state.bfSeed) {
    const today = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
    const SEED = [
      [1, 'الرسالة الأولى: المداهمة الكبرى', 'موثّق', '2024-04-16', 'مغلق', 'base64', 'KELLER', '', 'فك الرسالة المشفّرة بـ Base64. الجواب اسم الشخصية اللي قرر يداهم مستري تاون في أشهر مقطع من أبريل ٢٠٢٤، بالإنجليزي.',
        ['Base64 تحويل يقلب النص لحروف وأرقام. حط النص في أي أداة «Base64 decode»', 'الاسم يبدأ بحرف K'],
        'في ١٦ أبريل ٢٠٢٤ نزل من قناة SXB مقطع عنوانه «كيلر تشاندلر قرر يداهم مستري تاون (شبيب خاين)»، وصار من أكثر مقاطع ميستري مشاهدة. بنفس اليوم نزل مقطع ثاني بنفس العنوان من قناة ثانية. العناوين ما تبيّن نتيجة المداهمة.',
        ['vcmSA4Wh7tI', '2V6Sg4r9ktE'], ['١٦ أبريل ٢٠٢٤: نزول مقطع SXB عن قرار المداهمة', 'نفس اليوم: مقطع ثاني بنفس الحدث من قناة ثانية'], 0, 10],
      [1, 'الإشارة: عضو جديد', 'موثّق', '2025-12-11', 'مغلق', 'morse', 'CIA', '', 'فك شفرة مورس (نقطة وشَرطة). الجواب اسم الجهة اللي انضم لها بكر باكور.',
        ['كل حرف مفصول بمسافة. ‎.-‎ = A و ‎-.-.‎ = C', 'الجواب ٣ حروف'],
        'في ١١ ديسمبر ٢٠٢٥ نزل مقطع من قناة Saif Ahmad عنوانه «انضمام بكر باكور الCIA».', ['otjg5Lxa618'], ['١١ ديسمبر ٢٠٢٥: نزول مقطع الانضمام'], 0, 10],
      [2, 'عملية الخطف', 'موثّق', '2025-11-24', 'قيد التحقيق', 'caesar', 'SCRAP', '3', 'شفرة قيصر: كل حرف انزاح ٣ خانات لقدّام في الأبجدية الإنجليزية. رجّعه ٣ خانات. الجواب اسم العصابة بالإنجليزي.',
        ['F تصير C ، و V تصير S', 'العصابة اللي خطفت الـ CIA'],
        'في ٢٤ نوفمبر ٢٠٢٥ نزّلت قناة Saif Ahmad مقطعين: «عصابت السكراب تخطف الcia» و«قام فاندام بخطف أحد أعضاء السكراب و طلب منه احضار شايمون». العناوين ما تقول إذا الحدثين مرتبطين.',
        ['W-ADez5ftkU', 'QUdnrwKhsA8'], ['٢٤ نوفمبر ٢٠٢٥: مقطع خطف الـ CIA', 'نفس اليوم: مقطع خطف فاندام لعضو من السكراب'], 20, 20],
      [3, 'البيان الرسمي', 'موثّق', '2026-12-11', 'قيد التحقيق', 'binary', 'IAA', '', 'كل مجموعة من ٨ أرقام (0 و 1) تمثل حرف إنجليزي. حوّلها وتطلع لك اسم الجهة اللي أصدرت البيان.',
        ['01001001 = I', 'الجواب ٣ حروف، آخر حرفين نفس بعض'],
        'في ١١ ديسمبر ٢٠٢٦ نزّلت قناة MT_KAIDO «تصريح اسامة عن الفا»، وبعده بشوي «بيان رسمي من IAA الرئيس المكلف عبدالله الشمري». العناوين ما توضح محتوى البيان.',
        ['zELh5YE3dK4', 'ihGFZ0FFXTU'], ['١١ ديسمبر ٢٠٢٦: تصريح أسامة عن ألفا', 'بعده بشوي: بيان IAA'], 40, 35],
      [4, 'خاين الداخلية', 'موثّق', '2025-03-09', 'غير مكتمل', 'hex', 'TRAITOR', '', 'كل رقمين Hex يمثلون حرف إنجليزي. الجواب كلمة إنجليزية معناها «خاين».',
        ['54 = T و 52 = R', '٧ حروف'],
        'في ٩ مارس ٢٠٢٥ نزّلت قناة xEiD مقطع قرابة ٤٩ دقيقة عنوانه «التحقيق معا خاين الداخلية ولكن صادفتنا مصيبة». العنوان ما يذكر اسم الخاين.',
        ['5jLDR-drkws'], ['٩ مارس ٢٠٢٥: مقطع التحقيق'], 70, 50],
      [5, 'الملف الأسود: شبح البلدة', 'خيالي', today, 'مؤرشف', 'vigenere', 'GHOST', 'TOWN', 'شفرة فيجنير بالمفتاح TOWN: كل حرف من المفتاح يقول كم خانة تنزاح الحروف (T=19 ، O=14 ، W=22 ، N=13). رجّعها.',
        ['أول حرف Z ناقص T يرجع G', 'الجواب ٥ حروف، وهو اسم أعلى رتبة قبل الأخيرة بالإنجليزي'],
        '⚠️ هذا الملف قصة خيالية من موقع البلدة الغامضة، مو حدث صار في السيرفر.\n\nيقولون إن في البلدة شخص ما أحد شاف وجهه. يطلع بس بالليل، يترك رسائل مشفّرة في أماكن غريبة، ويختفي قبل ما توصل الشرطة. ما أحد يعرف اسمه… الكل يسميه «شبح البلدة». اللي وصل لهالملف، صار واحد من القلة اللي يعرفون إن الشبح موجود.',
        [], ['قصة خيالية'], 160, 80],
    ];
    SEED.forEach(([level, title, kind, eventDate, status, type, answer, key, prompt, hints, body, videos, timeline, minXp, reward], i) => {
      db.bf.files.push({ id: 'b' + crypto.randomBytes(4).toString('hex'), no: String(i + 1).padStart(3, '0'), level, title, kind, eventDate, status,
        puzzle: { type, answer, key, prompt, hints }, body, videos: videos.filter(id => db.videos[id]), timeline, sources: [],
        req: { minXp, files: i > 0 && level > 1 ? [] : [] }, reward, active: true, created: new Date().toISOString() });
    });
    // أدلة مخفية في صفحات الموقع (لعبة)
    for (const [code, title, text, pts, where] of [
      ['ECHO-19', 'إشارة القطاعات', 'التقطت إشارة ضعيفة من مباشر القطاعات.', 10, 'مباشر القطاعات'],
      ['DUSK-07', 'مفتاح الأرشيف', 'لقيت مفتاح قديم مخبّى في آخر دستور العدل.', 10, 'دستور العدل'],
      ['RAVEN-33', 'ختم المحققين', 'ختم غريب على ملفات المحققين.', 10, 'لعبة المحققين'],
      ['NIGHT-52', 'ورقة ممزقة', 'قطعة ورق فيها رقم، مرمية في آخر صفحة الملفات السوداء.', 10, 'الملفات السوداء'],
      ['ORBIT-88', 'تردد مجهول', 'تردد غريب في صفحة البحث.', 10, 'البحث'],
    ]) db.bf.evidence.push({ id: 'e' + crypto.randomBytes(3).toString('hex'), code, title, text, pts, where, active: true });
    const end = new Date(Date.now() + 7 * 864e5).toISOString();
    db.bf.missions.push({ id: 'm' + crypto.randomBytes(3).toString('hex'), title: 'مهمة الأسبوع: افتح ملفين', type: 'files', target: 2, reward: 20, startsAt: new Date().toISOString(), endsAt: end, active: true });
    db.bf.missions.push({ id: 'm' + crypto.randomBytes(3).toString('hex'), title: 'مهمة الأسبوع: لاقي ٣ أدلة مخفية', type: 'evidence', target: 3, reward: 20, startsAt: new Date().toISOString(), endsAt: end, active: true });
    db.state.bfSeed = 1; save();
  }

  // نقل دليلين من أقسام انشالت (رادار البلدة وذاكرة البلدة) لأقسام موجودة
  if (db.bf?.evidence && !db.state.bfClueMove1) {
    const mv = { 'ECHO-19': ['إشارة القطاعات', 'التقطت إشارة ضعيفة من مباشر القطاعات.', 'مباشر القطاعات'], 'DUSK-07': ['مفتاح الأرشيف', 'لقيت مفتاح قديم مخبّى في آخر دستور العدل.', 'دستور العدل'] };
    for (const e of db.bf.evidence) if (mv[e.code]) [e.title, e.text, e.where] = mv[e.code];
    db.state.bfClueMove1 = 1; save();
  }

  // ---------- قواعد الفتح ----------
  const files = () => db.bf.files.filter(f => f.active).sort((a, b) => a.level - b.level || a.no.localeCompare(b.no));
  function canTry(f, b) {
    const why = [];
    if (b.xp < (f.req.minXp || 0)) why.push(`تحتاج ${f.req.minXp} نقطة (رتبة «${rankOf(f.req.minXp).name}»)`);
    for (const id of f.req.files || []) { const g = db.bf.files.find(x => x.id === id); if (g && !b.files[id]) why.push(`لازم تفتح ملف ${g.no} أول`); }
    return why;
  }
  const vids = ids => ids.map(id => db.videos[id]).filter(v => v && !v.hidden).map(v => { const o = publicVideo(v); delete o.desc; return o; });
  // البطاقة: المقفل يطلع منه بس العنوان والمستوى وشروط الفتح واللغز (النص المشفّر)
  function card(f, b) {
    const open = !!(b && b.files[f.id]), why = b ? canTry(f, b) : canTry(f, { xp: 0, files: {} });
    const o = { id: f.id, no: f.no, level: f.level, levelName: LEVELS[f.level], title: f.title, kind: f.kind, status: f.status, reward: f.reward, open,
      locked: !open, blocked: !open && why.length > 0, why, opens: f.opens || 0 };
    if (!open && !why.length) Object.assign(o, { puzzle: { type: f.puzzle.type, typeName: TYPES[f.puzzle.type], prompt: f.puzzle.prompt, cipher: f.puzzle.type === 'text' ? '' : encode(f.puzzle.type, f.puzzle.answer, f.puzzle.key),
      hints: f.puzzle.hints.slice(0, (b && b.hints[f.id]) || 0), hintsLeft: f.puzzle.hints.length - ((b && b.hints[f.id]) || 0) } });
    return o;
  }
  function full(f) {
    const ents = [...(db.characters || []), ...(db.factions || [])];
    const vs = vids(f.videos);
    const people = ents.filter(e => vs.some(v => (e.aliases || [e.name]).some(a => String(v.title).includes(a)))).map(e => ({ id: e.id, name: e.name }));
    return { body: f.body, videos: vs, timeline: f.timeline, eventDate: f.eventDate, people, sources: vs.map(v => ({ title: v.title, channel: v.channelTitle, date: v.publishedAt, id: v.id })),
      related: db.bf.files.filter(g => g.id !== f.id && g.active && g.videos.some(id => f.videos.includes(id))).map(g => ({ id: g.id, no: g.no, title: g.title })) };
  }
  function missionsOf(b) {
    const now = new Date().toISOString();
    return db.bf.missions.filter(m => m.active && m.startsAt <= now && m.endsAt > now).map(m => {
      const inWin = t => t >= m.startsAt && t < m.endsAt;
      const prog = m.type === 'files' ? Object.values(b.files).filter(x => inWin(x.at)).length : Object.values(b.ev).filter(t => inWin(t)).length;
      return { id: m.id, title: m.title, target: m.target, reward: m.reward, endsAt: m.endsAt, progress: Math.min(prog, m.target), done: prog >= m.target, claimed: !!b.missions[m.id] };
    });
  }
  function me(p) {
    if (!p) return null; const b = bfOf(p);
    return { name: p.name, xp: b.xp, rank: rankOf(b.xp), opened: Object.keys(b.files).length, total: files().length, evidence: Object.keys(b.ev).length,
      evTotal: db.bf.evidence.filter(e => e.active).length };
  }
  const audit = (what, who) => { db.bf.log.push({ at: new Date().toISOString(), what, who }); if (db.bf.log.length > 500) db.bf.log.splice(0, db.bf.log.length - 500); };

  async function route(req, res, p, Q, ip, h) {
    const { send, readBody } = h;
    if (!p.startsWith('/api/bf')) return false;
    const pl = player(req.method === 'GET' ? req.headers['x-det'] : null);
    if (req.method === 'GET' && p === '/api/bf') {
      const b = pl ? bfOf(pl) : null;
      return send(res, 200, { me: me(pl), files: files().map(f => card(f, b)), missions: b ? missionsOf(b) : [], ranks: RANKS.map(([at, name]) => ({ at, name })), levels: LEVELS.slice(1) }, undefined, { 'Cache-Control': 'no-store' });
    }
    if (req.method === 'GET' && /^\/api\/bf\/f\/b[a-f0-9]{8}$/.test(p)) {
      const f = db.bf.files.find(x => x.id === p.slice(10) && x.active); if (!f) return send(res, 404, { error: 'الملف مو موجود' });
      const b = pl ? bfOf(pl) : null;
      // الحماية: المحتوى ما يطلع إلا إذا الملف مفتوح في حساب اللاعب نفسه
      if (!b || !b.files[f.id]) return send(res, 403, { error: 'الملف مقفل', file: card(f, b) });
      return send(res, 200, { ...card(f, b), ...full(f) }, undefined, { 'Cache-Control': 'no-store' });
    }
    if (req.method === 'GET' && p === '/api/bf/evidence') {
      if (!pl) return send(res, 401, { error: 'سوّ ملف عميل أول' });
      const b = bfOf(pl);
      return send(res, 200, db.bf.evidence.filter(e => b.ev[e.code]).map(e => ({ code: e.code, title: e.title, text: e.text, pts: e.pts, at: b.ev[e.code] })), undefined, { 'Cache-Control': 'no-store' });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'غير مسموح' });
    if (req.headers['x-mt'] !== '1') return send(res, 403, { error: 'طلب مرفوض' });
    const body = await readBody(req);
    const pp = player(body.token); if (!pp) return send(res, 401, { error: 'سوّ ملف عميل أول' });
    const b = bfOf(pp);
    if (p === '/api/bf/decrypt') {
      const f = db.bf.files.find(x => x.id === String(body.id) && x.active); if (!f) return send(res, 404, { error: 'الملف مو موجود' });
      if (b.files[f.id]) return send(res, 200, { ok: true, already: true });
      const why = canTry(f, b); if (why.length) return send(res, 403, { error: 'الملف مقفل عليك: ' + why.join('، ') });
      // حماية من التخمين: ٨ محاولات بالساعة لكل ملف
      const now = Date.now(), tries = (b.tries[f.id] || []).filter(t => now - t < 3600e3);
      if (tries.length >= 8) return send(res, 429, { error: 'محاولات كثيرة على هالملف. جرّب بعد ساعة' });
      tries.push(now); b.tries[f.id] = tries;
      const ans = String(body.answer || '').slice(0, 80);
      if (norm(ans) !== norm(f.puzzle.answer)) { save(); return send(res, 200, { ok: false, left: 8 - tries.length }); }
      // الفتح والمكافأة مرة وحدة بس (السيرفر يشتغل طلب طلب، فما يصير مكافأتين لطلبين مع بعض)
      const used = b.hints[f.id] || 0, pts = Math.max(Math.round(f.reward * 0.4), Math.round(f.reward * (1 - 0.2 * used)));
      b.files[f.id] = { at: new Date().toISOString(), pts }; b.xp += pts; f.opens = (f.opens || 0) + 1; delete b.tries[f.id];
      audit(`فتح ملف ${f.no} (+${pts})`, pp.name); save();
      return send(res, 200, { ok: true, pts, me: me(pp) });
    }
    if (p === '/api/bf/hint') {
      const f = db.bf.files.find(x => x.id === String(body.id) && x.active); if (!f) return send(res, 404, { error: 'الملف مو موجود' });
      if (b.files[f.id]) return send(res, 400, { error: 'الملف مفتوح أصلاً' });
      if (canTry(f, b).length) return send(res, 403, { error: 'الملف مقفل عليك' });
      const used = b.hints[f.id] || 0; if (used >= f.puzzle.hints.length) return send(res, 400, { error: 'ما في تلميحات ثانية' });
      b.hints[f.id] = used + 1; save();
      return send(res, 200, { hints: f.puzzle.hints.slice(0, used + 1), hintsLeft: f.puzzle.hints.length - used - 1 });
    }
    if (p === '/api/bf/scan') {
      const code = String(body.code || '').toUpperCase().replace(/\s+/g, '').slice(0, 20);
      const now = Date.now(), list = (b.scans || []).filter(t => now - t < 3600e3);
      if (list.length >= 20) return send(res, 429, { error: 'فحصت رموز كثيرة. جرّب بعد ساعة' });
      list.push(now); b.scans = list;
      const e = db.bf.evidence.find(x => x.active && x.code === code);
      if (!e) { save(); return send(res, 200, { ok: false }); }
      if (b.ev[e.code]) return send(res, 200, { ok: true, already: true, title: e.title });
      b.ev[e.code] = new Date().toISOString(); b.xp += e.pts; audit(`لقى دليل ${e.code} (+${e.pts})`, pp.name); save();
      return send(res, 200, { ok: true, title: e.title, text: e.text, pts: e.pts, me: me(pp) });
    }
    if (p === '/api/bf/claim') {
      const m = missionsOf(b).find(x => x.id === String(body.id)); if (!m) return send(res, 404, { error: 'المهمة مو موجودة أو خلص وقتها' });
      if (m.claimed) return send(res, 400, { error: 'أخذت مكافأتها من قبل' });
      if (!m.done) return send(res, 400, { error: `للحين ${m.progress} من ${m.target}` });
      b.missions[m.id] = new Date().toISOString(); b.xp += m.reward; audit(`أنهى مهمة «${m.title}» (+${m.reward})`, pp.name); save();
      return send(res, 200, { ok: true, pts: m.reward, me: me(pp) });
    }
    return send(res, 404, { error: 'مو موجود' });
  }

  // ---------- لوحة التحكم ----------
  const ytId = s => (/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/.exec(s) || /^\s*([\w-]{11})\s*$/.exec(s) || [])[1];
  function admin(route, body, res, send) {
    if (route === 'bf') {
      const players = Object.values(db.det.players).filter(p => p.bf);
      return send(res, 200, { files: db.bf.files, evidence: db.bf.evidence, missions: db.bf.missions, log: db.bf.log.slice(-60).reverse(),
        stats: { players: players.length, opened: players.reduce((s, p) => s + Object.keys(p.bf.files).length, 0),
          blocked: players.filter(p => Object.values(p.bf.tries || {}).some(t => t.length >= 8)).length },
        types: TYPES, statuses: STATUS });
    }
    if (route === 'bf-file') {
      const t = (x, n) => String(x || '').trim().slice(0, n);
      const title = t(body.title, 100), answer = t(body.answer, 40), type = TYPES[body.type] ? body.type : 'text';
      if (!title || !answer) return send(res, 400, { error: 'اكتب العنوان والجواب' });
      if (latinOnly.includes(type) && !/^[A-Za-z0-9 ]+$/.test(answer)) return send(res, 400, { error: 'هالشفرة تحتاج جواب بحروف إنجليزية وأرقام بس' });
      const lines = String(body.videos || '').split(/\s+/).filter(Boolean), videos = [], bad = [];
      for (const l of lines) { const id = ytId(l); if (id && db.videos[id]) { if (!videos.includes(id)) videos.push(id); } else bad.push(l); }
      if (bad.length) return send(res, 400, { error: 'هذي الروابط مو في أرشيف الموقع: ' + bad.slice(0, 3).join(' ، ') });
      const kind = body.kind === 'خيالي' ? 'خيالي' : 'موثّق';
      if (kind === 'موثّق' && !videos.length) return send(res, 400, { error: 'الملف الموثّق لازم يكون معه مقطع واحد على الأقل من الأرشيف. وإذا القصة من خيالك، اختار «خيالي»' });
      const data = { title, kind, level: Math.min(5, Math.max(1, +body.level || 1)), status: STATUS.includes(body.status) ? body.status : 'مغلق',
        eventDate: /^\d{4}-\d{2}-\d{2}$/.test(body.eventDate || '') ? body.eventDate : '',
        puzzle: { type, answer, key: t(body.key, 20), prompt: t(body.prompt, 500), hints: String(body.hints || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 3) },
        body: (kind === 'خيالي' && !String(body.body || '').includes('خيالية') ? '⚠️ هذا الملف قصة خيالية من موقع البلدة الغامضة، مو حدث صار في السيرفر.\n\n' : '') + t(body.body, 5000),
        videos, timeline: String(body.timeline || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 20),
        req: { minXp: Math.max(0, +body.minXp || 0), files: (body.reqFiles || []).filter(id => db.bf.files.some(f => f.id === id)) },
        reward: Math.min(500, Math.max(1, +body.reward || 10)), active: body.active !== false };
      const ex = db.bf.files.find(f => f.id === body.id);
      if (ex) Object.assign(ex, data); else db.bf.files.push({ id: 'b' + crypto.randomBytes(4).toString('hex'), no: String(db.bf.files.length + 1).padStart(3, '0'), ...data, sources: [], created: new Date().toISOString() });
      audit(`${ex ? 'تعديل' : 'إضافة'} ملف «${title}»`, 'الإدارة'); save(); return send(res, 200, { ok: true });
    }
    if (route === 'bf-file-del') { db.bf.files = db.bf.files.filter(f => f.id !== body.id); audit('حذف ملف', 'الإدارة'); save(); return send(res, 200, { ok: true }); }
    if (route === 'bf-ev') {
      const code = String(body.code || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20), title = String(body.title || '').trim().slice(0, 60);
      if (code.length < 4 || !title) return send(res, 400, { error: 'اكتب رمز (٤ حروف أو أكثر) وعنوان' });
      if (db.bf.evidence.some(e => e.code === code && e.id !== body.id)) return send(res, 400, { error: 'الرمز موجود' });
      const data = { code, title, text: String(body.text || '').slice(0, 300), pts: Math.min(100, Math.max(1, +body.pts || 10)), where: String(body.where || '').slice(0, 60), active: true };
      const ex = db.bf.evidence.find(e => e.id === body.id);
      if (ex) Object.assign(ex, data); else db.bf.evidence.push({ id: 'e' + crypto.randomBytes(3).toString('hex'), ...data });
      save(); return send(res, 200, { ok: true });
    }
    if (route === 'bf-ev-del') { db.bf.evidence = db.bf.evidence.filter(e => e.id !== body.id); save(); return send(res, 200, { ok: true }); }
    if (route === 'bf-mission') {
      const title = String(body.title || '').trim().slice(0, 80); if (!title) return send(res, 400, { error: 'اكتب عنوان المهمة' });
      const s = new Date(body.startsAt || Date.now()), e = new Date(body.endsAt || Date.now() + 7 * 864e5);
      if (isNaN(s) || isNaN(e) || e <= s) return send(res, 400, { error: 'تاريخ النهاية لازم يكون بعد البداية' });
      db.bf.missions.push({ id: 'm' + crypto.randomBytes(3).toString('hex'), title, type: body.type === 'evidence' ? 'evidence' : 'files', target: Math.max(1, +body.target || 1),
        reward: Math.min(300, Math.max(1, +body.reward || 10)), startsAt: s.toISOString(), endsAt: e.toISOString(), active: true });
      save(); return send(res, 200, { ok: true });
    }
    if (route === 'bf-mission-del') { db.bf.missions = db.bf.missions.filter(m => m.id !== body.id); save(); return send(res, 200, { ok: true }); }
    return false;
  }
  return { route, admin, encode };
};
