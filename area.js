'use strict';
/* حاسبة المساحات وعدد الجرر — مرجعها الرسمي ملف «معادلة_بيرو_099_مصححة».
   أطوال الأبراج من فوق لتحت: برج 1 ناحية السنتر وآخر برج عند الطرف.
   مساحة البرج شريحة الدائرة بين بعدَي بدايته ونهايته عن السنتر على نصف الدائرة:
   ∫[a..b] 2√(R²−x²)dx — فبرج الطرف أقل مساحة ولو تساوى الطول. */
const AREA_MAX_TOWER_M = 2000; /* حد معلن: طول البرج الواحد لا يتجاوز 2000 م */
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
  const overIdx = lens.findIndex(v => v > AREA_MAX_TOWER_M);
  if (overIdx >= 0) throw new Error('طول برج ' + (overIdx + 1) + ' (' + lens[overIdx] +
    ' م) فوق الحد الأقصى لطول البرج الواحد ' + AREA_MAX_TOWER_M + ' م — قلله أو راجع الرقم.');
  if (!(ridgeWidthM > 0)) throw new Error('عرض الجرّة أكبر من صفر');
  if (!(feddanM2 > 0)) throw new Error('حجم الفدان أكبر من صفر');
  if (nominalFeddan != null && !(nominalFeddan > 0)) throw new Error('المساحة الاسمية أكبر من صفر');
  if (plantedSide !== 'center' && plantedSide !== 'tip')
    throw new Error('مكان الجرر المزروعة ناحية السنتر أو الطرف');
  const R = lens.reduce((s, v) => s + v, 0);
  const totalRidgesExact = R / ridgeWidthM;
  const totalRidges = Math.round(totalRidgesExact);
  const counts = lens.map((L, i) => i < lens.length - 1
    ? Math.round(Math.round(L / ridgeWidthM * 1e6) / 1e6) : 0);
  counts[lens.length - 1] = totalRidges - counts.reduce((s, v) => s + v, 0);
  if (counts.some(v => v < 0)) throw new Error('عدد جرر آخر برج سالب — راجع الأطوال وعرض الجرّة');
  let cum = 0, cumArea = 0, cumRidges = 0;
  const rows = lens.map((L, i) => {
    const a = cum; cum += L; const b = cum; cumRidges += counts[i];
    const areaM2 = sliceAreaM2(R, a, b); cumArea += areaM2;
    const plantedInput = planted[i] == null || planted[i] === '' ? null : planted[i];
    const p = plantedInput == null ? 0 : plantedInput;
    if (!Number.isInteger(p) || p < 0)
      throw new Error('الجرر المزروعة في برج ' + (i + 1) + ' عدد صحيح لا يقل عن صفر');
    /* بنفس شيت «مساحة الجرر»: عرض المزروعة = عددها × عرض الجرّة من ناحية
       السنتر أو الطرف، والفارغ = ماتزرعش. ولو العدد كل جرر البرج أو أكتر
       تتحسب مساحة البرج كاملة مع تنبيه عند الزيادة. */
    /* حارس سعة صريح: عرض الجرر المزروعة لا يتجاوز طول البرج،
       والزيادة خطأ يمنع اعتماد النتيجة لا قص صامت في الرسم أو الحساب. */
    if (plantedInput != null && p * ridgeWidthM > L + 1e-9)
      throw new Error('الجرر المزروعة في برج ' + (i + 1) + ' (' + p + ' × ' + ridgeWidthM +
        ' = ' + +(p * ridgeWidthM).toFixed(3) + ' م) أكبر من طول البرج (' + L +
        ' م) — قلل عدد الجرر المزروعة، والنتيجة غير معتمدة لحد ما تتصلح.');
    const plantedWidthM = Math.min(L, p * ridgeWidthM);
    const plantedFromM = plantedInput == null ? null
      : p >= counts[i] || plantedSide === 'center' ? a : b - plantedWidthM;
    const plantedToM = plantedInput == null ? null
      : p >= counts[i] || plantedSide === 'tip' ? b : a + plantedWidthM;
    const plantedAreaM2 = plantedInput == null ? 0
      : p >= counts[i] ? areaM2 : sliceAreaM2(R, plantedFromM, plantedToM);
    return { tower: i + 1, lengthM: L, fromM: a, toM: b, ridgesExact: L / ridgeWidthM,
      ridges: counts[i], cumRidges, ridgeAreaFeddan: counts[i] ? areaM2 / feddanM2 / counts[i] : 0,
      /* طول الجرّة الطولي عند موضعها: وتر الدائرة 2√(R²−x²) */
      ridgeLenStartM: 2 * Math.sqrt(Math.max(0, R * R - a * a)),
      ridgeLenEndM: 2 * Math.sqrt(Math.max(0, R * R - b * b)),
      areaM2, areaFeddan: areaM2 / feddanM2, areaHa: areaM2 / 10000,
      cumAreaM2: cumArea, cumFeddan: cumArea / feddanM2, cumHa: cumArea / 10000,
      plantedInput, plantedRidges: p, plantedFromM, plantedToM,
      plantedPct: plantedInput == null ? null : counts[i] ? Math.min(1, p / counts[i]) * 100 : 0,
      plantedWarning: plantedInput != null && p > counts[i] ? '⚠ أكتر من جرر البرج' : '',
      plantedAreaM2, plantedFeddan: plantedAreaM2 / feddanM2,
      plantedHa: plantedAreaM2 / 10000,
      remainingRidges: Math.max(0, counts[i] - p), remainingAreaM2: areaM2 - plantedAreaM2,
      remainingFeddan: (areaM2 - plantedAreaM2) / feddanM2,
      remainingHa: (areaM2 - plantedAreaM2) / 10000 };
  });
  const halfM2 = 0.5 * Math.PI * R * R, fullM2 = Math.PI * R * R;
  rows.forEach(x => { x.sharePct = halfM2 ? x.areaM2 / halfM2 * 100 : 0; });
  const nominal = nominalFeddan == null ? null : (() => {
    const nominalRadiusM = Math.sqrt(nominalFeddan * feddanM2 / Math.PI);
    return { nominalFeddan, nominalRadiusM, radiusDiffM: R - nominalRadiusM,
      areaDiffPct: (fullM2 / feddanM2 / nominalFeddan - 1) * 100 };
  })();
  return { radiusM: R, ridgeWidthM, feddanM2, totalRidgesExact, totalRidges, rows,
    halfM2, halfFeddan: halfM2 / feddanM2, halfHa: halfM2 / 10000,
    fullM2, fullFeddan: fullM2 / feddanM2, fullHa: fullM2 / 10000,
    plantedSide, nominal,
    plantedRidges: rows.reduce((s, r) => s + r.plantedRidges, 0),
    plantedFeddan: rows.reduce((s, r) => s + r.plantedFeddan, 0),
    plantedHa: rows.reduce((s, r) => s + r.plantedHa, 0),
    remainingRidges: totalRidges - rows.reduce((s, r) => s + r.plantedRidges, 0),
    remainingFeddan: halfM2 / feddanM2 - rows.reduce((s, r) => s + r.plantedFeddan, 0),
    remainingHa: halfM2 / 10000 - rows.reduce((s, r) => s + r.plantedHa, 0) };
}




/* الرسم الدائري: نسبة حقيقية دائمًا، scale = 480 ÷ نصف القطر الكلي،
   بلا حد أدنى مصطنع لسمك الحلقة. الألوان Okabe-Ito بطلب محمد:
   مزروع أخضر #009E73، محدد #006B4F، غير مزروع #E6E8EB، حدود #475569، سنتر #263238. */
const AREA_CIRCLE_COLORS = { planted: '#009E73', selected: '#006B4F',
  unplanted: '#E6E8EB', border: '#475569', center: '#263238', nominal: '#8A8F98' };
function areaCircleGeometry(r, mode = 'half', displayWidthPx = 480, selectedTower = 0) {
  if (!r || !(r.radiusM > 0)) return null;
  const scale = 480 / r.radiusM;
  const pxPerUnit = (displayWidthPx > 0 ? displayWidthPx : 480) / 1000;
  const ridgePx = r.ridgeWidthM * scale * pxPerUnit;
  const rings = r.rows.map(x => {
    const thicknessPx = x.lengthM * scale * pxPerUnit;
    const midRadiusPx = (x.fromM + x.toM) / 2 * scale * pxPerUnit;
    const arcPx = midRadiusPx * (mode === 'full' ? Math.PI / 2 : Math.PI / 2);
    const labelPx = String(x.tower).length * 7.2 + 4;
    return { tower: x.tower, fromM: x.fromM, toM: x.toM, lengthM: x.lengthM,
      inner: x.fromM * scale, outer: x.toM * scale, thicknessPx, midRadiusPx,
      /* مرشح للرقم لو قوسه يتسع لخط 12px؛ الاختيار النهائي تحت بقاعدة تباعد */
      labelVisible: false, labelCandidate: arcPx >= labelPx,
      plantedRangeM: x.plantedInput == null || !x.plantedRidges ? null
        : [Math.max(x.fromM, Math.min(x.toM, x.plantedFromM)),
           Math.max(x.fromM, Math.min(x.toM, x.plantedToM))],
      row: x };
  });
  /* قاعدة أرقام بلا تداخل: كل الأرقام على زاوية واحدة، فلا يظهر رقم
     إلا لو بعده الشعاعي عن آخر رقم ظاهر ≥ 16px (خط 12 + فاصل 4).
     في 20 برجًا متساويًا تظهر الأرقام الزوجية بترتيب ثابت، ورقم البرج
     المحدد يظهر دائمًا ويحجب جيرانه داخل مسافة التباعد. */
  const LABEL_GAP_PX = 16;
  const selRing = rings.find(x => x.tower === selectedTower && x.labelCandidate);
  let lastLabelMidPx = -Infinity;
  for (const ring of rings) {
    if (!ring.labelCandidate) continue;
    if (selRing && ring !== selRing &&
        Math.abs(ring.midRadiusPx - selRing.midRadiusPx) < LABEL_GAP_PX) continue;
    if (ring === selRing || ring.midRadiusPx - lastLabelMidPx >= LABEL_GAP_PX) {
      ring.labelVisible = true; lastLabelMidPx = ring.midRadiusPx;
    }
  }
  const furrowRadiiM = [];
  for (const x of r.rows)
    for (let d = x.fromM + r.ridgeWidthM; d < x.toM - 1e-9; d += r.ridgeWidthM)
      furrowRadiiM.push(d);
  return { mode: mode === 'full' ? 'full' : 'half',
    /* نصف الدائرة تُقص على 520 فلا فراغ سفلي؛ العجلة مربعة كاملة */
    viewBox: mode === 'full' ? '0 0 1000 1000' : '0 0 1000 520',
    labelVisibleCount: rings.filter(x => x.labelVisible).length,
    scale, center: [500, 500],
    maxRadius: 480, rings, ridgePx, furrowsVisible: ridgePx >= 4,
    furrowRadiiM: furrowRadiiM.slice(0, 300), furrowTotal: furrowRadiiM.length,
    nominalRadiusUnits: r.nominal ? r.nominal.nominalRadiusM * scale : null };
}
function areaSectorPath(inner, outer, mode = 'half') {
  const c = 500, f = v => +v.toFixed(3);
  if (!(outer > 0)) return '';
  if (mode === 'full') {
    const circle = rad => 'M ' + f(c - rad) + ' ' + c + ' A ' + f(rad) + ' ' + f(rad) +
      ' 0 1 0 ' + f(c + rad) + ' ' + c + ' A ' + f(rad) + ' ' + f(rad) +
      ' 0 1 0 ' + f(c - rad) + ' ' + c + ' Z';
    return inner > 0 ? circle(outer) + ' ' + circle(inner) : circle(outer);
  }
  /* نصف دائرة: قوس 180° فوق خط القطر */
  if (!(inner > 0))
    return 'M ' + f(c - outer) + ' ' + c + ' A ' + f(outer) + ' ' + f(outer) +
      ' 0 0 1 ' + f(c + outer) + ' ' + c + ' Z';
  return 'M ' + f(c - outer) + ' ' + c + ' A ' + f(outer) + ' ' + f(outer) +
    ' 0 0 1 ' + f(c + outer) + ' ' + c + ' L ' + f(c + inner) + ' ' + c +
    ' A ' + f(inner) + ' ' + f(inner) + ' 0 0 0 ' + f(c - inner) + ' ' + c + ' Z';
}

/* حفظ الإعدادات ومشاركة رابط بالبيانات: حالة أرقام واختيارات بس،
   وتتنقى بقوائم بيضاء قبل ما تدخل أي خانة أو قالب. */
const AREA_RESULT_IDS = ['totalTop','sideWarning','radius','fullFeddan','fullHa','nominalRadius','radiusDiff','areaDiff',
  'totalRidgesExact','totalRidges','halfFeddan','halfHa','plantedRidges','plantedArea',
  'remainingRidges','remainingArea','sliceChart','circleChart','towerTable','plantedTable',
  'towerDetail','equation','tips'];
const AREA_CIRCLE_MODES = ['half','full','both','custom'];
const AREA_DEFAULTS = { towerCount: 6, ridgeWidth: '1.8', feddanM2: '4200', nominalFeddan: '71.4',
  plantedSide: 'center', circleMode: 'custom', lengths: ['56','54','54','54','54','54'], planted: [],
  resultsVersion: 5,
  /* مبدأ محمد: فلتر من أول النتيجة لتحت كله؛ الرسم ظاهر افتراضيًا والباقي مخفي لحد ما يعلّم عليه */
  results: ['circleChart'] };
function sanitizeAreaState(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const numStr = v => {
    const t = String(v == null ? '' : v).trim();
    return /^-?\d+(\.\d+)?$/.test(t) ? t : '';
  };
  const arr20 = v => Array.from({ length: 20 }, (_, i) => numStr(Array.isArray(v) ? v[i] : ''));
  const tc = Math.round(+raw.towerCount);
  /* إصدار 5: فلتر من أول النتيجة لتحت كله. اختيارات إصدار 4 تُحفظ كما هي
     (والإجمالي والتنبيه الجديدان غير مختارين)، وأي حالة أقدم تتصفّر للرسم فقط. */
  const results = (raw.resultsVersion === 4 || raw.resultsVersion === 5) && Array.isArray(raw.results)
    ? [...new Set(raw.results.filter(x => AREA_RESULT_IDS.includes(x)))]
    : AREA_DEFAULTS.results.slice();
  return { towerCount: isFinite(tc) ? Math.min(20, Math.max(1, tc)) : 6,
    ridgeWidth: numStr(raw.ridgeWidth), feddanM2: numStr(raw.feddanM2),
    nominalFeddan: numStr(raw.nominalFeddan),
    plantedSide: raw.plantedSide === 'tip' ? 'tip' : 'center',
    circleMode: AREA_CIRCLE_MODES.includes(raw.circleMode) ? raw.circleMode : 'custom',
    lengths: arr20(raw.lengths), planted: arr20(raw.planted),
    resultsVersion: 5, results };
}
function areaStateToHash(state) {
  return '#a=' + btoa(JSON.stringify(sanitizeAreaState(state)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function areaStateFromHash(hash) {
  try {
    if (!hash || !hash.startsWith('#a=')) return null;
    let b = hash.slice(3).replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    return sanitizeAreaState(JSON.parse(atob(b)));
  } catch (e) { return null; }
}

/* أمثلة جاهزة قابلة للتعديل، لا توصيات زراعية ثابتة */
const AREA_EXAMPLES = {
  potato6: { towerCount: 6, ridgeWidth: '1.8', feddanM2: '4200', nominalFeddan: '71.4',
    plantedSide: 'center', circleMode: 'custom', lengths: ['56','54','54','54','54','54'],
    planted: [], resultsVersion: 5, results: AREA_DEFAULTS.results.slice() },
  wheat8: { towerCount: 8, ridgeWidth: '1.8', feddanM2: '4200', nominalFeddan: '',
    plantedSide: 'center', circleMode: 'custom',
    lengths: ['54','54','54','54','54','54','54','54'], planted: [],
    resultsVersion: 5, results: AREA_DEFAULTS.results.slice() },
};
/* وصفة أطوال سريعة: 56, 54x5 أو أسطر/مسافات، بأرقام عربية أو إنجليزية */
function parseAreaLengthsText(text) {
  const norm = String(text == null ? '' : text)
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[×*]/g, 'x').replace(/،/g, ',');
  const tokens = norm.split(/[\s,;]+/).map(x => x.trim()).filter(Boolean);
  if (!tokens.length) throw new Error('اكتب طول برج واحد على الأقل، مثال: 56, 54x5');
  const lengths = [];
  for (const token of tokens) {
    const m = token.match(/^(\d+(?:\.\d+)?)(?:x(\d+))?$/i);
    if (!m) throw new Error('جزء غير مفهوم في الأطوال: «' + token + '» — اكتب رقمًا أو رقمًاxعدد، مثال 54x5.');
    const len = +m[1], repeat = m[2] ? +m[2] : 1;
    if (!(len > 0)) throw new Error('طول كل برج أكبر من صفر: «' + token + '».');
    if (len > AREA_MAX_TOWER_M) throw new Error('طول البرج «' + token + '» فوق الحد الأقصى لطول البرج الواحد ' +
      AREA_MAX_TOWER_M + ' م — قلله أو راجع الرقم.');
    if (!Number.isInteger(repeat) || repeat < 1) throw new Error('عدد التكرار صحيح موجب: «' + token + '».');
    for (let i = 0; i < repeat; i++) lengths.push(len);
    if (lengths.length > 20) throw new Error('أطوال الأبراج حتى 20 برجًا.');
  }
  return lengths;
}
function areaExportRows(r) {
  const head = ['المرحلة','الطول (م)','عدد الجرر (دقيق)','عدد الجرر (صحيح)',
    'الجرر الصحيحة التراكمي','من (م)','إلى (م)','المساحة التراكمية (فدان)',
    'مساحة المرحلة (فدان)','مساحة الجرّة (فدان)','طول الجرّة عند البداية (م)',
    'طول الجرّة عند النهاية (م)','مساحة المرحلة (هكتار)','نسبة المرحلة من نصف الدائرة %',
    'عدد الجرر المزروعة','مساحة المزروعة (فدان)','عدد الجرر المتبقية','مساحة المتبقية (فدان)'];
  const rows = r.rows.map(x => ['برج ' + x.tower, x.lengthM, +x.ridgesExact.toFixed(6), x.ridges,
    x.cumRidges, x.fromM, x.toM, +x.cumFeddan.toFixed(6), +x.areaFeddan.toFixed(6),
    +x.ridgeAreaFeddan.toFixed(6), +x.ridgeLenStartM.toFixed(6), +x.ridgeLenEndM.toFixed(6),
    +x.areaHa.toFixed(6), +x.sharePct.toFixed(4), x.plantedRidges,
    +x.plantedFeddan.toFixed(6), x.remainingRidges, +x.remainingFeddan.toFixed(6)]);
  rows.push(['الإجمالي', r.radiusM, +r.totalRidgesExact.toFixed(6), r.totalRidges,
    r.totalRidges, 0, r.radiusM, +r.halfFeddan.toFixed(6), +r.halfFeddan.toFixed(6),
    '', '', '', +r.halfHa.toFixed(6), 100, r.plantedRidges,
    +r.plantedFeddan.toFixed(6), r.remainingRidges, +r.remainingFeddan.toFixed(6)]);
  const plantedHead = ['البرج','عدد جرر البرج','الجرر المزروعة','من بعد (م)','إلى بعد (م)',
    'المساحة (فدان)','المساحة (هكتار)','نسبة المزروع من البرج %',
    'الجرر المتبقية في البرج','تنبيه'];
  const plantedRows = r.rows.map(x => x.plantedInput == null
    ? ['برج ' + x.tower, x.ridges, '', '', '', '', '', '', '', '']
    : ['برج ' + x.tower, x.ridges, x.plantedInput, +x.plantedFromM.toFixed(6),
      +x.plantedToM.toFixed(6), +x.plantedFeddan.toFixed(6), +x.plantedHa.toFixed(6),
      +x.plantedPct.toFixed(4), x.remainingRidges, x.plantedWarning]);
  plantedRows.push(['الإجمالي', r.totalRidges, r.plantedRidges, '', '',
    +r.plantedFeddan.toFixed(6), +r.plantedHa.toFixed(6), '', '', '']);
  plantedRows.push(['المتبقي من نصف الدائرة', '', r.remainingRidges, '', '',
    +r.remainingFeddan.toFixed(6), +r.remainingHa.toFixed(6), '', '', '']);
  return [head, ...rows, [], ['مساحة الجرر المزروعة في كل برج'], plantedHead, ...plantedRows];
}
function areaCsvText(r) {
  const cell = v => '"' + String(v).replace(/"/g, '""') + '"';
  return '\ufeff' + areaExportRows(r).map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
function areaExcelText(r) {
  const esc = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rows = areaExportRows(r).map((row, ri) => '<Row>' + row.map(v =>
    '<Cell><Data ss:Type="' + (ri && typeof v === 'number' ? 'Number' : 'String') + '">' +
    esc(v) + '</Data></Cell>').join('') + '</Row>').join('');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n' +
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" ' +
    'xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="المساحات">' +
    '<Table>' + rows + '</Table></Worksheet></Workbook>';
}
/* نقل الأطوال للشيت: عدد المواضع تقدير بداية على تباعد نحو 2 م،
   ويُعلن للمستخدم أن يراجعه على فعليات جهازه قبل الحساب/الشراء */
function areaToSheetState(rawState, record) {
  const st = sanitizeAreaState(rawState);
  const rawLens = (st ? st.lengths : []).slice(0, st ? st.towerCount : 0).map(Number);
  const overT = rawLens.findIndex(v => isFinite(v) && v > AREA_MAX_TOWER_M);
  if (overT >= 0) throw new Error('طول برج ' + (overT + 1) + ' (' + rawLens[overT] +
    ' م) فوق الحد الأقصى لطول البرج الواحد ' + AREA_MAX_TOWER_M + ' م — قلله قبل نقل الأطوال لتصميم الفواني.');
  const lengths = rawLens.filter(v => isFinite(v) && v > 0);
  if (!lengths.length) throw new Error('ادخل طول برج واحد على الأقل قبل نقل الأطوال لتصميم الفواني.');
  const out = { spanBoxes: lengths.map(len => ({ len, cnt: Math.max(1, Math.round(len / 2)),
      plugs: [], unequal: false, distances: null, distAuto: true, offset: '' })),
    views: ['summary', 'install'], results: ['sumLength','sumBase','sumForward','sumEnd','sumAvg','sumDepth','installSheet'] };
  if (record && record.name) { out.metaDevice = String(record.name); out.transferredFrom = String(record.name); }
  if (record && Number.isInteger(record.version)) out.version = record.version;
  return out;
}
function areaToSheetHash(rawState, record) {
  return '#d=' + btoa(unescape(encodeURIComponent(JSON.stringify(areaToSheetState(rawState, record)))))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  const num = (v, d) => '<bdi dir="ltr" class="num">' + v.toFixed(d) + '</bdi>';
  function fieldError(id, msg) {
    const e = $('err-' + id), el = $(id);
    if (e) { e.textContent = msg || ''; e.hidden = !msg; }
    if (el) el.classList.toggle('bad', !!msg);
  }
  /* نتيجة فورية تحت خانة كل طول: جرر ومساحة وطول جرّة البداية/النهاية،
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
  let towerCountError = '', lastAreaResult = null;
  function towerCount() {
    const el = $('towerCount'), raw = el ? String(el.value).trim() : '';
    const v = +raw;
    towerCountError = raw === '' ? 'ادخل عدد الأبراج (من 1 لـ20).'
      : (!Number.isInteger(v) || v < 1 || v > 20)
        ? 'عدد الأبراج عدد صحيح بين 1 و20 — المدخل «' + raw + '» بره الحد، فاتعرضت خانات أقرب حد.'
        : '';
    return isFinite(v) ? Math.min(20, Math.max(1, Math.round(v))) : 6;
  }
  function applyTowerCount() {
    const n = towerCount();
    fieldError('towerCount', towerCountError);
    for (let i = 1; i <= 20; i++) {
      ['len' + i, 'planted' + i].forEach(id => {
        const el = $(id); if (el && el.closest) el.closest('.field').hidden = i > n;
      });
    }
    return n;
  }
  /* الرسم الدائري: تُبنى عناصره مرة واحدة، وكل تحديث لحظي يغيّر
     خصائص SVG المتأثرة فقط (d/fill/stroke/المواضع/الإخفاء) بلا إعادة بناء. */
  const SVGNS = 'http://www.w3.org/2000/svg';
  let circleEls = null, circleSelected = 1, circleLast = null;
  function buildAreaCircle() {
    const svg = $('areaCircleSvg'); if (!svg || circleEls) return;
    const mk = (tag, parent, attrs) => {
      const e = document.createElementNS(SVGNS, tag);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      parent.appendChild(e); return e;
    };
    const rings = [], planted = [], hatch = [], labels = [], furrows = [], altRows = [];
    for (let i = 0; i < 20; i++) {
      const ringEl = mk('path', $('areaCircleRings'), { 'class': 'area-ring', 'data-tower': i + 1,
        fill: AREA_CIRCLE_COLORS.unplanted, stroke: AREA_CIRCLE_COLORS.border,
        'stroke-width': 2, 'vector-effect': 'non-scaling-stroke', tabindex: -1,
        role: 'button', 'fill-rule': 'evenodd' });
      ringEl.dataset.tower = i + 1; rings.push(ringEl);
      planted.push(mk('path', $('areaCirclePlanted'), { 'class': 'area-ring-planted',
        fill: AREA_CIRCLE_COLORS.planted, stroke: 'none', 'fill-rule': 'evenodd',
        'pointer-events': 'none' }));
      hatch.push(mk('path', $('areaCirclePlanted'), { 'class': 'area-ring-hatch',
        fill: 'url(#areaPlantedHatch)', stroke: 'none', 'fill-rule': 'evenodd',
        'pointer-events': 'none' }));
      const label = mk('text', $('areaCircleLabels'), { 'class': 'area-ring-label',
        'text-anchor': 'middle', 'dominant-baseline': 'middle', dir: 'ltr' });
      label.textContent = i + 1; labels.push(label);
      const tr = document.createElement('tr'), cells = [];
      for (let c = 0; c < 9; c++) { const td = document.createElement('td'); tr.appendChild(td); cells.push(td); }
      $('areaCircleAltBody').appendChild(tr); altRows.push({ tr, cells });
    }
    for (let i = 0; i < 300; i++)
      furrows.push(mk('path', $('areaCircleFurrows'), { 'class': 'area-furrow-line',
        fill: 'none', stroke: AREA_CIRCLE_COLORS.border, 'stroke-width': 1,
        'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }));
    circleEls = { svg, rings, planted, hatch, labels, furrows, altRows };
    const select = (tower, focus) => {
      circleSelected = tower;
      if (circleLast) updateAreaCircle(circleLast.r, circleLast.error);
      if (focus && circleEls.rings[tower - 1]) circleEls.rings[tower - 1].focus();
    };
    svg.addEventListener('click', e => {
      const t = e.target && e.target.dataset ? +e.target.dataset.tower : 0;
      if (t) select(t, false);
    });
    svg.addEventListener('keydown', e => {
      const t = e.target && e.target.dataset ? +e.target.dataset.tower : 0;
      if (!t || !circleLast || !circleLast.r) return;
      const n = circleLast.r.rows.length;
      if (e.key === 'ArrowUp') { e.preventDefault(); select(Math.min(n, t + 1), true); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); select(Math.max(1, t - 1), true); }
      else if (e.key === 'Home') { e.preventDefault(); select(1, true); }
      else if (e.key === 'End') { e.preventDefault(); select(n, true); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(t, false); }
      else if (e.key === 'Escape') { e.preventDefault(); circleSelected = 0;
        updateAreaCircle(circleLast.r, circleLast.error); }
    });
    const nominalToggle = $('areaNominalCompare');
    if (nominalToggle) nominalToggle.addEventListener('change', () => {
      if (circleLast) updateAreaCircle(circleLast.r, circleLast.error);
    });
    window.addEventListener('resize', () => {
      if (circleLast) updateAreaCircle(circleLast.r, circleLast.error);
    });
  }
  function circleModeNow(chosen) {
    const mode = $('areaCircleMode') ? $('areaCircleMode').value : 'custom';
    /* العجلة الكاملة صراحة فقط؛ «الاتنين» و«حسب العلامات» يرسمان نصف الدائرة
       الفعلية لجانب واحد حتى لا يوحي التظليل بزراعة الجانبين. */
    return mode === 'full' ? 'full' : 'half';
  }
  function updateAreaCircle(r, error) {
    buildAreaCircle();
    const section = $('areaCircleChart'); if (!section || !circleEls) return;
    const chosen = [...document.querySelectorAll('[data-area-result]:checked')]
      .map(cb => cb.dataset.areaResult);
    section.hidden = !chosen.includes('circleChart');
    circleLast = { r: r || null, error: error || '' };
    const mode = circleModeNow(chosen);
    const displayW = circleEls.svg.clientWidth || 480;
    if (r && circleSelected > r.rows.length) circleSelected = r.rows.length;
    const g = areaCircleGeometry(r, mode, displayW, circleSelected);
    circleEls.svg.setAttribute('viewBox',
      mode === 'full' ? '0 0 1000 1000' : '0 0 1000 520');
    const centerLabel = $('areaCircleCenterLabel');
    if (centerLabel) {
      /* في نصف الدائرة الاسم بجانب نقطة السنتر داخل قص 520 */
      centerLabel.setAttribute('x', mode === 'full' ? 500 : 522);
      centerLabel.setAttribute('y', mode === 'full' ? 548 : 516);
      centerLabel.setAttribute('text-anchor', mode === 'full' ? 'middle' : 'start');
      centerLabel.setAttribute('font-size', mode === 'full' ? 30 : 26);
      centerLabel.setAttribute('direction', 'ltr');
    }
    const sideAr = r && r.plantedSide === 'tip' ? 'ناحية الطرف' : 'ناحية السنتر';
    const msg = $('areaCircleMessage');
    if (!g) {
      circleEls.rings.forEach((e, i) => { e.setAttribute('hidden', ''); e.setAttribute('tabindex', -1);
        circleEls.planted[i].setAttribute('hidden', ''); circleEls.hatch[i].setAttribute('hidden', '');
        circleEls.labels[i].setAttribute('hidden', ''); circleEls.altRows[i].tr.hidden = true; });
      circleEls.furrows.forEach(e => e.setAttribute('hidden', ''));
      $('areaCircleNominal').setAttribute('hidden', '');
      $('areaCircleDiameter').toggleAttribute('hidden', mode === 'full');
      $('areaCircleSelectedArrow').setAttribute('hidden', '');
      if (msg) msg.textContent = error
        ? 'الرسم متوقف: ' + error
        : 'ادخل طول برج واحد على الأقل عشان يظهر الرسم الدائري.';
      ['areaCardTower','areaCardRange','areaCardLength','areaCardRidges','areaCardPlanted',
       'areaCardRemaining','areaCardArea','areaCardPlantedArea','areaCardSide']
        .forEach(id => { $(id).textContent = '—'; });
      $('areaCircleCardTitle').textContent = 'بيانات البرج المحدد';
      return;
    }
    const fontUnits = 12 * 1000 / displayW;
    g.rings.forEach((ring, i) => {
      const x = ring.row, base = circleEls.rings[i], sel = ring.tower === circleSelected;
      base.removeAttribute('hidden');
      base.setAttribute('d', areaSectorPath(ring.inner, ring.outer, mode));
      base.setAttribute('fill', AREA_CIRCLE_COLORS.unplanted);
      base.setAttribute('stroke', sel ? AREA_CIRCLE_COLORS.selected : AREA_CIRCLE_COLORS.border);
      base.setAttribute('stroke-width', sel ? 3 : 2);
      /* تفتيح باقي الحلقات وقت التحديد عشان المحددة الخضراء تبرز */
      base.setAttribute('opacity', sel || !circleSelected ? 1 : 0.35);
      base.setAttribute('tabindex', sel || (!circleSelected && i === 0) ? 0 : -1);
      base.setAttribute('aria-pressed', String(sel));
      base.setAttribute('aria-label', 'برج ' + x.tower + ': من ' + x.fromM.toFixed(2) +
        ' إلى ' + x.toM.toFixed(2) + ' متر، طوله ' + x.lengthM.toFixed(2) +
        ' متر، إجمالي الجرر ' + x.ridges + '، المزروعة ' +
        (x.plantedInput == null ? 'لا شيء (فارغ)' : x.plantedInput) +
        '، المتبقية ' + x.remainingRidges + '، مساحة البرج ' +
        x.areaFeddan.toFixed(3) + ' فدان، الزراعة ' + sideAr);
      const pr = ring.plantedRangeM;
      const pd = pr ? areaSectorPath(pr[0] * g.scale, pr[1] * g.scale, mode) : '';
      [circleEls.planted[i], circleEls.hatch[i]].forEach(e => {
        e.setAttribute('opacity', sel || !circleSelected ? 1 : 0.3);
        if (pd) { e.removeAttribute('hidden'); e.setAttribute('d', pd); }
        else e.setAttribute('hidden', '');
      });
      const label = circleEls.labels[i], ang = -Math.PI / 4,
        mid = (ring.inner + ring.outer) / 2;
      label.textContent = ring.tower;
      label.setAttribute('x', (500 + mid * Math.cos(ang)).toFixed(2));
      label.setAttribute('y', (500 + mid * Math.sin(ang)).toFixed(2));
      label.setAttribute('font-size', fontUnits.toFixed(2));
      label.setAttribute('opacity', sel || !circleSelected ? 1 : 0.45);
      label.toggleAttribute('hidden', !ring.labelVisible);
      const cells = circleEls.altRows[i].cells;
      circleEls.altRows[i].tr.hidden = false;
      [x.tower, x.fromM.toFixed(2), x.toM.toFixed(2), x.lengthM.toFixed(2), x.ridges,
       x.plantedInput == null ? 'فارغ' : x.plantedInput, x.remainingRidges,
       x.areaFeddan.toFixed(3), sideAr].forEach((v, c) => { cells[c].textContent = v; });
    });
    for (let i = g.rings.length; i < 20; i++) {
      circleEls.rings[i].setAttribute('hidden', '');
      circleEls.rings[i].setAttribute('tabindex', -1);
      circleEls.planted[i].setAttribute('hidden', '');
      circleEls.hatch[i].setAttribute('hidden', '');
      circleEls.labels[i].setAttribute('hidden', '');
      circleEls.altRows[i].tr.hidden = true;
    }
    circleEls.furrows.forEach((e, i) => {
      if (g.furrowsVisible && i < g.furrowRadiiM.length) {
        const rad = g.furrowRadiiM[i] * g.scale;
        e.removeAttribute('hidden');
        e.setAttribute('d', mode === 'full'
          ? areaSectorPath(rad, rad, 'full')
          : 'M ' + (500 - rad).toFixed(2) + ' 500 A ' + rad.toFixed(2) + ' ' +
            rad.toFixed(2) + ' 0 0 1 ' + (500 + rad).toFixed(2) + ' 500');
      } else e.setAttribute('hidden', '');
    });
    $('areaCircleDiameter').toggleAttribute('hidden', mode === 'full');
    /* مقارنة اسمية: ديسكتوب فقط ومقفولة افتراضيًا */
    const desktop = !window.matchMedia || matchMedia('(min-width: 900px)').matches;
    const compare = $('areaNominalCompare');
    const showNominal = desktop && compare && compare.checked && g.nominalRadiusUnits != null;
    const nominalEl = $('areaCircleNominal');
    if (showNominal) {
      const rad = g.nominalRadiusUnits;
      nominalEl.removeAttribute('hidden');
      nominalEl.setAttribute('d', mode === 'full' ? areaSectorPath(rad, rad, 'full')
        : 'M ' + (500 - rad).toFixed(2) + ' 500 A ' + rad.toFixed(2) + ' ' + rad.toFixed(2) +
          ' 0 0 1 ' + (500 + rad).toFixed(2) + ' 500 L ' + (500 - rad).toFixed(2) + ' 500');
    } else nominalEl.setAttribute('hidden', '');
    $('areaNominalLegend').hidden = !showNominal;
    const nominalNote = $('areaNominalNote');
    if (nominalNote) nominalNote.textContent = !desktop
      ? 'المقارنة بالمساحة الاسمية متاحة على الديسكتوب فقط.'
      : g.nominalRadiusUnits == null ? 'ادخل مساحة اسمية عشان تظهر المقارنة.'
      : showNominal && g.nominalRadiusUnits > 480
        ? 'نصف القطر المكافئ للاسمية أكبر من الفعلي، فالدائرة المتقطعة خارج حدود الرسم.'
        : showNominal ? 'الدائرة المتقطعة: نصف القطر المكافئ للمساحة الاسمية ' +
            r.nominal.nominalRadiusM.toFixed(2) + ' م مقابل الفعلي ' + r.radiusM.toFixed(2) + ' م.'
        : '';
    /* سهم عام ثابت عند السنتر + سهم على الحلقة المحددة بس */
    const dir = r.plantedSide === 'tip' ? -1 : 1, ang = -3 * Math.PI / 4;
    const pt = rad => [500 + rad * Math.cos(ang), 500 + rad * Math.sin(ang)];
    const general = $('areaCircleGeneralArrow');
    const [gx1, gy1] = pt(dir > 0 ? 22 : 72), [gx2, gy2] = pt(dir > 0 ? 72 : 22);
    general.setAttribute('x1', gx1.toFixed(2)); general.setAttribute('y1', gy1.toFixed(2));
    general.setAttribute('x2', gx2.toFixed(2)); general.setAttribute('y2', gy2.toFixed(2));
    $('areaDirectionOut').classList.toggle('active', dir > 0);
    $('areaDirectionIn').classList.toggle('active', dir < 0);
    const selRing = g.rings[circleSelected - 1], selArrow = $('areaCircleSelectedArrow');
    if (selRing) {
      const a = dir > 0 ? selRing.inner + 4 : selRing.outer - 4;
      const b = dir > 0 ? selRing.outer - 4 : selRing.inner + 4;
      const [x1, y1] = pt(Math.max(0, a)), [x2, y2] = pt(Math.max(0, b));
      selArrow.removeAttribute('hidden');
      selArrow.setAttribute('x1', x1.toFixed(2)); selArrow.setAttribute('y1', y1.toFixed(2));
      selArrow.setAttribute('x2', x2.toFixed(2)); selArrow.setAttribute('y2', y2.toFixed(2));
    } else selArrow.setAttribute('hidden', '');
    if (msg) msg.textContent = (mode === 'full' ? 'عجلة كاملة 360°' : 'نصف دائرة 180°') +
      ' · نصف القطر الفعلي ' + r.radiusM.toFixed(2) + ' م · الزراعة ' + sideAr +
      (g.furrowsVisible ? ' · خطوط الجرر ظاهرة (' + g.furrowRadiiM.length + ' خطًا)' : '') +
      (g.labelVisibleCount < g.rings.length
        ? ' · أرقام الأبراج الظاهرة ' + g.labelVisibleCount + ' من ' + g.rings.length +
          ' بتباعد ثابت بلا تداخل، والباقي في البطاقة والجدول'
        : '');
    const x = selRing ? selRing.row : null;
    $('areaCircleCardTitle').textContent = x ? 'بيانات برج ' + x.tower : 'بيانات البرج المحدد';
    $('areaCardTower').textContent = x ? x.tower : '—';
    $('areaCardRange').textContent = x ? x.fromM.toFixed(2) + '–' + x.toM.toFixed(2) : '—';
    $('areaCardLength').textContent = x ? x.lengthM.toFixed(2) : '—';
    $('areaCardRidges').textContent = x ? x.ridges : '—';
    $('areaCardPlanted').textContent = x ? (x.plantedInput == null ? 'فارغ = ماتزرعش' : x.plantedInput) : '—';
    $('areaCardRemaining').textContent = x ? x.remainingRidges : '—';
    $('areaCardArea').textContent = x ? x.areaFeddan.toFixed(3) + ' فدان (' + x.areaHa.toFixed(3) + ' هكتار)' : '—';
    $('areaCardPlantedArea').textContent = x ? x.plantedFeddan.toFixed(3) + ' فدان (' + x.plantedHa.toFixed(3) + ' هكتار)' : '—';
    $('areaCardSide').textContent = x ? sideAr : '—';
  }

  function updateAreaDetailFilter(chosen) {
    const list = chosen || [...document.querySelectorAll('[data-area-result]:checked')]
      .map(cb => cb.dataset.areaResult);
    const eq = $('areaEquation'), tips = $('areaTips'), status = $('areaFilterStatus');
    const sideWarning = $('areaSideWarning');
    if (sideWarning) sideWarning.hidden = !list.includes('sideWarning');
    if (eq) eq.hidden = !list.includes('equation');
    if (tips) tips.hidden = !list.includes('tips');
    if (status) status.textContent = list.length
      ? 'المعروض الآن: ' + list.length + ' من بنود النتيجة'
      : 'المعروض الآن: لا حاجة من النتيجة';
  }
  function renderArea() {
    const box = $('areaResult'); if (!box) return;
    const warnings = [];
    const nTowers = applyTowerCount();
    if (towerCountError) warnings.push(towerCountError);
    const lengths = [], planted = [], fieldIdx = [], rawLen = {}, rawPlanted = {};
    for (let i = 1; i <= nTowers; i++) {
      rawLen[i] = $('len' + i).value.trim(); rawPlanted[i] = $('planted' + i).value.trim();
    }
    const lastFilled = Math.max(0, ...Object.keys(rawLen).filter(i => rawLen[i] !== '').map(Number));
    for (let i = 1; i <= nTowers; i++) {
      const lv = rawLen[i], pv = rawPlanted[i];
      let lenErr = lv === '' || (isFinite(+lv) && +lv > 0 && +lv <= AREA_MAX_TOWER_M) ? ''
        : (isFinite(+lv) && +lv > AREA_MAX_TOWER_M)
          ? 'طول برج ' + i + ' (' + lv + ' م) فوق الحد الأقصى لطول البرج الواحد ' +
            AREA_MAX_TOWER_M + ' م — قلله أو راجع الرقم، ومش هيتحسب لحد ما يتصلح.'
          : 'طول برج ' + i + ' لازم أكبر من صفر (المدخل «' + lv + '») أو يفضل فارغ.';
      if (lv === '' && i < lastFilled) {
        lenErr = 'برج ' + i + ' فارغ وبعده أطوال مدخلة — اتحسبت الأطوال المدخلة بس واترقمت من فوق، راجع الترتيب.';
        warnings.push(lenErr);
      }
      if (lenErr && lv !== '') warnings.push(lenErr);
      fieldError('len' + i, lenErr);
      let pErr = pv === '' || (Number.isInteger(+pv) && +pv >= 0) ? ''
        : 'الجرر المزروعة في برج ' + i + ' عدد صحيح لا يقل عن صفر.';
      if (pv !== '' && lv === '') {
        pErr = 'في جرر مزروعة لبرج ' + i + ' من غير طول برج — مش هتتحسب لحد ما تدخل طوله.';
        warnings.push(pErr);
      } else if (pErr) warnings.push(pErr);
      fieldError('planted' + i, pErr);
      if (lv !== '' && isFinite(+lv) && +lv > 0 && +lv <= AREA_MAX_TOWER_M) {
        lengths.push(+lv); planted.push(pv === '' ? null : +pv); fieldIdx.push(i);
      }
    }
    const rw = +$('ridgeWidth').value, fd = +$('feddanM2').value;
    renderLenInfo(lengths, fieldIdx, rw, fd);
    const nv = $('nominalFeddan').value.trim(), nominal = nv === '' ? null : +nv;
    const rwErr = isFinite(rw) && rw > 0 ? '' : 'عرض الجرّة أكبر من صفر.';
    const fdErr = isFinite(fd) && fd > 0 ? '' : 'حجم الفدان أكبر من صفر.';
    const nomErr = nominal == null || (isFinite(nominal) && nominal > 0) ? '' : 'المساحة الاسمية أكبر من صفر.';
    fieldError('ridgeWidth', rwErr); fieldError('feddanM2', fdErr);
    fieldError('nominalFeddan', nomErr);
    [rwErr, fdErr, nomErr].forEach(e => { if (e) warnings.push(e); });
    for (let i = 1; i <= nTowers; i++) {
      const pv = rawPlanted[i], lv = rawLen[i];
      if (pv !== '' && lv !== '' && isFinite(rw) && rw > 0 &&
          Number.isInteger(+pv) && +pv * rw > +lv + 1e-9) {
        const msg = 'الجرر المزروعة في برج ' + i + ' (' + pv + ' × ' + rw + ' = ' +
          +(+pv * rw).toFixed(3) + ' م) أكبر من طول البرج (' + lv +
          ' م) — قلل عدد الجرر المزروعة، والنتيجة غير معتمدة لحد ما تتصلح.';
        fieldError('planted' + i, msg); warnings.push(msg);
      }
    }
    /* تأكيد بصري لكل قيمة جرر مزروعة اتسجلت، وخطأ محدد لو عدت جرر برجها */
    let ridgesByField = {};
    try {
      areaCalc({ lengths, ridgeWidthM: rw, feddanM2: fd })
        .rows.forEach((x, k) => { ridgesByField[fieldIdx[k]] = x.ridges; });
    } catch (e) {}
    for (let i = 1; i <= 20; i++) {
      const ok = $('plantedOk' + i), el = $('planted' + i), pv = rawPlanted[i] || '';
      if (!ok || !el) continue;
      const over = pv !== '' && ridgesByField[i] != null && Number.isInteger(+pv) && +pv > ridgesByField[i];
      if (over) {
        const msg = 'الجرر المزروعة في برج ' + i + ' (' + pv + ') أكتر من جرر البرج كلها (' +
          ridgesByField[i] + ') — قللها.';
        fieldError('planted' + i, msg); warnings.push(msg);
      }
      const recorded = pv !== '' && rawLen[i] && +rawLen[i] > 0 && +rawLen[i] <= AREA_MAX_TOWER_M &&
        Number.isInteger(+pv) && +pv >= 0 && !over && !(isFinite(rw) && +pv * rw > +rawLen[i] + 1e-9);
      ok.hidden = !recorded;
      ok.textContent = recorded ? '✓ اتسجلت: ' + pv + ' جرّة مزروعة في برج ' + i +
        (ridgesByField[i] != null ? ' من ' + ridgesByField[i] : '') : '';
      el.classList.toggle('saved', !!recorded);
    }
    const warnBox = $('areaWarnings');
    if (warnBox) {
      warnBox.hidden = !warnings.length;
      warnBox.textContent = warnings.length ? 'تنبيهات: ' + warnings.join(' · ') : '';
    }
    try {
      const r = areaCalc({ lengths, ridgeWidthM: rw, feddanM2: fd, nominalFeddan: nominal,
        planted, plantedSide: $('plantedSide').value });
      const sideAr = r.plantedSide === 'center' ? 'ناحية السنتر' : 'ناحية الطرف';
      /* كل نتيجة بعلامة اختيار لوحدها، ويعرض اختياراته فقط */
      const chosen = [...document.querySelectorAll('[data-area-result]:checked')]
        .map(cb => cb.dataset.areaResult);
      const has = id => chosen.includes(id);
      updateAreaDetailFilter(chosen);
      const showDetail = has('towerTable'), showNominal = has('nominalRadius');
      const top = $('areaTotalTop');
      if (top) {
        const parts = [];
        if (has('radius')) parts.push('نصف قطر ' + num(r.radiusM, 1) + ' م');
        if (has('fullFeddan')) parts.push(num(r.fullFeddan, 3) + ' فدان دائرة فعلية');
        if (has('fullHa')) parts.push(num(r.fullHa, 3) + ' هكتار');
        if (has('totalRidgesExact')) parts.push(num(r.totalRidgesExact, 3) + ' جرّة دقيق');
        if (has('totalRidges')) parts.push(num(r.totalRidges, 0) + ' جرّة');
        if (has('halfFeddan')) parts.push(num(r.halfFeddan, 3) + ' فدان نصف دائرة');
        if (has('halfHa')) parts.push(num(r.halfHa, 3) + ' هكتار');
        top.innerHTML = parts.length ? 'الإجمالي: ' + parts.join(' · ') : '';
        top.hidden = !has('totalTop') || !parts.length;
      }
      /* إجمالي ثابت فوق، وكل نتيجة بعلامة اختيار لوحدها */
      const card = (id, label, val) => has(id)
        ? '<div class="card"><span>' + label + '</span><b>' + val + '</b></div>' : '';
      const cards = [
        card('radius', 'نصف القطر الفعلي (م) = مجموع الأطوال', num(r.radiusM, 2)),
        card('fullFeddan', 'مساحة الدائرة الفعلية — مساحة العجلة (فدان)', num(r.fullFeddan, 3)),
        card('fullHa', 'مساحة الدائرة الفعلية — مساحة العجلة (هكتار)', num(r.fullHa, 3)),
        r.nominal ? card('nominalRadius', 'نصف القطر من المساحة الاسمية (م)', num(r.nominal.nominalRadiusM, 2)) : '',
        r.nominal ? card('radiusDiff', 'الفرق: الفعلي − الاسمي (م)', num(r.nominal.radiusDiffM, 2)) : '',
        r.nominal ? card('areaDiff', 'الفرق في المساحة عن الاسمية (%)', num(r.nominal.areaDiffPct, 2)) : '',
        card('totalRidgesExact', 'إجمالي عدد الجرر على نصف الدائرة (حساب دقيق)', num(r.totalRidgesExact, 3)),
        card('totalRidges', 'إجمالي عدد الجرر (مقرّب لأقرب رقم صحيح)', num(r.totalRidges, 0)),
        card('halfFeddan', 'مساحة نصف الدائرة (فدان)', num(r.halfFeddan, 3)),
        card('halfHa', 'مساحة نصف الدائرة (هكتار)', num(r.halfHa, 3)),
        card('plantedRidges', 'عدد الجرر المزروعة (' + sideAr + ')', num(r.plantedRidges, 0)),
        card('plantedArea', 'مساحة المزروعة (فدان)', num(r.plantedFeddan, 3)),
        card('remainingRidges', 'عدد الجرر المتبقية', num(r.remainingRidges, 0)),
        card('remainingArea', 'مساحة المتبقية (فدان)', num(r.remainingFeddan, 3)),
      ].join('');
      const maxSlice = Math.max(...r.rows.map(x => x.areaFeddan), 0.000001);
      const sliceChart = has('sliceChart')
        ? '<div class="slice-chart" role="img" aria-label="رسم شرائح مساحة الأبراج: برج 1 ' +
          r.rows[0].areaFeddan.toFixed(3) + ' فدان وآخر برج ' +
          r.rows[r.rows.length - 1].areaFeddan.toFixed(3) + ' فدان">' +
          '<h3>شرائح المساحة — القريب من السنتر أكبر من الطرف</h3>' +
          r.rows.map(x => '<div class="slice-row"><span class="slice-label">برج ' + num(x.tower, 0) +
            '</span><span class="slice-track"><span class="slice-bar" style="width:' +
            Math.max(2, x.areaFeddan / maxSlice * 100).toFixed(1) + '%"></span></span>' +
            '<span class="slice-value">' + num(x.areaFeddan, 3) + ' فدان · ' +
            num(x.sharePct, 1) + '%</span></div>').join('') + '</div>' : '';
      const towerTable = has('towerTable')
        ? '<h3>توزيع الجرر والمساحة على الأبراج</h3><div class="tablewrap"><table><thead><tr><th>المرحلة</th><th>الطول (م)</th>' +
          '<th>عدد الجرر (دقيق)</th><th>عدد الجرر (صحيح)</th><th>الجرر الصحيحة التراكمي</th>' +
          '<th>من (م)</th><th>إلى (م)</th><th>المساحة التراكمية (فدان)</th>' +
          '<th>مساحة المرحلة (فدان)</th><th>مساحة الجرّة (فدان)</th>' +
          '<th>طول الجرّة عند البداية (م)</th><th>طول الجرّة عند النهاية (م)</th></tr></thead><tbody>' +
          r.rows.map(x => '<tr><td data-label="المرحلة">برج ' + num(x.tower, 0) + '</td>' +
            '<td data-label="الطول (م)">' + num(x.lengthM, 2) + '</td>' +
            '<td data-label="عدد الجرر (دقيق)">' + num(x.ridgesExact, 3) + '</td>' +
            '<td data-label="عدد الجرر (صحيح)">' + num(x.ridges, 0) + '</td>' +
            '<td data-label="الجرر الصحيحة التراكمي">' + num(x.cumRidges, 0) + '</td>' +
            '<td data-label="من (م)">' + num(x.fromM, 2) + '</td>' +
            '<td data-label="إلى (م)">' + num(x.toM, 2) + '</td>' +
            '<td data-label="المساحة التراكمية (فدان)">' + num(x.cumFeddan, 3) + '</td>' +
            '<td data-label="مساحة المرحلة (فدان)">' + num(x.areaFeddan, 3) + '</td>' +
            '<td data-label="مساحة الجرّة (فدان)">' + num(x.ridgeAreaFeddan, 3) + '</td>' +
            '<td data-label="طول الجرّة عند البداية (م)">' + num(x.ridgeLenStartM, 2) + '</td>' +
            '<td data-label="طول الجرّة عند النهاية (م)">' + num(x.ridgeLenEndM, 2) + '</td></tr>').join('') +
          '<tr><td data-label="المرحلة">الإجمالي</td><td data-label="الطول (م)">' + num(r.radiusM, 2) +
          '</td><td data-label="عدد الجرر (دقيق)">' + num(r.totalRidgesExact, 3) +
          '</td><td data-label="عدد الجرر (صحيح)">' + num(r.totalRidges, 0) +
          '</td><td data-label="الجرر الصحيحة التراكمي">—</td><td data-label="من (م)">—</td>' +
          '<td data-label="إلى (م)">—</td><td data-label="المساحة التراكمية (فدان)">—</td>' +
          '<td data-label="مساحة المرحلة (فدان)">' + num(r.halfFeddan, 3) +
          '</td><td data-label="مساحة الجرّة (فدان)">—</td>' +
          '<td data-label="طول الجرّة عند البداية (م)">—</td>' +
          '<td data-label="طول الجرّة عند النهاية (م)">—</td></tr>' +
          '</tbody></table></div>' : '';
      const plantedTable = has('plantedTable')
        ? '<h3>مساحة الجرر المزروعة في كل برج</h3><div class="tablewrap"><table><thead><tr>' +
          '<th>البرج</th><th>عدد جرر البرج</th><th>الجرر المزروعة</th><th>من بعد (م)</th>' +
          '<th>إلى بعد (م)</th><th>المساحة (فدان)</th><th>المساحة (هكتار)</th>' +
          '<th>نسبة المزروع من البرج %</th><th>الجرر المتبقية في البرج</th><th>تنبيه</th>' +
          '</tr></thead><tbody>' +
          r.rows.map(x => x.plantedInput == null
            ? '<tr><td data-label="البرج">برج ' + num(x.tower, 0) + '</td>' +
              '<td data-label="عدد جرر البرج">' + num(x.ridges, 0) + '</td>' +
              '<td data-label="الجرر المزروعة">—</td><td data-label="من بعد (م)">—</td>' +
              '<td data-label="إلى بعد (م)">—</td><td data-label="المساحة (فدان)">—</td>' +
              '<td data-label="المساحة (هكتار)">—</td>' +
              '<td data-label="نسبة المزروع من البرج %">—</td>' +
              '<td data-label="الجرر المتبقية في البرج">—</td><td data-label="تنبيه"></td></tr>'
            : '<tr><td data-label="البرج">برج ' + num(x.tower, 0) + '</td>' +
              '<td data-label="عدد جرر البرج">' + num(x.ridges, 0) + '</td>' +
              '<td data-label="الجرر المزروعة">' + num(x.plantedInput, 0) + '</td>' +
              '<td data-label="من بعد (م)">' + num(x.plantedFromM, 2) + '</td>' +
              '<td data-label="إلى بعد (م)">' + num(x.plantedToM, 2) + '</td>' +
              '<td data-label="المساحة (فدان)">' + num(x.plantedFeddan, 3) + '</td>' +
              '<td data-label="المساحة (هكتار)">' + num(x.plantedHa, 3) + '</td>' +
              '<td data-label="نسبة المزروع من البرج %">' + num(x.plantedPct, 2) + '</td>' +
              '<td data-label="الجرر المتبقية في البرج">' + num(x.remainingRidges, 0) + '</td>' +
              '<td data-label="تنبيه">' + x.plantedWarning + '</td></tr>').join('') +
          '<tr><td data-label="البرج">الإجمالي</td>' +
          '<td data-label="عدد جرر البرج">' + num(r.totalRidges, 0) + '</td>' +
          '<td data-label="الجرر المزروعة">' + num(r.plantedRidges, 0) + '</td>' +
          '<td data-label="من بعد (م)">—</td><td data-label="إلى بعد (م)">—</td>' +
          '<td data-label="المساحة (فدان)">' + num(r.plantedFeddan, 3) + '</td>' +
          '<td data-label="المساحة (هكتار)">' + num(r.plantedHa, 3) + '</td>' +
          '<td data-label="نسبة المزروع من البرج %">—</td>' +
          '<td data-label="الجرر المتبقية في البرج">—</td><td data-label="تنبيه"></td></tr>' +
          '</tbody></table></div>' +
          '<h3>المتبقي من نصف الدائرة</h3><div class="cards">' +
          '<div class="card"><span>مساحة نصف الدائرة (فدان)</span><b>' + num(r.halfFeddan, 3) + '</b></div>' +
          '<div class="card"><span>المساحة المتبقية (فدان)</span><b>' + num(r.remainingFeddan, 3) + '</b></div>' +
          '<div class="card"><span>المساحة المتبقية (هكتار)</span><b>' + num(r.remainingHa, 3) + '</b></div>' +
          '<div class="card"><span>الجرر المتبقية</span><b>' + num(r.remainingRidges, 0) + '</b></div></div>' +
          '<p class="note">اكتب عدد الجرر المزروعة في كل برج، وسيبه فاضي للبرج اللي ماتزرعش. ' +
          'لو الجرر المزروعة = كل جرر البرج بتتحسب مساحة البرج كاملة. الزراعة ' + sideAr +
          '، وعرض المزروعة = عددها × عرض الجرّة.</p>' : '';
      const detailTable = has('towerDetail')
        ? '<div class="tablewrap"><table><thead><tr><th>البرج</th><th>من–إلى (م)</th>' +
          '<th>طول الجرّة عند البداية (م)</th><th>طول الجرّة عند النهاية (م)</th>' +
          '<th>نسبة البرج من الإجمالي %</th>' +
          '<th>المساحة التراكمية (فدان)</th><th>المساحة التراكمية (هكتار)</th>' +
          '<th>عدد الجرر المزروعة</th><th>مساحة المزروعة (فدان)</th><th>عدد الجرر المتبقية</th>' +
          '<th>مساحة المتبقية (فدان)</th></tr></thead><tbody>' +
          r.rows.map(x => '<tr><td data-label="البرج">' + num(x.tower, 0) + '</td>' +
            '<td data-label="من–إلى (م)">' + num(x.fromM, 1) + '–' + num(x.toM, 1) + '</td>' +
            '<td data-label="طول الجرّة عند البداية (م)">' + num(x.ridgeLenStartM, 2) + '</td>' +
            '<td data-label="طول الجرّة عند النهاية (م)">' + num(x.ridgeLenEndM, 2) + '</td>' +
            '<td data-label="نسبة البرج من الإجمالي %">' + num(x.sharePct, 2) + '</td>' +
            '<td data-label="المساحة التراكمية (فدان)">' + num(x.cumFeddan, 3) + '</td>' +
            '<td data-label="المساحة التراكمية (هكتار)">' + num(x.cumHa, 3) + '</td>' +
            '<td data-label="عدد الجرر المزروعة">' + num(x.plantedRidges, 0) + '</td>' +
            '<td data-label="مساحة المزروعة (فدان)">' + num(x.plantedFeddan, 3) + '</td>' +
            '<td data-label="عدد الجرر المتبقية">' + num(x.remainingRidges, 0) + '</td>' +
            '<td data-label="مساحة المتبقية (فدان)">' + num(x.remainingFeddan, 3) + '</td></tr>').join('') +
          '</tbody></table></div>' +
          '<p class="note">عدد جرر كل برج = طوله ÷ عرض الجرّة مقربًا لأقرب صحيح، وآخر برج يأخذ الباقي. ' +
          'طول الجرّة الطولي عند بداية البرج ونهايته = 2 × √(نصف القطر الكلي² − بعد الموضع عن السنتر²). ' +
          'مساحة البرج شريحة الدائرة بين بدايته ونهايته على نصف الدائرة، والتراكمية مجموع الشرائح من السنتر. ' +
          'المقارنة الاسمية على مساحة العجلة، وعرض الجرر المزروعة = عددها × عرض الجرّة ' + sideAr + '.</p>'
        : '';
      lastAreaResult = r;
      const ph = $('areaPrintHead');
      if (ph) ph.innerHTML = '<h2>سَيل — حاسبة المساحات وعدد الجرر</h2><p>' +
        new Date().toLocaleDateString('ar-EG') + ' · ' + r.rows.length + ' أبراج · نصف قطر ' +
        r.radiusM.toFixed(2) + ' م · عرض الجرّة ' + r.ridgeWidthM + ' م · الفدان ' +
        r.feddanM2 + ' م² · نصف الدائرة ' + r.halfFeddan.toFixed(3) +
        ' فدان · العجلة الكاملة ' + r.fullFeddan.toFixed(3) + ' فدان</p><p>النتائج تقديرية نظرية، ويُنصح بمراجعة مهندس الري وقياسات ميدانية قبل التنفيذ.</p>';
      if (window.SaylShare) SaylShare.setResults(() => [
        'سَيل — إجماليات حاسبة المساحات',
        'عدد الأبراج: ' + r.rows.length + ' — نصف القطر الفعلي: ' + r.radiusM.toFixed(2) + ' م',
        'مساحة الدائرة الفعلية: ' + r.fullFeddan.toFixed(3) + ' فدان (' + r.fullHa.toFixed(3) + ' هكتار)',
        'إجمالي عدد الجرر على نصف الدائرة (دقيق): ' + r.totalRidgesExact.toFixed(3) +
          ' — مقرّب: ' + r.totalRidges,
        'مساحة نصف الدائرة: ' + r.halfFeddan.toFixed(3) + ' فدان (' + r.halfHa.toFixed(3) + ' هكتار)',
        'مساحة العجلة: ' + r.fullFeddan.toFixed(3) + ' فدان (' + r.fullHa.toFixed(3) + ' هكتار)',
        'عدد الجرر المزروعة: ' + r.plantedRidges + ' — مساحة المزروعة: ' + r.plantedFeddan.toFixed(3) + ' فدان',
        'عدد الجرر المتبقية: ' + r.remainingRidges + ' — مساحة المتبقية: ' + r.remainingFeddan.toFixed(3) + ' فدان'
      ].concat(warnings.length ? ['تنبيهات: ' + warnings.join(' · ')] : []).join('\n'));
      updateAreaCircle(r, '');
      const detailHtml = (cards ? '<div class="cards">' + cards + '</div>' : '') +
        sliceChart + towerTable + plantedTable + detailTable;
      box.innerHTML = detailHtml;
    } catch (e) {
      lastAreaResult = null;
      const top = $('areaTotalTop');
      if (top) {
        if (!lengths.length) {
          const chosen0 = [...document.querySelectorAll('[data-area-result]:checked')]
            .map(cb => cb.dataset.areaResult);
          const parts0 = [];
          if (chosen0.includes('radius')) parts0.push('نصف قطر ' + num(0, 1) + ' م');
          if (chosen0.includes('fullFeddan')) parts0.push(num(0, 3) + ' فدان دائرة فعلية');
          if (chosen0.includes('fullHa')) parts0.push(num(0, 3) + ' هكتار');
          if (chosen0.includes('totalRidgesExact')) parts0.push(num(0, 3) + ' جرّة دقيق');
          if (chosen0.includes('totalRidges')) parts0.push(num(0, 0) + ' جرّة');
          if (chosen0.includes('halfFeddan')) parts0.push(num(0, 3) + ' فدان نصف دائرة');
          if (chosen0.includes('halfHa')) parts0.push(num(0, 3) + ' هكتار');
          top.innerHTML = parts0.length ? 'الإجمالي: ' + parts0.join(' · ') : '';
          top.hidden = !chosen0.includes('totalTop') || !parts0.length;
        } else { top.innerHTML = ''; top.hidden = true; }
      }
      if (window.SaylShare) SaylShare.clearResults();
      updateAreaDetailFilter();
      updateAreaCircle(null, e.message);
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
  function collectAreaState() {
    return sanitizeAreaState({ towerCount: $('towerCount').value,
      ridgeWidth: $('ridgeWidth').value, feddanM2: $('feddanM2').value,
      nominalFeddan: $('nominalFeddan').value, plantedSide: $('plantedSide').value,
      circleMode: $('areaCircleMode') ? $('areaCircleMode').value : 'custom',
      lengths: Array.from({ length: 20 }, (_, i) => $('len' + (i + 1)).value),
      planted: Array.from({ length: 20 }, (_, i) => $('planted' + (i + 1)).value),
      resultsVersion: 5,
      results: [...document.querySelectorAll('[data-area-result]:checked')]
        .map(x => x.dataset.areaResult) });
  }
  function setAreaStatus(msg) { const e = $('areaSaveStatus'); if (e) e.textContent = msg; }
  function saveAreaSettings(msg) {
    try {
      const st = collectAreaState();
      localStorage.setItem('sayl-area-settings-v1', JSON.stringify(st));
      localStorage.setItem('sayl-area-results-v1', JSON.stringify(st.results));
      localStorage.setItem('sayl-area-results-version', '5');
      setAreaStatus(msg || '✓ اتحفظت الإعدادات تلقائيًا على هذا الجهاز.');
    } catch (e) { setAreaStatus('الحفظ التلقائي مش متاح في المتصفح ده — انسخ رابط بالبيانات عشان ما تضيعش.'); }
  }
  function applyAreaState(raw) {
    const st = sanitizeAreaState(raw); if (!st) return false;
    $('towerCount').value = st.towerCount; $('ridgeWidth').value = st.ridgeWidth;
    $('feddanM2').value = st.feddanM2; $('nominalFeddan').value = st.nominalFeddan;
    $('plantedSide').value = st.plantedSide;
    if ($('areaCircleMode')) $('areaCircleMode').value = st.circleMode;
    for (let i = 1; i <= 20; i++) {
      $('len' + i).value = st.lengths[i - 1] || '';
      $('planted' + i).value = st.planted[i - 1] || '';
    }
    document.querySelectorAll('[data-area-result]').forEach(cb => {
      cb.checked = st.results.includes(cb.dataset.areaResult);
    });
    return true;
  }
  document.addEventListener('DOMContentLoaded', () => {
    if (!$('areaCalc')) return; /* منطق المساحات مضمّن في الملف الواحد المبني من الشيت */
    /* سطر تأكيد تحت خانة كل جرر مزروعة */
    for (let i = 1; i <= 20; i++) {
      const el = $('planted' + i);
      if (el && !$('plantedOk' + i)) {
        const ok = document.createElement('p');
        ok.className = 'planted-ok'; ok.id = 'plantedOk' + i; ok.hidden = true;
        ok.setAttribute('aria-live', 'polite');
        el.closest('.field').appendChild(ok);
      }
    }
    buildAreaCircle();
    /* رابط بالبيانات أولًا، ثم المحفوظ على الجهاز، ثم الافتراضي */
    const fromLink = areaStateFromHash(location.hash);
    let restored = false;
    if (fromLink) restored = applyAreaState(fromLink);
    if (!restored) {
      try { restored = applyAreaState(JSON.parse(localStorage.getItem('sayl-area-settings-v1') || 'null')); }
      catch (e) {}
    }
    if (!restored) {
      try {
        const v = ['4','5'].includes(localStorage.getItem('sayl-area-results-version'))
          ? JSON.parse(localStorage.getItem('sayl-area-results-v1') || 'null') : null;
        if (Array.isArray(v)) document.querySelectorAll('[data-area-result]').forEach(cb => {
          cb.checked = v.includes(cb.dataset.areaResult);
        });
      } catch (e) {}
    }
    /* وضع داكن محفوظ على الجهاز، ويبدأ من تفضيل النظام إن لم يُختر */
    const themeBtn = $('areaTheme');
    const applyTheme = dark => {
      document.body.classList.toggle('dark', !!dark);
      if (themeBtn) { themeBtn.setAttribute('aria-pressed', String(!!dark));
        themeBtn.textContent = dark ? 'الوضع الفاتح' : 'الوضع الداكن'; }
    };
    let savedTheme = null;
    try { savedTheme = localStorage.getItem('sayl-theme'); } catch (e) {}
    applyTheme(savedTheme ? savedTheme === 'dark'
      : !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches));
    if (themeBtn) themeBtn.addEventListener('click', () => {
      const dark = !document.body.classList.contains('dark');
      applyTheme(dark);
      try { localStorage.setItem('sayl-theme', dark ? 'dark' : 'light'); } catch (e) {}
    });
    const ids = ['towerCount', 'ridgeWidth', 'feddanM2', 'nominalFeddan', 'plantedSide'];
    document.querySelectorAll('[data-area-result]').forEach(cb =>
      cb.addEventListener('change', () => {
        if (['halfFeddan','halfHa','fullFeddan','fullHa'].includes(cb.dataset.areaResult) &&
            $('areaCircleMode')) $('areaCircleMode').value = 'custom';
        renderArea(); saveAreaSettings();
      }));
    const setAllAreaDetails = show => {
      document.querySelectorAll('[data-area-result]').forEach(cb => { cb.checked = show; });
      renderArea(); saveAreaSettings();
    };
    if ($('areaShowAllDetails')) $('areaShowAllDetails').addEventListener('click', () => setAllAreaDetails(true));
    if ($('areaHideAllDetails')) $('areaHideAllDetails').addEventListener('click', () => setAllAreaDetails(false));
    if ($('areaCircleMode')) $('areaCircleMode').addEventListener('change', () => {
      const mode = $('areaCircleMode').value;
      if (mode !== 'custom') document.querySelectorAll('[data-area-result]').forEach(cb => {
        const id = cb.dataset.areaResult;
        if (id === 'halfFeddan' || id === 'halfHa') cb.checked = mode === 'half' || mode === 'both';
        if (id === 'fullFeddan' || id === 'fullHa') cb.checked = mode === 'full' || mode === 'both';
      });
      renderArea(); saveAreaSettings();
    });
    for (let i = 1; i <= 20; i++) ids.push('len' + i, 'planted' + i);
    ids.forEach(id => { const el = $(id); if (el) el.addEventListener('input', () => {
      renderArea(); saveAreaSettings();
    }); });
    const clearBtn = $('areaClear'), resetBtn = $('areaReset'), copyBtn = $('areaCopyLink');
    if (clearBtn) clearBtn.addEventListener('click', () => {
      for (let i = 1; i <= 20; i++) { $('len' + i).value = ''; $('planted' + i).value = ''; }
      $('nominalFeddan').value = '';
      renderArea();
      saveAreaSettings('اتمسح الكل: الأطوال والجرر المزروعة والمساحة الاسمية — عدد الأبراج والإعدادات زي ما هي، واتحفظ المسح.');
      $('len1').focus();
    });
    if (resetBtn) resetBtn.addEventListener('click', () => {
      applyAreaState(AREA_DEFAULTS);
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      renderArea();
      saveAreaSettings('رجعت للقيم الافتراضية (6 أبراج: 56 + 54×5) واتحفظت.');
    });
    if (copyBtn) copyBtn.addEventListener('click', async () => {
      saveAreaSettings();
      const link = location.origin + location.pathname + areaStateToHash(collectAreaState());
      try {
        await navigator.clipboard.writeText(link);
        copyBtn.textContent = 'نُسخ الرابط بالبيانات ✓';
        setAreaStatus('✓ اتنسخ رابط بالبيانات — اللي يفتحه يشوف نفس الأطوال والمزروعة والاختيارات.');
      } catch (e) { prompt('انسخ رابط المساحات بالبيانات:', link); }
      setTimeout(() => { copyBtn.textContent = 'نسخ رابط بالبيانات'; }, 2500);
    });
    const downloadArea = (name, text, type) => {
      const blob = new Blob([text], { type });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    const exportGuard = () => {
      renderArea();
      if (!lastAreaResult) { setAreaStatus('راجع تنبيهات المدخلات الأول — مفيش نتيجة صالحة للتصدير أو الطباعة.'); return null; }
      return lastAreaResult;
    };
    if ($('areaCsv')) $('areaCsv').addEventListener('click', () => {
      const r = exportGuard(); if (r) downloadArea('sayl-area.csv', areaCsvText(r), 'text/csv;charset=utf-8');
    });
    if ($('areaExcel')) $('areaExcel').addEventListener('click', () => {
      const r = exportGuard(); if (r) downloadArea('sayl-area.xls', areaExcelText(r), 'application/vnd.ms-excel;charset=utf-8');
    });
    if ($('areaPrint')) $('areaPrint').addEventListener('click', () => { if (exportGuard()) window.print(); });
    const applyExample = (key, label) => {
      applyAreaState(AREA_EXAMPLES[key]); renderArea();
      saveAreaSettings('اتطبق مثال «' + label + '» القابل للتعديل واتحفظ — عدّل الأطوال وعرض الجرّة على فعليات جهازك.');
    };
    if ($('areaExamplePotato')) $('areaExamplePotato').addEventListener('click', () =>
      applyExample('potato6', 'بيفوت 6 أبراج بطاطس'));
    if ($('areaExampleWheat')) $('areaExampleWheat').addEventListener('click', () =>
      applyExample('wheat8', 'بيفوت 8 أبراج قمح'));
    if ($('areaApplyLengths')) $('areaApplyLengths').addEventListener('click', () => {
      const err = $('areaRecipeError');
      try {
        const lengths = parseAreaLengthsText($('areaLengthsText').value);
        $('towerCount').value = lengths.length;
        for (let i = 1; i <= 20; i++) $('len' + i).value = lengths[i - 1] == null ? '' : lengths[i - 1];
        if (err) { err.hidden = true; err.textContent = ''; }
        renderArea();
        saveAreaSettings('اتطبقت ' + lengths.length + ' أطوال من النص واتحفظت: ' + lengths.join('، ') + ' م.');
      } catch (e) {
        if (err) { err.hidden = false; err.textContent = e.message; }
        setAreaStatus(e.message);
      }
    });
    if ($('areaToSheet')) $('areaToSheet').addEventListener('click', () => {
      try {
        let record = null;
        try { record = JSON.parse(localStorage.getItem('sayl-device-record-v1') || 'null'); } catch (e) {}
        const hash = areaToSheetHash(collectAreaState(), record);
        if (!confirm('هتتنقل أطوال الأبراج لتصميم الفواني، وعدد مواضع كل بحر تقدير بداية ' +
            'على تباعد نحو 2 م. راجع العدد والتباعد على فعليات جهازك قبل الحساب والشراء. أكمل؟')) return;
        saveAreaSettings('اتنقلت الأطوال لتصميم الفواني' +
          (record && record.name ? ' بسجل الجهاز «' + record.name + '»' : '') +
          ' — عدد مواضع كل بحر تقدير بداية على تباعد نحو 2 م، راجعه على فعليات الجهاز قبل الحساب والشراء.');
        location.href = 'sheet.html' + hash;
      } catch (e) { setAreaStatus(e.message); }
    });
    renderArea();
    if (fromLink) saveAreaSettings('اتفتحت البيانات من الرابط واتحفظت على هذا الجهاز ✓');
    else if (restored) setAreaStatus('اتسترجعت إعداداتك المحفوظة على هذا الجهاز ✓');
  });
}
if (typeof module !== 'undefined') module.exports = { areaCalc, sliceAreaM2, AREA_MAX_TOWER_M, sanitizeAreaState,
  areaStateToHash, areaStateFromHash, AREA_DEFAULTS, AREA_EXAMPLES, parseAreaLengthsText,
  areaExportRows, areaCsvText, areaExcelText, areaToSheetState, areaToSheetHash,
  AREA_CIRCLE_COLORS, areaCircleGeometry, areaSectorPath };
