{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('ar-u-nu-latn', { notation: 'compact', maximumFractionDigits: 1 });
const nfFull = new Intl.NumberFormat('ar-u-nu-latn');
const df = new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
const dShort = new Intl.DateTimeFormat('ar-u-nu-latn', { month: 'short', year: 'numeric' });
const dDay = new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long' });
const fmtDate = (s, short) => { try { return (short ? dShort : df).format(new Date(s)); } catch { return ''; } };
const fmtDur = s => { if (!s) return ''; const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const thumbOk = u => /^https:\/\/i\.ytimg\.com\//.test(u || '');
const avOk = u => /^https:\/\/yt3\.(ggpht|googleusercontent)\.com\//.test(u || '');
const idOk = id => /^[\w-]{11}$/.test(id || '');
const api = async (p, opt) => { const r = await fetch(p, opt); if (!r.ok) throw new Error(r.status); return r.json(); };
const cache = new Map();
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

let META = null, state = { q: '', channel: '', sort: 'new', year: '', type: '', cat: '', char: '', fac: '', place: '', offset: 0, total: 0 };

// ---------- الشريط العلوي ----------
const nav = $('nav');
const onScroll = () => nav.classList.toggle('solid', scrollY > 30);
addEventListener('scroll', onScroll, { passive: true }); onScroll();

// ---------- البطاقة ----------
function card(v, opts = {}) {
  cache.set(v.id, v);
  const img = thumbOk(v.thumb) ? v.thumb : `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`;
  return `<button class="card" data-v="${esc(v.id)}" aria-label="${esc(v.title)}">
    <div class="thumb">
      <img src="${esc(img)}" alt="" loading="lazy" decoding="async">
      <span class="play"><svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg></span>
      ${v.live ? '<span class="dur live">مباشر</span>' : v.duration ? `<span class="dur">${fmtDur(v.duration)}</span>` : ''}
      ${v.pinned && !opts.noPin ? '<span class="pin">حدث كبير</span>' : ''}
      ${opts.rank ? `<span class="rank">${opts.rank}</span>` : ''}
      ${v.likes ? `<span class="hearts">♥ ${nf.format(v.likes)}</span>` : ''}
    </div>
    <div class="c-title">${esc(v.title)}</div>
    <div class="c-meta"><span class="ch">${avOk(v.avatar) ? `<img src="${esc(v.avatar)}" alt="" loading="lazy">` : ''}${esc(v.channelTitle)}</span><span>${opts.year ? esc((v.publishedAt || '').slice(0, 4)) : fmtDate(v.publishedAt, true)}</span>${v.views ? `<span>${nf.format(v.views)} مشاهدة</span>` : ''}</div>
  </button>`;
}
document.addEventListener('click', e => {
  const c = e.target.closest('[data-v]');
  if (c) { e.preventDefault(); openPlayer(c.dataset.v); }
});

// ---------- الصفوف ----------
function fillRow(rowId, secId, list, opts = {}) {
  const sec = $(secId);
  if (!list?.length) { sec.hidden = true; return; }
  sec.hidden = false;
  $(rowId).innerHTML = list.map((v, i) => card(v, { ...opts, rank: opts.ranked ? i + 1 : 0 })).join('');
}
document.querySelectorAll('.arrows').forEach(box => {
  const row = $(box.dataset.for);
  box.innerHTML = `<button aria-label="السابق"><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></button><button aria-label="التالي"><svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></svg></button>`;
  const [prev, next] = box.querySelectorAll('button');
  const step = d => row.scrollBy({ left: d * row.clientWidth * 0.85, behavior: 'smooth' });
  prev.onclick = () => step(1); next.onclick = () => step(-1); // اتجاه عربي
});

// ---------- أيقونات التصنيفات ----------
const ICONS = {
  chase: '<path d="M3 16h1m16 0h1M5 16l1.5-5h11L19 16M5 16h14v3H5zM7.5 19v1.5M16.5 19v1.5"/><path d="M2 8h4M1 11h3"/>',
  raid: '<path d="M12 3 4 6v6c0 4.5 3.4 7.7 8 9 4.6-1.3 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  gang: '<path d="M4 9c0-3 3.6-5 8-5s8 2 8 5c0 5-3 9-8 11-5-2-8-6-8-11z"/><path d="M8 10h2.5M13.5 10H16"/>',
  police: '<path d="m12 2 2.4 4.9 5.4.8-3.9 3.8.9 5.3L12 14.3 7.2 16.8l.9-5.3L4.2 7.7l5.4-.8z"/><path d="M8 21h8"/>',
  kill: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1.5"/>',
  heist: '<path d="M6 8h12l1 12H5z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/><path d="M10 14h4"/>',
  funny: '<circle cx="12" cy="12" r="9"/><path d="M8 14c1 2 2.4 3 4 3s3-1 4-3M9 9.5h.01M15 9.5h.01"/>',
};

// ---------- الواجهة ----------
const AV = ['#ff5500', '#7c3aed', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#6366f1', '#14b8a6'];
function renderMeta(m) {
  META = m;
  document.title = m.siteName;
  $('brandName').textContent = m.siteName; $('footName').textContent = m.siteName;
  const yrs = m.years.map(y => y.y);
  $('stats').innerHTML = [
    ['مقطع في الأرشيف', nfFull.format(m.count)],
    ['مشاهدة مجموعة', nf.format(m.totalViews)],
    ['قناة', nfFull.format(m.streamerCount || m.channels.length)],
    ['الفترة', yrs.length ? (yrs.at(-1) === yrs[0] ? yrs[0] : `${yrs.at(-1)} – ${yrs[0]}`) : '—'],
  ].map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
  if (m.tagline) $('lead').textContent = m.tagline;

  renderTimeline(m.years);
  renderWeek(m.week);
  renderLive(m.live);
  fillRow('rowTrend', 'trendSec', m.trending, { ranked: true });
  renderMap(m.places);
  renderFacs(m.factions);
  renderRecords(m.records);
  renderHall(m.hall);
  renderEvents(m.events);
  renderCats(m.categories);
  renderChars(m.characters);
  fillRow('rowBig', 'big', m.pinned, { noPin: true });
  fillRow('rowOtd', 'otdSec', m.onThisDay, { year: true });
  $('otdSub').textContent = `مقاطع صارت يوم ${dDay.format(new Date())} في السنوات اللي فاتت.`;
  fillRow('rowLoved', 'lovedSec', m.loved);
  fillRow('rowTop', 'topSec', m.top);
  fillRow('rowStream', 'streamSec', m.streams);
  fillRow('rowNew', 'newSec', m.latest);

  $('channel').innerHTML = '<option value="">كل الستريمرز</option>' + m.channels.map(c => `<option value="${esc(c.id)}">${esc(c.title)} (${c.count})</option>`).join('');
  $('channel').value = state.channel;
  renderYears(); renderTypes(); renderActive();
  renderStreamers(false);
  if (m.lastFetch) $('upd').textContent = 'آخر تحديث: ' + new Intl.DateTimeFormat('ar-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(m.lastFetch));
}

function renderEvents(list) {
  $('events').hidden = !list?.length;
  if (!list?.length) return;
  $('rowEvents').innerHTML = list.map(e => `<button class="ev" data-ev="${esc(e.id)}">
    <div class="ev-img">${thumbOk(e.thumb) ? `<img src="${esc(e.thumb)}" alt="" loading="lazy">` : ''}<span class="ev-date">${esc(fmtDate(e.date))}</span></div>
    <b>${esc(e.title)}</b><small>${nfFull.format(e.count)} مقطع</small></button>`).join('');
}
$('rowEvents').addEventListener('click', e => { const b = e.target.closest('[data-ev]'); if (b) openEvent(b.dataset.ev); });

function renderCats(list) {
  $('cats').hidden = !list?.length;
  if (!list?.length) return;
  $('catGrid').innerHTML = list.map(c => `<button class="cat" data-cat="${esc(c.id)}" aria-pressed="${c.id === state.cat}">
    <span class="ci"><svg viewBox="0 0 24 24">${ICONS[c.id] || ICONS.raid}</svg></span><b>${esc(c.name)}</b><small>${nfFull.format(c.count)} مقطع</small></button>`).join('');
}
$('catGrid').addEventListener('click', e => {
  const b = e.target.closest('[data-cat]'); if (!b) return;
  state.cat = state.cat === b.dataset.cat ? '' : b.dataset.cat;
  renderCats(META.categories); renderActive(); loadGrid();
  if (state.cat) $('archive').scrollIntoView({ behavior: 'smooth' });
});

function renderChars(list) {
  $('chars').hidden = !list?.length;
  if (!list?.length) return;
  $('rowChars').innerHTML = list.map(c => `<button class="chr" data-char="${esc(c.id)}" aria-pressed="${c.id === state.char}">
    <span class="chr-img">${thumbOk(c.thumb) ? `<img src="${esc(c.thumb)}" alt="" loading="lazy">` : ''}</span><b>${esc(c.name)}</b><small>${nfFull.format(c.count)} مقطع</small></button>`).join('');
}
$('rowChars').addEventListener('click', e => {
  const b = e.target.closest('[data-char]'); if (!b) return;
  state.char = b.dataset.char;
  renderChars(META.characters); renderActive(); loadGrid();
  $('archive').scrollIntoView({ behavior: 'smooth' });
});

// الفلاتر المختارة فوق الأرشيف
function renderActive() {
  if (!META) return;
  const chips = [];
  if (state.cat) chips.push(['cat', 'التصنيف: ' + (META.categories.find(c => c.id === state.cat)?.name || '')]);
  if (state.char) chips.push(['char', 'الشخصية: ' + (META.characters.find(c => c.id === state.char)?.name || '')]);
  if (state.fac) chips.push(['fac', 'الجهة: ' + (META.factions.find(c => c.id === state.fac)?.name || '')]);
  if (state.place) chips.push(['place', 'المكان: ' + (META.places.find(c => c.id === state.place)?.name || '')]);
  if (state.channel) chips.push(['channel', 'الستريمر: ' + (META.channels.find(c => c.id === state.channel)?.title || '')]);
  $('active').hidden = !chips.length;
  $('active').innerHTML = chips.map(([k, l]) => `<button data-rm="${k}">${esc(l)}<span aria-hidden="true">✕</span></button>`).join('') + (chips.length > 1 ? '<button data-rm="all" class="clear">مسح الكل</button>' : '');
}
$('active').addEventListener('click', e => {
  const b = e.target.closest('[data-rm]'); if (!b) return;
  const k = b.dataset.rm;
  if (k === 'all') { state.cat = state.char = state.channel = state.fac = state.place = ''; } else state[k] = '';
  $('channel').value = state.channel;
  renderCats(META.categories); renderChars(META.characters); renderFacs(META.factions); renderActive(); loadGrid();
});

// ---------- رحلة عبر الزمن ----------
const FIRST_YEAR = 2019;
const mName = new Intl.DateTimeFormat('ar-u-nu-latn', { month: 'long' });
let curYear = null, yearData = null, tlDrawn = false;
function renderTimeline(years) {
  const now = new Date().getFullYear(), counts = Object.fromEntries((years || []).map(y => [y.y, y.n]));
  const ys = []; for (let y = FIRST_YEAR; y <= now; y++) ys.push(String(y));
  $('tl').innerHTML = `<span class="tl-line"></span>` + ys.map(y => `<button role="tab" class="tl-y${counts[y] ? '' : ' off'}" data-year="${y}" aria-selected="${y === curYear}"><i></i><b>${y}</b><small>${counts[y] ? nfFull.format(counts[y]) + ' مقطع' : 'قريباً'}</small></button>`).join('');
  if (!tlDrawn) {
    tlDrawn = true;
    const first = [...ys].reverse().find(y => counts[y]) || String(now);
    openYear(first);
  }
}
$('tl').addEventListener('click', e => { const b = e.target.closest('[data-year]'); if (b) openYear(b.dataset.year); });
async function openYear(y) {
  curYear = y;
  $('tl').querySelectorAll('.tl-y').forEach(b => b.setAttribute('aria-selected', b.dataset.year === y));
  $('tl').querySelector(`[data-year="${y}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  $('yp').classList.add('loading');
  let d;
  try { d = await api('/api/year/' + y); } catch { $('yp').classList.remove('loading'); return; }
  if (curYear !== y) return;
  yearData = d;
  $('yp').classList.remove('loading');
  $('ypBig').textContent = y;
  $('ypStats').innerHTML = [['مقطع', nfFull.format(d.count)], ['مشاهدة', nf.format(d.views)], ['ستريمر', nfFull.format(d.streamers)], ['حدث', nfFull.format(d.events.length)]]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
  const empty = !d.count;
  $('ypPlay').hidden = $('ypAll').hidden = empty;
  $('ypEvSec').hidden = !d.events.length;
  $('ypEv').innerHTML = d.events.map(e => `<button class="ev" data-ev="${esc(e.id)}"><div class="ev-img">${thumbOk(e.thumb) ? `<img src="${esc(e.thumb)}" alt="" loading="lazy">` : ''}<span class="ev-date">${esc(fmtDate(e.date))}</span></div><b>${esc(e.title)}</b><small>${nfFull.format(e.count)} مقطع</small></button>`).join('');
  $('ypTopSec').hidden = false;
  $('ypTop').innerHTML = empty ? `<div class="empty yp-empty"><h3>سنة ${esc(y)} للحين فاضية</h3>الموقع يجمع المقاطع القديمة كل يوم، وهالسنة بتتعبّى قريب.</div>` : d.top.map(v => card(v)).join('');
  $('ypChSec').hidden = !d.characters.length; $('ypFacSec').hidden = !d.factions.length;
  $('ypCh').innerHTML = d.characters.map(c => `<button data-ychar="${esc(c.id)}">${esc(c.name)}<small>${nfFull.format(c.count)}</small></button>`).join('');
  $('ypFac').innerHTML = d.factions.map(c => `<button data-yfac="${esc(c.id)}">${esc(c.name)}<small>${nfFull.format(c.count)}</small></button>`).join('');
  const max = Math.max(1, ...d.months.map(m => m.count));
  $('ypMonths').innerHTML = d.months.map(m => `<button class="mo${m.count ? '' : ' off'}" data-month="${m.m}" ${m.count ? '' : 'disabled'}><span class="mo-bar"><i style="height:${Math.round(m.count / max * 100)}%"></i></span><b>${esc(mName.format(new Date(m.m + '-15')))}</b><small>${m.count ? nfFull.format(m.count) : '—'}</small></button>`).join('');
  $('ypBusy').textContent = d.busiest?.count ? `أكثر شهر فيه مقاطع: ${mName.format(new Date(d.busiest.m + '-15'))} (${nfFull.format(d.busiest.count)} مقطع). اضغط على أي شهر وشوف مقاطعه.` : '';
  $('ypMonth').hidden = true;
}
$('ypEv').addEventListener('click', e => { const b = e.target.closest('[data-ev]'); if (b) openEvent(b.dataset.ev); });
let ypMonthItems = [];
$('ypMonths').addEventListener('click', async e => {
  const b = e.target.closest('[data-month]'); if (!b) return;
  $('ypMonths').querySelectorAll('.mo').forEach(x => x.classList.toggle('on', x === b));
  try {
    const r = await api('/api/videos?' + new URLSearchParams({ month: b.dataset.month, sort: 'views', limit: 24 }));
    ypMonthItems = r.items;
    $('ypMonthT').textContent = `${mName.format(new Date(b.dataset.month + '-15'))} ${curYear} · ${nfFull.format(r.total)} مقطع`;
    $('ypMonthGrid').innerHTML = r.items.map(v => card(v)).join('');
    $('ypMonth').hidden = false;
  } catch {}
});
$('ypMonthPlay').onclick = () => startTV(ypMonthItems, $('ypMonthT').textContent);
$('ypPlay').onclick = async () => {
  try { const r = await api('/api/videos?' + new URLSearchParams({ year: curYear, sort: 'old', limit: 60 })); startTV(r.items, 'سنة ' + curYear); } catch {}
};
$('ypAll').onclick = () => { state.year = curYear; renderYears(); filterArchive('year', curYear); };
$('ypCh').addEventListener('click', e => { const b = e.target.closest('[data-ychar]'); if (!b) return; state.year = curYear; renderYears(); state.char = b.dataset.ychar; renderChars(META.characters); filterArchive('char', state.char); });
$('ypFac').addEventListener('click', e => { const b = e.target.closest('[data-yfac]'); if (!b) return; state.year = curYear; renderYears(); state.fac = b.dataset.yfac; renderFacs(META.factions); filterArchive('fac', state.fac); });

// ---------- مقطع الأسبوع ----------
function renderWeek(w) {
  $('weekSec').hidden = !w?.candidates?.length;
  if (!w?.candidates?.length) return;
  const mine = store.get('mt_vote_' + w.key, '');
  const total = w.candidates.reduce((s, v) => s + (v.votes || 0), 0);
  $('voteBox').innerHTML = w.candidates.map((v, i) => {
    cache.set(v.id, v);
    const pct = total ? Math.round((v.votes || 0) / total * 100) : 0;
    return `<div class="vc${mine === v.id ? ' mine' : ''}">
      <button class="vc-img" data-v="${esc(v.id)}" aria-label="شغّل ${esc(v.title)}"><img src="${esc(thumbOk(v.thumb) ? v.thumb : '')}" alt="" loading="lazy"><span class="vc-n">${i + 1}</span></button>
      <div class="vc-body"><b>${esc(v.title)}</b><small>${esc(v.channelTitle)}</small>
        <div class="vc-bar"><i style="width:${mine ? pct : 0}%"></i></div>
        <div class="vc-foot"><span>${mine ? `${pct}% · ${nfFull.format(v.votes || 0)} صوت` : 'صوّت عشان تشوف النتيجة'}</span>
        <button class="vc-btn" data-vote="${esc(v.id)}">${mine === v.id ? '✓ صوتك' : 'صوّت'}</button></div></div></div>`;
  }).join('');
  $('weekSub').textContent = `صوّت لأقوى مقطع هالأسبوع. الفائز يدخل قاعة المشاهير. ${total ? '· ' + nfFull.format(total) + ' صوت للحين' : ''}`;
}
$('voteBox').addEventListener('click', async e => {
  const b = e.target.closest('[data-vote]'); if (!b || !META?.week) return;
  try {
    const r = await api('/api/vote', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MT': '1' }, body: JSON.stringify({ id: b.dataset.vote }) });
    store.set('mt_vote_' + META.week.key, r.mine);
    META.week.candidates.forEach(v => v.votes = r.votes[v.id] || 0);
    renderWeek(META.week); toast('انحسب صوتك');
  } catch { toast('ما قدرنا نحسب صوتك، جرّب بعد شوي'); }
});

// ---------- مباشر الحين ----------
function renderLive(list) {
  $('live').hidden = !list?.length;
  if (!list?.length) return;
  $('liveRow').innerHTML = list.map(v => { cache.set(v.id, { ...v, live: true }); return `<button class="lv" data-v="${esc(v.id)}"><span class="lv-img">${thumbOk(v.thumb) ? `<img src="${esc(v.thumb)}" alt="" loading="lazy">` : ''}</span><span><b>${esc(v.channelTitle)}</b><small>${esc(v.title)}</small></span></button>`; }).join('');
}

// ---------- الخريطة ----------
function renderMap(list) {
  const has = list?.some(p => p.count);
  $('map').hidden = !has;
  if (!has) return;
  $('pins').innerHTML = list.map(p => `<button class="pin-btn${p.count ? '' : ' off'}${state.place === p.id ? ' on' : ''}" data-place="${esc(p.id)}" style="left:${p.x}%;top:${p.y}%" aria-label="${esc(p.name)}"><i></i><span>${esc(p.name)}</span></button>`).join('');
}
$('pins').addEventListener('click', e => {
  const b = e.target.closest('[data-place]'); if (!b) return;
  const p = META.places.find(x => x.id === b.dataset.place); if (!p) return;
  $('pins').querySelectorAll('.pin-btn').forEach(x => x.classList.toggle('on', x === b));
  $('placeCard').innerHTML = `<span class="eyebrow">مكان في المدينة</span><h3>${esc(p.name)}</h3><p class="sub">${p.count ? `${nfFull.format(p.count)} مقطع صار هنا` : 'ما في مقاطع هنا للحين'}</p>
    ${p.count ? `<div class="st-acts"><button class="btn primary sm" data-pgo="${esc(p.id)}">شوف المقاطع</button><button class="btn outline sm" data-ptv="${esc(p.id)}">شغّلها ورا بعض</button></div>` : ''}`;
});
$('placeCard').addEventListener('click', async e => {
  const g = e.target.closest('[data-pgo]'), t = e.target.closest('[data-ptv]');
  if (g) filterArchive('place', g.dataset.pgo);
  if (t) { try { const r = await api('/api/videos?' + new URLSearchParams({ place: t.dataset.ptv, sort: 'views', limit: 60 })); startTV(r.items, META.places.find(x => x.id === t.dataset.ptv)?.name); } catch {} }
});

// ---------- العصابات والفصائل ----------
function renderFacs(list) {
  $('facs').hidden = !list?.length;
  if (!list?.length) return;
  $('rowFacs').innerHTML = list.map(c => `<button class="fac" data-fac="${esc(c.id)}" aria-pressed="${c.id === state.fac}">
    <span class="fac-img">${thumbOk(c.thumb) ? `<img src="${esc(c.thumb)}" alt="" loading="lazy">` : ''}</span><span class="fac-txt"><b>${esc(c.name)}</b><small>${nfFull.format(c.count)} مقطع</small></span></button>`).join('');
}
$('rowFacs').addEventListener('click', e => {
  const b = e.target.closest('[data-fac]'); if (!b) return;
  state.fac = b.dataset.fac; renderFacs(META.factions); filterArchive('fac', state.fac);
});

// ---------- الأرقام القياسية ----------
const REC_ICON = { views: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', long: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/>', likes: '<path d="M12 20s-7-4.4-9.2-8.6C1.2 8.2 3 4.5 6.6 4.5c2 0 3.4 1.1 4.4 2.6 1-1.5 2.4-2.6 4.4-2.6 3.6 0 5.4 3.7 3.8 6.9C19 15.6 12 20 12 20z"/>', active: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>', chviews: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>', month: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', event: '<path d="m12 2 2.4 4.9 5.4.8-3.9 3.8.9 5.3L12 14.3 7.2 16.8l.9-5.3L4.2 7.7l5.4-.8z"/>' };
const dMonth = new Intl.DateTimeFormat('ar-u-nu-latn', { month: 'long', year: 'numeric' });
function renderRecords(list) {
  $('records').hidden = !list?.length;
  if (!list?.length) return;
  $('recGrid').innerHTML = list.map(r => {
    const val = r.unit === 'duration' ? fmtDur(r.value) : (r.value >= 10000 ? nf.format(r.value) : nfFull.format(r.value));
    const unit = r.unit === 'duration' ? 'ساعة:دقيقة' : r.unit;
    let sub = '', attr = '';
    if (r.video) { sub = r.video.title + ' · ' + r.video.channelTitle; attr = `data-v="${esc(r.video.id)}"`; cache.set(r.video.id, r.video); }
    if (r.channel) { sub = r.channel.title; attr = `data-stv="${esc(r.channel.id)}"`; }
    if (r.month) { try { sub = dMonth.format(new Date(r.month + '-15')); } catch {} }
    if (r.event) { sub = r.event.title; attr = `data-ev="${esc(r.event.id)}"`; }
    return `<button class="rec" ${attr}><span class="ci"><svg viewBox="0 0 24 24">${REC_ICON[r.k] || REC_ICON.event}</svg></span><small>${esc(r.label)}</small><b>${esc(val)} <em>${esc(unit)}</em></b><span class="rec-sub">${esc(sub)}</span></button>`;
  }).join('');
}
$('recGrid').addEventListener('click', e => {
  const s1 = e.target.closest('[data-stv]'), ev = e.target.closest('[data-ev]');
  if (s1) openStreamer(s1.dataset.stv);
  if (ev) openEvent(ev.dataset.ev);
});

// ---------- قاعة المشاهير ----------
const dWeek = new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
function renderHall(list) {
  $('hallSec').hidden = !list?.length;
  if (!list?.length) return;
  $('rowHall').innerHTML = list.map(h => card(h.video).replace('<div class="c-title">', `<div class="hall-tag">🏆 أسبوع ${esc(dWeek.format(new Date(h.week)))} · ${nfFull.format(h.votes)} صوت</div><div class="c-title">`)).join('');
}

let stAll = false;
function renderStreamers(all) {
  stAll = all;
  const list = META.channels, st = all ? list : list.slice(0, 12);
  $('streamers').hidden = !st.length;
  $('stGrid').innerHTML = st.map((c, i) => `<button class="st" data-ch="${esc(c.id)}">${avOk(c.avatar)
    ? `<img class="av" src="${esc(c.avatar)}" alt="" loading="lazy">`
    : `<span class="av" style="background:${AV[i % AV.length]}">${esc([...c.title.trim()][0] || '؟')}</span>`}<span><b>${esc(c.title)}</b><span>${nfFull.format(c.count)} مقطع · ${nf.format(c.views)} مشاهدة</span></span></button>`).join('');
  $('stMore').hidden = list.length <= 12;
  $('stMore').textContent = all ? 'عرض أقل' : `عرض كل الستريمرز (${nfFull.format(list.length)})`;
}
$('stMore').onclick = () => renderStreamers(!stAll);
function renderTypes() {
  if (!META) return;
  const t = META.types || {};
  $('types').innerHTML = [['', 'الكل', META.count], ['clips', 'كليبات قصيرة', t.clips], ['videos', 'فيديوهات', t.videos], ['streams', 'بثوث كاملة', t.streams]]
    .map(([k, l, n]) => `<button role="tab" data-t="${k}" aria-selected="${k === state.type}">${l}<small>${nfFull.format(n || 0)}</small></button>`).join('');
}
$('types').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; state.type = b.dataset.t; renderTypes(); loadGrid(); });
function renderYears() {
  if (!META) return;
  $('years').innerHTML = [{ y: '', n: META.count }, ...META.years].map(y => `<button class="chip" data-y="${esc(y.y)}" aria-pressed="${y.y === state.year}">${y.y || 'كل السنوات'}<small>${nfFull.format(y.n)}</small></button>`).join('');
}
$('years').addEventListener('click', e => { const b = e.target.closest('[data-y]'); if (!b) return; state.year = b.dataset.y; renderYears(); loadGrid(); });
$('stGrid').addEventListener('click', e => { const b = e.target.closest('[data-ch]'); if (b) openStreamer(b.dataset.ch); });
function filterArchive(k, v) {
  state[k] = v; if (k === 'channel') $('channel').value = v;
  renderActive(); loadGrid();
  $('archive').scrollIntoView({ behavior: 'smooth' });
}

// ---------- الأرشيف ----------
let reqN = 0;
const filterQS = extra => new URLSearchParams({ q: state.q, channel: state.channel, sort: state.sort, year: state.year, type: state.type, cat: state.cat, char: state.char, fac: state.fac, place: state.place, ...extra });
async function loadGrid(append = false) {
  const n = ++reqN;
  if (!append) { state.offset = 0; $('grid').innerHTML = Array(8).fill('<div class="card skel"><div class="thumb"></div><div class="c-title"></div></div>').join(''); }
  try {
    const r = await api('/api/videos?' + filterQS({ offset: state.offset, limit: 24 }));
    if (n !== reqN) return;
    state.total = r.total;
    const html = r.items.map(v => card(v)).join('');
    if (append) $('grid').insertAdjacentHTML('beforeend', html);
    else $('grid').innerHTML = html || (META?.count
      ? '<div class="empty"><h3>ما لقينا شي</h3>جرّب كلمة ثانية أو غيّر الفلتر.</div>'
      : '<div class="empty"><h3>الأرشيف يتجهّز</h3>الموقع يجمع المقاطع من يوتيوب الحين، ارجع بعد شوي.</div>');
    state.offset += r.items.length;
    $('more').hidden = state.offset >= r.total;
    $('playAll').hidden = !r.total;
    $('archCount').textContent = r.total ? `${nfFull.format(r.total)} مقطع` : '';
  } catch {
    if (n === reqN && !append) $('grid').innerHTML = '<div class="empty"><h3>صار خطأ في التحميل</h3>حدّث الصفحة وجرّب مرة ثانية.</div>';
  }
}
$('more').onclick = () => loadGrid(true);
let tq;
const setQ = v => { clearTimeout(tq); tq = setTimeout(() => { state.q = v.trim(); loadGrid(); }, 280); };
$('q').addEventListener('input', e => { $('navQ').value = e.target.value; setQ(e.target.value); });
$('navQ').addEventListener('input', e => { $('q').value = e.target.value; setQ(e.target.value); });
$('navQ').addEventListener('keydown', e => { if (e.key === 'Enter') $('archive').scrollIntoView({ behavior: 'smooth' }); });
$('channel').onchange = e => { state.channel = e.target.value; renderActive(); loadGrid(); };
$('sort').onchange = e => { state.sort = e.target.value; loadGrid(); };

// ---------- الإعجاب ----------
let liked = new Set(store.get('mt_liked', []));
async function toggleLike(id) {
  const on = !liked.has(id);
  on ? liked.add(id) : liked.delete(id);
  store.set('mt_liked', [...liked].slice(-2000));
  setLikeUI(id, (cache.get(id)?.likes || 0) + (on ? 1 : -1));
  try {
    const r = await api('/api/like/' + id, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MT': '1' }, body: JSON.stringify({ on }) });
    const v = cache.get(id); if (v) v.likes = r.likes;
    setLikeUI(id, r.likes);
  } catch { toast('ما قدرنا نحفظ إعجابك، جرّب بعد شوي'); }
}
function setLikeUI(id, n) {
  $('pLike').setAttribute('aria-pressed', liked.has(id));
  $('pLikes').textContent = nfFull.format(Math.max(0, n || 0));
}

// ---------- المشغّل ----------
const player = $('player');
let lastFocus = null, curId = null;
async function openPlayer(id, fromUrl) {
  if (!idOk(id)) return;
  let v = cache.get(id);
  if (!v) { try { v = await api('/api/video/' + id); cache.set(id, v); } catch { toast('المقطع مو موجود'); return; } }
  lastFocus = document.activeElement; curId = id;
  $('pFrame').innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&hl=ar" title="${esc(v.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  $('pTitle').textContent = v.title;
  $('pCh').innerHTML = (avOk(v.avatar) ? `<img src="${esc(v.avatar)}" alt="">` : '') + esc(v.channelTitle);
  $('pCh').dataset.ch = v.channelId || '';
  $('pMeta').textContent = [v.live ? 'بث مباشر الحين' : fmtDate(v.publishedAt), v.views ? nfFull.format(v.views) + ' مشاهدة' : ''].filter(Boolean).join('  ·  ');
  setSaveUI(id);
  $('pDesc').textContent = (v.desc || '').trim();
  setLikeUI(id, v.likes || 0);
  const url = location.origin + '/v/' + id, txt = v.title + ' — ' + (META?.siteName || 'أرشيف ميستري تاون');
  $('shWa').href = 'https://wa.me/?text=' + encodeURIComponent(txt + '\n' + url);
  $('shSc').href = 'https://www.snapchat.com/scan?attachmentUrl=' + encodeURIComponent(url);
  $('shX').href = 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(txt) + '&url=' + encodeURIComponent(url);
  player.hidden = false; document.body.style.overflow = 'hidden';
  player.querySelector('.p-close').focus();
  if (!fromUrl && location.pathname !== '/v/' + id) history.pushState({ v: id }, '', '/v/' + id);
  $('pMore').innerHTML = ''; $('pMoreH').hidden = true;
  try {
    const r = await api('/api/videos?' + new URLSearchParams({ channel: v.channelId, limit: 12 }));
    const more = r.items.filter(x => x.id !== id);
    if (more.length) { $('pMore').innerHTML = more.map(x => card(x)).join(''); $('pMoreH').hidden = false; }
  } catch {}
}
function closePlayer(fromPop) {
  if (player.hidden) return;
  player.hidden = true; $('pFrame').innerHTML = ''; curId = null;
  if ([...document.querySelectorAll('.evpage')].every(x => x.hidden)) document.body.style.overflow = '';
  if (!fromPop && location.pathname.startsWith('/v/')) history.pushState({}, '', curEvent ? '/e/' + curEvent : curSt ? '/s/' + curSt : '/');
  lastFocus?.focus?.();
}
player.addEventListener('click', e => { if (e.target.closest('[data-close]')) closePlayer(); });
$('pLike').onclick = () => curId && toggleLike(curId);
$('pCh').onclick = () => { const ch = $('pCh').dataset.ch; if (ch) { closePlayer(); openStreamer(ch); } };

// ---------- قائمتي ----------
let later = store.get('mt_later', []);
function setSaveUI(id) {
  const on = later.includes(id);
  $('pSave').setAttribute('aria-pressed', on);
  $('pSave').querySelector('span').textContent = on ? 'محفوظ' : 'أشوفه بعدين';
}
function myCount() { const n = later.length; $('myCount').hidden = !n; $('myCount').textContent = n > 99 ? '99+' : n; }
$('pSave').onclick = () => {
  if (!curId) return;
  later = later.includes(curId) ? later.filter(x => x !== curId) : [...later, curId].slice(-100);
  store.set('mt_later', later); setSaveUI(curId); myCount();
  toast(later.includes(curId) ? 'انحفظ في قائمتي' : 'انشال من قائمتي');
};
let myTab = 'later', myItems = [];
async function openMy() {
  $('myPage').hidden = false; document.body.style.overflow = 'hidden';
  $('myLaterN').textContent = nfFull.format(later.length);
  $('myLikedN').textContent = nfFull.format(liked.size);
  await drawMy();
}
async function drawMy() {
  $('myTabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.my === myTab));
  const ids = myTab === 'later' ? later : [...liked];
  if (!ids.length) { myItems = []; $('myGrid').innerHTML = `<div class="empty"><h3>${myTab === 'later' ? 'ما حفظت شي للحين' : 'ما عجبك شي للحين'}</h3>${myTab === 'later' ? 'افتح أي مقطع واضغط «أشوفه بعدين».' : 'افتح أي مقطع واضغط القلب.'}</div>`; $('myPlay').hidden = true; return; }
  try {
    const r = await api('/api/videos?' + new URLSearchParams({ ids: ids.slice(-100).join(','), sort: 'saved', limit: 60 }));
    myItems = r.items;
    $('myGrid').innerHTML = r.items.map(v => card(v)).join('') || '<div class="empty"><h3>المقاطع انشالت من الأرشيف</h3></div>';
    $('myPlay').hidden = !r.items.length;
  } catch { $('myGrid').innerHTML = '<div class="empty"><h3>صار خطأ</h3></div>'; }
}
$('myTabs').addEventListener('click', e => { const b = e.target.closest('[data-my]'); if (!b) return; myTab = b.dataset.my; drawMy(); });
$('myBtn').onclick = openMy;
$('myClose').onclick = () => closePage('myPage');
$('myPlay').onclick = () => startTV(myItems, 'قائمتي');
myCount();

// ---------- صفحة الستريمر ----------
let curSt = null, stTop = [];
async function openStreamer(id, fromUrl) {
  let s1;
  try { s1 = await api('/api/streamer/' + id); } catch { toast('القناة مو موجودة'); return; }
  curSt = id; stTop = s1.top;
  $('stAv').innerHTML = avOk(s1.avatar) ? `<img src="${esc(s1.avatar)}" alt="">` : `<b>${esc([...s1.title.trim()][0] || '؟')}</b>`;
  $('stName').textContent = s1.title;
  $('stStats').innerHTML = [['مقطع', nfFull.format(s1.count)], ['مشاهدة', nf.format(s1.views)], ['كليب قصير', nfFull.format(s1.clips)], ['بث كامل', nfFull.format(s1.streams)], ['قلب', nfFull.format(s1.likes)]]
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('');
  $('stTop').innerHTML = s1.top.map(v => card(v)).join('');
  $('stFirsts').innerHTML = `<div><h3 class="ev-h">أول مقطع له في السيرفر</h3>${card(s1.first)}</div><div><h3 class="ev-h">آخر مقطع</h3>${card(s1.last)}</div>`;
  $('stPage').hidden = false; $('stPage').scrollTop = 0; document.body.style.overflow = 'hidden';
  if (!fromUrl && location.pathname !== '/s/' + id) history.pushState({ s: id }, '', '/s/' + id);
}
function closePage(pid, fromPop) {
  if ($(pid).hidden) return;
  $(pid).hidden = true;
  if (pid === 'stPage') curSt = null;
  if ([...document.querySelectorAll('.evpage,.player')].every(x => x.hidden)) document.body.style.overflow = '';
  if (!fromPop && pid === 'stPage' && location.pathname.startsWith('/s/')) history.pushState({}, '', '/');
}
$('stClose').onclick = () => closePage('stPage');
$('stPlay').onclick = () => startTV(stTop, $('stName').textContent);
$('stAll').onclick = () => { const id = curSt; closePage('stPage'); filterArchive('channel', id); };
$('pShare').onclick = async () => {
  try { await navigator.clipboard.writeText(location.origin + '/v/' + curId); toast('انسخ الرابط'); }
  catch { toast(location.origin + '/v/' + curId); }
};

// ---------- صفحة الحدث ----------
let curEvent = null, evVideos = [];
async function openEvent(id, fromUrl) {
  let e;
  try { e = await api('/api/event/' + id); } catch { toast('الحدث مو موجود'); return; }
  curEvent = id; evVideos = e.videos;
  $('evHero').style.backgroundImage = thumbOk(e.thumb) ? `url('${e.thumb}')` : '';
  $('evDate').textContent = fmtDate(e.date);
  $('evTitle').textContent = e.title;
  $('evDesc').textContent = e.desc;
  $('evCount').textContent = `${nfFull.format(e.videos.length)} مقطع من الحدث، مرتبة من أول لحظة`;
  $('evGrid').innerHTML = e.videos.map(v => card(v)).join('') || '<div class="empty"><h3>ما في مقاطع للحين</h3></div>';
  $('evPlay').hidden = !e.videos.length;
  $('evPage').hidden = false; $('evPage').scrollTop = 0; document.body.style.overflow = 'hidden';
  $('evClose').focus();
  if (!fromUrl && location.pathname !== '/e/' + id) history.pushState({ e: id }, '', '/e/' + id);
}
function closeEvent(fromPop) {
  if ($('evPage').hidden) return;
  $('evPage').hidden = true; curEvent = null;
  if (player.hidden) document.body.style.overflow = '';
  if (!fromPop) history.pushState({}, '', '/');
}
$('evClose').onclick = () => closeEvent();
$('evPlay').onclick = () => startTV(evVideos, 'الحدث: ' + $('evTitle').textContent);

// ---------- وضع التلفزيون ----------
let tvQ = [], tvI = 0, tvYT = null, tvLabel = '';
function loadYT() {
  if (window.YT?.Player) return Promise.resolve();
  return new Promise((ok, bad) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); ok(); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.onerror = bad;
    document.head.appendChild(s);
  });
}
async function startTV(list, label) {
  list = (list || []).filter(v => idOk(v.id));
  if (!list.length) { toast('ما في مقاطع للتشغيل'); return; }
  closePlayer();
  tvQ = list; tvI = 0; tvLabel = label || 'تلفزيون ميستري تاون';
  list.forEach(v => cache.set(v.id, v));
  $('tv').hidden = false; document.body.style.overflow = 'hidden';
  try { await loadYT(); } catch { toast('ما قدرنا نشغّل التلفزيون'); stopTV(); return; }
  if (tvYT) { tvYT.loadVideoById(tvQ[0].id); }
  else tvYT = new YT.Player('tvPlayer', {
    host: 'https://www.youtube-nocookie.com', videoId: tvQ[0].id,
    playerVars: { autoplay: 1, rel: 0, playsinline: 1, hl: 'ar' },
    events: {
      onReady: e => e.target.playVideo(),
      onStateChange: e => { if (e.data === 0) tvStep(1); },
      onError: () => tvStep(1),
    },
  });
  tvInfo();
}
function tvInfo() {
  const v = tvQ[tvI]; if (!v) return;
  $('tvTitle').textContent = v.title;
  $('tvMeta').textContent = [tvLabel, v.channelTitle].filter(Boolean).join('  ·  ');
  $('tvCount').textContent = `${nfFull.format(tvI + 1)} / ${nfFull.format(tvQ.length)}`;
}
function tvStep(d) {
  if (!tvQ.length) return;
  tvI = (tvI + d + tvQ.length) % tvQ.length;
  tvYT?.loadVideoById?.(tvQ[tvI].id); tvInfo();
}
function stopTV() {
  $('tv').hidden = true; tvYT?.stopVideo?.();
  if (player.hidden && [...document.querySelectorAll('.evpage')].every(x => x.hidden)) document.body.style.overflow = '';
}
$('tvNext').onclick = () => tvStep(1);
$('tvPrev').onclick = () => tvStep(-1);
$('tvClose').onclick = stopTV;
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
$('tvBtn').onclick = async () => {
  try {
    const r = await api('/api/videos?' + new URLSearchParams({ type: 'clips', sort: 'views', limit: 60 }));
    startTV(shuffle(r.items), 'أقوى الكليبات');
  } catch { toast('ما قدرنا نشغّل التلفزيون'); }
};
$('playAll').onclick = async () => {
  try {
    const r = await api('/api/videos?' + filterQS({ limit: 60 }));
    startTV(r.items, 'من الأرشيف');
  } catch { toast('ما قدرنا نشغّل المقاطع'); }
};

// ---------- التنقل ----------
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!$('tv').hidden) stopTV(); else if (!player.hidden) closePlayer(); else if (!$('myPage').hidden) closePage('myPage'); else if (!$('stPage').hidden) closePage('stPage'); else closeEvent();
});
function route(fromUrl) {
  const v = /^\/v\/([\w-]{11})$/.exec(location.pathname), ev = /^\/e\/([a-f0-9]{10})$/.exec(location.pathname), st = /^\/s\/(UC[\w-]{22})$/.exec(location.pathname);
  if (v) openPlayer(v[1], fromUrl); else closePlayer(true);
  if (ev) { if (curEvent !== ev[1]) openEvent(ev[1], fromUrl); } else if (!v) closeEvent(true);
  if (st) { if (curSt !== st[1]) openStreamer(st[1], fromUrl); } else if (!v) closePage('stPage', true);
}
addEventListener('popstate', () => route(true));

let tt;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2200); }

// ---------- صورة الخلفية (لو موجودة) ----------
{
  const put = url => { const d = document.createElement('div'); d.className = 'photo'; d.style.backgroundImage = `url('${url}')`; $('hero').prepend(d); requestAnimationFrame(() => d.classList.add('on')); };
  const tryImg = (url, next) => { const im = new Image(); im.onload = () => put(url); im.onerror = () => next && tryImg(next); im.src = url; };
  if (matchMedia('(max-width: 600px)').matches) tryImg('/bg-mobile.jpg', '/bg.jpg'); else tryImg('/bg.jpg');
}

// ---------- البداية ----------
api('/api/meta').then(renderMeta).catch(() => {});
loadGrid();
route(true);
}
