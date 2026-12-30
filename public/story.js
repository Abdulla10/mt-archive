// تجربة «الملف السري» السينمائية للبلدة الغامضة: ملف تحقيق يتفتح صفحة صفحة مع السحب
(function () {
  'use strict';
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('ar-u-nu-latn');
  const ncp = new Intl.NumberFormat('ar-u-nu-latn', { notation: 'compact', maximumFractionDigits: 1 });
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = t => 1 - Math.pow(1 - clamp(t), 3);
  const back = t => { t = clamp(t); const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  const strip = s => String(s || '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{1F000}-\u{1F2FF}]/gu, '').replace(/\s+/g, ' ').trim();
  const okPic = u => typeof u === 'string' && /^https:\/\/(files|images)\.kick\.com\//.test(u);
  const rnd = (i, k = 1) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  const dstr = d => { try { return new Date(d).toLocaleDateString('ar-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return ''; } };

  window.mtStory = async function (view) {
    const top = view.querySelector('.hm-top');
    if (!top || view.querySelector('.cn')) return;
    let seen = false; try { seen = sessionStorage.getItem('mt_cine') === '1'; } catch {}
    if (seen) { document.documentElement.classList.remove('cn-pre'); document.body.classList.remove('cn-on'); return; }
    const mark = document.createElement('div'); mark.className = 'cn cn-wait'; mark.innerHTML = '<div class="cn-load"><img src="/logo.svg" alt=""></div>'; view.prepend(mark); document.body.classList.add('cn-on'); document.documentElement.classList.remove('cn-pre');
    let home, secs;
    try { [home, secs] = await Promise.all([fetch('/api/home').then(r => r.json()), fetch('/api/sectors').then(r => r.json()).catch(() => ({ sectors: [] }))]); }
    catch { mark.remove(); document.body.classList.remove('cn-on'); return; }
    if (!mark.isConnected) return;

    // ---------- البيانات الحقيقية ----------
    const st = home.stats || {};
    const facts = home.facts || [];
    const fv = k => (facts.find(f => f.k === k) || {}).v;
    const sectors = (secs.sectors || []).filter(s => s.members?.length);
    const members = sectors.flatMap(s => s.members.map(m => ({ ...m, sector: s.name })));
    const board = [...members.filter(m => okPic(m.pic) && m.rank), ...members.filter(m => okPic(m.pic) && !m.rank), ...members.filter(m => !okPic(m.pic))].slice(0, 6);
    const chars = (home.characters || []).filter(c => c.name).slice(0, 4);
    const news = (home.news || []).filter(n => n.title).slice(0, 3);
    const live = (home.kickLive || []).length;
    const typed = [
      ['القضية:', 'البلدة الغامضة'],
      ['الموقع:', `ميستري تاون${fv('السيرفرات') ? ' · ' + fv('السيرفرات') : ''}`],
      ['أول ظهور:', fv('الديسكورد الرسمي') || ''],
      ['الحالة:', live ? `مفتوحة · ${nf.format(live)} يبثون الحين` : 'مفتوحة']
    ].filter(r => r[1]);
    const av = (m, cls = '') => okPic(m.pic) ? `<img class="${cls}" src="${esc(m.pic)}" alt="" decoding="async">` : `<span class="${cls} sf-ini">${esc((m.name || '؟')[0])}</span>`;

    // مواقع الصور على اللوحة (عمودين بالجوال، ثلاثة بالكمبيوتر)
    const wide = innerWidth > 760;
    const cols = wide ? 3 : 2;
    const rowsN = Math.max(1, Math.ceil(board.length / cols));
    const pos = board.map((m, i) => {
      const r = Math.floor(i / cols), c = i % cols;
      const x = (c + .5) / cols * 100 + (rnd(i, 1) - .5) * (wide ? 8 : 6);
      const y = 27 + (r + .5) / rowsN * 64 + (rnd(i, 2) - .5) * 3;
      return { x, y, rot: (rnd(i, 3) - .5) * 14 };
    });
    const strings = pos.slice(1).map((b, k) => { const a = pos[k]; const my = Math.max(a.y, b.y) + 6; return `M${a.x.toFixed(1)} ${(a.y - 10).toFixed(1)} Q${((a.x + b.x) / 2).toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${(b.y - 10).toFixed(1)}`; });

    const W = { file: 1.9, board: 2.3, clips: 2.1, suspects: 2.2, proof: 1.6, end: 1.3 };
    const IDS = Object.keys(W);
    const total = IDS.reduce((a, k) => a + W[k], 0);
    const html = `
    <div class="cn-stage sf" role="region" aria-label="ملف البلدة الغامضة">
      <div class="sf-desk"></div><div class="sf-lamp"></div><canvas class="sf-dust" aria-hidden="true"></canvas><div class="sf-grain"></div>
      <section class="cn-sc" data-s="file">
        <div class="sf-paper sf-main">
          <div class="sf-clip"></div><i class="sf-cof" aria-hidden="true"></i><i class="sf-fp" aria-hidden="true"></i>
          <div class="sf-hd"><img src="/logo.svg" alt=""><div><small>أرشيف المعجبين · سرّي للغاية</small><h1>ملف البلدة الغامضة</h1></div></div>
          <div class="sf-type">${typed.map((r, i) => `<p data-i="${i}" data-a="${esc(r[0])}" data-b="${esc(r[1])}"></p>`).join('')}</div>
          <div class="sf-stamp sf-st1">سرّي</div>
          <div class="sf-sign">المحقق: <b>فريق البلدة الغامضة</b></div>
        </div>
      </section>
      <section class="cn-sc" data-s="board">
        <div class="sf-cork"></div>
        <div class="sf-note"><b>رجال القطاعات</b><small>${nf.format(members.length)} عضو · ${nf.format(sectors.length)} قطاعات</small></div>
        <svg class="sf-str" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${strings.map((d, i) => `<path pathLength="1" d="${d}"/>`).join('')}${pos[0] ? `<ellipse class="sf-mark" pathLength="1" cx="${pos[0].x.toFixed(1)}" cy="${pos[0].y.toFixed(1)}" rx="${wide ? 11 : 21}" ry="12"/>` : ''}</svg>
        <div class="sf-lens" aria-hidden="true"><i></i></div>
        ${board.map((m, i) => `<div class="sf-pol" style="left:${pos[i].x.toFixed(1)}%;top:${pos[i].y.toFixed(1)}%;--r:${pos[i].rot.toFixed(1)}deg"><i class="sf-pin"></i>${av(m)}<b>${esc(m.name)}</b><small>${esc([m.rank, m.sector].filter(Boolean).join(' · '))}</small></div>`).join('')}
      </section>
      <section class="cn-sc" data-s="clips">
        <h2 class="sf-tag">آخر الأدلة</h2>
        <div class="sf-clips">${news.map((n, i) => `<article class="sf-cut" style="--r:${((rnd(i, 5) - .5) * 7).toFixed(1)}deg"><small>${esc(dstr(n.date))}</small><h3>${esc(strip(n.title))}</h3></article>`).join('')}</div>
      </section>
      <section class="cn-sc" data-s="suspects">
        <h2 class="sf-tag">ملفات الشخصيات</h2>
        <div class="sf-folders">${chars.map((c, i) => `<div class="sf-fold"><span class="sf-tab">ملف ${nf.format(i + 1)}</span><div class="sf-fold-in"><i class="sf-fp" aria-hidden="true"></i><h3>${esc(c.name)}</h3><dl><div><dt>المقاطع</dt><dd>${nf.format(c.count || 0)}</dd></div><div><dt>المشاهدات</dt><dd>${ncp.format(c.views || 0)}</dd></div>${c.topYear ? `<div><dt>أقوى سنة</dt><dd>${esc(c.topYear)}</dd></div>` : ''}</dl><div class="sf-stamp sf-st2">موثّق</div></div></div>`).join('')}</div>
      </section>
      <section class="cn-sc" data-s="proof">
        <h2 class="sf-tag">حرز الأدلة</h2>
        <div class="sf-bags">
          <div class="sf-bag"><small>دليل رقم 1</small><b data-n="${st.clips || 0}">0</b><span>مقطع في الأرشيف</span></div>
          <div class="sf-bag"><small>دليل رقم 2</small><b data-n="${st.channels || 0}">0</b><span>قناة توثّق البلدة</span></div>
          <div class="sf-bag"><small>دليل رقم 3</small><b data-n="${st.views || 0}" data-c="1">0</b><span>مشاهدة</span></div>
        </div>
      </section>
      <section class="cn-sc" data-s="end">
        <div class="sf-flash"></div>
        <div class="sf-end">
          <div class="sf-stamp sf-big">البلدة الغامضة</div>
          <p>الملف مفتوح… ادخل وشوف بنفسك</p>
          <button class="sf-go" type="button">افتح الملف</button>
        </div>
      </section>
      <button class="sf-skip" type="button">تخطّي</button>
      <div class="sf-prog"><i></i></div>
    </div>`;
    const root = document.createElement('div'); root.className = 'cn'; root.innerHTML = html;
    mark.replaceWith(root);
    const stage = root.querySelector('.cn-stage');
    const scenes = IDS.map(id => root.querySelector(`[data-s="${id}"]`));
    const starts = []; IDS.reduce((a, k, i) => (starts[i] = a, a + W[k]), 0);
    const FADE = .5;
    const SEC = 2.4; // ثواني لكل وحدة: التجربة تمشي بروحها
    const size = () => { root.style.height = innerHeight + 'px'; };
    size();
    let t0 = performance.now() + 1700; // ننتظر اللمبة وطيحة الورقة
    const goEnd = () => { const want = performance.now() - total * SEC * 1000; if (t0 > want) t0 = want; };
    // قفل السحب أثناء التجربة
    const de = document.documentElement; scrollTo(0, 0); de.classList.add('cn-lock');
    const block = e => { if (!e.target.closest || !e.target.closest('.sf-skip,.sf-go')) e.preventDefault(); };
    addEventListener('wheel', block, { passive: false }); addEventListener('touchmove', block, { passive: false });
    const keys = e => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' ', 'Home', 'End'].includes(e.key)) e.preventDefault(); };
    addEventListener('keydown', keys);
    root.querySelector('.sf-skip').onclick = goEnd; root.querySelector('.sf-go').onclick = goEnd;
    requestAnimationFrame(() => root.classList.add('go'));

    const q = (sc, s) => sc._q?.[s] || ((sc._q = sc._q || {})[s] = sc.querySelector(s));
    const qa = (sc, s) => sc._qa?.[s] || ((sc._qa = sc._qa || {})[s] = [...sc.querySelectorAll(s)]);
    const prog = root.querySelector('.sf-prog i');
    let uS = -1, alive = true;
    function frame() {
      if (!alive) return;
      if (!root.isConnected || location.pathname !== '/') return cleanup();
      requestAnimationFrame(frame);
      uS = Math.max(0, (performance.now() - t0) / 1000 / SEC);
      if (uS >= total + FADE) return finish();
      const u = Math.min(uS, total);
      prog.style.transform = `scaleX(${(u / total).toFixed(4)})`;
      const fade = clamp((uS - total) / FADE), on = fade < 1;
      stage.style.opacity = (1 - fade).toFixed(3);
      stage.style.visibility = on ? 'visible' : 'hidden';
      document.body.classList.toggle('cn-on', on);
      if (!on) return;
      scenes.forEach((sc, i) => {
        const t = (u - starts[i]) / W[IDS[i]];
        const X = .12;
        let a = clamp((t + X) / X), b = clamp((1 + X - t) / X);
        if (i === 0) a = 1; if (i === scenes.length - 1) b = 1;
        const op = a * b;
        sc.style.opacity = op.toFixed(3);
        sc.style.visibility = op > .005 ? 'visible' : 'hidden';
        if (op <= .005) return;
        const inn = 1 - ease(a), out = 1 - ease(b), cam = 1.035 - clamp(t) * .035;
        sc.style.transform = `translateY(${(inn * 18 - out * 22).toFixed(2)}%) rotate(${(inn * 4 - out * 5).toFixed(2)}deg) scale(${cam.toFixed(4)})`;
        UP[IDS[i]](sc, clamp(t));
      });
    }
    const UP = {
      file(sc, t) {
        const k = seg(t, .78, 1);
        q(sc, '.sf-main').style.setProperty('--out', k.toFixed(4));
        const ps = qa(sc, '.sf-type p'), n = ps.length;
        ps.forEach((el, i) => {
          const k2 = seg(t, .03 + i * (.5 / n), .03 + (i + 1) * (.5 / n));
          const A = el.dataset.a, B = el.dataset.b, full = A.length + 1 + B.length, c = Math.round(k2 * full);
          if (el._c === c) return; el._c = c;
          el.innerHTML = c === 0 ? '' : c <= A.length ? `<b>${esc(A.slice(0, c))}</b><i class="sf-cur"></i>` : `<b>${esc(A)}</b> ${esc(B.slice(0, c - A.length - 1))}${c < full ? '<i class="sf-cur"></i>' : ''}`;
        });
        sc.classList.toggle('hit', t > .58);
      },
      board(sc, t) {
        q(sc, '.sf-note').style.transform = `translateY(${((1 - back(seg(t, 0, .16))) * -140).toFixed(1)}px) rotate(-4deg)`;
        const ps = qa(sc, '.sf-pol'), n = Math.max(1, ps.length);
        ps.forEach((el, i) => {
          const k = seg(t, .08 + i * (.4 / n), .2 + i * (.4 / n));
          el.style.opacity = k > 0 ? 1 : 0;
          el.style.transform = `translate(-50%,-50%) translateY(${((1 - back(k)) * -60).toFixed(1)}px) rotate(calc(var(--r) + ${((1 - k) * 20).toFixed(1)}deg)) scale(${(1.4 - .4 * ease(k)).toFixed(3)})`;
        });
        const ss = qa(sc, '.sf-str path'), m = Math.max(1, ss.length);
        ss.forEach((p, i) => { p.style.strokeDashoffset = (1 - seg(t, .46 + i * (.3 / m), .46 + (i + 1) * (.3 / m))).toFixed(4); });
        const mk = q(sc, '.sf-mark'); if (mk) mk.style.strokeDashoffset = (1 - ease(seg(t, .78, .92))).toFixed(4);
        const ln = q(sc, '.sf-lens'), lk = seg(t, .3, 1);
        ln.style.opacity = (Math.sin(Math.PI * lk) * 1.4).toFixed(3);
        ln.style.transform = `translate(${(80 - lk * 160).toFixed(1)}vw,${(Math.sin(lk * 6) * 12 + lk * 24 - 8).toFixed(1)}vh) rotate(${(-20 + lk * 30).toFixed(1)}deg)`;
      },
      clips(sc, t) {
        q(sc, '.sf-tag').classList.toggle('on', t > .02);
        const cs = qa(sc, '.sf-cut'), n = Math.max(1, cs.length);
        cs.forEach((el, i) => {
          const k = seg(t, .08 + i * (.55 / n), .26 + i * (.55 / n));
          el.style.opacity = ease(k * 1.5).toFixed(3);
          el.style.transform = `translateX(${((1 - ease(k)) * (i % 2 ? -120 : 120)).toFixed(1)}%) rotate(calc(var(--r) + ${((1 - k) * (i % 2 ? -14 : 14)).toFixed(1)}deg))`;
          el.classList.toggle('hl', k > .9);
        });
      },
      suspects(sc, t) {
        q(sc, '.sf-tag').classList.toggle('on', t > .02);
        const fs = qa(sc, '.sf-fold'), n = fs.length; if (!n) return;
        const p = seg(t, .06, .96) * n;
        fs.forEach((el, i) => {
          const o = p - i;
          const kin = ease(clamp(o * 2.2)), out = i === n - 1 ? 0 : ease(clamp((o - 1) * 2.2));
          el.style.opacity = (kin * (1 - out)).toFixed(3);
          el.style.transform = `translate(-50%,-50%) translateY(${((1 - kin) * 80 - out * 50).toFixed(1)}px) rotate(${((1 - kin) * 8 - out * 12 + (i % 2 ? 1.5 : -1.5)).toFixed(2)}deg) scale(${(1 - out * .12).toFixed(3)})`;
          el.classList.toggle('hit', o > .55);
        });
      },
      proof(sc, t) {
        q(sc, '.sf-tag').classList.toggle('on', t > .02);
        qa(sc, '.sf-bag').forEach((d, i) => {
          const k = seg(t, .06 + i * .15, .42 + i * .15), b = d.querySelector('b');
          const n = +b.dataset.n * ease(k);
          b.textContent = b.dataset.c ? ncp.format(n) : nf.format(Math.round(n));
          d.style.opacity = clamp(k * 3).toFixed(3);
          d.style.transform = `translateY(${((1 - back(clamp(k * 1.6))) * -90).toFixed(1)}px) rotate(${((i - 1) * 4 + (1 - k) * 10).toFixed(1)}deg)`;
        });
      },
      end(sc, t) { sc.classList.toggle('hit', t > .08); }
    };
    const dc = root.querySelector('.sf-dust'), dx = dc.getContext('2d'), dpr = Math.min(2, devicePixelRatio || 1);
    const D = Array.from({ length: innerWidth < 700 ? 45 : 90 }, () => ({ x: Math.random(), y: Math.random(), r: .5 + Math.random() * 1.6, vx: (Math.random() - .5) * .0004, vy: -.0001 - Math.random() * .0004, p: Math.random() * 6 }));
    const dsz = () => { dc.width = innerWidth * dpr; dc.height = innerHeight * dpr; }; dsz();
    (function dust(now) {
      if (!alive) return; requestAnimationFrame(dust);
      if (stage.style.visibility === 'hidden') return;
      const Wd = dc.width, Hd = dc.height; dx.clearRect(0, 0, Wd, Hd);
      for (const d of D) {
        d.x += d.vx + Math.sin(now / 2000 + d.p) * .0002; d.y += d.vy;
        if (d.y < -.02) { d.y = 1.02; d.x = Math.random(); } if (d.x < 0) d.x = 1; if (d.x > 1) d.x = 0;
        const lx = (d.x - .5) / .45, ly = (d.y - .36) / .4, light = clamp(1 - Math.sqrt(lx * lx + ly * ly));
        if (light <= 0) continue;
        dx.fillStyle = `rgba(255,225,170,${(light * (.35 + .35 * Math.sin(now / 700 + d.p))).toFixed(3)})`;
        dx.beginPath(); dx.arc(d.x * Wd, d.y * Hd, d.r * dpr, 0, 7); dx.fill();
      }
    })(performance.now());
    const onResize = () => { size(); dsz(); };
    addEventListener('resize', onResize, { passive: true });
    function unlock() { de.classList.remove('cn-lock'); removeEventListener('wheel', block); removeEventListener('touchmove', block); removeEventListener('keydown', keys); }
    function cleanup() { alive = false; unlock(); document.body.classList.remove('cn-on'); removeEventListener('resize', onResize); }
    // نهاية التجربة: تنشال كاملة وما يقدر يرجع لها
    function finish() { try { sessionStorage.setItem('mt_cine', '1'); } catch {} cleanup(); root.remove(); scrollTo(0, 0); document.body.classList.add('sf-arrive'); setTimeout(() => document.body.classList.remove('sf-arrive'), 1600); }
    requestAnimationFrame(frame);
  };
})();
