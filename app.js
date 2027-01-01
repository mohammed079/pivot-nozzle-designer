'use strict';
/* سَيل — محرك عام بالمعادلات.
   الأساس: تصرف مطلوب بمساحة الحلقة، احتكاك Hazen-Williams قطعة قطعة،
   q = k·n²·√P، مقاسات كاملة لأقرب مقاس موجود افتراضيًا بلا إجبار تدرج، وup97 خيار صريح، وأنصاف اختيارية مطفأة افتراضيًا. لا جداول مصنّع خلية بخلية،
   وغير الموثّق مخفي من الواجهة تمامًا حتى يتوثق بمصدر رسمي أو قياس حاسم. */
const FAMILIES_DATA = (typeof FAMILIES !== 'undefined') ? FAMILIES
  : (typeof require !== 'undefined' ? require('./families.js') : []);
/* ثوابت التحويل معرّفة مرة واحدة في units.js (يتحمّل قبل app.js وspeed.js
   في المتصفح)؛ في Node تُجلب منه وتوضع على global بلا إعادة تعريف. */
if (typeof PSI_TO_BAR === 'undefined' && typeof require !== 'undefined') {
  const u = require('./units.js');
  global.GPM_TO_M3H = u.GPM_TO_M3H; global.PSI_TO_BAR = u.PSI_TO_BAR;
  global.normalizeDigits = u.normalizeDigits;
  global.normalizeNumberText = u.normalizeNumberText;
  global.parseNumberInput = u.parseNumberInput;
  global.numericValue = u.numericValue;
  global.NUMBER_UNREADABLE = u.NUMBER_UNREADABLE;
}

const PSI_PER_M = 1.42233; // رأس ماء: 1 م ≈ 1.42233 psi
const SYSTEMS = {
  senninger_up3: { label: 'Senninger UP3 — المقاس n/64 بوصة', denominator: 64, k: 0.0071,
    kBasis: 'معامل كل مقاس K(n) في q=K(n)·√P للمقاسات #4–25: #6–25 من جدول SENNPAQ II، و#4 K=0.1112 و#5 K=0.1752 والأنصاف #4.5–16.5 بمعاملاتها الصريحة من كتالوج Senninger Pivot Irrigation Products (متري)، ديسمبر 2026، ص6 «UP3 Nozzle Flows» بملاءمة q/√P، والأنصاف الأعلى باستيفاء K/n² بين الجارين داخل #4–25 فقط، ولا يُختار مقاس خارج مدى الجدول',
    source: 'https://www.hunterirrigation.com/sites/default/files/2026-12/senninger-pivot-irrigation-products-metric.pdf' },
  nelson_3tn_3nv: { label: 'Nelson 3TN/3NV — المقاس n/128 بوصة', denominator: 128, k: 0.00174,
    kBasis: 'معامل كل مقاس K(n) في q=K(n)·√P للمقاسات #9–50 مشتقًا بملاءمة q/√P من جدول Nelson 3TN/3NV الرسمي طبعة 6/23، ولا أنصاف لهذا النظام، ولا يُختار مقاس خارج #9–50',
    source: 'https://nelsonirrigation.com/library/3TN_3NV%20NOZZLE%20CHART.pdf' },
  komet_rapid_fit: { label: 'Komet Rapid Fit — المقاس n/128 بوصة', denominator: 128, k: 0.00178,
    kBasis: 'معامل كل مقاس K(n) في q=K(n)·√P للمقاسات #8–52 مشتقًا بملاءمة q/√P من جدول Komet Rapid Fit الرسمي الحي (بلا رقم طبعة)، ولا أنصاف لهذا النظام، ولا يُختار مقاس خارج #8–52؛ Rif. 597 يختلف في #8–#13 فتلك المقاسات موسومة متعارضة المصدر',
    source: 'https://www.kometirrigation.com/en/products/rapid-fit-nozzles' },
};

/* جداول تصرف كل شركة/عائلة على حدة — ممنوع خلط معامل شركة بأخرى.
   Senninger أولًا بمعاملات جدول SENNPAQ II — UP3. Nelson وKomet:
   K(n) ملاءمة أقل مربعات لصيغة q=K(n)·√P على خلايا جدول المصنّع الرسمي
   (Nelson طبعة 6/23 عند 6–50 psi؛ Komet الصفحة الحية عند 6/10/15/20 psi).
   RainTek RVN من عمود 15 psi الموثق في كتالوج RainTek 2024 ص17 وحده،
   لا من جدول Nelson. الأنصاف لSenninger UP3 فقط داخل مدى جدوله باستيفاء K/n² بين الجارين؛
   ولا يُختار مقاس خارج مدى الجدول المنشور للعائلة. */
const UP3_SIZE_K = { 4: 0.1112, 5: 0.1752, 6: 0.2527, 7: 0.3452, 8: 0.452, 9: 0.5734, 10: 0.7085,
  11: 0.8596, 12: 1.0243, 13: 1.2033, 14: 1.398, 15: 1.6051, 16: 1.8277,
  17: 2.0641, 18: 2.3145, 19: 2.5774, 20: 2.8534, 21: 3.1412, 22: 3.4409,
  23: 3.7532, 24: 4.0729, 25: 4.4102 };
/* معاملات أنصاف صريحة من كتالوج Senninger المتري ديسمبر 2026 ص6؛
   ما فوق #16.5 يبقى باستيفاء K/n² بين المقاسين الكاملين المجاورين. */
const UP3_HALF_K = { 4.5: 0.1416, 5.5: 0.2121, 6.5: 0.2975, 7.5: 0.3970,
  8.5: 0.5115, 9.5: 0.6401, 10.5: 0.7828, 11.5: 0.9401, 12.5: 1.1124,
  13.5: 1.2990, 14.5: 1.5003, 15.5: 1.7151, 16.5: 1.9451 };
const NELSON_SIZE_K = { 9: 0.1379, 10: 0.1698, 11: 0.2046, 12: 0.2485, 13: 0.2911, 14: 0.3338, 15: 0.3901, 16: 0.4423, 17: 0.4994, 18: 0.5534, 19: 0.6233, 20: 0.6936, 21: 0.7521, 22: 0.8334, 23: 0.9048, 24: 0.9980, 25: 1.0768, 26: 1.1703, 27: 1.2546, 28: 1.3661, 29: 1.4607, 30: 1.5636, 31: 1.6558, 32: 1.7801, 33: 1.8977, 34: 2.0156, 35: 2.1246, 36: 2.2326, 37: 2.3846, 38: 2.5218, 39: 2.6625, 40: 2.7984, 41: 2.9641, 42: 3.1014, 43: 3.2503, 44: 3.3997, 45: 3.5624, 46: 3.7212, 47: 3.9102, 48: 4.0670, 49: 4.2088, 50: 4.3982 };
const KOMET_SIZE_K = { 8: 0.0991, 9: 0.1399, 10: 0.1757, 11: 0.2102, 12: 0.2506, 13: 0.2927, 14: 0.3460, 15: 0.3923, 16: 0.4513, 17: 0.5082, 18: 0.5755, 19: 0.6437, 20: 0.7144, 21: 0.7871, 22: 0.8679, 23: 0.9486, 24: 1.0356, 25: 1.1114, 26: 1.2060, 27: 1.2932, 28: 1.4044, 29: 1.4962, 30: 1.6110, 31: 1.7133, 32: 1.8173, 33: 1.8764, 34: 2.0079, 35: 2.1426, 36: 2.2743, 37: 2.3987, 38: 2.5366, 39: 2.6737, 40: 2.8134, 41: 2.9532, 42: 3.0974, 43: 3.2735, 44: 3.4368, 45: 3.5624, 46: 3.7516, 47: 3.8917, 48: 4.0661, 49: 4.2377, 50: 4.4121, 51: 4.5610, 52: 4.7510 };
const RAINTEK_RVN_SIZE_K = { 9: 0.1368, 10: 0.1704, 11: 0.2040, 12: 0.2479, 13: 0.2918, 14: 0.3331, 15: 0.3899, 16: 0.4415, 17: 0.4983, 18: 0.5525, 19: 0.6223, 20: 0.6946, 21: 0.7514, 22: 0.8340, 23: 0.9037, 24: 0.9966, 25: 1.0767, 26: 1.1696, 27: 1.2548, 28: 1.3659, 29: 1.4614, 30: 1.5647, 31: 1.6551, 32: 1.7790, 33: 1.8978, 34: 2.0165, 35: 2.1250, 36: 2.2334, 37: 2.3858, 38: 2.5226, 39: 2.6620, 40: 2.7989, 41: 2.9641, 42: 3.1010, 43: 3.2507, 44: 3.4005, 45: 3.5631, 46: 3.7206, 47: 3.9091, 48: 4.0666, 49: 4.2086, 50: 4.3971 };
const FLOW_TABLES = {
  senninger_up3: { id: 'senninger_up3', brand: 'Senninger', table: 'SENNPAQ II — UP3',
    edition: 'جدول SENNPAQ II — UP3 + كتالوج Senninger Pivot Irrigation Products (متري) ديسمبر 2026 ص6 لمقاسات #4 و#5 والأنصاف #4.5–16.5', range: [4, 25], coefficients: UP3_SIZE_K,
    fallbackK: 0.0071, source: SYSTEMS.senninger_up3.source,
    text: SYSTEMS.senninger_up3.kBasis },
  nelson_3tn_3nv: { id: 'nelson_3tn_3nv', brand: 'Nelson', table: '3TN/3NV Nozzle Chart',
    edition: 'طبعة 6/23', range: [9, 50], coefficients: NELSON_SIZE_K,
    fallbackK: 0.00174, source: SYSTEMS.nelson_3tn_3nv.source,
    text: SYSTEMS.nelson_3tn_3nv.kBasis },
  komet_rapid_fit: { id: 'komet_rapid_fit', brand: 'Komet', table: 'Rapid Fit Nozzles',
    edition: 'صفحة المصنّع الحية بلا رقم طبعة؛ Rif. 597 يختلف في #8–#13',
    range: [8, 52], coefficients: KOMET_SIZE_K, fallbackK: 0.00178,
    disputed: [8, 13], source: SYSTEMS.komet_rapid_fit.source,
    text: SYSTEMS.komet_rapid_fit.kBasis },
  raintek_rvn: { id: 'raintek_rvn', brand: 'RainTek', table: 'RVN Nozzle Chart',
    edition: 'كتالوج RainTek Pivot Sprinkler 2024، ص17',
    range: [9, 50], coefficients: RAINTEK_RVN_SIZE_K, fallbackK: 0.00173,
    source: 'https://www.raintekglobal.com/uploads/202501/PIVOT-SPRINKLER-CATALOG_1735887041_WNo.pdf',
    text: 'معامل كل مقاس K(n) في q=K(n)·√P للمقاسات #9–50 من عمود 15 psi في جدول RainTek RVN بكتالوج 2024 ص17، ولا أنصاف لهذا النظام، ولا يُختار مقاس خارج #9–50؛ جدولها إعادة تسمية موثقة فلا يُستخدم معامل Nelson باسمها' },
};
/* العائلة تحدد جدولها: عائلات UP3 على جدول Senninger، و3TN/3NV على Nelson،
   وRapid Fit على Komet، وRVN على جدول RainTek. أجهزة الطرف بالمليمتر
   (KPW/Twin Max) لها جداول رسمية بالمليمتر لا تُحجَّم هنا كباقة، فتوسم تقريبية
   ولا تأخذ معامل Rapid Fit. العائلات بلا جدول رسمي وجدته الدراسة تبقى
   بالمعادلة الحالية موسومة تقريبية، ولا تستعير جدول شركة أخرى. */
function flowBasisFor(systemId, familyId = null) {
  const family = familyId ? FAMILIES_DATA.find(f => f.id === familyId) : null;
  if (family && family.flowBasis) {
    const fb = family.flowBasis;
    if (fb.kind === 'table' && FLOW_TABLES[fb.tableId]) return FLOW_TABLES[fb.tableId];
    return { id: null, brand: family.brand, table: fb.table || null,
      edition: fb.edition || null, range: fb.range || null, coefficients: null,
      fallbackK: SYSTEMS[systemId] ? 29.84 * 0.95 / (SYSTEMS[systemId].denominator ** 2) : null,
      source: fb.source || family.source || null, approximate: true,
      text: fb.text };
  }
  return FLOW_TABLES[systemId] || { id: null, brand: null, table: null, edition: null,
    range: null, coefficients: null, fallbackK: SYSTEMS[systemId] ? 29.84 * 0.95 / (SYSTEMS[systemId].denominator ** 2) : null,
    source: SYSTEMS[systemId] ? SYSTEMS[systemId].source : null, approximate: true,
    text: 'لا جدول تصرف رسمي لهذا النظام في الموقع؛ المعادلة الحالية تقريبية موسومة' };
}
function nozzleCoeff(systemId, n, familyId = null) {
  if (!(n > 0)) return 0;
  const table = flowBasisFor(systemId, familyId);
  if (table.coefficients && n >= table.range[0] && n <= table.range[1]) {
    if (Number.isInteger(n)) return table.coefficients[n];
    if (table.id === 'senninger_up3' && UP3_HALF_K[n] != null) return UP3_HALF_K[n];
    const lo = Math.floor(n), hi = Math.ceil(n);
    const cLo = table.coefficients[lo] / (lo * lo),
      cHi = table.coefficients[hi] / (hi * hi);
    return (cLo + (cHi - cLo) * (n - lo)) * n * n;
  }
  return table.fallbackK * n * n;
}
function flowCoeffApproximate(systemId, n, familyId = null) {
  const table = flowBasisFor(systemId, familyId);
  return !table.coefficients || n < table.range[0] || n > table.range[1];
}
/* عكس q=K(n)·√P للمقاس المستمر بجدول العائلة نفسه داخل مداه،
   ولا يُختار مقاس خارج مدى الجدول. */
function continuousNozzleSize(systemId, q, pPsi, familyId = null) {
  const target = q / Math.sqrt(Math.max(pPsi, 0.01));
  const table = flowBasisFor(systemId, familyId);
  if (table.coefficients && target >= table.coefficients[table.range[0]] &&
      target <= table.coefficients[table.range[1]]) {
    let lo = table.range[0], hi = table.range[1];
    for (let it = 0; it < 80; it++) {
      const mid = (lo + hi) / 2;
      if (nozzleCoeff(systemId, mid, familyId) < target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }
  return Math.sqrt(target / table.fallbackK);
}
function hwPsi(Qgpm, Lm, C, IDm) {
  if (Qgpm <= 0 || Lm <= 0) return 0;
  const Q = Qgpm * 6.30902e-5; // m³/s
  return 10.67 * Lm * Math.pow(Q, 1.852) / (Math.pow(C, 1.852) * Math.pow(IDm, 4.8704)) * PSI_PER_M;
}
/* مساعد قطر اختياري فقط: ID = OD − 2t. لا يدخل الحساب ولا يملأ خانة
   القطر الداخلي من نفسه؛ واجهة الشيت تستدعيه عند ضغط زر صريح فقط. */
function pipeInnerDiameterMm(outerMm, wallMm) {
  const outer = parseNumberInput(outerMm, { required: true,
    label: 'القطر الخارجي للأنبوب', min: 0, exclusiveMin: true });
  if (outer.error) throw new Error(outer.message);
  const wall = parseNumberInput(wallMm, { required: true,
    label: 'سماكة جدار الأنبوب', min: 0, exclusiveMin: true });
  if (wall.error) throw new Error(wall.message);
  const innerMm = Number((outer.value - 2 * wall.value).toFixed(6));
  if (!(innerMm > 0)) throw new Error(
    'سماكة جدار الأنبوب كبيرة: القطر الداخلي = الخارجي − 2×السماكة يجب أن يكون أكبر من صفر.');
  return { outerMm: outer.value, wallMm: wall.value, innerMm };
}
/* فقد خرطوم الدروب والوصلة: اختياري كليًا. بلا قطر داخلي مدخل لا فقد
   محسوبًا ويبقى مسار main حرفيًا؛ وبقطر مدخل: احتكاك Hazen–Williams على
   الطول الفعلي (الفارغ = طول الدروب) بمعامل C (الفارغ 140 افتراض معلن)،
   زائد فقد موضعي K·v²/(2g) للرقبة/الوصلة (الفارغ صفر). الفقد بتصرف
   الرشاش الواحد، فالمزدوج كل جانب بتصرفه في خرطومه. */
function normalizeDropHose(input, dropM) {
  const raw = {
    idMm: input.dropHoseIdMm, lengthM: input.dropHoseLengthM,
    C: input.dropHoseC, fittingK: input.dropFittingK };
  const blank = v => v == null || v === '';
  if (Object.values(raw).every(blank))
    return { enabled: false, idMm: null, lengthM: null, C: null, fittingK: 0,
      lengthExplicit: false, cExplicit: false, fittingKExplicit: false,
      basis: 'فقد خرطوم الدروب والوصلات غير محسوب: لم يُدخل قطر داخلي للخرطوم' };
  if (blank(raw.idMm)) throw new Error(
    'قطر خرطوم الدروب الداخلي مطلوب لحساب فقده؛ اكتبه بالمليمتر أو اترك خانات الخرطوم كلها فارغة ليبقى الفقد غير محسوب.');
  const parse = (v, label, opts) => {
    const parsed = parseNumberInput(v, { label, ...opts });
    if (parsed.error) throw new Error(parsed.message);
    return parsed.value;
  };
  const idMm = parse(raw.idMm, 'القطر الداخلي لخرطوم الدروب', { min: 0, exclusiveMin: true, max: 200 });
  const lengthExplicit = !blank(raw.lengthM), cExplicit = !blank(raw.C),
    fittingKExplicit = !blank(raw.fittingK);
  const lengthM = lengthExplicit
    ? parse(raw.lengthM, 'طول خرطوم الدروب الفعلي', { min: 0, max: 20 }) : dropM;
  const C = cExplicit ? parse(raw.C, 'معامل احتكاك خرطوم الدروب C', { min: 80, max: 160 }) : 140;
  const fittingK = fittingKExplicit
    ? parse(raw.fittingK, 'معامل الفقد الموضعي K للوصلة/الرقبة', { min: 0, max: 50 }) : 0;
  const enabled = lengthM > 0 || fittingK > 0;
  return { enabled, idMm, lengthM, C, fittingK, lengthExplicit, cExplicit, fittingKExplicit,
    basis: enabled
      ? 'فقد خرطوم دروب محسوب لكل رشاش: قطر داخلي ' + idMm + ' مم، طول فعلي ' + lengthM +
        ' م' + (lengthExplicit ? '' : ' (= طول الدروب لفراغ خانته)') + '، C=' + C +
        (cExplicit ? '' : ' (افتراض معلن لفراغ خانته)') +
        '، احتكاك Hazen–Williams بتصرف الرشاش الواحد، وفقد موضعي K=' + fittingK +
        ' × v²/(2g) للوصلة/الرقبة' + (fittingKExplicit ? '' : ' (صفر لفراغ خانته)')
      : 'فقد خرطوم الدروب صفر: طوله الفعلي ومعامل K كلاهما صفر رغم إدخال قطره' };
}
function dropHoseLossPsi(qGpm, hose) {
  if (!hose || !hose.enabled || !(qGpm > 0)) return 0;
  const idM = hose.idMm / 1000;
  const friction = hwPsi(qGpm, hose.lengthM, hose.C, idM);
  if (!(hose.fittingK > 0)) return friction;
  const velocityMps = qGpm * 6.30902e-5 / (Math.PI * idM * idM / 4);
  return friction + hose.fittingK * velocityMps * velocityMps / (2 * 9.80665) * PSI_PER_M;
}
/* نمط سدادات بحر: مواضع أنبوب مسدودة بصيغة مدى/تناوب/قائمة، مفصولة بـ + أو فاصلة:
   «1-8+alt» سد أول 8 ثم سد بالتناوب في الباقي (يبقى أول باقٍ رشاشًا)،
   «alt:1-22» تناوب داخل مدى، «even»/«odd» سد الزوجي/الفردي، «3+5+9» أو «3,5,9» قائمة مواضع.
   الفاصلتان مقبولتان معًا لأن وصفة الموقع تكتب قائمة السدادات بفواصل،
   فيجب أن يعيد البارسر قراءة نص الموقع نفسه (round-trip).
   المواضع ترقيمها داخل البحر من 1 عند جهة المركز. */
function parsePlugPattern(pattern, cnt) {
  const plugs = new Set();
  if (pattern == null || pattern === '') return plugs;
  const add = n => {
    if (!Number.isInteger(n) || n < 1 || n > cnt)
      throw new Error('موضع سدادة خارج مدى البحر 1–' + cnt + ': ' + n);
    plugs.add(n);
  };
  if (Array.isArray(pattern)) { pattern.forEach(add); return plugs; }
  normalizeDigits(pattern).split(/[+,،]/).map(s => s.trim().toLowerCase()).filter(Boolean).forEach(tok => {
    let m;
    if (tok === 'alt') {
      const rest = [];
      for (let i = 1; i <= cnt; i++) if (!plugs.has(i)) rest.push(i);
      rest.forEach((n, i) => { if (i % 2 === 1) add(n); });
    } else if ((m = tok.match(/^alt:(\d+)-(\d+)$/))) {
      for (let i = +m[1]; i <= +m[2]; i++) if ((i - +m[1]) % 2 === 1) add(i);
    } else if (tok === 'even' || tok === 'odd') {
      for (let i = 1; i <= cnt; i++) if ((i % 2 === 0) === (tok === 'even')) add(i);
    } else if ((m = tok.match(/^(\d+)-(\d+)$/))) {
      if (+m[2] < +m[1]) throw new Error('مدى سدادات مقلوب: ' + tok);
      for (let i = +m[1]; i <= +m[2]; i++) add(i);
    } else if (/^\d+$/.test(tok)) add(+tok);
    else throw new Error('نمط سدادات غير مفهوم: ' + tok + ' — مثال: 1-8+alt أو alt:1-22 أو even');
  });
  return plugs;
}
/* بحر بصيغتين: [طول, مواضع أنبوب, {plugs, firstOffsetM}] أو كائن مكافئ.
   العدد دائمًا مواضع أنبوب لا رشاشات؛ الرشاشات = المواضع ناقص السدادات. */
/* normalizeDigits وparseNumberInput من units.js: normalizer واحد لكل قراءة رقم. */
/* علامات مخارج خاصة: مفرد أو مدى في إدخال واحد، مثل «25:pc» و«1-27:plug».
   برقم الجهاز كله في الخانة العامة، وبرقم داخل البحر في خانة كل بحر؛
   cnt إن أُعطي يفرض حدود البحر، والتعارض على موضع واحد خطأ صريح. */
function parseOutletMarks(input, cnt = null) {
  const marks = {};
  if (input == null || input === '') return marks;
  const add = (from, to, mark, raw) => {
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from ||
        to > 100000 || to - from > 10000 || (cnt != null && to > cnt))
      throw new Error('علامة مخرج خارج المدى' + (cnt != null ? ' 1–' + cnt : '') + ': ' + raw);
    for (let n = from; n <= to; n++) {
      if (marks[n] && marks[n] !== mark)
        throw new Error('علامتان متعارضتان على المخرج ' + n + ': ' + marks[n] + ' و' + mark);
      marks[n] = mark;
    }
  };
  const entry = raw => {
    const txt = normalizeDigits(raw).trim(); if (!txt) return;
    const m = txt.match(/^(\d+)\s*(?:[-–—]\s*(\d+))?\s*[:=]\s*(pc|plug|dual)$/i);
    if (!m) throw new Error('علامة غير مفهومة: ' + txt +
      ' — اكتب رقمًا أو مدى ثم pc أو plug أو dual، مثل 1-27:plug.');
    add(+m[1], m[2] == null ? +m[1] : +m[2], m[3].toLowerCase(), txt);
  };
  if (typeof input === 'string') input.split(/[,;\n،؛]+/).forEach(entry);
  else if (Array.isArray(input)) input.forEach(x => {
    if (typeof x === 'string') entry(x);
    else if (x && typeof x === 'object') Object.entries(x).forEach(([k, v]) => entry(k + ':' + v));
    else throw new Error('علامة غير مفهومة: ' + x);
  });
  else if (typeof input === 'object') Object.entries(input).forEach(([k, v]) => entry(k + ':' + v));
  else throw new Error('علامات مخارج غير مفهومة: ' + input);
  return marks;
}
function formatOutletMarks(input, cnt = null) {
  const marks = parseOutletMarks(input, cnt);
  const nums = Object.keys(marks).map(Number).sort((a, b) => a - b), parts = [];
  for (let i = 0; i < nums.length;) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1 &&
      marks[nums[j + 1]] === marks[nums[i]]) j++;
    parts.push((j > i ? nums[i] + '-' + nums[j] : nums[i]) + ':' + marks[nums[i]]); i = j + 1;
  }
  return parts.join(', ');
}
/* سد بالتناوب يضيف الزوجي إلى السدادات الموجودة ولا يستبدلها:
   plug القديمة كلها تبقى، وpc/dual تبقى على الفردي فقط لأن الزوجي صار مسدودًا. */
function addAlternatePlugs(cnt, existingPlugs, marksText) {
  const plugs = new Set((existingPlugs || []).filter(n => Number.isInteger(n) && n >= 1));
  for (let n = 2; n <= cnt; n += 2) plugs.add(n);
  let marks = marksText || '';
  try {
    const all = parseOutletMarks(marks);
    marks = formatOutletMarks(Object.fromEntries(Object.entries(all)
      .filter(([n, mark]) => mark === 'plug' || +n % 2 === 1)));
  } catch (e) { /* نص غير مقروء يبقى لرسالة الخطأ، لا يُستبدل بصمت */ }
  return { plugs: [...plugs].sort((a, b) => a - b), marks };
}
function normalizeSpan(span) {
  let len, cnt, opts = {};
  if (Array.isArray(span)) { [len, cnt, opts = {}] = span; }
  else if (span && typeof span === 'object') {
    len = span.lengthM != null ? span.lengthM : span.len;
    cnt = span.outlets != null ? span.outlets : span.cnt;
    opts = span;
  }
  const lenParsed = parseNumberInput(len, { required: true, label: 'طول البحر', min: 0, exclusiveMin: true });
  const cntParsed = parseNumberInput(cnt, { required: true, label: 'عدد البخاخات', integer: true, min: 0 }); /* صفر = بحر بلا بخاخات */
  if (lenParsed.error) throw new Error(lenParsed.message);
  if (cntParsed.error) throw new Error(cntParsed.message);
  len = lenParsed.value; cnt = cntParsed.value;
  const pattern = cnt === 0 ? null : (opts.plugs != null ? opts.plugs : opts.plugPattern);
  const plugSet = parsePlugPattern(pattern, cnt);
  const marks = cnt === 0 ? {} : parseOutletMarks(opts.marks, cnt);
  Object.entries(marks).forEach(([n, mark]) => {
    if (mark === 'plug') plugSet.add(+n);
    else if (plugSet.has(+n))
      throw new Error('تعارض في البحر: الموضع ' + n + ' مسدود وعلامته ' + mark + ' في نفس الوقت');
  });
  /* بحر كل مواضعه مسدودة مقبول (برج أول بلا رشاشات شغالة): طوله يدخل
     طول الأنبوب والاحتكاك، ومواضعه تظهر سدادات بلا توزيع ولا تباعد.
     الرفض فقط لو الجهاز كله بلا رشاش شغال (في design). */
  const rawOffset = cnt === 0 ? null : opts.firstOffsetM != null ? opts.firstOffsetM : opts.firstSprinklerOffsetM;
  const offsetParsed = rawOffset == null || rawOffset === '' ? null
    : parseNumberInput(rawOffset, { label: 'بعد أول رشاش عن بداية البحر', min: 0, exclusiveMin: true });
  if (offsetParsed && offsetParsed.error) throw new Error(offsetParsed.message);
  const firstOffsetM = offsetParsed ? offsetParsed.value : null;
  if (firstOffsetM != null && !(firstOffsetM > 0 && firstOffsetM < len))
    throw new Error('بعد أول رشاش عن بداية البحر يجب أن يكون داخل طول البحر: ' + firstOffsetM);
  /* مسافات غير متساوية: قائمة مسافات قطاعات بعدد المواضع، مجموعها = طول البحر.
     موضع كل مخرج في منتصف قطاعه. */
  let distances = null;
  if (cnt > 0 && opts.distances != null) {
    distances = opts.distances.map((d, k) => {
      const parsed = parseNumberInput(d, { required: true,
        label: 'مسافة ' + (k + 1), min: 0, exclusiveMin: true });
      if (parsed.error) throw new Error(parsed.message);
      return parsed.value;
    });
    if (distances.length !== cnt || distances.some(d => !(d > 0)))
      throw new Error('مسافات غير متساوية: يلزم ' + cnt + ' مسافة موجبة بعدد مواضع البحر');
    const sum = distances.reduce((a, c) => a + c, 0);
    if (Math.abs(sum - len) > distTolerance(cnt))
      throw new Error('مجموع المسافات ' + sum.toFixed(2) + ' م لا يساوي طول البحر ' + len + ' م');
  }
  /* قطر/C خاصان بالبحر اختياريان؛ الفراغ يرث العام في design/forward.
     يقبلان الأرقام العربية ككل المدخلات، وC بنفس مجال العام 80–160. */
  const rawPipeId = opts.pipeIdMm != null ? opts.pipeIdMm : opts.pipeIDmm;
  const pipeIdParsed = rawPipeId == null || rawPipeId === '' ? null
    : parseNumberInput(rawPipeId, { label: 'القطر الداخلي لأنبوب البحر', min: 0, exclusiveMin: true });
  if (pipeIdParsed && pipeIdParsed.error) throw new Error(pipeIdParsed.message);
  const rawPipeC = opts.pipeC != null ? opts.pipeC : opts.C;
  const pipeCParsed = rawPipeC == null || rawPipeC === '' ? null
    : parseNumberInput(rawPipeC, { label: 'معامل احتكاك C للبحر', min: 80, max: 160 });
  if (pipeCParsed && pipeCParsed.error) throw new Error(pipeCParsed.message);
  return { len, cnt, plugSet, pattern: pattern == null ? null : String(pattern), firstOffsetM, distances,
    marks, marksText: formatOutletMarks(marks, cnt),
    pipeIdMm: pipeIdParsed ? pipeIdParsed.value : null,
    pipeC: pipeCParsed ? pipeCParsed.value : null };
}
/* تسامح مجموع المسافات: كل مسافة مدخلة بثلاث خانات عشرية خطؤها الأقصى 0.0005 م،
   فالمجموع المقرّب لا يفشل فحصه (50÷30=1.667×30=50.01 يمر)، والخطأ الحقيقي يُرفض. */
function distTolerance(cnt) { return Math.max(0.01, cnt * 0.0005); }
/* ملء تلقائي للمسافات المتساوية بوحدات مليمتر: الباقي يوزع مليمترًا على أول خانات،
   فالمجموع يساوي طول البحر تمامًا (50÷30: عشرون 1.667 وعشر 1.666). */
function autoDistances(len, cnt) {
  const totalMilli = Math.round(len * 1000), base = Math.floor(totalMilli / cnt), rem = totalMilli - base * cnt;
  return Array.from({ length: cnt }, (_, k) => (base + (k < rem ? 1 : 0)) / 1000);
}
/* هندسة فعلية: مواضع مخارج الأنبوب على خطوة البحر، والسدادات مواضع بلا رشاش.
   تباعد الرشاشات مسافة بين رشاشين متتاليين فعليًا، لا طول÷عدد ولا خطوة مخرج. */
function positions(spans, marks = {}) {
  const globalMarks = parseOutletMarks(marks);
  const r = [], sp = [], spanOf = [], plugFlags = [], spanMeta = [];
  const effectiveMarks = [], localOutlet = [], sprinklerNos = [];
  let x = 0, sprinklerNo = 0;
  spans.forEach((span, si) => {
    const { len, cnt, plugSet, pattern, firstOffsetM, distances, marks: localMarks, marksText, pipeIdMm, pipeC } =
      normalizeSpan(span);
    const step = cnt > 0 ? len / cnt : null; // خطوة مخرج الأنبوب؛ بحر صفر بلا خطوة
    const seg = distances || Array(cnt).fill(step);
    const centers = []; let acc = 0;
    seg.forEach(d => { centers.push(acc + d / 2); acc += d; });
    let shift = 0;
    if (firstOffsetM != null && plugSet.size < cnt) {
      let firstSpr = 1; while (plugSet.has(firstSpr)) firstSpr++;
      shift = firstOffsetM - centers[firstSpr - 1];
      if (centers[0] + shift <= 0 || centers[cnt - 1] + shift > len)
        throw new Error('بعد أول رشاش ' + firstOffsetM + ' م يخرج مواضع أنبوب بحر ' + (si + 1) + ' عن طوله');
    }
    const startIdx = r.length;
    for (let i = 1; i <= cnt; i++) {
      const globalI = r.length + 1;
      const localMark = plugSet.has(i) ? 'plug' : (localMarks[i] || null);
      const globalMark = globalMarks[globalI] || null;
      if (localMark && globalMark && localMark !== globalMark)
        throw new Error('تعارض علامات على المخرج ' + globalI + ' (بحر ' + (si + 1) +
          ' موضع ' + i + '): محلية ' + localMark + ' وعامة ' + globalMark);
      const mark = localMark || globalMark;
      r.push(x + centers[i - 1] + shift); sp.push(seg[i - 1]); spanOf.push(si + 1);
      plugFlags.push(mark === 'plug'); effectiveMarks.push(mark); localOutlet.push(i);
      if (mark === 'plug') sprinklerNos.push(null);
      else { sprinklerNo += mark === 'dual' ? 2 : 1; sprinklerNos.push(sprinklerNo); }
    }
    const sprIdx = [];
    for (let i = startIdx; i < r.length; i++) if (!plugFlags[i]) sprIdx.push(i);
    const within = [];
    for (let k = 1; k < sprIdx.length; k++) within.push(r[sprIdx[k]] - r[sprIdx[k - 1]]);
    spanMeta.push({ span: si + 1, lengthM: len, pipeOutlets: cnt, outletStepM: step,
      plugs: cnt - sprIdx.length, sprinklers: sprIdx.length, pattern, marks: localMarks, marksText,
      plugPositions: Array.from({ length: cnt }, (_, k) => k + 1)
        .filter(k => effectiveMarks[startIdx + k - 1] === 'plug'),
      firstSprinklerOffsetM: sprIdx.length ? r[sprIdx[0]] - x : null, distances: distances || null,
      sprinklerSpacingMeanM: within.length ? within.reduce((a, c) => a + c, 0) / within.length : null,
      sprinklerSpacingMaxM: within.length ? Math.max(...within) : null,
      dry: sprIdx.length === 0, unirrigated: sprIdx.length === 0,
      pipeIdMm, pipeC, startM: x, endM: x + len });
    x += len;
  });
  const sprinklerSpacing = Array(r.length).fill(null);
  const spr = r.map((_, i) => i).filter(i => !plugFlags[i]);
  /* تباعد يعبر بحرًا بلا بخاخات لا يُحسب: البحر الصفر مستثنى من المسافات */
  const crossesZeroSpan = (a, b) => spanMeta.some(m => m.pipeOutlets === 0 &&
    m.startM >= r[a] && m.endM <= r[b]);
  spr.forEach((idx, k) => {
    sprinklerSpacing[idx] = k < spr.length - 1 && !crossesZeroSpan(idx, spr[k + 1])
      ? r[spr[k + 1]] - r[idx]
      : k > 0 && !crossesZeroSpan(spr[k - 1], idx) ? r[idx] - r[spr[k - 1]] : null;
  });
  const consecutive = [];
  for (let k = 1; k < spr.length; k++)
    if (!crossesZeroSpan(spr[k - 1], spr[k])) consecutive.push(r[spr[k]] - r[spr[k - 1]]);
  const badGlobal = Object.keys(globalMarks).map(Number).filter(n => n > r.length);
  if (badGlobal.length)
    throw new Error('علامة مخرج خارج مدى الجهاز 1–' + r.length + ': ' + badGlobal[0]);
  return { r, sp, spanOf, L: x, plugFlags, effectiveMarks, localOutlet, sprinklerNos,
    sprinklerSpacing, spanMeta,
    pipeOutlets: r.length, sprinklerCount: spr.length,
    maxSprinklerSpacingM: consecutive.length ? Math.max(...consecutive) : null };
}
/* سطر بحر من الواجهة: «63.4x42 plug:1-8+alt offset:12.8» — العدد مواضع أنبوب. */
function parseSpansText(txt) {
  const lines = normalizeDigits(txt).split(/[\n;]+/);
  const out = [];
  lines.forEach((raw, li) => {
    const s = raw.trim(); if (!s) return;
    try {
      const m = s.match(/^(\d+(?:[.,،]\d+)?)\s*[x×*]\s*(\d+)\s*(.*)$/i);
      if (!m) throw new Error('اكتب طول×مواضع أنبوب مثل 50×25 أو 63.4x42 plug:1-8+alt');
      const opts = {};
      const rest = m[3].trim();
      if (rest) rest.split(/\s+/).forEach(tok => {
        let t;
        if ((t = tok.match(/^(?:marks|علامات):(.+)$/i))) opts.marks = t[1];
        else if ((t = tok.match(/^(?:plug|سد):(.+)$/i))) opts.plugs = t[1];
        else if ((t = tok.match(/^(?:offset|أول):(\d+(?:[.,،]\d+)?)$/i))) opts.firstOffsetM = numericValue(t[1]);
        else if ((t = tok.match(/^(?:dist|مسافات):([\d.,]+)$/i))) opts.distances = t[1].split(',').map(v => numericValue(v));
        else if ((t = tok.match(/^(?:id|قطر):(\d+(?:[.,،]\d+)?)$/i))) opts.pipeIdMm = numericValue(t[1]);
        else if ((t = tok.match(/^(?:c|معامل):(\d+(?:[.,،]\d+)?)$/i))) opts.pipeC = numericValue(t[1]);
        else throw new Error('خيار غير مفهوم: ' + tok + ' — plug:1-8+alt أو marks:1-27:plug أو offset:12.8 أو dist:2,2,3 أو id:121.4 أو c:140');
      });
      const span = [numericValue(m[1]), parseInt(m[2], 10), opts];
      normalizeSpan(span); // تحقق مبكر: سدادات ومسافات وبعد أول رشاش
      out.push(span);
    } catch (e) { throw new Error('سطر ' + (li + 1) + ': ' + e.message); }
  });
  if (!out.length) throw new Error('لا بحور مدخلة — اكتب سطرًا لكل بحر مثل 50×25');
  return out;
}
/* وصفة نصية من بحور المربعات، للرابط والحفظ والخيار المتقدم. */
function spansToRecipe(spans) {
  return spans.map(span => {
    const { len, cnt, plugSet, pattern, firstOffsetM, distances, marks, marksText, pipeIdMm, pipeC } = normalizeSpan(span);
    let line = len + 'x' + cnt;
    const markPlugs = Object.keys(marks).filter(n => marks[n] === 'plug').map(Number);
    const plugOnlyFromMarks = plugSet.size && plugSet.size === markPlugs.length &&
      markPlugs.every(n => plugSet.has(n));
    if (plugSet.size && !plugOnlyFromMarks)
      line += ' plug:' + (pattern || [...plugSet].sort((a, b) => a - b).join('+'));
    if (marksText) line += ' marks:' + marksText.replace(/, /g, ',');
    if (firstOffsetM != null) line += ' offset:' + firstOffsetM;
    if (distances) line += ' dist:' + distances.map(d => +d.toFixed(3)).join(',');
    if (pipeIdMm != null) line += ' id:' + pipeIdMm;
    if (pipeC != null) line += ' c:' + pipeC;
    return line;
  }).join('\n');
}
/* وصفة لكل بحر على حدة: بحر غير صالح يعطي خطأ مسمى برقمه بدل تجميد النص كله بصمت. */
function recipeLines(spans) {
  const lines = [], errors = [];
  spans.forEach((span, i) => {
    try { lines.push(spansToRecipe([span])); }
    catch (e) { errors.push('بحر ' + (i + 1) + ': ' + e.message); }
  });
  return { lines, errors };
}
/* حالة سطر جمع المسافات على طول البحر الحالي دائمًا، لا على طول قديم. */
function distSumInfo(len, cnt, distances) {
  const slice = (distances || []).slice(0, Math.max(0, +cnt || 0));
  const sum = slice.reduce((a, c) => a + (+c || 0), 0);
  return { sum, bad: Math.abs(sum - (+len || 0)) > distTolerance(+cnt || 0) };
}
/* تعريب عرض حالة البيانات وأساس القطر؛ الرموز في البيانات تبقى بيانات تقنية. */
const STATUS_AR = { manufacturer_published: 'منشورة من المصنّع', conflicting: 'متعارضة بين المصادر',
  legacy_edition: 'طبعة قديمة', manufacturer_model: 'نموذج مصنّع', unpublished: 'غير منشورة',
  identical_to_oem_unverified: 'مطابقة للأصلي غير مؤكدة', insufficient_data: 'بيانات غير كافية',
  rebrand_documented: 'إعادة تسمية موثّقة' };
const BASIS_AR = { 'cells': 'خلايا منشورة', 'range_per_deflector_at_h0.91m_only': 'مدى لكل عاكس عند ارتفاع 0.91 م فقط',
  radius_range_per_height: 'مدى نصف قطر لكل ارتفاع', 'family_range': 'مدى عائلة',
  anchors: 'نقاط ارتكاز', 'anchors_10psi_no_wind': 'نقاط ارتكاز عند 10 psi بلا ريح', 'anchor': 'نقطة ارتكاز',
  manufacturer_model_table: 'جدول نموذج المصنّع', 'table_heights_ft': 'جدول بارتفاعات بالقدم',
  'range_at_h3.66m_only': 'مدى عند ارتفاع 3.66 م فقط',
  'cells_at_h4m_legacy_generation_only': 'خلايا عند ارتفاع 4 م لجيل قديم فقط',
  range_per_deflector_per_clearance_only: 'مدى لكل عاكس ولكل خلوص فقط',
  deflector_height_table: 'جدول لكل ديفلكتور وارتفاع تركيب', radius_height_table: 'جدول نصف قطر عند ارتفاعي تركيب',
  throw_radius_24deg_table: 'جدول نصف قطر رمية زاوية 24° (ومعامل 0.82 لنموذج 18° عند الطرف فقط)' };
const statusAr = s => STATUS_AR[s] || s;
/* قاعدة محمد: العائلة/المقاس غير الموثّق بمصدر رسمي أو قياس حاسم يختفي من
   الاختيار والعرض تمامًا، لا رمادي ولا موسوم، حتى يتوثق فيظهر قابلًا للتصميم.
   الظاهر: قابلة للتصميم + رابط مصدر رسمي + حالة موثقة (منشورة/نموذج مصنّع/
   متعارضة بين مصادر رسمية فتوسم بالتعارض). البيانات الكاملة تبقى في
   families.js داخليًا للبحث، والإخفاء هنا في طبقة العرض فقط. */
const DOCUMENTED_STATUS = ['manufacturer_published', 'manufacturer_model', 'conflicting', 'rebrand_documented'];
const isFamilyVisible = f => !!(f && f.usable && f.source && DOCUMENTED_STATUS.includes(f.status));
const VISIBLE_FAMILIES = FAMILIES_DATA.filter(isFamilyVisible);
const basisAr = b => b == null ? '' : (BASIS_AR[b] || '');
/* بوابة خلط نظامي المقاسات: نفس الرقم في n/64 مقابل n/128 = ربع التصرف. */
function assertSameSystem(a, b) {
  if (a !== b) {
    const e = new Error('نظاما مقاسات مختلفان: نفس الرقم في النظامين ربع التصرف، فحوّل بقطر الفتحة بالمليمتر لا بالرقم.');
    e.code = 'SIZE_SYSTEM_MISMATCH'; throw e;
  }
}
function sizeDiameterMm(systemId, n) { return n / SYSTEMS[systemId].denominator * 25.4; }
function convertSize(fromSystem, toSystem, n) {
  // التحويل الصحيح بقطر الفتحة، مع تحذير اختلاف k بين المصنّعين
  const dMm = sizeDiameterMm(fromSystem, n);
  return { n: dMm / 25.4 * SYSTEMS[toSystem].denominator, diameterMm: dMm,
    warning: 'تحويل بقطر الفتحة مم؛ التصرف الفعلي يختلف باختلاف k/Cd بين المصنّعين — تحقق من جدول المصنّع' };
}
/* اختيار الرشاش يطبق في الاتجاهين عند المطابقة التلقائية:
   تغيير العائلة يبدّل نظام المقاس، وتغيير نظام المقاس/الماركة يبدّل العائلة
   لعائلة ظاهرة متوافقة بدل إلغاء اختيار المستخدم بصمت. عند تغيير العائلة
   يصبح أصغر مقاس هو أدنى مقاس منشور للعائلة الجديدة؛ فإن كان مداها غير
   معروف بقي أصغر مقاس محوّلًا بقطر فتحته بين النظامين. مزامنة التحميل
   (convertMinSize=false) لا تمس قيمة محفوظة. إلغاء المطابقة يبقي
   الاختيارين كما اختارهما المستخدم لتظهر بوابة الخلط، لا يعيدهما خفية. */
const DEFAULT_FAMILY_BY_SYSTEM = {
  senninger_up3: 'senninger.super_spray',
  nelson_3tn_3nv: 'nelson.d3000',
  komet_rapid_fit: 'komet.kpt',
};
function resolveSprinklerSelection({ changed = 'family', systemId, familyId,
    autosys = true, minSize = null, convertMinSize = true } = {}) {
  let family = VISIBLE_FAMILIES.find(f => f.id === familyId) || null;
  let nextSystem = SYSTEMS[systemId] ? systemId : 'senninger_up3';
  if (!family) family = VISIBLE_FAMILIES.find(f => f.id === DEFAULT_FAMILY_BY_SYSTEM[nextSystem])
    || VISIBLE_FAMILIES[0];
  const previousSystem = changed === 'system' ? family.system : nextSystem;
  if (autosys && changed === 'system' && family.system !== nextSystem) {
    family = VISIBLE_FAMILIES.find(f => f.id === DEFAULT_FAMILY_BY_SYSTEM[nextSystem])
      || VISIBLE_FAMILIES.find(f => f.system === nextSystem) || family;
  } else if (autosys && changed !== 'system') {
    nextSystem = family.system;
  }
  let nextMinSize = minSize;
  const table = flowBasisFor(family.system, family.id);
  const selectableMin = Math.max(family.nozzle ? family.nozzle[0] : -Infinity,
    table.coefficients ? table.range[0] : -Infinity);
  if (autosys && convertMinSize && isFinite(selectableMin)) nextMinSize = selectableMin;
  else if (autosys && convertMinSize && previousSystem !== nextSystem &&
      SYSTEMS[previousSystem] && SYSTEMS[nextSystem] && isFinite(+minSize) && +minSize > 0)
    nextMinSize = Math.max(1, Math.round(convertSize(previousSystem, nextSystem, +minSize).n));
  return { systemId: nextSystem, familyId: family.id, minSize: nextMinSize };
}
/* حارس المنظم: الدخول ≥ الضبط + ΔP المفترض للفحص (5 psi؛ انظر REGULATOR_MARGIN_BASIS). */
function checkRegulator({ setPsi, inletPsi, q = null, deltaPMin = 5, flowRange = null }) {
  const need = setPsi + deltaPMin, margin = inletPsi - need;
  const reasons = [];
  if (margin < 0) reasons.push('الدخول ' + inletPsi + ' psi أقل من اللازم ' + need + ' (ضبط+'+deltaPMin+')');
  if (flowRange && q != null && (q < flowRange[0] || q > flowRange[1]))
    reasons.push('التصرف ' + q.toFixed(2) + ' gpm خارج مدى المنظم ' + flowRange.join('–'));
  return { ok: reasons.length === 0, needPsi: need, marginPsi: margin,
    marginLabel: margin >= 0 ? 'هامش دخول ' + margin.toFixed(2) + ' psi فوق شرط الضبط+' + deltaPMin : null,
    reasons };
}

/* منسوب الأرض للبيفوت الدوار: المدخل سعة مرجعية A(r) بالمتر نسبة للمركز
   (بروفايل أبراج باستيفاء خطي، أو انحدار منتظم A(r)=r×%/100)، والارتفاع
   الفعلي عند سمت θ هو A(r)×cosθ؛ فالاتجاه المرجعي θ=0 هو المدخل، ومقابله
   θ=180° عكسه. التحجيم على حالة تمثيلية للفة: ضغط تمثيلي مربع متوسط
   الجذر التربيعي للضغط على السمت، لأن التصرف يتناسب مع √P لا مع P.
   وفحص الجوع/الضغط عند أسوأ سمت. الفراغ/المستوي/الصفر = صفر لكل الأبراج
   ويمر بمسار المستوي الحرفي بلا أي تغيير رقم. ضغط أول الخط ثابت مع السمت
   والتصرف الأمامي هو المتغير؛ لا يثبتان معًا بلا منحنى مضخة/بير. */
const ELEVATION_MODES = ['flat', 'profile', 'slope'];
const REGULATOR_POSITIONS = ['none', 'outlet'];
/* قيمة قديمة محفوظة فقط للتعرف عليها وإنتاج مانع صريح؛ ليست خيارًا ولا نموذج حساب. */
const LEGACY_SPAN_REGULATOR_POSITION = 'span';
const LEGACY_SPAN_REGULATOR_TEXT = 'مانع: هذا التصميم/الرابط القديم فيه مكان منظم لم يعد متاحًا (regulatorPosition=span). لم يُحوَّل صامتًا إلى بلا منظم أو منظم كل مخرج؛ اختر صراحة «بلا منظم» أو «على كل مخرج» ثم أعد الحساب. حتى الاختيار وإعادة الحساب: شيت التركيب وقائمة الشراء/المواد وCSV والطباعة محجوبة، والأرقام المعروضة تشخيص هيدروليكي بلا منظم فقط لا مقاسات تنفيذ أو شراء.';
const REGULATOR_SHORTFALL_BLOCK_PCT = 5;
/* سرعة الماء في قطعة الأنبوب v=Q/A بالقطر الداخلي المدخل. حد 2.1 م/ث
   حد فحص معتاد للتحذير فقط، لا حد مصنع عام ولا مانع تنفيذ ولا تغيير مقاسات. */
const PIPE_VELOCITY_WARN_MPS = 2.1;
function pipeVelocityMps(flowGpm, idMm) {
  const areaM2 = Math.PI * (idMm / 1000) ** 2 / 4;
  return areaM2 > 0 ? flowGpm * 3.785411784 / 60000 / areaM2 : null;
}
/* هامش دخول المنظم 5 psi فحص مفترض موحد في الأداة، لا مواصفة كل موديل:
   Senninger PSR2 يشترط دخولًا أعلى من الخرج بـ5 psi حتى 11 gpm وبـ9 psi فوقها،
   وNelson All-Flo يذكر 5 psi، وKomet KPR-X يذكر 0.35 bar (≈5.08 psi).
   المصادر: https://www.senninger.com/sites/senninger.hunterindustries.com/files/psr2-spec-sheet.pdf
   https://Nelsonirrigation.com/products/pressure-regulators/3-4-regulator
   https://a.storyblok.com/f/290953902895530/4ef8984545/brochure-komet-kpr-x-a4-rif-502.pdf
   لذلك لا يكفي اجتياز ضبط+5 وحده لإثبات موديل بعينه، خصوصًا فوق 11 gpm في PSR2. */
/* مدى تصرف المنظم المنشور لكل موديل (gpm): PSR2 ‏0.5–15، All-Flo ‏0.5–20،
   KPR-X حسب ضبطه (63.6–2726 / 84–3407 / 90.8–4088 / 118.1–4543 ل/ساعة).
   المصادر: https://www.hunterirrigation.com/en-metric/irrigation-product/pressure-regulators/senningerr-pressure-regulators/psrtm2
   https://nelsonirrigation.com/library/REG%20SHEET_624.pdf
   https://a.storyblok.com/f/290953902895530/4ef8984545/brochure-komet-kpr-x-a4-rif-502.pdf
   الحارس يعلّم داخل/خارج المدى فقط ولا يغيّر مقاسًا؛ خارج المدى مانع تنفيذ. */
const REGULATOR_MODELS = {
  psr2: { label: 'Senninger PSR2', range: [0.5, 15] },
  allflo: { label: 'Nelson All-Flo', range: [0.5, 20] },
  kprx: { label: 'Komet KPR-X', rangeBySet: { 6: [0.28, 12], 10: [0.37, 15], 15: [0.4, 18], 20: [0.52, 20] } },
};
const REGULATOR_MODEL_IDS = ['auto', 'none', 'psr2', 'allflo', 'kprx', 'custom'];
const REGULATOR_MODEL_BY_BRAND = { Senninger: 'psr2', Nelson: 'allflo', Komet: 'kprx' };
function regulatorFlowRange(modelId, setPsi, customMin, customMax) {
  if (modelId === 'custom') return (customMin != null && customMax != null && customMax > customMin)
    ? { range: [customMin, customMax], label: 'مدى مخصص مدخل' } : null;
  const m = REGULATOR_MODELS[modelId]; if (!m) return null;
  if (m.range) return { range: m.range, label: m.label };
  const r = m.rangeBySet[Math.round(setPsi)];
  return r && Math.abs(setPsi - Math.round(setPsi)) < 1e-9 ? { range: r, label: m.label + ' ' + Math.round(setPsi) + ' psi' } : null;
}
const REGULATOR_MARGIN_BASIS = 'هامش 5 psi فحص مفترض موحد لا مواصفة كل موديل: Senninger PSR2 يشترط 5 psi حتى 11 gpm و9 psi فوقها، وNelson All-Flo يذكر 5 psi، وKomet KPR-X يذكر 0.35 bar (≈5.08 psi)؛ تحقق من موديل المنظم وتصرفه وحد دخوله الأقصى قبل الاعتماد';
function normalizeElevation(input, spanCount) {
  let mode = input.elevationMode || null;
  if (!mode) mode = Array.isArray(input.towerElevationsM) ? 'profile'
    : (input.slopePct != null && input.slopePct !== '') ? 'slope' : 'flat';
  if (!ELEVATION_MODES.includes(mode)) throw new Error('طريقة منسوب الأرض غير معروفة: ' + mode);
  let slopePct = null, towerElevationsM = null;
  if (mode === 'slope') {
    const parsed = parseNumberInput(input.slopePct, { required: true,
      label: 'انحدار الأرض', allowNegative: true, min: -30, max: 30 });
    if (parsed.error) throw new Error(parsed.message);
    slopePct = parsed.value;
  } else if (mode === 'profile') {
    const raw = Array.isArray(input.towerElevationsM) ? input.towerElevationsM : [];
    if (raw.length !== spanCount) throw new Error(
      'منسوب كل برج لازم بعدد البحور: أدخل ' + spanCount + ' مناسيب (واحد لنهاية كل بحر) نسبة للمركز.');
    towerElevationsM = raw.map((v, i) => {
      if (v === '' || v == null) return 0;
      const parsed = parseNumberInput(v, { label: 'منسوب برج ' + (i + 1),
        allowNegative: true, min: -100, max: 100 });
      if (parsed.error) throw new Error(parsed.message);
      return parsed.value;
    });
  }
  return { mode, slopePct, towerElevationsM };
}
function elevationProfile(spans, elevation) {
  const bounds = [0]; let x = 0;
  spans.forEach(span => { x += normalizeSpan(span).len; bounds.push(x); });
  /* الصفر بأي صيغة مدخلة (0 أو '0' أو فراغ) صفر عددي، فيدخل مسار
     المستوي الحرفي ولا يمر بمسار المنسوب العام ببقايا حدود البحور. */
  const slopePct = elevation.mode === 'slope' ? Number(elevation.slopePct || 0) : null;
  const towerElevationsM = elevation.mode === 'profile'
    ? elevation.towerElevationsM.map(v => v === '' || v == null ? 0 : Number(v))
    : bounds.slice(1).map(r => elevation.mode === 'slope' ? r * slopePct / 100 : 0);
  const at = r => {
    if (elevation.mode === 'slope') return r * slopePct / 100;
    if (elevation.mode === 'flat') return 0;
    for (let i = 0; i < towerElevationsM.length; i++) {
      if (r <= bounds[i + 1] || i === towerElevationsM.length - 1) {
        const e0 = i === 0 ? 0 : towerElevationsM[i - 1];
        const t = bounds[i + 1] > bounds[i] ? (r - bounds[i]) / (bounds[i + 1] - bounds[i]) : 0;
        return e0 + (towerElevationsM[i] - e0) * Math.max(0, Math.min(1, t));
      }
    }
    return towerElevationsM[towerElevationsM.length - 1] || 0;
  };
  return { bounds, towerElevationsM, isZero: towerElevationsM.every(v => v === 0), at,
    atAzimuth: (r, cosTheta) => at(r) * cosTheta,
    spanStartElevM: bounds.slice(0, -1).map(r => at(r)),
    spanEndElevM: bounds.slice(1).map(r => at(r)) };
}
const ELEVATION_AZIMUTH_SAMPLES = 36;
const ELEVATION_NO_REGULATOR_TEXT = 'مانع تنفيذي: أرض غير مستوية بلا منظم على كل مخرج؛ المقاسات المعروضة تحجيم تمثيلي للفة وفحص أسوأ سمت للتشخيص فقط، وشيت التركيب وقائمة الشراء/المواد وCSV والطباعة محجوبة حتى يختار منظم كل مخرج ويجتاز هامش دخوله عند أسوأ سمت، أو تصبح الأرض مستوية. لا تحويل صامت ولا اعتماد مقاس من اتجاه واحد.';
/* ضغط تمثيلي للفة: P_rep=(متوسطθ √(P0−h·cosθ))² حيث P0 الضغط بلا منسوب
   وh رأس سعة المنسوب psi. عند h=0 يعيد P0 حرفيًا. */
function representativePressurePsi(p0, headPsi) {
  if (!headPsi) return p0;
  let sum = 0;
  for (let j = 0; j < ELEVATION_AZIMUTH_SAMPLES; j++) {
    const cosTheta = Math.cos(2 * Math.PI * j / ELEVATION_AZIMUTH_SAMPLES);
    sum += Math.sqrt(Math.max(p0 - headPsi * cosTheta, 0.01));
  }
  const mean = sum / ELEVATION_AZIMUTH_SAMPLES;
  return mean * mean;
}
/* عكس الضغط التمثيلي: إيجاد P0 الذي يعطي ضغطًا تمثيليًا مستهدفًا. */
function invertRepresentativePressurePsi(targetRepPsi, headPsi) {
  if (!headPsi) return targetRepPsi;
  let lo = -Math.abs(headPsi) - 10, hi = targetRepPsi + Math.abs(headPsi) + 10;
  for (let it = 0; it < 100; it++) {
    const mid = (lo + hi) / 2;
    if (representativePressurePsi(mid, headPsi) < targetRepPsi) lo = mid; else hi = mid;
  }
  return (lo + hi) / 2;
}
/* احتكاك تراكمي حتى أي مسافة بتصرفات مخارج معطاة: تصرف القطعة هو ما يتبقى
   بعد مخارج قبل بدايتها، فتصح حدود البحور حتى لو بحر بلا مخارج. */
function cumFrictionAt(points, outletR, outletQ, totalQ, C, IDm) {
  /* نقاط مرتبة تصاعديًا في كل الاستدعاءات: مسح واحد قطعة قطعة بدل إعادة
     جمع التصرفات عند كل نقطة، بنفس تعريف تصرف القطعة المتبقي. */
  const out = [];
  let loss = 0, prev = 0, rem = totalQ, idx = 0;
  for (const x of points) {
    while (idx < outletR.length && outletR[idx] < x) {
      loss += hwPsi(Math.max(0, rem), outletR[idx] - prev, C, IDm);
      prev = outletR[idx]; rem -= outletQ[idx]; idx++;
    }
    out.push(loss + hwPsi(Math.max(0, rem), x - prev, C, IDm));
  }
  return out;
}

/* احتكاك تراكمي بأسلوب main حرفيًا: قطعة قطعة بين المخارج بتصرف متبقٍ
   متناقص تسلسليًا، وجزء أخير حتى حد البحر إن طُلب؛ بلا إعادة جمع التصرفات
   عند كل نقطة كما في cumFrictionAt، فلا بقايا تقريب على مسار المستوي/الصفر
   سواء كان الأساس الضغط المدخل عند أول الخطًا أو ضغط نهاية، وبأي مكان منظم. */
function mainStyleCumAt(points, outletR, outletQ, totalQ, C, IDm) {
  const out = [];
  let t = 0, prev = 0, rem = totalQ, idx = 0;
  for (const x of points) {
    while (idx < outletR.length && outletR[idx] < x) {
      t += hwPsi(rem, outletR[idx] - prev, C, IDm);
      prev = outletR[idx]; rem -= outletQ[idx]; idx++;
    }
    out.push(t + hwPsi(rem, x - prev, C, IDm));
  }
  return out;
}

/* قطر/C لكل بحر: الفراغ يرث العام، والقيمة الصريحة المساوية للعام
   لا تغيّر شيئًا؛ فإذا تساوت كل البحور فعليًا مع العام بقي مسار main
   الحرفي نفسه (pipeVaries=false) ولم تدخل أي إعادة جمع جديدة. */
function spanPipeSpecs(spans, defaultIdMm, defaultC) {
  let x = 0;
  const specs = spans.map((span, si) => {
    const ns = normalizeSpan(span);
    const spec = { span: si + 1, startM: x, endM: x + ns.len, lengthM: ns.len,
      idMm: ns.pipeIdMm != null ? ns.pipeIdMm : defaultIdMm,
      C: ns.pipeC != null ? ns.pipeC : defaultC,
      idExplicit: ns.pipeIdMm != null, cExplicit: ns.pipeC != null };
    x += ns.len; return spec;
  });
  return { specs, bounds: [0, ...specs.map(x => x.endM)],
    varies: specs.some(x => x.idMm !== defaultIdMm || x.C !== defaultC) };
}
/* احتكاك فترة [a,b] بتصرف ثابت، مقسومًا عند حدود البحور حتى تأخذ كل
   قطعة قطر/C بحرها؛ قطعة تعبر حدًا لا تُحسب بقطر واحد. */
function pipeLossBetween(a, b, flowGpm, pipe) {
  if (!(b > a)) return 0;
  let loss = 0;
  for (const spec of pipe.specs) {
    const lo = Math.max(a, spec.startM), hi = Math.min(b, spec.endM);
    if (hi > lo) loss += hwPsi(Math.max(0, flowGpm), hi - lo, spec.C, spec.idMm / 1000);
  }
  return loss;
}
/* تراكمي حتى نقاط بأقطار البحور: التصرف المتبقي ينقص عند كل مخرج،
   والفترة بين مخرجين/حد بحر تنقسم عند حدود البحور. */
function pipeCumAt(points, outletR, outletQ, totalQ, pipe) {
  const out = []; let t = 0, prev = 0, rem = totalQ, idx = 0;
  for (const x of points) {
    while (idx < outletR.length && outletR[idx] < x) {
      t += pipeLossBetween(prev, outletR[idx], rem, pipe);
      prev = outletR[idx]; rem -= outletQ[idx]; idx++;
    }
    out.push(t + pipeLossBetween(prev, x, rem, pipe));
  }
  return out;
}
function pipeSpecLabel(pipe, a, b) {
  const parts = pipe.specs.filter(spec => Math.min(b, spec.endM) > Math.max(a, spec.startM))
    .map(spec => 'بحر ' + spec.span + ': ' + spec.idMm + ' مم/C=' + spec.C);
  return parts.join(' + ');
}
function pipeMaxVelocity(flowGpm, a, b, pipe) {
  let best = null;
  for (const spec of pipe.specs) {
    const lo = Math.max(a, spec.startM), hi = Math.min(b, spec.endM);
    if (!(hi > lo)) continue;
    const velocityMps = pipeVelocityMps(flowGpm, spec.idMm);
    if (!best || velocityMps > best.velocityMps)
      best = { velocityMps, idMm: spec.idMm, C: spec.C, span: spec.span, fromM: lo, toM: hi };
  }
  return best;
}

/* تحقق مدخلات قبل الحساب: رسالة عربية لكل حقل بمفتاحه، لعرضها تحت الحقل. */
function validateInputs(v) {
  const e = {};
  const num = (key, label, min, max, exclMin, integer = false, required = true, sourceKey = key) => {
    const parsed = parseNumberInput(v[sourceKey], { required, label, min, max,
      exclusiveMin: exclMin, integer });
    if (parsed.error && (required || parsed.error !== 'empty')) e[key] = parsed.message;
    return parsed;
  };
  num('Q', 'تصرف البير', 0, null, true);
  num('IDmm', 'القطر الداخلي للأنبوب', 0, null, true);
  num('C', 'معامل الاحتكاك C', 80, 160);
  num('dropM', 'طول الدروب', 0);
  const hoseBlank = v => v == null || v === '';
  if (!hoseBlank(v.dropHoseIdMm)) num('dropHoseIdMm', 'القطر الداخلي لخرطوم الدروب', 0, 200, true);
  if (!hoseBlank(v.dropHoseLengthM)) num('dropHoseLengthM', 'طول خرطوم الدروب الفعلي', 0, 20);
  if (!hoseBlank(v.dropHoseC)) num('dropHoseC', 'معامل احتكاك خرطوم الدروب C', 80, 160);
  if (!hoseBlank(v.dropFittingK)) num('dropFittingK', 'معامل الفقد الموضعي K للوصلة/الرقبة', 0, 50);
  if (hoseBlank(v.dropHoseIdMm) &&
      (!hoseBlank(v.dropHoseLengthM) || !hoseBlank(v.dropHoseC) || !hoseBlank(v.dropFittingK)))
    e.dropHoseIdMm = 'القطر الداخلي لخرطوم الدروب مطلوب لحساب فقده؛ اكتبه بالمليمتر أو اترك خانات الخرطوم كلها فارغة.';
  const hasBaseP = v.baseP != null && v.baseP !== '';
  if (hasBaseP) num('baseP', 'الضغط عند أول الخط', 0, null, true);
  /* الضغط المدخل عند أول الخط هو أساس الحساب، فلا يُشترط ضغط نهاية مدخل معه */
  if (!hasBaseP) num('endP', 'ضغط النهاية', 0, null, true);
  if (v.minSize != null && v.minSize !== '') num('minSize', 'أصغر مقاس بداية', 1, null, false, true);
  if (v.shapePct != null && v.shapePct !== '') num('shapePct', 'نسبة تشكيل التوزيع', 0, 30, false, true);
  if (v.cap14 != null && v.cap14 !== '') num('cap14', 'حد عدد القطع لكل مقاس', 1, null, false, true, false);
  if (v.regulatorSetPsi != null && v.regulatorSetPsi !== '') num('regulatorSetPsi', 'ضبط المنظم', 0, null, true);
  if (v.revHours100 != null && v.revHours100 !== '') num('revHours100', 'زمن اللفة عند 100%', 0, null, true);
  if (v.sectorAngleDeg != null && v.sectorAngleDeg !== '') num('sectorAngleDeg', 'زاوية دوران الجهاز', 0, 360, true);
  if (v.pcAngleDeg != null && v.pcAngleDeg !== '') num('pcAngleDeg', 'زاوية جزئي الدائرة', 0, 360, true);
  if (v.pipeHeightM != null && v.pipeHeightM !== '') num('pipeH', 'ارتفاع الأنبوب عن الأرض', 0, null, false, false, false, 'pipeHeightM');
  if (v.clearanceM != null && v.clearanceM !== '') num('clearance', 'خلوص الفوهة فوق الأرض', 0, null, false, false, false, 'clearanceM');
  if (v.lastTowerR != null && v.lastTowerR !== '') num('lastTowerR', 'مسافة البرج الأخير من المركز', 1, null, false, false, false);
  if (v.maxTowerSpeedMMin != null && v.maxTowerSpeedMMin !== '') num('maxTowerSpeed', 'حد سرعة البرج الأخير', 0, 20, true, false, false, 'maxTowerSpeedMMin');
  if (v.soilInfiltrationMmH != null && v.soilInfiltrationMmH !== '') num('soilInfiltration', 'حد رشح التربة/الشدة', 0, 200, true, false, false, 'soilInfiltrationMmH');
  if (v.wettedDiameterM != null && v.wettedDiameterM !== '') num('wettedDiameter', 'قطر ابتلال آخر رشاش', 0, 60, true, false, false, 'wettedDiameterM');
  if (v.windManual != null && v.windManual !== '') num('windManual', 'متوسط سرعة الرياح يدويًا', 0, null, false, false, false);
  if (v.elevationMode === 'slope') {
    const parsedSlope = parseNumberInput(v.slopePct, { required: true, label: 'انحدار الأرض',
      allowNegative: true, min: -30, max: 30 });
    if (parsedSlope.error) e.slopePct = parsedSlope.message;
  }
  if (v.elevationMode === 'profile' && Array.isArray(v.towerElevationsM))
    v.towerElevationsM.forEach((val, i) => {
      if (val === '' || val == null) return;
      const parsedElev = parseNumberInput(val, { label: 'منسوب برج ' + (i + 1),
        allowNegative: true, min: -100, max: 100 });
      if (parsedElev.error) e['spanElev' + i] = parsedElev.message;
    });
  if (Array.isArray(v.spanPipe)) v.spanPipe.forEach((sp, i) => {
    if (!sp) return;
    if (sp.pipeIdMm !== '' && sp.pipeIdMm != null) {
      const parsed = parseNumberInput(sp.pipeIdMm, { label: 'القطر الداخلي لأنبوب بحر ' + (i + 1),
        min: 0, exclusiveMin: true });
      if (parsed.error) e['spanPipeId' + i] = parsed.message;
    }
    if (sp.pipeC !== '' && sp.pipeC != null) {
      const parsed = parseNumberInput(sp.pipeC, { label: 'معامل احتكاك C لبحر ' + (i + 1),
        min: 80, max: 160 });
      if (parsed.error) e['spanPipeC' + i] = parsed.message;
    }
  });
  if (v.regulatorModel && !REGULATOR_MODEL_IDS.includes(v.regulatorModel))
    e.regulatorModel = 'موديل المنظم غير معروف.';
  if (v.regulatorModel === 'custom') {
    const lo = parseNumberInput(v.regulatorFlowMinGpm, { label: 'أدنى تصرف للمنظم', min: 0 });
    const hi = parseNumberInput(v.regulatorFlowMaxGpm, { label: 'أقصى تصرف للمنظم', min: 0, exclusiveMin: true });
    if (lo.error || v.regulatorFlowMinGpm == null || v.regulatorFlowMinGpm === '') e.regFlowMin = 'أدنى تصرف منظم مخصص مطلوب (gpm).';
    if (hi.error || v.regulatorFlowMaxGpm == null || v.regulatorFlowMaxGpm === '') e.regFlowMax = 'أقصى تصرف منظم مخصص مطلوب (gpm).';
    else if (!e.regFlowMin && !(hi.value > lo.value)) e.regFlowMax = 'أقصى تصرف المنظم يجب أن يكون أكبر من أدناه.';
  }
  if (v.regulatorPosition && !REGULATOR_POSITIONS.includes(v.regulatorPosition) &&
      v.regulatorPosition !== LEGACY_SPAN_REGULATOR_POSITION)
    e.regulatorPosition = 'مكان المنظم غير معروف.';
  if (v.regulatorPosition === 'outlet' &&
      (v.regulatorSetPsi == null || v.regulatorSetPsi === ''))
    e.regulatorSetPsi = 'ضبط المنظم مطلوب مع اختيار مكان المنظم.';
  /* سيناريو فقد المرشح: مغلق افتراضيًا، وعند تفعيله الخانتان مطلوبتان معًا
     وغير سالبتين والمتسخ لا يقل عن النظيف؛ لا قيمة افتراضية ولا صفر مفترض. */
  const filterOn = v.filterLossEnabled === true || v.filterLossEnabled === 1 ||
    v.filterLossEnabled === '1' || v.filterLossEnabled === 'true';
  if (filterOn || (v.filterCleanLossPsi != null && v.filterCleanLossPsi !== ''))
    num('filterCleanLossPsi', 'فقد المرشح نظيفًا', 0, null, false, false, filterOn);
  if (filterOn || (v.filterDirtyLossPsi != null && v.filterDirtyLossPsi !== ''))
    num('filterDirtyLossPsi', 'فقد المرشح متسخًا', 0, null, false, false, filterOn);
  if (filterOn && !e.filterCleanLossPsi && !e.filterDirtyLossPsi) {
    const fc = parseNumberInput(v.filterCleanLossPsi), fd = parseNumberInput(v.filterDirtyLossPsi);
    if (!fc.error && !fd.error && fd.value < fc.value)
      e.filterDirtyLossPsi = 'فقد المرشح متسخًا لا يقل عن فقده نظيفًا عند تصرف خط الأساس نفسه.';
  }
  const endParsed = parseNumberInput(v.endP), dropParsed = parseNumberInput(v.dropM);
  if (!hasBaseP && !e.endP && !e.dropM && hoseBlank(v.dropHoseIdMm) && v.endBasis === 'nozzle' &&
      endParsed.value - dropParsed.value * PSI_PER_M <= 0)
    e.endP = 'ضغط نهاية الأنبوب سالب بعد خصم عمود الدروب، فارفع ضغط النهاية أو قصّر الدروب.';
  return e;
}
/* تقريب المقاس: الافتراضي أقرب مقاس موجود، بلا إجبار تدرج/رتابة بين
   المخارج؛ وخيار «لأعلى بحد تصرف 97%» يبقى اختياريًا. أنصاف المقاسات
   اختيار مطفأ افتراضيًا ولSenninger UP3 فقط لمطابقة SENNPAQ (#7.5 و#8.5 …). */
function normalizeAllowHalfSizes(value) {
  return value === true || value === 1 || value === '1' || value === 'true';
}
/* الأنصاف مقاسات مباعة/موثقة في Senninger UP3 (SENNPAQ) فقط؛
   Nelson وKomet وRainTek RVN جداولها بمقاسات كاملة، فلا تُستنتج أنصاف لها. */
function halfSizesAllowed(systemId) { return systemId === 'senninger_up3'; }
function roundNozzleSize(nCont, roundingMode = 'nearest', minSize = 5, allowHalfSizes = false, systemId = null, familyId = null) {
  if (!(nCont > 0)) return minSize;
  const step = normalizeAllowHalfSizes(allowHalfSizes) && halfSizesAllowed(systemId) ? 0.5 : 1;
  const clean = n => Math.round(n / step) * step;
  let n;
  if (roundingMode === 'nearest') n = clean(Math.round(nCont / step) * step);
  else {
    const lo = clean(Math.floor(nCont / step) * step);
    const hi = clean(Math.ceil(nCont / step) * step);
    /* حد 97% على التصرف الفعلي بمعامل المقاس نفسه، لا على مربع النسبة وحده */
    const flowRatio = systemId && SYSTEMS[systemId]
      ? nozzleCoeff(systemId, lo, familyId) / nozzleCoeff(systemId, nCont, familyId) : (lo / nCont) ** 2;
    n = lo >= step && flowRatio >= 0.97 ? lo : hi;
  }
  return Math.max(minSize, clean(n));
}
function design(input) {
  const { spans, endBasis = 'pipe',
    systemId = 'senninger_up3', marks = {} } = input;
  let { familyId = null } = input;
  let { Q, endP = null, baseP = null, dropM, C, IDmm, minSize = 5, shapePct = 0,
    regulatorSetPsi = null, regulatorPosition = null, regulatorModel = 'auto',
    regulatorFlowMinGpm = null, regulatorFlowMaxGpm = null, sectorAngleDeg = 360, pcAngleDeg = 180, roundingMode = 'nearest',
    allowHalfSizes = false, cap14 = null,
    dropHoseIdMm = null, dropHoseLengthM = null, dropHoseC = null, dropFittingK = null,
    revHours100 = null, lastTowerR = null, maxTowerSpeedMMin = null,
    soilInfiltrationMmH = null, wettedDiameterM = null,
    filterLossEnabled = false, filterCleanLossPsi = null, filterDirtyLossPsi = null } = input;
  const parsedDesign = {};
  [['Q','تصرف البير'],['dropM','طول الدروب'],['C','معامل الاحتكاك C'],
   ['IDmm','القطر الداخلي للأنبوب'],['minSize','أصغر مقاس بداية'],['shapePct','نسبة تشكيل التوزيع'],
   ['sectorAngleDeg','زاوية دوران الجهاز'],['pcAngleDeg','زاوية جزئي الدائرة']]
    .forEach(([key, label]) => {
      const parsed = parseNumberInput({ Q, dropM, C, IDmm, minSize, shapePct, sectorAngleDeg, pcAngleDeg }[key], { required: true, label,
        integer: key === 'minSize' || key === 'shapePct' });
      if (parsed.error) throw new Error(parsed.message);
      parsedDesign[key] = parsed.value;
    });
  Q = parsedDesign.Q; dropM = parsedDesign.dropM;
  const dropHose = normalizeDropHose({ dropHoseIdMm, dropHoseLengthM, dropHoseC, dropFittingK }, dropM);
  /* تحذيرات السرعة والشدة: حدود اختيارية يدخلها المهندس من وثيقة الجهاز/التربة؛
     فارغ = غير مفحوص، ولا حد عام مفترض، ولا تغيير مقاسات ولا مانع تنفيذ. */
  const optNum = (raw, label, max) => {
    if (raw == null || raw === '') return null;
    const parsed = parseNumberInput(raw, { label, min: 0, max, exclusiveMin: true });
    if (parsed.error) throw new Error(parsed.message);
    return parsed.value;
  };
  revHours100 = optNum(revHours100, 'زمن اللفة عند 100%', null);
  lastTowerR = optNum(lastTowerR, 'مسافة البرج الأخير من المركز', null);
  maxTowerSpeedMMin = optNum(maxTowerSpeedMMin, 'حد سرعة البرج الأخير', 20);
  soilInfiltrationMmH = optNum(soilInfiltrationMmH, 'حد رشح التربة/الشدة', 200);
  wettedDiameterM = optNum(wettedDiameterM, 'قطر ابتلال آخر رشاش', 60);
  /* سيناريو فقد المرشح المتسخ: مغلق افتراضيًا وخانتاه فارغتان بلا قيم
     افتراضية؛ تفعيله يشترط الفقدين معًا عند تصرف خط الأساس الأمامي. */
  filterLossEnabled = filterLossEnabled === true || filterLossEnabled === 1 ||
    filterLossEnabled === '1' || filterLossEnabled === 'true';
  if (filterLossEnabled) {
    const parseLoss = (raw, label) => {
      const parsed = parseNumberInput(raw, { required: true, label, min: 0 });
      if (parsed.error) throw new Error(parsed.message);
      return parsed.value;
    };
    filterCleanLossPsi = parseLoss(filterCleanLossPsi, 'فقد المرشح نظيفًا');
    filterDirtyLossPsi = parseLoss(filterDirtyLossPsi, 'فقد المرشح متسخًا');
    if (filterDirtyLossPsi < filterCleanLossPsi)
      throw new Error('فقد المرشح متسخًا لا يقل عن فقده نظيفًا عند تصرف خط الأساس نفسه.');
  } else { filterCleanLossPsi = null; filterDirtyLossPsi = null; }
  const hasBaseP = baseP != null && baseP !== '';
  if (hasBaseP) {
    const parsedBase = parseNumberInput(baseP, { required: true, label: 'الضغط عند أول الخط', min: 0, exclusiveMin: true });
    if (parsedBase.error) throw new Error(parsedBase.message);
    baseP = parsedBase.value;
  } else baseP = null;
  if (hasBaseP) endP = null; /* قيمة نهاية قديمة في الفورم لا تحكم ولا تعطل الحساب */
  else if (endP != null && endP !== '') {
    const parsedEnd = parseNumberInput(endP, { label: 'ضغط النهاية', min: 0, exclusiveMin: true });
    if (parsedEnd.error) throw new Error(parsedEnd.message);
    endP = parsedEnd.value;
  } else throw new Error('ضغط النهاية مطلوب — اكتبه كإدخال تصميم أو اكتب الضغط عند أول الخط.');
  C = parsedDesign.C; IDmm = parsedDesign.IDmm; minSize = parsedDesign.minSize;
  shapePct = parsedDesign.shapePct; sectorAngleDeg = parsedDesign.sectorAngleDeg;
  pcAngleDeg = parsedDesign.pcAngleDeg;
  if (regulatorSetPsi != null && regulatorSetPsi !== '') {
    const parsedReg = parseNumberInput(regulatorSetPsi, { label: 'ضبط المنظم', min: 0, exclusiveMin: true });
    if (parsedReg.error) throw new Error(parsedReg.message);
    regulatorSetPsi = parsedReg.value;
  } else regulatorSetPsi = null;
  /* مكان المنظم: بلا منظم أو على كل مخرج فقط. القيمة القديمة span تُعرف
     فقط لإنتاج مانع صريح؛ التشخيص الهيدروليكي بلا منظم والمخرجات التنفيذية
     محجوبة حتى يختار المستخدم صراحة ويعيد الحساب، فلا تحويل صامت. */
  const legacySpanRegulator = regulatorPosition === LEGACY_SPAN_REGULATOR_POSITION;
  if (!regulatorPosition) regulatorPosition = regulatorSetPsi != null ? 'outlet' : 'none';
  if (!legacySpanRegulator && !REGULATOR_POSITIONS.includes(regulatorPosition))
    throw new Error('مكان المنظم غير معروف: ' + regulatorPosition);
  const regulatorPositionInput = regulatorPosition;
  if (legacySpanRegulator) regulatorPosition = 'none';
  if (!REGULATOR_MODEL_IDS.includes(regulatorModel || 'auto'))
    throw new Error('موديل المنظم غير معروف: ' + regulatorModel);
  regulatorModel = regulatorModel || 'auto';
  for (const [key, label] of [['regulatorFlowMinGpm', 'أدنى تصرف للمنظم'], ['regulatorFlowMaxGpm', 'أقصى تصرف للمنظم']]) {
    const raw = key === 'regulatorFlowMinGpm' ? regulatorFlowMinGpm : regulatorFlowMaxGpm;
    if (raw != null && raw !== '') {
      const parsed = parseNumberInput(raw, { label, min: 0, exclusiveMin: key === 'regulatorFlowMaxGpm' });
      if (parsed.error) throw new Error(parsed.message);
      if (key === 'regulatorFlowMinGpm') regulatorFlowMinGpm = parsed.value; else regulatorFlowMaxGpm = parsed.value;
    } else if (key === 'regulatorFlowMinGpm') regulatorFlowMinGpm = null; else regulatorFlowMaxGpm = null;
  }
  if (regulatorPosition === 'outlet' && regulatorModel === 'custom' &&
      !(regulatorFlowMinGpm != null && regulatorFlowMaxGpm != null && regulatorFlowMaxGpm > regulatorFlowMinGpm))
    throw new Error('مدى تصرف المنظم المخصص لازم: أدنى وأقصى تصرف (gpm) والأقصى أكبر من الأدنى.');
  const legacyRegulatorSetPsi = legacySpanRegulator ? regulatorSetPsi : null;
  if (regulatorPosition === 'none') regulatorSetPsi = null;
  else if (regulatorSetPsi == null)
    throw new Error('ضبط المنظم مطلوب مع اختيار مكان المنظم.');
  const elevation = normalizeElevation(input, spans.length);
  if (!['pipe', 'nozzle'].includes(endBasis)) throw new Error('end_pressure_basis required: pipe|nozzle');
  if (!['up97', 'nearest'].includes(roundingMode)) throw new Error('طريقة تقريب المقاس غير معروفة: ' + roundingMode);
  allowHalfSizes = normalizeAllowHalfSizes(allowHalfSizes) && halfSizesAllowed(systemId);
  const sizeStep = allowHalfSizes ? 0.5 : 1;
  /* حد عدد القطع لكل مقاس: مقفول افتراضيًا، وإدخال رقم يفعّله.
     التوزيع لفوق فقط: الزيادة تنقل للمقاس الأكبر المجاور، وبالتسلسل لو ممتلئ. */
  if (cap14 === '' || cap14 == null) cap14 = null;
  else {
    const parsedCap = parseNumberInput(cap14, { label: 'حد عدد القطع لكل مقاس', min: 1, integer: true });
    if (parsedCap.error) throw new Error(parsedCap.message);
    cap14 = parsedCap.value;
  }
  if (!(Q > 0) || !spans.length) throw new Error('تصرف وبحور لازمة');
  if (!(sectorAngleDeg > 0 && sectorAngleDeg <= 360)) throw new Error('زاوية دوران الجهاز يجب أن تكون أكبر من صفر ولا تزيد عن 360°.');
  if (!(pcAngleDeg > 0 && pcAngleDeg <= 360)) throw new Error('زاوية جزئي الدائرة يجب أن تكون أكبر من صفر ولا تزيد عن 360°.');
  const sectorFrac = sectorAngleDeg / 360;
  const sys = SYSTEMS[systemId]; if (!sys) throw new Error('نظام فوهة غير معروف: ' + systemId);
  if (familyId == null || familyId === '') familyId = DEFAULT_FAMILY_BY_SYSTEM[systemId];
  const family = FAMILIES_DATA.find(f => f.id === familyId) || null;
  if (!family) throw new Error('عائلة رشاش غير معروفة: ' + familyId);
  assertSameSystem(family.system, systemId);
  /* مدى المقاسات المنشور للعائلة حاكم للاختيار: لا مقاس خارجه أبدًا.
     أصغر مقاس يدخله المستخدم قد يرفع الحد الأدنى، ولا يخفضه تحت منشور العائلة. */
  const familyRange = Array.isArray(family.nozzle) ? family.nozzle : null;
  /* المقاس القابل للاختيار فعلًا = تقاطع مدى العائلة المنشور ومدى جدول
     التصرف المنشور؛ فلا مقاس مستنتجًا خارج الجدول ولا دون أوله (مثل D3000:
     مدى عائلته غير معروف لكن جدوله #9–50، فلا #6). بلا جدول تصرف يبقى
     مدى العائلة وحده حاكمًا مع تحذير التقريبي القائم. */
  const flowTable = flowBasisFor(systemId, familyId);
  const tableRange = flowTable.coefficients ? flowTable.range : null;
  const selectableRange = familyRange || tableRange ? [
    Math.max(familyRange ? familyRange[0] : -Infinity, tableRange ? tableRange[0] : -Infinity),
    Math.min(familyRange ? familyRange[1] : Infinity, tableRange ? tableRange[1] : Infinity)] : null;
  if (selectableRange && !(selectableRange[0] <= selectableRange[1])) throw new Error(
    'توقف الحساب: لا تقاطع بين مدى مقاسات عائلة ' + family.brand + ' ' + family.name +
    ' ومدى جدول تصرفها المنشور، فلا مقاس موجودًا قابلًا للاختيار.');
  if (selectableRange && minSize > selectableRange[1]) throw new Error(
    'توقف الحساب: أصغر مقاس بداية #' + minSize + ' أكبر من أكبر مقاس موجود لعائلة ' +
    family.brand + ' ' + family.name + ' وهو #' + selectableRange[1] +
    ' (المقاسات الموجودة #' + selectableRange[0] + '–#' + selectableRange[1] +
    ')، فلا مقاس صالح. خفّض أصغر مقاس بداية أو غيّر العائلة.');
  const effectiveMinSize = selectableRange ? Math.max(minSize, selectableRange[0]) : minSize;
  /* موديل المنظم: auto يتبع ماركة العائلة (Senninger→PSR2، Nelson→All-Flo،
     Komet→KPR-X) وهو افتراض معلن يغيّره المستخدم؛ none = مدى غير مفحوص. */
  const regulatorModelResolved = regulatorModel === 'auto'
    ? (regulatorPosition === 'outlet' ? (REGULATOR_MODEL_BY_BRAND[family.brand] || 'none') : 'none')
    : regulatorModel;
  const regulatorRange = regulatorSetPsi != null
    ? regulatorFlowRange(regulatorModelResolved, regulatorSetPsi, regulatorFlowMinGpm, regulatorFlowMaxGpm) : null;
  const warnings = [];
  if (family && !family.usable) warnings.push({ code: 'FAMILY_NOT_DESIGNABLE',
    text: family.name + ': غير قابلة للتصميم، حالتها ' + statusAr(family.status) + '، فالنتائج هيدروليكية عامة فقط.' });

  if (legacySpanRegulator) warnings.push({ code: 'LEGACY_SPAN_REGULATOR_BLOCKED',
    text: LEGACY_SPAN_REGULATOR_TEXT });
  const geo = positions(spans, marks);
  const { r, sp, spanOf, L, plugFlags, effectiveMarks, localOutlet, sprinklerNos,
    sprinklerSpacing } = geo, N = r.length;
  const isPlug = i => plugFlags[i];
  // حدود حلقة كل رشاش من منتصفات المسافات بين الرشاشات الفعلية، لا مواضع الأنبوب المسدودة
  const sprIdx = r.map((_, i) => i).filter(i => !isPlug(i));
  if (!sprIdx.length) throw new Error('لا رشاشات شغالة في الجهاز كله — كل المواضع مسدودة');
  const bounds = Array(N).fill(null);
  /* البحر الفارغ أو المسدد كليًا غير مروي كالبحر صفر: لا تدخل مساحته في
     توزيع أي رشاش مجاور، سواء كان في أول الجهاز أو وسطه أو آخره. */
  const drySpans = geo.spanMeta.filter(m => m.dry);
  const dryBetween = (a, b) => drySpans.filter(m => m.startM >= r[a] && m.endM <= r[b]);
  sprIdx.forEach((idx, k) => {
    /* أول/آخر رشاش: حد حلقته بداية/نهاية قطاع موضعه نفسه، لا المركز/الطرف؛
       مواضع مسدودة قبل أول شغال أو بعد آخر شغال منطقة غير مروية لا تُحمَّل
       على فوهته (كالبحر الجاف كليًا)، وإلا كبرت أول فوهة بمساحة المركز كلها. */
    let b0 = k === 0 ? Math.max(0, r[idx] - sp[idx] / 2)
      : (r[sprIdx[k - 1]] + r[idx]) / 2;
    let b1 = k === sprIdx.length - 1 ? Math.min(L, r[idx] + sp[idx] / 2)
      : (r[idx] + r[sprIdx[k + 1]]) / 2;
    if (k === 0) {
      const leading = drySpans.filter(m => m.endM <= r[idx]);
      if (leading.length) b0 = Math.max(b0, ...leading.map(m => m.endM));
    } else {
      const dry = dryBetween(sprIdx[k - 1], idx);
      if (dry.length) b0 = Math.max(...dry.map(m => m.endM));
    }
    if (k === sprIdx.length - 1) {
      const trailing = drySpans.filter(m => m.startM >= r[idx]);
      if (trailing.length) b1 = Math.min(b1, ...trailing.map(m => m.startM));
    } else {
      const dry = dryBetween(idx, sprIdx[k + 1]);
      if (dry.length) b1 = Math.min(...dry.map(m => m.startM));
    }
    bounds[idx] = [b0, b1];
  });
  /* التشغيل المسدود الجاف طرفي للجهاز فقط: مواضع مسدودة قبل أول شغال
     في الجهاز كله أو بعد آخر شغال فيه منطقتها غير مروية كنفس مسار البحر
     الجاف، وحد أول/آخر شغال قطاع موضعه نفسه. أما تشغيل مسدود عند أول
     بحر شغال داخلي أو طرفه الخارجي فليس جافًا: حد البحر حد إداري لا حد
     ري، والحلقة بين الجارين الشغالين على ناحيتيه بمنتصف المسافة بينهما
     كما في السد الداخلي. البحر الجاف كليًا مساره القائم وحده بلا تكرار. */
  const drySpanNos = new Set(drySpans.map(m => m.span));
  const deviceEdgePlugRuns = [];
  const firstLiveIdx = sprIdx[0], lastLiveIdx = sprIdx[sprIdx.length - 1];
  const leadPlugs = r.map((_, i) => i)
    .filter(i => i < firstLiveIdx && isPlug(i) && !drySpanNos.has(spanOf[i]));
  if (leadPlugs.length) deviceEdgePlugRuns.push({ side: 'lead', count: leadPlugs.length,
    span: spanOf[firstLiveIdx], fromM: Math.max(0, ...drySpans.filter(m => m.endM <= r[firstLiveIdx]).map(m => m.endM), 0),
    toM: bounds[firstLiveIdx][0], firstLiveOutlet: firstLiveIdx + 1 });
  const trailPlugs = r.map((_, i) => i)
    .filter(i => i > lastLiveIdx && isPlug(i) && !drySpanNos.has(spanOf[i]));
  if (trailPlugs.length) deviceEdgePlugRuns.push({ side: 'trail', count: trailPlugs.length,
    span: spanOf[lastLiveIdx], fromM: bounds[lastLiveIdx][1],
    toM: Math.min(L, ...drySpans.filter(m => m.startM >= r[lastLiveIdx]).map(m => m.startM), L),
    lastLiveOutlet: lastLiveIdx + 1 });
  const spanEdgePlugRuns = deviceEdgePlugRuns; /* اسم قديم للتوافق، والمعنى طرف الجهاز فقط */
  /* تشكيل خطي حرفي كما قبل الخطوات: عامل كل مخرج يميل تدريجيًا
     من المركز للطرف بحسب بعده ri من طول الجهاز L، ثم إعادة
     التطبيع على التصرف الكلي الثابت عند قسمة الأوزان على مجموعها. */
  const s = shapePct / 100;
  const shapeFactor = r.map(ri => 1 + s * (2 * ri / L - 1));
  /* جزئي الدائرة pc يعمل طوال اللفة وقوسه يدور مع الجهاز، ففونيةُه تُحجَّم
     بتصرف حلقته الكامل لا بنسبة القوس؛ تصغيرها بنسبة القوس يترك عجز عمق
     بنفس النسبة في حلقتها. القوس يؤثر في الشدة اللحظية والتغطية فقط.
     الأداة لا تحسب قطاع فالف مغلق: المغلق بنسبة f من اللفة يحتاج
     q/(1−f) وقت الفتح، وتقيسه على الحلقة الكاملة يعطي (1−f) فقط
     من المطلوب؛ المخرج المسدود يُعلَّم plug لا جزئي pc. */
  const w = r.map((ri, i) => (isPlug(i) ? 0 : (bounds[i][1] ** 2 - bounds[i][0] ** 2) * shapeFactor[i]));
  const sw = w.reduce((a, c) => a + c, 0);
  const qReq = w.map(wi => Q * wi / sw);
  const qBase = (() => { // بلا تشكيل، لعرض الأثر عدديًا
    const wb = r.map((ri, i) => isPlug(i) ? 0 : (bounds[i][1] ** 2 - bounds[i][0] ** 2));
    const sb = wb.reduce((a, c) => a + c, 0); return wb.map(wi => Q * wi / sb);
  })();

  const IDm = IDmm / 1000;
  const pipe = spanPipeSpecs(spans, IDmm, C);
  const cum = [], frictionSegments = [];
  let t = pipe.varies ? pipeLossBetween(0, r[0], Q, pipe) : hwPsi(Q, r[0], C, IDm);
  cum.push(t); let rem = Q - qReq[0];
  frictionSegments.push({ fromM: 0, toM: r[0], lengthM: r[0], flowGpm: Q,
    lossPsi: t, cumLossPsi: t, fromOutlet: 0, toOutlet: 1,
    label: 'المركز ← مخرج 1' });
  for (let i = 1; i < N; i++) {
    const loss = pipe.varies ? pipeLossBetween(r[i - 1], r[i], rem, pipe)
      : hwPsi(rem, r[i] - r[i - 1], C, IDm);
    t += loss; cum.push(t);
    frictionSegments.push({ fromM: r[i - 1], toM: r[i], lengthM: r[i] - r[i - 1],
      flowGpm: rem, lossPsi: loss, cumLossPsi: t, fromOutlet: i, toOutlet: i + 1,
      label: 'مخرج ' + i + ' ← مخرج ' + (i + 1) });
    rem -= qReq[i];
  }
  const fric = cum[N - 1];
  frictionSegments.forEach(seg => {
    const mv = pipe.varies ? pipeMaxVelocity(seg.flowGpm, seg.fromM, seg.toM, pipe) : null;
    seg.velocityMps = mv ? mv.velocityMps : pipeVelocityMps(seg.flowGpm, IDmm);
    seg.velocityIdMm = mv ? mv.idMm : IDmm;
    seg.velocitySpan = mv ? mv.span : null;
    seg.pipeSpecLabel = pipeSpecLabel(pipe, seg.fromM, seg.toM);
    seg.velocityLimitMps = PIPE_VELOCITY_WARN_MPS;
  });
  const maxVelocitySegment = frictionSegments.reduce((best, seg) =>
    !best || seg.velocityMps > best.velocityMps ? seg : best, null);
  const pipeVelocity = maxVelocitySegment ? {
    maxMps: maxVelocitySegment.velocityMps,
    limitMps: PIPE_VELOCITY_WARN_MPS,
    overLimit: maxVelocitySegment.velocityMps > PIPE_VELOCITY_WARN_MPS,
    ratioToLimit: maxVelocitySegment.velocityMps / PIPE_VELOCITY_WARN_MPS,
    segmentLabel: maxVelocitySegment.label,
    fromM: maxVelocitySegment.fromM, toM: maxVelocitySegment.toM,
    flowGpm: maxVelocitySegment.flowGpm, idMm: maxVelocitySegment.velocityIdMm || IDmm,
    span: maxVelocitySegment.velocitySpan || null, pipeSpecLabel: maxVelocitySegment.pipeSpecLabel || null,
    flowAtLimitGpm: maxVelocitySegment.flowGpm * PIPE_VELOCITY_WARN_MPS /
      maxVelocitySegment.velocityMps,
    idAtLimitMm: (maxVelocitySegment.velocityIdMm || IDmm) * Math.sqrt(maxVelocitySegment.velocityMps /
      PIPE_VELOCITY_WARN_MPS),
    basis: 'سرعة تصميمية في أقصى قطعة أنبوب v=Q/A بقطر بحر القطعة الداخلي الفعلي (الخاص بالبحر إن أُدخل وإلا العام) وتصرف القطعة؛ حد 2.1 م/ث فحص معتاد للتحذير فقط، لا حد مصنع عام ولا مانع تنفيذ'
  } : null;
  if (pipeVelocity && pipeVelocity.overLimit) warnings.push({
    code: 'PIPE_VELOCITY_HIGH',
    text: 'سرعة الماء في أقصى قطعة أنبوب (' + pipeVelocity.segmentLabel + '، ' +
      pipeVelocity.fromM.toFixed(2) + '–' + pipeVelocity.toM.toFixed(2) + ' م) هي ' +
      pipeVelocity.maxMps.toFixed(2) + ' م/ث عند تصرف ' + pipeVelocity.flowGpm.toFixed(2) +
      ' جالون/دقيقة وقطر داخلي ' + pipeVelocity.idMm.toFixed(2) + ' مم' +
      (pipeVelocity.span ? ' (بحر ' + pipeVelocity.span + ')' : '') + '، أي ' +
      pipeVelocity.ratioToLimit.toFixed(2) + '× حد الفحص المعتاد 2.10 م/ث. عند نفس القطر يقابل الحد ' +
      pipeVelocity.flowAtLimitGpm.toFixed(2) + ' جالون/دقيقة، وعند نفس التصرف يقابله قطر داخلي نحو ' +
      pipeVelocity.idAtLimitMm.toFixed(1) + ' مم؛ تحقق من القطر الداخلي الفعلي وحد الشركة/التصميم، فهذا تحذير لا مانع ولا يغيّر المقاسات.' });
  /* أساسا ضغط لا يجتمعان في الحكم: قيمة مدخلة للضغط عند أول الخط عند أول الخط تحسب كل مخرج
     بطرح احتكاكه التراكمي منها، وضغط النهاية عندها ناتج لا مدخل حاكم.
     وبلا قيمة مدخلة للضغط عند أول الخط يبقى ضغط النهاية هو الأساس وتُشتق قيمة الضغط عند أول الخط منه. */
  const elev = elevationProfile(spans, elevation);
  const flatZeroMainPath = elev.isZero;
  const elevAtOutlet = r.map(ri => elev.at(ri));
  const cumSpanStart = pipe.varies
    ? pipeCumAt(elev.bounds.slice(0, -1), r, qReq, Q, pipe)
    : flatZeroMainPath
      ? mainStyleCumAt(elev.bounds.slice(0, -1), r, qReq, Q, C, IDm)
      : cumFrictionAt(elev.bounds.slice(0, -1), r, qReq, Q, C, IDm);
  const cumSpanEnd = pipe.varies
    ? pipeCumAt(elev.bounds.slice(1), r, qReq, Q, pipe)
    : flatZeroMainPath
      ? mainStyleCumAt(elev.bounds.slice(1), r, qReq, Q, C, IDm)
      : cumFrictionAt(elev.bounds.slice(1), r, qReq, Q, C, IDm);
  /* ضغط نهاية الأنبوب التصميمي عند آخر مخرج: مستوٍ حرفيًا كما كان؛ وغير
     المستوي قيمة تمثيلية للفة. ضغط نهاية مدخل يعني تمثيليًا لا اتجاهًا واحدًا،
     فيُعكس منه ضغط أول الخط اللازم. */
  const endHoseLossPsi = dropHoseLossPsi(
    effectiveMarks[N - 1] === 'dual' ? qReq[N - 1] / 2 : qReq[N - 1], dropHose);
  const endHeadPsi = flatZeroMainPath ? 0 : elevAtOutlet[N - 1] * PSI_PER_M;
  let endPipeDesignCalc, Pp;
  if (flatZeroMainPath) {
    endPipeDesignCalc = !dropHose.enabled
      ? (baseP != null ? baseP - fric
        : endBasis === 'pipe' ? endP : endP - dropM * PSI_PER_M)
      : baseP != null ? baseP - fric
        : endBasis === 'pipe' ? endP : endP - dropM * PSI_PER_M + endHoseLossPsi;
    Pp = baseP != null ? baseP : endPipeDesignCalc + fric;
  } else if (baseP != null) {
    Pp = baseP;
    endPipeDesignCalc = representativePressurePsi(Pp - fric, endHeadPsi);
  } else {
    const endPipeP0 = endBasis === 'pipe'
      ? invertRepresentativePressurePsi(endP, endHeadPsi)
      : invertRepresentativePressurePsi(endP, endHeadPsi) - dropM * PSI_PER_M + endHoseLossPsi;
    endPipeDesignCalc = representativePressurePsi(endPipeP0, endHeadPsi);
    Pp = endPipeP0 + fric;
  }
  if (!(endPipeDesignCalc > 0)) throw new Error(baseP != null
    ? 'الضغط عند أول الخط لا يكفي بعد فاقد الاحتكاك ورأس المنسوب: ضغط نهاية الأنبوب التمثيلي سالب أو صفر، فارفع الضغط عند أول الخط أو راجع المناسيب.'
    : 'ضغط نهاية الأنبوب التمثيلي سالب أو صفر، فارفع ضغط النهاية أو قصّر الدروب.');
  if (Pp * 0.0689476 > 20) warnings.push({ code: 'BASE_PRESSURE_HIGH',
    text: 'الضغط عند أول الخط ' + (baseP != null ? 'المدخل' : 'اللازم') + ' ' + (Pp * 0.0689476).toFixed(2) + ' بار فوق 20 بار، فراجع التصرف والقطر الداخلي والضغوط.' });

  /* وضع المنظم: كل مخرج تحجيم عند الضبط وحارس دخول؛ بلا منظم (أو تشخيص
     حالة قديمة محجوبة) ضغط الفوهة = أول الخط − احتكاك − رأس منسوب + رأس دروب − فقد خرطومه. */
  const regSet = regulatorSetPsi != null && regulatorSetPsi > 0 ? regulatorSetPsi : null;
  if (regulatorSetPsi != null && !(regulatorSetPsi > 0)) throw new Error('ضبط منظم غير صالح: ' + regulatorSetPsi);
  const spanHydraulics = spans.map((_, si) => {
    const inletPipe = flatZeroMainPath ? Pp - cumSpanStart[si]
      : representativePressurePsi(Pp - cumSpanStart[si], elev.spanStartElevM[si] * PSI_PER_M);
    return { span: si + 1, inletPipePsi: inletPipe, startPipePsi: inletPipe,
      endPipePsi: flatZeroMainPath ? Pp - cumSpanEnd[si]
        : representativePressurePsi(Pp - cumSpanEnd[si], elev.spanEndElevM[si] * PSI_PER_M),
      startPipeWorstPsi: Pp - cumSpanStart[si] - Math.abs(elev.spanStartElevM[si]) * PSI_PER_M,
      endPipeWorstPsi: Pp - cumSpanEnd[si] - Math.abs(elev.spanEndElevM[si]) * PSI_PER_M,
      pipeIdMm: pipe.specs[si].idMm, pipeC: pipe.specs[si].C,
      pipeIdExplicit: pipe.specs[si].idExplicit, pipeCExplicit: pipe.specs[si].cExplicit,
      startElevM: elev.spanStartElevM[si], endElevM: elev.spanEndElevM[si],
      cumFrictionStartPsi: cumSpanStart[si], cumFrictionEndPsi: cumSpanEnd[si] };
  });
  const rows = r.map((ri, i) => {
    const si = spanOf[i] - 1;
    const headPsi = flatZeroMainPath ? 0 : elevAtOutlet[i] * PSI_PER_M;
    const pPipe0 = Pp - cum[i];
    const pPipe = flatZeroMainPath ? pPipe0 : representativePressurePsi(pPipe0, headPsi);
    const pPipeWorst = pPipe0 - Math.abs(headPsi);
    const pPipeBest = pPipe0 + Math.abs(headPsi);
    const mark = effectiveMarks[i] || null;
    const qSide = mark === 'dual' ? qReq[i] / 2 : qReq[i];
    const hoseLossPsi = dropHoseLossPsi(qSide, dropHose);
    const pInlet0 = pPipe0 + dropM * PSI_PER_M - hoseLossPsi;
    const pInlet = flatZeroMainPath ? pPipe + dropM * PSI_PER_M - hoseLossPsi
      : representativePressurePsi(pInlet0, headPsi);
    const pInletWorst = pInlet0 - Math.abs(headPsi);
    const pInletBest = pInlet0 + Math.abs(headPsi);
    const pSize = regulatorPosition === 'outlet' ? regSet : pInlet;
    if (mark !== 'plug' && !(pSize > 0)) throw new Error(
      'توقف الحساب: ضغط تحجيم المخرج ' + (i + 1) + ' التمثيلي صفر أو أقل (' + pSize.toFixed(2) +
      ' psi) بعد الاحتكاك ورأس المنسوب' + (dropHose.enabled ? ' وفقد خرطوم الدروب' : '') +
      '، فلا مقاس يحقق تصرفه. ارفع الضغط عند أول الخط أو راجع المناسيب والضبط وقطر الخرطوم.');
    /* هامش المنظم يحكم عند أسوأ سمت (أعلى منسوب لهذا المخرج)، لا التمثيلي. */
    const reg = regulatorPosition === 'outlet' && mark !== 'plug'
      ? checkRegulator({ setPsi: regSet, inletPsi: pInletWorst, q: qSide,
          flowRange: regulatorRange ? regulatorRange.range : null }) : null;
    const regInletOk = reg ? reg.marginPsi >= 0 : null;
    const regFlowOk = regulatorPosition === 'outlet' && mark !== 'plug' && regulatorRange
      ? qSide >= regulatorRange.range[0] && qSide <= regulatorRange.range[1] : null;
    return { i: i + 1, span: spanOf[i], spanOutlet: localOutlet[i], localOutlet: localOutlet[i],
      sprinklerNo: sprinklerNos[i], r: ri, outletStep: sp[i],
      sprinklerSpacing: sprinklerSpacing[i], spacing: sprinklerSpacing[i],
      b0: bounds[i] ? bounds[i][0] : null, b1: bounds[i] ? bounds[i][1] : null, mark,
      qReq: qReq[i], qSide, qNoShape: qBase[i], sectorAngleDeg, pcAngleDeg: mark === 'pc' ? pcAngleDeg : null, shapeFactor: shapeFactor[i], cumFric: cum[i],
      elevationM: elevAtOutlet[i], elevationAmplitudeM: elevAtOutlet[i],
      elevationHeadPsi: elevAtOutlet[i] * PSI_PER_M,
      pipeIdMm: pipe.specs[si].idMm, pipeC: pipe.specs[si].C,
      pPipe, pPipeWorst, pPipeBest, pNoz: pSize,
      pNozWorst: regulatorPosition === 'outlet' ? null : pInletWorst,
      pNozBest: regulatorPosition === 'outlet' ? null : pInletBest,
      pRegInlet: regulatorPosition === 'outlet' ? pInlet : null,
      pRegInletWorst: regulatorPosition === 'outlet' ? pInletWorst : null,
      pRegInletBest: regulatorPosition === 'outlet' ? pInletBest : null,
      dropHeadPsi: dropM * PSI_PER_M, dropHoseLossPsi: hoseLossPsi,
      regOk: reg ? regInletOk : null,
      regFlowGpm: regulatorPosition === 'outlet' ? qSide : null,
      regFlowOk,
      regMarginPsi: reg ? reg.marginPsi : null,
      regMarginInletPsi: reg ? reg.marginPsi : null,
      regMarginPipePsi: reg ? pPipeWorst - reg.needPsi : null,
      regNeedPsi: reg ? reg.needPsi : null,
      nCont: mark === 'plug' ? null : continuousNozzleSize(systemId, qSide, pSize, familyId),
      nFull: null, nFullBeforeCap: null, capAdjusted: false,
      forcedMin: false, forcedMinReason: null, forcedMinSize: null };
  });
  const endPipe = rows[N - 1].pPipe;
  if (!(endPipe > 0)) throw new Error(
    'ضغط نهاية الأنبوب سالب أو صفر (' + endPipe.toFixed(2) +
    ' psi) بعد الاحتكاك ورأس المنسوب، فارفع الضغط عند أول الخط أو راجع المناسيب وضبط المنظم.');
  // كل مخرج يُقرَّب مستقلًا لأقرب مقاس موجود (أو للوضع المختار)، بلا إجبار تدرج.
  for (const row of rows) {
    if (row.mark === 'plug') { row.nFull = null; continue; }
    if (selectableRange && row.nCont > selectableRange[1] + 1e-9) {
      const maxFlow = nozzleCoeff(systemId, selectableRange[1], familyId) *
        Math.sqrt(Math.max(row.pNoz, 0.01));
      throw new Error('توقف الحساب: التصرف المطلوب عند المخرج ' + row.i +
        ' هو ' + row.qSide.toFixed(2) + ' جالون/دقيقة للفوهة الواحدة، وأكبر مقاس منشور لعائلة ' +
        family.brand + ' ' + family.name + ' هو #' + selectableRange[1] +
        ' وتصرفه عند ضغط التحجيم ' + maxFlow.toFixed(2) +
        ' جالون/دقيقة فقط (المقاسات الموجودة #' + selectableRange[0] + '–#' + selectableRange[1] +
        ')، فالتصرف المطلوب لا يتحقق داخل مدى العائلة. غيّر العائلة أو التصرف أو الضغط أو التباعد.');
    }
    row.nFull = roundNozzleSize(row.nCont, roundingMode, effectiveMinSize, allowHalfSizes, systemId, familyId);
    if (selectableRange && (row.nFull < selectableRange[0] || row.nFull > selectableRange[1])) throw new Error(
      'توقف الحساب: اختيار المخرج ' + row.i + ' خرج عن المقاسات الموجودة لعائلة ' +
      family.brand + ' ' + family.name + ' #' + selectableRange[0] + '–#' + selectableRange[1] + '.');
  }
  /* توزيع زيادة حد العدد لفوق فقط فوق تقريب المقاس: كل نقلة لمقاس أكبر
     بمقدار واحد، ولو الجار ممتلئًا تُنقل منه نقلة متسلسلة للأكبر التالي في
     العملية نفسها. اختيار السلسلة الأقل زيادة في انحراف التصرف المطلق عند
     ضغط التحجيم، فيخرج آخر مخارج كل مقاس عادة لأن مستمرها أقرب للأكبر. */
  const capMoves = [];
  if (cap14 != null) {
    const pieces = row => row.mark === 'dual' ? 2 : 1;
    const sizeCounts = () => {
      const c = {};
      rows.forEach(row => { if (row.nFull != null) c[row.nFull] = (c[row.nFull] || 0) + pieces(row); });
      return c;
    };
    const flowAt = (row, n) => nozzleCoeff(systemId, n, familyId) * Math.sqrt(Math.max(row.pNoz, 0.01)) * pieces(row);
    const moveCost = row => Math.abs(flowAt(row, row.nFull + sizeStep) - row.qReq) -
      Math.abs(flowAt(row, row.nFull) - row.qReq);
    const canMoveUp = row => row.nFull != null &&
      !(selectableRange && row.nFull + sizeStep > selectableRange[1]);
    for (let guard = 0; guard < 10000; guard++) {
      const countsNow = sizeCounts();
      const over = Object.entries(countsNow).map(([n, c]) => [+n, c]).filter(([, c]) => c > cap14);
      if (!over.length) break;
      let best = null;
      for (const [startSize] of over) {
        /* سلسلة لفوق: مخارج من startSize ثم كل مقاس ممتلئ تالٍ حتى مقاس
           يستوعب القطع المنقولة إليه دون تجاوز الحد. */
        const chain = [];
        let size = startSize, feasible = true;
        for (let step = 0; step < 500; step++) {
          const candidates = rows.filter(row => row.nFull === size && canMoveUp(row) &&
            !chain.some(m => m.row === row));
          if (!candidates.length) { feasible = false; break; }
          candidates.sort((a, b) => moveCost(a) - moveCost(b) || b.i - a.i);
          chain.push({ row: candidates[0], from: size, to: Math.round((size + sizeStep) / sizeStep) * sizeStep });
          const simulated = { ...countsNow };
          chain.forEach(m => {
            simulated[m.from] = (simulated[m.from] || 0) - pieces(m.row);
            simulated[m.to] = (simulated[m.to] || 0) + pieces(m.row);
          });
          const createsOver = Object.entries(simulated).some(([n, c]) =>
            c > cap14 && c > (countsNow[n] || 0));
          if (!createsOver) break;
          size = Math.round((size + sizeStep) / sizeStep) * sizeStep;
          if (step === 499) feasible = false;
        }
        if (!feasible || !chain.length) continue;
        const simulated = { ...countsNow };
        chain.forEach(m => {
          simulated[m.from] = (simulated[m.from] || 0) - pieces(m.row);
          simulated[m.to] = (simulated[m.to] || 0) + pieces(m.row);
        });
        if (Object.entries(simulated).some(([n, c]) => c > cap14 && c > (countsNow[n] || 0)))
          continue;
        const cost = chain.reduce((a, m) => a + moveCost(m.row), 0);
        if (!best || cost < best.cost - 1e-12 ||
            (Math.abs(cost - best.cost) <= 1e-12 && chain.length < best.chain.length))
          best = { chain, cost };
      }
      if (!best) break; /* لا سلسلة ممكنة داخل مدى العائلة: يبقى التحذير صريحًا */
      best.chain.forEach(m => {
        if (m.row.nFullBeforeCap == null) m.row.nFullBeforeCap = m.from;
        m.row.nFull = m.to;
        m.row.capAdjusted = m.row.nFull !== m.row.nFullBeforeCap;
        capMoves.push({ i: m.row.i, from: m.from, to: m.to,
          original: m.row.nFullBeforeCap });
      });
    }
  }
  const capAdjustedRows = rows.filter(row => row.capAdjusted);
  // أمامي بالمقاسات الكاملة عند الضغط عند أول الخط
  const fwd = forward({ spans, rows, Pp, dropM, C, IDmm, k: sys.k, systemId, familyId, regulatorSetPsi: regSet, regulatorPosition, elevation, dropHose });
  const forwardDiffPct = (fwd.Q - Q) / Q * 100;
  if (!(fwd.pipeEnd > 0) || Math.abs(forwardDiffPct) > 15) {
    /* رسالة فقط، بلا تغيير أي مقاس: إذا كان أصغر مقاس منشور للعائلة
       نفسه أكبر من المطلوب عند مخارج كثيرة وفسّر تجاوز الباقة أو انهيار
       ضغط النهاية، تُسمّى علة مدى العائلة بشكل رسالة أكبر مقاس، مع إبقاء
       أرقام الحساب الأمامي دليلًا لا رسالة وحيدة. المخارج الأولى وحدها
       دون الحد الأدنى حالة عادية في كل جهاز، فلا تكفي وحدها لهذه الرسالة
       ما دامت الباقة الأمامية داخل الحارس. */
    const familyMinRows = selectableRange && effectiveMinSize === selectableRange[0]
      ? rows.filter(row => row.mark !== 'plug' && row.nCont < selectableRange[0] - 1e-9)
      : [];
    const familyMinExcess = familyMinRows.reduce((sum, row) => sum + Math.max(0,
      nozzleCoeff(systemId, row.nFull, familyId) * Math.sqrt(Math.max(row.pNoz, 0.01)) *
        (row.mark === 'dual' ? 2 : 1) - row.qReq), 0);
    const familyMinExplains = familyMinRows.length > 0 &&
      ((forwardDiffPct > 15 && familyMinExcess > fwd.Q - Q * 1.15) ||
       (!(fwd.pipeEnd > 0) && familyMinExcess > Q * 0.15));
    if (familyMinExplains) {
      const row = familyMinRows.reduce((best, x) => x.qSide > best.qSide ? x : best);
      const minFlow = nozzleCoeff(systemId, selectableRange[0], familyId) *
        Math.sqrt(Math.max(row.pNoz, 0.01));
      throw new Error('توقف الحساب: التصرف المطلوب عند المخرج ' + row.i +
        ' هو ' + row.qSide.toFixed(2) + ' جالون/دقيقة للفوهة الواحدة، وأصغر مقاس منشور لعائلة ' +
        family.brand + ' ' + family.name + ' هو #' + selectableRange[0] +
        ' وتصرفه عند ضغط التحجيم ' + minFlow.toFixed(2) +
        ' جالون/دقيقة، أي أكبر من المطلوب عند ' + familyMinRows.length +
        ' مخرجًا (المقاسات الموجودة #' + selectableRange[0] + '–#' + selectableRange[1] +
        ')، فالتصرف المطلوب لا يتحقق داخل مدى العائلة. وتصرف الباقة الأمامي ' +
        fwd.Q.toFixed(2) + ' جالون/دقيقة باختلاف ' + forwardDiffPct.toFixed(2) +
        '% عن التصرف الثابت ' + Q.toFixed(2) + '، وضغط نهاية الأنبوب ' +
        fwd.pipeEnd.toFixed(2) + ' psi' + (fwd.pipeEnd > 0 ? '' : ' (صفر أو أقل)') +
        '. غيّر العائلة أو التصرف أو الضغط أو التباعد.');
    }
    throw new Error(
      'توقف الحساب: الحساب الأمامي غير صالح — ضغط نهاية الأنبوب ' +
      fwd.pipeEnd.toFixed(2) + ' psi' + (fwd.pipeEnd > 0 ? '' : ' (صفر أو أقل)') +
      '، وتصرف الباقة الأمامي ' + fwd.Q.toFixed(2) + ' جالون/دقيقة باختلاف ' +
      forwardDiffPct.toFixed(2) + '% عن التصرف الثابت ' + Q.toFixed(2) +
      (Math.abs(forwardDiffPct) > 15 ? ' (أكثر من 15%)' : '') +
      '. راجع العائلة والمقاسات والتصرف والضغوط والقطر قبل اعتماد أي مقاس.');
  }
  rows.forEach((row, i) => { row.nozzleK = row.nFull == null ? null : nozzleCoeff(systemId, row.nFull, familyId);
    row.flowCoeffApproximate = row.nFull == null ? false : flowCoeffApproximate(systemId, row.nFull, familyId); row.qActual = fwd.q[i];
    row.deviationPct = row.qReq > 0 ? (row.qActual / row.qReq - 1) * 100 : null;
    row.pNozActual = fwd.pNoz[i];
    row.pRegInletActual = regulatorPosition === 'outlet' ? fwd.pInlet[i] : null;
    row.pPipeActual = fwd.pPipe[i];
    row.dropHoseLossActualPsi = fwd.dropHoseLossPsi ? fwd.dropHoseLossPsi[i] : row.dropHoseLossPsi; });
  frictionSegments.forEach(seg => {
    seg.endPipePsi = rows[seg.toOutlet - 1] ? rows[seg.toOutlet - 1].pPipe : Pp - seg.cumLossPsi;
    seg.actualCumLossPsi = fwd.cumFrictionPsi ? fwd.cumFrictionPsi[seg.toOutlet - 1] : null;
    seg.actualLossPsi = fwd.segmentLossPsi ? fwd.segmentLossPsi[seg.toOutlet - 1] : null;
    seg.actualEndPipePsi = flatZeroMainPath && seg.actualCumLossPsi != null ? Pp - seg.actualCumLossPsi
      : rows[seg.toOutlet - 1] ? rows[seg.toOutlet - 1].pPipeActual : null;
  });
  /* انتظام التوزيع الشعاعي النظري: معدل تصرف كل فونية على حلقتها مرجحًا ببعده عن المركز.
     توزيع شعاعي لتصرفات الفونية فقط؛ بلا نمط رشاش أو تراكب أو عرض مبلل أو رياح،
     وليس CUh الميداني لمعايرة العلب. وانحراف المطلوب منفصل لكل مخرج. */
  const liveRows = rows.filter(x => x.mark !== 'plug' && x.b0 != null && x.b1 > x.b0);
  const rateOf = (x, q) => q / (x.b1 ** 2 - x.b0 ** 2);
  const radialMean = liveRows.reduce((a, x) => a + x.r * rateOf(x, x.qActual), 0) /
    liveRows.reduce((a, x) => a + x.r, 0);
  const radialUniformityPct = 100 * (1 - liveRows.reduce((a, x) =>
      a + x.r * Math.abs(rateOf(x, x.qActual) - radialMean), 0) /
    liveRows.reduce((a, x) => a + x.r * rateOf(x, x.qActual), 0));
  const reqWeights = liveRows.map(x => x.qReq);
  const reqWeightSum = reqWeights.reduce((a, c) => a + c, 0);
  const requiredDeviation = {
    meanAbsPct: liveRows.reduce((a, x, i) =>
      a + reqWeights[i] * Math.abs(x.deviationPct || 0), 0) / reqWeightSum,
    rmsPct: Math.sqrt(liveRows.reduce((a, x, i) =>
      a + reqWeights[i] * (x.deviationPct || 0) ** 2, 0) / reqWeightSum),
    maxAbsPct: Math.max(...liveRows.map(x => Math.abs(x.deviationPct || 0))),
    meanPct: liveRows.reduce((a, x, i) =>
      a + reqWeights[i] * (x.deviationPct || 0), 0) / reqWeightSum,
    forcedMinCount: liveRows.filter(x => x.nCont < effectiveMinSize).length,
    unforcedMaxAbsPct: Math.max(0, ...liveRows.filter(x => x.nCont >= effectiveMinSize)
      .map(x => Math.abs(x.deviationPct || 0))),
    basis: 'انحراف تصرف فعلي عن مطلوب لكل مخرج شغال، مرجح بالتصرف المطلوب' };
  /* بند 4: إظهار المخارج التي فرضها الحد الأدنى الفعلي، بلا تغيير الافتراضي
     إلى أدنى العائلة وبلا تغيير أي مقاس. السبب يفرق بين أصغر مقاس بداية
     المختار وأدنى مقاس موجود للعائلة؛ أول مخرج شغال يبقى له تحذيره المنفصل
     بعتبتيه، ويُسمى هنا إن كان ضمن المفروضة لا يُدمج التحذيران. */
  const forcedMinReason = selectableRange && minSize < selectableRange[0] ? 'family'
    : selectableRange && minSize === selectableRange[0] ? 'both' : 'user';
  const forcedMinReasonAr = forcedMinReason === 'family'
    ? 'أدنى مقاس موجود للعائلة #' + selectableRange[0] +
      ' (أصغر مقاس بداية المختار #' + minSize + ' لا يخفضه)'
    : forcedMinReason === 'both'
      ? 'أصغر مقاس بداية المختار وأدنى مقاس موجود للعائلة معًا #' + effectiveMinSize
      : 'أصغر مقاس بداية المختار #' + effectiveMinSize +
        (selectableRange ? ' (أدنى مقاس موجود للعائلة #' + selectableRange[0] + ')' : '');
  rows.forEach(row => {
    row.forcedMin = row.mark !== 'plug' && row.nCont != null &&
      row.nCont < effectiveMinSize - 1e-9;
    row.forcedMinReason = row.forcedMin ? forcedMinReason : null;
    row.forcedMinSize = row.forcedMin ? effectiveMinSize : null;
  });
  const forcedMinRows = liveRows.filter(row => row.forcedMin);
  const forcedMin = {
    count: forcedMinRows.length,
    effectiveMinSize, userMinSize: minSize,
    familyMinSize: selectableRange ? selectableRange[0] : null,
    reason: forcedMinReason, reasonAr: forcedMinReasonAr,
    outlets: forcedMinRows.map(row => row.i),
    spans: [...new Set(forcedMinRows.map(row => row.span))],
    rows: forcedMinRows.map(row => ({
      outlet: row.i, span: row.span, spanOutlet: row.spanOutlet,
      distanceM: row.r, mark: row.mark, continuousSize: row.nCont,
      selectedSize: row.nFull, forcedMinSize: effectiveMinSize,
      reason: forcedMinReason,
      requiredGpm: row.qReq, deliveredGpm: row.qActual,
      requiredPerNozzleGpm: row.qSide,
      deliveredPerNozzleGpm: row.qActual / (row.mark === 'dual' ? 2 : 1),
      deviationPct: row.deviationPct,
      isFirstLiveOutlet: liveRows.length > 0 && row.i === liveRows[0].i })),
    requiredGpm: forcedMinRows.reduce((a, row) => a + row.qReq, 0),
    deliveredGpm: forcedMinRows.reduce((a, row) => a + row.qActual, 0),
    firstLiveOutlet: liveRows.length ? liveRows[0].i : null,
    firstLiveForced: forcedMinRows.some(row => liveRows.length && row.i === liveRows[0].i),
    basis: 'مخرج مفروض مقاسًا إذا كان مقاسه المستمر دون الحد الأدنى الفعلي؛ العرض والتحذير فقط، بلا تغيير الافتراضي أو المقاس أو الحساب' };
  forcedMin.excessGpm = forcedMin.deliveredGpm - forcedMin.requiredGpm;
  forcedMin.excessPct = forcedMin.requiredGpm > 0
    ? forcedMin.excessGpm / forcedMin.requiredGpm * 100 : null;
  forcedMin.minDeviationPct = forcedMinRows.length
    ? Math.min(...forcedMinRows.map(row => row.deviationPct)) : null;
  forcedMin.maxDeviationPct = forcedMinRows.length
    ? Math.max(...forcedMinRows.map(row => row.deviationPct)) : null;

  const counts = {};
  rows.forEach(row => { if (row.nFull != null) counts[row.nFull] = (counts[row.nFull] || 0) + (row.mark === 'dual' ? 2 : 1); });
  /* فحص دوران المنسوب: مسح سمت كامل بالمقاسات نفسها وضغط أول خط ثابت.
     الأسوأ للمنظم = أكبر حصة مطلوبة جائعة ثم أدنى هامش؛ وبلا منظم = أدنى
     تصرف كلي/ضغط فوهة أخير، والأفضل مقابله. التمثيلي هو fwd نفسه. */
  let elevationRotation = null;
  if (!elev.isZero) {
    const scans = [];
    /* cosθ وحده يحكم، فنصف اللفة 0–180° يغطي كل القيم بلا تكرار. */
    for (let j = 0; j <= ELEVATION_AZIMUTH_SAMPLES / 2; j++) {
      const azimuthDeg = 360 * j / ELEVATION_AZIMUTH_SAMPLES;
      const f = forward({ spans, rows, Pp, dropM, C, IDmm, k: sys.k, systemId, familyId,
        regulatorSetPsi: regSet, regulatorPosition, elevation, dropHose,
        azimuthCos: Math.cos(azimuthDeg * Math.PI / 180) });
      const live = liveRows.map(x => x.i - 1);
      const reqTotal = live.reduce((a, i) => a + rows[i].qReq, 0);
      const starvedIdx = regSet != null
        ? live.filter(i => f.pInlet[i] < regSet + 5) : [];
      scans.push({ azimuthDeg, Q: f.Q, pipeEnd: f.pipeEnd, pNozEnd: f.pNozEnd,
        minNozzlePsi: Math.min(...live.map(i => f.pNoz[i])),
        maxNozzlePsi: Math.max(...live.map(i => f.pNoz[i])),
        minRegMarginPsi: regSet != null
          ? Math.min(...live.map(i => f.pInlet[i] - (regSet + 5))) : null,
        starvedCount: starvedIdx.length,
        starvedRequiredSharePct: reqTotal > 0
          ? starvedIdx.reduce((a, i) => a + rows[i].qReq, 0) / reqTotal * 100 : 0 });
    }
    const worstFlow = scans.reduce((a, x) => x.Q < a.Q ? x : a);
    const bestFlow = scans.reduce((a, x) => x.Q > a.Q ? x : a);
    const worstReg = regSet != null ? scans.reduce((a, x) =>
      x.starvedRequiredSharePct > a.starvedRequiredSharePct ||
      (x.starvedRequiredSharePct === a.starvedRequiredSharePct &&
        x.minRegMarginPsi < a.minRegMarginPsi) ? x : a) : null;
    elevationRotation = { samples: ELEVATION_AZIMUTH_SAMPLES,
      representativeQ: fwd.Q, representativePipeEndPsi: fwd.pipeEnd,
      representativeNozzleEndPsi: fwd.pNozEnd,
      worstFlow, bestFlow, worstRegulator: worstReg,
      flowSwingPctOfRepresentative: fwd.Q > 0
        ? (bestFlow.Q - worstFlow.Q) / fwd.Q * 100 : null,
      basis: 'ارتفاع A(r)cosθ، تحجيم وتصرف تمثيلي بمتوسط √P على اللفة، مسح 36 سمتًا بالمقاسات نفسها وضغط أول خط ثابت، وفحص جوع المنظم عند أسوأ سمت' };
    if (regulatorPosition === 'none' && !legacySpanRegulator)
      warnings.push({ code: 'ELEVATION_NO_REGULATOR_BLOCKED',
        text: ELEVATION_NO_REGULATOR_TEXT + ' أرقام الفحص: تصرف تمثيلي ' +
          fwd.Q.toFixed(2) + ' جالون/دقيقة، أسوأ سمت ' + worstFlow.azimuthDeg.toFixed(0) +
          '° تصرفه ' + worstFlow.Q.toFixed(2) + ' وأفضل سمت ' +
          bestFlow.azimuthDeg.toFixed(0) + '° تصرفه ' + bestFlow.Q.toFixed(2) +
          ' (تأرجح ' + elevationRotation.flowSwingPctOfRepresentative.toFixed(2) +
          '% من التمثيلي)، وضغط فوهة الطرف تمثيليًا ' + fwd.pNozEnd.toFixed(2) +
          ' psi وأدنى/أقصى على اللفة ' +
          Math.min(...scans.map(x => x.minNozzlePsi)).toFixed(2) + '–' +
          Math.max(...scans.map(x => x.maxNozzlePsi)).toFixed(2) + ' psi.' });
  }
  const pcRows = rows.filter(x => x.mark === 'pc');
  if (pcRows.length) warnings.push({ code: 'PART_CIRCLE_COVERAGE',
    text: pcRows.length + ' مخرجًا جزئي الدائرة pc بقوس ' + pcAngleDeg + '°: الفونية محسوبة بتصرف حلقتها الكامل لأن القوس يدور مع الجهاز طوال اللفة، لا بنسبة القوس؛ الشدة اللحظية داخل القوس أعلى بنحو ×' +
      (360 / pcAngleDeg).toFixed(2) + ' من كامل الدائرة بنفس التصرف، واتجاه القطاع الجاف يحدد التغطية الفعلية. الأداة لا تحسب قطاع فالف مغلق: المخرج المغلق بنسبة f من اللفة يحتاج q/(1−f) وقت الفتح، وتقيسه على الحلقة الكاملة يعطي (1−f) فقط من المطلوب؛ المخرج المسدود يُعلَّم plug لا جزئي pc.' });
  /* أول مخرج شغال: الحارس على التصرف المسلَّم مقابل المطلوب، بأي مقاس
     مختار، لكنه مقيّد بعتبة مطلوب أولًا: لا يتكلم إلا إذا كان التصرف
     المطلوب للفوهة عند أول مخرج شغال 0.2 جالون/دقيقة فأكثر؛ فعلى أي
     جهاز عادي مطلوب أول رشاش قرب المركز أصغر من ذلك ويسلّم أصغر مقاس
     أكثر منه دائمًا، فلا معنى للتحذير هناك. وبعد اجتياز العتبة يأتي
     اختبار 25%: يظهر التحذير إذا كان حتى أصغر مقاس متاح/مسموح هنا
     يسلّم للفوهة الواحدة 25% فأكثر فوق مطلوبها عند ضغط الفوهة الفعلي
     الأمامي؛ عندها أي مقاس أكبر مختار يسلّم أكثر أيضًا. تحذير مراجعة
     لا مانع ولا يغيّر المقاسات. */
  const firstLiveRow = liveRows[0], nextLiveRow = liveRows[1] || null;
  const firstSides = firstLiveRow && firstLiveRow.mark === 'dual' ? 2 : 1;
  const firstDeliveredPerNozzle = firstLiveRow ? firstLiveRow.qActual / firstSides : null;
  const firstSmallestDeliveredPerNozzle = firstLiveRow && firstLiveRow.pNozActual > 0
    ? nozzleCoeff(systemId, effectiveMinSize, familyId) * Math.sqrt(firstLiveRow.pNozActual)
    : null;
  const firstSmallestExcessPct = firstLiveRow && firstLiveRow.qSide > 0 &&
      firstSmallestDeliveredPerNozzle != null
    ? (firstSmallestDeliveredPerNozzle / firstLiveRow.qSide - 1) * 100 : null;
  const firstOutletCheck = firstLiveRow ? {
    outlet: firstLiveRow.i, distanceM: firstLiveRow.r, size: firstLiveRow.nFull,
    requiredPerNozzleGpm: firstLiveRow.qSide,
    deliveredPerNozzleGpm: firstDeliveredPerNozzle,
    deliveredDeviationPct: firstLiveRow.deviationPct,
    smallestSize: effectiveMinSize,
    smallestDeliveredPerNozzleGpm: firstSmallestDeliveredPerNozzle,
    smallestExcessPct: firstSmallestExcessPct, thresholdPct: 25,
    requiredThresholdGpm: 0.2,
    requiredGatePassed: firstLiveRow.qSide >= 0.2,
    warning: firstLiveRow.qSide >= 0.2 &&
      firstSmallestExcessPct != null && firstSmallestExcessPct >= 25 } : null;
  if (firstOutletCheck && firstOutletCheck.warning)
    warnings.push({ code: 'FIRST_OUTLET_DEVIATION_HIGH',
      text: 'أول مخرج شغال (مخرج ' + firstLiveRow.i + ' عند ' + firstLiveRow.r.toFixed(2) +
        ' م، مقاس مختار #' + firstLiveRow.nFull + ') تصرفه المسلَّم للفوهة ' +
        firstDeliveredPerNozzle.toFixed(2) + ' جالون/دقيقة مقابل مطلوب ' +
        firstLiveRow.qSide.toFixed(2) + '، بانحراف ' +
        (firstLiveRow.deviationPct >= 0 ? '+' : '') + firstLiveRow.deviationPct.toFixed(1) +
        '%؛ وحتى أصغر مقاس متاح/مسموح هنا #' + effectiveMinSize +
        ' يسلّم ' + firstSmallestDeliveredPerNozzle.toFixed(2) +
        ' جالون/دقيقة، أي أكثر من المطلوب بـ' + firstSmallestExcessPct.toFixed(1) +
        '% عند ضغط فوهة فعلي ' + firstLiveRow.pNozActual.toFixed(2) + ' psi' +
        (nextLiveRow ? '، والجار الشغال التالي (مخرج ' + nextLiveRow.i +
          ') مطلوبه للفوهة ' + nextLiveRow.qSide.toFixed(2) : '') +
        '، وحلقة أول شغال ' + firstLiveRow.b0.toFixed(2) + '–' +
        firstLiveRow.b1.toFixed(2) + ' م. تحذير لا مانع ولا يغيّر المقاسات: ' +
        'أول فوهة لا تتحجّم صغيرًا كفاية لهذا المطلوب، فراجع سد أول موضع/المواضع الأولى أو خفض أصغر مقاس بداية إن وُجد مقاس منشور أصغر أو تغيير العائلة قبل الاعتماد.' });
  if (forcedMin.count) warnings.push({ code: 'FORCED_MIN_SIZE',
    text: forcedMin.count + ' مخرجًا مفروضًا على ' + forcedMinReasonAr +
      ': ' + forcedMin.rows.map(row => 'مخرج ' + row.outlet + ' (بحر ' + row.span +
        '، مستمر #' + row.continuousSize.toFixed(2) + ' ومختار #' + row.selectedSize +
        '، مطلوب ' + row.requiredGpm.toFixed(2) + ' ومسلَّم ' +
        row.deliveredGpm.toFixed(2) + ' جالون/دقيقة، انحراف ' +
        (row.deviationPct >= 0 ? '+' : '') + row.deviationPct.toFixed(1) + '%)').join('؛ ') +
      '. مجموع مطلوبها ' + forcedMin.requiredGpm.toFixed(2) +
      ' ومسلَّمها ' + forcedMin.deliveredGpm.toFixed(2) +
      ' جالون/دقيقة، بزيادة ' + forcedMin.excessGpm.toFixed(2) + ' (' +
      (forcedMin.excessPct >= 0 ? '+' : '') + forcedMin.excessPct.toFixed(1) +
      '%). ' + (forcedMin.firstLiveForced
        ? 'أولها هو أول مخرج شغال (مخرج ' + forcedMin.firstLiveOutlet +
          ')، وتحذير أول مخرج المنفصل يبقى بعتبة مطلوب 0.2 جالون/دقيقة واختبار 25% ولا يُدمج هنا. '
        : 'أول مخرج شغال (مخرج ' + forcedMin.firstLiveOutlet +
          ') ليس ضمن المفروضة، وتحذيره المنفصل يبقى بعتبتيه. ') +
      'تحذير عرض فقط: لا يغيّر الافتراضي إلى أدنى العائلة ولا أي مقاس أو حساب؛ راجع أصغر مقاس بداية والعائلة وسد/تباعد المواضع الأولى قبل الاعتماد أو طلب قطع الغيار.' });
  const flowBasis = flowBasisFor(systemId, familyId);
  const approxRows = rows.filter(x => x.nFull != null && x.flowCoeffApproximate);
  if (approxRows.length) warnings.push({ code: 'FLOW_COEFF_APPROXIMATE',
    text: approxRows.length + ' مخرجًا بمعامل تصرف تقريبي موسوم: ' +
      (flowBasis.coefficients ? 'مقاسات خارج مدى جدول ' + flowBasis.brand + ' ' + flowBasis.table +
        ' #' + flowBasis.range.join('–#') + ' (' + flowBasis.edition + ')'
        : flowBasis.text) + '؛ لا يُستخدم معامل شركة أخرى بدلًا منه.' });
  if (flowBasis.disputed) {
    const disputedRows = rows.filter(x => x.nFull != null &&
      x.nFull >= flowBasis.disputed[0] && x.nFull <= flowBasis.disputed[1]);
    if (disputedRows.length) warnings.push({ code: 'FLOW_TABLE_SOURCE_CONFLICT',
      text: disputedRows.length + ' مخرجًا بمقاسات #' + flowBasis.disputed.join('–#') +
        ' المتعارضة بين جدول Komet الحي وRif. 597؛ المعامل هنا من الجدول الحي المختار وموسوم بالتعارض.' });
  }
  const maxSpacing = geo.maxSprinklerSpacingM;
  /* لا حد تباعد عام لكل العائلات: الحاكم حد العائلة المختارة المنشور وحده
     (Super Spray/LDN ‏3.0 م، وPC-Rotator/KPS ‏3.4، وKPT Peak/Xcel TOP ‏6.1،
     وLDN Mini ‏2.13، وWide Spray Bubbler ‏1.52)؛ عائلة بلا حد منشور لا
     يُخترع لها حد مصنع، ويُعلن أن التباعد غير مفحوص بحد منشور. */
  if (family && family.spacingMaxM && maxSpacing != null && maxSpacing > family.spacingMaxM) warnings.push({ code: 'FAMILY_SPACING',
    text: 'تباعد الرشاشات الفعلي ' + maxSpacing.toFixed(2) + ' م فوق حد عائلة ' + family.brand + ' ' + family.name + ' المنشور ' + family.spacingMaxM + ' م، فراجع نمط السدادات وعدد المواضع.' });
  else if (family && !family.spacingMaxM && maxSpacing != null && maxSpacing > 3.0) warnings.push({ code: 'FAMILY_SPACING_UNCHECKED',
    text: 'أقصى تباعد رشاشات فعلي ' + maxSpacing.toFixed(2) + ' م، وعائلة ' + family.brand + ' ' + family.name +
      ' بلا حد تباعد منشور في بيانات الموقع، فالتباعد غير مفحوص بحد مصنع؛ لا حد عام 3.0 م يطبق على كل العائلات، فراجع وثيقة العائلة وارتفاع الفوهة قبل الاعتماد.' });
  Object.entries(counts).forEach(([n, c]) => { if (cap14 != null && c > cap14) warnings.push({ code: 'COUNT_OVER_14',
    text: 'عدد مقاس #' + n + ' هو ' + c + ' فوق حد ' + cap14 + ' ولم يمكن توزيع الزيادة لفوق داخل مدى العائلة.' }); });
  if (family && family.psi) {
    const liveP = rows.filter(x => x.mark !== 'plug').map(x => x.pNoz);
    const pMin = Math.min(...liveP), pMax = Math.max(...liveP);
    if (pMin < family.psi[0] || pMax > family.psi[1]) warnings.push({ code: 'FAMILY_PRESSURE',
      text: 'ضغط فوهة ' + pMin.toFixed(1) + '–' + pMax.toFixed(1) + ' psi خارج مدى ' + family.name +
        ' المنشور ' + family.psi.join('–') + ' psi، وتحت الحد الأدنى التصرف تقدير موسوم.' });
  }
  if (family && family.nozzle) {
    const bad = rows.filter(x => x.nFull != null && (x.nFull < family.nozzle[0] || x.nFull > family.nozzle[1]));
    if (bad.length) warnings.push({ code: 'FAMILY_SIZE',
      text: bad.length + ' مخرجًا بمقاس خارج مدى ' + family.name + ' المنشور #' + family.nozzle.join('–#') + '.' });
  }
  if (family && !family.nozzle) warnings.push({ code: 'FAMILY_SIZE_RANGE_UNKNOWN',
    text: 'مدى مقاسات عائلة ' + family.brand + ' ' + family.name +
      ' غير معروف من مصدر منشور، فالحساب مستمر لكن المقاسات المختارة غير متحققة داخل مدى عائلة منشور؛ تحقق من وثيقة المصنّع قبل الشراء أو التركيب.' });
  if (family && family.endOfSystem) warnings.push({ code: 'END_OF_SYSTEM_DEVICE',
    text: family.name + ' جهاز نهاية نظام بفوهات مليمتر، لا يُحجَّم كباقة مخارج؛ اختره عند الطرف من جداول المصنّع المرتبطة.' });
  if (family && family.diameterBasis) warnings.push({ code: 'DIAMETER_NULL',
    text: 'قطر ابتلال ' + family.name + ' لا يُحسب هنا (لا نشر خلايا جداول): أساسه الموثّق ' +
      basisAr(family.diameterBasis) + '؛ الحاسم وثيقة المصنّع المرتبطة أو قياس عينة، بلا استقراء' });
  if (!elev.isZero) warnings.push({ code: 'ELEVATION_PROFILE',
    text: 'منسوب أرض دوار داخل الحساب: ' + (elevation.mode === 'slope'
      ? 'انحدار منتظم ' + elevation.slopePct + '% سعة مرجعية، سعة منسوب الطرف ' +
        elev.towerElevationsM[elev.towerElevationsM.length - 1].toFixed(2) + ' م نسبة للمركز'
      : 'سعات مناسيب أبراج مرجعية نسبة للمركز ' +
        elev.towerElevationsM.map(v => v.toFixed(2)).join('، ') + ' م') +
      '؛ الارتفاع عند سمت θ هو A(r)cosθ، والتحجيم والتصرف الأمامي على حالة تمثيلية للفة بمتوسط √P لا اتجاه واحد، ورأس المنسوب 1.42233 psi/م. فحص 36 سمتًا: تصرف تمثيلي ' +
      elevationRotation.representativeQ.toFixed(2) + ' جالون/دقيقة، أسوأ/أفضل تصرف ' +
      elevationRotation.worstFlow.Q.toFixed(2) + '/' + elevationRotation.bestFlow.Q.toFixed(2) +
      ' عند ' + elevationRotation.worstFlow.azimuthDeg.toFixed(0) + '°/' +
      elevationRotation.bestFlow.azimuthDeg.toFixed(0) + '°، وضغط فوهة الطرف تمثيليًا ' +
      elevationRotation.representativeNozzleEndPsi.toFixed(2) + ' psi' +
      (elevationRotation.worstRegulator
        ? '، وأسوأ سمت للمنظم ' + elevationRotation.worstRegulator.azimuthDeg.toFixed(0) +
          '° بأدنى هامش دخول ' + elevationRotation.worstRegulator.minRegMarginPsi.toFixed(2) +
          ' psi وجائعين ' + elevationRotation.worstRegulator.starvedCount +
          ' (' + elevationRotation.worstRegulator.starvedRequiredSharePct.toFixed(2) +
          '% من التصرف المطلوب)' : '') +
      '. ضغط أول الخط ثابت مع السمت والتصرف متغير؛ بروفايل برج واحد خط مرجعي واحد لا مسح أرض كامل.' });
  if (drySpans.length) warnings.push({ code: 'DRY_SPAN_RENORMALIZED',
    text: 'بحر فارغ/مسدد كليًا (' + drySpans.map(m => m.span).join('، ') +
      ') غير مروي ومستبعد من حلقات التوزيع، لكن التصرف التصميمي الكلي ' + Q.toFixed(2) +
      ' جالون/دقيقة أعيد تطبيعه كاملًا على الحلقات المروية الباقية، فلا ينخفض مجموع التصرف بنسبة مساحة البحر الجاف ويُحسب العمق على المساحة المروية فقط. إن كان السد الكامل غلطًا راجع العلامات، وإن كان المقصود خفض التصرف الكلي فخفّض التصرف المدخل نفسه.' });
  if (deviceEdgePlugRuns.length) warnings.push({ code: 'EDGE_PLUGS_UNIRRIGATED',
    text: deviceEdgePlugRuns.map(run =>
      run.count + ' موضعًا مسدودًا في ' +
      (run.side === 'lead' ? 'أول الجهاز قبل أول رشاش شغال فيه (مخرج ' + run.firstLiveOutlet + ')'
        : 'طرف الجهاز بعد آخر رشاش شغال فيه (مخرج ' + run.lastLiveOutlet + ')') +
      '، المنطقة ' + run.fromM.toFixed(2) + '–' + run.toM.toFixed(2) +
      ' م من المركز غير مروية ومستبعدة من حلقة أول/آخر شغال، لا محمَّلة عليه').join('؛ ') +
      '. التصرف التصميمي الكلي ' + Q.toFixed(2) +
      ' جالون/دقيقة أعيد تطبيعه كاملًا على الحلقات المروية الباقية، والعمق على المساحة المروية فقط؛ إن كان السد غلطًا راجع العلامات، وإن كان المقصود خفض التصرف الكلي فخفّض التصرف المدخل نفسه. تشغيل مسدود عند حد بحر داخلي ليس جافًا وحلقته بمنتصف المسافة بين الجارين الشغالين.' });
  if (dropHose.enabled) {
    const liveHose = rows.filter(x => x.mark !== 'plug');
    warnings.push({ code: 'DROP_HOSE_LOSS',
      text: dropHose.basis + '؛ فقد التصميم بتصرفات مطلوبة ' +
        Math.min(...liveHose.map(x => x.dropHoseLossPsi)).toFixed(2) + '–' +
        Math.max(...liveHose.map(x => x.dropHoseLossPsi)).toFixed(2) +
        ' psi من أول رشاش لآخره، ويخصم من ضغط الفوهة ودخول منظم المخرج، وفي الأمامي يعاد بتصرف فعلي. القطر الاسمي لا يكفي: الحاسم القطر الداخلي الفعلي وطول الخرطوم ومعامل وصلته أو قياس ضغط عند الفوهة.' });
  }
  let regulator = null;
  if (regSet != null) {
    const live = rows.filter(x => x.mark !== 'plug');
    /* تصرف المنظم الفعلي = المسلَّم بالمقاس المختار عند الضبط، لا المطلوب بالحلقة. */
    live.forEach(x => {
      x.regFlowGpm = nozzleCoeff(systemId, x.nFull, familyId) * Math.sqrt(regSet);
      x.regFlowOk = regulatorRange
        ? x.regFlowGpm >= regulatorRange.range[0] && x.regFlowGpm <= regulatorRange.range[1] : null;
    });
    const starved = live.filter(x => !x.regOk);
    const minMargin = Math.min(...live.map(x => x.regMarginInletPsi));
    const minPipeMargin = Math.min(...live.map(x => x.regMarginPipePsi));
    const dropHeadPsi = dropM * PSI_PER_M;
    const starvedSpans = [];
    regulator = { setPsi: regSet, designFlowGpm: Q, deliveredFlowGpm: fwd.Q,
      deliveredDiffPct: forwardDiffPct, shortfallPct: Math.max(0, -forwardDiffPct),
      position: regulatorPosition,
      positionLabel: 'على كل مخرج',
      count: live.length,
      needPsi: regSet + 5, ok: starved.length === 0,
      starvedCount: starved.length, starvedOutlets: starved.map(x => x.i),
      starvedSpanCount: starvedSpans.length,
      starvedSpans: starvedSpans.map(x => x.span),
      minMarginPsi: minMargin, minMarginInletPsi: minMargin,
      minMarginPipePsi: minPipeMargin, dropHeadPsi,
      marginAssumption: REGULATOR_MARGIN_BASIS,
      model: regulatorModelResolved, modelLabel: regulatorRange ? regulatorRange.label : null,
      flowRangeGpm: regulatorRange ? regulatorRange.range : null,
      flowChecked: !!regulatorRange,
      flowOutCount: live.filter(x => x.regFlowOk === false).length,
      flowOutOutlets: live.filter(x => x.regFlowOk === false).map(x => x.i),
      flowOutSpans: [],
      flowObservedMinGpm: Math.min(...live.map(x => x.regFlowGpm)),
      flowObservedMaxGpm: Math.max(...live.map(x => x.regFlowGpm)),
      marginBasis: 'أساس هامش دخول المنظم المعتمد: ضغط الأنبوب عند المخرج + عمود النزول ' +
          '(طول الدروب × 1.42233 psi/م)' + (dropHose.enabled ? ' − فقد خرطوم الدروب بتصرف الرشاش' : '') +
          '؛ هامش الأنبوب وحده معروض للمقارنة فقط ولا يحكم الحارس',
      marginLabel: 'أدنى هامش دخول (أنبوب + عمود نزول) ' + minMargin.toFixed(2) +
          ' psi، وأدنى هامش أنبوب وحده ' + minPipeMargin.toFixed(2) +
          ' psi، مقابل شرط ضبط+5 = ' + (regSet + 5).toFixed(2) + ' psi',
      basis: 'تحجيم عند ضغط الضبط الثابت؛ حارس دخول لكل مخرج على أساس ضغط الأنبوب + عمود النزول' + (dropHose.enabled ? ' − فقد خرطومه' : '') + ' ≥ ضبط+5، ' +
          'مع عرض هامش الأنبوب وحده منفصلًا؛ فقد المنظم نفسه غير محسوب منحنى، والجائع تصرفه تقدير محافظ عند دخوله − 5 psi' };
    const deliveredNote = fwd.Q < Q
      ? '؛ التصرف المسلَّم أماميًا ' + fwd.Q.toFixed(2) + ' جالون/دقيقة مقابل التصرف التصميمي ' +
        Q.toFixed(2) + '، أي أقل بنسبة ' + Math.abs(forwardDiffPct).toFixed(2) +
        '% (المقام: التصرف التصميمي؛ النسبة = (التصميمي − المسلَّم) ÷ التصميمي × 100) ' +
        '% عند ضبط ' + regSet + ' psi، فالتجويع مانع تنفيذ لا نقص صامت'
      : '؛ التصرف المسلَّم أماميًا ' + fwd.Q.toFixed(2) + ' جالون/دقيقة مقابل التصرف التصميمي ' +
        Q.toFixed(2) + ' (اختلاف ' + forwardDiffPct.toFixed(2) + '%) عند ضبط ' + regSet +
        ' psi، والتجويع مانع تنفيذ رغم ذلك';
    if (starved.length) warnings.push({ code: 'REGULATOR_STARVED',
      text: starved.length + ' رشاشًا بمنظم جائع على أساس الدخول (أنبوب + عمود نزول): دخوله أقل من ' + (regSet + 5).toFixed(2) +
          ' psi (ضبط ' + regSet + '+5) — مواضع أنبوب ' + starved[0].i + '–' + starved[starved.length - 1].i +
          '، أدنى هامش دخول ' + minMargin.toFixed(2) + ' psi وأدنى هامش أنبوب وحده ' + minPipeMargin.toFixed(2) +
          ' psi؛ تصرفها المعروض فعلي تقديري عند الضغط المتاح لا عند الضبط' +
          (regulator.shortfallPct >= REGULATOR_SHORTFALL_BLOCK_PCT ? '' : deliveredNote) });
    if (regulator.shortfallPct >= REGULATOR_SHORTFALL_BLOCK_PCT) warnings.push({
      code: 'REGULATOR_SHORTFALL',
      text: 'تحذير نقص تصرف المنظم: التصرف المسلَّم أماميًا ' + fwd.Q.toFixed(2) +
        ' جالون/دقيقة أقل بنسبة ' + regulator.shortfallPct.toFixed(2) +
        '% من التصرف التصميمي ' + Q.toFixed(2) + ' جالون/دقيقة (المقام: التصرف التصميمي؛ النسبة = (التصميمي − المسلَّم) ÷ التصميمي × 100) عند ضبط ' +
        regSet + ' psi (' + regulator.positionLabel + ')، رغم ' +
        (starved.length ? 'وجود دخول جائع أيضًا' : 'اجتياز كل الدخول حارس ضبط+5') +
        '. هذا مانع تنفيذ لا رفض للحساب: راجع الضبط والضغط عند أول الخط والمقاسات قبل الشراء أو التركيب.' });
    if (regulatorRange && regulator.flowOutCount) warnings.push({ code: 'REGULATOR_FLOW_RANGE',
      text: 'تصرف ' + regulator.flowOutCount + ' منظم مخرج' +
        ' خارج مدى ' + regulatorRange.label + ' المنشور ' + regulatorRange.range[0] + '–' +
        regulatorRange.range[1] + ' gpm: التصرف الفعلي عبر المنظم ' +
        regulator.flowObservedMinGpm.toFixed(2) + '–' + regulator.flowObservedMaxGpm.toFixed(2) +
        ' gpm (مخارج ' + regulator.flowOutOutlets.slice(0, 12).join('، ') +
            (regulator.flowOutOutlets.length > 12 ? '…' : '') + ')' +
        '. خارج المدى المنشور لا يضمن المنظم ضبطه، فهو مانع تنفيذ لا تغيير مقاسات: غيّر الموديل أو عدد المخارج/التباعد أو مكان المنظم.' });
    else if (!regulatorRange) warnings.push({ code: 'REGULATOR_FLOW_UNCHECKED',
      text: 'مدى تصرف المنظم غير مفحوص: ' + (regulatorModelResolved === 'none'
        ? 'لم يُختر موديل منظم له مدى منشور (أو اخترت «غير مفحوص»)'
        : 'ضبط ' + regSet + ' psi ليس من ضبطات ' + (REGULATOR_MODELS[regulatorModelResolved] || {}).label + ' المنشورة') +
        '، فاجتياز حارس الدخول ضبط+5 لا يثبت أن تصرف كل منظم داخل مداه. اختر الموديل الفعلي أو مدى مخصصًا من وثيقته.' });
    if (!starved.length && regulator.shortfallPct < REGULATOR_SHORTFALL_BLOCK_PCT) warnings.push({ code: 'REGULATOR_MARGIN',
      text: ('منظم ضبط ' + regSet + ' psi: كل المخارج تجتاز حارس الدخول (أنبوب + عمود نزول) — ' + regulator.marginLabel) +
        (regulatorRange && !regulator.flowOutCount
          ? '؛ وتصرف كل منظم ' + regulator.flowObservedMinGpm.toFixed(2) + '–' +
            regulator.flowObservedMaxGpm.toFixed(2) + ' gpm داخل مدى ' + regulatorRange.label +
            ' المنشور ' + regulatorRange.range[0] + '–' + regulatorRange.range[1] + ' gpm' : '') });
  }
  /* فقد تراكمي عند نهاية كل بحر: البحر الصفر فقدُه احتكاك طوله بالتصرف الداخل إليه */
  {
    let prevCum = 0, usedQ = 0;
    geo.spanMeta.forEach(mt => {
      const inSpan = rows.filter(x => x.span === mt.span);
      mt.pipeIdMm = pipe.specs[mt.span - 1].idMm; mt.pipeC = pipe.specs[mt.span - 1].C;
      mt.pipeIdExplicit = pipe.specs[mt.span - 1].idExplicit;
      mt.pipeCExplicit = pipe.specs[mt.span - 1].cExplicit;
      mt.cumFrictionPsi = inSpan.length ? inSpan[inSpan.length - 1].cumFric
        : prevCum + (pipe.varies
          ? pipeLossBetween(mt.startM, mt.endM, Q - usedQ, pipe)
          : hwPsi(Q - usedQ, mt.lengthM, C, IDm));
      mt.spanFrictionPsi = mt.cumFrictionPsi - prevCum;
      mt.startElevM = elev.spanStartElevM[mt.span - 1];
      mt.endElevM = elev.spanEndElevM[mt.span - 1];
      mt.elevationChangeM = mt.endElevM - mt.startElevM;
      prevCum = mt.cumFrictionPsi;
      usedQ += inSpan.reduce((a, x) => a + x.qReq, 0);
    });
  }
  /* حارس بنية غير مؤكدة: بحر بتباعد شاذ عن وسيط الجهاز (>2.5×) يعني تعريف البحر/عدد
     مخارجه غير مؤكد، فتُحجب قائمة الشراء حتى يثبت التعريف — التصميم الهيدروليكي يعرض موسومًا فقط. */
  const sortedSp = [...sp].sort((a, b) => a - b);
  /* الوسيط الحقيقي: عند N زوجي متوسط القيمتين الوسطيين، لا العليا وحدها؛
     أخذ العليا يرفع عتبة 2.5× ويخفي بحرًا شاذًا على الحد. */
  const medianSpacing = N % 2
    ? sortedSp[Math.floor(N / 2)]
    : (sortedSp[N / 2 - 1] + sortedSp[N / 2]) / 2;
  const purchaseBlockReasons = geo.spanMeta
    .filter(x => x.outletStepM != null && x.outletStepM > 2.5 * medianSpacing)
    .map(x => 'بحر ' + x.span + ' بخطوة مخرج ' + x.outletStepM.toFixed(2) + ' م، أكثر من 2.5× وسيط خطوة مخارج الجهاز ' +
      medianSpacing.toFixed(2) + ' م — تعريف البحر وعدد مواضعه غير مؤكدين');
  const purchase = { blocked: purchaseBlockReasons.length > 0, reasons: purchaseBlockReasons,
    medianSpacingM: medianSpacing };
  if (purchase.blocked) warnings.push({ code: 'STRUCTURE_UNVERIFIED_PURCHASE_BLOCKED',
    text: 'قائمة الشراء محجوبة: ' + purchaseBlockReasons.join('؛ ') +
      '؛ يلزم إثبات بنية البحر من الملف/الميدان قبل أي شراء' });
  const totalAreaM2 = Math.PI * L * L * sectorFrac;
  const annulusAreaM2 = Math.PI * liveRows.reduce((a, x) =>
    a + (x.b1 ** 2 - x.b0 ** 2), 0);
  const irrigatedAreaM2 = Math.PI * sectorFrac * liveRows.reduce((a, x) =>
    a + (x.b1 ** 2 - x.b0 ** 2), 0);
  const areaM2 = irrigatedAreaM2; /* العمق ومعدل المساحة على المروي فقط */
  /* سرعة البرج الأخير عند مؤقت 100% من زمن اللفة المدخل، ومتوسط شدة
     الإضافة أثناء مرور آخر رشاش على مستطيل D×S: قطر الابتلال المدخل من
     وثيقة/قياس × تباعد آخر رشاش شغال فعليًا. ذروة النمط أعلى من المتوسط
     ولا رقم عام لها بلا نمط موثق؛ تجاوز المتوسط حد الرشح تجاوز مؤكد،
     ودونه لا يضمن الذروة. */
  const lastLiveRow = [...rows].reverse().find(x => x.mark !== 'plug');
  const towerR = lastTowerR != null && lastTowerR > 0 ? lastTowerR : L;
  const speed100MMin = revHours100 != null ? 2 * Math.PI * towerR / (revHours100 * 60) : null;
  const avgRateMmH = irrigatedAreaM2 > 0 ? fwd.Q * GPM_TO_M3H / irrigatedAreaM2 * 1000 : null;
  const lastSprinklerQGpm = lastLiveRow
    ? lastLiveRow.qActual / (lastLiveRow.mark === 'dual' ? 2 : 1) : null;
  const lastSpacingM = lastLiveRow && lastLiveRow.sprinklerSpacing > 0
    ? lastLiveRow.sprinklerSpacing : null;
  const lastIntensityMmH = wettedDiameterM != null && lastSpacingM != null && lastSprinklerQGpm != null
    ? lastSprinklerQGpm * GPM_TO_M3H / (wettedDiameterM * lastSpacingM) * 1000 : null;
  const speedIntensity = { revHours100, lastTowerR: towerR, speed100MMin,
    maxTowerSpeedMMin, soilInfiltrationMmH, wettedDiameterM, avgRateMmH,
    lastOutlet: lastLiveRow ? lastLiveRow.i : null, lastSprinklerQGpm, lastSpacingM, lastIntensityMmH,
    maxTimerPctForSpeed: speed100MMin != null && maxTowerSpeedMMin != null && speed100MMin > 0
      ? maxTowerSpeedMMin / speed100MMin * 100 : null,
    basis: 'سرعة برج أخير عند مؤقت 100% = 2πR÷(زمن اللفة×60)؛ متوسط شدة الإضافة أثناء مرور آخر رشاش = تصرفه ÷ (قطر الابتلال المدخل من وثيقة المصنّع/قياس × تباعده الفعلي)، وذروة النمط أعلى منها ولا رقم عام لها بلا نمط موثق؛ الحدود مدخلة من المهندس لا حد عام مفترض' };
  if (speed100MMin != null && maxTowerSpeedMMin != null && speed100MMin > maxTowerSpeedMMin)
    warnings.push({ code: 'TOWER_SPEED_HIGH',
      text: 'سرعة البرج الأخير عند مؤقت 100% هي ' + speed100MMin.toFixed(2) +
        ' م/دقيقة (برج عند ' + towerR.toFixed(1) + ' م، لفة ' + revHours100 +
        ' ساعة) فوق حدك المدخل ' + maxTowerSpeedMMin + ' م/دقيقة بنسبة ' +
        ((speed100MMin / maxTowerSpeedMMin - 1) * 100).toFixed(1) +
        '%؛ المؤقت عند الحد أو دونه ≤' + speedIntensity.maxTimerPctForSpeed.toFixed(1) +
        '% (لفة ≥' + (revHours100 * 100 / speedIntensity.maxTimerPctForSpeed).toFixed(2) +
        ' ساعة). تحذير لا مانع ولا يغيّر المقاسات؛ راجع حد شركة الجهاز/العجلات.' });
  if (soilInfiltrationMmH != null && lastIntensityMmH != null && lastIntensityMmH > soilInfiltrationMmH)
    warnings.push({ code: 'APPLICATION_INTENSITY_HIGH',
      text: 'متوسط شدة الإضافة أثناء مرور آخر رشاش (مخرج ' + speedIntensity.lastOutlet + '، تصرف ' +
        lastSprinklerQGpm.toFixed(2) + ' جالون/دقيقة) على قطر ابتلال ' +
        wettedDiameterM + ' م × تباعد فعلي ' + lastSpacingM.toFixed(2) + ' م هي ' + lastIntensityMmH.toFixed(2) +
        ' مم/ساعة، فوق حد رشح التربة المدخل ' + soilInfiltrationMmH + ' مم/ساعة بنسبة ' +
        ((lastIntensityMmH / soilInfiltrationMmH - 1) * 100).toFixed(1) +
        '%، وذروة نمط الرش أعلى من هذا المتوسط؛ خطر جريان سطحي عند الطرف. تحذير لا مانع ولا يغيّر المقاسات: راجع قطر الابتلال الموثّق ورشح التربة الفعلي وبقايا المحصول/الانحدار، وخفض العمق باللفة لا يخفض الشدة اللحظية.' });
  else if (soilInfiltrationMmH != null && lastIntensityMmH == null)
    warnings.push({ code: 'APPLICATION_INTENSITY_UNCHECKED',
      text: 'حد رشح التربة مدخل (' + soilInfiltrationMmH +
        ' مم/ساعة) لكن متوسط شدة الإضافة أثناء مرور آخر رشاش غير مفحوص ' +
        (wettedDiameterM == null ? 'لعدم إدخال قطر ابتلاله من وثيقة المصنّع/قياس' : 'لعدم وجود تباعد فعلي محسوب لآخر رشاش شغال') +
        '؛ معدل الإضافة المتوسط ' +
        (avgRateMmH == null ? '—' : avgRateMmH.toFixed(2)) +
        ' مم/ساعة متوسط عمق على المساحة المروية ولا يقارن بحد الرشح بدل الشدة.' });
  /* سيناريو فقد المرشح: يُحل بعد خط الأساس بالمقاسات نفسها، ولا يغيّر
     أي مقاس ولا يحوّل تحذيره إلى مانع على الشيت/المواد/CSV/الطباعة. */
  const filterLoss = filterLossEnabled && !legacySpanRegulator ? solveFilterLossScenario({
    spans, rows, Pp, dropM, C, IDmm, k: sys.k, systemId, familyId,
    regulatorSetPsi: regSet, regulatorPosition, elevation, dropHose,
    baseline: fwd,
    cleanPsi: filterCleanLossPsi, dirtyPsi: filterDirtyLossPsi }) : null;
  if (filterLoss && filterLoss.unavailable) warnings.push({ code: 'FILTER_LOSS_TOO_HIGH',
    text: 'سيناريو اتساخ المرشح غير قابل للحل بهذه القيم: فقد متسخ ' +
      filterLoss.dirtyPsi.toFixed(2) + ' psi عند تصرف خط الأساس ' +
      filterLoss.baselineFlowGpm.toFixed(2) + ' جالون/دقيقة يستهلك ضغط المصدر المستنتج ' +
      filterLoss.sourcePsi.toFixed(2) + ' psi كله تقريبًا، فلا أرقام سيناريو معروضة وخط الأساس كما هو. راجع قيمتي الفقد وضغط أول الخط.' });
  else if (filterLoss && filterLoss.noEffect) warnings.push({ code: 'FILTER_LOSS_NO_EFFECT',
    text: 'سيناريو فقد المرشح: الفقد نظيفًا ومتسخًا متساويان (' +
      filterLoss.cleanPsi.toFixed(2) + ' psi عند تصرف خط الأساس ' +
      filterLoss.baselineFlowGpm.toFixed(2) + ' جالون/دقيقة)، فلا أثر إضافيًا؛ المخرجات هي خط الأساس حرفيًا.' });
  else if (filterLoss) warnings.push({ code: 'FILTER_LOSS_FOULING',
    text: 'سيناريو اتساخ المرشح (مقاومة تربيعية متسقة ذاتيًا، ضغط المصدر قبل المرشح ثابت، بلا تغيير مقاسات): فقد نظيف ' +
      filterLoss.cleanPsi.toFixed(2) + ' psi ومتسخ ' + filterLoss.dirtyPsi.toFixed(2) +
      ' psi عند تصرف خط الأساس ' + filterLoss.baselineFlowGpm.toFixed(2) +
      ' جالون/دقيقة، أي ΔL=' + filterLoss.deltaPsi.toFixed(2) + ' psi (' +
      filterLoss.deltaPctOfRefNozzle.toFixed(1) + '% من ضغط فوهة آخر مخرج شغال المرجعي ' +
      filterLoss.refNozzlePsi.toFixed(2) + ' psi). ' + filterLoss.summaryLine +
      ' تحذير صيانة/تشغيل في السيناريو فقط، لا مانع على مخرجات التصميم الأساسي، ولا يدّعي حد صيانة من مصنع المرشح.' });
  const lastSpanRows = rows.filter(x => x.span === spans.length && x.mark !== 'plug');
  return { N, pipeOutlets: geo.pipeOutlets, sprinklerCount: geo.sprinklerCount,
    plugCount: geo.pipeOutlets - geo.sprinklerCount, spanMeta: geo.spanMeta, spanEdgePlugRuns, deviceEdgePlugRuns,
    maxSprinklerSpacingM: geo.maxSprinklerSpacingM,
    L, fric, Pp, basePInput: baseP, pressureBasis: baseP != null ? 'base' : 'end',
    endPInput: endP, endBasis, endPipeDesign: endPipe,
    endNozzleDesign: regulatorPosition === 'outlet' ? regSet : endPipe + dropM * PSI_PER_M - rows[N - 1].dropHoseLossPsi,
    rows, counts, warnings, family, familyId, minSize, effectiveMinSize, selectableRange, flowBasis,
    system: { ...sys, kBasis: flowBasis.text, source: flowBasis.source || sys.source },
    regulator, purchase, blockers: blockingWarnings(warnings),
    blocked: blockingWarnings(warnings).length > 0,
    spans, Q, dropM, dropHose, IDmm, C, spanPipeSpecs: pipe.specs, pipeVaries: pipe.varies,
    pipeVelocity, speedIntensity, filterLoss, regulatorSetPsi: legacySpanRegulator ? legacyRegulatorSetPsi : regSet, regulatorPosition: regulatorPositionInput,
    regulatorModel: regulatorModelResolved, regulatorFlowMinGpm, regulatorFlowMaxGpm,
    elevationMode: elevation.mode, slopePct: elevation.slopePct,
    towerElevationsM: elev.towerElevationsM, elevationRotation, spanHydraulics,
    legacySpanRegulator, legacyRegulatorSetPsi,
    sectorAngleDeg, pcAngleDeg, areaM2, totalAreaM2, irrigatedAreaM2,
    unirrigatedAreaM2: Math.max(0, totalAreaM2 - irrigatedAreaM2), annulusAreaM2,
    roundingMode, allowHalfSizes, sizeStep, cap14, capMoves, capAdjustedCount: capAdjustedRows.length,
    capAdjustedOutlets: capAdjustedRows.map(row => row.i), frictionSegments,
    radialUniformityPct, cuhPct: radialUniformityPct, requiredDeviation, forcedMin, firstOutletCheck,
    avgCont: rows.filter(x => x.nCont != null).reduce((a, x) => a + x.nCont, 0) / rows.filter(x => x.nCont != null).length,
    avgFull: rows.filter(x => x.nFull != null).reduce((a, x) => a + x.nFull, 0) / rows.filter(x => x.nFull != null).length,
    forward: fwd, forwardDiffPct,
    grossDepthMmDay: fwd.Q * 3.78541 * 60 * 24 / 1000 / areaM2 * 1000,
    gpmPerAcre: Q / (areaM2 / 4046.86),
    lastSpan: { qAvg: lastSpanRows.length
        ? lastSpanRows.reduce((a, x) => a + x.qReq, 0) / lastSpanRows.length : null,
      intensityNote: 'شدة محور آخر بحر غير محسوبة لعدم نشر قطر ابتلال للعائلة والارتفاع' },
    shapePct,
    shapeEffect: { firstSpanFactor: shapeFactor[sprIdx[0]],
      lastSpanFactor: shapeFactor[sprIdx[sprIdx.length - 1]],
      firstOutletQChangePct: qBase[sprIdx[0]] ? (qReq[sprIdx[0]] / qBase[sprIdx[0]] - 1) * 100 : 0,
      lastOutletQChangePct: qBase[sprIdx[sprIdx.length - 1]]
        ? (qReq[sprIdx[sprIdx.length - 1]] / qBase[sprIdx[sprIdx.length - 1]] - 1) * 100 : 0 } };
}

function forward({ spans, rows, Pp, dropM, C, IDmm, k, systemId = null, familyId = null,
  regulatorSetPsi = null, regulatorPosition = null, elevation = null, dropHose = null,
  azimuthCos = null }) {
  if (!dropHose) dropHose = normalizeDropHose({}, dropM);
  const { r } = positions(spans), N = r.length, IDm = IDmm / 1000;
  const pipe = spanPipeSpecs(spans, IDmm, C);
  const regSet = regulatorSetPsi != null && regulatorSetPsi > 0 ? regulatorSetPsi : null;
  if (!regulatorPosition) regulatorPosition = regSet != null ? 'outlet' : 'none';
  const elev = elevationProfile(spans, elevation || { mode: 'flat', slopePct: null, towerElevationsM: null });
  const elevAtOutlet = r.map(ri => elev.at(ri));
  /* pInlet: ضغط عند أسفل الدروب قبل منظم المخرج/الفوهة.
     بلا منظم: ضغط الرشاش = pInlet. منظم كل مخرج سليم الدخول: الضبط؛
     جائع: الدخول − 5 تقدير محافظ موسوم. قيمة span قديمة لا تصل هنا كنموذج. */
  if (regulatorPosition === LEGACY_SPAN_REGULATOR_POSITION) regulatorPosition = 'none';
  /* pInlet0 ضغط الدخول بلا حد منسوب؛ الفعلي عند سمت θ هو pInlet0−h·cosθ.
     azimuthCos=null يعني الحالة التمثيلية للفة (متوسط √P)، ورقم يعني سمتًا
     بعينه لفحص الأسوأ/الأفضل. المستوي لا يمر بهذا أصلًا. */
  let pInlet0 = Array(N).fill(20), q, pPipe = Array(N).fill(20);
  const headPsiAt = elevAtOutlet.map(v => v * PSI_PER_M);
  const pSprinklerAt = inlet => regulatorPosition !== 'outlet' ? inlet
    : inlet >= regSet + 5 ? regSet : Math.max(0.01, inlet - 5);
  const sqrtSprinklerMean = i => {
    if (elev.isZero || azimuthCos != null)
      return Math.sqrt(Math.max(pSprinklerAt(pInlet0[i] - headPsiAt[i] * (azimuthCos || 0)), 0.01));
    let sum = 0;
    for (let j = 0; j < ELEVATION_AZIMUTH_SAMPLES; j++) {
      const cosTheta = Math.cos(2 * Math.PI * j / ELEVATION_AZIMUTH_SAMPLES);
      sum += Math.sqrt(Math.max(pSprinklerAt(pInlet0[i] - headPsiAt[i] * cosTheta), 0.01));
    }
    return sum / ELEVATION_AZIMUTH_SAMPLES;
  };
  const flow = i => {
    const row = rows[i]; if (row.mark === 'plug' || row.nFull == null) return 0;
    const coeff = systemId && SYSTEMS[systemId] ? nozzleCoeff(systemId, row.nFull, familyId)
      : k * row.nFull * row.nFull;
    const one = coeff * sqrtSprinklerMean(i);
    return row.mark === 'dual' ? 2 * one : one;
  };
  let cumFrictionPsi = Array(N).fill(0);
  const flatZeroMainPath = elev.isZero;
  for (let it = 0; it < 200; it++) {
    q = rows.map((_, i) => flow(i)); const Q = q.reduce((a, c) => a + c, 0);
    if (flatZeroMainPath) {
      /* مستوٍ/صفر: نفس مسار main حرفيًا، بلا حد منسوب ولا طرح بداية بحر
         من احتكاك تراكمي، فلا فرق تقريبي في التصرف أو الانتظام. */
      const cum = [];
      let t = pipe.varies ? pipeLossBetween(0, r[0], Q, pipe) : hwPsi(Q, r[0], C, IDm);
      cum.push(t); let rem = Q - q[0];
      for (let i = 1; i < N; i++) {
        t += pipe.varies ? pipeLossBetween(r[i - 1], r[i], rem, pipe)
          : hwPsi(rem, r[i] - r[i - 1], C, IDm);
        cum.push(t); rem -= q[i];
      }
      cumFrictionPsi = cum;
      const nw = cum.map((c, i) => Pp - c + dropM * PSI_PER_M -
            dropHoseLossPsi(rows[i].mark === 'dual' ? q[i] / 2 : q[i], dropHose));
      pPipe = nw.map((v, i) => v - dropM * PSI_PER_M +
        dropHoseLossPsi(rows[i].mark === 'dual' ? q[i] / 2 : q[i], dropHose));
      if (Math.max(...nw.map((v, i) => Math.abs(v - pInlet0[i]))) < 1e-7) { pInlet0 = nw; break; }
      pInlet0 = nw.map((v, i) => 0.5 * v + 0.5 * pInlet0[i]);
      continue;
    }
    cumFrictionPsi = pipe.varies ? pipeCumAt(r, r, q, Q, pipe)
      : cumFrictionAt(r, r, q, Q, C, IDm);
    const nw0 = cumFrictionPsi.map((c, i) => Pp - c + dropM * PSI_PER_M -
      dropHoseLossPsi(rows[i].mark === 'dual' ? q[i] / 2 : q[i], dropHose));
    if (Math.max(...nw0.map((v, i) => Math.abs(v - pInlet0[i]))) < 1e-7) { pInlet0 = nw0; break; }
    pInlet0 = nw0.map((v, i) => 0.5 * v + 0.5 * pInlet0[i]);
  }
  q = rows.map((_, i) => flow(i));
  const dropHoseLosses = rows.map((row, i) =>
    dropHoseLossPsi(row.mark === 'dual' ? q[i] / 2 : q[i], dropHose));
  let pInlet, pNoz;
  if (flatZeroMainPath) {
    pInlet = pInlet0;
    pNoz = pInlet.map(v => pSprinklerAt(v));
    pPipe = pInlet.map((v, i) => v - dropM * PSI_PER_M + dropHoseLosses[i]);
    cumFrictionPsi = dropHose.enabled
        ? pPipe.map(p => Pp - p)
        : pInlet.map(p => Pp + dropM * PSI_PER_M - p);
  } else if (azimuthCos != null) {
    pInlet = pInlet0.map((v, i) => v - headPsiAt[i] * azimuthCos);
    pNoz = pInlet.map(v => pSprinklerAt(v));
    pPipe = pInlet.map((v, i) => v - dropM * PSI_PER_M + dropHoseLosses[i]);
  } else {
    pInlet = pInlet0.map((v, i) => representativePressurePsi(v, headPsiAt[i]));
    pNoz = rows.map((_, i) => { const m = sqrtSprinklerMean(i); return m * m; });
    pPipe = cumFrictionPsi.map((c, i) =>
      representativePressurePsi(Pp - c, headPsiAt[i]));
  }
  const pInletWorst = pInlet0.map((v, i) => v - Math.abs(headPsiAt[i]));
  const pInletBest = pInlet0.map((v, i) => v + Math.abs(headPsiAt[i]));
  const segmentLossPsi = cumFrictionPsi.map((c, i) =>
    c - (i ? cumFrictionPsi[i - 1] : 0));
  return { Q: q.reduce((a, c) => a + c, 0), q, pInlet, pInlet0, pInletWorst, pInletBest,
    pPipe, dropHoseLossPsi: dropHoseLosses,
    cumFrictionPsi, segmentLossPsi,
    frictionPsi: cumFrictionPsi[N - 1],
    azimuthCos, representative: !flatZeroMainPath && azimuthCos == null,
    pipeEnd: pPipe[N - 1],
    pipeEndWorst: Pp - cumFrictionPsi[N - 1] - Math.abs(headPsiAt[N - 1]),
    pipeEndBest: Pp - cumFrictionPsi[N - 1] + Math.abs(headPsiAt[N - 1]),
    pNozEnd: pNoz[N - 1], pNoz };
}

/* سيناريو فقد المرشح المتسخ — نموذج مقاومة تربيعية متسق ذاتيًا:
   قيمتا الفقد عند تصرف خط الأساس الأمامي المسلَّم Q0 نفسه، فالمقاومتان
   Kc=Lc/Q0² وKd=Ld/Q0²، وضغط المصدر قبل المرشح ثابت مستنتج من نقطة
   خط الأساس: Psource=Pline,0+Lc. يُحل Pline(Q)=Psource−Kd·Q² مع
   Q=forward(Pline) بالتكرار بالمقاسات نفسها، فينخفض فقد المرشح المتسخ
   مع انخفاض التصرف؛ لا إزاحة ثابتة ΔL ولا طرح مباشر من ضغط الطرف.
   ΔL=صفر يعيد خط الأساس نفسه بلا حل منفصل. */
function solveFilterLossScenario({ spans, rows, Pp, dropM, C, IDmm, k, systemId,
  familyId, regulatorSetPsi, regulatorPosition, elevation, dropHose,
  baseline, cleanPsi, dirtyPsi }) {
  const Q0 = baseline.Q, deltaPsi = dirtyPsi - cleanPsi;
  const liveIdx = rows.map((row, i) => i).filter(i => rows[i].mark !== 'plug');
  const lastIdx = liveIdx[liveIdx.length - 1], lastRow = rows[lastIdx];
  /* مرجع النسبة ضغط تصميم خط الأساس عند آخر مخرج شغال (مثال القبول:
     فوهة 11.995 وأنبوب 10.2882 فالنسبة 50.0% لا 58.3%)؛ والضغط الفعلي
     الأمامي قبل/بعد يعرض منفصلًا في البطاقة. */
  const refNozzlePsi = lastRow.pNoz, refPipePsi = lastRow.pPipe;
  const base = { enabled: true, cleanPsi, dirtyPsi, deltaPsi,
    baselineFlowGpm: Q0, lineBeforePsi: Pp, sourcePsi: Pp + cleanPsi,
    refOutlet: lastRow.i, refSpan: lastRow.span, refDistanceM: lastRow.r,
    refNozzlePsi, refPipePsi,
    deltaPctOfRefNozzle: refNozzlePsi > 0 ? deltaPsi / refNozzlePsi * 100 : null,
    regulatorPosition, regulatorSetPsi,
    basis: 'مرشح كمقاومة تربيعية K=الفقد÷Q0² عند تصرف خط الأساس الأمامي المسلَّم، وضغط مصدر ثابت قبل المرشح، وحل أمامي متسق بالمقاسات نفسها؛ لا إزاحة ثابتة ولا تغيير مقاسات' };
  let scen = baseline, lineAfterPsi = Pp;
  if (deltaPsi > 0) {
    const Kd = dirtyPsi / (Q0 * Q0), sourcePsi = Pp + cleanPsi;
    let qGuess = Q0, solved = null;
    for (let it = 0; it < 100; it++) {
      const pLine = sourcePsi - Kd * qGuess * qGuess;
      if (!(pLine > 0.01)) { solved = null; break; }
      const f = forward({ spans, rows, Pp: pLine, dropM, C, IDmm, k, systemId,
        familyId, regulatorSetPsi, regulatorPosition, elevation, dropHose });
      solved = { f, pLine };
      if (Math.abs(f.Q - qGuess) < 1e-9) { qGuess = f.Q; break; }
      qGuess = 0.5 * qGuess + 0.5 * f.Q;
    }
    if (!solved) return { ...base, unavailable: true };
    /* تمريرة أخيرة عند التصرف المتسق حتى تتطابق الأرقام المعروضة مع Q المحلول */
    lineAfterPsi = sourcePsi - Kd * qGuess * qGuess;
    if (!(lineAfterPsi > 0.01)) return { ...base, unavailable: true };
    scen = forward({ spans, rows, Pp: lineAfterPsi, dropM, C, IDmm, k, systemId,
      familyId, regulatorSetPsi, regulatorPosition, elevation, dropHose });
  }
  const Kd = Q0 > 0 ? dirtyPsi / (Q0 * Q0) : 0;
  const out = { ...base, noEffect: deltaPsi === 0, unavailable: false,
    kClean: Q0 > 0 ? cleanPsi / (Q0 * Q0) : 0, kDirty: Kd,
    scenarioFlowGpm: scen.Q,
    scenarioFlowPct: Q0 > 0 ? scen.Q / Q0 * 100 : null,
    lineAfterPsi, actualDirtyLossPsi: Kd * scen.Q * scen.Q,
    actualLineShiftPsi: Pp - lineAfterPsi,
    lastPipeBeforePsi: baseline.pPipe[lastIdx], lastPipeAfterPsi: scen.pPipe[lastIdx],
    lastNozzleBeforePsi: baseline.pNoz[lastIdx], lastNozzleAfterPsi: scen.pNoz[lastIdx],
    lastFlowBeforeGpm: baseline.q[lastIdx], lastFlowAfterGpm: scen.q[lastIdx],
    lastFlowPct: baseline.q[lastIdx] > 0 ? scen.q[lastIdx] / baseline.q[lastIdx] * 100 : null,
    marginUnits: [], starving: null, worstMargin: null, summaryLine: '' };
  if (regulatorPosition === 'outlet') {
    const need = regulatorSetPsi + 5;
    const units = liveIdx.map(i => ({ kind: 'outlet', outlet: rows[i].i,
        span: rows[i].span, distanceM: rows[i].r,
        marginBeforePsi: rows[i].regMarginInletPsi,
        marginAfterPsi: (scen.pInletWorst ? scen.pInletWorst[i] : scen.pInlet[i]) - need,
        liveCount: 1, rowIdx: [i] }));
    units.forEach(u => { u.starving = u.marginAfterPsi < 0; });
    out.marginUnits = units.map(({ rowIdx, ...u }) => u);
    const starvingUnits = units.filter(u => u.starving);
    const starvingIdx = [...new Set(starvingUnits.flatMap(u => u.rowIdx))];
    const reqTotal = liveIdx.reduce((a, i) => a + rows[i].qReq, 0);
    const reqStarving = starvingIdx.reduce((a, i) => a + rows[i].qReq, 0);
    const baseStarving = starvingIdx.reduce((a, i) => a + baseline.q[i], 0);
    const scenStarving = starvingIdx.reduce((a, i) => a + scen.q[i], 0);
    out.starving = {
      units: starvingUnits.map(({ rowIdx, ...u }) => u),
      outletCount: starvingIdx.length, liveOutletCount: liveIdx.length,
      requiredSharePct: reqTotal > 0 ? reqStarving / reqTotal * 100 : null,
      countSharePct: liveIdx.length ? starvingIdx.length / liveIdx.length * 100 : null,
      flowPctOfOwnBaseline: baseStarving > 0 ? scenStarving / baseStarving * 100 : null,
      baselineFlowGpm: baseStarving, scenarioFlowGpm: scenStarving };
    const worstVal = Math.min(...units.map(u => u.marginAfterPsi));
    const worstUnits = units.filter(u => u.marginAfterPsi === worstVal);
    out.worstMargin = { marginPsi: worstVal,
      units: worstUnits.map(({ rowIdx, ...u }) => u) };
    const fmt = (v, d = 2) => v == null || !isFinite(v) ? '—' : v.toFixed(d);
    const unitName = u => 'المخرج ' + u.outlet + ' (بحر ' + u.span + '، ' + fmt(u.distanceM) + ' م)';
    const worstName = worstUnits.map(unitName).join(' و');
    if (starvingUnits.length) {
      const partName = starvingIdx.length + ' مخرجًا شغالًا في بحور ' +
          [...new Set(starvingUnits.map(u => u.span))].join('، ');
      out.summaryLine = 'الجزء الجائع: ' + partName + '. أسوأ هامش ' +
        fmt(worstVal) + ' psi عند ' + worstName + '، ويمثل ' +
        fmt(out.starving.requiredSharePct, 1) + '% من التصرف المطلوب (' +
        out.starving.outletCount + ' من ' + out.starving.liveOutletCount +
        ' مخرجًا شغالًا)، وتصرفه في السيناريو ' +
        fmt(out.starving.flowPctOfOwnBaseline, 1) +
        '% من خط أساسه؛ وتصرف الماكينة الكلي ' + fmt(out.scenarioFlowPct, 1) +
        '% من خط أساسه.';
    } else {
      out.summaryLine = 'لا جزء جائع: أصغر هامش ' + fmt(worstVal) +
        ' psi عند ' + worstName + '؛ وتصرف الماكينة الكلي ' +
        fmt(out.scenarioFlowPct, 1) + '% من خط أساسه.';
    }
  } else {
    out.summaryLine = 'بلا منظمات: ضغط فوهة آخر مخرج شغال (مخرج ' + lastRow.i +
      ') من ' + baseline.pNoz[lastIdx].toFixed(2) + ' إلى ' + scen.pNoz[lastIdx].toFixed(2) +
      ' psi، وتصرفها ' + (out.lastFlowPct == null ? '—' : out.lastFlowPct.toFixed(1)) +
      '% من خط أساسها؛ وتصرف الماكينة الكلي ' +
      (out.scenarioFlowPct == null ? '—' : out.scenarioFlowPct.toFixed(1)) +
      '% من خط أساسه.';
  }
  return out;
}
/* مطابقة التثبيت مخرجًا بمخرج: انتظام التوزيع الشعاعي النظري وحده لا يكشف خطأ موضع مفرد أو انعكاس ترتيب. */
function verifyInstallation(rows, installed) {
  const mismatches = [];
  rows.forEach((row, i) => {
    const got = installed[i];
    if (row.mark === 'plug') { if (got !== 'PLUG' && got != null) mismatches.push({ i: row.i, expected: 'PLUG', got }); return; }
    if (got !== row.nFull) mismatches.push({ i: row.i, expected: row.nFull, got, mark: row.mark });
  });
  const reversed = rows.length > 2 && installed[0] === rows[rows.length - 1].nFull &&
    installed[installed.length - 1] === rows[0].nFull && rows[0].nFull !== rows[rows.length - 1].nFull;
  return { ok: mismatches.length === 0, mismatches, reversedSuspected: reversed,
    note: 'طابِق رقم اللوحة مخرجًا بمخرج؛ انتظام التوزيع الشعاعي النظري وحده لا يكشف تبديل منتصف/طرف أو انعكاس الترتيب' };
}
/* مانع واحد يوقف كل مخرجات التنفيذ/الشراء: شيت التركيب وقائمة المواد وCSV والطباعة.
   الملخص والتحذيرات والهيدروليكا التشخيصية على الشاشة تبقى ليعرف المستخدم ما يصلحه. */
function outputBlockers(result) {
  const blockers = result && Array.isArray(result.blockers)
    ? [...result.blockers] : blockingWarnings(result && result.warnings);
  if (result && result.purchase && result.purchase.blocked &&
      !blockers.some(w => w.code === 'STRUCTURE_UNVERIFIED_PURCHASE_BLOCKED'))
    blockers.push({ code: 'STRUCTURE_UNVERIFIED_PURCHASE_BLOCKED',
      text: 'قائمة الشراء محجوبة: ' + result.purchase.reasons.join('؛ ') });
  return [...new Map(blockers.map(w => [w.code + '|' + w.text, w])).values()];
}
function toCSV(result, meta) {
  const blockers = outputBlockers(result);
  if (blockers.length) {
    return ['# BLOCKED / PURCHASE BLOCKED - مانع يوقف الشيت وقائمة المواد وCSV والطباعة، لا مقاسات ولا أعداد',
      ...blockers.map(w => '# ' + w.code + ': ' + w.text)].join('\n');
  }
  const head = ['outlet','span','span_outlet','sprinkler_no','distance_m','outlet_step_m','sprinkler_spacing_m','mark','q_required_gpm','q_actual_gpm','deviation_from_required_pct','annulus_from_m','annulus_to_m','pipe_psi','elevation_m','elevation_head_psi','span_pipe_id_mm','span_pipe_c','drop_hose_id_mm','drop_hose_length_m','drop_hose_c','drop_fitting_k','drop_hose_loss_design_psi','drop_hose_loss_actual_psi','regulator_position','regulator_inlet_psi','regulator_margin_inlet_pipe_plus_drop_head_psi','regulator_margin_pipe_only_psi','sprinkler_psi','size_continuous','size_full','size_before_cap','cap_adjusted','elevation_amplitude_m','pipe_worst_azimuth_psi','regulator_inlet_worst_azimuth_psi','sprinkler_worst_azimuth_psi','forced_min_size','forced_min_reason','forced_min_effective_size'];
  const lines = [head.join(',')];
  result.rows.forEach(x => lines.push([x.i, x.span, x.spanOutlet == null ? '' : x.spanOutlet,
    x.sprinklerNo == null ? '' : x.sprinklerNo, x.r.toFixed(2), x.outletStep.toFixed(3),
    x.sprinklerSpacing == null ? '' : x.sprinklerSpacing.toFixed(3),
    x.mark === 'plug' ? 'PLUG' : x.mark === 'pc' ? 'part-circle' : x.mark === 'dual' ? 'dual' : '',
    x.qReq.toFixed(3), x.qActual == null ? '' : x.qActual.toFixed(3),
    x.deviationPct == null ? '' : x.deviationPct.toFixed(2),
    x.b0 == null ? '' : x.b0.toFixed(2), x.b1 == null ? '' : x.b1.toFixed(2), x.pPipe.toFixed(2),
    x.elevationM == null ? '' : x.elevationM.toFixed(3),
    x.elevationHeadPsi == null ? '' : x.elevationHeadPsi.toFixed(2),
    x.pipeIdMm == null ? '' : x.pipeIdMm, x.pipeC == null ? '' : x.pipeC,
    result.dropHose && result.dropHose.idMm != null ? result.dropHose.idMm : '',
    result.dropHose && result.dropHose.lengthM != null ? result.dropHose.lengthM : '',
    result.dropHose && result.dropHose.C != null ? result.dropHose.C : '',
    result.dropHose ? result.dropHose.fittingK : '',
    x.dropHoseLossPsi == null ? '' : x.dropHoseLossPsi.toFixed(3),
    x.dropHoseLossActualPsi == null ? '' : x.dropHoseLossActualPsi.toFixed(3),
    result.regulatorPosition || 'none',
    x.pRegInlet == null ? '' : x.pRegInlet.toFixed(2),
    x.regMarginInletPsi == null ? '' : x.regMarginInletPsi.toFixed(2),
    x.regMarginPipePsi == null ? '' : x.regMarginPipePsi.toFixed(2),
    (x.pNozActual == null ? x.pNoz : x.pNozActual).toFixed(2),
    x.nCont == null ? '' : x.nCont.toFixed(2), x.nFull == null ? 'PLUG' : x.nFull,
    x.nFullBeforeCap == null ? '' : x.nFullBeforeCap, x.capAdjusted ? 'yes' : '',
    x.elevationAmplitudeM == null ? '' : x.elevationAmplitudeM.toFixed(3),
    x.pPipeWorst == null ? '' : x.pPipeWorst.toFixed(2),
    x.pRegInletWorst == null ? '' : x.pRegInletWorst.toFixed(2),
    x.pNozWorst == null ? '' : x.pNozWorst.toFixed(2),
    x.forcedMin ? 'yes' : '', x.forcedMinReason || '',
    x.forcedMinSize == null ? '' : x.forcedMinSize].join(',')));
  lines.push('', 'size,count');
  Object.entries(result.counts).sort((a, b) => +a[0] - +b[0]).forEach(([n, c]) => lines.push(n + ',' + c));
  if (meta) lines.unshift('# ' + meta);
  return lines.join('\n');
}

/* ===== تقارير ورسومات (دوال نقية قابلة للاختبار) ===== */
/* لون توضيحي حسب قطر الفتحة — لا لون مصنّع؛ طابِق الرقم المطبوع. */
function sizeColor(systemId, n) {
  const d = sizeDiameterMm(systemId, n); // مم
  const hue = Math.max(0, Math.min(270, 270 - (d - 1.5) * 32));
  return { css: 'hsl(' + hue.toFixed(0) + ' 65% 55%)', diameterMm: d,
    label: 'مقياس لوني توضيحي بقطر الفتحة، لا لون مصنّع' };
}
/* تقرير لكل بحر: مساحة حلقة، مطلوب/فعلي، انحراف، فقد تراكمي، معدل إضافة متوسط وخمسة أقسام.
   معدل الإضافة = تصرف فعلي ÷ مساحة الحلقة (مم/ساعة) — متوسط عمق لا شدة لحظية. */
function spanReport(result) {
  const { spans, rows } = result;
  const sectorFrac = (result.sectorAngleDeg == null ? 360 : result.sectorAngleDeg) / 360;
  let x0 = 0;
  return spans.map((span, si) => {
    const { len, cnt } = normalizeSpan(span);
    const meta = result.spanMeta ? result.spanMeta[si] : null;
    const x1 = x0 + len;
    const inSpan = rows.filter(r => r.span === si + 1);
    const totalAreaM2 = Math.PI * (x1 * x1 - x0 * x0) * sectorFrac;
    const dry = meta ? !!meta.dry : !inSpan.some(r => r.mark !== 'plug');
    const areaM2 = dry ? 0 : totalAreaM2;
    const qReq = inSpan.reduce((a, r) => a + r.qReq, 0);
    const qAct = inSpan.reduce((a, r) => a + r.qActual, 0);
    const rate = q => areaM2 > 0 ? q * 0.227125 / areaM2 * 1000 : null;
    const sections = [0, 1, 2, 3, 4].map(k => {
      const a = x0 + len * k / 5, b = x0 + len * (k + 1) / 5;
      const secRows = inSpan.filter(r => r.r >= a && (k === 4 ? r.r <= b : r.r < b));
      const secArea = Math.PI * (b * b - a * a) * sectorFrac;
      const secQ = secRows.reduce((s, r) => s + r.qActual, 0);
      return !dry && secArea > 0 && secRows.some(r => r.mark !== 'plug') ? secQ * 0.227125 / secArea * 1000 : null;
    });
    const out = { span: si + 1, lengthM: len, outlets: cnt, pipeOutlets: cnt,
      plugs: inSpan.filter(r => r.mark === 'plug').length,
      plugPositions: inSpan.filter(r => r.mark === 'plug').map(r => r.spanOutlet),
      marksText: meta ? meta.marksText : '',
      sprinklers: inSpan.reduce((a, r) => a + (r.mark === 'plug' ? 0 : r.mark === 'dual' ? 2 : 1), 0),
      outletStepM: meta ? meta.outletStepM : (cnt > 0 ? len / cnt : null),
      sprinklerSpacingM: meta ? meta.sprinklerSpacingMeanM : null,
      sprinklerSpacingMaxM: meta ? meta.sprinklerSpacingMaxM : null,
      firstSprinklerOffsetM: meta ? meta.firstSprinklerOffsetM : null,
      spacingM: meta ? meta.sprinklerSpacingMeanM : (cnt > 0 ? len / cnt : null), startM: x0, endM: x1,
      dry, unirrigated: dry, totalAreaM2, totalAreaHa: totalAreaM2 / 10000,
      areaM2, areaHa: areaM2 / 10000, irrigatedAreaM2: areaM2, irrigatedAreaHa: areaM2 / 10000,
      pipeIdMm: meta && meta.pipeIdMm != null ? meta.pipeIdMm
        : result.spanPipeSpecs ? result.spanPipeSpecs[si].idMm : result.IDmm,
      pipeC: meta && meta.pipeC != null ? meta.pipeC
        : result.spanPipeSpecs ? result.spanPipeSpecs[si].C : result.C,
      pipeIdExplicit: meta ? !!meta.pipeIdExplicit : false,
      pipeCExplicit: meta ? !!meta.pipeCExplicit : false,
      startElevM: meta ? meta.startElevM : null, endElevM: meta ? meta.endElevM : null,
      elevationChangeM: meta ? meta.elevationChangeM : null,
      firstPipePsi: inSpan.length ? inSpan[0].pPipe : null,
      lastPipePsi: inSpan.length ? inSpan[inSpan.length - 1].pPipe : null,
      firstPipeActualPsi: inSpan.length ? inSpan[0].pPipeActual : null,
      lastPipeActualPsi: inSpan.length ? inSpan[inSpan.length - 1].pPipeActual : null,
      qRequiredGpm: qReq, qActualGpm: qAct,
      deviationPct: qReq > 0 ? (qAct / qReq - 1) * 100 : null,
      cumFrictionPsi: meta && meta.cumFrictionPsi != null ? meta.cumFrictionPsi
        : inSpan.length ? inSpan[inSpan.length - 1].cumFric : null,
      spanFrictionPsi: meta ? meta.spanFrictionPsi : null,
      avgRateMmH: rate(qAct), sectionsMmH: sections };
    x0 = x1; return out;
  });
}
/* جدول ماء وتوقيت نظري: زمن لفة 100% مدخل لكل جهاز بلا افتراضي؛ غيابه يعني التوقيت غير محسوب لا 12 ساعة. */
function timingTable({ Q: rawQ, L: rawL, revHours100: rawRev, lastTowerR: rawLast = null, sectorAngleDeg: rawSector = 360, irrigatedAreaM2: rawIrrigatedArea = null }) {
  const Q = numericValue(rawQ), L = numericValue(rawL), revHours100 = numericValue(rawRev),
    lastTowerR = rawLast == null || rawLast === '' ? null : numericValue(rawLast),
    sectorAngleDeg = numericValue(rawSector);
  if (!(Q > 0) || !(L > 0)) throw new Error('تصرف البير وطول الجهاز لازمان');
  if (!(sectorAngleDeg > 0 && sectorAngleDeg <= 360)) throw new Error('زاوية دوران الجهاز يجب أن تكون أكبر من صفر ولا تزيد عن 360°.');
  const R = lastTowerR != null && lastTowerR > 0 ? lastTowerR : L;
  const totalAreaM2 = Math.PI * L * L * sectorAngleDeg / 360;
  const areaM2 = rawIrrigatedArea != null && numericValue(rawIrrigatedArea) > 0
    ? numericValue(rawIrrigatedArea) : totalAreaM2;
  const flowM3h = Q * GPM_TO_M3H;
  if (!(revHours100 > 0)) return { areaHa: areaM2 / 10000, areaM2,
    irrigatedAreaHa: areaM2 / 10000, totalAreaHa: totalAreaM2 / 10000, totalAreaM2,
    unirrigatedAreaHa: Math.max(0, totalAreaM2 - areaM2) / 10000,
    sectorAngleDeg, flowM3h, depth100Mm: null,
    depthPerDayMm: flowM3h * 24 / areaM2 * 1000, revHours100: null, lastTowerR: R,
    speed100MMin: null, rows: [], targets: [],
    basis: 'التوقيت غير محسوب: زمن لفة 100% غير مدخل، ولا قيمة افتراضية' };
  const depth100 = flowM3h * revHours100 / areaM2 * 1000; // مم في لفة عند 100%
  const speed100 = 2 * Math.PI * R / (revHours100 * 60); // م/دقيقة برج أخير عند 100%
  const timers = [100, 80, 70, 60, 50, 40, 30, 20, 15, 10, 8, 6, 5];
  const rows = timers.map(t => ({ timerPct: t,
    depthMm: depth100 * 100 / t, revHours: revHours100 * 100 / t,
    lastTowerSpeedMMin: speed100 * t / 100 }));
  const targets = [5, 10, 15, 20, 25, 30, 40, 50, 75, 100].map(d => {
    const timerPct = depth100 * 100 / d;
    const possible = timerPct <= 100; /* مؤقت فوق 100% مستحيل تنفيذيًا */
    return { depthMm: d, timerPct: possible ? timerPct : null, possible,
      revHours: possible ? revHours100 * d / depth100 : null,
      lastTowerSpeedMMin: possible ? speed100 * depth100 / d : null };
  });
  return { areaHa: areaM2 / 10000, areaM2, irrigatedAreaHa: areaM2 / 10000,
    totalAreaHa: totalAreaM2 / 10000, totalAreaM2,
    unirrigatedAreaHa: Math.max(0, totalAreaM2 - areaM2) / 10000,
    sectorAngleDeg, flowM3h, depth100Mm: depth100,
    depthPerDayMm: flowM3h * 24 / areaM2 * 1000, revHours100, lastTowerR: R,
    speed100MMin: speed100, rows, targets,
    basis: 'نظري: زمن لفة 100% مدخل لكل جهاز وموضع البرج الأخير معلن؛ بلا انزلاق ولا فقد رياح/تبخر' };
}
/* قائمة مواد بالأعداد. الدروبات: من خلوص معلن إن أُعطي ارتفاع أنبوب وخلوص، وإلا طول مدخل موحد موسوم. */
function materialsList(result, opts = {}) {
  const blockers = outputBlockers(result);
  if (blockers.length) {
    const reasons = blockers.map(w => w.text);
    return { blocked: true, blockers, blockReasons: reasons,
      purchaseBlocked: true, purchaseBlockReasons: reasons,
      nozzles: [], sprinklers: 0, plugs: 0, partCircle: 0, dual: 0,
      regulators: { count: 0, setPsi: result.regulatorSetPsi,
        basis: 'قائمة المواد محجوبة بمانع — لا أعداد شراء أو تركيب' },
      drops: { basis: 'قائمة المواد محجوبة بمانع — لا أعداد شراء أو تركيب', groups: [], totalM: 0 } };
  }
  const pipeHeightParsed = opts.pipeHeightM == null || opts.pipeHeightM === '' ? null
    : parseNumberInput(opts.pipeHeightM, { label: 'ارتفاع الأنبوب عن الأرض', min: 0 });
  const clearanceParsed = opts.clearanceM == null || opts.clearanceM === '' ? null
    : parseNumberInput(opts.clearanceM, { label: 'خلوص الفوهة فوق الأرض', min: 0 });
  const pipeHeightM = pipeHeightParsed && !pipeHeightParsed.error ? pipeHeightParsed.value : null;
  const clearanceM = clearanceParsed && !clearanceParsed.error ? clearanceParsed.value : null;
  const dropInputErrors = [pipeHeightParsed, clearanceParsed]
    .filter(x => x && x.error).map(x => x.message);
  const nozzles = Object.entries(result.counts).sort((a, b) => +a[0] - +b[0]).map(([n, c]) => ({
    size: +n, count: c, color: sizeColor(result.system === undefined ? 'senninger_up3' : opts.systemId || 'senninger_up3', +n) }));
  const sprinklers = result.rows.reduce((a, r) => a + (r.mark === 'plug' ? 0 : r.mark === 'dual' ? 2 : 1), 0);
  const plugs = result.rows.filter(r => r.mark === 'plug').length;
  const partCircle = result.rows.filter(r => r.mark === 'pc').length;
  const dual = result.rows.filter(r => r.mark === 'dual').length;
  let drops;
  if (pipeHeightM != null && clearanceM != null && pipeHeightM > clearanceM) {
    const len = pipeHeightM - clearanceM;
    drops = { basis: 'محسوبة تقريبيًا: ارتفاع أنبوب ' + pipeHeightM + ' م − خلوص ' + clearanceM +
        ' م (طول موحد؛ تفاوت هيكل البحر غير منمذج — تحقق قبل التصنيع)',
      groups: [{ lengthM: len, count: sprinklers }], totalM: len * sprinklers };
  } else {
    drops = { basis: 'غير محسوبة من خلوص: طول الدروب المدخل ' + result.dropM + ' م موحد لكل رشاش كما أُدخل' +
        (dropInputErrors.length ? '؛ ارتفاع/خلوص غير صالح لم يُستخدم: ' + dropInputErrors.join('؛ ') :
          pipeHeightM != null && clearanceM != null
            ? '؛ ارتفاع الأنبوب لا يزيد عن الخلوص فلا طول دروب موجب منهما' : ''),
      groups: [{ lengthM: result.dropM, count: sprinklers }], totalM: result.dropM * sprinklers };
  }
  return { blocked: false, blockers: [], blockReasons: [],
    purchaseBlocked: false, purchaseBlockReasons: [], nozzles, sprinklers, plugs, partCircle, dual,
    regulators: result.regulatorSetPsi != null
      ? { count: sprinklers,
          setPsi: result.regulatorSetPsi, position: result.regulatorPosition || 'outlet',
          basis: 'افتراض معلن: منظم لكل رشاش بالضبط المدخل' }
      : { count: 0, setPsi: null, position: 'none', basis: 'بلا منظمات' },
    drops };
}
/* بروفايل نظام SVG: أطوال متناسبة أفقيًا، ارتفاع توضيحي. */
function profileSVG(result) {
  const W = 1000, padL = 55, padR = 25, pipeY = 118, groundY = 232;
  const scale = (W - padL - padR) / result.L;
  const X = r => padL + r * scale;
  let x = 0; const towers = [0]; const spans = result.spans.map((span, i) => {
    const { len, cnt } = normalizeSpan(span);
    const meta = result.spanMeta ? result.spanMeta[i] : null;
    const s = { i: i + 1, x0: x, x1: x + len, len, cnt,
      sprinklers: meta ? meta.sprinklers : cnt, plugs: meta ? meta.plugs : 0 };
    x += len; towers.push(x); return s; });
  /* كتل بيانات البحور أسفل الرسم: شبكة ثابتة بعمودين أو ثلاثة وخط أصغر ونص
     قصير، بدل توزيع أفقي على مواضع البحور كان يتراكب ويُقص عند الطرف.
     كل كتلة بعرض ثابت داخل الإطار، وارتفاع الرسم يكبر بعدد صفوف الشبكة. */
  const infoCols = spans.length <= 4 ? 2 : 3;
  const infoRows = Math.ceil(spans.length / infoCols);
  const infoGapX = 15, infoMarginX = 20;
  const infoColW = (W - infoMarginX * 2 - infoGapX * (infoCols - 1)) / infoCols;
  const infoY = groundY + 52, infoRowH = 24, infoGapY = 6;
  const H = Math.max(356, infoY + infoRows * infoRowH + (infoRows - 1) * infoGapY + 12);
  const dropRows = result.rows.length <= 220 ? result.rows
    : result.rows.filter((_, i) => i % Math.ceil(result.rows.length / 220) === 0);
  const parts = [];
  parts.push('<svg direction="ltr" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="بروفايل نظام البيفوت" xmlns="http://www.w3.org/2000/svg">');
  parts.push('<line x1="' + (padL - 25) + '" y1="' + groundY + '" x2="' + (W - 10) + '" y2="' + groundY + '" stroke="#8a9a8d" stroke-width="2"/>');
  for (let gx = padL - 15; gx < W - 15; gx += 26)
    parts.push('<line x1="' + gx + '" y1="' + groundY + '" x2="' + (gx - 7) + '" y2="' + (groundY + 9) + '" stroke="#b9c6ba"/>');
  // مركز
  parts.push('<path d="M' + X(0) + ' ' + pipeY + ' L' + (X(0) - 22) + ' ' + groundY + ' L' + (X(0) + 22) + ' ' + groundY + ' Z" fill="none" stroke="#14532d" stroke-width="2.5"/>');
  parts.push('<line x1="' + (X(0) - 22) + '" y1="' + ((pipeY + groundY) / 2) + '" x2="' + (X(0) + 22) + '" y2="' + ((pipeY + groundY) / 2) + '" stroke="#14532d"/>');
  parts.push('<text x="' + X(0) + '" y="' + (groundY + 40) + '" text-anchor="middle" font-size="13" fill="#14532d">المركز</text>');
  // أنبوب مقوس لكل بحر + أبراج
  spans.forEach(s => {
    const mid = (X(s.x0) + X(s.x1)) / 2;
    parts.push('<path d="M' + X(s.x0) + ' ' + pipeY + ' Q' + mid + ' ' + (pipeY - 34) + ' ' + X(s.x1) + ' ' + pipeY + '" fill="none" stroke="#1e7a3c" stroke-width="3"/>');
    parts.push('<line x1="' + X(s.x0) + '" y1="' + pipeY + '" x2="' + mid + '" y2="' + (pipeY - 20) + '" stroke="#9db8a2"/>');
    parts.push('<line x1="' + X(s.x1) + '" y1="' + pipeY + '" x2="' + mid + '" y2="' + (pipeY - 20) + '" stroke="#9db8a2"/>');
    /* شريط البحور فوق الرسم: تسمية قصيرة «بحر ن» فقط، على مستويين متناوبين
       ومحصورة داخل الإطار، فلا تُقص من الطرف ولا تتراكب في البحور الضيقة */
    const topLabel = 'بحر ' + s.i, topW = topLabel.length * 9 + 14;
    const topX = Math.max(8 + topW / 2, Math.min(W - 8 - topW / 2, mid));
    const topY = pipeY - 46 - ((s.i % 2 === 0) ? 22 : 0);
    parts.push('<text data-span-label="' + s.i + '" x="' + topX.toFixed(1) + '" y="' + topY + '" text-anchor="middle" font-size="14" font-weight="bold" fill="#14532d">' + topLabel + '</text>');
    /* كتلة بيانات البحر في شبكة ثابتة أسفل الرسم: عمود وصف محددان برقم
       البحر، فلا خطوط إشارة عابرة ولا تراكب ولا قص عند حد الصفحة. */
    const info = 'بحر ' + s.i + ': ' + s.len.toFixed(1) + ' م · ' + s.sprinklers + ' رشاش' + (s.plugs ? ' · ' + s.plugs + ' سدادة' : '');
    const infoCol = (s.i - 1) % infoCols, infoRow = Math.floor((s.i - 1) / infoCols);
    const infoX = infoMarginX + infoCol * (infoColW + infoGapX);
    const infoBoxY = infoY + infoRow * (infoRowH + infoGapY);
    parts.push('<rect data-info-box="' + s.i + '" data-info-col="' + infoCol + '" data-info-row="' + infoRow +
      '" x="' + infoX.toFixed(1) + '" y="' + infoBoxY + '" width="' + infoColW.toFixed(1) +
      '" height="' + infoRowH + '" rx="4" fill="#F6F1E7" stroke="#C9BFA3"/>');
    parts.push('<text data-span-info="' + s.i + '" data-info-col="' + infoCol + '" data-info-row="' + infoRow +
      '" x="' + (infoX + infoColW / 2).toFixed(1) + '" y="' + (infoBoxY + 16) +
      '" text-anchor="middle" font-size="11.5" fill="#1b2a1f">' + info + '</text>');
    // بعد البحر
    const dy = groundY + 18;
    parts.push('<line x1="' + X(s.x0) + '" y1="' + dy + '" x2="' + X(s.x1) + '" y2="' + dy + '" stroke="#5c6d60"/>');
    parts.push('<line x1="' + X(s.x0) + '" y1="' + (dy - 5) + '" x2="' + X(s.x0) + '" y2="' + (dy + 5) + '" stroke="#5c6d60"/>');
    parts.push('<line x1="' + X(s.x1) + '" y1="' + (dy - 5) + '" x2="' + X(s.x1) + '" y2="' + (dy + 5) + '" stroke="#5c6d60"/>');
  });
  towers.slice(1).forEach((tx, i) => {
    parts.push('<path d="M' + X(tx) + ' ' + pipeY + ' L' + (X(tx) - 13) + ' ' + (groundY - 12) + ' M' + X(tx) + ' ' + pipeY + ' L' + (X(tx) + 13) + ' ' + (groundY - 12) + '" stroke="#14532d" stroke-width="2.2" fill="none"/>');
    parts.push('<circle cx="' + X(tx) + '" cy="' + (groundY - 9) + '" r="9" fill="none" stroke="#14532d" stroke-width="2.2"/>');
    parts.push('<text x="' + X(tx) + '" y="' + (groundY + 40) + '" text-anchor="middle" font-size="11.5" fill="#14532d">برج ' + (i + 1) + '</text>');
  });
  // دروبات وفوهات
  dropRows.forEach(r => {
    if (r.mark === 'plug') return;
    const dropLenPx = 42;
    parts.push('<line x1="' + X(r.r) + '" y1="' + (pipeY + 4) + '" x2="' + X(r.r) + '" y2="' + (pipeY + dropLenPx) + '" stroke="#7fae8c" stroke-width="1.4"/>');
    parts.push('<path d="M' + (X(r.r) - 7) + ' ' + (pipeY + dropLenPx + 10) + ' Q' + X(r.r) + ' ' + (pipeY + dropLenPx + 2) + ' ' + (X(r.r) + 7) + ' ' + (pipeY + dropLenPx + 10) + '" fill="none" stroke="#3d9970" stroke-width="1.4"/>');
  });
  parts.push('<text x="' + ((padL + W - padR) / 2) + '" y="24" text-anchor="middle" font-size="16" font-weight="bold" fill="#14532d">الطول الكلي ' + result.L.toFixed(1) + ' م — ' + result.N + ' موضع أنبوب — ' + (result.sprinklerCount != null ? result.sprinklerCount : result.N) + ' رشاشًا — ' + spans.length + ' بحور بعدد الأبراج</text>');
  parts.push('</svg>');
  return parts.join('\n');
}
/* شريط معدل إضافة متدرج على طول الجهاز مع مقياس وفواصل بحور.
   مقياس اللون حول المعدل المستهدف المنتظم (تصرف ÷ مساحة) ±30% حتى لا يبتلع
   مخرج شاذ واحد (كأول مخرج بأصغر مقاس) المدى فيبدو الشريط لونًا موحدًا؛
   القيم خارج المقياس تُشبَع لونيًا وتظهر قيمتها الفعلية في التلميح والملخص. */
function rateStripSVG(result) {
  const W = 1000, H = 192, padL = 55, padR = 25, y0 = 52, h = 44;
  const scale = (W - padL - padR) / result.L;
  const X = r => padL + r * scale;
  const rates = result.rows.map(r => {
    if (r.mark === 'plug' || r.b0 == null) return null;
    const area = Math.PI * (r.b1 ** 2 - r.b0 ** 2);
    return area > 0 ? r.qActual * GPM_TO_M3H / area * 1000 : 0;
  });
  const liveRates = rates.filter(v => v != null);
  const target = result.Q * GPM_TO_M3H / (result.annulusAreaM2 || Math.PI * result.L * result.L) * 1000; // على الحلقات المروية فقط
  const lo = target * 0.7, hi = target * 1.3;
  const actualLo = Math.min(...liveRates), actualHi = Math.max(...liveRates);
  const color = v => { const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
    return 'hsl(' + (210 - t * 210).toFixed(0) + ' 75% ' + (72 - t * 30).toFixed(0) + '%)'; };
  const parts = ['<svg direction="ltr" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="شريط معدل الإضافة على طول الجهاز" xmlns="http://www.w3.org/2000/svg">'];
  parts.push('<text x="' + padL + '" y="20" font-size="15" font-weight="bold" fill="#14532d">معدل الإضافة الموضعي (مم/ساعة) على طول الجهاز</text>');
  parts.push('<text data-legend="rate" x="' + padL + '" y="40" font-size="12.5" fill="#5c6d60">وسيلة الإيضاح: المستهدف المنتظم ' + target.toFixed(3) +
    ' مم/ساعة على المساحة المروية، ومقياس اللون ±30% حوله، والفعلي ' + actualLo.toFixed(3) + '–' + actualHi.toFixed(3) + ' مم/ساعة، والسهم قيمة خارج المقياس</text>');
  result.rows.forEach((r, i) => {
    if (rates[i] == null) return; // موضع مسدود: حلقته ضمن حلقة الرشاش المجاور
    const x0 = X(r.b0), x1 = X(r.b1);
    parts.push('<rect x="' + x0.toFixed(1) + '" y="' + y0 + '" width="' + Math.max(1, x1 - x0).toFixed(1) + '" height="' + h + '" fill="' + color(rates[i]) + '"><title>مخرج ' + r.i + ': ' + rates[i].toFixed(3) + ' مم/ساعة</title></rect>');
    if (rates[i] > hi || rates[i] < lo)
      parts.push('<text data-out-of-scale="' + (rates[i] > hi ? 'high' : 'low') + '" x="' + ((x0 + x1) / 2).toFixed(1) + '" y="' + (y0 - 4) + '" text-anchor="middle" font-size="13" fill="#9a2a12">' + (rates[i] > hi ? '▲' : '▼') + '</text>');
  });
  let x = 0;
  result.spans.forEach((span, i) => { const len = normalizeSpan(span).len; x += len;
    parts.push('<line x1="' + X(x) + '" y1="' + (y0 - 8) + '" x2="' + X(x) + '" y2="' + (y0 + h + 8) + '" stroke="#14532d" stroke-width="1.6"/>');
    parts.push('<text x="' + X(x - len / 2) + '" y="' + (y0 + h + 24) + '" text-anchor="middle" font-size="13" fill="#14532d">بحر ' + (i + 1) + ' (برج ' + (i + 1) + ')</text>');
  });
  // مقياس لوني متصل بالمدى: طرفان ووسط موسومة بالوحدة
  const gx = W - padR - 240;
  for (let i = 0; i < 24; i++)
    parts.push('<rect x="' + (gx + i * 10) + '" y="8" width="10" height="12" fill="' + color(lo + (hi - lo) * i / 23) + '"/>');
  parts.push('<text x="' + gx + '" y="34" font-size="12" fill="#1b2a1f">' + lo.toFixed(3) + '</text>');
  parts.push('<text x="' + (gx + 120) + '" y="34" text-anchor="middle" font-size="12" fill="#1b2a1f">' + target.toFixed(3) + '</text>');
  parts.push('<text x="' + (gx + 240) + '" y="34" text-anchor="end" font-size="12" fill="#1b2a1f">' + hi.toFixed(3) + ' مم/ساعة</text>');
  // محور مسافة كامل العنوان بعلامات كل 50 أو 100 م
  const step = result.L > 250 ? 100 : 50, axisY = H - 56;
  for (let d = 0; d <= result.L + 0.01; d += step) {
    const dd = Math.min(d, result.L);
    const anchor = dd === 0 ? 'start' : dd >= result.L ? 'end' : 'middle';
    parts.push('<line x1="' + X(dd) + '" y1="' + axisY + '" x2="' + X(dd) + '" y2="' + (axisY + 5) + '" stroke="#5c6d60"/>');
    parts.push('<text x="' + X(dd) + '" y="' + (axisY + 19) + '" text-anchor="' + anchor + '" font-size="11.5" fill="#5c6d60">' + dd.toFixed(0) + '</text>');
  }
  // عنوان المحور كامل أسفل أرقام التدريج بلا تداخل ولا قص
  parts.push('<text x="' + ((padL + W - padR) / 2) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="13" font-weight="bold" fill="#5c6d60">المسافة من المركز (م)</text>');
  parts.push('</svg>');
  return parts.join('\n');
}

/* ملخص متري أولًا: بطاقات بوحدة مترية واحدة، والإمبراطوري سطر مرجعي منفصل لا داخل بطاقة. */
/* GPM_TO_M3H وPSI_TO_BAR من units.js — تعريف واحد مشترك */
function metricSummary(result) {
  return { lengthM: result.L, baseBar: result.Pp * PSI_TO_BAR, frictionBar: result.fric * PSI_TO_BAR,
    forwardM3h: result.forward.Q * GPM_TO_M3H, forwardDiffPct: result.forwardDiffPct,
    endPipeBar: result.forward.pipeEnd * PSI_TO_BAR, endNozzleBar: result.forward.pNozEnd * PSI_TO_BAR,
    avgFull: result.avgFull, avgCont: result.avgCont, depthMmDay: result.grossDepthMmDay,
    radialUniformityPct: result.radialUniformityPct, cuhPct: result.radialUniformityPct,
    requiredDeviation: result.requiredDeviation, forcedMin: result.forcedMin,
    irrigatedAreaHa: result.irrigatedAreaM2 / 10000, totalAreaHa: result.totalAreaM2 / 10000,
    unirrigatedAreaHa: result.unirrigatedAreaM2 / 10000, roundingMode: result.roundingMode,
    allowHalfSizes: !!result.allowHalfSizes, sizeStep: result.sizeStep || 1,
    cap14: result.cap14, capAdjustedCount: result.capAdjustedCount, capAdjustedOutlets: result.capAdjustedOutlets,
    imperial: { basePsi: result.Pp, forwardGpm: result.forward.Q,
      endPipePsi: result.forward.pipeEnd, gpmPerAcre: result.gpmPerAcre } };
}

/* بيانات تقرير اختيارية: فارغة افتراضيًا، وتظهر في ترويسة الطباعة فقط إن مُلئت. */
function reportMeta(meta = {}) {
  const fields = [['location', 'الموقع'], ['project', 'اسم المشروع'], ['farm', 'المزرعة'],
    ['client', 'العميل'], ['device', 'اسم/رقم الجهاز'], ['crop', 'المحصول'], ['notes', 'ملاحظات']];
  return fields
    .map(([key, label]) => ({ key, label, value: String(meta[key] == null ? '' : meta[key]).trim() }))
    .filter(f => f.value !== '');
}

/* اقتراح طبق/زاوية/قطرة من متوسط سرعة الرياح: اقتراح موسوم غير تلقائي،
   لا يغيّر اختيار المستخدم ولا يُطبق وحده. النطاقات إرشادية عامة للانجراف. */
function windAdvice(meanWindKmh) {
  const v = +meanWindKmh;
  if (!(v >= 0) || !isFinite(v)) return null;
  /* عائلة وديفلكتور/طبق محددان من الكتالوج الموثق الظاهر فقط؛ إن غابت
     العائلة من الظاهر (توثيقها سقط) يرجع الاقتراح لفئة الطبق وحدها. */
  const pick = (id, deflector) => {
    const f = VISIBLE_FAMILIES.find(x => x.id === id);
    return f ? { familyId: f.id, family: f.brand + ' ' + f.name, deflector } : { familyId: null, family: null, deflector };
  };
  if (v < 8) return { band: 'رياح هادئة', plate: 'رشاش دوّار أو طبق زاوية متوسطة', angle: 'زاوية متوسطة', ...pick('nelson.r3000', 'طبق Rotator الدوّار'),
    droplet: 'قطرة متوسطة', note: 'الانجراف منخفض نسبيًا، فيبقى الاختيار لاعتبارات التباعد والارتفاع والمحصول.' };
  if (v < 15) return { band: 'رياح معتدلة', plate: 'طبق ثابت بزاوية منخفضة', angle: 'زاوية منخفضة', ...pick('komet.kps', 'ديفلكتور KPS 360'),
    droplet: 'قطرة أكبر من المتوسطة', note: 'قلّل الارتفاع عن المحصول ما أمكن لتقليل الانجراف.' };
  if (v < 25) return { band: 'رياح نشطة', plate: 'طبق مسطح بزاوية منخفضة جدًا أو تطبيق قريب من الأرض', angle: 'زاوية منخفضة جدًا', ...pick('senninger.ldn_single', 'طبق LDN Single المسطح'),
    droplet: 'قطرة كبيرة', note: 'تجنّب الرش الناعم، وراجع قطر الابتلال المنشور قبل اعتماد التباعد.' };
  return { band: 'رياح قوية', plate: 'طبق مسطح بزاوية منخفضة جدًا إن لزم التشغيل', angle: 'زاوية منخفضة جدًا', ...pick('senninger.ldn_bubbler', 'طبق LDN Bubbler Pad (LEPA) قريب من الأرض'),
    droplet: 'قطرة كبيرة', note: 'الأفضل تأجيل الري وقت ذروة الرياح إن سمح المحصول، فالانجراف وفقد التوزيع كبيران.' };
}

/* وسم الإدخال اليدوي: «مدخل من المستخدم» لا مصدر، مع نوع الفترة وتاريخها */
function windManualTag(periodType, periodDate) {
  const type = periodType === 'annual' ? 'متوسط سنوي'
    : periodType === 'seasonal' ? 'متوسط موسمي' : 'نوع الفترة غير محدد';
  const date = String(periodDate == null ? '' : periodDate).trim();
  return 'مدخل من المستخدم (لا مصدر): ' + type +
    (date ? '، تاريخ الفترة: ' + date + '.' : '، تاريخ الفترة غير مذكور — اذكر سنة المتوسط أو أشهر الموسم وسنته.');
}
/* فترة جلب الرياح: سنوي = السنة السابقة كاملة، موسمي = آخر موسم كامل بالشهور المختارة */
function windFetchRange(periodType, seasonStart, seasonEnd, now) {
  const y = (now ? new Date(now) : new Date()).getFullYear() - 1;
  const pad = n => String(n).padStart(2, '0');
  const lastDay = (yy, mm) => new Date(Date.UTC(yy, mm, 0)).getUTCDate();
  if (periodType !== 'seasonal') return { start: y + '-01-01', end: y + '-12-31',
    label: 'متوسط سنوي سنة ' + y };
  let sm = Math.min(12, Math.max(1, +seasonStart || 6)), em = Math.min(12, Math.max(1, +seasonEnd || 8));
  const sy = em < sm ? y - 1 : y;
  const names = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  return { start: sy + '-' + pad(sm) + '-01', end: y + '-' + pad(em) + '-' + pad(lastDay(y, em)),
    label: 'متوسط موسمي ' + names[sm-1] + ' ' + sy + ' – ' + names[em-1] + ' ' + y };
}
/* خريطة OpenStreetMap المضمّنة: bbox حول المركز ودبوس marker عند الإحداثيات */
function osmEmbedUrl(lat, lon, spanLat, spanLon, pin) {
  const bbox = [lon - spanLon / 2, lat - spanLat / 2, lon + spanLon / 2, lat + spanLat / 2]
    .map(v => v.toFixed(5)).join('%2C');
  return 'https://www.openstreetmap.org/export/embed.html?bbox=' + bbox + '&layer=mapnik' +
    (pin ? '&marker=' + (+lat).toFixed(5) + '%2C' + (+lon).toFixed(5) : '');
}

/* جلب متوسط الرياح: رابط وتحليل رد وطلب قابل للحقن للاختبار بالمحاكاة.
   أي فشل (شبكة/HTTP/خطأ API/لا بيانات) يرمي خطأ واضحًا — لا فشل صامت. */
function windArchiveUrl(lat, lon, range) {
  return 'https://archive-api.open-meteo.com/v1/archive?latitude=' + (+lat).toFixed(5) +
    '&longitude=' + (+lon).toFixed(5) + '&start_date=' + range.start + '&end_date=' + range.end +
    '&daily=wind_speed_10m_mean&wind_speed_unit=kmh&timezone=auto';
}
function parseWindArchive(data) {
  if (!data || data.error) throw new Error('Open-Meteo: ' + ((data && data.reason) || 'رد غير صالح'));
  const vals = ((data.daily || {}).wind_speed_10m_mean || []).filter(v => v != null && isFinite(v));
  if (!vals.length) throw new Error('لا بيانات رياح لهذه الإحداثيات في الفترة المختارة');
  return { mean: vals.reduce((a, c) => a + c, 0) / vals.length, days: vals.length };
}
async function fetchWindMean(lat, lon, range, fetchImpl) {
  const doFetch = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
  if (!doFetch) throw new Error('المتصفح لا يدعم الجلب');
  let res;
  try {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 20000) : null;
    try { res = await doFetch(windArchiveUrl(lat, lon, range), ctrl ? { signal: ctrl.signal } : undefined); }
    finally { if (timer) clearTimeout(timer); }
  } catch (e) {
    throw new Error(e && e.name === 'AbortError' ? 'انتهت مهلة جلب الرياح (20 ثانية)' : 'فشل الاتصال بخدمة الرياح');
  }
  let data = null;
  try { data = await res.json(); } catch (e) { /* يعالج تحت */ }
  if (res && res.ok === false)
    throw new Error('Open-Meteo ردت بخطأ HTTP ' + res.status + (data && data.reason ? ': ' + data.reason : ''));
  return parseWindArchive(data);
}

/* إحداثيات ضغطة على الخريطة: خط الطول خطي، وخط العرض بإسقاط مركاتور كما تُرسم الخريطة */
function coordsFromMapClick(fracX, fracY, centerLat, centerLon, spanLat, spanLon) {
  const lon = centerLon + (fracX - 0.5) * spanLon;
  const merc = lat => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
  const top = merc(centerLat + spanLat / 2), bottom = merc(centerLat - spanLat / 2);
  const m = top + fracY * (bottom - top);
  const lat = (2 * Math.atan(Math.exp(m)) - Math.PI / 2) * 180 / Math.PI;
  return { lat: Math.max(-85, Math.min(85, lat)), lon: Math.max(-180, Math.min(180, lon)) };
}



/* إعادة تنظيم العرض: أقسام قابلة للاختيار، تحذيرات مانعة، سجل جهاز، روابط بلا بيانات مشروع.
   الحسابات نفسها لا تُمس — هذا تنظيم عرض وربط فقط. */
const VIEW_DEFS = [
  { id: 'spanNozzles', label: 'فواني كل بحر' },
  { id: 'materials', label: 'قائمة الشراء' },
  { id: 'install', label: 'شيت التركيب' },
  { id: 'summary', label: 'التفاصيل الفنية — ملخص القرار' },
  { id: 'hydraulics', label: 'الهيدروليكا والتوزيع' },
  { id: 'timing', label: 'الماء والتوقيت' },
];
const VIEW_PRESETS = {
  engineer: ['spanNozzles', 'materials', 'install', 'summary', 'hydraulics', 'timing'],
  installer: ['spanNozzles', 'materials', 'install'],
  farmer: ['summary', 'timing'],
};
const DEFAULT_VIEWS = ['spanNozzles', 'materials', 'install', 'summary'];
/* مبدأ ملزم: كل نتيجة على حدة بعلامة اختيار، ويعرض اختياراته فقط */
const RESULT_DEFS = [
  { id: 'sumLength', view: 'summary', label: 'طول الجهاز' },
  { id: 'sumBase', view: 'summary', label: 'الضغط عند أول الخط محسوب (غير مدخل)' },
  { id: 'sumForward', view: 'summary', label: 'مجموع الباقة أمامي' },
  { id: 'sumEnd', view: 'summary', label: 'ضغط نهاية أنبوب فعلي' },
  { id: 'sumAvg', view: 'summary', label: 'متوسط المقاس المختار' },
  { id: 'sumDepth', view: 'summary', label: 'عمق إجمالي فعلي' },
  { id: 'sumArea', view: 'summary', label: 'مساحة مروية وغير مروية' },
  { id: 'sumCuh', view: 'summary', label: 'انتظام التوزيع الشعاعي النظري' },
  { id: 'sumReqDev', view: 'summary', label: 'انحراف عن التصرف المطلوب' },
  { id: 'sumForcedMin', view: 'summary', label: 'المخارج المفروضة على أصغر مقاس' },
  { id: 'sumVelocity', view: 'summary', label: 'سرعة الماء في أقصى قطعة' },
  { id: 'sumSpeedIntensity', view: 'summary', label: 'سرعة البرج الأخير ومتوسط شدة إضافة آخر رشاش' },
  { id: 'sumFilterLoss', view: 'summary', label: 'سيناريو فقد المرشح المتسخ' },
  { id: 'sumNotes', view: 'summary', label: 'ملاحظات الملخص والعائلة' },
  { id: 'profile', view: 'hydraulics', label: 'بروفايل النظام' },
  { id: 'rateStrip', view: 'hydraulics', label: 'شريط معدل الإضافة' },
  { id: 'spanTable', view: 'hydraulics', label: 'جدول هيدروليكا كل بحر' },
  { id: 'timingTable', view: 'timing', label: 'جدول الماء والتوقيت' },
  { id: 'speedSummary', view: 'timing', label: 'ملخص حاسبة السرعة' },
  { id: 'spanNozzlesList', view: 'spanNozzles', label: 'فواني كل بحر' },
  { id: 'materialsList', view: 'materials', label: 'قائمة الشراء' },
  { id: 'installSheet', view: 'install', label: 'شيت التركيب مخرجًا بمخرج' },
];
/* كارت المساحة المروية ظاهر افتراضيًا حتى لو جاءت الاختيارات من حفظ/رابط
   أقدم من وجوده؛ لا يختفي إلا بإلغاء صريح مسجل sumAreaOptOut. */
const DEFAULT_RESULTS = RESULT_DEFS.map(r => r.id);
function withDefaultResults(results, sumAreaOptOut, filterLossOptOut, spanNozzlesOptOut) {
  const list = Array.isArray(results)
    ? [...new Set(results.filter(x => RESULT_DEFS.some(d => d.id === x)))]
    : [...DEFAULT_RESULTS];
  if (!sumAreaOptOut && !list.includes('sumArea')) list.push('sumArea');
  if (!filterLossOptOut && !list.includes('sumFilterLoss')) list.push('sumFilterLoss');
  if (!spanNozzlesOptOut && !list.includes('spanNozzlesList')) list.push('spanNozzlesList');
  return list;
}
const BLOCKING_CODES = ['LEGACY_SPAN_REGULATOR_BLOCKED', 'ELEVATION_NO_REGULATOR_BLOCKED', 'FAMILY_NOT_DESIGNABLE', 'END_OF_SYSTEM_DEVICE',
  'STRUCTURE_UNVERIFIED_PURCHASE_BLOCKED', 'REGULATOR_STARVED', 'REGULATOR_SHORTFALL', 'REGULATOR_FLOW_RANGE', 'FAMILY_SIZE'];
/* تصنيف العرض: افتراض معلن يروح سطر الأساس لا قائمة التحذيرات،
   ومعلومة استشارية تتميز عن الخطر الفعلي والمانع */
const ASSUMPTION_CODES = ['DIAMETER_NULL'];
const INFO_CODES = ['COUNT_OVER_14', 'ELEVATION_PROFILE', 'REGULATOR_MARGIN', 'DRY_SPAN_RENORMALIZED', 'EDGE_PLUGS_UNIRRIGATED', 'DROP_HOSE_LOSS', 'FILTER_LOSS_NO_EFFECT'];
function warningKind(w) {
  return BLOCKING_CODES.includes(w.code) ? 'blocking'
    : INFO_CODES.includes(w.code) ? 'info' : 'warn';
}
const WARNING_KIND_AR = { blocking: 'مانع', warn: 'تحذير', info: 'معلومة' };
function visibleWarnings(warnings) {
  return [...new Map((warnings || []).filter(w => !ASSUMPTION_CODES.includes(w.code))
    .map(w => [w.code + '|' + w.text, w])).values()];
}
function blockingWarnings(warnings) {
  return [...new Map((warnings || []).filter(w => BLOCKING_CODES.includes(w.code))
    .map(w => [w.code + '|' + w.text, w])).values()];
}
/* حالة واحدة للشريط الثابت: مانع قبل تحذير قبل معلومة، وتحذير الضغط
   المحسوب عند أول الخط جزء من التحذيرات لا رسالة جانبية تناقض العدد. */
function resultStatus(warnings, blockers, calculatedBaseWarning) {
  const visible = visibleWarnings(warnings);
  const blockerCount = (blockers || []).length;
  const warningCount = visible.filter(w => warningKind(w) !== 'info').length +
    (calculatedBaseWarning ? 1 : 0);
  const infoCount = visible.filter(w => warningKind(w) === 'info').length;
  if (blockerCount) return { kind: 'blocking', text: 'موانع: ' + blockerCount };
  if (warningCount) return { kind: 'warn', text: 'تحذيرات: ' + warningCount };
  if (infoCount) return { kind: 'info', text: 'معلومات: ' + infoCount };
  return { kind: 'ok', text: 'لا موانع ولا تحذيرات' };
}
function warningTarget(w, result) {
  const rows = (result && result.rows) || [];
  const first = pred => { const r = rows.find(pred); return r ? r.i : null; };
  let view = 'summary', outlet = null, span = null;
  if (w.code === 'REGULATOR_STARVED') { view = 'install'; outlet = first(r => r.regOk === false); }
  else if (w.code === 'REGULATOR_FLOW_RANGE') { view = 'install'; outlet = first(r => r.regFlowOk === false); }
  else if (w.code === 'FAMILY_SIZE') { view = 'install';
    const f = result && result.family;
    outlet = f && f.nozzle ? first(r => r.nFull != null && (r.nFull < f.nozzle[0] || r.nFull > f.nozzle[1])) : null; }
  else if (w.code === 'COUNT_OVER_14') { view = 'install';
    const m = /#(\d+(?:\.\d+)?)/.exec(w.text); outlet = m ? first(r => r.nFull === +m[1]) : null; }
  else if (w.code === 'FIRST_OUTLET_DEVIATION_HIGH') { view = 'install'; outlet = first(r => r.mark !== 'plug'); }
  else if (w.code === 'FORCED_MIN_SIZE') { view = 'install'; outlet = first(r => r.forcedMin); }
  else if (w.code === 'FAMILY_PRESSURE') { view = 'install'; outlet = rows.length ? rows[rows.length - 1].i : null; }
  else if (w.code === 'STRUCTURE_UNVERIFIED_PURCHASE_BLOCKED') { view = 'materials';
    const m = /بحر (\d+)/.exec(w.text); span = m ? +m[1] : null; }
  else if (['FAMILY_SPACING', 'FAMILY_SPACING_UNCHECKED', 'BASE_PRESSURE_HIGH', 'PIPE_VELOCITY_HIGH'].includes(w.code)) {
    view = 'hydraulics';
    if (result && result.spanMeta) {
      const worst = [...result.spanMeta].sort((a, b) => b.sprinklerSpacingM - a.sprinklerSpacingM)[0];
      span = worst ? worst.span : null;
    }
  }
  if (outlet != null) { const r = rows[outlet - 1]; if (r) span = r.span; }
  const outputsBlocked = result && outputBlockers(result).length > 0;
  const href = outputsBlocked && ['install', 'materials'].includes(view)
    ? '#' + ({ install: 'installSection', materials: 'materialsSection' }[view])
    : outlet != null ? '#outlet-' + outlet
    : span != null ? '#span-' + span
    : '#' + ({ summary: 'summary', spanNozzles: 'spanNozzlesSection', install: 'installSection', materials: 'materialsSection',
        hydraulics: 'hydraulicsSection', timing: 'timingSection' }[view]);
  return { view, outlet, span, href,
    label: outlet != null ? 'مخرج ' + outlet + (span ? ' (بحر ' + span + ')' : '')
      : span != null ? 'بحر ' + span : VIEW_DEFS.find(v => v.id === view).label };
}
const PROJECT_FIELDS = ['metaProject', 'metaClient', 'metaFarm', 'metaLocation', 'metaCrop', 'metaNotes'];
function stripProjectData(state, includeProject) {
  const st = { ...state };
  if (!includeProject) PROJECT_FIELDS.forEach(id => { delete st[id]; });
  return st; /* metaDevice (اسم/رقم الجهاز) يبقى دائمًا */
}
function stateHash(state) {
  const s = JSON.stringify(state || {}); let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/* طباعة شيت الفواني بهيكل «نيو ماستر» (نظرة عامة/مواصفات/هيدروليكا/معدل تطبيق/
   تجميعة دروب/فواني كل مخرج) ببيانات سَيل فقط، بلا أي شعار أو اسم مصنّع في الترويسة.
   قسم طباعة فقط: لا يظهر على الشاشة، والشاشة تفضل مختصرة. */
function neoPrintHTML(result, opts = {}) {
  const esc = v => String(v == null ? '' : v).replace(/[&<>"]/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n = (v, d = 2) => v == null || !isFinite(v) ? '—' :
    '<bdi dir="ltr" class="num">' + (+v).toFixed(d) + '</bdi>';
  const m = opts.units !== 'imperial';
  const flow = gpm => m ? n(gpm * GPM_TO_M3H, 1) + ' م³/ساعة' : n(gpm, 1) + ' GPM';
  const press = psi => m ? n(psi * PSI_TO_BAR) + ' بار' : n(psi) + ' psi';
  const sr = spanReport(result);
  const tm = timingTable({ Q: result.Q, L: result.L, sectorAngleDeg: result.sectorAngleDeg,
    irrigatedAreaM2: result.irrigatedAreaM2,
    revHours100: opts.revHours100, lastTowerR: opts.lastTowerR || null });
  const mat = materialsList(result, { systemId: opts.systemId,
    pipeHeightM: opts.pipeHeightM == null ? null : opts.pipeHeightM,
    clearanceM: opts.clearanceM == null ? null : opts.clearanceM });
  const f = result.family;
  const famName = f ? esc(f.brand + ' ' + f.name) : 'عائلة غير محددة'; /* نوع الرشاش المستخدم فعليًا */
  const meta = reportMeta(opts.meta || {});
  /* الإصدار والتاريخ شريط جارٍ في هامش الصفحة المسمّاة neo (@top-left):
     يتكرر على كل صفحة فيزيائية بما فيها صفحات جداول المخارج وامتداد أي قسم،
     لا في ترويسة كل قسم وحدها فتخلو صفحات الامتداد منه. القسم مخفي في
     الطباعة الجزئية فلا يظهر شريطه عليها. */
  const cssText = v => String(v == null ? '' : v).replace(/[<>"\\\n\r]/g, '');
  const runningStyle = '<style class="neo-running-style">@page neo{size:A4;margin:14mm 10mm 16mm;' +
    '@top-left{content:"سَيل — إصدار ' + cssText(opts.version == null ? 1 : opts.version) +
    (opts.date ? ' — ' + cssText(opts.date) : '') +
    '";font-family:"IBM Plex Sans Arabic",Tahoma,sans-serif;font-size:9.5pt;font-weight:700;color:#4C554E}' +
    '@bottom-center{content:"صفحة " counter(page) " من " counter(pages);' +
    'font-family:"IBM Plex Sans Arabic",Tahoma,sans-serif;font-size:9pt;color:#4C554E}' +
    '@bottom-left{content:"سَيل";font-size:9pt;color:#4C554E}}</style>';
  const head = title => '<div class="neo-head"><span class="neo-brand">سَيل</span>' +
    '<span class="neo-title">' + title + '</span>' +
    '<span class="neo-credit">إعداد: م. محمد أحمد نوح</span></div>';
  const blockers = outputBlockers(result);
  if (blockers.length || opts.installBlocked) {
    const reasons = blockers.length ? blockers.map(w => w.text)
      : ['مانع يوقف شيت التركيب وقائمة المواد وCSV والطباعة'];
    const blockedPage = '<section class="neo-page">' + head('المخرجات محجوبة بمانع') +
      '<p class="neo-warn"><b>تحذير مانع: ورق التركيب محجوب، وقائمة المواد وCSV والطباعة محجوبة أيضًا</b> ' +
      'حتى يزول المانع. لا مقاسات ولا أعداد شراء أو تركيب في هذه الطباعة:</p>' +
      '<ul class="neo-warn">' + reasons.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul></section>';
    const staleStamp = opts.stale ? '<section class="neo-page neo-stale"><p class="neo-warn"><b>قديم — غير محدث:</b> ' +
      'المدخلات الحالية بها خطأ أو عُدّلت بعد هذا التصميم، فلا يُستخدم للشراء أو التركيب حتى إعادة الحساب بنجاح.</p></section>' : '';
    return runningStyle + staleStamp + blockedPage;
  }
  const kv = rows => '<table class="neo-kv"><tbody>' + rows.map(r =>
    '<tr><th>' + r[0] + '</th><td>' + r[1] + '</td></tr>').join('') + '</tbody></table>';
  /* عنوان القسم داخل thead نفسه فيتكرر مع رأس الجدول في كل صفحة امتداد،
     لا يضيع عند كسر الصفحة */
  const tbl = (heads, rows, title, cls) => '<table class="neo-table' + (cls ? ' ' + cls : '') + '"><thead>' +
    (title ? '<tr class="neo-table-title"><th colspan="' + heads.length + '">' + title + '</th></tr>' : '') +
    '<tr>' + heads.map(h => '<th>' + h + '</th>').join('') + '</tr></thead><tbody>' +
    rows.join('') + '</tbody></table>';
  /* جدول عدد بالمقاس تصاعديًا رقميًا في قائمة واحدة متسلسلة (#7 ثم #8 …)
     لا عمودين متوازيين يقرآن بلا ترتيب، والسدادات آخر صف دائمًا. */
  const sizesTbl = (list, title, plugs = 0) => {
    const sorted = [...list].sort((a, b) => +a[0] - +b[0]);
    const rows = sorted.map(x => '<tr><td>#' + x[0] + '</td><td>' + n(x[1]) +
      '</td><td><b>' + x[2] + '</b></td></tr>');
    if (plugs) rows.push('<tr><td>سدادات</td><td>—</td><td><b>' + plugs + '</b></td></tr>');
    return tbl(['المقاس', 'قطر الفتحة مم', 'العدد'], rows, title);
  };
  const warnList = visibleWarnings(result.warnings);
  const warn = warnList.length
    ? '<h3>تحذيرات الحراس</h3><ul class="neo-warn">' +
      warnList.map(w => '<li><b>' + WARNING_KIND_AR[warningKind(w)] + ':</b> ' + esc(w.text) + '</li>').join('') + '</ul>'
    : result.basePInput == null ? '' : '<p>لا تحذيرات خطر فعلي.</p>';
  const sizes = Object.entries(result.counts).sort((a, b) => +a[0] - +b[0]);
  const page1 = '<section class="neo-page">' + head('شيت فواني — نظرة عامة') +
    (result.basePInput == null
      ? '<p class="neo-warn calculated-base-warning"><b>تحذير الضغط عند أول الخط:</b> خانة الضغط عند أول الخط فارغة، ' +
        'فالمقاسات مبنية على قيمة محسوبة للضغط عند أول الخط (' + press(result.Pp) + ') من ضغط النهاية المدخل، ' +
        'وليس على ضغط مدخل حقيقي عند أول الخط. اكتب الضغط الفعلي عند أول الخط وأعد الحساب قبل الاعتماد أو الشراء.</p>'
      : '') +
    (meta.length ? kv(meta.map(x => [x.label, esc(x.value)])) : '') +
    kv([
      ['عدد الأبراج (البحور)', n(result.spans.length, 0)],
      ['طول الجهاز', n(result.L, 1) + ' م'],
      ['زاوية الدوران', n(result.sectorAngleDeg == null ? 360 : result.sectorAngleDeg, 0) + '°' +
        ((result.sectorAngleDeg == null || result.sectorAngleDeg === 360) ? ' (دائرة كاملة)' : ' (قطاع جزئي)')],
      ['المساحة المروية / الكلية / غير المروية', n(tm.irrigatedAreaHa, 2) + ' / ' + n(tm.totalAreaHa, 2) + ' / ' + n(tm.unirrigatedAreaHa, 2) + ' هكتار'],
      [result.basePInput != null ? 'الضغط المدخل عند أول الخط' : 'الضغط عند أول الخط محسوب (غير مدخل)', press(result.Pp)],
      ['ضغط نهاية الأنبوب الفعلي عند آخر مخرج', press(result.forward.pipeEnd)],
      ['ضغط فوهة آخر مخرج الفعلي بعد الدروب', press(result.forward.pNozEnd)],
      ['تصرف البير', flow(result.Q)],
      ['مجموع الباقة الأمامي', flow(result.forward.Q) + ' (' + n(result.forwardDiffPct) + '% من الثابت)'],
      ['معدل التطبيق على المساحة المروية (عمق يومي عند 24 ساعة)', n(result.grossDepthMmDay) + ' مم/يوم'],
      ['انتظام التوزيع الشعاعي النظري', n(result.radialUniformityPct, 1) + '% (تصرفات فونية مرجحة بالبعد؛ بلا نمط رشاش أو تراكب أو عرض مبلل أو رياح)'],
      ['انحراف عن التصرف المطلوب', 'متوسط مطلق ' + n(result.requiredDeviation.meanAbsPct, 1) + '% مرجح بالمطلوب؛ أقصى بلا قيد أصغر مقاس ' + n(result.requiredDeviation.unforcedMaxAbsPct, 1) + '%'],
      ['المخارج المفروضة على أصغر مقاس', result.forcedMin && result.forcedMin.count
        ? n(result.forcedMin.count, 0) + ' مخرجًا على ' + esc(result.forcedMin.reasonAr) +
          ' — مخارج ' + result.forcedMin.outlets.join('، ') + ' (بحور ' +
          result.forcedMin.spans.join('، ') + ')؛ مطلوبها ' + flow(result.forcedMin.requiredGpm) +
          ' ومسلَّمها ' + flow(result.forcedMin.deliveredGpm) + '، انحرافها ' +
          n(result.forcedMin.minDeviationPct, 1) + '% إلى ' +
          n(result.forcedMin.maxDeviationPct, 1) + '%'
        : 'لا شيء'],
      ['تقريب المقاس', (result.roundingMode === 'nearest' ? 'أقرب مقاس' : 'لأعلى بحد تصرف 97%') +
        (result.allowHalfSizes ? ' — أنصاف مقاسات مفعّلة بخطوات 0.5 (#7.5، #8.5 …)' : ' — مقاسات كاملة بلا أنصاف') ],
      ['حد عدد القطع لكل مقاس', result.cap14 == null ? 'مقفول — بلا حد' :
        n(result.cap14, 0) + ' قطعة — الزيادة لفوق فقط للمقاس الأكبر المجاور وبالتسلسل؛ مخارج منقولة معلَّمة: ' +
        (result.capAdjustedCount ? n(result.capAdjustedCount, 0) + ' (' + result.capAdjustedOutlets.join('، ') + ')' : 'لا شيء')],
      ['عمق لفة عند مؤقت 100%', tm.depth100Mm == null ? 'غير محسوب — زمن لفة 100% غير مدخل' : n(tm.depth100Mm) + ' مم في ' + n(tm.revHours100, 1) + ' ساعة (نظري)'],
      ['عدد مواضع الأنبوب / الرشاشات / السدادات',
        n(result.pipeOutlets, 0) + ' / ' + n(result.sprinklerCount, 0) + ' / ' + n(result.plugCount, 0)],
      ['نوع البخاخ/الرشاش المستخدم', famName + ' — نظام مقاس n/' + result.system.denominator + ' بوصة'],
      ['معامل تصرف الفوهة', esc(result.system.kBasis)],
      ['منسوب الأرض', result.elevationMode === 'flat' ? 'مستوٍ — صفر لكل الأبراج'
        : result.elevationMode === 'slope'
          ? 'انحدار منتظم ' + n(result.slopePct) + '% سعة مرجعية دوارة، سعة منسوب الطرف ' +
            n(result.towerElevationsM[result.towerElevationsM.length - 1]) + ' م نسبة للمركز'
          : 'سعات بروفايل أبراج مرجعية دوارة نسبة للمركز: ' +
            result.towerElevationsM.map(v => n(v)).join('، ') + ' م'],
      ['المنظمات', result.regulator
        ? n(mat.regulators.count, 0) + ' منظم بضبط ' + press(result.regulator.setPsi) +
          ' على كل مخرج'
        : 'بلا منظمات'],
      ['القطر الداخلي للأنبوب / معامل C', result.pipeVaries
        ? 'عام ' + n(result.IDmm, 1) + ' مم / C=' + n(result.C, 0) + '؛ لكل بحر: ' +
          sr.map(x => 'بحر ' + x.span + ' ' + n(x.pipeIdMm, 1) + ' مم/C=' + n(x.pipeC, 0)).join('، ')
        : (opts.IDmm ? n(opts.IDmm, 1) + ' مم' : '—') + ' / ' + (opts.C ? n(opts.C, 0) : '—')],
      ['طول الدروب', n(result.dropM) + ' م'],
      ['خرطوم الدروب وفقد الوصلة', result.dropHose && result.dropHose.enabled ? esc(result.dropHose.basis) : 'غير محسوب — لم يُدخل قطر داخلي للخرطوم'],
      ['سرعة الماء في أقصى قطعة أنبوب', n(result.pipeVelocity.maxMps) + ' م/ث في ' +
        esc(result.pipeVelocity.segmentLabel) + ' عند ' + flow(result.pipeVelocity.flowGpm) +
        ' وقطر داخلي ' + n(result.pipeVelocity.idMm, 1) + ' مم — حد فحص معتاد 2.10 م/ث' +
        (result.pipeVelocity.overLimit ? ' (فوق الحد؛ تحذير لا مانع)' : '')],
      ['سرعة البرج الأخير عند مؤقت 100% / متوسط شدة الإضافة أثناء مرور آخر رشاش', result.speedIntensity
        ? (result.speedIntensity.speed100MMin == null ? 'سرعة غير مفحوصة (لا زمن لفة مدخل)'
            : n(result.speedIntensity.speed100MMin) + ' م/دقيقة عند برج ' + n(result.speedIntensity.lastTowerR, 1) +
              ' م ولفة ' + n(result.speedIntensity.revHours100, 1) + ' ساعة' +
              (result.speedIntensity.maxTowerSpeedMMin != null ? '، حد مدخل ' + n(result.speedIntensity.maxTowerSpeedMMin) + ' م/دقيقة' : '، بلا حد مدخل')) +
          '؛ الشدة ' + (result.speedIntensity.lastIntensityMmH == null
            ? 'غير مفحوصة بلا قطر ابتلال موثّق مدخل'
            : n(result.speedIntensity.lastIntensityMmH) + ' مم/ساعة على قطر ابتلال ' +
              n(result.speedIntensity.wettedDiameterM, 1) + ' م × تباعد فعلي ' +
              n(result.speedIntensity.lastSpacingM, 2) + ' م (ذروة النمط أعلى، بلا رقم عام بلا نمط موثق)') +
          (result.speedIntensity.soilInfiltrationMmH != null
            ? '؛ حد رشح مدخل ' + n(result.speedIntensity.soilInfiltrationMmH, 1) + ' مم/ساعة' : '')
        : 'غير مفحوصة'],
      ['متوسط المقاس المختار / مستمر', '#' + n(result.avgFull) + ' / #' + n(result.avgCont)],
      ...(result.filterLoss ? [['سيناريو فقد المرشح المتسخ (لا أساس تصميم)',
        result.filterLoss.unavailable
          ? 'غير قابل للحل بهذه القيم؛ خط الأساس كما هو'
          : 'نظيف ' + press(result.filterLoss.cleanPsi) + ' ومتسخ ' +
            press(result.filterLoss.dirtyPsi) + ' عند تصرف خط الأساس ' +
            flow(result.filterLoss.baselineFlowGpm) + '، ΔL=' +
            press(result.filterLoss.deltaPsi) + ' (' +
            n(result.filterLoss.deltaPctOfRefNozzle, 1) +
            '% من ضغط فوهة آخر مخرج مرجعي ' + press(result.filterLoss.refNozzlePsi) +
            ')؛ فقد فعلي عند المحلول ' + press(result.filterLoss.actualDirtyLossPsi) +
            ' وإزاحة أول خط فعلية ' + press(result.filterLoss.actualLineShiftPsi) +
            '؛ ' + esc(result.filterLoss.summaryLine) +
            ' تصرف كلي من ' + flow(result.filterLoss.baselineFlowGpm) + ' إلى ' +
            flow(result.filterLoss.scenarioFlowGpm) + ' (' +
            n(result.filterLoss.scenarioFlowPct, 1) +
            '%). ضغط مصدر ثابت، مقاومة تربيعية، بلا تغيير مقاسات']] : []),
    ]) + warn +
    '<p class="neo-note">النتائج تقديرية نظرية، ويُنصح بمراجعة مهندس الري وقياسات ميدانية قبل التنفيذ. ' +
    ('كفاءة 100% نظرية وريح صفر، ' + (result.dropHose && result.dropHose.enabled ? 'وفقد خرطوم الدروب محسوب كما في مواصفاته أعلاه.' : 'وفقد خرطوم الدروب غير محسوب لعدم إدخال قطره الداخلي.')) + '</p></section>';
  const page2 = '<section class="neo-page">' + head('مواصفات النظام') +
    tbl(['البحر (البرج)', 'النوع', 'الكود', 'الطول م', 'قطر داخلي مم', 'C', 'منسوب نهاية البحر م', 'مواضع أنبوب', 'رشاشات', 'سدادات', 'خطوة مخرج م', 'تباعد رشاشات م'],
      sr.map(x => '<tr><td>بحر ' + x.span + ' (برج ' + x.span + ')</td><td>' +
        (x.dry ? 'بحر غير مروي (فارغ/مسدد كليًا)' : x.span === sr.length ? 'بحر أخير' : 'بحر برج') + '</td><td dir="ltr">S' + x.span + '</td><td>' +
        n(x.lengthM, 1) + '</td><td>' + n(x.pipeIdMm, 1) + '</td><td>' + n(x.pipeC, 0) +
        '</td><td>' + n(x.endElevM) + '</td><td>' + n(x.pipeOutlets, 0) + '</td><td>' + n(x.sprinklers, 0) +
        '</td><td>' + n(x.plugs, 0) + '</td><td>' + n(x.outletStepM) + '</td><td>' +
        n(x.sprinklerSpacingM) + '</td></tr>')) +
    '<h3>رسم البيفوت بالأطوال</h3><div class="neo-drawing">' + profileSVG(result) + '</div>' +
    (mat.purchaseBlocked
      ? '<p class="neo-warn"><b>قائمة الشراء محجوبة</b> — لا جدول مقاسات ولا أعداد للشراء: ' +
        esc(mat.purchaseBlockReasons.join('؛ ')) + '</p>'
      : sizesTbl(sizes.map(([sz, c]) =>
          [sz, sizeColor(opts.systemId || 'senninger_up3', +sz).diameterMm, c]),
          'عدد الفواني بالمقاس', mat.plugs)) +
    '</section>';
  const page3 = '<section class="neo-page">' + head('الهيدروليكا لكل برج') +
    tbl(['البحر (البرج)', 'مطلوب', 'فعلي', 'انحراف عن المطلوب %', 'منسوب بداية/نهاية م', 'احتكاك البحر', 'احتكاك تراكمي حتى آخر مخرج البحر', 'ضغط أنبوب أول/آخر مخرج فعلي'],
      sr.map(x => {
        const rows = result.rows.filter(r => r.span === x.span);
        const prevCum = x.span > 1 ? sr[x.span - 2].cumFrictionPsi : 0;
        return '<tr><td>بحر ' + x.span + ' (برج ' + x.span + ')</td><td>' + flow(x.qRequiredGpm) +
          '</td><td>' + flow(x.qActualGpm) + '</td><td>' + n(x.deviationPct) + '</td><td>' +
          n(x.startElevM) + ' / ' + n(x.endElevM) + '</td><td>' +
          press(x.cumFrictionPsi - prevCum) + '</td><td>' + press(x.cumFrictionPsi) + '</td><td>' +
          (rows.length ? press(rows[0].pPipeActual) + ' / ' + press(rows[rows.length - 1].pPipeActual) : 'بلا بخاخات') + '</td></tr>';
      })) +
    (opts.includeFrictionSegments ? (() => {
      const segRows = (result.frictionSegments || []).map(seg =>
        '<tr><td>' + esc(seg.label) + '</td><td>' + esc(seg.pipeSpecLabel || '') + '</td><td>' + n(seg.fromM, 2) + ' ← ' + n(seg.toM, 2) +
        '</td><td>' + n(seg.lengthM, 3) + '</td><td>' + flow(seg.flowGpm) + '</td><td>' +
        press(seg.lossPsi) + '</td><td>' + press(seg.cumLossPsi) + '</td><td>' +
        press(seg.endPipePsi) + '</td><td>' + press(seg.actualLossPsi) + '</td><td>' +
        press(seg.actualEndPipePsi) + '</td></tr>');
      const chunks = [];
      for (let k = 0; k < segRows.length; k += 24) chunks.push(segRows.slice(k, k + 24));
      return chunks.map((chunk, ci) => tbl(
        ['قطعة الأنبوب', 'قطر/C بحر القطعة', 'من ← إلى م', 'طول القطعة م', 'تصرف القطعة التصميمي',
         'احتكاك القطعة تصميمي', 'احتكاك تراكمي تصميمي', 'ضغط أنبوب نهاية القطعة تصميمي',
         'احتكاك القطعة فعلي', 'ضغط أنبوب نهاية القطعة فعلي'], chunk,
        'احتكاك كل قطعة أنبوب بين مخرجين' + (ci ? ' — تابع' : ''), 'neo-friction-chunk')).join('');
    })() : '') +
    '<p class="neo-note">جدول الأبراج أعلاه هو الافتراضي؛ جدول القطع التفصيلي (صف لكل مخرج) اختياري من خانة الطباعة. ' +
    'احتكاك Hazen–Williams قطعة قطعة على قطر/C كل بحر (الخاص إن أُدخل وإلا العام)، والقطعة العابرة حد بحر تنقسم عنده. ' +
    'التصميمي بتصرفات مطلوبة، والفعلي بالمقاسات المختارة عند الضغط عند أول الخط؛ ضغط الأنبوب عند نهاية القطعة، وضغط الرشاش بعد رأس الدروب' + (result.dropHose && result.dropHose.enabled ? ' ناقص فقد خرطومه' : '') + '.</p></section>';
  const page4 = '<section class="neo-page">' + head('معدل التطبيق لكل برج') +
    '<div class="neo-drawing">' + rateStripSVG(result) + '</div>' +
    tbl(['البحر (البرج)', 'مساحة مروية هكتار', 'معدل متوسط مم/ساعة', 'أقسام البحر 1–5 مم/ساعة'],
      sr.map(x => '<tr><td>بحر ' + x.span + ' (برج ' + x.span + ')' + (x.dry ? ' — غير مروي' : '') + '</td><td>' + n(x.irrigatedAreaHa, 3) +
        '</td><td><b>' + n(x.avgRateMmH) + '</b></td><td dir="ltr">' +
        x.sectionsMmH.map(v => v == null ? 'غير مروي' : v.toFixed(1)).join(' · ') + '</td></tr>')) +
    tbl(['مؤقت %', 'عمق مم/لفة', 'زمن لفة ساعة', 'سرعة برج أخير م/دقيقة'],
      tm.rows.map(t => '<tr><td>' + t.timerPct + '</td><td>' + n(t.depthMm, 1) + '</td><td>' +
        n(t.revHours, 1) + '</td><td>' + n(t.lastTowerSpeedMMin) + '</td></tr>'),
      'جدول الماء والتوقيت (نظري)') +
    '<p class="neo-note">' + esc(tm.basis) + '. العمق ومعدل الإضافة على المساحة المروية فقط؛ البحر الفارغ/المسدد كليًا غير مروي. معدل الإضافة متوسط عمق على مساحة الحلقة لا شدة لحظية.</p></section>';
  const page5 = '<section class="neo-page">' + head('تجميعة الدروب') +
    (mat.purchaseBlocked
      ? '<p class="neo-warn"><b>قائمة الشراء محجوبة</b> — ' + esc(mat.purchaseBlockReasons.join('؛ ')) + '</p>'
      : kv([
          ['خرطوم الدروب', 'طول ' + n(result.dropM) + ' م × ' + n(mat.sprinklers, 0) +
            ' — إجمالي تقريبي ' + n(mat.drops.totalM, 1) + ' م. ' + esc(mat.drops.basis) + (result.dropHose && result.dropHose.enabled ? ' ' + esc(result.dropHose.basis) + '.' : '')],
          ['المنظم', result.regulator
            ? 'ضبط ' + press(result.regulator.setPsi) + ' × ' + n(mat.regulators.count, 0) +
              ' — ' + esc(mat.regulators.basis)
            : 'بلا منظمات — ' + esc(mat.regulators.basis)],
          ['نوع البخاخ/الرشاش المستخدم', famName + ' × ' + n(mat.sprinklers, 0) +
            (mat.partCircle ? ' — منها جزئي الدائرة ' + n(mat.partCircle, 0) : '') +
            (mat.dual ? ' — مخارج مزدوجة ' + n(mat.dual, 0) : '')],
          ['السدادات', n(mat.plugs, 0)],
        ]) +
        sizesTbl(mat.nozzles.map(nz => [nz.size, nz.color.diameterMm, nz.count]),
          'الفواني بالمقاس', mat.plugs)) +
    '<p class="neo-note">أعداد للمراجعة بعد قياسات الميدان ومعيار المطابقة — لا شراء من مثال افتراضي. ' +
    'لون المقاس على الشاشة مقياس توضيحي بقطر الفتحة لا لون مصنّع، وطابِق رقم المقاس المطبوع.</p></section>';
  const page6 = '<section class="neo-page neo-outlets">' + head('تكوين الفواني لكل مخرج') +
    sr.map(x => {
      const outletRows = result.rows.filter(r => r.span === x.span).map(r => {
        const plug = r.mark === 'plug';
        return '<tr' + (r.capAdjusted || r.forcedMin ? ' class="' + [r.capAdjusted ? 'cap-adjusted' : '', r.forcedMin ? 'forced-min' : ''].filter(Boolean).join(' ') + '"' : '') + '><td>' + r.i + '</td><td>' + (r.spanOutlet == null ? '—' : r.spanOutlet) +
          '</td><td>' + (plug ? '—' : r.sprinklerNo) + '</td><td>' +
          n(r.r, 1) + '</td><td>' + n(r.outletStep) + '</td><td>' + n(r.sprinklerSpacing) +
          '</td><td><b>' + (plug ? 'سدادة' : '#' + r.nFull) + '</b>' +
          (r.capAdjusted ? ' <span class="cap-mark">منقول لحد ' + result.cap14 + ': كان #' + r.nFullBeforeCap + '</span>' : '') + '</td><td>' +
          (r.mark === 'pc' ? 'جزئي الدائرة' : r.mark === 'dual' ? 'مزدوج ÷2' : plug ? 'سدادة' : '') +
          (r.forcedMin ? ' مفروض على #' + r.forcedMinSize : '') +
          (r.capAdjusted ? ' منقول لفوق لحد العدد' : '') +
          '</td><td>' + (result.regulator && !plug
            ? 'مخرج ' +
              press(result.regulator.setPsi) + (r.regOk ? '' : ' — جائع') : '—') +
          '</td><td>' + press(r.pPipeActual) + ' / ' + press(r.pNozActual) + '</td><td>' +
          flow(r.qReq) + ' / ' + flow(r.qActual) + '</td><td>' + n(r.deviationPct, 1) + '</td><td class="neo-tick">☐</td></tr>';
      });
      /* دفعات قصيرة لا تنكسر داخل الصفحة، وكل دفعة تحمل سطر تعريف البحر
         في رأسها (و«تابع» بعد الأولى) فتقرأ كل ورقة مستمرة لوحدها حتى لو
         لم يكرر المتصفح عنوان thead عند كسر الجدول الطويل. */
      const chunks = [];
      if (!outletRows.length) chunks.push(['<tr><td colspan="13">بحر بلا بخاخات — غير مروي — طول أنبوب فقط، بلا مواضع ولا توزيع</td></tr>']);
      for (let k = 0; k < outletRows.length; k += 20) chunks.push(outletRows.slice(k, k + 20));
      return chunks.map((chunk, ci) =>
        tbl(['مخرج جهاز', 'موضع داخل البحر', 'رشاش شغال', 'مسافة من المركز م', 'خطوة م', 'تباعد م', 'مقاس', 'علامة', 'منظم',
            'ضغط أنبوب عند المخرج/ضغط رشاش', 'تصرف مطلوب/فعلي', 'انحراف عن المطلوب %', 'تأشير فني'], chunk,
          'بحر ' + x.span + ' (برج ' + x.span + ') — طول ' + x.lengthM.toFixed(1) + ' م' +
            (ci ? ' — تابع' : ''), 'neo-outlet-chunk')).join('');
    }).join('') +
    '<p class="neo-note">ترتيب التركيب مخرجًا بمخرج من المركز للخارج — طابِق رقم اللوحة عند كل مخرج.</p></section>';
  const staleStamp = opts.stale ? '<section class="neo-page neo-stale"><p class="neo-warn"><b>قديم — غير محدث:</b> ' +
    'المدخلات الحالية بها خطأ أو عُدّلت بعد هذا التصميم، فلا يُستخدم للشراء أو التركيب حتى إعادة الحساب بنجاح.</p></section>' : '';
  return runningStyle + staleStamp + page1 + page2 + page3 + page4 + page5 + page6;
}



/* ===== تصاميم فواني محفوظة بأسماء =====
   الاسم عربي كما كتبه المستخدم (رشاش ٧)، والحالة تمر على sanitizeState نفسه
   فتتطبع الأرقام العربية ويبقى بحر صفر والسدادات. لا تصاميم متداخلة داخل تصميم. */
const SAVED_DESIGNS_LIMIT = 50;
function normalizeSavedDesignName(value) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
}
function sanitizeSavedDesigns(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [], seenIds = new Set(), seenNames = new Set();
  for (const item of raw.slice(0, SAVED_DESIGNS_LIMIT)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const name = normalizeSavedDesignName(item.name);
    if (!name || seenNames.has(name)) continue;
    let id = typeof item.id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(item.id)
      ? item.id : 'design-' + (out.length + 1);
    let suffix = 2;
    while (seenIds.has(id)) id = id.slice(0, 72) + '-' + (suffix++);
    const rawState = item.state && typeof item.state === 'object' && !Array.isArray(item.state)
      ? { ...item.state } : {};
    delete rawState.savedDesigns;
    const state = sanitizeState(rawState);
    const design = { id, name, state };
    if (typeof item.deviceId === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(item.deviceId))
      design.deviceId = item.deviceId;
    if (typeof item.updatedAt === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(item.updatedAt))
      design.updatedAt = item.updatedAt.slice(0, 40);
    seenIds.add(id); seenNames.add(name); out.push(design);
  }
  return out;
}
function upsertSavedDesign(list, name, state, opts = {}) {
  const designs = sanitizeSavedDesigns(list);
  const cleanName = normalizeSavedDesignName(name);
  if (!cleanName) return designs;
  const cleanState = sanitizeState({ ...(state || {}), savedDesigns: undefined });
  delete cleanState.savedDesigns;
  const idx = designs.findIndex(d => d.name === cleanName || (opts.id && d.id === opts.id));
  const design = { id: idx >= 0 ? designs[idx].id
      : (typeof opts.id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(opts.id) ? opts.id
        : 'design-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8)),
    name: cleanName, state: cleanState,
    ...(typeof (opts.deviceId || (state && state.deviceId)) === 'string' &&
      /^[A-Za-z0-9_-]{1,80}$/.test(opts.deviceId || state.deviceId)
      ? { deviceId: opts.deviceId || state.deviceId } : {}),
    updatedAt: opts.updatedAt || new Date().toISOString() };
  if (idx >= 0) designs[idx] = design;
  else designs.unshift(design);
  return designs.slice(0, SAVED_DESIGNS_LIMIT);
}
function renameSavedDesign(list, id, name) {
  const designs = sanitizeSavedDesigns(list);
  const cleanName = normalizeSavedDesignName(name);
  if (!cleanName || designs.some(d => d.id !== id && d.name === cleanName)) return null;
  if (!designs.some(d => d.id === id)) return null;
  return designs.map(d => d.id === id ? { ...d, name: cleanName,
    updatedAt: new Date().toISOString() } : d);
}
function deleteSavedDesign(list, id) {
  return sanitizeSavedDesigns(list).filter(d => d.id !== id);
}
function mergeSavedDesigns(existing, incoming, opts = {}) {
  let designs = sanitizeSavedDesigns(existing);
  for (const design of sanitizeSavedDesigns(incoming)) {
    const same = designs.find(d => d.id === design.id || d.name === design.name);
    if (!same) { designs.push(design); continue; }
    if (JSON.stringify(same.state) === JSON.stringify(design.state) && same.name === design.name) continue;
    if (opts.preserveExisting) {
      let name = normalizeSavedDesignName(design.name + ' (من رابط)'), n = 2;
      while (designs.some(d => d.name === name))
        name = normalizeSavedDesignName(design.name + ' (من رابط ' + (n++) + ')');
      let id = design.id + '-link', k = 2;
      while (designs.some(d => d.id === id)) id = design.id + '-link-' + (k++);
      designs.push({ ...design, id: id.slice(0, 80), name });
    } else {
      designs = designs.map(d => d.id === same.id ? { ...design, id: same.id } : d);
    }
  }
  return designs.slice(0, SAVED_DESIGNS_LIMIT);
}
function savedDesignsForShare(list, includeProject) {
  return sanitizeSavedDesigns(list).map(d => ({ ...d,
    state: stripProjectData(d.state, !!includeProject) }));
}

/* تركيب تصميم محفوظ مع ملف جهازه تركيبًا متزامنًا، بلا اعتماد على حدث
   واجهة قد لا يصل أو اختيار نفس الجهاز فلا يطلق change. حقائق الجهاز
   بأسماء السجل القانونية تتحول هنا لأسماء خانات الشيت، وإعدادات التصميم
   غير الفارغة تكسب؛ فراغ صريح في حقيقة مرتبطة لا يمسح ملف الجهاز. */
function deviceProfileSheetState(profile, unitsName) {
  if (!profile || typeof profile !== 'object') return {};
  const metric = unitsName !== 'imperial';
  const reg = profile.regulator || {};
  const st = {};
  if (profile.name) st.metaDevice = profile.name;
  const flow = numericValue(profile.wellFlowM3h);
  if (flow != null) st.Q = String(metric ? flow : flow / GPM_TO_M3H);
  const pipeId = numericValue(profile.pipeIdMm);
  if (pipeId != null) st.IDmm = String(pipeId);
  const pipeC = numericValue(profile.pipeC);
  if (pipeC != null) st.C = String(pipeC);
  const linePsi = numericValue(profile.lineStartPsi);
  if (linePsi != null) st.baseP = String(metric ? linePsi * PSI_TO_BAR : linePsi);
  const revH100 = numericValue(profile.revH100);
  if (revH100 != null) st.revH100 = String(revH100);
  const dropM = numericValue(profile.dropM);
  if (dropM != null) st.dropM = String(dropM);
  if (profile.sprinklerFamily) st.family = profile.sprinklerFamily;
  if (profile.sprinklerSystem) st.system = profile.sprinklerSystem;
  if (reg.model || reg.setPsi != null) {
    st.regulatorPosition = 'outlet';
    if (reg.model) st.regulatorModel = reg.model;
    const setPsi = numericValue(reg.setPsi);
    if (setPsi != null) st.regSet = String(metric ? setPsi * PSI_TO_BAR : setPsi);
    const minGpm = numericValue(reg.minGpm), maxGpm = numericValue(reg.maxGpm);
    if (minGpm != null) st.regFlowMin = String(minGpm);
    if (maxGpm != null) st.regFlowMax = String(maxGpm);
  }
  if (Array.isArray(profile.spans) && profile.spans.length)
    st.spanBoxes = profile.spans.map(x => ({ len: x.lengthM ?? '', cnt: x.outlets ?? '',
      plugs: x.plugs || [], marks: x.marks || '', unequal: !!x.unequal,
      distances: x.distances || null, distAuto: x.distAuto !== false,
      offset: x.offsetM ?? '', elev: x.elevM ?? '',
      pipeId: x.pipeIdMm ?? '', pipeC: x.pipeC ?? '' }));
  return st;
}
function composeSavedDesignState(design, profile) {
  const designState = sanitizeState(design && design.state || {});
  const deviceState = deviceProfileSheetState(profile, designState.units);
  const composed = { ...deviceState };
  Object.entries(designState).forEach(([key, value]) => {
    if (value === '' || value == null) return;
    if (key === 'spanBoxes' && Array.isArray(value) &&
        !value.some(b => b && b.len !== '' && b.len != null)) return;
    composed[key] = value;
  });
  if (design && design.deviceId) composed.deviceId = design.deviceId;
  else if (profile && profile.id) composed.deviceId = profile.id;
  return sanitizeState(composed);
}

/* تحقق حالة رابط/حفظ/استيراد قبل أي innerHTML: أنواع وأرقام وقوائم بيضاء فقط،
   فلا تدخل قيم #d= الخبيثة في قالب HTML ولا تكسر الصفحة. */
function sanitizeState(st) {
  if (!st || typeof st !== 'object' || Array.isArray(st)) return {};
  const out = {};
  const str = (v, max = 500) => typeof v === 'string' ? v.slice(0, max)
    : (typeof v === 'number' && isFinite(v) ? String(v) : null);
  const numStr = (v, opts = {}) => {
    /* الغائب يبقى غائبًا: حالة جزئية (جهاز أو تصميم) لا تمسح الطرف الآخر.
       الفراغ الصريح وحده يعني مسحًا مقصودًا. */
    if (v == null) return null;
    if (v === '') return '';
    const parsed = parseNumberInput(v, opts);
    return parsed.error ? null : parsed.normalized;
  };
  const textFields = ['metaProject','metaClient','metaFarm','metaLocation','metaDevice','metaCrop','metaNotes','placeName','windPeriodDate','marks','recipe','transferredFrom'];
  textFields.forEach(id => { const v = str(st[id], id === 'recipe' ? 10000 : 500); if (v != null) out[id] = v; });
  const numFields = ['Q','IDmm','C','dropM','dropHoseIdMm','dropHoseLengthM','dropHoseC','dropFittingK','baseP','endP','filterCleanLoss','filterDirtyLoss','minSize','shape','cap14','regSet','regFlowMin','regFlowMax','pipeH','clearance','revH100','lastTowerR','maxTowerSpeed','soilInfiltration','wettedDiameter','windManual','windLat','windLon','sectorAngle','pcAngle','slopePct'];
  numFields.forEach(id => {
    const v = numStr(st[id], { integer: id === 'minSize' || id === 'shape' || id === 'cap14',
      allowNegative: id === 'windLat' || id === 'windLon' || id === 'slopePct',
      min: id === 'cap14' ? 1 : id === 'windLat' ? -90 : id === 'windLon' ? -180
        : id === 'slopePct' ? -30 : null,
      max: id === 'windLat' ? 90 : id === 'windLon' ? 180
        : id === 'slopePct' ? 30 : null });
    if (v != null) out[id] = v;
  });
  /* غياب حد العدد أو '' الصريحة يعني مقفولًا افتراضيًا؛ وقيمة غير صالحة تُحذف للمقفول. */
  if (!Object.prototype.hasOwnProperty.call(st, 'cap14')) delete out.cap14;
  else if (st.cap14 !== '' && out.cap14 === '') delete out.cap14;
  /* غياب نسبة التشكيل في رابط/تصميم أقدم لا يتحول لقيمة فارغة ترث
     قيمة الصفحة الحالية: تُحذف ليطبق الافتراضي 0، والصفر الصريح يبقى.
     أي عدد أبراج أولى قديم غير مدرج أصلًا في الحقول فيُسقط من الحفظ والرابط. */
  if (out.shape === '') delete out.shape;
  const enums = { units: ['metric','imperial'], endBasis: ['pipe','nozzle'], roundingMode: ['up97','nearest'],
    elevationMode: ELEVATION_MODES, regulatorPosition: [...REGULATOR_POSITIONS, LEGACY_SPAN_REGULATOR_POSITION], regulatorModel: REGULATOR_MODEL_IDS,
    system: Object.keys(SYSTEMS), windFetchPeriodType: ['annual','seasonal'],
    windPeriodType: ['','annual','seasonal'] };
  Object.entries(enums).forEach(([id, vals]) => { if (vals.includes(st[id])) out[id] = st[id]; });
  ['windSeasonStart','windSeasonEnd'].forEach(id => {
    const x = numericValue(st[id], { integer: true, min: 1, max: 12 }); if (x != null) out[id] = String(x);
  });
  if (typeof st.deviceId === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(st.deviceId)) out.deviceId = st.deviceId;
  if (typeof st.family === 'string' && /^[a-z0-9_.-]+$/i.test(st.family)) out.family = st.family;
  if (typeof st.autosys === 'boolean') out.autosys = st.autosys;
  if (typeof st.allowHalfSizes === 'boolean') out.allowHalfSizes = st.allowHalfSizes;
  else if (st.allowHalfSizes === 1 || st.allowHalfSizes === '1' || st.allowHalfSizes === 'true')
    out.allowHalfSizes = true;
  else if (st.allowHalfSizes === 0 || st.allowHalfSizes === '0' || st.allowHalfSizes === 'false')
    out.allowHalfSizes = false;
  if (typeof st.sumAreaOptOut === 'boolean') out.sumAreaOptOut = st.sumAreaOptOut;
  if (typeof st.filterLossOptOut === 'boolean') out.filterLossOptOut = st.filterLossOptOut;
  if (typeof st.spanNozzlesOptOut === 'boolean') out.spanNozzlesOptOut = st.spanNozzlesOptOut;
  if (typeof st.filterLossEnabled === 'boolean') out.filterLossEnabled = st.filterLossEnabled;
  else if (st.filterLossEnabled === 1 || st.filterLossEnabled === '1' || st.filterLossEnabled === 'true')
    out.filterLossEnabled = true;
  if (st.tech) out.tech = 1;
  const ver = numericValue(st.version, { integer: true });
  if (Number.isInteger(ver) && ver >= 1 && ver <= 100000) out.version = ver;
  if (Array.isArray(st.views)) out.views = st.views.filter(x => VIEW_DEFS.some(d => d.id === x));
  if (Array.isArray(st.savedDesigns)) out.savedDesigns = sanitizeSavedDesigns(st.savedDesigns);
  if (Array.isArray(st.results)) out.results = st.results.filter(x => RESULT_DEFS.some(d => d.id === x));
  if (Array.isArray(st.spanBoxes)) {
    out.spanBoxes = st.spanBoxes.slice(0, 30).map(b => {
      if (!b || typeof b !== 'object') return null;
      const len = b.len === '' || b.len == null ? '' : numericValue(b.len);
      const cnt = b.cnt === '' || b.cnt == null ? '' : numericValue(b.cnt, { integer: true });
      if ((len !== '' && (!isFinite(len) || len <= 0 || len > 10000)) ||
          (cnt !== '' && (!Number.isInteger(cnt) || cnt < 0 || cnt > 1000))) return null;
      const plugs = Array.isArray(b.plugs) ? [...new Set(b.plugs.map(v => numericValue(v, { integer: true }))
        .filter(x => Number.isInteger(x) && x >= 1 && x <= Math.max(cnt, 1000)))].slice(0, 1000) : [];
      const distances = Array.isArray(b.distances) ? b.distances.slice(0, 1000).map(v => numericValue(v))
        .filter(x => x != null && x >= 0 && x <= 10000) : null;
      const offset = b.offset === '' || b.offset == null ? '' : numericValue(b.offset);
      const elev = b.elev === '' || b.elev == null ? ''
        : numericValue(b.elev, { allowNegative: true, min: -100, max: 100 });
      const pipeId = b.pipeId === '' || b.pipeId == null ? '' : numericValue(b.pipeId);
      const pipeC = b.pipeC === '' || b.pipeC == null ? ''
        : numericValue(b.pipeC, { min: 80, max: 160 });
      let marks = '';
      try { marks = typeof b.marks === 'string' ? formatOutletMarks(b.marks.slice(0, 2000)) : ''; }
      catch (e) { marks = ''; }
      return { len, cnt, plugs, marks, unequal: !!b.unequal,
        distances: distances && distances.length ? distances : null,
        distAuto: !!b.distAuto, plugsOpen: !!b.plugsOpen,
        offset: offset === '' || (offset != null && offset >= 0 && offset <= 10000) ? offset : '',
        elev: elev === '' || elev != null ? elev : '',
        pipeId: pipeId === '' || (pipeId != null && pipeId > 0 && pipeId <= 10000) ? pipeId : '',
        pipeC: pipeC === '' || pipeC != null ? pipeC : '' };
    });
    if (!out.spanBoxes.length || out.spanBoxes.includes(null)) delete out.spanBoxes;
  }
  return out;
}

/* ===== واجهة المتصفح ===== */
if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  const famSel = $('family'), sysSel = $('system');
  /* كل قيمة رقمية معزولة LTR حتى لا تنفصل الإشارة السالبة عن الرقم في سياق RTL */
  const f2 = (v, d = 2) => v == null || !isFinite(v) ? '—' : '<bdi dir="ltr" class="num">' + v.toFixed(d) + '</bdi>';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const readField = (id, opts = {}) => parseNumberInput($(id) ? $(id).value : '', opts);
  const fieldValue = (id, opts = {}) => readField(id, opts).value;

  /* 8) وحدات: متري افتراضي، وGPM/psi إدخالًا وإخراجًا بتبديل واحد.
     القيم الداخلية دائمًا GPM وpsi كما في المحرك. */
  let units = 'metric';
  const Q_GPM = m3h => m3h / GPM_TO_M3H, Q_M3H = gpm => gpm * GPM_TO_M3H;
  const P_PSI = bar => bar / PSI_TO_BAR, P_BAR = psi => psi * PSI_TO_BAR;
  function applyUnitLabels() {
    const m = units === 'metric';
    $('QLabel').textContent = m ? 'تصرف البير (م³/ساعة)' : 'تصرف البير (GPM)';
    if ($('basePLabel')) $('basePLabel').textContent = m ? 'الضغط عند أول الخط (بار، اختياري)' : 'الضغط عند أول الخط (psi، اختياري)';
    $('endPLabel').textContent = m ? 'ضغط النهاية (بار)' : 'ضغط النهاية (psi)';
    $('regSetLabel').textContent = m ? 'ضبط المنظم (بار، اختياري)' : 'ضبط المنظم (psi، اختياري)';
    if ($('filterCleanLabel')) $('filterCleanLabel').textContent = m ? 'فقد المرشح نظيفًا (بار)' : 'فقد المرشح نظيفًا (psi)';
    if ($('filterDirtyLabel')) $('filterDirtyLabel').textContent = m ? 'فقد المرشح متسخًا (بار)' : 'فقد المرشح متسخًا (psi)';
    $('regSet').placeholder = m ? 'مثال 0.41' : 'مثال 6';
    if ($('baseP')) $('baseP').placeholder = 'فارغ = ضغط النهاية أساس التصميم';
    if ($('endP')) $('endP').placeholder = 'فارغ';
    $('unitMetric').classList.toggle('on', m);
    $('unitImperial').classList.toggle('on', !m);
  }
  function convertUnitInputs(to) {
    if (to === units) return;
    const conv = (id, fn) => { const el = $(id), v = numericValue(el.value); if (v != null) el.value = (v * fn).toFixed(3); };
    if (to === 'imperial') { conv('Q', 1 / GPM_TO_M3H); conv('baseP', 1 / PSI_TO_BAR); conv('endP', 1 / PSI_TO_BAR); conv('regSet', 1 / PSI_TO_BAR); conv('filterCleanLoss', 1 / PSI_TO_BAR); conv('filterDirtyLoss', 1 / PSI_TO_BAR); }
    else { conv('Q', GPM_TO_M3H); conv('baseP', PSI_TO_BAR); conv('endP', PSI_TO_BAR); conv('regSet', PSI_TO_BAR); conv('filterCleanLoss', PSI_TO_BAR); conv('filterDirtyLoss', PSI_TO_BAR); }
    units = to; applyUnitLabels();
  }
  const inputQgpm = () => { const v = fieldValue('Q'); return v == null ? null : units === 'metric' ? Q_GPM(v) : v; };
  const inputBasePsi = () => { const v = $('baseP') ? fieldValue('baseP') : null; return v == null ? null : units === 'metric' ? P_PSI(v) : v; };
  const inputEndPsi = () => { const v = fieldValue('endP'); return v == null ? null : units === 'metric' ? P_PSI(v) : v; };
  const inputRegPsi = () => { const v = fieldValue('regSet');
    return v == null ? null : units === 'metric' ? P_PSI(v) : v; };
  const inputFilterPsi = id => { const v = $(id) ? fieldValue(id) : null;
    return v == null ? null : units === 'metric' ? P_PSI(v) : v; };
  const filterLossOn = () => !!($('filterLossEnabled') && $('filterLossEnabled').checked);

  function fillFamilies() {
    /* غير الموثّق لا يظهر في الاختيار أصلًا (قاعدة محمد) */
    famSel.innerHTML = VISIBLE_FAMILIES.map(f =>
      `<option value="${f.id}">${f.brand} — ${f.name}</option>`).join('');
    famSel.value = 'senninger.super_spray';
  }
  function syncSprinklerSelection(changed, convertMinSize = true) {
    const sel = resolveSprinklerSelection({ changed, systemId: sysSel.value,
      familyId: famSel.value, autosys: !!($('autosys') && $('autosys').checked),
      minSize: $('minSize') ? fieldValue('minSize', { integer: true }) : null,
      convertMinSize });
    sysSel.value = sel.systemId;
    famSel.value = sel.familyId;
    if (sel.minSize != null && $('minSize')) $('minSize').value = sel.minSize;
    const halfBox = $('allowHalfSizes');
    if (halfBox) {
      const allowed = halfSizesAllowed(sel.systemId);
      halfBox.disabled = !allowed;
      if (!allowed) halfBox.checked = false;
      const hint = $('allowHalfSizesHint');
      if (hint) hint.textContent = allowed
        ? 'مطفأة افتراضيًا؛ Senninger UP3 فقط، خطوة 0.5 مثل #7.5.'
        : 'غير متاحة لهذا النظام؛ مقاساته الكاملة فقط.';
    }
    return sel;
  }
  /* الخانة العامة برقم مخرج الجهاز كله، وتقبل مدى مثل 70-75:plug؛
     الصيغة القديمة المفردة كما هي. */
  const parseMarks = txt => parseOutletMarks(txt);
  function updatePrintMeta() {
    const items = reportMeta({ project: $('metaProject').value, client: $('metaClient').value,
      farm: $('metaFarm').value, location: $('metaLocation').value, device: $('metaDevice').value,
      crop: $('metaCrop').value, notes: $('metaNotes').value });
    $('printMeta').textContent = items.map(f => f.label + ': ' + f.value).join(' — ');
    const d = new Date();
    $('printDate').textContent = 'تاريخ التقرير: ' + d.getFullYear() + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* ج) مربع بخاخات لكل بحر: البحر مسافة البرج، طول وعدد ومسافة تلقائية،
     مسافات غير متساوية بخانات يدوية ومجموعها طول البحر، وسدادات مرئية باللمس. */
  let openSpan = 0; /* البحر المفتوح في مسطرة البحور (واحد على الموبايل) */
  let spanBoxes = Array.from({ length: 1 }, () => ({ len: '', cnt: '', plugs: [], marks: '', unequal: false, distances: null, distAuto: true, offset: '', elev: '', pipeId: '', pipeC: '' }));
  /* مراجعات المربعات مقابل نص الوصفة: النص لا يكتب فوق مربعات أحدث منه بصمت */
  let boxesRev = 0, recipeRev = 0, recipeStaleError = null, recipeEditedWhileStale = false;
  function touchBoxes() { boxesRev++; recipeEditedWhileStale = false; }
  /* السدادات والمسافات مخزنة كاملة، والفعلي منها بقدر العدد الحالي فقط،
     فكتابة 25 ثم 3 ثم 30 لا تمسح تعديلات المواضع الأعلى أثناء الكتابة */
  const effectivePlugs = b => (b.plugs || []).filter(n => n >= 1 && n <= (+b.cnt || 0));
  /* علامات البحر الفعلية بقدر عدده الحالي؛ النص المحفوظ لا يُمسح أثناء تعديل العدد */
  const effectiveSpanMarks = b => {
    try {
      const all = parseOutletMarks(b.marks || '');
      return Object.fromEntries(Object.entries(all).filter(([n]) => +n <= (+b.cnt || 0)));
    } catch (e) { return null; }
  };
  const effectivePlugPositions = b => {
    const marks = effectiveSpanMarks(b) || {};
    return [...new Set([...effectivePlugs(b),
      ...Object.keys(marks).filter(n => marks[n] === 'plug').map(Number)])].sort((a, c) => a - c);
  };
  const rewriteSpanMarks = (b, keep) => {
    try {
      const all = parseOutletMarks(b.marks || '');
      b.marks = formatOutletMarks(Object.fromEntries(
        Object.entries(all).filter(([n, mark]) => keep(+n, mark))));
    } catch (e) { /* نص غير مقروء يبقى لرسالة الخطأ، لا يُستبدل بصمت */ }
  };
  const distSlice = b => b.distances ? b.distances.slice(0, Math.max(0, +b.cnt || 0)) : null;
  function boxToSpan(b) {
    const opts = {};
    if (b.pipeId !== '' && b.pipeId != null) opts.pipeIdMm = b.pipeId;
    if (b.pipeC !== '' && b.pipeC != null) opts.pipeC = b.pipeC;
    if (String(b.cnt).trim() !== '' && +normalizeDigits(b.cnt) === 0) return [b.len, 0, opts];
    const plugs = effectivePlugs(b);
    if (plugs.length) opts.plugs = [...plugs].sort((a, c) => a - c);
    const marks = effectiveSpanMarks(b);
    if (marks == null) opts.marks = b.marks; /* خطأ الصيغة يظهر من normalizeSpan */
    else if (Object.keys(marks).length) opts.marks = formatOutletMarks(marks);
    if (b.offset !== '' && b.offset != null) opts.firstOffsetM = b.offset;
    if (b.unequal && b.distances) opts.distances = distSlice(b);
    return [b.len, b.cnt, opts];
  }
  function boxesFromSpans(spans) {
    return spans.map(span => {
      const { len, cnt, plugSet, firstOffsetM, distances, marks, marksText, pipeIdMm, pipeC } = normalizeSpan(span);
      return { len, cnt, plugs: [...plugSet].filter(n => marks[n] !== 'plug'),
        marks: marksText, unequal: !!distances,
        distances: distances ? [...distances] : null, distAuto: false,
        offset: firstOffsetM == null ? '' : firstOffsetM, elev: '',
        pipeId: pipeIdMm == null ? '' : pipeIdMm, pipeC: pipeC == null ? '' : pipeC };
    });
  }
  const distGridHTML = (b, i) => (distSlice(b) || []).map((d, k) =>
    `<div class="field"><label for="dist${i}-${k}">مسافة ${k + 1} (م)</label>
     <input id="dist${i}-${k}" type="text" inputmode="decimal" dir="ltr" autocomplete="off" data-number="decimal" min="0" step="any" value="${esc(d)}" data-dist="${k}"><p class="err" id="err-dist${i}-${k}" hidden></p></div>`).join('');
  const plugGridHTML = b => {
    const plugged = new Set(effectivePlugPositions(b));
    return Array.from({ length: Math.max(0, Math.min(400, +b.cnt || 0)) }, (_, k) =>
      `<button type="button" class="plug-btn${plugged.has(k + 1) ? ' plugged' : ''}" data-plug="${k + 1}" aria-pressed="${plugged.has(k + 1)}" title="موضع ${k + 1} داخل البحر${plugged.has(k + 1) ? ' مسدود' : ''}">${k + 1}</button>`).join('');
  };
  function distSumText(b) {
    const { sum, bad } = distSumInfo(b.len, b.cnt, b.distances);
    const showBad = bad && errorsVisibleFor('spans');
    return { bad: showBad, text: 'مجموع المسافات ' + sum.toFixed(2) + ' م من طول البحر ' +
      (+b.len || 0).toFixed(2) + ' م' + (showBad ? ' — يجب أن يتساويا.' : bad ? '.' : ' — متساويان.') };
  }
  /* سطر الجمع يتبع طول البحر وعدده الحاليين في كل تعديل، لا طولًا قديمًا */
  function updateDistSum(i, b) {
    const elSum = $('distSum' + i);
    if (!elSum || !b.unequal) return;
    const { bad, text } = distSumText(b);
    elSum.className = bad ? 'span-err' : 'note';
    elSum.textContent = text;
  }
  function bindDistInputs(box, i, b) {
    box.querySelectorAll('input[data-dist]').forEach(el => {
      el.addEventListener('blur', () => markTouched('spans'));
      el.addEventListener('input', () => {
      touchBoxes();
      b.distAuto = false;
      if (!b.distances) b.distances = [];
      b.distances[+el.dataset.dist] = el.value;
      updateDistSum(i, b);
      syncRecipe(); saveState(); scheduleRun();
      });
    });
  }
  function bindPlugButtons(box, i, b) {
    box.querySelectorAll('button[data-plug]').forEach(btn => btn.addEventListener('click', () => {
      touchBoxes();
      const n = +btn.dataset.plug;
      if (effectivePlugPositions(b).includes(n)) {
        b.plugs = (b.plugs || []).filter(x => x !== n);
        rewriteSpanMarks(b, pos => pos !== n);
      } else {
        rewriteSpanMarks(b, pos => pos !== n); /* سدّ الموضع يلغي pc/dual عليه */
        b.plugs = [...(b.plugs || []), n];
      }
      renderSpanBoxes(); syncRecipe(); saveState(); run(false);
    }));
  }
  /* إعادة رسم جزئية على input فورًا: حقول المسافات وشبكة المواضع واللابلات،
     دون إعادة بناء مربع البحر كله حتى لا يضيع تركيز حقل العدد أثناء الكتابة */
  function updateSpanDynamic(box, i, b) {
    const sp = $('spanSpacing' + i);
    if (sp) sp.textContent = b.cnt > 0 && b.len > 0 ? (b.len / b.cnt).toFixed(2) : '—';
    if (b.unequal) {
      const grid = box.querySelector('.dist-grid');
      if (grid) { grid.innerHTML = distGridHTML(b, i); bindDistInputs(box, i, b); }
      updateDistSum(i, b);
    }
    const plugGrid = box.querySelector('.plug-grid');
    if (plugGrid) { plugGrid.innerHTML = plugGridHTML(b); bindPlugButtons(box, i, b); }
    const eff = effectivePlugPositions(b);
    const summary = box.querySelector('.plug-summary');
    if (summary) summary.textContent = 'السدادات' + (eff.length ? ' — ' + eff.length + ' سدادة' : '') +
      ' — المس رقم الموضع لسدّه أو فتحه';
    const note = box.querySelector('.plug-note');
    if (note) note.textContent = eff.length
      ? eff.length + ' سدادة في هذا البحر، والرشاشات ' + (b.cnt - eff.length) + '.'
      : 'لا سدادات في هذا البحر.';
  }
  function renderSpanRuler() {
    const ruler = $('spanRuler'); if (!ruler) return;
    const total = spanBoxes.reduce((a, b) => a + (+b.len || 0), 0) || 1;
    ruler.innerHTML = spanBoxes.map((b, i) =>
      `<button type="button" data-ruler="${i}" class="${i === openSpan ? 'open' : ''}" style="flex-grow:${Math.max(1, (+b.len || 0) / total * 100)}" aria-label="افتح بحر ${i + 1} الذي يحمله برج ${i + 1}">بحر ${i + 1}<span class="tower-mark">▲ برج ${i + 1}</span>${(+b.len || 0).toFixed(1)} م</button>`).join('');
    ruler.querySelectorAll('button[data-ruler]').forEach(btn => btn.addEventListener('click', () => {
      openSpan = +btn.dataset.ruler; renderSpanBoxes();
      const box = $('spanBoxes').querySelector(`.span-box[data-span="${openSpan}"]`);
      if (box) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
  }
  function renderSpanBoxes() {
    if (openSpan >= spanBoxes.length) openSpan = Math.max(0, spanBoxes.length - 1);
    renderSpanRuler();
    $('spanBoxes').innerHTML = spanBoxes.map((b, i) => {
      const spacing = b.cnt > 0 ? b.len / b.cnt : 0;
      const eff = effectivePlugPositions(b);
      const sum = b.unequal && b.distances ? distSumText(b) : null;
      return `<div class="span-box${i === openSpan ? ' open' : ''}" data-span="${i}">
        <h3><span class="span-badge">بحر ${i + 1} (برج ${i + 1})</span> — البحر مسافة البرج</h3>
        <div class="span-grid">
          <div class="field"><label for="spanLen${i}">طول البحر (م) — مسافة البرج</label>
            <input id="spanLen${i}" type="text" inputmode="decimal" dir="ltr" autocomplete="off" data-number="decimal" min="0" step="any" value="${esc(b.len)}" data-k="len"><p class="err" id="err-spanLen${i}" hidden></p></div>
          <div class="field"><label for="spanCnt${i}">عدد البخاخات (مواضع أنبوب)</label>
            <input id="spanCnt${i}" type="text" inputmode="numeric" dir="ltr" autocomplete="off" data-number="integer" min="0" step="1" value="${esc(b.cnt)}" data-k="cnt"><p class="err" id="err-spanCnt${i}" hidden></p></div>
          <div class="field"><label>المسافة بين البخاخات (م)</label>
            <span class="span-spacing-auto" id="spanSpacing${i}">${spacing ? spacing.toFixed(2) : '—'}</span>
            <small>محسوبة تلقائيًا: الطول ÷ العدد.</small></div>
          <div class="field"><label for="spanElev${i}">سعة منسوب برج ${i + 1} المرجعية عند نهاية البحر (م نسبة للمركز)</label>
            <input id="spanElev${i}" type="text" inputmode="decimal" dir="ltr" autocomplete="off" data-number="decimal" data-allow-negative="1" step="any" value="${esc(b.elev == null ? '' : b.elev)}" data-k="elev" placeholder="0"><p class="err" id="err-spanElev${i}" hidden></p>
            <small>للبروفايل: موجب صعود للخارج، سالب نزول، والفارغ صفر.</small></div>
          <div class="field"><label for="spanOffset${i}">بعد أول رشاش عن بداية البحر (م، اختياري)</label>
            <input id="spanOffset${i}" type="text" inputmode="decimal" dir="ltr" autocomplete="off" data-number="decimal" min="0" step="any" value="${esc(b.offset)}" data-k="offset" placeholder="تلقائي"><p class="err" id="err-spanOffset${i}" hidden></p></div>
          <div class="field"><label for="spanPipeId${i}">قطر أنبوب البحر الداخلي (مم، اختياري)</label>
            <input id="spanPipeId${i}" type="text" inputmode="decimal" dir="ltr" autocomplete="off" data-number="decimal" min="0" step="any" value="${esc(b.pipeId == null ? '' : b.pipeId)}" data-k="pipeId" placeholder="العام"><p class="err" id="err-spanPipeId${i}" hidden></p>
            <small>الفارغ يرث القطر العام.</small></div>
          <div class="field"><label for="spanPipeC${i}">معامل C للبحر (اختياري)</label>
            <input id="spanPipeC${i}" type="text" inputmode="decimal" dir="ltr" autocomplete="off" data-number="decimal" min="80" max="160" step="any" value="${esc(b.pipeC == null ? '' : b.pipeC)}" data-k="pipeC" placeholder="العام"><p class="err" id="err-spanPipeC${i}" hidden></p>
            <small>بين 80 و160؛ الفارغ يرث العام.</small></div>
        </div>
        <div class="span-tools">
          <button type="button" class="ghost" data-act="unequal">${b.unequal ? 'مسافات متساوية' : 'مسافات غير متساوية'}</button>
          <button type="button" class="ghost" data-act="alt">سد بالتناوب</button>
          <button type="button" class="ghost" data-act="clearPlugs">إلغاء السدادات</button>
        </div>
        ${b.unequal ? `<div class="dist-grid">${distGridHTML(b, i)}</div>
          <p class="${sum.bad ? 'span-err' : 'note'}" id="distSum${i}">${sum.text}</p>` : ''}
        <div class="field"><label for="spanMarks${i}">علامات مخارج البحر (اختياري، أرقام داخل البحر)</label>
          <input id="spanMarks${i}" type="text" dir="ltr" autocomplete="off" value="${esc(b.marks || '')}" data-k="marks" placeholder="1-27:plug, 3:pc, 5:dual">
          <small>الترقيم يبدأ من أول مخرج في هذا البحر. مدى أو مفرد: plug سدادة، pc جزئي الدائرة، dual مزدوج.</small><p class="err" id="err-spanMarks${i}" hidden></p></div>
        <details class="plug-fold"${b.plugsOpen ? ' open' : ''}>
          <summary class="plug-summary">السدادات${eff.length ? ' — ' + eff.length + ' سدادة' : ''} — المس رقم الموضع لسدّه أو فتحه</summary>
          <div class="plug-grid">${plugGridHTML(b)}</div>
          <small class="plug-note">${eff.length ? eff.length + ' سدادة في هذا البحر، والرشاشات ' + (b.cnt - eff.length) + '.' : 'لا سدادات في هذا البحر.'}</small>
        </details>
      </div>`;
    }).join('');
    $('spanBoxes').querySelectorAll('.span-box').forEach(box => {
      const i = +box.dataset.span, b = spanBoxes[i];
      box.querySelectorAll('input[data-k]').forEach(el => {
        el.addEventListener('blur', () => markTouched('spans'));
        el.addEventListener('input', () => {
          touchBoxes();
          if (el.dataset.k === 'marks') {
            b.marks = el.value;
            updateSpanDynamic(box, i, b);
            syncRecipe(); saveState(); scheduleRun(); return;
          }
          const parsedBox = parseNumberInput(el.value, {
            integer: el.dataset.k === 'cnt', allowNegative: el.dataset.k === 'elev' });
          b[el.dataset.k] = parsedBox.error ? el.value : parsedBox.value;
          if (el.dataset.k === 'cnt' && Number.isInteger(b.cnt) && b.cnt >= 1 && b.unequal) {
            if (b.distAuto || !b.distances) {
              b.distances = autoDistances(+b.len || 0, b.cnt); b.distAuto = true;
            } else {
              /* مسافات يدوية: تُحفظ كما هي وتُستكمل الخانات الجديدة فقط */
              while (b.distances.length < b.cnt)
                b.distances.push(+( (+b.len || 0) / b.cnt ).toFixed(3));
            }
          }
          /* العدد والطول يعيدان رسم الحقول واللابل وسطر الجمع فورًا على input */
          updateSpanDynamic(box, i, b);
          syncRecipe(); saveState(); scheduleRun();
        });
      });
      bindDistInputs(box, i, b);
      box.querySelectorAll('button[data-act]').forEach(btn => btn.addEventListener('click', () => {
        touchBoxes();
        if (btn.dataset.act === 'unequal') {
          b.unequal = !b.unequal;
          if (b.unequal && (!b.distances || distSlice(b).length < b.cnt)) {
            b.distances = autoDistances(+b.len || 0, Math.max(1, b.cnt || 1)); b.distAuto = true;
          }
        } else if (btn.dataset.act === 'alt') {
          /* التناوب يضيف الزوجي إلى الموجودة ولا يستبدلها: plug القديمة
             كلها تبقى، وpc/dual تبقى على الفردي فقط لأن الزوجي صار مسدودًا */
          const alt = addAlternatePlugs(+b.cnt || 0, b.plugs, b.marks);
          b.plugs = alt.plugs; b.marks = alt.marks;
        } else if (btn.dataset.act === 'clearPlugs') {
          b.plugs = []; rewriteSpanMarks(b, (n, mark) => mark !== 'plug');
        }
        renderSpanBoxes(); syncRecipe(); saveState(); run(false);
      }));
      const fold = box.querySelector('.plug-fold');
      if (fold) fold.addEventListener('toggle', () => { b.plugsOpen = fold.open; });
      bindPlugButtons(box, i, b);
    });
  }
  function syncRecipe() {
    const { lines, errors } = recipeLines(spanBoxes.map(boxToSpan));
    if (errors.length) {
      /* لا تجميد صامت: النص القديم يبقى موسومًا أنه لا يعكس المربعات، وخطؤه ظاهر */
      recipeStaleError = 'الوصفة النصية لا تعكس مربعات البحور الآن (' + errors.join('؛ ') +
        '). النص الظاهر قديم، فأصلح المربعات حتى تتزامن، أو عدّل النص بنفسك قبل تطبيقه.';
    } else {
      $('spans').value = lines.join('\n');
      recipeRev = boxesRev; recipeStaleError = null; recipeEditedWhileStale = false;
    }
    recipeLive();
  }
  function recipeLive() {
    const live = $('recipeLive'), err = $('err-recipe');
    if (recipeStaleError && !recipeEditedWhileStale) {
      live.textContent = '';
      if (errorsVisibleFor('spans')) {
        err.textContent = recipeStaleError; err.hidden = false; $('spans').classList.add('bad');
      } else { err.textContent = ''; err.hidden = true; $('spans').classList.remove('bad'); }
      return null;
    }
    try {
      const spans = parseSpansText($('spans').value);
      const geo = positions(spans);
      live.textContent = 'التحليل: ' + spans.length + ' بحور بعدد الأبراج، الطول الكلي ' + geo.L.toFixed(1) +
        ' م، ' + geo.pipeOutlets + ' موضع أنبوب، ' + geo.sprinklerCount + ' رشاشًا.';
      err.hidden = true; $('spans').classList.remove('bad');
      return spans;
    } catch (e) {
      live.textContent = '';
      if (errorsVisibleFor('spans')) {
        err.textContent = e.message; err.hidden = false; $('spans').classList.add('bad');
      } else { err.textContent = ''; err.hidden = true; $('spans').classList.remove('bad'); }
      return null;
    }
  }
  /* 10) حفظ تلقائي ورابط تصميم بالوصفة في hash */
  const LS_KEY = 'pivot-nozzle-design-v2';
  const VIEWS_KEY = 'sayl-sheet-views-v1', RECORD_KEY = 'sayl-device-record-v1',
    DESIGNS_KEY = 'sayl-saved-designs-v1';
  let savedDesigns = [];
  try { savedDesigns = sanitizeSavedDesigns(JSON.parse(localStorage.getItem(DESIGNS_KEY) || '[]')); } catch (e) {}
  let selectedViews = [...DEFAULT_VIEWS];
  let sumAreaOptOut = false, filterLossOptOut = false, spanNozzlesOptOut = false;
  try { sumAreaOptOut = localStorage.getItem('sayl-sheet-sum-area-optout-v1') === '1';
    filterLossOptOut = localStorage.getItem('sayl-sheet-filter-loss-optout-v1') === '1';
    spanNozzlesOptOut = localStorage.getItem('sayl-sheet-span-nozzles-optout-v1') === '1'; } catch (e) {}
  let selectedResults = withDefaultResults(null, sumAreaOptOut, filterLossOptOut, spanNozzlesOptOut);
  try { const v = JSON.parse(localStorage.getItem('sayl-sheet-results-v1') || '{}');
    if (Array.isArray(v)) selectedResults = withDefaultResults(v, sumAreaOptOut, filterLossOptOut, spanNozzlesOptOut); } catch (e) {}
  try { const v = JSON.parse(localStorage.getItem(VIEWS_KEY) || '{}');
    if (Array.isArray(v) && v.length) selectedViews = v.filter(x => VIEW_DEFS.some(d => d.id === x)); } catch (e) {}
  if (!selectedViews.length) selectedViews = [...DEFAULT_VIEWS];
  let hasCalculated = false, editingInputs = false, technicianMode = false,
    calcAttempted = false;
  const touchedFields = new Set();
  const errorsVisibleFor = id => calcAttempted || touchedFields.has(id) || (/^(spanLen|spanCnt|spanOffset|spanMarks|dist\d+-)/.test(id) && touchedFields.has('spans'));
  let importedFromLink = false, transferredFrom = null, linkVersion = null, lastBlockers = [];
  let mobileStatusKind = 'ready', lastResultStatus = null;
  function renderMobileStatus(kind, text) {
    const el = $('mobileStatus'); if (!el) return;
    mobileStatusKind = kind;
    el.dataset.kind = kind;
    el.textContent = text;
    el.setAttribute('aria-label', text);
    const bar = $('mobileBar');
    if (bar && window.requestAnimationFrame) requestAnimationFrame(() => {
      document.documentElement.style.setProperty('--mobile-bar-h', bar.offsetHeight + 'px');
    });
  }
  let legacySpanRegulatorPending = false;
  const currentRegulatorPosition = () => legacySpanRegulatorPending
    ? LEGACY_SPAN_REGULATOR_POSITION
    : ($('regulatorPosition') ? $('regulatorPosition').value : 'none');
  function renderLegacyRegulatorNote() {
    const note = $('legacyRegulatorNote');
    if (note) { note.hidden = !legacySpanRegulatorPending;
      note.textContent = legacySpanRegulatorPending ? LEGACY_SPAN_REGULATOR_TEXT : ''; }
  }
  function deviceRecord() {
    try { return JSON.parse(localStorage.getItem(RECORD_KEY) || '{}'); } catch (e) { return null; }
  }
  function currentVersion() {
    const rec = deviceRecord();
    return linkVersion != null ? linkVersion : (rec ? rec.version : 1);
  }
  function renderDeviceRecord() {
    const box = $('deviceRecord'); if (!box) return;
    const rec = deviceRecord();
    const name = ($('metaDevice') && $('metaDevice').value.trim()) || (rec && rec.name) || 'بلا اسم/رقم';
    box.textContent = 'سجل الجهاز: ' + name + ' — إصدار ' + currentVersion() +
      (transferredFrom ? ' — منقول من جهاز: ' + transferredFrom : '') +
      (importedFromLink ? ' — رابط زميل: لا يكتب فوق سجلك المحلي' : '');
  }
  function persistSavedDesigns(list) {
    try { localStorage.setItem(DESIGNS_KEY, JSON.stringify(sanitizeSavedDesigns(list))); return true; }
    catch (e) { return false; }
  }
  function savedDesignMessage(text) {
    const el = $('savedDesignMsg'); if (el) el.textContent = text || '';
  }
  function renderSavedDesigns() {
    const box = $('savedDesignList'); if (!box) return;
    box.textContent = '';
    if (!savedDesigns.length) {
      const empty = document.createElement('p');
      empty.className = 'note'; empty.textContent = 'لا تصاميم محفوظة بعد.';
      box.appendChild(empty); return;
    }
    savedDesigns.forEach(design => {
      const row = document.createElement('div'); row.className = 'saved-design-row';
      const name = document.createElement('strong'); name.className = 'saved-design-name';
      const linked = window.SaylDevices && window.SaylDevices.load().devices
        .find(d => d.id === design.deviceId);
      name.textContent = design.name + (linked ? ' — جهاز: ' + linked.name : '');
      row.appendChild(name);
      [['load', 'تحميل'], ['rename', 'إعادة تسمية'], ['delete', 'حذف']].forEach(([action, label]) => {
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'ghost saved-design-btn';
        btn.dataset.designAction = action; btn.dataset.designId = design.id;
        btn.textContent = label; row.appendChild(btn);
      });
      box.appendChild(row);
    });
  }
  function setSavedDesigns(list, message) {
    const clean = sanitizeSavedDesigns(list);
    if (!persistSavedDesigns(clean)) {
      savedDesignMessage('تعذر الحفظ على الجهاز: التخزين ممتلئ أو محظور.');
      return false;
    }
    savedDesigns = clean; renderSavedDesigns();
    if (message) savedDesignMessage(message);
    return true;
  }
  /* حدث السجل = ضغطة «احسب»: تعديل محلي قبلها لا يغيّر السجل ولا الإصدار.
     رابط زميل لا يكتب فوق السجل أبدًا. */
  function recordEvent() {
    if (importedFromLink || technicianMode) { renderDeviceRecord(); return; }
    const st = stripProjectData(collectState(), true); delete st.views;
    const hash = stateHash(st), rec = deviceRecord();
    const name = ($('metaDevice') && $('metaDevice').value.trim()) || (rec && rec.name) || '';
    if (!rec) localStorage.setItem(RECORD_KEY, JSON.stringify(
      { name, version: 1, hash, origin: 'local', updatedAt: new Date().toISOString() }));
    else if (rec.hash !== hash) localStorage.setItem(RECORD_KEY, JSON.stringify(
      { ...rec, name, version: (rec.version || 1) + 1, hash, updatedAt: new Date().toISOString() }));
    else if (rec.name !== name) localStorage.setItem(RECORD_KEY, JSON.stringify({ ...rec, name }));
    renderDeviceRecord();
  }
  const FIELD_IDS = ['metaProject', 'metaClient', 'metaFarm', 'metaLocation', 'metaDevice', 'metaCrop', 'metaNotes', 'Q', 'IDmm', 'C', 'dropM', 'dropHoseIdMm', 'dropHoseLengthM', 'dropHoseC', 'dropFittingK',
    'baseP', 'endP', 'filterCleanLoss', 'filterDirtyLoss', 'endBasis', 'elevationMode', 'slopePct', 'marks', 'system', 'family', 'minSize', 'shape', 'roundingMode', 'cap14', 'regSet', 'regulatorPosition', 'regulatorModel', 'regFlowMin', 'regFlowMax', 'pipeH', 'clearance',
    'revH100', 'lastTowerR', 'maxTowerSpeed', 'soilInfiltration', 'wettedDiameter', 'sectorAngle', 'pcAngle', 'placeName', 'windFetchPeriodType', 'windSeasonStart', 'windSeasonEnd', 'windManual', 'windPeriodType', 'windPeriodDate',
    'windLat', 'windLon'];
  function collectState() {
    const selectedDevice = window.SaylDevices && window.SaylDevices.selected();
    const st = { units, spanBoxes, deviceId: selectedDevice ? selectedDevice.id : undefined,
      autosys: $('autosys').checked,
      allowHalfSizes: !!($('allowHalfSizes') && $('allowHalfSizes').checked),
      views: selectedViews, results: selectedResults, sumAreaOptOut, filterLossOptOut, spanNozzlesOptOut,
      filterLossEnabled: filterLossOn() };
    FIELD_IDS.forEach(id => {
      if (!$(id)) return;
      const el = $(id);
      if (el.dataset && el.dataset.number) {
        const parsed = parseNumberInput(el.value, { integer: el.dataset.number === 'integer',
          allowNegative: el.dataset.allowNegative === '1' });
        st[id] = parsed.error ? el.value : parsed.normalized;
      } else st[id] = el.value;
    });
    if (legacySpanRegulatorPending) st.regulatorPosition = LEGACY_SPAN_REGULATOR_POSITION;
    return st;
  }
  function applyState(rawState) {
    const st = sanitizeState(rawState);
    if (!Object.keys(st).length) return;
    if (Array.isArray(st.views) && st.views.length)
      selectedViews = st.views.filter(x => VIEW_DEFS.some(d => d.id === x));
    if (typeof st.sumAreaOptOut === 'boolean') sumAreaOptOut = st.sumAreaOptOut;
    if (typeof st.filterLossOptOut === 'boolean') filterLossOptOut = st.filterLossOptOut;
    if (typeof st.spanNozzlesOptOut === 'boolean') spanNozzlesOptOut = st.spanNozzlesOptOut;
    if (Array.isArray(st.results))
      selectedResults = st.tech ? st.results : withDefaultResults(st.results, sumAreaOptOut, filterLossOptOut, spanNozzlesOptOut);
    if (st.tech) { technicianMode = true; selectedViews = ['install']; }
    if (Array.isArray(st.savedDesigns) && st.savedDesigns.length && !st.tech) {
      const merged = mergeSavedDesigns(savedDesigns, st.savedDesigns, { preserveExisting: true });
      if (JSON.stringify(merged) !== JSON.stringify(savedDesigns)) {
        savedDesigns = merged; persistSavedDesigns(savedDesigns); renderSavedDesigns();
      }
    }
    if (st.transferredFrom) transferredFrom = st.transferredFrom;
    if (st.version != null) linkVersion = st.version;
    if (st.units && st.units !== units) { units = st.units; }
    FIELD_IDS.forEach(id => {
      if (st[id] != null && $(id)) $(id).value = st[id];
    });
    if (!VISIBLE_FAMILIES.some(f => f.id === famSel.value)) famSel.value = 'senninger.super_spray';
    if (st.cap14 == null && $('cap14')) $('cap14').value = ''; /* غياب الحد = مقفول افتراضيًا */
    ['dropHoseIdMm','dropHoseLengthM','dropHoseC','dropFittingK'].forEach(id => {
      if (st[id] == null && $(id)) $(id).value = ''; /* حالة أقدم: فقد الخرطوم غير محسوب */ });
    ['maxTowerSpeed','soilInfiltration','wettedDiameter'].forEach(id => {
      if (st[id] == null && $(id)) $(id).value = ''; /* حالة أقدم: السرعة/الشدة غير مفحوصة */ });
    ['filterCleanLoss','filterDirtyLoss'].forEach(id => {
      if (st[id] == null && $(id)) $(id).value = ''; /* حالة أقدم: سيناريو المرشح مغلق وفارغ */ });
    if ($('filterLossEnabled')) $('filterLossEnabled').checked = !!st.filterLossEnabled;
    if (st.elevationMode == null && $('elevationMode')) $('elevationMode').value = 'flat';
    if (st.slopePct == null && $('slopePct')) $('slopePct').value = '';
    legacySpanRegulatorPending = st.regulatorPosition === LEGACY_SPAN_REGULATOR_POSITION;
    if ($('regulatorPosition')) {
      if (legacySpanRegulatorPending) $('regulatorPosition').value = '';
      else if (st.regulatorPosition == null)
        $('regulatorPosition').value = st.regSet ? 'outlet' : 'none';
    }
    renderLegacyRegulatorNote();
    if (st.autosys != null) $('autosys').checked = !!st.autosys;
    if ($('allowHalfSizes')) $('allowHalfSizes').checked = !!st.allowHalfSizes; /* غيابها في حالة أقدم = مطفأة */
    /* حالة محفوظة/منقولة: العائلة هي نوع الرشاش الصريح، فيتبعها النظام بلا تحويل أصغر مقاس */
    syncSprinklerSelection('family', false);
    if (Array.isArray(st.spanBoxes) && st.spanBoxes.length) {
      spanBoxes = st.spanBoxes;
      spanBoxes.forEach(b => {
        if (b.unequal && b.distAuto == null && b.distances && b.distances.length)
          b.distAuto = Math.max(...b.distances) - Math.min(...b.distances) <= 0.0011;
      });
    }
    else if (st.recipe) { try { spanBoxes = boxesFromSpans(parseSpansText(st.recipe)); } catch (e) { /* وصفة تالفة تُتجاهل */ } }
    /* رابط/تصميم محفوظ أقدم من نسبة التشكيل: الافتراضي 0،
       لا قيمة متروكة من الصفحة الحالية. */
    if (st.shape == null && $('shape')) $('shape').value = '0';
    applyUnitLabels(); renderSpanBoxes(); syncRecipe();
  }
  function saveState() {
    if (!importedFromLink && !technicianMode)
      try { localStorage.setItem(LS_KEY, JSON.stringify(collectState())); } catch (e) { /* تخزين ممتلئ أو محظور */ }
  }
  function loadState() {
    if (location.hash.startsWith('#d=')) {
      try {
        const json = decodeURIComponent(escape(atob(location.hash.slice(3).replace(/-/g, '+').replace(/_/g, '/'))));
        importedFromLink = true; applyState(JSON.parse(json)); return;
      } catch (e) { /* رابط تالف: نكمل بالحفظ المحلي */ }
    }
    try { applyState(JSON.parse(localStorage.getItem(LS_KEY) || '{}')); } catch (e) { /* لا حفظ */ }
  }
  function designLink(opts = {}) {
    const includeProject = opts.includeProject != null ? opts.includeProject
      : !!($('includeProjectData') && $('includeProjectData').checked);
    let st = stripProjectData(collectState(), includeProject);
    st.views = opts.tech ? ['install'] : selectedViews;
    st.results = opts.tech ? ['installSheet'] : selectedResults;
    if (opts.tech) st.tech = 1;
    else if (savedDesigns.length) st.savedDesigns = savedDesignsForShare(savedDesigns, includeProject);
    const rec = deviceRecord();
    st.version = currentVersion();
    if (rec && rec.name) st.transferredFrom = rec.name;
    /* الوصفة في الرابط من المربعات الحالية فقط؛ إن لم تتزامن تُحذف ويبقى spanBoxes هو المرجع */
    try { st.recipe = spansToRecipe(spanBoxes.map(boxToSpan)); }
    catch (e) { delete st.recipe; }
    const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(st))))
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return location.origin + location.pathname.replace(/(?:report|index)\.html$/, 'sheet.html').replace(/\/$/, '/sheet.html') + '#d=' + b64;
  }

  /* 2+3) أخطاء تحت الحقل وإطار أحمر وبانر وإخفاء لوحات فارغة وتمرير وتركيز */
  const RESULT_PANELS = ['summary'];
  function setFieldError(id, msg) {
    const err = $('err-' + id), el = $(id);
    if (err) { err.textContent = msg || ''; err.hidden = !msg; }
    if (el) {
      el.classList.toggle('bad', !!msg);
      if (msg) el.setAttribute('aria-invalid', 'true');
      else el.removeAttribute('aria-invalid');
    }
  }
  function inputErrorText(id, msg) {
    const spanField = /^(spanLen|spanCnt|spanOffset|spanMarks|spanElev|spanPipeId|spanPipeC)(\d+)$/.exec(id);
    const distField = /^dist(\d+)-(\d+)$/.exec(id);
    if (spanField) return 'خطأ: بحر ' + (+spanField[2] + 1) + ' — ' + msg;
    if (distField) return 'خطأ: بحر ' + (+distField[1] + 1) + ' — مسافة ' +
      (+distField[2] + 1) + ': ' + msg;
    if (id === 'spans') return 'خطأ: بحور الجهاز — ' + msg;
    const label = document.querySelector('label[for="' + id + '"]');
    const labelText = label ? label.textContent.replace(/\s+/g, ' ').trim()
      .replace(/\s*\([^)]*\)\s*$/, '') : '';
    return 'خطأ: ' + (labelText && !msg.includes(labelText) ? labelText + ' — ' : '') + msg;
  }
  function orderedErrorIds(errors) {
    return Object.keys(errors).sort((a, b) => {
      const ea = $(a), eb = $(b);
      if (!ea && !eb) return 0;
      if (!ea) return 1;
      if (!eb) return -1;
      const pos = ea.compareDocumentPosition(eb);
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
      if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1;
      return 0;
    });
  }
  function revealErrorField(id) {
    const spanField = /^(?:spanLen|spanCnt|spanOffset|spanMarks|spanElev|spanPipeId|spanPipeC)(\d+)$/.exec(id);
    const distField = /^dist(\d+)-\d+$/.exec(id);
    const spanIndex = spanField ? +spanField[1] : distField ? +distField[1] : null;
    if (spanIndex != null && spanIndex !== openSpan) {
      openSpan = spanIndex;
      renderSpanBoxes();
    }
    const panel = $('inputsPanel'), line = $('inputsLine');
    if (panel && panel.hidden) {
      panel.hidden = false;
      if (line) line.hidden = true;
      editingInputs = true;
    }
    const el = $(id);
    if (el) {
      let parent = el.parentElement;
      while (parent) {
        if (parent.tagName === 'DETAILS') parent.open = true;
        parent = parent.parentElement;
      }
    }
    return el;
  }
  /* رسائل الخطأ لا تظهر عند الفتح الأول: بعد أول محاولة حساب تظهر كلها،
     وقبلها لا يظهر إلا خطأ حقل غادره المستخدم بنفسه (touched). */
  function showErrors(errors, focusFirst, forceFresh = false) {
    const visible = {};
    Object.entries(errors).forEach(([id, msg]) => {
      if (errorsVisibleFor(id)) visible[id] = msg;
    });
    const orderedVisibleIds = orderedErrorIds(visible);
    const firstId = orderedVisibleIds[0];
    if (focusFirst && firstId) revealErrorField(firstId);
    const errorIds = ['Q', 'IDmm', 'C', 'dropM', 'dropHoseIdMm', 'dropHoseLengthM', 'dropHoseC', 'dropFittingK', 'baseP', 'endP', 'filterCleanLoss', 'filterDirtyLoss', 'slopePct', 'minSize', 'shape', 'cap14', 'regSet', 'regFlowMin', 'regFlowMax', 'regulatorPosition', 'regulatorModel',
      'pipeH', 'clearance', 'windManual', 'revH100', 'lastTowerR', 'maxTowerSpeed', 'soilInfiltration', 'wettedDiameter',
      'sectorAngle', 'pcAngle', 'marks', 'spans'];
    spanBoxes.forEach((b, i) => {
      errorIds.push('spanLen' + i, 'spanCnt' + i, 'spanOffset' + i, 'spanMarks' + i, 'spanElev' + i, 'spanPipeId' + i, 'spanPipeC' + i);
      (distSlice(b) || []).forEach((d, k) => errorIds.push('dist' + i + '-' + k));
    });
    errorIds.forEach(id => setFieldError(id, visible[id] || ''));
    const msgs = Object.values(errors);
    const banner = $('errorBanner');
    if (firstId) renderMobileStatus('error', inputErrorText(firstId, visible[firstId]));
    if (msgs.length && calcAttempted) {
      banner.innerHTML = 'راجع المدخلات: ' +
        orderedVisibleIds.map(id => esc(inputErrorText(id, visible[id]).replace(/^خطأ: /, ''))).join(' ');
      banner.hidden = false;
      document.querySelectorAll('[data-view]').forEach(p => { p.hidden = true; });
      /* الملخص السابق يبقى ظاهرًا موسومًا قديمًا، لا يختفي ولا يُقرأ كحالي */
      $('summary').hidden = !$('summary').innerHTML.trim();
      markStale(); stampPrintStale();
      if (focusFirst && firstId) {
        const el = revealErrorField(firstId) || $('spanBoxes');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (el.focus) el.focus({ preventScroll: true });
        }
      }
    } else if (msgs.length) {
      /* قبل أول حساب: إطار/رسالة الحقل المغادَر فقط، بلا بانر ولا إخفاء لوحات */
      banner.hidden = true;
      markStale(); stampPrintStale();
      if (!firstId) renderMobileStatus('ready', 'جاهز');
    } else {
      banner.hidden = true;
      if (!editingInputs || forceFresh) { applyViews(); clearStale(); }
      if (editingInputs && hasCalculated && !forceFresh)
        renderMobileStatus('stale', 'غير محدثة — اضغط «احسب»');
      else if (lastResultStatus)
        renderMobileStatus(lastResultStatus.kind, lastResultStatus.text);
      else renderMobileStatus('ready', 'جاهز');
    }
    return msgs.length === 0;
  }
  function markTouched(id) {
    touchedFields.add(id);
    const { errors } = collectErrors();
    showErrors(errors, false);
    recipeLive();
    if (id === 'spans') spanBoxes.forEach((b, i) => updateDistSum(i, b));
  }

  /* النتائج القديمة تُعتّم وتُوسم حتى تصل إعادة الحساب، فلا تُقرأ كأنها للمدخلات الحالية */
  let runTimer = null;
  function markStale() {
    document.querySelectorAll('[data-view]')
      .forEach(p => p.classList.add('stale'));
    const sum = $('summary');
    if (sum.innerHTML.trim() && !sum.querySelector('.stale-badge')) {
      const badge = document.createElement('p');
      badge.className = 'stale-badge';
      badge.textContent = 'غير محدثة — عدّلت المدخلات، اضغط «احسب» لتحديث النتائج.';
      sum.prepend(badge);
    }
  }
  function stampPrintStale() {
    const neo = $('neoPrint');
    if (neo && neo.innerHTML.trim() && !neo.querySelector('.neo-stale')) {
      const stamp = document.createElement('section');
      stamp.className = 'neo-page neo-stale';
      stamp.innerHTML = '<p class="neo-warn"><b>قديم — غير محدث:</b> المدخلات الحالية بها خطأ أو عُدّلت بعد هذا التصميم، فلا يُستخدم للشراء أو التركيب حتى إعادة الحساب بنجاح.</p>';
      neo.prepend(stamp);
    }
    const head = $('partialPrintHead');
    if (head && !head.querySelector('.stale-print-stamp')) {
      const p = document.createElement('p');
      p.className = 'stale-print-stamp';
      p.innerHTML = '<b>قديم — غير محدث:</b> لا يُستخدم للشراء أو التركيب حتى إعادة الحساب بنجاح.';
      head.prepend(p);
    }
  }
  function clearStale() {
    document.querySelectorAll('.stale').forEach(p => p.classList.remove('stale'));
    document.querySelectorAll('.stale-badge').forEach(x => x.remove());
  }
  function scheduleRun() {
    markStale();
    if (hasCalculated && mobileStatusKind !== 'error')
      renderMobileStatus('stale', 'غير محدثة — اضغط «احسب»');
    clearTimeout(runTimer);
    runTimer = setTimeout(() => run(false), 600);
  }
  const WARN_DECISIVE = {
    FAMILY_NOT_DESIGNABLE: 'جدول أداء منشور صالح من مصنّع العائلة نفسها',
    END_OF_SYSTEM_DEVICE: 'جداول المصنّع المرتبطة لاختيار فوهة الطرف بالمليمتر (KPW في Rif. 597، وTwin Max في Rif. 622/623)',
    BASE_PRESSURE_HIGH: 'قياس الضغط عند أول الخط والتصرف الفعلي أثناء التشغيل',
    PIPE_VELOCITY_HIGH: 'قياس القطر الداخلي الفعلي والتصرف أثناء التشغيل وحد سرعة شركة الأنبوب/التصميم',
    TOWER_SPEED_HIGH: 'زمن لفة مقاس عند مؤقت معروف وحد سرعة شركة الجهاز/العجلات',
    APPLICATION_INTENSITY_HIGH: 'قطر ابتلال موثّق لآخر رشاش عند ضغطه وارتفاعه ورشح تربة مقاس/موثّق',
    APPLICATION_INTENSITY_UNCHECKED: 'قطر ابتلال آخر رشاش من وثيقة المصنّع أو قياس عينة',
    DRY_SPAN_RENORMALIZED: 'مراجعة علامات السد الكامل والتصرف الكلي المقصود قبل الاعتماد',
    EDGE_PLUGS_UNIRRIGATED: 'مراجعة علامات السد في أول الجهاز وطرفه والتصرف الكلي المقصود قبل الاعتماد',
    FORCED_MIN_SIZE: 'مراجعة أصغر مقاس بداية المختار وأدنى مقاس موجود للعائلة وسد/تباعد المواضع الأولى قبل الاعتماد أو طلب قطع الغيار',
    FIRST_OUTLET_DEVIATION_HIGH: 'مراجعة سد أول موضع/المواضع الأولى أو خفض أصغر مقاس بداية إن وُجد مقاس منشور أصغر أو تغيير العائلة، لأن أصغر مقاس متاح يسلّم أكثر من مطلوب أول مخرج شغال',
    DROP_HOSE_LOSS: 'قياس القطر الداخلي الفعلي لخرطوم الدروب وطوله ومعامل وصلته، أو ضغط الفوهة أثناء التشغيل',
    FILTER_LOSS_FOULING: 'قياس فقد المرشح نظيفًا ومتسخًا عند التصرف نفسه وضغط أول الخط أثناء التشغيل، وحد صيانة موديل المرشح من وثيقته',
    FILTER_LOSS_NO_EFFECT: 'قياس فقد المرشح نظيفًا ومتسخًا عند التصرف نفسه',
    FILTER_LOSS_TOO_HIGH: 'قياس فقد المرشح وضغط المصدر قبل المرشح وضغط أول الخط أثناء التشغيل',
    FAMILY_SPACING_UNCHECKED: 'وثيقة العائلة لحد التباعد وقياس التباعد الفعلي وارتفاع الفوهة عن المحصول',
    FAMILY_SPACING: 'وثيقة المصنّع لحد تباعد العائلة وقياس التباعد الفعلي',
    COUNT_OVER_14: 'مراجعة توزيع المقاسات على بحور الجهاز الفعلية',
    FAMILY_PRESSURE: 'قياس ضغط الفوهة عند أول وآخر مخرج أثناء التشغيل',
    FAMILY_SIZE: 'وثيقة المصنّع لمدى مقاسات العائلة',
    DIAMETER_NULL: 'وثيقة المصنّع لقطر الابتلال أو قياس عينة',
    REGULATOR_STARVED: 'قياس ضغط دخول المنظم عند المخارج الجائعة أثناء التشغيل',
    REGULATOR_SHORTFALL: 'قياس التصرف وضغط دخول المنظم أثناء التشغيل ومراجعة الضبط والضغط عند أول الخط',
    REGULATOR_MARGIN: 'قياس ضغط دخول المنظم عند آخر مخرج أثناء التشغيل',
    REGULATOR_FLOW_RANGE: 'التحقق من موديل المنظم الفعلي ومدى تصرفه المنشور قبل الشراء',
    REGULATOR_FLOW_UNCHECKED: 'اختيار موديل المنظم الفعلي أو مداه من وثيقته',
    STRUCTURE_UNVERIFIED_PURCHASE_BLOCKED: 'إثبات بنية البحر وعدد مواضعه من الملف أو الميدان',
    ELEVATION_PROFILE: 'مسح مناسيب الأرض في أكثر من اتجاه وقياس ضغط أول الخط والطرف أثناء اللفة',
    ELEVATION_NO_REGULATOR_BLOCKED: 'اختيار منظم كل مخرج واجتياز هامش دخوله عند أسوأ سمت، أو إثبات استواء الأرض بمسح مناسيب' };

  function forcedViews() {
    const set = new Set(selectedViews);
    lastBlockers.forEach(w => set.add(warningTarget(w, last).view));
    if (technicianMode) return new Set(['install']);
    return set;
  }
  function applyViews() {
    /* صنف الحالة يطابق hasCalculated دائمًا: يُزال بعد الحساب ولا يبقى عالقًا */
    document.body.classList.toggle('not-calculated', !hasCalculated);
    const show = forcedViews();
    const forcedResults = new Set(lastBlockers.map(w =>
      ({ install: 'installSheet', materials: 'materialsList', hydraulics: 'spanTable', spanNozzles: 'spanNozzlesList' })
        [warningTarget(w, last).view]).filter(Boolean));
    document.querySelectorAll('[data-result]').forEach(el => {
      el.hidden = !(selectedResults.includes(el.dataset.result) ||
        forcedResults.has(el.dataset.result) || technicianMode);
    });
    document.querySelectorAll('[data-view]').forEach(el => {
      const subs = el.querySelectorAll('[data-result]');
      const anySub = !subs.length || [...subs].some(x => !x.hidden) ||
        el.dataset.result && !el.hidden;
      el.hidden = !(hasCalculated && show.has(el.dataset.view) && anySub);
    });
    const al = document.querySelector('.assumptions-link');
    if (al) al.hidden = !hasCalculated || technicianMode;
    renderViewLine();
  }
  function renderViewBoxes() {
    const box = $('viewBoxes'); if (!box) return;
    box.innerHTML = VIEW_DEFS.map(v =>
      '<div class="view-group"><label class="view-box"><input type="checkbox" data-view-box="' + v.id + '"' +
      (selectedViews.includes(v.id) ? ' checked' : '') + '> ' + v.label + '</label>' +
      RESULT_DEFS.filter(r => r.view === v.id).map(r =>
        '<label class="result-box"><input type="checkbox" data-result-box="' + r.id + '"' +
        (selectedResults.includes(r.id) ? ' checked' : '') + '> ' + r.label + '</label>').join('') +
      '</div>').join('');
    box.querySelectorAll('[data-result-box]').forEach(cb => cb.addEventListener('change', () => {
      selectedResults = [...box.querySelectorAll('[data-result-box]:checked')].map(x => x.dataset.resultBox);
      sumAreaOptOut = !selectedResults.includes('sumArea');
      filterLossOptOut = !selectedResults.includes('sumFilterLoss');
      spanNozzlesOptOut = !selectedResults.includes('spanNozzlesList');
      try { localStorage.setItem('sayl-sheet-results-v1', JSON.stringify(selectedResults));
        localStorage.setItem('sayl-sheet-sum-area-optout-v1', sumAreaOptOut ? '1' : '0');
        localStorage.setItem('sayl-sheet-filter-loss-optout-v1', filterLossOptOut ? '1' : '0');
        localStorage.setItem('sayl-sheet-span-nozzles-optout-v1', spanNozzlesOptOut ? '1' : '0'); } catch (e) {}
      saveState(); applyViews();
    }));
    box.querySelectorAll('[data-view-box]').forEach(cb => cb.addEventListener('change', () => {
      selectedViews = [...box.querySelectorAll('[data-view-box]:checked')].map(x => x.dataset.viewBox);
      if (!selectedViews.length) selectedViews = ['summary'];
      try { localStorage.setItem(VIEWS_KEY, JSON.stringify(selectedViews)); } catch (e) {}
      applyViews();
    }));
  }
  function renderViewLine() {
    const line = $('viewLine'); if (!line) return;
    const names = VIEW_DEFS.filter(v => forcedViews().has(v.id)).map(v => v.label).join('، ');
    line.innerHTML = '';
    const span = document.createElement('span');
    span.textContent = 'بتعرض: ' + names + ' · ';
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'ghost'; btn.id = 'changeViews'; btn.textContent = 'تغيير';
    btn.addEventListener('click', () => {
      if ($('viewPanel')) { $('viewPanel').hidden = false; $('viewPanel').open = true; }
      line.hidden = true; renderViewBoxes();
    });
    line.append(span, btn);
  }

  /* بطاقة سيناريو فقد المرشح: مستقلة قابلة للاختيار، تظهر عند التفعيل
     فقط، وكل الضغوط بقيمها الفعلية psi وbar لا بالنسب وحدها. */
  function filterLossCardHTML(r, press, flow) {
    const fl = r && r.filterLoss;
    if (!fl) return '';
    const both = psi => f2(psi) + ' psi (' + f2(psi * PSI_TO_BAR) + ' bar)';
    if (fl.unavailable) return '<section class="card filter-loss-card" data-result="sumFilterLoss">' +
      '<h3>سيناريو فقد المرشح المتسخ</h3><p class="note">غير قابل للحل بهذه القيم: ' +
      'الفقد المتسخ يستهلك ضغط المصدر المستنتج كله تقريبًا، فلا أرقام سيناريو وخط الأساس كما هو.</p></section>';
    let marginHTML = '';
    if (fl.regulatorPosition === 'outlet') {
      const bySpan = {};
      fl.marginUnits.forEach(u => {
        if (!bySpan[u.span]) bySpan[u.span] = [];
        bySpan[u.span].push(u);
      });
      marginHTML = '<div class="tablewrap"><table><thead><tr><th>البحر</th>' +
        '<th>أصغر هامش قبل psi</th><th>أصغر هامش بعد psi</th>' +
        '<th>مخارج جائعة</th></tr></thead><tbody>' +
        Object.entries(bySpan).map(([span, us]) => '<tr><td>بحر ' + span +
          '</td><td>' + f2(Math.min(...us.map(u => u.marginBeforePsi))) +
          '</td><td>' + f2(Math.min(...us.map(u => u.marginAfterPsi))) +
          '</td><td>' + us.filter(u => u.starving).length + '</td></tr>').join('') +
        '</tbody></table></div>' +
        (fl.starving && fl.starving.units.length
          ? '<details><summary>المخارج الجائعة (' + fl.starving.units.length +
            ')</summary><div class="tablewrap"><table><thead><tr><th>المخرج</th>' +
            '<th>البحر</th><th>البعد م</th><th>الهامش قبل psi</th>' +
            '<th>الهامش بعد psi</th></tr></thead><tbody>' +
            fl.starving.units.map(u => '<tr><td>' + u.outlet + '</td><td>' +
              u.span + '</td><td>' + f2(u.distanceM) + '</td><td>' +
              f2(u.marginBeforePsi) + '</td><td>' + f2(u.marginAfterPsi) +
              '</td></tr>').join('') + '</tbody></table></div></details>' : '');
    }
    return '<section class="card filter-loss-card" data-result="sumFilterLoss">' +
      '<h3>سيناريو فقد المرشح المتسخ — لا أساس تصميم</h3>' +
      '<p class="note">فقد نظيف ' + both(fl.cleanPsi) + ' ومتسخ ' +
      both(fl.dirtyPsi) + ' عند تصرف خط الأساس ' + flow(fl.baselineFlowGpm) +
      ' (' + f2(fl.baselineFlowGpm, 1) + ' GPM)، أي ΔL=' + both(fl.deltaPsi) +
      ' = ' + f2(fl.deltaPctOfRefNozzle, 1) +
      '% من ضغط فوهة آخر مخرج شغال المرجعي ' + both(fl.refNozzlePsi) +
      ' (مخرج ' + fl.refOutlet + ').</p>' +
      '<p class="note">الفقد المتسخ الفعلي عند التصرف المحلول ' +
      both(fl.actualDirtyLossPsi) + '، وإزاحة ضغط أول الخط الفعلية ' +
      both(fl.actualLineShiftPsi) + ' (من ' + both(fl.lineBeforePsi) +
      ' إلى ' + both(fl.lineAfterPsi) + ')، لا ΔL نفسها.</p>' +
      '<p class="note">آخر مخرج شغال (مخرج ' + fl.refOutlet +
      '): ضغط أنبوب فعلي من ' + both(fl.lastPipeBeforePsi) + ' إلى ' +
      both(fl.lastPipeAfterPsi) + '، وضغط فوهة فعلي من ' +
      both(fl.lastNozzleBeforePsi) + ' إلى ' + both(fl.lastNozzleAfterPsi) +
      (fl.regulatorPosition === 'none'
        ? '، وتصرف آخر فوهة ' + f2(fl.lastFlowPct, 1) + '% من خط أساسها' : '') +
      '.</p>' + marginHTML +
      '<p class="note"><b>' + esc(fl.summaryLine) + '</b></p>' +
      '<p class="note">تصرف الماكينة الكلي من ' + flow(fl.baselineFlowGpm) +
      ' إلى ' + flow(fl.scenarioFlowGpm) + ' (' + f2(fl.scenarioFlowPct, 1) +
      '% من خط الأساس). افتراض: ضغط المصدر قبل المرشح ثابت، والمرشح ' +
      'مقاومة تربيعية، والسيناريو لا يغيّر المقاسات.</p></section>';
  }
  function basisLineText(input, r) {
    const f = r && r.family;
    return 'الأساس: ' + (input.baseP != null
      ? 'الضغط المدخل عند أول الخط، وضغط النهاية ناتج محسوب'
      : 'تحذير: خانة الضغط عند أول الخط فارغة، فالمقاسات مبنية على قيمة محسوبة للضغط عند أول الخط من ضغط نهاية ' +
        (input.endBasis === 'pipe' ? 'أنبوب عند آخر مخرج' : 'فوهة آخر مخرج') +
        '، وليس على الضغط المدخل عند أول الخط حقيقي') +
      ' — نظام مقاس n/' + (r ? r.system.denominator : '') +
      (f ? ' — ' + f.brand + ' ' + f.name : '') +
      (r && r.warnings.some(w => ASSUMPTION_CODES.includes(w.code))
        ? ' — افتراض معلن: قطر الابتلال غير منشور لهذه العائلة فلا يُحسب ولا تُعرض شدة لحظية' : '') +
      ' — تقريب المقاس: ' + (r && r.roundingMode === 'nearest' ? 'أقرب مقاس' : 'لأعلى بحد تصرف 97%') +
      (r && r.allowHalfSizes ? ' — أنصاف مقاسات مفعّلة بخطوات 0.5' : ' — مقاسات كاملة بلا أنصاف') +
      (r ? (r.cap14 == null ? ' — حد عدد القطع لكل مقاس مقفول' :
        ' — حد عدد القطع لكل مقاس ' + r.cap14 + '، الزيادة لفوق فقط وبالتسلسل، منقول ' + r.capAdjustedCount + ' مخرجًا معلَّمًا') : '') +
      (r ? ' — تشكيل خطي ' + r.shapePct + '% من المركز للطرف مع إعادة التطبيع على التصرف الكلي' : '') +
      (r ? ' — أنبوب: ' + (r.pipeVaries
        ? 'قطر/C لكل بحر (' + r.spanPipeSpecs.map(x => x.span + ':' + x.idMm + 'مم/C' + x.C).join('، ') +
          ')، والفارغ يرث العام ' + r.IDmm + ' مم/C=' + r.C
        : 'قطر عام ' + r.IDmm + ' مم وC=' + r.C + ' لكل البحور') : '') +
      (r ? ' — منسوب الأرض: ' + (r.elevationMode === 'flat' ? 'مستوٍ (صفر لكل الأبراج)'
        : r.elevationMode === 'slope' ? 'انحدار منتظم ' + r.slopePct + '% سعة مرجعية دوارة'
        : 'بروفايل مناسيب أبراج نسبة للمركز ' + r.towerElevationsM.map(v => v.toFixed(2)).join('، ') + ' م') : '') +
      (r ? ' — خرطوم الدروب: ' + (r.dropHose.enabled
        ? 'فقد محسوب قطر داخلي ' + r.dropHose.idMm + ' مم وطول ' + r.dropHose.lengthM +
          ' م وC=' + r.dropHose.C + ' وK=' + r.dropHose.fittingK
        : 'فقد غير محسوب لفراغ قطر الخرطوم الداخلي') : '') +
      (r ? ' — سيناريو فقد المرشح: ' + (r.filterLoss
        ? 'مفعّل، مقاومة تربيعية متسقة بضغط مصدر ثابت وبلا تغيير مقاسات'
        : 'مغلق') : '') +
      (r ? ' — المنظم: ' + (r.legacySpanRegulator ? 'حالة قديمة محجوبة بمانع — اختر بلا منظم أو كل مخرج وأعد الحساب'
        : r.regulatorPosition === 'outlet' ? 'على كل مخرج' : 'بلا منظم') : '') +
      (r && r.unirrigatedAreaM2 > 0.01 ? ' — البحر الفارغ/المسدد كليًا وتشغيل مسدود طرف بحر غير مروية ومستبعدة من التوزيع والمساحة المروية' : '') +
      ' — الوحدات: ' + (units === 'metric' ? 'متري (م³/ساعة وبار)' : 'GPM / psi') +
      ' — إصدار ' + currentVersion();
  }
  function jumpToResult(view, targetId) {
    const resultByView = { spanNozzles: 'spanNozzlesList', materials: 'materialsList',
      install: 'installSheet' };
    if (view && view !== 'warnings' && !selectedViews.includes(view)) {
      selectedViews.push(view);
      try { localStorage.setItem(VIEWS_KEY, JSON.stringify(selectedViews)); } catch (e) {}
    }
    const resultId = resultByView[view];
    if (resultId && !selectedResults.includes(resultId)) {
      selectedResults.push(resultId);
      try { localStorage.setItem('sayl-sheet-results-v1', JSON.stringify(selectedResults)); } catch (e) {}
    }
    if (view === 'summary' && !selectedResults.some(id =>
        RESULT_DEFS.some(d => d.id === id && d.view === 'summary'))) {
      selectedResults.push('sumForward');
      try { localStorage.setItem('sayl-sheet-results-v1', JSON.stringify(selectedResults)); } catch (e) {}
    }
    applyViews();
    const target = $(targetId);
    if (!target) return false;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    target.classList.add('warn-flash');
    setTimeout(() => target.classList.remove('warn-flash'), 2000);
    return true;
  }
  function renderInstallJump(r, outputBlocked) {
    const box = $('installJump'), spans = $('installJumpSpans'), input = $('installJumpOutlet');
    if (!box || !spans) return;
    const blocked = !!(outputBlocked && outputBlocked.length);
    box.hidden = blocked || !r || !r.rows || !r.rows.length;
    if (box.hidden) { spans.innerHTML = ''; return; }
    spans.innerHTML = '<span>بحر:</span>' + r.spanMeta.map(meta =>
      '<button type="button" data-install-span="' + meta.span + '">بحر ' + meta.span + '</button>').join('');
    spans.querySelectorAll('[data-install-span]').forEach(btn =>
      btn.addEventListener('click', () => jumpToResult('install', 'install-span-' + btn.dataset.installSpan)));
    if (input) {
      input.placeholder = '1–' + r.rows.length;
      input.dataset.maxOutlet = String(r.rows.length);
    }
    const msg = $('installJumpMsg'); if (msg) msg.textContent = '';
  }
  function renderGate(input, r) {
    const gate = $('calcGate'); if (!gate) return;
    gate.hidden = !hasCalculated;
    if ($('basisLine')) $('basisLine').textContent = basisLineText(input, r);
    lastBlockers = outputBlockers(r);
    lastResultStatus = resultStatus(r.warnings, lastBlockers, input.baseP == null);
    renderMobileStatus(lastResultStatus.kind, lastResultStatus.text);
    const box = $('mandatoryWarnings');
    if (box) {
      const all = visibleWarnings(r.warnings);
      box.innerHTML = (input.baseP == null
        ? '<p class="warn calculated-base-warning" role="alert"><b>تحذير الضغط عند أول الخط:</b> خانة الضغط عند أول الخط فارغة، ' +
          'فالمقاسات مبنية على قيمة محسوبة للضغط عند أول الخط وليس على ضغط مدخل حقيقي عند أول الخط. ' +
          'اكتب الضغط الفعلي عند أول الخط وأعد الحساب قبل الاعتماد أو الشراء.</p>'
        : '') + (lastBlockers.length
        ? '<h2 class="blocker-title">تحذيرات مانعة (' + lastBlockers.length + ')</h2>' : '') +
        (all.length ? '<ul class="warn">' + all.map(w => {
          const t = warningTarget(w, r), kind = warningKind(w);
          return '<li data-code="' + w.code + '" class="' + kind + '">' +
            '<b>' + WARNING_KIND_AR[kind] + ':</b> <span class="warn-text">' + esc(w.text) + '</span> ' +
            '<a class="warn-link" href="' + t.href + '" data-warn-view="' + t.view + '">روح لـ' + esc(t.label) + '</a>' +
            '<span class="warn-code" dir="ltr">' + w.code + '</span>' +
            '<span class="warn-decisive">القياس أو المستند الحاسم: ' +
            esc(WARN_DECISIVE[w.code] || 'قياس ميداني أو وثيقة المصنّع المرتبطة بالعائلة') + '.</span></li>';
        }).join('') + '</ul>' : input.baseP == null ? '' : '<p class="ok">لا تحذيرات خطر فعلي.</p>');
      box.querySelectorAll('.warn-link').forEach(a => a.addEventListener('click', e => {
        e.preventDefault();
        if (!selectedViews.includes(a.dataset.warnView)) {
          selectedViews.push(a.dataset.warnView);
          try { localStorage.setItem(VIEWS_KEY, JSON.stringify(selectedViews)); } catch (err) {}
        }
        applyViews();
        const target = document.querySelector(a.getAttribute('href'));
        if (target) { target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          target.classList.add('warn-flash'); setTimeout(() => target.classList.remove('warn-flash'), 2000); }
      }));
    }
    renderDeviceRecord();
  }
  function inputsSummaryLine(input, r) {
    const m = units === 'metric';
    const flow = m ? f2(input.Q * GPM_TO_M3H, 1) + ' م³/ساعة' : f2(input.Q, 1) + ' GPM';
    const pressVal = psi => m ? f2(psi * PSI_TO_BAR) + ' بار' : f2(psi) + ' psi';
    const press = input.baseP != null
      ? 'الضغط المدخل عند أول الخط ' + pressVal(input.baseP) + ' عند أول الخط · ضغط نهاية أنبوب محسوب ' + pressVal(r.forward.pipeEnd)
      : 'ضغط نهاية ' + pressVal(input.endP) + ' (' + (input.endBasis === 'pipe' ? 'أنبوب' : 'فوهة') + ')';
    return 'المدخلات: ' + flow + ' · ' + input.spans.length + ' بحور · ' + f2(r.L, 1) +
      ' م · ' + (r.pipeVaries
        ? 'قطر/C لكل بحر (' + r.spanPipeSpecs.map(x => x.span + ':' + x.idMm + 'مم/C' + x.C).join('، ') + ')'
        : 'قطر داخلي ' + input.IDmm + ' مم · C=' + input.C) + ' · دروب ' + input.dropM +
      ' م' + (r.dropHose.enabled ? ' · خرطوم ' + r.dropHose.idMm + ' مم/' + r.dropHose.lengthM + ' م/C=' + r.dropHose.C + '/K=' + r.dropHose.fittingK : '') + ' · ' + press +
      (editingInputs ? ' — غير محدثة: عدّلت المدخلات، اضغط احسب' : '');
  }
  function collapseInputs(input, r) {
    const panel = $('inputsPanel'), line = $('inputsLine');
    if (!panel || !line) return;
    panel.hidden = true; line.hidden = false;
    line.innerHTML = '';
    const span = document.createElement('span'); span.innerHTML = inputsSummaryLine(input, r);
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'ghost'; btn.id = 'editInputs'; btn.textContent = 'تعديل';
    btn.addEventListener('click', () => {
      editingInputs = true; panel.hidden = false; line.hidden = true;
      markStale(); renderMobileStatus('stale', 'غير محدثة — اضغط «احسب»');
      panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    line.append(span, btn);
  }
  let last = null, lastMeta = '';
  function collectErrors() {
    const errors = validateInputs({ Q: inputQgpm(), IDmm: $('IDmm').value, C: $('C').value,
      dropM: $('dropM').value,
      dropHoseIdMm: $('dropHoseIdMm') ? $('dropHoseIdMm').value : '',
      dropHoseLengthM: $('dropHoseLengthM') ? $('dropHoseLengthM').value : '',
      dropHoseC: $('dropHoseC') ? $('dropHoseC').value : '',
      dropFittingK: $('dropFittingK') ? $('dropFittingK').value : '',
      baseP: inputBasePsi(), endP: inputEndPsi(), endBasis: $('endBasis').value,
      filterLossEnabled: filterLossOn(),
      filterCleanLossPsi: inputFilterPsi('filterCleanLoss'),
      filterDirtyLossPsi: inputFilterPsi('filterDirtyLoss'),
      minSize: $('minSize').value, shapePct: $('shape').value,
      cap14: $('cap14') ? $('cap14').value : '',
      regulatorSetPsi: inputRegPsi(),
      regulatorPosition: currentRegulatorPosition(),
      regulatorModel: $('regulatorModel') ? $('regulatorModel').value : 'auto',
      regulatorFlowMinGpm: $('regFlowMin') ? $('regFlowMin').value : '',
      regulatorFlowMaxGpm: $('regFlowMax') ? $('regFlowMax').value : '',
      regulatorModel: $('regulatorModel') ? $('regulatorModel').value : 'auto',
      regulatorFlowMinGpm: $('regFlowMin') ? $('regFlowMin').value : '',
      regulatorFlowMaxGpm: $('regFlowMax') ? $('regFlowMax').value : '',
      elevationMode: $('elevationMode') ? $('elevationMode').value : 'flat',
      slopePct: $('slopePct') ? $('slopePct').value : '',
      towerElevationsM: spanBoxes.map(b => b.elev == null ? '' : b.elev),
      spanPipe: spanBoxes.map(b => ({ pipeIdMm: b.pipeId == null ? '' : b.pipeId,
        pipeC: b.pipeC == null ? '' : b.pipeC })),
      revHours100: $('revH100').value,
      sectorAngleDeg: $('sectorAngle') ? $('sectorAngle').value : 360,
      pcAngleDeg: $('pcAngle') ? $('pcAngle').value : 180,
      pipeHeightM: $('pipeH') ? $('pipeH').value : '',
      clearanceM: $('clearance') ? $('clearance').value : '',
      lastTowerR: $('lastTowerR') ? $('lastTowerR').value : '',
      maxTowerSpeedMMin: $('maxTowerSpeed') ? $('maxTowerSpeed').value : '',
      soilInfiltrationMmH: $('soilInfiltration') ? $('soilInfiltration').value : '',
      wettedDiameterM: $('wettedDiameter') ? $('wettedDiameter').value : '',
      windManual: $('windManual') ? $('windManual').value : '' });
    /* الخانة نفسها تحكم رسالتها: فارغة مطلوبة أو غير مقروءة، قبل تحويل الوحدات */
    const fieldSpecs = [
      ['Q', 'تصرف البير', { required: true, min: 0, exclusiveMin: true }],
      ['IDmm', 'القطر الداخلي للأنبوب', { required: true, min: 0, exclusiveMin: true }],
      ['C', 'معامل الاحتكاك C', { required: true, min: 80, max: 160 }],
      ['dropM', 'طول الدروب', { required: true, min: 0 }],
      ['dropHoseIdMm', 'القطر الداخلي لخرطوم الدروب', { min: 0, max: 200, exclusiveMin: true }],
      ['dropHoseLengthM', 'طول خرطوم الدروب الفعلي', { min: 0, max: 20 }],
      ['dropHoseC', 'معامل احتكاك خرطوم الدروب C', { min: 80, max: 160 }],
      ['dropFittingK', 'معامل الفقد الموضعي K للوصلة/الرقبة', { min: 0, max: 50 }],
      ['baseP', 'الضغط عند أول الخط', { min: 0, exclusiveMin: true }],
      ['endP', 'ضغط النهاية', { required: !($('baseP') && $('baseP').value.trim() !== ''), min: 0, exclusiveMin: true }],
      ['filterCleanLoss', 'فقد المرشح نظيفًا', { required: filterLossOn(), min: 0 }],
      ['filterDirtyLoss', 'فقد المرشح متسخًا', { required: filterLossOn(), min: 0 }],
      ['minSize', 'أصغر مقاس بداية', { required: true, integer: true, min: 1 }],
      ['shape', 'نسبة تشكيل التوزيع', { required: true, integer: true, min: 0, max: 30 }],
      ['cap14', 'حد عدد القطع لكل مقاس', { integer: true, min: 1 }],
      ['regSet', 'ضبط المنظم', { min: 0, exclusiveMin: true,
        required: currentRegulatorPosition() === 'outlet' }],
      ['regFlowMin', 'أدنى تصرف منظم مخصص', { min: 0, required: $('regulatorModel') && $('regulatorModel').value === 'custom' && currentRegulatorPosition() === 'outlet' }],
      ['regFlowMax', 'أقصى تصرف منظم مخصص', { min: 0, exclusiveMin: true, required: $('regulatorModel') && $('regulatorModel').value === 'custom' && currentRegulatorPosition() === 'outlet' }],
      ['slopePct', 'انحدار الأرض', { allowNegative: true, min: -30, max: 30,
        required: $('elevationMode') && $('elevationMode').value === 'slope' }],
      ['pipeH', 'ارتفاع الأنبوب عن الأرض', { min: 0 }],
      ['clearance', 'خلوص الفوهة فوق الأرض', { min: 0 }],
      ['windManual', 'متوسط سرعة الرياح يدويًا', { min: 0 }],
      ['revH100', 'زمن اللفة عند 100%', { required: true, min: 0, exclusiveMin: true }],
      ['lastTowerR', 'مسافة البرج الأخير من المركز', { min: 1 }],
      ['maxTowerSpeed', 'حد سرعة البرج الأخير', { min: 0, max: 20, exclusiveMin: true }],
      ['soilInfiltration', 'حد رشح التربة/الشدة', { min: 0, max: 200, exclusiveMin: true }],
      ['wettedDiameter', 'قطر ابتلال آخر رشاش', { min: 0, max: 60, exclusiveMin: true }],
      ['sectorAngle', 'زاوية دوران الجهاز', { required: true, min: 0, max: 360, exclusiveMin: true }],
      ['pcAngle', 'زاوية جزئي الدائرة', { required: true, min: 0, max: 360, exclusiveMin: true }]];
    fieldSpecs.forEach(([id, label, opts]) => {
      if (!$(id)) return;
      const parsed = readField(id, { ...opts, label });
      if (id === 'endP' && $('baseP') && $('baseP').value.trim() !== '') delete errors.endP;
      else if (parsed.error && (opts.required || parsed.error !== 'empty')) errors[id] = parsed.message;
      else if (!['endP','baseP','dropHoseIdMm'].includes(id) || !/سالب|لا يكفي|مطلوب لحساب فقده/.test(errors[id] || '')) delete errors[id];
    });
    if (errors.filterCleanLossPsi && !errors.filterCleanLoss) errors.filterCleanLoss = errors.filterCleanLossPsi;
    if (errors.filterDirtyLossPsi && !errors.filterDirtyLoss) errors.filterDirtyLoss = errors.filterDirtyLossPsi;
    delete errors.filterCleanLossPsi; delete errors.filterDirtyLossPsi;
    if (errors.regulatorSetPsi && !errors.regSet) errors.regSet = errors.regulatorSetPsi;
    delete errors.regulatorSetPsi; delete errors.shapePct; delete errors.revHours100;
    delete errors.sectorAngleDeg; delete errors.pcAngleDeg;
    let spans = null, marks = {};
    spanBoxes.forEach((b, i) => {
      const len = parseNumberInput(b.len, { required: true, label: 'طول البحر', min: 0, exclusiveMin: true });
      const cnt = parseNumberInput(b.cnt, { required: true, label: 'عدد البخاخات', integer: true, min: 0 });
      const offset = b.offset === '' || b.offset == null ? null
        : parseNumberInput(b.offset, { label: 'بعد أول رشاش عن بداية البحر', min: 0, exclusiveMin: true });
      if (len.error) errors['spanLen' + i] = len.message;
      if (cnt.error) errors['spanCnt' + i] = cnt.message;
      if (offset && offset.error) errors['spanOffset' + i] = offset.message;
      if (b.pipeId !== '' && b.pipeId != null) {
        const parsed = parseNumberInput(b.pipeId, { label: 'القطر الداخلي لأنبوب بحر ' + (i + 1),
          min: 0, exclusiveMin: true });
        if (parsed.error) errors['spanPipeId' + i] = parsed.message;
      }
      if (b.pipeC !== '' && b.pipeC != null) {
        const parsed = parseNumberInput(b.pipeC, { label: 'معامل احتكاك C لبحر ' + (i + 1),
          min: 80, max: 160 });
        if (parsed.error) errors['spanPipeC' + i] = parsed.message;
      }
      if (b.elev !== '' && b.elev != null) {
        const elevParsed = parseNumberInput(b.elev, { label: 'منسوب برج ' + (i + 1),
          allowNegative: true, min: -100, max: 100 });
        if (elevParsed.error) errors['spanElev' + i] = elevParsed.message;
      }
      try { parseOutletMarks(b.marks || '', cnt.error ? null : cnt.value); }
      catch (e) { errors['spanMarks' + i] = e.message; }
      if (b.unequal && b.distances) distSlice(b).forEach((d, k) => {
        const parsed = parseNumberInput(d, { required: true, label: 'مسافة ' + (k + 1),
          min: 0, exclusiveMin: true });
        if (parsed.error) errors['dist' + i + '-' + k] = parsed.message;
      });
    });
    try {
      spans = spanBoxes.map((b, i) => {
        try { normalizeSpan(boxToSpan(b)); } catch (e) { throw new Error('بحر ' + (i + 1) + ': ' + e.message); }
        return boxToSpan(b);
      });
    } catch (e) {
      if (!Object.keys(errors).some(id => /^(spanLen|spanCnt|spanOffset|spanMarks|spanElev|spanPipeId|spanPipeC|dist\d+-)/.test(id)))
        errors.spans = e.message;
    }
    try { marks = parseMarks($('marks').value); } catch (e) { errors.marks = e.message; }
    return { errors, spans, marks };
  }
  function run(scrollToSummary, forceFresh = false) {
    if (editingInputs && !scrollToSummary && !forceFresh) { markStale(); saveState(); return; }
    updatePrintMeta();
    /* لا إعادة صامتة لاختيار النظام هنا: المزامنة تتم عند تغيير القائمة نفسها */
    const { errors, spans, marks } = collectErrors();
    if (!showErrors(errors, scrollToSummary, forceFresh)) { last = null; if (window.SaylShare) SaylShare.clearResults(); saveState(); return; }
    try {
      const input = { Q: inputQgpm(), spans, IDmm: fieldValue('IDmm'), C: fieldValue('C'),
        dropM: fieldValue('dropM'),
        dropHoseIdMm: $('dropHoseIdMm') ? $('dropHoseIdMm').value : '',
        dropHoseLengthM: $('dropHoseLengthM') ? $('dropHoseLengthM').value : '',
        dropHoseC: $('dropHoseC') ? $('dropHoseC').value : '',
        dropFittingK: $('dropFittingK') ? $('dropFittingK').value : '',
        baseP: inputBasePsi(), endBasis: $('endBasis').value, endP: inputEndPsi(),
        filterLossEnabled: filterLossOn(),
        filterCleanLossPsi: inputFilterPsi('filterCleanLoss'),
        filterDirtyLossPsi: inputFilterPsi('filterDirtyLoss'),
        systemId: sysSel.value, familyId: famSel.value, minSize: fieldValue('minSize'),
        shapePct: fieldValue('shape'), roundingMode: $('roundingMode') ? $('roundingMode').value : 'nearest',
        cap14: $('cap14') ? $('cap14').value : '',
        allowHalfSizes: !!($('allowHalfSizes') && $('allowHalfSizes').checked),
        marks, regulatorSetPsi: inputRegPsi(),
        regulatorPosition: currentRegulatorPosition(),
        regulatorModel: $('regulatorModel') ? $('regulatorModel').value : 'auto',
        regulatorFlowMinGpm: $('regFlowMin') ? $('regFlowMin').value : '',
        regulatorFlowMaxGpm: $('regFlowMax') ? $('regFlowMax').value : '',
        elevationMode: $('elevationMode') ? $('elevationMode').value : 'flat',
        slopePct: $('slopePct') ? $('slopePct').value : '',
        towerElevationsM: spanBoxes.map(b => b.elev == null ? '' : b.elev),
        sectorAngleDeg: $('sectorAngle') && $('sectorAngle').value !== '' ? fieldValue('sectorAngle') : 360,
        pcAngleDeg: $('pcAngle') && $('pcAngle').value !== '' ? fieldValue('pcAngle') : 180,
        revHours100: $('revH100') ? $('revH100').value : '',
        lastTowerR: $('lastTowerR') ? $('lastTowerR').value : '',
        maxTowerSpeedMMin: $('maxTowerSpeed') ? $('maxTowerSpeed').value : '',
        soilInfiltrationMmH: $('soilInfiltration') ? $('soilInfiltration').value : '',
        wettedDiameterM: $('wettedDiameter') ? $('wettedDiameter').value : '' };
      const r = last = design(input);
      lastMeta = 'Q=' + input.Q.toFixed(1) + 'GPM spans=' + spansToRecipe(spans).replace(/\n/g, ' ') +
        ' ID=' + input.IDmm + 'mm C=' + input.C +
        (r.pipeVaries ? ' spanPipe=' + r.spanPipeSpecs.map(x => x.span + ':' + x.idMm + '/' + x.C).join(',') : '') +
        ' drop=' + input.dropM + 'm' +
        (r.dropHose.enabled ? ' hose=' + r.dropHose.idMm + 'mm/' + r.dropHose.lengthM + 'm/C' + r.dropHose.C + '/K' + r.dropHose.fittingK : ' hose=off') + ' ' +
        (input.baseP != null ? 'base=' + input.baseP.toFixed(2) + 'psi'
          : 'end=' + input.endP.toFixed(2) + 'psi(' + input.endBasis + ')') + ' system=' + input.systemId +
        ' family=' + input.familyId + ' shape=' + input.shapePct + '% rounding=' + input.roundingMode +
        ' halfSizes=' + (input.allowHalfSizes ? 'on' : 'off') +
        ' cap=' + (r.cap14 == null ? 'none' : r.cap14) + ' capAdjusted=' + r.capAdjustedCount +
        ' elevation=' + r.elevationMode +
        (r.elevationMode === 'slope' ? ':' + r.slopePct + '%' :
          r.elevationMode === 'profile' ? ':' + r.towerElevationsM.join('/') + 'm' : '') +
        ' filterLoss=' + (r.filterLoss ? r.filterLoss.cleanPsi + '/' + r.filterLoss.dirtyPsi + 'psi' : 'off') +
        ' regulator=' + r.regulatorPosition +
        (r.regulatorSetPsi != null ? ':' + r.regulatorSetPsi + 'psi' : '');
      const f = r.family, ms = metricSummary(r), m = units === 'metric';
      const flow = gpm => m ? f2(gpm * GPM_TO_M3H, 1) + ' م³/ساعة' : f2(gpm, 1) + ' GPM';
      const press = psi => m ? f2(psi * PSI_TO_BAR) + ' بار' : f2(psi) + ' psi';
      /* 13) شبكة 3×2، رقم واحد لكل بطاقة، وسطر الوحدة الأخرى مسمى */
      $('summary').innerHTML = '<h2>ملخص التصميم</h2>' +
        (input.baseP == null
          ? '<p class="warn calculated-base-warning" role="alert"><b>تحذير الضغط عند أول الخط:</b> خانة الضغط عند أول الخط فارغة، ' +
            'فالمقاسات مبنية على قيمة محسوبة للضغط عند أول الخط (' + press(r.Pp) + ') من ضغط النهاية المدخل، ' +
            'وليس على ضغط مدخل حقيقي عند أول الخط. اكتب الضغط الفعلي عند أول الخط وأعد الحساب قبل الاعتماد أو الشراء.</p>'
          : '') +
        `<div class="cards">
          <div class="card" data-result="sumLength"><b>${f2(ms.lengthM, 1)} م</b><span>طول الجهاز — ${input.spans.length} بحور بعدد الأبراج</span></div>
          <div class="card" data-result="sumBase"><b>${press(r.Pp)}</b><span>${input.baseP != null ? 'الضغط المدخل عند أول الخط' : 'الضغط عند أول الخط محسوب (غير مدخل)'}</span></div>
          <div class="card" data-result="sumForward"><b>${flow(r.forward.Q)}</b><span>مجموع الباقة أمامي (${f2(ms.forwardDiffPct)}% من الثابت)</span></div>
          <div class="card" data-result="sumEnd"><b>${press(r.forward.pipeEnd)}</b><span>ضغط نهاية الأنبوب الفعلي عند آخر مخرج</span></div>
          <div class="card" data-result="sumAvg"><b>#${f2(ms.avgFull)}</b><span>متوسط المقاس المختار — ${r.roundingMode === 'nearest' ? 'تقريب لأقرب' : 'تقريب لأعلى بحد 97%'}${r.allowHalfSizes ? ' · أنصاف مقاسات مفعّلة' : ' · مقاسات كاملة'}</span></div>
          <div class="card" data-result="sumDepth"><b>${f2(ms.depthMmDay)} مم/يوم</b><span>عمق إجمالي فعلي على المساحة المروية عند تشغيل 24 ساعة</span></div>
          <div class="card" data-result="sumArea"><b>${f2(ms.irrigatedAreaHa)} ها</b><span>مساحة مروية من ${f2(ms.totalAreaHa)} ها كلية${ms.unirrigatedAreaHa > 0.005 ? ' — غير مروية ' + f2(ms.unirrigatedAreaHa) + ' ها (بحر فارغ/مسدد أو تشغيل مسدود طرف بحر)' : ''}</span></div>
          <div class="card" data-result="sumCuh"><b>${f2(ms.radialUniformityPct, 1)}%</b><span>انتظام التوزيع الشعاعي النظري — تصرفات فونية مرجحة بالبعد، بلا نمط/تراكب/رياح</span></div>
          <div class="card" data-result="sumVelocity"><b>${f2(r.pipeVelocity.maxMps)} م/ث</b><span>سرعة الماء في أقصى قطعة (${esc(r.pipeVelocity.segmentLabel)}) — حد فحص معتاد 2.10 م/ث${r.pipeVelocity.overLimit ? ' — فوق الحد' : ''}</span></div>
          <div class="card" data-result="sumSpeedIntensity"><b>${r.speedIntensity && r.speedIntensity.speed100MMin != null ? f2(r.speedIntensity.speed100MMin) + ' م/دقيقة' : 'غير مفحوصة'}</b><span>سرعة البرج الأخير عند مؤقت 100%${r.speedIntensity && r.speedIntensity.maxTowerSpeedMMin != null ? ' — حدك ' + f2(r.speedIntensity.maxTowerSpeedMMin) + ' م/دقيقة' : ' — بلا حد مدخل'}؛ متوسط شدة الإضافة أثناء مرور آخر رشاش ${r.speedIntensity && r.speedIntensity.lastIntensityMmH != null ? f2(r.speedIntensity.lastIntensityMmH) + ' مم/ساعة على قطر ابتلال ' + f2(r.speedIntensity.wettedDiameterM, 1) + ' م × تباعد فعلي ' + f2(r.speedIntensity.lastSpacingM, 2) + ' م؛ ذروة النمط أعلى بلا رقم عام بلا نمط موثق' : 'غير مفحوصة بلا قطر ابتلال موثّق/تباعد فعلي'}${r.speedIntensity && r.speedIntensity.soilInfiltrationMmH != null ? ' — حد رشحك ' + f2(r.speedIntensity.soilInfiltrationMmH, 1) + ' مم/ساعة' : ''}</span></div>
          <div class="card" data-result="sumReqDev"><b>${f2(ms.requiredDeviation.meanAbsPct, 1)}%</b><span>متوسط انحراف مطلق عن التصرف المطلوب، مرجح بالمطلوب؛ أقصى انحراف بلا قيد أصغر مقاس ${f2(ms.requiredDeviation.unforcedMaxAbsPct, 1)}%</span></div>
          <div class="card" data-result="sumForcedMin"><b>${r.forcedMin.count} مخرجًا</b><span>مفروضة على ${esc(r.forcedMin.reasonAr)}${r.forcedMin.count ? ' — مخارج ' + r.forcedMin.outlets.join('، ') + ' (بحور ' + r.forcedMin.spans.join('، ') + ')؛ مطلوبها ' + flow(r.forcedMin.requiredGpm) + ' ومسلَّمها ' + flow(r.forcedMin.deliveredGpm) : ''}</span></div>
        </div>
        ${r.forcedMin.count ? '<details class="more-details" data-result="sumForcedMin"><summary>تفاصيل المخارج المفروضة على أصغر مقاس (' + r.forcedMin.count + ')</summary><div class="tablewrap"><table><thead><tr><th>المخرج</th><th>البحر</th><th>مستمر</th><th>مختار</th><th>مطلوب ' + (m ? 'م³/ساعة' : 'GPM') + '</th><th>مسلَّم ' + (m ? 'م³/ساعة' : 'GPM') + '</th><th>انحراف %</th><th>سبب الفرض</th></tr></thead><tbody>' + r.forcedMin.rows.map(x => '<tr><td>' + x.outlet + (x.isFirstLiveOutlet ? ' — أول شغال' : '') + '</td><td>' + x.span + '</td><td>#' + f2(x.continuousSize) + '</td><td>#' + x.selectedSize + '</td><td>' + f2(m ? x.requiredGpm * GPM_TO_M3H : x.requiredGpm) + '</td><td>' + f2(m ? x.deliveredGpm * GPM_TO_M3H : x.deliveredGpm) + '</td><td>' + f2(x.deviationPct, 1) + '</td><td>' + esc(r.forcedMin.reasonAr) + '</td></tr>').join('') + '</tbody></table></div><p class="note">عرض وتحذير فقط؛ الافتراضي والمقاسات والحساب لم تتغير. تحذير أول مخرج شغال منفصل بعتبة مطلوب 0.2 جالون/دقيقة واختبار 25%.</p></details>' : ''}
        ${filterLossCardHTML(r, press, flow)}
        <p class="note">${r.pipeOutlets} موضع أنبوب، ${r.sprinklerCount} رشاشًا${r.plugCount ? '، ' + r.plugCount + ' سدادة' : ''} —
        احتكاك تصميمي حتى آخر مخرج ${press(r.fric)}، ضغط فوهة آخر مخرج الفعلي بعد الدروب ${press(r.forward.pNozEnd)}، متوسط مستمر #${f2(ms.avgCont)}.</p>
        <p class="note">${m ? 'مرجع إمبراطوري منفصل: الضغط عند أول الخط ' + f2(ms.imperial.basePsi) + ' psi — أمامي ' +
          f2(ms.imperial.forwardGpm, 1) + ' GPM — نهاية أنبوب ' + f2(ms.imperial.endPipePsi) + ' psi — ' +
          f2(ms.imperial.gpmPerAcre) + ' gpm/acre.'
          : 'مرجع متري منفصل: الضغط عند أول الخط ' + f2(ms.baseBar) + ' بار — أمامي ' + f2(ms.forwardM3h, 1) +
          ' م³/ساعة — نهاية أنبوب ' + f2(ms.endPipeBar) + ' بار.'}</p>
        <p class="note">التشكيل خطي ${input.shapePct}%: عامل كل مخرج يميل تدريجيًا من المركز للطرف بحسب بعده، فعليًا أول مخرج عامل ${f2(r.shapeEffect.firstOutletQChangePct, 1)}% وآخر مخرج ${f2(r.shapeEffect.lastOutletQChangePct, 1)}% مقابل التوزيع المنتظم بعد إعادة التطبيع على التصرف الكلي، والمجموع ثابت. ${r.lastSpan.intensityNote}.</p>
        <p class="note">${r.cap14 == null ? 'حد عدد القطع لكل مقاس مقفول (الخانة فارغة)، فلا توزيع زيادة.' :
          'حد عدد القطع لكل مقاس ' + r.cap14 + ': الزيادة تُنقل لفوق فقط للمقاس الأكبر المجاور وبالتسلسل لو ممتلئ، بأقل انحراف تصرف. ' +
          (r.capAdjustedCount ? 'مخارج منقولة معلَّمة ومظللة: ' + r.capAdjustedOutlets.join('، ') + '.' : 'لا مخارج منقولة.')}</p>
        ${r.legacySpanRegulator ? '<p class="note warn" role="alert"><b>مانع حالة منظم قديمة:</b> اختر «بلا منظم» أو «على كل مخرج» ثم أعد الحساب؛ الأرقام تشخيص بلا منظم فقط والشيت والمواد وCSV والطباعة محجوبة.</p>' : r.regulator ? `<p class="note">منظم ${press(r.regulator.setPsi)} على كل مخرج: التحجيم عند ضغط الضبط الثابت، وحارس الدخول ضغط الأنبوب + عمود النزول${r.dropHose.enabled ? ' − فقد خرطومه' : ''} — هامش 5 psi فحص مفترض موحد لا مواصفة كل موديل — ${esc(r.regulator.marginLabel)}.${r.regulator.ok ? ' كل الدخول سليمة.' : ' جائع: ' + r.regulator.starvedCount + ' مخرجًا، والفعلي تقدير عند الضغط المتاح.'}</p>` : '<p class="note">بلا منظم: ضغط كل فوهة يتبع الضغط عند أول الخط ناقص الاحتكاك ورأس المنسوب زائد رأس الدروب' + (r.dropHose.enabled ? ' ناقص فقد خرطومه' : '') + '.</p>'}
        <p class="note">أنبوب: ${r.pipeVaries ? 'قطر/C لكل بحر — ' + r.spanPipeSpecs.map(x => 'بحر ' + x.span + ' ' + f2(x.idMm, 1) + ' مم/C=' + f2(x.C, 0)).join('، ') + '؛ الفارغ يرث العام ' + f2(r.IDmm, 1) + ' مم/C=' + f2(r.C, 0) + '، والقطعة العابرة حد بحر تنقسم عنده.' : 'قطر عام ' + f2(r.IDmm, 1) + ' مم وC=' + f2(r.C, 0) + ' لكل البحور.'}</p>
        <p class="note">خرطوم الدروب: ${r.dropHose.enabled ? esc(r.dropHose.basis) : 'فقد الخرطوم والوصلة غير محسوب — خانة قطره الداخلي فارغة'}.</p>
        <p class="note">منسوب الأرض: ${r.elevationMode === 'flat' ? 'مستوٍ، صفر لكل الأبراج' : r.elevationMode === 'slope' ? 'انحدار منتظم ' + f2(r.slopePct) + '% سعة مرجعية، سعة منسوب الطرف ' + f2(r.towerElevationsM[r.towerElevationsM.length - 1]) + ' م' : 'سعات بروفايل أبراج مرجعية نسبة للمركز: ' + r.towerElevationsM.map(v => f2(v)).join('، ') + ' م'} — ارتفاع A(r)cosθ وتحجيم تمثيلي للفة وفحص أسوأ سمت؛ رأس المنسوب 1.422 psi/م.</p>
        ${f ? `<p class="note">العائلة: ${esc(f.brand)} ${esc(f.name)}${[f.psi ? 'ضغط منشور ' + press(f.psi[0]) + ' إلى ' + press(f.psi[1]) : '', f.nozzle ? 'مقاسات #' + f.nozzle.join('–#') : '', f.spacingMaxM ? 'حد تباعد ' + f.spacingMaxM + ' م' : ''].filter(Boolean).map(x => ' — ' + x).join('')}، حالة البيانات ${statusAr(f.status)}. <a href="${r.flowBasis.source || f.source}" target="_blank" rel="noopener">جدول تصرف ${esc(r.flowBasis.brand || f.brand)}${r.flowBasis.edition ? ' — ' + esc(r.flowBasis.edition) : ''}</a> — ${esc(r.system.kBasis)}.</p>` : ''}
        ${visibleWarnings(r.warnings).length ? '<ul class="warn">' + visibleWarnings(r.warnings).map(w => `<li data-code="${w.code}" class="${warningKind(w)}"><b>${WARNING_KIND_AR[warningKind(w)]}:</b> <span class="warn-text">${esc(/[.!؟]$/.test(w.text.trim()) ? w.text.trim() : w.text.trim() + '.')}</span> <span class="warn-code" dir="ltr">${w.code}</span><span class="warn-decisive">القياس أو المستند الحاسم: ${esc(WARN_DECISIVE[w.code] || 'قياس ميداني أو وثيقة المصنّع المرتبطة بالعائلة')}.</span></li>`).join('') + '</ul>' : input.baseP == null ? '' : '<p class="ok">لا تحذيرات خطر فعلي.</p>'}`;

      if (window.SaylShare) SaylShare.setResults(() => [
        'سَيل — إجماليات تصميم الفواني',
        'طول الجهاز: ' + f2(ms.lengthM, 1) + ' م (' + input.spans.length + ' بحور/أبراج)',
        (input.baseP != null ? 'الضغط المدخل عند أول الخط: ' : 'تحذير: الضغط عند أول الخط محسوب (غير مدخل): ') + press(r.Pp),
        'مجموع الباقة أمامي: ' + flow(r.forward.Q) + ' (' + f2(ms.forwardDiffPct) + '% من الثابت)',
        'ضغط نهاية الأنبوب الفعلي عند آخر مخرج: ' + press(r.forward.pipeEnd),
        'مساحة مروية: ' + f2(ms.irrigatedAreaHa) + ' ها من ' + f2(ms.totalAreaHa) + ' ها كلية' +
          (ms.unirrigatedAreaHa > 0.005 ? ' (غير مروية ' + f2(ms.unirrigatedAreaHa) + ' ها)' : ''),
        'انتظام التوزيع الشعاعي النظري: ' + f2(ms.radialUniformityPct, 1) + '% — متوسط انحراف مطلق عن المطلوب: ' +
          f2(ms.requiredDeviation.meanAbsPct, 1) + '%',
        'متوسط المقاس المختار: #' + f2(ms.avgFull) + (r.allowHalfSizes ? ' (أنصاف مقاسات مفعّلة)' : ' (مقاسات كاملة)'),
        r.cap14 == null ? 'حد عدد القطع لكل مقاس: مقفول' :
          'حد عدد القطع لكل مقاس: ' + r.cap14 + ' — مخارج منقولة لفوق: ' +
          (r.capAdjustedCount ? r.capAdjustedOutlets.join('، ') : 'لا شيء'),
        'عمق إجمالي فعلي: ' + f2(ms.depthMmDay) + ' مم/يوم عند تشغيل 24 ساعة',
        'سرعة الماء في أقصى قطعة: ' + f2(r.pipeVelocity.maxMps) + ' م/ث (حد فحص معتاد 2.10 م/ث)',
        'سرعة البرج الأخير عند 100%: ' + (r.speedIntensity.speed100MMin == null ? 'غير مفحوصة' : f2(r.speedIntensity.speed100MMin) + ' م/دقيقة') +
          ' — متوسط شدة الإضافة أثناء مرور آخر رشاش: ' + (r.speedIntensity.lastIntensityMmH == null ? 'غير مفحوصة بلا قطر ابتلال موثّق/تباعد فعلي' : f2(r.speedIntensity.lastIntensityMmH) + ' مم/ساعة على قطر ابتلال ' + f2(r.speedIntensity.wettedDiameterM, 1) + ' م × تباعد فعلي ' + f2(r.speedIntensity.lastSpacingM, 2) + ' م؛ ذروة النمط أعلى بلا رقم عام بلا نمط موثق'),
        r.pipeOutlets + ' موضع أنبوب، ' + r.sprinklerCount + ' رشاشًا' +
          (r.plugCount ? '، ' + r.plugCount + ' سدادة' : ''),
        'احتكاك تصميمي حتى آخر مخرج: ' + press(r.fric) + ' — ضغط فوهة آخر مخرج بعد الدروب: ' + press(r.forward.pNozEnd),
        'خرطوم الدروب: ' + (r.dropHose.enabled ? r.dropHose.basis : 'فقد غير محسوب لفراغ قطر الخرطوم'),
        'منسوب الأرض: ' + (r.elevationMode === 'flat' ? 'مستوٍ' : r.elevationMode === 'slope'
          ? 'انحدار سعة مرجعية دوارة ' + r.slopePct + '%' : 'سعات بروفايل أبراج مرجعية دوارة ' + r.towerElevationsM.join('، ') + ' م') +
          ' — المنظم: ' + (r.legacySpanRegulator ? 'حالة قديمة محجوبة' :
            r.regulatorPosition === 'outlet' ? 'كل مخرج' : 'بلا منظم')
      ].join('\n'));
      $('profile').innerHTML = profileSVG(r);
      $('rateStrip').innerHTML = rateStripSVG(r);

      const sr = spanReport(r);
      const qUnitSpan = m ? 'م³/ساعة' : 'GPM', pUnitSpan = m ? 'بار' : 'psi';
      const qvSpan = gpm => f2(m ? gpm * GPM_TO_M3H : gpm, 2);
      const pvSpan = psi => psi == null ? '—' : f2(m ? psi * PSI_TO_BAR : psi, 3);
      $('spanTable').innerHTML = '<table class="span-table"><thead><tr><th>بحر (برج)</th><th>طول م</th><th>قطر داخلي مم</th><th>C</th><th>مواضع أنبوب</th><th>سدادات</th><th>رشاشات</th><th>خطوة مخرج م</th><th>تباعد رشاشات م</th><th>أول رشاش من بداية البحر م</th><th>مساحة مروية ها</th><th>مطلوب ' + qUnitSpan + '</th><th>فعلي ' + qUnitSpan + '</th><th>انحراف عن المطلوب %</th><th>منسوب بداية/نهاية البحر م</th><th>احتكاك البحر ' + pUnitSpan + '</th><th>احتكاك تراكمي ' + pUnitSpan + '</th><th>ضغط أنبوب أول/آخر مخرج ' + pUnitSpan + '</th><th>معدل متوسط مم/س</th><th>أقسام البحر 1–5 مم/س</th></tr></thead><tbody>' +
        sr.map(s => `<tr id="span-${s.span}"><td>بحر ${s.span} (برج ${s.span})${s.dry ? ' — غير مروي' : ''}</td><td>${f2(s.lengthM, 1)}</td><td>${f2(s.pipeIdMm, 1)}</td><td>${f2(s.pipeC, 0)}</td><td>${s.pipeOutlets}</td><td>${s.plugs}</td><td>${s.sprinklers}</td><td>${f2(s.outletStepM)}</td><td>${f2(s.sprinklerSpacingM)}</td><td>${f2(s.firstSprinklerOffsetM, 1)}</td><td>${s.dry ? '0 — غير مروي' : f2(s.irrigatedAreaHa, 3)}</td><td>${qvSpan(s.qRequiredGpm)}</td><td>${qvSpan(s.qActualGpm)}</td><td>${f2(s.deviationPct)}</td><td>${f2(s.startElevM)} / ${f2(s.endElevM)}</td><td>${pvSpan(s.spanFrictionPsi)}</td><td>${pvSpan(s.cumFrictionPsi)}</td><td>${pvSpan(s.firstPipeActualPsi)} / ${pvSpan(s.lastPipeActualPsi)}</td><td><b>${s.avgRateMmH == null ? 'غير مروي' : f2(s.avgRateMmH)}</b></td><td dir="ltr">${s.sectionsMmH.map(v => v == null ? 'غير مروي' : f2(v, 1)).join(' · ')}</td></tr>`).join('') +
        `<tr><td><b>المجموع</b></td><td><b>${f2(sr.reduce((a, s) => a + s.lengthM, 0), 1)}</b></td><td colspan="2"></td><td><b>${sr.reduce((a, s) => a + s.pipeOutlets, 0)}</b></td><td><b>${sr.reduce((a, s) => a + s.plugs, 0)}</b></td><td><b>${sr.reduce((a, s) => a + s.sprinklers, 0)}</b></td><td colspan="3"></td><td><b>${f2(sr.reduce((a, s) => a + s.irrigatedAreaHa, 0), 3)}</b></td><td><b>${qvSpan(sr.reduce((a, s) => a + s.qRequiredGpm, 0))}</b></td><td><b>${qvSpan(sr.reduce((a, s) => a + s.qActualGpm, 0))}</b></td><td colspan="8"></td></tr>` +
        '</tbody></table>';
      /* بطاقة موبايل لكل بحر بنفس الوحدات والتسميات، بلا جدول عريض */
      $('spanCards').innerHTML = sr.map(s => `<div class="span-card">
        <h3>بحر ${s.span} — يحمله برج ${s.span}${s.dry ? ' — غير مروي' : ''}</h3>
        <dl>
          <dt>الطول</dt><dd>${f2(s.lengthM, 1)} م</dd>
          <dt>قطر الأنبوب / C</dt><dd>${f2(s.pipeIdMm, 1)} مم / ${f2(s.pipeC, 0)}</dd>
          <dt>رشاشات</dt><dd>${s.sprinklers} من ${s.pipeOutlets} موضع${s.plugs ? ' (' + s.plugs + ' سدادة)' : ''}</dd>
          <dt>مساحة مروية</dt><dd>${s.dry ? '0 — غير مروي' : f2(s.irrigatedAreaHa, 3) + ' ها'}</dd>
          <dt>تباعد رشاشات</dt><dd>${f2(s.sprinklerSpacingM)} م</dd>
          <dt>مطلوب / فعلي</dt><dd>${qvSpan(s.qRequiredGpm)} / ${qvSpan(s.qActualGpm)} ${qUnitSpan}</dd>
          <dt>انحراف عن المطلوب</dt><dd>${f2(s.deviationPct)}%</dd>
          <dt>منسوب بداية/نهاية البحر</dt><dd>${f2(s.startElevM)} / ${f2(s.endElevM)} م</dd>
          <dt>احتكاك البحر / تراكمي</dt><dd>${pvSpan(s.spanFrictionPsi)} / ${pvSpan(s.cumFrictionPsi)} ${pUnitSpan}</dd>
          <dt>ضغط أنبوب أول/آخر مخرج</dt><dd>${pvSpan(s.firstPipeActualPsi)} / ${pvSpan(s.lastPipeActualPsi)} ${pUnitSpan}</dd>
          <dt>معدل متوسط</dt><dd>${s.avgRateMmH == null ? 'غير مروي' : f2(s.avgRateMmH) + ' مم/ساعة'}</dd>
        </dl></div>`).join('');
      const tm = timingTable({ Q: input.Q, L: r.L, sectorAngleDeg: input.sectorAngleDeg, irrigatedAreaM2: r.irrigatedAreaM2, revHours100: fieldValue('revH100'),
        lastTowerR: $('lastTowerR').value === '' ? null : fieldValue('lastTowerR') });
      $('timing').innerHTML =
        `<p class="note">مساحة مروية ${f2(tm.irrigatedAreaHa, 2)} ها من ${f2(tm.totalAreaHa, 2)} ها كلية${tm.unirrigatedAreaHa > 0.005 ? ' (غير مروية ' + f2(tm.unirrigatedAreaHa, 2) + ' ها)' : ''} — تصرف ${f2(tm.flowM3h, 1)} م³/ساعة — عمق لفة عند 100%: <b>${f2(tm.depth100Mm)} مم</b> في ${f2(tm.revHours100, 1)} ساعة — سرعة برج أخير (${f2(tm.lastTowerR, 1)} م) عند 100%: ${f2(tm.speed100MMin)} م/دقيقة. ${tm.basis}.</p>` +
        '<table><thead><tr><th>مؤقت %</th><th>عمق مم/لفة</th><th>زمن لفة ساعة</th><th>سرعة برج أخير م/دقيقة</th></tr></thead><tbody>' +
        tm.rows.map(t => `<tr><td data-label="مؤقت %">${t.timerPct}</td><td data-label="عمق مم/لفة">${f2(t.depthMm, 1)}</td><td data-label="زمن لفة ساعة">${f2(t.revHours, 1)}</td><td data-label="سرعة برج أخير م/دقيقة">${f2(t.lastTowerSpeedMMin)}</td></tr>`).join('') +
        '</tbody></table><h3>حسب عمق مستهدف</h3>' +
        '<table><thead><tr><th>عمق مم</th><th>مؤقت %</th><th>زمن لفة ساعة</th><th>سرعة برج أخير م/دقيقة</th></tr></thead><tbody>' +
        tm.targets.map(t => t.possible ? `<tr><td data-label="عمق مم">${t.depthMm}</td><td data-label="مؤقت %">${f2(t.timerPct, 1)}</td><td data-label="زمن لفة ساعة">${f2(t.revHours, 1)}</td><td data-label="سرعة برج أخير م/دقيقة">${f2(t.lastTowerSpeedMMin)}</td></tr>` : `<tr><td data-label="عمق مم">${t.depthMm}</td><td colspan="3">غير ممكن — يحتاج مؤقت فوق 100%</td></tr>`).join('') +
        '</tbody></table>';

      const outputBlocked = outputBlockers(r);
      let prevSpan = 0;
      const zeroSep = m => `<tr class="tower-sep" id="install-span-${m.span}"><td colspan="13">بحر ${m.span} (برج ${m.span}) — طول البحر ${f2(m.lengthM, 1)} م · بلا بخاخات — طول أنبوب فقط، بلا مواضع ولا مسافات ولا توزيع</td></tr>`;
      const sheetRows = r.rows.map(x => {
        let sep = '';
        if (x.span !== prevSpan) {
          const zeroBefore = r.spanMeta.filter(m => m.pipeOutlets === 0 && m.span > prevSpan && m.span < x.span)
            .map(zeroSep).join('');
          const meta = r.spanMeta[x.span - 1];
          sep = `<tr class="tower-sep" id="install-span-${x.span}"><td colspan="13">${x.span === 1 ? 'المركز — بداية بحر 1 (برج 1)' : 'برج ' + (x.span - 1) + ' — بداية بحر ' + x.span + ' الذي يحمله برج ' + x.span} · طول البحر ${f2(meta.lengthM, 1)} م · ${meta.pipeOutlets} موضع أنبوب · ${meta.sprinklers} رشاش${meta.plugs ? ' · ' + meta.plugs + ' سدادة' : ''} · خطوة مخرج ${f2(meta.outletStepM)} م</td></tr>`;
          prevSpan = x.span;
          sep = zeroBefore + sep;
        }
        const isPlug = x.mark === 'plug';
        const col = x.nFull != null ? sizeColor(input.systemId, x.nFull) : null;
        const pUnit = m ? 'بار' : 'psi', qUnit = m ? 'م³/ساعة' : 'GPM';
        const pv = psi => f2(m ? psi * PSI_TO_BAR : psi), qv = gpm => f2(m ? gpm * GPM_TO_M3H : gpm);
        return sep + `<tr id="outlet-${x.i}"${x.capAdjusted || x.forcedMin ? ' class="' + [x.capAdjusted ? 'cap-adjusted' : '', x.forcedMin ? 'forced-min' : ''].filter(Boolean).join(' ') + '"' : ''}><td data-label="مخرج جهاز">${x.i}</td><td data-label="موضع داخل البحر">${x.spanOutlet}</td><td data-label="رشاش شغال">${isPlug ? '—' : x.sprinklerNo}</td><td data-label="مسافة من المركز م">${f2(x.r, 1)}</td><td data-label="خطوة مخرج م">${f2(x.outletStep)}</td><td data-label="تباعد رشاشات م">${f2(x.sprinklerSpacing)}</td>
          <td class="size" data-label="مقاس ولون توضيحي">${isPlug ? 'سدادة' : '<span class="chip" style="background:' + col.css + '"></span>#' + x.nFull}${x.capAdjusted ? '<span class="cap-mark">منقول لحد ' + r.cap14 + ': كان #' + x.nFullBeforeCap + '</span>' : ''}</td>
          <td data-label="قطر فتحة">${col ? f2(col.diameterMm) + ' مم' : '—'}</td>
          <td data-label="علامة">${x.mark === 'pc' ? 'جزئي الدائرة' : x.mark === 'dual' ? 'مزدوج ÷2' : isPlug ? 'سدادة' : ''}${x.forcedMin ? ' مفروض على #' + x.forcedMinSize : ''}${x.capAdjusted ? ' منقول لفوق لحد العدد' : ''}</td>
          <td data-label="منظم">${r.regulatorPosition === 'outlet' && r.regulatorSetPsi != null && !isPlug ? 'مخرج ' + press(r.regulatorSetPsi) + (x.regOk ? '' : ' — جائع') + '<br>هامش دخول ' + pv(x.regMarginInletPsi) + ' ' + pUnit + '<br>هامش أنبوب وحده ' + pv(x.regMarginPipePsi) + ' ' + pUnit : '—'}</td>
          <td data-label="ضغط أنبوب عند المخرج / ضغط رشاش ${pUnit}">${pv(x.pPipe)} / ${pv(x.pNozActual)}</td>
          <td data-label="تصرف مطلوب/فعلي ${qUnit}">${qv(x.qReq)} / ${qv(x.qActual)}</td><td data-label="انحراف عن المطلوب %">${isPlug ? '—' : f2(x.deviationPct, 1)}</td></tr>`;
      }).join('') + r.spanMeta.filter(m => m.pipeOutlets === 0 && m.span > prevSpan).map(zeroSep).join('');
      $('sheet').innerHTML = outputBlocked.length
        ? '<p class="warn" role="alert"><b>شيت التركيب محجوب بمانع</b> — لا مقاسات تركيب حتى يزول المانع: ' +
          esc(outputBlocked.map(w => w.text).join('؛ ')) +
          '. قائمة المواد وCSV والطباعة محجوبة أيضًا؛ الملخص والهيدروليكا أعلاه للتشخيص فقط.</p>'
        : '<p class="note">طول الدروب موحّد لكل المخارج: ' + f2(input.dropM) + ' م' + (r.dropHose.enabled ? '؛ ' + esc(r.dropHose.basis) : '؛ فقد خرطومه غير محسوب لفراغ قطره الداخلي') + ' (ملاحظة لا عمود مكرر).</p>' +
        '<table class="sheet-table"><thead><tr><th>مخرج جهاز</th><th>موضع داخل البحر</th><th>رشاش شغال</th><th>مسافة من المركز م</th><th>خطوة مخرج م</th><th>تباعد رشاشات م</th><th>مقاس ولون توضيحي</th><th>قطر فتحة</th><th>علامة</th><th>منظم</th><th>ضغط أنبوب عند المخرج / ضغط رشاش ' + (m ? 'بار' : 'psi') + '</th><th>تصرف مطلوب/فعلي ' + (m ? 'م³/ساعة' : 'GPM') + '</th><th>انحراف عن المطلوب %</th></tr></thead><tbody>' +
        sheetRows + '</tbody></table>';

      renderInstallJump(r, outputBlocked);

      if ($('spanNozzles')) $('spanNozzles').innerHTML = outputBlocked.length
        ? '<p class="warn" role="alert"><b>فواني كل بحر محجوبة بمانع</b> — لا مقاسات تركيب حتى يزول المانع: ' +
          esc(outputBlocked.map(w => w.text).join('؛ ')) + '.</p>'
        : r.spanMeta.map(meta => {
            const rows = r.rows.filter(x => x.span === meta.span);
            const seq = rows.length ? rows.map(x => x.mark === 'plug'
              ? '<span class="span-nozzle plug" title="مخرج ' + x.i + '">سدادة</span>'
              : '<span class="span-nozzle" title="مخرج ' + x.i + '">#' + x.nFull +
                (x.mark === 'dual' ? ' مزدوج' : x.mark === 'pc' ? ' جزئي' : '') + '</span>').join('')
              : '<span class="span-nozzle plug">بلا بخاخات</span>';
            return '<div class="span-nozzle-row" id="span-nozzles-' + meta.span + '"><h3>بحر ' + meta.span +
              ' (برج ' + meta.span + ')</h3><div class="span-nozzle-seq">' + seq + '</div></div>';
          }).join('');

      const mat = materialsList(r, { systemId: input.systemId,
        pipeHeightM: $('pipeH').value === '' ? null : fieldValue('pipeH'),
        clearanceM: $('clearance').value === '' ? null : fieldValue('clearance') });
      $('materials').innerHTML = mat.purchaseBlocked
        ? '<p class="warn" role="alert"><b>قائمة المواد محجوبة بمانع</b> — لا أعداد شراء أو تركيب: ' +
          esc(mat.purchaseBlockReasons.join('؛ ')) +
          '. شيت التركيب وCSV والطباعة محجوبة أيضًا حتى يزول المانع.</p>'
        : '<table><thead><tr><th>بند</th><th>مواصفة</th><th>عدد</th></tr></thead><tbody>' +
        mat.nozzles.map(nz => `<tr><td data-label="بند">فوهة</td><td data-label="مواصفة"><span class="chip" style="background:${nz.color.css}"></span>#${nz.size} — قطر ${f2(nz.color.diameterMm)} مم (لون توضيحي)</td><td data-label="عدد"><b>${nz.count}</b></td></tr>`).join('') +
        `<tr><td data-label="بند">رشاشات</td><td data-label="مواصفة">${f ? esc(f.brand) + ' ' + esc(f.name) : 'عائلة غير محددة'}${mat.partCircle ? ' — منها جزئي الدائرة: ' + mat.partCircle : ''}${mat.dual ? ' — مخارج مزدوجة: ' + mat.dual : ''}</td><td data-label="عدد"><b>${mat.sprinklers}</b></td></tr>` +
        `<tr><td data-label="بند">منظمات</td><td data-label="مواصفة">${mat.regulators.setPsi != null ? 'ضبط ' + press(mat.regulators.setPsi) + ' — ' : ''}${esc(mat.regulators.basis)}</td><td data-label="عدد"><b>${mat.regulators.count}</b></td></tr>` +
        mat.drops.groups.map(g => `<tr><td data-label="بند">دروبات</td><td data-label="مواصفة">طول ${f2(g.lengthM)} م — ${esc(mat.drops.basis)}${r.dropHose.enabled ? '؛ ' + esc(r.dropHose.basis) : ''}</td><td data-label="عدد"><b>${g.count}</b></td></tr>`).join('') +
        `<tr><td data-label="بند">إجمالي طول الدروبات</td><td data-label="مواصفة">تقريبي</td><td data-label="عدد"><b>${f2(mat.drops.totalM, 1)} م</b></td></tr>` +
        (mat.plugs ? `<tr><td data-label="بند">سدادات</td><td data-label="مواصفة">مخارج مسدودة</td><td data-label="عدد"><b>${mat.plugs}</b></td></tr>` : '') +
        '</tbody></table><p class="note">قائمة أعداد للمراجعة بعد قياسات الميدان ومعيار المطابقة — لا شراء من المثال الافتراضي.</p>';
      const neo = $('neoPrint');
      if (neo) neo.innerHTML = neoPrintHTML(r, { units, meta: {
          project: $('metaProject').value, client: $('metaClient').value,
          farm: $('metaFarm').value, location: $('metaLocation').value, device: $('metaDevice').value,
          crop: $('metaCrop').value, notes: $('metaNotes').value },
        date: new Date().toLocaleDateString('ar-EG'), version: currentVersion(), systemId: input.systemId,
        IDmm: input.IDmm, C: input.C, revHours100: fieldValue('revH100'),
        lastTowerR: $('lastTowerR').value === '' ? null : fieldValue('lastTowerR'),
        pipeHeightM: $('pipeH').value === '' ? null : fieldValue('pipeH'),
        clearanceM: $('clearance').value === '' ? null : fieldValue('clearance'),
        includeFrictionSegments: !!($('printFrictionSegments') && $('printFrictionSegments').checked) });
      saveState();
      renderGate(input, r); applyViews();
      if (scrollToSummary) {
        collapseInputs(input, r);
        const landing = technicianMode ? $('installSection') : $('summary');
        if (landing) landing.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (hasCalculated && !editingInputs && $('inputsPanel') && $('inputsPanel').hidden) {
        collapseInputs(input, r);
      }
    } catch (e) {
      showErrors({ spans: e.message }, scrollToSummary);
      last = null; if (window.SaylShare) SaylShare.clearResults();
    }
  }
  /* المكان اختياري: متوسط رياح من Open-Meteo (ERA5) أو إدخال يدوي،
     والاقتراح موسوم غير تلقائي ولا يمس اختيار العائلة أو النظام. */
  function showWindAdvice(meanKmh, sourceText) {
    const box = $('windResult'); if (!box) return;
    const a = windAdvice(meanKmh);
    if (!a) { box.textContent = 'أدخل متوسط سرعة رياح صالحًا (كم/ساعة) أو اجلبه من المكان.'; return; }
    box.innerHTML = '<b>اقتراح موسوم غير تلقائي</b> — متوسط الرياح ' + f2(meanKmh, 1) + ' كم/ساعة (' + esc(a.band) + '): ' +
      (a.family ? 'العائلة المقترحة من الكتالوج الموثق: ' + esc(a.family) + ' — ' + esc(a.deflector) + '، ' : '') + esc(a.plate) + '، ' + esc(a.angle) + '، ' + esc(a.droplet) + '. ' + esc(a.note) +
      '<br>' + esc(sourceText) + ' لا يتغير اختيارك تلقائيًا؛ القرار لك بعد مراجعة مديات العائلة المنشورة.';
  }
  /* الإحداثيات من الكتابة (OpenStreetMap/Nominatim) أو الدبوس على خريطة OpenStreetMap،
     ومتوسط الرياح عليها من Open-Meteo ERA5. */
  let mapCenter = { lat: 25, lon: 42 }, mapSpan = { lat: 18, lon: 24 }, mapPin = null;
  function renderWindMap() {
    const frame = $('windMap'); if (!frame) return;
    const c = mapPin || mapCenter;
    frame.src = osmEmbedUrl(c.lat, c.lon, mapSpan.lat, mapSpan.lon, !!mapPin);
    const mark = $('windPinMark'); if (mark) mark.hidden = !mapPin;
    const coords = $('windCoords');
    if (coords) coords.textContent = mapPin
      ? 'الدبوس عند ' + mapPin.lat.toFixed(4) + '، ' + mapPin.lon.toFixed(4) + ' — اضغط مجددًا لنقله.'
      : 'الخريطة ظاهرة — اضغط عليها لوضع الدبوس، وستظهر إحداثياته هنا.';
  }
  function setWindPin(lat, lon) {
    mapPin = { lat: +lat, lon: +lon }; mapCenter = { lat: +lat, lon: +lon };
    if ($('windLat')) $('windLat').value = numericValue(lat).toFixed(5);
    if ($('windLon')) $('windLon').value = numericValue(lon).toFixed(5);
    renderWindMap(); saveState();
  }
  function windFetchError(e) {
    const box = $('windResult');
    box.innerHTML = '<b>تعذر جلب متوسط الرياح:</b> ' + esc(e.message) +
      '. جرّب مجددًا، أو أدخل المتوسط يدويًا في حقل «متوسط سرعة الرياح يدويًا» تحت — ' +
      'وسيُوسم «مدخل من المستخدم» لا مصدر.';
    const manual = $('windManual'); if (manual) manual.classList.add('bad');
  }
  async function fetchWindAt(lat, lon, placeLabel) {
    const box = $('windResult');
    box.textContent = 'جارٍ جلب متوسط الرياح من Open-Meteo ERA5 للإحداثيات ' +
      (+lat).toFixed(4) + '، ' + (+lon).toFixed(4) + '…';
    const range = windFetchRange($('windFetchPeriodType') ? $('windFetchPeriodType').value : 'annual',
      $('windSeasonStart') ? $('windSeasonStart').value : 6, $('windSeasonEnd') ? $('windSeasonEnd').value : 8);
    const got = await fetchWindMean(lat, lon, range);
    showWindAdvice(got.mean, 'المصدر: Open-Meteo ERA5، متوسط يومي لسرعة الرياح على 10 م في ' +
      placeLabel + ' (' + (+lat).toFixed(4) + '، ' + (+lon).toFixed(4) + ')، ' + range.label +
      ' (' + got.days + ' يومًا). الإحداثيات من OpenStreetMap © OpenStreetMap contributors.');
  }
  async function fetchWind() {
    const box = $('windResult'), place = ($('placeName').value || '').trim();
    if (!place) { box.textContent = 'اكتب اسم المكان أولًا، أو ضع دبوسًا على الخريطة، أو أدخل متوسط الرياح يدويًا.'; return; }
    box.textContent = 'جارٍ جلب إحداثيات المكان من OpenStreetMap…';
    try {
      const geoRes = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=' +
        encodeURIComponent(place));
      if (!geoRes.ok) throw new Error('OpenStreetMap ردت بخطأ HTTP ' + geoRes.status);
      const hits = await geoRes.json();
      const hit = Array.isArray(hits) && hits[0];
      if (!hit) throw new Error('لم يُعثر على المكان');
      setWindPin(+hit.lat, +hit.lon);
      await fetchWindAt(+hit.lat, +hit.lon, hit.display_name || place);
    } catch (e) {
      windFetchError(e);
    }
  }
  function showManualWind() {
    if (!$('windManual') || $('windManual').value === '') { setFieldError('windManual', ''); return; }
    const parsedWind = readField('windManual', { label: 'متوسط سرعة الرياح يدويًا', min: 0 });
    setFieldError('windManual', parsedWind.error ? parsedWind.message : '');
    if (parsedWind.error) { $('windResult').textContent = parsedWind.message; return; }
    showWindAdvice(parsedWind.value,
        windManualTag($('windPeriodType') ? $('windPeriodType').value : '',
          $('windPeriodDate') ? $('windPeriodDate').value : ''));
  }

  /* محول ملف الجهاز المشترك: حقائق فقط، وإعدادات التصميم تبقى في السيناريو. */
  window.SaylDeviceAdapters = window.SaylDeviceAdapters || {};
  window.SaylDeviceAdapters.sheet = {
    collect() {
      const st = collectState();
      return window.SaylDevices
        ? (() => { const p = profileFactsFromSheet(st); return p; })()
        : {};
    },
    apply(profile) {
      /* نفس محول تركيب التصميم: حقائق موجودة فقط، فلا يمسح إعداد تصميم. */
      const st = deviceProfileSheetState(profile, units);
      applyState(st);
      saveState(); renderSpanBoxes(); syncRecipe(); run(false); renderDeviceRecord();
    }
  };
  function profileFactsFromSheet(st) {
    const metric = st.units !== 'imperial';
    const q = numericValue(st.Q), base = numericValue(st.baseP), regSet = numericValue(st.regSet);
    return { spans: (st.spanBoxes || []).map(b => ({ lengthM: numericValue(b.len),
        outlets: numericValue(b.cnt, { integer: true }), plugs: b.plugs || [],
        marks: b.marks || '', pipeIdMm: numericValue(b.pipeId), pipeC: numericValue(b.pipeC),
        elevM: numericValue(b.elev, { allowNegative: true }), offsetM: numericValue(b.offset),
        unequal: !!b.unequal, distances: b.distances || null, distAuto: b.distAuto !== false })),
      pipeIdMm: numericValue(st.IDmm), pipeC: numericValue(st.C),
      lineStartPsi: base == null ? null : metric ? base / PSI_TO_BAR : base,
      wellFlowM3h: q == null ? null : metric ? q : q * GPM_TO_M3H,
      revH100: numericValue(st.revH100), dropM: numericValue(st.dropM),
      sprinklerFamily: st.family || null, sprinklerSystem: st.system || null,
      regulator: st.regulatorPosition === 'outlet' || regSet != null ? {
        model: st.regulatorModel || 'auto',
        setPsi: regSet == null ? null : metric ? regSet / PSI_TO_BAR : regSet,
        minGpm: numericValue(st.regFlowMin), maxGpm: numericValue(st.regFlowMax) }
        : { model: null, setPsi: null, minGpm: null, maxGpm: null } };
  }
  document.addEventListener('DOMContentLoaded', () => {
    fillFamilies();
    /* صفحة جديدة: افتراضي نسبة التشكيل الخطي 0، قبل أن يكتب
       فوقها حفظ محلي أو رابط صريح. */
    if ($('shape')) $('shape').value = '0';
    renderSpanBoxes(); syncRecipe(); applyUnitLabels();
    loadState();
    if (importedFromLink || technicianMode) { hasCalculated = true; calcAttempted = true; }
    /* طية الرياح مطوية افتراضيًا، وتفتح فقط إن وُجدت بيانات رياح محفوظة/منقولة */
    if ($('windFold') && (($('placeName') && $('placeName').value.trim()) ||
        ($('windManual') && $('windManual').value !== '') ||
        ($('windLat') && $('windLat').value !== ''))) $('windFold').open = true;
    run(false);
    renderViewBoxes(); renderDeviceRecord(); renderSavedDesigns(); applyViews();
    if (hasCalculated) {
      if ($('viewPanel')) $('viewPanel').hidden = true;
      if ($('viewLine')) $('viewLine').hidden = false;
    }
    if (technicianMode) {
      document.body.classList.add('technician');
      ['inputsPanel','inputsLine','savedDesignsPanel'].forEach(id => { if ($(id)) $(id).hidden = true; });
      if ($('viewPanel')) $('viewPanel').hidden = true;
      if ($('viewLine')) $('viewLine').hidden = true;
      document.querySelectorAll('#calcMobile,.result-jump,.action-bar #copyLink,.action-bar #techLink,.action-bar #refresh')
        .forEach(el => { el.hidden = true; });
    }
    const doCalc = () => {
      calcAttempted = true;
      editingInputs = false; hasCalculated = true; recordEvent(); run(true);
      if ($('viewPanel') && !technicianMode) $('viewPanel').hidden = false;
      if ($('viewLine')) $('viewLine').hidden = true;
      renderViewBoxes(); applyViews();
    };
    if ($('calcMobile')) $('calcMobile').addEventListener('click', doCalc);
    if ($('calcMain')) $('calcMain').addEventListener('click', doCalc);
    document.querySelectorAll('[data-jump-view]').forEach(btn =>
      btn.addEventListener('click', () => jumpToResult(btn.dataset.jumpView, btn.dataset.jumpTarget)));
    if ($('installJumpForm')) $('installJumpForm').addEventListener('submit', e => {
      e.preventDefault();
      const input = $('installJumpOutlet'), msg = $('installJumpMsg');
      const max = input ? Number(input.dataset.maxOutlet || 0) : 0;
      const parsed = parseNumberInput(input ? input.value : '',
        { required: true, label: 'رقم المخرج', integer: true, min: 1 });
      if (parsed.error || !max || parsed.value > max) {
        if (msg) msg.textContent = max ? 'اكتب رقم مخرج من 1 إلى ' + max + '.' : 'احسب الأول.';
        if (input) input.focus();
        return;
      }
      if (msg) msg.textContent = '';
      jumpToResult('install', 'outlet-' + parsed.value);
    });
    $('refresh').addEventListener('click', doCalc);
    if ($('fillExample')) $('fillExample').addEventListener('click', () => {
      const m = units === 'metric';
      const vals = { Q: m ? '227.1247' : '1000', IDmm: '150', C: '150', dropM: '1.8',
        dropHoseIdMm: '', dropHoseLengthM: '', dropHoseC: '', dropFittingK: '', baseP: '', endP: m ? '1.0342' : '15', endBasis: 'pipe', marks: '', system: 'senninger_up3',
        family: 'senninger.super_spray', minSize: '5', shape: '0', roundingMode: 'nearest', cap14: '', regSet: '',
        regulatorPosition: 'none', regulatorModel: 'auto', regFlowMin: '', regFlowMax: '', elevationMode: 'flat', slopePct: '', pipeH: '',
        clearance: '', revH100: '12', lastTowerR: '', sectorAngle: '360', pcAngle: '180' };
      Object.entries(vals).forEach(([id, v]) => { if ($(id)) $(id).value = v; });
      if ($('autosys')) $('autosys').checked = true;
      if ($('allowHalfSizes')) $('allowHalfSizes').checked = false;
      spanBoxes = Array.from({ length: 6 }, () =>
        ({ len: 50, cnt: 25, plugs: [], marks: '', unequal: false, distances: null, distAuto: true, offset: '', elev: '', pipeId: '', pipeC: '' }));
      openSpan = 0; touchBoxes();
      calcAttempted = false; touchedFields.clear();
      hasCalculated = false; editingInputs = false;
      if ($('inputsPanel')) $('inputsPanel').hidden = false;
      if ($('inputsLine')) $('inputsLine').hidden = true;
      renderSpanBoxes(); syncRecipe(); applyUnitLabels(); saveState(); run(false);
      renderViewBoxes(); applyViews();
    });
    if ($('applyPipeIdHelper')) $('applyPipeIdHelper').addEventListener('click', () => {
      const status = $('pipeIdHelperStatus');
      const outerEl = $('pipeOuterMm'), wallEl = $('pipeWallMm');
      try {
        const helper = pipeInnerDiameterMm(outerEl ? outerEl.value : '',
          wallEl ? wallEl.value : '');
        const previous = $('IDmm') ? $('IDmm').value.trim() : '';
        if ($('IDmm')) $('IDmm').value = String(helper.innerMm);
        touchedFields.add('IDmm'); setFieldError('IDmm', '');
        setFieldError('pipeOuterMm', ''); setFieldError('pipeWallMm', '');
        if (status) status.textContent = 'القطر الداخلي = ' + helper.outerMm +
          ' − 2×' + helper.wallMm + ' = ' + helper.innerMm + ' مم، واتملت خانته بالزر.' +
          (previous && previous !== String(helper.innerMm)
            ? ' القيمة السابقة كانت ' + previous + ' مم.' : '');
        saveState(); run(false);
      } catch (e) {
        const outerParsed = parseNumberInput(outerEl ? outerEl.value : '',
          { required: true, label: 'القطر الخارجي للأنبوب', min: 0, exclusiveMin: true });
        const wallParsed = parseNumberInput(wallEl ? wallEl.value : '',
          { required: true, label: 'سماكة جدار الأنبوب', min: 0, exclusiveMin: true });
        setFieldError('pipeOuterMm', outerParsed.error ? outerParsed.message : '');
        setFieldError('pipeWallMm', wallParsed.error ? wallParsed.message :
          (!outerParsed.error ? e.message : ''));
        if (status) status.textContent = e.message + ' لم تتغير خانة القطر الداخلي.';
        const focusEl = outerParsed.error ? outerEl : wallEl;
        if (focusEl) focusEl.focus();
      }
    });
    /* مغادرة حقل = إظهار خطئه هو فقط قبل أول حساب */
    document.querySelectorAll('.inputs input,.inputs select,.inputs textarea').forEach(el => {
      if (!el.id || ['pipeOuterMm', 'pipeWallMm'].includes(el.id)) return;
      el.addEventListener('blur', () => markTouched(el.id === 'spans' ? 'spans' : el.id));
    });
    document.querySelectorAll('[data-preset]').forEach(btn =>
      btn.addEventListener('click', () => {
        selectedViews = [...VIEW_PRESETS[btn.dataset.preset]];
        try { localStorage.setItem(VIEWS_KEY, JSON.stringify(selectedViews)); } catch (e) {}
        renderViewBoxes(); applyViews();
      }));
    if ($('applyViews')) $('applyViews').addEventListener('click', () => {
      if ($('viewPanel')) $('viewPanel').hidden = true;
      if ($('viewLine')) $('viewLine').hidden = false;
      renderViewLine(); applyViews();
      const first = document.querySelector('[data-view]:not([hidden])');
      if (first) first.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    const unitBtn = (id, u) => { const el = $(id); if (el) el.addEventListener('click', () => {
      convertUnitInputs(u); saveState();
      if (editingInputs) markStale(); else run(false);
      syncUnitButtons();
    }); };
    function syncUnitButtons() {
      [['unitMetric','metric'],['unitImperial','imperial'],['unitMetric2','metric'],['unitImperial2','imperial'],
       ['unitMetric3','metric'],['unitImperial3','imperial']]
        .forEach(([id, u]) => { const el = $(id); if (el) el.classList.toggle('on', units === u); });
    }
    unitBtn('unitMetric2', 'metric'); unitBtn('unitImperial2', 'imperial');
    unitBtn('unitMetric3', 'metric'); unitBtn('unitImperial3', 'imperial'); syncUnitButtons();
    $('unitMetric').addEventListener('click', () => { convertUnitInputs('metric'); saveState(); run(false); });
    $('unitImperial').addEventListener('click', () => { convertUnitInputs('imperial'); saveState(); run(false); });
    $('addSpan').addEventListener('click', () => {
      touchBoxes();
      spanBoxes.push({ len: '', cnt: '', plugs: [], marks: '', unequal: false, distances: null, distAuto: true, offset: '', elev: '', pipeId: '', pipeC: '' });
      renderSpanBoxes(); syncRecipe(); saveState(); run(false);
    });
    $('removeSpan').addEventListener('click', () => {
      if (spanBoxes.length > 1) { touchBoxes(); spanBoxes.pop(); }
      renderSpanBoxes(); syncRecipe(); saveState(); run(false);
    });
    document.querySelectorAll('.chip-btn').forEach(btn => btn.addEventListener('click', () => {
      const cur = $('spans').value.trim();
      $('spans').value = cur ? cur + '\n' + btn.dataset.recipe : btn.dataset.recipe;
      if (recipeStaleError) recipeEditedWhileStale = true;
      recipeLive();
    }));
    $('spans').addEventListener('input', () => {
      if (recipeStaleError) recipeEditedWhileStale = true;
      recipeLive();
    });
    $('applyRecipe').addEventListener('click', () => {
      calcAttempted = true; touchedFields.add('spans');
      /* ممنوع الكتابة فوق مربعات أحدث من النص: التطبيق يُرفض حتى تتزامن أو يُعدَّل النص يدويًا */
      if (boxesRev > recipeRev && !recipeEditedWhileStale) {
        const err = $('err-recipe');
        err.textContent = 'لن تُطبق الوصفة: مربعات البحور أحدث من النص، وتطبيقها يمسح تعديلات المربعات. ' +
          (recipeStaleError || 'أصلح المربعات حتى تتزامن الوصفة، أو عدّل النص بنفسك أولًا.');
        err.hidden = false; $('spans').classList.add('bad'); $('spans').focus();
        return;
      }
      const spans = recipeLive();
      if (!spans) { $('spans').focus(); return; }
      touchBoxes();
      spanBoxes = boxesFromSpans(spans);
      renderSpanBoxes(); syncRecipe(); saveState(); run(true);
    });
    document.querySelectorAll('.inputs input,.inputs select').forEach(el =>
      el.addEventListener('change', () => {
        if (['pipeOuterMm', 'pipeWallMm'].includes(el.id)) return;
        if (el.id) touchedFields.add(el.id);
        if (['family', 'system', 'autosys'].includes(el.id)) {
          /* نوع الرشاش يطبق فورًا حتى أثناء تعديل المدخلات، لا ينتظر «احسب» */
          syncSprinklerSelection(el.id);
          const family = FAMILIES_DATA.find(f => f.id === famSel.value);
          if (family && family.system !== sysSel.value) calcAttempted = true;
          saveState(); run(false, true); return;
        }
        if (el.id === 'regulatorPosition' && REGULATOR_POSITIONS.includes(el.value)) {
          legacySpanRegulatorPending = false; renderLegacyRegulatorNote();
        }
        if (el.id === 'regSet' && el.value.trim() !== '' && !legacySpanRegulatorPending &&
            $('regulatorPosition') && $('regulatorPosition').value === 'none')
          $('regulatorPosition').value = 'outlet';
        saveState(); run(false);
      }));
    const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
    on('csv', 'click', () => {
      if (!last) return;
      const blockers = outputBlockers(last);
      if (blockers.length) {
        alert('CSV محجوب بمانع — لا مقاسات ولا أعداد حتى يزول المانع:\n' +
          blockers.map(w => w.text).join('\n'));
        return;
      }
      const blob = new Blob(['\ufeff' + toCSV(last, lastMeta)], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = 'pivot-nozzle-sheet.csv'; a.click(); URL.revokeObjectURL(a.href);
    });
    function openPrintChoice() {
      calcAttempted = true;
      if (!hasCalculated) { hasCalculated = true; editingInputs = false; run(false); }
      const pc = $('printChoice'), gate = $('calcGate');
      if (!pc) { document.body.classList.add('print-full'); window.print(); return; }
      if (gate) gate.hidden = false;
      pc.hidden = false;
      const msg = $('printBlockerMsg');
      if (msg) {
        msg.hidden = !lastBlockers.length;
        msg.textContent = lastBlockers.length
          ? 'تحذير مانع: الشيت وقائمة المواد وCSV والطباعة محجوبة حتى يزول المانع؛ الطباعة ستخرج إشعار المانع فقط (' +
            lastBlockers.map(w => w.code).join('، ') + ').' : '';
      }
      pc.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    function doPrint(mode) {
      calcAttempted = true;
      if (!editingInputs) run(false); else stampPrintStale();
      document.body.classList.toggle('print-full', mode === 'full');
      document.body.classList.toggle('print-partial', mode === 'partial');
      document.body.classList.toggle('print-blocked', lastBlockers.length > 0);
      const head = $('partialPrintHead');
      if (head && last) {
        /* سطر الأساس ينتهي أصلًا بـ«إصدار N» فلا يُلحق به إصدار ثانٍ، التاريخ فقط */
        head.innerHTML = '<h2>سَيل — طباعة جزئية (المعروض فقط)</h2><p>' +
          esc($('basisLine') ? $('basisLine').textContent : '') +
          ' — ' + new Date().toLocaleDateString('ar-EG') + '</p>' +
          (last.basePInput == null ? '<p><b>تحذير الضغط عند أول الخط:</b> خانة الضغط عند أول الخط فارغة، فالمقاسات مبنية على قيمة محسوبة للضغط عند أول الخط وليس على ضغط مدخل حقيقي عند أول الخط.</p>' : '') +
          (visibleWarnings(last.warnings).length ? '<h3>التحذيرات</h3><ul>' +
            visibleWarnings(last.warnings)
              .map(w => '<li><b>' + WARNING_KIND_AR[warningKind(w)] + ':</b> ' + esc(w.text) + '</li>').join('') + '</ul>' : last.basePInput == null ? '' : '<p>لا تحذيرات خطر فعلي.</p>') +
          (lastBlockers.length ? '<p><b>تحذير مانع: الشيت وقائمة المواد وCSV والطباعة محجوبة؛ لا مقاسات ولا أعداد في هذه الطباعة.</b></p>' : '') +
          (editingInputs ? '<p><b>غير محدثة — المدخلات معدّلة بعد آخر حساب.</b></p>' : '') +
          '<p>النتائج تقديرية نظرية، ويُنصح بمراجعة مهندس الري وقياسات ميدانية قبل التنفيذ.</p>';
      }
      if ($('printChoice')) $('printChoice').hidden = true;
      window.print();
    }
    on('savedDesignsBtn', 'click', () => {
      const panel = $('savedDesignsPanel'); if (!panel) return;
      panel.hidden = !panel.hidden;
      $('savedDesignsBtn').setAttribute('aria-expanded', String(!panel.hidden));
      if (!panel.hidden) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    on('moreBtn', 'click', () => {
      const menu = $('actionMenu'); if (!menu) return;
      menu.hidden = !menu.hidden;
      $('moreBtn').setAttribute('aria-expanded', String(!menu.hidden));
    });
    document.querySelectorAll('#actionMenu button').forEach(b =>
      b.addEventListener('click', () => {
        if ($('actionMenu')) $('actionMenu').hidden = true;
        if ($('moreBtn')) $('moreBtn').setAttribute('aria-expanded', 'false');
      }));
    document.addEventListener('click', e => {
      const menu = $('actionMenu');
      if (menu && !menu.hidden && !e.target.closest('.action-bar')) {
        menu.hidden = true;
        if ($('moreBtn')) $('moreBtn').setAttribute('aria-expanded', 'false');
      }
    });
    on('print', 'click', openPrintChoice);
    on('printBtn', 'click', openPrintChoice);
    on('printShown', 'click', () => doPrint('partial'));
    on('printFull', 'click', () => doPrint('full'));
    on('printCancel', 'click', () => { if ($('printChoice')) $('printChoice').hidden = true; });
    on('copyLink', 'click', async () => {
      const link = designLink();
      try { await navigator.clipboard.writeText(link); $('copyLink').textContent = 'نُسخ الرابط'; }
      catch (e) { prompt('انسخ رابط التصميم:', link); }
      setTimeout(() => { $('copyLink').textContent = 'نسخ رابط'; }, 2000);
    });
    on('techLink', 'click', async () => {
      const link = designLink({ tech: true, includeProject: false });
      try { await navigator.clipboard.writeText(link); $('techLink').textContent = 'نُسخ رابط الفني'; }
      catch (e) { prompt('انسخ رابط الفني (تركيب للقراءة فقط):', link); }
      setTimeout(() => { $('techLink').textContent = 'رابط فني'; }, 2000);
    });
    on('saveDesign', 'click', () => {
      const name = normalizeSavedDesignName($('savedDesignName') ? $('savedDesignName').value : '');
      if (!name) { savedDesignMessage('اكتب اسم التصميم أولًا، مثل: رشاش ٧'); $('savedDesignName').focus(); return; }
      if (savedDesigns.some(d => d.name === name) &&
          !confirm('فيه تصميم محفوظ باسم «' + name + '». أكتب فوقه بالتصميم الحالي؟')) return;
      let state = collectState();
      const selectedDevice = window.SaylDevices && window.SaylDevices.selected();
      if (selectedDevice && window.SaylDevices.stripSheetDeviceFacts)
        state = window.SaylDevices.stripSheetDeviceFacts(state, selectedDevice);
      try { state.recipe = spansToRecipe(spanBoxes.map(boxToSpan)); } catch (e) { delete state.recipe; }
      if (setSavedDesigns(upsertSavedDesign(savedDesigns, name, state,
          { deviceId: selectedDevice ? selectedDevice.id : undefined }),
          'اتحفظ التصميم «' + name + '» على الجهاز.'))
        $('savedDesignName').value = name;
    });
    on('savedDesignName', 'keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); $('saveDesign').click(); }
    });
    on('savedDesignList', 'click', e => {
      const btn = e.target.closest('[data-design-action]'); if (!btn) return;
      const design = savedDesigns.find(d => d.id === btn.dataset.designId); if (!design) return;
      if (btn.dataset.designAction === 'load') {
        importedFromLink = false; linkVersion = null; transferredFrom = null;
        const profile = design.deviceId && window.SaylDevices
          ? window.SaylDevices.load().devices.find(d => d.id === design.deviceId) : null;
        if (profile && window.SaylDevices.select) window.SaylDevices.select(profile.id);
        applyState(composeSavedDesignState(design, profile));
        if (design.deviceId)
          document.dispatchEvent(new CustomEvent('sayl:apply-device',
            { detail: { id: design.deviceId, skipApply: true } }));
        hasCalculated = true; editingInputs = false; calcAttempted = true;
        if ($('savedDesignName')) $('savedDesignName').value = design.name;
        if ($('inputsPanel')) $('inputsPanel').hidden = false;
        if ($('inputsLine')) $('inputsLine').hidden = true;
        saveState(); renderSpanBoxes(); syncRecipe(); run(false);
        renderViewBoxes(); applyViews(); renderDeviceRecord();
        savedDesignMessage('اتحمّل التصميم «' + design.name + '».');
      } else if (btn.dataset.designAction === 'rename') {
        const next = prompt('اسم التصميم الجديد:', design.name);
        if (next == null) return;
        const renamed = renameSavedDesign(savedDesigns, design.id, next);
        if (!renamed) { savedDesignMessage('الاسم فاضي أو مستخدم لتصميم تاني.'); return; }
        if (setSavedDesigns(renamed, 'اتغير اسم التصميم إلى «' + normalizeSavedDesignName(next) + '».') &&
            $('savedDesignName') && $('savedDesignName').value === design.name)
          $('savedDesignName').value = normalizeSavedDesignName(next);
      } else if (btn.dataset.designAction === 'delete') {
        if (!confirm('أحذف التصميم المحفوظ «' + design.name + '»؟')) return;
        setSavedDesigns(deleteSavedDesign(savedDesigns, design.id),
          'اتحذف التصميم «' + design.name + '».');
      }
    });
    on('exportRecord', 'click', () => {
      saveState();
      const payload = window.SaylDevices && window.SaylDevices.buildFullExport
        ? window.SaylDevices.buildFullExport()
        : { kind: 'sayl-full-export', record: deviceRecord() ||
            { name: $('metaDevice').value.trim(), version: currentVersion() },
            state: stripProjectData(collectState(), true),
            savedDesigns: savedDesignsForShare(savedDesigns, true) };
      if (!payload.deviceRecord) {
        payload.deviceRecord = deviceRecord() ||
          { name: $('metaDevice').value.trim(), version: currentVersion() };
        payload.record = payload.deviceRecord;
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = 'sayl-full-export.json'; a.click(); URL.revokeObjectURL(a.href);
    });
    on('importRecordFile', 'change', async e => {
      const file = e.target.files && e.target.files[0]; if (!file) return;
      try {
        const payload = JSON.parse(await file.text());
        if (!payload || typeof payload !== 'object') throw new Error('ملف JSON مش صالح');
        if (!window.SaylDevices || !window.SaylDevices.mergeFullImport)
          throw new Error('وحدة ملف الجهاز غير محملة');
        const merged = window.SaylDevices.mergeFullImport(payload);
        importedFromLink = false; linkVersion = null;
        savedDesigns = sanitizeSavedDesigns(merged.savedDesigns);
        const importState = { ...(merged.sheetState || {}) };
        delete importState.savedDesigns;
        applyState(importState); hasCalculated = true; editingInputs = false;
        setSavedDesigns(savedDesigns,
          'اتدمج JSON الشامل بلا حذف وبلا استبدال؛ التعارض بقى نسخة إضافية.');
        renderSpanBoxes(); syncRecipe(); run(false); renderViewBoxes(); applyViews(); renderDeviceRecord();
        document.dispatchEvent(new CustomEvent('sayl:apply-device', { detail: {} }));
      } catch (err) { alert('تعذر استيراد JSON الشامل: ' + err.message); }
      e.target.value = '';
    });
    on('windFetch', 'click', fetchWind);
    ['windFetchPeriodType','windSeasonStart','windSeasonEnd'].forEach(id => on(id, 'change', async () => {
      saveState();
      if (mapPin) { try { await fetchWindAt(mapPin.lat, mapPin.lon, 'موضع الدبوس على الخريطة'); }
        catch (e) { windFetchError(e); } }
    }));
    on('windManual', 'input', showManualWind);
    on('windPeriodType', 'change', showManualWind);
    on('windPeriodDate', 'input', showManualWind);
    on('placeName', 'keydown', e => { if (e.key === 'Enter') { e.preventDefault(); fetchWind(); } });
    on('windMapBox', 'click', async e => {
      const r = $('windMapBox').getBoundingClientRect();
      const c = coordsFromMapClick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height,
        mapCenter.lat, mapCenter.lon, mapSpan.lat, mapSpan.lon);
      setWindPin(c.lat, c.lon);
      $('windResult').textContent = 'وُضع الدبوس — جارٍ جلب متوسط الرياح من Open-Meteo ERA5…';
      try { await fetchWindAt(c.lat, c.lon, 'موضع الدبوس على الخريطة'); }
      catch (err) { windFetchError(err); }
    });
    on('windZoomIn', 'click', () => {
      mapSpan = { lat: Math.max(0.02, mapSpan.lat / 2), lon: Math.max(0.03, mapSpan.lon / 2) };
      renderWindMap();
    });
    on('windZoomOut', 'click', () => {
      mapSpan = { lat: Math.min(60, mapSpan.lat * 2), lon: Math.min(90, mapSpan.lon * 2) };
      renderWindMap();
    });
    if ($('windLat') && $('windLat').value !== '' && $('windLon') && $('windLon').value !== '')
      setWindPin(fieldValue('windLat', { allowNegative: true }), fieldValue('windLon', { allowNegative: true }));
    else renderWindMap();
    /* الطباعة كاملة والشاشة مختصرة: افتح كل المطوي (ومنها details.more-details)
       قبل الطباعة وأعد حالته بعدها. */
    let printFolded = [];
    window.addEventListener('beforeprint', () => {
      calcAttempted = true;
      if (!document.body.classList.contains('print-partial'))
        document.body.classList.add('print-full');
      if (!editingInputs) run(false); /* معلومات الجهاز ونوع الرشاش بأحدث قيم قبل الطباعة */
      else stampPrintStale();
      document.body.classList.toggle('print-blocked', lastBlockers.length > 0);
      if (!last) stampPrintStale();
      if (printFolded.length) return;
      printFolded = Array.from(document.querySelectorAll('details:not([open])'));
      printFolded.forEach(d => { d.open = true; });
    });
    window.addEventListener('afterprint', () => {
      printFolded.forEach(d => { d.open = false; });
      printFolded = [];
    });
  });
}
if (typeof module !== 'undefined') module.exports = { design, forward, roundNozzleSize, normalizeAllowHalfSizes, halfSizesAllowed, nozzleCoeff, continuousNozzleSize, flowBasisFor, flowCoeffApproximate, FLOW_TABLES, UP3_SIZE_K, UP3_HALF_K, NELSON_SIZE_K, KOMET_SIZE_K, RAINTEK_RVN_SIZE_K, checkRegulator, REGULATOR_MODELS, REGULATOR_MODEL_IDS, regulatorFlowRange, verifyInstallation,
  assertSameSystem, convertSize, sizeDiameterMm, resolveSprinklerSelection,
  DEFAULT_FAMILY_BY_SYSTEM, toCSV, hwPsi, pipeInnerDiameterMm, positions, SYSTEMS, FAMILIES: FAMILIES_DATA,
  sizeColor, spanReport, timingTable, materialsList, profileSVG, rateStripSVG, reportMeta, metricSummary,
  parsePlugPattern, parseOutletMarks, formatOutletMarks, addAlternatePlugs, parseSpansText, normalizeSpan, statusAr, basisAr, normalizeDigits, windAdvice,
  windManualTag, windFetchRange, neoPrintHTML, windArchiveUrl, parseWindArchive, fetchWindMean, osmEmbedUrl, coordsFromMapClick, isFamilyVisible, VISIBLE_FAMILIES,
  validateInputs, normalizeDropHose, dropHoseLossPsi, spanPipeSpecs, pipeLossBetween, pipeCumAt, pipeVelocityMps, PIPE_VELOCITY_WARN_MPS, REGULATOR_MARGIN_BASIS, normalizeElevation, elevationProfile, representativePressurePsi, invertRepresentativePressurePsi, ELEVATION_AZIMUTH_SAMPLES, ELEVATION_NO_REGULATOR_TEXT, ELEVATION_MODES, REGULATOR_POSITIONS, LEGACY_SPAN_REGULATOR_POSITION, LEGACY_SPAN_REGULATOR_TEXT, spansToRecipe, recipeLines, distSumInfo, autoDistances, distTolerance,
  VIEW_DEFS, VIEW_PRESETS, DEFAULT_VIEWS, RESULT_DEFS, DEFAULT_RESULTS, withDefaultResults, BLOCKING_CODES, blockingWarnings, outputBlockers, warningTarget,
  ASSUMPTION_CODES, INFO_CODES, warningKind, visibleWarnings, resultStatus, stripProjectData, stateHash, sanitizeState, normalizeSavedDesignName, sanitizeSavedDesigns,
  upsertSavedDesign, renameSavedDesign, deleteSavedDesign, mergeSavedDesigns, savedDesignsForShare,
  deviceProfileSheetState, composeSavedDesignState };
