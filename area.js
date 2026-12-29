'use strict';
/* حاسبة المساحات وعدد الجرر — بنفس منطق ملف محمد.
   أطوال الأبراج من فوق لتحت: برج 1 ناحية السنتر وآخر برج عند الطرف.
   مساحة البرج شريحة الدائرة بين بعدَي بدايته ونهايته عن السنتر على نصف الدائرة:
   ∫[a..b] 2√(R²−x²)dx — فبرج الطرف أقل مساحة ولو تساوى الطول. */
function sliceAreaM2(R, a, b) {
  const F = x => x * Math.sqrt(Math.max(0, R * R - x * x)) + R * R * Math.asin(Math.min(1, x / R));
  return F(b) - F(a);
}
function areaCalc({ lengths, ridgeWidthM = 1.8, feddanM2 = 4200, nominalFeddan = null,
  planted = [], plantedSide = 'center' }) {
  const lens = (lengths || []).filter(v => v != null && v !== '');
  if (!lens.length) throw new Error('أدخل طول برج واحد على الأقل');
  if (lens.length > 20) throw new Error('أطوال الأبراج حتى 20 برجًا');
  if (lens.some(v => !(v > 0))) throw new Error('طول كل برج أكبر من صفر، واترك غير الموجود فارغًا');
  if (!(ridgeWidthM > 0)) throw new Error('عرض الجرة أكبر من صفر');
  if (!(feddanM2 > 0)) throw new Error('حجم الفدان أكبر من صفر');
  if (nominalFeddan != null && !(nominalFeddan > 0)) throw new Error('المساحة الاسمية أكبر من صفر');
  if (plantedSide !== 'center' && plantedSide !== 'tip')
    throw new Error('مكان الجرر المزروعة ناحية السنتر أو الطرف');
  const R = lens.reduce((s, v) => s + v, 0);
  const totalRidges = Math.round(R / ridgeWidthM);
  const counts = lens.map((L, i) => i < lens.length - 1 ? Math.round(L / ridgeWidthM) : 0);
  counts[lens.length - 1] = totalRidges - counts.reduce((s, v) => s + v, 0);
  if (counts.some(v => v < 0)) throw new Error('عدد جرر آخر برج سالب — راجع الأطوال وعرض الجرة');
  let cum = 0, cumArea = 0;
  const rows = lens.map((L, i) => {
    const a = cum; cum += L; const b = cum;
    const areaM2 = sliceAreaM2(R, a, b); cumArea += areaM2;
    const p = planted[i] == null || planted[i] === '' ? 0 : planted[i];
    if (!Number.isInteger(p) || p < 0 || p > counts[i])
      throw new Error('الجرر المزروعة في برج ' + (i + 1) + ' عدد صحيح بين صفر و' + counts[i]);
    /* المزروعة تأخذ نسبتها من طول البرج من ناحية السنتر أو الطرف،
       فكل الجرر مزروعة = مساحة البرج كاملة. */
    const frac = counts[i] ? p / counts[i] : 0;
    const plantedAreaM2 = plantedSide === 'center'
      ? sliceAreaM2(R, a, a + L * frac) : sliceAreaM2(R, b - L * frac, b);
    return { tower: i + 1, lengthM: L, fromM: a, toM: b, ridges: counts[i],
      /* طول الجرة الطولي عند موضعها: وتر الدائرة 2√(R²−x²) */
      ridgeLenStartM: 2 * Math.sqrt(Math.max(0, R * R - a * a)),
      ridgeLenEndM: 2 * Math.sqrt(Math.max(0, R * R - b * b)),
      areaM2, areaFeddan: areaM2 / feddanM2, areaHa: areaM2 / 10000,
      cumAreaM2: cumArea, cumFeddan: cumArea / feddanM2, cumHa: cumArea / 10000,
      plantedRidges: p, plantedAreaM2, plantedFeddan: plantedAreaM2 / feddanM2,
      plantedHa: plantedAreaM2 / 10000,
      remainingRidges: counts[i] - p, remainingAreaM2: areaM2 - plantedAreaM2,
      remainingFeddan: (areaM2 - plantedAreaM2) / feddanM2,
      remainingHa: (areaM2 - plantedAreaM2) / 10000 };
  });
  const halfM2 = 0.5 * Math.PI * R * R, fullM2 = Math.PI * R * R;
  const nominal = nominalFeddan == null ? null : (() => {
    const nominalRadiusM = Math.sqrt(nominalFeddan * feddanM2 / Math.PI);
    return { nominalFeddan, nominalRadiusM, radiusDiffM: R - nominalRadiusM,
      areaDiffPct: (fullM2 / feddanM2 / nominalFeddan - 1) * 100 };
  })();
  return { radiusM: R, ridgeWidthM, feddanM2, totalRidges, rows,
    halfM2, halfFeddan: halfM2 / feddanM2, halfHa: halfM2 / 10000,
    fullM2, fullFeddan: fullM2 / feddanM2, fullHa: fullM2 / 10000,
    plantedSide, nominal,
    plantedRidges: rows.reduce((s, r) => s + r.plantedRidges, 0),
    plantedFeddan: rows.reduce((s, r) => s + r.plantedFeddan, 0),
    remainingRidges: rows.reduce((s, r) => s + r.remainingRidges, 0),
    remainingFeddan: rows.reduce((s, r) => s + r.remainingFeddan, 0) };
}


if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  const num = (v, d) => '<bdi dir="ltr" class="num">' + v.toFixed(d) + '</bdi>';
  function fieldError(id, msg) {
    const e = $('err-' + id), el = $(id);
    if (e) { e.textContent = msg || ''; e.hidden = !msg; }
    if (el) el.classList.toggle('bad', !!msg);
  }
  /* نتيجة فورية تحت خانة كل طول: جرر ومساحة وطول جرة البداية/النهاية،
     من الأطوال المدخلة حتى الآن، فلا تنتظر ملء كل الأبراج ولا المزروعة. */
  function renderLenInfo(lengths, fieldIdx, rw, fd) {
    for (let i = 1; i <= 20; i++) { const e = $('lenInfo' + i); if (e) e.innerHTML = ''; }
    let r;
    try { r = areaCalc({ lengths, ridgeWidthM: rw, feddanM2: fd }); } catch (e) { return; }
    r.rows.forEach((x, k) => {
      const e = $('lenInfo' + fieldIdx[k]); if (!e) return;
      e.innerHTML = 'الجرر: ' + num(x.ridges, 0) +
        ' · المساحة: ' + num(x.areaFeddan, 3) + ' فدان (' + num(x.areaHa, 3) + ' هكتار)';
    });
  }
  function renderArea() {
    const box = $('areaResult'); if (!box) return;
    const lengths = [], planted = [], fieldIdx = [];
    for (let i = 1; i <= 20; i++) {
      const lv = $('len' + i).value.trim(), pv = $('planted' + i).value.trim();
      fieldError('len' + i, lv === '' || +lv > 0 ? '' : 'الطول أكبر من صفر أو فارغ.');
      fieldError('planted' + i, pv === '' || (Number.isInteger(+pv) && +pv >= 0) ? '' : 'عدد صحيح لا يقل عن صفر.');
      if (lv !== '') { lengths.push(+lv); planted.push(pv === '' ? 0 : +pv); fieldIdx.push(i); }
    }
    const rw = +$('ridgeWidth').value, fd = +$('feddanM2').value;
    renderLenInfo(lengths, fieldIdx, rw, fd);
    const nv = $('nominalFeddan').value.trim(), nominal = nv === '' ? null : +nv;
    fieldError('ridgeWidth', rw > 0 ? '' : 'عرض الجرة أكبر من صفر.');
    fieldError('feddanM2', fd > 0 ? '' : 'حجم الفدان أكبر من صفر.');
    fieldError('nominalFeddan', nominal == null || nominal > 0 ? '' : 'المساحة الاسمية أكبر من صفر.');
    try {
      const r = areaCalc({ lengths, ridgeWidthM: rw, feddanM2: fd, nominalFeddan: nominal,
        planted, plantedSide: $('plantedSide').value });
      const sideAr = r.plantedSide === 'center' ? 'ناحية السنتر' : 'ناحية الطرف';
      const wasOpen = !!(box.querySelector && box.querySelector('details.more-details') &&
        box.querySelector('details.more-details').open);
      /* الأساسي ظاهر: إجمالي الجرر والمساحة وسطر كل برج.
         الثانوي (بطاقات إضافية ومقارنة اسمية وطول الجرة والتراكمية والمزروعة/المتبقية)
         تحت «تفاصيل أكتر» يفتحها اللي محتاجها. */
      box.innerHTML =
        '<h2>النتيجة</h2><div class="cards">' +
        '<div class="card"><span>عدد الجرر الكلي</span><b>' + num(r.totalRidges, 0) + '</b></div>' +
        '<div class="card"><span>مساحة نصف الدائرة (فدان)</span><b>' + num(r.halfFeddan, 3) + '</b></div>' +
        '<div class="card"><span>مساحة نصف الدائرة (هكتار)</span><b>' + num(r.halfHa, 3) + '</b></div>' +
        '</div><div class="tablewrap"><table><thead><tr><th>البرج</th><th>الطول (م)</th>' +
        '<th>عدد الجرر</th><th>مساحة البرج (فدان)</th><th>مساحة البرج (هكتار)</th>' +
        '</tr></thead><tbody>' +
        r.rows.map(x => '<tr><td data-label="البرج">' + num(x.tower, 0) + '</td>' +
          '<td data-label="الطول (م)">' + num(x.lengthM, 2) + '</td>' +
          '<td data-label="عدد الجرر">' + num(x.ridges, 0) + '</td>' +
          '<td data-label="مساحة البرج (فدان)">' + num(x.areaFeddan, 3) + '</td>' +
          '<td data-label="مساحة البرج (هكتار)">' + num(x.areaHa, 3) + '</td></tr>').join('') +
        '</tbody></table></div>' +
        '<details class="more-details"' + (wasOpen ? ' open' : '') + '><summary>تفاصيل أكتر</summary>' +
        '<div class="cards">' +
        '<div class="card"><span>نصف القطر الفعلي (م)</span><b>' + num(r.radiusM, 2) + '</b></div>' +
        '<div class="card"><span>مساحة الدائرة الكاملة (فدان)</span><b>' + num(r.fullFeddan, 3) + '</b></div>' +
        '<div class="card"><span>مساحة الدائرة الكاملة (هكتار)</span><b>' + num(r.fullHa, 3) + '</b></div>' +
        (r.nominal ? '<div class="card"><span>نصف القطر الاسمي (م)</span><b>' + num(r.nominal.nominalRadiusM, 2) + '</b></div>' +
          '<div class="card"><span>فرق نصف القطر (م)</span><b>' + num(r.nominal.radiusDiffM, 2) + '</b></div>' +
          '<div class="card"><span>فرق المساحة عن الاسمية %</span><b>' + num(r.nominal.areaDiffPct, 2) + '</b></div>' : '') +
        '<div class="card"><span>جرر مزروعة (' + sideAr + ')</span><b>' + num(r.plantedRidges, 0) + '</b></div>' +
        '<div class="card"><span>مساحة مزروعة (فدان)</span><b>' + num(r.plantedFeddan, 3) + '</b></div>' +
        '<div class="card"><span>جرر متبقية</span><b>' + num(r.remainingRidges, 0) + '</b></div>' +
        '<div class="card"><span>مساحة متبقية (فدان)</span><b>' + num(r.remainingFeddan, 3) + '</b></div>' +
        '</div><div class="tablewrap"><table><thead><tr><th>البرج</th><th>من–إلى (م)</th>' +
        '<th>طول الجرة عند البداية (م)</th><th>طول الجرة عند النهاية (م)</th>' +
        '<th>المساحة التراكمية (فدان)</th><th>المساحة التراكمية (هكتار)</th>' +
        '<th>جرر مزروعة</th><th>مساحة مزروعة (فدان)</th><th>جرر متبقية</th>' +
        '<th>مساحة متبقية (فدان)</th></tr></thead><tbody>' +
        r.rows.map(x => '<tr><td data-label="البرج">' + num(x.tower, 0) + '</td>' +
          '<td data-label="من–إلى (م)">' + num(x.fromM, 1) + '–' + num(x.toM, 1) + '</td>' +
          '<td data-label="طول الجرة عند البداية (م)">' + num(x.ridgeLenStartM, 2) + '</td>' +
          '<td data-label="طول الجرة عند النهاية (م)">' + num(x.ridgeLenEndM, 2) + '</td>' +
          '<td data-label="المساحة التراكمية (فدان)">' + num(x.cumFeddan, 3) + '</td>' +
          '<td data-label="المساحة التراكمية (هكتار)">' + num(x.cumHa, 3) + '</td>' +
          '<td data-label="جرر مزروعة">' + num(x.plantedRidges, 0) + '</td>' +
          '<td data-label="مساحة مزروعة (فدان)">' + num(x.plantedFeddan, 3) + '</td>' +
          '<td data-label="جرر متبقية">' + num(x.remainingRidges, 0) + '</td>' +
          '<td data-label="مساحة متبقية (فدان)">' + num(x.remainingFeddan, 3) + '</td></tr>').join('') +
        '</tbody></table></div>' +
        '<p class="note">عدد جرر كل برج = طوله ÷ عرض الجرة مقربًا لأقرب صحيح، وآخر برج يأخذ الباقي. ' +
        'طول الجرة الطولي عند بداية البرج ونهايته = 2 × √(نصف القطر الكلي² − بعد الموضع عن السنتر²)، ' +
        'فيقصر ناحية الطرف ويصفر عند آخر نقطة. ' +
        'مساحة البرج شريحة الدائرة بين بدايته ونهايته على نصف الدائرة، والتراكمية مجموع الشرائح من السنتر. ' +
        'المقارنة الاسمية على الدائرة الكاملة: نصف القطر الاسمي = √(المساحة الاسمية × حجم الفدان ÷ π)، ' +
        'وفرق المساحة = الفعلية الكاملة ÷ الاسمية − 1. الجرر المزروعة تأخذ نسبتها من طول برجها ' +
        sideAr + '، فتختلف مساحتها باختلاف المكان.</p></details>';
    } catch (e) {
      box.innerHTML = '<p class="note">' + e.message + '</p>';
    }
  }

  /* الشاشة مختصرة والطباعة كاملة: افتح كل المطوي مؤقتًا قبل الطباعة
     (ومنها «تفاصيل أكتر») ثم أعد حالته كما كانت بعدها. */
  let printFolded = [];
  window.addEventListener('beforeprint', () => {
    if (printFolded.length) return;
    printFolded = Array.from(document.querySelectorAll('details:not([open])'));
    printFolded.forEach(d => { d.open = true; });
  });
  window.addEventListener('afterprint', () => {
    printFolded.forEach(d => { d.open = false; });
    printFolded = [];
  });
  document.addEventListener('DOMContentLoaded', () => {
    const ids = ['ridgeWidth', 'feddanM2', 'nominalFeddan', 'plantedSide'];
    for (let i = 1; i <= 20; i++) ids.push('len' + i, 'planted' + i);
    ids.forEach(id => { const el = $(id); if (el) el.addEventListener('input', renderArea); });
    renderArea();
  });
}
if (typeof module !== 'undefined') module.exports = { areaCalc, sliceAreaM2 };
