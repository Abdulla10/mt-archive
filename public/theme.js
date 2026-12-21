// لون القطاع: نطبّقه قبل ما ترسم الصفحة (عشان ما يومض اللون الأصلي)
(function () {
  var C = { ss: '#08080a', health: '#110607', justice: '#060b18', police: '#030914' };
  try { var t = localStorage.getItem('mt_theme'); if (C[t]) { document.documentElement.dataset.theme = t; var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = C[t]; } } catch (e) {}
})();
