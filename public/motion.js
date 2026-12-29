// حركات الموقع: ظهور مع التمرير، قصة الكلمات، شريط الأسماء، أرقام تعد، بارالاكس، ميلان البطاقات
(function () {
  'use strict';
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  if (RM.matches) { document.documentElement.classList.remove('cn-pre'); return; }
  const FINE = matchMedia('(pointer: fine)').matches;
  const view = document.getElementById('view');
  if (!view || !('IntersectionObserver' in window)) return;
  document.documentElement.classList.add('mo');
  const nfm = new Intl.NumberFormat('ar-u-nu-latn');
  const escH = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- شريط التقدم فوق ----------
  const bar = document.createElement('div'); bar.className = 'mo-bar'; bar.setAttribute('aria-hidden', 'true');
  document.body.append(bar);

  // ---------- ظهور العناصر مع التمرير ----------
  const SEL = ['.hs', '.hm-lead', '.hm-live', '.nc', '.card', '.gtile', '.xsec', '.hm-inf li', '.hm-stats > div', '.pzh',
    '.sh', '.wiki-c', '.tool', '.tl-i', '.box', '.panel', '.grid > *', 'main h1', '.foot > *'].join(',');
  const io = new IntersectionObserver(es => {
    es.forEach(e => {
      if (!e.isIntersecting) return;
      const el = e.target; io.unobserve(el);
      el.classList.add('mo-in');
      if (el.matches('.hm-stats > div')) countUp(el.querySelector('b'));
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

  function tag(root) {
    const els = root.querySelectorAll(SEL);
    const groups = new Map();
    els.forEach(el => {
      if (el.dataset.mo || el.closest('.player,.menu,.sheet,.intro,.reel,.mo-story,.cn,.xrv') || el.classList.contains('xrv')) return;
      el.dataset.mo = '1';
      el.classList.add('mo-r');
      if (el.querySelector(':scope > img, .thumb img, .nc-i img, .hm-lead-i img')) el.classList.add('mo-img');
      // تأخير متدرج للإخوان
      const p = el.parentElement; const n = groups.get(p) || 0; groups.set(p, n + 1);
      el.style.setProperty('--mo-d', Math.min(n, 8) * 70 + 'ms');
      io.observe(el);
    });
    root.querySelectorAll('.hs h2, main h1:not(.mo-sp)').forEach(h => { if (!h.closest('.cn')) splitWords(h); });
  }

  // تقسيم العنوان لكلمات تطلع وحدة وحدة
  function splitWords(h) {
    if (h.dataset.sp || h.children.length && [...h.children].some(c => !/^(B|EM|SPAN|I)$/.test(c.tagName))) return;
    h.dataset.sp = '1'; h.classList.add('mo-sp');
    const walk = node => {
      [...node.childNodes].forEach(c => {
        if (c.nodeType === 3) {
          const parts = c.textContent.split(/(\s+)/);
          const frag = document.createDocumentFragment();
          parts.forEach(w => {
            if (!w) return;
            if (/^\s+$/.test(w)) { frag.append(w); return; }
            const s = document.createElement('span'); s.className = 'mo-w'; s.textContent = w; frag.append(s);
          });
          c.replaceWith(frag);
        } else if (c.nodeType === 1) walk(c);
      });
    };
    walk(h);
    h.querySelectorAll('.mo-w').forEach((w, i) => w.style.setProperty('--wi', i));
    const o = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { h.classList.add('mo-wv'); o.disconnect(); } }), { threshold: 0.3 });
    o.observe(h);
  }

  // ---------- الأرقام تعد ----------
  function countUp(b) {
    if (!b || b.dataset.cu) return; b.dataset.cu = '1';
    const txt = b.textContent.trim();
    const m = txt.match(/^([\d,.]+)(.*)$/); if (!m) return;
    const target = parseFloat(m[1].replace(/,/g, '')); if (!isFinite(target)) return;
    const dec = (m[1].split('.')[1] || '').length, suf = m[2];
    const t0 = performance.now(), D = 1400;
    const f = new Intl.NumberFormat('ar-u-nu-latn', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const step = t => {
      const k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 4);
      b.textContent = f.format(target * e) + suf;
      if (k < 1) requestAnimationFrame(step); else b.textContent = txt;
    };
    requestAnimationFrame(step);
  }

  // ---------- قصة الصفحة الرئيسية: كلمات تنور مع التمرير ----------
  function story() {
    const top = view.querySelector('.hm-top'); if (!top || view.querySelector('.mo-story')) return;
    const st = [...view.querySelectorAll('.hm-stats b')].map(b => b.textContent.trim());
    const lines = [
      ['البلدة الغامضة', 'big'],
      ['كل شي عن ميستري تاون، في مكان واحد.'],
      st[0] ? [`${st[0]} مقطع في الأرشيف${st[1] ? `، من ${st[1]} قناة` : ''}.`] : null,
      ['أخبار البلدة، البثوث المباشرة، الموسوعة، والألعاب.'],
      ['وأنت؟ جزء من الحكاية.', 'acc']
    ].filter(Boolean);
    const sec = document.createElement('section');
    sec.className = 'mo-story'; sec.setAttribute('aria-label', 'عن البلدة الغامضة');
    sec.innerHTML = `<div class="mo-st-in wrap">${lines.map(([t, c]) => `<p class="mo-line ${c || ''}">${t.split(/\s+/).map(w => `<span>${escH(w)}</span>`).join(' ')}</p>`).join('')}</div>`;
    top.after(sec);
    scrubList.push(sec);
  }

  // ---------- التجربة السينمائية (ملف منفصل يتحمّل في الرئيسية بس) ----------
  let cineP = null;
  function cine() {
    if (view.querySelector('.cn')) return;
    if (window.mtStory) return window.mtStory(view);
    if (!cineP) cineP = new Promise(r => { const s = document.createElement('script'); s.src = '/story.js?v=10'; s.onload = r; s.onerror = r; document.head.append(s); });
    cineP.then(() => window.mtStory && window.mtStory(view));
  }

  // ---------- شريط أسماء أهل البلدة (حقيقي من القطاعات) ----------
  async function marquee() {
    const ppl = view.querySelector('#hmPpl'); if (!ppl || view.querySelector('.mo-mq') || ppl.dataset.mq) return;
    ppl.dataset.mq = '1';
    let d; try { d = await (await fetch('/api/sectors')).json(); } catch { return; }
    if (!view.contains(ppl)) return;
    const all = (d.sectors || []).flatMap(s => s.members.map(m => ({ n: m.name, s: s.name, live: m.live })));
    if (all.length < 6) return;
    const half = Math.ceil(all.length / 2);
    const row = (arr, rev) => {
      const items = arr.map(x => `<span class="mo-mi${x.live ? ' on' : ''}"><b>${escH(x.n)}</b><small>${escH(x.s)}</small></span>`).join('');
      return `<div class="mo-mrow${rev ? ' rev' : ''}" style="--mq:${Math.max(30, arr.length * 3.2)}s"><div class="mo-mtrack">${items}${items}</div></div>`;
    };
    const el = document.createElement('div'); el.className = 'mo-mq'; el.setAttribute('aria-label', 'أهل البلدة');
    el.innerHTML = row(all.slice(0, half)) + row(all.slice(half), true);
    ppl.before(el);
  }

  // ---------- بارالاكس + تمرير القصة (rAF واحد) ----------
  const scrubList = [];
  let ticking = false;
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  function frame() {
    ticking = false;
    const h = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${h > 0 ? Math.min(1, scrollY / h) : 0})`;
    const vh = innerHeight;
    // صورة الخبر الرئيسي والألعاب
    view.querySelectorAll('.hm-lead-i img, .gtile').forEach(el => {
      const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > vh) return;
      const k = (r.top + r.height / 2 - vh / 2) / vh;
      if (el.tagName === 'IMG') el.style.transform = `translateY(${(k * -40).toFixed(1)}px) scale(1.12)`;
      else el.style.setProperty('--py', (k * -24).toFixed(1) + 'px');
    });
    // قصة الكلمات
    scrubList.forEach(sec => {
      if (!sec.isConnected) return;
      const ws = sec.querySelectorAll('.mo-line span');
      const r = sec.getBoundingClientRect();
      const start = vh * 0.85, end = vh * 0.25;
      ws.forEach(w => {
        const wr = w.getBoundingClientRect();
        const k = Math.max(0, Math.min(1, (start - wr.top) / (start - end)));
        w.style.setProperty('--k', k.toFixed(3));
      });
      if (r.bottom < 0 || r.top > vh) return;
    });
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });

  // ---------- ميلان البطاقات + ضوء يتبع الماوس (كمبيوتر بس) ----------
  if (FINE) {
    const glow = document.createElement('div'); glow.className = 'mo-glow'; glow.setAttribute('aria-hidden', 'true'); document.body.append(glow);
    let gx = 0, gy = 0, tx = 0, ty = 0, run = false;
    addEventListener('pointermove', e => {
      tx = e.clientX; ty = e.clientY;
      if (!run) { run = true; requestAnimationFrame(function g() { gx += (tx - gx) * .18; gy += (ty - gy) * .18; glow.style.transform = `translate(${gx}px,${gy}px)`; if (Math.abs(tx - gx) + Math.abs(ty - gy) > .5) requestAnimationFrame(g); else run = false; }); }
      const c = e.target.closest?.('.card, .nc, .gtile, .xsec, .hm-lead');
      if (c && view.contains(c)) {
        const r = c.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        c.style.setProperty('--rx', (y * -6).toFixed(2) + 'deg'); c.style.setProperty('--ry', (x * 8).toFixed(2) + 'deg');
        c.style.setProperty('--mx', ((x + .5) * 100).toFixed(1) + '%'); c.style.setProperty('--my', ((y + .5) * 100).toFixed(1) + '%');
        c.classList.add('mo-tilt');
      }
    }, { passive: true });
    document.addEventListener('pointerout', e => {
      const c = e.target.closest?.('.mo-tilt'); if (c && !c.contains(e.relatedTarget)) { c.classList.remove('mo-tilt'); c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); }
    });
    // أزرار مغناطيسية
    document.addEventListener('pointermove', e => {
      const b = e.target.closest?.('.btn, .hs-m'); if (!b) return;
      const r = b.getBoundingClientRect();
      b.style.translate = `${((e.clientX - r.left - r.width / 2) * .18).toFixed(1)}px ${((e.clientY - r.top - r.height / 2) * .25).toFixed(1)}px`;
    }, { passive: true });
    document.addEventListener('pointerout', e => { const b = e.target.closest?.('.btn, .hs-m'); if (b && !b.contains(e.relatedTarget)) b.style.translate = ''; });
  }

  // ---------- كل ما تتغير الصفحة ----------
  let pend = 0;
  const mo = new MutationObserver(() => {
    clearTimeout(pend);
    pend = setTimeout(() => {
      scrubList.splice(0, scrubList.length, ...scrubList.filter(s => s.isConnected));
      if (!view.querySelector('.cn')) { document.body.classList.remove('cn-on'); if (location.pathname !== '/') document.documentElement.classList.remove('cn-pre'); }
      if (location.pathname === '/' && view.querySelector('.hm-top')) { cine(); marquee(); }
      tag(view); onScroll();
    }, 60);
  });
  mo.observe(view, { childList: true, subtree: true });
  tag(view); onScroll();
  RM.addEventListener?.('change', () => location.reload());
})();
