{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('ar-u-nu-latn', { notation: 'compact', maximumFractionDigits: 1 });
const nfFull = new Intl.NumberFormat('ar-u-nu-latn');
const df = new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
const dShort = new Intl.DateTimeFormat('ar-u-nu-latn', { month: 'short', year: 'numeric' });
const fmtDate = (s, short) => { try { return (short ? dShort : df).format(new Date(s)); } catch { return ''; } };
const fmtDur = s => { if (!s) return ''; const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const thumbOk = u => /^https:\/\/i\.ytimg\.com\//.test(u || '');
const idOk = id => /^[\w-]{11}$/.test(id || '');
const api = async (p) => { const r = await fetch(p); if (!r.ok) throw new Error(r.status); return r.json(); };
const cache = new Map();

let META = null, state = { q: '', channel: '', sort: 'new', year: '', type: '', offset: 0, total: 0 };
const avOk = u => /^https:\/\/yt3\.(ggpht|googleusercontent)\.com\//.test(u || '');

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
    </div>
    <div class="c-title">${esc(v.title)}</div>
    <div class="c-meta"><span class="ch">${avOk(v.avatar) ? `<img src="${esc(v.avatar)}" alt="" loading="lazy">` : ''}${esc(v.channelTitle)}</span><span>${fmtDate(v.publishedAt, true)}</span>${v.views ? `<span>${nf.format(v.views)} مشاهدة</span>` : ''}</div>
  </button>`;
}
document.addEventListener('click', e => {
  const c = e.target.closest('[data-v]');
  if (c) { e.preventDefault(); openPlayer(c.dataset.v); }
});

// ---------- الصفوف ----------
function fillRow(rowId, secId, list, opts) {
  const sec = $(secId);
  if (!list?.length) { sec.hidden = true; return; }
  sec.hidden = false;
  $(rowId).innerHTML = list.map(v => card(v, opts)).join('');
}
document.querySelectorAll('.arrows').forEach(box => {
  const row = $(box.dataset.for);
  box.innerHTML = `<button aria-label="السابق"><svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg></button><button aria-label="التالي"><svg viewBox="0 0 24 24"><path d="m15 6-6 6 6 6"/></svg></button>`;
  const [prev, next] = box.querySelectorAll('button');
  const step = d => row.scrollBy({ left: d * row.clientWidth * 0.85, behavior: 'smooth' });
  prev.onclick = () => step(1); next.onclick = () => step(-1); // اتجاه عربي
});

// ---------- الواجهة ----------
const AV = ['#e3243f', '#7c3aed', '#0ea5e9', '#10b981', '#f59e0b', '#ec4899', '#6366f1', '#14b8a6'];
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
  const hero = m.pinned[0] || m.top[0];
  if (hero) { cache.set(hero.id, hero); $('heroPlay').hidden = false; $('heroPlay').onclick = () => openPlayer(hero.id); }

  fillRow('rowBig', 'big', m.pinned, { noPin: true });
  fillRow('rowTop', 'topSec', m.top);
  fillRow('rowStream', 'streamSec', m.streams);
  fillRow('rowNew', 'newSec', m.latest);

  $('channel').innerHTML = '<option value="">كل الستريمرز</option>' + m.channels.map(c => `<option value="${esc(c.id)}">${esc(c.title)} (${c.count})</option>`).join('');
  $('channel').value = state.channel;
  renderYears(); renderTypes();
  renderStreamers(false);
  if (m.lastFetch) $('upd').textContent = 'آخر تحديث: ' + new Intl.DateTimeFormat('ar-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(m.lastFetch));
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
$('stGrid').addEventListener('click', e => {
  const b = e.target.closest('[data-ch]'); if (!b) return;
  state.channel = b.dataset.ch; $('channel').value = state.channel; loadGrid();
  $('archive').scrollIntoView({ behavior: 'smooth' });
});

// ---------- الأرشيف ----------
let reqN = 0;
async function loadGrid(append = false) {
  const n = ++reqN;
  if (!append) { state.offset = 0; $('grid').innerHTML = Array(8).fill('<div class="card skel"><div class="thumb"></div><div class="c-title"></div></div>').join(''); }
  const qs = new URLSearchParams({ q: state.q, channel: state.channel, sort: state.sort, year: state.year, type: state.type, offset: state.offset, limit: 24 });
  try {
    const r = await api('/api/videos?' + qs);
    if (n !== reqN) return;
    state.total = r.total;
    const html = r.items.map(v => card(v)).join('');
    if (append) $('grid').insertAdjacentHTML('beforeend', html);
    else $('grid').innerHTML = html || (META?.count
      ? '<div class="empty"><h3>ما لقينا شي</h3>جرّب كلمة ثانية أو غيّر الفلتر.</div>'
      : '<div class="empty"><h3>الأرشيف يتجهّز</h3>الموقع يجمع المقاطع من يوتيوب الحين، ارجع بعد شوي.</div>');
    state.offset += r.items.length;
    $('more').hidden = state.offset >= r.total;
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
$('channel').onchange = e => { state.channel = e.target.value; loadGrid(); };
$('sort').onchange = e => { state.sort = e.target.value; loadGrid(); };

// ---------- المشغّل ----------
const player = $('player');
let lastFocus = null;
async function openPlayer(id, fromUrl) {
  if (!idOk(id)) return;
  let v = cache.get(id);
  if (!v) { try { v = await api('/api/video/' + id); cache.set(id, v); } catch { toast('المقطع مو موجود'); return; } }
  lastFocus = document.activeElement;
  $('pFrame').innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&hl=ar" title="${esc(v.title)}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
  $('pTitle').textContent = v.title;
  $('pMeta').textContent = [v.channelTitle, fmtDate(v.publishedAt), v.views ? nfFull.format(v.views) + ' مشاهدة' : ''].filter(Boolean).join('  ·  ');
  $('pDesc').textContent = (v.desc || '').trim();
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
  player.hidden = true; $('pFrame').innerHTML = ''; document.body.style.overflow = '';
  if (!fromPop && location.pathname.startsWith('/v/')) history.pushState({}, '', '/');
  lastFocus?.focus?.();
}
player.addEventListener('click', e => { if (e.target.closest('[data-close]')) closePlayer(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closePlayer(); });
addEventListener('popstate', () => {
  const m = /^\/v\/([\w-]{11})$/.exec(location.pathname);
  if (m) openPlayer(m[1], true); else closePlayer(true);
});
$('pShare').onclick = async () => {
  try { await navigator.clipboard.writeText(location.href); toast('انسخ الرابط'); }
  catch { toast(location.href); }
};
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
const m0 = /^\/v\/([\w-]{11})$/.exec(location.pathname);
if (m0) openPlayer(m0[1], true);
}
