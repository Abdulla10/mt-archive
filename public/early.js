// يخفي الموقع من أول لحظة في الرئيسية لين تبدأ التجربة السينمائية (عشان ما يطلع الشريط ويختفي)
(function () {
  try {
    if (location.pathname !== '/' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var d = document.documentElement; d.classList.add('cn-pre');
    setTimeout(function () { d.classList.remove('cn-pre'); }, 8000);   // أمان: لو ما اشتغلت التجربة لأي سبب
  } catch (e) {}
})();
