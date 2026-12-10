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
let tt;
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2400); }
function msg(el, text, ok) { el.textContent = text; el.className = 'msg ' + (ok === true ? 'ok' : ok === false ? 'bad' : ''); }

// ---------- الدخول ----------
function showLogin() { $('app').hidden = true; $('login').hidden = false; $('pw').focus(); }
$('loginForm').onsubmit = async e => {
  e.preventDefault(); $('loginErr').textContent = '';
  try {
    const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: $('pw').value }) });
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
  const html = r.items.map(v => `<div class="vi" data-id="${esc(v.id)}">
    <img src="${/^https:\/\/i\.ytimg\.com\//.test(v.thumb) ? esc(v.thumb) : ''}" alt="" loading="lazy">
    <div><h3>${esc(v.title)}</h3><p>${esc(v.channelTitle)} · ${esc(new Date(v.publishedAt).toLocaleDateString('ar-u-nu-latn'))} · ${nc.format(v.views)} مشاهدة</p>
    <div class="vbtns">
      <button data-act="pin" class="${v.pinned ? 'on' : ''}">${v.pinned ? '★ حدث كبير' : '☆ حدث كبير'}</button>
      <button data-act="hide">${v.hidden ? 'إظهار' : 'إخفاء'}</button>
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
    if (b.dataset.act === 'pin') { const on = !b.classList.contains('on'); await api('video/' + id, { pinned: on }); b.classList.toggle('on', on); b.textContent = on ? '★ حدث كبير' : '☆ حدث كبير'; toast(on ? 'صار حدث كبير' : 'انشال من الأحداث الكبيرة'); }
    else { await api('video/' + id, { hidden: V.show !== 'hidden' }); row.remove(); toast(V.show === 'hidden' ? 'رجع ظاهر' : 'انخفى من الموقع'); }
    loadStatus();
  } catch (err) { toast(err.message); }
};

// ---------- البداية ----------
let timer;
async function start() {
  try { await loadStatus(); } catch { return; }
  $('login').hidden = true; $('app').hidden = false;
  loadVids();
  clearInterval(timer); timer = setInterval(() => loadStatus().catch(() => {}), 15000);
}
start();
}
