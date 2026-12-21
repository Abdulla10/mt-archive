{
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('ar-u-nu-latn');
const nc = new Intl.NumberFormat('ar-u-nu-latn', { notation: 'compact', maximumFractionDigits: 1 });
const dt = s => s ? new Intl.DateTimeFormat('ar-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(s)) : '—';
const dm = s => new Intl.DateTimeFormat('ar-u-nu-latn', { month: 'long', year: 'numeric' }).format(new Date(s));

async function api(path, body) {
  const r = await fetch('/api/admin/' + path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-MT': '1' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== 'login') { showLogin(); throw new Error('سجّل دخول'); }
  if (!r.ok) throw new Error(j.error || 'صار خطأ');
  return j;
}
// الأقسام اللي ما تخص صلاحيتك تنخفي، وطلباتها اللي بالخلفية تنرفض بهدوء
window.addEventListener('unhandledrejection', e => { if (/صلاحية/.test(e.reason?.message || '')) e.preventDefault(); });
let tt;
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2400); }
function msg(el, text, ok) { el.textContent = text; el.className = 'msg ' + (ok === true ? 'ok' : ok === false ? 'bad' : ''); }

// ---------- الدخول ----------
function showLogin() { $('app').hidden = true; $('login').hidden = false; $('pw').focus(); }
$('loginForm').onsubmit = async e => {
  e.preventDefault(); $('loginErr').textContent = '';
  try {
    const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: $('pw').value, user: $('lu').value.trim() }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'ما قدرنا ندخل');
    $('pw').value = ''; start();
  } catch (err) { $('loginErr').textContent = err.message; }
};
$('logout').onclick = async () => { try { await api('logout', {}); } catch {} showLogin(); };

// ---------- الحالة ----------
let S = null, settingsFilled = false;
async function loadStatus() {
  S = await api('status');
  $('cards').innerHTML = [
    [nf.format(S.total - S.hidden), 'مقطع ظاهر'], [nf.format(S.pinned), 'حدث كبير'],
    [nf.format(S.hidden), 'مقطع مخفي'], [S.running ? 'يجمع…' : dt(S.lastFetch).split('،')[0], S.running ? 'الحين' : 'آخر جمع'],
  ].map(([b, s]) => `<div class="stat"><b>${esc(b)}</b><span>${s}</span></div>`).join('');

  const alerts = [];
  if (!S.hasKey) alerts.push('ما في مفتاح يوتيوب. الموقع ما بيجمع شي لين تحط المفتاح في ملف الإعدادات (YOUTUBE_API_KEY).');
  if (S.lastError) alerts.push('آخر خطأ: ' + S.lastError);
  $('alert').hidden = !alerts.length; $('alert').innerHTML = alerts.map(esc).join('<br>');

  const from = new Date(S.backfillFrom), now = Date.now();
  if (S.backfillDone) { $('bfText').textContent = 'خلص. جمعنا كل المقاطع القديمة من بداية السيرفر.'; $('bfBar').style.width = '100%'; }
  else if (S.backfill) {
    const at = new Date(S.backfill.end);
    const pct = Math.min(100, Math.max(2, (now - at) / (now - from) * 100));
    $('bfText').textContent = `شغّال: وصلنا لمقاطع ${dm(at)}، ويرجع للورا كل يوم لين ${dm(from)}.`;
    $('bfBar').style.width = pct.toFixed(1) + '%';
  } else { $('bfText').textContent = 'بيبدأ مع أول جمع.'; $('bfBar').style.width = '0'; }
  $('qText').textContent = `${nf.format(S.quotaUsed)} من ${nf.format(S.quotaBudget)}`;
  $('qBar').style.width = Math.min(100, S.quotaUsed / S.quotaBudget * 100) + '%';

  $('chList').innerHTML = S.settings.channels.length
    ? S.settings.channels.map(c => `<li><span><b>${esc(c.title)}</b><small>${c.done ? 'انسحبت كل مقاطعه' : 'يسحب مقاطعه القديمة…'}</small></span><button class="x" data-rm="${esc(c.id)}" aria-label="حذف القناة">✕</button></li>`).join('')
    : '<li><span class="sub" style="margin:0">ما أضفت قنوات للحين.</span></li>';

  if (!settingsFilled) {
    $('sName').value = S.settings.siteName; $('sTag').value = S.settings.tagline;
    $('sTerms').value = S.settings.terms.join('\n'); $('sMatch').value = S.settings.match;
    settingsFilled = true;
  }
  fillChars(S.characters); fillFacs(S.factions);
  $('log').innerHTML = S.log.map(l => `<li><time>${esc(dt(l.t))}</time>${esc(l.msg)}</li>`).join('') || '<li>ما في عمليات للحين.</li>';
  $('fetchNow').disabled = S.running; $('fetchNow').textContent = S.running ? 'يجمع الحين…' : 'اجمع من يوتيوب الحين';
}

$('fetchNow').onclick = async () => { try { await api('fetch', {}); toast('بدأ الجمع، يحتاج دقيقة أو دقيقتين'); setTimeout(loadStatus, 1500); } catch (e) { toast(e.message); } };

$('addForm').onsubmit = async e => {
  e.preventDefault(); msg($('addMsg'), 'جاري الإضافة…');
  try { const v = await api('add', { url: $('addUrl').value }); msg($('addMsg'), 'انضاف: ' + v.title, true); $('addUrl').value = ''; loadVids(); loadStatus(); }
  catch (err) { msg($('addMsg'), err.message, false); }
};
$('chForm').onsubmit = async e => {
  e.preventDefault(); msg($('chMsg'), 'جاري البحث عن القناة…');
  try { await api('channel', { handle: $('chIn').value }); msg($('chMsg'), 'انضافت القناة، ومقاطعها بتنسحب في الجمع الجاي.', true); $('chIn').value = ''; loadStatus(); }
  catch (err) { msg($('chMsg'), err.message, false); }
};
$('chList').onclick = async e => {
  const b = e.target.closest('[data-rm]'); if (!b) return;
  if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'متأكد؟'; b.style.width = 'auto'; b.style.padding = '0 10px'; return; }
  try { await api('channel-remove', { id: b.dataset.rm }); toast('انحذفت القناة'); loadStatus(); } catch (err) { toast(err.message); }
};
$('setForm').onsubmit = async e => {
  e.preventDefault();
  try {
    await api('settings', { siteName: $('sName').value, tagline: $('sTag').value, terms: $('sTerms').value.split('\n'), match: $('sMatch').value });
    msg($('setMsg'), 'انحفظت', true); settingsFilled = false; loadStatus();
  } catch (err) { msg($('setMsg'), err.message, false); }
};

// ---------- المقاطع ----------
let V = { show: 'visible', q: '', offset: 0 }, vn = 0;
async function loadVids(append) {
  const n = ++vn;
  if (!append) V.offset = 0;
  const r = await api('videos?' + new URLSearchParams({ show: V.show, q: V.q, offset: V.offset, limit: 30 }));
  if (n !== vn) return;
  const html = r.items.map(v => `<div class="vi" data-id="${esc(v.id)}" data-ch="${esc(v.channelId)}" data-cht="${esc(v.channelTitle)}">
    <img src="${/^https:\/\/i\.ytimg\.com\//.test(v.thumb) ? esc(v.thumb) : ''}" alt="" loading="lazy">
    <div><h3>${v.dup ? '<span class="dupt">مكرر</span> ' : ''}${esc(v.title)}</h3><p>${esc(v.channelTitle)} · ${esc(new Date(v.publishedAt).toLocaleDateString('ar-u-nu-latn'))} · ${nc.format(v.views)} مشاهدة</p>
    <div class="vbtns">
      <button data-act="pin" class="${v.pinned ? 'on' : ''}">${v.pinned ? '★ حدث كبير' : '☆ حدث كبير'}</button>
      <button data-act="hide">${v.hidden ? 'إظهار' : 'إخفاء'}</button>
      <button data-act="ban" class="ban">حظر القناة</button>
      <a href="/v/${esc(v.id)}" target="_blank">شوفه في الموقع</a>
    </div></div></div>`).join('');
  if (append) $('vlist').insertAdjacentHTML('beforeend', html);
  else $('vlist').innerHTML = html || `<p class="sub">${V.show === 'hidden' ? 'ما في مقاطع مخفية.' : 'ما في مقاطع للحين.'}</p>`;
  V.offset += r.items.length; $('vmore').hidden = V.offset >= r.total;
}
$('vmore').onclick = () => loadVids(true);
let vt; $('vq').oninput = e => { clearTimeout(vt); vt = setTimeout(() => { V.q = e.target.value.trim(); loadVids(); }, 280); };
$('tabs').onclick = e => {
  const b = e.target.closest('[data-show]'); if (!b) return;
  V.show = b.dataset.show; $('tabs').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); loadVids();
};
$('vlist').onclick = async e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const row = b.closest('.vi'), id = row.dataset.id;
  try {
    if (b.dataset.act === 'ban') {
      if (!confirm(`تحظر قناة «${row.dataset.cht}»؟ كل مقاطعها بتنشال وما بتنضاف مرة ثانية.`)) return;
      const r = await api('ban-channel', { channelId: row.dataset.ch });
      toast(`انحظرت القناة وانشال ${r.removed} مقطع`); loadVids(); loadStatus(); return;
    }
    if (b.dataset.act === 'pin') { const on = !b.classList.contains('on'); await api('video/' + id, { pinned: on }); b.classList.toggle('on', on); b.textContent = on ? '★ حدث كبير' : '☆ حدث كبير'; toast(on ? 'صار حدث كبير' : 'انشال من الأحداث الكبيرة'); }
    else { await api('video/' + id, { hidden: V.show !== 'hidden' }); row.remove(); toast(V.show === 'hidden' ? 'رجع ظاهر' : 'انخفى من الموقع'); }
    loadStatus();
  } catch (err) { toast(err.message); }
};

// ---------- الأحداث ----------
let EV = { id: '', sel: [], cover: '' };
const thumbOk = u => /^https:\/\/i\.ytimg\.com\//.test(u || '');
function itRow(v, actions) {
  return `<div class="it" data-id="${esc(v.id)}"><img src="${thumbOk(v.thumb) ? esc(v.thumb) : ''}" alt="" loading="lazy"><div><b>${esc(v.title)}</b><small>${esc(v.channelTitle || '')} · ${esc((v.publishedAt || '').slice(0, 10))}</small></div><div class="acts">${actions}</div></div>`;
}
function drawSel() {
  $('evSelCount').textContent = `(${nf.format(EV.sel.length)})`;
  $('evSel').innerHTML = EV.sel.map(v => itRow(v, `<button type="button" data-cover class="${EV.cover === v.id ? 'on' : ''}" aria-label="صورة الغلاف">★</button><button type="button" data-rmv aria-label="شيل">✕</button>`)).join('');
}
$('evSel').onclick = e => {
  const row = e.target.closest('.it'); if (!row) return;
  if (e.target.closest('[data-rmv]')) { EV.sel = EV.sel.filter(v => v.id !== row.dataset.id); if (EV.cover === row.dataset.id) EV.cover = EV.sel[0]?.id || ''; }
  if (e.target.closest('[data-cover]')) EV.cover = row.dataset.id;
  drawSel();
};
let es;
$('evSearch').oninput = e => {
  clearTimeout(es);
  const q = e.target.value.trim();
  if (!q) { $('evPick').innerHTML = ''; return; }
  es = setTimeout(async () => {
    try {
      const r = await api('videos?' + new URLSearchParams({ q, limit: 12 }));
      $('evPick').innerHTML = r.items.map(v => itRow(v, EV.sel.some(x => x.id === v.id) ? '<button type="button" class="add" disabled>مضاف</button>' : '<button type="button" class="add" data-add>+ أضف</button>')).join('') || '<p class="sub">ما لقينا شي.</p>';
      $('evPick')._items = r.items;
    } catch {}
  }, 300);
};
$('evPick').onclick = e => {
  const b = e.target.closest('[data-add]'); if (!b) return;
  const id = b.closest('.it').dataset.id, v = ($('evPick')._items || []).find(x => x.id === id);
  if (v && !EV.sel.some(x => x.id === id)) { EV.sel.push(v); if (!EV.cover) EV.cover = id; drawSel(); }
  b.textContent = 'مضاف'; b.disabled = true;
};
$('evLinkAdd').onclick = async () => {
  try {
    const v = await api('add', { url: $('evLink').value });
    if (!EV.sel.some(x => x.id === v.id)) { EV.sel.push(v); if (!EV.cover) EV.cover = v.id; drawSel(); }
    $('evLink').value = ''; msg($('evMsg'), 'انضاف المقطع للحدث', true);
  } catch (err) { msg($('evMsg'), err.message, false); }
};
function resetEvent() {
  EV = { id: '', sel: [], cover: '' };
  $('evName').value = ''; $('evDescIn').value = ''; $('evDateIn').value = new Date().toLocaleDateString('en-CA');
  $('evFormTitle').textContent = 'سوّ حدث جديد'; $('evNew').hidden = true; drawSel(); if ($('rxBox')) $('rxBox').hidden = true;
}
$('evNew').onclick = resetEvent;
$('evForm').onsubmit = async e => {
  e.preventDefault();
  try {
    await api('event', { id: EV.id, title: $('evName').value, date: $('evDateIn').value, desc: $('evDescIn').value, videoIds: EV.sel.map(v => v.id), cover: EV.cover });
    msg($('evMsg'), 'انحفظ الحدث، ويطلع في الموقع خلال دقيقة', true); resetEvent(); loadEvents();
  } catch (err) { msg($('evMsg'), err.message, false); }
};
let EVS = [];
async function loadEvents() {
  try { EVS = (await api('events')).events; } catch { return; }
  $('evList').innerHTML = EVS.map(e => `<li data-id="${esc(e.id)}"><span><b>${esc(e.title)}</b><small>${esc(e.date)} · ${nf.format(e.videos.length)} مقطع</small></span><span class="acts"><a class="vbtn" href="/e/${esc(e.id)}" target="_blank">شوفه</a><button data-edit>تعديل</button><button data-del>حذف</button></span></li>`).join('') || '<li><span class="sub" style="margin:0">ما سويت أحداث للحين.</span></li>';
}
$('evList').onclick = async e => {
  const li = e.target.closest('li[data-id]'); if (!li) return;
  const ev = EVS.find(x => x.id === li.dataset.id); if (!ev) return;
  if (e.target.closest('[data-edit]')) {
    EV = { id: ev.id, sel: [...ev.videos], cover: ev.cover };
    $('evName').value = ev.title; $('evDateIn').value = ev.date; $('evDescIn').value = ev.desc || '';
    $('evFormTitle').textContent = 'تعديل: ' + ev.title; $('evNew').hidden = false; drawSel(); rxLoad(ev.id);
    $('evPanel').scrollIntoView({ behavior: 'smooth' });
  }
  const b = e.target.closest('[data-del]');
  if (b) {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'متأكد؟'; return; }
    try { await api('event-delete', { id: ev.id }); toast('انحذف الحدث'); loadEvents(); } catch (err) { toast(err.message); }
  }
};

// ---------- الشخصيات ----------
let charsFilled = false;
function fillChars(list) {
  if (charsFilled || !list) return;
  $('charsIn').value = list.map(c => `${c.name}: ${c.aliases.join('، ')}`).join('\n');
  charsFilled = true;
}
$('chForm2').onsubmit = async e => {
  e.preventDefault();
  const list = $('charsIn').value.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const [name, al] = l.split(/[:：]/);
    return { name: (name || '').trim(), aliases: (al || name || '').trim() };
  });
  try { await api('characters', { list }); msg($('charsMsg'), 'انحفظت الشخصيات', true); } catch (err) { msg($('charsMsg'), err.message, false); }
};

// ---------- العصابات ----------
let facsFilled = false;
function fillFacs(list) {
  if (facsFilled || !list) return;
  $('facsIn').value = list.map(c => `${c.name}: ${c.aliases.join('، ')}`).join('\n');
  facsFilled = true;
}
$('facForm').onsubmit = async e => {
  e.preventDefault();
  const list = $('facsIn').value.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const [name, al] = l.split(/[:：]/);
    return { name: (name || '').trim(), aliases: (al || name || '').trim() };
  });
  try { await api('factions', { list }); msg($('facsMsg'), 'انحفظت العصابات', true); } catch (err) { msg($('facsMsg'), err.message, false); }
};

// ---------- البداية ----------
let timer;
async function start() {
  try { await loadStatus(); } catch { return; }
  $('login').hidden = true; $('app').hidden = false;
  loadVids(); resetEvent(); loadEvents(); loadPortal(); loadKick(); setInterval(loadKick, 30000); loadClips(); setInterval(loadClips, 30000); loadKc(); setInterval(loadKc, 30000); loadHl(); setInterval(loadHl, 30000); loadRefs(); setInterval(loadRefs, 60000); loadCh(); setInterval(loadCh, 20000); whoInit(); arInit(); trInit(); vdInit(); dupLoad(); setInterval(() => { if (!document.hidden) dupLoad(); }, 20000); tmLoad(); muLoad(); orLoad(); setInterval(() => { if (!document.hidden && !$('orPanel').hidden) orTickUI(); }, 5000); loadEv(); setInterval(loadEv, 120000); loadStats(); setInterval(loadStats, 30000); loadSec(); setInterval(loadSec, 60000); loadCases(); loadDet(); loadBF(); loadSectors();
  clearInterval(timer); timer = setInterval(() => loadStatus().catch(() => {}), 15000);
}
start();

// ---------- البوابة ----------
let P = null;
async function loadPortal() {
  try { P = await api('portal'); } catch { return; }
  if ($('apList')) $('apList').innerHTML = P.approved.map(c => `<li><span>${esc(c.title)}</span>${c.fixed ? '<small class="sub">قناة ستريمر</small>' : `<span>${c.auto ? '<small class="sub">تلقائي</small>' : ''}<button class="mini" data-ap="${esc(c.id)}" data-on="0">إلغاء</button></span>`}</li>`).join('') || '<li class="sub">ما في</li>';
  if ($('cdList')) $('cdList').innerHTML = P.candidates.map(c => `<li><span>${esc(c.title)} <small class="sub">(${nf.format(c.n)} مقطع)</small><span class="smp">${esc(c.sample)}</span></span><button class="mini" data-ap="${esc(c.id)}" data-on="1">اعتماد</button></li>`).join('') || '<li class="sub">ما في</li>';
  $('nwList').innerHTML = P.news.map(n => `<li><span>${esc(n.title)}</span><span><button class="mini" data-nwe="${esc(n.id)}">تعديل</button><button class="mini" data-nwd="${esc(n.id)}">حذف</button></span></li>`).join('');
  $('qzList').innerHTML = P.quiz.map(q => `<li><span>${esc(q.q)}<span class="smp">✓ ${esc(q.opts[q.a])}</span></span><button class="mini" data-qzd="${esc(q.id)}">حذف</button></li>`).join('');
  if (document.activeElement !== $('kickList')) $('kickList').value = (P.kick || []).join('\n');
  const cur = $('bioKey').value;
  $('bioKey').innerHTML = P.entities.map(e => `<option value="${esc(e.key)}">${esc(e.name)}${P.bios[e.key] ? ' ✓' : ''}</option>`).join('');
  if (cur) $('bioKey').value = cur;
  $('bioText').value = P.bios[$('bioKey').value] || '';
}
$('kickForm').onsubmit = async e => {
  e.preventDefault();
  try { const r = await api('kick', { list: $('kickList').value }); $('kickList').value = r.kick.join('\n'); msg($('kickMsg'), 'انحفظت القائمة', true); } catch (err) { msg($('kickMsg'), err.message, false); }
};
const KS = { queued: 'بالانتظار', downloading: 'ينحفظ الحين…', saved: 'محفوظ ✓', failed: 'فشل', removed: 'انحذف', pruned: 'انحذف (الأرشيف وصل الحد)' };
async function loadKick() {
  let k; try { k = await api('kick-status'); } catch { return; }
  $('kickStat').textContent = `محفوظ: ${nf.format(k.saved)} بث · بالانتظار: ${nf.format(k.queued)} · المساحة المستخدمة: ${k.usedGB} من ${k.maxGB} جيجا · الدقة: ${k.quality} · الفاضي في السيرفر: ${k.freeGB} جيجا` + ` · مشتركين بالتنبيهات: ${nf.format(k.pushSubs || 0)}` + (k.lastError ? ` · آخر مشكلة: ${k.lastError}` : '');
  $('kickVods').innerHTML = k.items.filter(v => v.status !== 'removed' && v.status !== 'pruned').map(v => `<li><span>${esc(v.title)}<span class="smp">${esc(v.name)} · ${KS[v.status] || v.status}${v.size ? ' · ' + (v.size / 1e9).toFixed(1) + ' جيجا' : ''}${v.error ? ' · ' + esc(v.error) : ''}</span></span><button class="mini" data-kdel="${esc(v.uuid)}">حذف</button></li>`).join('') || '<li class="sub">للحين ما في بثوث</li>';
}
const CS = { queued: 'بالانتظار', working: 'تنقص الحين…', ready: 'جاهزة ✓', failed: 'فشلت' };
async function loadClips() {
  let l; try { l = await api('clips'); } catch { return; }
  $('clipList').innerHTML = l.map(c => `<li><span><a href="/c/${esc(c.id)}" target="_blank" rel="noopener">${esc(c.title)}</a><span class="smp">من بث ${esc(c.name)} · ${nf.format(c.dur)} ثانية · ${CS[c.status] || c.status} · ${nf.format(c.views)} مشاهدة${c.error ? ' · ' + esc(c.error) : ''}</span></span><button class="mini" data-cldel="${esc(c.id)}">حذف</button></li>`).join('') || '<li class="sub">للحين ما أحد قص لقطة</li>';
}
const PG = { home: 'الرئيسية', wiki: 'الموسوعة', quiz: 'التحدّي', reels: 'ريلز', r: 'ريلز (رابط كلب)', live: 'مباشر', news: 'الأخبار', kick: 'أرشيف كيك', multi: 'شاشة متعددة', clips: 'لقطات الجمهور', c: 'لقطة (رابط)', k: 'بث محفوظ (رابط)', v: 'مقطع (رابط)', versus: 'المواجهات', timeline: 'الخط الزمني', other: 'صفحات ثانية' };
const RF = { direct: 'دخلوا مباشرة أو من واتساب', x: 'إكس', google: 'قوقل', search: 'محركات بحث ثانية', whatsapp: 'واتساب', snapchat: 'سناب', tiktok: 'تيك توك', instagram: 'انستقرام', youtube: 'يوتيوب', kick: 'كيك', discord: 'دسكورد', old: 'الرابط القديم' };
const DV = { mobile: 'جوال 📱', desktop: 'كمبيوتر 💻' };
const AR_D = s => new Intl.DateTimeFormat('ar', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(s + 'T00:00:00Z'));
function bars(obj, names) {
  const e = Object.entries(obj || {}).sort((a, b) => b[1] - a[1]).slice(0, 8), tot = e.reduce((a, x) => a + x[1], 0) || 1;
  return e.map(([k, v]) => `<li><span>${esc(names[k] || k)}</span><b>${nf.format(v)} <small class="smp">(${Math.round(v / tot * 100)}٪)</small></b><em><s style="width:${Math.max(2, v / e[0][1] * 100)}%"></s></em></li>`).join('') || '<li class="sub">للحين ما في بيانات</li>';
}
fetch('/api/support').then(r => r.json()).then(d => { $('supUrl').value = d.url || ''; }).catch(() => {});
$('supForm').onsubmit = async e => {
  e.preventDefault(); $('supMsg').textContent = '';
  try { const r = await api('support', { url: $('supUrl').value }); $('supUrl').value = r.url; $('supMsg').textContent = r.url ? '✔ انحفظ، والزر بيطلع في الموقع خلال دقيقة' : '✔ انشال الزر من الموقع'; }
  catch (err) { $('supMsg').textContent = err.message; }
};
// ---------- ملفات القضايا ----------
let CSD = { cases: [] };
async function loadCases() {
  try { CSD = await api('cases'); } catch { return; }
  $('csList').innerHTML = CSD.cases.map(c => `<li><span><a href="/cases/${esc(c.id)}" target="_blank" rel="noopener">${esc(c.title)}</a><span class="smp">${esc(c.status)} · ${esc(c.date)} · ${c.videos.length} مقطع</span></span><span><button class="mini" data-csed="${esc(c.id)}">تعديل</button> <button class="mini" data-csdel="${esc(c.id)}">حذف</button></span></li>`).join('') || '<li class="sub">للحين ما في قضايا</li>';
}
function csFill(c = {}) {
  $('csId').value = c.id || ''; $('csTitle').value = c.title || ''; $('csStatus').value = c.status || 'مفتوحة';
  $('csDate').value = c.date || new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10);
  $('csSum').value = c.summary || ''; $('csEv').value = (c.evidence || []).join('\n');
  $('csVid').value = (c.videos || []).map(id => 'https://youtu.be/' + id).join('\n'); $('csMsg').textContent = '';
}
$('csNew').onclick = () => { csFill(); $('csTitle').focus(); };
$('csForm').onsubmit = async e => {
  e.preventDefault(); $('csMsg').textContent = '';
  try { await api('case-save', { id: $('csId').value, title: $('csTitle').value, status: $('csStatus').value, date: $('csDate').value, summary: $('csSum').value, evidence: $('csEv').value, videos: $('csVid').value });
    $('csMsg').textContent = '✔ انحفظت القضية'; csFill(); loadCases(); } catch (err) { $('csMsg').textContent = err.message; }
};
document.addEventListener('click', async e => {
  const ed = e.target.closest('[data-csed]'); if (ed) { csFill(CSD.cases.find(c => c.id === ed.dataset.csed)); $('csTitle').scrollIntoView({ block: 'center' }); return; }
  const dl = e.target.closest('[data-csdel]'); if (dl && confirm('تحذف هذي القضية؟')) { try { await api('case-delete', { id: dl.dataset.csdel }); loadCases(); toast('انحذفت'); } catch (err) { toast(err.message); } }
});

// ---------- الملفات السوداء ----------
let BF = { files: [], evidence: [], missions: [], log: [] };
async function loadBF() {
  try { BF = await api('bf'); } catch { return; }
  $('bfInfo').textContent = `عدد العملاء: ${nf.format(BF.stats.players)} · ملفات انفتحت: ${nf.format(BF.stats.opened)} · لاعبين وصلوا حد المحاولات: ${nf.format(BF.stats.blocked)}. الملف الموثّق لازم يكون معه مقطع من الأرشيف، وإذا القصة من خيالك اختار «خيالي» وبيطلع عليه تنبيه واضح.`;
  $('bfList').innerHTML = BF.files.map(f => `<li><span><a href="/blackfiles/${esc(f.id)}" target="_blank" rel="noopener">${esc(f.no)} — ${esc(f.title)}</a><span class="smp">مستوى ${f.level} · ${esc(f.kind)} · ${esc(f.puzzle.type)} · يحتاج ${f.req.minXp} نقطة · انفتح ${f.opens || 0} مرة</span></span><span><button class="mini" data-bfed="${esc(f.id)}">تعديل</button> <button class="mini" data-bfdel="${esc(f.id)}">حذف</button></span></li>`).join('') || '<li class="sub">ما في ملفات</li>';
  $('bfEvList').innerHTML = BF.evidence.map(e => `<li><span><b dir="ltr">${esc(e.code)}</b> — ${esc(e.title)}<span class="smp">${esc(e.where || '')} · ${e.pts} نقطة</span></span><button class="mini" data-bfevdel="${esc(e.id)}">حذف</button></li>`).join('') || '<li class="sub">ما في أدلة</li>';
  $('bfMList').innerHTML = BF.missions.map(m => `<li><span>${esc(m.title)}<span class="smp">${m.type === 'files' ? 'فتح' : 'أدلة'} ${m.target} · +${m.reward} · تنتهي ${esc(m.endsAt.slice(0, 10))}</span></span><button class="mini" data-bfmdel="${esc(m.id)}">حذف</button></li>`).join('') || '<li class="sub">ما في مهام</li>';
  $('bfLog').innerHTML = BF.log.slice(0, 20).map(l => `<li><span>${esc(l.what)}<span class="smp">${esc(l.who)} · ${esc(l.at.slice(0, 16).replace('T', ' '))}</span></span></li>`).join('') || '<li class="sub">ما في عمليات للحين</li>';
}
function bfFill(f = { puzzle: {}, req: {} }) {
  $('bfId').value = f.id || ''; $('bfTitle').value = f.title || ''; $('bfLevel').value = f.level || 1; $('bfKind').value = f.kind || 'موثّق'; $('bfStatus').value = f.status || 'مغلق';
  $('bfDate').value = f.eventDate || ''; $('bfType').value = f.puzzle.type || 'base64'; $('bfAns').value = f.puzzle.answer || ''; $('bfKey').value = f.puzzle.key || '';
  $('bfPrompt').value = f.puzzle.prompt || ''; $('bfHints').value = (f.puzzle.hints || []).join('\n'); $('bfBody').value = f.body || ''; $('bfTl').value = (f.timeline || []).join('\n');
  $('bfVid').value = (f.videos || []).map(id => 'https://youtu.be/' + id).join('\n'); $('bfMin').value = f.req.minXp ?? ''; $('bfRew').value = f.reward ?? ''; $('bfMsg').textContent = '';
}
$('bfNew').onclick = () => { bfFill(); $('bfTitle').focus(); };
$('bfForm').onsubmit = async e => {
  e.preventDefault(); $('bfMsg').textContent = '';
  try { await api('bf-file', { id: $('bfId').value, title: $('bfTitle').value, level: $('bfLevel').value, kind: $('bfKind').value, status: $('bfStatus').value, eventDate: $('bfDate').value,
      type: $('bfType').value, answer: $('bfAns').value, key: $('bfKey').value, prompt: $('bfPrompt').value, hints: $('bfHints').value, body: $('bfBody').value, timeline: $('bfTl').value,
      videos: $('bfVid').value, minXp: $('bfMin').value, reward: $('bfRew').value });
    $('bfMsg').textContent = '✔ انحفظ الملف'; bfFill(); loadBF(); } catch (err) { $('bfMsg').textContent = err.message; }
};
$('bfEvForm').onsubmit = async e => { e.preventDefault(); try { await api('bf-ev', { code: $('bfEvCode').value, title: $('bfEvTitle').value, where: $('bfEvWhere').value, pts: $('bfEvPts').value }); e.target.reset(); loadBF(); toast('انضاف الدليل'); } catch (err) { toast(err.message); } };
$('bfMForm').onsubmit = async e => { e.preventDefault(); try { await api('bf-mission', { title: $('bfMTitle').value, type: $('bfMType').value, target: $('bfMTarget').value, reward: $('bfMRew').value, startsAt: new Date().toISOString(), endsAt: $('bfMEnd').value ? $('bfMEnd').value + 'T23:59:59+04:00' : '' }); e.target.reset(); loadBF(); toast('انضافت المهمة'); } catch (err) { toast(err.message); } };
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-bfed],[data-bfdel],[data-bfevdel],[data-bfmdel]'); if (!t) return;
  if (t.dataset.bfed) { bfFill(BF.files.find(f => f.id === t.dataset.bfed)); $('bfTitle').scrollIntoView({ block: 'center' }); return; }
  if (!confirm('متأكد تبي تحذف؟')) return;
  const [route, id] = t.dataset.bfdel ? ['bf-file-del', t.dataset.bfdel] : t.dataset.bfevdel ? ['bf-ev-del', t.dataset.bfevdel] : ['bf-mission-del', t.dataset.bfmdel];
  try { await api(route, { id }); loadBF(); toast('انحذف'); } catch (err) { toast(err.message); }
});

// ---------- لعبة المحققين ----------
let DZ = { puzzles: [], cases: [] };
const L = ['أ', 'ب', 'ج', 'د'];
function dzOpts(opts = ['', '', '', ''], ans = 0) {
  $('dzOpts').innerHTML = L.map((l, i) => `<label class="field" style="display:flex;gap:8px;align-items:center"><input type="radio" name="dzAns" value="${i}" ${i === ans ? 'checked' : ''} style="width:20px;height:20px;flex:none"><input class="dzO" placeholder="الخيار ${l}${i < 2 ? '' : ' (اختياري)'}" maxlength="100" value="${esc(opts[i] || '')}"></label>`).join('') + '<p class="sub">اختار الدائرة اللي جنب الجواب الصح</p>';
}
async function loadDet() {
  try { DZ = await api('det'); } catch { return; }
  $('dzInfo').textContent = `اكتب لغز عن قصة صارت في ميستري، وحط الخيارات والجواب الصح. الجواب ما يطلع للزوار إلا بعد ما يجاوبون. عدد المحققين: ${nf.format(DZ.players)}`;
  $('dzCase').innerHTML = '<option value="">بدون ربط بقضية</option>' + DZ.cases.map(c => `<option value="${esc(c.id)}">${esc(c.title)}</option>`).join('');
  $('dzList').innerHTML = DZ.puzzles.map(z => `<li><span><a href="/detective/${esc(z.id)}" target="_blank" rel="noopener">${esc(z.title)}</a><span class="smp">${esc(z.diff)} · ${esc(z.date)} · حلها ${z.solvedBy || 0} من ${z.tries || 0}</span></span><span><button class="mini" data-dzed="${esc(z.id)}">تعديل</button> <button class="mini" data-dzdel="${esc(z.id)}">حذف</button></span></li>`).join('') || '<li class="sub">للحين ما في ألغاز</li>';
}
function dzFill(z = {}) {
  $('dzId').value = z.id || ''; $('dzTitle').value = z.title || ''; $('dzDiff').value = z.diff || 'متوسط';
  $('dzDate').value = z.date || new Date(Date.now() + 4 * 3600e3).toISOString().slice(0, 10); $('dzCase').value = z.caseId || '';
  $('dzStory').value = z.story || ''; $('dzQ').value = z.question || ''; dzOpts(z.options, z.answer || 0);
  $('dzHints').value = (z.hints || []).join('\n'); $('dzExp').value = z.explain || ''; $('dzVid').value = (z.videos || []).map(id => 'https://youtu.be/' + id).join('\n'); $('dzMsg').textContent = '';
}
dzFill();
$('dzNew').onclick = () => { dzFill(); $('dzTitle').focus(); };
$('dzForm').onsubmit = async e => {
  e.preventDefault(); $('dzMsg').textContent = '';
  const opts = [...document.querySelectorAll('.dzO')].map(x => x.value.trim());
  const ansRaw = +(document.querySelector('[name=dzAns]:checked') || {}).value || 0;
  const kept = opts.map((o, i) => ({ o, i })).filter(x => x.o);
  const answer = kept.findIndex(x => x.i === ansRaw);
  if (answer < 0) { $('dzMsg').textContent = 'الجواب اللي اخترته فاضي'; return; }
  try { await api('det-save', { id: $('dzId').value, title: $('dzTitle').value, diff: $('dzDiff').value, date: $('dzDate').value, caseId: $('dzCase').value, story: $('dzStory').value, question: $('dzQ').value, options: kept.map(x => x.o), answer, hints: $('dzHints').value, explain: $('dzExp').value, videos: $('dzVid').value });
    $('dzMsg').textContent = '✔ انحفظ اللغز'; dzFill(); loadDet(); } catch (err) { $('dzMsg').textContent = err.message; }
};
document.addEventListener('click', async e => {
  const ed = e.target.closest('[data-dzed]'); if (ed) { dzFill(DZ.puzzles.find(z => z.id === ed.dataset.dzed)); $('dzTitle').scrollIntoView({ block: 'center' }); return; }
  const dl = e.target.closest('[data-dzdel]'); if (dl && confirm('تحذف هاللغز؟ نقاط اللي حلوه تظل محفوظة')) { try { await api('det-delete', { id: dl.dataset.dzdel }); loadDet(); toast('انحذف'); } catch (err) { toast(err.message); } }
});

async function loadStats() {
  let r; try { r = await api('stats'); } catch { return; }
  $('vsSince').textContent = 'من ' + AR_D(r.all.since);
  $('vsCards').innerHTML = [
    ['live', r.online, 'بالموقع الحين'], ['', r.today.uniq, 'زوار اليوم'], ['', r.today.views, 'صفحات انفتحت اليوم'],
    ['', r.week.uniq, 'زوار آخر ٧ أيام'], ['', r.month.uniq, 'زوار آخر ٣٠ يوم'], ['', r.all.views, 'كل الصفحات اللي انفتحت'],
  ].map(([c, n, l]) => `<div class="${c}"><b>${nf.format(n)}</b><span>${l}</span></div>`).join('');
  const mx = Math.max(1, ...r.chart.map(d => d.uniq));
  $('vsChart').innerHTML = r.chart.map((d, i) => `<i class="${i === r.chart.length - 1 ? 't' : ''}" style="height:${d.uniq / mx * 100}%" title="${AR_D(d.date)}: ${nf.format(d.uniq)} زائر · ${nf.format(d.views)} صفحة"></i>`).join('');
  $('vsChart').insertAdjacentHTML('afterend', '');
  let x = $('vsChartX'); if (!x) { $('vsChart').insertAdjacentHTML('afterend', '<div class="vscx" id="vsChartX"></div>'); x = $('vsChartX'); }
  x.innerHTML = `<span>${AR_D(r.chart[0].date)}</span><span>اليوم · أعلى يوم ${nf.format(mx)} زائر</span>`;
  $('vsPages').innerHTML = bars(r.pages, PG);
  $('vsRefs').innerHTML = bars(r.refs, RF);
  $('vsDev').innerHTML = bars(r.dev, DV);
  const hr = Object.entries(r.hours || {}).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const hn = h => { h = +h; const t = h % 12 || 12; return `${t} ${h < 12 ? 'الصبح' : h < 17 ? 'الظهر' : h < 19 ? 'العصر' : 'الليل'}`; };
  $('vsHour').innerHTML = hr.map(([h, v]) => `<li><span>الساعة ${hn(h)}</span><b>${nf.format(v)} صفحة</b></li>`).join('') || '<li class="sub">للحين ما في بيانات</li>';
}
const KCS = { queued: 'بالانتظار', ready: 'جاهز ✓', failed: 'فشل' };
async function loadKc() {
  let k; try { k = await api('kclip-status'); } catch { return; }
  $('kcStat').textContent = `في الريلز: ${nf.format(k.ready)} كلب · بالانتظار: ${nf.format(k.queued)} · المساحة: ${k.usedGB} جيجا` + (k.running ? ' · يسحب الحين…' : '') + (k.lastError ? ` · آخر مشكلة: ${k.lastError}` : '');
  $('kcList').innerHTML = k.items.map(c => `<li><span>${c.status === 'ready' ? `<a href="/r/${esc(c.id)}" target="_blank" rel="noopener">${esc(c.title)}</a>` : esc(c.title)}<span class="smp">بث ${esc(c.name)} · ${nf.format(c.duration)} ثانية · ${KCS[c.status] || c.status}${c.error ? ' · ' + esc(c.error) : ''}</span></span><button class="mini" data-kcdel="${esc(c.id)}">حذف</button></li>`).join('') || '<li class="sub">للحين ما انسحب ولا كلب</li>';
}
$('kcRun').onclick = async () => { try { await api('kclip-run', {}); toast('بدأ سحب الكلبات من كيك'); setTimeout(loadKc, 5000); } catch (err) { toast(err.message); } };
$('pushTest').onclick = async () => { try { const r = await api('push-test', {}); toast(`انرسل لـ ${r.sent} جهاز`); } catch (err) { toast(err.message); } };
$('kickRun').onclick = async () => { try { await api('kick-run', {}); toast('بدأ التشييك على كيك'); setTimeout(loadKick, 4000); } catch (err) { toast(err.message); } };
document.addEventListener('click', async e => {
  const kd = e.target.closest('[data-kcdel]');
  if (kd) { if (!confirm('تحذف هذا الكلب من الريلز؟')) return; try { await api('kclip-remove', { id: kd.dataset.kcdel }); toast('انحذف'); loadKc(); } catch (err) { toast(err.message); } return; }
  const cd = e.target.closest('[data-cldel]');
  if (cd) { if (!confirm('تحذف هذي اللقطة؟')) return; try { await api('clip-remove', { id: cd.dataset.cldel }); toast('انحذفت'); loadClips(); } catch (err) { toast(err.message); } return; }
  const b = e.target.closest('[data-kdel]'); if (!b) return;
  if (!confirm('تحذف هذا البث من الموقع؟ ما بيرجع ينحفظ مرة ثانية.')) return;
  try { await api('kick-remove', { uuid: b.dataset.kdel }); toast('انحذف'); loadKick(); } catch (err) { toast(err.message); }
});
$('bioKey').onchange = () => { $('bioText').value = (P && P.bios[$('bioKey').value]) || ''; };
$('bioForm').onsubmit = async e => {
  e.preventDefault();
  try { await api('bio', { key: $('bioKey').value, text: $('bioText').value }); msg($('bioMsg'), 'انحفظت النبذة', true); loadPortal(); } catch (err) { msg($('bioMsg'), err.message, false); }
};
// رفع فيديو الخبر: نقسم الملف أجزاء صغيرة (أقل من ١ ميجا) عشان يمر من حد السيرفر، ونرسلها ورا بعض
let nwBusy = false;
$('nwFile').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  if (f.size > 500 * 1024 * 1024) return msg($('nwUpMsg'), 'الفيديو أكبر من ٥٠٠ ميجا', false);
  const CH = 950 * 1024, total = Math.ceil(f.size / CH), bar = $('nwBar').querySelector('i');
  nwBusy = true; $('nwBar').hidden = false; $('nwFileId').value = ''; let id = '';
  try {
    for (let i = 0; i < total; i++) {
      let tries = 0;
      for (;;) {
        try {
          const r = await fetch(`/api/admin/news-upload?i=${i}&total=${total}&size=${f.size}${id ? '&id=' + id : ''}`, { method: 'POST', headers: { 'X-MT': '1', 'Content-Type': 'application/octet-stream' }, body: f.slice(i * CH, (i + 1) * CH), credentials: 'same-origin' });
          const j = await r.json(); if (!r.ok) throw new Error(j.error || 'فشل الرفع'); id = j.id; break;
        } catch (err) { if (++tries >= 3) throw err; await new Promise(r => setTimeout(r, 1500)); }
      }
      bar.style.width = ((i + 1) / total * 100).toFixed(1) + '%';
      $('nwUpMsg').textContent = `جاري الرفع… ${Math.round((i + 1) / total * 100)}٪`;
    }
    $('nwUpMsg').textContent = 'انرفع ✔ جاري تجهيز الفيديو… (لا تسكّر الصفحة)';
    for (;;) {
      await new Promise(r => setTimeout(r, 2500));
      const st = await api('news-vid?id=' + id);
      if (st.status === 'ready') { $('nwFileId').value = id; $('nwUpMsg').textContent = `✔ الفيديو جاهز (${Math.floor(st.duration / 60)}:${String(st.duration % 60).padStart(2, '0')}). اكتب العنوان والكلام واضغط نشر`; break; }
      if (st.status === 'failed' || st.status === 'missing') throw new Error('ما قدرنا نجهز الفيديو: ' + (st.error || ''));
    }
  } catch (err) { msg($('nwUpMsg'), err.message, false); }
  finally { nwBusy = false; e.target.value = ''; }
};
$('nwForm').onsubmit = async e => {
  e.preventDefault();
  try {
    if (nwBusy) return msg($('nwMsg'), 'انتظر لين يخلص رفع الفيديو وتجهيزه', false);
    await api('news-save', { id: $('nwId').value, pri: $('nwPri').value, title: $('nwTitle').value, body: $('nwBody').value, video: $('nwVid').value.trim(), file: $('nwFileId').value, keepFile: !!$('nwId').value && !$('nwFileId').value });
    $('nwForm').reset(); $('nwId').value = ''; $('nwFileId').value = ''; $('nwBar').hidden = true; $('nwUpMsg').textContent = ''; msg($('nwMsg'), 'انتشر الخبر', true); loadPortal();
  } catch (err) { msg($('nwMsg'), err.message, false); }
};
$('qzForm').onsubmit = async e => {
  e.preventDefault();
  const opts = [...document.querySelectorAll('.qo')].map(i => i.value), a = +document.querySelector('[name=qzA]:checked').value;
  try { await api('quiz-save', { q: $('qzQ').value, opts, a }); $('qzForm').reset(); msg($('qzMsg'), 'انضاف السؤال', true); loadPortal(); } catch (err) { msg($('qzMsg'), err.message, false); }
};
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-ap],[data-nwe],[data-nwd],[data-qzd]'); if (!b) return;
  try {
    if (b.dataset.ap) { await api('approve', { id: b.dataset.ap, on: b.dataset.on === '1' }); toast(b.dataset.on === '1' ? 'انعتمدت القناة' : 'انشال الاعتماد'); }
    if (b.dataset.nwd) { if (!confirm('تحذف الخبر؟')) return; await api('news-delete', { id: b.dataset.nwd }); toast('انحذف الخبر'); }
    if (b.dataset.qzd) { await api('quiz-delete', { id: b.dataset.qzd }); toast('انحذف السؤال'); }
    if (b.dataset.nwe) { const n = P.news.find(x => x.id === b.dataset.nwe); $('nwId').value = n.id; $('nwTitle').value = n.title; $('nwPri').value = n.pri || ''; $('nwBody').value = n.body; $('nwVid').value = n.video || ''; $('nwTitle').focus(); return; }
    loadPortal();
  } catch (err) { toast(err.message); }
});

// ---------- مباشر القطاعات ----------
let SC = [];
async function loadSectors() {
  try { SC = await api('sectors'); } catch { return; }
  $('scList').innerHTML = SC.map((s, i) => `<li><div><b>${esc(s.name)}</b><small>${s.members.length} عضو</small></div><div class="row">
    ${i ? `<button class="btn ghost sm" data-scu="${s.id}">⬆</button>` : ''}<button class="btn outline sm" data-sce="${s.id}">تعديل</button><button class="btn ghost sm" data-scd="${s.id}">حذف</button></div></li>`).join('') || '<li><small>ما في قطاعات للحين</small></li>';
}
$('scForm').onsubmit = async e => {
  e.preventDefault();
  try {
    await api('sector-save', { id: $('scId').value, name: $('scName').value, desc: $('scDesc').value, members: $('scMem').value });
    $('scForm').reset(); $('scId').value = ''; msg($('scMsg'), 'انحفظ القطاع ✔', true); loadSectors();
  } catch (err) { msg($('scMsg'), err.message, false); }
};
$('scList').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  try {
    if (b.dataset.sce) { const s = SC.find(x => x.id === b.dataset.sce); $('scId').value = s.id; $('scName').value = s.name; $('scDesc').value = s.desc || ''; $('scMem').value = s.text; $('scName').focus(); return; }
    if (b.dataset.scd) { if (!confirm('تحذف هالقطاع؟')) return; await api('sector-delete', { id: b.dataset.scd }); }
    if (b.dataset.scu) await api('sector-move', { id: b.dataset.scu, dir: 'up' });
    loadSectors();
  } catch (err) { toast(err.message); }
});

// ---- سجل الحماية ----
const SECT = { 'flood': ['🌊', 'طلبات كثيرة (محاولة إغراق)', '#f59e0b'], 'admin-fail': ['🔑', 'كلمة سر غلط للوحة', '#f59e0b'], 'admin-lock': ['🔒', 'انقفل بعد محاولات غلط', '#ef4444'], 'admin-locked-try': ['⛔', 'يحاول وهو مقفول', '#ef4444'], 'admin-login': ['✅', 'دخول ناجح للوحة', '#10b981'] };
async function loadSec() {
  let r; try { r = await api('security'); } catch { return; }
  const box = document.getElementById('secLog'); if (!box) return;
  box.innerHTML = r.log.length ? r.log.map(e => { const t = SECT[e.type] || ['•', e.type, '#999'];
    return `<div style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid rgba(127,127,127,.15)"><span>${t[0]}</span><div style="flex:1"><b style="color:${t[2]}">${esc(t[1])}</b><div style="font-size:12.5px;opacity:.75">${esc(e.detail)} · <span dir="ltr">${esc(e.ip)}</span> · ${new Date(e.t).toLocaleString('ar', { dateStyle: 'medium', timeStyle: 'short' })}</div></div></div>`; }).join('')
    : '<p class="sub">ما في شي مشبوه للحين 👍</p>';
}
document.getElementById('secClear')?.addEventListener('click', async () => { if (!confirm('تمسح سجل الحماية كله؟')) return; await api('security-clear', {}); loadSec(); });

// ---- اللقطات التلقائية ----
const $h = id => document.getElementById(id);
const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nfH = new Intl.NumberFormat('ar-u-nu-latn');
let hlSig = '';
async function loadHl() {
  let h; try { h = await api('hl-status'); } catch { return; }
  $h('hlOn').checked = h.on;
  const pend = h.items.filter(x => x.status === 'pending').length + h.groups.filter(g => g.status === 'pending').length, rec = h.items.filter(x => x.status === 'recording').length + h.groups.filter(g => g.status === 'recording').length;
  $h('hlStat').textContent = `تنتظر موافقتك: ${nfH.format(pend)}` + (rec ? ` · يسجّل الحين: ${nfH.format(rec)}` : '') + ` · انشرت في الريلز: ${nfH.format(h.published)} · لحظات من كل الزوايا: ${nfH.format(h.momentsPublished.length)}` + (h.lastError ? ` · آخر مشكلة: ${h.lastError}` : '');
  $h('hlLive').innerHTML = h.live.length ? '<span class="sub" style="width:100%">سجّل الحين من بث (✂️ زاوية وحدة · 🎥 من كل البثوث الشغالة):</span>' + h.live.map(k => `<span style="display:inline-flex;gap:4px"><button class="btn outline sm" data-hlrec="${escH(k.slug)}"${k.rec ? ' disabled' : ''}>✂️ ${escH(k.name)} · ${nfH.format(k.viewers)}${k.rec ? ' (يسجّل…)' : ''}</button>${h.live.length > 1 ? `<button class="btn outline sm" data-hlrec="${escH(k.slug)}" data-all="1"${k.rec ? ' disabled' : ''}>🎥</button>` : ''}</span>`).join('') : '';
  const sig = h.items.map(x => x.id + x.status).join() + '|' + h.groups.map(g => g.id + g.status + g.angles.map(a => a.status).join()).join() + '|' + h.momentsPublished.length;
  if (sig === hlSig) return; hlSig = sig;
  const t = at => new Date(at).toLocaleString('ar-AE', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const groups = h.groups.map(g => {
    if (g.status === 'recording') return `<div class="hlc hlg"><b>⏺️ 🎥 يسجّل من ${nfH.format(g.angles.length)} بثوث في نفس الوقت…</b><span class="smp">${escH(g.why)} · ${t(g.at)}</span></div>`;
    if (g.status === 'failed') return `<div class="hlc hlg"><b>❌ فشل تسجيل اللحظة</b><button class="btn outline sm" data-mrej="${escH(g.id)}">احذف</button></div>`;
    const ok = g.angles.filter(a => a.status === 'pending');
    return `<div class="hlc hlg"><b>🎥 نفس اللحظة من ${nfH.format(ok.length)} زوايا</b><span class="smp">${escH(g.why)} · ${t(g.at)} · علّم على الزوايا اللي فعلاً في نفس المشهد</span>
      <div class="hlgv">${ok.map(a => `<label><video src="/api/admin/hl-file/${escH(a.id)}.mp4" poster="/api/admin/hl-file/${escH(a.id)}.jpg" controls playsinline preload="none"></video><span><input type="checkbox" data-mang="${escH(g.id)}" value="${escH(a.id)}" checked> ${escH(a.name)}</span></label>`).join('')}</div>
      <input class="hlt" data-mt="${escH(g.id)}" value="${escH(g.title || '')}" maxlength="150" placeholder="عنوان اللحظة">
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary sm" data-mpub="${escH(g.id)}">انشر من كل الزوايا</button><button class="btn outline sm" data-mrej="${escH(g.id)}">احذف</button></div></div>`;
  }).join('');
  const singles = h.items.map(x => {
    if (x.status === 'recording') return `<div class="hlc"><b>⏺️ يسجّل من بث ${escH(x.name)}…</b><span class="smp">${escH(x.why)} · ${t(x.at)}</span></div>`;
    if (x.status === 'failed') return `<div class="hlc"><b>❌ فشل التسجيل من بث ${escH(x.name)}</b><span class="smp">${escH(x.error || '')} · ${t(x.at)}</span></div>`;
    return `<div class="hlc"><video src="/api/admin/hl-file/${escH(x.id)}.mp4" poster="/api/admin/hl-file/${escH(x.id)}.jpg" controls playsinline preload="none"></video>
      <span class="smp">بث <b>${escH(x.name)}</b> · ${escH(x.why)} · ${t(x.at)}</span>
      <input class="hlt" data-hlt="${escH(x.id)}" value="${escH(x.title)}" maxlength="150" placeholder="عنوان اللقطة">
      <div style="display:flex;gap:8px"><button class="btn primary sm" data-hlpub="${escH(x.id)}">انشر في الريلز</button><button class="btn outline sm" data-hlrej="${escH(x.id)}">احذف</button></div></div>`;
  }).join('');
  const pubd = h.momentsPublished.length ? `<div class="hlc hlg"><b>🎥 لحظات منشورة</b>${h.momentsPublished.map(m => `<div style="display:flex;gap:8px;align-items:center;justify-content:space-between"><a href="/m/${escH(m.id)}" target="_blank" rel="noopener">${escH(m.title)} (${nfH.format(m.n)} زوايا)</a><button class="mini" data-mrej="${escH(m.id)}">حذف</button></div>`).join('')}</div>` : '';
  $h('hlList').innerHTML = (groups + singles + pubd) || '<p class="sub">للحين ما في لقطات. أول ما يصير شي قوي في بث، بتطلع هني.</p>';
}
$h('hlOn').onchange = async e => { try { await api('hl-toggle', { on: e.target.checked }); toast(e.target.checked ? 'اللقطات التلقائية شغّالة' : 'وقفت اللقطات التلقائية'); } catch (err) { toast(err.message); } };
document.addEventListener('click', async e => {
  const r = e.target.closest('[data-hlrec]');
  if (r) { r.disabled = true; try { const x = await api('hl-record', { slug: r.dataset.hlrec, all: !!r.dataset.all }); toast(x.angles ? `بدأ التسجيل من ${x.angles} بثوث، بتجهز خلال دقيقتين` : 'بدأ التسجيل، بتجهز خلال دقيقتين'); hlSig = ''; loadHl(); } catch (err) { toast(err.message); r.disabled = false; } return; }
  const p = e.target.closest('[data-hlpub]');
  if (p) { const id = p.dataset.hlpub, t = document.querySelector(`[data-hlt="${id}"]`)?.value; try { await api('hl-publish', { id, title: t }); toast('انشرت في الريلز ✔'); hlSig = ''; loadHl(); loadKc(); } catch (err) { toast(err.message); } return; }
  const mp = e.target.closest('[data-mpub]');
  if (mp) { const id = mp.dataset.mpub, ids = [...document.querySelectorAll(`[data-mang="${id}"]:checked`)].map(x => x.value), title = document.querySelector(`[data-mt="${id}"]`)?.value; try { await api('hl-moment-publish', { id, ids, title }); toast('انشرت اللحظة ✔'); hlSig = ''; loadHl(); } catch (err) { toast(err.message); } return; }
  const mr = e.target.closest('[data-mrej]');
  if (mr) { if (!confirm('تحذف هذي اللحظة؟')) return; try { await api('hl-moment-reject', { id: mr.dataset.mrej }); toast('انحذفت'); hlSig = ''; loadHl(); } catch (err) { toast(err.message); } return; }
  const d = e.target.closest('[data-hlrej]');
  if (d) { if (!confirm('تحذف هذي اللقطة؟')) return; try { await api('hl-reject', { id: d.dataset.hlrej }); toast('انحذفت'); hlSig = ''; loadHl(); } catch (err) { toast(err.message); } }
});

// ---- ترتيب الدعوات ----
async function loadRefs() {
  let r; try { r = await api('refs'); } catch { return; }
  $('refList').innerHTML = r.list.map(x => `<li><span>${x.hidden ? '🚫 ' : ''}${esc(x.name || '(بدون اسم)')}<span class="smp">${nf.format(x.n)} دخلوا من رابطه</span></span>${x.name ? `<button class="mini" data-refh="${esc(x.code)}" data-h="${x.hidden ? 0 : 1}">${x.hidden ? 'إظهار' : 'إخفاء'}</button>` : ''}</li>`).join('') || '<li class="sub">للحين محد دعا أحد</li>';
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-refh]'); if (!b) return;
  try { await api('ref-hide', { code: b.dataset.refh, hide: b.dataset.h === '1' }); toast('تم'); loadRefs(); } catch (err) { toast(err.message); }
});

// ---- قناة البلدة على كيك ----
let CH = null;
async function loadCh() {
  try { CH = await api('ch-status'); } catch { return; }
  if (document.activeElement !== $('kcUrlX')) $('kcUrlX').value = CH.url || '';
  $('kcKeyX').placeholder = CH.hasKey ? '•••••••• (محفوظ، اكتب جديد بس إذا تبي تغيّره)' : 'الصق مفتاح البث هني';
  $('kcQX').value = String(CH.q);
  $('kcGoX').textContent = CH.on ? '⏹ وقّف القناة' : '▶ شغّل القناة';
  $('kcBadgeX').textContent = CH.running ? '🔴 تبث الحين' : CH.on ? '⏳ تحاول تتصل' : 'واقفة';
  const now = CH.now ? (CH.now.slide ? { live: 'شريحة: يبثون الحين', puzzle: 'شريحة: لغز اليوم', site: 'شريحة: الموقع' }[CH.now.slide] : `«${CH.now.title}» (${CH.now.by})`) : '';
  $('kcStatX').textContent = `المقاطع الجاهزة للقناة: ${nf.format(CH.items)}` + (CH.running ? ` · يعرض الحين: ${now} · انعرض ${nf.format(CH.played)} مقطع من ${new Date(CH.since).toLocaleTimeString('ar-AE', { hour: 'numeric', minute: '2-digit' })}` : '') + (CH.lastError ? ` · آخر مشكلة: ${CH.lastError}` : '');
}
$('kcFormX').onsubmit = async e => { e.preventDefault(); try { await api('ch-setup', { url: $('kcUrlX').value.trim(), ...($('kcKeyX').value.trim() ? { key: $('kcKeyX').value.trim() } : {}), q: +$('kcQX').value }); $('kcKeyX').value = ''; toast('انحفظ ✔'); loadCh(); } catch (err) { toast(err.message); } };
$('kcGoX').onclick = async () => { try { await api('ch-toggle', { on: !(CH && CH.on) }); toast(CH && CH.on ? 'وقفت القناة' : 'بدأت القناة، بتطلع في كيك خلال دقيقة'); setTimeout(loadCh, 1500); } catch (err) { toast(err.message); } };
$('kcPrevX').onclick = () => { const i = $('kcImgX'); i.style.display = 'block'; i.src = '/api/admin/ch-preview?t=' + Date.now(); toast('أسوي صورة… ثواني'); };

// ---- ربط لقطات موجودة كلحظة من كل الزوايا ----
$('mLink').addEventListener('toggle', async () => {
  if (!$('mLink').open || $('mlList').dataset.ok) return;
  try {
    const r = await api('hl-reels'); $('mlList').dataset.ok = 1;
    $('mlList').innerHTML = r.items.map(k => `<label style="display:flex;gap:8px;align-items:center;font-size:14px"><input type="checkbox" data-ml="${esc(k.id)}"><span style="flex:1;min-width:0">${esc(k.title)} <span class="smp">${esc(k.name)} · ${new Date(k.created).toLocaleDateString('ar-AE')}</span></span><span class="smp">يبدأ بعد</span><input type="number" min="0" max="600" step="0.5" value="0" data-mlo="${esc(k.id)}" style="width:70px"> <span class="smp">ث</span></label>`).join('') || '<p class="sub">ما في لقطات في الريلز للحين</p>';
  } catch (err) { toast(err.message); }
});
$('mlGo').onclick = async () => {
  const angles = [...document.querySelectorAll('[data-ml]:checked')].map(x => ({ id: x.dataset.ml, off: +document.querySelector(`[data-mlo="${x.dataset.ml}"]`).value || 0 }));
  try { await api('hl-moment-create', { title: $('mlTitle').value, angles, synced: $('mlSync').checked }); toast('انشرت اللحظة ✔'); $('mlTitle').value = ''; document.querySelectorAll('[data-ml]').forEach(x => x.checked = false); hlSig = ''; loadHl(); } catch (err) { toast(err.message); }
};

// ---- الأرشيف الموثّق ----
let AR = null;
const srcText = a => (a || []).map(x => `${x.label} | ${x.url}`).join('\n');
const opts = (o, sel = '') => Object.entries(o).map(([k, v]) => `<option value="${esc(k)}"${k === sel ? ' selected' : ''}>${esc(v)}</option>`).join('');
async function arInit() {
  try { AR = await api('ar-universe'); } catch { return; }
  const who = AR.items.map(u => `<option value="${esc(u.key)}">${esc(u.name)}${u.sector ? ' · ' + esc(u.sector) : u.kind === 'fac' ? ' · عصابة' : ' · الموسوعة'}</option>`).join('');
  $('arWho').insertAdjacentHTML('beforeend', who);
  $('arRA').innerHTML = '<option value="">الشخصية الأولى</option>' + who; $('arRB').innerHTML = '<option value="">الشخصية الثانية</option>' + who;
  $('arFType').innerHTML = opts(AR.facts); $('arRType').innerHTML = opts(AR.relTypes);
  $('arProNew').innerHTML = promoForm({ id: '', person: '', type: 'promotion', sources: [] }, true);
  arPro(); arRels();
}
document.querySelector('.artabs').onclick = e => {
  const b = e.target.closest('[data-at]'); if (!b) return;
  document.querySelectorAll('.artabs button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('[data-ap]').forEach(x => x.hidden = x.dataset.ap !== b.dataset.at);
  if (b.dataset.at === 'log') arLog();
};
// ملف الشخصية
async function arFacts() {
  const key = $('arWho').value; $('arFF').hidden = !key; if (!key) { $('arFacts').innerHTML = ''; return; }
  const d = await api('ar-dossier', { key });
  $('arFacts').innerHTML = (d.current ? `<p class="sub">المنصب الحالي من قائمة القطاع: <b>${esc(d.current.rank)}</b> · ${esc(d.current.sector)}</p>` : '') + (d.facts.length ? `<ul class="chlist">${d.facts.map(f => `<li><span>${f.status === 'confirmed' ? '✓' : '⚠️'} <b>${esc(AR.facts[f.type] || '')}</b> ${f.date ? '· ' + esc(f.date) : ''}<span class="smp">${esc(f.text)} — ${f.sources.length} مصدر</span></span><span style="display:flex;gap:4px"><button class="mini" data-fe="${esc(f.id)}">تعديل</button><button class="mini" data-fd="${esc(f.id)}">حذف</button></span></li>`).join('')}</ul>` : '<p class="sub">ما في معلومات للحين</p>');
  $('arFacts').dataset.f = JSON.stringify(d.facts);
}
$('arWho').onchange = arFacts;
$('arFNew').onclick = () => { $('arFF').reset(); $('arFId').value = ''; };
$('arFF').onsubmit = async e => { e.preventDefault(); try { await api('ar-fact-save', { key: $('arWho').value, id: $('arFId').value, type: $('arFType').value, date: $('arFDate').value, end: $('arFEnd').value, status: $('arFSt').value, text: $('arFText').value, sources: $('arFSrc').value }); toast('انحفظت ✔'); $('arFF').reset(); $('arFId').value = ''; arFacts(); } catch (err) { toast(err.message); } };
// الترقيات
function promoForm(p, isNew) {
  const ppl = AR.items.filter(u => u.kind === 'person');
  return `<form class="stack arpf" data-pid="${esc(p.id)}">
    ${isNew ? `<select name="person"><option value="">الشخص…</option>${ppl.map(u => `<option value="${esc(u.key)}">${esc(u.name)}</option>`).join('')}</select>` : `<b>${esc(p.name)}</b> <span class="smp">${p.auto ? 'انلقط تلقائياً من قائمة القطاع' : ''}</span><input type="hidden" name="person" value="${esc(p.person)}">`}
    <div class="arrow"><select name="type">${opts(AR.promoTypes, p.type)}</select><input name="fromRank" placeholder="الرتبة القديمة" value="${esc(p.fromRank || '')}"><input name="toRank" placeholder="الرتبة الجديدة" value="${esc(p.toRank || '')}"></div>
    <div class="arrow"><input name="sector" placeholder="القطاع" value="${esc(p.sector || '')}"><input name="fromSector" placeholder="القطاع القديم (للنقل)" value="${esc(p.fromSector || '')}"><input type="date" name="date" value="${esc(p.date || '')}"></div>
    <textarea name="sources" rows="2" dir="auto" placeholder="المصدر — العنوان | https://…">${esc(srcText(p.sources))}</textarea>
    <input name="note" placeholder="ملاحظة (اختياري)" value="${esc(p.note || '')}">
    <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn primary sm" data-act="approved">✓ اعتمد</button>${isNew ? '' : '<button class="btn outline sm" data-act="rejected">ارفض</button><button class="btn outline sm" data-act="delete">احذف</button>'}</div></form>`;
}
async function arPro() {
  const r = await api('ar-promos');
  $('arPend').textContent = r.pending.length ? `(${r.pending.length})` : '';
  $('arPro').innerHTML = (r.pending.length ? r.pending.map(p => `<div class="hlc">${promoForm(p)}</div>`).join('') : '<p class="sub">ما في تغييرات تنتظرك</p>')
    + (r.recent.length ? `<p class="sub" style="margin-top:12px">آخر اللي راجعته:</p><ul class="chlist">${r.recent.slice(0, 15).map(p => `<li><span>${p.status === 'approved' ? '✓' : '✗'} ${esc(p.name)} · ${esc(p.typeName)} ${p.toRank ? '← ' + esc(p.toRank) : ''}</span><button class="mini" data-pdel="${esc(p.id)}">حذف</button></li>`).join('')}</ul>` : '');
}
document.addEventListener('click', async e => {
  const b = e.target.closest('.arpf [data-act]');
  if (b) {
    e.preventDefault(); const f = b.closest('form'), fd = Object.fromEntries(new FormData(f));
    try {
      if (b.dataset.act === 'delete') await api('ar-promo-delete', { id: f.dataset.pid });
      else await api('ar-promo-save', { ...fd, id: f.dataset.pid, status: b.dataset.act });
      toast('تم ✔'); arPro(); if (!f.dataset.pid) f.reset();
    } catch (err) { toast(err.message); }
    return;
  }
  const pd = e.target.closest('[data-pdel]'); if (pd) { try { await api('ar-promo-delete', { id: pd.dataset.pdel }); arPro(); } catch (err) { toast(err.message); } return; }
  const fe = e.target.closest('[data-fe]');
  if (fe) { const f = JSON.parse($('arFacts').dataset.f).find(x => x.id === fe.dataset.fe); $('arFId').value = f.id; $('arFType').value = f.type; $('arFDate').value = f.date || ''; $('arFEnd').value = f.end || ''; $('arFSt').value = f.status; $('arFText').value = f.text; $('arFSrc').value = srcText(f.sources); $('arFText').focus(); return; }
  const fdl = e.target.closest('[data-fd]'); if (fdl) { if (!confirm('تحذف هالمعلومة؟')) return; try { await api('ar-fact-delete', { key: $('arWho').value, id: fdl.dataset.fd }); arFacts(); } catch (err) { toast(err.message); } return; }
  const rd = e.target.closest('[data-rdel]'); if (rd) { if (!confirm('تحذف هالعلاقة؟')) return; try { await api('ar-rel-delete', { id: rd.dataset.rdel }); arRels(); } catch (err) { toast(err.message); } return; }
  const re = e.target.closest('[data-redit]');
  if (re) { const r = JSON.parse(re.dataset.redit); $('arRId').value = r.id; $('arRA').value = r.a; $('arRB').value = r.b; $('arRType').value = r.type; $('arRSt').value = r.status; $('arRSince').value = r.since; $('arRUntil').value = r.until; $('arRNote').value = r.note; $('arRSrc').value = srcText(r.sources); $('arROk').checked = r.ok; $('arRF').scrollIntoView({ behavior: 'smooth' }); }
});
// العلاقات
async function arRels() {
  const r = await api('ar-rels');
  $('arRels').innerHTML = r.items.length ? `<ul class="chlist">${r.items.map(x => `<li><span>${x.ok ? '✓' : '⚠️'} ${esc(x.aName)} ↔ ${esc(x.bName)} · <b>${esc(x.typeName)}</b> <span class="smp">${x.status === 'past' ? 'سابقة' : 'حالية'} · ${x.sources.length} مصدر</span></span><span style="display:flex;gap:4px"><button class="mini" data-redit="${esc(JSON.stringify(x))}">تعديل</button><button class="mini" data-rdel="${esc(x.id)}">حذف</button></span></li>`).join('')}</ul>` : '<p class="sub">ما في علاقات للحين</p>';
}
$('arRF').onsubmit = async e => { e.preventDefault(); try { await api('ar-rel-save', { id: $('arRId').value, a: $('arRA').value, b: $('arRB').value, type: $('arRType').value, status: $('arRSt').value, since: $('arRSince').value, until: $('arRUntil').value, note: $('arRNote').value, sources: $('arRSrc').value, ok: $('arROk').checked }); toast('انحفظت ✔'); $('arRF').reset(); $('arRId').value = ''; arRels(); } catch (err) { toast(err.message); } };
async function arLog() { const r = await api('ar-audit'); $('arLog').innerHTML = r.items.map(x => `<li><span>${esc(x.action)}<span class="smp">${esc(x.detail)} · ${new Date(x.at).toLocaleString('ar-AE')}${x.by ? ' · ' + esc(x.by) : ''}</span></span></li>`).join('') || '<li class="sub">ما في تعديلات للحين</li>'; }

// ---- الأحداث المكتشفة ----
const LV = { 'عالي': '🔴', 'متوسط': '🟠', 'منخفض': '🟡' };
async function loadEv() {
  let r; try { r = await api('ev-list'); } catch { return; }
  const sug = r.items.filter(e => e.status === 'suggested'), done = r.items.filter(e => e.status !== 'suggested').slice(0, 10);
  $('dtList').innerHTML = (sug.length ? sug.map(e => `<div class="hlc hlg"><b>${LV[e.level] || ''} أهمية ${esc(e.level)} · «${esc(e.labels.join('، '))}»</b>
    <span class="smp">${e.n} مقطع من ${e.chans} قنوات في آخر ٤٨ ساعة (المعدّل الطبيعي ${e.base}) · بدأ ينتشر ${new Date(e.first).toLocaleString('ar-AE')} · السرعة ${e.speed} مقطع بالساعة</span>
    <ul class="sub" style="margin:4px 0;padding-inline-start:18px;line-height:1.9">${e.clips.slice(0, 8).map(c => `<li><a href="${c.id.startsWith('k:') ? '/r/' + esc(c.id.slice(2)) : 'https://www.youtube.com/watch?v=' + esc(c.id)}" target="_blank" rel="noopener">${esc(c.title)}</a> <span class="smp">${esc(c.ch)}</span></li>`).join('')}</ul>
    <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn primary sm" data-evn="${esc(e.id)}" data-evt="${esc(e.labels[0])}">📰 اكتب خبر عنه</button><button class="btn outline sm" data-rxd="${esc(e.id)}">🧩 ابنِ منه حدث</button><button class="btn outline sm" data-evs="${esc(e.id)}" data-st="approved">✓ حدث صحيح</button><button class="btn outline sm" data-evs="${esc(e.id)}" data-st="dismissed">تجاهل</button></div></div>`).join('') : '<p class="sub">ما في أحداث جديدة الحين</p>')
    + (done.length ? `<p class="sub" style="margin-top:10px">آخر اللي راجعته:</p><ul class="chlist">${done.map(e => `<li><span>${e.status === 'approved' ? '✓' : '✗'} «${esc(e.labels.join('، '))}» <span class="smp">${e.n} مقطع · ${new Date(e.found).toLocaleDateString('ar-AE')}</span></span></li>`).join('')}</ul>` : '');
}
$('dtRun').onclick = async () => { try { const r = await api('ev-run'); toast(r.added ? `لقينا ${r.added} حدث جديد` : 'ما في أحداث جديدة'); loadEv(); } catch (err) { toast(err.message); } };
document.addEventListener('click', async e => {
  const s = e.target.closest('[data-evs]'); if (s) { try { await api('ev-set', { id: s.dataset.evs, status: s.dataset.st }); loadEv(); } catch (err) { toast(err.message); } return; }
  const n = e.target.closest('[data-evn]'); if (n) { $('nwId').value = ''; $('nwTitle').value = ''; $('nwTitle').placeholder = 'عنوان الخبر عن: ' + n.dataset.evt; $('nwTitle').scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => $('nwTitle').focus(), 400); api('ev-set', { id: n.dataset.evn, status: 'approved' }).then(loadEv).catch(() => {}); }
});

// ---- حقيقة أم إشاعة + الوثائقيات ----
let TR = null, DC = null;
const selVals = el => [...el.selectedOptions].map(o => o.value);
const setSel = (el, ks) => { const S = new Set(ks || []); [...el.options].forEach(o => { o.selected = S.has(o.value); }); };
const clipText = a => (a || []).map(c => c.id.startsWith('k:') ? location.origin + '/r/' + c.id.slice(2) : 'https://youtu.be/' + c.id).join('\n');
async function trInit() {
  if (!AR) { try { AR = await api('ar-universe'); } catch { return; } }
  const who = AR.items.map(u => `<option value="${esc(u.key)}">${esc(u.name)}${u.sector ? ' · ' + esc(u.sector) : ''}</option>`).join('');
  ['fcEnts', 'dcEnts', 'chEnts'].forEach(i => { $(i).innerHTML = who; });
  await fcLoad(); await dcLoad();
  $('fcSt').innerHTML = opts(TR.types, 'checking'); $('dcCat').innerHTML = opts(DC.cats, 'event');
}
document.querySelector('.trtabs').onclick = e => {
  const b = e.target.closest('[data-tt]'); if (!b) return;
  document.querySelectorAll('.trtabs button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('[data-tp]').forEach(x => x.hidden = x.dataset.tp !== b.dataset.tt);
};
async function clipCheck(ta, box) {
  if (!$(ta).value.trim()) { $(box).innerHTML = ''; return; }
  try { const r = await api('tr-clip', { q: $(ta).value }); $(box).innerHTML = r.items.length ? r.items.map(c => c.missing ? `<span class="bad">✗ ${esc(c.id)}: مو موجود في أرشيف الموقع (ما راح ينحفظ)</span>` : `<span>✓ ${esc(c.title)} <span class="smp">${esc(c.ch)}</span></span>`).join('') : '<span class="bad">ما لقينا روابط صحيحة</span>'; } catch (err) { toast(err.message); }
}
$('fcCkB').onclick = () => clipCheck('fcClips', 'fcCk'); $('chCkB').onclick = () => clipCheck('chClips', 'chCk');
// --- الأخبار
async function fcLoad() {
  TR = await api('tr-claims');
  $('trReqN').textContent = TR.reqs.length ? '· ' + TR.reqs.length : '';
  $('trReqs').innerHTML = TR.reqs.length ? `<p class="sub" style="font-weight:700">📥 طلبات وبلاغات الزوار (${TR.reqs.length})</p>` + TR.reqs.map(q => `<div class="trreq"><b>${q.kind === 'remove' ? '🗑️ طلب إزالة محتوى (صاحب حقوق)' : q.kind === 'report' ? '🚩 بلاغ معلومة غلط' : '🔎 طلب تحقق'}</b><span>${esc(q.text)}</span>${q.link ? `<a class="smp" href="${esc(q.link)}" target="_blank" rel="noopener nofollow" dir="ltr">${esc(q.link)}</a>` : ''}${q.target ? `<a class="smp" href="${esc(q.target)}" target="_blank">الصفحة: ${esc(q.target)}</a>` : ''}<span class="smp">${new Date(q.at).toLocaleString('ar-AE')}</span>
    <div style="display:flex;gap:6px;flex-wrap:wrap">${q.kind === 'check' ? `<button class="btn primary sm" type="button" data-rqc="${esc(q.id)}">ابدأ التحقق منه</button>` : ''}<button class="btn outline sm" type="button" data-rqd="${esc(q.id)}" data-st="done">تمت المراجعة</button><button class="btn outline sm" type="button" data-rqd="${esc(q.id)}" data-st="dismissed">تجاهل</button></div></div>`).join('') : '';
  $('fcList').innerHTML = TR.items.map(c => `<li><span>${c.published ? '🟢' : '⚪️'} <b>${esc(c.label)}</b> · ${esc(c.title)}<span class="smp">${c.sources.length} مصدر · ${c.clips.length} مقطع · ${new Date(c.checkedAt).toLocaleDateString('ar-AE')}</span></span><span style="display:flex;gap:4px"><button class="mini" data-fce="${esc(c.id)}">تعديل</button><button class="mini" data-fcd="${esc(c.id)}">حذف</button></span></li>`).join('') || '<li><span class="sub">ما في أخبار للحين</span></li>';
}
function fcFill(c = {}) {
  $('fcId').value = c.id || ''; $('fcReq').value = c.fromReq || ''; $('fcTitle').value = c.title || ''; $('fcClaim').value = c.claim || ''; $('fcSt').value = c.status || 'checking';
  $('fcReason').value = c.reason || ''; $('fcSrc').value = srcText(c.sources); $('fcClips').value = clipText(c.clips); setSel($('fcEnts'), c.ents); $('fcPub').checked = !!c.published; $('fcCk').innerHTML = '';
}
$('fcNew').onclick = () => fcFill();
$('fcF').onsubmit = async e => {
  e.preventDefault();
  try { await api('tr-claim-save', { id: $('fcId').value, fromReq: $('fcReq').value, title: $('fcTitle').value, claim: $('fcClaim').value, status: $('fcSt').value, reason: $('fcReason').value, sources: $('fcSrc').value, clips: $('fcClips').value, ents: selVals($('fcEnts')), published: $('fcPub').checked }); toast('انحفظ ✓'); fcFill(); fcLoad(); } catch (err) { toast(err.message); }
};
// --- الوثائقيات
async function dcLoad(keep) {
  DC = await api('tr-docs');
  const cur = keep ?? $('dcWhich').value;
  $('dcWhich').innerHTML = '<option value="">➕ وثائقي جديد</option>' + DC.items.map(d => `<option value="${esc(d.id)}">${d.published ? '🟢' : '⚪️'} ${esc(d.title)} (${d.chN} فصل)</option>`).join('');
  $('dcWhich').value = DC.items.some(d => d.id === cur) ? cur : ''; dcShow();
}
function dcShow() {
  const d = DC.items.find(x => x.id === $('dcWhich').value);
  $('dcTitle').value = d?.title || ''; $('dcCat').value = d?.cat || 'event'; $('dcSum').value = d?.summary || ''; $('dcCover').value = d?.coverId ? clipText([{ id: d.coverId }]) : '';
  setSel($('dcEnts'), d?.ents); $('dcPub').checked = !!d?.published; $('dcDel').hidden = !d; $('chF').hidden = !d;
  $('dcChs').innerHTML = d ? `<p class="sub" style="font-weight:700;margin-top:14px">الفصول (بالترتيب اللي ينعرض، والفصول اللي لها تاريخ تترتب زمنياً)</p><ul class="chlist">${d.raw.map((c, i) => `<li><span>${c.gap ? '⚠️' : '✓'} ${i + 1}. <b>${esc(c.title)}</b> ${c.date ? '· ' + esc(c.date) : ''}<span class="smp">${c.sources.length} مصدر · ${c.clips.length} مقطع${c.gap ? ' · بدون مصدر' : ''}</span></span><span style="display:flex;gap:4px"><button class="mini" data-chm="${esc(c.id)}" data-dir="up">▲</button><button class="mini" data-chm="${esc(c.id)}" data-dir="down">▼</button><button class="mini" data-che="${esc(c.id)}">تعديل</button><button class="mini" data-chd="${esc(c.id)}">حذف</button></span></li>`).join('') || '<li><span class="sub">ما في فصول للحين. ضيف أول فصل من تحت</span></li>'}</ul>` : '';
  chFill();
}
function chFill(c = {}) {
  $('chId').value = c.id || ''; $('chHead').textContent = c.id ? '✏️ تعديل فصل' : '➕ فصل جديد'; $('chTitle').value = c.title || ''; $('chDate').value = c.date || ''; $('chText').value = c.text || '';
  $('chSrc').value = srcText(c.sources); $('chClips').value = clipText((c.clips || []).map(id => ({ id }))); setSel($('chEnts'), c.ents); $('chGap').checked = !!c.gap; $('chCk').innerHTML = '';
}
$('dcWhich').onchange = dcShow; $('chNew').onclick = () => chFill();
$('dcF').onsubmit = async e => {
  e.preventDefault();
  try { const r = await api('tr-doc-save', { id: $('dcWhich').value, title: $('dcTitle').value, cat: $('dcCat').value, summary: $('dcSum').value, cover: $('dcCover').value, ents: selVals($('dcEnts')), published: $('dcPub').checked }); toast('انحفظ ✓'); dcLoad(r.id); } catch (err) { toast(err.message); }
};
$('dcDel').onclick = async () => { if (!confirm('تحذف الوثائقي كامل مع فصوله؟')) return; try { await api('tr-doc-delete', { id: $('dcWhich').value }); toast('انحذف'); dcLoad(''); } catch (err) { toast(err.message); } };
$('chF').onsubmit = async e => {
  e.preventDefault();
  try { await api('tr-ch-save', { doc: $('dcWhich').value, id: $('chId').value, title: $('chTitle').value, date: $('chDate').value, text: $('chText').value, sources: $('chSrc').value, clips: $('chClips').value, ents: selVals($('chEnts')), gap: $('chGap').checked }); toast('انحفظ الفصل ✓'); dcLoad(); } catch (err) { toast(err.message); }
};
document.addEventListener('click', async e => {
  const t = e.target, D = t.dataset || {};
  try {
    if (D.fce) { const c = TR.items.find(x => x.id === D.fce); fcFill({ ...c, clips: c.clipIds.map(id => ({ id })) }); $('fcTitle').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    else if (D.fcd) { if (confirm('تحذف هالخبر؟')) { await api('tr-claim-delete', { id: D.fcd }); fcLoad(); } }
    else if (D.rqc) { const q = TR.reqs.find(x => x.id === D.rqc); fcFill({ title: q.text.slice(0, 160), claim: q.text, sources: q.link ? [{ label: 'رابط من الزائر', url: q.link }] : [], fromReq: q.id }); $('fcTitle').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    else if (D.rqd) { await api('tr-req-set', { id: D.rqd, status: D.st }); fcLoad(); }
    else if (D.che) { const d = DC.items.find(x => x.id === $('dcWhich').value); chFill(d.raw.find(c => c.id === D.che)); $('chTitle').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    else if (D.chd) { if (confirm('تحذف هالفصل؟')) { await api('tr-ch-delete', { doc: $('dcWhich').value, id: D.chd }); dcLoad(); } }
    else if (D.chm) { await api('tr-ch-move', { doc: $('dcWhich').value, id: D.chm, dir: D.dir }); dcLoad(); }
  } catch (err) { toast(err.message); }
});

// ---- مين داخل + تشغيل الموقع ----
let ME = { role: 'owner' };
async function whoInit() {
  try { ME = await api('whoami'); } catch { return; }
  const lv = { owner: 3, editor: 2, reviewer: 1 }[ME.role] || 0;
  $('whoAmI').textContent = ME.name === ME.roleName ? ME.name : `${ME.name} · ${ME.roleName}`;
  document.querySelectorAll('[data-lv]').forEach(el => { if (+el.dataset.lv > lv) el.hidden = true; });
  admTabsBuild();
  if (lv >= 2) wdLoad();
  if (lv >= 3) { opsJobs(); setInterval(() => { if (!document.hidden) opsJobs(); }, 30000); }
}
$('opsTabs').onclick = e => {
  const b = e.target.closest('[data-ot]'); if (!b) return;
  $('opsTabs').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('[data-op]').forEach(x => x.hidden = x.dataset.op !== b.dataset.ot);
  ({ jobs: opsJobs, team: opsTeam, bk: opsBk, sys: opsSys })[b.dataset.ot]();
};
const when = t => t ? new Date(t).toLocaleString('ar-AE') : '—';
async function opsJobs() {
  let d; try { d = await api('jobs'); } catch { return; }
  $('jobList').innerHTML = d.jobs.map(j => `<li><span>${j.run ? '⏳' : j.ok ? '🟢' : '🔴'} <b>${esc(j.k)}</b><span class="smp">${j.note ? esc(j.note) + ' · ' : ''}${j.last ? 'آخر تشغيل: ' + when(j.last) : ''}${j.err ? ' · <b style="color:#ef5b5b">' + esc(j.err) + '</b>' : ''}</span></span></li>`).join('')
    + `<li><span>🖥️ <b>الموقع نفسه</b><span class="smp">شغّال من ${Math.round(d.uptime / 3600)} ساعة · يستهلك ${d.mem} ميغا رام</span></span></li>`;
  $('errList').innerHTML = d.errors.map(x => `<li><span class="smp">${when(x.t)} · ${esc(x.msg)}</span></li>`).join('') || '<li><span class="sub">ما في أخطاء ✓</span></li>';
}
async function opsTeam() {
  let d; try { d = await api('team-list'); } catch (err) { return toast(err.message); }
  $('tmList').innerHTML = d.items.map(m => `<li><span>${m.off ? '⏸️' : '🟢'} <b>${esc(m.name)}</b> · ${esc(m.roleName)}<span class="smp" dir="ltr">${esc(m.user)}</span><span class="smp">آخر دخول: ${when(m.last)}</span></span><span style="display:flex;gap:4px"><button class="mini" data-tme="${esc(m.id)}">تعديل</button><button class="mini" data-tmo="${esc(m.id)}">${m.off ? 'فعّل' : 'وقّف'}</button><button class="mini" data-tmd="${esc(m.id)}">حذف</button></span></li>`).join('') || '<li><span class="sub">ما في حسابات. أنت بس اللي تدخل اللوحة</span></li>';
  $('tmList').dataset.j = JSON.stringify(d.items);
}
const tmFill = (m = {}) => { $('tmId').value = m.id || ''; $('tmName').value = m.name || ''; $('tmUser').value = m.user || ''; $('tmRole').value = m.role || 'editor'; $('tmPw').value = ''; $('tmPw').placeholder = m.id ? 'كلمة سر جديدة (خلها فاضية إذا ما تبي تغيرها)' : 'كلمة السر (١٠ أحرف أو أكثر)'; };
$('tmNew').onclick = () => tmFill();
$('tmF').onsubmit = async e => { e.preventDefault(); try { await api('team-save', { id: $('tmId').value, name: $('tmName').value, user: $('tmUser').value, role: $('tmRole').value, password: $('tmPw').value }); toast('انحفظ ✓'); tmFill(); opsTeam(); } catch (err) { toast(err.message); } };
async function opsBk() {
  let d; try { d = await api('backup-list'); } catch (err) { return toast(err.message); }
  $('bkList').innerHTML = d.items.map(b => `<li><span>💾 ${when(b.at)}<span class="smp">${(b.size / 1e6).toFixed(1)} ميغا</span></span><button class="mini" data-bkr="${esc(b.name)}">♻️ استرجع</button></li>`).join('') || '<li><span class="sub">ما في نسخ للحين</span></li>';
}
$('bkNow').onclick = async () => { try { await api('backup-now', {}); toast('انحفظت النسخة ✓'); opsBk(); } catch (err) { toast(err.message); } };
document.addEventListener('click', async e => {
  const D = e.target.dataset || {};
  try {
    if (D.tme) { tmFill(JSON.parse($('tmList').dataset.j).find(m => m.id === D.tme)); $('tmName').scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    else if (D.tmo) { await api('team-off', { id: D.tmo }); opsTeam(); }
    else if (D.tmd) { if (confirm('تحذف الحساب؟')) { await api('team-delete', { id: D.tmd }); opsTeam(); } }
  } catch (err) { toast(err.message); }
});

// ---- إعادة بناء الحدث ----
let RX = null;
const RXT = { clip: '🎬 مقطع', reel: '⚡ ريل', vod: '🔴 بث', moment: '🎥 زوايا' };
const dLocal = iso => { if (!iso) return ''; const d = new Date(Date.parse(iso) + 4 * 3600e3); return d.toISOString().slice(0, 16); };
async function rxLoad(id) {
  try { RX = await api('rx-get', { id }); } catch (err) { return toast(err.message); }
  $('rxBox').hidden = false;
  if (!$('rxEnts').options.length && AR) $('rxEnts').innerHTML = AR.items.map(u => `<option value="${esc(u.key)}">${esc(u.name)}${u.sector ? ' · ' + esc(u.sector) : ''}</option>`).join('');
  setSel($('rxEnts'), RX.ents); $('rxSrc').value = srcText(RX.sources); $('rxPub').checked = RX.published;
  $('rxStages').innerHTML = RX.rawStages.map(s => `<li><span><b>${esc(s.title)}</b><span class="smp">${s.at ? dLocal(s.at).replace('T', ' ') + ' (الإمارات)' : 'بدون وقت'} · ${(s.sources || []).length} مصدر</span></span><span style="display:flex;gap:4px"><button class="mini" data-rxse="${esc(s.id)}">تعديل</button><button class="mini" data-rxsd="${esc(s.id)}">حذف</button></span></li>`).join('') || '<li><span class="sub">ما في مراحل. الحدث بيطلع كقائمة مقاطع بالترتيب</span></li>';
  const stOpt = sel => `<option value="">بدون مرحلة</option>` + RX.rawStages.map(s => `<option value="${esc(s.id)}"${s.id === sel ? ' selected' : ''}>${esc(s.title)}</option>`).join('');
  $('rxLinks').innerHTML = RX.items.map(x => `<li><span>${RXT[x.type]} <b>${esc(x.title)}</b><span class="smp">${esc(x.ch || '')} · ${x.by === 'admin' ? 'أضفته أنت' : 'ثقة ' + x.conf + '٪'}${x.sync && x.sync.length ? ' · متزامن مع ' + x.sync.length + ' مرحلة' : ''}</span></span><span style="display:flex;gap:4px;align-items:center"><select data-rxls="${esc(x.ref)}">${stOpt(x.stage)}</select><button class="mini" data-rxu="${esc(x.ref)}">فك</button></span></li>`).join('') || '<li><span class="sub">ما في شي مربوط</span></li>';
  $('rxSugAt').textContent = RX.sugAt ? '· آخر بحث ' + new Date(RX.sugAt).toLocaleString('ar-AE') : '';
  $('rxSugs').innerHTML = RX.sugs.filter(s => !s.missing).map(s => `<li><span>${RXT[s.type]} <b>${esc(s.title)}</b> <b style="color:${s.conf >= 75 ? '#34c77b' : s.conf >= 50 ? '#e9b949' : '#aaa'}">${s.conf}٪</b><span class="smp">${esc(s.ch || '')} · ${s.t ? new Date(s.t).toLocaleString('ar-AE') : ''}</span><span class="smp">${(s.why || []).map(esc).join(' · ')}</span><a class="smp" href="${esc(s.url)}" target="_blank">افتحه</a></span><span style="display:flex;gap:4px"><button class="mini" data-rxa="${esc(s.ref)}">✓ اربطه</button><button class="mini" data-rxr="${esc(s.ref)}">✗ مو منه</button></span></li>`).join('') || `<li><span class="sub">${RX.sugAt ? 'ما لقينا شي جديد يخص الحدث' : 'اضغط الزر عشان يدوّر'}</span></li>`;
}
$('rxMetaSave').onclick = async () => { try { await api('rx-meta', { id: RX.id, ents: selVals($('rxEnts')), sources: $('rxSrc').value, published: $('rxPub').checked }); toast('انحفظ ✓'); rxLoad(RX.id); loadEvents(); } catch (err) { toast(err.message); } };
const rxStFill = (s = {}) => { $('rxSid').value = s.id || ''; $('rxStT').value = s.title || ''; $('rxStAt').value = dLocal(s.at); $('rxStD').value = s.desc || ''; $('rxStS').value = srcText(s.sources); };
$('rxStNew').onclick = () => rxStFill();
$('rxStF').onsubmit = async e => { e.preventDefault(); try { await api('rx-stage-save', { id: RX.id, sid: $('rxSid').value, title: $('rxStT').value, at: $('rxStAt').value, desc: $('rxStD').value, sources: $('rxStS').value }); toast('انحفظت المرحلة ✓'); rxStFill(); rxLoad(RX.id); } catch (err) { toast(err.message); } };
$('rxSug').onclick = async e => { e.target.disabled = true; try { const r = await api('rx-suggest', { id: RX.id }); toast(r.n ? `لقينا ${r.n} اقتراح` : 'ما لقينا شي جديد'); await rxLoad(RX.id); } catch (err) { toast(err.message); } e.target.disabled = false; };
$('rxRefAdd').onclick = async () => {
  const v = $('rxRef').value.trim(); let m, ref = '';
  if ((m = v.match(/\/r\/([\w-]{3,64})/))) ref = 'k:' + m[1]; else if ((m = v.match(/\/k\/([0-9a-f-]{36})/))) ref = 'v:' + m[1]; else if ((m = v.match(/\/m\/(mg-[a-f0-9]{10})/))) ref = 'm:' + m[1]; else if ((m = v.match(/(?:v=|youtu\.be\/|\/v\/)([\w-]{11})/))) ref = 'y:' + m[1];
  if (!ref) return toast('الرابط مو معروف');
  try { await api('rx-add-ref', { id: RX.id, ref }); $('rxRef').value = ''; rxLoad(RX.id); } catch (err) { toast(err.message); }
};
document.addEventListener('change', async e => { const s = e.target.closest('[data-rxls]'); if (!s) return; try { await api('rx-link-stage', { id: RX.id, ref: s.dataset.rxls, sid: s.value }); toast('انربط بالمرحلة ✓'); } catch (err) { toast(err.message); } });
document.addEventListener('click', async e => {
  const D = e.target.dataset || {};
  try {
    if (D.rxa) { await api('rx-accept', { id: RX.id, ref: D.rxa }); rxLoad(RX.id); }
    else if (D.rxr) { await api('rx-reject', { id: RX.id, ref: D.rxr }); rxLoad(RX.id); }
    else if (D.rxu) { if (confirm('تفك هالمقطع من الحدث؟')) { await api('rx-unlink', { id: RX.id, ref: D.rxu }); rxLoad(RX.id); loadEvents(); } }
    else if (D.rxse) rxStFill(RX.rawStages.find(s => s.id === D.rxse));
    else if (D.rxsd) { if (confirm('تحذف المرحلة؟')) { await api('rx-stage-delete', { id: RX.id, sid: D.rxsd }); rxLoad(RX.id); } }
    else if (D.rxd) {
      const r = await api('rx-from-detected', { did: D.rxd }); toast('انبنى حدث جديد (مو منشور). كمّله من قسم الأحداث'); loadEv(); await loadEvents();
      const li = document.querySelector(`#evList li[data-id="${r.id}"] [data-edit]`); if (li) li.click();
    }
  } catch (err) { toast(err.message); }
});

// ---- فصول البثوث ----
let VD = null;
const hmsA = s => { s = Math.max(0, Math.floor(+s || 0)); return `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const parseT = v => { const p = String(v || '').trim().split(':').map(Number); if (!p.length || p.some(x => isNaN(x))) return NaN; return p.reduce((a, x) => a * 60 + x, 0); };
async function vdInit() {
  let r; try { r = await api('vd-list', {}); } catch { return; }
  $('vdWho').innerHTML = '<option value="">اختار بث…</option>' + r.items.map(v => `<option value="${esc(v.uuid)}">${esc(v.name)} · ${new Date(v.date).toLocaleDateString('ar-AE')} · ${hmsA(v.duration)}${v.chN ? ' · ' + v.chN + ' فصل' : ''}</option>`).join('');
  if (!$('vdEnts').options.length) { if (!AR) { try { AR = await api('ar-universe'); } catch {} } if (AR) $('vdEnts').innerHTML = AR.items.map(u => `<option value="${esc(u.key)}">${esc(u.name)}${u.sector ? ' · ' + esc(u.sector) : ''}</option>`).join(''); }
}
async function vdLoad() {
  const u = $('vdWho').value; $('vdBox').hidden = !u; if (!u) return;
  try { VD = await api('vd-get', { uuid: u }); } catch (err) { return toast(err.message); }
  $('vdCh').innerHTML = VD.raw.slice().sort((a, b) => a.t - b.t).map(c => `<li><span><b>${hmsA(c.t)}</b> · ${esc(c.title)}</span><span style="display:flex;gap:4px"><button class="mini" data-vde="${esc(c.id)}">تعديل</button><button class="mini" data-vdd="${esc(c.id)}">حذف</button></span></li>`).join('') || '<li><span class="sub">ما في فصول</span></li>';
  $('vdMk').innerHTML = VD.markers.map(m => `<li><span><b>${hmsA(m.t)}</b>${m.approx ? ' ≈' : ''} · ${esc(m.title)}<span class="smp">${esc(m.why)}</span></span></li>`).join('') || '<li><span class="sub">ما في</span></li>';
  vdFill();
}
const vdFill = (c = {}) => { $('vdCid').value = c.id || ''; $('vdT').value = c.id ? hmsA(c.t) : ''; $('vdTitle').value = c.title || ''; setSel($('vdEnts'), c.ents); };
$('vdWho').onchange = vdLoad; $('vdNew').onclick = () => vdFill();
$('vdF').onsubmit = async e => { e.preventDefault(); const t = parseT($('vdT').value); if (isNaN(t)) return toast('اكتب الوقت مثل 1:23:45'); try { await api('vd-ch-save', { uuid: $('vdWho').value, cid: $('vdCid').value, t, title: $('vdTitle').value, ents: selVals($('vdEnts')) }); toast('انحفظ الفصل ✓'); vdLoad(); } catch (err) { toast(err.message); } };
$('vdSubSave').onclick = async () => { try { const r = await api('vd-subs', { uuid: $('vdWho').value, text: $('vdSub').value }); toast(r.removed ? 'انشالت الترجمة' : 'انحفظت الترجمة ✓'); } catch (err) { toast(err.message); } };
document.addEventListener('click', async e => {
  const D = e.target.dataset || {};
  try {
    if (D.vde) vdFill(VD.raw.find(c => c.id === D.vde));
    else if (D.vdd) { if (confirm('تحذف الفصل؟')) { await api('vd-ch-delete', { uuid: $('vdWho').value, cid: D.vdd }); vdLoad(); } }
  } catch (err) { toast(err.message); }
});

// ---- المقاطع المكررة ----
const dTh = x => `<a class="dupc" href="${esc(x.url || '#')}" target="_blank" rel="noopener"><img src="${esc(x.thumb || '')}" alt="" loading="lazy"><b>${esc(x.title || '')}</b><span class="smp">${esc(x.sub || '')}${x.missing ? ' · انشال' : ''}</span></a>`;
async function dupLoad() {
  let d; try { d = await api('dup-status', {}); } catch { return; }
  $('dupOn').checked = d.on;
  const K = { reel: 'ريلز', news: 'فيديوهات أخبار', yt: 'مقاطع يوتيوب (الصورة المصغّرة)', vod: 'بثوث محفوظة' };
  $('dupInfo').innerHTML = `<p class="sub">انحلل ${d.done} من ${d.total}${d.busy ? ' · يحلل الحين…' : ''} · ${Object.entries(d.kinds).map(([k, v]) => `${K[k]}: ${v.done}/${v.total}`).join(' · ')} · ${d.cuts} مقطع عرفنا من أي بث محفوظ وأي ثانية انقطع</p>${d.errors.length ? `<details><summary class="sub" style="cursor:pointer">⚠️ ${d.errors.length} ما قدرنا نحللهم</summary><ul class="chlist">${d.errors.map(e => `<li><span class="smp">${esc(e.ref)}: ${esc(e.err)}</span></li>`).join('')}</ul></details>` : ''}`;
  $('dupRev').innerHTML = d.review.map(p => `<div class="trreq"><div class="duppair">${dTh(p.A)}${dTh(p.B)}</div><b>تشابه ${p.score}٪</b><span class="smp">${(p.why || []).map(esc).join(' · ')}</span><div style="display:flex;gap:6px"><button class="btn primary sm" type="button" data-dups="${esc(p.id)}" data-st="confirmed">✓ نفس المقطع</button><button class="btn outline sm" type="button" data-dups="${esc(p.id)}" data-st="rejected">✗ مو نفسه</button></div></div>`).join('') || '<p class="sub">ما في شي ينتظر مراجعة ✓</p>';
  $('dupGrp').innerHTML = d.groups.map(g => `<div class="trreq"><div class="duprow">${g.refs.map(x => `<div>${dTh(x)}${x.ref === g.primary ? '<b class="smp" style="color:#34c77b">⭐ المعروضة</b>' : `<button class="mini" data-dupp="${esc(x.ref)}">خلّها المعروضة</button>`}</div>`).join('')}</div></div>`).join('') || '<p class="sub">ما في مجموعات للحين</p>';
}
$('dupOn').onchange = async e => { try { await api('dup-toggle', { on: e.target.checked }); toast(e.target.checked ? 'التحليل شغّال' : 'وقّفنا التحليل'); } catch (err) { toast(err.message); } };
document.addEventListener('click', async e => {
  const D = e.target.dataset || {};
  try {
    if (D.dups) { await api('dup-set', { id: D.dups, status: D.st }); dupLoad(); }
    else if (D.dupp) { await api('dup-primary', { ref: D.dupp }); toast('تمام ✓'); dupLoad(); }
  } catch (err) { toast(err.message); }
});

// ---- فصائل الجمهور ----
async function tmLoad() {
  let d; try { d = await api('tm-list', {}); } catch { return; }
  $('tmRep').innerHTML = d.reports.length ? `<p class="sub" style="font-weight:700">🚩 بلاغات (${d.reports.length})</p>` + d.reports.map(r => `<div class="trreq"><b>${esc(r.name)}</b><span>${esc(r.why)}</span><span class="smp">${r.by ? 'من ' + esc(r.by) + ' · ' : ''}${new Date(r.at).toLocaleString('ar-AE')}</span><button class="btn outline sm" type="button" data-tmrep="${esc(r.id)}">تمت المراجعة</button></div>`).join('') : '';
  $('tmAdm').innerHTML = `<li><span class="sub">${d.teams.length} فريق · ${d.users} حساب</span></li>` + d.teams.map(t => `<li><span>${esc(t.icon)} <b>${esc(t.name)}</b>${t.hidden ? ' (مخفي)' : ''}<span class="smp">${t.n} عضو · ${t.total} نقطة · القائد ${esc(t.leader || '')}</span><span class="smp">${t.members.map(m => `${esc(m.name)}${m.banned ? ' (موقوف)' : ''} <button class="mini" data-tmk="${esc(t.id)}" data-u="${esc(m.id)}">طرد</button><button class="mini" data-tmb="${esc(m.id)}">${m.banned ? 'فك الإيقاف' : 'أوقف الحساب'}</button>`).join(' · ')}</span></span><span style="display:flex;gap:4px"><button class="mini" data-tmh="${esc(t.id)}">${t.hidden ? 'أظهر' : 'أخفِ'}</button><button class="mini" data-tmn="${esc(t.id)}">غيّر الاسم</button><button class="mini" data-tmd="${esc(t.id)}">حذف</button></span></li>`).join('');
}
document.addEventListener('click', async e => {
  const D = e.target.dataset || {};
  try {
    if (D.tmrep) { await api('tm-report', { id: D.tmrep }); tmLoad(); }
    else if (D.tmh) { await api('tm-hide', { tid: D.tmh }); tmLoad(); }
    else if (D.tmn) { const n = prompt('الاسم الجديد للفريق:'); if (n) { await api('tm-rename', { tid: D.tmn, name: n, clearDesc: confirm('تمسح الوصف بعد؟') }); tmLoad(); } }
    else if (D.tmd) { if (confirm('تحذف الفريق؟ أعضاؤه يطلعون منه')) { await api('tm-delete', { tid: D.tmd }); tmLoad(); } }
    else if (D.tmk) { if (confirm('تطرده من الفريق؟')) { await api('tm-kick', { tid: D.tmk, uid: D.u }); tmLoad(); } }
    else if (D.tmb) { await api('tm-ban', { uid: D.tmb }); tmLoad(); }
  } catch (err) { toast(err.message); }
});

// ---- محتوى المتحف ----
let MU = null;
async function muLoad() {
  try { MU = await api('mu-get', {}); } catch { return; }
  $('muAdm').innerHTML = MU.halls.map(h => `<details class="trreq"><summary style="cursor:pointer"><b>${esc(h.title)}</b> <span class="smp">${h.items.filter(x => !x.hidden).length} معروض</span></summary>
    <div class="inline"><input data-muh="${esc(h.key)}" value="${esc(h.title)}" maxlength="40"><button class="mini" data-muhs="${esc(h.key)}">حفظ الاسم</button></div>
    <ul class="chlist">${h.items.map((x, i) => `<li><span>${x.pinned ? '📌 ' : ''}${x.hidden ? '🚫 ' : i < MU.max ? '✓ ' : ''}<b>${esc(x.title)}</b><span class="smp">${esc(x.sub || '')}${x.custom ? ' · لوحة مكتوبة' : ''}</span></span><span style="display:flex;gap:4px;flex-wrap:wrap"><button class="mini" data-muf="${esc(h.key)}" data-ref="${esc(x.ref)}" data-w="pin">${x.pinned ? 'فك التثبيت' : 'ثبّت'}</button><button class="mini" data-muf="${esc(h.key)}" data-ref="${esc(x.ref)}" data-w="hide">${x.hidden ? 'أظهر' : 'أخفِ'}</button><button class="mini" data-mup="${esc(x.ref)}">لوحة التعريف</button></span></li>`).join('') || '<li><span class="sub">ما في معروضات</span></li>'}</ul></details>`).join('');
}
document.addEventListener('click', async e => {
  const D = e.target.dataset || {};
  try {
    if (D.muhs) { await api('mu-hall', { hall: D.muhs, title: document.querySelector(`[data-muh="${D.muhs}"]`).value }); toast('انحفظ ✓'); muLoad(); }
    else if (D.muf) { await api('mu-flag', { hall: D.muf, ref: D.ref, what: D.w }); muLoad(); }
    else if (D.mup) {
      const it = MU.halls.flatMap(h => h.items).find(x => x.ref === D.mup);
      const t = prompt('نص لوحة التعريف (من المصادر بس). خلّه فاضي عشان ترجع للنص التلقائي:', it.custom ? it.text : ''); if (t === null) return;
      const src = t ? prompt('المصادر: العنوان | الرابط (افصل بين أكثر من مصدر بسطر جديد غير ممكن هني، فاكتب مصدر واحد)', srcText(it.sources).split('\n')[0] || '') : '';
      await api('mu-plaque', { ref: D.mup, text: t, sources: src || '' }); toast('انحفظ ✓'); muLoad();
    }
  } catch (err) { toast(err.message); }
});

// ---- استهلاك السيرفر ----
const GB = b => (b / 1e9).toFixed(b > 1e10 ? 0 : 1) + ' غيغا', MB = b => b < 1e6 ? Math.max(1, Math.round(b / 1e3)) + ' كيلو' : Math.round(b / 1e6) + ' ميغا';
async function opsSys() {
  let d; try { d = await api('sys', {}); } catch (err) { return toast(err.message); }
  const bar = (used, total) => `<div class="sysbar"><i style="width:${Math.min(100, used / total * 100).toFixed(1)}%"></i></div>`;
  const memUsed = d.memTotal - d.memFree, ld = d.load[0] / d.cpus;
  $('sysBox').innerHTML = `<ul class="chlist">
    <li><span>🧠 <b>المعالج</b><span class="smp">${d.cpus} أنوية · الحمل آخر دقيقة ${d.load[0]} (${Math.round(ld * 100)}٪ من طاقة السيرفر) · آخر ١٥ دقيقة ${d.load[2]}</span>${bar(d.load[0], d.cpus)}</span></li>
    <li><span>💾 <b>الذاكرة (كل السيرفر)</b><span class="smp">مستخدم ${MB(memUsed)} من ${MB(d.memTotal)} · الموقع نفسه يستهلك ${MB(d.rss)}</span>${bar(memUsed, d.memTotal)}</span></li>
    ${d.disk ? `<li><span>🗄️ <b>المساحة</b><span class="smp">فاضي ${GB(d.disk.free)} من ${GB(d.disk.total)}</span>${bar(d.disk.total - d.disk.free, d.disk.total)}</span></li>` : ''}
    <li><span>📁 <b>ملفات الموقع</b><span class="smp">قاعدة البيانات ${MB(d.dbBytes)} · ${Object.values(d.folders).map(f => `${f.name} ${f.bytes > 1e9 ? GB(f.bytes) : MB(f.bytes)}`).join(' · ')}</span></span></li>
    <li><span>⏱️ <b>التشغيل</b><span class="smp">الموقع شغّال من ${Math.round(d.uptime / 3600)} ساعة · السيرفر من ${Math.round(d.osUptime / 86400)} يوم · Node ${esc(d.node)}</span></span></li></ul>
    ${ld > 0.85 ? '<p class="sub">⚠️ المعالج مشغول واجد. لو الموقع ثقيل، وقّف مؤقتاً «تحليل المقاطع المكررة» أو «القناة على كيك».</p>' : ''}`;
}
document.addEventListener('click', async e => {
  const D = e.target.dataset || {};
  if (!D.bkr) return;
  const c = prompt(`تسترجع نسخة ${D.bkr}؟ كل التغييرات اللي بعدها بتروح (بس بناخذ نسخة من الحالي قبل). اكتب «استرجع» عشان تأكد:`);
  if (c === null) return;
  try { const r = await api('backup-restore', { name: D.bkr, confirm: c.trim() }); toast('♻️ تم. الموقع يعيد التشغيل، انتظر ٣٠ ثانية وحدّث الصفحة'); } catch (err) { toast(err.message); }
});
// ---- ترتيب اللوحة: تبويبات فوق، وكل تبويب يعرض أقسامه بس (بدل صفحة طويلة) ----
const ATABS = [
  ['home', '🏠', 'نظرة عامة', /زوّار الموقع|آخر العمليات/],
  ['news', '📰', 'الأخبار', /اكتب خبر|مفتاح نشر|غرفة العمليات|أحداث مكتشفة|حقيقة أم إشاعة|الأرشيف الموثّق|حدث جديد|evFormTitle/],
  ['streams', '🎬', 'البثوث والمقاطع', /ستريمرز ميستري على كيك|أرشيف بثوث كيك|فصول البثوث|الريلز|لقطات تلقائية|لقطات الجمهور|المقاطع المكررة|قناة البلدة|جمع المقاطع|أضف مقطع|قنوات الستريمرز|^المقاطع$/],
  ['wiki', '👤', 'الموسوعة', /مباشر القطاعات|نبذة الموسوعة|العصابات|الشخصيات|المتحف/],
  ['games', '🎮', 'الألعاب', /أسئلة التحدّي|القضايا|الملفات السوداء|المحققين|فصائل الجمهور|الدعوات/],
  ['world', '🌆', 'Mystery World', /Mystery World/],
  ['set', '⚙️', 'الإعدادات', /تشغيل الموقع|سجل الحماية|زر الدعم|إعدادات البحث/],
];
const panelTab = sec => { const t = (sec.querySelector('h2')?.textContent || '').trim(), id = sec.querySelector('h2')?.id || ''; return (ATABS.find(([, , , re]) => re.test(t) || re.test(id)) || ATABS.at(-1))[0]; };
function admTabsBuild() {
  const panels = [...document.querySelectorAll('#app main section.panel')];
  panels.forEach(p => { p.dataset.tab = panelTab(p); });
  const has = k => panels.some(p => p.dataset.tab === k && !p.hidden);
  $('admTabs').innerHTML = ATABS.filter(([k]) => has(k) || k === 'home').map(([k, ic, t]) => `<button type="button" data-at="${k}"><span>${ic}</span>${t}<em data-atn="${k}"></em></button>`).join('');
  let cur = (location.hash.match(/^#t-(\w+)/) || [])[1] || localStorage.getItem('mt_adm_tab') || 'home';
  if (!ATABS.some(([k]) => k === cur) || (!has(cur) && cur !== 'home')) cur = 'home';
  admTab(cur, true);
}
// كل قسم داخل التبويب ينطوي: يطلع عنوانه بس، وتضغطه يفتح (واللي فتحته يتذكره)
let AOPEN = {}; try { AOPEN = JSON.parse(localStorage.getItem('mt_adm_open') || '{}'); } catch {}
function admFold() {
  document.querySelectorAll('#app main section.panel').forEach((p, i) => {
    const h = p.firstElementChild; if (!h || p.dataset.fold) return;
    p.dataset.fold = (h.querySelector('h2') || h).textContent.trim().slice(0, 40) || 'p' + i;
    p.classList.add('col'); h.classList.add('colh');
    if (AOPEN[p.dataset.fold]) p.classList.add('open');
    h.addEventListener('click', e => {
      const ctl = e.target.closest('button, input, select, label, a');
      if (ctl) { if (!p.classList.contains('open')) { p.classList.add('open'); AOPEN[p.dataset.fold] = 1; localStorage.setItem('mt_adm_open', JSON.stringify(AOPEN)); } return; }
      const on = p.classList.toggle('open'); if (on) AOPEN[p.dataset.fold] = 1; else delete AOPEN[p.dataset.fold];
      try { localStorage.setItem('mt_adm_open', JSON.stringify(AOPEN)); } catch {}
    });
  });
}
function admTab(k, first) {
  admFold();
  try { localStorage.setItem('mt_adm_tab', k); } catch {}
  history.replaceState(null, '', '#t-' + k);
  $('admTabs').querySelectorAll('[data-at]').forEach(b => b.setAttribute('aria-current', b.dataset.at === k ? 'true' : 'false'));
  document.querySelectorAll('#app main section.panel').forEach(p => p.classList.toggle('tabx', p.dataset.tab !== k));
  // البطاقات (أرقام الموقع) بس في «نظرة عامة»
  $('cards').classList.toggle('tabx', k !== 'home');
  // الصفوف اللي فيها قسمين: تنخفي إذا ما فيها شي ظاهر
  document.querySelectorAll('#app main > .two').forEach(w => w.classList.toggle('tabx', ![...w.querySelectorAll('section.panel')].some(p => !p.hidden && !p.classList.contains('tabx'))));
  const vis = [...document.querySelectorAll('#app main section.panel')].filter(p => !p.hidden && !p.classList.contains('tabx'));
  if (vis.length === 1) vis.forEach(p => p.classList.add('open'));
  $('admTabs').querySelector(`[data-at="${k}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
  if (!first) scrollTo({ top: 0 });
}
$('admTabs').onclick = e => { const b = e.target.closest('[data-at]'); if (b) admTab(b.dataset.at); };
// فهرس البحث: يفتح التبويب اللي فيه القسم وينزل له
function admNav() {
  const secs = [...document.querySelectorAll('#app section.panel')].filter(s => !s.hidden && s.querySelector('h2'));
  secs.forEach((s, i) => { s.id ||= 'sec' + i; });
  const draw = q => { $('admNavU').innerHTML = secs.filter(s => !q || s.querySelector('h2').textContent.includes(q)).map(s => `<li><a href="#${s.id}"><small>${esc(ATABS.find(t => t[0] === s.dataset.tab)?.[2] || '')}</small> ${esc(s.querySelector('h2').textContent.trim())}</a></li>`).join('') || '<li class="sub">ما لقينا</li>'; };
  draw(''); $('admNavQ').oninput = e => draw(e.target.value.trim());
}
$('admNavB').onclick = () => { const l = $('admNavL'); l.hidden = !l.hidden; if (!l.hidden) { admNav(); $('admNavQ').focus(); } };
$('admNavU').onclick = e => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); $('admNavL').hidden = true; const el = document.querySelector(a.getAttribute('href')); if (!el) return; admTab(el.dataset.tab); el.classList.add('open'); setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); };

// ================= غرفة العمليات =================
let OR = null, orTab = 'st', orCdS = 'pending', orFeedSid = '', orFeedT = 0;
const hmA = s => { s = Math.max(0, Math.floor(+s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const tAE = iso => iso ? new Date(iso).toLocaleString('ar-AE', { timeZone: 'Asia/Dubai', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
const confC = c => c >= 75 ? '#34c77b' : c >= 55 ? '#e9b949' : '#ef8a5b';
const lnk = l => l ? `<a href="${esc(l.url)}" target="_blank" rel="noopener">${l.exact ? '▶ افتح عند اللحظة' : l.live ? '🔴 البث المباشر في كيك' : 'البث في كيك'}</a>` : '';
const copyBtn = (txt, lbl = '📋 انسخ') => `<button type="button" class="mini" data-copy="${esc(txt)}">${lbl}</button>`;
async function orLoad() { try { OR = await api('or-status', {}); } catch { return; } orPaint(); }
async function orTickUI() { await orLoad(); if (orTab === 'lv') orFeed(); }
function orPaint() {
  const d = OR, c = d.cfg, m = d.models[c.model];
  $('orBadge').textContent = d.ready ? `🟢 شغّال · يسمع ${d.caps.length} بث` : d.engine ? '⏸️ موقف' : '⚙️ المحرك للحين ما انركّب';
  $('orPend').textContent = d.counts.pending ? '· ' + d.counts.pending : '';
  if (orTab !== 'st') return;
  const warn = [];
  if (!d.engine) warn.push('⚙️ <b>المحرك للحين ما انركّب.</b> ينركّب بروحه مع التحديث الجاي (<code>mt-update</code>)، وأول مرة ياخذ تقريباً ٥ دقايق.');
  else if (!m.have) warn.push(d.dl ? `⬇️ ينزّل النموذج: ${Math.round(d.dl.got / 1e6)} من ${Math.round(d.dl.total / 1e6)} ميغا${d.dl.err ? ' · <b style="color:#ef5b5b">' + esc(d.dl.err) + '</b>' : ''}` : `⬇️ النموذج «${esc(m.label)}» للحين ما نزل. <button class="mini" data-orc="download">نزّله الحين (${m.mb} ميغا)</button>`);
  const st = d.state;
  $('orSt').innerHTML = `${warn.map(w => `<p class="sub">${w}</p>`).join('')}
    <ul class="chlist">
      <li><span>⚙️ <b>المعالجة</b><span class="smp">${st.busy ? (st.cur?.kind === 'live' ? 'يحوّل كلام بث مباشر' : `يحوّل بث محفوظ${st.cur?.pct != null ? ' (' + st.cur.pct + '٪)' : ''}`) : 'فاضي'} · ${st.processed} مقطع (٣٠ ثانية) انعالج من تشغيل الموقع${st.rtf != null ? ` · السرعة: ${st.rtf < 1 ? '✓ يلحق على البث' : '⚠️ أبطأ من البث'} (${st.rtf} ثانية معالجة لكل ثانية كلام)` : ''}${st.lag > 90 ? ` · ⚠️ متأخر ${Math.round(st.lag / 60)} دقيقة` : ''}</span></span></li>
      <li><span>📼 <b>البثوث المحفوظة</b><span class="smp">${c.vodOn ? `بالدور ${d.vodQueue} بث (تنعالج لما يفضى من المباشر)` : 'موقف'}</span></span></li></ul>
    <h3 class="lbl" style="margin-top:10px">🔴 مين يبث الحين (من ستريمرز ميستري)</h3>
    <ul class="chlist">${d.live.map(k => `<li><span>${k.monitored ? '🎧' : k.excluded ? '🚫' : '⚪'} <b>${esc(k.name)}</b><span class="smp">${esc(k.title)} · ${k.viewers} مشاهد${k.monitored ? ' · نسمعه الحين' : k.excluded ? ' · انشال من المراقبة' : !k.playable ? ' · ما نقدر نوصل لصوته' : ' · بالدور (حد البثوث بنفس الوقت ' + c.maxLive + ')'}</span></span><span style="display:flex;gap:4px" data-lv="3"><button class="mini" data-orx="${esc(k.slug)}">${k.excluded ? 'رجّعه للمراقبة' : 'وقّف مراقبته'}</button></span></li>`).join('') || '<li><span class="sub">ما في أحد من ستريمرز ميستري يبث الحين</span></li>'}</ul>
    ${c.exclude.length ? `<p class="sub">موقوفة مراقبتهم: ${c.exclude.map(x => `${esc(x)} <button class="mini" data-orx="${esc(x)}">رجّعه</button>`).join(' · ')}</p>` : ''}
    <div data-lv="3"><h3 class="lbl" style="margin-top:10px">⚙️ الإعدادات</h3>
      <div class="arrow"><label class="sub"><input type="checkbox" id="orOn" ${c.on ? 'checked' : ''}> النظام شغّال</label><label class="sub"><input type="checkbox" id="orVod" ${c.vodOn ? 'checked' : ''}> يحوّل البثوث المحفوظة بعد</label></div>
      <div class="arrow"><label class="sub">النموذج <select id="orModel">${Object.entries(d.models).map(([k, v]) => `<option value="${k}"${k === c.model ? ' selected' : ''}>${esc(v.label)} · ${v.mb} ميغا${v.have ? ' ✓' : ''}</option>`).join('')}</select></label>
      <label class="sub">أنوية المعالج <input type="number" id="orThr" min="1" max="${d.cpus}" value="${c.threads}" style="width:64px"> من ${d.cpus}</label><label class="sub">بثوث مباشرة بنفس الوقت <input type="number" id="orMax" min="0" max="4" value="${c.maxLive}" style="width:56px"></label></div>
      <p class="sub">نصيحة: ابدأ ببث واحد. لو «السرعة» تحت ١ (يلحق على البث) والمعالج مو مضغوط، زِد بث ثاني.</p></div>
    <h3 class="lbl" style="margin-top:10px">🧪 جرّب على بث واحد</h3><p class="sub">يحوّل أول ٣ دقايق من آخر بث محفوظ ويوريك النص والسرعة، عشان تتأكد إن كل شي شغّال.</p>
    <button class="btn primary sm" type="button" data-orc="test">▶ جرّب الحين</button><div id="orTest"></div>
    <h3 class="lbl" style="margin-top:10px">جلسات التفريغ</h3><ul class="chlist">${d.sess.map(s => `<li><span>${s.monitoring ? '🎧' : s.kind === 'vod' ? '📼' : '🔴'} <b>${esc(s.name)}</b><span class="smp">${esc((s.title || '').slice(0, 60))} · ${tAE(s.since)} · ${s.n} جملة${s.vod ? ' · مربوط بالبث المحفوظ' : ''}</span></span></li>`).join('') || '<li><span class="sub">للحين ما في</span></li>'}</ul>
    ${d.errors.length ? `<details><summary class="sub" style="cursor:pointer">⚠️ آخر الأخطاء (${d.errors.length})</summary><ul class="chlist">${d.errors.map(e => `<li><span class="smp">${tAE(e.at)} · ${esc(e.where)}: ${esc(e.msg)}</span></li>`).join('')}</ul></details>` : ''}`;
  orTest();
  const sel = $('orSess'), cur = sel.value; sel.innerHTML = '<option value="">اختار بث…</option>' + d.sess.map(s => `<option value="${esc(s.id)}">${s.monitoring ? '🎧 مباشر الحين · ' : ''}${esc(s.name)} · ${tAE(s.since)} (${s.n} جملة)</option>`).join(''); sel.value = cur;
  const ss = $('orSrS'); if (ss.options.length < 2) ss.insertAdjacentHTML('beforeend', [...new Map(d.sess.map(s => [s.slug, s.name])).entries()].map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join(''));
  if (ME?.role !== 'owner') document.querySelectorAll('#orPanel [data-lv="3"]').forEach(e => { e.hidden = true; });
}
async function orTest() {
  let r; try { r = (await api('or-test-result', {})).test; } catch { return; } if (!r || !$('orTest')) return;
  $('orTest').innerHTML = r.error ? `<p class="sub" style="color:#ef5b5b">آخر تجربة فشلت: ${esc(r.error)}</p>` : `<p class="sub">آخر تجربة (${tAE(r.at)}): بث ${esc(r.name)} · ٣ دقايق انعالجت في ${r.secs} ثانية (${r.rtf < 1 ? '✓ أسرع من البث' : '⚠️ أبطأ من البث'}) · ${r.segs.length} جملة · النموذج ${esc(r.model)}</p><ul class="chlist">${r.segs.slice(0, 30).map(s => `<li><span><b>${hmA(s.s)}</b> ${esc(s.text)} <span class="smp">ثقة ${Math.round(s.conf * 100)}٪</span></span></li>`).join('') || '<li><span class="sub">ما طلع كلام واضح (ممكن البث فيه موسيقى أو صمت)</span></li>'}</ul>`;
}
async function orFeed() {
  const sid = $('orSess').value; if (!sid) { $('orFeed').innerHTML = '<p class="sub">اختار بث من فوق</p>'; $('orPlayer').innerHTML = ''; return; }
  if (sid !== orFeedSid) {
    orFeedSid = sid; orFeedT = 0; $('orFeed').innerHTML = '';
    const s = OR.sess.find(x => x.id === sid);
    $('orPlayer').innerHTML = s?.monitoring ? `<iframe src="https://player.kick.com/${esc(s.slug)}?autoplay=false&muted=true" allow="autoplay; fullscreen" allowfullscreen title="بث ${esc(s.name)}"></iframe>` : s?.vod ? `<video id="orV" controls playsinline preload="metadata" src="/vod/${esc(s.vod)}.mp4" poster="/vod/${esc(s.vod)}.jpg"></video>` : '<p class="sub">البث خلص وللحين ما انحفظ في الموقع</p>';
  }
  let r; try { r = await api('or-feed', { sid, since: orFeedT }); } catch { return; }
  if (!r.items.length && orFeedT) return;
  orFeedT = r.items.length ? r.items[r.items.length - 1].t : orFeedT;
  const atBottom = $('orFeed').scrollTop + $('orFeed').clientHeight >= $('orFeed').scrollHeight - 40;
  $('orFeed').insertAdjacentHTML('beforeend', r.items.map(x => `<p data-off="${x.off}"><b>${hmA(x.off)}</b> ${esc(x.text)} <span class="smp" style="color:${confC(x.conf * 100)}">${Math.round(x.conf * 100)}٪</span></p>`).join(''));
  if (atBottom) $('orFeed').scrollTop = $('orFeed').scrollHeight;
}
async function orCands() {
  let d; try { d = await api('or-cands', { status: orCdS }); } catch { return; }
  $('orCands').innerHTML = d.items.map(c => `<div class="trreq"><b>${esc(c.catLabel)} <span style="color:${confC(c.conf)}">· ثقة ${c.conf}٪</span>${c.corr ? ' · ✓ أكثر من بث' : ''}</b>
    <span>«${esc(c.line)}»</span><span class="smp">السياق: ${esc(c.text.slice(0, 300))}</span>
    <span class="smp">🎙️ بث ${esc(c.name)} · ${tAE(c.at)} · الدقيقة ${hmA(c.off)} · ${lnk(c.link)} · الكلمات: ${c.matched.map(esc).join('، ')} · وضوح الصوت ${Math.round(c.asr * 100)}٪</span>
    <span class="smp">${c.why.map(esc).join(' · ')}</span>
    <div style="display:flex;gap:6px;flex-wrap:wrap">${c.status !== 'approved' ? `<button class="btn primary sm" type="button" data-orcs="${esc(c.id)}" data-s="approved">✓ خبر حقيقي</button>` : ''}${c.status !== 'rejected' ? `<button class="btn outline sm" type="button" data-orcs="${esc(c.id)}" data-s="rejected">✗ مو خبر</button>` : ''}${c.link.exact ? `<span class="inline"><input data-cs="${esc(c.id)}" value="${Math.max(0, c.link.t - 10)}" style="width:70px" title="البداية بالثانية"><input data-ce="${esc(c.id)}" value="${c.link.t + 30}" style="width:70px" title="النهاية بالثانية"><button class="mini" data-orcut="${esc(c.id)}">✂️ قص لقطة</button></span>` : ''}${c.clip ? `<a class="mini" href="/c/${esc(c.clip)}" target="_blank">اللقطة</a>` : ''}</div></div>`).join('') || '<p class="sub">ما في شي هني</p>';
}
async function orStories() {
  let d; try { d = await api('or-stories', { status: 'open' }); } catch { return; }
  $('orStories').innerHTML = d.items.map(s => `<div class="trreq"><b>🧵 ${esc(s.title)} <span style="color:${confC(s.conf)}">· ${s.conf}٪</span></b><span class="smp">${tAE(s.first)} ← ${tAE(s.last)} · ${s.items.length} لحظة من ${s.slugs.length} بث${s.names.length ? ' · ' + s.names.map(esc).join('، ') : ''}</span>
    ${s.conflicts.length ? `<span style="color:#ef8a5b">⚠️ تناقض: ${s.conflicts.map(esc).join(' · ')}</span>` : ''}${s.missing.length ? `<span class="smp">❔ ناقص: ${s.missing.map(esc).join(' · ')}</span>` : ''}
    <details><summary class="sub" style="cursor:pointer">الخط الزمني ومقارنة التصريحات</summary><ol class="sub" style="line-height:1.9">${s.items.map(x => `<li>${tAE(x.at)} · <b>${esc(x.name)}</b>${x.status === 'rejected' ? ' (مرفوض)' : x.status === 'approved' ? ' ✓' : ''}: «${esc(x.line)}» ${lnk(x.link)}</li>`).join('')}</ol>
      ${Object.keys(s.byStreamer).length > 1 ? `<p class="sub" style="font-weight:700">كل ستريمر وش قال:</p>${Object.entries(s.byStreamer).map(([n, L]) => `<p class="sub"><b>${esc(n)}:</b> ${L.map(x => '«' + esc(x.line) + '»').join(' · ')}</p>`).join('')}` : ''}</details>
    <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn primary sm" type="button" data-ored="${esc(s.id)}">✍️ جهّز خبر</button><button class="btn outline sm" type="button" data-ormg="${esc(s.id)}">ادمج مع قصة ثانية</button><button class="btn outline sm" type="button" data-orsd="${esc(s.id)}">قفل القصة</button></div></div>`).join('') || '<p class="sub">ما في قصص مفتوحة</p>';
}
async function orEditor(id) {
  let d; try { d = await api('or-draft', { id }); } catch (err) { return toast(err.message); }
  const v = d.saved || d.auto;
  $('orEd').innerHTML = `<p class="sub">المسودة مكتوبة من الكلام اللي انقال فعلاً في البثوث، مع وقته ومصدره. عدّلها كيف تبي. <b>ما تنتشر إلا لما تنسخها أنت.</b></p>
    <label class="sub">العنوان ${copyBtn(v.title)}<input id="edT" value="${esc(v.title)}"></label>
    <label class="sub">خبر مختصر ${copyBtn(v.short)}<textarea id="edS" rows="4">${esc(v.short)}</textarea></label>
    <label class="sub">التغطية التفصيلية ${copyBtn(v.long)}<textarea id="edL" rows="9">${esc(v.long)}</textarea></label>
    <label class="sub">منشور إكس (<span id="edXn">${v.x.length}</span>/280) ${copyBtn(v.x)}<textarea id="edX" rows="4" maxlength="280">${esc(v.x)}</textarea></label>
    <p class="sub" style="font-weight:700">التصريحات المهمة</p><ul class="chlist">${d.auto.quotes.map(q => `<li><span>«${esc(q.line)}» <span class="smp">— ${esc(q.who)} · ${esc(q.when)} · الدقيقة ${esc(q.at)} · <a href="${esc(q.url)}" target="_blank">المصدر</a></span></span>${copyBtn('«' + q.line + '» — ' + q.who)}</li>`).join('')}</ul>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary sm" type="button" id="edSave">حفظ المسودة</button><button class="btn outline sm" type="button" id="edNews">📰 انقلها لنموذج «اكتب خبر» في الموقع</button><button class="btn outline sm" type="button" id="edAuto">رجّع النص التلقائي</button></div>`;
  $('edX').oninput = e => { $('edXn').textContent = e.target.value.length; };
  $('edSave').onclick = async () => { try { await api('or-draft-save', { id, title: $('edT').value, short: $('edS').value, long: $('edL').value, x: $('edX').value }); toast('انحفظت المسودة ✓'); } catch (err) { toast(err.message); } };
  $('edAuto').onclick = () => { $('edT').value = d.auto.title; $('edS').value = d.auto.short; $('edL').value = d.auto.long; $('edX').value = d.auto.x; };
  $('edNews').onclick = () => { $('nwTitle').value = $('edT').value.slice(0, 140); $('nwBody').value = $('edS').value.slice(0, 4000); $('nwTitle').scrollIntoView({ behavior: 'smooth', block: 'center' }); toast('انقلت. راجعها واضغط حفظ في «اكتب خبر» لو تبي تنشرها'); };
}
$('orTabs').onclick = e => {
  const b = e.target.closest('[data-ort]'); if (!b) return; orTab = b.dataset.ort;
  $('orTabs').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('[data-orp]').forEach(x => x.hidden = x.dataset.orp !== orTab);
  ({ st: orPaint, lv: orFeed, cd: orCands, sy: orStories, dc: orDict })[orTab]?.();
};
$('orSess').onchange = () => { orFeedSid = ''; orFeed(); };
$('orFeed').onclick = e => { const p = e.target.closest('[data-off]'); const v = $('orV'); if (p && v) { v.currentTime = +p.dataset.off; v.play().catch(() => {}); } };
$('orCdF').onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; orCdS = b.dataset.s; $('orCdF').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); orCands(); };
$('orSrF').onsubmit = async e => {
  e.preventDefault(); let d; try { d = await api('or-search', { q: $('orQ').value, slug: $('orSrS').value, from: $('orSrA').value, to: $('orSrB').value }); } catch (err) { return toast(err.message); }
  $('orSr').innerHTML = `<p class="sub">${d.total} نتيجة</p>` + d.items.map(s => `<div class="trreq"><b>${esc(s.name)} <span class="smp">${tAE(s.since)}${s.live ? ' · 🔴 مباشر الحين' : ''} · ${s.n} مرة</span></b>${s.hits.map(h => `<span><b>${hmA(h.off)}</b> <span class="smp">${esc(h.prev)}</span> ${esc(h.text)} <span class="smp">${esc(h.next)}</span> · ${lnk(h.link)} <span class="smp" style="color:${confC(h.conf * 100)}">${Math.round(h.conf * 100)}٪</span></span>`).join('')}</div>`).join('') || '';
};
let ORD = null;
async function orDict() {
  try { ORD = await api('or-dict', {}); } catch { return; }
  const d = ORD.dict, ta = (k, v, n = 4) => `<label class="sub">${esc(k)}<textarea data-dk="${esc(n === 'c' ? '' : k)}" rows="4">${esc(v.join('\n'))}</textarea></label>`;
  $('orDict').innerHTML = Object.entries(d.cats).map(([k, c]) => `<label class="sub">${esc(c.label)}<textarea data-dc="${esc(k)}" data-dl="${esc(c.label)}" rows="4">${esc(c.words.join('\n'))}</textarea></label>`).join('')
    + [['joke', 'كلمات المزح (تنزّل الثقة)'], ['hypo', 'كلام افتراضي (تنزّل الثقة)'], ['neg', 'كلمات النفي'], ['announce', 'صيغ الإعلان (ترفع الثقة)'], ['aliases', 'أسماء مستعارة']].map(([k, l]) => `<label class="sub">${l}<textarea data-dx="${k}" rows="3">${esc((d[k] || []).join('\n'))}</textarea></label>`).join('');
}
$('orDictSave').onclick = async () => {
  const lines = t => t.value.split('\n').map(x => x.trim()).filter(Boolean), cats = {};
  document.querySelectorAll('[data-dc]').forEach(t => { cats[t.dataset.dc] = { label: t.dataset.dl, words: lines(t) }; });
  const dict = { cats }; document.querySelectorAll('[data-dx]').forEach(t => { dict[t.dataset.dx] = lines(t); });
  try { await api('orc-dict-save', { dict }); toast('انحفظ القاموس ✓'); } catch (err) { toast(err.message); }
};
$('orDictReset').onclick = async () => { if (!confirm('ترجّع القاموس الافتراضي؟')) return; try { await api('orc-dict-reset', {}); orDict(); } catch (err) { toast(err.message); } };
document.addEventListener('change', async e => {
  const t = e.target; const m = { orOn: () => ({ on: t.checked }), orVod: () => ({ vodOn: t.checked }), orModel: () => ({ model: t.value }), orThr: () => ({ threads: +t.value }), orMax: () => ({ maxLive: +t.value }) }[t.id];
  if (!m) return; try { await api('orc-cfg', m()); toast('انحفظ ✓'); orLoad(); } catch (err) { toast(err.message); }
});
document.addEventListener('click', async e => {
  const D = e.target.dataset || {};
  try {
    if (D.copy !== undefined) { await navigator.clipboard.writeText(D.copy).then(() => toast('انسخ ✓'), () => toast('ما قدرنا ننسخ')); }
    else if (D.orc === 'download') { await api('orc-download', { model: OR.cfg.model }); toast('بدأ التنزيل'); orLoad(); }
    else if (D.orc === 'test') { const r = await api('orc-test', {}); toast(`بدأت التجربة على بث ${r.name}… النتيجة تطلع تحت خلال دقيقة أو ثنتين`); }
    else if (D.orx) { await api('orc-cfg', { exclude: D.orx }); orLoad(); }
    else if (D.orcs) { await api('or-cand-set', { id: D.orcs, status: D.s }); orCands(); orLoad(); }
    else if (D.orcut) { const r = await api('or-cut', { id: D.orcut, start: +document.querySelector(`[data-cs="${D.orcut}"]`).value, end: +document.querySelector(`[data-ce="${D.orcut}"]`).value }); toast('بدأ قص اللقطة ✓'); orCands(); }
    else if (D.ored) { document.querySelector('#orTabs [data-ort="ed"]').click(); orEditor(D.ored); }
    else if (D.orsd) { await api('or-story-set', { id: D.orsd, status: 'closed' }); orStories(); }
    else if (D.ormg) { const other = prompt('اكتب أول كلمات من عنوان القصة الثانية اللي تبي تدمجها هني:'); if (!other) return; const L = (await api('or-stories', { status: 'open' })).items; const b2 = L.find(x => x.id !== D.ormg && x.title.includes(other.trim())); if (!b2) return toast('ما لقيناها'); await api('or-story-merge', { a: D.ormg, b: b2.id }); orStories(); }
  } catch (err) { toast(err.message); }
});

// ---------- مفتاح نشر الأخبار (صاحب الموقع بس) ----------
if ($('ingPanel')) {
  let ingK = '';
  $('ingShow').onclick = async () => {
    if (ingK) { ingK = ''; $('ingKey').textContent = '••••••••••••••••'; $('ingShow').textContent = 'اعرض المفتاح'; $('ingCopy').hidden = true; return; }
    try { const r = await api('ingest-key'); ingK = r.key; $('ingKey').textContent = r.key; $('ingN').textContent = r.count; $('ingShow').textContent = 'أخفِ المفتاح'; $('ingCopy').hidden = false; msg($('ingMsg'), r.from === 'env' ? 'المفتاح جاي من متغير البيئة MT_INGEST_KEY' : '', true); }
    catch (e) { msg($('ingMsg'), e.message, false); }
  };
  $('ingCopy').onclick = async () => { try { await navigator.clipboard.writeText(ingK); toast('انسخ المفتاح ✔'); } catch { msg($('ingMsg'), 'ما قدرت أنسخ، حدده وانسخه بيدك', false); } };
  $('ingRot').onclick = async () => {
    if (!confirm('تغيّر المفتاح؟ المفتاح القديم بيوقف على طول، ولازم توصل الجديد لليلى.')) return;
    try { const r = await api('ingest-rotate', {}); ingK = r.key; $('ingKey').textContent = r.key; $('ingShow').textContent = 'أخفِ المفتاح'; $('ingCopy').hidden = false; msg($('ingMsg'), 'تغيّر المفتاح ✔ وصّل الجديد لليلى', true); }
    catch (e) { msg($('ingMsg'), e.message, false); }
  };
}

// التبويبات تلزق تحت الهيدر مهما كان طوله
const topH = () => document.documentElement.style.setProperty('--topH', (document.querySelector('#app .top')?.offsetHeight || 64) + 'px');
addEventListener('resize', topH); setTimeout(topH, 300); setTimeout(topH, 1500);

// ================= Mystery World =================
let WDT = 'pl';
const wdE = s => esc(String(s ?? ''));
const wdSrcTxt = L => (L || []).map(x => `${x.label} | ${x.url}`).join('\n');
async function wdLoad() {
  const box = $('wdBox'); if (!box) return;
  box.innerHTML = '<p class="sub">يحمّل…</p>';
  try {
    if (WDT === 'pl') {
      const d = await api('wd-places', {});
      const kinds = Object.entries(d.kinds).map(([k, n]) => `<option value="${k}">${n}</option>`).join('');
      box.innerHTML = `<p class="sub">الأماكن على المدينة الرمزية (شبكة ١٠×١٠: أعمدة A–J وصفوف 1–10). ليلى تضيفها من نقطة الاستقبال، وإنت تقدر تعدّلها أو تأكدها هني. المكان «المؤكد» لازم له مصدر.</p>
        <form id="wdPF" class="stack" style="margin-top:10px"><input type="hidden" name="id">
          <div class="two"><input name="name" placeholder="اسم المكان" required><select name="kind">${kinds}</select></div>
          <div class="two"><input name="sector" placeholder="القطاع (اختياري)"><input name="lot" placeholder="الخانة، مثل D4" dir="ltr"></div>
          <textarea name="desc" rows="2" placeholder="وصف قصير (اختياري)"></textarea>
          <textarea name="sources" rows="2" placeholder="المصادر: سطر لكل مصدر «العنوان | الرابط»" dir="auto"></textarea>
          <div class="two"><label class="sub">موجود من <input type="date" name="since"></label><label class="sub">لين <input type="date" name="until"></label></div>
          <div class="two"><select name="status"><option value="unconfirmed">غير مؤكد</option><option value="confirmed">مؤكد (له مصدر)</option><option value="hidden">مخفي</option></select><button class="btn primary" type="submit">احفظ المكان</button></div>
          <p class="msg" id="wdPM"></p></form>
        <h3 class="lbl" style="margin-top:14px">الأماكن (${d.items.length})</h3>
        <ul class="chlist">${d.items.map(p => `<li><span><b>${wdE(p.name)}</b><span class="smp">${wdE(p.kindName)}${p.sector ? ' · ' + wdE(p.sector) : ''} · خانة ${wdE(p.lot)} · ${p.status === 'confirmed' ? '✅ مؤكد' : p.status === 'hidden' ? '🙈 مخفي' : '⚪ غير مؤكد'} · أضافه: ${wdE(p.by)}</span></span><span style="display:flex;gap:4px"><button class="mini" data-wpe='${wdE(JSON.stringify(p))}'>عدّل</button><a class="mini" href="/world?p=${wdE(p.id)}" target="_blank">شوفه</a><button class="mini" data-wpd="${wdE(p.id)}">احذف</button></span></li>`).join('') || '<li><span class="sub">للحين ما في أماكن</span></li>'}</ul>
        <h3 class="lbl" style="margin-top:14px">مكان كل حدث</h3>
        <ul class="chlist">${d.events.map(e => `<li><span><b>${wdE(e.title)}</b><span class="smp">${wdE(e.date || '')}</span></span><select data-wev="${wdE(e.id)}"><option value="">مكانه غير موثّق</option>${d.items.map(p => `<option value="${wdE(p.id)}" ${d.evPlace[e.id] === p.id ? 'selected' : ''}>${wdE(p.name)}</option>`).join('')}</select></li>`).join('') || '<li><span class="sub">ما في أحداث</span></li>'}</ul>`;
      const F = $('wdPF');
      F.onsubmit = async e => { e.preventDefault(); const b = Object.fromEntries(new FormData(F)); try { await api('wd-place-save', b); toast('انحفظ ✔'); wdLoad(); } catch (err) { msg($('wdPM'), err.message, false); } };
    }
    if (WDT === 'ln') {
      const d = await api('wd-links', {});
      const evs = d.events.map(e => `<option value="${wdE(e.id)}">${wdE(e.title)} (${wdE(e.date || '')})</option>`).join('');
      const T = d.events.reduce((m, e) => (m[e.id] = e.title, m), {});
      box.innerHTML = `<p class="sub">رابط موثّق بين حدثين (مثلاً: «أدّى إلى»). لازم يكون له دليل. الموقع يقترح لحاله روابط بنفس الأشخاص، بس يكتب عليها إنها مو دليل سببية.</p>
        <form id="wdLF" class="stack" style="margin-top:10px"><div class="two"><select name="a">${evs}</select><select name="type">${Object.entries(d.types).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></div>
          <select name="b">${evs}</select>
          <div class="two"><label class="sub">الثقة٪ <input type="number" name="conf" min="0" max="100" value="60"></label><input name="note" placeholder="ملاحظة (اختياري)"></div>
          <textarea name="sources" rows="2" placeholder="الدليل: سطر لكل مصدر «العنوان | الرابط»" required></textarea>
          <button class="btn primary" type="submit">احفظ الرابط</button><p class="msg" id="wdLM"></p></form>
        <ul class="chlist" style="margin-top:12px">${d.items.map(l => `<li><span><b>${wdE(T[l.a] || l.a)} ← ${wdE(d.types[l.type])} → ${wdE(T[l.b] || l.b)}</b><span class="smp">ثقة ${l.conf}٪ · ${(l.sources || []).length} مصدر${l.note ? ' · ' + wdE(l.note) : ''}</span></span><button class="mini" data-wld="${wdE(l.id)}">احذف</button></li>`).join('') || '<li><span class="sub">ما في روابط موثّقة للحين</span></li>'}</ul>`;
      $('wdLF').onsubmit = async e => { e.preventDefault(); try { await api('wd-link-save', Object.fromEntries(new FormData(e.target))); toast('انحفظ ✔'); wdLoad(); } catch (err) { msg($('wdLM'), err.message, false); } };
    }
    if (WDT === 'hs') {
      const d = await api('wd-hist', { q: $('wdHQ')?.value || '' });
      const V = { confirmed: '✅ مؤكد', unconfirmed: '⚪ غير مؤكد', rejected: '❌ مرفوض' };
      const val = v => v == null ? '—' : typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k}: ${x}`).join('، ') : String(v);
      box.innerHTML = `<p class="sub">كل تغيير في القطاعات والأماكن والروابط ينحفظ هني ولا ينمسح: القيمة القديمة، الجديدة، تاريخ السريان، تاريخ التسجيل، المصدر، والتحقق. التصحيح ينضاف لسجل التصحيحات. بداية التوثيق: ${wdE((d.base?.at || '').slice(0, 10))}</p>
        <input id="wdHQ" placeholder="ابحث باسم…" style="margin:8px 0" value="">
        <ul class="chlist">${d.items.map(h => `<li style="display:block"><b>${wdE(h.name)}</b> <span class="smp">${wdE(h.ent)} · ${wdE(h.field)} · ${V[h.verified]}</span>
          <div class="smp">قبل: ${wdE(val(h.prev))} ← بعد: ${wdE(val(h.next))}</div>
          <div class="smp">يسري من: ${wdE(h.effective || 'غير معروف')}${h.exact ? '' : ' (تقريبي)'} · انسجّل: ${wdE(h.recorded.slice(0, 16).replace('T', ' '))} · بواسطة: ${wdE(h.by)} · ${(h.source || []).length} مصدر${h.corrections.length ? ' · ' + h.corrections.length + ' تصحيح' : ''}</div>
          <details><summary class="smp" style="cursor:pointer">صحّح</summary><form class="stack" data-whc="${wdE(h.id)}" style="margin-top:6px"><div class="two"><input type="date" name="effective" value="${wdE(h.effective)}"><select name="verified">${Object.entries(V).map(([k, n]) => `<option value="${k}" ${h.verified === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div><textarea name="source" rows="2" placeholder="المصادر «العنوان | الرابط»">${wdE(wdSrcTxt(h.source))}</textarea><label class="sub"><input type="checkbox" name="exact" ${h.exact ? 'checked' : ''}> التاريخ دقيق</label><input name="note" placeholder="سبب التصحيح"><button class="btn outline sm" type="submit">احفظ التصحيح</button></form>
          ${h.corrections.length ? `<ul class="smp">${h.corrections.map(c => `<li>${wdE(c.at.slice(0, 16).replace('T', ' '))} · ${wdE(c.by)}: ${wdE(Object.keys(c.changes).join('، '))}${c.note ? ' — ' + wdE(c.note) : ''}</li>`).join('')}</ul>` : ''}</details></li>`).join('') || '<li><span class="sub">السجل فاضي للحين. أول ما يتغيّر شي في القطاعات أو الأماكن بينحفظ هني.</span></li>'}</ul>`;
      $('wdHQ').onchange = () => wdLoad();
    }
    if (WDT === 'rv') {
      const d = await api('wd-impact', {});
      box.innerHTML = `<p class="sub">${wdE(d.formula.text)}</p><p class="sub">${wdE(d.formula.note)}</p>
        <ul class="chlist">${d.nodes.map(n => `<li style="display:block"><b>${n.score} · ${wdE(n.title)}</b> <span class="smp">${wdE(n.date || '')} · انتشار ${n.media} · أثر موثّق ${n.story}</span>
          <div class="smp">${d.formula.parts.map(([k, nm]) => `${wdE(nm)}: ${n.parts[k] === null ? 'ما في بيانات' : n.parts[k]}`).join(' · ')}</div>
          <div class="smp">خام: ${n.raw.clips} مقطع · ${n.raw.sources} مصدر · ${n.raw.views} مشاهدة · نمو ${n.raw.growth === null ? '—' : n.raw.growth + '٪'} · قبل ${n.raw.before} / بعد ${n.raw.after} · ${n.raw.changes.length} تغيير</div>
          <form class="two" data-wrv="${wdE(n.id)}" style="margin-top:6px"><input name="note" placeholder="ملاحظة المراجعة (تطلع للزوار)" value="${wdE(n.review?.note || '')}"><button class="btn outline sm" type="submit">احفظ</button></form></li>`).join('') || '<li><span class="sub">ما في أحداث منشورة</span></li>'}</ul>
        <p class="sub">الأحداث المخفية من المؤشر ما تطلع هني. عشان تخفي حدث من المؤشر اكتب «إخفاء» في الملاحظة.</p>`;
    }
    if (WDT === 'pf') {
      const d = await api('wd-perf', {});
      box.innerHTML = `<ul class="chlist"><li><span>الأماكن: <b>${d.places}</b> · سطور السجل التاريخي: <b>${d.hist}</b> · الروابط: <b>${d.links}</b> · مقاطع نقيس مشاهداتها: <b>${d.tracked}</b></span></li>
        ${Object.entries(d.perf).map(([k, p]) => `<li><span>${wdE(k)}: <b>${p.n}</b> طلب · متوسط ${p.n ? Math.round(p.ms / p.n) : 0} ملي ثانية · أبطأ ${p.max} ملي ثانية</span></li>`).join('') || '<li><span class="sub">للحين ما في طلبات</span></li>'}</ul>
        <p class="sub">النسخ الاحتياطية وصلاحيات المشرفين في تبويب ⚙️ الإعدادات ← «تشغيل الموقع». كل الأماكن والسجل محفوظين داخل النسخة الاحتياطية.</p>`;
    }
  } catch (err) { box.innerHTML = `<p class="msg bad">${wdE(err.message)}</p>`; }
}
if ($('wdPanel')) {
  $('wdTabs').onclick = e => { const b = e.target.closest('[data-wt]'); if (!b) return; WDT = b.dataset.wt; $('wdTabs').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); wdLoad(); };
  $('wdBox').addEventListener('click', async e => {
    const ed = e.target.closest('[data-wpe]'); if (ed) { const p = JSON.parse(ed.dataset.wpe), F = $('wdPF'); for (const k of ['id', 'name', 'kind', 'sector', 'lot', 'desc', 'since', 'until', 'status']) if (F[k]) F[k].value = p[k] || ''; F.sources.value = wdSrcTxt(p.sources); F.scrollIntoView({ behavior: 'smooth' }); return; }
    const pd = e.target.closest('[data-wpd]'); if (pd) { if (!confirm('تحذف هالمكان؟ (ينحفظ في السجل التاريخي إنه انحذف)')) return; try { await api('wd-place-delete', { id: pd.dataset.wpd }); wdLoad(); } catch (err) { toast(err.message); } return; }
    const ld = e.target.closest('[data-wld]'); if (ld) { if (!confirm('تحذف هالرابط؟')) return; try { await api('wd-link-delete', { id: ld.dataset.wld }); wdLoad(); } catch (err) { toast(err.message); } }
  });
  $('wdBox').addEventListener('change', async e => { const s = e.target.closest('[data-wev]'); if (!s) return; try { await api('wd-ev-place', { event: s.dataset.wev, place: s.value }); toast('انحفظ ✔'); } catch (err) { toast(err.message); } });
  $('wdBox').addEventListener('submit', async e => {
    const h = e.target.closest('[data-whc]'), rv = e.target.closest('[data-wrv]'); if (!h && !rv) return; e.preventDefault();
    try {
      if (h) { const b = Object.fromEntries(new FormData(h)); await api('wd-hist-correct', { id: h.dataset.whc, ...b, exact: !!b.exact }); }
      else { const note = rv.note.value.trim(); await api('wd-review', { id: rv.dataset.wrv, note: note === 'إخفاء' ? '' : note, hidden: note === 'إخفاء' }); }
      toast('انحفظ ✔'); wdLoad();
    } catch (err) { toast(err.message); }
  });
}
}
