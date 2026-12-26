// «عالم البلدة»: تجربة دخول مثل اللعبة — شاشة تحميل، مشهد البلدة، وتتجول بين أماكنها وكل مكان يوديك لقسمه
(() => {
  'use strict';
  const V = 3;
  const IMG = n => `/img/tour/${n}.webp?v=${V}`;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nf = new Intl.NumberFormat('ar-EG');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // الأماكن (الترتيب = ترتيب الجولة)
  const PLACES = [
    { id: 'iaa', icon: '🕴️', name: 'مقر IAA', kicker: 'القطاعات', go: '/sectors', cta: 'شوف القطاعات' },
    { id: 'hospital', icon: '🚑', name: 'المستشفى', kicker: 'قطاع الصحة', go: '/sectors', cta: 'شوف القطاعات' },
    { id: 'metro', icon: '🚇', name: 'محطة المترو', kicker: 'أخبار البلدة', go: '/news', cta: 'اقرأ الأخبار' },
    { id: 'sandy', icon: '❄️', name: 'ساندي شورز الثلجية', kicker: 'الشخصيات والعصابات', go: '/wiki', cta: 'افتح الموسوعة' },
    { id: 'club', icon: '🧊', name: 'Ice Planet', kicker: 'مباشر الحين', go: '/live', cta: 'شاهد البثوث' },
    { id: 'bridge', icon: '🌉', name: 'الجسر وسكة القطار', kicker: 'ملفات القضايا', go: '/cases', cta: 'افتح الملفات' },
  ];

  // ---------- الأصوات (مصنوعة بالكود، بدون ملفات وبدون حقوق) ----------
  const Snd = {
    on: (() => { try { return localStorage.getItem('mt_tour_snd') === '1'; } catch { return false; } })(),
    ctx: null, amb: null,
    init() { if (this.ctx) return; try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { this.ctx = null; } },
    set(v) { this.on = v; try { localStorage.setItem('mt_tour_snd', v ? '1' : '0'); } catch {} if (v) { this.init(); this.ctx?.resume(); this.ambient(true); } else this.ambient(false); },
    ambient(play) {
      if (!this.ctx) return;
      if (!play) { if (this.amb) { const a = this.amb; this.amb = null; a.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4); setTimeout(() => a.nodes.forEach(n => { try { n.stop(); } catch {} }), 1500); } return; }
      if (this.amb) return;
      const c = this.ctx, g = c.createGain(); g.gain.value = 0; g.connect(c.destination);
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.Q.value = 0.6; lp.connect(g);
      const nodes = [];
      for (const [f, d] of [[55, -6], [55, 7], [82.4, 0], [110, 4]]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; const og = c.createGain(); og.gain.value = 0.05; o.connect(og).connect(lp); o.start(); nodes.push(o); }
      // تموّج بطيء في الفلتر (إحساس مدينة بالليل)
      const lfo = c.createOscillator(); lfo.frequency.value = 0.07; const lg = c.createGain(); lg.gain.value = 180; lfo.connect(lg).connect(lp.frequency); lfo.start(); nodes.push(lfo);
      g.gain.setTargetAtTime(0.5, c.currentTime, 1.2);
      this.amb = { g, nodes };
    },
    whoosh() {
      if (!this.on || !this.ctx) return;
      const c = this.ctx, len = 0.7, b = c.createBuffer(1, c.sampleRate * len, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
      const s = c.createBufferSource(); s.buffer = b;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(300, c.currentTime); f.frequency.exponentialRampToValueAtTime(2600, c.currentTime + len);
      const g = c.createGain(); g.gain.value = 0.35; s.connect(f).connect(g).connect(c.destination); s.start();
    },
    tick() {
      if (!this.on || !this.ctx) return;
      const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.setValueAtTime(880, c.currentTime); o.frequency.exponentialRampToValueAtTime(1320, c.currentTime + 0.06);
      g.gain.setValueAtTime(0.06, c.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.12); o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + 0.13);
    },
  };

  // ---------- غبار نيون طاير ----------
  function dust(cv) {
    const ctx = cv.getContext('2d'); let w, h, raf = 0, alive = true; const P = [];
    const cols = ['255,46,136', '34,227,255', '255,210,63', '255,255,255'];
    const size = () => { const r = Math.min(devicePixelRatio || 1, 2); w = cv.width = innerWidth * r; h = cv.height = innerHeight * r; };
    size(); addEventListener('resize', size);
    const n = innerWidth < 700 ? 34 : 70;
    for (let i = 0; i < n; i++) P.push({ x: Math.random(), y: Math.random(), s: Math.random() * 2 + 0.6, v: Math.random() * 0.00025 + 0.00008, c: cols[i % cols.length], a: Math.random() * Math.PI * 2 });
    const draw = () => {
      if (!alive) return;
      ctx.clearRect(0, 0, w, h);
      for (const p of P) {
        p.y -= p.v; p.a += 0.01; if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); }
        const x = (p.x + Math.sin(p.a) * 0.004) * w, y = p.y * h, r = p.s * (devicePixelRatio || 1);
        ctx.beginPath(); ctx.fillStyle = `rgba(${p.c},${0.35 + Math.sin(p.a * 2) * 0.25})`; ctx.shadowColor = `rgba(${p.c},.9)`; ctx.shadowBlur = r * 4; ctx.arc(x, y, r, 0, 7); ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    if (!reduce) draw();
    return () => { alive = false; cancelAnimationFrame(raf); removeEventListener('resize', size); };
  }

  // ---------- التجربة ----------
  let open = false;
  function start({ d = {}, live = [], sec = {}, auto = false } = {}) {
    if (open) return; open = true;
    try { localStorage.setItem('mt_tour', '1'); } catch {}
    const facts = placeFacts(d, live, sec);
    const el = document.createElement('div');
    el.className = 'tw'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'عالم البلدة الغامضة');
    el.innerHTML = `
      <canvas class="tw-dust" aria-hidden="true"></canvas>
      <section class="tw-load" aria-live="polite">
        <div class="tw-logo"><img src="/logo.svg" alt=""><i></i></div>
        <h1 class="tw-ttl"><span>البلدة</span> <span>الغامضة</span></h1>
        <div class="tw-bar" dir="ltr"><i class="tw-bl"></i><b class="tw-pc">0<small>%</small></b><i class="tw-br"></i></div>
        <button type="button" class="tw-enter" hidden><span>ادخل البلدة</span></button>
      </section>
      <section class="tw-hero" hidden>
        <div class="tw-img tw-par" data-img="hero"></div><div class="tw-shade"></div>
        <div class="tw-hc">
          ${live.length ? `<span class="tw-live"><i></i> ${nf.format(live.length)} يبثون من البلدة الحين</span>` : ''}
          <h2 class="tw-big" aria-label="البلدة الغامضة"><span>البلدة</span><span>الغامضة</span></h2>
          <p>أرشيف معجبين لكل اللي يصير في ميستري تاون</p>
          <div class="tw-acts"><button type="button" class="tw-btn gold" data-tour>تجوّل في البلدة ⌄</button><button type="button" class="tw-btn" data-close>ادخل الموقع</button></div>
        </div>
      </section>
      <section class="tw-tour" hidden>
        ${PLACES.map((p, i) => `<article class="tw-sc" data-i="${i}" aria-hidden="true">
          <div class="tw-img" data-img="${p.id}"></div><div class="tw-shade"></div>
          <div class="tw-plq"><span class="tw-k">${p.icon} ${esc(p.kicker)}</span><h3>${esc(p.name)}</h3>${facts[p.id] ? `<p>${facts[p.id]}</p>` : ''}<a class="tw-btn gold" href="${p.go}" data-goto="${p.go}">${esc(p.cta)} ‹</a></div>
        </article>`).join('')}
        <button type="button" class="tw-nav tw-prev" aria-label="المكان اللي قبل">‹</button>
        <button type="button" class="tw-nav tw-next" aria-label="المكان اللي بعد">›</button>
        <nav class="tw-map" aria-label="أماكن البلدة">${PLACES.map((p, i) => `<button type="button" data-to="${i}" aria-label="${esc(p.name)}"><span>${p.icon}</span><small>${esc(p.name)}</small></button>`).join('')}</nav>
      </section>
      <div class="tw-top"><button type="button" class="tw-snd" aria-pressed="${Snd.on}" aria-label="الأصوات">${Snd.on ? '🔊' : '🔈'}</button><button type="button" class="tw-skip" data-close>تخطّي ‹</button></div>`;
    document.body.append(el); document.body.classList.add('tw-on');
    const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];
    const stopDust = dust($('.tw-dust'));
    const prevFocus = document.activeElement;

    // الصور: نحمّلها، وإذا وحدة ما وصلت يطلع رسم بديل بالكود (ما يطلع مربع فاضي)
    const names = ['hero', ...PLACES.map(p => p.id)];
    let done = 0; const skip = new Set();
    const setP = () => { const v = Math.round(done / names.length * 100); $('.tw-pc').firstChild.nodeValue = v; el.style.setProperty('--p', v + '%'); };
    const t0 = Date.now();
    names.forEach(n => {
      const im = new Image(); im.decoding = 'async';
      im.onload = () => { $$(`[data-img="${n}"]`).forEach(x => { x.style.backgroundImage = `url('${IMG(n)}')`; x.classList.add('ok'); }); step(); };
      im.onerror = () => {
        $$(`[data-img="${n}"]`).forEach(x => x.classList.add('alt', 'alt-' + n));
        // مكان صورته مو جاهزة: نشيله من الجولة (ما نعرض مشهد ناقص)
        const k = PLACES.findIndex(p => p.id === n);
        if (k >= 0) { skip.add(k); const b = el.querySelector(`.tw-map [data-to="${k}"]`); if (b) b.hidden = true; }
        step();
      };
      im.src = IMG(n);
    });
    function step() {
      done++; setP();
      if (done === names.length) setTimeout(() => { const b = $('.tw-enter'); b.hidden = false; b.focus({ preventScroll: true }); el.classList.add('loaded'); }, Math.max(0, 900 - (Date.now() - t0)));
    }
    // لو النت بطيء: بعد ٨ ثواني نخلي زر الدخول يطلع على طول
    const slow = setTimeout(() => { if (!el.classList.contains('loaded')) { $('.tw-enter').hidden = false; el.classList.add('loaded'); } }, 8000);

    // من التحميل للمشهد الرئيسي
    $('.tw-enter').onclick = () => {
      clearTimeout(slow);
      if (Snd.on) { Snd.init(); Snd.ctx?.resume(); Snd.ambient(true); }
      Snd.whoosh();
      el.classList.add('to-hero');
      setTimeout(() => { $('.tw-load').hidden = true; $('.tw-hero').hidden = false; requestAnimationFrame(() => $('.tw-hero').classList.add('in')); $('[data-tour]').focus({ preventScroll: true }); }, reduce ? 0 : 650);
    };

    // حركة المشهد مع الماوس (عمق خفيف)
    const par = e => { const x = (e.clientX / innerWidth - 0.5), y = (e.clientY / innerHeight - 0.5); el.style.setProperty('--mx', x.toFixed(3)); el.style.setProperty('--my', y.toFixed(3)); };
    if (!reduce && matchMedia('(pointer:fine)').matches) el.addEventListener('pointermove', par);

    // الجولة
    let cur = -1, busy = false;
    const scs = $$('.tw-sc'), dots = $$('.tw-map button');
    function goTo(i, dir) {
      i = (i + PLACES.length) % PLACES.length;
      for (let g = 0; skip.has(i) && g < PLACES.length; g++) i = (i + (dir < 0 ? -1 : 1) + PLACES.length) % PLACES.length;
      if (busy || i === cur) return; busy = true;
      Snd.whoosh();
      const old = scs[cur];
      if (old) { old.classList.remove('cur'); old.classList.add(dir < 0 ? 'out-b' : 'out'); old.setAttribute('aria-hidden', 'true'); setTimeout(() => old.classList.remove('out', 'out-b'), 900); }
      const n = scs[i]; n.classList.remove('out', 'out-b'); n.classList.add('cur'); n.setAttribute('aria-hidden', 'false');
      dots.forEach((b, k) => b.setAttribute('aria-current', k === i ? 'true' : 'false'));
      dots[i].scrollIntoView({ inline: 'center', block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
      cur = i;
      setTimeout(() => { busy = false; }, reduce ? 50 : 750);
    }
    $('[data-tour]').onclick = () => {
      Snd.whoosh(); $('.tw-hero').classList.add('dive');
      setTimeout(() => { $('.tw-hero').hidden = true; $('.tw-tour').hidden = false; goTo(0, 1); $('.tw-next').focus({ preventScroll: true }); }, reduce ? 0 : 600);
    };
    // في الواجهة العربية: «التالي» على اليسار
    $('.tw-next').onclick = () => goTo(cur + 1, 1);
    $('.tw-prev').onclick = () => goTo(cur - 1, -1);
    $('.tw-map').onclick = e => { const b = e.target.closest('[data-to]'); if (b) { Snd.tick(); goTo(+b.dataset.to, +b.dataset.to > cur ? 1 : -1); } };
    let wheelT = 0;
    el.addEventListener('wheel', e => { if ($('.tw-tour').hidden) return; e.preventDefault(); const now = Date.now(); if (now - wheelT < 900 || Math.abs(e.deltaY) + Math.abs(e.deltaX) < 25) return; wheelT = now; goTo(cur + ((e.deltaY || e.deltaX) > 0 ? 1 : -1), (e.deltaY || e.deltaX) > 0 ? 1 : -1); }, { passive: false });
    let tx = null, ty = 0;
    el.addEventListener('touchstart', e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', e => {
      if (tx == null || $('.tw-tour').hidden) return;
      const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) goTo(cur + (dx > 0 ? 1 : -1), dx > 0 ? 1 : -1);   // سحب لليمين = التالي (عربي)
      else if (Math.abs(dy) > 60) goTo(cur + (dy < 0 ? 1 : -1), dy < 0 ? 1 : -1);
    }, { passive: true });

    // الصوت والإغلاق
    $('.tw-snd').onclick = e => { Snd.set(!Snd.on); e.currentTarget.setAttribute('aria-pressed', Snd.on); e.currentTarget.textContent = Snd.on ? '🔊' : '🔈'; Snd.tick(); };
    function close(go) {
      if (!open) return; open = false;
      Snd.ambient(false); stopDust(); clearTimeout(slow);
      el.classList.add('bye'); document.body.classList.remove('tw-on');
      removeEventListener('keydown', key);
      setTimeout(() => { el.remove(); if (prevFocus && prevFocus.focus) try { prevFocus.focus({ preventScroll: true }); } catch {} }, reduce ? 0 : 600);
      if (go && window.MTGo) window.MTGo(go);
    }
    el.addEventListener('click', e => {
      if (e.target.closest('[data-close]')) close();
      const a = e.target.closest('[data-goto]'); if (a) { e.preventDefault(); close(a.dataset.goto); }
    });
    function key(e) {
      if (e.key === 'Escape') return close();
      if ($('.tw-tour').hidden) return;
      if (e.key === 'ArrowLeft') goTo(cur + 1, 1);
      if (e.key === 'ArrowRight') goTo(cur - 1, -1);
    }
    addEventListener('keydown', key);
    void auto;
  }

  // معلومة حقيقية لكل مكان من بيانات الموقع
  function placeFacts(d, live, sec) {
    const ss = sec.sectors || [];
    const health = ss.find(s => /صح|طب|إسعاف|اسعاف/.test(s.name || ''));
    const law = ss.filter(s => s !== health);
    const cnt = s => s.members?.length || s.count || 0;
    const lawLive = law.reduce((a, s) => a + (s.live || 0), 0);
    const news = d.news || [];
    const f = {};
    if (law.length) f.iaa = lawLive ? `${nf.format(lawLive)} من القطاعات يبثون الحين` : law.map(s => `${esc(s.name)}${cnt(s) ? ` (${nf.format(cnt(s))})` : ''}`).slice(0, 3).join(' · ');
    if (health) f.hospital = `${esc(health.name)}${cnt(health) ? ` · ${nf.format(cnt(health))} عضو` : ''}${health.live ? ` · ${nf.format(health.live)} يبث الحين` : ''}`;
    const metro = news.find(n => /مترو/.test(n.title)) || news[0];
    if (metro) f.metro = `${metro === news[0] ? 'آخر خبر' : 'من الأخبار'}: ${esc(metro.title)}`;
    const snow = news.find(n => /ساندي|ثلج/.test(n.title));
    f.sandy = snow ? `من الأخبار: ${esc(snow.title)}` : 'كل شخصية وعصابة، ومين معهم ومين ضدهم';
    f.club = live.length ? `${nf.format(live.length)} يبثون ميستري الحين` : 'محد يبث الحين، شوف آخر البثوث';
    const br = news.find(n => /جسر|قطار/.test(n.title));
    f.bridge = br ? `من الأخبار: ${esc(br.title)}` : (d.stats ? `${nf.format(d.stats.clips)} مقطع في الأرشيف` : '');
    return f;
  }

  window.MTTour = { start, PLACES, ready: () => fetch(IMG('hero'), { method: 'HEAD' }).then(r => r.ok).catch(() => false) };
})();
