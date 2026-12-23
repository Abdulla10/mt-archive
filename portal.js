// بوابة ميستري تاون: الموسوعة، التحدّي، مباشر، الأخبار
// كل المحتوى هني يمر من فلتر «مؤكد» صارم عشان يكون من سيرفر MT بس
'use strict';
// البث المباشر: إذا آخر فحص قديم (السيرفر توقف أو كيك ما رد) ما نعرض بثوث قديمة كأنها شغالة
const kickFresh = db => (db.kickLive && Date.now() - Date.parse(db.kickLive.at) < 12 * 60e3) ? (db.kickLive.items || []) : [];
const crypto = require('node:crypto');

module.exports = function portal(ctx) {
  const { db, save, publicVideo, strongIn, cleanTitle, STREAM_MIN } = ctx;
  db.news ??= [];
  db.quizCustom ??= [];
  db.bios ??= {};
  db.board ??= {};      // day -> [{name, score, ms, k}]
  db.boardAll ??= {};   // name -> {pts, plays}
  db.settings.approved ??= [];
  // ستريمرز ميستري على كيك (القائمة من صاحب الموقع، تنعدل من اللوحة)
  db.settings.kick ??= ['xEiD', 'D7MX', 'Fahad', 'AbuSwe7l', 'Firas', 'tmnaa', 'SXB'];

  const RESPECT = /ريسبكت|ريسبيكت|رسبكت|respect|\brsp\b|جناز[ةه]/i; // ريسبكت + فواز جنازة: ما نبيهم
  // كلمات تدل إن المقطع مو عن ميستري (مثل مسابقة الرياضيات الهندية MTRP)
  const NOT_MT = /\b(nmtc|ioqm|prmo|inmo|imo|rmo|olympiads?|maths?|mathematics|jee|neet|ntse|cbse|icse|syllabus|webinar|guidance session|talented students|exam|class \d+|grades? \d+|tutorial|isi kolkata|vedantu|contest)\b/i;
  // قنوات مو لها علاقة بميستري دخلت بالغلط
  db.settings.banned ??= [];
  for (const c of ['UC6ZNKyptoGkiJ12VdQW2eAw', 'UCPFn447O8-X7UdcW3AmIydQ']) if (!db.settings.banned.includes(c)) db.settings.banned.push(c);
  const MIN_ENT = 3; // الاسم ما يطلع إلا إذا عنده ٣ مقاطع أو أكثر
  const AR = /[؀-ۿ]{2,}/;
  const GTA = /قراند|جراند|\bgta\b|gta\s*5|الحيا[ةه] الواقعي[ةه]|رول ?بلاي|roleplay|fivem|سيرفر|السوات|عصاب[ةه]|مداهم[ةه]|الشرط[ةه]|مستري|ميستري|\bmt\b|كيلر|تشاندلر|فلاديمير|ليل ويزي|عبد ?الصمد|القرشي|ماثيو ستانلي|لطام/i;
  const MT_WORD = /(^|[^a-z])(mt|mtrp|mtrd)([^a-z]|$)/i;
  const TZ = 'Asia/Dubai';
  const dayOf = d => new Date(d).toLocaleDateString('en-CA', { timeZone: TZ });
  const today = () => dayOf(Date.now());

  // ---------- المقاطع المؤكدة ----------
  // القنوات المعتمدة تلقائياً: قناة عندها ٣ مقاطع أو أكثر عناوينها تذكر ميستري، واسمها فيه MT/ميستري
  // أو ثلث مقاطعها على الأقل تذكر ميستري صراحة
  const MT_NAME = /(^|[^a-z])mt([^a-z]|$)|ميستري|مستري|mystery/i;
  let apCache = null, apAt = 0;
  function approved() {
    if (apCache && Date.now() - apAt < 60e3) return apCache;
    const st = {};
    for (const v of Object.values(db.videos)) {
      if (v.dup) continue;
      const c = st[v.channelId] ||= { n: 0, s: 0, name: v.channelTitle || '' };
      c.n++; if (strongIn(v.title || '')) c.s++;
    }
    const set = new Set([...(db.settings.channels || []).map(c => c.id), ...(db.settings.approved || [])]);
    for (const [id, c] of Object.entries(st)) if (c.s >= 3 && (MT_NAME.test(c.name) || c.s / c.n >= 0.33)) set.add(id);
    for (const id of db.settings.unapproved || []) set.delete(id);
    for (const id of db.settings.gtaChannels || []) set.delete(id);
    apCache = set; apAt = Date.now();
    return set;
  }
  function verified(v, ap = approved()) {
    if (!v || v.hidden || v.dup) return false;
    if ((db.settings.banned || []).includes(v.channelId)) return false;
    // صارم: ما نعرض إلا المقطع اللي عنوانه نفسه يقول إنه من ميستري تاون، وما يذكر سيرفر ريسبكت
    const t = v.title || '';
    if (RESPECT.test(t)) return false;
    if (NOT_MT.test(t)) return false; // مسابقات رياضيات هندية ودروس اسمها بالصدفة MTRP
    if ((v.publishedAt || '') < '2024-01-01') return false; // السنين القديمة مشالة
    return strongIn(t) || /mystery\s*town|mysterytown/i.test(t);
  }
  let vCache = null, vAt = 0;
  function V() {
    if (vCache && Date.now() - vAt < 60e3) return vCache;
    const ap = approved();
    vCache = Object.values(db.videos).filter(v => verified(v, ap));
    vAt = Date.now();
    return vCache;
  }
  const bust = () => { vCache = null; apCache = null; };
  const norm = s => String(s || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();
  // الأسماء القصيرة (مثل الفا) لازم تكون كلمة كاملة، عشان «الفاسد» ما تنحسب «ألفا»
  const hit = (t, a) => { const x = norm(a); if (!x) return false; let i = t.indexOf(x);
    while (i >= 0) { const nx = t[i + x.length] || ' '; if (x.length > 4 || !/[\u0600-\u06FFa-z]/.test(nx)) return true; i = t.indexOf(x, i + 1); } return false; };
  const mentions = (v, ent) => { const t = norm(v.title); return ent.aliases.some(a => hit(t, a)); };
  const pv = v => { const o = publicVideo(v); delete o.desc; return o; };
  const byViews = (a, b) => b.views - a.views;
  const byNew = (a, b) => b.publishedAt.localeCompare(a.publishedAt);

  // ---------- ملفات القضايا الغامضة ----------
  // القضايا يكتبها صاحب الموقع من اللوحة، والشخصيات المرتبطة تطلع بروحها من عناوين المقاطع الحقيقية
  db.cases ??= [];
  // ملفات أولى مبنية على عناوين مقاطع حقيقية في الأرشيف (تنضاف مرة وحدة). الملخص يقول بس اللي في العناوين
  if (!db.state.caseSeed) {
    const NOTE = '\n\nهذا الملف مبني على عناوين المقاطع اللي تحت فقط، والتفاصيل الكاملة في المقاطع نفسها.';
    const SEED = [
      ['مداهمة كيلر تشاندلر على مستري تاون', 'غامضة', '2024-04-16',
        'في ١٦ أبريل ٢٠٢٤ نزل مقطع من قناة SXB عنوانه يقول إن كيلر تشاندلر قرر يداهم مستري تاون، وإن شبيب كان «خاين». المقطع صار من أكثر مقاطع ميستري مشاهدة، وبنفس اليوم نزل مقطع ثاني بنفس العنوان من قناة ثانية. العناوين ما تبيّن وش كانت نتيجة المداهمة.',
        ['عنوان المقطع: «كيلر تشاندلر قرر يداهم مستري تاون 😡🔥 (شبيب خاين 😨)» — قناة SXB، ١٦ أبريل ٢٠٢٤', 'مقطع ثاني بنفس الحدث: «كيلر تشاندلر قرر يداهم مستري تاون(شبيب خاين)SXB» — نفس اليوم', 'الاسم المذكور كخاين في العنوانين: شبيب'],
        ['vcmSA4Wh7tI', '2V6Sg4r9ktE']],
      ['التحقيق مع خاين الداخلية', 'غامضة', '2025-03-09',
        'في ٩ مارس ٢٠٢٥ نزّلت قناة xEiD مقطع طويل (قرابة ٤٩ دقيقة) عنوانه يقول إنهم حققوا مع «خاين الداخلية»، وإن «مصيبة» صادفتهم وقت التحقيق. العنوان ما يذكر اسم الخاين ولا وش كانت المصيبة.',
        ['عنوان المقطع: «التحقيق معا خاين الداخلية ولكن صادفتنا مصيبة 🔥🤯 ll مستري تاون» — قناة عيد xEiD', 'طول المقطع قرابة ٤٩ دقيقة'],
        ['5jLDR-drkws']],
      ['عصابة السكراب تخطف الـ CIA', 'غامضة', '2025-11-24',
        'في ٢٤ نوفمبر ٢٠٢٥ نزّلت قناة Saif Ahmad مقطعين بنفس اليوم: الأول عنوانه إن عصابة السكراب خطفت الـ CIA، والثاني إن فاندام خطف واحد من أعضاء السكراب وطلب منه يجيب شايمون. العناوين ما تقول إذا الحدثين مرتبطين ببعض.',
        ['عنوان: «عصابت السكراب تخطف الcia» — Saif Ahmad، ٢٤ نوفمبر ٢٠٢٥', 'عنوان: «قام فاندام بخطف أحد أعضاء السكراب و طلب منه احضار شايمون» — نفس القناة ونفس اليوم', 'الأسماء المذكورة: فاندام، شايمون'],
        ['W-ADez5ftkU', 'QUdnrwKhsA8']],
      ['انضمام بكر باكور للـ CIA', 'مغلقة', '2025-12-11',
        'في ١١ ديسمبر ٢٠٢٥ نزل مقطع من قناة Saif Ahmad عنوانه «انضمام بكر باكور الCIA».',
        ['عنوان المقطع: «انضمام بكر باكور الCIA#مستري_تاون» — Saif Ahmad، ١١ ديسمبر ٢٠٢٥'],
        ['otjg5Lxa618']],
      ['قبض ومحاكمة… وبعدها غدر', 'غامضة', '2026-07-10',
        'قناة CIA-osamah نزّلت مقطعين في صيف ٢٠٢٦: الأول في ١٠ يوليو عنوانه عن القبض على شخص ومحاكمته، والثاني في ٩ أغسطس عنوانه «انغدر من عصابة السكراب». العناوين ما تحدد مين اللي انقبض عليه، ولا إذا الحدثين مرتبطين.',
        ['عنوان: «القأ القبض عليه و المحاكمه» — CIA-osamah، ١٠ يوليو ٢٠٢٦', 'عنوان: «انغدر من عصابة السكراب» — نفس القناة، ٩ أغسطس ٢٠٢٦'],
        ['xJ9XMGbWE0o', 'e-v31HDelaI']],
      ['سرقة أعضاء السوات والسكراب', 'غامضة', '2026-11-23',
        'في ٢٣ نوفمبر ٢٠٢٦ نزل مقطع من قناة MT_KAIDO عنوانه يقول إن في أحد «سارقين أعضاء السوات والسكراب». العنوان ما يذكر مين السارق.',
        ['عنوان المقطع: «سارقين اعضاء السوات و السكراب 😂» — MT_KAIDO، ٢٣ نوفمبر ٢٠٢٦'],
        ['Kec7X0swxOM']],
      ['بيان IAA وتصريح أسامة', 'مفتوحة', '2026-12-11',
        'في ١١ ديسمبر ٢٠٢٦ نزّلت قناة MT_KAIDO مقطعين ورا بعض: الأول «تصريح اسامة عن الفا»، وبعده بربع ساعة تقريباً «بيان رسمي من IAA» يذكر إن الرئيس المكلف عبدالله الشمري. العناوين ما توضح محتوى التصريح ولا البيان.',
        ['عنوان: «تصريح اسامة عن الفا» — MT_KAIDO، ١١ ديسمبر ٢٠٢٦', 'عنوان: «بيان رسمي من IAA الرئيس المكلف عبدالله الشمري» — نفس القناة ونفس اليوم', 'الأسماء المذكورة: أسامة، ألفا، عبدالله الشمري'],
        ['zELh5YE3dK4', 'ihGFZ0FFXTU']],
    ];
    for (const [title, status, date, summary, evidence, videos] of SEED) {
      const v = videos.filter(id => db.videos[id]); if (!v.length) continue;
      db.cases.push({ id: crypto.randomBytes(4).toString('hex'), title, status, date, summary: summary + NOTE, evidence, videos: v, created: new Date().toISOString() });
    }
    db.state.caseSeed = 1; save();
  }
  const ytId = s => (/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/.exec(s) || /^\s*([\w-]{11})\s*$/.exec(s) || [])[1];
  function caseOut(c, full) {
    const vids = c.videos.map(id => db.videos[id]).filter(v => v && !v.hidden);
    const ents = [...(db.characters || []).map(e => ({ e, k: 'c' })), ...(db.factions || []).map(e => ({ e, k: 'f' }))]
      .filter(({ e }) => vids.some(v => mentions(v, e))).map(({ e, k }) => ({ id: e.id, name: e.name, kind: k === 'f' ? 'fac' : 'char' }));
    const o = { id: c.id, title: c.title, status: c.status, date: c.date, summary: full ? c.summary : c.summary.slice(0, 160), count: vids.length,
      thumb: vids[0] ? pv(vids[0]).thumb : '', people: ents };
    if (full) { o.evidence = c.evidence; o.videos = vids.sort((a, b) => a.publishedAt.localeCompare(b.publishedAt)).map(pv); }
    return o;
  }
  const casesList = () => [...db.cases].sort((a, b) => (b.date || '').localeCompare(a.date || '')).map(c => caseOut(c, false));
  function casePage(id) { const c = db.cases.find(x => x.id === id); return c ? caseOut(c, true) : null; }

  // ---------- الموسوعة ----------
  function entity(ent, kind) {
    const vids = V().filter(v => mentions(v, ent));
    const first = [...vids].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt))[0];
    const years = {};
    for (const v of vids) { const y = v.publishedAt.slice(0, 4); years[y] = (years[y] || 0) + 1; }
    const topYear = Object.entries(years).sort((a, b) => b[1] - a[1])[0];
    return {
      id: ent.id, kind, name: ent.name, bio: db.bios[kind + ':' + ent.name] || '',
      count: vids.length, views: vids.reduce((s, v) => s + v.views, 0),
      thumb: vids.length ? [...vids].sort(byViews)[0].thumb : '',
      firstSeen: first ? first.publishedAt : null, topYear: topYear ? topYear[0] : null,
      _vids: vids,
    };
  }
  function wiki() {
    const vids = V();
    const years = {};
    for (const v of vids) { const y = v.publishedAt.slice(0, 4); (years[y] ||= []).push(v); }
    const strip = e => { const { _vids, ...r } = e; return r; };
    return {
      facts: [
        { k: 'الديسكورد الرسمي', v: 'يوليو 2019', note: 'تاريخ إنشاء سيرفر ديسكورد ميستري الرسمي' },
        { k: 'اللعبة', v: 'GTA V', note: 'سيرفر رول بلاي على منصة FiveM' },
        { k: 'السيرفرات', v: 'MTRP · MTRD', note: 'مذكورين في الحساب الرسمي لميستري' },
        { k: 'الموقع الرسمي', v: 'mtrp.gg', note: '' },
      ],
      stats: { clips: vids.length, channels: new Set(vids.map(v => v.channelId)).size, views: vids.reduce((s, v) => s + v.views, 0) },
      timeline: Object.keys(years).sort().map(y => ({ year: y, count: years[y].length, top: pv([...years[y]].sort(byViews)[0]) })),
      characters: (db.characters || []).map(c => strip(entity(c, 'char'))).filter(e => e.count >= MIN_ENT).sort((a, b) => b.count - a.count),
      factions: (db.factions || []).map(f => strip(entity(f, 'fac'))).filter(e => e.count >= MIN_ENT).sort((a, b) => b.count - a.count),
    };
  }
  function wikiPage(id) {
    const ent = (db.characters || []).find(c => c.id === id) || (db.factions || []).find(f => f.id === id);
    if (!ent) return null;
    const e = entity(ent, id.startsWith('c') ? 'char' : 'fac');
    if (e.count < MIN_ENT) return null;
    const vids = e._vids; delete e._vids;
    const chans = {};
    for (const v of vids) chans[v.channelTitle] = (chans[v.channelTitle] || 0) + 1;
    // الأسماء اللي تنذكر معه أكثر شي
    const others = [...(db.characters || []), ...(db.factions || [])].filter(o => o.id !== id)
      .map(o => ({ id: o.id, name: o.name, n: vids.filter(v => mentions(v, o)).length })).filter(o => o.n >= 2)
      .sort((a, b) => b.n - a.n).slice(0, 6);
    if (!e.bio && vids.length) e.bio = autoBio(e, vids, chans, others);
    // ملف الإحصائيات: كل سنة كم مقطع، وآخر ظهور، وكم خبر انذكر فيه
    const byYear = {}; for (const v of vids) { const y = v.publishedAt.slice(0, 4); (byYear[y] ||= { n: 0, views: 0 }); byYear[y].n++; byYear[y].views += v.views; }
    const lastV = [...vids].sort(byNew)[0];
    const names = [ent.name, ...(ent.aliases || [])].filter(x => x && x.length >= 3);
    const newsN = (db.news || []).filter(n => !n.hidden && names.some(a => (n.title + ' ' + (n.body || '')).includes(a))).length;
    e.stats = { years: Object.entries(byYear).sort((a, b) => a[0].localeCompare(b[0])).map(([y, x]) => ({ y, n: x.n, views: x.views })), last: lastV ? lastV.publishedAt : null,
      avg: vids.length ? Math.round(e.views / vids.length) : 0, best: vids.length ? pv([...vids].sort(byViews)[0]) : null, news: newsN, channelsN: Object.keys(chans).length };
    return { ...e, top: [...vids].sort(byViews).slice(0, 12).map(pv), latest: [...vids].sort(byNew).slice(0, 12).map(pv),
      channels: Object.entries(chans).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, n]) => ({ name, n })), related: others };
  }
  function autoBio(e, vids, chans, others) {
    const fac = e.kind === 'fac';
    const top = [...vids].sort(byViews)[0];
    const ch = Object.entries(chans).sort((a, b) => b[1] - a[1])[0];
    const recent = vids.filter(v => Date.now() - new Date(v.publishedAt) < 30 * 864e5).length;
    const lines = [
      `${fac ? '' : ''}${e.name} ${fac ? 'من الجهات' : 'من الشخصيات'} اللي ينكتب اسم${fac ? 'ها' : 'ه'} في عناوين مقاطع ميستري تاون: ${nfmt(vids.length)} مقطع بمجموع ${nfmt(e.views)} مشاهدة.`,
      e.firstSeen ? `أول مقطع عن${fac ? 'ها' : 'ه'} في الأرشيف كان بتاريخ ${dfmt(e.firstSeen)}، وأكثر سنة انذكر${fac ? 'ت' : ''} فيها كانت ${e.topYear}.` : '',
      top ? `أكثر مقطع انتشر عن${fac ? 'ها' : 'ه'}: «${cleanTitle(top.title)}» بـ ${nfmt(top.views)} مشاهدة.` : '',
      ch ? `أكثر قناة تنزّل عن${fac ? 'ها' : 'ه'}: ${ch[0]}.` : '',
      others.length ? `يتكرر اسم${fac ? 'ها' : 'ه'} كثير مع: ${others.slice(0, 3).map(o => o.name).join('، ')}.` : '',
      recent ? `آخر ٣٠ يوم: ${nfmt(recent)} مقطع جديد.` : '',
    ];
    return lines.filter(Boolean).join('\n');
  }
  const nfmt = n => new Intl.NumberFormat('ar-u-nu-latn').format(n);
  const dfmt = d => new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ }).format(new Date(d));

  function yearPage(y) {
    const vids = V().filter(v => v.publishedAt.startsWith(y));
    if (!vids.length) return null;
    return { year: y, count: vids.length, top: [...vids].sort(byViews).slice(0, 18).map(pv) };
  }

  // ---------- مباشر ----------
  function live() {
    const ap = approved();
    const items = (db.live?.items || []).filter(i => !RESPECT.test(i.title) && (strongIn(i.title) || /mystery\s*town|mysterytown/i.test(i.title)));
    const since = Date.now() - 14 * 864e5;
    // آخر البثوث = بثوث كيك الحقيقية المحفوظة في الموقع (مو مقاطع طويلة)
    const streams = Object.values(db.kickVods || {}).filter(v => v.status === 'saved' && !v.hidden)
      .sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 12)
      .map(v => ({ uuid: v.uuid, name: v.name, slug: v.slug, title: v.title, date: v.date, duration: v.duration }));
    const ch = {};
    for (const v of V()) {
      const c = ch[v.channelId] ||= { id: v.channelId, title: v.channelTitle, n: 0, last: '', streams: 0 };
      c.n++; if (v.publishedAt > c.last) c.last = v.publishedAt; if (v.duration >= STREAM_MIN) c.streams++;
    }
    const streamers = Object.values(ch).filter(c => c.streams >= 2).sort((a, b) => b.last.localeCompare(a.last)).slice(0, 16)
      .map(c => ({ ...c, avatar: db.avatars?.[c.id] && db.avatars[c.id] !== '-' ? db.avatars[c.id] : '' }));
    return { at: db.live?.at || null, now: items, streams, streamers };
  }

  // ---------- الأخبار ----------
  function digests(days = 14) {
    const out = [], by = {};
    for (const v of V()) { const d = dayOf(v.publishedAt); (by[d] ||= []).push(v); }
    for (let i = 0; i < days; i++) {
      const d = dayOf(Date.now() - i * 864e5);
      const list = (by[d] || []).filter(v => v.views >= 200).sort(byViews).slice(0, 4);
      if (list.length < 2) continue;
      out.push({ id: 'd-' + d, auto: true, date: d + 'T20:00:00+04:00', title: 'صار في ميستري تاون', items: list.map(pv) });
    }
    return out;
  }
  // ملخص كل أسبوع (من السبت للجمعة): أقوى مقطع، أكثر شخصية انذكرت، أنشط قناة
  function weeklies(n = 6) {
    const out = [];
    const now = new Date();
    const dow = (now.getUTCDay() + 1) % 7; // السبت = 0
    for (let w = 1; w <= n; w++) {
      const end = new Date(now.getTime() - (dow + (w - 1) * 7) * 864e5); const start = new Date(end.getTime() - 7 * 864e5);
      const s0 = dayOf(start), e0 = dayOf(end);
      const vids = V().filter(v => { const d = dayOf(v.publishedAt); return d >= s0 && d < e0; });
      if (vids.length < 5) continue;
      const top = [...vids].sort(byViews).slice(0, 4);
      const chars = (db.characters || []).map(c => ({ c, n: vids.filter(v => mentions(v, c)).length })).filter(x => x.n).sort((a, b) => b.n - a.n);
      const ch = {}; for (const v of vids) ch[v.channelTitle] = (ch[v.channelTitle] || 0) + 1;
      const bestCh = Object.entries(ch).sort((a, b) => b[1] - a[1])[0];
      const body = [
        `هالأسبوع نزل ${nfmt(vids.length)} مقطع عن ميستري تاون بمجموع ${nfmt(vids.reduce((a, v) => a + v.views, 0))} مشاهدة.`,
        `أكثر مقطع انشاف: «${cleanTitle(top[0].title)}» من ${top[0].channelTitle} بـ ${nfmt(top[0].views)} مشاهدة.`,
        chars[0] ? `أكثر اسم في العناوين: ${chars[0].c.name} (${nfmt(chars[0].n)} مقطع).` : '',
        bestCh ? `أكثر قناة رفعت: ${bestCh[0]} (${nfmt(bestCh[1])} مقطع).` : '',
      ].filter(Boolean).join('\n');
      out.push({ id: 'w-' + s0, auto: true, weekly: true, date: e0 + 'T12:00:00+04:00', title: 'ملخص الأسبوع في ميستري تاون', body, items: top.map(pv) });
    }
    return out;
  }
  function news() {
    const fileOf = n => n.file && db.newsVids?.[n.file]?.status === 'ready' ? { id: n.file, duration: db.newsVids[n.file].duration || 0 } : null;
    const posts = db.news.map(n => ({ ...n, ing: n.ing ? { chars: n.ing.chars, sector: n.ing.sector, streamer: n.ing.streamer } : undefined, video: n.video && db.videos[n.video] ? pv(db.videos[n.video]) : null, file: fileOf(n) }));
    return posts.sort((a, b) => new Date(b.date) - new Date(a.date));
  }
  function newsItem(id) {
    if (id.startsWith('d-')) return digests(60).find(d => d.id === id) || null;
    if (id.startsWith('w-')) return weeklies(12).find(d => d.id === id) || null;
    const n = db.news.find(x => x.id === id);
    return n ? { ...n, ing: n.ing ? { chars: n.ing.chars, sector: n.ing.sector, streamer: n.ing.streamer, source: n.ing.source, clip: n.ing.clip, at: n.ing.at } : undefined, video: n.video && db.videos[n.video] ? pv(db.videos[n.video]) : null, file: n.file && db.newsVids?.[n.file]?.status === 'ready' ? { id: n.file, duration: db.newsVids[n.file].duration || 0 } : null } : null;
  }

  // ---------- التحدّي ----------
  function rng(seed) {
    let a = parseInt(crypto.createHash('md5').update(String(seed)).digest('hex').slice(0, 8), 16);
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const shuffle = (arr, r) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = (arr, r) => arr[Math.floor(r() * arr.length)];
  function withOpts(correct, wrong, r) { const opts = shuffle([correct, ...wrong.slice(0, 3)], r); return { opts, a: opts.indexOf(correct) }; }

  const FIXED = [
    { q: 'في أي سنة انفتح الديسكورد الرسمي لسيرفر ميستري تاون؟', c: '2019', w: ['2017', '2021', '2023'] },
    { q: 'ميستري تاون سيرفر رول بلاي على أي لعبة؟', c: 'قراند 5 (GTA V)', w: ['ريد ديد ريدمبشن 2', 'ماين كرافت', 'فورتنايت'] },
    { q: 'على أي منصة يشتغل سيرفر ميستري تاون؟', c: 'FiveM', w: ['Roblox', 'Steam Workshop', 'Xbox Live'] },
    { q: 'وش الموقع الرسمي لسيرفر ميستري تاون؟', c: 'mtrp.gg', w: ['mt.com', 'mysterytown.sa', 'mtown.net'] },
    { q: 'حرفين RP في كلمة MTRP وش معناهم؟', c: 'رول بلاي (RolePlay)', w: ['ريد بوينت', 'ريال برو', 'ريسبكت بلس'] },
  ];

  function buildQuiz(seed, n = 15) {
    const r = rng(seed);
    const pool = V().filter(v => v.views >= 300 && cleanTitle(v.title).length >= 8);
    const qs = [];
    const years = [...new Set(pool.map(v => v.publishedAt.slice(0, 4)))].sort();
    const chanCount = {};
    for (const v of pool) chanCount[v.channelId] = (chanCount[v.channelId] || 0) + 1;
    const bigChans = Object.keys(chanCount).filter(k => chanCount[k] >= 5);
    const chanTitle = Object.fromEntries(pool.map(v => [v.channelId, v.channelTitle]));
    const chars = (db.characters || []).filter(c => pool.filter(v => mentions(v, c)).length >= MIN_ENT);

    const gens = {
      year() {
        if (years.length < 4) return null;
        const v = pick(pool.filter(x => !/20\d\d/.test(x.title)), r); if (!v) return null;
        const y = v.publishedAt.slice(0, 4);
        return { kind: 'سنة', q: 'في أي سنة انرفع هالمقطع؟', img: v.thumb, sub: cleanTitle(v.title), ...withOpts(y, shuffle(years.filter(x => x !== y), r), r) };
      },
      channel() {
        if (bigChans.length < 4) return null;
        const v = pick(pool.filter(x => bigChans.includes(x.channelId)), r); if (!v) return null;
        const wrong = shuffle(bigChans.filter(c => c !== v.channelId), r).map(c => chanTitle[c]);
        return { kind: 'قناة', q: 'أي قناة نزّلت هالمقطع؟', img: v.thumb, sub: cleanTitle(v.title), ...withOpts(v.channelTitle, wrong, r) };
      },
      character() {
        if (chars.length < 4) return null;
        const c = pick(chars, r);
        const cands = pool.filter(v => mentions(v, c) && chars.filter(o => mentions(v, o)).length === 1);
        const v = pick(cands, r); if (!v) return null;
        let t = cleanTitle(v.title);
        for (const a of [...c.aliases].sort((x, y) => y.length - x.length)) t = t.split(a).join('…');
        if (!t.includes('…') || /#[^\s]*…|…_|_…|…\s*…/.test(t)) return null;
        return { kind: 'شخصية', q: 'كمّل العنوان: منو الشخصية المخفية؟', img: v.thumb, sub: t, ...withOpts(c.name, shuffle(chars.filter(o => o.id !== c.id), r).map(o => o.name), r) };
      },
      views() {
        const four = shuffle(pool, r).slice(0, 4).sort(byViews);
        if (four.length < 4 || four[0].views < four[1].views * 1.5) return null;
        const titles = four.map(v => cleanTitle(v.title).slice(0, 70));
        if (new Set(titles).size < 4) return null;
        return { kind: 'مشاهدات', q: 'أي مقطع من هذول أكثر مشاهدة؟', ...withOpts(titles[0], titles.slice(1), r) };
      },
      oldest() {
        const four = shuffle(pool, r).slice(0, 4).sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
        if (four.length < 4 || new Date(four[1].publishedAt) - new Date(four[0].publishedAt) < 30 * 864e5) return null;
        const titles = four.map(v => cleanTitle(v.title).slice(0, 70));
        if (new Set(titles).size < 4) return null;
        return { kind: 'تاريخ', q: 'أي مقطع من هذول انرفع أول؟', ...withOpts(titles[0], titles.slice(1), r) };
      },
      topChar() {
        const cs = shuffle(chars, r).slice(0, 4).map(c => ({ c, n: pool.filter(v => mentions(v, c)).length })).sort((a, b) => b.n - a.n);
        if (cs.length < 4 || cs[0].n === cs[1].n) return null;
        return { kind: 'شخصيات', q: 'أي اسم من هذول ينكتب في عناوين مقاطع ميستري أكثر؟', ...withOpts(cs[0].c.name, cs.slice(1).map(x => x.c.name), r) };
      },
      topChannel() {
        if (bigChans.length < 4) return null;
        const cs = shuffle(bigChans, r).slice(0, 4).map(id => ({ t: chanTitle[id], n: chanCount[id] })).sort((a, b) => b.n - a.n);
        if (cs[0].n === cs[1].n || new Set(cs.map(x => x.t)).size < 4) return null;
        return { kind: 'قنوات', q: 'أي قناة من هذول رفعت مقاطع عن ميستري أكثر؟', ...withOpts(cs[0].t, cs.slice(1).map(x => x.t), r) };
      },
      duration() {
        const v = pick(pool.filter(x => x.duration > 0), r); if (!v) return null;
        const b = d => d < 60 ? 'أقل من دقيقة' : d < 300 ? 'من دقيقة لـ ٥ دقايق' : d < 1800 ? 'من ٥ دقايق لـ نص ساعة' : 'أكثر من نص ساعة';
        const all = ['أقل من دقيقة', 'من دقيقة لـ ٥ دقايق', 'من ٥ دقايق لـ نص ساعة', 'أكثر من نص ساعة'];
        const opts = all, a = all.indexOf(b(v.duration));
        return { kind: 'مدة', q: 'كم طول هالمقطع تقريباً؟', img: v.thumb, sub: cleanTitle(v.title), opts, a };
      },
    };
    const fixed = [...FIXED, ...db.quizCustom.map(x => ({ q: x.q, c: x.opts[x.a], w: x.opts.filter((_, i) => i !== x.a) }))];
    const f = pick(fixed, r);
    qs.push({ kind: 'معلومة', q: f.q, ...withOpts(f.c, f.w, r) });
    const order = ['character', 'year', 'channel', 'views', 'oldest', 'topChar', 'character', 'year', 'topChannel', 'duration'];
    let tries = 0;
    while (qs.length < n && tries++ < 400) {
      const g = gens[order[tries % order.length]]();
      const key = q => q.q + '|' + (q.sub || '') + '|' + [...q.opts].sort().join(',');
      if (g && !qs.some(x => (x.sub && x.sub === g.sub) || key(x) === key(g))) qs.push(g);
      else if (tries % 7 === 0) { const g2 = pick(fixed, r); if (!qs.some(x => x.q === g2.q)) qs.push({ kind: 'معلومة', q: g2.q, ...withOpts(g2.c, g2.w, r) }); }
    }
    return shuffle(qs, r).slice(0, n);
  }

  const sessions = new Map();
  setInterval(() => { const t = Date.now(); for (const [k, s] of sessions) if (t - s.start > 3 * 3600e3) sessions.delete(k); }, 600e3).unref();
  function startQuiz(mode, ipk) {
    const daily = mode === 'daily';
    const day = today();
    if (daily && (db.board[day] || []).some(e => e.k === ipk)) return { error: 'لعبت تحدّي اليوم، تعال بكرة أو العب تحدّي حر', done: true };
    const seed = daily ? 'daily-' + day : crypto.randomBytes(6).toString('hex');
    const qs = buildQuiz(seed);
    if (qs.length < 5) return { error: 'الأرشيف للحين ما فيه مقاطع كافية للتحدّي' };
    const id = crypto.randomBytes(9).toString('hex');
    sessions.set(id, { qs, ans: [], start: Date.now(), daily, day, ipk });
    return { id, daily, total: qs.length, questions: qs.map(({ a, ...q }) => q) };
  }
  function answer(id, n, i) {
    const s = sessions.get(id); if (!s) return { error: 'التحدّي انتهى، ابدأ من جديد' };
    if (n !== s.ans.length || n >= s.qs.length) return { error: 'السؤال غلط' };
    const ok = i === s.qs[n].a; s.ans.push(ok);
    return { correct: ok, a: s.qs[n].a, score: s.ans.filter(Boolean).length };
  }
  function finish(id, name) {
    const s = sessions.get(id); if (!s) return { error: 'التحدّي انتهى' };
    if (s.ans.length < s.qs.length) return { error: 'كمّل الأسئلة أول' };
    sessions.delete(id);
    const score = s.ans.filter(Boolean).length, ms = Date.now() - s.start;
    let rank = null;
    const nm = String(name || '').replace(/[<>"'`\\]/g, '').trim().slice(0, 20);
    if (s.daily && nm.length >= 2) {
      const b = db.board[s.day] ||= [];
      if (!b.some(e => e.k === s.ipk)) {
        b.push({ name: nm, score, ms, k: s.ipk });
        b.sort((x, y) => y.score - x.score || x.ms - y.ms);
        rank = b.findIndex(e => e.k === s.ipk) + 1;
        const a = db.boardAll[nm] ||= { pts: 0, plays: 0 }; a.pts += score; a.plays++;
        const keep = Object.keys(db.board).sort().slice(-30); for (const k of Object.keys(db.board)) if (!keep.includes(k)) delete db.board[k];
        save();
      }
    }
    return { score, total: s.qs.length, ms, rank };
  }
  function board() {
    const d = (db.board[today()] || []).slice(0, 15).map(({ k, ...e }) => e);
    const all = Object.entries(db.boardAll).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.pts - a.pts).slice(0, 15);
    return { day: today(), today: d, all };
  }


  // ---------- المواجهات ----------
  function findEnt(id) { return (db.characters || []).find(c => c.id === id) || (db.factions || []).find(f => f.id === id); }
  function versus(a, b) {
    const A = findEnt(a), B = findEnt(b);
    if (!A || !B || a === b) return null;
    const ea = entity(A, a.startsWith('c') ? 'char' : 'fac'), eb = entity(B, b.startsWith('c') ? 'char' : 'fac');
    const both = ea._vids.filter(v => mentions(v, B));
    const since = Date.now() - 30 * 864e5;
    const side = e => ({ id: e.id, name: e.name, count: e.count, views: e.views, thumb: e.thumb, firstSeen: e.firstSeen,
      recent: e._vids.filter(v => new Date(v.publishedAt) > since).length,
      top: [...e._vids].sort(byViews).slice(0, 4).map(pv) });
    return { a: side(ea), b: side(eb), shared: both.length, together: [...both].sort(byViews).slice(0, 8).map(pv) };
  }

  // ---------- فاجئني ----------
  function random() {
    const pool = V().filter(v => v.views >= 500);
    const list = pool.length ? pool : V();
    return list.length ? pv(list[Math.floor(Math.random() * list.length)]) : null;
  }

  // ---------- في مثل هذا اليوم ----------
  function onThisDay(mdIn) {
    const md = /^\d{2}-\d{2}$/.test(mdIn || '') ? mdIn : today().slice(5), y0 = +today().slice(0, 4);
    const collect = win => {
      const by = {}, [m0, d0] = md.split('-').map(Number);
      for (const v of V()) {
        const d = dayOf(v.publishedAt), y = +d.slice(0, 4);
        if (y >= y0) continue;
        const [m, dd] = d.slice(5).split('-').map(Number);
        const diff = Math.abs(Date.UTC(2000, m - 1, dd) - Date.UTC(2000, m0 - 1, d0)) / 864e5;
        if (diff <= win) (by[y] ||= []).push(v);
      }
      return by;
    };
    let by = collect(0), exact = true;
    return { date: today(), md, exact, years: Object.keys(by).sort((a, b) => b - a).map(y => ({ year: y, ago: y0 - y, count: by[y].length, views: by[y].reduce((n, v) => n + v.views, 0), items: by[y].sort(byViews).slice(0, mdIn ? 12 : 4).map(pv) })) };
  }

  // ---------- ترند الأسبوع ----------
  function trends() {
    const now = Date.now(), w1 = now - 7 * 864e5, w2 = now - 14 * 864e5;
    const recent = V().filter(v => new Date(v.publishedAt) > w2);
    const rows = [...(db.characters || []), ...(db.factions || [])].map(e => {
      let cur = 0, prev = 0, top = null;
      for (const v of recent) if (mentions(v, e)) {
        const t = new Date(v.publishedAt);
        if (t > w1) { cur++; if (!top || v.views > top.views) top = v; } else prev++;
      }
      return { id: e.id, name: e.name, kind: e.id.startsWith('c') ? 'char' : 'fac', cur, prev, delta: cur - prev, top: top ? pv(top) : null };
    }).filter(r => r.cur || r.prev);
    return rows.sort((a, b) => b.cur - a.cur || b.delta - a.delta);
  }

  // ---------- الستريمرز ----------
  function channelStats() {
    const ch = {};
    for (const v of V()) {
      const c = ch[v.channelId] ||= { id: v.channelId, title: v.channelTitle, n: 0, views: 0, first: v.publishedAt, last: v.publishedAt, streams: 0 };
      c.n++; c.views += v.views;
      if (v.publishedAt < c.first) c.first = v.publishedAt;
      if (v.publishedAt > c.last) c.last = v.publishedAt;
      if (v.duration >= STREAM_MIN) c.streams++;
    }
    return Object.values(ch).map(c => ({ ...c, avatar: db.avatars?.[c.id] && db.avatars[c.id] !== '-' ? db.avatars[c.id] : '' }));
  }
  function streamers() { return channelStats().filter(c => c.n >= 5).sort((a, b) => b.views - a.views).slice(0, 60); }
  function streamer(id) {
    const vids = V().filter(v => v.channelId === id);
    if (!vids.length) return null;
    const c = channelStats().find(x => x.id === id);
    const years = {};
    for (const v of vids) { const y = v.publishedAt.slice(0, 4); years[y] = (years[y] || 0) + 1; }
    const ents = [...(db.characters || []), ...(db.factions || [])].map(e => ({ id: e.id, name: e.name, n: vids.filter(v => mentions(v, e)).length })).filter(e => e.n).sort((a, b) => b.n - a.n).slice(0, 6);
    const byDate = [...vids].sort((a, b) => a.publishedAt.localeCompare(b.publishedAt));
    return { ...c, years: Object.entries(years).sort().map(([y, n]) => ({ y, n })), ents,
      firstClip: pv(byDate[0]), top: [...vids].sort(byViews).slice(0, 12).map(pv), latest: [...vids].sort(byNew).slice(0, 12).map(pv) };
  }

  // ---------- رادار البلدة ----------
  // كل نقطة في الرادار شي حقيقي من الموقع (بث، مقطع، خبر، قضية، كلب)، ومكانها محسوب من نوعها وقِدمها، مو عشوائي
  function radar() {
    const now = Date.now(), H = 3600e3, items = [];
    const ents = [...(db.characters || []).map(e => ({ e, k: 'c' })), ...(db.factions || []).map(e => ({ e, k: 'f' }))];
    const entsOf = v => ents.filter(({ e }) => mentions(v, e)).map(({ e }) => e.id);
    for (const k of kickFresh(db)) items.push({ type: 'live', lvl: 'red', id: 'k:' + k.slug, title: k.title, sub: `${k.name} يبث الحين على كيك · ${nfmt(k.viewers)} مشاهد`, t: k.since ? new Date(String(k.since).replace(' ', 'T') + (/Z|[+-]\d\d:?\d\d$/.test(k.since) ? '' : 'Z')).toISOString() : db.kickLive.at, w: k.viewers, kick: k.slug, name: k.name, ents: [] });
    for (const l of live().now.slice(0, 6)) items.push({ type: 'live', lvl: 'red', id: 'y:' + l.id, title: l.title, sub: `${l.channelTitle} يبث الحين على يوتيوب`, t: l.publishedAt, w: l.views || 0, play: pv(l), ents: entsOf(l) });
    for (const c of db.cases || []) if (c.status !== 'مغلقة') items.push({ type: 'case', lvl: 'red', id: 'c:' + c.id, title: c.title, sub: `قضية ${c.status}`, t: (c.date || '') + 'T12:00:00Z', w: 0, go: '/cases/' + c.id, ents: c.videos.map(id => db.videos[id]).filter(Boolean).flatMap(entsOf) });
    for (const n of db.news || []) if (now - new Date(n.date) < 14 * 24 * H) items.push({ type: 'news', lvl: 'orange', id: 'n:' + n.id, title: n.title, sub: 'خبر من إدارة الموقع', t: n.date, w: 0, go: '/news/' + n.id, ents: [] });
    for (const v of V()) if (now - new Date(v.publishedAt) < 7 * 24 * H) items.push({ type: 'clip', lvl: 'green', id: 'v:' + v.id, title: cleanTitle(v.title), sub: `${v.channelTitle} · ${nfmt(v.views)} مشاهدة`, t: v.publishedAt, w: v.views, play: pv(v), ents: entsOf(v) });
    for (const k of Object.values(db.kickClips || {})) if (k.status === 'ready' && !k.hidden && now - new Date(k.created) < 3 * 24 * H)
      items.push({ type: 'kclip', lvl: 'yellow', id: 'r:' + k.id, title: k.title, sub: `كلب من بث ${k.name} (عنوانه كتبه متابع، مو مؤكد)`, t: k.created, w: k.kickViews || 0, go: '/r/' + k.id, ents: [] });
    for (const v of Object.values(db.kickVods || {})) if (v.status === 'saved' && !v.hidden && now - new Date(v.savedAt || v.date) < 7 * 24 * H)
      items.push({ type: 'vod', lvl: 'green', id: 'b:' + v.uuid, title: v.title, sub: `بث ${v.name} انحفظ في الأرشيف`, t: v.date, w: v.kickViews || 0, go: '/k/' + v.uuid, ents: [] });
    items.forEach(i => { i.ents = [...new Set(i.ents)]; });
    items.sort((a, b) => (b.t || '').localeCompare(a.t || ''));
    // أكثر الأسماء ظهوراً في مقاطع آخر ٧ أيام، ونشاط المقاطع لكل يوم في آخر ١٤ يوم
    const week = V().filter(v => now - new Date(v.publishedAt) < 7 * 24 * H);
    const top = list => list.map(e => ({ id: e.id, name: e.name, n: week.filter(v => mentions(v, e)).length })).filter(e => e.n).sort((a, b) => b.n - a.n).slice(0, 6);
    const days = {};
    for (let i = 13; i >= 0; i--) days[dayOf(now - i * 24 * H)] = 0;
    for (const v of V()) { const d = dayOf(v.publishedAt); if (d in days) days[d]++; }
    return { at: new Date().toISOString(), items: items.slice(0, 120), chars: top(db.characters || []), facs: top(db.factions || []),
      activity: Object.entries(days).map(([d, n]) => ({ d, n })), entNames: Object.fromEntries(ents.map(({ e }) => [e.id, e.name])) };
  }

  // ---------- الخط الزمني ----------
  function timeline() {
    const by = {};
    for (const v of V()) { const m = dayOf(v.publishedAt).slice(0, 7); (by[m] ||= []).push(v); }
    const months = Object.keys(by).sort().reverse().map(m => {
      const list = by[m].sort(byViews);
      return { month: m, count: list.length, top: pv(list[0]), more: list.slice(1, 3).map(pv) };
    });
    const years = {};
    for (const m of months) (years[m.month.slice(0, 4)] ||= []).push(m);
    return Object.keys(years).sort().reverse().map(y => ({ year: y, count: years[y].reduce((s, m) => s + m.count, 0), months: years[y] }));
  }

  // ---------- شريط عاجل ----------
  // شريط عاجل: بس الأخبار اللي صاحب الموقع علّمها «عاجل» أو «مهم»، واللحظات اللي وافق عليها
  // العاجل يبقى ٢٤ ساعة، والمهم ٤٨ ساعة، وبعدها ينشال بروحه
  let momentsFn = () => [];
  function ticker() {
    const now = Date.now(), out = [];
    for (const n of db.news || []) {
      const age = now - Date.parse(n.date);
      if (n.pri === 'urgent' && age < 24 * 3600e3) out.push({ pri: 2, text: n.title, go: '/news/' + n.id, at: n.date, src: 'أخبار البلدة' });
      else if (n.pri === 'important' && age < 48 * 3600e3) out.push({ pri: 1, text: n.title, go: '/news/' + n.id, at: n.date, src: 'أخبار البلدة' });
    }
    for (const m of momentsFn()) if (now - Date.parse(m.at) < 24 * 3600e3)
      out.push({ pri: 1, text: `🎥 ${m.title}`, go: '/m/' + m.id, at: m.at, src: 'من كل الزوايا' });
    return out.sort((a, b) => b.pri - a.pri || Date.parse(b.at) - Date.parse(a.at)).slice(0, 8);
  }


  // ---------- الرئيسية ----------
  // المقاطع الرائجة: أكثر مقاطع ميستري مشاهدة اللي نزلت قريب (أسبوع، وإذا ما في كفاية: شهر، ثم ٣ شهور)
  function trending() {
    const vids = V(), now = Date.now();
    for (const [days, label] of [[7, 'هالأسبوع'], [30, 'هالشهر'], [90, 'آخر ٣ شهور']]) {
      const L = vids.filter(v => now - Date.parse(v.publishedAt) < days * 864e5).sort(byViews);
      if (L.length >= 4) return { label, items: L.slice(0, 10).map(pv) };
    }
    return { label: '', items: [] };
  }
  function home() {
    const w = wiki(), l = live(), n = news();
    return {
      stats: w.stats, facts: w.facts,
      liveNow: l.now.slice(0, 4), streams: l.streams.slice(0, 4),
      kickLive: kickFresh(db).map(k => ({ name: k.name, slug: k.slug, title: k.title, viewers: k.viewers })).slice(0, 6),
      news: n.slice(0, 7),
      trend: trending(),
      characters: w.characters.filter(c => c.count).slice(0, 8),
      board: board(),
      onThisDay: onThisDay().years.slice(0, 3),
    };
  }

  // ---------- المسارات ----------
  const cache = new Map();
  const cached = (k, ttl, fn) => { const c = cache.get(k); if (c && Date.now() - c.at < ttl) return c.v; const v = fn(); cache.set(k, { v, at: Date.now() }); return v; };
  const clearCache = () => { cache.clear(); bust(); };

  async function route(req, res, p, Q, ip, h) {
    const { send, readBody, likeKey } = h;
    const ok = (v, ttl = 60) => v ? send(res, 200, v, undefined, { 'Cache-Control': `public, max-age=${ttl}` }) : send(res, 404, { error: 'مو موجود' });
    if (req.method === 'GET') {
      if (p === '/api/home') return ok(cached('home', 30e3, home), 30);
      if (p === '/api/wiki') return ok(cached('wiki', 60e3, wiki));
      if (/^\/api\/wiki\/[cf]\d+$/.test(p)) { const id = p.split('/')[3]; return ok(cached('w' + id, 60e3, () => wikiPage(id))); }
      if (/^\/api\/wiki\/year\/\d{4}$/.test(p)) { const y = p.slice(-4); return ok(cached('y' + y, 120e3, () => yearPage(y))); }
      if (p === '/api/live') return ok(cached('live', 30e3, live), 30);
      if (p === '/api/news') return ok(cached('news', 60e3, news));
      if (/^\/api\/news\/[\w-]{3,20}$/.test(p)) { const id = p.split('/')[3]; return ok(newsItem(id)); }
      if (p === '/api/board') return send(res, 200, board());
      if (p === '/api/versus') return ok(cached('vs' + Q.a + Q.b, 60e3, () => versus(String(Q.a || ''), String(Q.b || ''))));
      if (p === '/api/random') return send(res, 200, random() || {}, undefined, { 'Cache-Control': 'no-store' });
      if (p === '/api/onthisday') { const md = /^\d{2}-\d{2}$/.test(Q.d || '') ? Q.d : ''; return ok(cached('otd' + md, 300e3, () => onThisDay(md || undefined)), 300); }
      if (p === '/api/trends') return ok(cached('trends', 120e3, trends));
      if (p === '/api/streamers') return ok(cached('sts', 120e3, streamers));
      if (/^\/api\/streamer\/UC[\w-]{22}$/.test(p)) { const id = p.split('/')[3]; return ok(cached('st' + id, 120e3, () => streamer(id))); }
      if (p === '/api/timeline') return ok(cached('tl', 300e3, timeline), 300);
      if (p === '/api/reels') {
        const all = cached('reels', 120e3, () => V().filter(v => v.duration > 0 && v.duration <= 90).sort(byNew).map(pv));
        const off = Math.max(0, Math.min(5000, parseInt(Q.offset) || 0));
        return send(res, 200, { total: all.length, items: all.slice(off, off + 12) }, undefined, { 'Cache-Control': 'public, max-age=60' });
      }
      if (p === '/api/kick') {
        const lv = Object.fromEntries(kickFresh(db).map(k => [k.slug, k]));
        return send(res, 200, db.settings.kick.map(n => { const slug = n.toLowerCase(), l = lv[slug]; return { name: n, slug, live: !!l, title: l ? l.title : '', viewers: l ? l.viewers : 0, thumb: l ? l.thumb || '' : '', pic: db.kickPics?.[slug] || '' }; })
          .sort((a, b) => b.live - a.live || b.viewers - a.viewers), undefined, { 'Cache-Control': 'public, max-age=60' });
      }
      if (p === '/api/cases') return ok(cached('cases', 60e3, casesList));
      if (/^\/api\/cases\/[a-f0-9]{8}$/.test(p)) { const id = p.split('/')[3]; return ok(cached('cs' + id, 60e3, () => casePage(id))); }
      if (p === '/api/memory') { const d = x => /^\d{4}-\d{2}-\d{2}$/.test(x || '') ? x : ''; const a = d(Q.a), b = d(Q.b); if (cache.size > 400) for (const k of cache.keys()) if (k.startsWith('mem:')) cache.delete(k); return send(res, 200, cached('mem:' + a + b, 300e3, () => memory(a, b)), undefined, { 'Cache-Control': 'public, max-age=300' }); }
      if (p === '/api/search') { const q = String(Q.q || '').slice(0, 80); if (cache.size > 400) for (const k of cache.keys()) if (k.startsWith('sr:')) cache.delete(k); const r = q.trim() ? cached('sr:' + q, 60e3, () => search(q)) : null; return send(res, 200, r || { q, total: 0, ents: [], clips: [], vods: [], kclips: [], cases: [], news: [] }, undefined, { 'Cache-Control': 'public, max-age=60' }); }
      if (p === '/api/watch') { const ids = String(Q.ids || '').split(',').filter(x => /^[cf]\d{1,5}$/.test(x)).slice(0, 60); return send(res, 200, watch(ids), undefined, { 'Cache-Control': 'public, max-age=60' }); }
      if (p === '/api/radar') return send(res, 200, cached('radar', 30e3, radar), undefined, { 'Cache-Control': 'public, max-age=30' });
      if (p === '/api/ticker') return ok(cached('tk', 30e3, ticker), 30);
    }
    if (req.method === 'POST' && p.startsWith('/api/quiz/')) {
      if (req.headers['x-mt'] !== '1') return send(res, 403, { error: 'طلب مرفوض' });
      const b = await readBody(req);
      if (p === '/api/quiz/start') { const r = startQuiz(b.mode === 'daily' ? 'daily' : 'free', likeKey(ip, 'quiz')); return send(res, r.error ? 400 : 200, r); }
      if (p === '/api/quiz/answer') { const r = answer(String(b.id), +b.n, +b.i); return send(res, r.error ? 400 : 200, r); }
      if (p === '/api/quiz/finish') { const r = finish(String(b.id), b.name); return send(res, r.error ? 400 : 200, r); }
    }
    return false;
  }

  // ---------- اللوحة ----------
  function admin(route, body, res, send) {
    const done = v => { clearCache(); save(); return send(res, 200, v); };
    if (route === 'portal') {
      const ap = approved(), cnt = {};
      for (const v of Object.values(db.videos)) {
        if (v.hidden || v.dup || ap.has(v.channelId)) continue;
        const c = cnt[v.channelId] ||= { id: v.channelId, title: v.channelTitle, n: 0, sample: '' };
        c.n++; if (!c.sample) c.sample = cleanTitle(v.title);
      }
      return send(res, 200, {
        news: db.news, quiz: db.quizCustom, kick: db.settings.kick, bios: db.bios, verified: V().length,
        approved: [...ap].map(id => ({ id, title: (db.settings.channels.find(c => c.id === id) || {}).title || (Object.values(db.videos).find(v => v.channelId === id) || {}).channelTitle || id, fixed: db.settings.channels.some(c => c.id === id), auto: !db.settings.approved.includes(id) })),
        candidates: Object.values(cnt).filter(c => c.n >= 3).sort((a, b) => b.n - a.n).slice(0, 25),
        entities: [...(db.characters || []).map(c => ({ key: 'char:' + c.name, name: c.name })), ...(db.factions || []).map(f => ({ key: 'fac:' + f.name, name: f.name }))],
      });
    }
    if (route === 'cases') return send(res, 200, { cases: [...db.cases].sort((a, b) => (b.date || '').localeCompare(a.date || '')) });
    if (route === 'case-save') {
      const title = String(body.title || '').trim().slice(0, 120); if (!title) return send(res, 400, { error: 'اكتب عنوان القضية' });
      const summary = String(body.summary || '').trim().slice(0, 4000); if (!summary) return send(res, 400, { error: 'اكتب ملخص القضية' });
      const status = ['مفتوحة', 'مغلقة', 'غامضة'].includes(body.status) ? body.status : 'مفتوحة';
      const date = /^\d{4}-\d{2}-\d{2}$/.test(body.date || '') ? body.date : today();
      const evidence = String(body.evidence || '').split('\n').map(x => x.trim()).filter(Boolean).slice(0, 30).map(x => x.slice(0, 300));
      const lines = String(body.videos || '').split(/\s+/).filter(Boolean), videos = [], bad = [];
      for (const l of lines) { const id = ytId(l); if (id && db.videos[id]) { if (!videos.includes(id)) videos.push(id); } else bad.push(l); }
      if (bad.length) return send(res, 400, { error: 'هذي الروابط مو موجودة في أرشيف الموقع: ' + bad.slice(0, 3).join(' ، ') });
      if (!videos.length) return send(res, 400, { error: 'حط رابط مقطع واحد على الأقل كدليل' });
      const ex = db.cases.find(c => c.id === body.id);
      if (ex) Object.assign(ex, { title, summary, status, date, evidence, videos });
      else db.cases.push({ id: crypto.randomBytes(4).toString('hex'), title, summary, status, date, evidence, videos, created: new Date().toISOString() });
      return done({ ok: true });
    }
    if (route === 'case-delete') { db.cases = db.cases.filter(c => c.id !== body.id); return done({ ok: true }); }
    if (route === 'approve' ) {
      const id = String(body.id || ''); if (!/^UC[\w-]{22}$/.test(id)) return send(res, 400, { error: 'قناة غلط' });
      const s = new Set(db.settings.approved), u = new Set(db.settings.unapproved || []);
      if (body.on) { s.add(id); u.delete(id); } else { s.delete(id); u.add(id); }
      db.settings.approved = [...s]; db.settings.unapproved = [...u];
      if (!body.on) db.settings.channels = (db.settings.channels || []).filter(c => !(c.id === id && c.auto));
      return done({ ok: true });
    }
    if (route === 'news-save') {
      const title = String(body.title || '').trim().slice(0, 140), text = String(body.body || '').trim().slice(0, 4000);
      if (!title) return send(res, 400, { error: 'اكتب عنوان الخبر' });
      const vid = body.video ? (/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([\w-]{11})/.exec(body.video) || /^([\w-]{11})$/.exec(body.video) || [])[1] : '';
      if (body.video && !vid) return send(res, 400, { error: 'رابط المقطع غلط' });
      const ex = db.news.find(n => n.id === body.id);
      const file = /^n[a-f0-9]{10}$/.test(body.file || '') && db.newsVids?.[body.file]?.status === 'ready' ? body.file : '';
      if (body.file && !file) return send(res, 400, { error: 'الفيديو للحين ما جهز، انتظر شوي' });
      const pri = ['important', 'urgent'].includes(body.pri) ? body.pri : '';
      if (ex) Object.assign(ex, { title, body: text, video: vid || '', pri, ...(file ? { file } : body.keepFile ? {} : { file: '' }) });
      else db.news.unshift({ id: crypto.randomBytes(5).toString('hex'), title, body: text, video: vid || '', file, pri, date: new Date().toISOString() });
      return done({ ok: true, news: db.news });
    }
    if (route === 'news-delete') { db.news = db.news.filter(n => n.id !== body.id); return done({ ok: true, news: db.news }); }
    if (route === 'quiz-save') {
      const q = String(body.q || '').trim().slice(0, 200), opts = (body.opts || []).map(o => String(o || '').trim().slice(0, 80));
      if (!q || opts.length !== 4 || opts.some(o => !o) || new Set(opts).size < 4) return send(res, 400, { error: 'اكتب السؤال و٤ أجوبة مختلفة' });
      const a = +body.a; if (!(a >= 0 && a < 4)) return send(res, 400, { error: 'اختار الجواب الصح' });
      db.quizCustom.unshift({ id: crypto.randomBytes(5).toString('hex'), q, opts, a });
      return done({ ok: true, quiz: db.quizCustom });
    }
    if (route === 'quiz-delete') { db.quizCustom = db.quizCustom.filter(x => x.id !== body.id); return done({ ok: true, quiz: db.quizCustom }); }
    if (route === 'kick') {
      const list = String(body.list || '').split(/[\s,،]+/).map(x => x.trim().replace(/^https?:\/\/(www\.)?kick\.com\//i, '').replace(/\/.*$/, '')).filter(x => /^[\w-]{2,30}$/.test(x));
      db.settings.kick = [...new Set(list)].slice(0, 60);
      return done({ ok: true, kick: db.settings.kick });
    }
    if (route === 'bio') {
      const key = String(body.key || ''); if (!/^(char|fac):/.test(key)) return send(res, 400, { error: 'غلط' });
      const t = String(body.text || '').trim().slice(0, 3000); if (t) db.bios[key] = t; else delete db.bios[key];
      return done({ ok: true });
    }
    return false;
  }

  // ---------- البحث في الأرشيف ----------
  // يدوّر في كل شي حقيقي في الموقع: المقاطع، البثوث المحفوظة، الكلبات، القضايا، الأخبار، الشخصيات
  function search(q) {
    const words = norm(q).replace(/[^؀-ۿa-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length >= 2).slice(0, 6);
    if (!words.length) return null;
    const has = t => { const x = norm(t); return words.every(w => x.includes(w)); };
    const ents = entList().filter(({ e }) => has(e.name) || e.aliases.some(a => has(a)))
      .slice(0, 8).map(({ e, kind }) => ({ id: e.id, name: e.name, kind, count: V().filter(v => mentions(v, e)).length }));
    const clips = V().filter(v => has(v.title)).sort(byNew);
    const vods = Object.values(db.kickVods || {}).filter(v => v.status === 'saved' && !v.hidden && has(v.title + ' ' + v.name)).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const kc = Object.values(db.kickClips || {}).filter(k => k.status === 'ready' && !k.hidden && has(k.title + ' ' + k.name)).sort((a, b) => b.created.localeCompare(a.created));
    const cases = (db.cases || []).filter(c => has(c.title + ' ' + c.summary + ' ' + c.evidence.join(' ')));
    const news = (db.news || []).filter(n => has(n.title + ' ' + n.body));
    return {
      q: String(q).slice(0, 80), total: ents.length + clips.length + vods.length + kc.length + cases.length + news.length,
      ents, clips: clips.slice(0, 40).map(pv), clipsTotal: clips.length,
      vods: vods.slice(0, 12).map(v => ({ uuid: v.uuid, name: v.name, slug: v.slug, title: v.title, date: v.date, duration: v.duration })),
      kclips: kc.slice(0, 12).map(k => ({ id: k.id, title: k.title, name: k.name, duration: k.duration, created: k.created })),
      cases: cases.slice(0, 10).map(c => ({ id: c.id, title: c.title, status: c.status, date: c.date })),
      news: news.slice(0, 10).map(n => ({ id: n.id, title: n.title, date: n.date })),
    };
  }

  // ---------- ذاكرة البلدة ----------
  // حالة البلدة في أي تاريخ محسوبة من تواريخ نشر المقاطع الحقيقية، ومقارنة تاريخين
  function memory(a, b) {
    const all = V(), first = all.reduce((m, v) => !m || v.publishedAt < m ? v.publishedAt : m, '').slice(0, 10) || today();
    const clamp = d => d < first ? first : d > today() ? today() : d;
    a = clamp(a || first); b = clamp(b || today()); if (a > b) [a, b] = [b, a];
    const end = d => d + 'T23:59:59Z', back30 = d => new Date(new Date(d + 'T00:00:00Z') - 29 * 864e5).toISOString().slice(0, 10) + 'T00:00:00Z';
    const st = d => { const upto = all.filter(v => v.publishedAt <= end(d)), recent = upto.filter(v => v.publishedAt >= back30(d));
      return { clips: upto.length, recent: recent.length, channels: new Set(upto.map(v => v.channelId)).size, upto, recent }; };
    const A = st(a), B = st(b);
    const rows = entList().map(({ e, kind }) => {
      const ra = A.recent.filter(v => mentions(v, e)).length, rb = B.recent.filter(v => mentions(v, e)).length;
      const ta = A.upto.filter(v => mentions(v, e)).length, tb = B.upto.filter(v => mentions(v, e)).length;
      return { id: e.id, name: e.name, kind, ra, rb, ta, tb };
    }).filter(r => r.tb > 0 || r.ta > 0);
    const rank = (k) => { const s = [...rows].sort((x, y) => y[k] - x[k]); return Object.fromEntries(s.map((r, i) => [r.id, r[k] ? i + 1 : null])); };
    const rkA = rank('ra'), rkB = rank('rb');
    rows.forEach(r => { r.rankA = rkA[r.id]; r.rankB = rkB[r.id]; });
    rows.sort((x, y) => y.rb - x.rb || y.tb - x.tb);
    // مقاطع الأسماء الأكثر ظهوراً شهر بشهر (آخر ١٢ شهر لين التاريخ الثاني)
    const months = []; const bd = new Date(b + 'T00:00:00Z');
    for (let i = 11; i >= 0; i--) { const d = new Date(Date.UTC(bd.getUTCFullYear(), bd.getUTCMonth() - i, 1)); months.push(d.toISOString().slice(0, 7)); }
    const topIds = [...rows].sort((x, y) => y.tb - x.tb).slice(0, 5);
    const series = topIds.map(r => { const e = entList().find(x => x.e.id === r.id).e;
      return { id: r.id, name: r.name, data: months.map(m => all.filter(v => v.publishedAt.startsWith(m) && mentions(v, e)).length) }; });
    const pick = list => [...list].sort(byViews).slice(0, 4).map(pv);
    return { first, a, b, A: { clips: A.clips, recent: A.recent.length, channels: A.channels }, B: { clips: B.clips, recent: B.recent.length, channels: B.channels }, rows: rows.slice(0, 30), months, series, topA: pick(A.recent), topB: pick(B.recent) };
  }

  // ---------- تابع شخصيتك ----------
  const entList = () => [...(db.characters || []).map(e => ({ e, kind: 'char' })), ...(db.factions || []).map(e => ({ e, kind: 'fac' }))];
  function watch(ids) {
    const want = entList().filter(({ e }) => ids.includes(e.id));
    if (!want.length) return { ents: [], items: [] };
    const items = V().map(v => ({ v, ents: want.filter(({ e }) => mentions(v, e)).map(({ e }) => e.id) })).filter(x => x.ents.length)
      .sort((a, b) => byNew(a.v, b.v)).slice(0, 60).map(x => ({ ...pv(x.v), ents: x.ents }));
    return { ents: want.map(({ e, kind }) => ({ id: e.id, name: e.name, kind, count: V().filter(v => mentions(v, e)).length })), items };
  }
  // المقاطع المؤكدة الجديدة من آخر مرة، مع الأسماء اللي تذكرها (للتنبيهات)
  function newSince(t) {
    const out = [];
    for (const v of V()) if ((v.addedAt || 0) > t && Date.now() - new Date(v.publishedAt) < 3 * 24 * 3600e3) {
      const ents = entList().filter(({ e }) => mentions(v, e)).map(({ e }) => ({ id: e.id, name: e.name }));
      if (ents.length) out.push({ v: pv(v), ents });
    }
    return out;
  }

  const topToday = () => { const since = Date.now() - 24 * 3600e3; return V().filter(v => new Date(v.publishedAt) > since).sort(byViews)[0] || null; };
  return { route, admin, clearCache, verified, topToday, newSince, buildQuiz, setMoments: f => { momentsFn = f; }, rawVideos: () => V(), ents: () => entList(), mentions: (v, e) => mentions(v, e), approvedIds: () => { apCache = null; return [...approved()]; } };
};
