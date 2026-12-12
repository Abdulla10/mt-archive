// خريطة البلدة: رسم مبسّط لجزيرة اللعبة (مو خريطة روكستار)، والأماكن بإحداثيات العالم الحقيقية في GTA V
'use strict';
(function () {
  const W = 900, H = 1220;
  const toX = wx => (wx + 4200) / 10, toY = wy => (8200 - wy) / 10;
  const fromXY = (x, y) => ({ wx: Math.round(x * 10 - 4200), wy: Math.round(8200 - y * 10) });
  const P = pts => pts.map(([x, y], i) => (i ? 'L' : 'M') + toX(x).toFixed(1) + ' ' + toY(y).toFixed(1)).join(' ') + 'Z';
  // ساحل الجزيرة (تقريبي ومبسّط)
  const COAST = [[-2050, -3250], [-1100, -3700], [300, -3550], [1250, -3400], [1500, -2600], [1650, -1700], [2500, -700], [2950, 100], [3250, 900],
    [3150, 2000], [3650, 2900], [3950, 3900], [3800, 4900], [3300, 5700], [2650, 6450], [1850, 6900], [950, 7050], [250, 7650], [-450, 7450],
    [-950, 6850], [-1650, 6050], [-2450, 5300], [-2950, 4400], [-3350, 3500], [-3150, 2650], [-2700, 2250], [-3050, 1500], [-3250, 1000],
    [-2550, 300], [-2050, -200], [-1950, -900], [-1750, -1400], [-2250, -2300]];
  const CITY = [[-2000, -3200], [1200, -3350], [1450, -1700], [1500, -200], [1100, 700], [-300, 900], [-1900, 300], [-1900, -900], [-1700, -1500], [-2200, -2400]];
  const LABELS = [['لوس سانتوس', -800, -2100, 26], ['فاينوود هيلز', 300, 1700, 15], ['صحراء جراند سينورا', 1200, 2600, 15], ['بحيرة ألامو', 700, 4100, 14],
    ['جبل تشيلياد', 500, 5900, 15], ['باليتو', -250, 6800, 15], ['المحيط', -3800, 7600, 14]];
  function svg(places, opts = {}) {
    const pins = places.map(p => {
      const x = toX(p.wx), y = toY(p.wy), r = Math.min(26, 11 + Math.sqrt(p.count || 0) * 2.2);
      const cls = p.kind === 'مقر' ? 'hq' : p.kind === 'منطقة' ? 'area' : '';
      return `<g class="pin ${cls} ${opts.sel === p.id ? 'sel' : ''}" data-place="${p.id}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="pi">
        <circle r="${(r + 9).toFixed(1)}" class="halo"/><circle r="${r.toFixed(1)}" class="dot"/>
        ${p.count ? `<text class="n" dy="5">${p.count > 999 ? '999+' : p.count}</text>` : ''}
        <text class="lbl" y="${(r + 22).toFixed(1)}">${String(p.name).replace(/[<>&"]/g, '')}</text></g></g>`;
    }).join('');
    return `<svg class="tmap" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
      <defs><pattern id="tg" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="rgba(255,255,255,.035)"/></pattern></defs>
      <rect width="${W}" height="${H}" class="sea"/><rect width="${W}" height="${H}" fill="url(#tg)"/>
      <path d="${P(COAST)}" class="land"/>
      <path d="${P(CITY)}" class="city"/>
      <ellipse cx="${toX(700)}" cy="${toY(4100)}" rx="75" ry="34" class="lake" transform="rotate(-12 ${toX(700)} ${toY(4100)})"/>
      <path d="M${toX(-200)} ${toY(5300)} Q${toX(500)} ${toY(6200)} ${toX(1200)} ${toY(5300)}" class="ridge"/>
      ${LABELS.map(([t, x, y, s]) => `<text class="reg" x="${toX(x)}" y="${toY(y)}" font-size="${s}">${t}</text>`).join('')}
      <g class="pins">${pins}</g>${opts.mark ? `<circle class="mark" cx="${toX(opts.mark.wx)}" cy="${toY(opts.mark.wy)}" r="10"/>` : ''}
    </svg>`;
  }
  // تكبير وتحريك بالإصبعين والسحب
  function panZoom(box) {
    const el = box.querySelector('svg'); let vb = { x: 0, y: 0, w: W, h: H };
    // الدوائر تكبر لما الخريطة كاملة وتصغر لما تقرّب، عشان تكون واضحة دايماً
    const set = () => { el.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`); el.style.setProperty('--ps', (0.55 + 1.5 * vb.w / W).toFixed(2)); el.classList.toggle('far', vb.w > 560); };
    set();
    const clamp = () => { vb.w = Math.max(150, Math.min(W, vb.w)); vb.h = vb.w * H / W; vb.x = Math.max(0, Math.min(W - vb.w, vb.x)); vb.y = Math.max(0, Math.min(H - vb.h, vb.y)); };
    const pt = (cx, cy) => { const r = el.getBoundingClientRect(); return { x: vb.x + (cx - r.left) / r.width * vb.w, y: vb.y + (cy - r.top) / r.height * vb.h }; };
    function zoom(f, cx, cy) { const r = el.getBoundingClientRect(); const p = pt(cx ?? r.left + r.width / 2, cy ?? r.top + r.height / 2);
      vb.w *= f; vb.h = vb.w * H / W; const k = (cx ?? r.left + r.width / 2) - r.left, j = (cy ?? r.top + r.height / 2) - r.top;
      vb.x = p.x - k / r.width * vb.w; vb.y = p.y - j / r.height * vb.h; clamp(); set(); }
    const ptrs = new Map(); let last = null, moved = 0;
    el.addEventListener('pointerdown', e => { ptrs.set(e.pointerId, e); moved = 0; last = null; });
    el.addEventListener('pointermove', e => {
      if (!ptrs.has(e.pointerId)) return; const prev = ptrs.get(e.pointerId); ptrs.set(e.pointerId, e);
      if (ptrs.size === 1) { const r = el.getBoundingClientRect(); const dx = (e.clientX - prev.clientX) / r.width * vb.w, dy = (e.clientY - prev.clientY) / r.height * vb.h;
        moved += Math.abs(e.clientX - prev.clientX) + Math.abs(e.clientY - prev.clientY); if (moved > 6) { vb.x -= dx; vb.y -= dy; clamp(); set(); } }
      else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (last) zoom(last / d, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2); last = d; moved = 99; }
    });
    const up = e => { ptrs.delete(e.pointerId); if (ptrs.size < 2) last = null; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, e.clientX, e.clientY); }, { passive: false });
    return { zoom, moved: () => moved > 6, pt, focus(wx, wy) { vb.w = 380; vb.h = vb.w * H / W; vb.x = toX(wx) - vb.w / 2; vb.y = toY(wy) - vb.h / 2; clamp(); set(); }, reset() { vb = { x: 0, y: 0, w: W, h: H }; set(); } };
  }
  window.TownMap = { svg, panZoom, fromXY, toX, toY };
})();
