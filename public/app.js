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
const view = $('view');

async function get(path) {
  const r = await fetch('/api/' + path);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'صار خطأ');
  return r.json();
}
async function post(path, body) {
  const r = await fetch('/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MT': '1' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || 'صار خطأ'), j);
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
    <div class="thumb"><img src="${esc(thumbOk(v.thumb))}" alt="" loading="lazy">${opts.live ? '<span class="badge">مباشر</span>' : v.duration ? `<span class="dur">${dur(v.duration)}</span>` : ''}</div>
    <h4>${esc(v.title)}</h4>
    <div class="m">${esc(v.channelTitle)}${v.views ? ' · ' + nc.format(v.views) + ' مشاهدة' : ''}${v.publishedAt ? ' · ' + ago(v.publishedAt) : ''}</div>
  </button>`;
}
const head = (title, sub, link) => `<div class="sh"><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${link ? `<a class="more" href="${link[0]}" data-go>${link[1]}</a>` : ''}</div>`;
const ent = e => `<a class="ent ${e.kind === 'fac' ? 'fac' : ''}" href="/wiki/${esc(e.id)}" data-go>${thumbOk(e.thumb) ? `<img src="${esc(e.thumb)}" alt="" loading="lazy">` : ''}<div><h3>${esc(e.name)}</h3><span>${nf.format(e.count)} مقطع</span></div></a>`;
function newsCard(n) {
  const pic = n.auto
    ? `<div class="mosaic">${n.items.slice(0, n.items.length >= 4 ? 4 : 2).map(v => `<img src="${esc(thumbOk(v.thumb))}" alt="" loading="lazy">`).join('')}</div>`
    : n.video ? `<div class="thumb"><img src="${esc(thumbOk(n.video.thumb))}" alt="" loading="lazy"></div>` : `<div class="thumb" style="display:grid;place-items:center;color:var(--or2)">${I.news}</div>`;
  const text = n.body || (n.items || []).map(v => v.title).join(' · ');
  return `<a class="nitem" href="/news/${esc(n.id)}" data-go>${pic}<div><time>${date(n.date)}</time><h3>${esc(n.title)}</h3><p>${esc(text)}</p></div></a>`;
}
const exploreHtml = () => `<nav class="explore">
  <a href="/versus" data-go>${I.vs}المواجهات</a>
  <a href="/timeline" data-go>${I.tl}الخط الزمني</a>
  <a href="/kick" data-go>${I.live}أرشيف كيك</a>
  <a href="/map" data-go>🗺️ خريطة البلدة</a>
  <a href="/cases" data-go>🗂️ ملفات القضايا</a>
  <a href="/multi" data-go>📺 شاشة متعددة</a>
  <a href="/clips" data-go>✂️ لقطات الجمهور</a>
</nav>`;
const arrow = d => d > 0 ? `<i class="up">▲ ${nf.format(d)}</i>` : d < 0 ? `<i class="down">▼ ${nf.format(-d)}</i>` : '<i class="same">—</i>';
const trendHtml = rows => rows.length ? `<div class="trend">${rows.map((r, i) => `<a href="/wiki/${esc(r.id)}" data-go><b>${nf.format(i + 1)}. ${esc(r.name)}</b><span class="tn">${nf.format(r.cur)}</span>${arrow(r.delta)}</a>`).join('')}</div>` : '<p class="hint">ما في حركة هالأسبوع للحين</p>';
const otdHtml = d => d.length ? `<div class="otd">${d.map(y => `<div><h3>قبل ${nf.format(y.ago)} ${y.ago === 1 ? 'سنة' : y.ago === 2 ? 'سنتين' : 'سنين'} (${y.year})</h3><div class="row">${y.items.map(v => card(v)).join('')}</div></div>`).join('')}</div>` : '<p class="hint">ما لقينا شي في هالتاريخ بالسنين اللي فاتت</p>';
const loading = () => { view.innerHTML = '<div class="wrap sec"><div class="skel"></div></div>'; };
const fail = e => { view.innerHTML = `<div class="wrap sec"><div class="empty">${esc(e.message)}</div></div>`; };

// ---------- الرئيسية ----------
async function pageHome() {
  const d = await get('home');
  $('liveDot').hidden = !d.liveNow.length;
  const doors = [
    ['/wiki', I.wiki, 'الموسوعة', 'الشخصيات والعصابات وتاريخ المدينة سنة بسنة'],
    ['/quiz', I.quiz, 'التحدّي', 'أسئلة يومية عن ميستري تاون، وترتيب للاعبين'],
    ['/live', I.live, 'مباشر', d.liveNow.length ? `${nf.format(d.liveNow.length)} يبثون الحين` : 'منو يبث في ميستري الحين'],
    ['/news', I.news, 'الأخبار', 'وش صار في المدينة اليوم'],
  ];
  const top5 = d.board.today.slice(0, 5);
  view.innerHTML = `
  <section class="hero"><div class="ph"></div><div class="wrap">
    <span class="kicker">أرشيف معجبين</span>
    <h1>كل شي عن <em>ميستري تاون</em></h1>
    <p>موسوعة، تحدّي، بث مباشر، وأخبار — من مقاطع ميستري بس.</p>
    <a class="offnote" href="https://mtrp.gg" target="_blank" rel="noopener">موقع غير رسمي · الموقع الرسمي: <b>mtrp.gg</b></a>
  </div></section>
  <div class="wrap">
    <div class="statbar">
      <div><b>${nf.format(d.stats.clips)}</b><span>مقطع</span></div>
      <div><b>${nf.format(d.stats.channels)}</b><span>قناة</span></div>
      <div><b>${nc.format(d.stats.views)}</b><span>مشاهدة</span></div>
    </div>
    <nav class="doors">${doors.map(([h, ic, t, p]) => `<a class="door" href="${h}" data-go><span class="ic">${ic}</span><span><b>${t}</b><small>${p}</small></span></a>`).join('')}</nav>
    ${exploreHtml()}
    <div class="home">
      <div class="hmain">
        <section class="box o1">${d.liveNow.length
          ? head('<i class="ldot"></i>يبثون الحين', '', ['/live', 'الكل']) + `<div class="row">${d.liveNow.map(v => card(v, { live: true })).join('')}</div>`
          : head('آخر البثوث', 'ما في أحد يبث الحين', ['/live', 'الكل']) + `<div class="row">${d.streams.map(v => card(v)).join('') || '<div class="empty">ما في بثوث للحين</div>'}</div>`}
        </section>
        <section class="box o5">${head('في مثل هذا اليوم', 'وش صار في ميستري بنفس التاريخ بالسنين اللي فاتت')}${otdHtml(d.onThisDay)}</section>
        <section class="box o3">${head('آخر الأخبار', '', ['/news', 'الكل'])}<div class="nlist">${d.news.map(newsCard).join('') || '<div class="empty">ما في أخبار للحين</div>'}</div></section>
      </div>
      <aside class="hside">
        <section class="box qbox o2">
          ${head('تحدّي اليوم', '١٥ سؤال عن ميستري')}
          ${top5.length ? `<ol class="mini">${top5.map((e, i) => `<li><i>${i + 1}</i>${esc(e.name)}<b>${nf.format(e.score)}</b></li>`).join('')}</ol>` : '<p class="hint">ما أحد لعب اليوم — كن الأول!</p>'}
          <a class="btn wide" href="/quiz" data-go>العب الحين</a>
        </section>
        <section class="box o4">${head('أكثر الأسماء في المقاطع', '', ['/wiki', 'الموسوعة'])}
          <div class="plist">${d.characters.slice(0, 6).map(c => `<a href="/wiki/${esc(c.id)}" data-go><img src="${esc(thumbOk(c.thumb))}" alt="" loading="lazy"><span><b>${esc(c.name)}</b><small>${nf.format(c.count)} مقطع</small></span></a>`).join('')}</div>
        </section>
      </aside>
    </div>
  </div>`;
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
    ${exploreHtml()}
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
  </div></section>
  <div class="wrap">
    ${e.related.length ? `<section class="sec" style="padding-top:4px">${head('أسماء تنكتب معه في نفس العنوان')}<div class="chips">${e.related.map(r => `<a class="chip" href="/wiki/${esc(r.id)}" data-go>${esc(r.name)} · ${nf.format(r.n)}</a>`).join('')}</div></section>` : ''}
    <section class="sec">${head('الأكثر مشاهدة')}<div class="grid">${e.top.map(v => card(v)).join('') || '<div class="empty">ما في مقاطع للحين</div>'}</div></section>
    ${e.latest.length > 3 ? `<section class="sec">${head('آخر المقاطع')}<div class="row">${e.latest.map(v => card(v)).join('')}</div></section>` : ''}
  </div>`;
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
  const [d, kick] = await Promise.all([get('live'), get('kick').catch(() => [])]);
  $('liveDot').hidden = !d.now.length;
  view.innerHTML = `<div class="wrap">
    <div class="bellrow">${bellHtml()}<a class="btn ghost mbtn" href="/multi" data-go>📺 شاشة متعددة</a></div>
    <section class="sec">${head('يبثون الحين في ميستري تاون', d.at ? 'آخر تحديث ' + ago(d.at) + ' — يتحدث كل ساعة' : '')}
      ${d.now.length ? `<div class="livehero">${d.now.map(v => card(v, { live: true })).join('')}</div>`
        : `<div class="nolive">${I.live}<div><b style="color:var(--ink)">ما في أحد يبث في ميستري الحين</b><br>ارجع بعد شوي، أو شوف آخر البثوث تحت.</div></div>`}
    </section>
    ${kick.length ? `<section class="sec">${head('ستريمرز ميستري على كيك', 'شاهد بثهم داخل الموقع', ['/kick', 'أرشيف كيك'])}<div class="kgrid">${kick.map(kickCard).join('')}</div></section>` : ''}
    <section class="sec">${head('آخر البثوث الكاملة', 'بثوث ميستري خلال آخر أسبوعين')}<div class="grid">${d.streams.map(v => card(v)).join('') || '<div class="empty">ما في بثوث للحين</div>'}</div></section>

  </div>`;
  const qk = new URLSearchParams(location.search).get('kick'); if (qk) playKick(qk, qk);
}

// ---------- الأخبار ----------
async function pageNews() {
  const list = await get('news');
  view.innerHTML = `<div class="wrap"><section class="sec">
    <span class="kicker">الأخبار</span>
    ${head('أخبار ميستري تاون', 'أخبار المدينة وملخص كل يوم بالمقاطع الأكثر مشاهدة')}
    <div class="news">${list.map(newsCard).join('') || '<div class="empty">ما في أخبار للحين</div>'}</div>
  </section></div>`;
}
async function pageArticle(id) {
  const n = await get('news/' + id);
  document.title = n.title + ' — البلدة الغامضة';
  view.innerHTML = `<div class="wrap"><article class="article fade">
    <a class="back" href="/news" data-go>${I.back} الأخبار</a>
    <h1>${esc(n.title)}</h1><time>${date(n.date)}</time>
    ${n.auto ? `<p class="body" style="margin-top:10px">${n.body ? esc(n.body) + '\n\nالأكثر مشاهدة:' : 'مقاطع ميستري تاون الأكثر مشاهدة في هذا اليوم:'}</p>
      <div class="dlist">${n.items.map((v, i) => `<div class="ditem"><b>${nf.format(i + 1)}</b>${card(v)}</div>`).join('')}</div>`
      : `${n.body ? `<div class="body">${esc(n.body)}</div>` : ''}${n.video ? `<div class="vid"><iframe src="https://www.youtube-nocookie.com/embed/${esc(n.video.id)}?rel=0&playsinline=1" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen title="${esc(n.video.title)}"></iframe></div>` : ''}`}
  </article></div>`;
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
// شريط عاجل: خبر واحد يتبدل كل ٣ ثواني، والأخبار تتحدث من السيرفر كل دقيقة
let TK = [], tkI = 0, tkTimer = null;
function tkShow() {
  if (!TK.length) return;
  const it = TK[tkI % TK.length]; tkI++;
  let html;
  if (it.play) { store.set(it.play.id, it.play); html = `<button data-play="${esc(it.play.id)}">${esc(it.text)}</button>`; }
  else if (it.kick) html = `<button data-kick="${esc(it.kick)}" data-kname="${esc(it.name)}">${esc(it.text)}</button>`;
  else html = `<a href="${esc(it.go)}" data-go>${esc(it.text)}</a>`;
  const el = $('tkIn');
  el.classList.remove('tk-on'); void el.offsetWidth;
  el.innerHTML = html; el.classList.add('tk-on');
}
async function loadTicker() {
  try {
    const items = await get('ticker');
    if (!items.length) { $('ticker').hidden = true; return; }
    const first = !TK.length; TK = items;
    $('ticker').hidden = false;
    if (first) { tkI = 0; tkShow(); clearInterval(tkTimer); tkTimer = setInterval(tkShow, 3000); }
  } catch {}
}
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
    ${cl.length ? `<section class="sec"><span class="kicker">✂️ لقطات</span>${head('لقطات قصّها الجمهور', 'أحلى لحظات من بثوث ميستري المحفوظة', ['/clips', 'كل اللقطات'])}<div class="row">${cl.slice(0, 10).map(clipCard).join('')}</div></section>` : ''}
    <section class="sec"><span class="kicker">أرشيف كيك</span>${head('بثوث ميستري المحفوظة من كيك', 'بثوث ستريمرز ميستري محفوظة في الموقع للأبد، حتى لو انحذفت من كيك. كل بث مع اسم صاحبه')}
      ${vods.length ? `<div class="grid">${vods.slice(0, 24).map(vodCard).join('')}</div>` : '<div class="empty">الحفظ شغّال — أول ما يخلص حفظ أول بث بيطلع هني</div>'}</section>
    ${Object.keys(by).map(n => `<section class="sec">${head('بثوث ' + esc(n), nf.format(by[n].length) + ' بث محفوظ')}<div class="row">${by[n].map(vodCard).join('')}</div></section>`).join('')}
    <section class="sec">${head('ستريمرز ميستري على كيك', 'اضغط وتشوف بثه المباشر داخل الموقع')}<div class="kgrid">${list.map(kickCard).join('')}</div></section>
  </div>`;
}
function playVod(b, t = 0) {
  const id = b.dataset.vod; if (!/^[0-9a-f-]{36}$/.test(id)) return;
  $('pFrame').innerHTML = `<video id="pVid" controls playsinline autoplay preload="metadata" poster="/vod/${id}.jpg" src="/vod/${id}.mp4${t > 0 ? '#t=' + Math.floor(t) : ''}" style="width:100%;height:100%;background:#000"></video>`;
  cutVod = { uuid: id, name: b.dataset.vname }; $('pCut').hidden = false;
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
const bellHtml = () => `<button class="bell ${notifOn() ? 'on' : ''}" data-bell><svg viewBox="0 0 24 24"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 21a2 2 0 0 0 4 0"/></svg><span>${notifOn() ? 'التنبيه مفعّل ✓' : 'نبّهني لما يبدأ بث ميستري'}</span></button>`;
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
    refreshBells(); toast('تمام! بننبهك أول ما يبدأ بث ميستري 🔔');
  } catch (e) { sheet(`<h3>ما قدرنا نفعّل التنبيه</h3><p class="hint">${esc(e.message)}</p>`); }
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
    const id = sl.dataset.id;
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
        sl.innerHTML = `<div class="rv"><img src="/kclip/${esc(v.id)}.jpg" alt=""></div>
          <div class="rinfo"><h3>${esc(v.title)}</h3><p>بث ${esc(v.name)} على كيك${v.by ? ' · كلب ' + esc(v.by) : ''} · ${ago(v.created)} · الحقوق لصاحب البث</p></div>
          <button class="rshare" data-rshare aria-label="مشاركة"><svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg></button>`;
        box.append(sl); io.observe(sl);
      }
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
  <div class="cpeople">${c.people.slice(0, 4).map(e => `<span>${esc(e.name)}</span>`).join('')}${c.place ? `<span class="cpl">📍 ${esc(c.place.name)}</span>` : ''}</div></div></a>`;
async function pageCases() {
  const list = await get('cases');
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🗂️ ملفات القضايا</span>${head('ملفات القضايا الغامضة', 'جرائم وقضايا وأحداث صارت في ميستري تاون، كل قضية مع أدلتها ومقاطعها والشخصيات اللي ظهرت فيها')}
    ${list.length ? `<div class="cases">${list.map(caseCard).join('')}</div>` : '<div class="empty">للحين ما في قضايا موثّقة. أول ما تنضاف قضية بتطلع هني</div>'}</section></div>`;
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
    ${c.place ? `<h3>📍 مكان القضية</h3><div class="cpeople big"><a href="/map/${esc(c.place.id)}" data-go>${esc(c.place.name)} — شوفه على الخريطة</a></div>` : ''}
    <h3>🎬 المقاطع (من الأقدم للأحدث)</h3><div class="grid">${c.videos.map(v => card(v)).join('')}</div>
    <div class="acts" style="margin-top:18px"><button class="btn" id="csShare">مشاركة القضية</button></div>
  </article></div>`;
  $('csShare').onclick = () => share(c.title + ' — ملفات القضايا', '/cases/' + c.id);
}

// ---------- خريطة البلدة ----------
async function pageMap(sel = '') {
  const places = await get('map');
  view.innerHTML = `<div class="wrap"><section class="sec"><span class="kicker">🗺️ خريطة البلدة</span>${head('خريطة ميستري تاون', 'أماكن حقيقية من خريطة اللعبة، وكل مكان معه مقاطع ميستري اللي عنوانها يذكره. اضغط على أي دائرة، والرقم داخلها عدد المقاطع')}
    ${places.length ? `<div class="mapwrap"><div class="mapbox" id="mapBox">${TownMap.svg(places, { sel })}</div>
      <div class="mapctl"><button id="mzi" aria-label="تكبير">＋</button><button id="mzo" aria-label="تصغير">－</button><button id="mzr" aria-label="الخريطة كاملة">⤢</button></div>
      <div class="maplist">${[...places].sort((a, b) => b.count - a.count).map(p => `<button class="mchip" data-mp="${esc(p.id)}">${esc(p.name)} <b>${nf.format(p.count)}</b></button>`).join('')}</div></div>
      <div id="mapPlace"></div>
      <p class="mapnote">الخريطة رسم مبسّط من الموقع، مو خريطة اللعبة الأصلية. والأماكن تنربط بالمقاطع حسب عناوينها بس.</p>` : '<div class="empty">للحين ما في مقاطع تذكر أماكن</div>'}
  </section></div>`;
  if (!places.length) return;
  const box = $('mapBox'), pz = TownMap.panZoom(box);
  $('mzi').onclick = () => pz.zoom(1 / 1.4); $('mzo').onclick = () => pz.zoom(1.4); $('mzr').onclick = () => pz.reset();
  async function open(id, focus) {
    const pl = places.find(p => p.id === id); if (!pl) return;
    box.querySelectorAll('.pin').forEach(g => g.classList.toggle('sel', g.dataset.place === id));
    if (focus) pz.focus(pl.wx, pl.wy);
    history.replaceState(null, '', '/map/' + id);
    const d = $('mapPlace'); d.innerHTML = '<div class="cbar"><i></i></div>';
    let r; try { r = await get('map/' + id); } catch { d.innerHTML = ''; return; }
    d.innerHTML = `<div class="mplace"><div class="mph"><div><span class="kicker">${esc(r.kind)}</span><h2>${esc(r.name)}</h2>
        <p>${nf.format(r.count)} مقطع يذكره · ${nc.format(r.views)} مشاهدة · أول ذكر ${date(r.first)}</p>${r.desc ? `<p class="mdesc">${esc(r.desc)}</p>` : ''}</div>
        <button class="btn ghost" id="mpShare">مشاركة</button></div>
      <h3>أول مقطع ذكره</h3><div class="row">${card(r.firstVid)}</div>
      <h3>الأكثر مشاهدة</h3><div class="row">${r.top.map(v => card(v)).join('')}</div>
      <h3>آخر المقاطع</h3><div class="grid">${r.latest.map(v => card(v)).join('')}</div></div>`;
    $('mpShare').onclick = () => share(r.name + ' — خريطة ميستري تاون', '/map/' + r.id);
    if (!focus) d.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  box.addEventListener('click', e => { if (pz.moved()) return; const g = e.target.closest('[data-place]'); if (g) open(g.dataset.place, false); });
  view.querySelector('.maplist').addEventListener('click', e => { const b = e.target.closest('[data-mp]'); if (b) open(b.dataset.mp, true); });
  if (sel) open(sel, true);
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
  [/^\/$/, 'home', pageHome, 'البلدة الغامضة — أرشيف معجبين لسيرفر ميستري تاون'],
  [/^\/wiki$/, 'wiki', pageWiki, 'موسوعة ميستري تاون'],
  [/^\/wiki\/year\/(\d{4})$/, 'wiki', pageYear],
  [/^\/wiki\/([cf]\d+)$/, 'wiki', pageEntity],
  [/^\/quiz$/, 'quiz', pageQuiz, 'تحدّي ميستري تاون'],
  [/^\/live$/, 'live', pageLive, 'مباشر ميستري تاون'],
  [/^\/news$/, 'news', pageNews, 'أخبار ميستري تاون'],
  [/^\/news\/([\w-]+)$/, 'news', pageArticle],
  [/^\/reels$/, 'reels', pageReels, 'ريلز ميستري — البلدة الغامضة'],
  [/^\/r\/([\w-]{6,64})$/, 'reels', pageReels, 'ريلز ميستري — البلدة الغامضة'],
  [/^\/v\/([\w-]{11})$/, 'home', async id => { await pageHome(); try { const v = await get('video/' + id); store.set(v.id, v); play(v.id); } catch {} }],
  [/^\/k\/([0-9a-f-]{36})$/, 'live', async id => { await pageKick(); const b = view.querySelector(`[data-vod="${id}"]`); if (b) playVod(b); }],
  [/^\/c\/(\w{8})$/, 'live', pageClip, 'لقطة — البلدة الغامضة'],
  [/^\/clips$/, 'live', pageClips, 'لقطات الجمهور — البلدة الغامضة'],
  [/^\/cases$/, 'wiki', pageCases, 'ملفات القضايا الغامضة — البلدة الغامضة'],
  [/^\/cases\/([a-f0-9]{8})$/, 'wiki', pageCase, 'ملفات القضايا — البلدة الغامضة'],
  [/^\/map$/, 'wiki', pageMap, 'خريطة ميستري تاون — البلدة الغامضة'],
  [/^\/map\/(p\d{1,4})$/, 'wiki', pageMap, 'خريطة ميستري تاون — البلدة الغامضة'],
  [/^\/multi$/, 'live', pageMulti, 'شاشة متعددة — البلدة الغامضة'],
  [/^\/kick$/, 'live', pageKick, 'أرشيف بثوث كيك — البلدة الغامضة'],
  [/^\/versus$/, 'wiki', pageVersus, 'مواجهات ميستري تاون'],
  [/^\/timeline$/, 'wiki', pageTimeline, 'الخط الزمني لميستري تاون'],
];
async function render() {
  const p = location.pathname.replace(/\/+$/, '') || '/';
  const r = routes.find(x => x[0].test(p)) || routes[0];
  document.querySelectorAll('.tabs a').forEach(a => a.toggleAttribute('aria-current', a.dataset.tab === r[1]));
  if (r[3]) document.title = r[3];
  document.body.classList.remove('reels-on');
  loading();
  hit({ p, ref: firstHit ? document.referrer : '' }); firstHit = false;
  try { await r[2](...(p.match(r[0]) || []).slice(1)); } catch (e) { fail(e); }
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
  const rs = e.target.closest('[data-rshare]'); if (rs) { const sl = rs.closest('.reel'); return share(sl.dataset.title, '/r/' + sl.dataset.id); }
  const vb = e.target.closest('[data-vod]'); if (vb) { e.preventDefault(); return playVod(vb); }
  const kb = e.target.closest('[data-kick]'); if (kb) { e.preventDefault(); return playKick(kb.dataset.kick, kb.dataset.kname); }
  const a = e.target.closest('a[data-go]');
  if (a && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    if (a.getAttribute('href') !== location.pathname) history.pushState(null, '', a.getAttribute('href'));
    window.scrollTo({ top: 0 }); render();
  }
});
addEventListener('popstate', render);
render();
}
