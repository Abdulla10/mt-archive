// تجربة البلدة الغامضة السينمائية: مشاهد كاملة الشاشة تتغير مع السحب (أعلى الصفحة الرئيسية)
(function () {
  'use strict';
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('ar-u-nu-latn');
  const ncp = new Intl.NumberFormat('ar-u-nu-latn', { notation: 'compact', maximumFractionDigits: 1 });
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = t => 1 - Math.pow(1 - clamp(t), 3);
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const strip = s => String(s || '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}]/gu, '').replace(/\s+/g, ' ').trim();
  const okPic = u => typeof u === 'string' && /^https:\/\/(files|images)\.kick\.com\//.test(u);
  const okYt = u => typeof u === 'string' && /^https:\/\/i\.ytimg\.com\//.test(u);
  const sq = (c, d) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round" pathLength="1"/>`;

  window.mtStory = async function (view) {
    const top = view.querySelector('.hm-top');
    if (!top || view.querySelector('.cn')) return;
    const mark = document.createElement('div'); mark.className = 'cn cn-wait'; mark.innerHTML = '<div class="cn-load"><img src="/logo.svg" alt=""></div>'; view.prepend(mark); document.body.classList.add('cn-on'); document.documentElement.classList.remove('cn-pre');
    let home, secs;
    try { [home, secs] = await Promise.all([fetch('/api/home').then(r => r.json()), fetch('/api/sectors').then(r => r.json()).catch(() => ({ sectors: [] }))]); }
    catch { mark.remove(); document.body.classList.remove('cn-on'); document.documentElement.classList.remove('cn-pre'); return; }
    if (!mark.isConnected) return;

    // ---------- البيانات الحقيقية ----------
    const st = home.stats || {};
    const facts = home.facts || [];
    const fv = k => (facts.find(f => f.k === k) || {}).v;
    const members = (secs.sectors || []).flatMap(s => s.members.map(m => ({ ...m, sector: s.name })));
    const pics = members.filter(m => okPic(m.pic));
    const ranked = members.filter(m => m.rank).slice(0, 8);
    const chars = (home.characters || []).filter(c => c.name);
    const news = (home.news || []).map(n => strip(n.title)).filter(Boolean).slice(0, 4);
    const secMap = { LSPD: 'الشرطة', SWAT: 'السوات', IAA: 'IAA' };
    const secWords = [...new Set([...(secs.sectors || []).map(s => s.name), ...(home.news || []).map(n => secMap[n.ing?.sector]).filter(Boolean), 'الشرطة', 'السوات', 'IAA'])];
    const live = (home.kickLive || []).length;

    // ---------- المشاهد ----------
    const W = { intro: 1.5, city: 1.6, secs: 1.4, faces: 1.7, news: 2.0, chars: 1.8, orbit: 2.0, stats: 1.3, end: 1.2 };
    const IDS = Object.keys(W);
    const total = IDS.reduce((a, k) => a + W[k], 0);
    const av = (m, cls = '') => okPic(m.pic) ? `<img class="${cls}" src="${esc(m.pic)}" alt="" loading="lazy" decoding="async">` : `<span class="${cls} cn-ini">${esc((m.name || '؟')[0])}</span>`;
    const facesRow = (pics.length ? pics : members).slice(0, 24);
    const scatter = facesRow.map((m, i) => { const a = i * 2.39996, r = 18 + (i % 6) * 7; return { x: Math.cos(a) * r * 1.25, y: Math.sin(a) * r, s: .6 + (i % 4) * .18, rot: (i * 37) % 40 - 20 }; });
    const rings = [pics.slice(0, 6), pics.slice(6, 16), pics.slice(16, 30)];

    const html = `
    <div class="cn-stage" role="region" aria-label="تجربة البلدة الغامضة">
      <section class="cn-sc" data-s="intro">
        <div class="cn-streaks"></div>
        <div class="cn-in-logo"><img src="/logo.svg" alt=""></div>
        <h1 class="cn-in-t"><b>البلدة</b> <b>الغامضة</b></h1>
        <p class="cn-in-sub">أرشيف معجبين لسيرفر ميستري تاون</p><p class="cn-in-hint">اسحب تحت</p>
        <svg class="cn-in-arrow" viewBox="0 0 400 120" aria-hidden="true"><path pathLength="1" d="M380 30 C320 10 300 90 240 70 S160 10 120 60 S60 100 30 70"/><path pathLength="1" d="M30 70 l26 -6 M30 70 l12 22"/></svg>
      </section>
      <section class="cn-sc" data-s="city">
        <div class="cn-slices">${Array.from({ length: 14 }, (_, i) => `<i style="--i:${i};top:${(i * 100 / 14).toFixed(3)}%;height:${(100 / 14 + .3).toFixed(3)}%"><b></b></i>`).join('')}</div>
        <div class="cn-scan"></div>
        <div class="cn-city-t"><small>${esc(fv('اللعبة') || 'GTA V')} · FiveM</small><h2>ميستري تاون</h2><p>${esc(fv('السيرفرات') || '')}${fv('الديسكورد الرسمي') ? ` · الديسكورد من ${esc(fv('الديسكورد الرسمي'))}` : ''}</p></div>
      </section>
      <section class="cn-sc cn-dark" data-s="secs">
        <h2 class="cn-neon">مدينة فيها كل شي</h2>
        <div class="cn-chips">${secWords.slice(0, 6).map((w, i) => `<span class="cn-chip" style="--c:${['#FF2E88','#22E3FF','#FFD23F','#3DFF8B','#9B6BFF','#FF8A3D'][i % 6]}"><i></i>${esc(w)}</span>`).join('')}</div>
      </section>
      <section class="cn-sc" data-s="faces">

        <div class="cn-faces">${facesRow.map((m, i) => `<div class="cn-face">${av(m)}</div>`).join('')}</div>
        <div class="cn-faces-t"><small>أرشيف البلدة</small><b>${nf.format(st.channels || 0)}</b><span>قناة توثّق كل لحظة في البلدة</span></div>
      </section>
      <section class="cn-sc" data-s="news">
        <h2 class="cn-big">وش يصير فيها؟</h2>
        <canvas class="cn-noise" width="120" height="200"></canvas>
        <div class="cn-vig"></div>
        <div class="cn-glitch">${news.map((n, i) => `<p data-i="${i}" data-t="${esc(n)}">${esc(n)}</p>`).join('')}</div>
        <span class="cn-rec"><i></i> عاجل من البلدة</span>
      </section>
      <section class="cn-sc cn-dark" data-s="chars">
        <h2 class="cn-chars-t">شخصيات صارت أساطير</h2>
        <div class="cn-3d"><div class="cn-crawl">${chars.map((c, i) => `<div class="cn-cr"><b>${esc(c.name)}</b><small>${nf.format(c.count || 0)} مقطع · ${ncp.format(c.views || 0)} مشاهدة</small></div>`).join('')}</div></div>
      </section>
      <section class="cn-sc cn-dark" data-s="orbit">
        <div class="cn-orbit">
          ${rings.map((r, k) => r.length ? `<div class="cn-ring" style="--k:${k};--n:${r.length}">${r.map((m, i) => `<span style="--a:${(i * 360 / r.length).toFixed(1)}deg">${av(m)}</span>`).join('')}</div>` : '').join('')}
          <div class="cn-core"><img src="/logo.svg" alt=""></div>
        </div>
        <div class="cn-cards">${ranked.map((m, i) => `<div class="cn-card" data-i="${i}">${av(m, 'cn-card-i')}<b>${esc(m.name)}</b><small>${esc(m.rank)} · ${esc(m.sector)}</small></div>`).join('')}</div>
        <p class="cn-orbit-t">${nf.format(members.length)} عضو في القطاعات${live ? ` · ${nf.format(live)} يبثون الحين` : ''}</p>
      </section>
      <section class="cn-sc cn-dark" data-s="stats">
        <div class="cn-nums">
          <div><b data-n="${st.clips || 0}">0</b><span>مقطع في الأرشيف</span></div>
          <div><b data-n="${st.channels || 0}">0</b><span>قناة</span></div>
          <div><b data-n="${st.views || 0}" data-c="1">0</b><span>مشاهدة</span></div>
        </div>
      </section>
      <section class="cn-sc cn-dark" data-s="end">
        <div class="cn-mq">${[0, 1, 2].map(k => `<div style="--k:${k}"><span>${'أخبار · بثوث · موسوعة · ألعاب · أدوات · شخصيات · قطاعات · '.repeat(4)}</span></div>`).join('')}</div>
        <h2 class="cn-logo"><span>البلدة</span><span>الغامضة</span></h2>
        <button class="cn-go" type="button">ادخل البلدة ↓</button>
      </section>
      <div class="cn-grain"></div>
      <div class="cn-brand"><img src="/logo.svg" alt="">البلدة الغامضة</div>
      <div class="cn-hud"><b>01</b><i></i><span>البداية</span><em>/ ${String(IDS.length).padStart(2, '0')}</em></div>
      <nav class="cn-dots" aria-hidden="true">${IDS.map(() => '<i></i>').join('')}</nav>
      <button class="cn-skip" type="button">تخطّي ↓</button>
      <div class="cn-prog"><i></i></div>
    </div>`;
    const root = document.createElement('div'); root.className = 'cn'; root.innerHTML = html;
    mark.replaceWith(root);
    const stage = root.querySelector('.cn-stage');
    const scenes = IDS.map(id => root.querySelector(`[data-s="${id}"]`));
    const starts = []; IDS.reduce((a, k, i) => (starts[i] = a, a + W[k]), 0);
    // صورة المدينة للمقاطع
    
    const FADE = .5;
    const size = () => { root.style.height = (innerHeight * (total + FADE)) + 'px'; };
    size();
    const goEnd = () => scrollTo({ top: root.offsetTop + root.offsetHeight, behavior: 'smooth' });
    root.querySelector('.cn-skip').onclick = goEnd; root.querySelector('.cn-go').onclick = goEnd;
    requestAnimationFrame(() => root.classList.add('go'));

    // ---------- تشويش التلفزيون ----------
    const cv = root.querySelector('.cn-noise'), cx = cv.getContext('2d');
    const img = cx.createImageData(cv.width, cv.height);
    let noiseOn = false;
    function noise() {
      if (!noiseOn) return;
      const d = img.data; for (let i = 0; i < d.length; i += 4) { const v = (Math.random() * 255) | 0; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
      cx.putImageData(img, 0, 0); setTimeout(() => requestAnimationFrame(noise), 50);
    }

    // ---------- المحرك ----------
    const prog = root.querySelector('.cn-prog i');
    const dots = [...root.querySelectorAll('.cn-dots i')];
    const hud = root.querySelector('.cn-hud'), hudN = root.querySelector('.cn-hud b'), hudT = root.querySelector('.cn-hud span');
    let lastNews = -1, lastCard = -1, tick = false, t0 = performance.now();
    let uS = -1, lastCur = -1;
    const NAMES = ['البداية', 'المدينة', 'القطاعات', 'أهل البلدة', 'الأخبار', 'الشخصيات', 'المجرة', 'بالأرقام', 'ادخل'];
    function frame(now) {
      tick = false;
      if (!root.isConnected) return cleanup();
      if (location.pathname !== '/') return cleanup();
      const r = root.getBoundingClientRect();
      const uu = Math.max(0, -r.top) / innerHeight;
      // تنعيم الحركة: القيمة تلحق التمرير بنعومة بدل ما تقفز
      if (uS < 0 || Math.abs(uu - uS) > 3) uS = uu; else uS += (uu - uS) * 0.16;
      const moving = Math.abs(uu - uS) > 0.0008;
      const u = Math.min(uS, total);
      const p = u / total;
      prog.style.transform = `scaleX(${p})`;
      const fade = clamp((uS - total) / FADE);
      const on = fade < 1;
      stage.style.opacity = (1 - fade).toFixed(3);
      stage.style.visibility = on ? 'visible' : 'hidden';
      document.body.classList.toggle('cn-on', on);
      if (!on) { if (moving) onScroll(); return; }
      const cur = Math.min(IDS.length - 1, starts.filter(a => a <= u + .001).length - 1);
      if (cur !== lastCur) {
        lastCur = cur; dots.forEach((d, i) => d.classList.toggle('on', i === cur));
        hudN.textContent = String(cur + 1).padStart(2, '0'); hudT.textContent = NAMES[cur] || '';
        hud.classList.remove('sw'); void hud.offsetWidth; hud.classList.add('sw');
      }
      let wantNoise = false;
      scenes.forEach((sc, i) => {
        const t = (u - starts[i]) / W[IDS[i]];
        const vis = t > -.14 && t < 1.14;
        let a = clamp((t + .14) / .14), b = clamp((1.14 - t) / .14);
        if (i === 0) a = 1;
        if (i === scenes.length - 1) b = 1;
        const op = a * b;
        sc.style.opacity = op.toFixed(3);
        sc.style.visibility = op > 0.01 ? 'visible' : 'hidden';
        // انتقال سينمائي: المشهد الجاي يدخل من قريب، والرايح يبتعد
        const sc_ = a < 1 ? 1.06 - .06 * ease(a) : (b < 1 ? .94 + .06 * ease(b) : 1);
        sc.style.transform = sc_ === 1 ? '' : `scale(${sc_.toFixed(4)})`;
        if (!vis && !(i === scenes.length - 1 && t >= 1)) return;
        const k = clamp(t);
        sc.style.setProperty('--t', k.toFixed(4));
        UP[IDS[i]]?.(sc, k);
        if (IDS[i] === 'news' && t > .2 && t < 1.05) wantNoise = true;
      });
      if (wantNoise && !noiseOn) { noiseOn = true; noise(); } else if (!wantNoise) noiseOn = false;
      if (moving) onScroll();
    }
    const UP = {
      intro(sc, t) { sc.style.setProperty('--ex', ease(seg(t, .55, 1)).toFixed(3)); sc.style.setProperty('--dr', ease(seg(t, .05, .5)).toFixed(3)); },
      city(sc, t) { sc.style.setProperty('--g', (1 - ease(seg(t, .05, .55))).toFixed(3)); sc.style.setProperty('--tx', ease(seg(t, .35, .7)).toFixed(3)); sc.style.setProperty('--out', ease(seg(t, .85, 1)).toFixed(3)); },
      secs(sc, t) {
        sc.style.setProperty('--hd', ease(seg(t, 0, .25)).toFixed(3));
        const cs = sc.querySelectorAll('.cn-chip');
        cs.forEach((c, i) => { const k = ease(seg(t, .18 + i * .09, .38 + i * .09)); c.style.opacity = k.toFixed(3); c.style.transform = `translateX(${((1 - k) * (i % 2 ? -60 : 60)).toFixed(1)}px) scale(${(.9 + k * .1).toFixed(3)})`; });
      },
      faces(sc, t) {
        const fs = sc.querySelectorAll('.cn-face'); const n = fs.length; if (!n) return;
        const cols = innerWidth < 700 ? 5 : 8, rows = Math.ceil(n / cols);
        const sz = Math.min(innerWidth * .82 / cols, 92), gap = sz * .18, cell = sz + gap;
        const done = ease(seg(t, .55, .8));
        sc.style.setProperty('--boom', done.toFixed(3)); sc.style.setProperty('--fsz', sz.toFixed(1) + 'px');
        fs.forEach((f, i) => {
          const r = Math.floor(i / cols), c = i % cols, inRow = Math.min(cols, n - r * cols);
          const gx = (c - (inRow - 1) / 2) * cell, gy = (r - (rows - 1) / 2) * cell;
          const a = i * 2.39996, R = Math.max(innerWidth, innerHeight) * .75;
          const k = ease(seg(t, .02 + (i / n) * .3, .3 + (i / n) * .3));
          const x = Math.cos(a) * R * (1 - k) + gx * k, y = Math.sin(a) * R * (1 - k) + gy * k;
          f.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${((.4 + .6 * k) * (1 - done * .12)).toFixed(3)})`;
          f.style.opacity = (k * (1 - done * .6)).toFixed(3);
        });
      },
      news(sc, t) {
        sc.style.setProperty('--hd', ease(seg(t, 0, .2)).toFixed(3)); sc.style.setProperty('--tv', ease(seg(t, .15, .3)).toFixed(3));
        const ps = sc.querySelectorAll('.cn-glitch p'); if (!ps.length) return;
        const idx = Math.min(ps.length - 1, Math.floor(seg(t, .3, 1) * ps.length));
        if (idx !== lastNews) { lastNews = idx; ps.forEach((p, i) => p.classList.toggle('on', i === idx && t > .3)); }
        else ps[idx].classList.toggle('on', t > .3);
      },
      chars(sc, t) { sc.style.setProperty('--fw', t.toFixed(4)); sc.style.setProperty('--ct', ease(seg(t, .25, .55)).toFixed(3)); },
      orbit(sc, t) {
        sc.style.setProperty('--sp', (t * 360).toFixed(1) + 'deg'); sc.style.setProperty('--zo', ease(seg(t, 0, .3)).toFixed(3)); sc.style.setProperty('--cd', ease(seg(t, .55, .7)).toFixed(3));
        const cs = sc.querySelectorAll('.cn-card'); if (!cs.length) return;
        const idx = Math.min(cs.length - 1, Math.floor(seg(t, .55, 1) * cs.length));
        if (idx !== lastCard) { lastCard = idx; cs.forEach((c, i) => { c.classList.toggle('on', i === idx); c.classList.toggle('prev', i < idx); }); }
      },
      stats(sc, t) { sc.querySelectorAll('.cn-nums b').forEach((b, i) => { const k = ease(seg(t, .05 + i * .12, .55 + i * .12)); const n = +b.dataset.n * k; b.textContent = b.dataset.c ? ncp.format(n) : nf.format(Math.round(n)); b.parentElement.style.setProperty('--k', k.toFixed(3)); }); },
      end(sc, t) { sc.style.setProperty('--lg', ease(seg(t, 0, .6)).toFixed(3)); }
    };
    const onScroll = () => { if (!tick) { tick = true; requestAnimationFrame(frame); } };
    const onResize = () => { size(); onScroll(); };
    // حركة دايمة خفيفة (المجرة تدور حتى بدون سحب)
    let spin = true;
    (function idle(now) { if (!spin || !root.isConnected) return; root.style.setProperty('--clock', ((now - t0) / 1000).toFixed(2)); requestAnimationFrame(idle); })(t0);
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onResize, { passive: true });
    function cleanup() { spin = false; noiseOn = false; document.body.classList.remove('cn-on'); removeEventListener('scroll', onScroll); removeEventListener('resize', onResize); }
    frame();
  };
})();
