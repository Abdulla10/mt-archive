// محركات البحث: عنوان ووصف لكل صفحة، رابط أساسي (canonical)، بيانات منظمة (schema.org)، وخريطة الموقع
// كل اللي ينكتب هني من بيانات الموقع الحقيقية بس
'use strict';
module.exports = function seo({ db, portal, tr, ins, sec, peopleList, hl, evx, memM }) {
  const BASE = 'https://ghamida.my', SITE = 'البلدة الغامضة';
  const cut = (s, n = 160) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
  const crumbs = L => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: L.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: BASE + url })) });
  const ent = id => portal.ents().find(({ e }) => e.id === id);
  const bio = (e, kind) => db.bios?.[kind + ':' + e.name] || '';
  const STATIC = {
    '/': ['البلدة الغامضة — أرشيف معجبين لسيرفر ميستري تاون', 'موقع معجبين غير رسمي لسيرفر ميستري تاون (MT): موسوعة الشخصيات والعصابات، الأخبار، البثوث، الريلز، وكل مقاطع البلدة بمكان واحد.'],
    '/wiki': ['موسوعة ميستري تاون — الشخصيات والعصابات', 'كل شخصيات وعصابات سيرفر ميستري تاون مع مقاطعهم وتاريخهم في البلدة.'],
    '/news': ['أخبار البلدة', 'آخر أخبار سيرفر ميستري تاون من داخل البلدة.'],
    '/influence': ['مؤشر النفوذ — أكثر الشخصيات انتشاراً', 'ترتيب شخصيات ميستري تاون حسب انتشارها في المقاطع، بمعادلة واضحة من بيانات حقيقية.'],
    '/studio': ['استوديو التصاميم', 'صمّم بطاقات عن شخصيات وأخبار ميستري تاون للسناب والتيك توك والإكس.'],
    '/reels': ['ريلز ميستري تاون', 'لقطات قصيرة من بثوث ستريمرز ميستري تاون على كيك.'],
    '/observatory': ['المرصد الإعلامي للبلدة', 'إحصائيات نشاط أرشيف ميستري تاون: المقاطع والمشاهدات والقنوات والقطاعات والأحداث والبثوث، يومي وأسبوعي وشهري وسنوي، مع مقارنة الفترات وتصدير CSV.'],
    '/streams': ['أرشيف البثوث', 'بثوث ستريمرز ميستري تاون المحفوظة: فصول، لحظات مهمة، وبحث وفلاتر حسب الستريمر والقطاع والتاريخ والمدة.'],
    '/world': ['Mystery World — عالم البلدة الغامضة', 'مدينة ثلاثية الأبعاد للبلدة، وآلة زمن ترجعك لأي تاريخ وتقارن بين تاريخين.'],
    '/now': ['يحدث الآن', 'آخر أخبار أحداث ميستري تاون أول بأول: الشخصيات، القطاعات، والمقاطع.'],
    '/live': ['البث المباشر', 'مين يبث الحين من ستريمرز ميستري تاون، وأرشيف البثوث المحفوظة.'],
    '/sectors': ['قطاعات البلدة', 'أعضاء قطاعات ميستري تاون ورتبهم.'],
    '/dostour': ['دستور العدل — وزارة العدل', 'دستور وزارة العدل في سيرفر ميستري تاون.'],
    '/sections': ['أقسام الموقع', 'كل أقسام موقع البلدة الغامضة.'],
    '/cases': ['ملفات القضايا الغامضة', 'قضايا ميستري تاون المفتوحة والمغلقة.'],
    '/tools': ['أدوات البلدة — أدوات مجانية للاعبين والستريمرز', 'فحص سيرفرات FiveM، إحصائيات ستريمرز كيك، العرب اللي يبثون الحين، مولّد شخصيات RP، وكاشف تسريب الإيميل وكلمات المرور. كلها مجانية وأرقامها حقيقية.'],
    '/tools/fivem': ['فحص سيرفر FiveM — كم لاعب داخل السيرفر الحين؟', 'اكتب كود أي سيرفر FiveM وشوف حالته الحين: عدد اللاعبين، الحد الأقصى، الوصف، وروابط الدخول والديسكورد. مع ترتيب أكبر السيرفرات العربية من قائمة Cfx.re الرسمية.'],
    '/tools/kick': ['إحصائيات ستريمر كيك — المتابعين وآخر البثوث', 'اعرف أرقام أي قناة في كيك: المتابعين، هل يبث الحين، كم مشاهد، آخر البثوث ومدتها وأكثر الألعاب اللي يبثها. من كيك مباشرة.'],
    '/tools/kick-live': ['العرب اللي يبثون الحين في كيك', 'كل البثوث العربية المباشرة في كيك الحين، مرتبة حسب عدد المشاهدين واللعبة. تتحدث كل ٥ دقايق.'],
    '/tools/vs': ['قارن بين ستريمرين في كيك', 'قارن بين أي ستريمرين في كيك بالأرقام: المتابعين، المشاهدين الحين، ساعات البث، ومعدل المشاهدات. من كيك مباشرة.'],
    '/tools/top': ['ترتيب الستريمرز العرب في كيك هالأسبوع', 'مين أكثر ستريمر عربي جاب مشاهدين وبث ساعات هالأسبوع في كيك، وأكثر الألعاب اللي يبثها العرب. يتحدث كل ١٠ دقايق.'],
    '/tools/cut': ['قص مقاطع البثوث من كيك — مجاناً', 'الصق رابط بث أو إعادة بث أو كلب من كيك، حدد الجزء اللي تبيه (لين ٣ دقايق) ونزّله MP4 بجودة عالية، مع خيار إزالة الصوت أو استبداله بموسيقى حرة. مجاني بالكامل.'],
    '/tools/link': ['فحص الروابط المشبوهة — هل الرابط آمن؟', 'افحص أي رابط وصلك في الديسكورد أو الواتساب قبل لا تفتحه: قائمة قوقل للمواقع الخطيرة وعلامات روابط النصب وسرقة الحسابات.'],
    '/enter': ['عالم البلدة الغامضة — تجوّل في ميستري تاون', 'تجربة تفاعلية: تجوّل بين أماكن ميستري تاون، من مركز الشرطة والمستشفى للشوارع وجريدة البلدة، وكل مكان يوديك لقسمه في الموقع.'],
    '/today': ['هذا اليوم في ميستري تاون', 'وش صار في ميستري تاون بنفس اليوم في السنين اللي فاتت، من مقاطع أرشيف البلدة الغامضة.'],
    '/tools/rp': ['مولّد شخصية RP بالعربي', 'ولّد شخصية رول بلاي كاملة لسيرفرات FiveM: الاسم، اللقب، الدور، الخلفية، الهدف، ونقطة الضعف. ثبّت اللي يعجبك وغيّر الباقي.'],
    '/tools/leak': ['كاشف التسريب — هل إيميلك مسرّب؟', 'افحص إذا إيميلك ظهر في تسريبات بيانات معروفة، وإذا كلمة مرورك مكشوفة، بطريقة آمنة ما ترسل كلمة المرور نفسها. مع خطوات تحمي حسابك.'],
    '/privacy': ['سياسة الخصوصية', 'كيف يتعامل موقع البلدة الغامضة مع بياناتك.'],
    '/terms': ['شروط الاستخدام وطلبات الإزالة', 'شروط استخدام موقع البلدة الغامضة، وطريقة طلب إزالة محتوى.'],
  };
  const NOINDEX = /^\/(me|search|theme|id|match|badges|invite|puzzle|watch|team)(\/|$)/;
  function meta(p) {
    const o = { path: p, noindex: NOINDEX.test(p) };
    let m;
    if (STATIC[p]) { [o.title, o.desc] = STATIC[p]; }
    if (p === '/') {
      // صورة الخبر الرئيسي نطلب تحميلها من أول لحظة (أسرع ظهور لأكبر صورة في الصفحة)
      try {
        const n = [...(db.news || [])].sort((a, b) => new Date(b.date) - new Date(a.date))[0];
        if (n) o.preload = n.file && db.newsVids?.[n.file]?.status === 'ready' ? `/nvid/${n.file}.webp` : n.video && db.videos?.[n.video]?.thumb ? String(db.videos[n.video].thumb).replace(/\/(mq|sd|maxres)?default\.jpg/, '/hqdefault.jpg') : '';
      } catch {}
    }
    if (p === '/') o.ld = [{ '@context': 'https://schema.org', '@type': 'WebSite', name: SITE, url: BASE + '/', inLanguage: 'ar', description: STATIC['/'][1], potentialAction: { '@type': 'SearchAction', target: BASE + '/search?q={q}', 'query-input': 'required name=q' } }];
    else if ((m = p.match(/^\/wiki\/([cf]\d{1,5})$/))) {
      const x = ent(m[1]); if (!x) return null;
      const b = bio(x.e, x.kind), n = (portal.rawVideos() || []).filter(v => portal.mentions(v, x.e)).length;
      o.title = `${x.e.name} — ${x.kind === 'fac' ? 'عصابة' : 'شخصية'} في ميستري تاون`; o.desc = cut(b || `${x.e.name}: ${n} مقطع عنه في أرشيف البلدة الغامضة.`);
      o.ld = [{ '@context': 'https://schema.org', '@type': 'ProfilePage', name: o.title, mainEntity: { '@type': 'Thing', name: x.e.name, description: o.desc, alternateName: (x.e.aliases || []).slice(0, 5) } }, crumbs([['الموسوعة', '/wiki'], [x.e.name, p]])];
      o.links = [['/influence/' + m[1], 'إحصائيات انتشاره'], ['/wiki', 'كل الموسوعة']];
    } else if ((m = p.match(/^\/facts\/([a-f0-9]{10})$/))) {
      const c = tr.claim(m[1]); if (!c) return null;
      o.title = `${c.title} — ${c.label}`; o.desc = cut(`${c.label}: ${c.reason}`);
      o.ld = [{ '@context': 'https://schema.org', '@type': 'ClaimReview', url: BASE + p, claimReviewed: c.claim || c.title, datePublished: (c.checkedAt || '').slice(0, 10), author: { '@type': 'Organization', name: SITE, url: BASE }, reviewRating: { '@type': 'Rating', alternateName: c.label } }, crumbs([['حقيقة أم إشاعة', '/facts'], [c.title, p]])];
    } else if ((m = p.match(/^\/docs\/([a-f0-9]{10})$/))) {
      const d = tr.doc(m[1]); if (!d) return null;
      o.title = d.title + ' — وثائقيات البلدة'; o.desc = cut(d.summary || `${d.chN} فصل من قصة ${d.title}`); o.image = d.cover || '';
      o.ld = [{ '@context': 'https://schema.org', '@type': 'Article', headline: d.title, description: o.desc, inLanguage: 'ar', dateModified: d.updated, publisher: { '@type': 'Organization', name: SITE } }, crumbs([['الوثائقيات', '/docs'], [d.title, p]])];
      o.links = d.chapters.slice(0, 12).map(c => [p + '#ch-' + c.id, c.title]);
    } else if ((m = p.match(/^\/e\/([a-f0-9]{10})$/))) {
      const e = evx.one(m[1]); if (!e) return null;
      o.title = e.title + ' — حدث من البلدة'; o.desc = cut(e.desc || `${e.n} مقطع وبث عن «${e.title}» في ميستري تاون`); o.image = e.thumb && e.thumb.startsWith('http') ? e.thumb : '';
      o.ld = [{ '@context': 'https://schema.org', '@type': 'Event', name: e.title, startDate: e.date, description: o.desc, eventStatus: 'https://schema.org/EventScheduled', location: { '@type': 'VirtualLocation', url: BASE + p } }, crumbs([['الأحداث', '/events'], [e.title, p]])];
      o.links = e.stages.map(s => [p + '#st-' + s.id, s.title]);
    } else if ((m = p.match(/^\/history\/([cf]\d{1,5}|p-[a-z0-9_-]{2,40})$/))) {
      const h = memM.build(m[1].replace(/^p-/, 'p:')); if (!h) return null;
      o.title = `${h.name} — السجل التاريخي`; o.desc = cut(`سجل ${h.name} في ميستري تاون: ${h.first ? 'أول ظهور موثّق ' + h.first.t.slice(0, 10) + '، ' : ''}${h.positions.length} منصب، ${h.rels.length} علاقة، ${h.events.length} حدث${h.stats ? '، ' + h.stats.total + ' مقطع' : ''}.`);
      o.ld = [crumbs([['الموسوعة', '/wiki'], [h.name, h.url], ['السجل التاريخي', p]])];
      o.links = h.timeline.slice(0, 20).map(x => [x.url || h.url, `${x.date ? x.date.slice(0, 10) + ' · ' : ''}${x.title}: ${x.text}`]);
    } else if ((m = p.match(/^\/influence\/([cf]\d+|p-[a-z0-9_-]{2,40})$/))) {
      let h; try { h = ins.history(m[1].replace(/^p-/, 'p:')); } catch {} if (!h) return null;
      o.title = `${h.name} — إحصائيات الانتشار`; o.desc = cut(`${h.name}: ${h.total} مقطع و${h.views} مشاهدة في أرشيف البلدة. يقيس الانتشار في المقاطع، مو القوة داخل اللعبة.`);
      o.ld = [crumbs([['مؤشر النفوذ', '/influence'], [h.name, p]])];
    } else if (/^\/(news|wiki|facts|docs|influence|promotions|relations|events|streams|observatory|teams|museum|studio|reels|live|sectors|sections|cases|moments|privacy|terms|dostour|tools|tools\/(fivem|kick|kick-live|vs|rp|leak|top|link|cut)|today|enter)$/.test(p)) { /* STATIC */ }
    if (!o.title) { o.title = SITE; o.desc = STATIC['/'][1]; o.generic = true; }
    return o;
  }
  // خريطة الموقع (تتحدث كل ساعة)
  let smC = null, smAt = 0;
  function sitemap() {
    if (smC && Date.now() - smAt < 3600e3) return smC;
    const U = [], add = (u, d, pr) => U.push(`<url><loc>${BASE}${u}</loc>${d ? `<lastmod>${String(d).slice(0, 10)}</lastmod>` : ''}${pr ? `<priority>${pr}</priority>` : ''}</url>`);
    for (const p of Object.keys(STATIC)) add(p, null, p === '/' ? '1.0' : '0.7');
    for (const { e } of portal.ents()) { add('/wiki/' + e.id, null, '0.8'); add('/history/' + e.id, null, '0.6'); add('/influence/' + e.id, null, '0.4'); }
    for (const p of peopleList()) add('/p/' + p.slug, null, '0.6');
    for (const n of (db.news || []).filter(n => !n.hidden).slice(0, 1000)) add('/news/' + n.id, n.date, '0.7');
    for (const v of Object.values(db.kickVods || {}).filter(v => v.status === 'saved' && !v.hidden).slice(0, 500)) add('/k/' + v.uuid, v.date, '0.4');
    for (const v of (portal.rawVideos() || []).slice().sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 2500)) add('/v/' + v.id, v.publishedAt, '0.3');
    smC = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${U.slice(0, 49000).join('\n')}\n</urlset>`; smAt = Date.now();
    return smC;
  }
  return { meta, sitemap, BASE };
};
