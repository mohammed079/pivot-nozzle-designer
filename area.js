'use strict';
/* حاسبة المساحات وعدد الجرر — مرجعها الرسمي ملف «معادلة_بيرو_099_مصححة».
   أطوال الأبراج من فوق لتحت: برج 1 ناحية السنتر وآخر برج عند الطرف.
   مساحة البرج شريحة الدائرة بين بعدَي بدايته ونهايته عن السنتر على نصف الدائرة:
   ∫[a..b] 2√(R²−x²)dx — فبرج الطرف أقل مساحة ولو تساوى الطول. */
if (typeof parseNumberInput === 'undefined' && typeof require !== 'undefined') {
  const u = require('./units.js');
  global.normalizeDigits = u.normalizeDigits;
  global.normalizeNumberText = u.normalizeNumberText;
  global.parseNumberInput = u.parseNumberInput;
  global.numericValue = u.numericValue;
  global.NUMBER_UNREADABLE = u.NUMBER_UNREADABLE;
}
const AREA_MAX_TOWER_M = 2000; /* حد معلن: طول البرج الواحد لا يتجاوز 2000 م */
function sliceAreaM2(R, a, b) {
  const F = x => x * Math.sqrt(Math.max(0, R * R - x * x)) + R * R * Math.asin(Math.min(1, x / R));
  return F(b) - F(a);
}
function areaCalc({ lengths, ridgeWidthM: rawRidgeWidthM = 1.8, feddanM2: rawFeddanM2 = 4200,
  nominalFeddan: rawNominalFeddan = null, planted = [], plantedSide = 'center' }) {
  const ridgeParsed = parseNumberInput(rawRidgeWidthM, { required: true, label: 'عرض الجرّة', min: 0, exclusiveMin: true });
  const feddanParsed = parseNumberInput(rawFeddanM2, { required: true, label: 'حجم الفدان', min: 0, exclusiveMin: true });
  const nominalParsed = rawNominalFeddan == null || rawNominalFeddan === '' ? null
    : parseNumberInput(rawNominalFeddan, { label: 'المساحة الاسمية', min: 0, exclusiveMin: true });
  if (ridgeParsed.error) throw new Error(ridgeParsed.message);
  if (feddanParsed.error) throw new Error(feddanParsed.message);
  if (nominalParsed && nominalParsed.error) throw new Error(nominalParsed.message);
  const ridgeWidthM = ridgeParsed.value, feddanM2 = feddanParsed.value,
    nominalFeddan = nominalParsed ? nominalParsed.value : null;
  const lens = (lengths || []).filter(v => v != null && v !== '').map((v, i) => {
    const parsed = parseNumberInput(v, { required: true, label: 'طول برج ' + (i + 1),
      min: 0, exclusiveMin: true, max: AREA_MAX_TOWER_M });
    if (parsed.error) throw new Error(parsed.message);
    return parsed.value;
  });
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
    const plantedParsed = planted[i] == null || planted[i] === '' ? null
      : parseNumberInput(planted[i], { label: 'الجرر المزروعة في برج ' + (i + 1),
          integer: true, min: 0 });
    if (plantedParsed && plantedParsed.error) throw new Error(plantedParsed.message);
    const plantedInput = plantedParsed ? plantedParsed.value : null;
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
      ridgeAreaHa: counts[i] ? areaM2 / 10000 / counts[i] : 0,
      densityFeddan: areaM2 ? counts[i] / (areaM2 / feddanM2) : 0,
      densityHa: areaM2 ? counts[i] / (areaM2 / 10000) : 0,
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
    remainingHa: halfM2 / 10000 - rows.reduce((s, r) => s + r.plantedHa, 0),
    densityFeddan: halfM2 ? totalRidges / (halfM2 / feddanM2) : 0,
    densityHa: halfM2 ? totalRidges / (halfM2 / 10000) : 0 };
}




/* رسم الأبراج شرايط مستقيمة موازية للقطر، مطابقة لنموذج الشيت:
   كل برج شريط أفقي بين بعده عن السنتر، والتظليل من plantedFromM/plantedToM
   الجاهزين في الحساب نفسه (مصدر واحد)، وطول الجرّة وتر 2√(R²−x²)
   فيقصر ناحية الطرف. نصف الدائرة: السنتر فوق والقطر خط أفقي والشرايط
   تحته؛ العجلة: نفس الشرايط على النصفين فوق القطر وتحته.
   ألوان Okabe-Ito: مزروع #009E73، محدد #006B4F، بداية الزراعة #E69F00،
   غير مزروع #E6E8EB، حدود #475569، سنتر #263238. */
const AREA_CIRCLE_COLORS = { planted: '#009E73', selected: '#006B4F', start: '#E69F00',
  unplanted: '#E6E8EB', border: '#475569', center: '#263238', nominal: '#8A8F98' };
const areaChordHalfUnits = (distM, radiusM) =>
  Math.sqrt(Math.max(0, 480 * 480 - Math.pow(distM * 480 / radiusM, 2)));
function areaStripGeometry(r, mode = 'half', displayWidthPx = 640, selectedTower = 0, unit = 'feddan') {
  if (!r || !(r.radiusM > 0)) return null;
  const full = mode === 'full', scale = 480 / r.radiusM, centerY = full ? 500 : 20;
  const n = r.rows.length;
  const strips = r.rows.map(x => {
    const plantedRangeM = x.plantedInput == null || !x.plantedRidges ? null
      : [Math.max(x.fromM, Math.min(x.toM, x.plantedFromM)),
         Math.max(x.fromM, Math.min(x.toM, x.plantedToM))];
    return { tower: x.tower, fromM: x.fromM, toM: x.toM, lengthM: x.lengthM,
      plantedRangeM,
      /* حافة بداية الزراعة: من السنتر عند plantedFromM، ومن الطرف عند plantedToM */
      plantedStartM: plantedRangeM
        ? (r.plantedSide === 'tip' ? plantedRangeM[1] : plantedRangeM[0]) : null,
      chordStartM: 2 * Math.sqrt(Math.max(0, r.radiusM ** 2 - x.fromM ** 2)),
      chordEndM: 2 * Math.sqrt(Math.max(0, r.radiusM ** 2 - x.toM ** 2)),
      yFrom: centerY + x.fromM * scale, yTo: centerY + x.toM * scale,
      yMid: centerY + (x.fromM + x.toM) / 2 * scale,
      /* رقم البرج ومساحة البرج بالفدان بس؛ فوق 10 أبراج: 1 وكل خامس والأخير.
         البعد بالمتر في البطاقة والجدول. labelX سايب 100 وحدة من الحافة اليمين
         (نحو 36px على شاشة 360px) فالتسمية مش لازقة في الحافة ولا تتقص. */
      labelVisible: n <= 10 || x.tower === 1 || x.tower % 5 === 0 || x.tower === n,
      labelX: 900,
      labelText: x.tower + ' · ' + (unit === 'ha' ? x.areaHa : x.areaFeddan).toFixed(2) +
        (unit === 'ha' ? ' هكتار' : ' فدان'), row: x };
  });
  return { mode: full ? 'full' : 'half',
    viewBox: full ? '0 0 1000 1000' : '0 0 1000 520',
    scale, center: [500, centerY], centerY, maxRadius: 480, strips,
    labelVisibleCount: strips.filter(x => x.labelVisible).length,
    nominalRadiusUnits: r.nominal ? r.nominal.nominalRadiusM * scale : null };
}
/* شريط أفقي بين بعدين عن السنتر مقصوص على الدائرة: حدّاه المستقيمان
   موازيان للقطر وجانباه قوسا الدائرة، فعرضه هو الوتر ويقصر للطرف. */
function areaStripPath(fromM, toM, radiusM, mode = 'half') {
  if (!(radiusM > 0) || !(toM > fromM)) return '';
  const scale = 480 / radiusM, cy = mode === 'full' ? 500 : 20;
  const f = v => +v.toFixed(3);
  const wa = areaChordHalfUnits(fromM, radiusM), wb = areaChordHalfUnits(toM, radiusM);
  return (mode === 'full' ? [-1, 1] : [1]).map(sign => {
    const ya = cy + sign * fromM * scale, yb = cy + sign * toM * scale;
    const sweep = sign > 0 ? 1 : 0;
    return 'M ' + f(500 - wa) + ' ' + f(ya) + ' L ' + f(500 + wa) + ' ' + f(ya) +
      ' A 480 480 0 0 ' + sweep + ' ' + f(500 + wb) + ' ' + f(yb) +
      ' L ' + f(500 - wb) + ' ' + f(yb) +
      ' A 480 480 0 0 ' + sweep + ' ' + f(500 - wa) + ' ' + f(ya) + ' Z';
  }).join(' ');
}
/* خط مستقيم موازٍ للقطر على بعد معين، طوله الوتر عند ذلك البعد */
function areaChordLinePath(distM, radiusM, mode = 'half') {
  if (!(radiusM > 0) || distM == null) return '';
  const scale = 480 / radiusM, cy = mode === 'full' ? 500 : 20;
  const w = areaChordHalfUnits(distM, radiusM), f = v => +v.toFixed(3);
  return (mode === 'full' ? [-1, 1] : [1]).map(sign => {
    const y = cy + sign * distM * scale;
    return 'M ' + f(500 - w) + ' ' + f(y) + ' L ' + f(500 + w) + ' ' + f(y);
  }).join(' ');
}
/* شريط مكبّر للبرج المحدد: طول البرج ممدود رأسيًا، وعرضه بنسبة الوتر،
   وخطوط الجرر المستقيمة تظهر لما تباعدها الفعلي ≥ 3px. */
function areaZoomStripGeometry(r, selectedTower = 1, displayHeightPx = 180) {
  if (!r || !r.rows.length) return null;
  const x = r.rows[Math.min(r.rows.length, Math.max(1, selectedTower)) - 1];
  const y0 = 20, y1 = 200, yAt = d => y0 + (d - x.fromM) / x.lengthM * (y1 - y0);
  const halfAt = d => 470 * Math.sqrt(Math.max(0, r.radiusM ** 2 - d ** 2)) / r.radiusM;
  const poly = (a, b) => [[500 - halfAt(a), yAt(a)], [500 + halfAt(a), yAt(a)],
    [500 + halfAt(b), yAt(b)], [500 - halfAt(b), yAt(b)]];
  const plantedRangeM = x.plantedInput == null || !x.plantedRidges ? null
    : [Math.max(x.fromM, Math.min(x.toM, x.plantedFromM)),
       Math.max(x.fromM, Math.min(x.toM, x.plantedToM))];
  const startM = plantedRangeM
    ? (r.plantedSide === 'tip' ? plantedRangeM[1] : plantedRangeM[0]) : null;
  const spacingUnits = r.ridgeWidthM / x.lengthM * (y1 - y0);
  const spacingPx = spacingUnits * (displayHeightPx > 0 ? displayHeightPx : 180) / 220;
  const furrows = [];
  for (let d = x.fromM + r.ridgeWidthM; d < x.toM - 1e-9 && furrows.length < 300;
       d += r.ridgeWidthM)
    furrows.push({ distM: d, x1: 500 - halfAt(d), x2: 500 + halfAt(d), y: yAt(d) });
  return { tower: x.tower, row: x, basePoints: poly(x.fromM, x.toM),
    plantedRangeM, plantedPoints: plantedRangeM ? poly(plantedRangeM[0], plantedRangeM[1]) : null,
    startM, startLine: startM == null ? null
      : { x1: 500 - halfAt(startM), x2: 500 + halfAt(startM), y: yAt(startM) },
    spacingPx, furrowsVisible: spacingPx >= 3, furrows };
}
/* أسماء قديمة للتوافق مع أي استدعاء سابق */
const areaCircleGeometry = areaStripGeometry;
const areaSectorPath = (innerUnits, outerUnits, mode = 'half') =>
  areaStripPath(innerUnits / 480 * 480, outerUnits, 480, mode);

/* حفظ الإعدادات ومشاركة رابط بالبيانات: حالة أرقام واختيارات بس،
   وتتنقى بقوائم بيضاء قبل ما تدخل أي خانة أو قالب. */
const AREA_RESULT_IDS = ['totalTop','sideWarning','radius','fullFeddan','nominalRadius','radiusDiff','areaDiff',
  'totalRidgesExact','totalRidges','halfFeddan','ridgeDensity','plantedRidges','plantedArea',
  'remainingRidges','remainingArea','sliceChart','circleChart','towerTable','plantedTable',
  'towerDetail','equation','tips'];
const AREA_CIRCLE_MODES = ['half','full','both','custom'];
const AREA_UNITS = ['feddan','ha'];
const AREA_DEFAULTS = { towerCount: 6, ridgeWidth: '1.8', feddanM2: '4200', nominalFeddan: '71.4',
  plantedSide: 'center', circleMode: 'custom', areaUnit: 'feddan', lengths: ['56','54','54','54','54','54'], planted: [],
  resultsVersion: 5,
  /* مبدأ محمد: فلتر من أول النتيجة لتحت كله؛ الرسم ظاهر افتراضيًا والباقي مخفي لحد ما يعلّم عليه */
  results: ['circleChart'] };
function sanitizeAreaState(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const numStr = (v, opts = {}) => {
    if (v == null || v === '') return '';
    const parsed = parseNumberInput(v, opts);
    return parsed.error ? '' : parsed.normalized;
  };
  const arr20 = (v, opts = {}) => Array.from({ length: 20 },
    (_, i) => numStr(Array.isArray(v) ? v[i] : '', opts));
  const tc = numericValue(raw.towerCount, { integer: true });
  /* إصدار 5: فلتر من أول النتيجة لتحت كله. اختيارات إصدار 4 تُحفظ كما هي
     (والإجمالي والتنبيه الجديدان غير مختارين)، وأي حالة أقدم تتصفّر للرسم فقط. */
  const rawResults = (raw.resultsVersion === 4 || raw.resultsVersion === 5) && Array.isArray(raw.results)
    ? raw.results.map(x => x === 'fullHa' ? 'fullFeddan' : x === 'halfHa' ? 'halfFeddan' : x) : null;
  const results = rawResults
    ? [...new Set(rawResults.filter(x => AREA_RESULT_IDS.includes(x)))]
    : AREA_DEFAULTS.results.slice();
  return { towerCount: tc != null ? Math.min(20, Math.max(1, tc)) : 6,
    ridgeWidth: numStr(raw.ridgeWidth), feddanM2: numStr(raw.feddanM2),
    nominalFeddan: numStr(raw.nominalFeddan),
    plantedSide: raw.plantedSide === 'tip' ? 'tip' : 'center',
    circleMode: AREA_CIRCLE_MODES.includes(raw.circleMode) ? raw.circleMode : 'custom',
    areaUnit: AREA_UNITS.includes(raw.areaUnit) ? raw.areaUnit : 'feddan',
    lengths: arr20(raw.lengths), planted: arr20(raw.planted, { integer: true, min: 0 }),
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
    plantedSide: 'center', circleMode: 'custom', areaUnit: 'feddan', lengths: ['56','54','54','54','54','54'],
    planted: [], resultsVersion: 5, results: AREA_DEFAULTS.results.slice() },
  wheat8: { towerCount: 8, ridgeWidth: '1.8', feddanM2: '4200', nominalFeddan: '',
    plantedSide: 'center', circleMode: 'custom', areaUnit: 'feddan',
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
function areaExportRows(r, unit = 'feddan') {
  const ha = unit === 'ha', u = ha ? 'هكتار' : 'فدان';
  const A = (fed, hect) => +(ha ? hect : fed).toFixed(6);
  const head = ['المرحلة','الطول (م)','عدد الجرر (دقيق)','عدد الجرر (صحيح)',
    'الجرر الصحيحة التراكمي','من (م)','إلى (م)','المساحة التراكمية (' + u + ')',
    'مساحة المرحلة (' + u + ')','مساحة الجرّة (' + u + ')','طول الجرّة عند البداية (م)',
    'طول الجرّة عند النهاية (م)','كثافة الجرر (جرّة/' + u + ')','نسبة المرحلة من نصف الدائرة %',
    'عدد الجرر المزروعة','مساحة المزروعة (' + u + ')','عدد الجرر المتبقية','مساحة المتبقية (' + u + ')'];
  const rows = r.rows.map(x => ['برج ' + x.tower, x.lengthM, +x.ridgesExact.toFixed(6), x.ridges,
    x.cumRidges, x.fromM, x.toM, A(x.cumFeddan, x.cumHa), A(x.areaFeddan, x.areaHa),
    A(x.ridgeAreaFeddan, x.ridgeAreaHa), +x.ridgeLenStartM.toFixed(6), +x.ridgeLenEndM.toFixed(6),
    A(x.densityFeddan, x.densityHa), +x.sharePct.toFixed(4), x.plantedRidges,
    A(x.plantedFeddan, x.plantedHa), x.remainingRidges, A(x.remainingFeddan, x.remainingHa)]);
  rows.push(['الإجمالي', r.radiusM, +r.totalRidgesExact.toFixed(6), r.totalRidges,
    r.totalRidges, 0, r.radiusM, A(r.halfFeddan, r.halfHa), A(r.halfFeddan, r.halfHa),
    '', '', '', A(r.densityFeddan, r.densityHa), 100, r.plantedRidges,
    A(r.plantedFeddan, r.plantedHa), r.remainingRidges, A(r.remainingFeddan, r.remainingHa)]);
  const plantedHead = ['البرج','عدد جرر البرج','الجرر المزروعة','من بعد (م)','إلى بعد (م)',
    'المساحة (' + u + ')','نسبة المزروع من البرج %','الجرر المتبقية في البرج','تنبيه'];
  const plantedRows = r.rows.map(x => x.plantedInput == null
    ? ['برج ' + x.tower, x.ridges, '', '', '', '', '', '', '']
    : ['برج ' + x.tower, x.ridges, x.plantedInput, +x.plantedFromM.toFixed(6),
      +x.plantedToM.toFixed(6), A(x.plantedFeddan, x.plantedHa),
      +x.plantedPct.toFixed(4), x.remainingRidges, x.plantedWarning]);
  plantedRows.push(['الإجمالي', r.totalRidges, r.plantedRidges, '', '',
    A(r.plantedFeddan, r.plantedHa), '', '', '']);
  plantedRows.push(['المتبقي من نصف الدائرة', '', r.remainingRidges, '', '',
    A(r.remainingFeddan, r.remainingHa), '', '', '']);
  return [head, ...rows, [], ['مساحة الجرر المزروعة في كل برج'], plantedHead, ...plantedRows];
}
function areaCsvText(r, unit) {
  const cell = v => '"' + String(v).replace(/"/g, '""') + '"';
  return '\ufeff' + areaExportRows(r, unit).map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
function areaExcelText(r, unit) {
  const esc = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rows = areaExportRows(r, unit).map((row, ri) => '<Row>' + row.map(v =>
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
  const rawLens = (st ? st.lengths : []).slice(0, st ? st.towerCount : 0).map(v => numericValue(v));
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
  const areaUnitNow = () => $('areaUnit') && $('areaUnit').value === 'ha' ? 'ha' : 'feddan';
  const unitAr = () => areaUnitNow() === 'ha' ? 'هكتار' : 'فدان';
  const av = (fed, ha) => areaUnitNow() === 'ha' ? ha : fed;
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
        ' · المساحة: ' + num(av(x.areaFeddan, x.areaHa), 3) + ' ' + unitAr() +
        ' · الكثافة: ' + num(av(x.densityFeddan, x.densityHa), 2) + ' جرّة/' + unitAr();
    });
  }
  let towerCountError = '', lastAreaResult = null;
  function towerCount() {
    const el = $('towerCount'), raw = el ? String(el.value).trim() : '';
    const parsed = parseNumberInput(raw, { required: true, label: 'عدد الأبراج', integer: true });
    const v = parsed.value;
    towerCountError = parsed.error === 'empty' ? 'عدد الأبراج مطلوب (من 1 لـ20).'
      : parsed.error ? parsed.message
      : (v < 1 || v > 20)
        ? 'عدد الأبراج عدد صحيح بين 1 و20 — المدخل «' + raw + '» بره الحد، فاتعرضت خانات أقرب حد.'
        : '';
    return v != null ? Math.min(20, Math.max(1, v)) : 6;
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
  /* رسم الشرايط: تُبنى عناصره مرة واحدة، وكل تحديث لحظي يغيّر
     خصائص SVG المتأثرة فقط (d/fill/stroke/المواضع/الإخفاء) بلا إعادة بناء. */
  const SVGNS = 'http://www.w3.org/2000/svg';
  let circleEls = null, circleSelected = 1, circleLast = null, circleInteracted = false;
  function buildAreaCircle() {
    const svg = $('areaCircleSvg'); if (!svg || circleEls) return;
    const mk = (tag, parent, attrs) => {
      const e = document.createElementNS(SVGNS, tag);
      for (const k in attrs) e.setAttribute(k, attrs[k]);
      parent.appendChild(e); return e;
    };
    /* امسح الرسم الثابت الاحتياطي في HTML قبل البناء حتى لا يتكرر */
    ['areaCircleStrips','areaCirclePlanted','areaCircleStarts','areaCircleLabels','areaCircleAltBody','areaZoomFurrows']
      .forEach(id => { const g = $(id); if (g) g.innerHTML = ''; });
    const strips = [], planted = [], hatch = [], starts = [], labels = [], altRows = [];
    for (let i = 0; i < 20; i++) {
      const stripEl = mk('path', $('areaCircleStrips'), { 'class': 'area-strip',
        'data-tower': i + 1, fill: AREA_CIRCLE_COLORS.unplanted,
        stroke: AREA_CIRCLE_COLORS.border, 'stroke-width': 2,
        'vector-effect': 'non-scaling-stroke', tabindex: -1, role: 'button' });
      stripEl.dataset.tower = i + 1; strips.push(stripEl);
      planted.push(mk('path', $('areaCirclePlanted'), { 'class': 'area-strip-planted',
        fill: AREA_CIRCLE_COLORS.planted, stroke: 'none', 'pointer-events': 'none' }));
      hatch.push(mk('path', $('areaCirclePlanted'), { 'class': 'area-strip-hatch',
        fill: 'url(#areaPlantedHatch)', stroke: 'none', 'pointer-events': 'none' }));
      starts.push(mk('path', $('areaCircleStarts'), { 'class': 'area-strip-start',
        fill: 'none', stroke: AREA_CIRCLE_COLORS.start, 'stroke-width': 4,
        'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }));
      /* أرقام غربية؛ text-anchor=start في اتجاه RTL معناه الحافة اليمين */
      const label = mk('text', $('areaCircleLabels'), { 'class': 'area-strip-label',
        'text-anchor': 'start', 'dominant-baseline': 'middle', direction: 'rtl' });
      labels.push(label);
      const tr = document.createElement('tr'), cells = [];
      for (let c = 0; c < 10; c++) { const td = document.createElement('td'); tr.appendChild(td); cells.push(td); }
      $('areaCircleAltBody').appendChild(tr); altRows.push({ tr, cells });
    }
    const zoomFurrows = [];
    for (let i = 0; i < 300; i++)
      zoomFurrows.push(mk('line', $('areaZoomFurrows'), { 'class': 'area-zoom-furrow',
        stroke: AREA_CIRCLE_COLORS.border, 'stroke-width': 1,
        'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }));
    circleEls = { svg, strips, planted, hatch, starts, labels, altRows, zoomFurrows };
    const select = (tower, focus) => {
      circleInteracted = true; circleSelected = tower;
      if (circleLast) updateAreaCircle(circleLast.r, circleLast.error);
      if (focus && circleEls.strips[tower - 1]) circleEls.strips[tower - 1].focus();
    };
    /* اللمس/الدوس يختار البرج بالموضع الرأسي وحده: البعد عن السنتر
       من إحداثي y، وفي العجلة النصفان متماثلان فيؤخذ المطلق. */
    svg.addEventListener('click', e => {
      if (!circleLast || !circleLast.r) return;
      const rect = svg.getBoundingClientRect(); if (!rect.height) return;
      const mode = circleModeNow();
      const viewH = mode === 'full' ? 1000 : 520, centerY = mode === 'full' ? 500 : 20;
      const y = (e.clientY - rect.top) / rect.height * viewH;
      const distM = Math.abs(y - centerY) / (480 / circleLast.r.radiusM);
      const rows = circleLast.r.rows;
      const hit = rows.find(x => distM >= x.fromM && distM < x.toM) ||
        (distM >= rows[rows.length - 1].toM ? rows[rows.length - 1] : rows[0]);
      select(hit.tower, false);
    });
    svg.addEventListener('keydown', e => {
      const t = e.target && e.target.dataset ? +e.target.dataset.tower : 0;
      if (!t || !circleLast || !circleLast.r) return;
      const n = circleLast.r.rows.length;
      if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); select(Math.min(n, t + 1), true); }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); select(Math.max(1, t - 1), true); }
      else if (e.key === 'Home') { e.preventDefault(); select(1, true); }
      else if (e.key === 'End') { e.preventDefault(); select(n, true); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(t, false); }
      else if (e.key === 'Escape') { e.preventDefault(); circleInteracted = false; circleSelected = 0;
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
  function circleModeNow() {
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
    const mode = circleModeNow();
    section.dataset.circleLayout = mode;
    section.classList.toggle('is-full-wheel', mode === 'full');
    section.classList.toggle('is-half-circle', mode !== 'full');
    const displayW = circleEls.svg.clientWidth || 640;
    if (r && circleSelected > r.rows.length) circleSelected = r.rows.length;
    const g = areaStripGeometry(r, mode, displayW, circleSelected, areaUnitNow());
    circleEls.svg.setAttribute('viewBox', mode === 'full' ? '0 0 1000 1000' : '0 0 1000 520');
    circleEls.svg.style.aspectRatio = mode === 'full' ? '1 / 1' : '1000 / 520';
    const centerY = mode === 'full' ? 500 : 20;
    const centerEl = $('areaCircleCenter'), diameterEl = $('areaCircleDiameter');
    if (centerEl) centerEl.setAttribute('cy', centerY);
    if (diameterEl) { diameterEl.setAttribute('y1', centerY); diameterEl.setAttribute('y2', centerY); }
    const centerLabel = $('areaCircleCenterLabel');
    if (centerLabel) {
      /* «السنتر» بحجم مقروء على الموبايل (~16px) لا 26 وحدة ثابتة تصغر مع الشاشة */
      const centerFont = Math.max(34, 16 * 1000 / displayW);
      centerLabel.setAttribute('x', 620);
      centerLabel.setAttribute('y', (centerY + centerFont * 0.35).toFixed(2));
      centerLabel.setAttribute('text-anchor', 'start');
      centerLabel.setAttribute('font-size', centerFont.toFixed(2));
    }
    const sideAr = r && r.plantedSide === 'tip' ? 'ناحية الطرف' : 'ناحية السنتر';
    const directionEl = $('areaPlantingDirection');
    if (directionEl) directionEl.textContent = 'جهة الزراعة: ' + sideAr + (r && r.plantedSide === 'tip'
      ? ' — تبدأ من الطرف وتتجه للسنتر، والخط البرتقالي على حافة البداية ناحية الطرف.'
      : ' — تبدأ من السنتر وتتجه للطرف، والخط البرتقالي على حافة البداية ناحية السنتر.');
    const msg = $('areaCircleMessage');
    const hideZoom = () => { const z = $('areaZoomStrip'); if (z) z.hidden = true; };
    if (!g) {
      circleEls.strips.forEach((e, i) => { e.setAttribute('hidden', ''); e.setAttribute('tabindex', -1);
        circleEls.planted[i].setAttribute('hidden', ''); circleEls.hatch[i].setAttribute('hidden', '');
        circleEls.starts[i].setAttribute('hidden', '');
        circleEls.labels[i].setAttribute('hidden', ''); circleEls.altRows[i].tr.hidden = true; });
      $('areaCircleNominal').setAttribute('hidden', '');
      hideZoom();
      if (msg) msg.textContent = error
        ? 'الرسم متوقف: ' + error
        : 'ادخل طول برج واحد على الأقل عشان يظهر رسم الشرايط.';
      ['areaCardTower','areaCardRange','areaCardLength','areaCardRidges','areaCardPlanted',
       'areaCardRemaining','areaCardArea','areaCardPlantedArea','areaCardDensity','areaCardSide']
        .forEach(id => { $(id).textContent = '—'; });
      $('areaCircleCardTitle').textContent = 'بيانات البرج المحدد';
      return;
    }
    const fontUnits = 12 * 1000 / displayW;
    g.strips.forEach((strip, i) => {
      const x = strip.row, base = circleEls.strips[i], sel = strip.tower === circleSelected;
      base.removeAttribute('hidden');
      base.setAttribute('d', areaStripPath(strip.fromM, strip.toM, r.radiusM, mode));
      base.setAttribute('fill', AREA_CIRCLE_COLORS.unplanted);
      base.setAttribute('stroke', sel ? AREA_CIRCLE_COLORS.selected : AREA_CIRCLE_COLORS.border);
      base.setAttribute('stroke-width', sel ? 3 : 2);
      /* تفتيح باقي الشرايط وقت التحديد عشان المحدد يبرز */
      base.setAttribute('opacity', sel || !circleSelected || !circleInteracted ? 1 : 0.35);
      base.setAttribute('tabindex', sel || (!circleSelected && i === 0) ? 0 : -1);
      base.setAttribute('aria-pressed', String(sel));
      base.setAttribute('aria-label', 'برج ' + x.tower + ': من ' + x.fromM.toFixed(2) +
        ' إلى ' + x.toM.toFixed(2) + ' متر، طوله ' + x.lengthM.toFixed(2) +
        ' متر، إجمالي الجرر ' + x.ridges + '، المزروعة ' +
        (x.plantedInput == null ? 'لا شيء (فارغ)' : x.plantedInput) +
        '، المتبقية ' + x.remainingRidges + '، مساحة البرج ' +
        av(x.areaFeddan, x.areaHa).toFixed(3) + ' ' + unitAr() + '، كثافة الجرر ' +
        av(x.densityFeddan, x.densityHa).toFixed(2) + ' جرّة/' + unitAr() + '، الزراعة ' + sideAr);
      const pr = strip.plantedRangeM;
      const pd = pr ? areaStripPath(pr[0], pr[1], r.radiusM, mode) : '';
      [circleEls.planted[i], circleEls.hatch[i]].forEach(e => {
        e.setAttribute('opacity', sel || !circleSelected || !circleInteracted ? 1 : 0.3);
        if (pd) { e.removeAttribute('hidden'); e.setAttribute('d', pd); }
        else e.setAttribute('hidden', '');
      });
      const startEl = circleEls.starts[i];
      if (strip.plantedStartM != null) {
        startEl.removeAttribute('hidden');
        startEl.setAttribute('d', areaChordLinePath(strip.plantedStartM, r.radiusM, mode));
        startEl.setAttribute('opacity', sel || !circleSelected || !circleInteracted ? 1 : 0.45);
      } else startEl.setAttribute('hidden', '');
      const label = circleEls.labels[i];
      label.textContent = strip.labelText;
      label.setAttribute('x', strip.labelX);
      label.setAttribute('y', strip.yMid.toFixed(2));
      label.setAttribute('font-size', fontUnits.toFixed(2));
      label.setAttribute('opacity', sel || !circleSelected || !circleInteracted ? 1 : 0.45);
      label.toggleAttribute('hidden', !strip.labelVisible);
      const cells = circleEls.altRows[i].cells;
      circleEls.altRows[i].tr.hidden = false;
      [x.tower, x.fromM.toFixed(2), x.toM.toFixed(2), x.lengthM.toFixed(2), x.ridges,
       x.plantedInput == null ? 'فارغ' : x.plantedInput, x.remainingRidges,
       av(x.areaFeddan, x.areaHa).toFixed(3), av(x.densityFeddan, x.densityHa).toFixed(2), sideAr].forEach((v, c) => { cells[c].textContent = v; });
    });
    for (let i = g.strips.length; i < 20; i++) {
      circleEls.strips[i].setAttribute('hidden', '');
      circleEls.strips[i].setAttribute('tabindex', -1);
      circleEls.planted[i].setAttribute('hidden', '');
      circleEls.hatch[i].setAttribute('hidden', '');
      circleEls.starts[i].setAttribute('hidden', '');
      circleEls.labels[i].setAttribute('hidden', '');
      circleEls.altRows[i].tr.hidden = true;
    }
    /* مقارنة اسمية: ديسكتوب فقط ومقفولة افتراضيًا */
    const desktop = !window.matchMedia || matchMedia('(min-width: 900px)').matches;
    const compare = $('areaNominalCompare');
    const showNominal = desktop && compare && compare.checked && g.nominalRadiusUnits != null;
    const nominalEl = $('areaCircleNominal');
    if (showNominal) {
      const rad = g.nominalRadiusUnits;
      nominalEl.removeAttribute('hidden');
      nominalEl.setAttribute('d', mode === 'full'
        ? 'M ' + (500 - rad).toFixed(2) + ' 500 A ' + rad.toFixed(2) + ' ' + rad.toFixed(2) +
          ' 0 1 0 ' + (500 + rad).toFixed(2) + ' 500 A ' + rad.toFixed(2) + ' ' +
          rad.toFixed(2) + ' 0 1 0 ' + (500 - rad).toFixed(2) + ' 500'
        : 'M ' + (500 - rad).toFixed(2) + ' 20 A ' + rad.toFixed(2) + ' ' + rad.toFixed(2) +
          ' 0 0 0 ' + (500 + rad).toFixed(2) + ' 20 L ' + (500 - rad).toFixed(2) + ' 20');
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
    if (msg) msg.textContent = (mode === 'full'
        ? 'عجلة كاملة: نفس الشرايط على النصفين فوق القطر وتحته'
        : 'نصف دائرة: السنتر فوق والقطر خط أفقي والشرايط تحته') +
      ' · نصف القطر الفعلي ' + r.radiusM.toFixed(2) + ' م · الزراعة ' + sideAr +
      (g.labelVisibleCount < g.strips.length
        ? ' · أرقام الأبراج الظاهرة ' + g.labelVisibleCount + ' من ' + g.strips.length +
          ' (1 وكل خامس والأخير)، والباقي في البطاقة والجدول'
        : '');
    const selStrip = g.strips[circleSelected - 1];
    const x = selStrip ? selStrip.row : null;
    $('areaCircleCardTitle').textContent = x ? 'بيانات برج ' + x.tower : 'بيانات البرج المحدد';
    $('areaCardTower').textContent = x ? x.tower : '—';
    $('areaCardRange').textContent = x ? x.fromM.toFixed(2) + '–' + x.toM.toFixed(2) : '—';
    $('areaCardLength').textContent = x ? x.lengthM.toFixed(2) : '—';
    $('areaCardRidges').textContent = x ? x.ridges : '—';
    $('areaCardPlanted').textContent = x ? (x.plantedInput == null ? 'فارغ = ماتزرعش' : x.plantedInput) : '—';
    $('areaCardRemaining').textContent = x ? x.remainingRidges : '—';
    $('areaCardArea').textContent = x ? av(x.areaFeddan, x.areaHa).toFixed(3) + ' ' + unitAr() : '—';
    $('areaCardPlantedArea').textContent = x ? av(x.plantedFeddan, x.plantedHa).toFixed(3) + ' ' + unitAr() : '—';
    if ($('areaCardDensity')) $('areaCardDensity').textContent = x ? av(x.densityFeddan, x.densityHa).toFixed(2) + ' جرّة/' + unitAr() : '—';
    const altHead = $('areaCircleAltAreaHead'); if (altHead) altHead.textContent = 'مساحة البرج (' + unitAr() + ')';
    const altDensityHead = $('areaCircleAltDensityHead'); if (altDensityHead) altDensityHead.textContent = 'كثافة الجرر (جرّة/' + unitAr() + ')';
    $('areaCardSide').textContent = x ? sideAr : '—';
    /* الشريط المكبّر للبرج المحدد */
    const zoomBox = $('areaZoomStrip');
    if (!x || !zoomBox) { hideZoom(); return; }
    zoomBox.hidden = false;
    const zoomSvg = $('areaZoomSvg');
    const zoomH = zoomSvg && zoomSvg.clientHeight ? zoomSvg.clientHeight : 180;
    const z = areaZoomStripGeometry(r, x.tower, zoomH);
    const polyD = pts => 'M ' + pts.map(pt => pt[0].toFixed(2) + ' ' + pt[1].toFixed(2)).join(' L ') + ' Z';
    $('areaZoomTitle').textContent = 'شريط مكبّر — برج ' + x.tower +
      ' (من ' + x.fromM.toFixed(2) + ' إلى ' + x.toM.toFixed(2) + ' م)';
    $('areaZoomBase').setAttribute('d', polyD(z.basePoints));
    [$('areaZoomPlanted'), $('areaZoomHatch')].forEach(e => {
      if (z.plantedPoints) { e.removeAttribute('hidden'); e.setAttribute('d', polyD(z.plantedPoints)); }
      else e.setAttribute('hidden', '');
    });
    const zStart = $('areaZoomStart');
    if (z.startLine) {
      zStart.removeAttribute('hidden');
      zStart.setAttribute('x1', z.startLine.x1.toFixed(2)); zStart.setAttribute('x2', z.startLine.x2.toFixed(2));
      zStart.setAttribute('y1', z.startLine.y.toFixed(2)); zStart.setAttribute('y2', z.startLine.y.toFixed(2));
    } else zStart.setAttribute('hidden', '');
    circleEls.zoomFurrows.forEach((e, i) => {
      if (z.furrowsVisible && i < z.furrows.length) {
        const fLine = z.furrows[i];
        e.removeAttribute('hidden');
        e.setAttribute('x1', fLine.x1.toFixed(2)); e.setAttribute('x2', fLine.x2.toFixed(2));
        e.setAttribute('y1', fLine.y.toFixed(2)); e.setAttribute('y2', fLine.y.toFixed(2));
      } else e.setAttribute('hidden', '');
    });
    const zoomNote = $('areaZoomNote');
    if (zoomNote) zoomNote.textContent = z.furrowsVisible
      ? 'خطوط الجرر المستقيمة ظاهرة في الشريط المكبّر (' + z.furrows.length +
        ' خطًا، تباعدها الفعلي ' + z.spacingPx.toFixed(1) + 'px ≥ 3px)، وطول كل خط وتر الدائرة عند بعده فيقصر ناحية الطرف.'
      : 'خطوط الجرر مخفية في الشريط المكبّر لأن تباعدها الفعلي ' +
        z.spacingPx.toFixed(1) + 'px أقل من 3px.';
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
    const parsedLen = {}, parsedPlanted = {};
    let hasBlockingInputError = !!towerCountError &&
      parseNumberInput($('towerCount').value, { integer: true }).error;
    for (let i = 1; i <= nTowers; i++) {
      rawLen[i] = $('len' + i).value.trim(); rawPlanted[i] = $('planted' + i).value.trim();
      parsedLen[i] = rawLen[i] === '' ? null : parseNumberInput(rawLen[i],
        { label: 'طول برج ' + i, min: 0, exclusiveMin: true });
      parsedPlanted[i] = rawPlanted[i] === '' ? null : parseNumberInput(rawPlanted[i],
        { label: 'الجرر المزروعة في برج ' + i, integer: true, min: 0 });
    }
    const lastFilled = Math.max(0, ...Object.keys(rawLen).filter(i => rawLen[i] !== '').map(Number));
    for (let i = 1; i <= nTowers; i++) {
      const lv = rawLen[i], pv = rawPlanted[i];
      let lenErr = '';
      if (parsedLen[i] && parsedLen[i].error) lenErr = parsedLen[i].message;
      else if (parsedLen[i] && parsedLen[i].value > AREA_MAX_TOWER_M)
        lenErr = 'طول برج ' + i + ' (' + parsedLen[i].normalized + ' م) فوق الحد الأقصى لطول البرج الواحد ' +
          AREA_MAX_TOWER_M + ' م — قلله أو راجع الرقم، ومش هيتحسب لحد ما يتصلح.';
      if (lv === '' && i < lastFilled) {
        lenErr = 'برج ' + i + ' فارغ وبعده أطوال مدخلة — اتحسبت الأطوال المدخلة بس واترقمت من فوق، راجع الترتيب.';
        warnings.push(lenErr);
      } else if (lenErr) { warnings.push(lenErr); hasBlockingInputError = true; }
      fieldError('len' + i, lenErr);
      let pErr = parsedPlanted[i] && parsedPlanted[i].error ? parsedPlanted[i].message : '';
      if (pv !== '' && lv === '' && !pErr) {
        pErr = 'في جرر مزروعة لبرج ' + i + ' من غير طول برج — مش هتتحسب لحد ما تدخل طوله.';
        warnings.push(pErr);
      } else if (pErr) { warnings.push(pErr); hasBlockingInputError = true; }
      fieldError('planted' + i, pErr);
      if (parsedLen[i] && !parsedLen[i].error && parsedLen[i].value <= AREA_MAX_TOWER_M) {
        lengths.push(parsedLen[i].value);
        planted.push(parsedPlanted[i] && !parsedPlanted[i].error ? parsedPlanted[i].value : null);
        fieldIdx.push(i);
      }
    }
    const rwParsed = parseNumberInput($('ridgeWidth').value,
      { required: true, label: 'عرض الجرّة', min: 0, exclusiveMin: true });
    const fdParsed = parseNumberInput($('feddanM2').value,
      { required: true, label: 'حجم الفدان', min: 0, exclusiveMin: true });
    const nominalParsed = $('nominalFeddan').value.trim() === '' ? null
      : parseNumberInput($('nominalFeddan').value,
        { label: 'المساحة الاسمية', min: 0, exclusiveMin: true });
    const rw = rwParsed.value, fd = fdParsed.value;
    renderLenInfo(lengths, fieldIdx, rw, fd);
    const nominal = nominalParsed ? nominalParsed.value : null;
    const rwErr = rwParsed.error ? rwParsed.message : '';
    const fdErr = fdParsed.error ? fdParsed.message : '';
    const nomErr = nominalParsed && nominalParsed.error ? nominalParsed.message : '';
    fieldError('ridgeWidth', rwErr); fieldError('feddanM2', fdErr);
    fieldError('nominalFeddan', nomErr);
    [rwErr, fdErr, nomErr].forEach(e => { if (e) { warnings.push(e); hasBlockingInputError = true; } });
    for (let i = 1; i <= nTowers; i++) {
      const pv = parsedPlanted[i] && !parsedPlanted[i].error ? parsedPlanted[i].value : null;
      const lv = parsedLen[i] && !parsedLen[i].error ? parsedLen[i].value : null;
      if (pv != null && lv != null && rw != null && pv * rw > lv + 1e-9) {
        const msg = 'الجرر المزروعة في برج ' + i + ' (' + pv + ' × ' + rw + ' = ' +
          +(pv * rw).toFixed(3) + ' م) أكبر من طول البرج (' + lv +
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
      const ok = $('plantedOk' + i), el = $('planted' + i);
      const pv = parsedPlanted[i] && !parsedPlanted[i].error ? parsedPlanted[i].value : null;
      const lv = parsedLen[i] && !parsedLen[i].error ? parsedLen[i].value : null;
      if (!ok || !el) continue;
      const over = pv != null && ridgesByField[i] != null && pv > ridgesByField[i];
      if (over) {
        const msg = 'الجرر المزروعة في برج ' + i + ' (' + pv + ') أكتر من جرر البرج كلها (' +
          ridgesByField[i] + ') — قللها.';
        fieldError('planted' + i, msg); warnings.push(msg);
      }
      const recorded = pv != null && lv != null && lv <= AREA_MAX_TOWER_M &&
        !over && !(rw != null && pv * rw > lv + 1e-9);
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
      if (hasBlockingInputError) throw new Error(warnings.find(w =>
        w === NUMBER_UNREADABLE || /مطلوب|يجب أن يكون|لا يقل|لا يزيد|عدد صحيح/.test(w)) ||
        'راجع خانات الأرقام الموسومة.');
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
        if (has('fullFeddan')) parts.push(num(av(r.fullFeddan, r.fullHa), 3) + ' ' + unitAr() + ' دائرة فعلية');
        if (has('totalRidgesExact')) parts.push(num(r.totalRidgesExact, 3) + ' جرّة دقيق');
        if (has('totalRidges')) parts.push(num(r.totalRidges, 0) + ' جرّة');
        if (has('halfFeddan')) parts.push(num(av(r.halfFeddan, r.halfHa), 3) + ' ' + unitAr() + ' نصف دائرة');
        if (has('ridgeDensity')) parts.push('كثافة الجرر ' + num(av(r.densityFeddan, r.densityHa), 2) + ' جرّة/' + unitAr());
        top.innerHTML = parts.length ? 'الإجمالي: ' + parts.join(' · ') : '';
        top.hidden = !has('totalTop') || !parts.length;
      }
      /* إجمالي ثابت فوق، وكل نتيجة بعلامة اختيار لوحدها */
      const card = (id, label, val) => has(id)
        ? '<div class="card"><span>' + label + '</span><b>' + val + '</b></div>' : '';
      const cards = [
        card('radius', 'نصف القطر الفعلي (م) = مجموع الأطوال', num(r.radiusM, 2)),
        card('fullFeddan', 'مساحة الدائرة الفعلية — مساحة العجلة (' + unitAr() + ')', num(av(r.fullFeddan, r.fullHa), 3)),
        r.nominal ? card('nominalRadius', 'نصف القطر من المساحة الاسمية (م)', num(r.nominal.nominalRadiusM, 2)) : '',
        r.nominal ? card('radiusDiff', 'الفرق: الفعلي − الاسمي (م)', num(r.nominal.radiusDiffM, 2)) : '',
        r.nominal ? card('areaDiff', 'الفرق في المساحة عن الاسمية (%)', num(r.nominal.areaDiffPct, 2)) : '',
        card('totalRidgesExact', 'إجمالي عدد الجرر على نصف الدائرة (حساب دقيق)', num(r.totalRidgesExact, 3)),
        card('totalRidges', 'إجمالي عدد الجرر (مقرّب لأقرب رقم صحيح)', num(r.totalRidges, 0)),
        card('halfFeddan', 'مساحة نصف الدائرة (' + unitAr() + ')', num(av(r.halfFeddan, r.halfHa), 3)),
        card('ridgeDensity', 'كثافة الجرر (جرّة/' + unitAr() + ')', num(av(r.densityFeddan, r.densityHa), 2)),
        card('plantedRidges', 'عدد الجرر المزروعة (' + sideAr + ')', num(r.plantedRidges, 0)),
        card('plantedArea', 'مساحة المزروعة (' + unitAr() + ')', num(av(r.plantedFeddan, r.plantedHa), 3)),
        card('remainingRidges', 'عدد الجرر المتبقية', num(r.remainingRidges, 0)),
        card('remainingArea', 'مساحة المتبقية (' + unitAr() + ')', num(av(r.remainingFeddan, r.remainingHa), 3)),
      ].join('');
      const maxSlice = Math.max(...r.rows.map(x => av(x.areaFeddan, x.areaHa)), 0.000001);
      const sliceChart = has('sliceChart')
        ? '<div class="slice-chart" role="img" aria-label="رسم شرائح مساحة الأبراج: برج 1 ' +
          av(r.rows[0].areaFeddan, r.rows[0].areaHa).toFixed(3) + ' ' + unitAr() + ' وآخر برج ' +
          av(r.rows[r.rows.length - 1].areaFeddan, r.rows[r.rows.length - 1].areaHa).toFixed(3) + ' ' + unitAr() + '">' +
          '<h3>شرائح المساحة — القريب من السنتر أكبر من الطرف</h3>' +
          r.rows.map(x => '<div class="slice-row"><span class="slice-label">برج ' + num(x.tower, 0) +
            '</span><span class="slice-track"><span class="slice-bar" style="width:' +
            Math.max(2, av(x.areaFeddan, x.areaHa) / maxSlice * 100).toFixed(1) + '%"></span></span>' +
            '<span class="slice-value">' + num(av(x.areaFeddan, x.areaHa), 3) + ' ' + unitAr() + ' · ' +
            num(x.sharePct, 1) + '%</span></div>').join('') + '</div>' : '';
      const towerTable = has('towerTable')
        ? '<h3>توزيع الجرر والمساحة على الأبراج</h3><div class="tablewrap"><table><thead><tr><th>المرحلة</th><th>الطول (م)</th>' +
          '<th>عدد الجرر (دقيق)</th><th>عدد الجرر (صحيح)</th><th>الجرر الصحيحة التراكمي</th>' +
          '<th>من (م)</th><th>إلى (م)</th><th>المساحة التراكمية (' + unitAr() + ')</th>' +
          '<th>مساحة المرحلة (' + unitAr() + ')</th><th>مساحة الجرّة (' + unitAr() + ')</th>' +
          '<th>كثافة الجرر (جرّة/' + unitAr() + ')</th>' +
          '<th>طول الجرّة عند البداية (م)</th><th>طول الجرّة عند النهاية (م)</th></tr></thead><tbody>' +
          r.rows.map(x => '<tr><td data-label="المرحلة">برج ' + num(x.tower, 0) + '</td>' +
            '<td data-label="الطول (م)">' + num(x.lengthM, 2) + '</td>' +
            '<td data-label="عدد الجرر (دقيق)">' + num(x.ridgesExact, 3) + '</td>' +
            '<td data-label="عدد الجرر (صحيح)">' + num(x.ridges, 0) + '</td>' +
            '<td data-label="الجرر الصحيحة التراكمي">' + num(x.cumRidges, 0) + '</td>' +
            '<td data-label="من (م)">' + num(x.fromM, 2) + '</td>' +
            '<td data-label="إلى (م)">' + num(x.toM, 2) + '</td>' +
            '<td data-label="المساحة التراكمية (' + unitAr() + ')">' + num(av(x.cumFeddan, x.cumHa), 3) + '</td>' +
            '<td data-label="مساحة المرحلة (' + unitAr() + ')">' + num(av(x.areaFeddan, x.areaHa), 3) + '</td>' +
            '<td data-label="مساحة الجرّة (' + unitAr() + ')">' + num(av(x.ridgeAreaFeddan, x.ridgeAreaHa), 3) + '</td>' +
            '<td data-label="كثافة الجرر (جرّة/' + unitAr() + ')">' + num(av(x.densityFeddan, x.densityHa), 2) + '</td>' +
            '<td data-label="طول الجرّة عند البداية (م)">' + num(x.ridgeLenStartM, 2) + '</td>' +
            '<td data-label="طول الجرّة عند النهاية (م)">' + num(x.ridgeLenEndM, 2) + '</td></tr>').join('') +
          '<tr><td data-label="المرحلة">الإجمالي</td><td data-label="الطول (م)">' + num(r.radiusM, 2) +
          '</td><td data-label="عدد الجرر (دقيق)">' + num(r.totalRidgesExact, 3) +
          '</td><td data-label="عدد الجرر (صحيح)">' + num(r.totalRidges, 0) +
          '</td><td data-label="الجرر الصحيحة التراكمي">—</td><td data-label="من (م)">—</td>' +
          '<td data-label="إلى (م)">—</td><td data-label="المساحة التراكمية (' + unitAr() + ')">—</td>' +
          '<td data-label="مساحة المرحلة (' + unitAr() + ')">' + num(av(r.halfFeddan, r.halfHa), 3) +
          '</td><td data-label="مساحة الجرّة (' + unitAr() + ')">—</td>' +
          '<td data-label="كثافة الجرر (جرّة/' + unitAr() + ')">' + num(av(r.densityFeddan, r.densityHa), 2) + '</td>' +
          '<td data-label="طول الجرّة عند البداية (م)">—</td>' +
          '<td data-label="طول الجرّة عند النهاية (م)">—</td></tr>' +
          '</tbody></table></div>' : '';
      const plantedTable = has('plantedTable')
        ? '<h3>مساحة الجرر المزروعة في كل برج</h3><div class="tablewrap"><table><thead><tr>' +
          '<th>البرج</th><th>عدد جرر البرج</th><th>الجرر المزروعة</th><th>من بعد (م)</th>' +
          '<th>إلى بعد (م)</th><th>المساحة (' + unitAr() + ')</th>' +
          '<th>نسبة المزروع من البرج %</th><th>الجرر المتبقية في البرج</th><th>تنبيه</th>' +
          '</tr></thead><tbody>' +
          r.rows.map(x => x.plantedInput == null
            ? '<tr><td data-label="البرج">برج ' + num(x.tower, 0) + '</td>' +
              '<td data-label="عدد جرر البرج">' + num(x.ridges, 0) + '</td>' +
              '<td data-label="الجرر المزروعة">—</td><td data-label="من بعد (م)">—</td>' +
              '<td data-label="إلى بعد (م)">—</td><td data-label="المساحة (' + unitAr() + ')">—</td>' +
              '<td data-label="نسبة المزروع من البرج %">—</td>' +
              '<td data-label="الجرر المتبقية في البرج">—</td><td data-label="تنبيه"></td></tr>'
            : '<tr><td data-label="البرج">برج ' + num(x.tower, 0) + '</td>' +
              '<td data-label="عدد جرر البرج">' + num(x.ridges, 0) + '</td>' +
              '<td data-label="الجرر المزروعة">' + num(x.plantedInput, 0) + '</td>' +
              '<td data-label="من بعد (م)">' + num(x.plantedFromM, 2) + '</td>' +
              '<td data-label="إلى بعد (م)">' + num(x.plantedToM, 2) + '</td>' +
              '<td data-label="المساحة (' + unitAr() + ')">' + num(av(x.plantedFeddan, x.plantedHa), 3) + '</td>' +
              '<td data-label="نسبة المزروع من البرج %">' + num(x.plantedPct, 2) + '</td>' +
              '<td data-label="الجرر المتبقية في البرج">' + num(x.remainingRidges, 0) + '</td>' +
              '<td data-label="تنبيه">' + x.plantedWarning + '</td></tr>').join('') +
          '<tr><td data-label="البرج">الإجمالي</td>' +
          '<td data-label="عدد جرر البرج">' + num(r.totalRidges, 0) + '</td>' +
          '<td data-label="الجرر المزروعة">' + num(r.plantedRidges, 0) + '</td>' +
          '<td data-label="من بعد (م)">—</td><td data-label="إلى بعد (م)">—</td>' +
          '<td data-label="المساحة (' + unitAr() + ')">' + num(av(r.plantedFeddan, r.plantedHa), 3) + '</td>' +
          '<td data-label="نسبة المزروع من البرج %">—</td>' +
          '<td data-label="الجرر المتبقية في البرج">—</td><td data-label="تنبيه"></td></tr>' +
          '</tbody></table></div>' +
          '<h3>المتبقي من نصف الدائرة</h3><div class="cards">' +
          '<div class="card"><span>مساحة نصف الدائرة (' + unitAr() + ')</span><b>' + num(av(r.halfFeddan, r.halfHa), 3) + '</b></div>' +
          '<div class="card"><span>المساحة المتبقية (' + unitAr() + ')</span><b>' + num(av(r.remainingFeddan, r.remainingHa), 3) + '</b></div>' +
          '<div class="card"><span>الجرر المتبقية</span><b>' + num(r.remainingRidges, 0) + '</b></div>' +
          '<div class="card"><span>كثافة الجرر (جرّة/' + unitAr() + ')</span><b>' + num(av(r.densityFeddan, r.densityHa), 2) + '</b></div></div>' +
          '<p class="note">اكتب عدد الجرر المزروعة في كل برج، وسيبه فاضي للبرج اللي ماتزرعش. ' +
          'لو الجرر المزروعة = كل جرر البرج بتتحسب مساحة البرج كاملة. الزراعة ' + sideAr +
          '، وعرض المزروعة = عددها × عرض الجرّة.</p>' : '';
      const detailTable = has('towerDetail')
        ? '<div class="tablewrap"><table><thead><tr><th>البرج</th><th>من–إلى (م)</th>' +
          '<th>طول الجرّة عند البداية (م)</th><th>طول الجرّة عند النهاية (م)</th>' +
          '<th>نسبة البرج من الإجمالي %</th><th>كثافة الجرر (جرّة/' + unitAr() + ')</th>' +
          '<th>المساحة التراكمية (' + unitAr() + ')</th>' +
          '<th>عدد الجرر المزروعة</th><th>مساحة المزروعة (' + unitAr() + ')</th><th>عدد الجرر المتبقية</th>' +
          '<th>مساحة المتبقية (' + unitAr() + ')</th></tr></thead><tbody>' +
          r.rows.map(x => '<tr><td data-label="البرج">' + num(x.tower, 0) + '</td>' +
            '<td data-label="من–إلى (م)">' + num(x.fromM, 1) + '–' + num(x.toM, 1) + '</td>' +
            '<td data-label="طول الجرّة عند البداية (م)">' + num(x.ridgeLenStartM, 2) + '</td>' +
            '<td data-label="طول الجرّة عند النهاية (م)">' + num(x.ridgeLenEndM, 2) + '</td>' +
            '<td data-label="نسبة البرج من الإجمالي %">' + num(x.sharePct, 2) + '</td>' +
            '<td data-label="كثافة الجرر (جرّة/' + unitAr() + ')">' + num(av(x.densityFeddan, x.densityHa), 2) + '</td>' +
            '<td data-label="المساحة التراكمية (' + unitAr() + ')">' + num(av(x.cumFeddan, x.cumHa), 3) + '</td>' +
            '<td data-label="عدد الجرر المزروعة">' + num(x.plantedRidges, 0) + '</td>' +
            '<td data-label="مساحة المزروعة (' + unitAr() + ')">' + num(av(x.plantedFeddan, x.plantedHa), 3) + '</td>' +
            '<td data-label="عدد الجرر المتبقية">' + num(x.remainingRidges, 0) + '</td>' +
            '<td data-label="مساحة المتبقية (' + unitAr() + ')">' + num(av(x.remainingFeddan, x.remainingHa), 3) + '</td></tr>').join('') +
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
        r.feddanM2 + ' م² · نصف الدائرة ' + av(r.halfFeddan, r.halfHa).toFixed(3) +
        ' ' + unitAr() + ' · العجلة الكاملة ' + av(r.fullFeddan, r.fullHa).toFixed(3) + ' ' + unitAr() +
        ' · كثافة الجرر ' + av(r.densityFeddan, r.densityHa).toFixed(2) + ' جرّة/' + unitAr() + '</p><p>النتائج تقديرية نظرية، ويُنصح بمراجعة مهندس الري وقياسات ميدانية قبل التنفيذ.</p>';
      if (window.SaylShare) SaylShare.setResults(() => [
        'سَيل — إجماليات حاسبة المساحات',
        'عدد الأبراج: ' + r.rows.length + ' — نصف القطر الفعلي: ' + r.radiusM.toFixed(2) + ' م',
        'مساحة الدائرة الفعلية: ' + av(r.fullFeddan, r.fullHa).toFixed(3) + ' ' + unitAr(),
        'إجمالي عدد الجرر على نصف الدائرة (دقيق): ' + r.totalRidgesExact.toFixed(3) +
          ' — مقرّب: ' + r.totalRidges,
        'مساحة نصف الدائرة: ' + av(r.halfFeddan, r.halfHa).toFixed(3) + ' ' + unitAr() +
          ' — كثافة الجرر: ' + av(r.densityFeddan, r.densityHa).toFixed(2) + ' جرّة/' + unitAr(),
        'مساحة العجلة: ' + av(r.fullFeddan, r.fullHa).toFixed(3) + ' ' + unitAr(),
        'عدد الجرر المزروعة: ' + r.plantedRidges + ' — مساحة المزروعة: ' + av(r.plantedFeddan, r.plantedHa).toFixed(3) + ' ' + unitAr(),
        'عدد الجرر المتبقية: ' + r.remainingRidges + ' — مساحة المتبقية: ' + av(r.remainingFeddan, r.remainingHa).toFixed(3) + ' ' + unitAr()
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
          if (chosen0.includes('fullFeddan')) parts0.push(num(0, 3) + ' ' + unitAr() + ' دائرة فعلية');
          if (chosen0.includes('totalRidgesExact')) parts0.push(num(0, 3) + ' جرّة دقيق');
          if (chosen0.includes('totalRidges')) parts0.push(num(0, 0) + ' جرّة');
          if (chosen0.includes('halfFeddan')) parts0.push(num(0, 3) + ' ' + unitAr() + ' نصف دائرة');
          if (chosen0.includes('ridgeDensity')) parts0.push('كثافة الجرر ' + num(0, 2) + ' جرّة/' + unitAr());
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
      areaUnit: areaUnitNow(),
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
    if ($('areaUnit')) $('areaUnit').value = st.areaUnit;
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
    /* زر صغير واحد يكشف الشرح والأدوات والأمثلة والإدخال السريع وفلتر النتيجة */
    const areaMoreToggle = $('areaMoreToggle');
    if (areaMoreToggle) areaMoreToggle.addEventListener('click', () => {
      const open = areaMoreToggle.getAttribute('aria-expanded') !== 'true';
      ['areaMoreTop', 'areaDetailFilter'].forEach(id => { if ($(id)) $(id).hidden = !open; });
      areaMoreToggle.setAttribute('aria-expanded', String(open));
      areaMoreToggle.textContent = open ? 'إخفاء المزيد' : 'المزيد';
    });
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
        if (['halfFeddan','fullFeddan'].includes(cb.dataset.areaResult) &&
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
        if (id === 'halfFeddan') cb.checked = mode === 'half' || mode === 'both';
        if (id === 'fullFeddan') cb.checked = mode === 'full' || mode === 'both';
      });
      renderArea(); saveAreaSettings();
    });
    if ($('areaUnit')) $('areaUnit').addEventListener('change', () => {
      renderArea(); saveAreaSettings('اتحفظت وحدة عرض المساحات: ' + unitAr() + '.');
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
      const r = exportGuard(); if (r) downloadArea('sayl-area.csv', areaCsvText(r, areaUnitNow()), 'text/csv;charset=utf-8');
    });
    if ($('areaExcel')) $('areaExcel').addEventListener('click', () => {
      const r = exportGuard(); if (r) downloadArea('sayl-area.xls', areaExcelText(r, areaUnitNow()), 'application/vnd.ms-excel;charset=utf-8');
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
  AREA_CIRCLE_COLORS, areaCircleGeometry, areaSectorPath, areaStripGeometry,
  areaStripPath, areaChordLinePath, areaZoomStripGeometry };
