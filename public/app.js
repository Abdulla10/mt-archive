// ميستري تاون — الواجهة
'use strict';
{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('ar-u-nu-latn');
const nc = new Intl.NumberFormat('ar-u-nu-latn', { notation: 'compact', maximumFractionDigits: 1 });
const dFmt = new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
const date = s => s ? dFmt.format(new Date(s)) : '';
const ago = s => {
  const m = (Date.now() - new Date(s)) / 60000;
  if (m < 60) return 'قبل شوي'; if (m < 1440) return `قبل ${Math.round(m / 60)} ساعة`;
  const d = Math.round(m / 1440); return d < 30 ? `قبل ${d} يوم` : date(s);
};
const dur = s => { if (!s) return ''; const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const thumbOk = u => /^https:\/\/i\.ytimg\.com\//.test(u || '') ? u : '';
// صور يوتيوب: النسخة الصغيرة (mq) للبطاقات أخف بكثير، والكبيرة (hq) للصور العريضة
const ytq = (u, q) => String(u || '').replace(/\/(hq|mq|sd|maxres)?default(\.jpg)/, '/' + q + 'default$2');
const view = $('view');

async function get(path) {
  const r = await fetch('/api/' + path);
  if (!r.ok) throw Object.assign(new Error((await r.json().catch(() => ({}))).error || (r.status >= 500 ? `السيرفر ما رد (${r.status})، جرب بعد شوي` : r.status === 403 ? 'الطلب انرفض (403)' : 'صار خطأ')), { status: r.status });
  return r.json();
}
async function post(path, body) {
  const r = await fetch('/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MT': '1' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || (r.status >= 500 ? `السيرفر ما رد (${r.status})، جرب بعد شوي` : 'صار خطأ')), j, { status: r.status });
  return j;
}

// ---------- أيقونات ----------
const I = {
  wiki: '<svg viewBox="0 0 24 24"><path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M8 7h7M8 11h5"/></svg>',
  quiz: '<svg viewBox="0 0 24 24"><path d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>',
  live: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.5"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.9 4.9a10 10 0 0 0 0 14.2M19.1 4.9a10 10 0 0 1 0 14.2"/></svg>',
  news: '<svg viewBox="0 0 24 24"><path d="M4 5h13v14H6a2 2 0 0 1-2-2z"/><path d="M17 9h3v8a2 2 0 0 1-2 2M8 9h5M8 13h5"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>',
  vs: '<svg viewBox="0 0 24 24"><path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 6.5 14 2h3v3l-4.5 4.5M5 14l4 4M7 17l-3 3M3 19l2 2"/></svg>',
  tl: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  st: '<svg viewBox="0 0 24 24"><rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 6-3v10l-6-3"/></svg>',
  dice: '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8" cy="8" r="1.3" fill="currentColor"/><circle cx="16" cy="16" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/></svg>',
  trend: '<svg viewBox="0 0 24 24"><path d="m3 17 6-6 4 4 8-8M15 7h6v6"/></svg>',
};

// ---------- قطع مشتركة ----------
const store = new Map();
function card(v, opts = {}) {
  store.set(v.id, v);
  return `<button class="card" data-play="${esc(v.id)}">
    <div class="thumb">${thumbOk(v.thumb) ? `<img src="${esc(ytq(v.thumb, 'mq'))}" srcset="${esc(ytq(v.thumb, 'mq'))} 320w, ${esc(ytq(v.thumb, 'hq'))} 480w" sizes="(max-width:600px) 72vw, 300px" alt="" loading="lazy" decoding="async">` : '<span class="ph-mark"></span>'}${opts.live ? '<span class="badge">مباشر</span>' : v.duration ? `<span class="dur">${dur(v.duration)}</span>` : ''}</div>
    <h4>${esc(v.title)}</h4>
    <div class="m">${esc(v.channelTitle)}${v.views ? ' · ' + nc.format(v.views) + ' مشاهدة' : ''}${v.publishedAt ? ' · ' + ago(v.publishedAt) : ''}</div>
  </button>`;
}
const head = (title, sub, link) => `<div class="sh"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${link ? `<a class="more" href="${link[0]}" data-go>${link[1]}</a>` : ''}</div>`;
const ent = e => `<a class="ent ${e.kind === 'fac' ? 'fac' : ''}" href="/wiki/${esc(e.id)}" data-go>${thumbOk(e.thumb) ? `<img src="${esc(e.thumb)}" alt="" loading="lazy">` : ''}<div><h3>${esc(e.name)}</h3><span>${nf.format(e.count)} مقطع</span></div></a>`;
function newsCard(n) {
  const pic = n.auto
    ? `<div class="mosaic">${n.items.slice(0, n.items.length >= 4 ? 4 : 2).map(v => `<img src="${esc(thumbOk(v.thumb))}" alt="" loading="lazy">`).join('')}</div>`
    : n.file ? `<div class="thumb"><img src="/nvid/${esc(n.file.id)}-s.webp" alt="" loading="lazy"><span class="dur">${dur(n.file.duration)}</span><span class="nplay">▶</span></div>`
    : n.video ? `<div class="thumb"><img src="${esc(thumbOk(n.video.thumb))}" alt="" loading="lazy"></div>` : `<div class="thumb" style="display:grid;place-items:center;color:var(--or2)">${I.news}</div>`;
  const text = n.body || (n.items || []).map(v => v.title).join(' · ');
  return `<a class="nitem" href="/news/${esc(n.id)}" data-go>${pic}<div><time>${date(n.date)}</time><h3>${esc(n.title)}</h3><p>${esc(text)}</p></div></a>`;
}
// ---------- خريطة الأقسام (مكان واحد لكل الأقسام: القائمة العلوية، قائمة الجوال، وصفحة كل الأقسام) ----------
const SECTIONS = [
  ['news', 'الأخبار', 'وش صار في البلدة، موثّق بمصادره', '/news', [
    ['/now', '⚡', 'يحدث الآن', 'أخبار الأحداث أول بأول'],
    ['/news', '📰', 'الأخبار', 'آخر أخبار البلدة'],
    ['/cases', '🗂️', 'ملفات القضايا', 'أحداث ميستري مع أدلتها'],
  ]],
  ['watch', 'شاهد', 'البث المباشر والمقاطع والبثوث المحفوظة', '/live', [
    ['/live', '🔴', 'مباشر الحين', 'منو يبث في ميستري الحين'],
    ['/multi', '🖥️', 'شاشة متعددة', 'أكثر من بث بنفس الشاشة'],
    ['/reels', '🎬', 'ريلز', 'كلبات قصيرة من بثوث ميستري'],
    ['/streams', '📼', 'أرشيف البثوث', 'البثوث المحفوظة بفصولها ولحظاتها'],
    ['/kick', '🟢', 'ستريمرز كيك', 'بثوث كل ستريمر ولقطاته'],
  ]],
  ['discover', 'الموسوعة', 'الشخصيات والقطاعات وتاريخ البلدة', '/wiki', [
    ['/world', '🌆', 'Mystery World', 'المدينة ثلاثية الأبعاد وآلة الزمن'],
    ['/wiki', '👤', 'الشخصيات والعصابات', 'موسوعة ميستري تاون'],
    ['/sectors', '🛡️', 'القطاعات', 'رجال كل قطاع ومين يبث منهم'],
    ['/influence', '📈', 'مؤشر النفوذ', 'أكثر الشخصيات انتشاراً'],
    ['/today', '📅', 'هذا اليوم في ميستري', 'وش صار بنفس اليوم في السنين اللي فاتت'],
    ['/dostour', '⚖️', 'دستور العدل', 'الدستور كامل، تقلّبه مثل الكتاب'],
    ['/observatory', '🛰️', 'المرصد الإعلامي', 'نشاط البلدة بالأرقام والرسوم'],
    ['/search', '🔍', 'البحث', 'دوّر على أي اسم أو حدث'],
  ]],
  ['play', 'العب', 'ألعاب وتحديات من قلب البلدة', '/play', [
    ['/puzzle', '🧩', 'لغز اليوم', 'سؤال واحد كل يوم وسلسلة 🔥'],
    ['/quiz', '🏆', 'التحدّي اليومي', '١٥ سؤال كل يوم وترتيب'],
    ['/detective', '🕵️', 'لعبة المحققين', 'حل القضايا واجمع رتب'],
    ['/blackfiles', '🗄️', 'الملفات السوداء', 'فك الشفرات وافتح الملفات'],
  ]],
  ['tools', 'أدوات', 'أدوات مجانية لكل لاعب وستريمر', '/tools', [
    ['/tools/cut', '✂️', 'قص مقاطع البثوث', 'قص أي جزء من بث كيك ونزّله'],
    ['/tools/fivem', '🖥️', 'فحص سيرفر FiveM', 'حالة أي سيرفر وأكبر السيرفرات العربية'],
    ['/tools/kick', '📊', 'إحصائيات ستريمر كيك', 'أرقام أي قناة في كيك'],
    ['/tools/kick-live', '🔴', 'العرب اللي يبثون الحين', 'كل البثوث العربية في كيك'],
    ['/tools/top', '🏆', 'ترتيب الستريمرز العرب', 'الأكثر مشاهدة هالأسبوع'],
    ['/tools/vs', '⚔️', 'قارن بين ستريمرين', 'مين أقوى بالأرقام'],
    ['/tools/rp', '🎭', 'مولّد شخصية RP', 'شخصية كاملة بضغطة'],
    ['/tools/leak', '🛡️', 'كاشف التسريب', 'هل إيميلك أو كلمة مرورك تسربت؟'],
    ['/tools/link', '🔗', 'فحص الروابط', 'افحص أي رابط قبل لا تفتحه'],
  ]],
  ['you', 'أنت', 'هويتك ومحفوظاتك وتصاميمك', '/me', [
    ['/me', '🏠', 'بلدتي', 'متابعاتك ومحفوظاتك وسجلك'],
    ['/studio', '🎨', 'استوديو التصاميم', 'صمّم بطاقة للسناب والإكس'],
    ['/id', '🪪', 'هوية مواطن', 'سوِّ كرت هويتك وشاركه'],
    ['/match', '🎭', 'وين مكانك في البلدة؟', 'اختبار ٨ أسئلة'],
    ['/badges', '🏅', 'شاراتي', 'اجمع الشارات كلها'],
    ['/invite', '📨', 'ادعُ ربعك', 'رابطك والترتيب'],
    ['/theme', '🖌️', 'لون قطاعك', 'لوّن الموقع بهوية قطاعك'],
  ]],
];
// أي قسم تابع له الرابط الحالي (عشان نلوّن القسم في القوائم)
const NAVX = { '/wiki': 'discover', '/p': 'discover', '/history': 'discover', '/influence': 'discover', '/news': 'news', '/e': 'news', '/facts': 'news', '/docs': 'news', '/cases': 'news', '/m': 'watch', '/c': 'watch', '/r': 'watch', '/k': 'watch', '/v': 'watch', '/blackfiles': 'play', '/detective': 'play', '/team': 'play', '/teams': 'play', '/watch': 'you', '/tools': 'tools' };
function navGroup(p) {
  if (p === '/') return 'home';
  for (const [k, , , , items] of SECTIONS) if (items.some(([h]) => h === p)) return k;
  return NAVX['/' + p.split('/')[1]] || '';
}
// القائمة العلوية (كمبيوتر وآيباد) وقائمة الجوال، من نفس الخريطة
function navBuild() {
  const ic = { news: I.news, watch: I.live, discover: I.wiki, play: '<svg viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="11" rx="5"/><path d="M7 10.5v4M5 12.5h4"/><circle cx="16" cy="11.5" r="1"/><circle cx="18.5" cy="13.5" r="1"/></svg>' };
  $('mnav').innerHTML = `<a href="/" data-go data-nav="home" class="mn-a">الرئيسية</a>` + SECTIONS.filter(x => x[0] !== 'you').map(([k, t, d, h, items]) => `<div class="mn" data-k="${k}">
    <a href="${h}" data-go data-nav="${k}" class="mn-a" aria-haspopup="true">${t}<svg class="mn-c" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></a>
    <div class="mn-p" role="menu"><div class="mn-h"><b>${t}</b><small>${d}</small></div><div class="mn-g">${items.map(([u, e, n, x]) => `<a href="${u}" data-go role="menuitem"><span>${e}</span><b>${n}</b><small>${x}</small></a>`).join('')}</div></div></div>`).join('');
  $('menuBox').innerHTML = `<div class="menu-h"><b>كل الأقسام</b><button class="hbtn" id="menuX" aria-label="سكّر"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
    <form class="menu-s" action="/search" id="menuS"><input type="search" name="q" placeholder="ابحث عن شخصية، خبر، أو حدث…" aria-label="بحث" enterkeyhint="search"></form>
    ${SECTIONS.map(([k, t, d, h, items]) => `<section class="menu-g" data-k="${k}"><h3>${t}<small>${d}</small></h3><div>${items.map(([u, e, n]) => `<a href="${u}" data-go><span>${e}</span>${n}</a>`).join('')}</div></section>`).join('')}
    <div class="menu-f"><a href="/privacy" data-go>الخصوصية</a><a href="/terms" data-go>الشروط وطلبات الإزالة</a></div>`;
  document.querySelector('.foot')?.insertAdjacentHTML('afterbegin', `<nav class="fnav" aria-label="روابط الموقع">${SECTIONS.map(([k, t, , , items]) => `<div><b>${t}</b>${items.map(([u, , n]) => `<a href="${u}" data-go>${n}</a>`).join('')}</div>`).join('')}</nav>`);
  const menu = $('menu');
  const open = () => { menu.hidden = false; requestAnimationFrame(() => menu.classList.add('on')); document.body.classList.add('menu-on'); $('menuBtn').setAttribute('aria-expanded', 'true'); setTimeout(() => $('menuX').focus(), 50); };
  const close = () => { menu.classList.remove('on'); document.body.classList.remove('menu-on'); $('menuBtn').setAttribute('aria-expanded', 'false'); setTimeout(() => { if (!menu.classList.contains('on')) menu.hidden = true; }, 220); };
  window.menuClose = close;
  $('menuBtn').onclick = open;
  menu.addEventListener('click', e => { if (e.target === menu || e.target.closest('#menuX') || e.target.closest('a[data-go]')) close(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) close(); });
  $('menuS').onsubmit = e => { e.preventDefault(); const q = e.target.q.value.trim(); close(); history.pushState(null, '', '/search' + (q ? '?q=' + encodeURIComponent(q) : '')); render(); scrollTo(0, 0); };
  // القوائم الفرعية: تفتح بالمرور بالماوس، وباللمس أول ضغطة تفتحها والثانية تروح للقسم
  $('mnav').addEventListener('click', e => {
    const a = e.target.closest('.mn > .mn-a'); if (!a) { if (e.target.closest('.mn-p a')) $('mnav').querySelectorAll('.mn.open').forEach(x => x.classList.remove('open')); return; }
    const m = a.parentElement;
    if (matchMedia('(hover: none)').matches && !m.classList.contains('open')) { e.preventDefault(); e.stopPropagation(); $('mnav').querySelectorAll('.mn.open').forEach(x => x.classList.remove('open')); m.classList.add('open'); }
  }, true);
  document.addEventListener('click', e => { if (!e.target.closest('.mn')) $('mnav').querySelectorAll('.mn.open').forEach(x => x.classList.remove('open')); });
}
function navMark(p) {
  const g = navGroup(p);
  document.querySelectorAll('[data-nav]').forEach(a => a.toggleAttribute('aria-current', a.dataset.nav === g));
  document.querySelectorAll('.menu-g a, .mn-p a').forEach(a => a.toggleAttribute('aria-current', a.getAttribute('href') === p));
}
const secCards = (items, big) => `<div class="secg ${big ? 'big' : ''}">${items.map(([h, ic, t, d]) => `<a href="${h}" data-go><span class="si">${ic}</span><b>${t}</b><small>${d}</small></a>`).join('')}</div>`;
async function pageSections() {
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">كل الأقسام</span>${head('وين تبي تروح؟', 'كل أقسام البلدة الغامضة في مكان واحد')}
    <form class="sbox" id="secS"><input type="search" placeholder="🔍 ابحث في الأرشيف…" name="q"><button class="btn">بحث</button></form>
    ${SECTIONS.map(([k, t, d, h, items]) => `<div class="secblock" id="${k}"><h2>${t}</h2><p class="hint">${d}</p>${secCards(items)}</div>`).join('')}</section></div>`;
  $('secS').onsubmit = e => { e.preventDefault(); const q = e.target.q.value.trim(); history.pushState(null, '', '/search' + (q ? '?q=' + encodeURIComponent(q) : '')); render(); scrollTo(0, 0); };
  if (location.hash) { const el = document.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView(); }
}
async function pagePlay() {
  const G = [
    ['/blackfiles', 'blackfiles', 'الملفات السوداء', 'فك الشفرات، لاقي الأدلة المخفية في الموقع، وافتح أسرار البلدة ملف ورا ملف', 'سري للغاية', 'ادخل الأرشيف'],
    ['/puzzle', 'quiz', 'لغز اليوم', 'سؤال واحد كل يوم من أحداث البلدة. جاوب كل يوم وكبّر سلسلتك 🔥', 'كل يوم', 'حل لغز اليوم'],
    ['/quiz', 'quiz', 'التحدّي اليومي', '١٥ سؤال جديد كل يوم عن ميستري تاون، ونافس على الترتيب', 'كل يوم', 'ابدأ التحدي'],
    ['/detective', 'detective', 'لعبة المحققين', 'حل القضايا، اجمع النقاط، وترقّى في رتب المحققين', 'تحقيق', 'ابدأ التحقيق'],
  ];
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🎮 العب</span>${head('العب واجمع نقاط', 'ألعاب من قلب البلدة')}
    <div class="gm">${G.map(([h, img, t, d, tag, go], i) => `<a class="gmc xrv ${i ? '' : 'big'}" href="${h}" data-go style="--art:url(/img/games/${img}.jpg)">
      <em>${tag}</em><div><b>${t}</b><p>${d}</p><span>${go} ‹</span></div></a>`).join('')}</div></section></div>`;
  reveal();
}
const arrow = d => d > 0 ? `<i class="up">▲ ${nf.format(d)}</i>` : d < 0 ? `<i class="down">▼ ${nf.format(-d)}</i>` : '<i class="same">—</i>';
const trendHtml = rows => rows.length ? `<div class="trend">${rows.map((r, i) => `<a href="/wiki/${esc(r.id)}" data-go><b>${nf.format(i + 1)}. ${esc(r.name)}</b><span class="tn">${nf.format(r.cur)}</span>${arrow(r.delta)}</a>`).join('')}</div>` : '<p class="hint">ما في حركة هالأسبوع للحين</p>';
const otdHtml = d => d.length ? `<div class="otd">${d.map(y => `<div><h3>قبل ${nf.format(y.ago)} ${y.ago === 1 ? 'سنة' : y.ago === 2 ? 'سنتين' : 'سنين'} (${y.year})</h3><div class="row">${y.items.map(v => card(v)).join('')}</div></div>`).join('')}</div>` : '<p class="hint">ما لقينا شي في هالتاريخ بالسنين اللي فاتت</p>';
// حالة التحميل: الصفحة القديمة تخفت شوي، وإذا التحميل طوّل أكثر من لحظة يطلع هيكل الصفحة
let ldT = 0;
const SKEL = '<div class="wrap sec sk-w" aria-hidden="true"><div class="skel sk-t"></div><div class="skel sk-h"></div><div class="sk-r"><div class="skel"></div><div class="skel"></div><div class="skel"></div></div><div class="skel sk-l"></div><div class="skel sk-l"></div></div>';
const loading = () => {
  clearTimeout(ldT); view.setAttribute('aria-busy', 'true'); view.classList.add('ld');
  view.insertAdjacentHTML('beforeend', '<i id="ldS" hidden></i>');
  ldT = setTimeout(() => { if ($('ldS')) view.innerHTML = SKEL; }, 160);
};
const loaded = () => { clearTimeout(ldT); view.removeAttribute('aria-busy'); view.classList.remove('ld'); $('ldS')?.remove(); };
const fail = e => { view.innerHTML = `<div class="wrap sec"><div class="errbox" role="alert"><b>${navigator.onLine === false ? 'أنت بدون إنترنت' : 'ما قدرنا نفتح الصفحة'}</b><p>${esc(e.message || 'صار خطأ')}</p><div><button class="btn" data-retry>حاول مرة ثانية</button><a class="btn ghost" href="/" data-go>الرئيسية</a></div></div></div>`; view.querySelector('[data-retry]').onclick = () => render(); };

// ---------- الرئيسية ----------
// صورة الستريمر من كيك، وإذا ما في صورة نحط أول حرف من اسمه
const avMk = (m, cls = '') => m.pic ? `<img class="pav ${cls}" src="${esc(m.pic)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="pav ${cls}">${esc((m.name || '?').trim().charAt(0))}</span>`;
async function pageHome() {
  const [d, sec] = await Promise.all([get('home'), get('sectors').catch(() => ({ sectors: [] }))]);
  const live = homeLive(d, sec);
  if ($('liveDot')) $('liveDot').hidden = !live.length && !(d.liveNow || []).length;
  const [lead, ...more] = d.news || [];
  const nPic = (n, big) => n.file ? `/nvid/${esc(n.file.id)}${big ? '' : '-s'}.webp` : n.video && thumbOk(n.video.thumb) ? esc(ytq(n.video.thumb, big ? 'hq' : 'mq')) : '';
  const hs = (k, t, link, sub) => `<div class="hs"><div><span class="hs-k">${k}</span><h2>${t}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${link ? `<a class="hs-m" href="${link[0]}" data-go>${link[1]}<svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></svg></a>` : ''}</div>`;
  view.innerHTML = `<div class="hm">
  <div class="wrap hm-top">
    ${lead ? `<a class="hm-lead" href="/news/${esc(lead.id)}" data-go>
      <span class="hm-lead-i">${nPic(lead, 1) ? `<img src="${nPic(lead, 1)}" alt="" fetchpriority="high" decoding="async">` : '<span class="ph-mark"></span>'}</span>
      <span class="hm-lead-t"><span class="hm-tag">الخبر الرئيسي<i>·</i><time>${date(lead.date)}</time></span>
        <h1>${esc(lead.title)}</h1>${lead.body ? `<p>${esc(lead.body.slice(0, 180))}</p>` : ''}
        <span class="btn">${lead.file ? `<i class="pl">▶</i> شاهد الخبر <small>${dur(lead.file.duration)}</small>` : 'اقرأ الخبر كامل'}</span></span></a>`
    : `<div class="hm-lead hm-lead-e"><span class="hm-lead-t"><span class="hm-tag">البلدة الغامضة</span><h1>كل شي عن ميستري تاون في مكان واحد</h1><p>أخبار البلدة، البثوث، الموسوعة والألعاب.</p></span></div>`}
    <section class="hm-live" id="hmLive" aria-label="مباشر الحين">${homeLiveHtml(live, d.liveNow || [])}</section>
  </div>
  <div class="wrap"><button type="button" class="hm-tour" id="hmTour" hidden><span>🌃</span><b>تجوّل في عالم البلدة</b><small>مقر IAA، المستشفى، محطة المترو، ساندي شورز… كل مكان يوديك لقسمه</small><i>‹</i></button></div>
  <div id="since" class="wrap"></div>
  <div class="wrap hm-body">
    ${more.length ? `<section class="hm-sec">${hs('آخر الأخبار', 'وش صار في البلدة', ['/news', 'كل الأخبار'])}
      <div class="hm-news">${more.slice(0, 6).map((n, i) => `<a class="nc${i ? '' : ' nc-w'}" href="/news/${esc(n.id)}" data-go>
        <span class="nc-i">${nPic(n, !i) ? `<img src="${nPic(n, !i)}" alt="" loading="lazy" decoding="async">` : '<span class="ph-mark"></span>'}${n.file ? `<i class="pl">▶</i>` : ''}</span>
        <span class="nc-t"><time>${date(n.date)}</time><b>${esc(n.title)}</b></span></a>`).join('')}</div></section>` : ''}
    <section class="hm-sec" id="hmTr" ${d.trend?.items?.length ? '' : 'hidden'}>${d.trend?.items?.length ? `${hs('المقاطع الرائجة', 'الأكثر مشاهدة ' + esc(d.trend.label), ['/search', 'دوّر في الأرشيف'])}<div class="rail">${d.trend.items.map(v => card(v)).join('')}</div>` : ''}
      <div class="hm-duo"><div id="hotHome"></div></div></section>
    <section class="hm-sec" id="hmPpl">${hs('الشخصيات والقطاعات', 'رجال البلدة', ['/wiki', 'الموسوعة'])}
      <div class="hm-ppl"><div id="hmInf"></div>
      ${sec.sectors.length ? `<div class="hm-secs">${sec.sectors.map(s => `<a class="xsec" href="/sectors" data-go>
        <div class="xsec-t"><b>${esc(s.name)}</b><small>${nf.format(s.members.length)} عضو${s.live ? ` · <span class="lv">${nf.format(s.live)} يبث الحين</span>` : ''}</small></div>
        <div class="xsec-av">${s.members.slice(0, 6).map(m => avMk(m, m.live ? 'on' : '')).join('')}${s.members.length > 6 ? `<span class="pav more">+${s.members.length - 6}</span>` : ''}</div>
        ${s.members.some(m => /مدير|نائب/.test(m.rank || '')) ? `<div class="xsec-top">${s.members.filter(m => /مدير|نائب/.test(m.rank || '')).slice(0, 2).map(m => `<span><em>${esc(m.rank)}</em>${esc(m.name)}</span>`).join('')}</div>` : ''}
      </a>`).join('')}</div>` : ''}</div></section>
    <section class="hm-sec" id="hmSt" hidden></section>
    <section class="hm-sec">${hs('الألعاب والتحديات', 'تحدّى نفسك وربعك', ['/play', 'كل الألعاب'])}
      <div class="hm-play">
        <div class="hm-games">
          <a class="gtile big" href="/blackfiles" data-go style="--art:url(/img/games/blackfiles.jpg)"><em>سري للغاية</em><b>الملفات السوداء</b><small>فك الشفرات واكشف أسرار البلدة</small></a>
          <a class="gtile" href="/quiz" data-go style="--art:url(/img/games/quiz.jpg)"><b>التحدّي اليومي</b><small>١٥ سؤال كل يوم</small></a>
          <a class="gtile" href="/detective" data-go style="--art:url(/img/games/detective.jpg)"><b>لعبة المحققين</b><small>حل القضايا</small></a>
        </div>
        <section class="pzh" id="pzHome"></section>
      </div>
      <div class="hm-stats"><div><b>${nf.format(d.stats.clips)}</b><span>مقطع في الأرشيف</span></div><div><b>${nf.format(d.stats.channels)}</b><span>قناة</span></div><div><b>${nc.format(d.stats.views)}</b><span>مشاهدة</span></div></div>
    </section>
  </div></div>`;
  homeLiveRun();
  sinceCard(); puzzleBox($('pzHome'), true); tourAuto(d, live, sec); hotHome();
  $('hmTour')?.addEventListener('click', () => openTour({ d, live, sec }));
  // زر الجولة يطلع بس لما تكون صور الأماكن مركّبة
  fetch('/img/tour/hero.webp?v=3', { method: 'HEAD' }).then(r => { if (r.ok && $('hmTour')) $('hmTour').hidden = false; }).catch(() => {});
  // الأقسام اللي تحت تتحمّل بعد ما تطلع الصفحة، عشان ما تأخر أول شي يشوفه الزائر
  get('influence').then(r => {
    const box = $('hmInf'); if (!box || !r.items?.length) return;
    box.innerHTML = `<div class="hm-inf"><h3>الأكثر حضوراً هالأسبوع <a href="/influence" data-go>مؤشر النفوذ ‹</a></h3><ol>${r.items.slice(0, 5).map((x, i) => `<li><a href="${esc(x.url)}" data-go>
      <b class="n">${nf.format(i + 1)}</b>${x.cur?.top?.thumb && thumbOk(x.cur.top.thumb) ? `<img src="${esc(ytq(x.cur.top.thumb, 'mq'))}" alt="" loading="lazy">` : '<span class="ph-mark sm"></span>'}
      <span><b>${esc(x.name)}</b><small>${x.sector ? esc(x.sector) : x.kind === 'fac' ? 'عصابة' : 'شخصية'} · ${nf.format(x.cur?.C || 0)} مقطع</small></span></a></li>`).join('')}</ol></div>`;
  }).catch(() => {});
  get('streams').then(r => {
    const box = $('hmSt'); if (!box || !r.items?.length) return;
    box.hidden = false;
    box.innerHTML = hs('البثوث المحفوظة', 'بثوث كاملة بفصولها', ['/streams', 'أرشيف البثوث']) + `<div class="rail">${r.items.slice(0, 8).map(v => `<a class="card" href="/k/${esc(v.uuid)}" data-go>
      <div class="thumb"><img src="/vod/${esc(v.uuid)}.jpg" alt="" loading="lazy" decoding="async"><span class="dur">${dur(v.duration)}</span></div>
      <h4>${esc(v.title)}</h4><div class="m">${esc(v.person?.name || v.name)}${v.person?.sector ? ' · ' + esc(v.person.sector) : ''} · ${date(v.date)}</div></a>`).join('')}</div>`;
  }).catch(() => {});
}
// اللي يبثون الحين: من القطاعات (مع الرتبة والصورة) + باقي ستريمرز ميستري
function homeLive(d, sec) {
  const secLive = sec.sectors.flatMap(s => s.members.filter(m => m.live).map(m => ({ ...m, sector: s.name })));
  const seen = new Set(secLive.map(m => m.slug));
  return [...secLive, ...(d.kickLive || []).filter(k => !seen.has(k.slug))].sort((x, y) => (y.viewers || 0) - (x.viewers || 0));
}
function homeLiveHtml(live, yl) {
  const total = live.reduce((n, m) => n + (m.viewers || 0), 0);
  if (!live.length && !yl.length) return `<div class="hl-h"><span class="hl-k off">مباشر</span><h2>ما أحد يبث الحين</h2></div>
    <p class="hint">أول ما يبدأ أحد من ستريمرز ميستري يبث بيطلع هني.</p><div class="hl-b">${bellHtml()}</div>
    <a class="hl-more" href="/streams" data-go>شوف البثوث المحفوظة ‹</a>`;
  const [top, ...rest] = live;
  return `<div class="hl-h"><span class="hl-k"><i class="ldot"></i>مباشر الحين</span><h2>${nf.format(live.length + yl.length)} ${live.length + yl.length === 1 ? 'يبث' : 'يبثون'}${total ? ` · <b data-lvt>${nf.format(total)}</b> مشاهد` : ''}</h2></div>
    ${top ? `<button class="hl-top" data-kick="${esc(top.slug)}" data-kname="${esc(top.name)}">
      <span class="hl-av">${avMk(top)}</span><span class="hl-tx"><b>${esc(top.name)}</b>${top.rank ? `<em>${esc(top.rank)}${top.sector ? ' · ' + esc(top.sector) : ''}</em>` : ''}${top.title ? `<small>${esc(top.title)}</small>` : ''}</span>
      <span class="hl-v"><b>${nf.format(top.viewers || 0)}</b><small>يشاهدون</small></span><span class="hl-go">▶ شاهد</span></button>` : ''}
    ${rest.length || yl.length ? `<ul class="hl-list">${rest.slice(0, 5).map(m => `<li><button data-kick="${esc(m.slug)}" data-kname="${esc(m.name)}">${avMk(m)}<span><b>${esc(m.name)}</b><small>${esc(m.rank || 'ميستري تاون')}</small></span><em><i class="ldot"></i>${nf.format(m.viewers || 0)}</em></button></li>`).join('')}
      ${yl.map(v => { store.set(v.id, v); return `<li><button data-play="${esc(v.id)}"><span class="pav">▶</span><span><b>${esc(v.channelTitle)}</b><small>يوتيوب</small></span><em>مباشر</em></button></li>`; }).join('')}</ul>` : ''}
    <div class="hl-f"><a href="/live" data-go>كل البثوث</a>${live.length > 1 ? '<a href="/multi" data-go>شاشة متعددة</a>' : ''}</div>`;
}
// تحديث المباشر كل ٤٥ ثانية بهدوء (بدون إعادة تحميل الصفحة)
function homeLiveRun() {
  const el = $('hmLive'); if (!el) return;
  const t = setInterval(async () => {
    if (!document.body.contains(el)) return clearInterval(t);
    if (document.visibilityState !== 'visible') return;
    let d, sec; try { [d, sec] = await Promise.all([get('home'), get('sectors').catch(() => ({ sectors: [] }))]); } catch { return; }
    const lv = homeLive(d, sec);
    if ($('liveDot')) $('liveDot').hidden = !lv.length && !(d.liveNow || []).length;
    el.innerHTML = homeLiveHtml(lv, d.liveNow || []);
  }, 45e3);
}
// الأرقام تعد من صفر لين توصل للرقم الحقيقي
function countUp() {
  const els = view.querySelectorAll('[data-count]'); const t0 = performance.now(), D = 1400;
  const fmt = (el, v) => el.textContent = el.hasAttribute('data-compact') ? nc.format(v) : nf.format(Math.round(v));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return els.forEach(el => fmt(el, +el.dataset.count));
  (function f(t) { const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 4); els.forEach(el => fmt(el, +el.dataset.count * e)); if (k < 1) requestAnimationFrame(f); })(t0);
}
// البطاقات تطلع وحدة ورا الثانية لما توصل لها
function reveal() {
  const els = view.querySelectorAll('.xrv');
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return els.forEach(e => e.classList.add('rvin'));
  const io = new IntersectionObserver(es => es.forEach((e, i) => { if (e.isIntersecting) { setTimeout(() => e.target.classList.add('rvin'), i * 90); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  els.forEach(e => io.observe(e));
}

// ---------- دستور العدل (كتاب يتقلب) ----------
async function dostourRender() {
  const D = await fetch('/dostour/data.json').then(r => r.json());
  document.body.classList.add('book-on');
  view.innerHTML = `<div class="bk-stage" id="bkStage">
    <div class="bk3d-scene" id="bk3d" hidden><div class="bk3d" id="bk3dBook">
      <div class="b3-pages"></div><div class="b3-bottom"></div><div class="b3-first" id="b3First"></div><div class="b3-spine"><span>دستور العدل</span></div><div class="b3-back"></div>
      <div class="b3-cover"><div class="b3-front" id="b3Front"></div><div class="b3-inside"></div></div>
    </div><button class="b3-open" id="b3Open">اضغط عشان تفتح الكتاب</button></div>
    <div class="bk-wrap" id="bkWrap"><i class="bk-edge r" id="bkEdgeR"></i><div class="bk" id="bk"></div><i class="bk-edge l" id="bkEdgeL"></i></div>
    <div class="bk-bar">
      <button class="bk-btn" id="bkPrev" aria-label="الصفحة السابقة">›</button>
      <button class="bk-btn wide" id="bkToc">☰ الفهرس</button>
      <span class="bk-no" id="bkNo"></span>
      <button class="bk-btn" id="bkNext" aria-label="الصفحة التالية">‹</button>
    </div>
    <div class="bk-toc" id="bkTocBox" hidden></div>
    <div class="bk-measure" id="bkMeasure" aria-hidden="true"></div>
  </div>`;
  const stage = $('bkStage'), bk = $('bk');
  const rich = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  // القطع الصغيرة اللي تنوزع على الصفحات
  const blocks = [];
  for (const c of D.chapters) {
    blocks.push({ ch: c.n, html: `<div class="bk-chap"><span class="num">${String(c.n).padStart(2, '0')}</span><div><small>${esc(c.name)}</small><h2>${esc(c.title)}</h2>${c.desc ? `<p>${esc(c.desc)}</p>` : ''}</div></div>`, chap: true });
    for (const a of c.arts) {
      blocks.push({ ch: c.n, art: a.n, html: `<h3 class="bk-art"><span>المادة ${a.n}</span>${esc(a.t)}</h3>`, head: true });
      for (const b of a.b) {
        if (typeof b === 'string') blocks.push({ ch: c.n, art: a.n, html: `<p>${rich(b)}</p>` });
        else if (b.ul) b.ul.forEach(li => blocks.push({ ch: c.n, art: a.n, html: `<ul><li>${rich(li)}</li></ul>` }));
        else if (b.ol) b.ol.forEach((li, i) => blocks.push({ ch: c.n, art: a.n, html: `<ol start="${i + 1}"><li>${rich(li)}</li></ol>` }));
        else if (b.table) blocks.push({ ch: c.n, art: a.n, html: `<table class="bk-tbl"><thead><tr>${b.table.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${b.table.rows.map(r => `<tr>${r.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>` });
      }
    }
  }
  const frame = (body, n, total) => `<div class="pg"><header class="pg-h"><img src="/dostour/emblem.jpg" alt=""><b>وزارة العدل · لوس سانتوس</b><span>دستور العدل</span></header><div class="pg-b">${body}</div><footer class="pg-f"><span>Mystery Town · Department of Justice</span><b>صفحة ${n} من ${total}</b></footer></div>`;
  const MF = await fetch('/dostour/p/manifest.json?v=3').then(r => r.json()).catch(() => ({ n: 0, w: 380, h: 540, chap: {} }));
  const IMG = Array.from({ length: MF.n }, (_, i) => `/dostour/p/${String(i + 1).padStart(3, '0')}.jpg?v=${MF.v}`);
  if (!window.St) await new Promise((ok, bad) => { const sc = document.createElement('script'); sc.src = '/vendor/page-flip.js'; sc.onload = ok; sc.onerror = bad; document.head.appendChild(sc); });
  let pages = [], idx = 0, chapPage = {}, artPage = {}, pf = null, W = 0, H = 0, wide = false;
  // ترقيم الصفحات حسب مقاس الصفحة
  function paginate() {
    const m = $('bkMeasure'); m.style.width = W + 'px'; m.style.height = H + 'px';
    m.innerHTML = frame('', 0, 0); const body = m.querySelector('.pg-b');
    const content = []; let cur = [];
    const fits = () => body.scrollHeight <= body.clientHeight + 1;
    for (const b of blocks) {
      // الباب الجديد يبدأ صفحة جديدة بس إذا الباقي من الصفحة قليل، عشان ما تطلع صفحات شبه فاضية
      const used = () => { const l = body.lastElementChild; return l ? l.getBoundingClientRect().bottom - body.getBoundingClientRect().top : 0; };
      if (b.chap && cur.length && used() > body.clientHeight * .55) { content.push(cur); cur = []; body.innerHTML = ''; }
      body.insertAdjacentHTML('beforeend', b.html); cur.push(b);
      if (!fits() && cur.length > 1) {
        body.lastElementChild.remove(); cur.pop();
        const carry = [];
        while (cur.length > 1 && (cur[cur.length - 1].head || cur[cur.length - 1].chap)) { carry.unshift(cur.pop()); body.lastElementChild.remove(); }
        content.push(cur); cur = [...carry, b]; body.innerHTML = cur.map(x => x.html).join('');
      }
    }
    if (cur.length) content.push(cur);
    let tocN = 1, tocPages = [], total = 0;
    for (let tries = 0; tries < 3; tries++) {
      const first = 2 + tocN; total = content.length + tocN + 2; if (wide && total % 2) total++;
      chapPage = {}; artPage = {};
      content.forEach((pg, i) => pg.forEach(b => { if (b.chap) chapPage[b.ch] ??= i + first; if (b.art) artPage[b.art] ??= i + first; }));
      const rows = D.chapters.map(c => `<li><button data-bkgo="${chapPage[c.n]}"><span>${esc(c.name)}</span><b>${esc(c.title)}</b><i>${chapPage[c.n]}</i></button></li>`);
      tocPages = []; let rc = [];
      body.innerHTML = '<h2 class="bk-toch">الفهرس</h2><ol class="bk-tocl"></ol>'; let ol = body.querySelector('ol');
      for (const r of rows) {
        ol.insertAdjacentHTML('beforeend', r); rc.push(r);
        if (!fits() && rc.length > 1) { ol.lastElementChild.remove(); rc.pop(); tocPages.push(rc); rc = [r]; body.innerHTML = '<ol class="bk-tocl"></ol>'; ol = body.querySelector('ol'); ol.innerHTML = r; }
      }
      tocPages.push(rc);
      if (tocPages.length === tocN) break; tocN = tocPages.length;
    }
    m.innerHTML = '';
    const C = D.cover;
    const cover = `<div class="pg cover"><div class="cv-in"><img class="cv-emb" src="/dostour/emblem.jpg" alt="شعار وزارة العدل"><small>${esc(C.kicker)}</small><h1>${esc(C.title)}</h1><p>${esc(C.sub)}</p><i class="cv-line"></i><div class="cv-chips">${C.chips.map(x => `<span>${esc(x)}</span>`).join('')}</div><div class="cv-meta">${C.meta.map(x => `<span>${esc(x)}</span>`).join('')}</div><div class="cv-foot"><b>Mystery Town</b><span>البلدة الغامضة</span></div><em>${esc(C.rights)}</em></div></div>`;
    const toc = tocPages.map((rc, i) => frame(`${i ? '' : '<h2 class="bk-toch">الفهرس</h2>'}<ol class="bk-tocl">${rc.join('')}</ol>`, 2 + i, total));
    const back = `<div class="pg cover back"><div class="cv-in"><img class="cv-emb" src="/dostour/emblem.jpg" alt=""><h1>نهاية الدستور</h1><p>${D.chapters.length} باباً · ${Object.keys(artPage).length} مادة</p><i class="cv-line"></i><div class="cv-meta"><span>${esc(C.meta[1])}</span></div><button class="cv-share" data-bkshare>شارك الدستور</button><em>${esc(C.rights)}</em></div></div>`;
    pages = [cover, ...toc, ...content.map((pg, i) => frame(pg.map(b => b.html).join(''), i + 2 + tocN, total)), back];
    // صفحة فاضية داخل الغلاف عشان الكتاب المفتوح (صفحتين) يكون زوجي
    if (pages.length < total) pages.splice(pages.length - 1, 0, `<div class="pg blank"></div>`);
  }
  // الكتاب العربي يتقلب من اليسار لليمين: نعكس ترتيب الصفحات ونبدأ من آخرها
  const N = () => pages.length, lib = i => i;
  // وضع تجهيز صور الصفحات (للتطوير فقط)
  if (/[?&]render=1/.test(location.search)) { W = 380; H = 540; wide = false; paginate(); window.__bk = { pages, chapPage, artPage }; return; }
  function build() {
    const nav = document.querySelector('.tabs'), nh = nav && getComputedStyle(nav).position === 'fixed' ? nav.offsetHeight : 0;
    const vh = window.visualViewport ? visualViewport.height : innerHeight;
    stage.style.height = Math.max(420, vh - stage.getBoundingClientRect().top - nh - 6) + 'px';
    // الكتاب دايماً مفتوح على صفحتين (يمين ويسار) مثل الكتاب الحقيقي، حتى بالجوال
    const sw = stage.clientWidth, sh = stage.clientHeight - 78; wide = true;
    W = Math.floor(Math.min((sw - (sw < 600 ? 28 : 60)) / 2, 520, sh / (MF.h / MF.w))); H = Math.round(W * MF.h / MF.w);
    pages = MF.n && !(wide && MF.n % 2) ? IMG.slice() : [...IMG.slice(0, -1), '/dostour/p/blank.jpg', IMG[IMG.length - 1]];
    if (pf) { try { pf.destroy(); } catch {} pf = null; }
    bk.innerHTML = '<div id="bkFlip"></div>';
    bk.style.width = (wide ? W * 2 : W) + 'px'; bk.style.height = H + 'px';
    // الصفحات صور (ترسم على canvas): أسرع وأثبت على الآيفون، وما تطلع صفحات فاضية
    pf = new St.PageFlip($('bkFlip'), { width: W, height: H, size: 'fixed', showCover: wide, disableFlipByClick: true, swipeDistance: 99999, usePortrait: !wide, drawShadow: true, maxShadowOpacity: .7, flippingTime: 850, mobileScrollSupport: false, startPage: lib(Math.min(idx, N() - 1)), autoSize: false, showPageCorners: true });
    window.__pfRTL = true; // الكتاب عربي: نعكس الكتاب كامل والصور معكوسة من الأساس، فيرجع الكلام صحيح والتقليب من اليسار لليمين
    // في الجوال (صفحة وحدة) ظهر الورقة وهي تنقلب يكون ورق سادة مثل الحقيقي، مو نفس الصفحة مقلوبة
    window.__pfBack = !wide;
    pf.loadFromImages([...pages.map(u => u.replace('/dostour/p/', '/dostour/p/m/')), ...(wide ? [] : ['/dostour/p/m/back-paper.jpg'])]);
    pf.on('flip', e => { if (e.data >= N()) { pf.turnToPage(N() - 1); idx = N() - 1; } else idx = lib(e.data); bar(); edges(); });
    pf.on('changeState', e => { if (e.data === 'user_fold' || e.data === 'flipping') rustle(false); });
    edges();
    chapPage = MF.chap;
    $('bkTocBox').innerHTML = `<div class="bk-tocp"><h3>الفهرس</h3>${D.chapters.map(c => `<button data-bkgo="${chapPage[c.n]}"><span>${esc(c.name)}</span>${esc(c.title)}<i>ص ${chapPage[c.n]}</i></button>`).join('')}<button class="x" data-bkx>إغلاق</button></div>`;
    bar();
  }
  function bar() {
    $('bkNo').textContent = `${idx + 1} / ${N()}`;
    $('bkPrev').disabled = idx <= 1; $('bkNext').disabled = idx >= N() - 1;
    history.replaceState(null, '', idx ? '/dostour#p' + (idx + 1) : '/dostour');
  }
  const rustle = () => {}, unlock = () => {}; // الصوت انشال بطلب صاحب الموقع
  // سماكة الكتاب: حواف الورق على الجنبين تكبر وتصغر حسب وين وصلت
  function edges() {
    const f = N() > 1 ? idx / (N() - 1) : 0, max = Math.max(6, Math.min(16, W * .035));
    $('bkEdgeR').style.width = (2 + f * max) + 'px'; $('bkEdgeL').style.width = (2 + (1 - f) * max) + 'px';
  }
  const next = () => { if (pf && idx < N() - 1) { rustle(false); pf.flipNext(); } }, prev = () => { if (pf && idx > 1) { rustle(false); pf.flipPrev(); } };
  const jump = to => { if (!pf) return; to = Math.max(0, Math.min(N() - 1, to)); if (to === idx) return; rustle(false); if (Math.abs(to - idx) === 1) return to > idx ? pf.flipNext() : pf.flipPrev(); idx = to; build(); };  // نعيد فتح الكتاب على الصفحة المطلوبة (أثبت من القفز داخل المكتبة)
  $('bkNext').onclick = next; $('bkPrev').onclick = prev;
  $('bkToc').onclick = () => { $('bkTocBox').hidden = false; };
  stage.addEventListener('click', e => {
    const g = e.target.closest('[data-bkgo]'); if (g) { $('bkTocBox').hidden = true; return jump(+g.dataset.bkgo - 1); }
    if (e.target.closest('[data-bkx]') || e.target === $('bkTocBox')) return void ($('bkTocBox').hidden = true);
    if (e.target.closest('[data-bkshare]')) return share('دستور العدل — لوس سانتوس', '/dostour');
    // الضغط على باب في صفحة الفهرس يوديك له
    const fl = e.target.closest('#bkFlip'); if (!fl || !MF.toc) return;
    const r = bk.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    for (const t of MF.toc) {
      const ti = t.p - 1, onIt = wide ? (Math.abs(idx - ti) <= 1 && (ti % 2 ? fx > .5 : fx < .5)) : idx === ti;
      if (!onIt) continue;
      const row = t.rows.find(x => fy >= x.y0 && fy <= x.y1); if (row) return jump(row.go - 1);
    }
  });
  // ضغطة على باب في الفهرس (بالجوال) توديك له. التقليب نفسه بإصبعك: الصفحة تمشي مع إصبعك
  let ts = null;
  bk.addEventListener('touchstart', e => { const t = e.touches[0]; ts = { x: t.clientX, y: t.clientY }; }, { passive: true });
  bk.addEventListener('touchend', e => {
    if (!ts) return; const t = e.changedTouches[0], dx = t.clientX - ts.x, dy = t.clientY - ts.y; ts = null;
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) return;
    const r = bk.getBoundingClientRect(), fx = (t.clientX - r.left) / r.width, fy = (t.clientY - r.top) / r.height;
    for (const tc of MF.toc || []) { const ti = tc.p - 1; if (Math.abs(idx - ti) <= 1 && (ti % 2 ? fx > .5 : fx < .5)) { const row = tc.rows.find(x => fy >= x.y0 && fy <= x.y1); if (row) return jump(row.go - 1); } }
  }, { passive: true });
  const key = e => { if (e.key === 'ArrowLeft') next(); if (e.key === 'ArrowRight') prev(); };
  let rt, lastW = innerWidth; const rs = () => { if (Math.abs(innerWidth - lastW) < 40) return; lastW = innerWidth; clearTimeout(rt); rt = setTimeout(build, 250); };
  document.addEventListener('keydown', key); window.addEventListener('resize', rs);
  window.bookOff = () => { window.__pfRTL = false; window.__pfBack = false; document.removeEventListener('keydown', key); window.removeEventListener('resize', rs); if (pf) { try { pf.destroy(); } catch {} pf = null; } window.bookOff = null; };
  const want = +(location.hash.match(/^#p(\d+)$/) || [])[1];
  idx = want > 1 ? want - 1 : 1;
  if (want > 1) { window.scrollTo(0, 0); return build(); }
  // أول ما يدخل: كتاب حقيقي بسماكته على الطاولة، يلف قدامك وينفتح غلافه
  idx = 1; build();
  $('bkWrap').classList.add('hide'); document.querySelector('.bk-bar').classList.add('hide');
  const sc = $('bk3d'); sc.hidden = false;
  $('b3Front').innerHTML = `<img src="${IMG[0]}" alt="دستور العدل">`; $('b3First').innerHTML = `<img src="${IMG[1]}" alt="">`;
  const book = $('bk3dBook'), bw = W, bh = H; sc.classList.add('spread');
  book.style.setProperty('--w', bw + 'px'); book.style.setProperty('--h', bh + 'px');
  book.style.setProperty('--zoom', Math.max(1, Math.min(1.6, stage.clientHeight * .62 / bh, stage.clientWidth * .7 / bw)).toFixed(2));
  requestAnimationFrame(() => sc.classList.add('in'));
  let opened = false;
  const open = () => {
    if (opened) return; opened = true; unlock(); rustle(true);
    sc.classList.add('open');
    setTimeout(() => { sc.classList.add('done'); $('bkWrap').classList.remove('hide'); document.querySelector('.bk-bar').classList.remove('hide'); }, 1250);
    setTimeout(() => { sc.hidden = true; }, 1700);
  };
  $('b3Open').onclick = open; book.onclick = open;
}

// دستور العدل: صفحات مرتبة تقلبها بإصبعك يمين ويسار (بدون مكتبات)
async function pageDostour() {
  if (/[?&]render=1/.test(location.search)) return dostourRender();
  document.body.classList.add('book-on');
  const [D, MF] = await Promise.all([fetch('/dostour/data.json').then(r => r.json()), fetch('/dostour/p/manifest.json?v=3').then(r => r.json())]);
  const N = MF.n, src = i => `/dostour/p/${String(i + 1).padStart(3, '0')}.jpg?v=${MF.v}`;
  view.innerHTML = `<div class="dv">
    <header class="dv-h"><img src="/dostour/emblem.jpg" alt=""><div><b>دستور العدل</b><span>وزارة العدل · لوس سانتوس · ${D.chapters.length} باباً · 85 مادة</span></div><button class="dv-toc" id="dvToc">☰ الفهرس</button></header>
    <div class="dv-track" id="dvTrack" dir="rtl">${Array.from({ length: N }, (_, i) => `<figure class="dv-pg" data-i="${i}"><img ${i < 4 ? `src="${src(i)}"` : `data-src="${src(i)}"`} alt="صفحة ${i + 1} من دستور العدل" draggable="false"></figure>`).join('')}</div>
    <div class="dv-bar">
      <button class="dv-btn" id="dvPrev" aria-label="الصفحة السابقة">›</button>
      <input type="range" id="dvRange" min="1" max="${N}" value="1" dir="rtl" aria-label="رقم الصفحة">
      <span class="dv-no" id="dvNo">1 / ${N}</span>
      <button class="dv-btn" id="dvNext" aria-label="الصفحة التالية">‹</button>
    </div>
    <div class="dv-sheet" id="dvTocBox" hidden><div class="dv-sheet-in" role="dialog" aria-label="الفهرس"><div class="dv-sheet-h"><b>الفهرس</b><button data-dvx aria-label="إغلاق">✕</button></div><div class="dv-sheet-l">${D.chapters.map(c => `<button data-dvgo="${MF.chap[c.n]}"><span>${esc(c.name)}</span><b>${esc(c.title)}</b><i>ص ${MF.chap[c.n]}</i></button>`).join('')}</div></div></div>
  </div>`;
  const tr = $('dvTrack'), pgs = [...tr.children];
  let idx = 0;
  const go = (i, smooth = true) => { i = Math.max(0, Math.min(N - 1, i)); near(i); pgs[i].scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', inline: 'start', block: 'nearest' }); };
  // نحمّل الصفحات القريبة من اللي قدامك أول، وبعدين الباقي بالهداوة، عشان ما تطلع صفحة فاضية وأنت تقلب
  const load = i => { const im = pgs[i] && pgs[i].firstElementChild; if (im && im.dataset.src) { im.src = im.dataset.src; delete im.dataset.src; } };
  const near = i => { for (let k = i - 3; k <= i + 4; k++) load(k); };
  let bg = 4; const more = () => { while (bg < N && !pgs[bg].firstElementChild.dataset.src) bg++; if (bg >= N) return; load(bg); pgs[bg].firstElementChild.addEventListener('load', more, { once: true }); pgs[bg].firstElementChild.addEventListener('error', more, { once: true }); };
  setTimeout(more, 600);
  const show = i => { near(i); idx = i; $('dvNo').textContent = `${i + 1} / ${N}`; $('dvRange').value = i + 1; $('dvPrev').disabled = i === 0; $('dvNext').disabled = i >= N - 1; history.replaceState(null, '', i ? '/dostour#p' + (i + 1) : '/dostour'); };
  // نعرف أي صفحة قدامك من اللي يبان أكثر
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting && e.intersectionRatio > .6) show(+e.target.dataset.i); }, { root: tr, threshold: [.6] });
  pgs.forEach(p => io.observe(p));
  const io2 = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && near(+e.target.dataset.i)), { root: tr, rootMargin: '0px 200% 0px 200%' });
  pgs.forEach(p => io2.observe(p));
  $('dvNext').onclick = () => go(idx + 1); $('dvPrev').onclick = () => go(idx - 1);
  $('dvRange').oninput = e => go(+e.target.value - 1, false);
  const tocOpen = v => { $('dvTocBox').hidden = !v; document.documentElement.style.overflow = v ? 'hidden' : ''; };
  $('dvToc').onclick = () => tocOpen(true);
  view.querySelector('.dv').addEventListener('click', e => {
    const g = e.target.closest('[data-dvgo]'); if (g) { tocOpen(false); return go(+g.dataset.dvgo - 1, false); }
    if (e.target.closest('[data-dvx]') || e.target.id === 'dvTocBox') return tocOpen(false);
    // الضغط على باب في صفحة الفهرس يوديك له
    const fig = e.target.closest('.dv-pg'); if (!fig) return;
    const t = (MF.toc || []).find(x => x.p - 1 === +fig.dataset.i); if (!t) return;
    const r = fig.getBoundingClientRect(), fy = (e.clientY - r.top) / r.height, row = t.rows.find(x => fy >= x.y0 && fy <= x.y1);
    if (row) go(row.go - 1, false);
  });
  const key = e => { if (e.key === 'Escape') tocOpen(false); if (e.key === 'ArrowLeft') go(idx + 1); if (e.key === 'ArrowRight') go(idx - 1); };
  document.addEventListener('keydown', key);
  window.bookOff = () => { document.documentElement.style.overflow = ''; document.removeEventListener('keydown', key); io.disconnect(); io2.disconnect(); window.bookOff = null; };
  const want = +(location.hash.match(/^#p(\d+)$/) || [])[1];
  requestAnimationFrame(() => go(want > 1 ? want - 1 : 0, false));
}

// ---------- مباشر القطاعات ----------
async function pageSectors() {
  const d = await get('sectors');
  // كرت لكل عضو: صورة واسم، واللي يبث عليه إطار أحمر
  const tile = m => `<a class="st ${m.live ? 'on' : ''}" href="/p/${esc(m.slug)}" data-go>
      <span class="st-av">${avMk(m)}${m.live ? '<i class="st-lv">مباشر</i>' : ''}</span><b>${esc(m.name)}</b>
      ${m.live ? `<small class="lv"><i class="ldot"></i>${nf.format(m.viewers)}</small>` : ''}</a>`;
  // نجمع الأعضاء حسب الرتبة، بنفس الترتيب المكتوب (من الأعلى للأقل)
  const groups = ms => { const g = []; for (const m of [...ms].sort((x, y) => x.i - y.i)) { const k = m.rank || 'الأعضاء'; let e = g.find(x => x.k === k); if (!e) g.push(e = { k, ms: [] }); e.ms.push(m); } return g; };
  view.innerHTML = `<div class="wrap"><section class="sec">
    <span class="kicker">🛡️ مباشر القطاعات</span>
    ${head('رجال البلدة', 'تتحدث كل ٣ دقايق · اضغط على أي اسم وتشوف صفحته وبثه')}
    ${d.sectors.length ? `<div class="sc-sum"><div><b data-count="${d.live}">0</b><span>يبثون الحين</span></div><div><b data-count="${d.total}">0</b><span>ستريمر</span></div><div><b data-count="${d.sectors.length}">0</b><span>قطاع</span></div></div>
    ${d.sectors.map(s => {
      const lv = s.members.filter(m => m.live);
      return `<article class="scx">
        <header class="scx-h"><div><h2>${esc(s.name)}</h2>${s.desc ? `<p>${esc(s.desc)}</p>` : ''}</div><span class="sc-n">${s.live ? `<i class="ldot"></i>${nf.format(s.live)} يبث` : 'ما أحد يبث'}</span></header>
        ${lv.length ? `<div class="xon">${lv.map(m => `<a class="xon-c" href="/p/${esc(m.slug)}" data-go><span class="xon-r">${avMk(m)}</span><b>${esc(m.name)}</b>${m.rank ? `<em>${esc(m.rank)}</em>` : ''}<small><i class="ldot"></i>${nf.format(m.viewers)}</small></a>`).join('')}</div>` : ''}
        ${groups(s.members).map(g => `<div class="rk"><h3><span>${esc(g.k)}</span><i>${nf.format(g.ms.length)}</i></h3><div class="st-g">${g.ms.map(tile).join('')}</div></div>`).join('')}
      </article>`; }).join('')}`
    : '<div class="empty">القطاعات بتنضاف قريب</div>'}
  </section></div>`;
  countUp();
}

// ---------- صفحة الشخصية (من أعضاء القطاعات) ----------
// توحيد الحروف بدون ما يتغير طول النص: أ/إ/آ←ا ، ة←ه ، ى←ي
const normAr = t => String(t || '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();
const isLetter = c => !!c && /[\u0621-\u064Aa-z0-9]/i.test(c);
let PEOPLE = null;
// أسماء ثانية مؤكدة: من عناوين بثوثهم في كيك (majah92 يكتب «IAA | ابو عكفة»)
const ALIAS = { majah92: ['أبو عكفة'] };
async function people() {
  if (PEOPLE) return PEOPLE;
  const d = await get('sectors'); const out = [];
  for (const s of d.sectors) for (const m of s.members) {
    const main = m.name.replace(/\(.*?\)/g, '').trim(), alias = (m.name.match(/\((.*?)\)/) || [])[1] || '';
    // بس الأسماء اللي فيها كلمتين أو أكثر، عشان ما نربط كلمة عادية بالغلط
    const base = [main, alias, ...(ALIAS[m.slug] || [])].map(k => k.trim()).filter(k => k.split(/\s+/).length >= 2);
    const keys = [...new Set(base.flatMap(k => [k, k.replace(/^عبد\s+/, 'عبد')]))]; // «عبد الصمد» و«عبدالصمد»
    out.push({ ...m, sector: s.name, keys });
  }
  return (PEOPLE = out);
}
// يدوّر على أسماء الأعضاء داخل نص ويرجع مواقعها
function findPeople(text, ppl) {
  const n = normAr(text), hits = [];
  const all = ppl.flatMap(p => p.keys.map(k => ({ p, k: normAr(k) }))).sort((a, b) => b.k.length - a.k.length);
  for (const { p, k } of all) {
    let i = 0;
    while ((i = n.indexOf(k, i)) >= 0) {
      const e = i + k.length;
      if (!isLetter(n[i - 1]) && !isLetter(n[e]) && !hits.some(h => i < h.e && e > h.i)) hits.push({ i, e, p });
      i = e;
    }
  }
  return hits.sort((a, b) => a.i - b.i);
}
// يحوّل النص لـ HTML والأسماء تصير روابط لصفحاتهم
function linkPeople(text, ppl) {
  const hits = findPeople(text, ppl); let out = '', at = 0;
  for (const h of hits) { out += esc(text.slice(at, h.i)) + `<a class="plink" href="/p/${esc(h.p.slug)}" data-go>${esc(text.slice(h.i, h.e))}</a>`; at = h.e; }
  return out + esc(text.slice(at));
}
async function pagePerson(slug) {
  const [ppl, sec, news, vods] = await Promise.all([people(), get('sectors'), get('news'), get('kickvods').catch(() => [])]);
  const p = ppl.find(m => m.slug === slug);
  if (!p) { view.innerHTML = `<div class="wrap sec"><div class="empty">ما لقينا هالشخصية</div></div>`; return; }
  const live = sec.sectors.flatMap(s => s.members).find(m => m.slug === slug) || {};
  document.title = p.name + ' — البلدة الغامضة';
  const myNews = p.keys.length ? news.filter(n => findPeople(n.title + ' ' + (n.body || ''), [p]).length) : [];
  const myVods = vods.filter(v => v.slug === slug).slice(0, 12);
  view.innerHTML = `<div class="wrap"><section class="sec pp fade">
    <a class="back" href="/sectors" data-go>${I.back} مباشر القطاعات</a>
    <div class="pp-cover" aria-hidden="true"></div>
    <header class="pp-h">
      <div class="pp-av ${live.live ? 'on' : ''}">${live.pic ? `<img src="${esc(live.pic)}" alt="" referrerpolicy="no-referrer">` : esc(p.name.trim().charAt(0))}</div>
      <div class="pp-id"><h1>${esc(p.name)}</h1>
        <div class="pp-tags">${p.rank ? `<span class="sm-rk">${esc(p.rank)}</span>` : ''}<span class="pp-sec">${esc(p.sector)}</span></div></div>
    </header>
    <div class="pp-st"><div><b>${nf.format(myNews.length)}</b><span>خبر</span></div><div><b>${nf.format(myVods.length)}</b><span>بث محفوظ</span></div><div><b>${live.live ? nf.format(live.viewers) : '—'}</b><span>${live.live ? 'مشاهد الحين' : 'غير متصل'}</span></div></div>
    <div class="pp-live ${live.live ? 'on' : ''}">
      ${live.live ? `<div><b><i class="ldot"></i> يبث الحين</b><small>${nf.format(live.viewers)} مشاهد · ${esc(live.title)}</small></div>
        <button class="btn" data-kick="${esc(slug)}" data-kname="${esc(p.name)}">▶ شاهد البث</button>`
      : `<div><b><i class="odot"></i> غير متصل الحين</b><small>إذا بدأ يبث يطلع هنا</small></div>`}
    </div>
    ${liveBtn(slug, p.name)}
    <div class="pp-links">
      <a href="https://kick.com/${esc(slug)}" target="_blank" rel="noopener">قناته في كيك</a>
      ${p.x ? `<a href="https://x.com/${esc(p.x)}" target="_blank" rel="noopener">حسابه في إكس 𝕏</a>` : ''}
    </div>
    ${head('أخبار ذكرته', myNews.length ? nf.format(myNews.length) + ' خبر' : '')}
    ${myNews.length ? `<div class="news">${myNews.map(newsCard).join('')}</div>` : '<div class="empty">ما في أخبار ذكرته للحين</div>'}
    ${head('بثوثه المحفوظة في الموقع')}
    ${myVods.length ? `<div class="grid">${myVods.map(vodCard).join('')}</div>` : '<div class="empty">ما في بثوث محفوظة له للحين</div>'}
  </section><div id="dosBox"></div></div>`;
  dossierInto($('dosBox'), 'p:' + slug);
}

// ---------- الموسوعة ----------
async function pageWiki() {
  const d = await get('wiki');
  view.innerHTML = `
  <section class="ehead"><div class="bgimg" style="background-image:url(/bg.jpg)"></div><div class="wrap">
    <span class="kicker">الموسوعة</span><h1>موسوعة ميستري تاون</h1>
    <div class="kv"><div><small>مقطع مؤكد</small><b>${nf.format(d.stats.clips)}</b></div><div><small>قناة</small><b>${nf.format(d.stats.channels)}</b></div><div><small>مشاهدة</small><b>${nc.format(d.stats.views)}</b></div></div>
  </div></section>
  <div class="wrap">
    <section class="sec" style="padding-top:8px">${head('عن السيرفر')}<div class="facts">${d.facts.map(f => `<div class="fact"><small>${esc(f.k)}</small><b>${esc(f.v)}</b>${f.note ? `<p>${esc(f.note)}</p>` : ''}</div>`).join('')}</div></section>
    <section class="sec">${head('تاريخ المدينة سنة بسنة', 'اختار سنة وشوف المقاطع الأكثر مشاهدة')}<div class="years">${d.timeline.map(y => `<a class="yr" href="/wiki/year/${y.year}" data-go>${y.top ? `<img src="${esc(thumbOk(y.top.thumb))}" alt="" loading="lazy">` : ''}<b>${y.year}</b><span>${nf.format(y.count)} مقطع</span></a>`).join('')}</div></section>
    <section class="sec">${head('الشخصيات', 'مرتبة حسب عدد المقاطع اللي عنوانها يذكر الاسم')}<div class="ents">${d.characters.filter(c => c.count).map(ent).join('')}</div></section>
    <section class="sec">${head('العصابات والجهات')}<div class="ents">${d.factions.filter(f => f.count).map(ent).join('') || '<div class="empty">ما في للحين</div>'}</div></section>
  </div>`;
}
async function pageEntity(id) {
  const e = await get('wiki/' + id);
  document.title = e.name + ' — موسوعة ميستري تاون';
  view.innerHTML = `
  <section class="ehead"><div class="bgimg" style="background-image:url('${esc(thumbOk(e.thumb))}')"></div><div class="wrap">
    <a class="back" href="/wiki" data-go>${I.back} الموسوعة</a><br>
    <span class="kicker">${e.kind === 'fac' ? 'عصابة / جهة' : 'شخصية'}</span>
    <h1>${esc(e.name)}</h1>
    <div class="kv">
      <div><small>مقاطع</small><b>${nf.format(e.count)}</b></div>
      <div><small>مشاهدات</small><b>${nc.format(e.views)}</b></div>
      ${e.firstSeen ? `<div><small>أول مقطع في الأرشيف</small><b>${date(e.firstSeen)}</b></div>` : ''}
      ${e.topYear ? `<div><small>أنشط سنة</small><b>${e.topYear}</b></div>` : ''}
    </div>
    ${e.bio ? `<p class="bio">${esc(e.bio)}</p>` : ''}
    <button class="btn followbtn ${isFollow(e.id) ? 'on' : ''}" data-follow="${esc(e.id)}" data-fname="${esc(e.name)}">${isFollow(e.id) ? '⭐ تتابعه' : '☆ تابع'}</button>
  </div></section>
  <div class="wrap">
    ${e.stats ? `<section class="sec">${head('📊 ملف الإحصائيات', 'من مقاطع الأرشيف والأخبار المحفوظة في الموقع')}
      <div class="tl-num"><div><b>${nf.format(e.count)}</b><span>مقطع</span></div><div><b>${nc.format(e.stats.avg)}</b><span>معدل المشاهدات للمقطع</span></div><div><b>${nf.format(e.stats.channelsN)}</b><span>قناة نزّلت عنه</span></div>${e.stats.news ? `<div><b>${nf.format(e.stats.news)}</b><span>خبر انذكر فيه</span></div>` : ''}${e.stats.last ? `<div><b>${esc(date(e.stats.last))}</b><span>آخر ظهور</span></div>` : ''}</div>
      ${e.stats.years.length > 1 ? `<div class="yb">${(() => { const mx = Math.max(...e.stats.years.map(y => y.n)); return e.stats.years.map(y => `<a class="yb-i" href="/wiki/year/${esc(y.y)}" data-go><i style="height:${Math.max(6, Math.round(y.n / mx * 100))}%"></i><b>${nf.format(y.n)}</b><span>${esc(y.y)}</span></a>`).join(''); })()}</div>` : ''}
      ${e.channels?.length ? `<h4 class="tl-h4">أكثر القنوات اللي تنزّل عنه</h4><div class="tl-tags">${e.channels.map(c => `<span class="chip">${esc(c.name)} · ${nf.format(c.n)}</span>`).join('')}</div>` : ''}
    </section>` : ''}
    <div id="dosBox"></div>
    ${e.related.length ? `<section class="sec" style="padding-top:4px">${head('أسماء تنكتب معه في نفس العنوان', 'هذا ذكر في العناوين بس، مو دليل إنه شارك معهم في نفس الحدث')}<div class="chips">${e.related.map(r => `<a class="chip" href="/wiki/${esc(r.id)}" data-go>${esc(r.name)} · ${nf.format(r.n)}</a>`).join('')}</div></section>` : ''}
    <section class="sec">${head('الأكثر مشاهدة')}<div class="grid">${e.top.map(v => card(v)).join('') || '<div class="empty">ما في مقاطع للحين</div>'}</div></section>
    ${e.latest.length > 3 ? `<section class="sec">${head('آخر المقاطع')}<div class="row">${e.latest.map(v => card(v)).join('')}</div></section>` : ''}
  </div>`;
  dossierInto($('dosBox'), id);
}
async function pageYear(y) {
  const d = await get('wiki/year/' + y);
  document.title = y + ' — البلدة الغامضة';
  view.innerHTML = `
  <section class="ehead"><div class="bgimg" style="background-image:url('${esc(thumbOk(d.top[0]?.thumb))}')"></div><div class="wrap">
    <a class="back" href="/wiki" data-go>${I.back} الموسوعة</a><br>
    <span class="kicker">تاريخ المدينة</span><h1>ميستري تاون في ${y}</h1>
    <div class="kv"><div><small>مقاطع هالسنة</small><b>${nf.format(d.count)}</b></div></div>
  </div></section>
  <div class="wrap"><section class="sec">${head('الأكثر مشاهدة في السنة')}<div class="grid">${d.top.map(v => card(v)).join('')}</div></section></div>`;
}

// ---------- التحدّي ----------
function boardHtml(b) {
  const li = (arr, key) => arr.length ? `<ol>${arr.slice(0, 10).map((e, i) => `<li><i>${i + 1}</i>${esc(e.name)}<b>${nf.format(e[key])}</b></li>`).join('')}</ol>` : '<p class="sub" style="color:var(--mute);margin:0;font-size:13.5px">ما أحد لعب للحين — كن الأول!</p>';
  return `<div class="board"><div class="bcol"><h3>ترتيب اليوم</h3>${li(b.today, 'score')}</div><div class="bcol"><h3>الترتيب العام (مجموع النقاط)</h3>${li(b.all, 'pts')}</div></div>`;
}
async function pageQuiz() {
  const b = await get('board');
  view.innerHTML = `<div class="wrap"><div class="quiz">
    <div class="qstart fade">
      <span class="kicker">التحدّي</span>
      <h1>كم تعرف عن ميستري تاون؟</h1>
      <p>١٥ سؤال عن ميستري تاون: الشخصيات، السنين، القنوات، المشاهدات، وأي مقطع انرفع أول. تحدّي اليوم مرة وحدة باليوم ويدخلك الترتيب.</p>
      <div class="qbtns"><button class="btn" data-mode="daily">ابدأ تحدّي اليوم</button><button class="btn ghost" data-mode="free">تحدّي حر</button></div>
      <p id="qErr" style="color:var(--or2);margin-top:14px"></p>
    </div>
    ${boardHtml(b)}
  </div></div>`;
  view.querySelectorAll('[data-mode]').forEach(x => x.onclick = () => runQuiz(x.dataset.mode));
}
async function runQuiz(mode) {
  let s;
  try { s = await post('quiz/start', { mode }); }
  catch (e) { $('qErr').textContent = e.message; return; }
  let n = 0, score = 0;
  const box = view.querySelector('.quiz');
  const L = ['أ', 'ب', 'ج', 'د'];
  function show() {
    const q = s.questions[n];
    box.innerHTML = `<div class="fade">
      <div class="qtop"><span>سؤال ${nf.format(n + 1)} من ${nf.format(s.total)}</span><span class="chip">${esc(q.kind)}</span><span>النقاط: <b class="num">${nf.format(score)}</b></span></div>
      <div class="qbar"><i style="width:${n / s.total * 100}%"></i></div>
      <div class="qcard">
        <h2>${esc(q.q)}</h2>
        ${q.img && thumbOk(q.img) ? `<div class="qimg"><img src="${esc(q.img)}" alt=""></div>` : ''}
        ${q.sub ? `<div class="qsub">${esc(q.sub)}</div>` : ''}
        <div class="opts">${q.opts.map((o, i) => `<button class="opt" data-i="${i}"><i>${L[i]}</i><span>${esc(o)}</span></button>`).join('')}</div>
      </div></div>`;
    box.querySelectorAll('.opt').forEach(b => b.onclick = () => pick(+b.dataset.i));
    window.scrollTo({ top: 0 });
  }
  async function pick(i) {
    const btns = [...box.querySelectorAll('.opt')]; btns.forEach(b => b.disabled = true);
    let r; try { r = await post('quiz/answer', { id: s.id, n, i }); } catch (e) { btns.forEach(b => b.disabled = false); return alert(e.message); }
    score = r.score;
    btns[r.a].classList.add('ok'); if (!r.correct) btns[i].classList.add('bad');
    // ينتقل للسؤال الجاي بروحه بعد ما يشوف الجواب الصح
    const last = n + 1 >= s.total;
    const bar = document.createElement('div'); bar.className = 'qauto';
    bar.innerHTML = `<span>${r.correct ? '✓ صح!' : '✗ غلط'} — ${last ? 'النتيجة' : 'السؤال الجاي'} بعد لحظة</span><i></i>`;
    box.querySelector('.qcard').append(bar);
    setTimeout(() => { n++; n < s.total ? show() : end(); }, r.correct ? 1200 : 2000);
  }
  async function end() {
    const p = Math.round(score / s.total * 100);
    const word = p >= 90 ? 'أسطورة ميستري 🔥' : p >= 70 ? 'تعرف المدينة زين' : p >= 40 ? 'مو بطال' : 'تحتاج تتابع أكثر 😅';
    box.innerHTML = `<div class="result fade">
      <div class="ring" style="--p:${p}"><div><b>${nf.format(score)}/${nf.format(s.total)}</b></div></div>
      <h2>${word}</h2>
      ${s.daily ? `<p style="color:var(--mute);margin:0">اكتب اسمك عشان تدخل ترتيب اليوم</p>
        <form class="namef" id="nameF"><input id="nm" maxlength="20" placeholder="اسمك" required autocomplete="nickname"><button class="btn">حفظ</button></form>` : ''}
      <div class="qbtns"><button class="btn ghost" id="again">العب تحدّي حر</button></div>
      <div id="bd" style="width:100%"></div>
    </div>`;
    $('again').onclick = () => runQuiz('free');
    const fin = async name => {
      try { const r = await post('quiz/finish', { id: s.id, name }); if (r.rank) $('bd').insertAdjacentHTML('afterbegin', `<p class="chip" style="margin:6px auto">ترتيبك اليوم: ${nf.format(r.rank)}</p>`); }
      catch (e) { $('bd').innerHTML = `<p style="color:var(--or2)">${esc(e.message)}</p>`; }
      $('bd').insertAdjacentHTML('beforeend', boardHtml(await get('board')));
    };
    if (s.daily) {
      try { const saved = localStorage.getItem('mt_name'); if (saved) $('nm').value = saved; } catch {}
      $('nameF').onsubmit = e => { e.preventDefault(); const v = $('nm').value.trim(); try { localStorage.setItem('mt_name', v); } catch {} $('nameF').remove(); fin(v); };
    } else fin('');
  }
  show();
}

// ---------- مباشر ----------
async function pageLive() {
  const [d, kick, sec] = await Promise.all([get('live'), get('kick').catch(() => []), get('sectors').catch(() => ({ sectors: [] }))]);
  if ($('liveDot')) $('liveDot').hidden = !d.now.length;
  // كل اللي يبثون الحين على كيك: أعضاء القطاعات (مع الرتبة) + ستريمرز الأرشيف، بدون تكرار
  const sm = Object.fromEntries(sec.sectors.flatMap(s => s.members.map(m => [m.slug, { ...m, sector: s.name }])));
  const all = new Map();
  for (const m of Object.values(sm)) if (m.live) all.set(m.slug, m);
  for (const k of kick) if (k.live && !all.has(k.slug)) all.set(k.slug, k);
  const live = [...all.values()].sort((a, b) => b.viewers - a.viewers);
  const viewers = live.reduce((n, m) => n + m.viewers, 0);
  const off = kick.filter(k => !k.live);
  const lcard = m => `<button class="lc" data-kick="${esc(m.slug)}" data-kname="${esc(m.name)}">
      <span class="lc-t">${m.thumb ? `<img src="${esc(m.thumb)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="lc-ph">${avMk(m)}</span>`}
        <span class="lc-b"><i class="ldot"></i>مباشر</span><span class="lc-v">👁 ${nf.format(m.viewers)}</span>${m.thumb ? '<span class="lc-p">▶</span>' : ''}</span>
      <span class="lc-i"><span class="lc-av">${avMk(m)}</span><span><b>${esc(m.name)}</b>${m.rank ? `<em>${esc(m.rank)}</em>` : ''}<small>${esc(m.title)}</small></span></span></button>`;
  view.innerHTML = `<div class="wrap">
    <section class="sec">
      <span class="kicker"><i class="ldot"></i> مباشر</span>
      ${head('يبثون الحين في ميستري تاون', 'يتحدث كل ٣ دقايق · اضغط على أي بث وتشوفه هنا')}
      <div class="sc-sum"><div><b data-count="${live.length + d.now.length}">0</b><span>يبثون الحين</span></div><div><b data-count="${viewers}">0</b><span>مشاهد</span></div><div><b data-count="${kick.length + Object.keys(sm).length}">0</b><span>ستريمر نتابعهم</span></div></div>
      ${live.length || d.now.length ? `<div class="lgrid">${live.map(lcard).join('')}${d.now.map(v => card(v, { live: true })).join('')}</div>`
        : `<div class="nolive">${I.live}<div><b style="color:var(--ink)">ما في أحد يبث في ميستري الحين</b><br>ارجع بعد شوي، أو فعّل التنبيه ونخبرك.</div></div>`}
      <div class="bellrow">${bellHtml()}</div>
    </section>
    ${off.length ? `<section class="sec">${head('ستريمرز ميستري', 'غير متصلين الحين · اضغط وشوف قناته')}<div class="st-g">${off.map(k => `<button class="st" data-kick="${esc(k.slug)}" data-kname="${esc(k.name)}"><span class="st-av">${avMk(k)}</span><b>${esc(k.name)}</b></button>`).join('')}</div></section>` : ''}
    <section class="sec">${head('آخر البثوث اللي خلصت', 'بثوث ستريمرز ميستري على كيك، محفوظة كاملة في الموقع', ['/kick', 'كل البثوث المحفوظة'])}<div class="grid">${d.streams.map(vodCard).join('') || '<div class="empty">ما في بثوث محفوظة للحين</div>'}</div></section>
  </div>`;
  countUp();
  const qk = new URLSearchParams(location.search).get('kick'); if (qk) playKick(qk, qk);
}

// ---------- الأخبار ----------
async function pageNews() {
  const list = await get('news');
  const [f, ...rest] = list;
  const pic = n => n.file ? `/nvid/${esc(n.file.id)}.webp` : n.video ? esc(thumbOk(n.video.thumb)) : '/bg.jpg';
  view.innerHTML = `<div class="wrap"><section class="sec">
    <span class="kicker">الأخبار</span>
    ${head('أخبار ميستري تاون', 'أخبار البلدة بالفيديو، أول بأول')}
    ${f ? `<a class="nfe" href="/news/${esc(f.id)}" data-go>
      <img src="${pic(f)}" alt="">
      <div class="nfe-in"><span class="nfe-tag"><i class="ldot"></i>آخر خبر · ${date(f.date)}</span><h2>${esc(f.title)}</h2>${f.file ? `<span class="nfe-go">▶ شاهد <small>${dur(f.file.duration)}</small></span>` : ''}</div></a>` : '<div class="empty">ما في أخبار للحين</div>'}
    <div class="bellrow">${bellHtml()}</div>
    <div class="ngr">${rest.map(n => `<a class="ngc xrv" href="/news/${esc(n.id)}" data-go><span class="ngc-i"><img src="${n.file ? `/nvid/${esc(n.file.id)}-s.webp` : pic(n)}" alt="" loading="lazy">${n.file ? `<i>▶</i><small>${dur(n.file.duration)}</small>` : ''}</span><b>${esc(n.title)}</b><time>${date(n.date)}</time></a>`).join('')}</div>
  </section></div>`;
  const v = view.querySelector('.nfe video');
  if (v) { if (matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData) v.remove(); else { v.addEventListener('playing', () => v.classList.add('on'), { once: true }); v.addEventListener('timeupdate', () => { if (v.currentTime > 10) v.currentTime = 0; }); v.play().catch(() => {}); } }
  reveal();
}
async function pageArticle(id) {
  const [n, ppl] = await Promise.all([get('news/' + id), people().catch(() => [])]);
  document.title = n.title + ' — البلدة الغامضة';
  view.innerHTML = `<div class="wrap"><article class="article fade">
    <a class="back" href="/news" data-go>${I.back} الأخبار</a>
    <h1>${linkPeople(n.title, ppl)}</h1><time>${date(n.date)}</time>
    ${n.ing ? `<div class="nw-m art-m">${n.ing.sector ? `<span class="nw-sec">${esc(n.ing.sector)}</span>` : ''}${n.ing.streamer ? `<span>من بث ${esc(n.ing.streamer)}</span>` : ''}${(n.ing.chars || []).map(c => `<span class="chip">${esc(c)}</span>`).join('')}</div>` : ''}
    ${n.auto ? `<p class="body" style="margin-top:10px">${n.body ? esc(n.body) + '\n\nالأكثر مشاهدة:' : 'مقاطع ميستري تاون الأكثر مشاهدة في هذا اليوم:'}</p>
      <div class="dlist">${n.items.map((v, i) => `<div class="ditem"><b>${nf.format(i + 1)}</b>${card(v)}</div>`).join('')}</div>`
      : `${n.file ? `<div class="nvid"><video src="/nvid/${esc(n.file.id)}.mp4" poster="/nvid/${esc(n.file.id)}.jpg" controls playsinline preload="metadata"></video></div>` : ''}${n.body ? `<div class="body">${linkPeople(n.body, ppl)}</div>` : ''}${n.file ? `<div class="acts" style="margin-top:14px"><button class="btn" id="nShare">مشاركة الخبر</button></div>` : ''}${n.video ? `<div class="vid"><iframe src="https://www.youtube-nocookie.com/embed/${esc(n.video.id)}?rel=0&playsinline=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="${esc(n.video.title)}"></iframe></div>` : ''}`}
    ${n.ing && (n.ing.clip && !n.video || n.ing.source) ? `<div class="nw-a" style="margin-top:14px">${n.ing.clip && !n.video ? `<a class="btn ghost" href="${esc(n.ing.clip)}" target="_blank" rel="noopener nofollow">▶ شاهد المقطع</a>` : ''}${n.ing.source ? `<a class="nw-src" href="${esc(n.ing.source)}" target="_blank" rel="noopener nofollow">المصدر ‹</a>` : ''}</div>` : ''}
    <div class="rx" data-rx="n:${esc(n.id)}"></div>
  </article></div>`;
  const ns = $('nShare'); if (ns) ns.onclick = () => share(n.title, '/news/' + n.id);
}

// ---------- المواجهات ----------
async function pageVersus() {
  const w = await get('wiki');
  const ents = [...w.characters, ...w.factions].filter(e => e.count);
  if (ents.length < 2) { view.innerHTML = '<div class="wrap sec"><div class="empty">ما في شخصيات كافية للحين</div></div>'; return; }
  const q = new URLSearchParams(location.search);
  let a = q.get('a') || ents[0].id, b = q.get('b') || ents[1].id;
  const opt = sel => ents.map(e => `<option value="${esc(e.id)}"${e.id === sel ? ' selected' : ''}>${esc(e.name)}</option>`).join('');
  view.innerHTML = `<div class="wrap"><section class="sec">
    <span class="kicker">المواجهات</span>${head('قارن بين اثنين', 'الأرقام من المقاطع اللي عنوانها يذكر الاسم')}
    <div class="vsbar"><select id="va" aria-label="الأول">${opt(a)}</select><span class="vs">ضد</span><select id="vb" aria-label="الثاني">${opt(b)}</select></div>
    <div id="vres"><div class="skel"></div></div>
  </section></div>`;
  async function run() {
    a = $('va').value; b = $('vb').value;
    history.replaceState(null, '', `/versus?a=${a}&b=${b}`);
    if (a === b) { $('vres').innerHTML = '<div class="empty">اختار اثنين مختلفين</div>'; return; }
    const d = await get(`versus?a=${a}&b=${b}`);
    const row = (label, x, y, fmt = nf.format) => `<div class="vrow"><span>${label}</span><b class="${x > y ? 'win' : ''}">${fmt(x)}</b></div>`;
    const side = (s, o) => `<div class="vside"><div class="vimg" style="background-image:url('${esc(thumbOk(s.thumb))}')"></div><div class="vb">
      <h2><a href="/wiki/${esc(s.id)}" data-go>${esc(s.name)}</a></h2>
      ${row('مقاطع باسمه', s.count, o.count)}${row('المشاهدات', s.views, o.views, n => nc.format(n))}${row('آخر ٣٠ يوم', s.recent, o.recent)}
      <div class="vrow"><span>أول مقطع</span><b>${s.firstSeen ? s.firstSeen.slice(0, 4) : '—'}</b></div></div></div>`;
    const tot = d.a.views + d.b.views || 1;
    $('vres').innerHTML = `
      <div class="meter"><i style="width:${d.a.views / tot * 100}%"></i><i style="width:${d.b.views / tot * 100}%"></i></div>
      <div class="vsgrid">${side(d.a, d.b)}${side(d.b, d.a)}</div>
      <section class="sec"><div class="box" style="text-align:center"><p class="hint" style="margin:0">عنوان ${nf.format(d.shared)} مقطع يذكر الاثنين مع بعض</p></div></section>
      ${d.together.length ? `<section class="sec">${head('مقاطع يجتمعون فيها')}<div class="grid">${d.together.map(v => card(v)).join('')}</div></section>` : ''}
      <section class="sec vsgrid"><div>${head('الأكثر مشاهدة: ' + esc(d.a.name))}<div class="nlist">${d.a.top.map(v => card(v)).join('')}</div></div><div>${head('الأكثر مشاهدة: ' + esc(d.b.name))}<div class="nlist">${d.b.top.map(v => card(v)).join('')}</div></div></section>`;
  }
  $('va').onchange = $('vb').onchange = () => run().catch(fail);
  await run();
}

// ---------- الخط الزمني ----------
async function pageTimeline() {
  const years = await get('timeline');
  const mFmt = new Intl.DateTimeFormat('ar-u-nu-latn', { month: 'long' });
  view.innerHTML = `<div class="wrap"><section class="sec">
    <span class="kicker">الخط الزمني</span>${head('ميستري تاون شهر بشهر', 'أكثر مقطع انشاف في كل شهر')}
    <div class="explore">${years.map(y => `<a href="#y${y.year}">${y.year}</a>`).join('')}</div>
    <div class="tl">${years.map(y => `<h2 class="tly" id="y${y.year}">${y.year}<small>${nf.format(y.count)} مقطع</small></h2>
      ${y.months.map(m => { store.set(m.top.id, m.top); m.more.forEach(v => store.set(v.id, v)); return `<div class="tlm">
        <button class="thumb" data-play="${esc(m.top.id)}"><img src="${esc(thumbOk(m.top.thumb))}" alt="" loading="lazy"></button>
        <div><span class="mn">${mFmt.format(new Date(m.month + '-15'))} ${m.month.slice(0, 4)} · ${nf.format(m.count)} مقطع</span>
        <h3><button data-play="${esc(m.top.id)}" style="text-align:start">${esc(m.top.title)}</button></h3><p>${esc(m.top.channelTitle)} · ${nc.format(m.top.views)} مشاهدة</p>
        ${m.more.length ? `<div class="ex">${m.more.map(v => `<button data-play="${esc(v.id)}">${esc(v.title.slice(0, 50))}</button>`).join('')}</div>` : ''}</div></div>`; }).join('')}`).join('')}
    </div></section></div>`;
}

// ---------- الستريمرز ----------
const avatar = c => `<span class="av">${c.avatar ? `<img src="${esc(c.avatar)}" alt="" loading="lazy">` : esc([...c.title.trim()][0] || '؟')}</span>`;
async function pageStreamers() {
  const list = await get('streamers');
  view.innerHTML = `<div class="wrap"><section class="sec">
    <span class="kicker">القنوات</span>${head('قنوات ميستري تاون', 'القنوات اللي رفعت ٥ مقاطع أو أكثر عناوينها تذكر ميستري')}
    <div class="sgrid">${list.map(c => `<a class="scard" href="/streamer/${esc(c.id)}" data-go>${avatar(c)}<div><b>${esc(c.title)}</b><small>${nf.format(c.n)} مقطع · ${nc.format(c.views)} مشاهدة</small><br><small>من ${c.first.slice(0, 4)}</small></div></a>`).join('') || '<div class="empty">ما في للحين</div>'}</div>
  </section></div>`;
}
async function pageStreamer(id) {
  const c = await get('streamer/' + id);
  document.title = c.title + ' — البلدة الغامضة';
  const max = Math.max(...c.years.map(y => y.n), 1);
  view.innerHTML = `
  <section class="ehead"><div class="bgimg" style="background-image:url('${esc(thumbOk(c.top[0]?.thumb))}')"></div><div class="wrap">
    <a class="back" href="/streamers" data-go>${I.back} القنوات</a><br>
    <div class="scard" style="display:inline-flex;margin:10px 0 14px;background:rgba(17,13,11,.7)">${avatar(c)}<div><span class="kicker">قناة</span><h1 style="margin:4px 0 0;font-size:clamp(22px,4vw,34px)">${esc(c.title)}</h1></div></div>
    <div class="kv"><div><small>مقاطع عن ميستري</small><b>${nf.format(c.n)}</b></div><div><small>مشاهدات</small><b>${nc.format(c.views)}</b></div><div><small>أول مقطع في الأرشيف</small><b>${date(c.first)}</b></div><div><small>بثوث كاملة</small><b>${nf.format(c.streams)}</b></div></div>
  </div></section>
  <div class="wrap">
    <div class="home" style="margin-top:6px">
      <div class="hmain">
        <section class="box">${head('أول مقطع له في الأرشيف')}<div style="max-width:420px">${card(c.firstClip)}</div></section>
        <section class="box">${head('الأكثر مشاهدة')}<div class="grid">${c.top.map(v => card(v)).join('')}</div></section>
      </div>
      <aside class="hside">
        <section class="box">${head('نشاطه سنة بسنة')}<div class="bars">${c.years.map(y => `<div><i style="height:${y.n / max * 100}%"></i><span>${y.y.slice(2)}</span></div>`).join('')}</div></section>
        ${c.ents.length ? `<section class="box">${head('أكثر الأسماء في عناوين مقاطعه')}<div class="trend">${c.ents.map(e => `<a href="/wiki/${esc(e.id)}" data-go><b>${esc(e.name)}</b><span class="tn">${nf.format(e.n)}</span></a>`).join('')}</div></section>` : ''}
      </aside>
    </div>
    <section class="sec">${head('آخر مقاطعه')}<div class="row">${c.latest.map(v => card(v)).join('')}</div></section>
  </div>`;
}

// ---------- فاجئني والعاجل ----------
async function surprise(btn) {
  btn?.classList.add('spin'); setTimeout(() => btn?.classList.remove('spin'), 700);
  try { const v = await get('random'); if (v.id) { store.set(v.id, v); play(v.id); } } catch {}
}
// شريط عاجل: بس الأخبار المهمة المؤكدة. خبر واحد يتبدل كل ٥ ثواني، ويوقف لما تلمسه
let TK = [], tkI = 0, tkTimer = null, tkHold = 0;
function tkShow() {
  if (!TK.length || Date.now() < tkHold) return;
  const it = TK[tkI % TK.length]; tkI++;
  $('ticker').querySelector('.tk-l').textContent = it.pri === 2 ? 'عاجل' : 'مهم';
  $('ticker').classList.toggle('tk-urg', it.pri === 2);
  const el = $('tkIn');
  el.classList.remove('tk-on'); void el.offsetWidth;
  el.innerHTML = `<a href="${esc(it.go)}" data-go>${esc(it.text)}<small> · ${ago(it.at)} · ${esc(it.src)}</small></a>`; el.classList.add('tk-on');
}
// إذا آخر زيارة كان فيه شريط عاجل، نحجز مكانه من البداية عشان الصفحة ما تنط لما يطلع
try { if (localStorage.getItem('mt_tk')) $('ticker').hidden = false; } catch {}
async function loadTicker() {
  try {
    const items = await get('ticker');
    try { localStorage.setItem('mt_tk', items.length ? '1' : ''); } catch {}
    if (!items.length) { $('ticker').hidden = true; TK = []; return; }
    const first = !TK.length; TK = items;
    $('ticker').hidden = false;
    if (first) { tkI = 0; tkShow(); clearInterval(tkTimer); tkTimer = setInterval(tkShow, 5000); }
  } catch {}
}
// لمس الشريط يوقفه ١٠ ثواني عشان تقرا براحتك
$('ticker').addEventListener('pointerdown', () => { tkHold = Date.now() + 10e3; });
$('ticker').addEventListener('mouseenter', () => { tkHold = Date.now() + 60e3; });
$('ticker').addEventListener('mouseleave', () => { tkHold = 0; });
loadTicker(); setInterval(loadTicker, 60e3);

// ---------- ستريمرز كيك ----------
const kickCard = k => `<div class="kcard"><span class="kav">${esc([...k.name][0].toUpperCase())}</span><div class="kinfo"><b>${esc(k.name)}</b><small>كيك</small></div>
  <div class="kbtns"><button class="btn kbtn" data-kick="${esc(k.slug)}" data-kname="${esc(k.name)}">شاهد بثه المباشر</button></div></div>`;
const vodCard = v => `<button class="card" data-vod="${esc(v.uuid)}" data-vname="${esc(v.name)}" data-vtitle="${esc(v.title)}" data-vdate="${esc(v.date)}" data-vslug="${esc(v.slug)}">
  <div class="thumb"><img src="/vod/${esc(v.uuid)}.jpg" alt="" loading="lazy"><span class="dur">${dur(v.duration)}</span><span class="badge kbadge">كيك</span></div>
  <h4>${esc(v.title)}</h4><div class="m">بث ${esc(v.name)} · ${date(v.date)}</div></button>`;
const clipCard = c => `<a class="card" href="/c/${esc(c.id)}" data-go>
  <div class="thumb"><img src="/clipf/${esc(c.id)}.jpg" alt="" loading="lazy"><span class="dur">${dur(c.dur)}</span><span class="badge kbadge cbadge">لقطة</span></div>
  <h4>${esc(c.title)}</h4><div class="m">من بث ${esc(c.name)} · ${date(c.created)}</div></a>`;
async function pageKick() {
  const [list, vods, cl] = await Promise.all([get('kick'), get('kickvods').catch(() => []), get('clips').catch(() => [])]);
  const by = {};
  for (const v of vods) (by[v.name] ||= []).push(v);
  view.innerHTML = `<div class="wrap">
    <div class="bellrow">${bellHtml()}</div>
    <section class="sec"><span class="kicker">أرشيف كيك</span>${head('بثوث ميستري المحفوظة من كيك', 'بثوث ستريمرز ميستري محفوظة في الموقع للأبد، حتى لو انحذفت من كيك. كل بث مع اسم صاحبه')}
      ${vods.length ? `<a class="hslink" href="/streams" data-go>🔴 أرشيف البثوث الكامل: فلاتر، فصول، وكمّل من وين وقفت ‹</a><div class="grid">${vods.slice(0, 24).map(vodCard).join('')}</div>` : '<div class="empty">الحفظ شغّال — أول ما يخلص حفظ أول بث بيطلع هني</div>'}</section>
    ${Object.keys(by).map(n => `<section class="sec">${head('بثوث ' + esc(n), nf.format(by[n].length) + ' بث محفوظ')}<div class="row">${by[n].map(vodCard).join('')}</div></section>`).join('')}
    <section class="sec">${head('ستريمرز ميستري على كيك', 'اضغط وتشوف بثه المباشر داخل الموقع')}<div class="kgrid">${list.map(kickCard).join('')}</div></section>
  </div>`;
}
function playVod(b, t = 0) {
  const id = b.dataset.vod; if (!/^[0-9a-f-]{36}$/.test(id)) return;
  $('pFrame').innerHTML = `<video id="pVid" controls playsinline autoplay preload="metadata" poster="/vod/${id}.jpg" src="/vod/${id}.mp4${t > 0 ? '#t=' + Math.floor(t) : ''}" style="width:100%;height:100%;background:#000"></video>`;
  cutVod = null;
  $('pTitle').textContent = b.dataset.vtitle; setShare(b.dataset.vtitle, '/k/' + id);
  $('pMeta').textContent = `بث ${b.dataset.vname} على كيك (kick.com/${b.dataset.vslug}) · ${date(b.dataset.vdate)} · الحقوق لصاحب البث`;
  $('player').hidden = false; document.body.style.overflow = 'hidden';
}
function playKick(slug, name) {
  if (!/^[\w-]{2,30}$/.test(slug)) return;
  noCut();
  $('pFrame').innerHTML = `<iframe src="https://player.kick.com/${slug}?autoplay=true" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="بث ${esc(name)}"></iframe>`;
  $('pTitle').textContent = 'بث ' + name + ' على كيك'; setShare('', '');
  $('pMeta').textContent = 'إذا ما كان يبث الحين يطلع لك إنه مو مباشر';
  $('player').hidden = false; document.body.style.overflow = 'hidden';
}

// ---------- رسائل صغيرة ----------
function toast(t) { const el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2600); }
function sheet(html) { $('sheetBody').innerHTML = html; $('sheet').hidden = false; }
$('sheetClose').onclick = () => { $('sheet').hidden = true; };
$('sheet').onclick = e => { if (e.target === $('sheet')) $('sheet').hidden = true; };

// ---------- المشاركة ----------
async function share(title, path) {
  const url = location.origin + path;
  if (navigator.share) { try { await navigator.share({ title, text: title + ' — البلدة الغامضة', url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('انسخ الرابط، الصقه وين ما تبي'); }
  catch { sheet(`<h3>رابط المشاركة</h3><p class="hint" style="direction:ltr;word-break:break-all;user-select:all">${esc(url)}</p>`); }
}
let shareNow = null;
$('pShare').onclick = () => shareNow && share(...shareNow);
function setShare(title, path) { shareNow = [title, path]; $('pShare').hidden = !path; }

// ---------- التنبيهات ----------
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const pushOK = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
const notifOn = () => { try { return localStorage.getItem('mt_push') === '1' && Notification.permission === 'granted'; } catch { return false; } };
const bellHtml = () => `<button class="bell ${notifOn() ? 'on' : ''}" data-bell><svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21a2 2 0 0 0 4 0"/></svg><span>${notifOn() ? 'التنبيهات مفعّلة ✓' : 'نبّهني بالأخبار العاجلة والبثوث'}</span></button>`;
function refreshBells() { document.querySelectorAll('[data-bell]').forEach(b => { b.outerHTML = bellHtml(); }); }
async function toggleBell() {
  if (!pushOK) {
    if (isIOS && !standalone) return sheet(`<h3>التنبيهات على الآيفون</h3><ol class="steps">
      <li>اضغط زر المشاركة <b>⬆️</b> تحت في سفاري</li><li>اختار <b>«إضافة إلى الشاشة الرئيسية»</b></li>
      <li>افتح <b>البلدة الغامضة</b> من الأيقونة اللي بتطلع في شاشتك</li><li>اضغط زر التنبيه مرة ثانية</li></ol>`);
    return sheet('<h3>متصفحك ما يدعم التنبيهات</h3><p class="hint">جرّب من سفاري أو كروم بعد ما تحدّثه.</p>');
  }
  const reg = await navigator.serviceWorker.ready;
  if (notifOn()) {
    const sub = await reg.pushManager.getSubscription();
    if (sub) { await post('push/unsub', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
    try { localStorage.removeItem('mt_push'); } catch {}
    refreshBells(); return toast('وقّفنا التنبيهات');
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return sheet('<h3>التنبيهات مقفلة</h3><p class="hint">سمحت؟ لازم تضغط «سماح» لما يطلع لك الطلب. وإذا رفضت قبل، فعّلها من إعدادات الجوال ← الإشعارات.</p>');
  try {
    const { key } = await get('push/key');
    const b64 = key.replace(/-/g, '+').replace(/_/g, '/'), pad = '='.repeat((4 - b64.length % 4) % 4);
    const raw = Uint8Array.from(atob(b64 + pad), c => c.charCodeAt(0));
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw });
    await post('push/sub', sub.toJSON());
    try { localStorage.setItem('mt_push', '1'); } catch {}
    syncFollows(); syncLive();
    refreshBells(); toast('تمام! بننبهك أول ما ينزل خبر أو يبدأ بث 🔔');
  } catch (e) { sheet(`<h3>ما قدرنا نفعّل التنبيه</h3><p class="hint">${esc(e.message)}</p>`); }
}

// ---------- البحث في الأرشيف ----------
async function pageSearch() {
  const P = new URLSearchParams(location.search);
  const st = { q: P.get('q') || '', type: P.get('type') || '', char: P.get('char') || '', sector: P.get('sector') || '', channel: P.get('channel') || '', from: P.get('from') || '', to: P.get('to') || '', minViews: P.get('minViews') || '', dur: P.get('dur') || '', sort: P.get('sort') || 'rel' };
  const TYPES = [['', 'الكل'], ['person', '🛡️ أشخاص'], ['ent', '👤 الموسوعة'], ['clip', '▶️ مقاطع'], ['vod', '📼 بثوث'], ['kclip', '🎬 كلبات'], ['moment', '🎥 لحظات'], ['news', '📰 أخبار'], ['dostour', '⚖️ الدستور'], ['case', '🗂️ قضايا']];
  const TL = Object.fromEntries(TYPES.map(([k, v]) => [k, v]));
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🔍 البحث</span>${head('ابحث في البلدة', 'شخص، اسم ثاني، رتبة، قطاع، قناة، مادة في الدستور، أو أي كلمة. يفهم الأخطاء الإملائية')}
    <form class="sbox fx" id="sForm" role="search" autocomplete="off"><div class="sq"><input id="sQ" type="search" placeholder="مثلاً: أبو عكفة، مذكرة القبض، مطاردة…" value="${esc(st.q)}" maxlength="80" aria-autocomplete="list" aria-controls="sSug"><ul class="sug" id="sSug" role="listbox" hidden></ul></div><button class="btn">بحث</button></form>
    <div class="ftypes" id="sTypes"></div>
    <details class="fpanel" id="sPanel"${['char', 'sector', 'channel', 'from', 'to', 'minViews', 'dur'].some(k => st[k]) ? ' open' : ''}><summary>⚙️ الفلاتر والترتيب <span id="sActive"></span></summary>
      <div class="fgrid">
        <label>الشخصية<select data-f="char"><option value="">الكل</option></select></label>
        <label>القطاع<select data-f="sector"><option value="">الكل</option></select></label>
        <label>القناة<select data-f="channel"><option value="">الكل</option></select></label>
        <label>المشاهدات<select data-f="minViews"><option value="">أي عدد</option><option value="1000">أكثر من ١٬٠٠٠</option><option value="10000">أكثر من ١٠٬٠٠٠</option><option value="100000">أكثر من ١٠٠٬٠٠٠</option><option value="1000000">أكثر من مليون</option></select></label>
        <label>المدة<select data-f="dur"><option value="">أي مدة</option><option value="short">قصير (٣ دقايق أو أقل)</option><option value="mid">متوسط (٣ إلى ١٥ دقيقة)</option><option value="long">طويل (١٥ دقيقة أو أكثر)</option></select></label>
        <label>الترتيب<select data-f="sort"><option value="rel">الأكثر صلة</option><option value="new">الأحدث</option><option value="old">الأقدم</option><option value="views">الأكثر مشاهدة</option></select></label>
        <label>من تاريخ<input type="date" data-f="from"></label>
        <label>إلى تاريخ<input type="date" data-f="to"></label>
      </div><button type="button" class="btn ghost sm" id="sClear">مسح الفلاتر</button></details>
    <div id="sRes" aria-live="polite"></div></section></div>`;
  const $q = $('sQ'), box = $('sRes'), sug = $('sSug');
  // خيارات الفلاتر من البيانات الحقيقية
  get('find/facets').then(f => {
    const cs = view.querySelector('[data-f=char]'), groups = {};
    for (const c of f.chars) (groups[c.g] ||= []).push(c);
    cs.insertAdjacentHTML('beforeend', Object.entries(groups).map(([g, a]) => `<optgroup label="${esc(g)}">${a.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</optgroup>`).join(''));
    view.querySelector('[data-f=sector]').insertAdjacentHTML('beforeend', f.sectors.map(s => `<option>${esc(s)}</option>`).join(''));
    view.querySelector('[data-f=channel]').insertAdjacentHTML('beforeend', f.channels.map(c => `<option value="${esc(c.name)}">${esc(c.name)} (${nf.format(c.n)})</option>`).join(''));
    view.querySelectorAll('[data-f]').forEach(el => el.value = st[el.dataset.f] || (el.dataset.f === 'sort' ? 'rel' : ''));
  }).catch(() => {});
  view.querySelectorAll('[data-f]').forEach(el => el.value = st[el.dataset.f] || (el.dataset.f === 'sort' ? 'rel' : ''));
  const qs = (extra = {}) => { const o = { ...st, ...extra }; return Object.entries(o).filter(([k, v]) => v && !(k === 'sort' && v === 'rel')).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&'); };
  const activeN = () => ['char', 'sector', 'channel', 'from', 'to', 'minViews', 'dur'].filter(k => st[k]).length;
  let seq = 0, offset = 0, total = 0;
  async function run(append = false) {
    const my = ++seq; st.q = $q.value.trim();
    history.replaceState(null, '', '/search' + (qs() ? '?' + qs() : ''));
    $('sActive').textContent = activeN() ? `(${nf.format(activeN())})` : '';
    if (st.q.length < 2 && !activeN()) { box.innerHTML = '<p class="hint">اكتب حرفين أو أكثر</p>'; $('sTypes').innerHTML = ''; return; }
    if (!append) { offset = 0; box.innerHTML = '<div class="sk-w">' + '<div class="sk-r"></div>'.repeat(5) + '</div>'; }
    let r; try { r = await get('find?' + qs({ offset, limit: 24 })); } catch (e) { if (my === seq) box.innerHTML = `<div class="empty">صار خطأ في البحث، جرّب مرة ثانية<br><small>${esc(e.message)}</small></div>`; return; }
    if (my !== seq) return;
    total = r.total;
    const all = Object.values(r.counts).reduce((a, b) => a + b, 0);
    if (!append) $('sTypes').innerHTML = TYPES.filter(([k]) => !k || r.counts[k] || st.type === k).map(([k, v]) => `<button type="button" class="${st.type === k ? 'on' : ''}" data-t="${k}">${v}${k ? ` <b>${nf.format(r.counts[k] || 0)}</b>` : ` <b>${nf.format(st.type ? r.total : all)}</b>`}</button>`).join('');
    if (!r.total) { box.innerHTML = `<div class="empty">ما لقينا شي${st.q ? ` عن «${esc(st.q)}»` : ''}${activeN() ? ' بهالفلاتر' : ''}.<br><small>جرّب كلمة أقصر، أو اسم ثاني، أو امسح الفلاتر</small></div>`; return; }
    const html = r.items.map(it => row(it, r.hl)).join('');
    const more = offset + r.items.length < r.total ? `<button class="btn ghost smore" id="sMore">تحميل المزيد (${nf.format(r.total - offset - r.items.length)} باقي)</button>` : `<p class="hint">هذي كل النتائج (${nf.format(r.total)})</p>`;
    if (append) { box.querySelector('.smore, .hint.send')?.remove(); box.querySelector('.slist').insertAdjacentHTML('beforeend', html); box.insertAdjacentHTML('beforeend', more.replace('class="hint"', 'class="hint send"')); }
    else box.innerHTML = `${r.alias.length ? `<p class="hint">💡 «${esc(st.q)}» اسم ثاني لـ ${r.alias.map(a => `<b>${esc(a.name)}</b>`).join('، ')}، فطلّعنا لك كل شي عنه</p>` : ''}<p class="hint">${nf.format(r.total)} نتيجة</p><div class="slist">${html}</div>${more.replace('class="hint"', 'class="hint send"')}`;
    const m = $('sMore'); if (m) m.onclick = () => { m.disabled = true; m.textContent = 'يحمّل…'; offset += 24; run(true); };
  }
  function row(it, hl) {
    if (it.v) store.set(it.v.id, it.v);
    const meta = [it.type === 'person' || it.type === 'ent' || it.type === 'dostour' || it.type === 'case' ? it.extra : it.channel, it.date ? date(it.date) : '', it.views ? nc.format(it.views) + ' مشاهدة' : '', it.dur ? dur(it.dur) : ''].filter(Boolean).map(esc).join(' · ');
    const thumb = it.thumb ? `<img src="${esc(thumbOk(it.thumb))}" alt="" loading="lazy" onerror="this.remove()">` : `<span class="si">${(TL[it.type] || '').split(' ')[0]}</span>`;
    const attrs = it.type === 'clip' ? `data-play="${esc(it.id)}"` : `href="${esc(it.url)}" data-go`;
    return `<${it.type === 'clip' ? 'button' : 'a'} class="srow" ${attrs}><span class="sth">${thumb}</span><span class="sbd"><small class="stp">${TL[it.type] || ''}</small><b>${hlAr(it.title, hl)}</b>${meta ? `<small>${meta}</small>` : ''}${it.snip ? `<small class="ssn">${hlAr(it.snip, hl)}</small>` : ''}<small class="swhy">🔎 ${esc(it.why || '')}</small></span></${it.type === 'clip' ? 'button' : 'a'}>`;
  }
  // اقتراحات فورية
  let sT = null, sSeq = 0, sel = -1;
  $q.oninput = () => {
    clearTimeout(sT);
    const v = $q.value.trim();
    sT = setTimeout(async () => {
      if (v.length < 2) { sug.hidden = true; return; }
      const my = ++sSeq; let r; try { r = await get('suggest?q=' + encodeURIComponent(v)); } catch { return; }
      if (my !== sSeq || $q.value.trim() !== v) return;
      sel = -1;
      sug.innerHTML = r.items.map((x, i) => `<li role="option" data-i="${i}" ${x.url ? `data-url="${esc(x.url)}"` : `data-q="${esc(x.q || x.title)}"`}><span>${(TL[x.type] || (x.type === 'channel' ? '📺' : '')).split(' ')[0]}</span><b>${hlAr(x.title, [normAr(v)])}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</li>`).join('');
      sug.hidden = !r.items.length;
    }, 140);
    clearTimeout(t2); t2 = setTimeout(() => run(), 500);
  };
  let t2 = null;
  sug.onpointerdown = e => {
    const li = e.target.closest('li'); if (!li) return; e.preventDefault(); sug.hidden = true;
    if (li.dataset.url) { history.pushState(null, '', li.dataset.url); render(); scrollTo(0, 0); return; }
    $q.value = li.dataset.q; run();
  };
  $q.onkeydown = e => {
    const lis = [...sug.querySelectorAll('li')]; if (sug.hidden || !lis.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + lis.length) % lis.length; lis.forEach((l, i) => l.classList.toggle('on', i === sel)); }
    else if (e.key === 'Enter' && sel >= 0) { e.preventDefault(); lis[sel].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }
    else if (e.key === 'Escape') sug.hidden = true;
  };
  $q.onblur = () => setTimeout(() => { sug.hidden = true; }, 150);
  $('sForm').onsubmit = e => { e.preventDefault(); sug.hidden = true; clearTimeout(t2); run(); };
  $('sTypes').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; st.type = b.dataset.t; $('sTypes').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); run(); };
  view.querySelectorAll('[data-f]').forEach(el => el.onchange = () => { st[el.dataset.f] = el.value; run(); });
  $('sClear').onclick = () => { for (const k of ['char', 'sector', 'channel', 'from', 'to', 'minViews', 'dur']) st[k] = ''; st.sort = 'rel'; view.querySelectorAll('[data-f]').forEach(el => el.value = el.dataset.f === 'sort' ? 'rel' : ''); run(); };
  if (st.q || activeN()) run(); else $q.focus();
}
// يظلل الكلمات المطابقة حتى لو انكتبت بشكل مختلف (أ/ا، ة/ه، تشكيل…)
function hlAr(text, terms) {
  text = String(text || ''); terms = (terms || []).filter(t => t && t.length >= 2);
  if (!terms.length) return esc(text);
  const nc = c => c.toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
  let n = '', map = [];
  for (let i = 0; i < text.length; i++) { const x = nc(text[i]); for (const ch of x) { n += ch; map.push(i); } }
  const mark = new Array(text.length).fill(false);
  for (const t of terms) { let k = n.indexOf(t); while (k >= 0) { for (let j = k; j < k + t.length; j++) mark[map[j]] = true; k = n.indexOf(t, k + t.length); } }
  let out = '', on = false;
  for (let i = 0; i < text.length; i++) { if (mark[i] !== on) { out += mark[i] ? '<mark>' : '</mark>'; on = mark[i]; } out += esc(text[i]); }
  return out + (on ? '</mark>' : '');
}

// البحث في أعضاء القطاعات (الاسم، الاسم الثاني، قناة كيك، الرتبة، القطاع)
async function searchPeople(q) {
  const n = normAr(q).trim(); if (n.length < 2) return [];
  const [ppl, d] = await Promise.all([people(), get('sectors')]);
  const lv = Object.fromEntries(d.sectors.flatMap(s => s.members).map(m => [m.slug, m]));
  return ppl.filter(m => [m.name, ...m.keys, m.slug, m.rank, m.sector].some(t => normAr(t).includes(n))).map(m => ({ ...m, ...lv[m.slug] })).slice(0, 24);
}
// البحث في مواد دستور العدل
let DOST = null;
async function searchDostour(q) {
  const n = normAr(q).trim(); if (n.length < 2) return [];
  if (!DOST) {
    const [D, MF] = await Promise.all([fetch('/dostour/data.json').then(r => r.json()), fetch('/dostour/p/manifest.json?v=3').then(r => r.json()).catch(() => ({ chap: {} }))]);
    const flat = b => b.map(x => typeof x === 'string' ? x : [...(x.ul || []), ...(x.ol || [])].join(' ')).join(' ').replace(/\*\*/g, '');
    DOST = D.chapters.flatMap(c => c.arts.map(a => ({ n: a.n, t: a.t, chap: c.name + ' — ' + c.title, page: MF.chap[c.n] || 1, text: flat(a.b) })));
  }
  return DOST.filter(a => normAr(a.t + ' ' + a.text).includes(n)).map(a => {
    const i = normAr(a.text).indexOf(n), st = Math.max(0, i - 40);
    return { ...a, snip: i < 0 ? a.text.slice(0, 90) + '…' : (st ? '…' : '') + a.text.slice(st, i + n.length + 60) + '…' };
  });
}

// ---------- ذاكرة البلدة ----------
const SER_C = ['#0e9f6e', '#e8c77a', '#3b82f6', '#eab308', '#a855f7'];
async function pageMemory() {
  const qs = new URLSearchParams(location.search), dd = n => new Date(Date.now() + 4 * 3600e3 - n * 864e5).toISOString().slice(0, 10);
  let a = qs.get('a') || dd(90), b = qs.get('b') || dd(0);
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🧠 ذاكرة البلدة</span>${head('ذاكرة البلدة', 'شوف وضع ميستري في أي يوم من الماضي وقارنه بيوم ثاني. الأرقام محسوبة من تواريخ نشر المقاطع الحقيقية في الأرشيف')}
    <div class="memf"><label>من<input type="date" id="mA"></label><label>إلى<input type="date" id="mB"></label></div>
    <div class="chips memp"><button class="chip" data-mp="30">قبل شهر</button><button class="chip" data-mp="90">قبل ٣ شهور</button><button class="chip" data-mp="365">قبل سنة</button><button class="chip" data-mp="first">أول يوم في الأرشيف</button></div>
    <div id="mRes"><div class="cbar"><i></i></div></div></section></div>`;
  async function load() {
    history.replaceState(null, '', `/memory?a=${a}&b=${b}`);
    $('mRes').innerHTML = '<div class="cbar"><i></i></div>';
    let r; try { r = await get(`memory?a=${a}&b=${b}`); } catch (e) { $('mRes').innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
    a = r.a; b = r.b; $('mA').value = a; $('mB').value = b; $('mA').min = $('mB').min = r.first; $('mA').max = $('mB').max = dd(0);
    const chg = (x, y) => { const d = y - x; return d > 0 ? `<span class="up">▲ ${nf.format(d)}</span>` : d < 0 ? `<span class="dn">▼ ${nf.format(-d)}</span>` : '<span class="eq">—</span>'; };
    const rk = (x, y) => !x && y ? '<span class="up">جديد</span>' : x && y ? (x > y ? `<span class="up">⬆ ${x - y}</span>` : x < y ? `<span class="dn">⬇ ${y - x}</span>` : '<span class="eq">=</span>') : '';
    const mx = Math.max(1, ...r.series.flatMap(s => s.data)), W = 600, H = 220, px = i => 30 + i * (W - 50) / 11, py = v => H - 26 - v / mx * (H - 50);
    $('mRes').innerHTML = `
      <div class="memc"><div><small>${date(a)}</small><b>${nf.format(r.A.clips)}</b><span>مقطع في الأرشيف لين هاليوم</span><em>${nf.format(r.A.recent)} مقطع في آخر ٣٠ يوم قبله</em></div>
        <div class="arr">←</div>
        <div><small>${date(b)}</small><b>${nf.format(r.B.clips)}</b><span>مقطع في الأرشيف لين هاليوم</span><em>${nf.format(r.B.recent)} مقطع في آخر ٣٠ يوم قبله</em></div></div>
      <h3 class="sh3">مين كان الأكثر ظهوراً وقتها ومين الحين <small>(آخر ٣٠ يوم قبل كل تاريخ)</small></h3>
      ${r.rows.length ? `<div class="memt"><div class="mh"><span>الاسم</span><span>${date(a)}</span><span>${date(b)}</span><span>التغيير</span><span>الترتيب</span></div>
        ${r.rows.map(x => `<a class="mr" href="/wiki/${esc(x.id)}" data-go><span>${esc(x.name)}</span><span>${nf.format(x.ra)}${x.rankA ? ` <small>#${x.rankA}</small>` : ''}</span><span>${nf.format(x.rb)}${x.rankB ? ` <small>#${x.rankB}</small>` : ''}</span><span>${chg(x.ra, x.rb)}</span><span>${rk(x.rankA, x.rankB)}</span></a>`).join('')}</div>` : '<div class="empty">ما في أسماء في هالفترة</div>'}
      ${r.series.length ? `<h3 class="sh3">ظهور الأسماء شهر بشهر <small>(آخر ١٢ شهر لين ${date(b)})</small></h3>
      <div class="memch"><svg viewBox="0 0 ${W} ${H}">${[0, .5, 1].map(k => `<line x1="30" x2="${W - 20}" y1="${py(mx * k)}" y2="${py(mx * k)}" class="gl"/><text x="24" y="${py(mx * k) + 4}" class="gt" text-anchor="end">${Math.round(mx * k)}</text>`).join('')}
        ${r.months.map((m, i) => i % 2 ? '' : `<text x="${px(i)}" y="${H - 6}" class="gt" text-anchor="middle">${m.slice(2).replace('-', '/')}</text>`).join('')}
        ${r.series.map((s, j) => `<polyline points="${s.data.map((v, i) => `${px(i)},${py(v)}`).join(' ')}" fill="none" stroke="${SER_C[j]}" stroke-width="2.5" stroke-linejoin="round"/>${s.data.map((v, i) => `<circle cx="${px(i)}" cy="${py(v)}" r="3" fill="${SER_C[j]}"><title>${esc(s.name)} ${r.months[i]}: ${v}</title></circle>`).join('')}`).join('')}</svg>
        <div class="memlg">${r.series.map((s, j) => `<span><i style="background:${SER_C[j]}"></i>${esc(s.name)}</span>`).join('')}</div></div>` : ''}
      ${r.topA.length ? `<h3 class="sh3">أكثر المقاطع مشاهدة وقت ${date(a)}</h3><div class="row">${r.topA.map(v => card(v)).join('')}</div>` : ''}
      ${r.topB.length ? `<h3 class="sh3">أكثر المقاطع مشاهدة وقت ${date(b)}</h3><div class="row">${r.topB.map(v => card(v)).join('')}</div>` : ''}`;
  }
  $('mA').onchange = e => { a = e.target.value; load(); }; $('mB').onchange = e => { b = e.target.value; load(); };
  view.querySelector('.memp').onclick = e => { const c = e.target.closest('[data-mp]'); if (!c) return; a = c.dataset.mp === 'first' ? '2000-01-01' : dd(+c.dataset.mp); b = dd(0); load(); };
  load();
}

// ---------- لعبة المحققين ----------
const detTok = () => { try { return localStorage.getItem('mt_det') || ''; } catch { return ''; } };
async function dget(path) { const r = await fetch('/api/' + path, { headers: { 'X-Det': detTok() } }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'صار خطأ'); return r.json(); }
const DIFF = { 'سهل': 'easy', 'متوسط': 'mid', 'صعب': 'hard' };
const meCard = m => m ? `<div class="dme"><div><small>المحقق</small><b>${esc(m.name)}</b></div><div><small>الرتبة</small><b>${m.rank.n}. ${esc(m.rank.name)}</b></div><div><small>النقاط</small><b>${nf.format(m.pts)}</b></div><div><small>قضايا محلولة</small><b>${nf.format(m.solved)}</b></div>
  ${m.rank.next ? `<div class="dprog"><span>باقي ${nf.format(m.rank.next.at - m.pts)} نقطة لرتبة «${esc(m.rank.next.name)}»</span><em><s style="width:${Math.min(100, m.pts / m.rank.next.at * 100)}%"></s></em></div>` : '<div class="dprog"><span>👻 وصلت أعلى رتبة</span></div>'}
  ${m.badges.length ? `<div class="dbadges">${m.badges.map(b => `<span>${b.icon} ${esc(b.name)}</span>`).join('')}</div>` : ''}</div>` : '';
async function detJoin(after) {
  sheet(`<h3>🕵️ ملف محقق جديد</h3><p class="hint">اختار اسم المحقق اللي بيطلع في الترتيب.</p>
    <input id="djName" maxlength="20" placeholder="اسم المحقق" style="width:100%;height:46px;border-radius:12px;border:1px solid var(--line);background:#0d0a08;color:#fff;padding:0 12px;font:500 15px 'IBM Plex Sans Arabic',sans-serif;margin-top:8px">
    <p class="hint" id="djErr" style="color:#ff6b6b"></p><button class="btn wide" id="djGo">ابدأ</button>`);
  $('djGo').onclick = async () => {
    try { const r = await post('det/join', { name: $('djName').value }); localStorage.setItem('mt_det', r.token); $('sheet').hidden = true; toast('أهلاً يا محقق ' + r.me.name + ' 🕵️'); after && after(); }
    catch (e) { $('djErr').textContent = e.message; }
  };
}
async function pageDetective() {
  const d = await dget('det');
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🕵️ لعبة المحققين</span>${head('لعبة المحققين', 'ألغاز عن قصص ميستري. اقرأ القضية، شوف الأدلة، واختار الجواب. كل قضية لها محاولة وحدة بس')}
    <p class="dnote">⚠️ هذي لعبة خيالية مبنية على قصص الرول بلاي، مو تحقيق حقيقي، وما لها علاقة بالأشخاص الحقيقيين اللي يلعبون الشخصيات.</p>
    ${d.me ? meCard(d.me) : `<div class="dme dnew"><p>عشان تجمع نقاط وتترقى من «متدرب» لين «شبح البلدة»، سوّ ملف محقق.</p><button class="btn" id="dJoin">🕵️ سوّ ملف محقق</button></div>`}
    <h3 class="sh3">القضايا</h3>
    ${d.puzzles.length ? `<div class="dlist">${d.puzzles.map((z, i) => `<a class="dcase ${z.done ? (z.done.ok ? 'ok' : 'no') : ''}" href="/detective/${esc(z.id)}" data-go>
      ${i === 0 ? '<span class="dnew-t">قضية جديدة</span>' : ''}<span class="dd ${DIFF[z.diff]}">${esc(z.diff)} · ${nf.format(z.pts)} نقطة</span><h4>${esc(z.title)}</h4>
      <small>${date(z.date)} · حلها ${nf.format(z.solvedBy)} من ${nf.format(z.tries)}</small>${z.done ? `<b class="dres">${z.done.ok ? `✅ حليتها (+${z.done.pts})` : '❌ ما ضبطت'}</b>` : ''}</a>`).join('')}</div>`
      : '<div class="empty">للحين ما في قضايا. أول ما تنضاف قضية بتطلع هني</div>'}
    <h3 class="sh3">ترتيب المحققين</h3>
    ${d.board.length ? `<div class="dboard">${d.board.map(p => `<div><span>${p.i <= 3 ? ['🥇', '🥈', '🥉'][p.i - 1] : p.i}</span><b>${esc(p.name)}</b><small>${esc(p.rank)} · ${nf.format(p.solved)} قضية</small><em>${nf.format(p.pts)}</em></div>`).join('')}</div>` : '<div class="empty">للحين محد حل قضية. كن الأول!</div>'}
    <h3 class="sh3">الرتب</h3><div class="dranks">${d.ranks.map((r, i) => `<span class="${d.me && d.me.rank.n === i + 1 ? 'on' : ''}">${i + 1}. ${esc(r.name)} <small>${nf.format(r.at)}+</small></span>`).join('')}</div>
  </section></div>`;
  const j = $('dJoin'); if (j) j.onclick = () => detJoin(pageDetective);
}
async function pageDetCase(id) {
  const z = await dget('det/' + id);
  document.title = z.title + ' — لعبة المحققين';
  let choice = -1;
  const draw = () => {
    view.innerHTML = `<div class="wrap"><article class="casepage">
      <a class="more" href="/detective" data-go>→ كل القضايا</a>
      <div class="cfile"><span class="dd ${DIFF[z.diff]}">${esc(z.diff)} · ${nf.format(z.pts)} نقطة</span><span class="cdate">قضية ${date(z.date)}</span></div>
      <h1>🕵️ ${esc(z.title)}</h1>
      <div class="csum">${esc(z.story).replace(/\n/g, '<br>')}</div>
      ${z.videos.length ? `<h3>🎬 الأدلة المصوّرة</h3><div class="row">${z.videos.map(v => card(v)).join('')}</div>` : ''}
      <h3>❓ ${esc(z.question)}</h3>
      <div class="dopts">${z.options.map((o, i) => `<button class="dopt ${z.done ? (i === z.answer ? 'right' : z.done && !z.done.ok && i === z.mine ? 'wrong' : '') : choice === i ? 'pick' : ''}" data-op="${i}" ${z.done ? 'disabled' : ''}>${['أ', 'ب', 'ج', 'د', 'هـ'][i]}) ${esc(o)}</button>`).join('')}</div>
      ${z.hints.length ? `<div class="dhints">${z.hints.map((h, i) => `<p>💡 تلميح ${i + 1}: ${esc(h)}</p>`).join('')}</div>` : ''}
      ${z.done ? `<div class="dresult ${z.done.ok ? 'ok' : 'no'}">${z.done.ok ? `✅ صح! أخذت ${nf.format(z.done.pts)} نقطة` : '❌ الجواب غلط، والصح عليه إطار أخضر'}${z.explain ? `<p>${esc(z.explain)}</p>` : ''}</div>`
        : `<div class="dacts">${z.used < z.hintsN ? `<button class="btn ghost" id="dHint">💡 تلميح (${nf.format(z.hintsN - z.used)} باقي، كل تلميح ينقص ٢٥٪ من النقاط)</button>` : ''}<button class="btn" id="dSend" ${choice < 0 ? 'disabled' : ''}>قدّم جوابك النهائي</button></div>`}
      <p class="dnote">⚠️ لعبة خيالية من قصص الرول بلاي، مو تحقيق حقيقي.</p>
    </article></div>`;
    view.querySelectorAll('[data-op]').forEach(b => b.onclick = () => { if (z.done) return; choice = +b.dataset.op; draw(); });
    const h = $('dHint'); if (h) h.onclick = async () => { if (!detTok()) return detJoin(draw); try { const r = await post('det/hint', { token: detTok(), id: z.id }); z.hints = r.hints; z.used = r.used; draw(); } catch (e) { toast(e.message); } };
    const sd = $('dSend'); if (sd) sd.onclick = async () => {
      if (!detTok()) return detJoin(draw);
      if (!confirm('متأكد؟ ما تقدر تغيّر جوابك بعدين')) return;
      try { const r = await post('det/answer', { token: detTok(), id: z.id, choice }); z.done = { ok: r.ok, pts: r.pts }; z.answer = r.answer; z.explain = r.explain; z.mine = choice; draw();
        toast(r.ok ? `🎉 صح! +${r.pts} نقطة · رتبتك: ${r.me.rank.name}` : '❌ ما ضبطت هالمرة'); } catch (e) { toast(e.message); }
    };
  };
  draw();
}

// ---------- الملفات السوداء ----------
const BF_LV = ['', 'LEVEL 01', 'LEVEL 02', 'LEVEL 03', 'LEVEL 04', 'LEVEL 05'];
const bfFx = () => { try { return localStorage.getItem('bf_fx') !== 'off'; } catch { return true; } };
const ICO_LOCK = '<svg viewBox="0 0 24 24" class="bfi"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="16" r="1.4"/></svg>';
const ICO_OPEN = '<svg viewBox="0 0 24 24" class="bfi"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/></svg>';
const ICO_FP = '<svg viewBox="0 0 24 24" class="bffp"><path d="M12 4a7 7 0 0 0-7 7v2M19 13v-2a7 7 0 0 0-3.5-6M8 20c1-2 1.5-4 1.5-7a2.5 2.5 0 0 1 5 0c0 3-.5 5-1.5 7M12 13c0 3-.5 6-2 8M16.5 17c.3-1.3.5-2.6.5-4"/></svg>';
function bfType(el, text) { if (!bfFx()) { el.textContent = text; return; } let i = 0; const ch = '01#%&@$*'; const t = setInterval(() => { el.textContent = text.slice(0, i) + [...text.slice(i)].map(c => c === ' ' ? ' ' : ch[Math.random() * ch.length | 0]).join(''); if (++i > text.length) { clearInterval(t); el.textContent = text; } }, 28); }
async function pageBlack() {
  const d = await dget('bf');
  const m = d.me;
  view.innerHTML = `<div class="bfw ${bfFx() ? 'fx' : ''}"><div class="wrap">
    <section class="bfhead"><div class="bft">${ICO_FP}<div><h1 class="glitch" data-t="BLACK FILES">BLACK FILES</h1><p>الملفات السوداء · أرشيف البلدة السري</p></div></div><span class="bfcls">CLASSIFIED</span></section>
    <p class="bfnote">لعبة ألغاز: فك الشفرات عشان تفتح الملفات وترفع رتبتك. الملفات <b class="ok">«الموثّقة»</b> مبنية على مقاطع حقيقية من الأرشيف، والملفات <b class="fic">«الخيالية»</b> قصص من الموقع للتسلية. ما فيها أي معلومات عن اللاعبين الحقيقيين.</p>
    ${m ? `<div class="bfstats"><div><small>الرتبة</small><b>${esc(m.rank.name)}</b></div><div><small>النقاط</small><b>${nf.format(m.xp)}</b></div><div><small>الملفات المفتوحة</small><b>${nf.format(m.opened)}<i>/${nf.format(m.total)}</i></b></div><div><small>الأدلة</small><b>${nf.format(m.evidence)}<i>/${nf.format(m.evTotal)}</i></b></div>
      <div class="bfprog">${m.rank.next ? `<span>باقي ${nf.format(m.rank.next.at - m.xp)} نقطة لرتبة «${esc(m.rank.next.name)}»</span><em><s style="width:${Math.min(100, m.xp / m.rank.next.at * 100)}%"></s></em>` : '<span>👁️ وصلت أعلى رتبة: المجهول الأعظم</span>'}</div></div>`
      : `<div class="bfstats join"><p>أنت «مجهول». سوّ ملف عميل عشان تبدأ تفتح الملفات وتنحفظ نقاطك.</p><button class="bfbtn" id="bfJoin">سوّ ملف عميل</button></div>`}
    <h2 class="bfh">الملفات</h2>
    <div class="bffiles">${d.files.map(f => `<article class="bff ${f.open ? 'open' : f.blocked ? 'blocked' : 'avail'}" data-bf="${esc(f.id)}">
      <header>${f.open ? ICO_OPEN : ICO_LOCK}<div><small>${f.level === 5 ? 'BLACK FILE' : 'FILE'} — ${esc(f.no)} · ${BF_LV[f.level]}</small><h3>${esc(f.title)}</h3></div>
        <span class="bftag ${f.kind === 'خيالي' ? 'fic' : 'ok'}">${esc(f.kind)}</span></header>
      ${f.open ? `<a class="bfbtn ghost" href="/blackfiles/${esc(f.id)}" data-go>📂 افتح الملف</a>`
        : f.blocked ? `<p class="bfwhy">🔒 ${f.why.map(esc).join(' · ')}</p>`
        : `<p class="bfp">${esc(f.puzzle.prompt)}</p>${f.puzzle.cipher ? `<div class="bfc" dir="ltr" data-cipher="${esc(f.puzzle.cipher)}">${esc(f.puzzle.cipher)}</div>` : ''}
          <div class="bfhints">${f.puzzle.hints.map((h, i) => `<p>💡 ${i + 1}: ${esc(h)}</p>`).join('')}</div>
          <form class="bfform"><input name="a" autocomplete="off" placeholder="اكتب الجواب" dir="auto" maxlength="40"><button class="bfbtn">${ICO_LOCK} فك التشفير وفتح الملف</button></form>
          <p class="bfmsg"></p>${f.puzzle.hintsLeft ? `<button class="bflink" data-hint>عرض تلميح (${nf.format(f.puzzle.hintsLeft)} باقي · ينقص ٢٠٪ من النقاط)</button>` : ''}`}
      <footer><span>${esc(f.puzzle ? f.puzzle.typeName : f.open ? 'مفتوح' : 'مقفل')}</span><span>+${nf.format(f.reward)} نقطة</span><span>${esc(f.status)}</span></footer></article>`).join('')}</div>
    ${m ? `<h2 class="bfh">المهام السرية</h2>${d.missions.length ? `<div class="bfmis">${d.missions.map(x => `<div><b>${esc(x.title)}</b><small>تنتهي ${date(x.endsAt)} · +${nf.format(x.reward)} نقطة</small><em><s style="width:${x.progress / x.target * 100}%"></s></em><span>${nf.format(x.progress)} / ${nf.format(x.target)}</span>
      ${x.claimed ? '<i class="done">✔ أخذت المكافأة</i>' : x.done ? `<button class="bfbtn" data-claim="${esc(x.id)}">خذ المكافأة</button>` : ''}</div>`).join('')}</div>` : '<p class="bfnote">ما في مهام شغّالة الحين.</p>'}` : ''}
    <h2 class="bfh">حقيبة الأدلة</h2>
    <p class="bfnote">في رموز مخفية في صفحات الموقع (شكلها مثل <span dir="ltr">ABCD-12</span>). لما تلقى واحد، اكتبه هني أو في المحطة بأمر <span dir="ltr">scan</span>.</p>
    <form class="bfform" id="bfScan"><input name="c" dir="ltr" placeholder="XXXX-00" maxlength="20" autocomplete="off"><button class="bfbtn">فحص الرمز</button></form><p class="bfmsg" id="bfScanMsg"></p>
    <div id="bfEv"></div>
    <h2 class="bfh">المحطة <span dir="ltr">BLACK TERMINAL</span></h2>
    <div class="bfterm" id="bfTerm"><div class="out" id="bfOut"></div><form id="bfCmd"><span dir="ltr">agent@ghamida:~$</span><input id="bfIn" dir="ltr" autocomplete="off" spellcheck="false" maxlength="80"></form></div>
    <h2 class="bfh">الرتب</h2><div class="bfranks">${d.ranks.map((r, i) => `<span class="${m && m.rank.n === i + 1 ? 'on' : ''}">${i + 1}. ${esc(r.name)} <small>${nf.format(r.at)}+</small></span>`).join('')}</div>
    <p class="bfnote" style="margin-top:16px"><label><input type="checkbox" id="bfFxT" ${bfFx() ? 'checked' : ''}> المؤثرات الحركية</label></p>
  </div></div>`;
  view.querySelectorAll('.bfc').forEach(c => bfType(c, c.dataset.cipher));
  const j = $('bfJoin'); if (j) j.onclick = () => detJoin(pageBlack);
  $('bfFxT').onchange = e => { try { localStorage.setItem('bf_fx', e.target.checked ? 'on' : 'off'); } catch {} pageBlack(); };
  view.querySelectorAll('.bff.avail').forEach(card => {
    const id = card.dataset.bf, msg = card.querySelector('.bfmsg');
    card.querySelector('.bfform').onsubmit = async e => {
      e.preventDefault(); if (!detTok()) return detJoin(pageBlack);
      const a = e.target.a.value.trim(); if (!a) return;
      try { const r = await post('bf/decrypt', { token: detTok(), id, answer: a });
        if (r.ok) { card.classList.add('unlocking'); msg.className = 'bfmsg good'; msg.textContent = `✔ تم فك التشفير. +${r.pts} نقطة`; setTimeout(pageBlack, bfFx() ? 1100 : 200); }
        else { msg.className = 'bfmsg bad'; msg.textContent = `الرمز غير صحيح. باقي لك ${r.left} محاولات هالساعة.`; card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); }
      } catch (err) { msg.className = 'bfmsg bad'; msg.textContent = err.message; }
    };
    const hb = card.querySelector('[data-hint]'); if (hb) hb.onclick = async () => {
      if (!detTok()) return detJoin(pageBlack);
      try { const r = await post('bf/hint', { token: detTok(), id }); card.querySelector('.bfhints').innerHTML = r.hints.map((h, i) => `<p>💡 ${i + 1}: ${esc(h)}</p>`).join(''); hb.textContent = r.hintsLeft ? `عرض تلميح (${r.hintsLeft} باقي)` : ''; if (!r.hintsLeft) hb.remove(); } catch (err) { toast(err.message); }
    };
  });
  view.querySelectorAll('[data-claim]').forEach(b => b.onclick = async () => { try { const r = await post('bf/claim', { token: detTok(), id: b.dataset.claim }); toast(`+${r.pts} نقطة 🎖️`); pageBlack(); } catch (e) { toast(e.message); } });
  async function scan(code) {
    if (!detTok()) { detJoin(pageBlack); return 'سوّ ملف عميل أول'; }
    const r = await post('bf/scan', { token: detTok(), code });
    if (!r.ok) return '✖ الرمز غير معروف';
    if (r.already) return `• هذا الدليل عندك من قبل: ${r.title}`;
    return `✔ دليل جديد: ${r.title} (+${r.pts} نقطة)`;
  }
  $('bfScan').onsubmit = async e => { e.preventDefault(); const c = e.target.c.value.trim(); if (!c) return; try { const t = await scan(c); $('bfScanMsg').textContent = t; $('bfScanMsg').className = 'bfmsg ' + (t.startsWith('✔') ? 'good' : 'bad'); if (t.startsWith('✔')) setTimeout(pageBlack, 1200); } catch (err) { $('bfScanMsg').textContent = err.message; } };
  if (detTok()) dget('bf/evidence').then(ev => { $('bfEv').innerHTML = ev.length ? `<div class="bfev">${ev.map(e => `<div><b dir="ltr">${esc(e.code)}</b><span>${esc(e.title)}</span><small>${esc(e.text)}</small></div>`).join('')}</div>` : ''; }).catch(() => {});
  // ---- المحطة: أوامر محددة بس، كلها تنادي نفس واجهات السيرفر ----
  const out = $('bfOut'), print = (t, c = '') => { out.insertAdjacentHTML('beforeend', `<div class="${c}">${esc(t)}</div>`); out.scrollTop = out.scrollHeight; };
  const CMDS = {
    help: () => ['الأوامر المتاحة:', 'help      — عرض الأوامر', 'status    — حالتك', 'rank      — رتبتك', 'files     — الملفات المتاحة لك', 'open 001  — افتح ملف مفتوح', 'decrypt 001 الجواب — فك شفرة ملف', 'hint 001  — تلميح لملف', 'scan CODE — فحص رمز دليل', 'evidence  — أدلتك', 'missions  — المهام', 'archive كلمة — بحث في الأرشيف', 'clear     — تنظيف الشاشة'],
    status: async () => { const r = await dget('bf'); if (!r.me) return ['أنت «مجهول». سوّ ملف عميل من فوق.']; return [`العميل: ${r.me.name}`, `الرتبة: ${r.me.rank.name}`, `النقاط: ${r.me.xp}`, `الملفات: ${r.me.opened}/${r.me.total}`, `الأدلة: ${r.me.evidence}/${r.me.evTotal}`]; },
    rank: async () => { const r = await dget('bf'); return r.me ? [`${r.me.rank.n}. ${r.me.rank.name}`, r.me.rank.next ? `التالية: ${r.me.rank.next.name} عند ${r.me.rank.next.at} نقطة` : 'أعلى رتبة'] : ['مجهول']; },
    files: async () => { const r = await dget('bf'); return r.files.map(f => `[${f.open ? 'مفتوح' : f.blocked ? 'محظور' : 'مقفل'}] ${f.no} ${BF_LV[f.level]} — ${f.title}`); },
    open: async a => { const r = await dget('bf'); const f = r.files.find(x => x.no === a[0]); if (!f) return ['✖ رقم ملف غلط']; if (!f.open) return ['✖ الملف مقفل. استخدم decrypt']; history.pushState(null, '', '/blackfiles/' + f.id); render(); scrollTo(0, 0); return ['...يفتح الملف']; },
    decrypt: async a => { const r = await dget('bf'); const f = r.files.find(x => x.no === a[0]); if (!f) return ['✖ رقم ملف غلط']; if (!a[1]) return ['الطريقة: decrypt 001 الجواب'];
      if (!detTok()) return ['سوّ ملف عميل أول']; const x = await post('bf/decrypt', { token: detTok(), id: f.id, answer: a.slice(1).join(' ') });
      if (x.already) return ['• الملف مفتوح من قبل']; if (x.ok) { setTimeout(pageBlack, 1500); return [`✔ ACCESS GRANTED — +${x.pts} نقطة`]; } return [`✖ ACCESS DENIED — باقي ${x.left} محاولات`]; },
    hint: async a => { const r = await dget('bf'); const f = r.files.find(x => x.no === a[0]); if (!f) return ['✖ رقم ملف غلط']; if (!detTok()) return ['سوّ ملف عميل أول']; const x = await post('bf/hint', { token: detTok(), id: f.id }); return x.hints.map((h, i) => `💡 ${i + 1}: ${h}`); },
    scan: async a => a[0] ? [await scan(a[0])] : ['الطريقة: scan CODE'],
    evidence: async () => { if (!detTok()) return ['ما عندك أدلة']; const ev = await dget('bf/evidence'); return ev.length ? ev.map(e => `${e.code} — ${e.title}`) : ['الحقيبة فاضية']; },
    missions: async () => { const r = await dget('bf'); return r.missions.length ? r.missions.map(x => `${x.claimed ? '✔' : x.done ? '★' : '·'} ${x.title} (${x.progress}/${x.target}) +${x.reward}`) : ['ما في مهام']; },
    archive: async a => { if (!a.length) return ['الطريقة: archive كلمة']; const r = await get('search?q=' + encodeURIComponent(a.join(' '))); return r.total ? [`${r.total} نتيجة:`, ...r.clips.slice(0, 6).map(v => '▶ ' + v.title)] : ['ما في نتائج']; },
    clear: () => { out.innerHTML = ''; return []; },
  };
  print('GHAMIDA INTELLIGENCE DIVISION — اكتب help', 'dim');
  $('bfCmd').onsubmit = async e => {
    e.preventDefault(); const line = $('bfIn').value.trim(); $('bfIn').value = ''; if (!line) return;
    print('$ ' + line, 'me');
    const [cmd, ...args] = line.split(/\s+/), fn = CMDS[cmd.toLowerCase()];
    if (!fn) return print(`✖ أمر غير معروف: ${cmd.slice(0, 20)} — اكتب help`, 'bad');
    try { for (const l of await fn(args)) print(l); } catch (err) { print('✖ ' + err.message, 'bad'); }
  };
}
async function pageBlackFile(id) {
  const r = await fetch('/api/bf/f/' + id, { headers: { 'X-Det': detTok() } }), d = await r.json().catch(() => ({}));
  if (r.status === 403) { view.innerHTML = `<div class="bfw"><div class="wrap"><div class="bfdenied">${ICO_LOCK}<h1>ACCESS DENIED</h1><p>هالملف مقفل عليك. ارجع للملفات وفك شفرته أول.</p><a class="bfbtn" href="/blackfiles" data-go>الملفات</a></div></div></div>`; return; }
  if (!r.ok) throw new Error(d.error || 'صار خطأ');
  document.title = d.title + ' — الملفات السوداء';
  view.innerHTML = `<div class="bfw ${bfFx() ? 'fx' : ''}"><div class="wrap"><article class="bfdoc">
    <a class="more" href="/blackfiles" data-go>→ كل الملفات</a>
    <div class="bfstamp ${d.level >= 4 ? 'ts' : ''}">${d.level >= 4 ? 'TOP SECRET' : 'CLASSIFIED'}</div>
    <small class="bfno">${d.level === 5 ? 'BLACK FILE' : 'FILE'} — ${esc(d.no)} · ${BF_LV[d.level]} · ${esc(d.levelName)}</small>
    <h1>${esc(d.title)}</h1>
    <div class="bfmeta"><span class="bftag ${d.kind === 'خيالي' ? 'fic' : 'ok'}">${d.kind === 'خيالي' ? 'خيالي — قصة من الموقع' : 'موثّق — من مقاطع الأرشيف'}</span><span>الحالة: ${esc(d.status)}</span>${d.eventDate ? `<span>تاريخ الحدث: ${date(d.eventDate)}</span>` : ''}</div>
    <div class="bfbody">${esc(d.body).replace(/\n/g, '<br>')}</div>
    ${d.timeline.length ? `<h3>الخط الزمني</h3><ol class="bftl">${d.timeline.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}
    ${d.people.length ? `<h3>الشخصيات والجهات المرتبطة</h3><div class="cpeople big">${d.people.map(e => `<a href="/wiki/${esc(e.id)}" data-go>${esc(e.name)}</a>`).join('')}</div>` : ''}
    ${d.videos.length ? `<h3>الأدلة والمصادر الأصلية</h3><div class="row">${d.videos.map(v => card(v)).join('')}</div>` : ''}
    ${d.related.length ? `<h3>ملفات مرتبطة</h3><div class="cpeople big">${d.related.map(x => `<a href="/blackfiles/${esc(x.id)}" data-go>${esc(x.no)} — ${esc(x.title)}</a>`).join('')}</div>` : ''}
  </article></div></div>`;
}

// ---------- تابع شخصيتك ----------
const follows = () => { try { return JSON.parse(localStorage.getItem('mt_follow') || '[]'); } catch { return []; } };
const isFollow = id => follows().some(f => f.id === id);
async function syncFollows() {
  if (!notifOn()) return;
  try { const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (sub) await post('push/follows', { endpoint: sub.endpoint, follows: LS.get('mt_notif').follows === false ? [] : follows().map(f => f.id) }); } catch {}
}
// «نبّهني لما يبث»: قنوات كيك محفوظة في الجهاز وتنرسل للسيرفر
const liveF = () => { try { return JSON.parse(localStorage.getItem('mt_livef') || '[]'); } catch { return []; } };
async function syncLive() {
  if (!notifOn()) return;
  try { const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (sub) await post('push/live', { endpoint: sub.endpoint, live: liveF() }); } catch {}
}
const liveBtn = (slug, name) => { const on = liveF().includes(slug); return `<button class="pp-bell ${on ? 'on' : ''}" data-livef="${esc(slug)}" data-lname="${esc(name)}">🔔 ${on ? 'بننبهك لما يبث ✓' : 'نبّهني لما يبث'}</button>`; };
async function toggleLiveF(b) {
  const slug = b.dataset.livef, name = b.dataset.lname; let f = liveF();
  const on = !f.includes(slug);
  if (on && !notifOn()) { await toggleBell(); if (!notifOn()) return; }
  f = on ? [...f, slug] : f.filter(x => x !== slug);
  try { localStorage.setItem('mt_livef', JSON.stringify(f.slice(-80))); } catch {} syncSoon();
  b.outerHTML = liveBtn(slug, name);
  await syncLive(); await syncFollows();
  toast(on ? `تمام! أول ما يبدأ ${name} يبث يجيك تنبيه 🔴` : `وقّفنا تنبيهات ${name}`);
}
document.addEventListener('click', e => { const b = e.target.closest('[data-livef]'); if (b) { e.preventDefault(); toggleLiveF(b); } });
async function toggleFollow(b) {
  const id = b.dataset.follow, name = b.dataset.fname; let f = follows();
  const on = !f.some(x => x.id === id);
  f = on ? [...f, { id, name }] : f.filter(x => x.id !== id);
  try { localStorage.setItem('mt_follow', JSON.stringify(f.slice(-60))); } catch {} syncSoon();
  document.querySelectorAll(`[data-follow="${CSS.escape(id)}"]`).forEach(x => { x.classList.toggle('on', on); x.textContent = on ? '⭐ تتابعه' : '☆ تابع'; });
  if (!on) { syncFollows(); return toast('شلناه من متابعاتك'); }
  if (notifOn()) { await syncFollows(); return toast(`تمام! بننبهك أول ما ينزل مقطع عن ${name} 🎭`); }
  sheet(`<h3>⭐ صرت تتابع ${esc(name)}</h3><p class="hint">تبي يجيك تنبيه على جوالك أول ما ينزل مقطع جديد عنه؟</p>
    <button class="btn wide" id="fwBell" style="margin-top:10px">🔔 فعّل التنبيه</button>`);
  $('fwBell').onclick = async () => { $('sheet').hidden = true; await toggleBell(); await syncFollows(); };
}
document.addEventListener('click', e => { const b = e.target.closest('[data-follow]'); if (b) { e.preventDefault(); toggleFollow(b); } });
async function pageWatch() {
  const f = follows();
  if (!f.length) { view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">⭐ متابعاتي</span>${head('متابعاتي')}
    <div class="empty">للحين ما تتابع أحد. افتح أي شخصية أو عصابة في <a href="/wiki" data-go>الموسوعة</a> واضغط «☆ تابع»، وكل مقاطعها الجديدة بتطلع لك هني.</div></section></div>`; return; }
  const d = await get('watch?ids=' + f.map(x => x.id).join(','));
  let seen = 0; try { seen = +localStorage.getItem('mt_watch_seen') || 0; } catch {}
  const names = Object.fromEntries(d.ents.map(e => [e.id, e.name]));
  const fresh = seen ? d.items.filter(v => new Date(v.publishedAt) > seen).length : 0;
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">⭐ متابعاتي</span>${head('متابعاتي', fresh ? `🆕 ${nf.format(fresh)} مقطع جديد من آخر مرة دخلت` : 'كل جديد عن الشخصيات والعصابات اللي تتابعها')}
    <div class="wchips">${d.ents.map(e => `<span class="wchip"><a href="/wiki/${esc(e.id)}" data-go>${esc(e.name)} <small>${nf.format(e.count)}</small></a><button data-follow="${esc(e.id)}" data-fname="${esc(e.name)}" class="on" aria-label="إلغاء المتابعة">✕</button></span>`).join('')}</div>
    ${notifOn() ? '<p class="hint">🔔 التنبيه شغّال: بيجيك تنبيه أول ما ينزل مقطع جديد عنهم.</p>' : '<button class="btn ghost" id="wBell" style="margin:6px 0 14px">🔔 فعّل التنبيه عشان يجيك كل جديد</button>'}
    ${d.items.length ? `<div class="grid">${d.items.map(v => card(v).replace('<h4>', `${seen && new Date(v.publishedAt) > seen ? '<span class="newtag">جديد</span>' : ''}<h4>`).replace('</button>', `<div class="wents">${v.ents.map(id => esc(names[id] || '')).join(' · ')}</div></button>`)).join('')}</div>` : '<div class="empty">ما في مقاطع عنهم للحين</div>'}
  </section></div>`;
  const wb = $('wBell'); if (wb) wb.onclick = async () => { await toggleBell(); await syncFollows(); pageWatch(); };
  try { localStorage.setItem('mt_watch_seen', String(Date.now())); } catch {}
}

// ---------- ريلز ----------
let reelsMuted = true;
async function pageReels(first = '') {
  document.body.classList.add('reels-on');
  view.innerHTML = `<div class="reels" id="reels"><button class="mute" id="mute">${reelsMuted ? '🔇 اضغط للصوت' : '🔊 الصوت شغّال'}</button></div>`;
  const box = $('reels');
  let off = 0, total = Infinity, loading = false;
  const io = new IntersectionObserver(es => es.forEach(e => {
    const sl = e.target;
    if (e.isIntersecting && e.intersectionRatio > .6) activate(sl); else deactivate(sl);
  }), { root: box, threshold: [0, .6, 1] });
  function activate(sl) {
    if (sl.dataset.on) return; sl.dataset.on = '1';
    const id = sl.dataset.id; bdAdd('reels', id); histAdd({ id: 'k:' + id, title: sl.dataset.title, thumb: '/kclip/' + id + '.jpg', ch: 'ريلز' });
    sl.querySelector('.rv').innerHTML = `<video src="/kclip/${esc(id)}.mp4" poster="/kclip/${esc(id)}.jpg" playsinline autoplay loop preload="auto"${reelsMuted ? ' muted' : ''}></video>`;
    const v = sl.querySelector('video'); v.muted = reelsMuted;
    v.play().catch(() => { v.muted = true; reelsMuted = true; $('mute').textContent = '🔇 اضغط للصوت'; v.play().catch(() => {}); });
    v.onclick = () => v.paused ? v.play() : v.pause();
    if (+sl.dataset.i >= off - 3) more();
  }
  function deactivate(sl) { if (!sl.dataset.on) return; delete sl.dataset.on; sl.querySelector('.rv').innerHTML = `<img src="/kclip/${esc(sl.dataset.id)}.jpg" alt="">`; }
  $('mute').onclick = () => {
    reelsMuted = !reelsMuted; $('mute').textContent = reelsMuted ? '🔇 اضغط للصوت' : '🔊 الصوت شغّال';
    const v = box.querySelector('.reel[data-on] video'); if (v) { v.muted = reelsMuted; v.play().catch(() => {}); }
  };
  async function more() {
    if (loading || off >= total) return; loading = true;
    try {
      const d = await get('reels?offset=' + off + (first ? '&first=' + encodeURIComponent(first) : '')); total = d.total;
      for (const v of d.items) {
        const sl = document.createElement('section'); sl.className = 'reel';
        Object.assign(sl.dataset, { id: v.id, title: v.title, i: off++ });
        sl.innerHTML = `<div class="rv"><img src="/kclip/${esc(v.id)}.jpg" alt="" loading="lazy"></div>
          <div class="rinfo"><div class="rx rx-v" data-rx="r:${esc(v.id)}"></div><h3>${esc(v.title)}</h3><p>${v.auto ? '✂️ لحظة قوية · ' : ''}بث ${esc(v.name)} على كيك${v.by ? ' · كلب ' + esc(v.by) : ''} · ${ago(v.created)} · الحقوق لصاحب البث</p></div>
          <button class="rshare rsave${isSaved('k:' + v.id) ? ' on' : ''}" data-rsave aria-label="احفظ">🔖</button>
<button class="rshare" data-rshare aria-label="مشاركة"><svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg></button>`;
        box.append(sl); io.observe(sl);
      }
      rxLoad(box);
      if (!d.items.length && off === 0) box.innerHTML = '<div class="empty" style="margin:20px">الريلز تنسحب من كلبات كيك بروحها، أول ما ينسحب أول كلب بيطلع هني</div>';
    } finally { loading = false; }
  }
  await more();
}

// ---------- ملفات القضايا الغامضة ----------
const CST = { 'مفتوحة': 'open', 'مغلقة': 'closed', 'غامضة': 'mystery' };
const caseCard = c => `<a class="case" href="/cases/${esc(c.id)}" data-go>
  <div class="cthumb">${thumbOk(c.thumb) ? `<img src="${esc(c.thumb)}" alt="" loading="lazy">` : ''}<span class="cst ${CST[c.status] || ''}">${esc(c.status)}</span></div>
  <div class="cbody"><span class="cdate">ملف رقم ${esc(c.id.slice(0, 4).toUpperCase())} · ${date(c.date)}</span><h3>${esc(c.title)}</h3><p>${esc(c.summary)}${c.summary.length >= 160 ? '…' : ''}</p>
  <div class="cpeople">${c.people.slice(0, 4).map(e => `<span>${esc(e.name)}</span>`).join('')}</div></div></a>`;
async function pageCases() {
  const list = await get('cases');
  view.innerHTML = `<div class="wrap"><section class="sec cz"><span class="kicker">🗂️ ملفات القضايا</span>${head('ملفات القضايا الغامضة', 'جرائم وقضايا وأحداث صارت في ميستري تاون، كل قضية مع أدلتها ومقاطعها والشخصيات اللي ظهرت فيها')}
    ${list.length ? `<div class="cz-n"><b data-count="${list.length}">0</b><span>ملف مفتوح في الأرشيف</span></div><div class="cases">${list.map(caseCard).join('')}</div>` : '<div class="empty">للحين ما في قضايا موثّقة. أول ما تنضاف قضية بتطلع هني</div>'}</section></div>`;
  view.querySelectorAll('.case').forEach(e => e.classList.add('xrv')); reveal(); countUp();
}
async function pageCase(id) {
  const c = await get('cases/' + id);
  document.title = c.title + ' — ملفات القضايا';
  view.innerHTML = `<div class="wrap"><article class="casepage">
    <a class="more" href="/cases" data-go>→ كل القضايا</a>
    <div class="cfile"><span class="cdate">ملف رقم ${esc(c.id.slice(0, 4).toUpperCase())} · ${date(c.date)}</span><span class="cst ${CST[c.status] || ''}">${esc(c.status)}</span></div>
    <h1>${esc(c.title)}</h1>
    <div class="csum">${esc(c.summary).replace(/\n/g, '<br>')}</div>
    ${c.evidence.length ? `<h3>🔎 الأدلة</h3><ol class="cev">${c.evidence.map(e => `<li>${esc(e)}</li>`).join('')}</ol>` : ''}
    ${c.people.length ? `<h3>👥 الشخصيات المرتبطة</h3><div class="cpeople big">${c.people.map(e => `<a href="/wiki/${esc(e.id)}" data-go>${esc(e.name)}</a>`).join('')}</div>` : ''}
    <h3>🎬 المقاطع (من الأقدم للأحدث)</h3><div class="grid">${c.videos.map(v => card(v)).join('')}</div>
    <div class="acts" style="margin-top:18px"><button class="btn" id="csShare">مشاركة القضية</button></div>
  </article></div>`;
  $('csShare').onclick = () => share(c.title + ' — ملفات القضايا', '/cases/' + c.id);
}

// ---------- رادار البلدة ----------
const RT = { live: ['بث مباشر', 'red', 12], case: ['قضية', 'red', 720], news: ['خبر', 'orange', 336], clip: ['مقطع جديد', 'green', 168], vod: ['بث محفوظ', 'green', 168], kclip: ['كلب', 'yellow', 72] };
const RSEC = { live: [-90, 40], case: [-40, 40], news: [10, 40], clip: [60, 110], vod: [180, 40], kclip: [230, 40] };
let radarTimer = null;
async function pageRadar() {
  clearInterval(radarTimer);
  const F = { types: new Set(Object.keys(RT)), ent: '', hours: 168, sel: '' };
  let D = await get('radar');
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">📡 رادار البلدة</span>${head('رادار البلدة', 'كل نقطة شي حقيقي صار في ميستري: بث، مقطع، خبر، قضية. كل ما كانت أقرب للوسط كانت أحدث. اضغط على أي نقطة')}
    <div class="rdr-top"><span id="rdUpd"></span><span class="rdr-live" id="rdLive"></span></div>
    <div class="rdr-wrap"><div class="rdr" id="rdr"></div>
      <div class="rdr-side">
        <div class="rdr-box"><h3>فلترة</h3>
          <div class="rdr-chips" id="rdTypes"></div>
          <div class="rdr-row"><select id="rdEnt"><option value="">كل الشخصيات والعصابات</option></select>
          <select id="rdHrs"><option value="24">آخر ٢٤ ساعة</option><option value="72">آخر ٣ أيام</option><option value="168" selected>آخر ٧ أيام</option><option value="720">آخر ٣٠ يوم</option></select></div></div>
        <div class="rdr-box" id="rdPick" hidden></div>
        <div class="rdr-box"><h3>مؤشر النشاط <small>(مقاطع ميستري كل يوم، آخر ١٤ يوم)</small></h3><div class="rdr-act" id="rdAct"></div></div>
        <div class="rdr-box"><h3>الأكثر ظهوراً هالأسبوع</h3><div id="rdTop"></div></div>
      </div></div>
    <h3 class="rdr-h">كل اللي في الرادار</h3><div class="rdr-list" id="rdList"></div>
  </section></div>`;
  const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 16; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967295; };
  const vis = () => D.items.filter(i => F.types.has(i.type) && (!F.ent || i.ents.includes(F.ent)) && (Date.now() - new Date(i.t)) / 3600e3 <= Math.max(F.hours, i.type === 'live' ? 1e9 : 0));
  function pos(i) {
    const [a0, span] = RSEC[i.type], age = Math.max(0, (Date.now() - new Date(i.t)) / 3600e3), max = RT[i.type][2];
    const r = 34 + Math.min(1, Math.pow(age / max, 0.55)) * 150, a = (a0 + hash(i.id) * span) * Math.PI / 180;
    return [200 + r * Math.cos(a), 200 + r * Math.sin(a)];
  }
  function draw() {
    const list = vis();
    $('rdUpd').textContent = 'آخر تحديث: ' + new Date(D.at).toLocaleTimeString('ar', { hour: 'numeric', minute: '2-digit' });
    const nl = D.items.filter(i => i.type === 'live').length;
    $('rdLive').innerHTML = nl ? `🔴 ${nf.format(nl)} يبث الحين` : 'ما في أحد يبث الحين';
    const labels = Object.entries(RSEC).map(([t, [a0, sp]]) => { const a = (a0 + sp / 2) * Math.PI / 180; return `<text x="${200 + 196 * Math.cos(a)}" y="${200 + 196 * Math.sin(a)}" class="rl">${RT[t][0]}</text>`; }).join('');
    $('rdr').innerHTML = `<svg viewBox="-12 -12 424 424" class="rsvg">
      <defs><radialGradient id="rbg"><stop offset="0" stop-color="#1b0d05"/><stop offset="1" stop-color="#060403"/></radialGradient>
      <linearGradient id="rsw" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#10b981" stop-opacity="0"/><stop offset="1" stop-color="#10b981" stop-opacity=".35"/></linearGradient></defs>
      <circle cx="200" cy="200" r="190" fill="url(#rbg)" stroke="#10b98155"/>
      ${[150, 110, 70, 34].map(r => `<circle cx="200" cy="200" r="${r}" class="rr"/>`).join('')}
      <path d="M200 10V390M10 200H390" class="rr"/>
      ${Object.values(RSEC).map(([a0]) => { const a = a0 * Math.PI / 180; return `<path d="M200 200L${200 + 190 * Math.cos(a)} ${200 + 190 * Math.sin(a)}" class="rr d"/>`; }).join('')}
      <g class="sweep"><path d="M200 200L390 200A190 190 0 0 0 ${200 + 190 * Math.cos(-0.6)} ${200 + 190 * Math.sin(-0.6)}Z" fill="url(#rsw)"/><path d="M200 200L390 200" stroke="#34d399" stroke-width="2"/></g>
      ${labels}
      ${list.map(i => { const [x, y] = pos(i), r = 4.5 + Math.min(5, Math.log10((i.w || 0) + 10) - 1); return `<g class="rp ${RT[i.type][1]} ${F.sel === i.id ? 'on' : ''}" data-ri="${esc(i.id)}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="${(r + 7).toFixed(1)}" class="h"/><circle r="${r.toFixed(1)}" class="c"/></g>`; }).join('')}
      <circle cx="200" cy="200" r="5" fill="#10b981"/></svg>`;
    $('rdTypes').innerHTML = Object.entries(RT).map(([t, [n, c]]) => `<button class="rchip ${c} ${F.types.has(t) ? 'on' : ''}" data-rt="${t}"><i></i>${n} <b>${nf.format(D.items.filter(i => i.type === t).length)}</b></button>`).join('');
    const ids = [...new Set(D.items.flatMap(i => i.ents))];
    $('rdEnt').innerHTML = '<option value="">كل الشخصيات والعصابات</option>' + ids.map(id => `<option value="${esc(id)}" ${F.ent === id ? 'selected' : ''}>${esc(D.entNames[id] || id)}</option>`).join('');
    const mx = Math.max(1, ...D.activity.map(a => a.n));
    $('rdAct').innerHTML = D.activity.map(a => `<i style="height:${Math.max(4, a.n / mx * 100)}%" title="${esc(a.d)}: ${a.n}"><b>${a.n || ''}</b></i>`).join('');
    const bars = (arr) => { const m = Math.max(1, ...arr.map(e => e.n)); return arr.map(e => `<a class="rtop" href="/wiki/${esc(e.id)}" data-go><span>${esc(e.name)}</span><b>${nf.format(e.n)} مقطع</b><em><s style="width:${e.n / m * 100}%"></s></em></a>`).join(''); };
    $('rdTop').innerHTML = (D.chars.length || D.facs.length) ? `${D.chars.length ? '<h4>الشخصيات</h4>' + bars(D.chars) : ''}${D.facs.length ? '<h4>العصابات والجهات</h4>' + bars(D.facs) : ''}` : '<p class="sub">ما في مقاطع تذكر أسماء هالأسبوع</p>';
    $('rdList').innerHTML = list.length ? list.slice(0, 60).map(i => `<button class="ritem ${RT[i.type][1]}" data-ri="${esc(i.id)}"><i></i><span><b>${esc(i.title)}</b><small>${RT[i.type][0]} · ${esc(i.sub)} · ${ago(i.t)}</small></span></button>`).join('') : '<div class="empty">ما في شي بهالفلتر</div>';
  }
  function pick(id) {
    const i = D.items.find(x => x.id === id); if (!i) return; F.sel = id; draw();
    const b = $('rdPick'); b.hidden = false;
    b.innerHTML = `<span class="rchip ${RT[i.type][1]} on"><i></i>${RT[i.type][0]}</span><h3 style="margin:8px 0 4px">${esc(i.title)}</h3><p class="sub">${esc(i.sub)} · ${ago(i.t)}</p>
      ${i.ents.length ? `<div class="cpeople">${i.ents.map(e => `<a href="/wiki/${esc(e)}" data-go>${esc(D.entNames[e] || e)}</a>`).join('')}</div>` : ''}
      <button class="btn" id="rdGo" style="margin-top:10px">${i.type === 'live' || i.play ? '▶️ شغّل' : 'افتح'}</button>`;
    $('rdGo').onclick = () => { if (i.kick) playKick(i.kick, i.name); else if (i.play) { store.set(i.play.id, i.play); play(i.play.id); } else if (i.go) { history.pushState(null, '', i.go); render(); scrollTo(0, 0); } };
    if (innerWidth < 900) b.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  view.querySelector('.rdr-wrap').addEventListener('click', e => { const r = e.target.closest('[data-rt]'); if (r) { F.types.has(r.dataset.rt) ? F.types.delete(r.dataset.rt) : F.types.add(r.dataset.rt); if (!F.types.size) Object.keys(RT).forEach(t => F.types.add(t)); draw(); } });
  view.addEventListener('click', e => { const p = e.target.closest('[data-ri]'); if (p) pick(p.dataset.ri); });
  $('rdEnt').onchange = e => { F.ent = e.target.value; draw(); };
  $('rdHrs').onchange = e => { F.hours = +e.target.value; draw(); };
  draw();
  radarTimer = setInterval(async () => { if (location.pathname !== '/radar') return clearInterval(radarTimer); try { D = await get('radar'); draw(); } catch {} }, 60e3);
}

// ---------- شاشة متعددة ----------
async function pageMulti() {
  const list = await get('kick');
  const q = (new URLSearchParams(location.search).get('s') || '').split(',').filter(x => list.some(k => k.slug === x));
  let sel = q.length ? q.slice(0, 4) : list.filter(k => k.live).slice(0, 2).map(k => k.slug);
  if (!sel.length) sel = list.slice(0, 2).map(k => k.slug);
  let audio = sel[0];
  view.innerHTML = `<div class="wrap multi"><section class="sec">
    <span class="kicker">شاشة متعددة</span>${head('شوف أكثر من بث مع بعض', 'اختار لين ٤ ستريمرز. 🔴 يعني يبث الحين. اضغط 🔊 على البث اللي تبي تسمع صوته')}
    <div class="mpick" id="mpick"></div>
    <div class="mgrid" id="mgrid"></div>
  </section></div>`;
  const name = slug => (list.find(k => k.slug === slug) || {}).name || slug;
  function picks() {
    $('mpick').innerHTML = list.map(k => `<button class="mchip ${sel.includes(k.slug) ? 'on' : ''}" data-mpick="${esc(k.slug)}">${k.live ? '🔴 ' : ''}${esc(k.name)}${k.live && k.viewers ? ` <small>${nc.format(k.viewers)}</small>` : ''}</button>`).join('');
  }
  function frame(slug) { return `https://player.kick.com/${slug}?autoplay=true&muted=${slug === audio ? 'false' : 'true'}`; }
  function grid() {
    const g = $('mgrid'); g.dataset.n = sel.length;
    // نحافظ على البثوث الشغّالة وما نعيد تحميلها إلا اللي تغيّر صوته
    const have = new Map([...g.children].map(t => [t.dataset.slug, t]));
    for (const [slug, t] of have) if (!sel.includes(slug)) t.remove();
    sel.forEach((slug, i) => {
      let t = have.get(slug);
      if (!t) {
        t = document.createElement('div'); t.className = 'mtile'; t.dataset.slug = slug;
        t.innerHTML = `<iframe allow="autoplay; fullscreen; picture-in-picture" allowfullscreen title="بث ${esc(name(slug))}"></iframe>
          <div class="mbar"><b>${esc(name(slug))}</b><button data-maudio="${esc(slug)}"></button><button data-mclose="${esc(slug)}" aria-label="شيل">✕</button></div>`;
        g.append(t);
      }
      const want = frame(slug), ifr = t.querySelector('iframe');
      if (ifr.dataset.src !== want) { ifr.src = want; ifr.dataset.src = want; }
      t.querySelector('[data-maudio]').textContent = slug === audio ? '🔊' : '🔇';
      t.classList.toggle('loud', slug === audio);
      t.style.order = i;
    });
    if (!sel.length) g.innerHTML = '<div class="empty">اختار ستريمر من فوق</div>';
    history.replaceState(null, '', '/multi' + (sel.length ? '?s=' + sel.join(',') : ''));
  }
  $('mpick').onclick = e => {
    const b = e.target.closest('[data-mpick]'); if (!b) return;
    const s = b.dataset.mpick;
    if (sel.includes(s)) { sel = sel.filter(x => x !== s); if (audio === s) audio = sel[0]; }
    else { if (sel.length >= 4) return toast('أكثر شي ٤ بثوث مع بعض'); sel.push(s); if (!audio) audio = s; }
    if ($('mgrid').querySelector('.empty')) $('mgrid').innerHTML = '';
    picks(); grid();
  };
  $('mgrid').onclick = e => {
    const a = e.target.closest('[data-maudio]'); if (a) { audio = a.dataset.maudio; return grid(); }
    const c = e.target.closest('[data-mclose]'); if (c) { sel = sel.filter(x => x !== c.dataset.mclose); if (audio === c.dataset.mclose) audio = sel[0]; picks(); grid(); }
  };
  picks(); grid();
}

// ---------- المشغّل ----------
function play(id) {
  const v = store.get(id); if (!v || !/^[\w-]{11}$/.test(id)) return;
  noCut();
  $('pFrame').innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="${esc(v.title)}"></iframe>`;
  $('pTitle').textContent = v.title; setShare(v.title, '/v/' + id);
  $('pMeta').textContent = [v.channelTitle, v.views ? nc.format(v.views) + ' مشاهدة' : '', v.publishedAt ? date(v.publishedAt) : ''].filter(Boolean).join(' · ');
  $('player').hidden = false; document.body.style.overflow = 'hidden';
  const it = { id, title: v.title, thumb: v.thumb, ch: v.channelTitle || '' }; histAdd(it); saveBtn($('pSave'), it);
}
function closePlayer() { $('player').hidden = true; $('pFrame').innerHTML = ''; document.body.style.overflow = ''; noCut(); }

// ---------- قص لقطة ----------
let cutVod = null, cut = { s: null, e: null }, cutPoll = null;
function noCut() { cutVod = null; $('pCut').hidden = true; $('pCut').classList.remove('on'); $('cutBox').hidden = true; $('cutBox').innerHTML = ''; clearTimeout(cutPoll); }
const vid = () => $('pVid');
const tfmt = x => x == null ? '—' : dur(Math.floor(x)) || '0:00';
$('pCut').onclick = () => {
  const box = $('cutBox');
  if (!box.hidden) { box.hidden = true; $('pCut').classList.remove('on'); return; }
  const v = vid(); const now = v ? v.currentTime : 0;
  cut = { s: now, e: now + 30 };
  if (v && v.duration && cut.e > v.duration) cut.e = v.duration;
  $('pCut').classList.add('on'); box.hidden = false; cutForm();
};
function cutForm() {
  $('cutBox').innerHTML = `<p class="hint">شغّل البث، ولما توصل للحظة اللي تبيها اضغط «من هني». تقدر تعدّل بالثواني، وأطول لقطة دقيقة ونص.</p>
    <div class="crow"><span class="lbl">البداية</span><span class="t" id="cS"></span><button class="cb" data-cadj="s,-5">−٥</button><button class="cb" data-cadj="s,-1">−١</button><button class="cb" data-cadj="s,1">+١</button><button class="cb" data-cadj="s,5">+٥</button><button class="cb set" data-cset="s">من هني</button></div>
    <div class="crow"><span class="lbl">النهاية</span><span class="t" id="cE"></span><button class="cb" data-cadj="e,-5">−٥</button><button class="cb" data-cadj="e,-1">−١</button><button class="cb" data-cadj="e,1">+١</button><button class="cb" data-cadj="e,5">+٥</button><button class="cb set" data-cset="e">لين هني</button></div>
    <div class="clen" id="cL"></div>
    <input id="cT" maxlength="80" placeholder="عنوان اللقطة (اختياري)">
    <div class="acts"><button class="btn ghost" data-cprev>▶️ جرّب اللقطة</button><button class="btn" data-cgo>✂️ قص اللقطة</button></div>`;
  cutShow();
}
function cutShow() {
  const v = vid(), max = v && v.duration ? v.duration : Infinity;
  cut.s = Math.max(0, Math.min(cut.s, max)); cut.e = Math.max(0, Math.min(cut.e, max));
  $('cS').textContent = tfmt(cut.s); $('cE').textContent = tfmt(cut.e);
  const L = Math.round(cut.e - cut.s), ok = L >= 5 && L <= 90;
  $('cL').className = 'clen' + (ok ? '' : ' bad');
  $('cL').innerHTML = `طول اللقطة: <b>${L > 0 ? nf.format(L) + ' ثانية' : '—'}</b>${ok ? '' : L > 90 ? ' (أطول شي ٩٠ ثانية)' : ' (أقل شي ٥ ثواني)'}`;
}
let prevStop = null;
$('cutBox').addEventListener('click', async e => {
  const v = vid();
  const adj = e.target.closest('[data-cadj]');
  if (adj) { const [k, d] = adj.dataset.cadj.split(','); cut[k] += +d; return cutShow(); }
  const set = e.target.closest('[data-cset]');
  if (set && v) { cut[set.dataset.cset] = v.currentTime; if (set.dataset.cset === 's' && cut.e <= cut.s) cut.e = cut.s + 30; return cutShow(); }
  if (e.target.closest('[data-cprev]') && v) {
    v.currentTime = cut.s; v.play().catch(() => {});
    clearInterval(prevStop); prevStop = setInterval(() => { if (v.currentTime >= cut.e) { v.pause(); clearInterval(prevStop); } }, 200);
    return;
  }
  const go = e.target.closest('[data-cgo]');
  if (go && cutVod) {
    const L = cut.e - cut.s; if (L < 5 || L > 90) return toast(L > 90 ? 'أطول لقطة ٩٠ ثانية' : 'اللقطة لازم ٥ ثواني أو أكثر');
    go.disabled = true;
    try {
      const r = await post('clip', { uuid: cutVod.uuid, start: cut.s, end: cut.e, title: $('cT').value });
      v && v.pause(); cutWait(r.id);
    } catch (err) { go.disabled = false; toast(err.message); }
  }
});
async function cutWait(id) {
  const box = $('cutBox');
  box.innerHTML = '<p class="hint">جاري قص اللقطة… ثواني وتجهز</p><div class="cbar"><i></i></div>';
  let c; try { c = await get('clip/' + id); } catch { c = null; }
  if (!c || c.status === 'failed') { box.innerHTML = '<p class="hint">ما قدرنا نقص اللقطة، جرّب مرة ثانية</p><div class="acts"><button class="btn ghost" data-cagain>رجوع</button></div>'; box.querySelector('[data-cagain]').onclick = cutForm; return; }
  if (c.status !== 'ready') { cutPoll = setTimeout(() => cutWait(id), 2500); return; }
  box.innerHTML = `<p class="hint">✅ جهزت اللقطة!</p><div class="acts"><a class="btn" href="/c/${esc(id)}" data-go>شوف اللقطة</a><button class="btn ghost" data-cshare>مشاركة</button><button class="btn ghost" data-cagain>قص لقطة ثانية</button></div>`;
  box.querySelector('[data-cshare]').onclick = () => share(c.title, '/c/' + id);
  box.querySelector('[data-cagain]').onclick = cutForm;
  box.querySelector('[data-go]').addEventListener('click', closePlayer);
}

// ---------- صفحة اللقطة ----------
async function pageClip(id) {
  let c = await get('clip/' + id + '?view=1');
  if (c.status !== 'ready') {
    view.innerHTML = `<div class="wrap"><div class="clipview"><p class="hint">اللقطة تنقص الحين… ثواني وتطلع</p><div class="cbar"><i></i></div></div></div>`;
    for (let i = 0; i < 40 && c.status !== 'ready' && c.status !== 'failed'; i++) { await new Promise(r => setTimeout(r, 2500)); if (location.pathname !== '/c/' + id) return; c = await get('clip/' + id); }
    if (c.status !== 'ready') throw new Error('ما قدرنا نجهز اللقطة');
  }
  document.title = c.title + ' — البلدة الغامضة';
  const more = (await get('clips').catch(() => [])).filter(x => x.id !== c.id);
  view.innerHTML = `<div class="wrap"><div class="clipview">
    <video controls playsinline autoplay poster="/clipf/${esc(c.id)}.jpg" src="/clipf/${esc(c.id)}.mp4"></video>
    <h1>${esc(c.title)}</h1>
    <p class="m">لقطة من بث ${esc(c.name)} على كيك (kick.com/${esc(c.slug)}) · الحقوق لصاحب البث · ${nf.format(c.views)} مشاهدة</p>
    <div class="acts"><button class="btn" id="clShare">مشاركة</button><button class="btn ghost" id="clFull">شوف البث كامل من هالمكان</button></div>
  </div>
  ${more.length ? `<section class="sec">${head('لقطات ثانية', '', ['/clips', 'كل اللقطات'])}<div class="row">${more.slice(0, 12).map(clipCard).join('')}</div></section>` : ''}</div>`;
  $('clShare').onclick = () => share(c.title, '/c/' + c.id);
  $('clFull').onclick = () => { view.querySelector('video').pause(); playVod({ dataset: { vod: c.uuid, vname: c.name, vtitle: c.vodTitle, vdate: c.created, vslug: c.slug } }, c.start); };
}
async function pageClips() {
  const list = await get('clips');
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">✂️ لقطات</span>${head('لقطات قصّها الجمهور', 'افتح أي بث في «أرشيف كيك» واضغط «✂️ قص لقطة» وتقص أحلى لحظة')}
    ${list.length ? `<div class="grid" id="clGrid">${list.map(clipCard).join('')}</div>${list.length >= 24 ? '<p style="text-align:center"><button class="btn ghost" id="clMore">المزيد</button></p>' : ''}` : '<div class="empty">للحين ما أحد قص لقطة. افتح بث من <a href="/kick" data-go>أرشيف كيك</a> وكن أول واحد</div>'}</section></div>`;
  let off = list.length;
  const m = $('clMore'); if (m) m.onclick = async () => { const n = await get('clips?offset=' + off); off += n.length; $('clGrid').insertAdjacentHTML('beforeend', n.map(clipCard).join('')); if (n.length < 24) m.remove(); };
}
$('pClose').onclick = closePlayer;
$('player').onclick = e => { if (e.target === $('player')) closePlayer(); };
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('player').hidden) closePlayer(); });

// ---------- التنقل ----------
const routes = [
  [/^\/enter$/, 'home', async () => { await pageHome(); openTour(); }, 'عالم البلدة الغامضة'],
  [/^\/$/, 'home', pageHome, 'البلدة الغامضة — أرشيف معجبين لسيرفر ميستري تاون'],
  [/^\/wiki$/, 'wiki', pageWiki, 'موسوعة ميستري تاون'],
  [/^\/wiki\/year\/(\d{4})$/, 'wiki', pageYear],
  [/^\/wiki\/([cf]\d+)$/, 'wiki', pageEntity],
  [/^\/sections$/, 'more', pageSections, 'كل الأقسام — البلدة الغامضة'],
  [/^\/play$/, 'play', pagePlay, 'العب — البلدة الغامضة'],
  [/^\/dostour$/, 'dostour', pageDostour, 'دستور العدل — البلدة الغامضة'],
  [/^\/sectors$/, 'more', pageSectors, 'مباشر القطاعات — البلدة الغامضة'],
  [/^\/p\/([a-z0-9_-]{2,40})$/, 'more', pagePerson],
  [/^\/puzzle$/, 'play', pagePuzzle, 'لغز اليوم — البلدة الغامضة'],
  [/^\/history\/([cf]\d{1,5}|p-[a-z0-9_-]{2,40})$/, 'wiki', pageHistory, 'السجل التاريخي — البلدة الغامضة'],
  [/^\/privacy$/, 'home', pagePrivacy, 'سياسة الخصوصية — البلدة الغامضة'],
  [/^\/terms$/, 'home', pageTerms, 'شروط الاستخدام — البلدة الغامضة'],
  [/^\/studio$/, 'wiki', pageStudio, 'استوديو التصاميم — البلدة الغامضة'],
  [/^\/me$/, 'wiki', pageMe, 'بلدتي — البلدة الغامضة'],
  [/^\/influence$/, 'wiki', pageInfluence, 'مؤشر النفوذ — البلدة الغامضة'],
  [/^\/influence\/([cf]\d+|p-[a-z0-9_-]{2,40})$/, 'wiki', pageInfluenceOne, 'مؤشر النفوذ — البلدة الغامضة'],
  [/^\/theme$/, 'more', pageTheme, 'لون قطاعك — البلدة الغامضة'],
  [/^\/id$/, 'more', pageId, 'هوية مواطن — البلدة الغامضة'],
  [/^\/match$/, 'more', pageMatch, 'وين مكانك في البلدة؟ — البلدة الغامضة'],
  [/^\/badges$/, 'more', pageBadges, 'شاراتي — البلدة الغامضة'],
  [/^\/invite$/, 'more', pageInvite, 'ادعُ ربعك — البلدة الغامضة'],
  [/^\/quiz$/, 'play', pageQuiz, 'تحدّي ميستري تاون'],
  [/^\/world$/, 'wiki', pageWorld, 'Mystery World — عالم البلدة الغامضة'],
  [/^\/now$/, 'news', pageNow, 'يحدث الآن — البلدة الغامضة'],
  [/^\/live$/, 'live', pageLive, 'مباشر ميستري تاون'],
  [/^\/news$/, 'news', pageNews, 'أخبار ميستري تاون'],
  [/^\/news\/([\w-]+)$/, 'news', pageArticle],
  [/^\/reels$/, 'reels', pageReels, 'ريلز ميستري — البلدة الغامضة'],
  [/^\/r\/([\w-]{6,64})$/, 'reels', pageReels, 'ريلز ميستري — البلدة الغامضة'],
  [/^\/v\/([\w-]{11})$/, 'home', async id => { await pageHome(); try { const v = await get('video/' + id); store.set(v.id, v); play(v.id); } catch {} }],
  [/^\/k\/([0-9a-f-]{36})$/, 'live', pageVod, 'بث محفوظ — البلدة الغامضة'],
  [/^\/observatory$/, 'wiki', pageObservatory, 'المرصد الإعلامي — البلدة الغامضة'],
  [/^\/streams$/, 'live', pageStreams, 'أرشيف البثوث — البلدة الغامضة'],
  [/^\/blackfiles$/, 'play', pageBlack, 'الملفات السوداء — البلدة الغامضة'],
  [/^\/blackfiles\/(b[a-f0-9]{8})$/, 'play', pageBlackFile, 'الملفات السوداء — البلدة الغامضة'],
  [/^\/detective$/, 'play', pageDetective, 'لعبة المحققين — البلدة الغامضة'],
  [/^\/detective\/(z[a-f0-9]{8})$/, 'play', pageDetCase, 'لعبة المحققين — البلدة الغامضة'],
  [/^\/memory$/, 'more', pageMemory, 'ذاكرة البلدة — البلدة الغامضة'],
  [/^\/search$/, 'more', pageSearch, 'البحث — البلدة الغامضة'],
  [/^\/watch$/, 'wiki', pageWatch, 'متابعاتي — البلدة الغامضة'],
  [/^\/radar$/, 'more', pageRadar, 'رادار البلدة — البلدة الغامضة'],
  [/^\/cases$/, 'more', pageCases, 'ملفات القضايا الغامضة — البلدة الغامضة'],
  [/^\/cases\/([a-f0-9]{8})$/, 'more', pageCase, 'ملفات القضايا — البلدة الغامضة'],
  [/^\/multi$/, 'live', pageMulti, 'شاشة متعددة — البلدة الغامضة'],
  [/^\/kick$/, 'live', pageKick, 'أرشيف بثوث كيك — البلدة الغامضة'],
  [/^\/versus$/, 'more', pageVersus, 'مواجهات ميستري تاون'],
  [/^\/timeline$/, 'more', pageTimeline, 'الخط الزمني لميستري تاون'],
  [/^\/tools$/, 'more', pageTools, 'أدوات البلدة — FiveM وكيك وكاشف التسريب'],
  [/^\/tools\/fivem$/, 'more', pageToolFivem, 'فحص سيرفر FiveM وأكبر السيرفرات العربية — البلدة الغامضة'],
  [/^\/tools\/kick$/, 'more', pageToolKick, 'إحصائيات ستريمر كيك — البلدة الغامضة'],
  [/^\/tools\/kick-live$/, 'live', pageToolKickLive, 'العرب اللي يبثون الحين في كيك — البلدة الغامضة'],
  [/^\/tools\/top$/, 'more', pageToolTop, 'ترتيب الستريمرز العرب في كيك هالأسبوع — البلدة الغامضة'],
  [/^\/tools\/cut$/, 'more', pageToolCut, 'قص مقاطع البثوث من كيك — البلدة الغامضة'],
  [/^\/tools\/link$/, 'more', pageToolLink, 'فحص الروابط المشبوهة — البلدة الغامضة'],
  [/^\/today$/, 'wiki', pageToday, 'هذا اليوم في ميستري — البلدة الغامضة'],
  [/^\/tools\/vs$/, 'more', pageToolVs, 'قارن بين ستريمرين في كيك — البلدة الغامضة'],
  [/^\/tools\/rp$/, 'more', pageToolRp, 'مولّد شخصية RP — البلدة الغامضة'],
  [/^\/tools\/leak$/, 'more', pageToolLeak, 'كاشف التسريب: هل إيميلك مسرّب؟ — البلدة الغامضة'],
];
async function render() {
  try { window.mtCleanup?.(); } catch {} window.mtCleanup = null;
  const p = location.pathname.replace(/\/+$/, '') || '/';
  const r = routes.find(x => x[0].test(p)) || routes[0];
  navMark(p); window.menuClose?.();
  if (r[3]) document.title = r[3];
  document.body.classList.remove('reels-on', 'book-on'); if (window.bookOff) bookOff();
  loading();
  hit({ p, ref: firstHit ? document.referrer : '' }); firstHit = false;
  try { await r[2](...(p.match(r[0]) || []).slice(1)); } catch (e) { fail(e); }
  loaded();
  try { seoSync(); offlineBar(); } catch {}
  // دخول ناعم للصفحة
  view.classList.remove('pgin'); void view.offsetWidth; view.classList.add('pgin');
  // رموز أدلة مخفية للعبة الملفات السوداء
  const CLUE = { '/sectors': 'ECHO-19', '/dostour': 'DUSK-07', '/detective': 'RAVEN-33', '/blackfiles': 'NIGHT-52', '/search': 'ORBIT-88' }[p];
  if (CLUE && view.firstElementChild) view.insertAdjacentHTML('beforeend', `<p class="hidclue" dir="ltr">⌁ ${CLUE}</p>`);
  rxLoad(view); bdTrack(p);
}
// زر الدعم (يطلع إذا صاحب الموقع حط رابط Ko-fi في اللوحة)
fetch('/api/support').then(r => r.json()).then(d => { if (/^https:\/\/(www\.)?ko-fi\.com\//.test(d.url || '')) { const b = $('supBtn'); b.href = d.url; b.hidden = false; } }).catch(() => {});
// إحصائيات الزوار (لصاحب الموقع بس)
let firstHit = true;
function hit(b) { try { fetch('/api/hit', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MT': '1' }, body: JSON.stringify(b), keepalive: true }).catch(() => {}); } catch {} }
setInterval(() => { if (document.visibilityState === 'visible') hit({ ping: 1 }); }, 60e3);
document.addEventListener('click', e => {
  const pl = e.target.closest('[data-play]'); if (pl) { e.preventDefault(); return play(pl.dataset.play); }
  if (e.target.closest('[data-bell]')) { e.preventDefault(); return toggleBell(); }
  const rv = e.target.closest('[data-rsave]'); if (rv) { const sl = rv.closest('.reel'); rv.classList.toggle('on', toggleSave({ id: 'k:' + sl.dataset.id, title: sl.dataset.title, thumb: '/kclip/' + sl.dataset.id + '.jpg', ch: 'ريلز' })); return; }
  const rs = e.target.closest('[data-rshare]'); if (rs) { const sl = rs.closest('.reel'); return share(sl.dataset.title, '/r/' + sl.dataset.id); }
  const vb = e.target.closest('[data-vod]'); if (vb) { e.preventDefault(); if (vb.classList.contains('card')) { history.pushState(null, '', '/k/' + vb.dataset.vod); return render(); } return playVod(vb); }
  const kb = e.target.closest('[data-kick]'); if (kb) { e.preventDefault(); return playKick(kb.dataset.kick, kb.dataset.kname); }
  const a = e.target.closest('a[data-go]');
  if (a && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    if (a.getAttribute('href') !== location.pathname) history.pushState(null, '', a.getAttribute('href'));
    window.scrollTo({ top: 0 }); render();
  }
});
addEventListener('popstate', render);

// ---------- لغز اليوم (سؤال واحد كل يوم + سلسلة أيام) ----------
const PZK = 'mt_pz';
const pzLoad = () => { try { return JSON.parse(localStorage.getItem(PZK)) || {}; } catch { return {}; } };
const pzSave = v => { try { localStorage.setItem(PZK, JSON.stringify(v)); } catch {} };
const dayAdd = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
function pzStreak(st, day) { return st.last === day || st.last === dayAdd(day, -1) ? st.streak || 0 : 0; }
function pzLeft() { // الوقت الباقي لين لغز بكرة (نص الليل بتوقيت الإمارات)
  const n = Date.now() + 4 * 3600e3, m = 864e5 - n % 864e5, h = Math.floor(m / 3600e3), mm = Math.floor(m % 3600e3 / 60e3);
  return h ? `${nf.format(h)} ساعة و${nf.format(mm)} دقيقة` : `${nf.format(mm)} دقيقة`;
}
async function puzzleBox(box, compact) {
  if (!box) return;
  let q; try { q = await get('puzzle'); } catch { box.remove(); return; }
  if (q.none) { box.remove(); return; }
  const st = pzLoad(), mine = (st.days || {})[q.day];
  const streak = pzStreak(st, q.day);
  const flame = n => `<span class="pz-fl${n ? '' : ' off'}">🔥 ${nf.format(n)}</span>`;
  const draw = res => {
    const done = res || mine;
    box.innerHTML = `<div class="pz${done ? ' done' : ''}">
      <div class="pz-h"><div><span>🧩 لغز اليوم</span><small>${esc(q.kind)}</small></div>${flame(pzStreak(pzLoad(), q.day))}</div>
      ${q.img ? `<img class="pz-img" src="${esc(thumbOk(q.img))}" alt="">` : ''}
      <h3>${esc(q.q)}</h3>${q.sub ? `<p class="pz-sub">${esc(q.sub)}</p>` : ''}
      <div class="pz-o">${q.opts.map((o, i) => {
        const cls = done ? (i === done.a ? 'ok' : i === done.i ? 'no' : 'dim') : '';
        return `<button data-pz="${i}" class="${cls}"${done ? ' disabled' : ''}>${esc(o)}</button>`; }).join('')}</div>
      ${done ? `<div class="pz-r"><b>${done.ok ? '✅ صح عليك!' : '❌ غلط، الجواب الصح مظلل بالأخضر'}</b>
        <p>${done.plays >= 5 ? `${nf.format(done.pct)}٪ من ${nf.format(done.plays)} شخص جاوبوا صح اليوم` : 'من أوائل اللي جاوبوا اليوم 👏'}</p>
        <p class="pz-n">سلسلتك ${flame(pzStreak(pzLoad(), q.day))} · لغز جديد بعد ${pzLeft()}</p>
        <div class="pz-b"><button class="btn" data-pzshare>شارك سلسلتك</button>${done.more ? `<a class="btn ghost" href="${esc(done.more)}" data-go>اعرف أكثر</a>` : ''}${compact ? '' : ''}</div></div>`
      : `<p class="pz-n">${streak ? `لا تخسر سلسلتك 🔥 ${nf.format(streak)}، جاوب اليوم` : 'جاوب كل يوم وكبّر سلسلتك 🔥'}${q.plays >= 5 ? ` · ${nf.format(q.plays)} شخص جاوبوا اليوم` : ''}</p>`}
    </div>`;
  };
  draw();
  box.onclick = async e => {
    if (e.target.closest('[data-pzshare]')) {
      const s2 = pzLoad(), n = pzStreak(s2, q.day), d = (s2.days || {})[q.day];
      const text = `🧩 لغز البلدة الغامضة اليوم: ${d && d.ok ? '✅' : '❌'}\nسلسلتي 🔥 ${n} ${n === 1 ? 'يوم' : 'أيام'}\nتقدر تحله؟`;
      const url = location.origin + '/puzzle';
      if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (er) { if (er.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(text + '\n' + url); toast('انسخ، الصقه وين ما تبي'); } catch {}
      return;
    }
    const b = e.target.closest('[data-pz]'); if (!b || b.disabled) return;
    box.querySelectorAll('[data-pz]').forEach(x => x.disabled = true); b.classList.add('pick');
    let r; try { r = await post('puzzle', { i: +b.dataset.pz }); } catch (er) { toast(er.message); box.querySelectorAll('[data-pz]').forEach(x => x.disabled = false); return; }
    if (r.team?.pts) setTimeout(() => toast(`🏴 +${r.team.pts} نقاط لفريقك`), 900); else if (r.team?.note) setTimeout(() => toast(r.team.note), 900);
    const s2 = pzLoad(); s2.days ||= {};
    if (!s2.days[q.day]) {
      s2.streak = s2.last === dayAdd(q.day, -1) ? (s2.streak || 0) + 1 : s2.last === q.day ? s2.streak || 1 : 1;
      s2.best = Math.max(s2.best || 0, s2.streak); s2.last = q.day;
    }
    s2.days[q.day] = { i: +b.dataset.pz, a: r.a, ok: r.correct, pct: r.pct, plays: r.plays, more: r.more };
    for (const k of Object.keys(s2.days)) if (k < dayAdd(q.day, -40)) delete s2.days[k];
    pzSave(s2); draw(s2.days[q.day]); bdCheck();
    if (r.correct && navigator.vibrate) navigator.vibrate(30);
  };
}
async function pagePuzzle() {
  const st = pzLoad();
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🧩 كل يوم</span>${head('لغز اليوم', 'سؤال واحد كل يوم من أحداث البلدة الحقيقية: القطاعات، دستور العدل، وأرشيف المقاطع')}
    <div id="pzPage"></div>
    <div class="pz-how"><h3>كيف تشتغل السلسلة 🔥</h3><p>كل يوم تجاوب فيه تزيد سلسلتك يوم. إذا فوّت يوم، ترجع من الصفر. اللغز يتغير كل يوم الساعة ١٢ الليل بتوقيت الإمارات.</p>
    ${st.best ? `<p>أطول سلسلة وصلت لها: <b>🔥 ${nf.format(st.best)}</b></p>` : ''}</div></section></div>`;
  await puzzleBox($('pzPage'));
}

// ---------- جديد من آخر زيارة ----------
const cntAr = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : `${nf.format(n)} ${n <= 10 ? few : many}`;
async function sinceCard() {
  const box = $('since'); if (!box) return;
  let prev = +sessionStorage.getItem('mt_seen_s');
  if (!prev) {
    prev = +localStorage.getItem('mt_seen') || 0;
    try { sessionStorage.setItem('mt_seen_s', String(prev || -1)); localStorage.setItem('mt_seen', String(Date.now())); } catch {}
  }
  if (!(prev > 0) || Date.now() - prev < 30 * 60e3 || Date.now() - prev > 55 * 864e5 || sessionStorage.getItem('mt_seen_x')) return;
  let r; try { r = await get('since?t=' + prev); } catch { return; }
  const rows = [];
  if (r.news) rows.push(`<li><span>📰</span><div><b>${cntAr(r.news, 'خبر جديد', 'خبرين جداد', 'أخبار جديدة', 'خبر جديد')}</b>${r.newsTop.map(n => `<a href="/news/${esc(n.id)}" data-go>${esc(n.title)}</a>`).join('')}</div></li>`);
  if (r.reels) rows.push(`<li><span>🎬</span><div><b>${cntAr(r.reels, 'لقطة جديدة', 'لقطتين جداد', 'لقطات جديدة', 'لقطة جديدة')} في الريلز</b>${r.auto ? `<small>منها ${nf.format(r.auto)} لحظة قوية ✂️</small>` : ''}<a href="/reels" data-go>شوفها ‹</a></div></li>`);
  if (r.streams.length) rows.push(`<li><span>🔴</span><div><b>${nf.format(r.streamsTotal)} بث ميستري من ${nf.format(r.streamers)} ستريمر</b>${r.streams.map(x => `<a href="/p/${esc(x.slug)}" data-go>${esc(x.name)} بث ${x.n === 1 ? 'مرة' : x.n === 2 ? 'مرتين' : nf.format(x.n) + ' مرات'}</a>`).join('')}</div></li>`);
  if (!rows.length) return;
  box.innerHTML = `<section class="since"><div class="since-h"><b>✨ من آخر زيارة لك</b><small>${ago(prev)}</small><button aria-label="إخفاء" data-sx>✕</button></div><ul>${rows.join('')}</ul></section>`;
  box.querySelector('[data-sx]').onclick = () => { try { sessionStorage.setItem('mt_seen_x', '1'); } catch {} box.innerHTML = ''; };
}

// ---------- عالم البلدة: تجربة الدخول (ملف tour.js يتحمّل بس لما نحتاجه) ----------
function loadTour() {
  if (window.MTTour) return Promise.resolve(window.MTTour);
  return new Promise((ok, bad) => { const sc = document.createElement('script'); sc.src = '/tour.js?v=3'; sc.onload = () => ok(window.MTTour); sc.onerror = bad; document.head.appendChild(sc); });
}
window.MTGo = p => { history.pushState(null, '', p); window.scrollTo({ top: 0 }); render(); };
async function openTour(ctx) {
  try {
    const T = await loadTour();
    if (!ctx) { const [d, sec] = await Promise.all([get('home').catch(() => ({})), get('sectors').catch(() => ({ sectors: [] }))]); ctx = { d, sec, live: d.news ? homeLive(d, sec) : [] }; }
    T.start(ctx);
  } catch { toast('ما قدرنا نفتح عالم البلدة الحين'); }
}
async function tourAuto(d, live, sec) {
  // تطلع تلقائياً مرة وحدة بس، في أول زيارة للرئيسية، وبعد ما تكون صورها جاهزة
  try { if (localStorage.getItem('mt_tour')) return; } catch { return; }
  if (location.pathname !== '/' || navigator.connection?.saveData || window.scrollY > 200) return;
  try { localStorage.setItem('mt_intro', '1'); } catch {}
  try { const T = await loadTour(); if (!(await T.ready()) || location.pathname !== '/' || window.scrollY > 200) return; T.start({ d, live, sec, auto: true }); } catch {}
}
// ---------- مقدمة البلدة (أول زيارة، ومرة كل أسبوع) ----------
function intro(d, live) {
  // المقدمة تطلع مرة وحدة بس في أول زيارة، وما تطلع أبداً قبل ما تكون صورها جاهزة (عشان ما تطلع شاشة سوداء)
  try { if (localStorage.getItem('mt_intro')) return; } catch { return; }
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData || location.pathname !== '/') { try { localStorage.setItem('mt_intro', '1'); } catch {} return; }
  const imgs = [...(d.news || []).filter(n => n.file).map(n => `/nvid/${n.file.id}.webp`), ...(live || []).map(m => m.thumb).filter(Boolean), '/bg.jpg'].slice(0, 4);
  if (imgs.length < 2) return;
  let ready = 0, late = false;
  const t0 = Date.now();
  // إذا الصور ما تحمّلت خلال ثانية ونص، نلغي المقدمة ونخلي الزائر يكمل على الموقع
  const cancel = setTimeout(() => { late = true; }, 1500);
  imgs.forEach(u => { const im = new Image(); im.onload = im.onerror = () => { if (++ready === imgs.length && !late) { clearTimeout(cancel); show(); } }; im.src = u; });
  function show() {
    if (window.scrollY > 200 || location.pathname !== '/') return;   // الزائر بدأ يتصفح، ما نقاطعه
    try { localStorage.setItem('mt_intro', '1'); } catch {}
    const el = document.createElement('div'); el.className = 'intro run'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'مقدمة الموقع');
    el.innerHTML = `${imgs.map((u, i) => `<div class="ii" style="background-image:url('${esc(u)}');--i:${i}"></div>`).join('')}
      <div class="ittl"><img src="/logo.svg" alt=""><h1>البلدة الغامضة</h1><p>كل شي عن ميستري تاون</p>${live && live.length ? `<span><i class="ldot"></i> ${nf.format(live.length)} يبثون الحين</span>` : ''}</div>
      <button class="iskip" type="button">تخطّي ‹</button>`;
    el.style.setProperty('--n', imgs.length);
    document.body.append(el); document.body.classList.add('intro-on');
    let gone = false;
    const end = () => { if (gone) return; gone = true; el.classList.add('out'); document.body.classList.remove('intro-on'); setTimeout(() => el.remove(), 500); };
    el.addEventListener('pointerdown', end, { once: true });
    addEventListener('keydown', end, { once: true });
    setTimeout(end, imgs.length * 650 + 2300);
  }
}
// =================== أنت في البلدة: هوية، اختبار، شارات، دعوات، تفاعلات ===================
const LS = { get(k, d = {}) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} if (k !== 'mt_sync' && k !== 'mt_hist') syncSoon(); } };
const rnd = n => { const a = new Uint8Array(n); crypto.getRandomValues(a); return a; };
function myRef() {
  let r = LS.get('mt_ref', null);
  if (!r || !/^[a-z0-9]{6}$/.test(r.code)) {
    const ab = 'abcdefghjkmnpqrstuvwxyz23456789';
    r = { code: [...rnd(6)].map(x => ab[x % ab.length]).join(''), key: [...rnd(16)].map(x => x.toString(16).padStart(2, '0')).join('') };
    LS.set('mt_ref', r);
  }
  return r;
}
const refLink = () => location.origin + '/?ref=' + myRef().code;
async function refSync(name) {
  const r = myRef();
  try { return await post('ref/register', { code: r.code, key: r.key, ...(name !== undefined ? { name } : {}) }); }
  catch (e) { if (e.message === 'هذا الكود مستخدم') { localStorage.removeItem('mt_ref'); return refSync(name); } throw e; }
}
// واحد دخل من رابط دعوة
(function () {
  const u = new URL(location.href), c = u.searchParams.get('ref');
  if (!c) return;
  u.searchParams.delete('ref'); history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
  if (!/^[a-z0-9]{6}$/.test(c) || localStorage.getItem('mt_refd') || c === LS.get('mt_ref', {}).code) return;
  try { localStorage.setItem('mt_refd', c); } catch {}
  post('ref/visit', { code: c }).then(r => { if (r.ok && r.name) setTimeout(() => toast(`أهلاً فيك! ${r.name} عزمك على البلدة الغامضة 👋`), 1500); }).catch(() => {});
})();

// ---------- الشارات ----------
const BADGES = [
  ['first', '🧩', 'أول لغز', 'حل لغز اليوم أول مرة', b => [b.pzDays, 1]],
  ['week', '🔥', 'أسبوع كامل', 'سلسلة لغز ٧ أيام ورا بعض', b => [b.best, 7]],
  ['month', '🌋', 'شهر نار', 'سلسلة لغز ٣٠ يوم', b => [b.best, 30]],
  ['reels10', '🍿', 'بداية الريلز', 'شوف ١٠ لقطات', b => [b.reels, 10]],
  ['reels50', '🎬', 'مدمن ريلز', 'شوف ٥٠ لقطة', b => [b.reels, 50]],
  ['news', '📰', 'متابع الأخبار', 'اقرأ ١٠ أخبار', b => [b.news, 10]],
  ['people', '👤', 'يعرف الرجال', 'افتح صفحات ١٠ أشخاص', b => [b.prof, 10]],
  ['dostour', '⚖️', 'قارئ الدستور', 'افتح دستور العدل', b => [b.dost, 1]],
  ['citizen', '🪪', 'مواطن رسمي', 'سوِّ هويتك', b => [b.id, 1]],
  ['match', '🎭', 'عرف مكانه', 'سوِّ اختبار «وين مكانك؟»', b => [b.match, 1]],
  ['react', '😂', 'متفاعل', 'تفاعل ١٠ مرات', b => [b.rx, 10]],
  ['invite1', '📨', 'سفير البلدة', 'واحد يدخل من رابطك', b => [b.inv, 1]],
  ['invite10', '👑', 'زعيم الدعوات', '١٠ يدخلون من رابطك', b => [b.inv, 10]],
  ['days7', '📅', 'زائر دائم', 'ادخل الموقع في ٧ أيام مختلفة', b => [b.days, 7]],
  ['night', '🌙', 'سهران', 'ادخل بين ٢ و٥ الفجر', b => [b.night, 1]],
];
function bdStats() {
  const d = LS.get('mt_bd'), pz = LS.get('mt_pz');
  return { pzDays: Object.keys(pz.days || {}).length, best: pz.best || 0, reels: (d.reels || []).length, news: (d.news || []).length, prof: (d.prof || []).length,
    dost: d.dost ? 1 : 0, id: d.id ? 1 : 0, match: d.match ? 1 : 0, rx: d.rx || 0, inv: d.inv || 0, days: (d.days || []).length, night: d.night ? 1 : 0 };
}
function bdCheck(quiet) {
  const d = LS.get('mt_bd'), got = new Set(d.got || []), st = bdStats(), fresh = [];
  for (const [id, ic, t, , f] of BADGES) { const [v, need] = f(st); if (v >= need && !got.has(id)) { got.add(id); fresh.push(ic + ' ' + t); } }
  if (fresh.length) { d.got = [...got]; LS.set('mt_bd', d); if (!quiet) setTimeout(() => toast(`🏅 شارة جديدة: ${fresh[0]}`), 600); }
}
function bdAdd(list, id, cap = 300) {
  const d = LS.get('mt_bd'), a = d[list] ||= [];
  if (!a.includes(id)) { a.push(id); if (a.length > cap) a.shift(); LS.set('mt_bd', d); bdCheck(); }
}
function bdSet(k, v = 1) { const d = LS.get('mt_bd'); if (d[k] === v) return; d[k] = v; LS.set('mt_bd', d); bdCheck(); }
function bdTrack(p) {
  const day = new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10), h = new Date().getHours();
  const d = LS.get('mt_bd'); const first = !(d.days || []).length;
  bdAdd('days', day, 60);
  if (h >= 2 && h < 5) bdSet('night');
  let m;
  if ((m = /^\/news\/([\w-]+)$/.exec(p))) bdAdd('news', m[1]);
  else if ((m = /^\/p\/([a-z0-9_-]+)$/.exec(p))) bdAdd('prof', m[1]);
  else if (p === '/dostour') bdSet('dost');
  if (first) bdCheck(true);
}
async function pageBadges() {
  bdCheck(true);
  const st = bdStats(), got = new Set(LS.get('mt_bd').got || []);
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🏅 شاراتي</span>${head(`جمعت ${nf.format(got.size)} من ${nf.format(BADGES.length)}`, 'استخدم الموقع واجمع الشارات كلها. الشارات محفوظة في جوالك')}
    <div class="bdg">${BADGES.map(([id, ic, t, how, f]) => { const [v, need] = f(st), on = got.has(id), pct = Math.min(100, Math.round(v / need * 100));
      return `<div class="bd${on ? ' on' : ''}"><span>${ic}</span><b>${t}</b><small>${how}</small>${on ? '<em>✓ حصلتها</em>' : `<i><u style="width:${pct}%"></u></i><em>${nf.format(Math.min(v, need))} من ${nf.format(need)}</em>`}</div>`; }).join('')}</div></section></div>`;
}

// ---------- التفاعلات ----------
const RX = [['fire', '🔥'], ['laugh', '😂'], ['wow', '😮']];
async function rxLoad(root) {
  const els = [...root.querySelectorAll('[data-rx]:not([data-rxd])')]; if (!els.length) return;
  els.forEach(e => e.dataset.rxd = '1');
  let c = {}; try { c = await get('reacts?k=' + encodeURIComponent(els.map(e => e.dataset.rx).join(','))); } catch {}
  const mine = LS.get('mt_rx');
  for (const e of els) rxDraw(e, c[e.dataset.rx] || {}, (mine[e.dataset.rx] || '').split(','));
}
function rxDraw(e, c, mine) {
  e.innerHTML = RX.map(([k, ic]) => `<button data-react="${k}" class="${mine.includes(k) ? 'on' : ''}" aria-label="${k}"><span>${ic}</span>${c[k] ? `<b>${nf.format(c[k])}</b>` : ''}</button>`).join('');
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-react]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const box = b.closest('[data-rx]'), k = box.dataset.rx, em = b.dataset.react;
  b.classList.add('pop'); setTimeout(() => b.classList.remove('pop'), 400);
  try {
    const r = await post('react', { k, e: em });
    const mine = LS.get('mt_rx'), set = new Set((mine[k] || '').split(',').filter(Boolean));
    r.on ? set.add(em) : set.delete(em); mine[k] = [...set].join(','); if (!mine[k]) delete mine[k];
    const keys = Object.keys(mine); if (keys.length > 400) delete mine[keys[0]];
    LS.set('mt_rx', mine); rxDraw(box, r.counts, [...set]);
    if (r.on) { const d = LS.get('mt_bd'); d.rx = (d.rx || 0) + 1; LS.set('mt_bd', d); bdCheck(); }
  } catch (er) { toast(er.message); }
}, true);
async function hotHome() {
  const box = $('hotHome'); if (!box) return;
  let r; try { r = await get('hot'); } catch { return; }
  if (!r.items.length) return;
  box.innerHTML = `<section class="hot"><h3 class="hm-h3">الأكثر تفاعلاً اليوم</h3>
    ${r.items.slice(0, 3).map((x, i) => `<a class="hot-i" href="${esc(x.url)}" data-go><b>${nf.format(i + 1)}</b><div><span>${x.type === 'reel' ? '🎬 لقطة' : x.type === 'moment' ? '🎥 من كل الزوايا' : '📰 خبر'}</span><p>${esc(x.title)}</p></div><em>${RX.filter(([k]) => x.counts[k]).map(([k, ic]) => `${ic} ${nf.format(x.counts[k])}`).join(' ')}</em></a>`).join('')}</section>`;
}

// ---------- رسم الكروت (هوية + نتيجة الاختبار) ----------
const THEMES = { green: ['#0b3b2c', '#04140f', '#34d399', '#e8c77a'], gold: ['#3d2f12', '#120d04', '#e8c77a', '#fff2c9'], night: ['#1a1d2e', '#07080f', '#8ea2ff', '#e8c77a'] };
const JOBS = ['مواطن', 'السيكرت سيرفس', 'الشرطة', 'الصحة', 'العدل'];
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function drawLogo(c, x, y, s) {
  c.save(); c.fillStyle = '#16a34a'; rr(c, x, y, s, s, s * .22); c.fill();
  c.strokeStyle = '#04140f'; c.lineWidth = s * .08; rr(c, x + s * .18, y + s * .26, s * .64, s * .48, s * .1); c.stroke();
  c.fillStyle = '#04140f'; c.beginPath(); c.moveTo(x + s * .43, y + s * .38); c.lineTo(x + s * .63, y + s * .5); c.lineTo(x + s * .43, y + s * .62); c.fill(); c.restore();
}
async function fontsReady() { try { await Promise.all(['800 60px Alexandria', '600 30px Alexandria', '400 26px Alexandria'].map(f => document.fonts.load(f))); } catch {} }
const F = (w, px) => `${w} ${px}px Alexandria, "Noto Kufi Arabic", "Geeza Pro", Tahoma, sans-serif`;
function cardBase(c, W, H, th) {
  const [a, b, acc] = THEMES[th] || THEMES.green;
  const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, a); g.addColorStop(1, b);
  c.fillStyle = g; rr(c, 0, 0, W, H, 40); c.fill();
  c.save(); rr(c, 0, 0, W, H, 40); c.clip();
  c.globalAlpha = .07; c.strokeStyle = acc; c.lineWidth = 2;
  for (let i = -H; i < W; i += 28) { c.beginPath(); c.moveTo(i, H); c.lineTo(i + H, 0); c.stroke(); }
  c.globalAlpha = .18; const rg = c.createRadialGradient(W * .15, H * .1, 10, W * .15, H * .1, W * .6); rg.addColorStop(0, acc); rg.addColorStop(1, 'transparent'); c.fillStyle = rg; c.fillRect(0, 0, W, H);
  c.restore(); c.globalAlpha = 1;
  c.strokeStyle = acc + '88'; c.lineWidth = 3; rr(c, 14, 14, W - 28, H - 28, 30); c.stroke();
}
async function drawId(cv, me) {
  await fontsReady();
  const W = 1080, H = 680, c = cv.getContext('2d'); cv.width = W; cv.height = H;
  const [, , acc, acc2] = THEMES[me.theme] || THEMES.green;
  c.clearRect(0, 0, W, H); cardBase(c, W, H, me.theme); c.direction = 'rtl';
  drawLogo(c, W - 140, 50, 90);
  c.textAlign = 'right'; c.fillStyle = '#fff'; c.font = F(800, 46); c.fillText('البلدة الغامضة', W - 165, 95);
  c.fillStyle = acc2; c.font = F(600, 26); c.fillText('هوية مواطن · لوس سانتوس', W - 165, 132);
  // الصورة: أول حرف من الاسم
  c.save(); c.beginPath(); c.arc(170, 300, 105, 0, 7); c.fillStyle = acc + '33'; c.fill(); c.lineWidth = 6; c.strokeStyle = acc; c.stroke(); c.restore();
  c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = F(800, 110); c.fillText([...(me.name || '؟')][0], 170, 340);
  c.textAlign = 'right';
  const row = (lbl, val, y, big) => { c.fillStyle = acc2; c.font = F(600, 24); c.fillText(lbl, W - 70, y); c.fillStyle = '#fff'; c.font = F(800, big ? 58 : 36); c.fillText(val, W - 70, y + (big ? 62 : 46)); };
  row('الاسم', me.name, 215, true);
  row('الجهة', me.job || 'مواطن', 360);
  c.save(); c.direction = 'ltr'; c.textAlign = 'right'; c.fillStyle = acc2; c.font = F(600, 24); c.fillText('رقم المواطن', W - 70, 465); c.fillStyle = '#fff'; c.font = '700 38px ui-monospace, Menlo, monospace'; c.fillText(me.no, W - 70, 512); c.restore();
  c.textAlign = 'right'; c.fillStyle = acc2; c.font = F(600, 24); c.fillText('تاريخ الإصدار', W - 480, 465);
  c.fillStyle = '#fff'; c.font = F(800, 34); c.fillText(new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(me.at || Date.now())), W - 480, 510);
  // ختم
  c.save(); c.translate(185, 520); c.rotate(-.2); c.strokeStyle = acc; c.globalAlpha = .75; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 70, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, 56, 0, 7); c.stroke();
  c.fillStyle = acc; c.textAlign = 'center'; c.font = F(800, 22); c.fillText('مواطن', 0, -6); c.fillText('معتمد', 0, 24); c.restore();
  c.globalAlpha = 1; c.textAlign = 'center'; c.fillStyle = 'rgba(255,255,255,.6)'; c.font = F(400, 21);
  c.fillText('بطاقة تذكارية من موقع معجبين، مو وثيقة رسمية · سوِّ هويتك: ghamida.my/id', W / 2, H - 42);
}
function canvasShare(cv, name, text, url) {
  return new Promise(ok => cv.toBlob(async blob => {
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], text: text + '\n' + url }); return ok(); } catch (e) { if (e.name === 'AbortError') return ok(); } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('انحفظت الصورة'); ok();
  }, 'image/png'));
}

// ---------- هوية مواطن ----------
async function pageId() {
  const me = LS.get('mt_me');
  if (!me.no) { const r = rnd(4); me.no = 'LS-' + String(1000 + (r[0] << 8 | r[1]) % 9000) + '-' + String(100 + (r[2] << 8 | r[3]) % 900); me.at = new Date().toISOString(); }
  me.theme ||= 'green'; me.job ||= sessionStorage.getItem('mt_job') || 'مواطن';
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🪪 هويتك</span>${head('هوية مواطن البلدة الغامضة', 'اكتب اسمك، اختار جهتك ولونك، وحمّل كرتك وشاركه')}
    <div class="idc"><canvas id="idCv" width="1080" height="680"></canvas></div>
    <form class="idf" id="idF">
      <label>اسمك في البلدة<input name="name" maxlength="20" placeholder="مثلاً: أبو فهد" value="${esc(me.name || '')}" required></label>
      <label>الجهة<div class="chips">${JOBS.map(j => `<button type="button" data-job="${esc(j)}" class="${j === me.job ? 'on' : ''}">${esc(j)}</button>`).join('')}</div></label>
      <label>اللون<div class="chips">${[['green', 'أخضر البلدة'], ['gold', 'ذهبي'], ['night', 'ليلي']].map(([k, t]) => `<button type="button" data-th="${k}" class="${k === me.theme ? 'on' : ''}">${t}</button>`).join('')}</div></label>
      <div class="pz-b"><button class="btn" type="submit">📲 حمّل وشارك</button><a class="btn ghost" href="/match" data-go>🎭 وين مكانك في البلدة؟</a></div>
    </form></section></div>`;
  const cv = $('idCv'), f = $('idF');
  const redraw = () => { me.name = f.name.value.trim().slice(0, 20) || 'اسمك هني'; drawId(cv, me); };
  f.name.oninput = redraw;
  f.onclick = e => {
    const j = e.target.closest('[data-job]'), t = e.target.closest('[data-th]');
    if (j) { me.job = j.dataset.job; f.querySelectorAll('[data-job]').forEach(x => x.classList.toggle('on', x === j)); redraw(); }
    if (t) { me.theme = t.dataset.th; f.querySelectorAll('[data-th]').forEach(x => x.classList.toggle('on', x === t)); redraw(); }
  };
  f.onsubmit = async e => {
    e.preventDefault(); const nm = f.name.value.trim();
    if (nm.length < 2) return toast('اكتب اسمك أول');
    me.name = nm; LS.set('mt_me', me); bdSet('id'); await drawId(cv, me);
    refSync(nm).catch(() => {});
    await canvasShare(cv, 'hawiya-albalda.png', `🪪 هويتي في البلدة الغامضة: ${nm} · ${me.job}\nسوِّ هويتك أنت بعد:`, refLink().replace('/?', '/id?'));
  };
  redraw();
}

// ---------- اختبار: وين مكانك في البلدة؟ ----------
const MR = {
  intel: ['🕵️', 'مشرف استخبارات', 'السيكرت سيرفس', 'تشوف اللي محد يشوفه. تجمع المعلومات بهدوء، وتربط الخيوط قبل الكل. القرار عندك ما يطلع إلا وأنت متأكد.'],
  field: ['🕶️', 'عميل ميداني', 'السيكرت سيرفس', 'أول واحد يتحرك لما يصير شي. سريع، شجاع، وما تحب الكلام الكثير. مكانك في الميدان مو ورا المكتب.'],
  coder: ['💻', 'مبرمج القطاع', 'السيكرت سيرفس', 'العقل اللي ورا الأنظمة. تحل المشاكل بطريقتك، وتحب كل شي يكون مرتب ويشتغل بدون أخطاء.'],
  doctor: ['🩺', 'دكتور', 'الصحة', 'قلبك على الناس. أول ما أحد يطيح تكون عنده، وأعصابك باردة في أصعب اللحظات.'],
  judge: ['⚖️', 'قاضي', 'العدل', 'العدل عندك فوق كل شي. تسمع من الطرفين، وما تحكم إلا بالدليل. كلمتك تمشي على الكل.'],
  prosecutor: ['📜', 'مدعي عام', 'العدل', 'ما يفوتك غلط. تجمع الأدلة وترتبها، وتوقف قدام المحكمة وتطالب بحق البلدة.'],
};
const MQ = [
  ['صار حادث قدامك في الشارع، وش أول شي تسويه؟', [['أركض أساعد المصاب', 'doctor'], ['ألاحق اللي سبب الحادث', 'field'], ['أصوّر وأجمع الأدلة', 'prosecutor'], ['أراقب من بعيد وأفهم وش صار', 'intel']]],
  ['ربعك يوصفونك بأنك…', [['الهادي اللي يفكر', 'intel'], ['المتحمس اللي ما يوقف', 'field'], ['العادل اللي يسمع الكل', 'judge'], ['الذكي اللي يصلّح كل شي', 'coder']]],
  ['وش أكثر شي تكرهه؟', [['الظلم', 'judge'], ['الفوضى وقلة الترتيب', 'coder'], ['إن أحد يتأذى وأنا أقدر أساعد', 'doctor'], ['إن المجرم يفلت', 'prosecutor']]],
  ['عندك يوم فاضي في البلدة، وين تروح؟', [['دورية في الشوارع', 'field'], ['أقرأ ملفات القضايا', 'prosecutor'], ['أطوّر نظام جديد', 'coder'], ['أتمشى وأراقب الناس', 'intel']]],
  ['أحد كذب عليك، وش ردة فعلك؟', [['أجمع الدليل وأواجهه', 'prosecutor'], ['أسكت وأعرف كل شي عنه', 'intel'], ['أسمع منه أول، يمكن له عذر', 'judge'], ['أتجاوزه، أهم شي ما أحد يتضرر', 'doctor']]],
  ['اختار سلاحك المفضل:', [['الكلمة', 'judge'], ['المعلومة', 'intel'], ['الكيبورد', 'coder'], ['السرعة', 'field']]],
  ['في الاجتماع، وين تقعد؟', [['على راس الطاولة', 'judge'], ['جنب الباب، جاهز أتحرك', 'field'], ['في الزاوية أسمع كل شي', 'intel'], ['مع الملفات والأوراق', 'prosecutor']]],
  ['وش الشي اللي يخليك فخور بنفسك؟', [['أنقذت حياة أحد', 'doctor'], ['حليت مشكلة محد قدر عليها', 'coder'], ['رجّعت الحق لصاحبه', 'judge'], ['كنت أول واحد في المهمة', 'field']]],
];
async function pageMatch() {
  let i = 0; const sc = {};
  const step = () => {
    if (i >= MQ.length) return result();
    const [q, opts] = MQ[i];
    view.innerHTML = `<div class="wrap"><section class="sec mq"><span class="kicker">🎭 وين مكانك في البلدة؟</span>
      <div class="mq-bar"><u style="width:${i / MQ.length * 100}%"></u></div><small class="mq-n">سؤال ${nf.format(i + 1)} من ${nf.format(MQ.length)}</small>
      <h2>${esc(q)}</h2><div class="pz-o">${opts.map(([t, k]) => `<button data-mk="${k}">${esc(t)}</button>`).join('')}</div></section></div>`;
    view.querySelector('.pz-o').onclick = e => { const b = e.target.closest('[data-mk]'); if (!b) return; sc[b.dataset.mk] = (sc[b.dataset.mk] || 0) + 1; b.classList.add('pick'); i++; setTimeout(step, 220); };
  };
  const result = () => {
    const k = Object.keys(MR).sort((a, b) => (sc[b] || 0) - (sc[a] || 0))[0], [ic, t, sec, d] = MR[k];
    LS.set('mt_match', { k, at: Date.now() }); bdSet('match');
    view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🎭 نتيجتك</span>
      <div class="mres"><span class="mres-i">${ic}</span><small>مكانك في البلدة</small><h2>${esc(t)}</h2><em>${esc(sec)}</em><p>${esc(d)}</p></div>
      <div class="pz-b"><button class="btn" id="mShare">شارك نتيجتك</button><button class="btn ghost" id="mId">🪪 سوِّ هويتك بهالجهة</button><button class="btn ghost" id="mAgain">أعد الاختبار</button></div>
      <p class="hint">${sec === 'السيكرت سيرفس' ? '<a href="/sectors" data-go>شوف رجال السيكرت سيرفس الحقيقيين ‹</a>' : sec === 'العدل' ? '<a href="/dostour" data-go>اقرأ دستور العدل ‹</a>' : '<a href="/sectors" data-go>شوف القطاعات ‹</a>'}</p></section></div>`;
    $('mShare').onclick = async () => {
      const text = `🎭 طلعت «${t}» في ${sec} ${ic}\nوأنت وين مكانك في البلدة الغامضة؟`, url = refLink().replace('/?', '/match?');
      if (navigator.share) { try { await navigator.share({ text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(text + '\n' + url); toast('انسخ، الصقه وين ما تبي'); } catch {}
    };
    $('mId').onclick = () => { try { sessionStorage.setItem('mt_job', sec); const me = LS.get('mt_me'); me.job = sec; LS.set('mt_me', me); } catch {} history.pushState(null, '', '/id'); render(); scrollTo(0, 0); };
    $('mAgain').onclick = () => { i = 0; for (const x in sc) delete sc[x]; step(); };
  };
  step();
}

// ---------- ادعُ ربعك ----------
async function pageInvite() {
  const me = LS.get('mt_me');
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">📨 ادعُ ربعك</span>${head('جيب ربعك للبلدة', 'كل واحد يدخل من رابطك ينحسب لك، وتطلع في ترتيب «أكثر واحد جاب ناس»')}
    <div class="inv"><div class="inv-n"><b id="invN">…</b><span>دخلوا من رابطك</span><em id="invR"></em></div>
      <label>اسمك في الترتيب<div class="inv-f"><input id="invName" maxlength="20" placeholder="اكتب اسمك" value="${esc(me.name || '')}"><button class="btn ghost" id="invSave">حفظ</button></div></label>
      <div class="inv-l" dir="ltr" id="invLink">${esc(refLink())}</div>
      <div class="pz-b"><button class="btn" id="invShare">📲 شارك رابطك</button><button class="btn ghost" id="invCopy">انسخ الرابط</button></div></div>
    <h3 class="inv-h">🏆 أكثر واحد جاب ناس للبلدة</h3><ol class="inv-top" id="invTop"><li class="hint">…</li></ol></section></div>`;
  const load = async () => {
    try { const r = await refSync(); $('invN').textContent = nf.format(r.n); $('invR').textContent = r.rank ? `ترتيبك: ${nf.format(r.rank)}` : r.name ? '' : 'اكتب اسمك عشان تطلع في الترتيب';
      const d = LS.get('mt_bd'); if ((d.inv || 0) !== r.n) { d.inv = r.n; LS.set('mt_bd', d); bdCheck(); } } catch (e) { $('invN').textContent = '٠'; }
    try { const t = await get('ref/top?t=' + Date.now()); $('invTop').innerHTML = t.top.map(x => `<li><b>${x.i <= 3 ? ['🥇', '🥈', '🥉'][x.i - 1] : nf.format(x.i)}</b><span>${esc(x.name)}</span><em>${nf.format(x.n)}</em></li>`).join('') || '<li class="hint">للحين محد جاب أحد، كن أنت الأول 🔥</li>'; } catch {}
  };
  $('invSave').onclick = async () => { const nm = $('invName').value.trim(); try { await refSync(nm); const m = LS.get('mt_me'); if (nm) { m.name = nm; LS.set('mt_me', m); } toast('انحفظ ✔'); load(); } catch (e) { toast(e.message); } };
  $('invCopy').onclick = async () => { try { await navigator.clipboard.writeText(refLink()); toast('انسخ الرابط ✔'); } catch { toast('ما قدرت أنسخ'); } };
  $('invShare').onclick = async () => {
    const text = '🕵️ تعال شوف البلدة الغامضة: كل شي عن ميستري تاون، البث المباشر، الأخبار، ولغز كل يوم';
    if (navigator.share) { try { await navigator.share({ text, url: refLink() }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(text + '\n' + refLink()); toast('انسخ، الصقه وين ما تبي'); } catch {}
  };
  load();
}

// ---------- لحظات من كل الزوايا ----------
async function pageMoments() {
  const d = await get('moments');
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🎥 من كل الزوايا</span>${head('نفس اللحظة من كل الزوايا', 'لما يصير شي قوي في البلدة، نسجّله من بثوث كل اللي كانوا موجودين، وتشوفهم كلهم مع بعض')}
    ${d.items.length ? `<div class="mlist">${d.items.map(momCard).join('')}</div>` : '<div class="empty">أول ما تصير لحظة قوية وتنسجل من أكثر من زاوية، بتطلع هني</div>'}</section></div>`;
}
const momCard = m => `<a class="mcard" href="/m/${esc(m.id)}" data-go><div class="mcard-g n${Math.min(4, m.angles.length)}">${m.angles.slice(0, 4).map(a => `<img src="${esc(a.img)}" alt="" loading="lazy">`).join('')}<span>🎥 ${nf.format(m.angles.length)} زوايا</span></div>
  <b>${esc(m.title)}</b><small>${m.angles.map(a => esc(a.name)).join(' · ')} · ${ago(m.at)}</small></a>`;
async function pageMoment(id) {
  const m = await get('moment/' + id);
  document.title = m.title + ' — البلدة الغامضة';
  let focus = 0, playing = false, soundOn = false;
  // كم زاوية تشتغل مع بعض: حسب حجم الشاشة وذاكرة الجهاز
  const MAXP = (navigator.deviceMemory && navigator.deviceMemory <= 2) || innerWidth < 380 ? 2 : innerWidth < 700 ? 3 : 4;
  view.innerHTML = `<div class="wrap"><section class="sec mom"><a class="back" href="/moments" data-go>${I.back} كل اللحظات</a>
    <h1>${esc(m.title)}</h1><p class="hint">🎥 نفس اللحظة من ${nf.format(m.angles.length)} زوايا · ${ago(m.at)} · اضغط على أي زاوية عشان تكبرها وتسمع صوتها</p>
    <div class="mstage" id="mStage">${m.angles.map((a, i) => `<div class="mang${i === 0 ? ' on' : ''}" data-i="${i}">
      <video src="${esc(a.src)}" poster="${esc(a.img)}" playsinline muted preload="${i < MAXP ? 'auto' : 'none'}"></video>
      <span class="mtag"><i class="ldot"></i>${esc(a.name)}</span><span class="msnd">🔇</span></div>`).join('')}</div>
    <p class="hint">${m.synced ? '⏱️ الزوايا متزامنة على نفس اللحظة' : '⏱️ التوقيت بين الزوايا تقريبي (انربطت يدوياً)'}${m.angles.length > MAXP ? ` · جهازك يشغّل ${nf.format(MAXP)} زوايا مع بعض، والباقي تشتغل لما تضغط عليها` : ''}</p>
    <div class="msrc">${m.angles.map(a => `<span>🎥 <b>${esc(a.name)}</b> · المصدر: <a href="https://kick.com/${encodeURIComponent(a.slug)}" target="_blank" rel="noopener">قناته على كيك</a></span>`).join('')}</div>
    <div class="mctl"><button class="btn" id="mPlay">▶ شغّل كل الزوايا</button><input type="range" id="mSeek" min="0" max="1000" value="0"><span id="mTime">0:00</span></div>
    <div class="rx" data-rx="m:${esc(id)}"></div>
    <div class="pz-b"><button class="btn ghost" id="mShare">شارك اللحظة</button>${m.angles.map(a => `<a class="btn ghost" href="/p/${esc(a.slug)}" data-go>${esc(a.name)}</a>`).join('')}</div></section></div>`;
  const st = $('mStage'), vs = [...st.querySelectorAll('video')], offs = m.angles.map(a => a.off || 0);
  const master = () => vs[focus], T = () => master().currentTime - offs[focus];
  const dur = Math.min(...m.angles.map((a, i) => (a.duration || 75) - offs[i]));
  const activeSet = () => { const s = new Set([focus]); for (let i = 0; s.size < MAXP && i < vs.length; i++) s.add(i); return s; };
  function sync(force) {
    const t = T();
    const act = activeSet();
    vs.forEach((v, i) => { if (i === focus) return; if (!act.has(i)) { if (!v.paused) v.pause(); return; } const want = t + offs[i]; if (want < 0 || want > v.duration) return; if (force || Math.abs(v.currentTime - want) > .3) v.currentTime = want; if (playing && v.paused) v.play().catch(() => {}); });
  }
  function setFocus(i) {
    const t = T(); focus = i;
    st.querySelectorAll('.mang').forEach((el, j) => el.classList.toggle('on', j === i));
    vs.forEach((v, j) => { v.muted = !(soundOn && j === i); v.closest('.mang').querySelector('.msnd').textContent = v.muted ? '🔇' : '🔊'; });
    master().currentTime = t + offs[i]; sync(true);
  }
  st.onclick = e => { const a = e.target.closest('.mang'); if (!a) return; soundOn = true; setFocus(+a.dataset.i); if (!playing) toggle(); };
  function toggle() {
    playing = !playing; $('mPlay').textContent = playing ? '⏸ وقّف' : '▶ شغّل كل الزوايا';
    if (playing) { if (T() >= dur - .2) { vs.forEach((v, i) => v.currentTime = offs[i]); } const act = activeSet(); vs.forEach((v, i) => { if (act.has(i)) v.play().catch(() => {}); }); sync(true); }
    else vs.forEach(v => v.pause());
  }
  $('mPlay').onclick = toggle;
  $('mSeek').oninput = e => { master().currentTime = offs[focus] + e.target.value / 1000 * dur; sync(true); };
  const tick = setInterval(() => {
    if (!document.body.contains(st)) return clearInterval(tick);
    const t = Math.max(0, T()); $('mSeek').value = Math.round(t / dur * 1000); $('mTime').textContent = durS(t);
    if (playing) { sync(); if (t >= dur - .15) toggle(); }
  }, 250);
  $('mShare').onclick = () => share(m.title + ' 🎥 من كل الزوايا', '/m/' + id);
}
// ---------- غلاف الرئيسية الحي: البث الأقوى الحين شغال في الخلفية ----------
// الرقم يعد قدام العين من القيمة القديمة للجديدة
function bump(el, to) {
  if (!el) return; const from = +(el.textContent.replace(/[^\d]/g, '')) || 0; if (from === to) return;
  const t0 = performance.now(); el.classList.add('bump');
  (function f(t) { const k = Math.min(1, (t - t0) / 1200); el.textContent = nf.format(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(f); else el.classList.remove('bump'); })(t0);
}
async function momHome() {
  const box = $('momHome'); if (!box) return;
  let d; try { d = await get('moments'); } catch { return; }
  if (!d.items.length) return;
  box.innerHTML = `<section class="momh"><h3 class="hm-h3">نفس اللحظة من كل الزوايا <a href="/moments" data-go>الكل ‹</a></h3><div class="mlist">${d.items.slice(0, 1).map(momCard).join('')}</div></section>`;
}
const durS = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');

// ---------- لون قطاعك ----------
const THM = [
  ['', 'الأصلي', 'أخضر البلدة الغامضة', '#04100c', '#0e9f6e', '#e8c77a'],
  ['ss', 'السيكرت سيرفس', 'أسود وذهبي', '#08080a', '#c9a227', '#f1d77a'],
  ['health', 'الصحة', 'أحمر وأبيض', '#110607', '#e11d48', '#ffd6d6'],
  ['justice', 'العدل', 'كحلي وفضي', '#060b18', '#3b5bdb', '#dbe3f0'],
  ['police', 'الشرطة', 'أزرق وأصفر', '#030914', '#2563eb', '#facc15'],
];
function setTheme(k) {
  const t = THM.find(x => x[0] === k) || THM[0];
  if (k) document.documentElement.dataset.theme = k; else delete document.documentElement.dataset.theme;
  try { k ? localStorage.setItem('mt_theme', k) : localStorage.removeItem('mt_theme'); } catch {}
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t[3];
}
async function pageTheme() {
  const cur = document.documentElement.dataset.theme || '';
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🎨 لون قطاعك</span>${head('لوّن الموقع بقطاعك', 'اختار قطاعك، والموقع كله يتلوّن بهويته. اللون ينحفظ في جوالك')}
    <div class="thg">${THM.map(([k, n, d, bg, a, b]) => `<button class="th${k === cur ? ' on' : ''}" data-th="${k}"><span class="th-sw" style="background:${bg}"><i style="background:${a}"></i><u style="background:${b}"></u></span><span><b>${n}</b><small>${d}</small></span>${k === cur ? '<em>✓ مختار</em>' : ''}</button>`).join('')}</div></section></div>`;
  view.querySelector('.thg').onclick = e => {
    const b = e.target.closest('[data-th]'); if (!b) return;
    setTheme(b.dataset.th);
    view.querySelectorAll('.th').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.querySelector('em')?.remove(); if (on) x.insertAdjacentHTML('beforeend', '<em>✓ مختار</em>'); });
    toast(`صار الموقع بلون ${THM.find(x => x[0] === b.dataset.th)[1]} ✔`);
  };
}

// =================== الأرشيف الموثّق ===================
const srcHtml = s => s && s.length ? `<span class="dsrc">المصدر: ${s.map(x => `<a href="${esc(x.url)}" ${x.url.startsWith('/') ? 'data-go' : 'target="_blank" rel="noopener nofollow"'}>${esc(x.label)}</a>`).join('، ')}</span>` : '';
const okBadge = ok => ok ? '<i class="dok">✓ مؤكد</i>' : '<i class="dno">⚠️ غير مؤكد</i>';
async function dossierInto(box, key) {
  if (!box) return;
  let d; try { d = await get('dossier?key=' + encodeURIComponent(key)); } catch { box.innerHTML = ''; return; }
  const facts = d.facts.filter(f => f.type !== 'alias'), aliases = d.facts.filter(f => f.type === 'alias');
  const empty = !d.current && !d.career.length && !d.facts.length && !d.rels.length;
  box.innerHTML = `<section class="sec dos"><a class="hslink" href="/history/${esc(ikey(key))}" data-go>📜 السجل التاريخي الكامل: الخط الزمني، المناصب، النشاط، والمقاطع ‹</a>${head('📁 الملف الموثّق', d.updated ? `آخر تحديث: ${date(d.updated)}` : 'كل معلومة هني لها مصدر، واللي ما تأكدت مكتوب عليها «غير مؤكد»')}
    ${empty ? '<div class="empty">ما في معلومات موثّقة عنه للحين. المعلومات تنضاف بس لما يكون لها مصدر يثبتها.</div>' : ''}
    ${d.current ? `<div class="dcur"><small>المنصب الحالي</small><b>${esc(d.current.rank)}</b><span>${esc(d.current.sector)}</span><em>المصدر: ${esc(d.current.src)}</em></div>` : ''}
    ${aliases.length ? `<div class="dblk"><h3>أسماء ثانية</h3><div class="chips">${aliases.map(a => `<span class="chip">${esc(a.text)} ${okBadge(a.status === 'confirmed')}</span>`).join('')}</div></div>` : ''}
    ${d.career.length ? `<div class="dblk"><h3>التسلسل الوظيفي</h3><ol class="dtl">${d.career.map(c => `<li><time>${c.date ? date(c.date) : 'بدون تاريخ'}</time><b>${esc(c.typeName)}${c.toRank ? ': ' + esc(c.toRank) : ''}</b><span>${c.fromRank ? `من ${esc(c.fromRank)}` : ''}${c.fromSector ? ` (${esc(c.fromSector)})` : ''}${c.sector ? ` · ${esc(c.sector)}` : ''}</span>${srcHtml(c.sources)}</li>`).join('')}</ol></div>` : ''}
    ${facts.length ? `<div class="dblk"><h3>تاريخه في البلدة والأحداث</h3><ol class="dtl">${facts.map(f => `<li class="${f.status === 'confirmed' ? '' : 'unc'}"><time>${f.date ? date(f.date) : ''} <small>${esc(d.types[f.type] || '')}</small></time><p>${esc(f.text)} ${okBadge(f.status === 'confirmed')}</p>${srcHtml(f.sources)}</li>`).join('')}</ol></div>` : ''}
    ${d.rels.length ? `<div class="dblk"><h3>علاقاته</h3><ul class="drel">${d.rels.map(r => `<li><span class="rt rt-${r.type}">${esc(r.typeName)}</span><a href="${esc(r.otherUrl)}" data-go>${esc(r.other)}</a><small>${r.status === 'past' ? 'علاقة سابقة' : 'علاقة حالية'}${r.since ? ` · من ${date(r.since)}` : ''}${r.until ? ` لين ${date(r.until)}` : ''}</small>${okBadge(r.ok)}${r.note ? `<p>${esc(r.note)}</p>` : ''}${srcHtml(r.sources)}</li>`).join('')}</ul></div>` : ''}
  </section>`;
}

// ---------- سجل الترقيات والتعيينات ----------
async function pagePromotions() {
  const P = new URLSearchParams(location.search), st = { person: P.get('person') || '', sector: P.get('sector') || '', type: P.get('type') || '', rank: P.get('rank') || '', from: P.get('from') || '', to: P.get('to') || '' };
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">📋 سجل البلدة الإداري</span>${head('الترقيات والتعيينات', 'كل تغيير في المناصب داخل القطاعات، بتاريخه ومصدره. ما ينعرض أي تغيير إلا بعد ما يتأكد بمصدر')}
    <div class="fgrid fbox" id="prF"><label>الشخص<select data-f="person"><option value="">الكل</option></select></label><label>القطاع<select data-f="sector"><option value="">الكل</option></select></label><label>النوع<select data-f="type"><option value="">الكل</option></select></label><label>الرتبة<input data-f="rank" placeholder="مثلاً: نائب مدير"></label><label>من تاريخ<input type="date" data-f="from"></label><label>إلى تاريخ<input type="date" data-f="to"></label></div>
    <div id="prL"><div class="sk-w">${'<div class="sk-r"></div>'.repeat(3)}</div></div></section></div>`;
  let first = true;
  async function load() {
    history.replaceState(null, '', '/promotions' + (Object.values(st).some(Boolean) ? '?' + Object.entries(st).filter(([, v]) => v).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&') : ''));
    let d; try { d = await get('promos?' + Object.entries(st).filter(([, v]) => v).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&')); } catch (e) { $('prL').innerHTML = `<div class="empty">ما قدرنا نجيب السجل، جرّب مرة ثانية</div>`; return; }
    if (first) {
      first = false;
      const f = $('prF');
      f.querySelector('[data-f=person]').insertAdjacentHTML('beforeend', d.people.map(p => `<option value="${esc(p.key)}">${esc(p.name)}</option>`).join(''));
      f.querySelector('[data-f=sector]').insertAdjacentHTML('beforeend', d.sectors.map(s => `<option>${esc(s)}</option>`).join(''));
      f.querySelector('[data-f=type]').insertAdjacentHTML('beforeend', Object.entries(d.types).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join(''));
      f.querySelectorAll('[data-f]').forEach(el => { el.value = st[el.dataset.f]; el.onchange = () => { st[el.dataset.f] = el.value.trim(); load(); }; });
    }
    $('prL').innerHTML = d.items.length ? `<p class="hint">${nf.format(d.total)} تغيير موثّق</p><ol class="dtl prl">${d.items.map(c => `<li><time>${c.date ? date(c.date) : 'بدون تاريخ'}</time><b><a href="${esc(c.url)}" data-go>${esc(c.name)}</a> · ${esc(c.typeName)}</b><span>${c.fromRank ? `من «${esc(c.fromRank)}»` : ''}${c.toRank ? ` إلى «${esc(c.toRank)}»` : ''}${c.fromSector ? ` · من قطاع ${esc(c.fromSector)}` : ''}${c.sector ? ` · ${esc(c.sector)}` : ''}</span>${c.note ? `<p>${esc(c.note)}</p>` : ''}${srcHtml(c.sources)}</li>`).join('')}</ol>`
      : `<div class="empty">${Object.values(st).some(Boolean) ? 'ما في تغييرات موثّقة بهالفلاتر' : 'للحين ما في تغييرات موثّقة. أي تغيير في رتب القطاعات يوصل للإدارة، وينعرض هني بعد ما يتأكد بمصدر'}</div>`;
  }
  load();
}

// ---------- شبكة العلاقات ----------
async function pageRelations() {
  const P = new URLSearchParams(location.search);
  const d = await get('relations');
  const st = { types: new Set(Object.keys(d.types)), status: 'all', co: false, focus: P.get('focus') || '', q: '' };
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🕸️ علاقات الشخصيات</span>${head('شبكة العلاقات', 'التحالفات والخلافات والعلاقات الإدارية بين شخصيات البلدة (داخل اللعبة بس)، وكل علاقة مع المقاطع اللي تثبتها')}
    <div class="ftypes" id="rlT">${Object.entries(d.types).map(([k, v]) => `<button class="on rt-b rt-${k}" data-t="${k}">${esc(v)}</button>`).join('')}</div>
    <div class="rl-ctl"><select id="rlS"><option value="all">كل الفترات</option><option value="current">العلاقات الحالية</option><option value="past">العلاقات السابقة</option></select>
      <input id="rlQ" type="search" placeholder="دوّر على شخصية…"><label class="rl-co"><input type="checkbox" id="rlCo"> اعرض الظهور المشترك</label></div>
    <p class="hint">الخطوط الملوّنة علاقات مسجّلة بمصادر (المتقطعة غير مؤكدة). الخطوط الرمادية «ظهور مشترك»: يعني الاسمين انكتبوا مع بعض في عناوين مقاطع، <b>وهذا مو دليل على علاقة</b>.</p>
    <div class="rl-g"><svg id="rlSvg" viewBox="0 0 800 600" role="img" aria-label="شبكة العلاقات"></svg></div>
    <div id="rlInfo"></div><div id="rlList"></div></section></div>`;
  const svg = $('rlSvg');
  if (!d.nodes.length) { svg.parentElement.outerHTML = '<div class="empty">للحين ما في علاقات مسجّلة. العلاقات تنضاف من الإدارة مع المقاطع اللي تثبتها.</div>'; return; }
  // توزيع النقاط بقوى بسيطة (تجاذب على الخطوط وتنافر بين النقاط)
  const N = d.nodes.map((n, i) => ({ ...n, x: 400 + 260 * Math.cos(i / d.nodes.length * 6.283), y: 300 + 200 * Math.sin(i / d.nodes.length * 6.283), vx: 0, vy: 0 }));
  const ix = Object.fromEntries(N.map((n, i) => [n.key, i]));
  const E = [...d.rels.map(r => ({ ...r, kind: 'rel' })), ...d.co.map(c => ({ ...c, kind: 'co' }))].filter(e => e.a in ix && e.b in ix);
  for (let it = 0; it < 300; it++) {
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) { const a = N[i], b = N[j]; let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy + .01, f = 1800 / d2; a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f; }
    for (const e of E) { const a = N[ix[e.a]], b = N[ix[e.b]], dx = b.x - a.x, dy = b.y - a.y, dd = Math.sqrt(dx * dx + dy * dy) || 1, f = (dd - 140) * (e.kind === 'rel' ? .02 : .006); a.vx += dx / dd * f * 10; a.vy += dy / dd * f * 10; b.vx -= dx / dd * f * 10; b.vy -= dy / dd * f * 10; }
    for (const n of N) { n.vx += (400 - n.x) * .002; n.vy += (300 - n.y) * .002; n.x += Math.max(-8, Math.min(8, n.vx)); n.y += Math.max(-8, Math.min(8, n.vy)); n.vx *= .6; n.vy *= .6; n.x = Math.max(60, Math.min(740, n.x)); n.y = Math.max(30, Math.min(570, n.y)); }
  }
  // نوزّع الشبكة على كامل المساحة
  { const xs = N.map(n => n.x), ys = N.map(n => n.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (const n of N) { n.x = x1 - x0 < 1 ? 400 : 90 + (n.x - x0) / (x1 - x0) * 620; n.y = y1 - y0 < 1 ? 300 : 60 + (n.y - y0) / (y1 - y0) * 470; } }
  function draw() {
    const vis = e => e.kind === 'co' ? st.co : st.types.has(e.type) && (st.status === 'all' || e.status === st.status);
    const ee = E.filter(vis), on = new Set(ee.flatMap(e => [e.a, e.b]));
    const nq = normAr(st.q), match = n => nq && normAr(n.name).includes(nq);
    const nb = st.focus ? new Set([st.focus, ...ee.filter(e => e.a === st.focus || e.b === st.focus).flatMap(e => [e.a, e.b])]) : null;
    svg.innerHTML = ee.map(e => { const a = N[ix[e.a]], b = N[ix[e.b]], dim = nb && !(nb.has(e.a) && nb.has(e.b));
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="${e.kind === 'co' ? 'eco' : 'er er-' + e.type}${e.kind === 'rel' && !e.ok ? ' eun' : ''}${e.status === 'past' ? ' epast' : ''}" style="opacity:${dim ? .12 : 1}" ${e.kind === 'co' ? `stroke-width="${Math.min(6, 1 + e.n / 4)}"` : ''}/>`; }).join('')
      + N.filter(n => on.has(n.key) || match(n)).map(n => { const dim = nb && !nb.has(n.key);
        return `<g class="nd${match(n) || n.key === st.focus ? ' hi' : ''}" data-k="${esc(n.key)}" style="opacity:${dim ? .25 : 1}"><circle cx="${n.x}" cy="${n.y}" r="26" class="hit"/><circle cx="${n.x}" cy="${n.y}" r="${n.kind === 'person' ? 9 : 11}" class="nk-${n.kind}"/><text x="${n.x}" y="${n.y + 26}" text-anchor="middle">${esc(n.name)}</text></g>`; }).join('');
    // القائمة تحت
    const list = ee.filter(e => e.kind === 'rel' && (!st.focus || e.a === st.focus || e.b === st.focus));
    $('rlList').innerHTML = list.length ? `<h3 class="sh3">العلاقات ${st.focus ? `<small>${esc(N[ix[st.focus]]?.name || '')}</small>` : ''}</h3><ul class="drel">${list.map(r => `<li><span class="rt rt-${r.type}">${esc(r.typeName)}</span><a href="${esc(r.aUrl)}" data-go>${esc(r.aName)}</a> ↔ <a href="${esc(r.bUrl)}" data-go>${esc(r.bName)}</a><small>${r.status === 'past' ? 'سابقة' : 'حالية'}${r.since ? ` · من ${date(r.since)}` : ''}${r.until ? ` لين ${date(r.until)}` : ''}</small>${okBadge(r.ok)}${r.note ? `<p>${esc(r.note)}</p>` : ''}${srcHtml(r.sources)}</li>`).join('')}</ul>`
      : st.co ? '' : '<p class="hint">ما في علاقات مسجّلة بهالفلاتر</p>';
    const co = st.co ? ee.filter(e => e.kind === 'co' && (!st.focus || e.a === st.focus || e.b === st.focus)).slice(0, 20) : [];
    if (co.length) $('rlList').insertAdjacentHTML('beforeend', `<h3 class="sh3">ظهور مشترك في العناوين <small>مو دليل على علاقة</small></h3><ul class="drel">${co.map(c => `<li><a href="${esc(c.aUrl)}" data-go>${esc(c.aName)}</a> و<a href="${esc(c.bUrl)}" data-go>${esc(c.bName)}</a><small>انكتبوا مع بعض في ${nf.format(c.n)} عنوان مقطع</small></li>`).join('')}</ul>`);
    $('rlInfo').innerHTML = st.focus ? `<p class="hint">مختار: <b>${esc(N[ix[st.focus]]?.name || '')}</b> · <a href="${esc(N[ix[st.focus]]?.url || '#')}" data-go>صفحته</a> · <button class="lnk" id="rlX">إلغاء الاختيار</button></p>` : '';
    const x = $('rlX'); if (x) x.onclick = () => { st.focus = ''; draw(); };
  }
  svg.onclick = e => { const g = e.target.closest('.nd'); if (!g) return; st.focus = st.focus === g.dataset.k ? '' : g.dataset.k; draw(); };
  $('rlT').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; st.types.has(b.dataset.t) ? st.types.delete(b.dataset.t) : st.types.add(b.dataset.t); b.classList.toggle('on'); draw(); };
  $('rlS').onchange = e => { st.status = e.target.value; draw(); };
  $('rlCo').onchange = e => { st.co = e.target.checked; draw(); };
  $('rlQ').oninput = e => { st.q = e.target.value.trim(); const m = N.find(n => st.q && normAr(n.name).includes(normAr(st.q))); if (m) st.focus = m.key; draw(); };
  if (st.focus && !(st.focus in ix)) st.focus = '';
  draw();
}

// ---------- مؤشر النفوذ ----------
const ikey = k => k.replace(/^p:/, 'p-');
function spark(vals, w = 120, h = 30) {
  const mx = Math.max(1, ...vals), st = w / Math.max(1, vals.length - 1);
  return `<svg class="spk" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><polyline points="${vals.map((v, i) => `${(w - i * st).toFixed(1)},${(h - 2 - v / mx * (h - 4)).toFixed(1)}`).join(' ')}"/></svg>`;
}
async function pageInfluence() {
  const P = new URLSearchParams(location.search); let per = ['day', 'week', 'month'].includes(P.get('p')) ? P.get('p') : 'week';
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">📈 مؤشر النفوذ</span>${head('أكثر الشخصيات انتشاراً', 'محسوب من مقاطع الأرشيف الحقيقية. يقيس الانتشار الإعلامي في المقاطع، <b>مو القوة الحقيقية داخل اللعبة</b>')}
    <div class="ftypes" id="inP">${[['day', 'اليوم'], ['week', 'هالأسبوع'], ['month', 'هالشهر']].map(([k, v]) => `<button class="${k === per ? 'on' : ''}" data-p="${k}">${v}</button>`).join('')}</div>
    <div id="inL"><div class="sk-w">${'<div class="sk-r"></div>'.repeat(4)}</div></div>
    <details class="fpanel"><summary>🧮 كيف ينحسب المؤشر؟</summary><div style="padding:0 14px 14px" id="inF"></div></details><a class="hslink" href="/observatory" data-go>🛰️ المرصد الإعلامي الكامل: القطاعات والقنوات والأحداث والرسوم وتصدير CSV ‹</a></section></div>`;
  async function load() {
    history.replaceState(null, '', '/influence' + (per !== 'week' ? '?p=' + per : ''));
    let d; try { d = await get('influence?period=' + per); } catch { $('inL').innerHTML = '<div class="empty">ما قدرنا نجيب المؤشر، جرّب مرة ثانية</div>'; return; }
    const lbl = { day: 'آخر ٢٤ ساعة', week: 'آخر ٧ أيام', month: 'آخر ٣٠ يوم' }[per];
    $('inF').innerHTML = `<p class="hint">${esc(d.formula)}</p><p class="hint">نحسب النقاط لـ${lbl}، ونقارنها بنفس المدة اللي قبلها عشان نعرف مين طلع ومين نزل. المقاطع هي اللي انكتب اسم الشخصية في عنوانها. «نسبة الذكر» = كم بالمية من كل مقاطع الفترة ذكرته.</p>${d.growth ? `<p class="hint">${esc(d.growth)}</p>` : ''}`;
    if (!d.items.length) { $('inL').innerHTML = `<div class="empty">ما نزل أي مقطع عن الشخصيات في ${lbl}${d.totalPrev ? ` (الفترة اللي قبلها نزل ${nf.format(d.totalPrev)} مقطع)` : ''}. جرّب «هالشهر».</div>`; return; }
    $('inL').innerHTML = `<p class="hint">${nf.format(d.total)} مقطع نزل في ${lbl}</p><ol class="inl">${d.items.map(r => {
      const mv = r.prevRank ? r.prevRank - r.rank : null;
      return `<li><a href="/influence/${esc(ikey(r.key))}" data-go><span class="inr">${nf.format(r.rank)}</span>
        <span class="inb"><b>${esc(r.name)}</b><small>${nf.format(r.cur.C)} مقطع · ${nf.format(r.cur.K)} قناة · ${nc.format(r.cur.V)} مشاهدة · نسبة الذكر ${nf.format(r.share)}٪</small>
        ${r.why.length ? `<small class="inw">${r.why.map(esc).join(' · ')}</small>` : ''}</span>
        <span class="inm">${mv === null ? '<i class="new">جديد</i>' : mv > 0 ? `<i class="up">▲ ${nf.format(mv)}</i>` : mv < 0 ? `<i class="dn">▼ ${nf.format(-mv)}</i>` : '<i class="eq">=</i>'}<b>${nf.format(r.cur.score)}</b><small>نقطة</small></span></a></li>`; }).join('')}</ol>`;
  }
  $('inP').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; per = b.dataset.p; $('inP').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); load(); };
  load();
}
function barChart(rows, key, label) {
  const mx = Math.max(1, ...rows.map(r => r[key])), W = 600, H = 170, bw = W / rows.length;
  return `<svg class="ich" viewBox="0 0 ${W} ${H + 26}" role="img" aria-label="${esc(label)}">${rows.map((r, i) => { const h = r[key] / mx * H, x = W - (i + 1) * bw; return `<rect x="${(x + 4).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${(bw - 8).toFixed(1)}" height="${Math.max(h, r[key] ? 2 : 0).toFixed(1)}" rx="3"><title>${esc(r.lbl)}: ${r[key]}</title></rect>${r[key] ? `<text x="${(x + bw / 2).toFixed(1)}" y="${(H - h - 5).toFixed(1)}" text-anchor="middle">${nf.format(Math.round(r[key]))}</text>` : ''}<text class="xl" x="${(x + bw / 2).toFixed(1)}" y="${H + 18}" text-anchor="middle">${esc(r.short)}</text>`; }).join('')}</svg>`;
}
async function pageInfluenceOne(k) {
  const d = await get('influence/' + k);
  document.title = d.name + ' — مؤشر النفوذ';
  const mo = new Intl.DateTimeFormat('ar-u-nu-latn', { month: 'short', timeZone: 'UTC' });
  const months = d.months.map(m => ({ ...m, lbl: m.month, short: mo.format(new Date(m.month + '-01T00:00:00Z')) }));
  const weeks = d.weeks.map(w => ({ ...w, lbl: 'أسبوع ينتهي ' + w.end, short: w.end.slice(8) + '/' + w.end.slice(5, 7) }));
  view.innerHTML = `<div class="wrap"><section class="sec"><a class="back" href="/influence" data-go>${I.back} مؤشر النفوذ</a>
    <span class="kicker">📈 إحصائيات تاريخية</span>${head(esc(d.name), 'الانتشار في مقاطع الأرشيف، مو القوة داخل اللعبة')}
    <div class="sc-sum"><div><b>${nf.format(d.total)}</b><span>مقطع ذكره</span></div><div><b>${nc.format(d.views)}</b><span>مشاهدة</span></div><div><b>${d.first ? date(d.first) : '—'}</b><span>أول مقطع</span></div></div>
    <p class="hint">${d.growth ? `نمو المشاهدات من ${date(d.growth.from)} إلى ${date(d.growth.to)}: ${d.growth.pct === null ? 'جديد' : (d.growth.pct >= 0 ? '+' : '') + nf.format(d.growth.pct) + '٪'}` : esc(d.growthNote || '')}</p>
    <h3 class="sh3">النقاط أسبوع بأسبوع <small>آخر ١٢ أسبوع</small></h3>${barChart(weeks, 'score', 'النقاط الأسبوعية')}
    <h3 class="sh3">المقاطع شهر بشهر <small>آخر ١٢ شهر</small></h3>${barChart(months, 'C', 'المقاطع الشهرية')}
    ${d.channels.length ? `<h3 class="sh3">القنوات اللي تنزّل عنه</h3><div class="chips">${d.channels.map(c => `<span class="chip">${esc(c.name)} · ${nf.format(c.n)}</span>`).join('')}</div>` : ''}
    ${d.top.length ? `<h3 class="sh3">أكثر مقاطعه مشاهدة</h3><div class="slist">${d.top.map(clipRow).join('')}</div>` : ''}
    <p class="hint" style="margin-top:14px"><a href="${esc(d.url)}" data-go>صفحته في الموقع ‹</a></p>
    <details class="fpanel"><summary>🧮 كيف ينحسب؟</summary><p class="hint" style="padding:0 14px 14px">${esc(d.formula)}</p></details></section></div>`;
}

// ---------- صف مقطع (يوتيوب يشتغل هني، ريلز كيك تفتح صفحتها) ----------
const thOk = u => thumbOk(u) || (/^\/kclip\/[\w-]+\.jpg$/.test(u || '') ? u : '');
function clipRow(c) {
  const meta = `<small>${[esc(c.ch || ''), c.views ? nc.format(c.views) + ' مشاهدة' : '', c.t ? date(c.t) : ''].filter(Boolean).join(' · ')}</small>`;
  const inner = `<span class="sth"><img src="${esc(thOk(c.thumb))}" alt="" loading="lazy"></span><span class="sbd"><b>${esc(c.title)}</b>${meta}</span>`;
  if (c.id.startsWith('k:')) return `<a class="srow" href="${esc(c.url)}" data-go data-clip="${esc(c.id)}">${inner}</a>`;
  store.set(c.id, { id: c.id, title: c.title, channelTitle: c.ch, thumb: c.thumb, views: c.views, publishedAt: c.t });
  return `<button class="srow" data-play="${esc(c.id)}" data-clip="${esc(c.id)}">${inner}</button>`;
}
const peopleChips = L => L && L.length ? `<div class="chips">${L.map(p => `<a class="chip" href="${esc(p.url)}" data-go>${esc(p.name)}</a>`).join('')}</div>` : '';

// ---------- نموذج طلب تحقق / بلاغ ----------
function reqForm(kind, target) {
  const t = kind === 'report';
  return `<details class="fpanel rqf"><summary>${t ? '🚩 شفت معلومة غلط؟ بلّغنا' : '🔎 سمعت خبر وتبي نتحقق منه؟'}</summary>
    <form class="rqform" data-kind="${kind}" data-target="${esc(target || '')}">
      <label>${t ? 'وش الغلط؟ وش الصحيح حسب علمك؟' : 'وش الخبر؟'}<textarea name="text" rows="3" maxlength="800" required></textarea></label>
      <label>رابط يثبت كلامك (اختياري)<input name="link" type="url" inputmode="url" placeholder="https://"></label>
      <button class="btn primary" type="submit">أرسل للإدارة</button>
      <p class="hint">الإدارة تراجع كل طلب بنفسها، وما ينعرض شي إلا بعد التحقق بمصدر.</p></form></details>`;
}
document.addEventListener('submit', async e => {
  const f = e.target.closest('.rqform'); if (!f) return; e.preventDefault();
  const b = f.querySelector('button'); b.disabled = true;
  try { await post('fact-request', { kind: f.dataset.kind, target: f.dataset.target, text: f.text.value, link: f.link.value.trim() }); f.innerHTML = '<p class="rqok">✓ وصل طلبك للإدارة. شكراً لك</p>'; }
  catch (err) { toast(err.message || 'ما وصل، جرّب مرة ثانية'); b.disabled = false; }
});

// ---------- حقيقة أم إشاعة ----------
const FC = { confirmed: '✅', unconfirmed: '❔', false: '❌', checking: '⏳', incomplete: '🧩' };
async function pageFacts() {
  const P = new URLSearchParams(location.search); let stt = P.get('status') || '';
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🧐 مركز التحقق</span>${head('حقيقة أم إشاعة؟', 'أخبار وإشاعات عن أحداث وشخصيات البلدة (داخل اللعبة)، وكل خبر مع تصنيفه وسببه ومصادره')}
    <div class="ftypes" id="fcT"></div><div id="fcL"><div class="sk-w">${'<div class="sk-r"></div>'.repeat(3)}</div></div>${reqForm('check')}</section></div>`;
  async function load() {
    history.replaceState(null, '', '/facts' + (stt ? '?status=' + stt : ''));
    let d; try { d = await get('facts' + (stt ? '?status=' + stt : '')); } catch { $('fcL').innerHTML = '<div class="empty">ما قدرنا نجيب الأخبار، جرّب مرة ثانية</div>'; return; }
    const all = Object.values(d.counts).reduce((a, b) => a + b, 0);
    $('fcT').innerHTML = `<button class="${stt ? '' : 'on'}" data-s="">الكل · ${nf.format(all)}</button>` + Object.entries(d.types).map(([k, v]) => `<button class="${k === stt ? 'on' : ''}" data-s="${k}">${FC[k]} ${esc(v)} · ${nf.format(d.counts[k])}</button>`).join('');
    $('fcL').innerHTML = d.items.length ? `<div class="fcl">${d.items.map(c => `<a class="fcc fc-${c.status}" href="/facts/${esc(c.id)}" data-go><span class="fcs">${FC[c.status]} ${esc(c.label)}</span><b>${esc(c.title)}</b><small>${esc((c.reason || '').slice(0, 140))}${(c.reason || '').length > 140 ? '…' : ''}</small><small class="fcm">آخر تحقق ${date(c.checkedAt)} · ${nf.format(c.srcN)} مصدر · ${nf.format(c.clipN)} مقطع</small></a>`).join('')}</div>`
      : `<div class="empty">${stt ? 'ما في أخبار بهالتصنيف' : 'للحين ما في أخبار مفحوصة. إذا سمعت خبر عن البلدة وتبي نتحقق منه، أرسله من تحت'}</div>`;
  }
  $('fcT').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; stt = b.dataset.s; load(); };
  load();
}
async function pageFact(fid) {
  const c = await get('facts/' + fid); document.title = c.title + ' — حقيقة أم إشاعة';
  view.innerHTML = `<div class="wrap"><section class="sec"><a class="back" href="/facts" data-go>${I.back} حقيقة أم إشاعة</a>
    <div class="fcv fc-${c.status}"><span class="fcs big">${FC[c.status]} ${esc(c.label)}</span><h1>${esc(c.title)}</h1>${c.claim ? `<p class="fcq">«${esc(c.claim)}»</p>` : ''}<small>آخر تحقق: ${date(c.checkedAt)}</small></div>
    <h3 class="sh3">ليش صنّفناه «${esc(c.label)}»؟</h3><p class="fcr">${esc(c.reason)}</p>
    ${c.sources.length ? `<h3 class="sh3">المصادر والأدلة</h3><ul class="fsrc">${c.sources.map(s => `<li><a href="${esc(s.url)}" ${s.url.startsWith('/') ? 'data-go' : 'target="_blank" rel="noopener nofollow"'}>${esc(s.label)}</a></li>`).join('')}</ul>` : c.clips.length ? '' : '<p class="hint">ما في مصادر مكتوبة لهالخبر لين الحين.</p>'}
    ${c.clips.length ? `<h3 class="sh3">المقاطع المتعلقة</h3><div class="slist">${c.clips.map(clipRow).join('')}</div>` : ''}
    ${c.people.length ? `<h3 class="sh3">الشخصيات</h3>${peopleChips(c.people)}` : ''}
    ${c.history.length > 1 ? `<h3 class="sh3">سجل التحقق</h3><ol class="dtl">${c.history.map(h => `<li><time>${date(h.at)}</time><b>${FC[h.status]} ${esc(h.label)}</b>${h.reason ? `<p>${esc(h.reason.slice(0, 220))}</p>` : ''}</li>`).join('')}</ol>` : ''}
    ${reqForm('report', '/facts/' + c.id)}</section></div>`;
}

// ---------- وثائقيات البلدة ----------
const docProg = () => { try { return JSON.parse(localStorage.getItem('mt_docprog') || '{}'); } catch { return {}; } };
function setDocProg(did, ch, title) { try { const p = docProg(); p[did] = { ch, title, at: Date.now() }; localStorage.setItem('mt_docprog', JSON.stringify(p)); } catch {} }
const period = d => d.from ? (d.to && d.to !== d.from ? `${date(d.from)} ← ${date(d.to)}` : date(d.from)) : '';
const docCard = (d, pr) => `<a class="dcc" href="/docs/${esc(d.id)}" data-go><span class="dcv">${d.cover ? `<img src="${esc(thOk(d.cover))}" alt="" loading="lazy">` : '<i>🎞️</i>'}</span><span class="dcb"><small class="stp">${esc(d.catLabel)}</small><b>${esc(d.title)}</b><small>${nf.format(d.chN)} فصل${period(d) ? ' · ' + period(d) : ''}${d.gapN ? ` · ${nf.format(d.gapN)} بدون مصدر` : ''}</small>${pr ? `<small class="dpr">▶ كمل من: ${esc(pr.title)}</small>` : ''}</span></a>`;
async function pageDocs() {
  const P = new URLSearchParams(location.search); let cat = P.get('cat') || '';
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🎞️ وثائقيات البلدة</span>${head('قصص البلدة من مصادرها', 'أحداث ميستري تاون مرتبة فصول، كل فصل بتاريخه ومقاطعه الأصلية. اللي ما له مصدر مكتوب عليه بوضوح')}
    <div class="ftypes" id="dcT"></div><div id="dcL"><div class="sk-w">${'<div class="sk-r"></div>'.repeat(3)}</div></div></section></div>`;
  async function load() {
    history.replaceState(null, '', '/docs' + (cat ? '?cat=' + cat : ''));
    let d; try { d = await get('docs' + (cat ? '?cat=' + cat : '')); } catch { $('dcL').innerHTML = '<div class="empty">ما قدرنا نجيب الوثائقيات، جرّب مرة ثانية</div>'; return; }
    const all = Object.values(d.counts).reduce((a, b) => a + b, 0), pr = docProg();
    $('dcT').innerHTML = all ? `<button class="${cat ? '' : 'on'}" data-c="">الكل · ${nf.format(all)}</button>` + Object.entries(d.cats).filter(([k]) => d.counts[k]).map(([k, v]) => `<button class="${k === cat ? 'on' : ''}" data-c="${k}">${esc(v)} · ${nf.format(d.counts[k])}</button>`).join('') : '';
    const cont = d.items.filter(x => pr[x.id]).sort((a, b) => pr[b.id].at - pr[a.id].at);
    $('dcL').innerHTML = d.items.length ? (cont.length && !cat ? `<h3 class="sh3">كمل المشاهدة</h3><div class="dcl">${cont.slice(0, 3).map(x => docCard(x, pr[x.id])).join('')}</div><h3 class="sh3">كل الوثائقيات</h3>` : '') + `<div class="dcl">${d.items.map(x => docCard(x)).join('')}</div>`
      : '<div class="empty">للحين ما في وثائقيات منشورة. كل وثائقي ينكتب من المقاطع والمصادر الحقيقية بس، وينزل هني أول ما يجهز</div>';
  }
  $('dcT').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; cat = b.dataset.c; load(); };
  load();
}
async function pageDoc(did) {
  const d = await get('docs/' + did); document.title = d.title + ' — وثائقيات البلدة';
  const pr = docProg()[d.id];
  view.innerHTML = `<div class="wrap"><section class="sec"><a class="back" href="/docs" data-go>${I.back} الوثائقيات</a>
    <div class="dch">${d.cover ? `<img src="${esc(thOk(d.cover))}" alt="">` : ''}<div><small class="stp">${esc(d.catLabel)}</small><h1>${esc(d.title)}</h1>${d.summary ? `<p>${esc(d.summary)}</p>` : ''}<small>${nf.format(d.chN)} فصل${period(d) ? ' · ' + period(d) : ''}</small></div></div>
    ${pr && d.chapters.some(c => c.id === pr.ch) ? `<button class="btn primary" id="dcGo">▶ كمل من: ${esc(pr.title)}</button>` : ''}
    ${d.gapN ? `<p class="dgapn">⚠️ ${nf.format(d.gapN)} من الفصول ما لها مصادر، ومكتوب عليها «بدون مصدر». ما كتبنا فيها أحداث ما نقدر نثبتها.</p>` : ''}
    ${d.people.length ? `<h3 class="sh3">الشخصيات المشاركة</h3>${peopleChips(d.people)}` : ''}
    <h3 class="sh3">الفصول</h3><ol class="dchs">${d.chapters.map((c, i) => `<li class="dchp${c.gap ? ' gap' : ''}" id="ch-${esc(c.id)}" data-ch="${esc(c.id)}" data-t="${esc(c.title)}">
      <div class="dchn"><span>${nf.format(i + 1)}</span></div><div class="dchb"><time>${c.date ? date(c.date) : 'بدون تاريخ'}</time><h3>${esc(c.title)}</h3>
      ${c.gap ? `<p class="dgap">⚠️ بدون مصدر: ما عندنا مقاطع أو مصادر توثّق هالجزء${c.text ? '. ملاحظة الإدارة: ' + esc(c.text) : ''}</p>` : `${c.text ? `<p>${esc(c.text)}</p>` : ''}${srcHtml(c.sources)}`}
      ${c.people.length ? peopleChips(c.people) : ''}${c.clips.length ? `<div class="slist">${c.clips.map(clipRow).join('')}</div>` : ''}</div></li>`).join('')}</ol>
    ${d.related.length ? `<h3 class="sh3">وثائقيات قريبة من هالموضوع</h3><div class="dcl">${d.related.map(x => docCard(x)).join('')}</div>` : ''}
    ${reqForm('report', '/docs/' + d.id)}</section></div>`;
  if ($('dcGo')) $('dcGo').onclick = () => document.getElementById('ch-' + pr.ch)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  // آخر نقطة: آخر فصل وصلت له أو شغّلت مقطع منه
  const mark = el => el && setDocProg(d.id, el.dataset.ch, el.dataset.t);
  view.querySelector('.dchs').addEventListener('click', e => { if (e.target.closest('[data-clip]')) mark(e.target.closest('.dchp')); });
  if ('IntersectionObserver' in window) { const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) mark(x.target); }), { rootMargin: '0px 0px -60% 0px' }); view.querySelectorAll('.dchp').forEach(el => io.observe(el)); }
}

// ================= بلدتي الخاصة =================
// كل شي محفوظ في جهازك. المزامنة اختيارية برمز سري، وتقدر تمسح كل شي متى ما تبي
const histOff = () => LS.get('mt_histoff', false) === true;
function histAdd(it) {
  if (!it || !it.id || histOff()) return;
  const h = LS.get('mt_hist', []).filter(x => x.id !== it.id);
  h.unshift({ id: it.id, title: String(it.title || '').slice(0, 160), thumb: it.thumb || '', ch: it.ch || '', at: Date.now() });
  LS.set('mt_hist', h.slice(0, 150)); syncSoon();
}
const isSaved = id => LS.get('mt_saved', []).some(x => x.id === id);
function toggleSave(it) {
  let s = LS.get('mt_saved', []); const on = !s.some(x => x.id === it.id);
  s = on ? [{ id: it.id, title: String(it.title || '').slice(0, 160), thumb: it.thumb || '', ch: it.ch || '', at: Date.now() }, ...s].slice(0, 300) : s.filter(x => x.id !== it.id);
  LS.set('mt_saved', s); syncSoon(); toast(on ? '🔖 انحفظ في «بلدتي»' : 'شلناه من المحفوظات'); return on;
}
function saveBtn(b, it) {
  if (!b) return; b.hidden = false;
  const paint = () => { const on = isSaved(it.id); b.classList.toggle('on', on); b.querySelector('span').textContent = on ? 'محفوظ ✓' : 'احفظ'; };
  paint(); b.onclick = () => { toggleSave(it); paint(); };
}
const itemUrl = it => it.id.startsWith('k:') ? '/r/' + it.id.slice(2) : '/v/' + it.id;
function itRow(it, del) {
  const inner = `<span class="sth"><img src="${esc(thOk(it.thumb))}" alt="" loading="lazy"></span><span class="sbd"><b>${esc(it.title)}</b><small>${esc(it.ch)}${it.at ? ' · ' + ago(new Date(it.at).toISOString()) : ''}</small></span>`;
  const main = it.id.startsWith('k:') ? `<a class="srow" href="${esc(itemUrl(it))}" data-go>${inner}</a>` : (store.set(it.id, { id: it.id, title: it.title, channelTitle: it.ch, thumb: it.thumb }), `<button class="srow" data-play="${esc(it.id)}">${inner}</button>`);
  return `<div class="mrow">${main}${del ? `<button class="mdel" data-${del}="${esc(it.id)}" aria-label="شيل">✕</button>` : ''}</div>`;
}

// ---- المزامنة ----
const SYNC_KEYS = ['mt_follow', 'mt_livef', 'mt_fav', 'mt_saved', 'mt_hist', 'mt_docprog', 'mt_vodpos', 'mt_bd', 'mt_pz', 'mt_theme', 'mt_me', 'mt_notif', 'mt_histoff'];
const syncInfo = () => LS.get('mt_sync', null);
function snapshot() { const o = {}; for (const k of SYNC_KEYS) { try { const v = localStorage.getItem(k); if (v !== null) o[k] = k === 'mt_theme' ? v : JSON.parse(v); } catch {} } return o; }
function byId(a, b, key = 'id') { const m = new Map(); for (const x of [...(b || []), ...(a || [])]) { const k = typeof x === 'object' ? x[key] : x; const o = m.get(k); if (!o || (x.at || 0) > (o.at || 0)) m.set(k, x); } return [...m.values()]; }
function mergeData(L, R) {
  const o = { ...R, ...L };
  o.mt_follow = byId(L.mt_follow, R.mt_follow);
  o.mt_livef = [...new Set([...(R.mt_livef || []), ...(L.mt_livef || [])])];
  o.mt_saved = byId(L.mt_saved, R.mt_saved).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 300);
  o.mt_hist = byId(L.mt_hist, R.mt_hist).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 150);
  const dp = { ...(R.mt_docprog || {}) }; for (const [k, v] of Object.entries(L.mt_docprog || {})) if (!dp[k] || (v.at || 0) > (dp[k].at || 0)) dp[k] = v; o.mt_docprog = dp;
  const vp = { ...(R.mt_vodpos || {}) }; for (const [k, v] of Object.entries(L.mt_vodpos || {})) if (!vp[k] || (v.at || 0) > (vp[k].at || 0)) vp[k] = v; o.mt_vodpos = vp;
  const fv = { ...(R.mt_fav || {}), ...(L.mt_fav || {}) }; for (const k of ['sectors', 'streams']) fv[k] = [...new Set([...((R.mt_fav || {})[k] || []), ...((L.mt_fav || {})[k] || [])])]; o.mt_fav = fv;
  const bl = L.mt_bd || {}, br = R.mt_bd || {}, bd = { ...br, ...bl };
  for (const k of new Set([...Object.keys(bl), ...Object.keys(br)])) { const a = bl[k], b = br[k]; if (Array.isArray(a) || Array.isArray(b)) bd[k] = [...new Set([...(b || []), ...(a || [])])]; else if (typeof a === 'number' || typeof b === 'number') bd[k] = Math.max(+a || 0, +b || 0); }
  o.mt_bd = bd;
  const pl = L.mt_pz || {}, pr = R.mt_pz || {}; o.mt_pz = { ...pr, ...pl, days: { ...(pr.days || {}), ...(pl.days || {}) }, best: Math.max(pl.best || 0, pr.best || 0) };
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return o;
}
function applyData(d) { for (const k of SYNC_KEYS) if (k in d) { try { localStorage.setItem(k, k === 'mt_theme' ? String(d[k]) : JSON.stringify(d[k])); } catch {} } }
let syncT = 0, syncBusy = false;
function syncSoon() { if (!syncInfo()) return; clearTimeout(syncT); syncT = setTimeout(syncNow, 4000); }
async function syncNow(pullFirst) {
  const si = syncInfo(); if (!si || syncBusy) return; syncBusy = true;
  try {
    if (pullFirst) { const r = await post('sync/pull', { code: si.code }); applyData(mergeData(snapshot(), r.data || {})); si.rev = r.rev; }
    for (let i = 0; i < 3; i++) {
      const r = await post('sync/push', { code: si.code, rev: si.rev, data: snapshot() });
      if (r.conflict) { applyData(mergeData(snapshot(), r.data || {})); si.rev = r.rev; continue; }
      si.rev = r.rev; si.at = Date.now(); break;
    }
    LS.set('mt_sync', si);
  } catch (e) { if (/ما لقينا/.test(e.message || '')) { localStorage.removeItem('mt_sync'); } }
  finally { syncBusy = false; }
}
// أول ما يفتح الموقع: نجيب آخر شي من أجهزتك الثانية، وقبل ما تطلع نرسل آخر شي
if (syncInfo()) setTimeout(() => syncNow(true), 2500);
document.addEventListener('visibilitychange', () => { if (document.hidden && syncInfo()) { clearTimeout(syncT); syncNow(); } });

async function pageMe() {
  const me = LS.get('mt_me'), fav = LS.get('mt_fav'), fl = follows(), si = syncInfo();
  const badges = new Set(LS.get('mt_bd').got || []);
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🏠 بلدتي</span>${head(me.name ? `أهلاً ${esc(me.name)} 👋` : 'بلدتي الخاصة', 'كل اللي يخصك في البلدة بمكان واحد. محفوظ في جهازك، ومحد يشوفه غيرك')}
    <nav class="mnav">${[['mcont', '▶ كمل'], ['mfeed', '📰 يهمك'], ['mfol', '⭐ متابعاتي'], ['msave', '🔖 المحفوظات'], ['mhist', '🕘 السجل'], ['mlive', '🔴 البثوث'], ['mbd', '🏅 الشارات'], ['macc', '👤 حسابك'], ['mnot', '🔔 الإشعارات'], ['msync', '🔄 المزامنة'], ['mdata', '🗂️ بياناتي']].map(([i, t]) => `<a href="#${i}">${t}</a>`).join('')}</nav>
    <div id="mcont" class="mblk"></div>
    <div id="mfeed" class="mblk"><h3 class="sh3">📰 أخبار ومقاطع تهمك</h3><div id="mfeedB"><div class="sk-w"><div class="sk-r"></div></div></div></div>
    <div id="mfol" class="mblk"><h3 class="sh3">⭐ الشخصيات اللي تتابعها</h3>${fl.length ? `<div class="wchips">${fl.map(f => `<span class="wchip"><a href="/wiki/${esc(f.id)}" data-go>${esc(f.name)}</a><button data-follow="${esc(f.id)}" data-fname="${esc(f.name)}" class="on" aria-label="الغِ المتابعة">✕</button></span>`).join('')}</div>` : '<p class="hint">ما تتابع أحد للحين. افتح أي شخصية في <a href="/wiki" data-go>الموسوعة</a> واضغط «☆ تابع».</p>'}
      <h3 class="sh3">🏛️ قطاعاتك المفضلة</h3><div class="chips" id="mSec"><span class="hint">…</span></div></div>
    <div id="msave" class="mblk"></div><div id="mhist" class="mblk"></div>
    <div id="mlive" class="mblk"><h3 class="sh3">🔴 بثوثك المفضلة</h3><div id="mliveB"><span class="hint">…</span></div></div>
    <div id="mbd" class="mblk"><h3 class="sh3">🏅 شاراتك <small>${nf.format(badges.size)} من ${nf.format(BADGES.length)}</small></h3><div class="mbdg">${BADGES.map(([id, ic, t, d]) => `<span class="${badges.has(id) ? 'on' : ''}" title="${esc(d)}">${ic}<small>${esc(t)}</small></span>`).join('')}</div><a class="more" href="/badges" data-go>كل الشارات وكيف تاخذها ‹</a></div>
    <div id="macc" class="mblk"></div><div id="mnot" class="mblk"></div><div id="msync" class="mblk"></div>
    <div id="mdata" class="mblk"><h3 class="sh3">🗂️ بياناتك</h3>
      <p class="hint">كل بياناتك (متابعاتك، محفوظاتك، سجلك، شاراتك) محفوظة في متصفح جهازك بس. ما نطلب اسمك الحقيقي ولا إيميلك ولا رقمك. لو شغّلت المزامنة، تنحفظ نسخة عندنا مربوطة برمزك السري بس.</p>
      <div class="mbtns"><button class="btn ghost" id="mExp">⬇️ نزّل نسخة من بياناتك</button><button class="btn ghost" id="mHistDel">🧹 امسح سجل المشاهدة</button><button class="btn ghost danger" id="mAllDel">🗑️ امسح كل بياناتي</button></div></div>
  </section></div>`;
  // كمل من وين وقفت
  const pr = docProg(), hist = LS.get('mt_hist', []);
  (async () => {
    let docsL = []; const ids = Object.keys(pr);
    if (ids.length) { try { const d = await get('docs'); docsL = d.items.filter(x => pr[x.id]).sort((a, b) => pr[b.id].at - pr[a.id].at).slice(0, 3); } catch {} }
    const vp = Object.entries(vodPos()).sort((a, b) => b[1].at - a[1].at).slice(0, 2);
    $('mcont').innerHTML = `<h3 class="sh3">▶ كمل من وين وقفت</h3>` + (vp.length ? `<div class="dcl" style="margin-bottom:10px">${vp.map(([u, p]) => strCard({ uuid: u, title: p.title, name: p.name, duration: p.dur, date: new Date(p.at).toISOString() }, p)).join('')}</div>` : '') + (docsL.length || hist.length ? `${docsL.length ? `<div class="dcl">${docsL.map(x => docCard(x, pr[x.id])).join('')}</div>` : ''}${hist.length ? `<div class="slist" style="margin-top:10px">${hist.slice(0, 3).map(x => itRow(x)).join('')}</div>` : ''}` : '<p class="hint">أول ما تشوف مقطع أو تبدأ وثائقي، بيطلع لك هني عشان تكمل.</p>');
  })();
  // اللي يهمك
  (async () => {
    let secs = []; try { secs = (await get('promos')).sectors || []; } catch {}
    const fs = new Set(fav.sectors || []);
    $('mSec').innerHTML = secs.length ? secs.map(s => `<button class="chip ${fs.has(s) ? 'on' : ''}" data-fsec="${esc(s)}">${fs.has(s) ? '★' : '☆'} ${esc(s)}</button>`).join('') : '<span class="hint">ما قدرنا نجيب القطاعات</span>';
    const q = `ents=${fl.map(f => f.id).filter(x => /^[cf]\d+$/.test(x)).join(',')}&people=${fl.map(f => f.id).filter(x => x.startsWith('p:')).map(x => x.slice(2)).join(',')}&sectors=${encodeURIComponent([...fs].join(','))}`;
    if (!fl.length && !fs.size) { $('mfeedB').innerHTML = '<p class="hint">تابع شخصيات أو اختار قطاعاتك المفضلة من تحت، وبنجمع لك هني كل خبر ومقطع عنهم.</p>'; return; }
    try {
      const d = await get('myfeed?' + q);
      $('mfeedB').innerHTML = (d.news.length ? `<ol class="dtl">${d.news.slice(0, 4).map(n => `<li><time>${date(n.date)}</time><b><a href="/news/${esc(n.id)}" data-go>${esc(n.title)}</a></b><span class="hint">عن: ${n.why.map(esc).join('، ')}</span></li>`).join('')}</ol>` : '')
        + (d.clips.length ? `<div class="slist" style="margin-top:10px">${d.clips.slice(0, 5).map(v => clipRow({ id: v.id, title: v.title, ch: v.channelTitle, thumb: v.thumb, views: v.views, t: v.publishedAt })).join('')}</div>${d.clips.length > 5 ? '<a class="more" href="/watch" data-go>كل المقاطع عن متابعاتك ‹</a>' : ''}` : '')
        + (!d.news.length && !d.clips.length ? '<p class="hint">ما لقينا أخبار أو مقاطع عن متابعاتك للحين.</p>' : '');
    } catch { $('mfeedB').innerHTML = '<p class="hint">ما قدرنا نجيبها، جرّب بعدين</p>'; }
  })();
  // المحفوظات والسجل
  const paintSaved = () => { const s = LS.get('mt_saved', []); $('msave').innerHTML = `<h3 class="sh3">🔖 المحفوظات <small>${nf.format(s.length)}</small></h3>` + (s.length ? `<div class="slist">${s.slice(0, 10).map(x => itRow(x, 'unsave')).join('')}</div>` : '<p class="hint">اضغط «🔖 احفظ» تحت أي مقطع أو في الريلز، ويطلع هني.</p>'); };
  const paintHist = () => { const h = LS.get('mt_hist', []), off = histOff(); $('mhist').innerHTML = `<h3 class="sh3">🕘 سجل المشاهدة</h3><label class="mtog"><input type="checkbox" id="mHistOff" ${off ? '' : 'checked'}> سجّل اللي أشوفه</label>` + (h.length ? `<div class="slist">${h.slice(0, 8).map(x => itRow(x, 'unhist')).join('')}</div>` : `<p class="hint">${off ? 'السجل موقف.' : 'السجل فاضي.'}</p>`); $('mHistOff').onchange = e => { LS.set('mt_histoff', !e.target.checked); syncSoon(); paintHist(); }; };
  paintSaved(); paintHist();
  // البثوث
  const paintLive = async () => {
    let L = []; try { L = await get('kick'); } catch {}
    const favS = new Set(LS.get('mt_fav').streams || []), lf = new Set(liveF());
    const mine = L.filter(k => favS.has(k.slug) || lf.has(k.slug)), rest = L.filter(k => !favS.has(k.slug) && !lf.has(k.slug));
    $('mliveB').innerHTML = (mine.length ? `<div class="mlv">${mine.map(k => `<div class="mlvr"><a href="https://kick.com/${esc(k.slug)}" target="_blank" rel="noopener"><b>${k.live ? '<i class="lvdot"></i>' : ''}${esc(k.name)}</b><small>${k.live ? `يبث الحين · ${nf.format(k.viewers)} مشاهد` : 'مو يبث الحين'}</small></a>${liveBtn(k.slug, k.name)}<button class="mdel" data-unstream="${esc(k.slug)}" aria-label="شيل">✕</button></div>`).join('')}</div>` : '<p class="hint">اختار ستريمرز البلدة اللي تحبهم من تحت.</p>')
      + (rest.length ? `<details class="fpanel"><summary>➕ أضف بث</summary><div class="chips" style="padding:0 14px 14px">${rest.map(k => `<button class="chip" data-addstream="${esc(k.slug)}">${k.live ? '🔴 ' : ''}${esc(k.name)}</button>`).join('')}</div></details>` : '');
  };
  paintLive();
  // الحساب (للفصائل الجماعية)
  const paintAcc = async () => {
    const u = await meU(true);
    // الحسابات كانت للفصائل (انحذفت): يطلع الصندوق بس لمن عنده حساب، عشان يقدر يطلع أو يحذفه
    $('macc').hidden = !u; if (!u) return;
    $('macc').innerHTML = `<h3 class="sh3">👤 حسابك</h3>` + (u ? `<p class="hint">داخل باسم <b>${esc(u.name)}</b></p><div class="mbtns"><button class="btn ghost" id="mOut">خروج</button><button class="btn ghost danger" id="mDelAcc">🗑️ احذف حسابي</button></div>`
      : `<p class="hint">الحساب للفصائل الجماعية بس (اسم وكلمة سر، بدون إيميل). باقي «بلدتي» يشتغل بدون حساب.</p><button class="btn ghost" id="mIn">دخول / حساب جديد</button>`);
    if ($('mIn')) $('mIn').onclick = () => authBox(paintAcc);
    if ($('mOut')) $('mOut').onclick = async () => { await post('u/logout', {}).catch(() => {}); ME_U = null; paintAcc(); };
    if ($('mDelAcc')) $('mDelAcc').onclick = async () => { const pw = prompt('عشان نحذف حسابك نهائياً (ويطلع من فريقه)، اكتب كلمة السر:'); if (!pw) return; try { await post('u/delete', { pass: pw }); ME_U = null; toast('انحذف حسابك'); paintAcc(); } catch (err) { toast(err.message); } };
  };
  paintAcc();
  // الإشعارات
  const paintNot = () => {
    const n = LS.get('mt_notif'), on = notifOn(), can = 'Notification' in window && 'serviceWorker' in navigator;
    $('mnot').innerHTML = `<h3 class="sh3">🔔 الإشعارات</h3>` + (!can ? '<p class="hint">جهازك أو متصفحك ما يدعم الإشعارات. في الآيفون: ثبّت الموقع على الشاشة الرئيسية من زر المشاركة ← «إضافة إلى الشاشة الرئيسية»، وبعدها فعّلها من هني.</p>'
      : `<label class="mtog"><input type="checkbox" id="mNotOn" ${on ? 'checked' : ''}> الإشعارات شغّالة على هالجهاز</label>${on ? `<label class="mtog"><input type="checkbox" id="mNotF" ${n.follows === false ? '' : 'checked'}> مقطع جديد عن شخصية أتابعها</label><p class="hint">تنبيهات البث تتحكم فيها من زر 🔔 جنب كل بث فوق.</p>` : ''}`);
    if ($('mNotOn')) $('mNotOn').onchange = async () => { await toggleBell(); await syncFollows(); await syncLive(); paintNot(); };
    if ($('mNotF')) $('mNotF').onchange = async e => { const x = LS.get('mt_notif'); x.follows = e.target.checked; LS.set('mt_notif', x); syncSoon(); await syncFollows(); toast(e.target.checked ? 'بننبهك عن متابعاتك ✓' : 'وقّفنا تنبيهات المتابعات'); };
  };
  paintNot();
  // المزامنة
  const paintSync = () => {
    const s = syncInfo();
    $('msync').innerHTML = `<h3 class="sh3">🔄 المزامنة بين أجهزتك</h3>` + (s
      ? `<p class="hint">✓ المزامنة شغّالة${s.at ? ' · آخر مزامنة ' + ago(new Date(s.at).toISOString()) : ''}. نفس الرمز تدخله في جوالك الثاني أو الآيباد أو الكمبيوتر، وتصير بياناتك نفسها في الكل.</p>
        <div class="mcode"><code id="mCode">${esc(s.code.replace(/[A-Z2-9]/g, '•').replace(/^••/, 'MT'))}</code><button class="btn ghost" id="mShow">👁️ اظهر</button><button class="btn ghost" id="mCopy">📋 انسخ</button></div>
        <p class="mwarn">⚠️ هالرمز مثل المفتاح: اللي عنده يقدر يشوف ويغير بياناتك في الموقع. لا ترسله لأحد ولا تحطه في صورة.</p>
        <div class="mbtns"><button class="btn ghost" id="mSyncNow">🔄 زامن الحين</button><button class="btn ghost" id="mSyncOff">إيقاف المزامنة في هالجهاز</button><button class="btn ghost danger" id="mSyncDel">🗑️ امسح النسخة من الموقع</button></div>`
      : `<p class="hint">تبي متابعاتك ومحفوظاتك وشاراتك تكون نفسها في كل أجهزتك؟ سوّ رمز مزامنة، وادخله في جهازك الثاني. بدون إيميل ولا كلمة سر.</p>
        <div class="mbtns"><button class="btn primary" id="mSyncNew">✨ سوّ رمز مزامنة</button></div>
        <form id="mSyncIn" class="mcodein"><input name="c" placeholder="عندك رمز؟ اكتبه هني: MT-XXXX-…" autocomplete="off" autocapitalize="characters" dir="ltr"><button class="btn ghost">اربط</button></form>`);
    if (!s) {
      $('mSyncNew').onclick = async e => { e.target.disabled = true; try { const r = await post('sync/new', { data: snapshot() }); LS.set('mt_sync', { code: r.code, rev: r.rev, at: Date.now() }); paintSync(); $('mShow').click(); toast('✓ سوينا الرمز. خزّنه بمكان آمن'); } catch (err) { toast(err.message); e.target.disabled = false; } };
      $('mSyncIn').onsubmit = async e => { e.preventDefault(); const c = e.target.c.value.trim(); if (!c) return; try { const r = await post('sync/pull', { code: c }); applyData(mergeData(snapshot(), r.data || {})); LS.set('mt_sync', { code: r.code, rev: r.rev, at: Date.now() }); await syncNow(); toast('✓ انربط الجهاز وجبنا بياناتك'); pageMe(); } catch (err) { toast(err.message); } };
    } else {
      $('mShow').onclick = () => { $('mCode').textContent = s.code; };
      $('mCopy').onclick = async () => { try { await navigator.clipboard.writeText(s.code); toast('انسخ ✓ لا ترسله لأحد'); } catch { $('mCode').textContent = s.code; toast('ما قدرنا ننسخ، انسخه بيدك'); } };
      $('mSyncNow').onclick = async () => { await syncNow(true); toast('✓ تمت المزامنة'); pageMe(); };
      $('mSyncOff').onclick = () => { if (!confirm('توقف المزامنة في هالجهاز؟ بياناتك تبقى هني، والنسخة اللي في الموقع تبقى لأجهزتك الثانية')) return; localStorage.removeItem('mt_sync'); paintSync(); };
      $('mSyncDel').onclick = async () => { if (!confirm('تمسح النسخة من الموقع نهائياً؟ الرمز بيوقف يشتغل في كل أجهزتك. بياناتك اللي في هالجهاز تبقى')) return; try { await post('sync/delete', { code: s.code }); } catch {} localStorage.removeItem('mt_sync'); paintSync(); toast('انمسحت النسخة من الموقع'); };
    }
  };
  paintSync();
  $('mExp').onclick = () => { const b = new Blob([JSON.stringify({ site: 'ghamida.my', at: new Date().toISOString(), data: snapshot() }, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'baldati-data.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  $('mHistDel').onclick = () => { if (!confirm('تمسح سجل المشاهدة كامل؟')) return; LS.set('mt_hist', []); syncSoon(); paintHist(); toast('انمسح السجل'); };
  $('mAllDel').onclick = async () => {
    if (!confirm('تمسح كل بياناتك في الموقع؟ (المتابعات، المحفوظات، السجل، الشارات، الهوية، والمزامنة). ما ينفع ترجع')) return;
    const s = syncInfo(); if (s) { try { await post('sync/delete', { code: s.code }); } catch {} }
    try { if (notifOn()) await toggleBell(); } catch {}
    for (const k of Object.keys(localStorage)) if (/^(mt_|bf_)/.test(k)) localStorage.removeItem(k);
    try { localStorage.setItem('mt_intro', '1'); } catch {}
    toast('انمسح كل شي ✓'); pageMe();
  };
  view.querySelector('.mnav').onclick = e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); document.getElementById(a.getAttribute('href').slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  view.onclick = e => {
    const t = e.target.closest('[data-unsave],[data-unhist],[data-fsec],[data-addstream],[data-unstream]'); if (!t) return;
    const D = t.dataset;
    if (D.unsave) { LS.set('mt_saved', LS.get('mt_saved', []).filter(x => x.id !== D.unsave)); syncSoon(); paintSaved(); }
    else if (D.unhist) { LS.set('mt_hist', LS.get('mt_hist', []).filter(x => x.id !== D.unhist)); syncSoon(); paintHist(); }
    else if (D.fsec) { const f = LS.get('mt_fav'), S = new Set(f.sectors || []); S.has(D.fsec) ? S.delete(D.fsec) : S.add(D.fsec); f.sectors = [...S].slice(0, 12); LS.set('mt_fav', f); syncSoon(); pageMe(); }
    else if (D.addstream) { const f = LS.get('mt_fav'); f.streams = [...new Set([...(f.streams || []), D.addstream])].slice(0, 40); LS.set('mt_fav', f); syncSoon(); paintLive(); }
    else if (D.unstream) { const f = LS.get('mt_fav'); f.streams = (f.streams || []).filter(x => x !== D.unstream); LS.set('mt_fav', f); if (liveF().includes(D.unstream)) { try { localStorage.setItem('mt_livef', JSON.stringify(liveF().filter(x => x !== D.unstream))); } catch {} syncLive(); } syncSoon(); paintLive(); }
  };
}

// ================= استوديو صناع المحتوى =================
// التصميم ينرسم في جهازك (canvas) من بيانات الموقع الموثقة. الصورة اللي ترفعها ما تطلع من جهازك أبد
const ST_SIZES = { story: ['سناب / تيك توك / ستوري', 1080, 1920], post: ['إنستغرام (طولي)', 1080, 1350], square: ['مربع', 1080, 1080], x: ['إكس (عرضي)', 1600, 900] };
const ST_COLORS = { green: ['أخضر البلدة', '#0e9f6e', '#e9b949', '#06140f'], gold: ['ذهبي', '#c99a2e', '#f5d27a', '#120e05'], red: ['أحمر', '#d64545', '#ffb4a2', '#160707'], blue: ['أزرق', '#2f7fe0', '#9cd0ff', '#060d18'], purple: ['بنفسجي', '#8b5cf6', '#e0ccff', '#0e0818'] };
const ST_FONTS = { kufi: ['كوفي عريض', '"Noto Kufi Arabic"'], alex: ['الإسكندرية', '"Alexandria"'], plex: ['بلكس هادي', '"IBM Plex Sans Arabic"'] };
const ST_TPL = { classic: 'كلاسيكي', bold: 'جريء (الصورة كاملة)', clean: 'بسيط' };
const ST_TYPES = { char: ['👤', 'بطاقة شخصية'], news: ['📰', 'بطاقة خبر'], stats: ['📈', 'بطاقة إحصائيات'], promo: ['📋', 'ترقية أو تعيين'], event: ['🎬', 'بطاقة حدث'] };
const stImg = src => new Promise(ok => { if (!src) return ok(null); const im = new Image(); if (/^https?:/.test(src)) im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
function stWrap(ctx, text, maxW, maxLines) {
  const words = String(text || '').split(/\s+/).filter(Boolean), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; } }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; let l = lines[maxLines - 1]; while (l && ctx.measureText(l + '…').width > maxW) l = l.split(' ').slice(0, -1).join(' '); lines[maxLines - 1] = l + '…'; }
  return lines;
}
function stFit(ctx, text, font, weight, maxW, maxLines, big, small) {
  for (let s = big; s >= small; s -= 4) { ctx.font = `${weight} ${s}px ${font}`; const L = stWrap(ctx, text, maxW, 99); if (L.length <= maxLines) return { s, L }; }
  ctx.font = `${weight} ${small}px ${font}`; return { s: small, L: stWrap(ctx, text, maxW, maxLines) };
}
function stRR(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function stCover(ctx, im, x, y, w, h) { const r = Math.max(w / im.width, h / im.height), iw = im.width * r, ih = im.height * r; ctx.drawImage(im, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih); }
async function stDraw(cv, o) {
  const [, W, H] = ST_SIZES[o.size], [, ac, ac2, bg] = ST_COLORS[o.color], F = ST_FONTS[o.font][1];
  cv.width = W; cv.height = H; const ctx = cv.getContext('2d'); ctx.direction = 'rtl'; ctx.textBaseline = 'alphabetic';
  try { await Promise.all([900, 700, 500].map(w => document.fonts.load(`${w} 40px ${F}`, 'البلدة'))); } catch {}
  const wide = W / H > 1.2, P = Math.round(W * (wide ? .05 : .07)), R = W - P, im = o.img;
  // الخلفية
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, bg); g.addColorStop(1, '#000'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * .85, H * .1, 0, W * .85, H * .1, W * .9); glow.addColorStop(0, ac + '55'); glow.addColorStop(1, ac + '00'); ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  let top = P;
  if (im && o.tpl === 'bold') {
    stCover(ctx, im, 0, 0, W, H);
    const sh = ctx.createLinearGradient(0, H * .25, 0, H); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(.55, 'rgba(0,0,0,.78)'); sh.addColorStop(1, 'rgba(0,0,0,.95)'); ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H);
    top = wide ? H * .38 : H * .5;
  } else if (im && o.tpl === 'classic') {
    const ih = wide ? H - 2 * P - 120 : Math.round(H * (o.size === 'story' ? .36 : .4)), iw = wide ? Math.round(W * .42) : W - 2 * P;
    ctx.save(); stRR(ctx, wide ? P : P, P, iw, ih, 34); ctx.clip(); stCover(ctx, im, wide ? P : P, P, iw, ih); ctx.restore();
    ctx.lineWidth = 4; ctx.strokeStyle = ac2 + 'aa'; stRR(ctx, P, P, iw, ih, 34); ctx.stroke();
    if (wide) { o._left = P + iw + P * .8; } else top = P + ih + P * .7;
  } else top = wide ? P * 1.6 : H * (o.size === 'story' ? .2 : .12);
  const L0 = o._left || P, TW = R - L0, fy0 = H - (wide ? 92 : 128);
  // نرسم مرة مخفية عشان نعرف طول المحتوى، وبعدين نوسّطه في المساحة الفاضية
  const content = top => {
  // الشارة الصغيرة فوق العنوان
    ctx.font = `800 ${Math.round(W * (wide ? .022 : .034))}px ${F}`; const kw = ctx.measureText(o.kicker).width + 50, kh = Math.round(W * (wide ? .045 : .066));
    ctx.fillStyle = ac; stRR(ctx, R - kw, top, kw, kh, kh / 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.fillText(o.kicker, R - 25, top + kh * .7);
    top += kh + P * .45;
    // العنوان
    const big = o.tpl === 'clean' ? (wide ? 96 : 120) : (wide ? 80 : 96), T = stFit(ctx, o.title, F, 900, TW, o.tpl === 'clean' ? 5 : 3, big, wide ? 44 : 56);
    ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 18;
    for (const l of T.L) { top += T.s * 1.18; ctx.fillText(l, R, top); }
    ctx.shadowBlur = 0; top += T.s * .5;
    // سطر وصف
    if (o.sub) { const S = stFit(ctx, o.sub, F, 500, TW, wide ? 2 : 4, wide ? 34 : 42, 28); ctx.fillStyle = 'rgba(255,255,255,.82)'; for (const l of S.L) { top += S.s * 1.45; ctx.fillText(l, R, top); } top += S.s * .7; }
    // الأرقام (بطاقات صغيرة)
    const stats = (o.stats || []).slice(0, 4);
    if (stats.length) {
      const gap = 18, cols = wide ? Math.min(stats.length, 4) : Math.min(stats.length, 2), bw = (TW - gap * (cols - 1)) / cols, bh = wide ? 120 : 150;
      stats.forEach((s, i) => {
        const c = i % cols, r = Math.floor(i / cols), x = R - (c + 1) * bw - c * gap, y = top + 20 + r * (bh + gap);
        ctx.fillStyle = 'rgba(255,255,255,.07)'; stRR(ctx, x, y, bw, bh, 24); ctx.fill(); ctx.strokeStyle = ac2 + '55'; ctx.lineWidth = 2; ctx.stroke();
        ctx.textAlign = 'center'; ctx.fillStyle = ac2; ctx.font = `900 ${wide ? 46 : 56}px ${F}`; ctx.fillText(String(s[0]), x + bw / 2, y + bh * .52);
        ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = `500 ${wide ? 24 : 28}px ${F}`; ctx.fillText(s[1], x + bw / 2, y + bh * .82); ctx.textAlign = 'right';
      });
      top += 20 + Math.ceil(stats.length / cols) * (bh + gap);
    }
    // قائمة (ترتيب المؤشر)
    if (o.rows && o.rows.length) {
      const rh = wide ? 72 : 96, n = Math.min(o.rows.length, Math.max(1, Math.floor((H - top - 230) / (rh + 12))));
      o.rows.slice(0, n).forEach((r, i) => {
        const y = top + 20 + i * (rh + 12); ctx.fillStyle = i < 3 ? ac + '33' : 'rgba(255,255,255,.06)'; stRR(ctx, L0, y, TW, rh, 20); ctx.fill();
        ctx.fillStyle = ac2; ctx.font = `900 ${wide ? 34 : 44}px ${F}`; ctx.fillText(String(i + 1), R - 26, y + rh * .68);
        ctx.fillStyle = '#fff'; ctx.font = `800 ${wide ? 30 : 38}px ${F}`; ctx.fillText(stWrap(ctx, r[0], TW * .55, 1)[0], R - (wide ? 80 : 96), y + rh * .66);
        ctx.textAlign = 'left'; ctx.fillStyle = r[2] === 'up' ? '#5ee08f' : r[2] === 'down' ? '#ff7b7b' : 'rgba(255,255,255,.7)'; ctx.font = `700 ${wide ? 26 : 32}px ${F}`; ctx.direction = 'rtl'; ctx.fillText(r[1], L0 + 26, y + rh * .66); ctx.textAlign = 'right';
      });
    }
    return top;
  };
  ctx.save(); ctx.globalAlpha = 0; const end = content(top); ctx.restore();
  const used = end - top, bottom = fy0 - P * .6;
  let start = top;
  if (im && o.tpl === 'bold') start = Math.max(top, bottom - used);                       // النص تحت فوق الصورة
  else if (im && o.tpl === 'classic') start = top + Math.max(0, (bottom - end) / 2);       // تحت الصورة في النص
  else start = Math.max(P, P + (bottom - P - used) / 2);                                  // بدون صورة: بالنص تماماً
  content(start);
  // التذييل: اسم الموقع + إنه موقع معجبين غير رسمي (ثابت ما ينشال)
  const fh = wide ? 92 : 128, fy = H - fh;
  ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fillRect(0, fy, W, fh); ctx.fillStyle = ac; ctx.fillRect(0, fy, W, 6);
  ctx.fillStyle = '#fff'; ctx.font = `900 ${wide ? 34 : 42}px ${F}`; ctx.fillText('البلدة الغامضة', R, fy + fh * .5);
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = `500 ${wide ? 22 : 26}px ${F}`; ctx.fillText('موقع معجبين غير رسمي · مو تابع لإدارة ميستري تاون', R, fy + fh * .82);
  ctx.textAlign = 'left'; ctx.direction = 'ltr'; ctx.fillStyle = ac2; ctx.font = `800 ${wide ? 32 : 40}px ${F}`; ctx.fillText('ghamida.my', P, fy + fh * .62);
  if (o.date) { ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.font = `500 ${wide ? 22 : 26}px ${F}`; ctx.direction = 'rtl'; ctx.textAlign = 'left'; ctx.fillText(o.date, P, fy - 24); }
}
async function pageStudio() {
  const P = new URLSearchParams(location.search);
  const st = { type: ST_TYPES[P.get('t')] ? P.get('t') : 'char', id: P.get('id') || '', size: 'story', color: 'green', font: 'kufi', tpl: 'classic', imgMode: 'auto', upload: null, title: '', sub: '', items: [], period: 'week' };
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🎨 استوديو صناع المحتوى</span>${head('صمّم بطاقة عن البلدة', 'كل الأرقام والمعلومات من بيانات الموقع الموثقة. اختار، عدّل، ونزّل الصورة جاهزة للنشر')}
    <div class="ftypes" id="stT">${Object.entries(ST_TYPES).map(([k, [ic, t]]) => `<button data-t="${k}" class="${k === st.type ? 'on' : ''}">${ic} ${t}</button>`).join('')}</div>
    <div class="stu"><div class="stprev"><canvas id="stCv" aria-label="معاينة التصميم"></canvas></div>
    <div class="stctl">
      <label>اختار<select id="stPick"><option>…</option></select></label>
      <label id="stPerL" hidden>الفترة<select id="stPer"><option value="day">اليوم</option><option value="week" selected>هالأسبوع</option><option value="month">هالشهر</option></select></label>
      <label>العنوان<input id="stTitle" maxlength="120"></label>
      <label>سطر تحته<textarea id="stSub" rows="2" maxlength="220"></textarea></label>
      <div class="stg"><label>المقاس<select id="stSize">${Object.entries(ST_SIZES).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></label>
      <label>القالب<select id="stTpl">${Object.entries(ST_TPL).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <label>الخط<select id="stFont">${Object.entries(ST_FONTS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></label>
      <label>الصورة<select id="stImg"><option value="auto">من الموقع</option><option value="up">صورة من جهازي</option><option value="none">بدون صورة</option></select></label></div>
      <input type="file" id="stFile" accept="image/png,image/jpeg,image/webp" hidden>
      <div class="stcol" id="stCol">${Object.entries(ST_COLORS).map(([k, v]) => `<button data-c="${k}" style="--c:${v[1]}" class="${k === st.color ? 'on' : ''}" aria-label="${v[0]}"></button>`).join('')}</div>
      <p class="hint" id="stNote"></p>
      <div class="mbtns"><button class="btn primary" id="stPng">⬇️ PNG</button><button class="btn ghost" id="stJpg">⬇️ JPEG</button><button class="btn ghost" id="stShare" hidden>📤 شارك</button></div>
      <p class="hint">كل تصميم ينكتب تحته «موقع معجبين غير رسمي» ورابط الموقع. الصورة اللي ترفعها تبقى في جهازك وما تنرفع للموقع.</p>
    </div></div></section></div>`;
  const cv = $('stCv'); let cur = null, drawT = 0;
  const fmtN = n => nc.format(n || 0);
  async function loadType() {
    $('stPerL').hidden = st.type !== 'stats'; $('stPick').innerHTML = '<option>جاري التحميل…</option>';
    let L = [];
    try {
      if (st.type === 'char') {
        const [w, s] = await Promise.all([get('wiki'), get('sectors').catch(() => ({ sectors: [] }))]);
        L = [...w.characters, ...w.factions].map(e => ({ id: e.id, label: e.name + (e.kind === 'fac' ? ' · عصابة' : ''), key: e.id, name: e.name, bio: e.bio || '', count: e.count, views: e.views, first: e.firstSeen, img: '' }))
          .concat(s.sectors.flatMap(x => x.members.map(m => ({ id: 'p-' + m.slug, label: m.name + ' · ' + x.name, key: 'p-' + m.slug, name: m.name, bio: [m.rank, x.name].filter(Boolean).join(' · '), img: '' }))));
      } else if (st.type === 'news') L = (await get('news')).map(n => ({ id: n.id, label: n.title, name: n.title, bio: n.body || '', date: n.date, img: n.file ? `/nvid/${n.file.id}.webp` : n.video ? thumbOk(n.video.thumb) : '' }));
      else if (st.type === 'stats') L = [{ id: 'top', label: 'أكثر الشخصيات انتشاراً' }];
      else if (st.type === 'promo') L = (await get('promos')).items.map(p => ({ id: p.id, label: `${p.name} · ${p.typeName}`, p }));
      else if (st.type === 'event') {
        const [m, f, d] = await Promise.all([get('moments').catch(() => ({ items: [] })), get('facts').catch(() => ({ items: [] })), get('docs').catch(() => ({ items: [] }))]);
        L = m.items.map(x => ({ id: 'm' + x.id, label: '🎬 ' + x.title, ev: { k: 'لحظة من كل الزوايا', title: x.title, sub: `نفس اللحظة من ${nf.format((x.angles || []).length)} زوايا (بثوث مختلفة)`, date: x.at, img: x.angles?.[0] ? `/kclip/${x.angles[0].id}.jpg` : '' } }))
          .concat(f.items.map(x => ({ id: 'f' + x.id, label: `🧐 ${x.title} (${x.label})`, ev: { k: 'حقيقة أم إشاعة؟ · ' + x.label, title: x.title, sub: x.reason, date: x.checkedAt } })))
          .concat(d.items.map(x => ({ id: 'd' + x.id, label: '🎞️ ' + x.title, ev: { k: 'وثائقي · ' + x.catLabel, title: x.title, sub: x.summary, date: x.from, img: x.cover } })));
      }
    } catch {}
    st.items = L;
    $('stPick').innerHTML = L.length ? L.map(x => `<option value="${esc(x.id)}">${esc(x.label.slice(0, 80))}</option>`).join('') : '<option value="">ما في بيانات لهالنوع للحين</option>';
    if (L.some(x => x.id === st.id)) $('stPick').value = st.id; else st.id = L[0]?.id || '';
    await pick();
  }
  async function pick() {
    const it = st.items.find(x => x.id === st.id); cur = null;
    if (!it) { st.title = ''; st.sub = ''; $('stTitle').value = ''; $('stSub').value = ''; $('stNote').textContent = 'ما في بيانات موثقة لهالنوع للحين، فما نقدر نسوي بطاقة.'; draw(); return; }
    $('stNote').textContent = '';
    let o = { kicker: ST_TYPES[st.type][1], title: '', sub: '', stats: [], rows: [], img: '', date: '' };
    if (st.type === 'char') {
      o.kicker = '👤 شخصية من البلدة'; o.title = it.name; o.sub = it.bio;
      try { const h = await get('influence/' + it.key); o.stats = [[nf.format(h.total), 'مقطع ذكره'], [fmtN(h.views), 'مشاهدة'], ...(h.first ? [[new Intl.DateTimeFormat('ar-u-nu-latn', { month: 'short', year: 'numeric' }).format(new Date(h.first)), 'أول ظهور']] : []), [nf.format(h.channels.length), 'قناة نزّلت عنه']]; o.img = h.top[0]?.thumb || ''; } catch { if (it.count) o.stats = [[nf.format(it.count), 'مقطع'], [fmtN(it.views), 'مشاهدة']]; }
      try { const r = (await get('influence?period=month')).items.find(x => x.key.replace(/^p:/, 'p-') === it.key); if (r) o.stats.unshift(['#' + nf.format(r.rank), 'مؤشر النفوذ هالشهر']); } catch {}
    } else if (st.type === 'news') { o.kicker = '📰 خبر من البلدة'; o.title = it.name; o.sub = it.bio; o.img = it.img; o.date = date(it.date); }
    else if (st.type === 'stats') {
      const d = await get('influence?period=' + st.period), lbl = { day: 'اليوم', week: 'هالأسبوع', month: 'هالشهر' }[st.period];
      o.kicker = '📈 مؤشر النفوذ'; o.title = 'أكثر الشخصيات انتشاراً ' + lbl; o.sub = d.items.length ? `محسوب من ${nf.format(d.total)} مقطع. يقيس الانتشار في المقاطع، مو القوة داخل اللعبة` : 'ما نزلت مقاطع عن الشخصيات في هالفترة';
      o.rows = d.items.slice(0, 8).map(r => { const mv = r.prevRank ? r.prevRank - r.rank : null; return [r.name, `${nf.format(r.cur.score)} نقطة ${mv === null ? '• جديد' : mv > 0 ? '▲' + nf.format(mv) : mv < 0 ? '▼' + nf.format(-mv) : '='}`, mv > 0 || mv === null ? 'up' : mv < 0 ? 'down' : '']; });
      o.date = date(new Date().toISOString());
    } else if (st.type === 'promo') { const p = it.p; o.kicker = '📋 ' + p.typeName; o.title = p.name; o.sub = [p.fromRank && 'من «' + p.fromRank + '»', p.toRank && 'إلى «' + p.toRank + '»', p.sector].filter(Boolean).join(' '); o.date = p.date ? date(p.date) : ''; o.stats = p.sources.length ? [['✓', 'موثّق بمصدر']] : []; }
    else if (st.type === 'event') { const e = it.ev; o.kicker = e.k; o.title = e.title; o.sub = e.sub || ''; o.img = e.img || ''; o.date = e.date ? date(e.date) : ''; }
    cur = o; o.imgEl = await stImg(o.img); st.title = o.title; st.sub = o.sub; $('stTitle').value = o.title; $('stSub').value = o.sub; draw();
  }
  function draw() {
    clearTimeout(drawT); drawT = setTimeout(async () => {
      const im = st.imgMode === 'none' ? null : st.imgMode === 'up' ? st.upload : cur?.imgEl;
      await stDraw(cv, { ...(cur || { kicker: '🎨', stats: [], rows: [] }), title: st.title || ' ', sub: st.sub, size: st.size, color: st.color, font: st.font, tpl: st.tpl, img: im });
    }, 60);
  }
  async function blob(type) { await new Promise(r => setTimeout(r, 120)); return new Promise(ok => cv.toBlob(ok, type, .92)); }
  const fname = ext => `ghamida-${st.type}-${Date.now().toString(36)}.${ext}`;
  async function dl(type, ext) { try { const b = await blob(type); if (!b) throw 0; const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = fname(ext); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); toast('✓ نزل التصميم'); } catch { toast('ما قدرنا نصدّر الصورة. جرّب «بدون صورة»'); } }
  $('stPng').onclick = () => dl('image/png', 'png'); $('stJpg').onclick = () => dl('image/jpeg', 'jpg');
  if (navigator.canShare) { $('stShare').hidden = false; $('stShare').onclick = async () => { try { const b = await blob('image/png'), f = new File([b], fname('png'), { type: 'image/png' }); if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f], title: st.title, text: 'من البلدة الغامضة · ghamida.my' }); else dl('image/png', 'png'); } catch {} }; }
  $('stT').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; st.type = b.dataset.t; st.id = ''; $('stT').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); history.replaceState(null, '', '/studio?t=' + st.type); loadType(); };
  $('stPick').onchange = e => { st.id = e.target.value; pick(); };
  $('stPer').onchange = e => { st.period = e.target.value; pick(); };
  $('stTitle').oninput = e => { st.title = e.target.value; draw(); }; $('stSub').oninput = e => { st.sub = e.target.value; draw(); };
  for (const [id, k] of [['stSize', 'size'], ['stTpl', 'tpl'], ['stFont', 'font']]) $(id).onchange = e => { st[k] = e.target.value; draw(); };
  $('stImg').onchange = e => { st.imgMode = e.target.value; if (st.imgMode === 'up' && !st.upload) $('stFile').click(); draw(); };
  $('stFile').onchange = e => { const f = e.target.files[0]; if (!f) return; if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 15e6) return toast('الصورة لازم PNG أو JPEG وأقل من ١٥ ميغا'); const u = URL.createObjectURL(f); stImg(u).then(im => { st.upload = im; st.imgMode = 'up'; $('stImg').value = 'up'; draw(); }); };
  $('stCol').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; st.color = b.dataset.c; $('stCol').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); draw(); };
  loadType();
}

// ================= الخصوصية والشروط =================
async function pagePrivacy() {
  view.innerHTML = `<div class="wrap"><section class="sec legal"><span class="kicker">🔒 الخصوصية</span>${head('سياسة الخصوصية', 'باختصار: ما نطلب منك أي بيانات شخصية، وكل شي يخصك محفوظ في جهازك')}
    <h3 class="sh3">وش نحفظ؟</h3><ul>
      <li><b>في جهازك بس:</b> متابعاتك، محفوظاتك، سجل المشاهدة، شاراتك، هويتك في البلدة، ولون الموقع. تقدر تمسحها كلها من صفحة <a href="/me" data-go>بلدتي</a>.</li>
      <li><b>المزامنة (اختيارية):</b> لو سويت رمز مزامنة، تنحفظ نسخة من بيانات «بلدتي» عندنا مربوطة بالرمز. الرمز نفسه ما نحفظه، نحفظ بصمته المشفّرة بس. تقدر تمسح النسخة متى ما تبي، والرموز اللي ما انفتحت سنة تنمسح بروحها.</li>
      <li><b>الإشعارات (اختيارية):</b> لو فعّلتها، نحفظ عنوان الإشعار اللي يعطيه متصفحك، والشخصيات والبثوث اللي اخترت تتنبه لها. توقيف الإشعار يمسحه.</li>
      <li><b>الإحصائيات:</b> نعد الزيارات والصفحات بشكل عام عشان نعرف وش يعجب الناس، بدون ما نحفظ مين أنت.</li>
      <li><b>الحماية:</b> نسجّل محاولات الدخول الغلط للوحة التحكم والطلبات المشبوهة، عشان نحمي الموقع.</li></ul>
    <h3 class="sh3">وش ما نسويه؟</h3><ul><li>ما نبيع ولا نعطي بياناتك لأحد.</li><li>ما نطلب إيميل ولا رقم ولا اسم حقيقي.</li><li>ما في إعلانات تتبعك.</li></ul>
    <h3 class="sh3">طلباتك</h3><p>تقدر تطلب تحقق من خبر، أو تبلّغ عن معلومة غلط، أو تطلب إزالة محتوى. كلها تروح للإدارة بدون أي بيانات عنك غير اللي تكتبه بنفسك.</p>
    <p class="hint">آخر تحديث: ديسمبر ٢٠٢٦ · <a href="/terms" data-go>شروط الاستخدام وطلبات الإزالة</a></p></section></div>`;
}
async function pageTerms() {
  view.innerHTML = `<div class="wrap"><section class="sec legal"><span class="kicker">📜 الشروط</span>${head('شروط الاستخدام وطلبات الإزالة')}
    <h3 class="sh3">عن الموقع</h3><ul>
      <li>«البلدة الغامضة» <b>موقع معجبين غير رسمي</b>، وما له أي علاقة بإدارة سيرفر ميستري تاون ولا يمثّلهم. الموقع الرسمي للسيرفر: <a href="https://mtrp.gg" target="_blank" rel="noopener">mtrp.gg</a>.</li>
      <li>الشخصيات والأحداث كلها <b>داخل اللعبة (رول بلاي)</b>، وما تعبّر عن اللاعبين في حياتهم الحقيقية.</li>
      <li>المقاطع والبثوث <b>ملك أصحابها</b>. نعرض مقاطع يوتيوب بمشغّل يوتيوب الرسمي، ونذكر صاحب كل بث وكل لقطة.</li>
      <li>المعلومات في الموسوعة والأخبار والوثائقيات من مصادر مذكورة، واللي ما له مصدر مكتوب عليه بوضوح. لو لقيت غلط بلّغنا.</li>
      <li>التفريغ الصوتي والإحصائيات آلية، وممكن يكون فيها أخطاء.</li></ul>
    <h3 class="sh3">طلب إزالة محتوى</h3>
    <p>إذا أنت صاحب مقطع أو بث أو صورة في الموقع وتبيه ينشال، أو في محتوى يخصك شخصياً، اكتب لنا هني ونشيله بعد التأكد.</p>
    ${reqForm('remove', location.pathname).replace('🔎 سمعت خبر وتبي نتحقق منه؟', '🗑️ اطلب إزالة محتوى').replace('وش الخبر؟', 'وش المحتوى اللي تبي نشيله؟ وليش؟ (حط رابط الصفحة)').replace('<details class="fpanel rqf">', '<details class="fpanel rqf" open>')}
    <p class="hint"><a href="/privacy" data-go>سياسة الخصوصية</a></p></section></div>`;
}
// ---------- تحديث الرابط الأساسي والوصف لما تتنقل داخل الموقع ----------
function seoSync() {
  let c = document.querySelector('link[rel=canonical]'); if (!c) { c = document.createElement('link'); c.rel = 'canonical'; document.head.append(c); }
  c.href = 'https://ghamida.my' + (location.pathname.replace(/\/+$/, '') || '/');
  const h = view.querySelector('.sh p, .dch p, .fcr, .bio'); const d = document.querySelector('meta[name=description]');
  if (d && h && h.textContent.trim().length > 30) d.content = h.textContent.trim().slice(0, 300);
}
// ---------- بدون إنترنت ----------
function offlineBar() {
  let b = $('offBar');
  if (navigator.onLine) { b?.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'offBar'; b.className = 'offbar'; document.body.append(b); }
  b.textContent = '📴 أنت بدون إنترنت. المعروض نسخة محفوظة من آخر مرة، والبث المباشر والأرقام ممكن تكون قديمة';
}
addEventListener('online', offlineBar); addEventListener('offline', offlineBar);

// ================= أحداث البلدة (محرك إعادة بناء الأحداث) =================
const hmsT = s => { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const tDubai = iso => iso ? new Intl.DateTimeFormat('ar-AE-u-nu-latn', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dubai' }).format(new Date(iso)) : '';
const TYPE_AR = { clip: '🎬 مقطع', reel: '⚡ ريل', vod: '🔴 بث محفوظ', moment: '🎥 من كل الزوايا' };
async function pageEvents() {
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🧩 أحداث البلدة</span>${head('كل حدث من كل الزوايا', 'الأحداث الكبيرة في ميستري تاون: مراحلها بالترتيب، والمقاطع والبثوث اللي صوّرتها، ومصادرها')}<div id="evL"><div class="sk-w">${'<div class="sk-r"></div>'.repeat(3)}</div></div></section></div>`;
  let d; try { d = await get('events'); } catch { $('evL').innerHTML = '<div class="empty">ما قدرنا نجيب الأحداث، جرّب مرة ثانية</div>'; return; }
  $('evL').innerHTML = d.items.length ? `<div class="dcl">${d.items.map(e => `<a class="dcc" href="/e/${esc(e.id)}" data-go><span class="dcv">${e.thumb ? `<img src="${esc(thOk(e.thumb))}" alt="" loading="lazy">` : '<i>🧩</i>'}</span><span class="dcb"><small class="stp">${date(e.date)}</small><b>${esc(e.title)}</b><small>${nf.format(e.n)} مقطع وبث${e.stages ? ' · ' + nf.format(e.stages) + ' مراحل' : ''}</small>${e.people.length ? `<small>${e.people.slice(0, 4).map(p => esc(p.name)).join('، ')}</small>` : ''}</span></a>`).join('')}</div>`
    : '<div class="empty">للحين ما في أحداث منشورة. الأحداث تنبني من المقاطع والبثوث الحقيقية، وتنزل هني بعد ما تراجعها الإدارة</div>';
}
function evItem(x, st) {
  const conf = x.by === 'admin' ? '<span class="cf cf-a">✓ أضافته الإدارة</span>' : `<span class="cf ${x.conf >= 75 ? 'cf-h' : x.conf >= 50 ? 'cf-m' : 'cf-l'}" title="${esc((x.why || []).join(' · '))}">ثقة الربط ${nf.format(x.conf)}٪</span>`;
  const sy = x.type === 'vod' ? (x.sync || []).filter(s => !st || s.stage === st) : [];
  const play = x.type === 'clip' ? (store.set(x.id, { id: x.id, title: x.title, channelTitle: x.ch, thumb: x.thumb, views: x.views, publishedAt: x.t }), `data-play="${esc(x.id)}"`)
    : x.type === 'vod' ? `data-vod="${esc(x.id)}" data-vname="${esc(x.ch)}" data-vtitle="${esc(x.title)}" data-vdate="${esc(x.t)}" data-vslug="${esc(x.slug || x.ch)}"` : `href="${esc(x.url)}" data-go`;
  const tag = x.type === 'clip' || x.type === 'vod' ? 'button' : 'a';
  return `<div class="evi"><${tag} class="srow" ${play}><span class="sth"><img src="${esc(thOk(x.thumb))}" alt="" loading="lazy"></span><span class="sbd"><small class="stp">${TYPE_AR[x.type]}${x.angles ? ' · ' + nf.format(x.angles) + ' زوايا' : ''}</small><b>${esc(x.title)}</b><small>${esc(x.ch || '')}${x.t ? ' · ' + date(x.t) : ''}${x.dur && x.type !== 'clip' ? ' · ' + hmsT(x.dur) : ''}</small></span></${tag}>
    <div class="evm">${conf}${x.why && x.why.length && x.by !== 'admin' ? `<details class="evw"><summary>ليش؟</summary><ul>${x.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul></details>` : ''}</div>
    ${sy.length ? `<div class="evsy">${sy.map(s => `<button class="sdt" data-vod="${esc(x.id)}" data-vname="${esc(x.ch)}" data-vtitle="${esc(x.title)}" data-vdate="${esc(x.t)}" data-vslug="${esc(x.slug || x.ch)}" data-vt="${s.sec}">▶ نفس اللحظة في بثه عند ${hmsT(s.sec)}</button>`).join('')}</div>` : ''}</div>`;
}
async function pageEventOne(eid) {
  const d = await get('events/' + eid); document.title = d.title + ' — أحداث البلدة';
  const dupHide = new Set(d.dups.flatMap(g => g.slice(1))), dupOf = Object.fromEntries(d.dups.map(g => [g[0], g.length - 1]));
  const items = d.items.filter(x => !dupHide.has(x.ref));
  const S = d.stages.length ? d.stages : null;
  view.innerHTML = `<div class="wrap"><section class="sec"><a class="back" href="/events" data-go>${I.back} الأحداث</a>
    <div class="dch">${d.thumb ? `<img src="${esc(thOk(d.thumb))}" alt="">` : ''}<div><small class="stp">🧩 حدث · ${date(d.date)}</small><h1>${esc(d.title)}</h1>${d.desc ? `<p>${esc(d.desc)}</p>` : ''}<small>${nf.format(d.n)} مقطع وبث${d.sectors.length ? ' · ' + d.sectors.map(esc).join('، ') : ''}</small></div></div>
    ${d.people.length ? `<h3 class="sh3">المشاركين</h3>${peopleChips(d.people)}` : ''}
    ${S ? `<h3 class="sh3">مراحل الحدث</h3><div class="evtl" id="evTl" role="tablist">${S.map((s, i) => `<button role="tab" data-st="${esc(s.id)}" id="st-${esc(s.id)}"><i>${nf.format(i + 1)}</i><b>${esc(s.title)}</b>${s.at ? `<small>${tDubai(s.at)}</small>` : ''}</button>`).join('')}</div>
      <div id="evSt"></div><div class="evnav"><button class="btn ghost" id="evPrev">‹ المرحلة السابقة</button><button class="btn ghost" id="evNext">المرحلة الجاية ›</button></div>` : ''}
    <h3 class="sh3">${S ? 'كل المقاطع والبثوث بالترتيب' : 'المقاطع والبثوث بالترتيب'}</h3>
    <p class="hint">${d.exact ? 'البثوث المحفوظة متزامنة بالثانية مع مراحل الحدث (نعرف وقت بداية كل بث). باقي المقاطع ترتيبها حسب وقت نزولها، وتوقيتها تقريبي.' : 'الترتيب حسب وقت نزول كل مقطع، والتوقيت تقريبي.'} «ثقة الربط» توضح قد إيش متأكدين إن المقطع من نفس الحدث، واضغط «ليش؟» تشوف السبب.</p>
    <div class="evis">${items.map(x => evItem(x) + (dupOf[x.ref] ? `<p class="hint evdup">🔁 هالمقطع منزّل ${nf.format(dupOf[x.ref])} مرة ثانية بعناوين ثانية، عرضنا أكثرها مشاهدة</p>` : '')).join('') || '<div class="empty">ما في مقاطع مربوطة للحين</div>'}</div>
    ${d.sources.length ? `<h3 class="sh3">المصادر</h3>${srcHtml(d.sources)}` : ''}
    ${reqForm('report', '/e/' + d.id)}</section></div>`;
  if (!S) return;
  let cur = Math.max(0, S.findIndex(s => '#st-' + s.id === location.hash));
  const show = i => {
    cur = Math.max(0, Math.min(S.length - 1, i)); const s = S[cur];
    $('evTl').querySelectorAll('button').forEach((b, j) => { b.classList.toggle('on', j === cur); b.setAttribute('aria-selected', j === cur); });
    $('evTl').children[cur].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    const its = d.items.filter(x => x.stage === s.id || (x.type === 'vod' && (x.sync || []).some(y => y.stage === s.id)));
    $('evSt').innerHTML = `<div class="evsc"><b>${nf.format(cur + 1)}. ${esc(s.title)}</b>${s.at ? `<small>${date(s.at)} · الساعة ${tDubai(s.at)} بتوقيت الإمارات</small>` : '<small>بدون وقت محدد</small>'}${s.desc ? `<p>${esc(s.desc)}</p>` : ''}${srcHtml(s.sources)}
      ${its.length ? `<div class="evis">${its.map(x => evItem(x, s.id)).join('')}</div>` : '<p class="hint">ما في مقاطع مربوطة بهالمرحلة بالذات</p>'}</div>`;
    $('evPrev').disabled = cur === 0; $('evNext').disabled = cur === S.length - 1;
    history.replaceState(null, '', '#st-' + s.id);
  };
  $('evTl').onclick = e => { const b = e.target.closest('[data-st]'); if (b) show(S.findIndex(s => s.id === b.dataset.st)); };
  $('evPrev').onclick = () => show(cur - 1); $('evNext').onclick = () => show(cur + 1);
  $('evTl').onkeydown = e => { if (e.key === 'ArrowLeft') show(cur + 1); else if (e.key === 'ArrowRight') show(cur - 1); };
  show(cur);
}
// زر «نفس اللحظة في بثه»: يشغّل البث المحفوظ من الثانية المحددة
document.addEventListener('click', e => { const b = e.target.closest('[data-vt]'); if (b) { e.preventDefault(); e.stopImmediatePropagation(); playVod(b, +b.dataset.vt); } }, true);

// ================= ذاكرة الشخصيات: السجل التاريخي =================
const HTK = { seen: '👁️', fact: '📌', promo: '📋', rel: '🕸️', event: '🧩' };
const okTag = ok => ok ? '' : ' <i class="dno">⚠️ غير مؤكد</i>';
const span = (a, b) => a ? (b ? `${date(a)} ← ${date(b)}` : `من ${date(a)}`) : b ? `لين ${date(b)}` : 'بدون تاريخ';
async function pageHistory(k) {
  const d = await get('history/' + k); document.title = d.name + ' — السجل التاريخي';
  const mo = new Intl.DateTimeFormat('ar-u-nu-latn', { month: 'short', timeZone: 'UTC' });
  const nav = [['hsT', '🕰️ الخط الزمني'], d.positions.length || d.current ? ['hsP', '📋 المناصب'] : null, d.affil.length ? ['hsA', '🏴 الانتماءات'] : null, d.rels.length ? ['hsR', '🕸️ العلاقات'] : null, d.events.length ? ['hsE', '🧩 الأحداث'] : null, d.quotes.length ? ['hsQ', '💬 عبارات'] : null, d.stats ? ['hsS', '📈 النشاط'] : null, ['hsM', '🎬 المقاطع والبثوث'], d.changes.length ? ['hsC', '✏️ التعديلات'] : null].filter(Boolean);
  view.innerHTML = `<div class="wrap"><section class="sec"><a class="back" href="${esc(d.url)}" data-go>${I.back} ${esc(d.name)}</a>
    <span class="kicker">📜 ذاكرة الشخصية</span>${head(esc(d.name) + ' — السجل التاريخي', [d.sector, d.updated ? 'آخر تحديث للملف ' + date(d.updated) : ''].filter(Boolean).map(esc).join(' · '))}
    <div class="sc-sum"><div><b>${d.first ? date(d.first.t) : '—'}</b><span>أول ظهور موثّق</span></div><div><b>${d.last ? date(d.last.t) : '—'}</b><span>آخر ظهور موثّق</span></div><div><b>${d.stats ? nf.format(d.stats.total) : '0'}</b><span>مقطع ذكره</span></div></div>
    <p class="hint">«أول وآخر ظهور» يعني أول وآخر مرة ظهر في الأرشيف اللي عندنا بس. <b>آخر ظهور مو دليل إنه طلع من اللعبة.</b> اللي عليه ⚠️ ما تأكد بمصدر.</p>
    ${d.aliases.length ? `<div class="chips">${d.aliases.map(a => `<span class="chip">يُعرف بـ «${esc(a.text)}»${a.ok ? '' : ' ⚠️'}</span>`).join('')}</div>` : ''}
    <nav class="mnav">${nav.map(([i, t]) => `<a href="#${i}">${t}</a>`).join('')}</nav>
    <div id="hsT" class="mblk"><h3 class="sh3">🕰️ الخط الزمني</h3><input id="hsQ0" class="hsq" type="search" placeholder="ابحث في تاريخه (منصب، حدث، اسم…)"><ol class="dtl hst" id="hsTl"></ol></div>
    ${d.positions.length || d.current ? `<div id="hsP" class="mblk"><h3 class="sh3">📋 المناصب</h3>${d.current ? `<div class="dcur"><small>المنصب الحالي</small><b>${esc(d.current.rank)}</b><span>${esc(d.current.sector)}</span><em>المصدر: ${esc(d.current.src)}</em></div>` : ''}<ol class="dtl">${d.positions.map(x => `<li><time>${span(x.date, x.end)}</time><b>${esc(x.title)}${x.sector ? ' · ' + esc(x.sector) : ''}${okTag(x.ok)}</b>${x.end ? '<span class="hint">منصب سابق</span>' : ''}${srcHtml(x.sources)}</li>`).join('')}</ol></div>` : ''}
    ${d.affil.length ? `<div id="hsA" class="mblk"><h3 class="sh3">🏴 الانتماءات</h3><ol class="dtl">${d.affil.map(x => `<li><time>${span(x.date, x.end)}</time><b>${esc(x.title)}${okTag(x.ok)}</b><span class="hint">${x.end ? 'سابق' : 'حالي حسب آخر مصدر'}</span>${srcHtml(x.sources)}</li>`).join('')}</ol></div>` : ''}
    ${d.rels.length ? `<div id="hsR" class="mblk"><h3 class="sh3">🕸️ العلاقات</h3><ul class="drel">${d.rels.map(r => `<li><span class="rt rt-${esc(r.type)}">${esc(r.typeName)}</span> <a href="${esc(r.otherUrl)}" data-go>${esc(r.other)}</a> <small>${r.status === 'past' ? 'سابقة' : 'حالية'}${r.since ? ' · من ' + date(r.since) : ''}</small>${okTag(r.ok)}${srcHtml(r.sources)}</li>`).join('')}</ul></div>` : ''}
    ${d.events.length ? `<div id="hsE" class="mblk"><h3 class="sh3">🧩 أحداث شارك فيها</h3><div class="dcl">${d.events.map(e => `<a class="dcc" href="/e/${esc(e.id)}" data-go><span class="dcv">${e.thumb ? `<img src="${esc(thOk(e.thumb))}" alt="" loading="lazy">` : '<i>🧩</i>'}</span><span class="dcb"><small class="stp">${date(e.date)}</small><b>${esc(e.title)}</b><small>${nf.format(e.n)} مقطع وبث</small></span></a>`).join('')}</div></div>` : ''}
    ${d.quotes.length ? `<div id="hsQ" class="mblk"><h3 class="sh3">💬 عبارات مشهورة</h3>${d.quotes.map(q => `<blockquote class="hsqt">«${esc(q.text)}»${okTag(q.ok)}<small>${q.date ? date(q.date) : ''}</small>${srcHtml(q.sources)}</blockquote>`).join('')}</div>` : ''}
    ${d.stats ? `<div id="hsS" class="mblk"><h3 class="sh3">📈 النشاط عبر الزمن</h3><p class="hint">${nf.format(d.stats.total)} مقطع ذكره · ${nc.format(d.stats.views)} مشاهدة مجمّعة لهالمقاطع (مو عدد أشخاص) · ${nf.format(d.stats.channels.length)} قناة</p>
      ${d.years.length > 1 ? `<h4 class="hsh">المقاطع سنة بسنة</h4>${barChart(d.years.map(y => ({ ...y, lbl: String(y.y), short: String(y.y) })), 'n', 'المقاطع السنوية')}` : ''}
      <h4 class="hsh">المقاطع شهر بشهر</h4>${barChart(d.stats.months.map(m => ({ ...m, lbl: m.month, short: mo.format(new Date(m.month + '-01T00:00:00Z')) })), 'C', 'المقاطع الشهرية')}
      <h4 class="hsh">نقاط الانتشار أسبوع بأسبوع</h4>${barChart(d.stats.weeks.map(w => ({ ...w, lbl: w.end, short: w.end.slice(8) + '/' + w.end.slice(5, 7) })), 'score', 'النقاط الأسبوعية')}
      <a class="more" href="/influence/${esc(ikey(d.key))}" data-go>كيف تنحسب النقاط ‹</a></div>` : ''}
    <div id="hsM" class="mblk"><h3 class="sh3">🎬 المقاطع والبثوث</h3>
      ${d.clips.length ? `<h4 class="hsh">أكثر المقاطع مشاهدة</h4><div class="slist">${d.clips.map(clipRow).join('')}</div>` : ''}
      ${d.vods.length ? `<h4 class="hsh">بثوث ${d.vods.some(v => v.own) ? 'له أو تذكره' : 'تذكره'} (محفوظة في الموقع)</h4><div class="slist">${d.vods.map(v => `<button class="srow" data-vod="${esc(v.id)}" data-vname="${esc(v.ch)}" data-vtitle="${esc(v.title)}" data-vdate="${esc(v.t)}" data-vslug="${esc(v.slug)}"><span class="sth"><img src="/vod/${esc(v.id)}.jpg" alt="" loading="lazy"></span><span class="sbd"><small class="stp">🔴 ${v.own ? 'بثه' : 'بث ' + esc(v.ch)}</small><b>${esc(v.title)}</b><small>${date(v.t)}${v.dur ? ' · ' + hmsT(v.dur) : ''}</small></span></button>`).join('')}</div>` : ''}
      ${d.reels.length ? `<h4 class="hsh">ريلز</h4><div class="slist">${d.reels.map(k => clipRow({ id: k.ref, title: k.title, ch: k.ch, thumb: '/kclip/' + k.id + '.jpg', t: k.t, url: k.url })).join('')}</div>` : ''}
      ${!d.clips.length && !d.vods.length && !d.reels.length ? '<p class="hint">ما لقينا مقاطع تذكره في الأرشيف</p>' : ''}</div>
    ${d.changes.length ? `<div id="hsC" class="mblk"><h3 class="sh3">✏️ سجل تعديل المعلومات</h3><ul class="chg">${d.changes.map(c => `<li><time>${date(c.at)}</time> ${esc(c.action)}</li>`).join('')}</ul></div>` : ''}
    ${reqForm('report', '/history/' + ikey(d.key))}</section></div>`;
  const paint = q => {
    const nq = (q || '').trim().toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
    const L = d.timeline.filter(x => !nq || (x.title + ' ' + x.text).toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').includes(nq));
    $('hsTl').innerHTML = L.map(x => `<li class="${x.ok ? '' : 'unc'}"><time>${x.date ? (x.end ? span(x.date, x.end) : date(x.date)) : 'بدون تاريخ'}</time><b>${HTK[x.kind] || ''} ${esc(x.title)}${okTag(x.ok)}</b>${x.text ? `<p>${x.url ? `<a href="${esc(x.url)}" data-go>${hlAr(x.text, nq ? [nq] : [])}</a>` : hlAr(x.text, nq ? [nq] : [])}</p>` : ''}${srcHtml(x.sources)}</li>`).join('') || `<li><p class="hint">${nq ? 'ما لقينا شي بهالكلمة' : 'ما في تاريخ موثّق للحين'}</p></li>`;
  };
  paint(''); $('hsQ0').oninput = e => paint(e.target.value);
  view.querySelector('.mnav').onclick = e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); document.getElementById(a.getAttribute('href').slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
}

// ================= أرشيف البثوث التفاعلي =================
const vodPos = () => LS.get('mt_vodpos', {});
function setVodPos(v, t) { const p = vodPos(); if (t < 20 || t > v.duration - 30) delete p[v.uuid]; else p[v.uuid] = { t: Math.floor(t), at: Date.now(), title: v.title, name: v.name, dur: v.duration }; const k = Object.keys(p); if (k.length > 40) delete p[k.sort((a, b) => p[a].at - p[b].at)[0]]; LS.set('mt_vodpos', p); }
const LENS = { s: 'أقل من ساعة', m: 'من ساعة لـ ٣ ساعات', l: 'أكثر من ٣ ساعات' };
const strCard = (v, pos) => `<a class="dcc" href="/k/${esc(v.uuid)}" data-go><span class="dcv"><img src="/vod/${esc(v.uuid)}.jpg" alt="" loading="lazy"><em class="vdur">${hmsT(v.duration)}</em>${pos ? `<em class="vprog" style="width:${Math.min(100, pos.t / v.duration * 100).toFixed(1)}%"></em>` : ''}</span><span class="dcb"><small class="stp">🔴 ${esc(v.name)}${v.person ? ' · ' + esc(v.person.sector) : ''}</small><b>${esc(v.title)}</b><small>${date(v.date)}${v.chN ? ' · ' + nf.format(v.chN) + ' فصل' : ''}${v.subs ? ' · ترجمة' : ''}</small>${pos ? `<small class="dpr">▶ كمل من ${hmsT(pos.t)}</small>` : ''}</span></a>`;
async function pageStreams() {
  const P = new URLSearchParams(location.search), st = { ch: P.get('ch') || '', sector: P.get('sector') || '', from: P.get('from') || '', to: P.get('to') || '', len: P.get('len') || '', sort: P.get('sort') || '', q: P.get('q') || '' };
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🔴 أرشيف البثوث</span>${head('بثوث ميستري المحفوظة', 'كل بث محفوظ في الموقع، بفصوله ولحظاته المهمة. البثوث ملك أصحابها')}
    <div id="stC"></div>
    <div class="fgrid fbox" id="stF"><label>ابحث<input data-f="q" type="search" placeholder="عنوان البث"></label><label>الستريمر<select data-f="ch"><option value="">الكل</option></select></label><label>القطاع<select data-f="sector"><option value="">الكل</option></select></label>
      <label>المدة<select data-f="len"><option value="">الكل</option>${Object.entries(LENS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label><label>من تاريخ<input type="date" data-f="from"></label><label>إلى تاريخ<input type="date" data-f="to"></label>
      <label>الترتيب<select data-f="sort"><option value="">الأحدث</option><option value="old">الأقدم</option><option value="long">الأطول</option><option value="views">الأكثر مشاهدة على كيك</option></select></label></div>
    <div id="stL"><div class="sk-w">${'<div class="sk-r"></div>'.repeat(3)}</div></div></section></div>`;
  let first = true;
  async function load() {
    const qs = Object.entries(st).filter(([, v]) => v).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
    history.replaceState(null, '', '/streams' + (qs ? '?' + qs : ''));
    let d; try { d = await get('streams' + (qs ? '?' + qs : '')); } catch { $('stL').innerHTML = '<div class="empty">ما قدرنا نجيب البثوث، جرّب مرة ثانية</div>'; return; }
    if (first) {
      first = false; const f = $('stF');
      f.querySelector('[data-f=ch]').insertAdjacentHTML('beforeend', d.channels.map(c => `<option value="${esc(c.slug)}">${esc(c.name)}</option>`).join(''));
      f.querySelector('[data-f=sector]').insertAdjacentHTML('beforeend', d.sectors.map(s => `<option>${esc(s)}</option>`).join(''));
      f.querySelectorAll('[data-f]').forEach(el => { el.value = st[el.dataset.f]; el[el.tagName === 'INPUT' && el.type === 'search' ? 'oninput' : 'onchange'] = () => { st[el.dataset.f] = el.value.trim(); clearTimeout(load.t); load.t = setTimeout(load, el.type === 'search' ? 350 : 0); }; });
      const pos = vodPos(), cont = Object.entries(pos).sort((a, b) => b[1].at - a[1].at).slice(0, 4);
      if (cont.length) $('stC').innerHTML = `<h3 class="sh3">▶ كمل المشاهدة</h3><div class="dcl">${cont.map(([u, p]) => strCard({ uuid: u, title: p.title, name: p.name, duration: p.dur, date: new Date(p.at).toISOString() }, p)).join('')}</div>`;
    }
    const pos = vodPos();
    $('stL').innerHTML = d.items.length ? `<p class="hint">${nf.format(d.total)} بث</p><div class="dcl">${d.items.map(v => strCard(v, pos[v.uuid])).join('')}</div>` : `<div class="empty">${qs ? 'ما في بثوث بهالفلاتر' : 'ما في بثوث محفوظة للحين'}</div>`;
  }
  load();
}
async function pageVod(u) {
  let d; try { d = await get('streams/' + u); } catch (e) { view.innerHTML = `<div class="wrap"><section class="sec"><a class="back" href="/streams" data-go>${I.back} أرشيف البثوث</a><div class="empty">😕 ${esc(e.message || 'البث هذا مو متوفر')}. ممكن انشال بطلب صاحبه أو انحذف عشان المساحة.</div></section></div>`; return; }
  document.title = d.title + ' — بث ' + d.name;
  const qt = +new URLSearchParams(location.search).get('t') || 0, saved = vodPos()[u];
  const M = [...d.chapters.map(c => ({ ...c, kind: 'ch' })), ...d.markers].sort((a, b) => a.t - b.t);
  view.innerHTML = `<div class="wrap"><section class="sec vodp"><a class="back" href="/streams" data-go>${I.back} أرشيف البثوث</a>
    <div class="vbox"><video id="vV" controls playsinline webkit-playsinline preload="metadata" poster="/vod/${esc(u)}.jpg" src="/vod/${esc(u)}.mp4">${d.subs ? `<track kind="subtitles" srclang="ar" label="العربية" src="/vodsub/${esc(u)}.vtt" default>` : ''}</video><div class="verr" id="vErr" hidden></div></div>
    <div class="vbar" id="vBar" title="العلامات">${M.map(m => `<button style="right:${Math.max(0, Math.min(100, m.t / d.duration * 100)).toFixed(2)}%" class="vtk vt-${m.kind}" data-t="${m.t}" aria-label="${esc(m.title)} ${hmsT(m.t)}"></button>`).join('')}</div>
    <div class="vctl"><button class="btn ghost" data-sk="-10">⏪ ١٠ث</button><button class="btn ghost" data-sk="10">١٠ث ⏩</button><select id="vSp" aria-label="سرعة التشغيل">${[0.5, 0.75, 1, 1.25, 1.5, 2].map(x => `<option value="${x}"${x === 1 ? ' selected' : ''}>${x === 1 ? 'سرعة عادية' : x + 'x'}</option>`).join('')}</select><button class="btn ghost" id="vFs">⛶ ملء الشاشة</button><button class="btn ghost" id="vSh">🔗 شارك من هاللحظة</button><button class="btn ghost" id="vCut">✂️ قص لقطة</button></div>
    ${saved && !qt ? `<button class="btn primary" id="vRes">▶ كمل من وين وقفت (${hmsT(saved.t)})</button>` : ''}
    <h1 class="vt">${esc(d.title)}</h1><p class="hint">بث <b>${esc(d.name)}</b> على كيك (kick.com/${esc(d.slug)})${d.person ? ` · <a href="/history/${esc(ikey(d.person.key))}" data-go>${esc(d.person.name)}</a> · ${esc(d.person.sector)}${d.person.rank ? ' · ' + esc(d.person.rank) : ''}` : ''} · ${date(d.date)} · ${hmsT(d.duration)} · الحقوق لصاحب البث</p>
    ${d.events.length ? `<div class="chips">${d.events.map(e => `<a class="chip" href="/e/${esc(e.id)}" data-go>🧩 ${esc(e.title)}</a>`).join('')}</div>` : ''}
    <h3 class="sh3">الفصول واللحظات المهمة</h3>
    ${M.length ? `<input id="vQ" class="hsq" type="search" placeholder="ابحث في الفصول واللحظات"><ol class="vch" id="vCh">${M.map(m => `<li data-t="${m.t}" class="${m.kind === 'ch' ? 'is-ch' : ''}"><button class="sdt" data-t="${m.t}">${hmsT(m.t)}${m.approx ? ' ≈' : ''}</button><div><b>${m.kind === 'ch' ? '📖 ' : m.kind === 'event' ? '🧩 ' : m.kind === 'moment' ? '🎥 ' : '⚡ '}${esc(m.title)}</b>${m.why ? `<small>${esc(m.why)}${m.approx ? ' · التوقيت تقريبي' : ''}${m.url ? ` · <a href="${esc(m.url)}" data-go>افتح</a>` : ''}</small>` : ''}${m.people && m.people.length ? peopleChips(m.people) : ''}</div></li>`).join('')}</ol>`
      : '<p class="hint">ما في فصول أو لحظات معلّمة في هالبث للحين.</p>'}
    ${d.more.length ? `<h3 class="sh3">بثوث ثانية لـ ${esc(d.name)}</h3><div class="dcl">${d.more.map(v => strCard(v, vodPos()[v.uuid])).join('')}</div>` : ''}
    ${reqForm('remove', '/k/' + u).replace('🔎 سمعت خبر وتبي نتحقق منه؟', '🗑️ أنت صاحب البث وتبيه ينشال؟').replace('وش الخبر؟', 'اكتب اسم حسابك في كيك وليش تبيه ينشال')}</section></div>`;
  const V = $('vV');
  const seek = t => { try { V.currentTime = Math.max(0, Math.min(d.duration, t)); V.play().catch(() => {}); } catch {} };
  V.addEventListener('loadedmetadata', () => { if (qt) V.currentTime = qt; }, { once: true });
  V.addEventListener('error', () => { $('vErr').hidden = false; $('vErr').textContent = '😕 ما قدرنا نشغّل البث. ممكن الإنترنت ضعيف أو الملف مو متوفر الحين. جرّب بعد شوي'; });
  let lastSave = 0, curLi = null;
  V.addEventListener('timeupdate', () => {
    const t = V.currentTime;
    if (Date.now() - lastSave > 5000) { lastSave = Date.now(); setVodPos(d, t); }
    const lis = [...view.querySelectorAll('#vCh li.is-ch')]; let c = null; for (const li of lis) if (+li.dataset.t <= t) c = li;
    if (c !== curLi) { curLi?.classList.remove('on'); c?.classList.add('on'); curLi = c; }
  });
  V.addEventListener('pause', () => setVodPos(d, V.currentTime));
  view.querySelector('.vodp').addEventListener('click', e => {
    const b = e.target.closest('[data-t]'); if (b && !e.target.closest('a')) { e.preventDefault(); seek(+b.dataset.t); V.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const s = e.target.closest('[data-sk]'); if (s) seek(V.currentTime + +s.dataset.sk);
  });
  $('vSp').onchange = e => { V.playbackRate = +e.target.value; };
  $('vFs').onclick = () => { const el = V; if (el.requestFullscreen) el.requestFullscreen().catch(() => el.webkitEnterFullscreen?.()); else el.webkitEnterFullscreen?.(); };
  $('vSh').onclick = () => share(d.title, `/k/${u}?t=${Math.floor(V.currentTime)}`);
  $('vCut').onclick = () => { V.pause(); playVod(Object.assign(document.createElement('b'), { dataset: { vod: u, vname: d.name, vtitle: d.title, vdate: d.date, vslug: d.slug } }), V.currentTime); };
  if ($('vRes')) $('vRes').onclick = e => { seek(saved.t); e.target.remove(); };
  if ($('vQ')) $('vQ').oninput = e => { const q = e.target.value.trim().toLowerCase(); view.querySelectorAll('#vCh li').forEach(li => { li.hidden = q && !li.textContent.toLowerCase().includes(q); }); };
}

// ================= المرصد الإعلامي =================
function obsChart(rows, key, label, fmt = v => nf.format(v)) {
  const mx = Math.max(1, ...rows.map(r => r[key])), W = 640, H = 170, bw = W / rows.length, step = Math.ceil(rows.length / 8);
  return `<div class="ocw"><svg class="ich och" viewBox="0 0 ${W} ${H + 26}" role="img" aria-label="${esc(label)}">${rows.map((r, i) => { const h = r[key] / mx * H, x = W - (i + 1) * bw; return `<g class="ob" data-v="${esc(r.lbl)}: ${esc(fmt(r[key]))}"><rect x="${(x + 2).toFixed(1)}" y="0" width="${(bw - 4).toFixed(1)}" height="${H}" fill="transparent"/><rect x="${(x + 2).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${Math.max(1, bw - 4).toFixed(1)}" height="${Math.max(h, r[key] ? 2 : 0).toFixed(1)}" rx="2"/>${i % step === 0 ? `<text class="xl" x="${(x + bw / 2).toFixed(1)}" y="${H + 18}" text-anchor="middle">${esc(String(r.lbl).slice(-5))}</text>` : ''}</g>`; }).join('')}</svg><p class="hint ocv">اضغط على أي عمود تشوف رقمه</p></div>`;
}
const dlt = (c, p) => { if (!p && !c) return '<i class="eq">—</i>'; if (!p) return '<i class="up">جديد</i>'; const x = Math.round((c - p) / p * 100); return x > 0 ? `<i class="up">▲ ${nf.format(x)}٪</i>` : x < 0 ? `<i class="dn">▼ ${nf.format(-x)}٪</i>` : '<i class="eq">= 0٪</i>'; };
async function pageObservatory() {
  const P = new URLSearchParams(location.search), st = { period: ['day', 'week', 'month', 'year'].includes(P.get('period')) ? P.get('period') : 'week', ch: P.get('ch') || '', sector: P.get('sector') || '' };
  const PL = { day: 'آخر ٢٤ ساعة', week: 'آخر ٧ أيام', month: 'آخر ٣٠ يوم', year: 'آخر سنة' };
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🛰️ المرصد الإعلامي</span>${head('نشاط البلدة بالأرقام', 'كل الأرقام محسوبة من أرشيف الموقع الحقيقي، ومع كل رقم مقارنة بالفترة اللي قبلها')}
    <div class="ftypes" id="obP">${Object.entries({ day: 'يومي', week: 'أسبوعي', month: 'شهري', year: 'سنوي' }).map(([k, v]) => `<button data-p="${k}" class="${k === st.period ? 'on' : ''}">${v}</button>`).join('')}</div>
    <div class="fgrid fbox" id="obF"><label>القناة<select data-f="ch"><option value="">كل القنوات</option></select></label><label>القطاع (للشخصيات)<select data-f="sector"><option value="">كل القطاعات</option></select></label></div>
    <div id="obB"><div class="sk-w">${'<div class="sk-r"></div>'.repeat(4)}</div></div></section></div>`;
  let first = true;
  async function load() {
    const qs = Object.entries(st).filter(([k, v]) => v && !(k === 'period' && v === 'week')).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
    history.replaceState(null, '', '/observatory' + (qs ? '?' + qs : ''));
    let d; try { d = await get('observatory?' + Object.entries(st).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&')); } catch { $('obB').innerHTML = '<div class="empty">ما قدرنا نجيب الأرقام، جرّب مرة ثانية</div>'; return; }
    if (first) { first = false; const f = $('obF'); f.querySelector('[data-f=ch]').insertAdjacentHTML('beforeend', d.chList.map(c => `<option>${esc(c)}</option>`).join('')); f.querySelector('[data-f=sector]').insertAdjacentHTML('beforeend', d.secList.map(c => `<option>${esc(c)}</option>`).join('')); f.querySelectorAll('[data-f]').forEach(el => { el.value = st[el.dataset.f]; el.onchange = () => { st[el.dataset.f] = el.value; load(); }; }); }
    const csv = t => `<a class="csvb" href="/api/observatory.csv?type=${t}&${Object.entries(st).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&')}" download>⬇️ CSV</a>`;
    const lab = d.period === 'year' ? 'شهر' : d.period === 'day' ? 'ساعة' : 'يوم';
    $('obB').innerHTML = `<p class="hint">${PL[d.period]} (${date(d.from)} ← ${date(d.to)}) مقارنة بنفس المدة اللي قبلها${st.ch ? ' · القناة: ' + esc(st.ch) : ''}</p>
      <div class="okpi">${d.kpi.map(k => `<div><b>${k.k === 'views' ? nc.format(k.cur) : nf.format(k.cur)}</b><span>${esc(k.label)}</span>${dlt(k.cur, k.prev)}<small>قبلها: ${k.k === 'views' ? nc.format(k.prev) : nf.format(k.prev)}</small>${k.note ? `<em>${esc(k.note)}</em>` : ''}</div>`).join('')}</div>
      <h3 class="sh3">معدّل نشر المقاطع <small>كل ${lab}</small> ${csv('series')}</h3>${obsChart(d.series, 'clips', 'المقاطع')}
      <h3 class="sh3">المشاهدات المجمّعة للمقاطع اللي نزلت <small>كل ${lab}</small></h3>${obsChart(d.series, 'views', 'المشاهدات', v => nc.format(v))}
      <h3 class="sh3">البثوث المحفوظة <small>ساعات كل ${lab}</small></h3>${obsChart(d.series, 'hours', 'ساعات البثوث', v => nf.format(v) + ' ساعة')}
      <h3 class="sh3">👤 أكثر الشخصيات انتشاراً ${csv('chars')}</h3>${d.chars.length ? `<div class="otbl"><table><thead><tr><th>#</th><th>الشخصية</th><th>مقاطع</th><th>التغيّر</th><th>قنوات</th></tr></thead><tbody>${d.chars.slice(0, 15).map((r, i) => `<tr><td>${nf.format(i + 1)}</td><td><a href="/history/${esc(ikey(r.key))}" data-go>${esc(r.name)}</a>${r.sector ? `<small>${esc(r.sector)}</small>` : ''}</td><td>${nf.format(r.clips)}</td><td>${dlt(r.clips, r.prevClips)}</td><td>${nf.format(r.channels)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="hint">ما في مقاطع عن الشخصيات بهالفترة</p>'}
      <h3 class="sh3">🏛️ أكثر القطاعات نشاطاً ${csv('sectors')}</h3>${d.sectors.length ? `<div class="otbl"><table><thead><tr><th>القطاع</th><th>مقاطع</th><th>التغيّر</th><th>أعضاء</th></tr></thead><tbody>${d.sectors.map(r => `<tr><td>${esc(r.name)}</td><td>${nf.format(r.clips)}</td><td>${dlt(r.clips, r.prevClips)}</td><td>${nf.format(r.members)}</td></tr>`).join('')}</tbody></table></div><p class="hint">مقاطع القطاع = المقاطع اللي تذكر أي عضو فيه أو اسم القطاع (المقطع ينحسب مرة وحدة)</p>` : '<p class="hint">ما في نشاط للقطاعات بهالفترة</p>'}
      <h3 class="sh3">📺 أكثر القنوات نشاطاً ${csv('channels')}</h3>${d.channels.length ? `<div class="otbl"><table><thead><tr><th>القناة</th><th>مقاطع</th><th>التغيّر</th><th>متوسط المشاهدات</th></tr></thead><tbody>${d.channels.slice(0, 15).map(r => `<tr><td>${esc(r.name)}</td><td>${nf.format(r.clips)}</td><td>${dlt(r.clips, r.prevClips)}</td><td>${nc.format(r.avg)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="hint">ما نزلت مقاطع بهالفترة</p>'}
      <h3 class="sh3">🧩 الأحداث</h3>${d.events.length ? `<div class="chips">${d.events.map(e => `<a class="chip" href="/e/${esc(e.id)}" data-go>${esc(e.title)} · ${nf.format(e.n)} مقطع</a>`).join('')}</div>` : '<p class="hint">ما في أحداث منشورة بهالفترة</p>'}
      ${d.spikes.length ? `<h4 class="hsh">📈 مواضيع ارتفعت فجأة (اكتشاف تلقائي)</h4><ul class="chg">${d.spikes.map(s => `<li><time>${date(s.first)}</time> «${esc(s.label)}»: ${nf.format(s.n)} مقطع من ${nf.format(s.chans)} قنوات · أهمية ${esc(s.level)}${s.status === 'suggested' ? ' · تنتظر مراجعة الإدارة' : ''}</li>`).join('')}</ul>` : ''}
      <h3 class="sh3">🗂️ السجل التاريخي اليومي ${csv('history')}</h3>${d.hist.length > 1 ? obsChart(d.hist.map(h => ({ ...h, lbl: h.day })), 'clips', 'إجمالي المقاطع') + `<p class="hint">لقطة كل يوم لإجمالي الأرشيف. عندنا ${nf.format(d.hist.length)} يوم مسجّل.</p>` : `<p class="hint">الموقع يسجّل لقطة يومية لأرقام الأرشيف من اليوم. عندنا ${nf.format(d.hist.length)} يوم للحين، والرسم يطلع من ثاني يوم.</p>`}
      <details class="fpanel"><summary>🧮 كيف نحسب؟ ومن وين الأرقام؟</summary><div style="padding:0 14px 14px" class="legal"><ul>
        <li><b>المقاطع:</b> مقاطع يوتيوب المؤكدة إنها عن ميستري تاون في أرشيف الموقع، حسب تاريخ نزولها.</li>
        <li><b>المشاهدات المجمّعة:</b> مجموع أرقام المشاهدة اللي يعطيها يوتيوب للمقاطع. هي مو عدد أشخاص: نفس الشخص ممكن يشوف أكثر من مقطع. <b>ما عندنا عدد المشاهدين الفريدين.</b></li>
        <li><b>انتشار الشخصية:</b> عدد المقاطع اللي ينذكر اسمها (أو أسماؤها الثانية) في عنوانها.</li>
        <li><b>البثوث المباشرة:</b> كل مرة ستريمر من ميستري يبدأ بث على كيك ونرصده (آخر ٤٥ يوم). <b>البثوث المحفوظة:</b> اللي انحفظت في الموقع ومدتها.</li>
        <li><b>التغيّر:</b> الفرق بالنسبة المئوية بين الفترة الحالية واللي قبلها بنفس الطول.</li></ul>
        <p>آخر تحديث: يوتيوب ${d.updated.youtube ? date(d.updated.youtube) + ' ' + tDubai(d.updated.youtube) : '—'} · كيك ${d.updated.kick ? date(d.updated.kick) + ' ' + tDubai(d.updated.kick) : '—'} · آخر لقطة يومية ${d.updated.snapshot ? date(d.updated.snapshot) : '—'}</p></div></details>`;
  }
  $('obP').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; st.period = b.dataset.p; $('obP').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); load(); };
  view.onclick = e => { const g = e.target.closest('.ob'); if (!g) return; const w = g.closest('.ocw'); w.querySelectorAll('.ob.on').forEach(x => x.classList.remove('on')); g.classList.add('on'); w.querySelector('.ocv').textContent = g.dataset.v; };
  load();
}

// ================= حسابات الزوار + الفصائل الجماعية =================
let ME_U;   // undefined = ما جبناه، null = مو مسجّل
async function meU(force) { if (ME_U === undefined || force) { try { const r = await get('u/me'); ME_U = r.user; meU.icons = r.icons; meU.colors = r.colors; } catch { ME_U = null; } } return ME_U; }
function authBox(after) {
  sheet(`<h3>👤 حسابك في البلدة الغامضة</h3><p class="hint">اسم مستخدم وكلمة سر بس. ما نطلب إيميل ولا رقم.</p>
    <div class="ftypes" id="auT"><button class="on" data-m="login">دخول</button><button data-m="signup">حساب جديد</button></div>
    <form id="auF" class="rqform" style="padding:0"><label>اسم المستخدم (إنجليزي)<input name="user" autocomplete="username" autocapitalize="none" dir="ltr" required></label><label>كلمة السر<input name="pass" type="password" autocomplete="current-password" required minlength="8"></label>
    <button class="btn primary" type="submit">دخول</button><p class="hint" id="auE"></p><p class="hint" id="auN" hidden>⚠️ احفظ كلمة السر عندك. ما نقدر نرجّعها لأن ما عندنا إيميلك.</p></form>`);
  let mode = 'login';
  $('auT').onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; mode = b.dataset.m; $('auT').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('auF').querySelector('button').textContent = mode === 'login' ? 'دخول' : 'سوّ الحساب'; $('auF').pass.autocomplete = mode === 'login' ? 'current-password' : 'new-password'; $('auN').hidden = mode === 'login'; };
  $('auF').onsubmit = async e => { e.preventDefault(); $('auE').textContent = ''; try { const r = await post('u/' + mode, { user: e.target.user.value.trim(), pass: e.target.pass.value }); ME_U = r.user; $('sheet').hidden = true; toast(mode === 'login' ? `أهلاً ${r.user.name} 👋` : 'انسوى حسابك ✓'); after?.(); } catch (err) { $('auE').textContent = err.message; } };
}
const teamBadge = t => `<span class="tbadge" style="--tc:${esc(t.color)}">${esc(t.icon)}</span>`;
async function pageTeams() {
  const P = new URLSearchParams(location.search); let scope = P.get('scope') === 'all' ? 'all' : 'week';
  const u = await meU();
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🏴 فصائل الجمهور</span>${head('فرق جمهور البلدة', 'سوّ فريق مع ربعك، حلّوا لغز اليوم ومسابقة الأسبوع، وتنافسوا على الترتيب. للترفيه داخل الموقع بس، مو فصائل رسمية في السيرفر، وما فيها عملات ولا مشتريات')}
    <div id="tmMe"></div><div class="ftypes" id="tmS"><button data-s="week" class="${scope === 'week' ? 'on' : ''}">ترتيب هالأسبوع</button><button data-s="all" class="${scope === 'all' ? 'on' : ''}">الترتيب العام</button></div><div id="tmL"><div class="sk-w"><div class="sk-r"></div></div></div>
    <details class="fpanel"><summary>🧮 كيف تنجمع النقاط؟</summary><div class="legal" style="padding:0 14px 14px" id="tmPts"></div></details></section></div>`;
  const myBox = async () => {
    const me = await meU();
    if (!me) { $('tmMe').innerHTML = `<div class="tmcta"><b>تبي تنافس؟</b><span>سوّ حساب (اسم وكلمة سر بس)، وبعدها سوّ فريق أو ادخل فريق ربعك برمز الدعوة</span><button class="btn primary" id="tmLog">دخول / حساب جديد</button></div>`; $('tmLog').onclick = () => authBox(myBox); return; }
    if (me.team) { $('tmMe').innerHTML = `<a class="hslink" href="/team/${esc(me.team)}" data-go>🏴 فريقك: افتح صفحة الفريق ‹</a><a class="hslink" href="/teams/quiz" data-go>🧠 مسابقة الأسبوع للفرق ‹</a>`; return; }
    const ic = meU.icons || [], co = meU.colors || [];
    $('tmMe').innerHTML = `<div class="tmcta"><b>أهلاً ${esc(me.name)} 👋 أنت للحين مو في فريق</b>
      <form id="tmJ" class="mcodein"><input name="c" placeholder="عندك رمز دعوة؟ اكتبه هني" autocapitalize="none" dir="ltr"><button class="btn ghost">ادخل</button></form>
      <details class="fpanel"><summary>➕ سوّ فريق جديد</summary><form id="tmC" class="rqform"><label>اسم الفريق<input name="name" maxlength="24" required></label><label>وصف قصير<input name="desc" maxlength="200"></label>
        <label>الشعار</label><div class="tmic" id="tmIc">${ic.map((x, i) => `<button type="button" data-ic="${x}" class="${i ? '' : 'on'}">${x}</button>`).join('')}</div>
        <label>اللون</label><div class="stcol" id="tmCo">${co.map((x, i) => `<button type="button" data-co="${x}" style="--c:${x}" class="${i ? '' : 'on'}"></button>`).join('')}</div>
        <button class="btn primary">سوّ الفريق</button></form></details></div>`;
    let icon = ic[0], color = co[0];
    $('tmIc').onclick = e => { const b = e.target.closest('[data-ic]'); if (!b) return; icon = b.dataset.ic; $('tmIc').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
    $('tmCo').onclick = e => { const b = e.target.closest('[data-co]'); if (!b) return; color = b.dataset.co; $('tmCo').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); };
    $('tmC').onsubmit = async e => { e.preventDefault(); try { const r = await post('teams/create', { name: e.target.name.value, desc: e.target.desc.value, icon, color }); await meU(true); history.pushState(null, '', '/team/' + r.id); render(); } catch (err) { toast(err.message); } };
    $('tmJ').onsubmit = async e => { e.preventDefault(); try { const r = await post('teams/join', { code: e.target.c.value }); await meU(true); history.pushState(null, '', '/team/' + r.id); render(); } catch (err) { toast(err.message); } };
  };
  async function load() {
    history.replaceState(null, '', '/teams' + (scope === 'all' ? '?scope=all' : ''));
    let d; try { d = await get('teams?scope=' + scope); } catch { $('tmL').innerHTML = '<div class="empty">ما قدرنا نجيب الفرق</div>'; return; }
    $('tmPts').innerHTML = `<ul><li>حل <b>لغز اليوم</b> صح: ${d.points.puzzle} نقاط للفريق (مرة وحدة لكل عضو باليوم).</li><li><b>تحدي اليوم الجماعي:</b> إذا ٣ أعضاء أو أكثر حلّوا لغز اليوم: ${d.points.groupDay} نقطة.</li><li><b>تحدي الأسبوع:</b> إذا الفريق حل اللغز في ٥ أيام مختلفة: ${d.points.activeWeek} نقطة.</li><li><b>مسابقة الأسبوع:</b> ${d.points.quizQ} نقاط لكل جواب صح (مرة وحدة لكل عضو بالأسبوع).</li></ul><p>كل النتائج يتحقق منها السيرفر. النتيجة ما تنحسب للفريق إذا: الحساب عمره أقل من ساعة، أو العضو انضم للفريق نفس اليوم، أو أكثر من ٣ حسابات من نفس الجهاز.</p>`;
    $('tmL').innerHTML = d.items.length ? `<ol class="inl">${d.items.map((t, i) => `<li><a href="/team/${esc(t.id)}" data-go><span class="inr">${nf.format(i + 1)}</span>${teamBadge(t)}<span class="inb"><b>${esc(t.name)}</b><small>${nf.format(t.n)} عضو${t.desc ? ' · ' + esc(t.desc.slice(0, 60)) : ''}</small></span><span class="inm"><b>${nf.format(scope === 'all' ? t.total : t.week)}</b><small>نقطة</small></span></a></li>`).join('')}</ol>` : '<div class="empty">للحين ما في فرق. كن أول واحد يسوي فريق!</div>';
  }
  $('tmS').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; scope = b.dataset.s; $('tmS').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); load(); };
  myBox(); load();
}
async function pageTeam(tid) {
  const d = await get('teams/' + tid); document.title = d.name + ' — فصائل الجمهور';
  const lead = d.my === 'leader', mng = d.my === 'leader' || d.my === 'deputy';
  view.innerHTML = `<div class="wrap"><section class="sec"><a class="back" href="/teams" data-go>${I.back} الفرق</a>
    <div class="tmhead" style="--tc:${esc(d.color)}">${teamBadge(d)}<div><h1>${esc(d.name)}</h1>${d.desc ? `<p>${esc(d.desc)}</p>` : ''}<small>${nf.format(d.n)} من ${nf.format(d.maxMembers)} عضو · ترتيبه هالأسبوع #${nf.format(d.rank)}</small></div></div>
    <div class="sc-sum"><div><b>${nf.format(d.week)}</b><span>نقاط هالأسبوع</span></div><div><b>${nf.format(d.total)}</b><span>كل النقاط</span></div><div><b>#${nf.format(d.rank)}</b><span>الترتيب</span></div></div>
    <h3 class="sh3">🎯 التحديات</h3><div class="tmch"><div class="${d.challenges.today.done ? 'ok' : ''}"><b>تحدي اليوم الجماعي</b><span>${nf.format(d.challenges.today.solved)} من ${nf.format(d.challenges.today.need)} أعضاء حلّوا <a href="/puzzle" data-go>لغز اليوم</a></span>${d.challenges.today.done ? '<i>✓ تم +' + d.points.groupDay + '</i>' : ''}</div>
      <div class="${d.challenges.week.done ? 'ok' : ''}"><b>تحدي الأسبوع</b><span>الفريق حل اللغز في ${nf.format(d.challenges.week.days)} من ${nf.format(d.challenges.week.need)} أيام</span>${d.challenges.week.done ? '<i>✓ تم +' + d.points.activeWeek + '</i>' : ''}</div>
      <div><b>مسابقة الأسبوع</b><span>كل عضو يجاوب مرة وحدة، و${d.points.quizQ} نقاط لكل جواب صح</span>${d.my ? '<a class="btn primary" href="/teams/quiz" data-go>ادخل المسابقة</a>' : ''}</div></div>
    ${d.code ? `<h3 class="sh3">📨 دعوة ربعك</h3><div class="mcode"><code>${esc(d.code)}</code><button class="btn ghost" id="tmCopy">📋 انسخ رابط الدعوة</button><button class="btn ghost" id="tmNewC">🔄 رمز جديد</button></div><p class="hint">اللي عنده الرمز يقدر يدخل الفريق. لو انتشر غيّره.</p>` : ''}
    <h3 class="sh3">👥 الأعضاء</h3><ul class="tmmem">${d.members.map(m => `<li><b>${esc(m.name)}</b><small>${esc(m.roleName)}${m.today ? ' · ✓ حل لغز اليوم' : ''}${m.quiz !== null ? ' · المسابقة: ' + nf.format(m.quiz) : ''}</small>${d.my && m.id !== ME_U?.id && (lead || (d.my === 'deputy' && m.role === 'member')) ? `<span class="tmact">${lead ? `<button class="mini" data-tm="deputy" data-u="${esc(m.id)}">${m.role === 'deputy' ? 'شيل النائب' : 'خلّه نائب'}</button><button class="mini" data-tm="transfer" data-u="${esc(m.id)}">سلّمه القيادة</button>` : ''}${m.role !== 'leader' ? `<button class="mini" data-tm="kick" data-u="${esc(m.id)}">اطرده</button>` : ''}</span>` : ''}</li>`).join('')}</ul>
    ${lead ? `<details class="fpanel"><summary>✏️ عدّل الفريق</summary><form id="tmE" class="rqform"><label>الاسم<input name="name" maxlength="24" value="${esc(d.name)}"></label><label>الوصف<input name="desc" maxlength="200" value="${esc(d.desc)}"></label><button class="btn primary">حفظ</button></form></details>` : ''}
    <h3 class="sh3">🏅 سجل الإنجازات</h3><ol class="dtl">${d.log.map(l => `<li><time>${date(l.at)}</time><b>${esc(l.text)}</b>${l.pts ? `<span class="hint">+${nf.format(l.pts)} نقطة</span>` : ''}</li>`).join('') || '<li><p class="hint">للحين ما في إنجازات</p></li>'}</ol>
    ${d.my ? '<button class="btn ghost danger" id="tmLeave">اطلع من الفريق</button>' : ''}
    <details class="fpanel" style="margin-top:14px"><summary>🚩 بلّغ عن الفريق (اسم أو وصف مسيء)</summary><form id="tmR" class="rqform"><label>السبب<textarea name="why" rows="2" maxlength="300" required></textarea></label><button class="btn ghost">أرسل البلاغ</button></form></details></section></div>`;
  const re = () => { meU(true).then(() => pageTeam(tid)); };
  view.onclick = async e => { const b = e.target.closest('[data-tm]'); if (!b) return; if (b.dataset.tm !== 'deputy' && !confirm('متأكد؟')) return; try { await post('teams/manage', { action: b.dataset.tm, uid: b.dataset.u }); re(); } catch (err) { toast(err.message); } };
  if ($('tmCopy')) $('tmCopy').onclick = () => share('ادخل فريقي «' + d.name + '» في البلدة الغامضة. رمز الدعوة: ' + d.code, '/teams');
  if ($('tmNewC')) $('tmNewC').onclick = async () => { try { await post('teams/manage', { action: 'code' }); re(); } catch (err) { toast(err.message); } };
  if ($('tmE')) $('tmE').onsubmit = async e => { e.preventDefault(); try { await post('teams/manage', { action: 'edit', name: e.target.name.value, desc: e.target.desc.value }); toast('انحفظ ✓'); re(); } catch (err) { toast(err.message); } };
  if ($('tmLeave')) $('tmLeave').onclick = async () => { if (!confirm(d.my === 'leader' && d.n > 1 ? 'أنت القائد. لو طلعت، النائب أو أقدم عضو يصير القائد. متأكد؟' : 'تطلع من الفريق؟ ما تقدر تدخل فريق ثاني إلا بعد ٢٤ ساعة')) return; try { await post('teams/leave', {}); await meU(true); history.pushState(null, '', '/teams'); render(); } catch (err) { toast(err.message); } };
  $('tmR').onsubmit = async e => { e.preventDefault(); try { await post('teams/report', { tid, why: e.target.why.value }); e.target.innerHTML = '<p class="rqok">✓ وصل البلاغ للإدارة</p>'; } catch (err) { toast(err.message); } };
}
async function pageTeamQuiz() {
  const me = await meU();
  view.innerHTML = `<div class="wrap"><section class="sec"><a class="back" href="/teams" data-go>${I.back} الفرق</a><span class="kicker">🧠 مسابقة الأسبوع</span>${head('مسابقة الفرق الأسبوعية', 'نفس الأسئلة للكل، من أرشيف مقاطع البلدة. تجاوب مرة وحدة بالأسبوع')}<div id="qzB"></div></section></div>`;
  if (!me) { $('qzB').innerHTML = '<div class="empty">سجّل دخول أول عشان تدخل المسابقة</div><button class="btn primary" id="qzL">دخول / حساب جديد</button>'; $('qzL').onclick = () => authBox(pageTeamQuiz); return; }
  let d; try { d = await get('teams/quiz'); } catch (e) { $('qzB').innerHTML = `<div class="empty">${esc(e.message)}</div>`; return; }
  if (d.done) { $('qzB').innerHTML = `<div class="empty">جاوبت مسابقة هالأسبوع وجبت ${nf.format(d.score)}. تعال الأسبوع الجاي 💪</div>`; return; }
  let n = 0, score = 0;
  const show = () => {
    const q = d.questions[n];
    $('qzB').innerHTML = `<p class="hint">سؤال ${nf.format(n + 1)} من ${nf.format(d.total)}${me.team ? '' : ' · أنت مو في فريق، نتيجتك ما تنحسب لفريق'}</p><div class="qzq"><b>${esc(q.q)}</b>${q.sub ? `<small>«${esc(q.sub)}»</small>` : ''}${q.img ? `<img src="${esc(thumbOk(q.img))}" alt="" loading="lazy">` : ''}<div class="qzo">${q.opts.map((o, i) => `<button class="btn ghost" data-i="${i}">${esc(o)}</button>`).join('')}</div></div>`;
    $('qzB').querySelector('.qzo').onclick = async e => {
      const b = e.target.closest('[data-i]'); if (!b) return; $('qzB').querySelectorAll('.qzo button').forEach(x => x.disabled = true);
      try {
        const r = await post('teams/quiz', { sid: d.sid, n, i: +b.dataset.i }); if (r.correct) score++;
        b.classList.add(r.correct ? 'ok' : 'no'); $('qzB').querySelectorAll('.qzo button')[r.a]?.classList.add('ok');
        setTimeout(() => { n++; if (r.done) $('qzB').innerHTML = `<div class="empty">🏁 خلصت! جبت ${nf.format(r.score ?? score)} من ${nf.format(d.total)}${r.pts ? ` و+${nf.format(r.pts)} نقطة لفريقك 🎉` : ''}${r.note ? '<br><small>' + esc(r.note) + '</small>' : ''}</div><a class="btn primary" href="${me.team ? '/team/' + esc(me.team) : '/teams'}" data-go>رجوع</a>`; else show(); }, 1300);
      } catch (err) { toast(err.message); $('qzB').querySelectorAll('.qzo button').forEach(x => x.disabled = false); }
    };
  };
  show();
}

// ================= متحف البلدة ثلاثي الأبعاد =================
const muImg = u => { const m = /^\/mimg\/([\w-]{11})\.jpg$/.exec(u || ''); return m ? `https://i.ytimg.com/vi/${m[1]}/hqdefault.jpg` : u; };
async function pageMuseum() {
  const cfg = LS.get('mt_mu', {}), webgl = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();
  const weak = (navigator.deviceMemory && navigator.deviceMemory <= 2) || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let mode = !webgl ? '2d' : cfg.mode || (weak ? '2d' : '3d'), quality = cfg.quality || (navigator.deviceMemory && navigator.deviceMemory <= 4 || innerWidth < 700 ? 'low' : 'medium');
  let d; try { d = await get('museum'); } catch { view.innerHTML = '<div class="wrap"><div class="empty">ما قدرنا نفتح المتحف، جرّب مرة ثانية</div></div>'; return; }
  const empty = d.halls.every(h => !h.items.length);
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🏛️ متحف البلدة</span>${head('متحف البلدة الغامضة', 'تمشّى داخل قاعات تاريخ ميستري تاون. كل معروض من أرشيف الموقع، اضغط عليه تشوف تفاصيله ومصادره وتشغّل مقطعه')}
    <div class="mubar"><div class="ftypes" id="muH"><button data-h="-1">🏛️ البهو</button>${d.halls.map((h, i) => `<button data-h="${i}">${esc(h.title)} <small>${nf.format(h.items.length)}</small></button>`).join('')}</div>
    <div class="muopt">${webgl ? `<button class="btn ghost" id="muMode">${mode === '3d' ? '📄 النسخة العادية' : '🧊 ثلاثي الأبعاد'}</button>` : ''}${mode === '3d' ? `<select id="muQ" aria-label="جودة الرسومات"><option value="low">جودة خفيفة</option><option value="medium">جودة متوسطة</option><option value="high">جودة عالية (ظلال)</option></select><button class="btn ghost" id="muFs">⛶ ملء الشاشة</button>` : ''}</div></div>
    ${!webgl ? '<p class="hint">جهازك أو متصفحك ما يدعم الرسوم ثلاثية الأبعاد، فهذي النسخة العادية من المتحف.</p>' : ''}
    <div id="muBox"></div></section></div>`;
  if (empty) { $('muBox').innerHTML = '<div class="empty">المتحف للحين فاضي. المعروضات تنضاف من أرشيف الموقع أول ما يكون فيه شخصيات وأحداث ولحظات</div>'; return; }
  const pick = it => {
    const src = it.sources && it.sources.length ? srcHtml(it.sources) : '';
    sheet(`<h3>${esc(it.title)}</h3><p class="hint">${esc(it.sub || '')}</p>${it.img ? `<img class="mupic" src="${esc(muImg(it.img))}" alt="">` : ''}${it.text ? `<p class="mutx">${esc(it.text)}</p>` : ''}${src}
      <div class="mbtns">${it.play ? '<button class="btn primary" id="muPlay">▶ شغّل</button>' : ''}<a class="btn ghost" href="${esc(it.url)}" data-go id="muOpen">افتح الصفحة</a></div>`);
    $('muOpen').addEventListener('click', () => { $('sheet').hidden = true; });
    if ($('muPlay')) $('muPlay').onclick = () => { $('sheet').hidden = true; const p = it.play; if (p.t === 'y') { store.set(p.id, { id: p.id, title: p.title, thumb: '' }); play(p.id); } else if (p.t === 'v') { history.pushState(null, '', '/k/' + p.id); render(); } else { history.pushState(null, '', p.url); render(); } };
  };
  $('muH').onclick = e => { const b = e.target.closest('[data-h]'); if (!b) return; if (mode === '3d') { goTo?.(+b.dataset.h); $('muBox').scrollIntoView({ behavior: 'smooth', block: 'center' }); } else document.getElementById('mu2-' + b.dataset.h)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  if ($('muMode')) $('muMode').onclick = () => { LS.set('mt_mu', { ...LS.get('mt_mu', {}), mode: mode === '3d' ? '2d' : '3d' }); pageMuseum(); };
  let goTo = null;
  if (mode === '2d') {
    $('muBox').innerHTML = `<div id="mu2--1"></div>` + d.halls.map((h, i) => `<div id="mu2-${i}" class="mblk"><h3 class="sh3">${esc(h.title)}</h3>${h.items.length ? `<div class="dcl">${h.items.map((it, j) => `<button class="dcc mu2" data-mi="${i}:${j}"><span class="dcv">${it.img ? `<img src="${esc(muImg(it.img))}" alt="" loading="lazy">` : '<i>🏛️</i>'}</span><span class="dcb"><b>${esc(it.title)}</b><small>${esc(it.sub || '')}</small>${it.text ? `<small>${esc(it.text.slice(0, 90))}${it.text.length > 90 ? '…' : ''}</small>` : ''}</span></button>`).join('')}</div>` : '<p class="hint">القاعة فاضية للحين</p>'}</div>`).join('');
    $('muBox').onclick = e => { const b = e.target.closest('[data-mi]'); if (!b) return; const [i, j] = b.dataset.mi.split(':').map(Number); pick(d.halls[i].items[j]); };
    return;
  }
  $('muQ').value = quality;
  $('muQ').onchange = e => { LS.set('mt_mu', { ...LS.get('mt_mu', {}), quality: e.target.value }); pageMuseum(); };
  $('muBox').innerHTML = `<div class="muwrap" id="muW"><div class="mulo" id="muLo">⏳ نجهّز المتحف…</div><div class="mujoy" id="muJ" hidden><i></i></div><div class="muhud" id="muHud"></div>
    <p class="muhelp">${matchMedia('(pointer:coarse)').matches ? '👈 اسحب بإصبعك على اليسار عشان تمشي، وعلى اليمين عشان تلف. اضغط على أي لوحة' : '⌨️ امشِ بالأسهم أو W A S D، واسحب بالماوس عشان تلف، واضغط على أي لوحة'}</p></div>`;
  $('muFs').onclick = () => { const w = $('muW'); (w.requestFullscreen ? w.requestFullscreen() : w.webkitRequestFullscreen?.())?.catch?.(() => {}); };
  try { await document.fonts.load('800 40px "Noto Kufi Arabic"'); } catch {}
  let M;
  try { M = await import('/museum.js?v=2'); } catch { $('muLo').textContent = 'ما قدرنا نحمّل المتحف. جرّب النسخة العادية'; return; }
  if (!$('muW')) return;   // تنقّل لصفحة ثانية وهو يحمّل
  const ctl = M.mount($('muW'), d, {
    quality, pick, setGo: f => { goTo = f; },
    hall: h => { $('muHud').textContent = h < 0 ? '🏛️ البهو' : '📍 ' + d.halls[h].title; $('muH').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.h === h)); },
    joy: (x, y, dx, dy) => { const j = $('muJ'); if (!j) return; if (x === null) { j.hidden = true; return; } const r = $('muW').getBoundingClientRect(); j.hidden = false; j.style.left = (x - r.left - 50) + 'px'; j.style.top = (y - r.top - 50) + 'px'; j.firstChild.style.transform = `translate(${dx}px,${dy}px)`; },
  });
  $('muLo').remove();
  window.mtCleanup = () => ctl.stop();
}

// ---------- يحدث الآن (أخبار تنشرها المساعدة من البثوث، تتحدث كل دقيقة) ----------
const timeAr = new Intl.DateTimeFormat('ar-u-nu-latn', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Dubai' });
const nowItem = (n, ppl) => {
  const yt = /^[\w-]{11}$/.test(n.yt || '') ? n.yt : '';
  const kickClip = !yt && /^https:\/\/(www\.)?kick\.com\//.test(n.clip || '');
  return `<article class="nw" id="nw-${esc(n.id)}">
    <div class="nw-t"><time datetime="${esc(n.date)}"><b>${timeAr.format(new Date(n.date))}</b><small>${ago(n.date)}</small></time></div>
    <div class="nw-c">
      <div class="nw-m">${n.sector ? `<span class="nw-sec">${esc(n.sector)}</span>` : ''}${n.streamer ? `<span>من بث ${esc(n.streamer)}</span>` : ''}</div>
      <h2><a href="/news/${esc(n.id)}" data-go>${esc(n.title)}</a></h2>
      ${n.body ? `<p>${linkPeople(n.body, ppl)}</p>` : ''}
      ${n.chars?.length ? `<div class="nw-ch">${n.chars.map(c => { const k = normAr(c), e = ppl.find(p => normAr(p.name) === k || p.keys.some(x => normAr(x) === k)); return e ? `<a class="chip" href="/p/${esc(e.slug)}" data-go>${esc(c)}</a>` : `<span class="chip">${esc(c)}</span>`; }).join('')}</div>` : ''}
      ${yt ? `<button class="nw-v" data-yt="${esc(yt)}" aria-label="شغّل المقطع"><img src="https://i.ytimg.com/vi/${esc(yt)}/mqdefault.jpg" alt="" loading="lazy"><i class="pl">▶</i></button>` : ''}
      <div class="nw-a">${n.clip && !yt ? `<a class="btn ghost sm" href="${esc(n.clip)}" target="_blank" rel="noopener nofollow">▶ ${kickClip ? 'شاهد المقطع في كيك' : 'شاهد المقطع'}</a>` : ''}${n.source ? `<a class="nw-src" href="${esc(n.source)}" target="_blank" rel="noopener nofollow">المصدر ‹</a>` : ''}<button class="nw-sh" data-nwsh="${esc(n.id)}" data-t="${esc(n.title)}">مشاركة</button></div>
    </div></article>`;
};
async function pageNow() {
  const [d, ppl] = await Promise.all([get('now'), people().catch(() => [])]);
  let ids = new Set(d.items.map(n => n.id));
  view.innerHTML = `<div class="wrap"><section class="sec nowp"><span class="kicker"><i class="ldot"></i> يحدث الآن</span>${head('يحدث الآن', 'أخبار أحداث ميستري تاون أول بأول من البثوث. الصفحة تتحدث بروحها كل دقيقة')}
    <p class="nw-upd" id="nwUpd" aria-live="polite">آخر تحديث: ${timeAr.format(new Date())}</p>
    <div class="nwl" id="nwL">${d.items.length ? d.items.map(n => nowItem(n, ppl)).join('') : '<div class="empty">للحين ما وصلت أخبار هني. أول ما ينزل خبر جديد بيطلع بروحه.</div>'}</div></section></div>`;
  const L = $('nwL');
  L.addEventListener('click', e => {
    const v = e.target.closest('[data-yt]'); if (v) { v.outerHTML = `<div class="nw-vf"><iframe src="https://www.youtube-nocookie.com/embed/${esc(v.dataset.yt)}?autoplay=1&rel=0&playsinline=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="المقطع"></iframe></div>`; return; }
    const s = e.target.closest('[data-nwsh]'); if (s) share(s.dataset.t, '/news/' + s.dataset.nwsh);
  });
  const t = setInterval(async () => {
    if (!document.body.contains(L)) return clearInterval(t);
    if (document.visibilityState !== 'visible') return;
    let r; try { r = await get('now'); } catch { $('nwUpd').textContent = 'ما قدرنا نحدّث الحين، بنحاول بعد دقيقة'; return; }
    const fresh = r.items.filter(n => !ids.has(n.id));
    // الأخبار الجديدة تنضاف فوق بدون ما تنمسح اللي تقراه، والمحذوفة تنشال
    const keep = new Set(r.items.map(n => n.id));
    L.querySelectorAll('.nw').forEach(a => { if (!keep.has(a.id.slice(3))) a.remove(); });
    if (fresh.length) { L.querySelector('.empty')?.remove(); L.insertAdjacentHTML('afterbegin', fresh.map(n => nowItem(n, ppl)).join('')); fresh.forEach(n => $('nw-' + n.id)?.classList.add('nw-new')); }
    if (!r.items.length && !L.querySelector('.nw') && !L.querySelector('.empty')) L.innerHTML = '<div class="empty">للحين ما وصلت أخبار هني.</div>';
    ids = keep;
    $('nwUpd').textContent = `آخر تحديث: ${timeAr.format(new Date())}${fresh.length ? ` · ${nf.format(fresh.length)} ${fresh.length === 1 ? 'خبر جديد' : 'أخبار جديدة'}` : ''}`;
  }, 60e3);
}
// ================= Mystery World — عالم البلدة الغامضة (المدينة + آلة الزمن + مؤشر التأثير) =================
const WD = { tabs: [['time', '🕰️', 'آلة الزمن'], ['places', '📍', 'الأماكن']] };
const dayStr = t => new Date(t + 4 * 3600e3).toISOString().slice(0, 10);
const addDays = (d, n) => dayStr(Date.parse(d + 'T12:00:00+04:00') + n * 864e5);
const addMonths = (d, n) => { const [y, m, dd] = d.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate(); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(dd, last)).padStart(2, '0')}`; };
const dLong = d => new Intl.DateTimeFormat('ar', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(d + 'T00:00:00Z'));
const wsrc = L => (L || []).length ? `<span class="wd-src">${L.map(s => `<a href="${esc(s.url)}" ${s.url.startsWith('/') ? 'data-go' : 'target="_blank" rel="noopener nofollow"'}>${esc(s.label || 'المصدر')}</a>`).join('')}</span>` : '<span class="wd-src none">بدون مصدر</span>';
async function pageWorld() {
  const q = new URLSearchParams(location.search);
  const [meta, pl] = await Promise.all([get('world/meta'), get('world/places')]);
  const today = meta.coverage.last;
  const st = {
    d: /^\d{4}-\d{2}-\d{2}$/.test(q.get('d') || '') ? (q.get('d') > today ? today : q.get('d')) : today,
    s: ['day', 'week', 'month'].includes(q.get('s')) ? q.get('s') : 'week',
    tab: WD.tabs.some(t => t[0] === q.get('tab')) ? q.get('tab') : 'time',
    cmp: /^\d{4}-\d{2}-\d{2}$/.test(q.get('cmp') || '') ? q.get('cmp') : '',
    sel: q.get('e') ? { t: 'e', id: q.get('e') } : q.get('p') ? { t: 'p', id: q.get('p') } : null,
    at: null, imp: null, places: pl.places, f: { who: '', sec: '' },
  };
  const cfg = LS.get('mt_world', {});
  const webgl = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } })();
  const weak = (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);
  let mode = !webgl ? '2d' : cfg.mode || (weak ? '2d' : '3d');
  let quality = cfg.quality || (innerWidth < 760 || (navigator.deviceMemory && navigator.deviceMemory <= 4) ? 'low' : 'mid');
  document.body.classList.add('wd-on');
  const fitTop = () => { const t = document.querySelector('.top'); const h = t && getComputedStyle(t).position !== 'fixed' ? t.getBoundingClientRect().bottom : 0; document.documentElement.style.setProperty('--wdTop', Math.max(0, h) + 'px'); };
  fitTop(); addEventListener('resize', fitTop); setTimeout(fitTop, 400);
  view.innerHTML = `<div class="wd" id="wd">
    <div class="wd-map" id="wdMap"><div class="wd-load" id="wdLoad"><span class="spin"></span><b>نجهّز المدينة…</b></div></div>
    <div class="wd-top">
      <div class="wd-brand"><b>Mystery World</b><small>عالم البلدة الغامضة</small></div>
      <form class="wd-search" id="wdSF" role="search"><input id="wdS" type="search" placeholder="ابحث عن مكان…" aria-label="ابحث عن مكان" autocomplete="off"><div class="wd-sr" id="wdSR" hidden></div></form>
    </div>
    <div class="wd-tools" role="toolbar" aria-label="أدوات الخريطة">
      ${webgl ? `<button class="wd-b" id="wdMode" aria-label="بدّل بين ثلاثي الأبعاد والمسطح" title="ثلاثي الأبعاد أو مسطح">${mode === '3d' ? '2D' : '3D'}</button>` : ''}
      <button class="wd-b" id="wdView" aria-label="منظور علوي" title="منظور علوي أو مائل" ${mode === '2d' ? 'hidden' : ''}>⬇︎</button>
      <button class="wd-b" id="wdHome" aria-label="رجوع لكل المدينة" title="كل المدينة">⌂</button>
      <button class="wd-b" id="wdLay" aria-label="الطبقات" title="الطبقات" aria-expanded="false">☰</button>
      <button class="wd-b" id="wdFs" aria-label="ملء الشاشة" title="ملء الشاشة">⛶</button>
    </div>
    <div class="wd-layers" id="wdLayers" hidden>
      <b>الطبقات</b>
      <label><input type="checkbox" data-ly="labels" checked> أسماء الأماكن</label>
      <label><input type="checkbox" data-ly="grid" ${cfg.grid ? 'checked' : ''}> شبكة الخانات (A–J × 1–10)</label>
      ${Object.entries(pl.kinds).map(([k, n]) => `<label><input type="checkbox" data-ly="${k}" checked> <i class="wd-k k-${k}"></i>${n}</label>`).join('')}
      <div class="wd-q" ${mode === '2d' ? 'hidden' : ''}><b>جودة الرسومات</b><div class="seg">${[['low', 'خفيفة'], ['mid', 'متوسطة'], ['high', 'عالية']].map(([k, n]) => `<button data-q="${k}" aria-pressed="${quality === k}">${n}</button>`).join('')}</div></div>
      <div class="wd-tod" ${mode === '2d' ? 'hidden' : ''}><b>الوقت في المدينة <span id="wdTodL"></span></b><input type="range" id="wdTod" min="0" max="1440" step="10" aria-label="الساعة في المدينة"><button class="btn ghost sm" id="wdCycle">▶ شغّل دورة الليل والنهار</button></div>
    </div>
    <aside class="wd-panel" id="wdPanel" aria-label="لوحة المعلومات">
      <div class="wd-grip" id="wdGrip" aria-hidden="true"></div>
      <div class="wd-tabs" role="tablist">${WD.tabs.map(([k, i, n]) => `<button role="tab" data-wt="${k}" aria-selected="${st.tab === k}">${i} ${n}</button>`).join('')}</div>
      <div class="wd-body" id="wdBody"></div>
    </aside>
    <div class="wd-time" id="wdTime">
      <div class="wd-tnav" dir="ltr">
        <button class="wd-b sm" data-mv="-365" title="سنة لورا" aria-label="سنة لورا"><svg viewBox="0 0 24 24" width="18" height="18" style="transform:scaleX(1)"><path d="M10 6l-6 6 6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 6l-6 6 6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 6l-6 6 6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button class="wd-b sm" data-mv="-30" title="شهر لورا" aria-label="شهر لورا"><svg viewBox="0 0 24 24" width="18" height="18" style="transform:scaleX(1)"><path d="M12 6l-6 6 6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 6l-6 6 6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button class="wd-b sm" data-mv="-1" title="يوم لورا" aria-label="يوم لورا"><svg viewBox="0 0 24 24" width="18" height="18" style="transform:scaleX(1)"><path d="M15 6l-6 6 6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <label class="wd-date"><span id="wdDL"></span><input type="date" id="wdD" min="${esc(meta.coverage.first || '2019-01-01')}" max="${today}" aria-label="اختار التاريخ"></label>
        <button class="wd-b sm" data-mv="1" title="يوم قدام" aria-label="يوم قدام"><svg viewBox="0 0 24 24" width="18" height="18" style="transform:scaleX(-1)"><path d="M15 6l-6 6 6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button class="wd-b sm" data-mv="30" title="شهر قدام" aria-label="شهر قدام"><svg viewBox="0 0 24 24" width="18" height="18" style="transform:scaleX(-1)"><path d="M12 6l-6 6 6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 6l-6 6 6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button class="wd-b sm" data-mv="365" title="سنة قدام" aria-label="سنة قدام"><svg viewBox="0 0 24 24" width="18" height="18" style="transform:scaleX(-1)"><path d="M10 6l-6 6 6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 6l-6 6 6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M20 6l-6 6 6 6" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      </div>
      <div class="wd-tx">
        <div class="seg" id="wdScale" role="group" aria-label="مدة الفترة">${[['day', 'يوم'], ['week', 'أسبوع'], ['month', 'شهر']].map(([k, n]) => `<button data-sc="${k}" aria-pressed="${st.s === k}">${n}</button>`).join('')}</div>
        <button class="btn ghost sm" id="wdNow" data-act="now">أحدث حالة</button>
        <button class="btn ghost sm" id="wdCmpB" data-act="cmp">${st.cmp ? 'إلغاء المقارنة' : 'قارن بتاريخ ثاني'}</button>
      </div>
      <div class="wd-strip" id="wdStrip" aria-label="الأحداث على الخط الزمني"></div>
    </div>
  </div>`;
  const $b = $('wdBody');
  // ---- المدينة ----
  let city = null, W3 = null;
  async function mountCity() {
    city?.destroy?.(); city = null;
    $('wdLoad').hidden = false;
    try { W3 ??= await import('/world.js?v=1'); } catch { $('wdLoad').innerHTML = '<b>ما قدرنا نحمّل المدينة</b><button class="btn sm" onclick="location.reload()">حاول مرة ثانية</button>'; return; }
    // اللوحة تغطي جزء من الخريطة: نوسّط المدينة في الجزء الظاهر
    const offset = () => { const P = $('wdPanel'), M = $('wdMap'); if (!P || !M) return { x: 0, y: 0 }; const pr = P.getBoundingClientRect(), mr = M.getBoundingClientRect();
      if (innerWidth < 900 && !(innerHeight < 500)) return { x: 0, y: Math.max(0, Math.round(mr.bottom - pr.top)) };
      return { x: Math.max(0, Math.round(mr.right - pr.left)), y: 0 }; };
    const o = { quality, grid: !!cfg.grid, offset, onPick: id => select({ t: 'p', id }), onTime: t => paintTod(t) };
    try { city = mode === '3d' ? W3.mount($('wdMap'), o) : W3.mount2d($('wdMap'), o); } catch (e) { if (mode === '3d') { mode = '2d'; return mountCity(); } $('wdLoad').innerHTML = '<b>صار خطأ في الرسم</b>'; return; }
    $('wdLoad').hidden = true;
    document.querySelectorAll('#wdLayers [data-ly]').forEach(c => city.setLayer(c.dataset.ly, c.checked));
    paintPlaces(); paintTod(city.getTime());
    if (st.sel?.t === 'p') city.focus(st.sel.id);
  }
  window.mtCleanup = () => { city?.destroy?.(); removeEventListener('resize', fitTop); document.body.classList.remove('wd-on', 'wd-full'); };
  const hotIds = () => {
    if (!st.at) return [];
    const ids = new Set(st.at.events.map(e => e.place).filter(Boolean));
    for (const n of st.at.news) { const p = st.places.find(x => x.id === n.place || x.name === n.place); if (p) ids.add(p.id); }
    return [...ids];
  };
  function paintPlaces() { if (!city) return; city.setPlaces(st.at ? st.at.places : st.places, hotIds()); }
  const paintTod = t => { const m = Math.round(t * 1440); if ($('wdTod')) $('wdTod').value = m; if ($('wdTodL')) $('wdTodL').textContent = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  // ---- حالة الرابط ----
  function url() {
    const p = new URLSearchParams();
    if (st.d !== today) p.set('d', st.d); if (st.s !== 'week') p.set('s', st.s); if (st.tab !== 'time') p.set('tab', st.tab); if (st.cmp) p.set('cmp', st.cmp);
    if (st.sel) p.set(st.sel.t, st.sel.id);
    history.replaceState(null, '', '/world' + (p.size ? '?' + p : ''));
  }
  // ---- الخط الزمني تحت ----
  function paintTime() {
    $('wdD').value = st.d; $('wdDL').textContent = dLong(st.d) + (st.d === today && innerWidth > 420 ? ' · اليوم' : '');
    document.querySelectorAll('[data-sc]').forEach(b => b.setAttribute('aria-pressed', b.dataset.sc === st.s));
    document.querySelectorAll('[data-mv]').forEach(b => { const n = +b.dataset.mv; const t = Math.abs(n) >= 30 ? addMonths(st.d, Math.round(n / 30)) : addDays(st.d, n); b.disabled = n > 0 ? st.d >= today : t < (meta.coverage.first || '2019-01-01'); });
    $('wdNow').disabled = st.d === today;
    $('wdCmpB').textContent = st.cmp ? 'إلغاء المقارنة' : 'قارن بتاريخ ثاني';
    // الأحداث على شريط الزمن (من بيانات مؤشر التأثير، فيها كل الأحداث المنشورة)
    const E = (st.imp?.nodes || []).filter(n => n.date).sort((a, b) => a.date.localeCompare(b.date));
    if (!E.length) { $('wdStrip').innerHTML = '<span class="wd-sh">ما في أحداث منشورة على الخط الزمني للحين</span>'; return; }
    const t0 = Date.parse(meta.coverage.first || E[0].date), t1 = Date.parse(today), pos = d => Math.max(0, Math.min(100, (Date.parse(d) - t0) / Math.max(1, t1 - t0) * 100));
    const years = []; for (let y = +String(meta.coverage.first || E[0].date).slice(0, 4) + 1; y <= +today.slice(0, 4); y++) years.push(y);
    $('wdStrip').innerHTML = `<div class="wd-axis" dir="ltr">${years.map(y => `<i style="left:${pos(y + '-01-01')}%">${y}</i>`).join('')}
      <span class="wd-cur" style="left:${pos(st.d)}%"></span>${st.cmp ? `<span class="wd-cur cmp" style="left:${pos(st.cmp)}%"></span>` : ''}
      ${E.map(e => `<button class="wd-ev${st.sel?.t === 'e' && st.sel.id === e.id ? ' on' : ''}" style="left:${pos(e.date)}%" data-ev="${esc(e.id)}" title="${esc(e.title)} · ${esc(e.date)}" aria-label="${esc(e.title)}"></button>`).join('')}</div>`;
  }
  // ---- اللوحة ----
  const secBlock = (t, inner, n) => `<section class="wd-sec"><h3>${t}${n != null ? ` <small>${nf.format(n)}</small>` : ''}</h3>${inner}</section>`;
  const none = t => `<p class="wd-none">${t}</p>`;
  function paintTimeTab() {
    const a = st.at; if (!a) return $b.innerHTML = '<div class="wd-sk"></div><div class="wd-sk"></div>';
    const cv = a.coverage, early = cv.first && a.date < cv.first;
    const scName = { day: 'هاليوم', week: 'آخر ٧ أيام لين هالتاريخ', month: 'آخر ٣٠ يوم لين هالتاريخ' }[a.scale];
    $b.innerHTML = `${wdMobTools()}<div class="wd-head"><span class="wd-kick">حالة البلدة في</span><h2>${dLong(a.date)}</h2><p>${scName}${a.date === a.today ? ' · أحدث حالة موثّقة' : ''}</p></div>
      ${early ? `<div class="wd-warn">أقدم مقطع في أرشيفنا من ${dLong(cv.first)}. قبل هالتاريخ ما عندنا معلومات موثّقة.</div>` : ''}
      <div class="wd-stats"><div><b>${nf.format(a.stats.clipsUpTo)}</b><span>مقطع منشور لين هالتاريخ</span></div><div><b>${nf.format(a.stats.channelsUpTo)}</b><span>قناة</span></div><div><b>${nf.format(a.stats.clipsInWindow)}</b><span>مقطع في الفترة</span></div><div><b>${nf.format(a.stats.vodsUpTo)}</b><span>بث محفوظ</span></div></div>
      <p class="wd-note">${a.stats.viewsSnap != null ? `المشاهدات المسجّلة يومها: ${nf.format(a.stats.viewsSnap)}` : 'مشاهدات ذاك اليوم مو محفوظة عندنا، فما نعرضها (المشاهدات الحالية مو نفس مشاهدات ذاك اليوم).'}</p>
      ${secBlock('الأحداث', a.events.length ? `<ul class="wd-list">${a.events.map(e => `<li><button data-ev="${esc(e.id)}"><b>${esc(e.title)}</b><small>${date(e.date)} · ${nf.format(e.n)} مصدر${e.place ? ' · 📍' : ''}</small></button></li>`).join('')}</ul>` : none('ما في أحداث موثّقة في هالفترة.'), a.events.length)}
      ${secBlock('الأخبار', a.news.length ? `<ul class="wd-list">${a.news.map(n => `<li><a href="/news/${esc(n.id)}" data-go><b>${esc(n.title)}</b><small>${date(n.date)}</small></a></li>`).join('')}</ul>` : none(cv.newsFrom && a.date < cv.newsFrom ? `أخبار الموقع بدأت من ${dLong(cv.newsFrom)}.` : 'ما في أخبار في هالفترة.'), a.news.length)}
      ${secBlock('القطاعات وأعضاؤها', a.members.documented ? a.members.sectors.map(s => `<details class="wd-det"><summary><b>${esc(s.name)}</b><small>${nf.format(s.members.length)} عضو</small></summary><ul class="wd-mem">${s.members.map(m => `<li><a href="${esc(m.url)}" data-go>${esc(m.name)}</a><em>${esc(m.rank || '')}</em></li>`).join('')}</ul></details>`).join('') + `<p class="wd-note">حسب قوائم القطاعات في الموقع. توثيق القوائم بدأ من ${dLong(a.members.since)}.</p>` : none(`قوائم أعضاء القطاعات موثّقة من ${dLong(a.members.since)} بس. قبلها ما نعرف مين كان في أي قطاع، فما نعرض القائمة الحالية كأنها قديمة.`))}
      ${secBlock('المناصب المعروفة في هالتاريخ', a.positions.length ? `<ul class="wd-list">${a.positions.map(p => `<li><div><a href="${esc(p.url)}" data-go><b>${esc(p.name)}</b></a><small>${esc(p.rank)}${p.sector ? ' · ' + esc(p.sector) : ''} · من ${date(p.since)} · ${esc(p.from)}</small>${wsrc(p.sources)}</div></li>`).join('')}</ul>` : none('ما في منصب موثّق بمصدر لهالتاريخ.'), a.positions.length)}
      ${secBlock('شخصيات نشطة', a.active.length ? `<div class="wd-chips">${a.active.map(p => `<a class="chip" href="${esc(p.url)}" data-go>${esc(p.name)} <small>${nf.format(p.clips)}</small></a>`).join('')}</div><p class="wd-note">الرقم = كم مقطع ذكرها في الفترة.</p>` : none('ما انذكرت شخصيات في مقاطع هالفترة.'))}
      ${secBlock('العلاقات والتحالفات', a.rels.length ? `<ul class="wd-list">${a.rels.map(r => `<li><div><b>${esc(r.a)} ↔ ${esc(r.b)}</b><small>${esc(r.type)} · من ${date(r.since)}${r.until ? ' لين ' + date(r.until) : ''}${r.ok ? '' : ' · غير مؤكدة'}</small>${wsrc(r.sources)}</div></li>`).join('')}</ul>` : none('ما في علاقات لها تاريخ يشمل هاليوم.') + (a.undatedRels ? `<p class="wd-note">${nf.format(a.undatedRels)} علاقة في الموقع بدون تاريخ، فما تطلع في آلة الزمن.</p>` : ''))}
      ${secBlock('المقاطع', a.clips.length ? `<div class="wd-clips">${a.clips.map(v => `<a href="/v/${esc(v.id)}" data-go><img src="${esc(ytq(v.thumb, 'mq'))}" alt="" loading="lazy"><b>${esc(v.title)}</b><small>${esc(v.ch)} · ${date(v.publishedAt)}</small></a>`).join('')}</div>` : none(cv.clipsFrom && a.date < cv.clipsFrom ? 'ما عندنا مقاطع لهالفترة.' : 'ما نزلت مقاطع في هالفترة.'), a.clips.length)}
      ${secBlock('البثوث', a.vods.length ? `<ul class="wd-list">${a.vods.map(v => `<li><a href="/k/${esc(v.uuid)}" data-go><b>${esc(v.title)}</b><small>${esc(v.name)} · ${date(v.date)} · ${dur(v.duration)}</small></a></li>`).join('')}</ul>` : none(cv.vodsFrom && a.date < cv.vodsFrom ? `حفظ البثوث بدأ من ${dLong(cv.vodsFrom)}.` : 'ما في بثوث محفوظة في هالفترة.'), a.vods.length)}`;
  }
  const wdMobTools = () => `<div class="wd-mt"><div class="seg">${[['day', 'يوم'], ['week', 'أسبوع'], ['month', 'شهر']].map(([k, n]) => `<button data-sc="${k}" aria-pressed="${st.s === k}">${n}</button>`).join('')}</div><button class="btn ghost sm" data-act="now" ${st.d === today ? 'disabled' : ''}>أحدث حالة</button><button class="btn ghost sm" data-act="cmp">${st.cmp ? 'إلغاء المقارنة' : 'قارن'}</button></div>`;
  async function paintCompare() {
    $b.innerHTML = '<div class="wd-sk"></div>';
    let d; try { d = await get(`world/diff?a=${st.cmp}&b=${st.d}`); } catch (e) { $b.innerHTML = `<div class="wd-warn">ما قدرنا نقارن: ${esc(e.message)}</div>`; return; }
    const T = { join: 'انضم', leave: 'طلع', rank: 'تغيّرت رتبته', transfer: 'انتقل' };
    $b.innerHTML = `${wdMobTools()}<div class="wd-head"><span class="wd-kick">مقارنة</span><h2>${dLong(d.a)} ← ${dLong(d.b)}</h2><p>وش تغيّر بين التاريخين</p></div>
      <div class="wd-stats"><div><b>${nf.format(d.stats.clipsBetween)}</b><span>مقطع نزل بينهم</span></div><div><b>${nf.format(d.events.length)}</b><span>حدث</span></div><div><b>${nf.format(d.news.length)}</b><span>خبر</span></div><div><b>${nf.format(d.stats.b.channelsUpTo - d.stats.a.channelsUpTo)}</b><span>قناة جديدة</span></div></div>
      ${secBlock('تغييرات أعضاء القطاعات', d.membersDocumented ? (d.members.length ? `<ul class="wd-list">${d.members.map(m => `<li><div><a href="${esc(m.url)}" data-go><b>${esc(m.name)}</b></a><small>${T[m.type]}${m.from ? ` · من «${esc(m.from.rank || '—')}» ${esc(m.from.sector)}` : ''}${m.to ? ` · إلى «${esc(m.to.rank || '—')}» ${esc(m.to.sector)}` : ''}</small></div></li>`).join('')}</ul>` : none('ما تغيّر شي في القوائم بين التاريخين.')) : none(`ما نقدر نقارن القوائم: توثيقها بدأ من ${dLong(d.membersFrom)}.`), d.members.length)}
      ${secBlock('تغييرات المناصب الموثّقة', d.positions.length ? `<ul class="wd-list">${d.positions.map(p => `<li><div><a href="${esc(p.url)}" data-go><b>${esc(p.name)}</b></a><small>${p.from ? `«${esc(p.from)}» ← ` : ''}«${esc(p.to)}» · ${date(p.since)}</small>${wsrc(p.sources)}</div></li>`).join('')}</ul>` : none('ما في تغيير منصب موثّق بين التاريخين.'), d.positions.length)}
      ${secBlock('الأحداث بين التاريخين', d.events.length ? `<ul class="wd-list">${d.events.map(e => `<li><button data-ev="${esc(e.id)}"><b>${esc(e.title)}</b><small>${date(e.date)}</small></button></li>`).join('')}</ul>` : none('ما في أحداث.'), d.events.length)}
      ${secBlock('علاقات بدأت بينهم', d.rels.length ? `<ul class="wd-list">${d.rels.map(r => `<li><div><b>${esc(r.a)} ↔ ${esc(r.b)}</b><small>${date(r.since)}${r.ok ? '' : ' · غير مؤكدة'}</small></div></li>`).join('')}</ul>` : none('ما في.'), d.rels.length)}
      ${secBlock('الأماكن', d.places.added.length || d.places.removed.length ? `<ul class="wd-list">${d.places.added.map(p => `<li><button data-pl="${esc(p.id)}"><b>＋ ${esc(p.name)}</b><small>${esc(p.kindName)}</small></button></li>`).join('')}${d.places.removed.map(p => `<li><button data-pl="${esc(p.id)}"><b>− ${esc(p.name)}</b><small>${esc(p.kindName)}</small></button></li>`).join('')}</ul>` : none('ما تغيّرت الأماكن الموثّقة.'))}
      ${secBlock('أخبار بين التاريخين', d.news.length ? `<ul class="wd-list">${d.news.map(n => `<li><a href="/news/${esc(n.id)}" data-go><b>${esc(n.title)}</b><small>${date(n.date)}</small></a></li>`).join('')}</ul>` : none('ما في أخبار.'), d.news.length)}`;
  }
  // ---- تبويب التأثير: الشبكة + الترتيب ----
  function paintImpact() {
    const I = st.imp; if (!I) return $b.innerHTML = '<div class="wd-sk"></div>';
    const ppl = [...new Map(I.nodes.flatMap(n => n.people).map(p => [p.key, p])).values()];
    const secs = [...new Set(I.nodes.flatMap(n => n.sectors))];
    const N = I.nodes.filter(n => (!st.f.who || n.people.some(p => p.key === st.f.who)) && (!st.f.sec || n.sectors.includes(st.f.sec)) && (!st.f.to || (n.date && n.date <= st.f.to)) && (!st.f.from || (n.date && n.date >= st.f.from)));
    const ids = new Set(N.map(n => n.id)), E = I.edges.filter(e => ids.has(e.a) && ids.has(e.b));
    $b.innerHTML = `<div class="wd-head"><span class="wd-kick">مؤشر تأثير الأحداث</span><h2>شبكة الأحداث</h2><p>كل دائرة حدث، وحجمها = مؤشر التأثير. الخط الذهبي رابط موثّق بدليل، والمتقطع ارتباط بنفس الأشخاص بس.</p></div>
      <div class="wd-filt"><select id="wfW" aria-label="الشخصية"><option value="">كل الشخصيات</option>${ppl.map(p => `<option value="${esc(p.key)}" ${st.f.who === p.key ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
        <select id="wfS" aria-label="القطاع"><option value="">كل القطاعات</option>${secs.map(s => `<option ${st.f.sec === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>
        <label class="wd-dl"><span>من</span><input type="date" id="wfF" value="${esc(st.f.from || '')}"></label><label class="wd-dl"><span>لين</span><input type="date" id="wfT" value="${esc(st.f.to || '')}"></label></div>
      ${N.length ? graphSvg(N, E) : none('ما في أحداث تطابق الفلتر.')}
      <div class="wd-edge" id="wdEdge" hidden></div>
      ${secBlock('الترتيب حسب مؤشر التأثير', `<ol class="wd-rank">${N.slice().sort((a, b) => b.score - a.score).map(n => `<li><button data-ev="${esc(n.id)}"><span class="wd-sc"><b>${n.score}</b></span><span><b>${esc(n.title)}</b><small>${date(n.date)} · انتشار ${n.media} · أثر موثّق ${n.story}</small><i class="wd-bar"><i style="width:${n.score}%"></i></i></span></button></li>`).join('')}</ol>`, N.length)}
      <details class="wd-det wd-formula"><summary><b>كيف ينحسب المؤشر؟</b></summary><p>${esc(I.formula.text)}</p><ul>${I.formula.parts.map(([, n, w, d]) => `<li><b>${esc(n)} (${nf.format(w)}٪)</b><small>${esc(d)}</small></li>`).join('')}</ul><p class="wd-note">${esc(I.formula.note)}</p></details>`;
    $('wfW').onchange = e => { st.f.who = e.target.value; paintImpact(); };
    $('wfS').onchange = e => { st.f.sec = e.target.value; paintImpact(); };
    $('wfF').onchange = e => { st.f.from = e.target.value; paintImpact(); };
    $('wfT').onchange = e => { st.f.to = e.target.value; paintImpact(); };
    $b.querySelector('.wd-g')?.addEventListener('click', e => {
      const ed = e.target.closest('[data-edge]'); if (!ed) return;
      const x = I.edges.find(y => y.id === ed.dataset.edge); if (!x) return;
      const A = I.nodes.find(n => n.id === x.a), B = I.nodes.find(n => n.id === x.b);
      const box = $('wdEdge'); box.hidden = false;
      box.innerHTML = `<b>${esc(A?.title || '')}</b> <em>${esc(x.typeName)}</em> <b>${esc(B?.title || '')}</b>
        <p>${x.documented ? 'رابط موثّق' : 'ارتباط مقترح'} · الثقة ${nf.format(x.conf)}٪</p>${x.note ? `<p>${esc(x.note)}</p>` : ''}${x.documented ? wsrc(x.sources) : '<p class="wd-note">مو دليل إن الأول سبب الثاني.</p>'}<button class="wd-x" aria-label="سكّر">✕</button>`;
      box.querySelector('.wd-x').onclick = () => { box.hidden = true; };
    });
  }
  function graphSvg(N, E) {
    const Wd = 400, Hh = 250, pad = 40;
    const ts = N.map(n => Date.parse(n.date || '2020-01-01')), t0 = Math.min(...ts), t1 = Math.max(...ts), span = Math.max(1, t1 - t0);
    const lanes = new Map(); let li = 0;
    const P = new Map(N.slice().sort((a, b) => (a.date || '').localeCompare(b.date || '')).map((n, i) => { const lane = n.sectors[0] || n.people[0]?.name || '—'; if (!lanes.has(lane)) lanes.set(lane, li++); const L = lanes.size; return [n.id, { x: pad + (N.length === 1 ? (Wd - 2 * pad) / 2 : (Date.parse(n.date || '2020-01-01') - t0) / span * (Wd - 2 * pad)), y: 0, lane: lanes.get(lane), n }]; }));
    const nl = Math.max(1, lanes.size); for (const p of P.values()) p.y = pad + 10 + (nl === 1 ? (Hh - 2 * pad) / 2 : p.lane / (nl - 1) * (Hh - 2 * pad - 20)) + ((p.x * 7) % 23) - 11;
    const r = n => 11 + n.score / 100 * 14;
    return `<div class="wd-gw"><svg class="wd-g" viewBox="0 0 ${Wd} ${Hh}" dir="ltr" role="img" aria-label="شبكة الأحداث">
      ${E.map(e => { const a = P.get(e.a), b = P.get(e.b); const mx = (a.x + b.x) / 2, my = Math.min(a.y, b.y) - 30; return `<path data-edge="${esc(e.id)}" class="${e.documented ? 'doc' : 'sug'}" d="M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}" style="stroke-width:${e.documented ? 2 + e.conf / 40 : 1.5}"><title>${esc(e.typeName)} · ثقة ${e.conf}٪</title></path><path data-edge="${esc(e.id)}" class="hit" d="M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}"></path>`; }).join('')}
      ${[...P.values()].map(({ x, y, n }) => `<g class="nd${st.sel?.t === 'e' && st.sel.id === n.id ? ' on' : ''}" data-ev="${esc(n.id)}" tabindex="0" role="button" aria-label="${esc(n.title)}"><circle cx="${x}" cy="${y}" r="${r(n)}" style="--h:${120 - n.score}"></circle><text x="${x}" y="${y + 4}" text-anchor="middle">${n.score}</text><text class="lb" x="${x}" y="${y + r(n) + 13}" text-anchor="middle">${esc(n.title.length > 16 ? n.title.slice(0, 15) + '…' : n.title)}</text></g>`).join('')}
      </svg></div><p class="wd-note">من اليسار (الأقدم) لليمين (الأحدث). اضغط على أي خط عشان تشوف دليله.</p>`;
  }
  // ---- الأماكن ----
  function paintPlacesTab() {
    const P = st.at ? st.at.places : st.places, secNames = meta.sectors;
    const missing = secNames.filter(s => !st.places.some(p => p.kind === 'hq' && p.sector === s));
    $b.innerHTML = `<div class="wd-head"><span class="wd-kick">أماكن المدينة</span><h2>${nf.format(P.length)} مكان موثّق</h2><p>المدينة تصميم رمزي خاص بالموقع، مو خريطة اللعبة. كل مكان انحط عليها له مصدر ومكتوب مين حطه.</p></div>
      ${P.length ? `<ul class="wd-list">${P.map(p => `<li><button data-pl="${esc(p.id)}"><i class="wd-k k-${esc(p.kind)}"></i><b>${esc(p.name)}</b><small>${esc(p.kindName)}${p.sector ? ' · ' + esc(p.sector) : ''} · خانة ${esc(p.lot)}${p.status === 'confirmed' ? '' : ' · غير مؤكد'}</small></button></li>`).join('')}</ul>` : none('للحين ما انحط أي مكان على المدينة. أول ما ليلى تضيف الأماكن بتطلع هني وعلى الخريطة.')}
      ${missing.length ? secBlock('مقرات ما توثّق مكانها', `<div class="wd-chips">${missing.map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div><p class="wd-note">ما نحط أي مقر على المدينة بدون مصدر.</p>`) : ''}`;
  }
  // ---- التفاصيل: حدث أو مكان ----
  async function paintSel() {
    const s = st.sel; if (!s) return paintTab();
    if (s.t === 'p') {
      const p = st.places.find(x => x.id === s.id);
      if (!p) { $b.innerHTML = none('هالمكان مو موجود.'); return; }
      const evs = (st.imp?.nodes || []).filter(n => n.place === p.id);
      $b.innerHTML = `<button class="wd-back" data-back>‹ رجوع</button><div class="wd-head"><span class="wd-kick"><i class="wd-k k-${esc(p.kind)}"></i> ${esc(p.kindName)}</span><h2>${esc(p.name)}</h2><p>${p.sector ? esc(p.sector) + ' · ' : ''}خانة ${esc(p.lot)} · ${p.status === 'confirmed' ? 'موثّق' : 'غير مؤكد'} · أضافه: ${esc(p.by || '')}</p></div>
        ${p.desc ? `<p class="wd-p">${esc(p.desc)}</p>` : ''}
        ${secBlock('المصادر', wsrc(p.sources))}
        ${p.since ? `<p class="wd-note">موجود من ${dLong(p.since)}${p.until ? ' لين ' + dLong(p.until) : ''}</p>` : '<p class="wd-note">ما نعرف من متى المكان موجود.</p>'}
        ${secBlock('أحداث في هالمكان', evs.length ? `<ul class="wd-list">${evs.map(e => `<li><button data-ev="${esc(e.id)}"><b>${esc(e.title)}</b><small>${date(e.date)} · تأثير ${e.score}</small></button></li>`).join('')}</ul>` : none('ما في أحداث مربوطة بهالمكان.'), evs.length)}`;
      return;
    }
    $b.innerHTML = '<div class="wd-sk"></div>';
    let e; try { e = await get('events/' + s.id); } catch { $b.innerHTML = `<button class="wd-back" data-back>‹ رجوع</button>${none('ما قدرنا نفتح الحدث.')}`; return; }
    if (st.sel !== s) return;
    const n = st.imp?.nodes.find(x => x.id === s.id), pl = n?.place ? st.places.find(p => p.id === n.place) : null;
    const out = (st.imp?.edges || []).filter(x => x.a === s.id), inc = (st.imp?.edges || []).filter(x => x.b === s.id);
    const T = id => st.imp?.nodes.find(x => x.id === id)?.title || '';
    $b.innerHTML = `<button class="wd-back" data-back>‹ رجوع</button>
      <div class="wd-head"><span class="wd-kick">حدث · ${date(e.date)}</span><h2>${esc(e.title)}</h2>${e.desc ? `<p>${esc(e.desc)}</p>` : ''}</div>
      <p class="wd-place">${pl ? `📍 <button data-pl="${esc(pl.id)}">${esc(pl.name)}</button> (خانة ${esc(pl.lot)})` : '📍 مكان الحدث غير موثّق'}</p>
      ${n ? `<div class="wd-imp"><div class="wd-big"><b>${n.score}</b><span>مؤشر التأثير</span></div><div class="wd-two"><div><b>${n.media}</b><span>الانتشار الإعلامي</span></div><div><b>${n.story}</b><span>الأثر الموثّق داخل القصة</span></div></div></div>
        <ul class="wd-parts">${st.imp.formula.parts.map(([k, nm, w]) => `<li><span>${esc(nm)} <small>${nf.format(w)}٪</small></span>${n.parts[k] === null ? '<em>ما في بيانات</em>' : `<i class="wd-bar"><i style="width:${n.parts[k]}%"></i></i><b>${n.parts[k]}</b>`}</li>`).join('')}</ul>
        <div class="wd-stats sm"><div><b>${nf.format(n.raw.clips)}</b><span>مقطع مربوط</span></div><div><b>${nf.format(n.raw.sources)}</b><span>مصدر مستقل</span></div><div><b>${nc.format(n.raw.views)}</b><span>مشاهدة</span></div><div><b>${n.raw.growth === null ? '—' : (n.raw.growth >= 0 ? '+' : '') + n.raw.growth + '٪'}</b><span>نمو المشاهدات${n.raw.growth === null ? ' (يحتاج قياس أيام)' : ` خلال ${nf.format(n.raw.growthDays)} يوم`}</span></div></div>
        ${secBlock('النشاط قبل الحدث وبعده', `<div class="wd-ba"><div><b>${nf.format(n.raw.before)}</b><span>مقطع ذكر أشخاصه في الأسبوع اللي قبله</span></div><div><b>${nf.format(n.raw.after)}</b><span>في الأسبوع اللي بعده</span></div></div>`)}
        ${secBlock('تغييرات موثّقة بعد الحدث (٣٠ يوم)', n.raw.changes.length ? `<ul class="wd-list">${n.raw.changes.map(c => `<li><div><b>${esc(c.name)}</b><small>${c.fromRank ? '«' + esc(c.fromRank) + '» ← ' : ''}«${esc(c.toRank || '')}» · ${date(c.date)}</small>${wsrc(c.sources)}</div></li>`).join('')}</ul><p class="wd-note">صارت بعد الحدث، وهذا مو دليل إن الحدث هو السبب.</p>` : none('ما في تغييرات مناصب موثّقة لأشخاصه بعده.'))}
        ${n.review?.note ? `<p class="wd-note">ملاحظة المراجعة: ${esc(n.review.note)}</p>` : ''}` : ''}
      ${secBlock('الشخصيات والقطاعات', `<div class="wd-chips">${e.people.map(p => `<a class="chip" href="${esc(p.url)}" data-go>${esc(p.name)}</a>`).join('')}${(e.sectors || []).map(x => `<span class="chip">${esc(x)}</span>`).join('')}</div>` || none('ما في أشخاص مربوطين.'))}
      ${secBlock('التطورات', out.length || inc.length ? `<ul class="wd-list">${inc.map(x => `<li><button data-ev="${esc(x.a)}"><b>⟵ ${esc(T(x.a))}</b><small>${esc(x.typeName)} هالحدث · ${x.documented ? 'موثّق' : 'مقترح'} · ثقة ${x.conf}٪</small></button></li>`).join('')}${out.map(x => `<li><button data-ev="${esc(x.b)}"><b>⟶ ${esc(T(x.b))}</b><small>${x.documented ? esc(x.typeName) : 'بعده بنفس الأشخاص'} · ثقة ${x.conf}٪</small></button></li>`).join('')}</ul>` : none('ما في روابط بأحداث ثانية.'))}
      ${secBlock('المقاطع والمصادر', e.items.length ? `<div class="wd-clips">${e.items.slice(0, 12).map(v => `<a href="${esc(v.url)}" data-go>${v.thumb ? `<img src="${esc(/^https:\/\/i\.ytimg/.test(v.thumb) ? ytq(v.thumb, 'mq') : v.thumb)}" alt="" loading="lazy">` : ''}<b>${esc(v.title)}</b><small>${esc(v.ch || '')}${v.t ? ' · ' + date(v.t) : ''}</small></a>`).join('')}</div>` : none('ما في مقاطع.'), e.items.length)}
      ${e.sources?.length ? wsrc(e.sources) : ''}
      <a class="btn ghost wide" href="/e/${esc(e.id)}" data-go>افتح صفحة الحدث كاملة</a>`;
  }
  function paintTab() {
    document.querySelectorAll('[data-wt]').forEach(b => b.setAttribute('aria-selected', b.dataset.wt === st.tab && !st.sel));
    if (st.sel) return paintSel();
    if (st.tab === 'time') return st.cmp ? paintCompare() : paintTimeTab();
    if (st.tab === 'impact') return paintImpact();
    return paintPlacesTab();
  }
  // ---- تحميل البيانات ----
  let reqN = 0;
  async function loadAt() {
    const n = ++reqN; st.at = null; if (st.tab === 'time' && !st.sel) paintTab();
    try { const a = await get(`world/at?d=${st.d}&s=${st.s}`); if (n !== reqN) return; st.at = a; } catch (e) { if (n === reqN) $b.innerHTML = `<div class="wd-warn">ما قدرنا نجيب حالة هالتاريخ. <button class="btn sm" id="wdRetry">حاول مرة ثانية</button></div>`; $('wdRetry') && ($('wdRetry').onclick = loadAt); return; }
    paintPlaces(); paintTime(); if (!st.sel || st.tab === 'time') paintTab();
    url();
  }
  function setDate(d) { if (d > today) d = today; if (d === st.d) return; st.d = d; loadAt(); }
  function select(s) {
    st.sel = s; url(); paintTime();
    if (s?.t === 'p') city?.focus(s.id);
    if (s?.t === 'e') { const n = st.imp?.nodes.find(x => x.id === s.id); const pl = n?.place && st.places.find(p => p.id === n.place); if (pl) city?.focus(pl.id); else city?.home(); if (n?.date && n.date !== st.d) { st.d = n.date; loadAt(); } }
    paintSel(); openSheet();
  }
  // الجوال: اللوحة تطلع من تحت
  const openSheet = () => { if (innerWidth < 900) { $('wdPanel').classList.add('up'); } };
  $('wdGrip').onclick = () => $('wdPanel').classList.toggle('up');
  // ---- الأحداث ----
  $('wd').addEventListener('click', e => {
    const ev = e.target.closest('[data-ev]'); if (ev) { e.preventDefault(); return select({ t: 'e', id: ev.dataset.ev }); }
    const pl = e.target.closest('[data-pl]'); if (pl) { e.preventDefault(); return select({ t: 'p', id: pl.dataset.pl }); }
    if (e.target.closest('[data-back]')) { st.sel = null; url(); paintTime(); paintTab(); city?.home(); return; }
    const t = e.target.closest('[data-wt]'); if (t) { st.tab = t.dataset.wt; st.sel = null; url(); paintTab(); openSheet(); return; }
    const mv = e.target.closest('[data-mv]'); if (mv) { const n = +mv.dataset.mv; return setDate(Math.abs(n) >= 30 ? addMonths(st.d, Math.round(n / 30)) : addDays(st.d, n)); }
    const sc = e.target.closest('[data-sc]'); if (sc) { st.s = sc.dataset.sc; paintTime(); return loadAt(); }
    const qb = e.target.closest('[data-q]'); if (qb) { quality = qb.dataset.q; cfg.quality = quality; LS.set('mt_world', cfg); document.querySelectorAll('[data-q]').forEach(b => b.setAttribute('aria-pressed', b === qb)); city?.setQuality(quality); return; }
  });
  $('wd').addEventListener('keydown', e => { const g = e.target.closest('.nd[data-ev]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select({ t: 'e', id: g.dataset.ev }); } });
  $('wdD').onchange = e => { if (e.target.value) setDate(e.target.value); };
  const doNow = () => { st.cmp = ''; setDate(today); paintTime(); paintTab(); };
  const doCmp = () => {
    if (st.cmp) { st.cmp = ''; url(); paintTime(); return paintTab(); }
    const c = prompt('قارن مع أي تاريخ؟ (مثال: ' + addMonths(st.d, -1) + ')', addMonths(st.d, -1));
    if (!c || !/^\d{4}-\d{2}-\d{2}$/.test(c.trim())) return;
    st.cmp = c.trim(); st.tab = 'time'; st.sel = null; url(); paintTime(); paintTab(); openSheet();
  };
  $('wd').addEventListener('click', e => { const a = e.target.closest('[data-act]'); if (!a) return; if (a.dataset.act === 'now') doNow(); else if (a.dataset.act === 'cmp') doCmp(); });
  $('wdLay').onclick = () => { const L = $('wdLayers'); L.hidden = !L.hidden; $('wdLay').setAttribute('aria-expanded', !L.hidden); };
  $('wdLayers').onchange = e => { const c = e.target.closest('[data-ly]'); if (!c) return; city?.setLayer(c.dataset.ly, c.checked); if (c.dataset.ly === 'grid') { cfg.grid = c.checked; LS.set('mt_world', cfg); } };
  $('wdTod').oninput = e => { city?.setCycle(false); $('wdCycle').textContent = '▶ شغّل دورة الليل والنهار'; city?.setTime(+e.target.value / 1440); paintTod(+e.target.value / 1440); };
  let cyc = false; $('wdCycle').onclick = () => { cyc = !cyc; city?.setCycle(cyc); $('wdCycle').textContent = cyc ? '⏸ وقّف الدورة' : '▶ شغّل دورة الليل والنهار'; };
  $('wdHome').onclick = () => city?.home();
  let topV = false; $('wdView').onclick = () => { topV = !topV; city?.setView(topV ? 'top' : '3d'); $('wdView').textContent = topV ? '◢' : '⬇︎'; $('wdView').setAttribute('aria-label', topV ? 'منظور مائل' : 'منظور علوي'); };
  $('wdMode') && ($('wdMode').onclick = () => { mode = mode === '3d' ? '2d' : '3d'; cfg.mode = mode; LS.set('mt_world', cfg); $('wdMode').textContent = mode === '3d' ? '2D' : '3D'; $('wdView').hidden = mode === '2d'; document.querySelector('.wd-q').hidden = document.querySelector('.wd-tod').hidden = mode === '2d'; mountCity(); });
  $('wdFs').onclick = async () => {
    const el = $('wd');
    if (document.fullscreenElement) return document.exitFullscreen();
    if (document.body.classList.contains('wd-full')) return document.body.classList.remove('wd-full');
    try { if (el.requestFullscreen) await el.requestFullscreen(); else throw 0; } catch { document.body.classList.add('wd-full'); }
  };
  // البحث عن مكان
  $('wdS').oninput = e => {
    const k = normAr(e.target.value.trim()), R = $('wdSR');
    if (!k) { R.hidden = true; return; }
    const L = st.places.filter(p => normAr(p.name + ' ' + p.sector + ' ' + p.kindName).includes(k) || p.lot.toLowerCase() === k.toLowerCase()).slice(0, 8);
    R.hidden = false; R.innerHTML = L.length ? L.map(p => `<button type="button" data-pl="${esc(p.id)}"><i class="wd-k k-${esc(p.kind)}"></i>${esc(p.name)}<small>${esc(p.kindName)} · ${esc(p.lot)}</small></button>`).join('') : `<p>${st.places.length ? 'ما لقينا مكان بهالاسم' : 'للحين ما انحطت أماكن على المدينة'}</p>`;
  };
  $('wdSF').onsubmit = e => { e.preventDefault(); $('wdSR').querySelector('[data-pl]')?.click(); };
  document.addEventListener('click', e => { if (!e.target.closest('#wdSF')) $('wdSR') && ($('wdSR').hidden = true); });
  // التشغيل
  paintTime(); paintTab();
  mountCity();
  get('world/impact').then(I => { st.imp = I; paintTime(); if (st.tab === 'impact' || st.sel?.t === 'e') paintTab(); if (st.sel?.t === 'e') select(st.sel); }).catch(() => { if (st.tab === 'impact') $b.innerHTML = '<div class="wd-warn">ما قدرنا نحسب مؤشر التأثير الحين.</div>'; });
  loadAt();
}
// ---------- الأدوات (FiveM، كيك، مولّد RP، كاشف التسريب) ----------
const TOOLS = [
  ['/tools/cut', '✂️', 'قص مقاطع البثوث', 'الصق رابط بث أو كلب من كيك، قص اللي تبيه لين ٣ دقايق ونزّله MP4'],
  ['/tools/fivem', '🖥️', 'فحص سيرفر FiveM', 'حالة أي سيرفر وكم لاعب داخله، وأكبر السيرفرات العربية'],
  ['/tools/kick', '📊', 'إحصائيات ستريمر كيك', 'المتابعين والبث الحين وآخر البثوث لأي قناة'],
  ['/tools/kick-live', '🔴', 'العرب اللي يبثون الحين', 'كل البثوث العربية في كيك مرتبة حسب اللعبة'],
  ['/tools/top', '🏆', 'ترتيب الستريمرز العرب', 'الأكثر مشاهدة وبثاً هالأسبوع، وأكثر الألعاب'],
  ['/tools/vs', '⚔️', 'قارن بين ستريمرين', 'مين أقوى بالأرقام؟ متابعين ومشاهدات وساعات بث'],
  ['/tools/rp', '🎭', 'مولّد شخصية RP', 'اسم وقصة ودور لشخصيتك الجاية'],
  ['/tools/leak', '🛡️', 'كاشف التسريب', 'هل إيميلك أو كلمة مرورك تسربت؟'],
  ['/tools/link', '🔗', 'فحص الروابط المشبوهة', 'افحص أي رابط قبل لا تفتحه'],
];
const tbar = cur => `<nav class="tl-bar" aria-label="الأدوات">${TOOLS.map(([u, e, n]) => `<a href="${u}" data-go${u === cur ? ' aria-current="page"' : ''}><span>${e}</span>${n}</a>`).join('')}</nav>`;
const tsrc = t => `<p class="tl-src">${t}</p>`;
const tIn = (id, ph, btn, val = '', type = 'text') => `<form class="tl-f" id="${id}F"><input id="${id}" type="${type}" placeholder="${ph}" value="${esc(val)}" autocomplete="off" autocapitalize="off" spellcheck="false" dir="ltr" required><button class="btn" type="submit">${btn}</button></form>`;
const tQ = () => new URLSearchParams(location.search).get('q') || '';
const tSetQ = q => { const u = new URL(location.href); u.searchParams.set('q', q); history.replaceState(null, '', u); };
const tBusy = el => { el.innerHTML = '<div class="tl-load"><i></i>نفحص…</div>'; };
const tErr = (el, e) => { el.innerHTML = `<div class="tl-err">⚠️ ${esc(e.message || 'صار خطأ')}</div>`; };
const tAgo = s => { if (!s) return ''; const d = new Date(String(s).replace(' ', 'T') + (/Z|[+-]\d\d:?\d\d$/.test(s) ? '' : 'Z')); const m = Math.max(0, Math.round((Date.now() - d) / 60e3)); return m < 1 ? 'أقل من دقيقة' : m < 60 ? `${nf.format(m)} دقيقة` : m < 1440 ? `${nf.format(Math.floor(m / 60))} ساعة و${nf.format(m % 60)} دقيقة` : `${nf.format(Math.floor(m / 1440))} يوم`; };

async function pageTools() {
  view.innerHTML = `<div class="wrap"><section class="sec">
    <span class="kicker">🧰 أدوات</span>
    ${head('أدوات البلدة', 'أدوات مجانية لكل لاعب وستريمر، وكل الأرقام حقيقية من مصدرها')}
    <div class="tl-hub">${TOOLS.map(([u, e, n, d]) => `<a class="tl-card" href="${u}" data-go><span class="tl-e">${e}</span><b>${n}</b><small>${d}</small><i>افتح ‹</i></a>`).join('')}</div>
    ${tsrc('المصادر: قائمة سيرفرات Cfx.re الرسمية، كيك، XposedOrNot، وPwned Passwords. ما نحفظ أي شي تكتبه في هالأدوات.')}
  </section></div>`;
}

// ===== 1) FiveM =====
async function pageToolFivem() {
  view.innerHTML = `<div class="wrap"><section class="sec">${tbar('/tools/fivem')}
    <span class="kicker">🖥️ FiveM</span>
    ${head('فحص سيرفر FiveM', 'اكتب كود السيرفر أو رابط الدخول، ونعطيك حالته الحين')}
    ${tIn('fmQ', 'cfx.re/join/xxxxxx أو الكود', 'افحص', tQ())}
    <p class="hint">الكود هو آخر ٦ حروف في رابط الدخول. تلقاه في F8 أو في ديسكورد السيرفر.</p>
    <div id="fmOut"></div>
  </section>
  <section class="sec">${head('أكبر السيرفرات العربية الحين', 'من قائمة Cfx.re الرسمية · تتحدث كل ربع ساعة')}<div id="fmTop"><div class="tl-load"><i></i>نجيب القائمة…</div></div></section></div>`;
  const out = $('fmOut');
  const show = async q => {
    tSetQ(q); tBusy(out);
    try {
      const { server: s, at } = await get('tools/fivem?q=' + encodeURIComponent(q));
      const pct = s.max ? Math.min(100, Math.round(s.clients / s.max * 100)) : 0;
      out.innerHTML = `<article class="tl-res fade">
        <div class="tl-hd">${s.icon ? `<img src="${esc(s.icon)}" alt="" referrerpolicy="no-referrer">` : '<span class="tl-ph">🖥️</span>'}
          <div><h3>${esc(s.name || s.host)}</h3><span class="tl-st ${s.online ? 'on' : 'off'}"><i></i>${s.online ? 'شغّال الحين' : 'ما ظهر في القائمة من فترة'}</span> <span class="chip">${esc(s.game)}</span>${s.locale ? ` <span class="chip" dir="ltr">${esc(s.locale)}</span>` : ''}</div></div>
        ${s.desc ? `<p class="tl-d">${esc(s.desc)}</p>` : ''}
        <div class="tl-num"><div><b>${nf.format(s.clients)}</b><span>لاعب الحين</span></div><div><b>${nf.format(s.max)}</b><span>أقصى عدد</span></div>${s.peak ? `<div><b>${nf.format(s.peak)}</b><span>أعلى عدد (من السيرفر)</span></div>` : ''}<div><b>${nf.format(s.upvotes)}</b><span>نقاط الترقية</span></div></div>
        <div class="tl-meter" role="img" aria-label="امتلاء السيرفر ${pct}%"><i style="width:${pct}%"></i></div><p class="hint">امتلاء السيرفر: ${pct}%</p>
        ${s.tags.length ? `<div class="tl-tags">${s.tags.map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : ''}
        <div class="tl-act"><a class="btn" href="${esc(s.join)}" target="_blank" rel="noopener">ادخل السيرفر</a>${s.discord ? `<a class="btn ghost" href="${esc(s.discord)}" target="_blank" rel="noopener nofollow">ديسكورد السيرفر</a>` : ''}<button class="btn ghost" type="button" id="fmCopy">انسخ رابط الفحص</button>${fmBtn(s.code, s.name || s.host)}</div>
        <div id="fmHist"><div class="tl-load"><i></i>نجيب سجل السيرفر…</div></div>
        ${tsrc(`المصدر: قائمة Cfx.re الرسمية · وقت الفحص ${esc(new Date(at).toLocaleTimeString('ar', { hour: 'numeric', minute: '2-digit' }))}${s.resources ? ` · ${nf.format(s.resources)} مود شغّال` : ''}`)}
      </article>`;
      $('fmCopy').onclick = async () => { try { await navigator.clipboard.writeText(location.href); toast('انسخ الرابط ✔'); } catch {} };
      fmHistInto($('fmHist'), s.code);
    } catch (e) { tErr(out, e); }
  };
  $('fmQF').onsubmit = e => { e.preventDefault(); show($('fmQ').value.trim()); };
  if (tQ()) show(tQ());
  try {
    const d = await get('tools/fivem-arab'), el = $('fmTop');
    if (!el) return;
    const mv = s => s.prevRank == null ? '' : s.prevRank === 0 ? '<i class="rk new">جديد</i>' : s.prevRank > s.rank ? `<i class="rk up">▲${nf.format(s.prevRank - s.rank)}</i>` : s.prevRank < s.rank ? `<i class="rk dn">▼${nf.format(s.rank - s.prevRank)}</i>` : '<i class="rk eq">–</i>';
    const mlist = (a, up) => a.length ? `<ul class="tl-ul">${a.map(x => `<li><button type="button" class="lnk" data-fm="${esc(x.code)}">${esc(x.name)}</button> <b class="${up ? 'upc' : 'dnc'}">${up ? '+' : ''}${nf.format(x.diff)}</b> <small>(${nf.format(x.ago)} ← ${nf.format(x.now)})</small></li>`).join('')}</ul>` : '<p class="hint">ما في تغيير كبير</p>';
    el.innerHTML = d.servers.length ? `<div class="sc-sum"><div><b>${nf.format(d.totalServers)}</b><span>سيرفر عربي شغّال</span></div><div><b>${nf.format(d.totalPlayers)}</b><span>لاعب عربي الحين</span></div></div>
      ${d.up?.length || d.down?.length ? `<div class="tl-two sm"><div class="tl-box"><b>📈 طالعين اليوم</b><small class="hint">مقارنة بنفس الساعة أمس</small>${mlist(d.up, true)}</div><div class="tl-box"><b>📉 نازلين اليوم</b><small class="hint">مقارنة بنفس الساعة أمس</small>${mlist(d.down, false)}</div></div>` : ''}
      ${d.hasPrev ? '' : '<p class="hint">الأسهم (طالع ونازل في الترتيب) تطلع بعد ما نكمل ٢٤ ساعة تسجيل.</p>'}
      <ol class="tl-list">${d.servers.map((s, i) => `<li><button type="button" data-fm="${esc(s.code)}"><em>${nf.format(i + 1)}${mv(s)}</em>${s.icon ? `<img src="${esc(s.icon)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="tl-ph">🖥️</span>'}<span><b>${esc(s.name)}</b><small>${esc(s.game)} · <span dir="ltr">${esc(s.code)}</span></small></span><strong>${nf.format(s.clients)}<small>/${nf.format(s.max)}</small></strong></button></li>`).join('')}</ol>
      ${tsrc('السيرفر يعتبر عربي إذا لغته عربية أو اسمه بالعربي · آخر تحديث: ' + esc(tAgo(d.at)) + ' مضت')}`
      : `<div class="empty">القائمة للحين ما تجهّزت، ارجع بعد دقايق.</div>`;
    el.querySelectorAll('[data-fm]').forEach(b => b.onclick = () => { $('fmQ').value = b.dataset.fm; show(b.dataset.fm); scrollTo({ top: 0, behavior: 'smooth' }); });
  } catch (e) { const el = $('fmTop'); if (el) tErr(el, e); }
}

// ===== 2) إحصائيات ستريمر كيك =====
async function pageToolKick() {
  view.innerHTML = `<div class="wrap"><section class="sec">${tbar('/tools/kick')}
    <span class="kicker">📊 كيك</span>
    ${head('إحصائيات ستريمر كيك', 'اكتب اسم أي قناة في كيك، ونجيب أرقامها من كيك مباشرة')}
    ${tIn('ksQ', 'اسم القناة أو kick.com/...', 'اعرض', tQ())}
    <div id="ksOut"></div>
  </section></div>`;
  const out = $('ksOut');
  const show = async q => {
    tSetQ(q); tBusy(out);
    try {
      const d = await get('tools/kick?q=' + encodeURIComponent(q)), c = d.channel, s = d.streams;
      const soc = { instagram: ['إنستقرام', 'https://instagram.com/'], twitter: ['إكس', 'https://x.com/'], youtube: ['يوتيوب', 'https://youtube.com/'], tiktok: ['تيك توك', 'https://tiktok.com/@'] };
      out.innerHTML = `<article class="tl-res fade">
        <div class="tl-hd">${c.pic ? `<img class="rnd" src="${esc(c.pic)}" alt="" referrerpolicy="no-referrer">` : '<span class="tl-ph">👤</span>'}
          <div><h3>${esc(c.name)}${c.verified ? ' <span title="موثّق" class="tl-v">✔</span>' : ''}</h3><span class="tl-st ${c.live ? 'on' : 'off'}"><i></i>${c.live ? 'يبث الحين' : 'مو متصل الحين'}</span>${d.mystery ? ` <a class="chip gold" href="${esc(d.mystery.page)}" data-go>من ستريمرز ميستري${d.mystery.rank ? ' · ' + esc(d.mystery.rank) : ''}</a>` : ''}</div></div>
        ${c.bio ? `<p class="tl-d">${esc(c.bio)}</p>` : ''}
        ${c.live ? `<div class="tl-live"><b>${esc(c.live.title)}</b><span>👁 ${nf.format(c.live.viewers)} يشاهدون · ${esc(c.live.category)} · صار له ${esc(tAgo(c.live.since))}</span><button class="btn" type="button" data-kick="${esc(c.slug)}" data-kname="${esc(c.name)}">▶ شاهد البث هنا</button></div>` : ''}
        <div class="tl-num"><div><b>${nf.format(c.followers)}</b><span>متابع</span></div><div><b>${nf.format(s.count)}</b><span>بث محفوظ في كيك</span></div><div><b>${nf.format(s.hours)}</b><span>ساعة بث (المحفوظة)</span></div><div><b>${nf.format(s.avgHours)}</b><span>معدل البث بالساعات</span></div>${s.mt ? `<div><b>${nf.format(s.mt)}</b><span>بث ميستري منها</span></div>` : ''}</div>
        ${(() => { const cells = Array.from({ length: 7 }, () => Array(24).fill(0)); let n = 0;
          for (const [st, du] of d.sched || []) { let t = Date.parse(String(st).replace(' ', 'T') + (/Z|[+-]\d\d:?\d\d$/.test(st) ? '' : 'Z')); if (!t) continue; n++; const end = t + du * 1000; for (; t < end; t += 3600e3) { const x = new Date(t); cells[tDay(x)][x.getHours()]++; } }
          if (n < 3) return '';
          const flat = cells.flatMap((r, dd) => r.map((v, h) => ({ dd, h, v }))).sort((a, b) => b.v - a.v);
          const dayT = cells.map((r, i) => [i, r.reduce((a, b) => a + b, 0)]).sort((a, b) => b[1] - a[1]);
          return `<h4 class="tl-h4">🗓️ متى يبث عادة؟</h4>${tHeat(cells.map(r => r.map(v => v || null)), 'مرة بث في هالساعة')}
            <p class="hint">من آخر ${nf.format(n)} بث محفوظ · أكثر أيامه: <b>${dayT.slice(0, 3).filter(x => x[1]).map(x => T_DAYS[x[0]]).join('، ')}</b> · أكثر ساعة: <b>${tHr(flat[0].h)}</b></p>`; })()}
        ${s.topCategories.length ? `<h4 class="tl-h4">أكثر شي يبثه</h4><div class="tl-tags">${s.topCategories.map(x => `<span class="chip">${esc(x.name)} · ${nf.format(x.count)}</span>`).join('')}</div>` : ''}
        ${s.list.length ? `<h4 class="tl-h4">آخر البثوث</h4><ul class="tl-vods">${s.list.map(v => `<li><b>${esc(v.title || 'بدون عنوان')}</b><small>${v.date ? esc(date(v.date.replace(' ', 'T') + 'Z')) : ''}${v.duration ? ' · ' + dur(v.duration) : ''}${v.views ? ' · ' + nf.format(v.views) + ' مشاهدة' : ''}${v.category ? ' · ' + esc(v.category) : ''}</small></li>`).join('')}</ul>` : '<p class="hint">ما عنده بثوث محفوظة في كيك.</p>'}
        ${Object.keys(c.social).length ? `<div class="tl-act">${Object.entries(c.social).filter(([k]) => soc[k]).map(([k, v]) => `<a class="btn ghost" href="${soc[k][1]}${encodeURIComponent(v.replace(/^.*\//, ''))}" target="_blank" rel="noopener nofollow">${soc[k][0]}</a>`).join('')}<a class="btn ghost" href="https://kick.com/${esc(c.slug)}" target="_blank" rel="noopener">قناته في كيك</a></div>` : `<div class="tl-act"><a class="btn ghost" href="https://kick.com/${esc(c.slug)}" target="_blank" rel="noopener">قناته في كيك</a></div>`}
        ${tsrc('المصدر: كيك مباشرة · الأرقام تتحدث كل ٣ دقايق · ساعات البث محسوبة من البثوث المحفوظة في قناته بس')}
      </article>`;
    } catch (e) { tErr(out, e); }
  };
  $('ksQF').onsubmit = e => { e.preventDefault(); show($('ksQ').value.trim()); };
  if (tQ()) show(tQ());
}

// ===== 3) العرب اللي يبثون الحين =====
async function pageToolKickLive() {
  view.innerHTML = `<div class="wrap"><section class="sec">${tbar('/tools/kick-live')}
    <span class="kicker"><i class="ldot"></i> مباشر</span>
    ${head('العرب اللي يبثون الحين في كيك', 'كل البثوث اللي لغتها عربية، مرتبة حسب اللعبة · تتحدث كل ١٠ دقايق')}
    <div id="klOut"><div class="tl-load"><i></i>نجيب البثوث من كيك…</div></div>
  </section></div>`;
  const out = $('klOut');
  let d; try { d = await get('tools/kick-arab'); } catch (e) { return tErr(out, e); }
  if (!d.items.length) { out.innerHTML = `<div class="empty">${esc(d.error || 'ما في بثوث عربية الحين')}</div>`; return; }
  const cats = {}; for (const x of d.items) (cats[x.category] ||= []).push(x);
  const order = Object.entries(cats).sort((a, b) => b[1].reduce((n, x) => n + x.viewers, 0) - a[1].reduce((n, x) => n + x.viewers, 0));
  let cur = '';
  const draw = () => {
    const list = cur ? cats[cur] : d.items;
    out.innerHTML = `<div class="sc-sum"><div><b>${nf.format(d.total)}</b><span>بث عربي الحين</span></div><div><b>${nf.format(d.viewers)}</b><span>مشاهد</span></div><div><b>${nf.format(order.length)}</b><span>لعبة وتصنيف</span></div></div>
      <div class="tl-cats"><button type="button" data-c=""${cur ? '' : ' aria-pressed="true"'}>الكل</button>${order.slice(0, 20).map(([k, v]) => `<button type="button" data-c="${esc(k)}"${cur === k ? ' aria-pressed="true"' : ''}>${esc(k)} <small>${nf.format(v.length)}</small></button>`).join('')}</div>
      <ol class="tl-list">${list.slice(0, 100).map((x, i) => `<li><button type="button" data-kick="${esc(x.slug)}" data-kname="${esc(x.name)}"><em>${nf.format(i + 1)}</em>${x.pic ? `<img class="rnd" src="${esc(x.pic)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="tl-ph">👤</span>'}<span><b>${esc(x.name)}</b><small>${esc(x.title)}</small><small>${esc(x.category)} · صار له ${esc(tAgo(x.since))}</small></span><strong><i class="ldot"></i>${nf.format(x.viewers)}</strong></button></li>`).join('')}</ol>
      ${tsrc('المصدر: كيك مباشرة (البثوث اللي لغتها عربية) · آخر تحديث: ' + esc(tAgo(d.at)) + ' مضت')}`;
    out.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { cur = b.dataset.c; draw(); });
  };
  draw();
}

// ===== 4) مولّد شخصية RP =====
const RPD = {
  m: ['فهد', 'سلطان', 'خالد', 'ناصر', 'بدر', 'تركي', 'راشد', 'منصور', 'سعود', 'ماجد', 'فيصل', 'نايف', 'عبدالعزيز', 'مشعل', 'زياد', 'هزاع', 'حمدان', 'عيسى', 'يوسف', 'مازن', 'جاسم', 'حمد', 'سيف', 'غانم', 'وليد', 'عمر', 'طلال', 'نواف', 'راكان', 'مبارك'],
  f: ['نورة', 'سارة', 'ريم', 'هند', 'لطيفة', 'مها', 'العنود', 'شوق', 'دانة', 'جواهر', 'منيرة', 'حصة', 'روان', 'غلا', 'ليان', 'مريم', 'عائشة', 'شهد', 'لمى', 'أسيل'],
  fam: ['الشمري', 'العتيبي', 'الحربي', 'المطيري', 'القحطاني', 'الدوسري', 'الزهراني', 'الكعبي', 'المنصوري', 'الظاهري', 'النعيمي', 'الهاجري', 'العجمي', 'الرشيدي', 'السبيعي', 'البلوشي', 'الكندي', 'المري', 'الشحي', 'العنزي'],
  nick: ['الذيب', 'أبو قلب', 'الصقر', 'الهادي', 'الثعلب', 'أبو نظارة', 'المهندس', 'الشبح', 'الأستاذ', 'الكابتن', 'أبو ضحكة', 'الجوكر', 'السكران من النوم', 'العم', 'ولد الحارة'],
  job: [['شرطي', 'law'], ['محقق جنائي', 'law'], ['مسعف', 'ems'], ['دكتور طوارئ', 'ems'], ['ميكانيكي', 'civ'], ['سواق تاكسي', 'civ'], ['صاحب مطعم', 'civ'], ['محامي', 'civ'], ['صحفي', 'civ'], ['تاجر سيارات', 'civ'], ['عضو عصابة', 'crime'], ['مهرّب', 'crime'], ['هاكر', 'crime'], ['زعيم عصابة صغيرة', 'crime'], ['حارس شخصي', 'civ'], ['مذيع راديو', 'civ'], ['مزارع', 'civ'], ['رجل أعمال', 'civ']],
  from: ['من حي شعبي في جنوب المدينة', 'من عائلة غنية ضاعت فلوسها', 'جاي من مدينة ثانية يدوّر بداية جديدة', 'تربّى عند جدته بعد ما فقد أهله', 'كان رياضي مشهور وتعوّر', 'طلع من الجيش بعد سنين', 'هارب من ديون قديمة', 'ولد صاحب أشهر ورشة في المدينة', 'كان يشتغل في الميناء من صغره', 'درس برّا ورجع بأفكار جديدة'],
  trait: ['هادي ويسمع أكثر ما يتكلم', 'عصبي بس قلبه طيب', 'يضحّك أي أحد', 'دقيق ويلاحظ كل شي', 'كريم زيادة عن اللزوم', 'ما يثق بأحد بسهولة', 'يحب المخاطرة', 'وفي لربعه للآخر', 'يحب السوالف والهياط', 'مرتب ويكره الفوضى', 'يعرف الكل في المدينة', 'عنيد وما يتراجع'],
  goal: ['يفتح بزنس خاص فيه', 'يوصل لأعلى رتبة في قطاعه', 'ينتقم من اللي خانه', 'يجمع فلوس ويرجع لأهله', 'يصير أشهر اسم في المدينة', 'يكشف سر قديم عن عائلته', 'يحمي حارته من العصابات', 'يبني عائلة ويستقر', 'يسدد ديونه قبل لا يلحقونه', 'يثبت إنه يستاهل فرصة ثانية'],
  weak: ['يخاف من المرتفعات', 'ما يقدر يقول لا لربعه', 'يحب القمار', 'ينسى كل شي', 'يتكلم زيادة لما يتوتر', 'يثق بالناس بسرعة', 'ما يعرف يسوق زين', 'يغار بسرعة', 'ما ينام الليل', 'يكره الشرطة من قلب'],
  quirk: ['دايم لابس نفس الجاكيت', 'يشرب قهوة بكل وقت', 'عنده قطو اسمه سلطان', 'يجمع ساعات قديمة', 'يغني وهو يسوق', 'ما يطلع إلا بنظارة شمسية', 'يكتب مذكراته كل ليلة', 'يعطي كل أحد لقب', 'يحب السيارات الكلاسيكية', 'يحفظ أرقام لوحات السيارات'],
};
const RPC = { law: '🚓 أمن', ems: '🚑 صحة', civ: '🏙️ مدني', crime: '🕶️ عالم الجريمة' };
function pageToolRp() {
  const pick = a => a[Math.floor((crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32) * a.length)];
  let g = 'm', lock = {}, ch = {};
  const roll = () => {
    const next = {
      name: `${pick(RPD[g])} ${pick(RPD.fam)}`, nick: pick(RPD.nick), age: 19 + Math.floor(Math.random() * 30), job: pick(RPD.job),
      from: pick(RPD.from), trait: pick(RPD.trait), goal: pick(RPD.goal), weak: pick(RPD.weak), quirk: pick(RPD.quirk),
    };
    for (const k in next) if (!lock[k] || ch[k] === undefined) ch[k] = next[k];
  };
  const row = (k, label, v) => `<div class="rp-r"><span>${label}</span><b>${esc(v)}</b><button type="button" data-lock="${k}" aria-pressed="${!!lock[k]}" title="ثبّت">${lock[k] ? '🔒' : '🔓'}</button></div>`;
  const text = () => `${ch.name} «${ch.nick}» · ${ch.age} سنة\nالدور: ${ch.job[0]}\nالخلفية: ${ch.from}\nشخصيته: ${ch.trait}\nهدفه: ${ch.goal}\nنقطة ضعفه: ${ch.weak}\nشي يميّزه: ${ch.quirk}`;
  const draw = () => {
    $('rpOut').innerHTML = `<article class="tl-res rp fade"><div class="rp-top"><span class="chip">${RPC[ch.job[1]]}</span><h3>${esc(ch.name)}</h3><p>«${esc(ch.nick)}» · ${nf.format(ch.age)} سنة</p></div>
      ${row('job', 'الدور', ch.job[0])}${row('from', 'الخلفية', ch.from)}${row('trait', 'شخصيته', ch.trait)}${row('goal', 'هدفه', ch.goal)}${row('weak', 'نقطة ضعفه', ch.weak)}${row('quirk', 'شي يميّزه', ch.quirk)}
      <p class="rp-story">${esc(ch.name.split(' ')[0])} ${esc(ch.from)}. ${esc(ch.trait)}، وكل أحد يناديه «${esc(ch.nick)}». يشتغل ${esc(ch.job[0])}، وحلمه ${esc(ch.goal)}. بس عنده مشكلة: ${esc(ch.weak)}. وأكثر شي يعرفونه فيه إنه ${esc(ch.quirk)}.</p></article>`;
    $('rpOut').querySelectorAll('[data-lock]').forEach(b => b.onclick = () => { lock[b.dataset.lock] = !lock[b.dataset.lock]; draw(); });
  };
  view.innerHTML = `<div class="wrap"><section class="sec">${tbar('/tools/rp')}
    <span class="kicker">🎭 RP</span>
    ${head('مولّد شخصية RP', 'محتار وش تلعب في السيرفر؟ ولّد شخصية كاملة بضغطة، وثبّت اللي يعجبك وغيّر الباقي')}
    <div class="tl-cats"><button type="button" data-g="m" aria-pressed="true">شخصية رجّال</button><button type="button" data-g="f">شخصية بنت</button></div>
    <div id="rpOut"></div>
    <div class="tl-act"><button class="btn" type="button" id="rpGo">🎲 ولّد غيرها</button><button class="btn ghost" type="button" id="rpCopy">انسخ الشخصية</button></div>
    ${tsrc('هالأداة تولّد شخصيات خيالية عشوائية للعب الأدوار. أي تشابه مع شخصيات حقيقية في أي سيرفر صدفة.')}
  </section></div>`;
  roll(); draw();
  $('rpGo').onclick = () => { roll(); draw(); };
  $('rpCopy').onclick = async () => { try { await navigator.clipboard.writeText(text() + '\n\nمن مولّد الشخصيات في ' + location.origin + '/tools/rp'); toast('انسخت الشخصية ✔'); } catch { toast('ما قدرت أنسخ'); } };
  view.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { g = b.dataset.g; view.querySelectorAll('[data-g]').forEach(x => x.setAttribute('aria-pressed', x === b)); lock = {}; roll(); draw(); });
}

// ===== 5) كاشف التسريب =====
const LEAK_AR = { 'Email addresses': 'الإيميل', Passwords: 'كلمات المرور', Names: 'الأسماء', Usernames: 'أسماء المستخدمين', 'Phone numbers': 'أرقام الجوال', 'Physical addresses': 'العناوين', 'IP addresses': 'عناوين IP', 'Dates of birth': 'تواريخ الميلاد', Genders: 'الجنس', 'Geographic locations': 'المواقع', 'Government issued IDs': 'أرقام الهويات', 'Credit card details': 'بيانات البطاقات', 'Partial credit card data': 'جزء من بيانات البطاقات', 'Social media profiles': 'حسابات التواصل', 'Job titles': 'المسميات الوظيفية', Employers: 'جهات العمل', 'Device information': 'معلومات الجهاز', Purchases: 'المشتريات', 'Auth tokens': 'رموز الدخول', 'Private messages': 'الرسائل الخاصة', 'Security questions and answers': 'أسئلة الأمان' };
const LEAK_PW = { plaintext: 'كلمات المرور مكشوفة بدون تشفير', easytocrack: 'كلمات المرور مشفرة بطريقة ضعيفة', hardtocrack: 'كلمات المرور مشفرة بطريقة قوية', unknown: '' };
function pageToolLeak() {
  view.innerHTML = `<div class="wrap"><section class="sec">${tbar('/tools/leak')}
    <span class="kicker">🛡️ حماية</span>
    ${head('كاشف التسريب', 'تأكد إذا إيميلك أو كلمة مرورك ظهرت في تسريبات معروفة')}
    <div class="tl-two">
      <div class="tl-box"><h3>📧 افحص إيميلك</h3>${tIn('lkE', 'name@example.com', 'افحص', '', 'email')}<div id="lkEOut"></div>
        ${tsrc('الفحص من قاعدة XposedOrNot المجانية. ما نحفظ إيميلك ولا نسجله.')}</div>
      <div class="tl-box"><h3>🔑 افحص كلمة مرور</h3><form class="tl-f" id="lkPF"><input id="lkP" type="password" placeholder="اكتب كلمة المرور" autocomplete="off" required><button class="btn" type="submit">افحص</button></form><div id="lkPOut"></div>
        ${tsrc('كلمة المرور ما تطلع من جوالك أبد: جوالك يحوّلها لرمز مشفر، ويرسل أول ٥ حروف منه بس (طريقة Pwned Passwords)، والمقارنة تصير عندك.')}</div>
    </div>
    <div class="tl-tips"><h3>إذا طلع إيميلك مسرّب</h3><ol>
      <li>غيّر كلمة المرور في المواقع اللي ذكرناها، وفي أي موقع ثاني تستخدم فيه نفس الكلمة.</li>
      <li>فعّل التحقق بخطوتين (رمز يجيك على الجوال أو تطبيق المصادقة) في الإيميل وحساباتك المهمة.</li>
      <li>استخدم كلمة مرور مختلفة لكل موقع، وخلّ مدير كلمات المرور يحفظها لك.</li>
      <li>انتبه للرسائل اللي تطلب منك تدخل بياناتك أو ترسل رمز، حتى لو شكلها رسمي.</li>
    </ol></div>
  </section></div>`;
  $('lkEF').onsubmit = async e => {
    e.preventDefault(); const out = $('lkEOut'); tBusy(out);
    try {
      const d = await get('tools/breach?email=' + encodeURIComponent($('lkE').value.trim()));
      if (!d.found) { out.innerHTML = `<div class="tl-ok">✅ ما لقينا إيميلك في أي تسريب معروف عندهم. هذا ما يعني إنه مستحيل يكون تسرب، بس ما ظهر في التسريبات المسجلة.</div>`; return; }
      const types = {}; for (const b of d.breaches) for (const t of b.data) types[t] = (types[t] || 0) + 1;
      out.innerHTML = `<div class="tl-bad">⚠️ إيميلك ظهر في <b>${nf.format(d.breaches.length)}</b> تسريب</div>
        <div class="tl-tags">${Object.entries(types).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([t, n]) => `<span class="chip">${esc(LEAK_AR[t] || t)} · ${nf.format(n)}</span>`).join('')}</div>
        <ul class="tl-vods">${d.breaches.slice(0, 50).map(b => `<li><b>${esc(b.name)}${b.domain ? ` <small dir="ltr">${esc(b.domain)}</small>` : ''}</b><small>${b.year ? 'سنة ' + esc(b.year) + ' · ' : ''}${b.records ? nf.format(b.records) + ' حساب · ' : ''}${b.data.slice(0, 6).map(t => esc(LEAK_AR[t] || t)).join('، ')}${LEAK_PW[b.password] ? ' · ' + LEAK_PW[b.password] : ''}</small></li>`).join('')}</ul>
        ${d.breaches.length > 50 ? `<p class="hint">وفي ${nf.format(d.breaches.length - 50)} تسريب ثاني.</p>` : ''}`;
    } catch (er) { tErr(out, er); }
  };
  $('lkPF').onsubmit = async e => {
    e.preventDefault(); const out = $('lkPOut'), pw = $('lkP').value; tBusy(out);
    try {
      const h = [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(pw)))].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
      $('lkP').value = '';
      const { text } = await get('tools/pwned/' + h.slice(0, 5));
      const line = text.split('\n').find(l => l.split(':')[0].trim() === h.slice(5));
      const n = line ? +line.split(':')[1] : 0;
      out.innerHTML = n ? `<div class="tl-bad">⚠️ هالكلمة ظهرت <b>${nf.format(n)}</b> مرة في تسريبات. لا تستخدمها أبد، وغيّرها في أي حساب هي فيه.</div>`
        : `<div class="tl-ok">✅ هالكلمة ما ظهرت في التسريبات المعروفة. بس تأكد إنها طويلة ومو مستخدمة في أكثر من موقع.</div>`;
    } catch (er) { tErr(out, er); }
  };
}

// ===== 6) مقارنة ستريمرين =====
async function pageToolVs() {
  const q = new URLSearchParams(location.search);
  view.innerHTML = `<div class="wrap"><section class="sec">${tbar('/tools/vs')}
    <span class="kicker">⚔️ مقارنة</span>
    ${head('قارن بين ستريمرين', 'اكتب اسمين من كيك، ونقارن بينهم بالأرقام من كيك مباشرة')}
    <form class="vs-f" id="vsF"><input id="vsA" placeholder="الستريمر الأول" value="${esc(q.get('a') || '')}" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" required><span class="vs-x">ضد</span><input id="vsB" placeholder="الستريمر الثاني" value="${esc(q.get('b') || '')}" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" required><button class="btn" type="submit">قارن</button></form>
    <div id="vsOut"></div>
  </section></div>`;
  const out = $('vsOut');
  const run = async (a, b) => {
    const u = new URL(location.href); u.searchParams.set('a', a); u.searchParams.set('b', b); history.replaceState(null, '', u);
    tBusy(out);
    let A, B;
    try { [A, B] = await Promise.all([get('tools/kick?q=' + encodeURIComponent(a)), get('tools/kick?q=' + encodeURIComponent(b))]); }
    catch (e) { return tErr(out, e); }
    if (A.channel.slug === B.channel.slug) return tErr(out, new Error('اكتب ستريمرين مختلفين'));
    const rows = [
      ['المتابعين', A.channel.followers, B.channel.followers],
      ['يشاهدونه الحين', A.channel.live ? A.channel.live.viewers : 0, B.channel.live ? B.channel.live.viewers : 0],
      ['بثوث محفوظة في كيك', A.streams.count, B.streams.count],
      ['ساعات البث (المحفوظة)', A.streams.hours, B.streams.hours],
      ['معدل البث بالساعات', A.streams.avgHours, B.streams.avgHours],
      ['معدل المشاهدات لكل بث', avgV(A), avgV(B)],
      ['أعلى بث مشاهدة', maxV(A), maxV(B)],
      ['بثوث ميستري', A.streams.mt, B.streams.mt],
    ];
    let wa = 0, wb = 0;
    for (const [, x, y] of rows) { if (x > y) wa++; else if (y > x) wb++; }
    const side = (d, win) => `<div class="vs-p${win ? ' win' : ''}">${d.channel.pic ? `<img class="rnd" src="${esc(d.channel.pic)}" alt="" referrerpolicy="no-referrer">` : '<span class="tl-ph">👤</span>'}<b>${esc(d.channel.name)}${d.channel.verified ? ' <span class="tl-v">✔</span>' : ''}</b><span class="tl-st ${d.channel.live ? 'on' : 'off'}"><i></i>${d.channel.live ? 'يبث الحين' : 'مو متصل'}</span>${d.mystery ? `<small class="chip gold">ميستري${d.mystery.rank ? ' · ' + esc(d.mystery.rank) : ''}</small>` : ''}</div>`;
    out.innerHTML = `<article class="tl-res fade">
      <div class="vs-top">${side(A, wa > wb)}<div class="vs-sc"><b>${nf.format(wa)}</b><span>-</span><b>${nf.format(wb)}</b><small>${wa === wb ? 'تعادل' : 'فاز ' + esc((wa > wb ? A : B).channel.name)}</small></div>${side(B, wb > wa)}</div>
      <div class="vs-rows">${rows.map(([l, x, y]) => { const t = (x + y) || 1; return `<div class="vs-r"><div class="vs-n${x > y ? ' w' : ''}">${nf.format(x)}</div><div class="vs-m"><span>${l}</span><div class="vs-bar"><i style="width:${Math.round(x / t * 100)}%"></i><i style="width:${Math.round(y / t * 100)}%"></i></div></div><div class="vs-n${y > x ? ' w' : ''}">${nf.format(y)}</div></div>`; }).join('')}</div>
      <div class="tl-act"><button class="btn ghost" type="button" id="vsCopy">انسخ رابط المقارنة</button><a class="btn ghost" href="/tools/kick?q=${esc(A.channel.slug)}" data-go>تفاصيل ${esc(A.channel.name)}</a><a class="btn ghost" href="/tools/kick?q=${esc(B.channel.slug)}" data-go>تفاصيل ${esc(B.channel.name)}</a></div>
      ${tsrc('المصدر: كيك مباشرة · أرقام البثوث محسوبة من آخر البثوث المحفوظة في كل قناة (لين ٣٠ بث) · «فاز» يعني عنده أرقام أعلى في عدد أكثر من البنود، مو حكم على المحتوى')}
    </article>`;
    $('vsCopy').onclick = async () => { try { await navigator.clipboard.writeText(location.href); toast('انسخ الرابط ✔'); } catch {} };
  };
  const avgV = d => d.streams.list.length ? Math.round(d.streams.list.reduce((n, v) => n + v.views, 0) / d.streams.list.length) : 0;
  const maxV = d => d.streams.list.reduce((m, v) => Math.max(m, v.views), 0);
  $('vsF').onsubmit = e => { e.preventDefault(); run($('vsA').value.trim(), $('vsB').value.trim()); };
  if (q.get('a') && q.get('b')) run(q.get('a'), q.get('b'));
}

// ===== رسوم بسيطة للأدوات =====
const T_DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const tDay = d => (d.getDay() + 1) % 7;   // السبت = 0
const tHr = h => { const p = h < 12 ? 'ص' : 'م', x = h % 12 || 12; return `${x}${p}`; };
// خريطة حرارية ٧ أيام × ٢٤ ساعة (بتوقيت جهاز الزائر)
function tHeat(cells, unit) {
  const max = Math.max(1, ...cells.flat().filter(v => v != null));
  return `<div class="hm" role="img" aria-label="خريطة الأيام والساعات"><div class="hm-g">
    <span></span>${Array.from({ length: 24 }, (_, h) => `<span class="hm-h">${h % 3 ? '' : tHr(h)}</span>`).join('')}
    ${cells.map((row, d) => `<span class="hm-d">${T_DAYS[d]}</span>${row.map((v, h) => `<i style="--a:${v == null ? 0 : (0.12 + 0.88 * v / max).toFixed(2)}" title="${T_DAYS[d]} ${tHr(h)}: ${v == null ? 'ما في بيانات' : nf.format(Math.round(v)) + ' ' + unit}"></i>`).join('')}`).join('')}
  </div><p class="hint">الأوقات بتوقيت جهازك · كل ما زاد اللون زاد العدد</p></div>`;
}
// خط بياني بسيط
function tLine(pts, label) {
  if (pts.length < 2) return '';
  const W = 640, Hh = 160, xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y1 = Math.max(1, ...ys);
  const X = x => ((x - x0) / (x1 - x0 || 1)) * W, Y = y => Hh - (y / y1) * (Hh - 10);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
  return `<svg class="tl-chart" viewBox="0 0 ${W} ${Hh + 2}" preserveAspectRatio="none" role="img" aria-label="${esc(label)}"><path d="${d}L${W},${Hh}L0,${Hh}Z" class="a"/><path d="${d}" class="l"/></svg>
    <div class="tl-chx"><span>${esc(date(new Date(x0).toISOString()))}</span><span>أعلى: ${nf.format(y1)}</span><span>${esc(date(new Date(x1).toISOString()))}</span></div>`;
}
// ===== FiveM: سجل السيرفر + التنبيه =====
const fmF = () => { try { return JSON.parse(localStorage.getItem('mt_fmf') || '[]'); } catch { return []; } };
async function syncFm() {
  if (!notifOn()) return;
  try { const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (sub) await post('push/fivem', { endpoint: sub.endpoint, fivem: fmF() }); } catch {}
}
const fmBtn = (code, name) => { const on = fmF().includes(code); return `<button class="btn ghost" type="button" data-fmf="${esc(code)}" data-fmn="${esc(name)}">🔔 ${on ? 'بننبهك لما يفتح ✓' : 'نبّهني لما يفتح السيرفر'}</button>`; };
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-fmf]'); if (!b) return; e.preventDefault();
  const code = b.dataset.fmf, name = b.dataset.fmn; let f = fmF(); const on = !f.includes(code);
  if (on && !notifOn()) { await toggleBell(); if (!notifOn()) return; }
  f = on ? [...f, code].slice(-20) : f.filter(x => x !== code);
  try { localStorage.setItem('mt_fmf', JSON.stringify(f)); } catch {}
  b.outerHTML = fmBtn(code, name); await syncFm();
  toast(on ? `تمام! إذا ${name} طفى ورجع يشتغل يجيك تنبيه 🟢` : 'وقّفنا التنبيه');
});
async function fmHistInto(el, code) {
  try {
    const h = await get('tools/fivem-hist?q=' + encodeURIComponent(code));
    const pts = h.hours.map(([t, v]) => [Date.parse(t), v]);
    const cells = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => [0, 0]));
    for (const [t, v] of pts) { const d = new Date(t); const c = cells[tDay(d)][d.getHours()]; c[0] += v; c[1]++; }
    const avg = cells.map(r => r.map(([s, n]) => n ? s / n : null));
    const flat = avg.flatMap((r, d) => r.map((v, hh) => ({ d, hh, v }))).filter(x => x.v != null);
    const busy = [...flat].sort((a, b) => b.v - a.v).slice(0, 3), calm = [...flat].sort((a, b) => a.v - b.v).slice(0, 3);
    const days = Math.max(1, Math.round((Date.now() - Date.parse(h.since)) / 864e5));
    el.innerHTML = `<h4 class="tl-h4">سجل اللاعبين (آخر ${nf.format(Math.min(days, 14))} يوم)</h4>${tLine(pts.slice(-24 * 7), 'عدد اللاعبين')}
      ${h.peak ? `<p class="hint">أعلى عدد سجلناه: <b>${nf.format(h.peak.clients)}</b> لاعب · ${esc(date(h.peak.at))}</p>` : ''}
      ${flat.length >= 24 ? `<h4 class="tl-h4">متى يكون زحمة؟</h4>${tHeat(avg, 'لاعب بالمتوسط')}
      <div class="tl-two sm"><div class="tl-box"><b>🔥 أزحم وقت</b><ul class="tl-ul">${busy.map(x => `<li>${T_DAYS[x.d]} ${tHr(x.hh)} · ${nf.format(Math.round(x.v))} لاعب</li>`).join('')}</ul></div>
      <div class="tl-box"><b>😌 أهدأ وقت</b><ul class="tl-ul">${calm.map(x => `<li>${T_DAYS[x.d]} ${tHr(x.hh)} · ${nf.format(Math.round(x.v))} لاعب</li>`).join('')}</ul></div></div>` : `<p class="hint">نحتاج يوم كامل من التسجيل عشان نطلع لك أوقات الزحمة. بدأنا نسجل من ${esc(date(h.since))}.</p>`}`;
  } catch (e) { el.innerHTML = `<p class="hint">${esc(e.message)}</p>`; }
}

// ===== الترتيب الأسبوعي =====
async function pageToolTop() {
  const w = new URLSearchParams(location.search).get('w') === 'prev' ? 'prev' : '';
  view.innerHTML = `<div class="wrap"><section class="sec">${tbar('/tools/top')}
    <span class="kicker">🏆 ترتيب</span>
    ${head('ترتيب الستريمرز العرب في كيك', 'الأكثر مشاهدة وبثاً هالأسبوع · نحسبه من البثوث العربية المباشرة كل ١٠ دقايق')}
    <div id="tpOut"><div class="tl-load"><i></i>نجيب الترتيب…</div></div></section></div>`;
  const out = $('tpOut');
  let d; try { d = await get('tools/kick-top' + (w ? '?w=prev' : '')); } catch (e) { return tErr(out, e); }
  if (!d.week) { out.innerHTML = '<div class="empty">بدأنا نحسب الترتيب الحين. ارجع بعد ساعة ويطلع لك أول ترتيب.</div>'; return; }
  let tab = 'watch';
  const L = { watch: ['byWatch', 'ساعات المشاهدة', x => nf.format(x.watch) + ' ساعة'], hours: ['byHours', 'ساعات البث', x => nf.format(x.hours) + ' ساعة'], peak: ['byPeak', 'أعلى مشاهدين', x => nf.format(x.peak)] };
  const draw = () => {
    const [k, , f] = L[tab];
    out.innerHTML = `<p class="hint">الأسبوع: من ${esc(date(d.week + 'T12:00:00+03:00'))} إلى ${esc(date(d.end))}${w ? '' : ' (للحين)'} · ${nf.format(d.totalStreamers)} ستريمر عربي ظهر${d.since ? ` · بدأنا الحساب ${esc(date(d.since))}` : ''}</p>
      <div class="tl-cats">${Object.entries(L).map(([t, [, n]]) => `<button type="button" data-tt="${t}" aria-pressed="${t === tab}">${n}</button>`).join('')}${w ? '<a class="chip" href="/tools/top" data-go>هالأسبوع</a>' : d.hasPrev ? '<a class="chip" href="/tools/top?w=prev" data-go>الأسبوع اللي فات</a>' : ''}</div>
      ${d[k].length ? '' : '<div class="empty">الترتيب يطلع للستريمرز اللي بثوا نص ساعة أو أكثر هالأسبوع. ارجع بعد شوي.</div>'}
      <ol class="tl-list">${d[k].map((x, i) => `<li><button type="button" data-kick="${esc(x.slug)}" data-kname="${esc(x.name)}"><em>${i < 3 ? ['🥇', '🥈', '🥉'][i] : nf.format(i + 1)}</em>${x.pic ? `<img class="rnd" src="${esc(x.pic)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<span class="tl-ph">👤</span>'}<span><b>${esc(x.name)}</b><small>${esc(x.game)} · ${nf.format(x.hours)} ساعة بث · معدل ${nf.format(x.avg)} مشاهد</small></span><strong>${f(x)}</strong></button></li>`).join('')}</ol>
      <h3 class="tl-h4" style="margin-top:24px">🎮 أكثر الألعاب اللي يبثها العرب ${w ? 'الأسبوع اللي فات' : 'هالأسبوع'}</h3>
      <ol class="tl-list">${d.games.map((g, i) => `<li><button type="button" tabindex="-1"><em>${nf.format(i + 1)}</em><span><b>${esc(g.name)}</b><small>${nf.format(g.channels)} ستريمر · ${nf.format(g.hours)} ساعة بث</small></span><strong>${nf.format(g.watch)}<small> ساعة مشاهدة</small></strong></button></li>`).join('')}</ol>
      ${tsrc('المصدر: كيك (البثوث اللي لغتها عربية) · «ساعات المشاهدة» = عدد المشاهدين × مدة البث · الأرقام تبدأ من وقت بداية الحساب، فالأسبوع الأول ممكن يكون ناقص')}`;
    out.querySelectorAll('[data-tt]').forEach(b => b.onclick = () => { tab = b.dataset.tt; draw(); });
  };
  draw();
}

// ===== فحص الروابط =====
function pageToolLink() {
  view.innerHTML = `<div class="wrap"><section class="sec">${tbar('/tools/link')}
    <span class="kicker">🔗 حماية</span>
    ${head('فحص الروابط المشبوهة', 'وصلك رابط في الديسكورد أو الواتساب؟ افحصه قبل لا تفتحه')}
    ${tIn('lnQ', 'الصق الرابط هنا', 'افحص', new URLSearchParams(location.search).get('url') || '')}
    <div id="lnOut"></div>
    <div class="tl-tips"><h3>علامات الرابط النصّاب</h3><ol>
      <li>يوعدك بنيترو مجاني أو سكنات أو هدية أو فلوس.</li>
      <li>اسم الموقع قريب من موقع معروف بحرف واحد، مثل dlscord بدل discord.</li>
      <li>يطلب منك تسجل دخول أو تمسح باركود عشان «تتحقق».</li>
      <li>يجيك من حساب ربعك فجأة، وهذا يعني إن حسابه ممكن انسرق.</li>
    </ol></div>
  </section></div>`;
  const out = $('lnOut');
  const run = async q => {
    const u = new URL(location.href); u.searchParams.set('url', q); history.replaceState(null, '', u); tBusy(out);
    try {
      const d = await get('tools/link?url=' + encodeURIComponent(q));
      const head2 = { bad: ['tl-bad', '⛔ الرابط خطير، لا تفتحه'], warn: ['tl-warn', '⚠️ انتبه، فيه علامات مشبوهة'], ok: ['tl-ok', '✅ ما لقينا شي مشبوه'] }[d.level];
      out.innerHTML = `<article class="tl-res fade"><div class="${head2[0]}"><b>${head2[1]}</b></div>
        <p class="tl-d">الموقع: <b dir="ltr">${esc(d.host)}</b>${d.official ? ' · <span class="chip">موقع رسمي معروف</span>' : ''}</p>
        ${d.final ? `<p class="tl-d">الرابط المختصر يوديك لـ: <code dir="ltr" class="tl-code">${esc(d.final)}</code></p>` : ''}
        ${d.google.checked ? `<p class="tl-d">${d.google.threats.length ? `⛔ قوقل يصنّف هالرابط: <b>${d.google.threats.map(t => ({ MALWARE: 'برامج ضارة', SOCIAL_ENGINEERING: 'تصيّد واحتيال', UNWANTED_SOFTWARE: 'برامج مزعجة', POTENTIALLY_HARMFUL_APPLICATION: 'تطبيق ضار' }[t] || t)).join('، ')}</b>` : '✔ قوقل (Safe Browsing) ما عنده هالرابط في قائمة المواقع الخطيرة'}</p>` : ''}
        ${d.flags.length ? `<ul class="tl-ul">${d.flags.map(([lv, t]) => `<li class="${lv}">${lv === 'bad' ? '⛔' : '⚠️'} ${esc(t)}</li>`).join('')}</ul>` : ''}
        ${tsrc(d.level === 'ok' ? 'ما لقينا علامات خطر، بس هذا ما يعني إن الرابط آمن ١٠٠٪. لا تدخل كلمة مرورك إلا في الموقع الرسمي اللي تعرفه.' : 'الفحص من قائمة قوقل للمواقع الخطيرة ومن علامات النصب المعروفة. ما نفتح الصفحة نفسها ولا نحفظ الرابط.')}</article>`;
    } catch (e) { tErr(out, e); }
  };
  $('lnQF').onsubmit = e => { e.preventDefault(); run($('lnQ').value.trim()); };
  const q0 = new URLSearchParams(location.search).get('url'); if (q0) run(q0);
}

// ===== قص مقاطع البثوث =====
function pageToolCut() {
  const MAX = 180, MIN = 2;
  view.innerHTML = `<div class="wrap"><section class="sec cx">${tbar('/tools/cut')}
    <span class="kicker">✂️ أداة مجانية</span>
    ${head('قص مقاطع البثوث', 'الصق رابط من كيك، حدد الجزء اللي تبيه، ونزّله MP4 بجودة عالية. مجاني بالكامل')}
    <form class="tl-f" id="cxF"><input id="cxQ" type="url" inputmode="url" placeholder="الصق رابط بث أو إعادة بث أو كلب من كيك" autocomplete="off" autocapitalize="off" spellcheck="false" dir="ltr" required><button class="btn" type="submit">جيب الفيديو</button></form>
    <p class="cx-ex">يشتغل مع: رابط قناة باثة الحين مثل <code dir="ltr">kick.com/majah92</code>، ورابط إعادة بث من قسم Videos، ورابط كلب من قسم Clips</p>
    <div id="cxOut"></div>
    <div class="tl-tips"><h3>حدود الأداة</h3><ol>
      <li>أطول مقطع ٣ دقايق، وأقصر مقطع ثانيتين.</li>
      <li>تقدر تقص لين ٨ مقاطع بالساعة، ومقطع واحد في نفس الوقت.</li>
      <li>الملف ينحذف من السيرفر بعد ما تنزّله، وما نحفظ المقاطع عندنا.</li>
      <li>البث ملك صاحبه: لما تنشر المقطع اذكر اسم الستريمر.</li>
    </ol></div>
  </section></div>`;
  const out = $('cxOut');
  let D = null, hls = null, st = { s: 0, e: 30, win: [0, 360] }, stopAt = null, poll = null;
  const tf = x => { x = Math.max(0, x); const h = Math.floor(x / 3600), m = Math.floor(x % 3600 / 60), sec = (x % 60); const ss = sec.toFixed(1).padStart(4, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`; };
  const tShort = x => { const h = Math.floor(x / 3600), m = Math.floor(x % 3600 / 60), s = Math.floor(x % 60); return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`; };
  const alive = () => document.body.contains(out);
  const kill = () => { try { hls && hls.destroy(); } catch {} hls = null; clearInterval(poll); };

  async function load(url) {
    kill();
    out.innerHTML = '<div class="tl-load"><i></i>نجيب الفيديو من كيك… (ممكن ياخذ لين ٢٠ ثانية)</div>';
    try { D = await get('cutter/resolve?url=' + encodeURIComponent(url)); }
    catch (e) { return tErr(out, e); }
    const dur = D.duration;
    st.s = Math.max(0, D.live ? dur - 60 : 0); st.e = Math.min(dur, st.s + Math.min(30, dur)); if (st.e - st.s < MIN) st.s = Math.max(0, st.e - MIN);
    setWin(true);
    const kindL = D.kind === 'clip' ? 'كلب' : D.live ? 'بث مباشر الحين' : 'إعادة بث';
    out.innerHTML = `<article class="cx-box fade">
      <header class="cx-h"><span class="cx-k ${D.live ? 'live' : ''}">${D.live ? '● ' : ''}${kindL}</span><b>${esc(D.title || 'بدون عنوان')}</b><small>${esc(D.channel || D.slug || '')} · المدة ${tShort(dur)}${D.maxHeight ? ` · لين ${D.maxHeight}p` : ''}</small></header>
      <div class="cx-v"><video id="cxV" playsinline controls preload="metadata"${D.thumb ? ` poster="${esc(D.thumb)}"` : ''}></video></div>
      <div class="cx-tl" dir="ltr">
        <div class="cx-lbl" dir="rtl"><span>الفيديو كامل: اضغط عشان تروح لأي مكان</span><span id="cxNow">0:00</span></div>
        <div class="cx-full" id="cxFull"><i class="cx-fw" id="cxFw"></i><i class="cx-fs" id="cxFs"></i><i class="cx-ph" id="cxPh1"></i></div>
        <div class="cx-lbl" dir="rtl"><span>شريط القص: اسحب المقابض الذهبية</span><span id="cxWinL" dir="ltr"></span></div>
        <div class="cx-bar" id="cxBar"><div class="cx-ticks" id="cxTicks"></div><i class="cx-sel" id="cxSel"></i><i class="cx-ph" id="cxPh2"></i>
          <button type="button" class="cx-hd" id="cxHs" aria-label="بداية القص" role="slider"><span></span></button>
          <button type="button" class="cx-hd" id="cxHe" aria-label="نهاية القص" role="slider"><span></span></button></div>
      </div>
      <div class="cx-times">
        <div class="cx-t"><small>البداية</small><b id="cxS" dir="ltr"></b><div class="cx-nud" dir="ltr"><button type="button" data-n="s,-1" aria-label="رجّع ثانية">−1s</button><button type="button" data-n="s,-0.1" aria-label="رجّع عُشر ثانية">−0.1</button><button type="button" data-n="s,0.1" aria-label="قدّم عُشر ثانية">+0.1</button><button type="button" data-n="s,1" aria-label="قدّم ثانية">+1s</button></div><button type="button" class="cx-here" data-here="s">من مكان التشغيل</button></div>
        <div class="cx-t cx-len"><small>مدة المقطع</small><b id="cxL" dir="ltr"></b><em id="cxLm">الحد <span dir="ltr">3:00</span></em></div>
        <div class="cx-t"><small>النهاية</small><b id="cxE" dir="ltr"></b><div class="cx-nud" dir="ltr"><button type="button" data-n="e,-1" aria-label="رجّع ثانية">−1s</button><button type="button" data-n="e,-0.1" aria-label="رجّع عُشر ثانية">−0.1</button><button type="button" data-n="e,0.1" aria-label="قدّم عُشر ثانية">+0.1</button><button type="button" data-n="e,1" aria-label="قدّم ثانية">+1s</button></div><button type="button" class="cx-here" data-here="e">من مكان التشغيل</button></div>
      </div>
      <div class="cx-acts"><button type="button" class="btn ghost" id="cxPrev">▶ معاينة الجزء المحدد</button></div>
      <div class="cx-opts">
        <fieldset><legend>الجودة</legend><div class="cx-seg" id="cxQual">${(D.qualities.length ? D.qualities : [0]).map((q, i) => `<label><input type="radio" name="cxq" value="${q || 1080}"${i === 0 ? ' checked' : ''}><span>${q ? q + 'p' : 'الأصلية'}${i === 0 ? ' · أعلى' : ''}</span></label>`).join('')}</div></fieldset>
        <fieldset><legend>الصوت</legend><div class="cx-seg cx-aud">
          <label><input type="radio" name="cxa" value="orig" checked><span>الصوت الأصلي</span></label>
          <label><input type="radio" name="cxa" value="mute"><span>بدون صوت</span></label>
          <label><input type="radio" name="cxa" value="music"><span>موسيقى حرة بدل الصوت</span></label></div>
          <p class="cx-note" id="cxAN">إزالة الحقوق من الصوت: اختر «بدون صوت» أو «موسيقى حرة» إذا البث فيه أغاني أو موسيقى عليها حقوق، عشان ما ينحظر حسابك في تيك توك أو يوتيوب. الموسيقى الحرة من صنعنا، وتقدر تستخدمها بدون أي حقوق.</p></fieldset>
      </div>
      <button type="button" class="btn gold cx-go" id="cxGo">⬇ تحميل المقطع</button>
      <div id="cxJob"></div>
    </article>`;
    initPlayer(); bindTimeline(); render();
  }

  function initPlayer() {
    const v = $('cxV');
    const start = () => { try { v.currentTime = st.s; } catch {} };
    if (D.previewKind === 'file' || v.canPlayType('application/vnd.apple.mpegurl')) { v.src = D.preview; v.addEventListener('loadedmetadata', start, { once: true }); }
    else {
      const go = () => { hls = new window.Hls({ enableWorker: false, maxBufferLength: 20, backBufferLength: 30, startPosition: st.s });
        hls.on(window.Hls.Events.ERROR, (_, d) => { if (d.fatal) { if (d.type === 'networkError') hls.startLoad(); else toast('المعاينة تعثرت، تقدر تقص عادي'); } });
        hls.loadSource(D.preview); hls.attachMedia(v); };
      if (window.Hls) go(); else { const sc = document.createElement('script'); sc.src = '/vendor/hls.min.js?v=1'; sc.onload = go; sc.onerror = () => toast('ما قدرنا نشغّل المعاينة'); document.head.appendChild(sc); }
    }
    v.addEventListener('timeupdate', () => { if (stopAt != null && v.currentTime >= stopAt) { v.pause(); stopAt = null; } drawPh(); });
    v.addEventListener('seeking', drawPh);
    poll = setInterval(() => { if (!alive()) kill(); }, 2000);
  }

  // نافذة شريط القص: ٦ دقايق حول الجزء المحدد (أو الفيديو كامل لو أقصر)
  function setWin(force) {
    const dur = D.duration, W = Math.min(dur, 360);
    let [a, b] = st.win;
    if (force || st.s < a || st.e > b || b - a !== W) { const mid = (st.s + st.e) / 2; a = Math.max(0, Math.min(dur - W, mid - W / 2)); b = a + W; }
    st.win = [a, b];
  }
  const clamp = () => {
    const dur = D.duration;
    st.s = Math.max(0, Math.min(st.s, dur - MIN)); st.e = Math.max(st.s + MIN, Math.min(st.e, dur));
    if (st.e - st.s > MAX) st.e = st.s + MAX;
  };
  function render(keep) {
    clamp();
    if (!keep) setWin(false); else { if (st.s < st.win[0]) st.win[0] = st.s; if (st.e > st.win[1]) st.win[1] = st.e; }
    const [a, b] = st.win, W = b - a, P = x => ((x - a) / W * 100) + '%';
    $('cxHs').style.left = P(st.s); $('cxHe').style.left = P(st.e);
    $('cxSel').style.left = P(st.s); $('cxSel').style.width = ((st.e - st.s) / W * 100) + '%';
    $('cxS').textContent = tf(st.s); $('cxE').textContent = tf(st.e);
    const L = st.e - st.s; $('cxL').textContent = tf(L); $('cxLm').className = L > MAX - 0.05 ? 'max' : '';
    $('cxHs').setAttribute('aria-valuetext', tf(st.s)); $('cxHe').setAttribute('aria-valuetext', tf(st.e));
    $('cxWinL').textContent = `${tShort(a)} – ${tShort(b)}`;
    const dur = D.duration; $('cxFw').style.left = (a / dur * 100) + '%'; $('cxFw').style.width = (W / dur * 100) + '%';
    $('cxFs').style.left = (st.s / dur * 100) + '%'; $('cxFs').style.width = Math.max(0.4, L / dur * 100) + '%';
    // علامات الوقت على شريط القص
    const step = W > 240 ? 60 : W > 90 ? 30 : W > 40 ? 10 : 5; let h = '';
    for (let t = Math.ceil(a / step) * step; t <= b; t += step) h += `<i style="left:${P(t)}"><span>${tShort(t)}</span></i>`;
    $('cxTicks').innerHTML = h;
    drawPh();
  }
  function drawPh() {
    const v = $('cxV'); if (!v || !D) return; const t = v.currentTime || 0, [a, b] = st.win;
    $('cxNow').textContent = tShort(t);
    $('cxPh1').style.left = (t / D.duration * 100) + '%';
    const p2 = $('cxPh2'); p2.hidden = t < a || t > b; p2.style.left = ((t - a) / (b - a) * 100) + '%';
  }
  function bindTimeline() {
    const v = $('cxV'), bar = $('cxBar'), full = $('cxFull');
    const tAt = (el, x) => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(1, (x - r.left) / r.width)); };
    full.addEventListener('click', e => {
      const t = tAt(full, e.clientX) * D.duration; const L = st.e - st.s;
      st.s = Math.max(0, Math.min(t, D.duration - L)); st.e = st.s + L; setWin(true); render(); try { v.currentTime = st.s; } catch {}
    });
    for (const [id, k] of [['cxHs', 's'], ['cxHe', 'e']]) {
      const hd = $(id);
      hd.addEventListener('pointerdown', e => {
        e.preventDefault(); hd.setPointerCapture(e.pointerId); hd.classList.add('on');
        const mv = ev => { const [a, b] = st.win; const t = a + tAt(bar, ev.clientX) * (b - a);
          if (k === 's') { st.s = Math.min(t, st.e - MIN); if (st.e - st.s > MAX) st.e = st.s + MAX; } else { st.e = Math.max(t, st.s + MIN); if (st.e - st.s > MAX) st.s = st.e - MAX; }
          render(true); try { v.currentTime = k === 's' ? st.s : st.e; } catch {} };
        const up = () => { hd.classList.remove('on'); hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); hd.removeEventListener('pointercancel', up); render(); };
        hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', up); hd.addEventListener('pointercancel', up);
      });
      hd.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: -0.1, ArrowUp: 0.1 }[e.key]; if (d == null) return; e.preventDefault(); st[k] += d * (e.shiftKey ? 10 : 1); render(); });
    }
    bar.addEventListener('click', e => { if (e.target.closest('.cx-hd')) return; const [a, b] = st.win; try { v.currentTime = a + tAt(bar, e.clientX) * (b - a); } catch {} });
    view.querySelector('.cx-times').addEventListener('click', e => {
      const n = e.target.closest('[data-n]'), h = e.target.closest('[data-here]');
      if (n) { const [k, d] = n.dataset.n.split(','); st[k] += +d; if (k === 'e' && st.e - st.s > MAX) st.s = st.e - MAX; render(); try { v.currentTime = st[k]; } catch {} }
      if (h) { const t = v.currentTime || 0; if (h.dataset.here === 's') { const L = st.e - st.s; st.s = t; if (st.e <= st.s + MIN || st.e - st.s > MAX) st.e = st.s + Math.min(Math.max(L, MIN), MAX); } else { st.e = t; if (st.e <= st.s + MIN) st.s = Math.max(0, st.e - 30); if (st.e - st.s > MAX) st.s = st.e - MAX; } render(); }
    });
    $('cxPrev').onclick = () => { try { v.currentTime = st.s; } catch {} stopAt = st.e; v.play().catch(() => {}); };
    $('cxGo').onclick = cut;
  }

  async function cut() {
    const go = $('cxGo'), box = $('cxJob');
    const q = +(view.querySelector('input[name=cxq]:checked')?.value || 1080), a = view.querySelector('input[name=cxa]:checked')?.value || 'orig';
    go.disabled = true;
    box.innerHTML = '<div class="cx-prog"><div class="cx-pb"><i id="cxPb" style="width:2%"></i></div><p id="cxPt">نرسل الطلب…</p></div>';
    let j;
    try { j = await post('cutter/cut', { tok: D.tok, start: +st.s.toFixed(2), end: +st.e.toFixed(2), quality: q, audio: a }); }
    catch (e) { go.disabled = false; box.innerHTML = `<div class="tl-err">⚠️ ${esc(e.message)}</div>`; if (e.status === 410 || /صلاحية/.test(e.message)) box.innerHTML += '<p class="cx-note">الصق الرابط مرة ثانية واضغط «جيب الفيديو».</p>'; return; }
    const t0 = Date.now();
    for (;;) {
      await new Promise(ok => setTimeout(ok, 1500));
      if (!alive()) return;
      let s; try { s = await get('cutter/job/' + j.id); } catch (e) { if (Date.now() - t0 > 20 * 60e3) { box.innerHTML = `<div class="tl-err">⚠️ ${esc(e.message)}</div>`; go.disabled = false; return; } continue; }
      if (s.status === 'queued') { $('cxPt').textContent = s.position > 1 ? `دورك في الطابور: ${s.position}` : 'نجهز القص…'; continue; }
      if (s.status === 'working') { $('cxPb').style.width = Math.max(3, s.pct) + '%'; $('cxPt').textContent = `نقص المقطع ونرتبه… ${s.pct}%`; continue; }
      if (s.status === 'error') { go.disabled = false; box.innerHTML = `<div class="tl-err">⚠️ ${esc(s.error || 'صار خطأ')}</div>`; return; }
      if (s.status === 'done') {
        go.disabled = false;
        const mb = (s.size / 1048576).toFixed(1);
        box.innerHTML = `<div class="cx-done fade"><b>✅ مقطعك جاهز</b><p>المدة <span dir="ltr">${tf(s.duration)}</span> · ${s.height}p · ${mb} ميجا</p>
          <a class="btn gold" href="${s.url}" download>⬇ نزّل المقطع</a><p class="cx-note">لو ما بدأ التحميل اضغط الزر. الملف ينحذف من السيرفر بعد ما تنزّله.</p></div>`;
        const aEl = box.querySelector('a'); setTimeout(() => aEl.click(), 300);
        return;
      }
    }
  }

  $('cxF').onsubmit = e => { e.preventDefault(); const u = $('cxQ').value.trim(); const x = new URL(location.href); x.searchParams.set('url', u); history.replaceState(null, '', x); load(u); };
  const q0 = new URLSearchParams(location.search).get('url'); if (q0) { $('cxQ').value = q0; load(q0); }
}

// ===== هذا اليوم في ميستري =====
async function pageToday() {
  const q = new URLSearchParams(location.search).get('d');
  const now = new Date(), md = /^\d{2}-\d{2}$/.test(q || '') ? q : `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const [m, dd] = md.split('-').map(Number);
  const label = new Intl.DateTimeFormat('ar', { day: 'numeric', month: 'long' }).format(new Date(2024, m - 1, dd));
  view.innerHTML = `<div class="wrap"><section class="sec">
    <span class="kicker">📅 ذاكرة البلدة</span>
    ${head(`هذا اليوم في ميستري: ${esc(label)}`, 'وش صار في البلدة بنفس هاليوم في السنين اللي فاتت، من مقاطع الأرشيف')}
    <div class="td-nav"><button class="btn ghost" type="button" data-dd="-1">‹ اليوم اللي قبل</button><input type="date" id="tdPick" aria-label="اختر يوم" value="2024-${md}"><button class="btn ghost" type="button" data-dd="1">اليوم اللي بعد ›</button></div>
    <div id="tdOut"><div class="tl-load"><i></i>نجيب الذكريات…</div></div>
  </section></div>`;
  const go = d => { const s = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; history.pushState(null, '', '/today?d=' + s); render(); };
  view.querySelectorAll('[data-dd]').forEach(b => b.onclick = () => { const d = new Date(2024, m - 1, dd + +b.dataset.dd); go(d); });
  $('tdPick').onchange = e => { const v = e.target.value; if (v) go(new Date(v + 'T12:00:00')); };
  const out = $('tdOut');
  try {
    const d = await get('onthisday?d=' + md);
    out.innerHTML = d.years.length ? d.years.map(y => `<section class="td-y"><h3>${esc(y.year)} <small>قبل ${nf.format(y.ago)} ${y.ago === 1 ? 'سنة' : y.ago === 2 ? 'سنتين' : 'سنين'} · ${nf.format(y.count)} مقطع · ${nc.format(y.views)} مشاهدة</small></h3><div class="grid">${y.items.map(v => card(v)).join('')}</div></section>`).join('')
      : '<div class="empty">ما عندنا مقاطع في هاليوم من السنين اللي فاتت. جرّب يوم ثاني.</div>';
  } catch (e) { tErr(out, e); }
}

// تشغيل الصفحة (آخر شي، بعد ما تتعرّف كل الدوال)
navBuild();
render();
}
