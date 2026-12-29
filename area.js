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
  if (!(ridgeWidthM > 0)) throw new Error('عرض الجرّة أكبر من صفر');
  if (!(feddanM2 > 0)) throw new Error('حجم الفدان أكبر من صفر');
  if (nominalFeddan != null && !(nominalFeddan > 0)) throw new Error('المساحة الاسمية أكبر من صفر');
  if (plantedSide !== 'center' && plantedSide !== 'tip')
    throw new Error('مكان الجور المزروعة ناحية السنتر أو الطرف');
  const R = lens.reduce((s, v) => s + v, 0);
  const totalRidges = Math.round(R / ridgeWidthM);
  const counts = lens.map((L, i) => i < lens.length - 1 ? Math.round(L / ridgeWidthM) : 0);
  counts[lens.length - 1] = totalRidges - counts.reduce((s, v) => s + v, 0);
  if (counts.some(v => v < 0)) throw new Error('عدد جور آخر برج سالب — راجع الأطوال وعرض الجرّة');
  let cum = 0, cumArea = 0;
  const rows = lens.map((L, i) => {
    const a = cum; cum += L; const b = cum;
    const areaM2 = sliceAreaM2(R, a, b); cumArea += areaM2;
    const p = planted[i] == null || planted[i] === '' ? 0 : planted[i];
    if (!Number.isInteger(p) || p < 0 || p > counts[i])
      throw new Error('الجور المزروعة في برج ' + (i + 1) + ' عدد صحيح بين صفر و' + counts[i]);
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
      e.innerHTML = 'الجور: ' + num(x.ridges, 0) +
        ' · المساحة: ' + num(x.areaFeddan, 3) + ' فدان (' + num(x.areaHa, 3) + ' هكتار)';
    });
  }
  function towerCount() {
    const el = $('towerCount');
    const n = el ? Math.round(+el.value) : 20;
    return isFinite(n) ? Math.min(20, Math.max(1, n)) : 6;
  }
  function applyTowerCount() {
    const n = towerCount();
    fieldError('towerCount', n >= 1 && n <= 20 ? '' : 'عدد الأبراج بين 1 و20.');
    for (let i = 1; i <= 20; i++) {
      ['len' + i, 'planted' + i].forEach(id => {
        const el = $(id); if (el && el.closest) el.closest('.field').hidden = i > n;
      });
    }
    return n;
  }
  function renderArea() {
    const box = $('areaResult'); if (!box) return;
    const nTowers = applyTowerCount();
    const lengths = [], planted = [], fieldIdx = [];
    for (let i = 1; i <= nTowers; i++) {
      const lv = $('len' + i).value.trim(), pv = $('planted' + i).value.trim();
      fieldError('len' + i, lv === '' || +lv > 0 ? '' : 'الطول أكبر من صفر أو فارغ.');
      fieldError('planted' + i, pv === '' || (Number.isInteger(+pv) && +pv >= 0) ? '' : 'عدد صحيح لا يقل عن صفر.');
      if (lv !== '') { lengths.push(+lv); planted.push(pv === '' ? 0 : +pv); fieldIdx.push(i); }
    }
    const rw = +$('ridgeWidth').value, fd = +$('feddanM2').value;
    renderLenInfo(lengths, fieldIdx, rw, fd);
    const nv = $('nominalFeddan').value.trim(), nominal = nv === '' ? null : +nv;
    fieldError('ridgeWidth', rw > 0 ? '' : 'عرض الجرّة أكبر من صفر.');
    fieldError('feddanM2', fd > 0 ? '' : 'حجم الفدان أكبر من صفر.');
    fieldError('nominalFeddan', nominal == null || nominal > 0 ? '' : 'المساحة الاسمية أكبر من صفر.');
    try {
      const r = areaCalc({ lengths, ridgeWidthM: rw, feddanM2: fd, nominalFeddan: nominal,
        planted, plantedSide: $('plantedSide').value });
      const sideAr = r.plantedSide === 'center' ? 'ناحية السنتر' : 'ناحية الطرف';
      /* كل نتيجة بعلامة اختيار لوحدها، ويعرض اختياراته فقط */
      let chosen = ['totalRidges', 'halfFeddan', 'halfHa', 'towerTable'];
      try { const v = JSON.parse(localStorage.getItem('sayl-area-results-v1') || '{}');
        if (Array.isArray(v)) chosen = v; } catch (e) {}
      document.querySelectorAll('[data-area-result]').forEach(cb => {
        cb.checked = chosen.includes(cb.dataset.areaResult);
      });
      const has = id => chosen.includes(id);
      const showDetail = has('towerTable'), showNominal = has('nominalRadius');
      const top = $('areaTotalTop');
      if (top) {
        const parts = [];
        if (has('totalRidges')) parts.push(num(r.totalRidges, 0) + ' جرّة');
        if (has('halfFeddan')) parts.push(num(r.halfFeddan, 3) + ' فدان نصف دائرة');
        if (has('halfHa')) parts.push(num(r.halfHa, 3) + ' هكتار');
        if (has('radius')) parts.push('نصف قطر ' + num(r.radiusM, 1) + ' م');
        top.innerHTML = parts.length ? 'الإجمالي: ' + parts.join(' · ') : '';
        top.hidden = !parts.length;
      }
      /* إجمالي ثابت فوق، وكل نتيجة بعلامة اختيار لوحدها */
      const card = (id, label, val) => has(id)
        ? '<div class="card"><span>' + label + '</span><b>' + val + '</b></div>' : '';
      const cards = [
        card('totalRidges', 'عدد الجور', num(r.totalRidges, 0)),
        card('halfFeddan', 'مساحة نصف الدائرة (فدان)', num(r.halfFeddan, 3)),
        card('halfHa', 'مساحة نصف الدائرة (هكتار)', num(r.halfHa, 3)),
        card('fullFeddan', 'مساحة العجلة (فدان)', num(r.fullFeddan, 3)),
        card('fullHa', 'مساحة العجلة (هكتار)', num(r.fullHa, 3)),
        card('radius', 'نصف القطر الفعلي (م)', num(r.radiusM, 2)),
        r.nominal ? card('nominalRadius', 'نصف القطر الاسمي (م)', num(r.nominal.nominalRadiusM, 2)) : '',
        r.nominal ? card('radiusDiff', 'فرق نصف القطر (م)', num(r.nominal.radiusDiffM, 2)) : '',
        r.nominal ? card('areaDiff', 'فرق المساحة عن الاسمية %', num(r.nominal.areaDiffPct, 2)) : '',
        card('plantedRidges', 'عدد الجور المزروعة (' + sideAr + ')', num(r.plantedRidges, 0)),
        card('plantedArea', 'مساحة المزروعة (فدان)', num(r.plantedFeddan, 3)),
        card('remainingRidges', 'عدد الجور المتبقية', num(r.remainingRidges, 0)),
        card('remainingArea', 'مساحة المتبقية (فدان)', num(r.remainingFeddan, 3)),
      ].join('');
      const towerTable = has('towerTable')
        ? '<div class="tablewrap"><table><thead><tr><th>البرج</th><th>الطول (م)</th>' +
          '<th>عدد الجور</th><th>مساحة البرج (فدان)</th><th>مساحة البرج (هكتار)</th></tr></thead><tbody>' +
          r.rows.map(x => '<tr><td data-label="البرج">' + num(x.tower, 0) + '</td>' +
            '<td data-label="الطول (م)">' + num(x.lengthM, 2) + '</td>' +
            '<td data-label="عدد الجور">' + num(x.ridges, 0) + '</td>' +
            '<td data-label="مساحة البرج (فدان)">' + num(x.areaFeddan, 3) + '</td>' +
            '<td data-label="مساحة البرج (هكتار)">' + num(x.areaHa, 3) + '</td></tr>').join('') +
          '</tbody></table></div>' : '';
      const detailTable = has('towerDetail')
        ? '<div class="tablewrap"><table><thead><tr><th>البرج</th><th>من–إلى (م)</th>' +
          '<th>طول الجرّة عند البداية (م)</th><th>طول الجرّة عند النهاية (م)</th>' +
          '<th>المساحة التراكمية (فدان)</th><th>المساحة التراكمية (هكتار)</th>' +
          '<th>عدد الجور المزروعة</th><th>مساحة المزروعة (فدان)</th><th>عدد الجور المتبقية</th>' +
          '<th>مساحة المتبقية (فدان)</th></tr></thead><tbody>' +
          r.rows.map(x => '<tr><td data-label="البرج">' + num(x.tower, 0) + '</td>' +
            '<td data-label="من–إلى (م)">' + num(x.fromM, 1) + '–' + num(x.toM, 1) + '</td>' +
            '<td data-label="طول الجرّة عند البداية (م)">' + num(x.ridgeLenStartM, 2) + '</td>' +
            '<td data-label="طول الجرّة عند النهاية (م)">' + num(x.ridgeLenEndM, 2) + '</td>' +
            '<td data-label="المساحة التراكمية (فدان)">' + num(x.cumFeddan, 3) + '</td>' +
            '<td data-label="المساحة التراكمية (هكتار)">' + num(x.cumHa, 3) + '</td>' +
            '<td data-label="عدد الجور المزروعة">' + num(x.plantedRidges, 0) + '</td>' +
            '<td data-label="مساحة المزروعة (فدان)">' + num(x.plantedFeddan, 3) + '</td>' +
            '<td data-label="عدد الجور المتبقية">' + num(x.remainingRidges, 0) + '</td>' +
            '<td data-label="مساحة المتبقية (فدان)">' + num(x.remainingFeddan, 3) + '</td></tr>').join('') +
          '</tbody></table></div>' +
          '<p class="note">عدد جور كل برج = طوله ÷ عرض الجرّة مقربًا لأقرب صحيح، وآخر برج يأخذ الباقي. ' +
          'طول الجرّة الطولي عند بداية البرج ونهايته = 2 × √(نصف القطر الكلي² − بعد الموضع عن السنتر²). ' +
          'مساحة البرج شريحة الدائرة بين بدايته ونهايته على نصف الدائرة، والتراكمية مجموع الشرائح من السنتر. ' +
          'المقارنة الاسمية على مساحة العجلة، والجور المزروعة تأخذ نسبتها من طول برجها ' + sideAr + '.</p>'
        : '';
      box.innerHTML = '<h2>النتيجة</h2>' +
        (cards ? '<div class="cards">' + cards + '</div>' : '') + towerTable + detailTable;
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
    const ids = ['towerCount', 'ridgeWidth', 'feddanM2', 'nominalFeddan', 'plantedSide'];
    document.querySelectorAll('[data-area-result]').forEach(cb =>
      cb.addEventListener('change', () => {
        const v = [...document.querySelectorAll('[data-area-result]:checked')]
          .map(x => x.dataset.areaResult);
        try { localStorage.setItem('sayl-area-results-v1', JSON.stringify(v)); } catch (e) {}
        renderArea();
      }));
    for (let i = 1; i <= 20; i++) ids.push('len' + i, 'planted' + i);
    ids.forEach(id => { const el = $(id); if (el) el.addEventListener('input', renderArea); });
    renderArea();
  });
}
if (typeof module !== 'undefined') module.exports = { areaCalc, sliceAreaM2 };
