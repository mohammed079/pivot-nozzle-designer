'use strict';
const assert = require('assert');
const fs = require('fs'), path = require('path');
const { design, checkRegulator, verifyInstallation, assertSameSystem, convertSize,
  resolveSprinklerSelection, roundNozzleSize, nozzleCoeff, continuousNozzleSize, flowBasisFor, flowCoeffApproximate, FLOW_TABLES, UP3_SIZE_K, UP3_HALF_K, NELSON_SIZE_K, KOMET_SIZE_K, RAINTEK_RVN_SIZE_K, toCSV, pipeInnerDiameterMm,
  sizeColor, spanReport, timingTable, materialsList, profileSVG, rateStripSVG, reportMeta,
  parsePlugPattern, parseOutletMarks, formatOutletMarks, parseSpansText, positions, statusAr, basisAr, metricSummary, FAMILIES,
  normalizeDigits, validateInputs, deviceProfileSheetState, composeSavedDesignState, neoPrintHTML, VIEW_PRESETS, DEFAULT_VIEWS, DEFAULT_RESULTS, withDefaultResults, blockingWarnings, outputBlockers, warningTarget, warningKind, visibleWarnings, resultStatus, stripProjectData, sanitizeState, sanitizeSavedDesigns, upsertSavedDesign, renameSavedDesign, deleteSavedDesign, mergeSavedDesigns, savedDesignsForShare, windAdvice, windManualTag, windFetchRange, windArchiveUrl, parseWindArchive, fetchWindMean, osmEmbedUrl, coordsFromMapClick, spansToRecipe, recipeLines, distSumInfo, autoDistances, distTolerance, normalizeSpan, isFamilyVisible, VISIBLE_FAMILIES } = require('../app.js');
const { speedTable, flowToM3h, m3hToFlow, m3ToGallons, gallonsToM3, SPEED_DEVICES_KEY,
  sanitizeSpeedDevices, upsertSpeedDevice } = require('../speed.js');
const { areaCalc, sanitizeAreaState, areaStateToHash, areaStateFromHash, AREA_DEFAULTS,
  parseAreaLengthsText, areaCsvText, areaExcelText, areaToSheetState,
  AREA_CIRCLE_COLORS, areaStripGeometry, areaStripPath, areaChordLinePath,
  areaZoomStripGeometry } = require('../area.js');
const { parseNumberInput, normalizeNumberText, NUMBER_UNREADABLE } = require('../units.js');
let pass = 0; const failures = [];
function t(name, fn) {
  try { fn(); pass++; console.log('PASS', name); }
  catch (e) { failures.push({ name, error: e }); console.log('FAIL', name, '-', e && e.message); }
}
process.on('unhandledRejection', e => {
  failures.push({ name: 'async', error: e });
  console.log('FAIL async -', e && e.message);
  process.exitCode = 1;
});
const base = { Q: 1000, spans: Array(6).fill([50, 25]), IDmm: 150, C: 150, dropM: 1.8,
  endP: 15, endBasis: 'pipe', systemId: 'senninger_up3', familyId: 'senninger.super_spray' };

t('مجموع التصرف المطلوب = التصرف الثابت', () => {
  const r = design(base);
  assert.ok(Math.abs(r.rows.reduce((a, x) => a + x.qReq, 0) - 1000) < 1e-6);
});
t('بحر أول بلا بخاخات 54.6×0: طول واحتكاك فقط بلا مواضع ولا مسافات ولا توزيع', () => {
  const spans = [[54.6, 0], [54, 30], [54, 30], [54, 30]];
  const r = design({ ...base, spans });
  assert.ok(Math.abs(r.L - 216.6) < 1e-9, 'طول البحر الصفر داخل طول الجهاز');
  assert.strictEqual(r.rows.length, 90);
  assert.ok(r.rows.every(x => x.span > 1), 'لا صفوف توزيع للبحر الصفر');
  assert.deepStrictEqual(r.spanMeta.map(m => m.pipeOutlets), [0, 30, 30, 30],
    'أعداد الأبراج التالية كما هي');
  assert.strictEqual(r.spanMeta[0].outletStepM, null);
  assert.strictEqual(r.spanMeta[0].sprinklerSpacingMeanM, null);
  assert.ok(Math.abs(r.rows[0].b0 - 54.6) < 1e-9, 'حلقة أول رشاش تبدأ بعد البحر الصفر');
  assert.ok(Math.abs(r.rows[0].sprinklerSpacing - 1.8) < 1e-9, 'مسافة أول رشاش داخل بحره');
  const sr = spanReport(r);
  assert.strictEqual(sr[0].qRequiredGpm, 0);
  assert.ok(sr[0].cumFrictionPsi > 4 && sr[0].spanFrictionPsi > 4,
    'احتكاك البحر الصفر محسوب ويظهر في التقرير');
  assert.ok(Math.abs(sr[0].cumFrictionPsi - r.spanMeta[0].cumFrictionPsi) < 1e-9);
  assert.strictEqual(spansToRecipe(spans).split('\n')[0], '54.6x0');
  assert.deepStrictEqual(parseSpansText('٥٤٫٦×٠')[0].slice(0, 2), [54.6, 0]);
  const neo = neoPrintHTML(r, {});
  assert.ok(neo.includes('بحر بلا بخاخات') && !neo.includes('NaN') && !neo.includes('Infinity'),
    'يظهر في تقرير الطباعة بلا قيم فاسدة');
  assert.throws(() => design({ ...base, spans: [[54.6, 0]] }), /لا رشاشات/);
});
t('مقاسات موجودة كاملة بلا إجبار تدرج وبداية داخل الجدول', () => {
  const r = design(base);
  assert.ok(r.rows.every(x => Number.isInteger(x.nFull) && x.nFull >= 4 && x.nFull <= 25));
  assert.strictEqual(r.roundingMode, 'nearest');
  assert.strictEqual(r.cap14, null);
});
t('تحذير تباعد 4.19 م', () => {
  const r = design({ ...base, Q: 300, spans: [[54.5, 13], [54.5, 30]] });
  assert.ok(r.warnings.some(w => w.code === 'FAMILY_SPACING'));
});
t('رفض خلط نظامي المقاسات برسالة عربية وكود داخلي فقط', () => {
  const isMismatch = e => e.code === 'SIZE_SYSTEM_MISMATCH' && !/MISMATCH/.test(e.message) && /[\u0600-\u06FF]/.test(e.message);
  assert.throws(() => assertSameSystem('senninger_up3', 'nelson_3tn_3nv'), isMismatch);
  assert.throws(() => design({ ...base, systemId: 'nelson_3tn_3nv' }), isMismatch);
  const c = convertSize('senninger_up3', 'nelson_3tn_3nv', 12);
  assert.ok(Math.abs(c.n - 24) < 1e-9 && Math.abs(c.diameterMm - 4.7625) < 1e-9);
});
t('تغيير ماركة/نوع الرشاش يطبق في الاتجاهين ويغير أرقام الحساب', () => {
  const byBrand = resolveSprinklerSelection({ changed: 'system',
    systemId: 'nelson_3tn_3nv', familyId: 'senninger.super_spray', autosys: true, minSize: 5 });
  assert.deepStrictEqual(byBrand,
    { systemId: 'nelson_3tn_3nv', familyId: 'nelson.d3000', minSize: 9 },
    'تغيير الماركة لا يرجع بصمت إلى Senninger');
  const byFamily = resolveSprinklerSelection({ changed: 'family',
    systemId: 'senninger_up3', familyId: 'komet.kpt', autosys: true, minSize: 5 });
  assert.deepStrictEqual(byFamily,
    { systemId: 'komet_rapid_fit', familyId: 'komet.kpt', minSize: 10 });
  const gate = resolveSprinklerSelection({ changed: 'system',
    systemId: 'nelson_3tn_3nv', familyId: 'senninger.super_spray', autosys: false, minSize: 5 });
  assert.deepStrictEqual(gate,
    { systemId: 'nelson_3tn_3nv', familyId: 'senninger.super_spray', minSize: 5 },
    'إلغاء المطابقة يبقي الاختيار لبوابة الخلط لا يعيده خفية');
  const before = design(base);
  const after = design({ ...base, systemId: byBrand.systemId,
    familyId: byBrand.familyId, minSize: byBrand.minSize });
  assert.strictEqual(before.family.brand, 'Senninger');
  assert.strictEqual(after.family.brand, 'Nelson');
  assert.ok(Math.abs(before.avgFull - 13.7067) < 0.01 && Math.abs(after.avgFull - 27.68) < 0.01,
    `متوسط المقاس ${before.avgFull} -> ${after.avgFull}`);
  assert.strictEqual(Math.max(...before.rows.map(x => x.nFull)), 21);
  assert.strictEqual(Math.max(...after.rows.map(x => x.nFull)), 42);
  assert.ok(Math.abs(before.forward.Q - 1004.75) < 0.01 &&
    Math.abs(after.forward.Q - 1002.42) < 0.01, 'التصرف الأمامي يتغير مع النوع');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const sheet = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  assert.ok(app.includes("syncSprinklerSelection(el.id)") && app.includes('run(false, true)'),
    'تغيير النوع يعيد الحساب فورًا حتى أثناء التعديل');
  assert.ok(!app.includes("if (family && $('autosys').checked) sysSel.value = family.system"),
    'لا إعادة صامتة لاختيار الماركة داخل run');
  assert.ok(/app\.js\?v=[^"']*shaqran-compose/.test(sheet), 'كسر كاش أحدث دفعة منشورة');
  assert.strictEqual(resolveSprinklerSelection({ changed: 'family',
    systemId: 'senninger_up3', familyId: 'senninger.ldn_triple', autosys: true, minSize: 5 }).minSize,
    20, 'تغيير العائلة يجعل minSize أدنى مقاسها المنشور');
  assert.strictEqual(resolveSprinklerSelection({ changed: 'family',
    systemId: 'senninger_up3', familyId: 'senninger.super_spray', autosys: true, minSize: 9 }).minSize,
    4, 'الرجوع لSuper Spray يعيد minSize إلى #4 الموجود في جدول UP3');
  assert.strictEqual(resolveSprinklerSelection({ changed: 'family',
    systemId: 'senninger_up3', familyId: 'senninger.ldn_triple', autosys: true,
    minSize: 6, convertMinSize: false }).minSize,
    6, 'مزامنة تحميل حفظ/رابط لا تمس minSize المحفوظ');
});
t('منظم ضبط10 عند دخول12 مرفوض وضبط6 يمر بهامش موسوم', () => {
  const bad = checkRegulator({ setPsi: 10, inletPsi: 12 });
  assert.strictEqual(bad.ok, false); assert.strictEqual(bad.needPsi, 15);
  const good = checkRegulator({ setPsi: 6, inletPsi: 12 });
  assert.strictEqual(good.ok, true); assert.strictEqual(good.marginPsi, 1);
  assert.ok(/هامش دخول 1/.test(good.marginLabel));
});
t('q طرف مرجعي 14.685 gpm ‏(2·Q·s/R)', () => {
  const q = 2 * 1160 * 2.03 / 320.7;
  assert.ok(Math.abs(q - 14.685) < 0.001, q);
  // ومحرك الموقع على بحور بتباعد 2.03 يعطي طرفًا قريبًا منه
  const spans = [[320.7, 158]]; // تباعد 2.03 م
  const r = design({ ...base, Q: 1160, spans, endP: 12 });
  assert.ok(Math.abs(r.rows[r.N - 1].qReq - 14.685) < 0.15, r.rows[r.N - 1].qReq);
});
t('انعكاس ترتيب المقاسات يُكشف بالمطابقة مخرجًا بمخرج', () => {
  const r = design(base);
  const installed = r.rows.map(x => x.nFull).reverse();
  const v = verifyInstallation(r.rows, installed);
  assert.strictEqual(v.ok, false); assert.ok(v.mismatches.length > 0);
  assert.strictEqual(v.reversedSuspected, true);
  const ok = verifyInstallation(r.rows, r.rows.map(x => x.nFull));
  assert.strictEqual(ok.ok, true);
});
t('part-circle/PLUG/dual لا تختفي من الشيت وCSV', () => {
  const r = design({ ...base, marks: { 25: 'pc', 75: 'plug', 150: 'dual' } });
  assert.strictEqual(r.rows[24].mark, 'pc');
  assert.strictEqual(r.rows[74].mark, 'plug'); assert.strictEqual(r.rows[74].nFull, null);
  assert.strictEqual(r.rows[149].mark, 'dual');
  assert.ok(Math.abs(r.rows.reduce((a, x) => a + x.qReq, 0) - 1000) < 1e-6, 'PLUG يعيد توزيع تصرفه');
  const csv = toCSV(r, 'test');
  assert.ok(csv.includes('part-circle') && csv.includes('PLUG') && csv.includes('dual'));
});
t('تشكيل خطي حرفي قبل الخطوات: عامل بالبعد وإعادة تطبيع بثبات المجموع', () => {
  const r0 = design({ ...base, shapePct: 0 }), r1 = design({ ...base, shapePct: 10 });
  assert.ok(Math.abs(r1.rows.reduce((a, x) => a + x.qReq, 0) - 1000) < 1e-6,
    'إعادة التطبيع تثبّت التصرف الكلي');
  r1.rows.forEach(x => assert.ok(
    Math.abs(x.shapeFactor - (1 + 0.1 * (2 * x.r / r1.L - 1))) < 1e-12,
    'عامل خطي حرفي عند مخرج ' + x.i));
  assert.ok(r1.rows[0].qReq < r0.rows[0].qReq);
  assert.ok(r1.rows[r1.N - 1].qReq > r0.rows[r0.N - 1].qReq);
  assert.ok(r1.shapeEffect.firstOutletQChangePct < 0);
  assert.ok(r1.shapeEffect.lastOutletQChangePct > 0);
  assert.ok(!Object.prototype.hasOwnProperty.call(r1, 'shapeFirstSpans'),
    'لا shapeFirstSpans في نتيجة التصميم');
  /* الخانة والحفظ والرابط: نسبة واحدة افتراضيها 0، وshapeFirst القديم يُسقط */
  const sheet = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  const report = fs.readFileSync(path.join(__dirname, '..', 'report.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(!sheet.includes('shapeFirst') && !report.includes('shapeFirst'),
    'لا خانة shapeFirst في الصفحتين');
  assert.ok(/id="shape"[^>]*value="0"[^>]*min="0"[^>]*max="30"/.test(sheet),
    'افتراضي النسبة 0 ومداها 0–30');
  assert.ok(/id="shape"[^>]*value="0"/.test(report), 'افتراضي النسبة 0 في التقرير');
  const cleanedOld = sanitizeState({ shapeFirst: '٢', shapeFirstManual: true, shape: '٢٠' });
  assert.strictEqual(cleanedOld.shape, '20', 'النسبة محفوظة ومطبعة من أرقام عربية');
  assert.ok(!Object.prototype.hasOwnProperty.call(cleanedOld, 'shapeFirst') &&
    !Object.prototype.hasOwnProperty.call(cleanedOld, 'shapeFirstManual'),
    'shapeFirst القديم وعلمه مسقطان من الحفظ والرابط');
  const oldSaved = sanitizeState({ Q: '980', shape: '20' });
  assert.strictEqual(oldSaved.shape, '20', 'نسبة شقران المحفوظة تبقى');
  const noShape = sanitizeState({ Q: '980' });
  assert.ok(!Object.prototype.hasOwnProperty.call(noShape, 'shape'),
    'غياب النسبة لا يتحول لقيمة فارغة');
  assert.strictEqual(sanitizeState({ shape: '0' }).shape, '0',
    'الصفر الصريح محفوظ');
  assert.ok(app.includes("if (st.shape == null && $('shape')) $('shape').value = '0';") &&
    app.includes("if ($('shape')) $('shape').value = '0';") &&
    app.includes("shape: '0'"),
    'صفحة جديدة ورابط محفوظ أقدم ومثال جاهز: نسبة افتراضية 0');
  assert.ok(app.includes('const shapeFactor = r.map(ri => 1 + s * (2 * ri / L - 1));'),
    'صيغة الميل الخطي حرفيًا');
  /* شقران shape=20 بالميل الخطي: انتظام التوزيع الشعاعي النظري والتصرف الأمامي والعمق */
  const shaqSpans = [
    { len: 54.6, cnt: 31, plugs: Array.from({ length: 31 }, (_, i) => i + 1) },
    { len: 54.8, cnt: 31 }, { len: 54.8, cnt: 31 },
    { len: 48, cnt: 27 }, { len: 48, cnt: 27 }, { len: 47.6, cnt: 28 }];
  const shaq = design({ Q: 980, spans: shaqSpans, IDmm: 150, C: 150, dropM: 1.2,
    endP: 11.995, endBasis: 'nozzle', minSize: 6, shapePct: 20,
    roundingMode: 'up97', cap14: 14,
    systemId: 'senninger_up3', familyId: 'senninger.super_spray' });
  assert.ok(Math.abs(shaq.rows.reduce((a, x) => a + x.qReq, 0) - 980) < 1e-6,
    'مجموع شقران المطلوب ثابت 980 بعد التطبيع');
  assert.ok(Math.abs(shaq.radialUniformityPct - 94.4) < 0.05, 'شقران shape20 انتظام شعاعي=' + shaq.radialUniformityPct);
  assert.ok(Math.abs(shaq.forward.Q - 997.9) < 0.05,
    'شقران shape20 تصرف أمامي=' + shaq.forward.Q);
  assert.ok(Math.abs(shaq.grossDepthMmDay - 18.87) < 0.005,
    'شقران shape20 عمق=' + shaq.grossDepthMmDay);
});
t('عائلة بلا أساس قطر موثّق لا يظهر لها تحذير قطر موسوم', () => {
  const r = design({ ...base, systemId: 'senninger_up3', familyId: 'senninger.ldn_single' });
  assert.ok(!r.warnings.some(w => w.code === 'DIAMETER_NULL'));
  assert.throws(() => design({ ...base, familyId: 'raintek.d3000' }), e => e.code === 'SIZE_SYSTEM_MISMATCH');
});
t('أساس ضغط نهاية غير معرف يُرفض', () => {
  assert.throws(() => design({ ...base, endBasis: 'x' }), /end_pressure_basis/);
});

t('تقرير البحور: مجاميع = الكلي وانحراف وفقد تراكمي رتيب', () => {
  const r = design(base), sr = spanReport(r);
  assert.strictEqual(sr.length, 6);
  assert.ok(Math.abs(sr.reduce((a, s) => a + s.lengthM, 0) - r.L) < 1e-9);
  assert.strictEqual(sr.reduce((a, s) => a + s.outlets, 0), r.N);
  assert.ok(Math.abs(sr.reduce((a, s) => a + s.qRequiredGpm, 0) - 1000) < 1e-6);
  assert.ok(Math.abs(sr.reduce((a, s) => a + s.qActualGpm, 0) - r.forward.Q) < 1e-6);
  assert.ok(Math.abs(sr.reduce((a, s) => a + s.areaM2, 0) - Math.PI * r.L * r.L) < 1e-6);
  for (let i = 1; i < sr.length; i++) assert.ok(sr[i].cumFrictionPsi > sr[i - 1].cumFrictionPsi);
  assert.ok(Math.abs(sr[sr.length - 1].cumFrictionPsi - r.fric) < 1e-9);
  sr.forEach(s => { assert.strictEqual(s.sectionsMmH.length, 5);
    assert.ok(Math.abs(s.deviationPct - (s.qActualGpm / s.qRequiredGpm - 1) * 100) < 1e-9); });
});
t('جدول التوقيت: عمق وزمن وسرعة متناسبة عكسيًا مع المؤقت', () => {
  const tm = timingTable({ Q: 1000, L: 300, revHours100: 12 });
  const at100 = tm.rows[0], at50 = tm.rows.find(x => x.timerPct === 50);
  assert.ok(Math.abs(at50.depthMm - 2 * at100.depthMm) < 1e-9);
  assert.ok(Math.abs(at50.revHours - 24) < 1e-9);
  assert.ok(Math.abs(at50.lastTowerSpeedMMin - at100.lastTowerSpeedMMin / 2) < 1e-9);
  assert.ok(Math.abs(at100.lastTowerSpeedMMin - 2 * Math.PI * 300 / 720) < 1e-9);
  assert.ok(/نظري/.test(tm.basis));
  const tgt = tm.targets.find(x => x.depthMm === 10);
  assert.ok(Math.abs(tgt.timerPct - tm.depth100Mm * 10) < 1e-9);
});
t('قائمة مواد: فواني ورشاشات ومنظمات ودروبات بخلوص أو بدونه', () => {
  const r = design({ ...base, marks: { 25: 'pc', 75: 'plug', 150: 'dual' }, regulatorSetPsi: 10 });
  const m = materialsList(r, { systemId: 'senninger_up3', pipeHeightM: 3.6, clearanceM: 1.8 });
  assert.strictEqual(m.nozzles.reduce((a, n) => a + n.count, 0),
    Object.values(r.counts).reduce((a, c) => a + c, 0));
  assert.strictEqual(m.sprinklers, 150); // 150 مخرجًا: واحد plug وواحد dual برشاشين
  assert.strictEqual(m.plugs, 1); assert.strictEqual(m.partCircle, 1); assert.strictEqual(m.dual, 1);
  assert.strictEqual(m.regulators.count, 150);
  assert.ok(Math.abs(m.drops.groups[0].lengthM - 1.8) < 1e-9);
  const m2 = materialsList(design(base), { systemId: 'senninger_up3' });
  assert.ok(/غير محسوبة من خلوص/.test(m2.drops.basis));
  assert.strictEqual(m2.regulators.count, 0);
});
t('رسومات SVG: بروفايل بأبراج وأبعاد وشريط معدل بفواصل بحور', () => {
  const r = design(base);
  const prof = profileSVG(r), strip = rateStripSVG(r);
  assert.ok(prof.startsWith('<svg') && prof.includes('المركز') && prof.includes('برج 6'));
  assert.ok(prof.includes('الطول الكلي 300.0 م') && prof.includes('بحر 1'));
  assert.ok(strip.startsWith('<svg') && strip.includes('مم/ساعة') && strip.includes('بحر 6'));
  assert.ok((strip.match(/<rect/g) || []).length >= r.N);
});
t('لون المقاس توضيحي بقطر الفتحة لا لون مصنّع', () => {
  const c5 = sizeColor('senninger_up3', 5), c10 = sizeColor('nelson_3tn_3nv', 10);
  assert.ok(Math.abs(c5.diameterMm - c10.diameterMm) < 1e-9);
  assert.strictEqual(c5.css, c10.css);
  assert.ok(/توضيحي/.test(c5.label) && /لا لون مصنّع/.test(c5.label));
});

t('بيانات التقرير اختيارية وفارغة افتراضيًا وتظهر فقط إن مُلئت', () => {
  assert.deepStrictEqual(reportMeta(), []);
  assert.deepStrictEqual(reportMeta({ project: '  ', client: '', farm: null, location: undefined }), []);
  assert.deepStrictEqual(reportMeta({ project: ' مشروع أ ', location: 'موقع ب', device: 'بيفوت 7', crop: 'بطاطس', notes: '  ' }),
    [{ key: 'location', label: 'الموقع', value: 'موقع ب' },
     { key: 'project', label: 'اسم المشروع', value: 'مشروع أ' },
     { key: 'device', label: 'اسم/رقم الجهاز', value: 'بيفوت 7' },
     { key: 'crop', label: 'المحصول', value: 'بطاطس' }]);
  const html = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  for (const id of ['metaProject', 'metaClient', 'metaFarm', 'metaLocation', 'metaDevice', 'metaCrop', 'metaNotes']) {
    const m = html.match(new RegExp('<input id="' + id + '"[^>]*>'));
    assert.ok(m, id + ' موجود');
    assert.ok(!/\bvalue\s*=/.test(m[0]), id + ' بلا قيمة افتراضية');
  }
  assert.ok(html.includes('افتراضات وحدود') && html.includes('100% نظرية') && html.includes('ريح صفر'));
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  assert.ok(/\.tablewrap,#sheet\{overflow-x:auto/.test(css), 'الجداول تمرر أفقيًا داخل حاويتها');
});

t('وضع منظم: تحجيم عند الضبط الثابت وحارس دخول لكل مخرج', () => {
  const r = design({ ...base, Q: 800, regulatorSetPsi: 6 });
  for (const x of r.rows) {
    // المقاس المستمر عند ضغط الضبط لا عند ضغط الفوهة المتغير، بمعامل مقاسه
    assert.ok(Math.abs(nozzleCoeff('senninger_up3', x.nCont) * Math.sqrt(6) - x.qReq) < 1e-9);
    assert.strictEqual(x.pNoz, 6);
    assert.ok(Math.abs(x.pRegInlet - (x.pPipe + 1.8 * 1.42233)) < 1e-9, 'الدخول = أنبوب + عمود نزول');
    assert.ok(Math.abs(x.regMarginInletPsi - (x.pRegInlet - 11)) < 1e-9, 'هامش الدخول على أساس أنبوب+نزول');
    assert.ok(Math.abs(x.regMarginPipePsi - (x.pPipe - 11)) < 1e-9, 'هامش الأنبوب وحده منفصل');
    assert.ok(Math.abs((x.regMarginInletPsi - x.regMarginPipePsi) - 1.8 * 1.42233) < 1e-9,
      'الفرق بين الهامشين = عمود النزول بالضبط');
    assert.strictEqual(x.regOk, true);
    assert.ok(Math.abs(x.pNozActual - 6) < 0.01, 'ضغط رشاش السليم = الضبط');
  }
  assert.strictEqual(r.regulator.ok, true);
  assert.ok(/ضغط الأنبوب عند المخرج \+ عمود النزول/.test(r.regulator.marginBasis), 'أساس الهامش مسمى صراحة');
  assert.ok(Math.abs(r.regulator.minMarginInletPsi - r.regulator.minMarginPipePsi - 1.8 * 1.42233) < 1e-9);
  assert.ok(r.warnings.some(w => w.code === 'REGULATOR_MARGIN' && /أنبوب \+ عمود نزول/.test(w.text)));
  // بلا ضبط: الوضع القديم بضغط فوهة متغير كما هو
  const r0 = design(base);
  assert.strictEqual(r0.regulator, null);
  assert.ok(r0.rows[0].pNoz > r0.rows[r0.N - 1].pNoz);
  assert.ok(Math.abs(nozzleCoeff('senninger_up3', r0.rows[0].nCont) *
    Math.sqrt(r0.rows[0].pNoz) - r0.rows[0].qReq) < 1e-9);
});
t('منظم جائع: يُحذَّر وتصرفه الفعلي عند الضغط المتاح لا الضبط', () => {
  const r = design({ ...base, regulatorSetPsi: 14 }); // يحتاج دخولًا ≥ 19 والطرف أقل
  assert.strictEqual(r.regulator.ok, false);
  assert.ok(r.regulator.starvedCount > 0);
  assert.ok(r.warnings.some(w => w.code === 'REGULATOR_STARVED'));
  const starved = r.rows.filter(x => !x.regOk);
  assert.ok(starved.every(x => x.pRegInlet < 19 && x.regMarginPsi < 0));
  assert.ok(starved.filter(x => x.pRegInletActual < 19).every(x => x.pNozActual < 14),
    'ضغط رشاش الجائع فعليًا دون الضبط');
  assert.ok(r.rows[r.N - 1].pNozActual < 14);
  const last = r.rows[r.N - 1];
  assert.ok(last.qActual < nozzleCoeff('senninger_up3', last.nFull) * Math.sqrt(14),
    'تصرف الجائع الفعلي أقل من تصرفه عند الضبط');
  assert.throws(() => design({ ...base, regulatorSetPsi: 0 }), /ضبط المنظم يجب أن يكون أكبر من صفر|ضبط منظم غير صالح/);
});
t('قبول مرجعي منظّم بهندسة سدادات: 283 موضع أنبوب و170 رشاشًا', () => {
  // هندسة الشيت المرجعية: مواضع أنبوب وسدادات تناوب، لا أعداد رشاشات بتباعد طول÷عدد
  const spans = [[63.4, 42, { plugs: '1-8+alt' }], [62, 41, { plugs: 'alt' }],
    [56.1, 38, { plugs: 'alt' }], [56.1, 38, { plugs: 'alt' }], [56.1, 38, { plugs: 'alt' }],
    [56.1, 38, { plugs: 'alt:1-22' }], [56.1, 38], [13.9, 10]];
  const r = design({ Q: 975.2, spans, IDmm: 153.21, C: 150, dropM: 2.3,
    endP: 10.15, endBasis: 'pipe', systemId: 'komet_rapid_fit', regulatorSetPsi: 10, cap14: '' }); /* مرجع شيت: عزل ترجيح الحلقة عن حد العدد */
  assert.strictEqual(r.pipeOutlets, 283); assert.strictEqual(r.N, 283);
  assert.strictEqual(r.sprinklerCount, 170); assert.strictEqual(r.plugCount, 113);
  assert.deepStrictEqual(r.spanMeta.map(m => m.sprinklers), [17, 21, 19, 19, 19, 27, 38, 10]);
  assert.deepStrictEqual(r.spanMeta.map(m => m.pipeOutlets), [42, 41, 38, 38, 38, 38, 38, 10]);
  // خطوة مخرج لا تباعد رشاش: بحور التناوب تباعدها ~3.0 م وخطوتها ~1.5 م
  assert.ok(Math.abs(r.spanMeta[0].outletStepM - 1.51) < 0.01);
  assert.ok(Math.abs(r.spanMeta[0].sprinklerSpacingMeanM - 3.02) < 0.01,
    'تباعد رشاشات بحر1 ' + r.spanMeta[0].sprinklerSpacingMeanM.toFixed(3));
  assert.ok(Math.abs(r.spanMeta[0].firstSprinklerOffsetM - 12.83) < 0.01, 'أول رشاش بعد السدادات');
  for (const i of [2, 3, 4]) assert.ok(Math.abs(r.spanMeta[i].sprinklerSpacingMeanM - 2.95) < 0.01);
  assert.ok(Math.abs(r.spanMeta[6].sprinklerSpacingMeanM - 1.48) < 0.01, 'بحر7 بلا سدادات: تباعد = خطوة');
  assert.ok(Math.abs(r.spanMeta[7].sprinklerSpacingMeanM - 1.39) < 0.01, 'أوفرهانج 1.39 م');
  assert.ok(!r.warnings.some(w => w.code === 'FAMILY_SPACING'),
    'لا تحذير تباعد كاذب لبحر1 مسدود البداية: ' + r.warnings.map(w => w.code).join(','));
  assert.strictEqual(r.rows.filter(x => x.mark === 'plug').length, 113);
  assert.ok(r.rows.filter(x => x.mark === 'plug').every(x => x.qReq === 0 && x.nFull === null));
  assert.ok(Math.abs(r.rows.reduce((a, x) => a + x.qReq, 0) - 975.2) < 1e-6);
  assert.ok(Math.abs(r.L - 419.8) < 1e-9);
  const expectedM3h = [4.8, 14.8, 21.6, 29.5, 37.3, 44.7, 53.2, 14.1];
  spanReport(r).forEach((s, i) => {
    const m3h = s.qRequiredGpm * 0.227125;
    assert.ok(Math.abs(m3h - expectedM3h[i]) <= 1.3, // شيت معدّل يدويًا؛ أكبر فرق بحر6
      'بحر ' + (i + 1) + ' مطلوب ' + m3h.toFixed(2) + ' م³/ساعة مقابل مرجعي ' + expectedM3h[i]);
  });
  assert.ok(Math.abs(r.fric / 14.5038 - 1.3) <= 0.15,
    'احتكاك ' + (r.fric / 14.5038).toFixed(3) + ' بار مقابل مرجعي 1.3');
  let prev = null, prevQ = null;
  for (const x of r.rows) {
    if (x.mark === 'plug') continue;
    if (prev != null && x.qReq >= prevQ) assert.ok(x.nFull >= prev, 'لا نزول والطلب لا يقل عند مخرج ' + x.i);
    prev = x.nFull; prevQ = x.qReq;
  }
  // قلة التباعد في البحور الأخيرة تنزّل المقاس بدل تكديس أكبر مقاس
  const maxCount = Math.max(...Object.values(r.counts));
  assert.ok(maxCount < 79, 'أكبر عدد مقاس ' + maxCount + ' لا تكديس 79');
  const forwardTotal = r.rows.reduce((a, x) => a + x.qActual, 0);
  const forwardDevPct = Math.abs(forwardTotal / 975.2 - 1) * 100;
  assert.ok(forwardDevPct < 5.59, 'مجموع أمامي ' + forwardTotal.toFixed(1) + ' بانحراف ' + forwardDevPct.toFixed(2) + '% أقرب من 5.59%');
  const span5 = r.rows.filter(x => x.span === 5), span7 = r.rows.filter(x => x.span === 7);
  assert.ok(Math.max(...span7.map(x => x.nFull)) < Math.max(...span5.map(x => x.nFull)),
    'مدى مقاسات البحر 7 ينزل عن ذروة البحر 5 كما في المرجع');
  // حارس الدخول: كل مخرج موسوم بهامشه، والجائع دون ضبط+5 يُحذَّر صراحة
  assert.ok(r.rows.filter(x => x.mark !== 'plug')
    .every(x => x.regMarginPsi != null && Math.abs(x.regNeedPsi - 15) < 1e-9));
  assert.ok(r.rows.filter(x => x.mark === 'plug').every(x => x.regMarginPsi == null));
  assert.ok(r.regulator.starvedCount > 0);
  assert.ok(r.rows.filter(x => x.mark !== 'plug' && !x.regOk).every(x => x.pRegInlet < 15));
  assert.ok(r.warnings.some(w => w.code === 'REGULATOR_STARVED'));
  // الهامشان موسومان منفصلين حتى لا يلتبسا: عند الطرف أنبوب 10.15 ودروب 2.3 م
  const last = r.rows[r.N - 1];
  assert.ok(Math.abs(last.pPipe - 10.15) < 1e-9);
  assert.ok(Math.abs(last.regMarginInletPsi - (-1.58)) < 0.01,
    'هامش دخول الطرف (أنبوب+نزول) ' + last.regMarginInletPsi.toFixed(2) + ' ≈ −1.58');
  assert.ok(Math.abs(last.regMarginPipePsi - (-4.85)) < 0.01,
    'هامش أنبوب الطرف وحده ' + last.regMarginPipePsi.toFixed(2) + ' ≈ −4.85');
  assert.ok(Math.abs(r.regulator.minMarginInletPsi - last.regMarginInletPsi) < 1e-9);
  assert.ok(Math.abs(r.regulator.minMarginPipePsi - last.regMarginPipePsi) < 1e-9);
  const csv = toCSV(r, 'regulator-margins');
  assert.ok(csv.includes('BLOCKED') && csv.includes('REGULATOR_STARVED') &&
    !csv.includes('regulator_margin_inlet_pipe_plus_drop_head_psi'),
    'مانع التجويع يوقف CSV فلا صفوف هوامش أو مقاسات');
});

/* ===== بطارية قبول Instinct: أجهزة عبدالله 4/6/7/8/9 على محرك الموقع نفسه =====
   مدخلات الشيتات: ID 144.65 مم، C=150، دروب شيت 2.4 م، نهاية أنبوب 12 psi، بلا منظمات.
   التسامحات معلنة: بقايا ضغط نقطة الارتكاز (شيت − موقع) 0.5–1.5 psi والموقع أدنى دائمًا
   (احتكاكه أقل من الضمني في الشيت، بلا معايرة صامتة تمتص الفرق)؛ متوسط مقاس مستمر ±0.15
   حيث متوسط الشيت معروف؛ مجموع أمامي ضمن ±1%؛ نهاية أنبوب أمامية 12±0.15.
   ضغط قاعدة الشيت = نقطة ارتكازه + 4.55–4.56 psi (فرق قالب/رايزر غير منمذج في الموقع):
   يقارن ضغط ارتكاز الموقع بنقطة الشيت، والقاعدة الضمنية بإضافة فرق الشيت نفسه. */
const ABDULLAH = {
  4: { Q: 900, base: 32.12, Pp: 27.56, avg: 12.68,
    spans: [[54.5, 17], [41.2, 24], [54.5, 32], [41.2, 24], [41.2, 24], [41.2, 24], [41.2, 25]] },
  6: { Q: 870, base: 32.10, Pp: 27.55, avg: null,
    spans: [[37, 1], [37, 24], [49, 30], [49, 31], [49, 31], [49, 31], [49, 30], [12.9, 8]] },
  7: { Q: 1160, base: 41.41, Pp: 36.86, avg: 14.93,
    spans: [[54.5, 13], [54.5, 30], [54.5, 30], [54.5, 30], [54.5, 31], [41.4, 23]] },
  8: { Q: 1148, base: 41.72, Pp: 37.16, avg: 14.24,
    spans: [[54.5, 18], [54.5, 30], [54.5, 30], [54.5, 30], [54.5, 30], [54.5, 30]] },
  9: { Q: 1109, base: 40.19, Pp: 35.63, avg: 14.22,
    spans: [[54.5, 15], [54.5, 29], [54.5, 30], [54.5, 30], [54.5, 30], [54.5, 30]] },
};
function abdullahDesign(d, Q) {
  return design({ Q: Q || d.Q, spans: d.spans, IDmm: 144.65, C: 150, dropM: 2.4,
    endP: 12, endBasis: 'pipe', systemId: 'senninger_up3', minSize: 5, roundingMode: 'nearest', cap14: '' }); /* بطارية معايرة الشيتات: حد العدد مزال لعزل الهيدروليكا عن توزيع محمد */
}
for (const [id, d] of Object.entries(ABDULLAH)) {
  t('قبول عبدالله جهاز' + id + ': احتكاك وقاعدة ورتابة مشروطة على محرك الموقع', () => {
    const r = abdullahDesign(d);
    const sheetFric = d.Pp - 12, resid = d.Pp - r.Pp;
    assert.ok(resid > 0.5 && resid < 1.5,
      'بقايا ارتكاز ' + resid.toFixed(2) + ' psi خارج تسامح 0.5–1.5 المعلن');
    assert.ok(Math.abs((sheetFric - r.fric) - resid) < 1e-9, 'فرق الاحتكاك = بقايا الارتكاز');
    const riser = d.base - d.Pp;
    assert.ok(riser > 4.5 && riser < 4.6, 'فرق قاعدة−ارتكاز الشيت ' + riser.toFixed(2));
    assert.ok(Math.abs((r.Pp + riser) - d.base - (-resid)) < 1e-9,
      'قاعدة ضمنية (ارتكاز الموقع + فرق الشيت) دون قاعدة الشيت بالبقايا نفسها');
    if (d.avg != null) assert.ok(Math.abs(r.avgCont - d.avg) <= 0.15,
      'متوسط مستمر ' + r.avgCont.toFixed(2) + ' مقابل شيت ' + d.avg + ' بتسامح ±0.15');
    let prev = null, prevQ = null;
    for (const x of r.rows) {
      assert.ok(Number.isInteger(x.nFull) && x.nFull >= 5);
      if (prev != null && x.qReq >= prevQ) assert.ok(x.nFull >= prev,
        'لا نزول والطلب لا يقل عند مخرج ' + x.i);
      prev = x.nFull; prevQ = x.qReq;
    }
    assert.ok(Math.abs(r.forwardDiffPct) < 1, 'مجموع أمامي ضمن ±1%: ' + r.forwardDiffPct.toFixed(2) + '%');
    assert.ok(Math.abs(r.forward.pipeEnd - 12) < 0.15,
      'نهاية أنبوب أمامية ' + r.forward.pipeEnd.toFixed(2) + ' ≈ 12');
    // عدد مقاس فوق 14 مع إزالة الحد في بطارية المعايرة: التجاوز موسوم، والتوزيع الافتراضي مختبر في شقران
    assert.ok(r.cap14 === null && r.capMoves.length === 0 &&
      !r.warnings.some(w => w.code === 'COUNT_OVER_14'),
      'إزالة الحد في بطارية المعايرة: بلا توزيع ولا تحذير حد (جهاز8 أكبر عدد 14 بمعاملات المقاس)');
    console.log('  جهاز' + id + ': N=' + r.N + ' L=' + r.L.toFixed(1) + 'م احتكاك موقع ' + r.fric.toFixed(2) +
      ' مقابل ضمني شيت ' + sheetFric.toFixed(2) + ' | ارتكاز موقع ' + r.Pp.toFixed(2) + ' مقابل شيت ' + d.Pp +
      ' (بقايا ' + resid.toFixed(2) + ') | قاعدة شيت ' + d.base + ' وقاعدة ضمنية ' + (r.Pp + riser).toFixed(2) +
      ' | متوسط مستمر ' + r.avgCont.toFixed(2) + (d.avg != null ? ' مقابل ' + d.avg : ' (لا متوسط شيت)') +
      ' | أكبر عدد مقاس ' + Math.max(...Object.values(r.counts)) +
      ' | أمامي ' + r.forward.Q.toFixed(1) + ' GPM (' + (r.forwardDiffPct >= 0 ? '+' : '') +
      r.forwardDiffPct.toFixed(2) + '%) نهاية أنبوب ' + r.forward.pipeEnd.toFixed(2));
  });
}
t('قبول عبدالله جهاز6: بلا قائمة شراء لبحره الأول غير المؤكد (870 و1000)', () => {
  const d = ABDULLAH[6];
  for (const Q of [870, 1000]) {
    const r = abdullahDesign(d, Q);
    // البحر الأول 37 م بمخرج واحد: تباعد 37 م مقابل وسيط ~1.58 م — تعريفه غير مؤكد
    assert.strictEqual(r.purchase.blocked, true, 'شراء محجوب عند ' + Q);
    assert.ok(r.warnings.some(w => w.code === 'STRUCTURE_UNVERIFIED_PURCHASE_BLOCKED' &&
      /بحر 1/.test(w.text) && /37\.00/.test(w.text)), 'سبب الحجب موثق بالبحر والتباعد');
    const m = materialsList(r, { systemId: 'senninger_up3' });
    assert.strictEqual(m.purchaseBlocked, true);
    assert.strictEqual(m.nozzles.length, 0, 'لا قائمة فواني شراء لجهاز6');
    assert.strictEqual(m.regulators.count, 0); assert.strictEqual(m.drops.groups.length, 0);
    console.log('  جهاز6 @' + Q + ': احتكاك ' + r.fric.toFixed(2) + ' ارتكاز ' + r.Pp.toFixed(2) +
      ' متوسط مستمر ' + r.avgCont.toFixed(2) + ' أمامي ' + r.forward.Q.toFixed(1) +
      ' — شراء محجوب: ' + r.purchase.reasons.join('؛ '));
  }
  for (const id of [4, 7, 8, 9]) {
    const r = abdullahDesign(ABDULLAH[id]);
    assert.strictEqual(r.purchase.blocked, false, 'جهاز' + id + ' بنيته ضمن حارس 2.5× الوسيط');
    assert.ok(materialsList(r, { systemId: 'senninger_up3' }).nozzles.length > 0);
  }
});
t('حد العدد مقفول افتراضيًا ويعمل عند تفعيله صراحة', () => {
  const off = design(base);
  assert.strictEqual(off.cap14, null);
  assert.strictEqual(Math.max(...Object.values(off.counts)), 13);
  const r = design({ ...base, cap14: 14 });
  assert.ok(Math.max(...Object.values(r.counts)) <= 14,
    'أكبر عدد ' + Math.max(...Object.values(r.counts)));
  assert.ok(!r.warnings.some(w => w.code === 'COUNT_OVER_14'));
  assert.strictEqual(r.purchase.blocked, false);
});


t('نمط سدادات: مدى وتناوب وقائمة وأخطاء', () => {
  assert.deepStrictEqual([...parsePlugPattern('1-8+alt', 42)].sort((a, b) => a - b).slice(0, 10),
    [1, 2, 3, 4, 5, 6, 7, 8, 10, 12]);
  assert.strictEqual(parsePlugPattern('1-8+alt', 42).size, 25); // يبقى 17 رشاشًا
  assert.strictEqual(parsePlugPattern('alt', 41).size, 20); // يبقى 21
  assert.strictEqual(parsePlugPattern('alt:1-22', 38).size, 11); // يبقى 27
  assert.strictEqual(parsePlugPattern('even', 10).size, 5);
  assert.deepStrictEqual([...parsePlugPattern('3+5+9', 10)], [3, 5, 9]);
  assert.deepStrictEqual([...parsePlugPattern([2, 4], 10)], [2, 4]);
  assert.throws(() => parsePlugPattern('1-99', 42), /خارج مدى البحر/);
  assert.throws(() => parsePlugPattern('xyz', 42), /غير مفهوم/);
  assert.throws(() => design({ ...base, spans: [[50, 10, { plugs: '1-10' }]] }),
    /لا رشاشات شغالة في الجهاز كله/);
});
t('بحر أول كل مواضعه plug مقبول: طول واحتكاك بلا توزيع ولا كسر ترقيم', () => {
  const spans = [[54.6, 27, { plugs: '1-27' }], [60, 30], [54.5, 30]];
  const r = design({ ...base, Q: 400, spans });
  assert.strictEqual(r.L, 54.6 + 60 + 54.5);
  assert.strictEqual(r.spanMeta[0].sprinklers, 0);
  assert.strictEqual(r.spanMeta[0].plugs, 27);
  assert.strictEqual(r.spanMeta[0].sprinklerSpacingMeanM, null);
  assert.strictEqual(r.spanMeta[1].span, 2);
  assert.ok(r.rows.slice(0, 27).every(x => x.span === 1 && x.mark === 'plug' &&
    x.qReq === 0 && x.qActual === 0 && x.nFull === null && x.sprinklerSpacing === null));
  assert.strictEqual(r.rows[27].span, 2);
  assert.ok(r.rows[27].qReq > 0 && r.rows[27].nFull >= 4);
  assert.ok(Math.abs(r.rows.reduce((a, x) => a + x.qReq, 0) - 400) < 1e-6);
  /* الاحتكاك يمر بالتصرف الكامل عبر البحر المسدود حتى أول رشاش */
  assert.ok(r.rows[26].cumFric > 0 && r.rows[27].cumFric > r.rows[26].cumFric);
  assert.ok(!r.warnings.some(w => w.code === 'FAMILY_SPACING'));
  const sr = spanReport(r);
  assert.strictEqual(sr[0].sprinklers, 0); assert.strictEqual(sr[0].qRequiredGpm, 0);
  assert.strictEqual(sr[0].deviationPct, null);
  assert.ok(sr[0].cumFrictionPsi > 0);
  assert.ok(sr[0].sectionsMmH.every(v => v === null));
  const neo = neoPrintHTML(r, { units: 'metric', systemId: 'senninger_up3', IDmm: 150, C: 150 });
  assert.ok(neo.includes('بحر 1 (برج 1)') && neo.includes('سدادة'));
  assert.ok(!/NaN|undefined/.test(neo));
  /* علامات plug على كل مواضع البحر الأول تقبل أيضًا، وpc كامل شغال */
  const marks = {}; for (let i = 1; i <= 27; i++) marks[i] = 'plug';
  const byMarks = design({ ...base, Q: 400, spans: [[54.6, 27], [60, 30]], marks });
  assert.strictEqual(byMarks.spanMeta[0].sprinklers, 0);
  const pcMarks = {}; for (let i = 1; i <= 27; i++) pcMarks[i] = 'pc';
  const byPc = design({ ...base, Q: 400, spans: [[54.6, 27], [60, 30]], marks: pcMarks });
  assert.strictEqual(byPc.spanMeta[0].sprinklers, 27);
  assert.ok(byPc.rows.slice(0, 27).every(x => x.mark === 'pc' && x.qReq > 0));
  /* بعد أول رشاش مع بحر مسدود كليًا لا يكسر الهندسة */
  const off = positions([[54.6, 27, { plugs: '1-27', firstOffsetM: 10 }], [60, 30]]);
  assert.strictEqual(off.spanMeta[0].sprinklers, 0);
  assert.strictEqual(off.spanMeta[1].startM, 54.6);
});
t('علامات مدى لكل بحر: ترقيم يتخطى المسدود وشيت وتقرير ووصفة', () => {
  assert.deepStrictEqual(parseOutletMarks('25:pc, 70-72:plug, 150:dual'),
    { 25: 'pc', 70: 'plug', 71: 'plug', 72: 'plug', 150: 'dual' });
  assert.strictEqual(formatOutletMarks('1:plug,2:plug,3:plug,5:pc'), '1-3:plug, 5:pc');
  const old = design({ ...base, marks: '25:pc, 75:plug, 150:dual' });
  assert.strictEqual(old.rows[24].mark, 'pc');
  assert.strictEqual(old.rows[74].mark, 'plug'); assert.strictEqual(old.rows[74].sprinklerNo, null);
  assert.strictEqual(old.rows[75].sprinklerNo, 75);
  const spans = [[54.6, 27, { marks: '1-27:plug' }],
    [60, 30, { marks: '1:pc, 2-3:plug, 4:dual' }], [54.5, 30]];
  const r = design({ ...base, Q: 350, spans, marks: '87:plug' });
  assert.strictEqual(r.spanMeta[0].sprinklers, 0);
  assert.deepStrictEqual(r.spanMeta[0].plugPositions,
    Array.from({ length: 27 }, (_, i) => i + 1));
  assert.deepStrictEqual(r.rows.slice(27, 32).map(x =>
    [x.i, x.span, x.spanOutlet, x.sprinklerNo, x.mark]),
    [[28, 2, 1, 1, 'pc'], [29, 2, 2, null, 'plug'], [30, 2, 3, null, 'plug'],
     [31, 2, 4, 3, 'dual'], [32, 2, 5, 4, null]]);
  assert.strictEqual(r.rows[57].span, 3); assert.strictEqual(r.rows[57].spanOutlet, 1);
  assert.strictEqual(r.rows[57].sprinklerNo, 30);
  assert.strictEqual(r.rows[86].mark, 'plug'); assert.strictEqual(r.rows[86].spanOutlet, 30);
  const recipe = spansToRecipe(spans);
  assert.ok(recipe.includes('54.6x27 marks:1-27:plug'), recipe);
  assert.strictEqual(normalizeSpan(parseSpansText(recipe)[1]).marksText,
    '1:pc, 2-3:plug, 4:dual');
  const csv = toCSV(r);
  assert.ok(csv.startsWith('outlet,span,span_outlet,sprinkler_no,'));
  assert.ok(csv.includes('\n29,2,2,,') && csv.includes(',PLUG,'));
  const sr = spanReport(r);
  assert.deepStrictEqual(sr[1].plugPositions, [2, 3]);
  const neo = neoPrintHTML(r, { units: 'metric', systemId: 'senninger_up3', IDmm: 150, C: 150, installBlocked: false });
  assert.ok(neo.includes('موضع داخل البحر') && neo.includes('رشاش شغال') &&
    neo.includes('سدادة') && !/NaN|undefined/.test(neo));
  const clean = sanitizeState({ spanBoxes: [{ len: 54.6, cnt: 27, plugs: [], marks: '1-27:plug' }] });
  assert.strictEqual(clean.spanBoxes[0].marks, '1-27:plug');
  assert.throws(() => parseOutletMarks('27-1:plug', 27), /خارج المدى/);
  assert.throws(() => design({ ...base, spans: [[50, 25, { marks: '26:plug' }]] }),
    /خارج المدى 1–25/);
  assert.throws(() => design({ ...base, spans: [[50, 25, { marks: '1:pc' }]], marks: '1:plug' }),
    /تعارض علامات/);
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const sheet = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  assert.ok(app.includes('id="spanMarks${i}"') &&
    app.includes('علامات مخارج البحر (اختياري، أرقام داخل البحر)') &&
    app.includes('placeholder="1-27:plug, 3:pc, 5:dual"'));
  assert.ok(sheet.includes('70-75:plug') && sheet.includes('علامات كل بحر بأرقامه الداخلية'));
});
t('سطر بحر بسدادات وبعد أول رشاش من الواجهة', () => {
  assert.deepStrictEqual(parseSpansText('63.4x42 plug:1-8+alt offset:12.8\n56.1x38'),
    [[63.4, 42, { plugs: '1-8+alt', firstOffsetM: 12.8 }], [56.1, 38, {}]]);
  assert.throws(() => parseSpansText('63.4x42 foo:1'), /غير مفهوم/);
  const html = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  assert.ok(html.includes('plug:1-8+alt') && html.includes('مواضع أنبوب لا رشاشات'));
});
t('بعد أول رشاش يزيح الشبكة بلا تغيير خطوة أو تباعد', () => {
  const plain = positions([[63.4, 42, { plugs: '1-8+alt' }]]);
  const shifted = positions([[63.4, 42, { plugs: '1-8+alt', firstOffsetM: 13.5 }]]);
  assert.ok(Math.abs(shifted.spanMeta[0].firstSprinklerOffsetM - 13.5) < 1e-9);
  assert.ok(Math.abs(shifted.spanMeta[0].outletStepM - plain.spanMeta[0].outletStepM) < 1e-9);
  assert.ok(Math.abs(shifted.spanMeta[0].sprinklerSpacingMeanM -
    plain.spanMeta[0].sprinklerSpacingMeanM) < 1e-9);
  assert.throws(() => positions([[63.4, 42, { plugs: '1-8+alt', firstOffsetM: 30 }]]), /يخرج مواضع/);
  assert.throws(() => positions([[63.4, 42, { firstOffsetM: 70 }]]), /داخل طول البحر/);
});
t('تباعد فعلي فوق حد العائلة 3.0 م يحذَّر حتى مع مسدود البداية', () => {
  const wide = design({ ...base, Q: 150, spans: [[64, 40, { plugs: 'alt' }]] }); // خطوة 1.6 وتباعد رشاش 3.2
  assert.ok(Math.abs(wide.maxSprinklerSpacingM - 3.2) < 1e-9);
  assert.ok(wide.warnings.some(w => w.code === 'FAMILY_SPACING'));
  const head = design({ ...base, Q: 400, spans: [[63.4, 42, { plugs: '1-8+alt' }], [56.1, 38]] });
  assert.ok(Math.abs(head.maxSprinklerSpacingM - 3.019) < 0.001,
    'أقصى تباعد فعلي ' + head.maxSprinklerSpacingM.toFixed(3));
  assert.ok(head.warnings.some(w => w.code === 'FAMILY_SPACING'),
    '3.019 م فوق حد Super Spray المنشور 3.0 م فالتحذير صحيح لا كاذب');
  const csv = toCSV(head, 'plugs');
  assert.ok(csv.includes('outlet_step_m') && csv.includes('sprinkler_spacing_m') && csv.includes('PLUG'));
  const sr = spanReport(head);
  assert.strictEqual(sr[0].pipeOutlets, 42); assert.strictEqual(sr[0].plugs, 25);
  assert.strictEqual(sr[0].sprinklers, 17);
});
t('ملاحظات العائلات معرّبة وأساس القطر والحالة يعرضان بالعربية', () => {
  for (const f of FAMILIES) {
    if (f.diameterNull) assert.ok(!/[a-z]{3,}/.test(f.diameterNull),
      f.id + ' ملاحظة غير معرّبة: ' + f.diameterNull);
    assert.ok(/[\u0600-\u06FF]/.test(statusAr(f.status)), f.id + ' حالة غير معرّبة');
    if (f.diameterBasis && isFamilyVisible(f)) assert.ok(/[\u0600-\u06FF]/.test(basisAr(f.diameterBasis)),
      f.id + ' أساس قطر غير معرّب: ' + f.diameterBasis);
  }
  const r = design(base); // Super Spray UP3 الافتراضية
  const w = r.warnings.find(x => x.code === 'DIAMETER_NULL');
  assert.ok(w && !/[a-z]{3,}/.test(w.text.replace(/Super Spray UP3/g, '')), w && w.text);
  assert.ok(/خلايا منشورة/.test(w.text) && /بلا استقراء/.test(w.text) && !/غير منشور/.test(w.text));
});


t('ترجيح نهاية الخط: حلقة آخر رشاش بعرض التباعد لا مضاعفة', () => {
  // حالة الأوفرهانج المرجعية: آخر رشاش مطلوبه يطابق الشيت ~1.43 م³/ساعة،
  // فالفرق في رقم المقاس (#33–34 موقعًا مقابل #24 شيتًا) لا في ترجيح المساحة.
  const spans = [[63.4, 42, { plugs: '1-8+alt' }], [62, 41, { plugs: 'alt' }],
    [56.1, 38, { plugs: 'alt' }], [56.1, 38, { plugs: 'alt' }], [56.1, 38, { plugs: 'alt' }],
    [56.1, 38, { plugs: 'alt:1-22' }], [56.1, 38], [13.9, 10]];
  const r = design({ Q: 975.2, spans, IDmm: 153.21, C: 150, dropM: 2.3,
    endP: 10.15, endBasis: 'pipe', systemId: 'komet_rapid_fit', regulatorSetPsi: 10, cap14: '' }); /* مرجع شيت: عزل ترجيح الحلقة عن حد العدد */
  const last = r.rows[r.N - 1];
  assert.ok(Math.abs((last.b1 - last.b0) - 1.39) < 1e-9,
    'عرض حلقة آخر رشاش ' + (last.b1 - last.b0).toFixed(3) + ' م = تباعد الأوفرهانج 1.39 لا ضعفه');
  assert.ok(Math.abs(last.b1 - r.L) < 1e-9 && Math.abs(r.L - last.r - 1.39 / 2) < 1e-9,
    'آخر رشاش على نصف تباعد من نهاية طول الري');
  const qM3h = last.qReq * 0.227125;
  assert.ok(Math.abs(qM3h - 1.43) < 0.05,
    'مطلوب آخر رشاش ' + qM3h.toFixed(3) + ' م³/ساعة يطابق مرجع الشيت 1.43 بلا مضاعفة');
  assert.ok(Math.abs(last.qReq - 2 * 975.2 * 1.39 / r.L) < 0.02,
    'ويطابق صيغة الطرف 2·Q·s/L = ' + (2 * 975.2 * 1.39 / r.L).toFixed(3) + ' gpm');
  const overhang = r.rows.filter(x => x.span === 8);
  assert.ok(overhang.every(x => x.nFull === 33 || x.nFull === 34),
    'مقاسات الأوفرهانج موقعًا #33–34 كما هي، بلا تصحيح ترجيح غير ثابت');
  console.log('  نهاية الأوفرهانج: حلقة ' + (last.b1 - last.b0).toFixed(2) + ' م، مطلوب ' +
    last.qReq.toFixed(3) + ' gpm = ' + qM3h.toFixed(3) + ' م³/ساعة، مقاس #' + last.nFull);
});
t('شريط المعدل: مقياس حول المستهدف وعنوان محور كامل', () => {
  const strip = rateStripSVG(design(base));
  assert.ok(strip.includes('المستهدف المنتظم') && strip.includes('المسافة من المركز (م)'));
  assert.ok(strip.includes('مم/ساعة') && (strip.match(/<rect/g) || []).length > 150);
  const colors = new Set([...strip.matchAll(/fill="hsl\((\d+)/g)].map(m => m[1]));
  assert.ok(colors.size >= 8, 'تدرج لوني فعلي لا لون موحد: ' + colors.size + ' درجة');
});
t('بروفايل: كتل بحور في شبكة ثابتة بلا تداخل', () => {
  const spans = [[63.4, 42, { plugs: '1-8+alt' }], [62, 41, { plugs: 'alt' }],
    [56.1, 38, { plugs: 'alt' }], [13.9, 10]];
  const prof = profileSVG(design({ ...base, Q: 500, spans }));
  const cells = [...prof.matchAll(/<rect data-info-box="\d+" data-info-col="(\d)" data-info-row="(\d)"/g)];
  assert.deepStrictEqual(cells.map(m => m[1]), ['0', '1', '0', '1'], 'عمودان ثابتان لأربعة بحور');
  assert.deepStrictEqual(cells.map(m => m[2]), ['0', '0', '1', '1'], 'صفان ثابتان');
});
t('ملخص متري أولًا وإمبراطوري منفصل', () => {
  const r = design(base), ms = metricSummary(r);
  assert.ok(Math.abs(ms.forwardM3h - r.forward.Q * (3.785411784 * 60 / 1000)) < 1e-9);
  assert.ok(Math.abs(ms.baseBar - r.Pp * 0.0689476) < 1e-9);
  assert.strictEqual(ms.imperial.forwardGpm, r.forward.Q);
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(app.includes('مرجع إمبراطوري منفصل') && app.includes('مرجع متري منفصل') && app.includes('م³/ساعة'));
});
t('طباعة ومشاركة: ترقيم وتاريخ وfavicon وog وخط عربي', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  assert.ok(html.includes('rel="icon"') && html.includes('og:title') && html.includes('og:description'));
  assert.ok(html.includes('IBM+Plex+Sans+Arabic') && css.includes('IBM Plex Sans Arabic'));
  assert.ok(html.includes('id="printDate"'));
  assert.ok(css.includes('counter(page)') && css.includes('counter(pages)'));
  assert.ok(/\.card\{break-inside:avoid\}/.test(css), 'بطاقات لا تنكسر');
  assert.ok(/\.assumptions\{break-inside:auto/.test(css), 'افتراضات لا تفتح نصف فارغة');
  assert.ok(css.includes('table.span-table'), 'جدول بحور بلا عمود مقصوص');
});

t('عزل رقمي LTR: الإشارة لا تنفصل عن الرقم', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  assert.ok(app.includes('<bdi dir="ltr" class="num">'), 'f2 يعزل كل قيمة رقمية');
  assert.ok(!/\? '\+' : ''\}\$\{f2/.test(app), 'لا إشارة موجبة خارج العازل');
  assert.ok(/\.num,bdi\{direction:ltr;unicode-bidi:isolate\}/.test(css));
  assert.ok(/td,\.card b,\.counts\{unicode-bidi:isolate\}/.test(css));
  assert.ok(/input\[data-number\]\{direction:ltr/.test(css));
});
t('ترتيب الطباعة: تحذيرات وفواني بحر وشراء وتركيب وتفاصيل والافتراضات آخرًا', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  const html = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  const order = sel => { const m = css.match(new RegExp(sel.replace(/[.#]/g, '\\$&') + '\\{order:(\\d+)\\}')); return m && +m[1]; };
  assert.ok(order('.calc-gate') < order('.span-nozzles-panel'), 'تحذيرات قبل فواني كل بحر');
  assert.ok(order('.span-nozzles-panel') < order('.materials-panel'), 'فواني كل بحر قبل الشراء');
  assert.ok(order('.materials-panel') < order('.sheetwrap'), 'شراء قبل تركيب');
  assert.ok(order('.sheetwrap') < order('#summary'), 'تركيب قبل التفاصيل الفنية');
  assert.ok(order('#summary') < order('.hydraulics'), 'ملخص قبل هيدروليكا');
  assert.ok(order('.sheetwrap') < order('.assumptions'), 'افتراضات بعد الشيت');
  assert.strictEqual(order('.assumptions'), 99, 'افتراضات آخرًا');
  for (const cls of ['profile-panel', 'hydraulics', 'timing-panel', 'materials-panel'])
    assert.ok(html.includes('class="panel ' + cls + '"'), cls + ' في الصفحة');
});
t('بروفايل: تسميات في شريط صافي أسفل الأرض لا فوق الدروبات', () => {
  const prof = profileSVG(design(base));
  const ys = [...prof.matchAll(/<text data-span-info="\d+"[^>]* y="([\d.]+)"/g)].map(m => +m[1]);
  assert.strictEqual(ys.length, 6);
  assert.ok(ys.every(y => y > 255), 'تسميات أسفل خط الأرض والبعد والأبراج: ' + ys.join(','));
  assert.ok(prof.includes('direction="ltr"'));
});
t('شريط المعدل: عنوان محور كامل أسفل التدريج بلا تداخل', () => {
  const strip = rateStripSVG(design(base));
  const title = strip.match(/<text x="[\d.]+" y="(\d+)"[^>]*>المسافة من المركز \(م\)<\/text>/);
  assert.ok(title, 'عنوان محور كامل موجود');
  const tickYs = [...strip.matchAll(/font-size="11.5" fill="#5c6d60">\d+<\/text>/g)];
  assert.ok(tickYs.length >= 4);
  const tickY = +strip.match(/y="(\d+)" text-anchor="(?:start|middle|end)" font-size="11.5"/)[1];
  assert.ok(+title[1] >= tickY + 18, 'عنوان أسفل أرقام التدريج: ' + title[1] + ' مقابل ' + tickY);
  assert.ok(strip.includes('text-anchor="start"') && strip.includes('text-anchor="end"'),
    'طرفا التدريج داخل الإطار بلا قص');
  assert.ok(strip.includes('direction="ltr"'));
});

t('لا null/NaN/undefined/كود إنجليزي ظاهر للمستخدم في الواجهة والتحذيرات', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const ui = app.slice(app.indexOf('واجهة المتصفح'));
  for (const bad of ['>null<', ' null ', 'NaN', 'undefined', '_MISMATCH', 'PLUG', 'part-circle'])
    assert.ok(!html.includes(bad), 'sheet.html فيه ' + bad);
  assert.ok(!ui.includes("'null'") && !ui.includes('>null<'), 'واجهة تعرض null');
  assert.ok(ui.includes('data-code='), 'كود الحارس data attribute فقط');
  assert.ok(!ui.includes('<b>${w.code}</b>'), 'كود الحارس لا يظهر نصًا');
  const r = design({ ...base, Q: 150, spans: [[63.4, 42, { plugs: '1-8+alt' }], [50, 10]], regulatorSetPsi: 10 });
  for (const w of r.warnings) {
    assert.ok(!/\bnull\b|NaN|undefined|_MISMATCH/.test(w.text), w.code + ': ' + w.text);
    assert.ok(/[؀-ۿ]/.test(w.text), w.code + ' بلا عربي');
  }
  assert.ok(!/\bnull\b/.test(r.lastSpan.intensityNote));
  assert.strictEqual(basisAr(null), '', 'أساس غير موثّق يختفي لا يوسم');
});
t('تحقق مدخلات قبل الحساب وحراس نهاية سالبة وقاعدة فوق 20 بار', () => {
  const ok = { Q: 1000, IDmm: 150, C: 150, dropM: 1.8, endP: 15, endBasis: 'pipe' };
  assert.deepStrictEqual(validateInputs(ok), {});
  assert.ok(validateInputs({ ...ok, Q: 0 }).Q);
  assert.ok(validateInputs({ ...ok, IDmm: -1 }).IDmm);
  assert.ok(validateInputs({ ...ok, C: 79 }).C && validateInputs({ ...ok, C: 161 }).C);
  assert.ok(validateInputs({ ...ok, dropM: -0.1 }).dropM);
  assert.ok(validateInputs({ ...ok, endP: 0 }).endP);
  assert.ok(/سالب/.test(validateInputs({ ...ok, endBasis: 'nozzle', endP: 2, dropM: 2 }).endP));
  assert.throws(() => design({ ...base, endBasis: 'nozzle', endP: 2, dropM: 2 }), /سالب/);
  const hi = design({ ...base, baseP: 300, endP: '', regulatorSetPsi: 15 });
  assert.ok(hi.warnings.some(w => w.code === 'BASE_PRESSURE_HIGH' && /20 بار/.test(w.text)));
});
t('وصفة: أرقام عربية وعلامة × وخطأ برقم السطر ومسافات غير متساوية', () => {
  assert.strictEqual(normalizeDigits('٥٠×٢٥'), '50×25');
  const spans = parseSpansText('٥٠×٢٥\n50x3 dist:10,15,25 plug:2');
  assert.deepStrictEqual(spans[0].slice(0, 2), [50, 25]);
  assert.deepStrictEqual(spans[1][2].distances, [10, 15, 25]);
  assert.throws(() => parseSpansText('50x25\nغلط'), /سطر 2/);
  assert.throws(() => parseSpansText('50x3 dist:10,15,20'), /سطر 1.*مجموع المسافات/);
  const geo = positions([[50, 3, { distances: [10, 15, 25] }]]);
  assert.deepStrictEqual(geo.r, [5, 17.5, 37.5]);
  assert.strictEqual(spansToRecipe([[50, 3, { distances: [10, 15, 25], plugs: [2] }]]),
    '50x3 plug:2 dist:10,15,25');
  const r = design({ ...base, Q: 150, spans: [[50, 3, { distances: [10, 15, 25] }], [50, 25]] });
  assert.ok(Math.abs(r.rows.reduce((a, x) => a + x.qReq, 0) - 150) < 1e-6);
});
t('مربعات بحور ومدخلات ووحدات وحفظ ورابط في الواجهة', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(html.includes('id="spanBoxes"') && html.includes('البحر هو المسافة التي يحملها البرج'));
  assert.ok(app.includes('مسافات غير متساوية') && app.includes('plug-btn') && app.includes('الطول ÷ العدد'));
  assert.ok((html.match(/class="field"/g) || []).length >= 15, 'كل مدخل في مربع مستقل');
  assert.ok(css.includes('.field{') && css.includes('.span-box{'));
  assert.ok(html.includes('id="unitMetric"') && html.includes('id="unitImperial"') && app.includes('convertUnitInputs'));
  assert.ok(app.includes('localStorage') && app.includes('designLink') && html.includes('id="copyLink"'));
  assert.ok(html.includes('class="action-bar"') && css.includes('.action-bar{position:relative'));
  assert.ok(/\.action-bar button\{flex:1;min-height:48px;height:48px/.test(css), 'أزرار صف واحد 48px');
  assert.ok(html.includes('class="meta-fold"') && !/<details class="meta-fold" open/.test(html), 'بيانات التقرير مطوية');
  const assumpPage = fs.readFileSync(path.join(__dirname, '..', 'assumptions.html'), 'utf8');
  const reportPage = fs.readFileSync(path.join(__dirname, '..', 'report.html'), 'utf8');
  assert.ok(assumpPage.includes('class="panel assumptions"') && assumpPage.includes('100% نظرية'),
    'افتراضات صفحة مستقلة كاملة');
  assert.ok(reportPage.indexOf('class="panel assumptions"') > reportPage.indexOf('materials-panel'),
    'افتراضات آخر التقرير');
  assert.ok(html.indexOf('id="summary"') < html.indexOf('profile-panel'), 'ملخص قبل البروفايل');
  assert.ok(/<span class="step">1<\/span>/.test(html) && !/<span class="step">[٠١٢٣٤]<\/span>/.test(html),
    'شارات خطوات بأرقام إنجليزية');
  assert.ok(html.includes('class="hero-line"') && html.includes('href="help.html">مساعدة</a>'), 'هيرو سطر ومساعدة في القائمة');
  assert.ok(css.includes('max-width:72ch') && css.includes('columns:2'), 'افتراضات 72 حرفًا وعمودان');
  assert.ok(html.includes('assump-simple'), 'جملة افتراضات مبسطة أولى');
  assert.ok(/\.cards\{display:grid;grid-template-columns:repeat\(3,1fr\)/.test(css), 'بطاقات 3×2');
  assert.ok(css.includes('@media (max-width:640px)') && css.includes('.span-cards{display:grid'),
    'بطاقة بحر موبايل تحت 640');
  assert.ok(html.includes('id="spanCards"') && app.includes('span-card'));
  assert.ok(css.includes('#family{width:100%}'), 'قائمة عائلة تتسع');
  assert.ok(html.includes('id="errorBanner"') && app.includes('showErrors') && css.includes('input.bad'),
    'بانر وإطار أحمر');
  const prof = profileSVG(design(base));
  assert.ok(prof.includes('data-span-label="1"') && prof.includes('>بحر 1</text>') && prof.includes('بحر 1: 50.0 م'), 'بروفايل تسمية بحر قصيرة لا تُقص');
  const strip = rateStripSVG(design(base));
  assert.ok(strip.includes('data-legend="rate"') && strip.includes('وسيلة الإيضاح'), 'وسيلة إيضاح مستقلة');
  const wide = rateStripSVG(design({ ...base, shapePct: 30 }));
  assert.ok(wide.includes('data-out-of-scale'), 'سهم لقيم خارج المقياس');
});

t('مربع البخاخات: ملء تلقائي وتسامح وإعادة حساب وطي سدادات وافتراضي', () => {
  const d = autoDistances(50, 30);
  assert.strictEqual(d.length, 30);
  assert.ok(Math.abs(d.reduce((a, c) => a + c, 0) - 50) < 1e-9, 'مجموع الملء التلقائي = الطول تمامًا');
  assert.ok(Math.max(...d) - Math.min(...d) <= 0.0011, 'خانات شبه متساوية');
  /* مجموع مقرّب 1.667×30=50.01 يمر بالتسامح، والخطأ الحقيقي يُرفض */
  assert.strictEqual(normalizeSpan([50, 30, { distances: Array(30).fill(1.667) }]).distances.length, 30);
  assert.throws(() => normalizeSpan([50, 30, { distances: Array(30).fill(1.7) }]), /مجموع المسافات/);
  assert.ok(distTolerance(30) >= 0.01);
  const fs = require('fs'), path = require('path');
  const html = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  assert.ok(app.includes("scheduleRun()") && app.includes('setTimeout(() => run(false), 600)'),
    'تعديل مسافة يعيد الحساب بتأخير');
  assert.ok(app.includes('markStale') && app.includes('stale-badge') && css.includes('.stale{opacity:.55}'),
    'نتائج قديمة معتّمة موسومة');
  assert.ok(app.includes("hidden = !$('summary').innerHTML.trim()"), 'ملخص قديم يبقى موسومًا عند خطأ تحقق');
  assert.ok(/dataset\.k === 'cnt'[\s\S]{0,900}updateSpanDynamic\(box, i, b\);\s*syncRecipe\(\); saveState\(\); scheduleRun\(\);/.test(app),
    'تغيير العدد يرسم الحقول ويحدّث حقل الوصفة المتقدم فورًا');
  assert.ok(app.includes('<details class="plug-fold"') && !app.includes('plug-fold" open'),
    'شبكات السدادات مطوية افتراضيًا');
  assert.ok(!html.includes('value="227.1247"'), 'تصرف البير فارغ عند الفتح');
  const r = design({ Q: 227.1247 / 0.227125, spans: Array(6).fill([50, 25]), IDmm: 150, C: 150,
    dropM: 1.8, endBasis: 'pipe', endP: 1.0342 / 0.0689476, systemId: 'senninger_up3',
    familyId: 'senninger.super_spray', minSize: 5 });
  assert.strictEqual(r.forward.Q.toFixed(1), '1004.7', 'المثال الافتراضي بأقرب مقاس و#5 داخليًا يقرأ 1004.7');
});


t('عيوب Instinct: رسم فوري ووصفة لا تجمد وسطر جمع على الطول الحالي', () => {
  const fs = require('fs'), path = require('path');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  /* 1) حقول التباعد واللابل يعاد رسمها على input لا change، بلا فقد تركيز العدد */
  assert.ok(!/dataset\.k === 'cnt'\) el\.addEventListener\('change'/.test(app),
    'لا إعادة رسم على change للعدد');
  assert.ok(/el\.addEventListener\('input'[\s\S]{0,900}updateSpanDynamic\(box, i, b\)/.test(app),
    'تعديل العدد/الطول يرسم الحقول واللابل فورًا على input');
  assert.ok(app.includes('grid.innerHTML = distGridHTML(b, i)') &&
    app.includes('plugGrid.innerHTML = plugGridHTML(b)'), 'رسم جزئي لحقول المسافات والمواضع');
  assert.ok(app.includes("class=\"plug-summary\"") && app.includes("querySelector('.plug-summary')"),
    'لابل السدادات يحدث مع العدد');
  /* 2) لا try/catch صامت في syncRecipe، والخطأ مسمى ببحره، والتطبيق محروس، والرابط من المربعات */
  assert.ok(!/catch \(e\) \{ \/\* مربع ناقص/.test(app), 'لا تجميد صامت للوصفة');
  const rl = recipeLines([[50, 25], [50, 3, { distances: [10, 15, 20] }], [50, 25]]);
  assert.strictEqual(rl.lines.length, 2, 'الوصفة تحدث لكل بحر صالح');
  assert.ok(rl.errors.length === 1 && /بحر 2.*مجموع المسافات/.test(rl.errors[0]),
    'خطأ البحر غير الصالح ظاهر برقمه');
  assert.ok(app.includes('recipeStaleError') && app.includes('لا تعكس مربعات البحور'),
    'النص القديم موسوم لا يعكس المربعات');
  assert.ok(app.includes('boxesRev > recipeRev && !recipeEditedWhileStale') &&
    app.includes('لن تُطبق الوصفة'), 'تطبيق الوصفة ممنوع فوق مربعات أحدث');
  assert.ok(!app.includes("st.recipe = $('spans').value"), 'رابط التصميم لا ينسخ نصًا قديمًا');
  assert.ok(app.includes('delete st.recipe'), 'وصفة غير متزامنة تحذف من الرابط والمربعات مرجع');
  /* 3) سطر الجمع على الطول الحالي: تغيير الطول يحمّره لا يبقيه أخضر على القديم */
  const auto = autoDistances(50, 25);
  assert.strictEqual(distSumInfo(50, 25, auto).bad, false, 'مجموع على الطول نفسه سليم');
  const moved = distSumInfo(60, 25, auto);
  assert.strictEqual(moved.bad, true, 'طول جديد بمسافات قديمة = غير متساويين');
  assert.ok(Math.abs(moved.sum - 50) < 1e-9, 'المجموع المعروض مجموع المسافات الفعلي');
  assert.ok(/updateSpanDynamic\(box, i, b\)[\s\S]{0,200}syncRecipe/.test(app) &&
    app.includes('updateDistSum(i, b)'), 'تعديل الطول يحدث سطر الجمع فورًا');
});

t('عيب Instinct: وصفة سدادات الموقع بفواصل يعاد تطبيقها round-trip', () => {
  /* البارسر يقبل الفواصل و+ معًا، وخلطهما في نمط واحد */
  assert.deepStrictEqual([...parsePlugPattern('2,4,6', 25)], [2, 4, 6]);
  assert.deepStrictEqual([...parsePlugPattern('2+4+6', 25)], [2, 4, 6]);
  assert.deepStrictEqual([...parsePlugPattern('1-3,7+9', 25)], [1, 2, 3, 7, 9]);
  assert.deepStrictEqual([...parsePlugPattern('1-8,alt', 42)],
    [...parsePlugPattern('1-8+alt', 42)], 'مدى وتناوب بفاصلة كـ+ تمامًا');
  /* round-trip كامل: ما تكتبه spansToRecipe من مربعات (سدادات قائمة، كزر
     «سد بالتناوب» أو تحديد يدوي) يعاد تحليله وتطبيقه بلا خطأ وبنفس السدادات */
  const altPlugs = []; for (let n = 2; n <= 25; n += 2) altPlugs.push(n);
  const spans = [[50, 25, { plugs: altPlugs }], [50, 25, { plugs: [3, 5, 9] }],
    [63.4, 42, { plugs: '1-8+alt', firstOffsetM: 12.8 }], [56.1, 38]];
  const recipe = spansToRecipe(spans);
  assert.ok(recipe.includes('plug:2,4,6'), 'وصفة الموقع تكتب السدادات بفواصل: ' + recipe.split('\n')[0]);
  const back = parseSpansText(recipe); // لا «نمط سدادات غير مفهوم» على نص الموقع
  assert.strictEqual(back.length, spans.length);
  back.forEach((span, i) => assert.deepStrictEqual(
    [...normalizeSpan(span).plugSet].sort((a, b) => a - b),
    [...normalizeSpan(spans[i]).plugSet].sort((a, b) => a - b),
    'سدادات بحر ' + (i + 1) + ' بعد إعادة التطبيق كما هي'));
  assert.strictEqual(spansToRecipe(back), recipe, 'round-trip ثانٍ مستقر حرفيًا');
  const geo = positions(back);
  assert.strictEqual(geo.pipeOutlets, 130);
  assert.strictEqual(geo.sprinklerCount, 25 - 12 + 22 + 17 + 38);
});


t('هوية سَيل: سبع صفحات ومسطرة بحور وختم تحذير واقتراح رياح غير تلقائي', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const pages = ['sheet.html', 'speed.html', 'area.html', 'help.html', 'guide.html', 'assumptions.html', 'families.html', 'report.html', 'about.html'];
  for (const p of pages) {
    const h = read(p);
    assert.ok(h.includes('سَيل') && h.includes('من المركز للطرف، مية محسوبة'), p + ' باسم سَيل وشعاره');
    assert.ok(h.includes('logo.svg') && h.includes('Alexandria') && h.includes('IBM+Plex+Sans+Arabic'), p + ' شعار وخطوط');
    for (const q of ['sheet.html', 'speed.html', 'area.html', 'help.html'])
      assert.ok(h.includes('href="' + q + '"'), p + ' قائمته فيها ' + q);
    assert.ok(!h.includes('href="report.html"'), p + ' بلا رابط تقرير: مسار واحد من طباعة');
    assert.ok(h.includes('class="bottomnav"'), p + ' تنقل موبايل سفلي');
    assert.ok(!h.includes('مصمم فواني السنتر بيفوت —'), p + ' بلا اسم قديم في الواجهة');
  }
  const css = read('styles.css'), app = read('app.js'), idx = read('sheet.html'), rep = read('report.html'), help = read('help.html');
  for (const q of ['guide.html', 'families.html', 'assumptions.html', 'about.html'])
    assert.ok(help.includes('href="' + q + '"'), 'مساعدة تصل ' + q);
  for (const c of ['#F6F1E7', '#17211D', '#146C7E', '#B45A28', '#E4D9BE', '#9A2A12'])
    assert.ok(css.includes(c), 'لون هوية ' + c);
  assert.ok(!css.includes('linear-gradient'), 'لا تدرجات في الهوية');
  assert.ok(idx.includes('id="spanRuler"') && app.includes('renderSpanRuler') && app.includes('بحر ${i + 1} (برج ${i + 1})'),
    'مسطرة بحور=أبراج');
  assert.ok(css.includes('.span-box{display:none}') && css.includes('.span-box.open{display:block}'),
    'بحر مفتوح واحد على الموبايل');
  assert.ok(app.includes('warn-code') && app.includes('WARN_DECISIVE') && app.includes('القياس أو المستند الحاسم'),
    'ختم تحذير: لغة بسيطة ثم رمز وقياس حاسم');
  assert.ok(idx.includes('id="copyLink"') && rep.includes('id="copyLink"'), 'نسخ الرابط في الحاسبة والتقرير');
  assert.ok(idx.includes('id="csv"'), 'CSV في قائمة المزيد بالحاسبة بعد توحيد مسار التقرير');
  assert.ok(!idx.includes('id="reportLink"') && idx.includes('id="moreBtn"') && idx.includes('id="actionMenu"'), 'شريط 3 أزرار والباقي في المزيد وبلا رابط تقرير');
  assert.ok(app.includes("'sheet.html')"), 'رابط نسخ التصميم يودي sheet.html لا المدخل');
  /* المكان والرياح: اقتراح موسوم غير تلقائي، مصدر مذكور، بديل يدوي */
  assert.ok(idx.includes('id="placeName"') && idx.includes('id="windManual"') && idx.includes('Open-Meteo'),
    'حقل مكان وبديل يدوي ومصدر مذكور');
  assert.ok(app.includes('archive-api.open-meteo.com') &&
    app.includes('wind_speed_10m_mean'), 'جلب ERA5 من Open-Meteo');
  /* المكان بالكتابة أو دبوس خريطة OpenStreetMap، والمصدر مذكور في الواجهة */
  assert.ok(idx.includes('id="windMap"') && idx.includes('id="windMapPin"') &&
    idx.includes('OpenStreetMap') && idx.includes('© OpenStreetMap contributors'),
    'دبوس خريطة OpenStreetMap ومصدر مذكور');
  assert.ok(app.includes('nominatim.openstreetmap.org') && app.includes('openstreetmap.org/export/embed.html'),
    'إحداثيات الكتابة والدبوس من OpenStreetMap');
  const pinUrl = osmEmbedUrl(20.5, 45.2, 2, 3, true);
  assert.ok(pinUrl.includes('marker=20.50000%2C45.20000') && pinUrl.includes('layer=mapnik'), 'رابط خريطة بدبوس');
  const center = coordsFromMapClick(0.5, 0.5, 25, 42, 18, 24);
  assert.ok(Math.abs(center.lat - 25) < 0.6 && Math.abs(center.lon - 42) < 1e-9, 'ضغطة مركز الخريطة');
  const corner = coordsFromMapClick(1, 0, 25, 42, 18, 24);
  assert.ok(Math.abs(corner.lat - 34) < 1e-6 && Math.abs(corner.lon - 54) < 1e-9, 'ضغطة ركن الخريطة');
  /* اليدوي مدخل من المستخدم لا مصدر، مع فترة وتاريخها */
  assert.ok(idx.includes('id="windPeriodType"') && idx.includes('id="windPeriodDate"') &&
    idx.includes('متوسط سنوي') && idx.includes('متوسط موسمي'), 'حقلا فترة المتوسط اليدوي');
  assert.ok(!app.includes('المصدر: إدخال يدوي'), 'اليدوي لا يوسم مصدرًا');
  assert.ok(windManualTag('annual', '2025').includes('مدخل من المستخدم (لا مصدر)') &&
    windManualTag('annual', '2025').includes('متوسط سنوي') &&
    windManualTag('annual', '2025').includes('تاريخ الفترة: 2025'), 'وسم سنوي بتاريخه');
  assert.ok(windManualTag('seasonal', 'يونيو–أغسطس 2025').includes('متوسط موسمي') &&
    windManualTag('seasonal', 'يونيو–أغسطس 2025').includes('يونيو–أغسطس 2025'), 'وسم موسمي بتاريخه');
  assert.ok(windManualTag('', '').includes('تاريخ الفترة غير مذكور'), 'طلب تاريخ الفترة عند غيابه');
  assert.ok(app.includes('اقتراح موسوم غير تلقائي') && app.includes('لا يتغير اختيارك تلقائيًا'),
    'اقتراح موسوم لا يغير الاختيار');
  assert.strictEqual(windAdvice(-1), null);
  assert.ok(/زاوية متوسطة/.test(windAdvice(5).angle) && /متوسطة/.test(windAdvice(5).droplet));
  assert.ok(/منخفضة/.test(windAdvice(12).angle) && /أكبر/.test(windAdvice(12).droplet));
  assert.ok(/منخفضة جدًا/.test(windAdvice(20).angle) && /كبيرة/.test(windAdvice(20).droplet));
  assert.ok(/تأجيل/.test(windAdvice(30).note));
});
t('قاعدة محمد: غير الموثّق يختفي من الواجهة تمامًا وبياناته تبقى داخليًا', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.strictEqual(FAMILIES.length, 41, 'البيانات الداخلية كاملة للبحث');
  assert.strictEqual(VISIBLE_FAMILIES.length, 28, 'الظاهر الموثّق فقط');
  const hidden = FAMILIES.filter(f => !isFamilyVisible(f));
  assert.strictEqual(hidden.length, 13);
  for (const f of VISIBLE_FAMILIES)
    assert.ok(f.usable && f.source && ['manufacturer_published', 'manufacturer_model', 'conflicting', 'rebrand_documented'].includes(f.status), f.id);
  const app = read('app.js'), fam = read('families.html');
  assert.ok(app.includes('VISIBLE_FAMILIES.map'), 'قائمة الاختيار من الظاهر فقط');
  assert.ok(fam.includes('DOCUMENTED.indexOf(x.status)>=0') && fam.includes('x.usable&&x.source'),
    'صفحة العائلات بنفس شرط التوثيق');
  assert.ok(!fam.includes('famFilter') && !fam.includes('FAMILIES.length'),
    'لا فلتر ولا عدد يكشف المخفي');
  for (const page of ['sheet.html', 'families.html', 'assumptions.html', 'report.html', 'about.html', 'guide.html', 'README.md']) {
    const h = read(page);
    assert.ok(!h.includes('غير منشور') && !h.includes('غير قابلة للتصميم'), page + ' بلا وسم غير موثّق');
    for (const f of hidden)
      assert.ok(!h.includes(f.name) && !h.includes(f.brand + ' —'), page + ' لا يعرض ' + f.id);
  }
  /* توثيق مستقبلي يظهر تلقائيًا: usable + مصدر + حالة موثقة */
  assert.ok(isFamilyVisible({ usable: true, source: 'https://example.com', status: 'manufacturer_published' }));
  assert.ok(!isFamilyVisible({ usable: true, source: null, status: 'manufacturer_published' }));
  assert.ok(!isFamilyVisible({ usable: false, source: 'https://example.com', status: 'unpublished' }));
});

t('عيوب Instinct العشرة في بناء سَيل', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = read('sheet.html'), app = read('app.js'), css = read('styles.css');
  // 1) عنصر خريطة OSM بمصدر ثابت في DOM المنشور ودبوس وإحداثيات
  assert.ok(/<iframe id="windMap"[^>]*src="https:\/\/www\.openstreetmap\.org\/export\/embed\.html\?bbox=/.test(html), 'iframe خريطة بمصدر');
  assert.ok(html.includes('id="windPinMark"') && html.includes('id="windCoords"') && app.includes('الدبوس عند'));
  // 2) فترة جلب سنوي/موسمي تغيّر المدى
  assert.ok(html.includes('id="windFetchPeriodType"') && html.includes('id="windSeasonStart"'));
  assert.deepStrictEqual(windFetchRange('annual', 6, 8, '2026-06-01'),
    { start: '2025-01-01', end: '2025-12-31', label: 'متوسط سنوي سنة 2025' });
  const seas = windFetchRange('seasonal', 6, 8, '2026-06-01');
  assert.strictEqual(seas.start, '2025-06-01'); assert.strictEqual(seas.end, '2025-08-31');
  assert.ok(app.includes('range.start') && app.includes('range.end'));
  // 3+6) طباعة عرضية للشيت وجدول داخل الحاوية
  assert.ok(css.includes('@page sheet{size:A4 landscape') && css.includes('.sheetwrap{page:sheet}'));
  assert.ok(/#sheet table\.sheet-table\{min-width:0;width:100%/.test(css));
  // 4) تحذير: جملة ثم كود منفصل بلا تكرار
  assert.ok(app.includes('visibleWarnings(r.warnings)') && app.includes('class="warn-text"') &&
    app.includes('</span> <span class="warn-code"'));
  // 5) موبايل: لا شريط علوي مكرر وجداول بطاقات
  assert.ok(/@media \(max-width:640px\)\{[^}]*\.topnav\{display:none\}/s.test(css));
  assert.ok(css.includes('content:attr(data-label)') && app.includes('data-label="مخرج جهاز"') && app.includes('data-label="موضع داخل البحر"'));
  // 7+10) دروب ملاحظة لا عمود، ورؤوس مترية
  assert.ok(!app.includes('<th>طول دروب</th>') && app.includes('طول الدروب موحّد لكل المخارج'));
  assert.ok(app.includes("ضغط أنبوب عند المخرج / ضغط رشاش ' + (m ? 'بار' : 'psi')") &&
    app.includes("تصرف مطلوب/فعلي ' + (m ? 'م³/ساعة' : 'GPM')"));
  // 8) عمق على الفعلي
  const r = design(base);
  const area = Math.PI * r.L * r.L;
  assert.ok(Math.abs(r.grossDepthMmDay - r.forward.Q * 3.78541 * 60 * 24 / area) < 1e-9, 'عمق فعلي');
  // 9) قسم بلا رشاش
  const rp = design({ ...base, Q: 350, spans: [[63.4, 42, { plugs: '1-8+alt' }], [62, 41, { plugs: 'alt' }]] });
  assert.strictEqual(spanReport(rp)[0].sectionsMmH[0], null);
  assert.ok(app.includes("'غير مروي'"));
});

t('حاسبة سرعة البيفوت: زمن لفة 100% فوري وبلا أمثلة جاهزة', () => {
  const st = speedTable({ revHours100: 8.4, customPct: 62 });
  assert.strictEqual(st.rows.length, 21, '5-100 خطوة 5 زائد يدوية');
  assert.deepStrictEqual(st.rows.filter(r => r.pct % 5 === 0).map(r => r.pct),
    Array.from({ length: 20 }, (_, i) => 100 - i * 5), 'الجدول ينزل لحد 5%');
  const odd = speedTable({ revHours100: 8.4, customPct: 37 });
  const oddRow = odd.rows.find(r => r.pct === 37);
  assert.ok(oddRow && oddRow.custom && Math.abs(oddRow.revHours - 8.4 * 100 / 37) < 1e-9,
    'نسبة التشغيل 37% سطرها موجود ومعلم');
  assert.strictEqual(odd.rows.length, 21, '5-100 خطوة 5 زائد نسبة التشغيل 37');
  const at = p => st.rows.find(r => r.pct === p);
  assert.ok(Math.abs(at(70).revHours - 12) < 1e-9, 'من زمن 100% يساوي 8.4: عند70% الزمن12');
  assert.ok(Math.abs(at(100).revHours - 8.4) < 1e-9 && at(100).full);
  assert.ok(Math.abs(at(35).revHours - 24) < 1e-9);
  assert.ok(Math.abs(at(62).revHours - 12 * 70 / 62) < 1e-9 && at(62).custom, 'نسبة يدوية');
  assert.throws(() => speedTable({ knownPct: 0, knownHours: 12 }));
  assert.throws(() => speedTable({ knownPct: 70, knownHours: 0 }));
  assert.throws(() => speedTable({ revHours100: 8.4, customPct: 101 }));
  const wf = speedTable({ revHours100: 8.4, flowM3h: 200, startTime: '06:00' });
  const wat = p => wf.rows.find(r => r.pct === p);
  assert.strictEqual(wat(70).waterM3, 2400, 'كمية الدورة = الفلو × الزمن');
  assert.ok(Math.abs(wat(100).waterM3 - 200 * 8.4) < 1e-9);
  assert.strictEqual(wat(70).endClock, '6:00 م'); assert.strictEqual(wat(70).endDayOffset, 0);
  assert.strictEqual(wat(35).endClock, '6:00 ص'); assert.strictEqual(wat(35).endDayOffset, 1, 'انتهاء اليوم التالي');
  assert.strictEqual(wf.startClock, '6:00 ص', 'ساعة البدء معروضة 12 ساعة');
  for (const [startTime, expected] of [['00:00', '12:00 ص'], ['00:30', '12:30 ص'],
      ['11:59', '11:59 ص'], ['12:00', '12:00 م'], ['12:30', '12:30 م'], ['23:59', '11:59 م']]) {
    const edge = speedTable({ revHours100: 0.000001, startTime });
    assert.strictEqual(edge.startClock, expected, 'بدء ' + startTime + ' يعرض ' + expected);
  }
  assert.strictEqual(at(70).waterM3, null); assert.strictEqual(at(70).endClock, null);
  assert.throws(() => speedTable({ revHours100: 8.4, flowM3h: 0 }));
  assert.throws(() => speedTable({ revHours100: 8.4, startTime: '25:00' }));
  // وحدتان: م³/ساعة وGPM، وكمية الدورة م³ وجالون
  assert.ok(Math.abs(flowToM3h(1000, 'gpm') - 227.12470704) < 1e-9, '1000 GPM = 227.1247 م³/ساعة');
  assert.ok(Math.abs(m3hToFlow(227.12470704, 'gpm') - 1000) < 1e-9, 'عكس التحويل');
  assert.ok(Math.abs(m3ToGallons(1) - 264.172052358) < 1e-9, 'م³ = 264.172 جالون');
  assert.ok(Math.abs(gallonsToM3(m3ToGallons(2724)) - 2724) < 1e-9, 'ذهاب وعودة');
  const gal = speedTable({ revHours100: 8.4, flow: 1000, flowUnit: 'gpm' });
  const g70 = gal.rows.find(r => r.pct === 70);
  assert.ok(Math.abs(gal.flowM3h - 227.12470704) < 1e-9 && Math.abs(gal.flowGpm - 1000) < 1e-9);
  assert.ok(Math.abs(g70.waterGal - 720000) < 1e-6, '1000 GPM × 12 ساعة = 720000 جالون');
  assert.ok(Math.abs(g70.waterM3 - 2725.49648448) < 1e-9, 'نفس الكمية بالمتر المكعب');
  const m3in = speedTable({ revHours100: 8.4, flow: 227.12470704, flowUnit: 'm3h' });
  assert.ok(Math.abs(m3in.rows.find(r => r.pct === 70).waterGal - 720000) < 1e-6, 'نفس النتيجة من إدخال متري');
  assert.throws(() => speedTable({ revHours100: 8.4, flow: 100, flowUnit: 'lps' }));
  // تبديل الوحدة ذهابًا وعودة بلا انحراف: العرض المقرّب 263.4647 لو حُوّل منه
  // لعاد 1160.0002، فالواجهة تخزّن الأصلية (1160 GPM) وتحوّل منها كل مرة
  assert.strictEqual(Math.round(flowToM3h(1160, 'gpm') * 10000) / 10000, 263.4647, 'عرض 1160 GPM بالمتري مقرّبًا');
  assert.ok(Math.abs(m3hToFlow(263.4647, 'gpm') - 1160) > 1e-4, 'التحويل من المعروض المقرّب ينحرف فعلًا');
  assert.ok(Math.abs(m3hToFlow(flowToM3h(1160, 'gpm'), 'gpm') - 1160) < 1e-9, 'التحويل من الأصلية يعود 1160 تمامًا');
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const spd = read('speed.html'), idx = read('sheet.html'), app = read('app.js'), sjs = read('speed.js');
  for (const id of ['speedCalc', 'speedRevHours100', 'speedCustomPct', 'speedFlow', 'speedFlowLabel', 'speedFlowUnitM3h', 'speedFlowUnitGpm', 'speedStart', 'speedTable'])
    assert.ok(spd.includes('id="' + id + '"'), 'speed.html فيه ' + id);
  assert.ok(/src="speed\.js\?v=[^"]+"/.test(spd) && !spd.includes('src="app.js"') && !spd.includes('families.js'),
    'صفحة السرعة بلا كود تصميم الشيت');
  assert.ok(!/id="speed(?:RevHours100|CustomPct|Flow|AreaHa)"[^>]*\s(?:value|placeholder)=/.test(spd) && !spd.includes('value="70"') && !spd.includes('value="65"'), 'خانات السرعة فارغة بلا أمثلة جاهزة');
  assert.ok(idx.includes('id="speedSummary"') && idx.includes('href="speed.html"'),
    'السرعة المكررة داخل الشيت ملخص ولينك للصفحة المستقلة');
  assert.ok(!idx.includes('id="speedRevHours100"'), 'لا مدخلات سرعة مكررة داخل الشيت');
  assert.ok(!app.includes('speedTable') && !app.includes('renderSpeed'), 'منطق السرعة في speed.js وحده يخدم المكانين');
  assert.ok(spd.includes('id="speedStartDisplay"') && sjs.includes('st.startClock') && sjs.includes('formatStartTime12(d.startTime)') && sjs.includes('ساعة البدء '), 'بدء وانتهاء 12 ساعة في الخانة والأجهزة والمشاركة');
  assert.ok(sjs.includes('كمية مياه الدورة (') && sjs.includes('جالون') && sjs.includes('setFlowUnit'), 'تبديل وحدة العرض م³/جالون');
  assert.ok(sjs.includes('flowOriginal') && sjs.includes('captureFlowOriginal') && sjs.includes('flowDisplayValue(unit)') &&
    sjs.includes('flowToM3h(flowOriginal.value, flowOriginal.unit)'),
    'التبديل والحساب من القيمة الأصلية المدخلة لا من المعروض المقرّب');
  // عمق اللفة من مساحة اختيارية: 2400 م³ على 30 هكتار = 8 مم
  const dep = speedTable({ revHours100: 8.4, flowM3h: 200, areaHa: 30 });
  assert.ok(Math.abs(dep.rows.find(r => r.pct === 70).depthMm - 8) < 1e-9, 'عمق اللفة مم');
  assert.strictEqual(speedTable({ revHours100: 8.4, flowM3h: 200 }).rows[0].depthMm, null, 'بلا مساحة لا عمق');
  assert.throws(() => speedTable({ revHours100: 8.4, areaHa: 0 }));
  // كارت سرعة التشغيل الفوري من زمن اللفة الكاملة عند100%
  const op = speedTable({ revHours100: 8.4, customPct: 65, flowM3h: 200, areaHa: 30 }).operating;
  assert.ok(op && Math.abs(op.revHours - 12 * 70 / 65) < 1e-9, 'زمن لفة سرعة التشغيل 65%');
  assert.ok(Math.abs(op.waterM3 - 200 * 12 * 70 / 65) < 1e-9, 'كمية مية لفة سرعة التشغيل');
  assert.ok(Math.abs(op.depthMm - 200 * 12 * 70 / 65 / 300) < 1e-9, 'عمق لفة سرعة التشغيل');
  assert.strictEqual(speedTable({ revHours100: 8.4 }).operating, null, 'بلا نسبة تشغيل لا كارت نتائج');
  assert.ok(sjs.includes('speedWater: flowM3h != null') &&
    sjs.includes('speedDepth: flowM3h != null && areaHa != null') &&
    sjs.includes('speedEnd: start != null') &&
    !sjs.includes("? '—'"),
    'التصرف والمساحة والبدء اختياريون: لا كروت أو أعمدة شرطات فارغة');
  assert.ok(spd.includes('نسبة السرعة اللي شغال عليها (%)') && spd.includes('id="speedOperatingCard"') &&
    spd.indexOf('id="speedOperatingCard"') < spd.indexOf('id="speedTable"'), 'خانة وكارت بارز قبل الجدول');
  assert.ok(sjs.includes('speed-operating-card') && sjs.includes('زمن اللفة') && sjs.includes('كمية مية اللفة') &&
    sjs.includes('(شغال عليها)'), 'الكارت يعرض الزمن والكمية والعمق والجدول يعلّم الصف');
  assert.ok(spd.includes('id="speedAreaHa"') && sjs.includes('عمق اللفة (مم)') && sjs.includes('speedDepth'), 'خانة مساحة وعمود عمق بعلامة اختيار');
  assert.ok(read('styles.css').includes('label.check input[type=checkbox]{width:20px'), 'مربع الجدول الكامل لا يتمدد');
  assert.ok(!idx.includes('placeholder="مثال: 153.2"') && !idx.includes('placeholder="مثال: 2.3"') && !idx.includes('placeholder="مثال: 1.03"'), 'لا أمثلة قطر ودروب وضغط نهاية في الخانات');
  assert.ok(idx.includes('نسخ رابط بلا بيانات مشروع') && idx.includes('رابط فني للقراءة بس'), 'توضيح زري الرابط');
  assert.ok(read('area.html').includes('نصف الدائرة مساحة الجهاز، والعجلة ضعفها'), 'شرح نصف الدائرة والعجلة');
  const css = read('styles.css'), ajs = read('area.js');
  for (const sel of ['#speedTable table', '#areaResult table', '#speedTable thead', '#areaResult thead',
    '#speedTable tbody tr', '#areaResult tbody tr', '#speedTable td::before', '#areaResult td::before'])
    assert.ok(css.includes(sel), 'موبايل: محدد بطاقات ' + sel);
  assert.ok(sjs.includes('data-label="نسبة السرعة %"') && ajs.includes('data-label="البرج"'),
    'خلايا السرعة والمساحات تحمل data-label لبطاقات الموبايل');
});
t('توثيق Komet KPT/Rapid Fit: مصادر وطبعات وحارس 10-52 وقطر نموذج الشركة', () => {
  const kpt = FAMILIES.find(f => f.id === 'komet.kpt');
  assert.ok(kpt && kpt.usable && kpt.status === 'manufacturer_published' && isFamilyVisible(kpt));
  assert.deepStrictEqual(kpt.nozzle, [10, 52], 'حارس العائلة 10-52 والمتنازع موسوم');
  assert.strictEqual(kpt.source, 'https://www.kometirrigation.com/en/products/rapid-fit-nozzles');
  assert.strictEqual(kpt.sources.length, 3);
  const byUrl = u => kpt.sources.find(x => x.url === u);
  assert.ok(byUrl('https://www.kometirrigation.com/en/products/rapid-fit-nozzles').covers.includes('45 مقاسًا #8–#52'));
  const rif597 = kpt.sources.find(x => x.url.includes('rif-597'));
  assert.ok(rif597 && rif597.label.includes('Rif. 597') && rif597.edition.includes('محل Rif. 249/251/387'));
  assert.ok(!kpt.sources.some(x => x.url.includes('watersupply')), 'Rif. 387 لم يعد مرجعًا');
  const rif504 = byUrl('https://a.storyblok.com/f/290953902895530/e19805c641/brochure-komet-kpt-a4-rif-504.pdf');
  assert.ok(rif504.label.includes('Rif. 504') && rif504.edition.includes('ED. Z24/05'));
  for (const n of [10, 16, 23, 29, 34, 40, 45, 52])
    assert.ok(rif504.covers.includes('#' + n), 'قطر #' + n);
  assert.ok(rif504.covers.includes('نموذج الشركة المصنعة'));
  assert.ok(kpt.docNotes.some(x => x.includes('معامل كل مقاس') && x.includes('#24')));
  assert.ok(kpt.docNotes.some(x => x.includes('#8–#13') && x.includes('10–52')));
  const fam = fs.readFileSync(path.join(__dirname, '..', 'families.html'), 'utf8');
  assert.ok(fam.includes('x.sources') && fam.includes('الطبعة:') && fam.includes('يغطي:') && fam.includes('x.docNotes'),
    'صفحة العائلات تربط كل قيمة بمصدرها وطبعتها');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(app.includes('جدول Komet Rapid Fit الرسمي الحي') && app.includes('Rif. 597 يختلف في #8–#13'));
});

t('توثيق Senninger Super Spray: مظروف وقطر فوق #12 لا تنشره الشركة وطريقا الحل', () => {
  const ss = FAMILIES.find(f => f.id === 'senninger.super_spray');
  assert.ok(ss && ss.usable && ss.status === 'manufacturer_published' && isFamilyVisible(ss));
  assert.deepStrictEqual(ss.nozzle, [4, 26]);
  assert.deepStrictEqual(ss.psi, [6, 40]);
  assert.deepStrictEqual(ss.flowGpm, [0.27, 29.96]);
  assert.strictEqual(ss.spacingMaxM, 3.0);
  assert.strictEqual(ss.sources.length, 2);
  const mech = ss.sources.find(x => x.edition.includes('2023') && x.edition.includes('17'));
  assert.ok(mech && mech.covers.includes('#4–#26') && mech.covers.includes('6–40 psi')
    && mech.covers.includes('0.27–29.96 gpm') && mech.covers.includes('3.0 م'));
  const solid = ss.sources.find(x => x.url ===
    'https://www.hunterirrigation.com/sites/default/files/2026-03/senninger-solid-set-nursery-irrigation-products-a4.pdf');
  assert.ok(solid && solid.covers.includes('ينتهي عند #12')
    && solid.covers.includes('Consult factory for specific performance data')
    && solid.edition.includes('2014') && solid.edition.includes('2023-10-04'));
  assert.ok(ss.diameterNull.includes('#5–#12') && ss.diameterNull.includes('فوق #12 فقط لا تنشره الشركة')
    && ss.diameterNull.includes('لا يُحسب هنا'));
  assert.ok(ss.docNotes.some(x => x.includes('طلب بيانات الأداء من مصنع Senninger/Hunter')));
  assert.ok(ss.docNotes.some(x => x.includes('0.91/1.83') && x.includes('0.69/1.03/1.38')
    && x.includes('شبكة 1 م')));
  assert.ok(ss.docNotes.some(x => x.includes('عرض التغطية فقط') && x.includes('ليس في الهيدروليكا')));
  const fam = fs.readFileSync(path.join(__dirname, '..', 'families.html'), 'utf8');
  assert.ok(fam.includes('x.flowGpm'), 'صفحة العائلات تعرض مدى التصرف الموثق');
  const r = design(base);
  assert.ok(r.warnings.some(w => w.code === 'DIAMETER_NULL' && w.text.includes('لا يُحسب هنا')),
    'التحذير يبقى كما هو');
});

t('توثيق Komet KPS/KPW وتوحيد Rif. 597 مرجعًا واحدًا', () => {
  const kps = FAMILIES.find(f => f.id === 'komet.kps');
  assert.ok(kps && kps.usable && kps.status === 'manufacturer_published' && isFamilyVisible(kps));
  assert.strictEqual(kps.system, 'komet_rapid_fit');
  assert.deepStrictEqual(kps.nozzle, [10, 52], 'حارس 10-52 كما في KPT');
  assert.deepStrictEqual(kps.psi, [6, 20], 'قفل KPS عند 1.38 بار = 20 psi');
  assert.ok(kps.sources.some(x => x.url.includes('rif-597') && x.covers.includes('0.9/1.8/2.7')
    && x.covers.includes('1.38 بار') && x.covers.includes('#8–#52')));
  assert.ok(kps.sources.some(x => x.url.includes('rapid-fit-nozzles')
    && x.covers.includes('KPT وKPS وKPT Peak')));
  assert.ok(kps.docNotes.some(x => x.includes('جدول Rapid Fit نفسه') && x.includes('Rif. 597 ص2')));
  assert.ok(kps.docNotes.some(x => x.includes('2.1 بار') && x.includes('مقفولة عند 1.38 بار')
    && x.includes('نموذج الشركة')));
  assert.ok(kps.docNotes.some(x => x.includes('Rif. 512') && x.includes('Rif. 510')));
  const kpw = FAMILIES.find(f => f.id === 'komet.kpw');
  assert.ok(kpw && kpw.usable && kpw.status === 'manufacturer_published' && isFamilyVisible(kpw));
  assert.ok(kpw.endOfSystem && kpw.nozzle === null, 'KPW نهاية نظام بفوهات مم لا مقاسات باقة');
  assert.ok(kpw.sources.some(x => x.url.includes('rif-597') && x.covers.includes('10–18 مم')
    && x.covers.includes('1–4 بار') && x.covers.includes('head-up') && x.covers.includes('head-down')));
  assert.ok(kpw.docNotes.some(x => x.includes('لا null')));
  const r = design(Object.assign({}, base, { systemId: 'komet_rapid_fit', familyId: 'komet.kpw' }));
  assert.ok(r.warnings.some(w => w.code === 'END_OF_SYSTEM_DEVICE'), 'حارس نهاية النظام');
  for (const f of FAMILIES.filter(x => x.brand === 'Komet'))
    for (const s of (f.sources || []))
      assert.ok(!/rif-249|rif-251|Rif\. 387(?!\s*\))/.test(s.url + s.label) || s.label.includes('Rif. 597'),
        'لا مرجع Komet قديم: ' + f.id);
});

t('توثيق Twin Max وWS-PDI/WS-CPS-05 وتصحيح Super Spray واقتراح رياح بعائلة', () => {
  const tm = FAMILIES.find(f => f.id === 'komet.twin_max');
  assert.ok(tm && tm.usable && tm.status === 'manufacturer_published' && isFamilyVisible(tm));
  assert.ok(tm.endOfSystem && tm.nozzle === null, 'Twin Max مدفع نهاية نظام بفوهات مم');
  assert.deepStrictEqual(tm.psi, [29, 94], '2–6.5 بار');
  assert.ok(tm.sources.some(x => x.url.includes('rif-622') && x.edition.includes('Z25/09')
    && x.covers.includes('24°') && x.covers.includes('0.82') && x.covers.includes('3–4%')));
  assert.ok(tm.sources.some(x => x.url.includes('rif-623') && x.covers.includes('0.4–1.4%')
    && x.covers.includes('لا معامل إصدار')));
  assert.ok(tm.docNotes.some(x => x.includes('12°') && x.includes('معامل غير منشور بلا قيمة')
    && x.includes('خارج القابل للتصميم')));
  const r = design(Object.assign({}, base, { systemId: 'komet_rapid_fit', familyId: 'komet.twin_max' }));
  assert.ok(r.warnings.some(w => w.code === 'END_OF_SYSTEM_DEVICE'), 'حارس نهاية النظام Twin Max');
  const pdi = FAMILIES.find(f => f.id === 'alwasail.ws_pdi');
  assert.ok(pdi && !pdi.usable && !isFamilyVisible(pdi), 'WS-PDI مخفي حتى يتوثق');
  assert.ok(pdi.source.includes('pivot-drip-irrigation-system'));
  const pdiNotes = pdi.docNotes.join(' ');
  assert.ok(pdiNotes.includes('مانيفولد تنقيط لا رشاش') && pdiNotes.includes('0.40/0.25')
    && pdiNotes.includes('Thabit PC') && pdiNotes.includes('20 باعثًا') && pdiNotes.includes('0.5–2.5'));
  const cps = FAMILIES.find(f => f.id === 'alwasail.ws_cps_05');
  assert.ok(cps && !isFamilyVisible(cps) && cps.docNotes.some(x => x.includes('#5–30')
    && x.includes('بلا جدول تصرف') && x.includes('null')));
  const ss = FAMILIES.find(f => f.id === 'senninger.super_spray');
  assert.ok(ss.docNotes.some(x => x.includes('#5–#12') && x.includes('10–40 psi')
    && x.includes('فوق #12 فقط')));
  assert.ok(ss.sources.some(x => x.covers.includes('#5–#12') && x.covers.includes('10–40 psi')));
  for (const v of [5, 12, 20, 30]) {
    const a = windAdvice(v);
    assert.ok(a.familyId && a.family && a.deflector, 'اقتراح رياح يسمي عائلة وديفلكتور عند ' + v);
    assert.ok(VISIBLE_FAMILIES.some(f => f.id === a.familyId), 'من الظاهر الموثق فقط: ' + a.familyId);
  }
  assert.strictEqual(windAdvice(5).familyId, 'nelson.r3000');
  assert.strictEqual(windAdvice(12).familyId, 'komet.kps');
  assert.strictEqual(windAdvice(20).familyId, 'senninger.ldn_single');
  assert.strictEqual(windAdvice(30).familyId, 'senninger.ldn_bubbler');
});


t('توثيق RainTek RVN إعادة تسمية Nelson وNelson 3TN/3NV موثقة', () => {
  const rvn = FAMILIES.find(f => f.id === 'raintek.rvn');
  assert.ok(rvn && rvn.usable && rvn.status === 'rebrand_documented' && isFamilyVisible(rvn));
  assert.strictEqual(rvn.system, 'nelson_3tn_3nv', 'موديل RVN من نظام Nelson لا نظام مستقل');
  assert.deepStrictEqual(rvn.nozzle, [9, 50]);
  assert.deepStrictEqual(rvn.psi, [6, 50]);
  assert.strictEqual(statusAr(rvn.status), 'إعادة تسمية موثّقة');
  const cat = rvn.sources.find(x => x.url ===
    'https://www.raintekglobal.com/uploads/202501/PIVOT-SPRINKLER-CATALOG_1735887041_WNo.pdf');
  assert.ok(cat && cat.edition.includes('2024') && cat.edition.includes('ص17')
    && cat.edition.includes('بلا طبقة نص') && cat.covers.includes('قيمة بقيمة عند 15 psi')
    && cat.covers.includes('لا مصدر مستقل'));
  const nel = rvn.sources.find(x => x.url.includes('3TN_3NV'));
  assert.ok(nel && nel.edition.includes('6/23') && nel.covers.includes('لا يُستخدم معامل Nelson'));
  assert.ok(rvn.docNotes.some(x => x.includes('إعادة تسمية') && x.includes('لا تُحسب مصدرًا مستقلًا')));
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(app.includes('RainTek RVN') && app.includes('لا يُستخدم معامل Nelson باسمها'));
  const fam = fs.readFileSync(path.join(__dirname, '..', 'families.html'), 'utf8');
  assert.ok(fam.includes("rebrand_documented:'إعادة تسمية موثّقة'") && fam.includes("'rebrand_documented'"));
  const r = design(Object.assign({}, base, { systemId: 'nelson_3tn_3nv', familyId: 'raintek.rvn' }));
  assert.ok(!r.warnings.some(w => w.code === 'FAMILY_NOT_DESIGNABLE'), 'RVN قابلة للتصميم كإعادة تسمية');
});


t('حاسبة المساحات والجرر: مثال قبول ملف محمد حرفيًا', () => {
  const r = areaCalc({ lengths: [56, 54, 54, 54, 54, 54], nominalFeddan: 71.4 });
  assert.strictEqual(r.radiusM, 326);
  assert.deepStrictEqual(r.rows.map(x => x.ridges), [31, 30, 30, 30, 30, 30]);
  assert.ok(Math.abs(r.totalRidgesExact - 181.111111111111) < 1e-9, r.totalRidgesExact);
  assert.strictEqual(r.totalRidges, 181);
  assert.ok(Math.abs(r.fullFeddan - 79.4942621078354) < 1e-9, r.fullFeddan);
  assert.ok(Math.abs(r.fullHa - 33.3875900852909) < 1e-9, r.fullHa);
  assert.deepStrictEqual(r.rows.map(x => x.cumRidges), [31, 61, 91, 121, 151, 181]);
  assert.ok(Math.abs(r.rows[0].ridgesExact - 31.1111111111111) < 1e-9);
  assert.ok(Math.abs(r.rows[0].ridgeAreaFeddan - 0.279044779112887) < 1e-12);
  assert.ok(Math.abs(r.halfFeddan - 39.747) < 0.001, r.halfFeddan);
  assert.ok(Math.abs(r.halfHa - 16.694) < 0.001, r.halfHa);
  assert.ok(Math.abs(r.densityFeddan - 181 / 39.747) < 0.01, r.densityFeddan);
  assert.ok(Math.abs(r.densityHa - 181 / 16.694) < 0.01, r.densityHa);
  assert.ok(Math.abs(r.rows[0].densityFeddan - 31 / r.rows[0].areaFeddan) < 1e-9);
  assert.ok(Math.abs(r.rows[0].densityHa - 31 / r.rows[0].areaHa) < 1e-9);
  assert.strictEqual(sanitizeAreaState({}).areaUnit, 'feddan');
  assert.strictEqual(sanitizeAreaState({ areaUnit: 'ha' }).areaUnit, 'ha');
  assert.strictEqual(sanitizeAreaState({ areaUnit: 'evil' }).areaUnit, 'feddan');
  assert.deepStrictEqual(sanitizeAreaState({ resultsVersion: 5, results: ['fullHa','halfHa'] }).results,
    ['fullFeddan','halfFeddan'], 'اختيارات هكتار قديمة تترحل لبنود المساحة العامة');
  assert.ok(areaCsvText(r, 'ha').includes('المساحة التراكمية (هكتار)') &&
    areaCsvText(r, 'ha').includes('كثافة الجرر (جرّة/هكتار)'));
  assert.strictEqual(areaStripGeometry(r, 'half', 640, 0, 'ha').strips[0].labelText,
    '1 · ' + r.rows[0].areaHa.toFixed(2) + ' هكتار');
  assert.ok(Math.abs(r.nominal.nominalRadiusM - 308.96) < 0.01, r.nominal.nominalRadiusM);
  assert.ok(Math.abs(r.nominal.radiusDiffM - 17.04) < 0.01, r.nominal.radiusDiffM);
  assert.ok(Math.abs(r.nominal.areaDiffPct - 11.34) < 0.01, r.nominal.areaDiffPct);
  assert.ok(Math.abs(r.rows[0].areaFeddan - 8.65) < 0.01, r.rows[0].areaFeddan);
  assert.ok(Math.abs(r.rows[5].areaFeddan - 3.14) < 0.01, r.rows[5].areaFeddan);
  assert.ok(Math.abs(r.rows[5].cumFeddan - r.halfFeddan) < 1e-9, 'التراكمية تنتهي بنصف الدائرة');
  // طول الجرة الطولي عند بداية/نهاية كل برج: وتر الدائرة 2√(R²−x²)
  assert.ok(Math.abs(r.rows[0].ridgeLenStartM - 652) < 1e-9, 'برج 1 بداية = قطر الدائرة');
  assert.ok(Math.abs(r.rows[0].ridgeLenEndM - 642.31) < 0.01, r.rows[0].ridgeLenEndM);
  assert.ok(Math.abs(r.rows[5].ridgeLenStartM - 359.40) < 0.01, r.rows[5].ridgeLenStartM);
  assert.strictEqual(r.rows[5].ridgeLenEndM, 0, 'عند الطرف طول الجرة صفر');
  for (let i = 1; i < r.rows.length; i++)
    assert.strictEqual(r.rows[i].ridgeLenStartM, r.rows[i - 1].ridgeLenEndM, 'نهاية برج = بداية اللي بعده');
  // برج واحد مدخل حتى الآن: نتيجة فورية بلا انتظار باقي الأبراج
  const one = areaCalc({ lengths: [56] });
  assert.strictEqual(one.rows[0].ridges, 31);
  assert.ok(Math.abs(one.rows[0].areaFeddan - 1.173) < 0.001, one.rows[0].areaFeddan);
  assert.strictEqual(one.rows[0].ridgeLenStartM, 112);
  assert.strictEqual(one.rows[0].ridgeLenEndM, 0);
  assert.ok(Math.abs(r.rows.reduce((s, x) => s + x.areaFeddan, 0) - r.halfFeddan) < 1e-9);
  // آخر برج يأخذ الباقي حتى يطابق المجموع تقريب نصف القطر ÷ العرض
  const odd = areaCalc({ lengths: [10, 10, 10] });
  assert.strictEqual(odd.totalRidges, Math.round(30 / 1.8));
  assert.strictEqual(odd.rows.reduce((s, x) => s + x.ridges, 0), odd.totalRidges);
  // المزروعة ناحية السنتر أكبر مساحة من ناحية الطرف لنفس العدد في برج الطرف
  const cen = areaCalc({ lengths: [56, 54, 54, 54, 54, 54], planted: [0,0,0,0,0,15], plantedSide: 'center' });
  const tip = areaCalc({ lengths: [56, 54, 54, 54, 54, 54], planted: [0,0,0,0,0,15], plantedSide: 'tip' });
  assert.ok(cen.rows[5].plantedFeddan > tip.rows[5].plantedFeddan, 'مكان المزروعة يغيّر المساحة');
  assert.strictEqual(cen.rows[5].remainingRidges, 15);
  assert.ok(Math.abs(cen.rows[5].plantedFeddan + cen.rows[5].remainingFeddan - cen.rows[5].areaFeddan) < 1e-9);
  const all = areaCalc({ lengths: [56, 54], planted: [31, 30], plantedSide: 'tip' });
  assert.ok(Math.abs(all.remainingFeddan) < 1e-9, 'كل الجرر مزروعة = لا متبقي');
  assert.throws(() => areaCalc({ lengths: Array(21).fill(50) }), /20/);
  // جدول «مساحة الجرر» في المرجع حرفيًا: 30 + 30 + 15 والباقي فارغ
  const sheetPlanted = areaCalc({ lengths: [56, 54, 54, 54, 54, 54],
    planted: [30, 30, 15], plantedSide: 'center' });
  assert.deepStrictEqual(sheetPlanted.rows.slice(0, 3).map(x => [x.plantedFromM, x.plantedToM]),
    [[0, 54], [56, 110], [110, 137]], 'من/إلى بعد = عدد المزروعة × عرض الجرّة');
  assert.ok(Math.abs(sheetPlanted.rows[0].plantedFeddan - 8.344363007325224) < 1e-12);
  assert.ok(Math.abs(sheetPlanted.rows[1].plantedFeddan - sheetPlanted.rows[1].areaFeddan) < 1e-12,
    'المزروعة = كل جرر البرج فمساحته كاملة');
  assert.ok(Math.abs(sheetPlanted.rows[2].plantedFeddan - 3.87750614331285) < 1e-12);
  assert.strictEqual(sheetPlanted.rows[3].plantedInput, null, 'الفارغ = ماتزرعش لا صفر مدخل');
  assert.strictEqual(sheetPlanted.rows[3].plantedFromM, null);
  assert.strictEqual(sheetPlanted.plantedRidges, 75);
  assert.ok(Math.abs(sheetPlanted.plantedFeddan - 20.317865724075077) < 1e-12);
  assert.ok(Math.abs(sheetPlanted.plantedHa - 8.53350360411153) < 1e-12);
  assert.strictEqual(sheetPlanted.remainingRidges, 106);
  assert.ok(Math.abs(sheetPlanted.remainingFeddan - 19.429265329842643) < 1e-12);
  const tipPlanted = areaCalc({ lengths: [56, 54], planted: [30, 15], plantedSide: 'tip' });
  assert.deepStrictEqual(tipPlanted.rows.map(x => [x.plantedFromM, x.plantedToM]),
    [[2, 56], [83, 110]], 'ناحية الطرف تنتهي عند نهاية البرج');
  assert.throws(() => areaCalc({ lengths: [56], planted: [99] }),
    /أكبر من طول البرج.*النتيجة غير معتمدة/, 'حارس سعة: لا قص صامت عند تجاوز طول البرج');
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const area = read('area.html');
  for (const id of ['areaCalc','ridgeWidth','feddanM2','nominalFeddan','plantedSide','len1','len20','planted1','planted20','areaResult','lenInfo1','lenInfo20'])
    assert.ok(area.includes('id="' + id + '"'), 'area.html فيه ' + id);
  const ajs2 = read('area.js');
  assert.ok(ajs2.includes('renderLenInfo') && ajs2.includes("'lenInfo' + fieldIdx[k]") &&
    ajs2.includes('طول الجرّة عند البداية') && ajs2.includes('data-label="طول الجرّة عند النهاية (م)"'),
    'نتيجة فورية تحت كل خانة طول وعمودا طول الجرّة في الجدول');
  assert.ok(/src="area\.js\?v=[^"]+"/.test(area) && !area.includes('src="app.js"'), 'صفحة مستقلة بلا كود الشيت');
  assert.ok(area.includes('value="1.8"') && area.includes('value="4200"'), 'عرض الجرّة وحجم الفدان افتراضيًا');
  assert.ok(area.indexOf('id="feddanM2"') < area.indexOf('id="nominalFeddan"') &&
    area.indexOf('id="nominalFeddan"') < area.indexOf('id="ridgeWidth"') &&
    area.indexOf('id="ridgeWidth"') < area.indexOf('id="towerCount"') &&
    area.indexOf('id="towerCount"') < area.indexOf('id="len1"') &&
    area.indexOf('id="len20"') < area.indexOf('id="plantedSide"') &&
    area.indexOf('id="plantedSide"') < area.indexOf('id="planted1"'),
    'ترتيب مدخلات مرجع الإكسل: فدان، اسمية، عرض جرة، أبراج وأطوال، مكان زراعة');
  for (const x of ['المساحة الاسمية للبيفوت (فدان) — اختياري',
      'data-area-result="radius"', 'data-area-result="fullFeddan"',
      'data-area-result="ridgeDensity"', 'id="areaUnit"', 'data-area-result="nominalRadius"',
      'data-area-result="radiusDiff"', 'data-area-result="areaDiff"',
      'data-area-result="totalRidgesExact"', 'data-area-result="totalRidges"',
      'مساحة الدائرة الفعلية', 'إجمالي عدد الجرر على نصف الدائرة (حساب دقيق)'])
    assert.ok(area.includes(x), 'نتيجة أساسية من المرجع في فلتر التفاصيل: ' + x);
  for (const id of ['radius','fullFeddan','ridgeDensity','nominalRadius','radiusDiff','areaDiff',
      'totalRidgesExact','plantedRidges','plantedArea',
      'remainingRidges','remainingArea','sliceChart','towerTable','plantedTable','towerDetail',
      'equation','tips','sideWarning'])
    assert.ok(!area.includes('data-area-result="' + id + '" checked'),
      'بند نتيجة مخفي افتراضيًا: ' + id);
  assert.ok(area.includes('data-area-result="circleChart" checked') && area.includes('data-area-result="totalTop" checked') && area.includes('data-area-result="halfFeddan" checked') && area.includes('data-area-result="totalRidges" checked'), 'الإجمالي فوق والرسم ونصف الدائرة والجرر ظاهرون افتراضيًا');
  assert.ok(ajs2.includes('توزيع الجرر والمساحة على الأبراج') &&
    ajs2.includes('الجرر الصحيحة التراكمي') && ajs2.includes('مساحة الجرّة (') && ajs2.includes('كثافة الجرر (جرّة/'),
    'جدول الأبراج بأعمدة شيت المرجع');
  for (const x of ['المرحلة','عدد الجرر (دقيق)','عدد الجرر (صحيح)','من (م)','إلى (م)',
      'المساحة التراكمية (','مساحة المرحلة (','طول الجرّة عند البداية (م)',
      'طول الجرّة عند النهاية (م)','مساحة الجرر المزروعة في كل برج','عدد جرر البرج',
      'الجرر المزروعة','من بعد (م)','إلى بعد (م)','نسبة المزروع من البرج %',
      'الجرر المتبقية في البرج','تنبيه','المتبقي من نصف الدائرة','المساحة المتبقية ('])
    assert.ok(ajs2.includes(x), 'عمود/قسم من مرجع الإكسل: ' + x);
  assert.ok(area.includes('data-area-result="plantedTable"') &&
    !area.includes('data-area-result="plantedTable" checked') &&
    area.includes('فارغ = ماتزرعش'), 'جدول المزروعة في الفلتر مخفي افتراضيًا والفارغ ماتزرعش');
  const plantedCsv = areaCsvText(sheetPlanted);
  assert.ok(plantedCsv.includes('مساحة الجرر المزروعة في كل برج') &&
    plantedCsv.includes('نسبة المزروع من البرج %') &&
    plantedCsv.includes('المتبقي من نصف الدائرة'), 'تصدير جدول المزروعة والمتبقي');
  for (const f of ['sheet.html','speed.html','guide.html','assumptions.html','families.html','report.html','about.html'])
    assert.ok(read(f).includes('href="area.html"'), f + ' يربط صفحة المساحات');
});


t('مساحات أولوية عالية: مسح/إعادة تعيين وتحقق وحفظ ورابط وتأكيد مزروعة', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const area = read('area.html'), ajs = read('area.js'), css = read('styles.css');
  for (const id of ['areaClear','areaReset','areaCopyLink','areaSaveStatus','areaWarnings'])
    assert.ok(area.includes('id="' + id + '"'), 'area.html فيه ' + id);
  assert.ok(area.includes('مسح الكل') && area.includes('إعادة تعيين') &&
    area.includes('نسخ رابط بالبيانات'), 'أزرار واضحة بأسمائها');
  assert.ok(ajs.includes('sayl-area-settings-v1') && ajs.includes('saveAreaSettings') &&
    ajs.includes('areaStateFromHash(location.hash)'), 'حفظ تلقائي واسترجاع من رابط');
  assert.ok(ajs.includes('عدد الأبراج عدد صحيح بين 1 و20') &&
    ajs.includes('بره الحد'), 'عدد أبراج فوق الحد يتحذر لا يقص بصمت');
  assert.ok(ajs.includes('أكتر من جرر البرج كلها') && ajs.includes('فارغ وبعده أطوال'),
    'تحذير مزروعة زايدة وخانة فارغة في النص');
  assert.ok(ajs.includes('✓ اتسجلت: ') && ajs.includes("ok.className = 'planted-ok'") &&
    css.includes('.planted-ok{') && css.includes('input.saved{'),
    'تأكيد بصري إن الجرر المزروعة اتسجلت');
  assert.ok(css.includes('.area-tools{'), 'شريط إجراءات المساحات');
  // رابط بالبيانات: ذهاب وعودة، وتنقية قيم خبيثة/بره الحد
  const st = { towerCount: 8, ridgeWidth: '1.8', feddanM2: '4200', nominalFeddan: '',
    plantedSide: 'tip', lengths: ['56','54'], planted: ['10','0'], resultsVersion: 4, results: ['circleChart','totalRidges','plantedArea'] };
  const back = areaStateFromHash(areaStateToHash(st));
  assert.strictEqual(back.towerCount, 8);
  assert.deepStrictEqual(back.lengths.slice(0, 2), ['56','54']);
  assert.deepStrictEqual(back.planted.slice(0, 2), ['10','0']);
  assert.strictEqual(back.plantedSide, 'tip');
  assert.deepStrictEqual(back.results, ['circleChart','totalRidges','plantedArea'], 'اختيارات فلتر إصدار 4 تُحفظ وتترقّى لإصدار 5');
  assert.strictEqual(back.resultsVersion, 5);
  assert.deepStrictEqual(sanitizeAreaState({ resultsVersion: 3,
    results: ['radius','towerTable','plantedTable'] }).results, ['totalTop','circleChart','halfFeddan','totalRidges'],
    'حالة قديمة تتصفّر للإجمالي فوق والرسم والأساسيات');
  const evil = sanitizeAreaState({ towerCount: 99, ridgeWidth: '<script>', plantedSide: 'x',
    lengths: ['54"><img', '54'], results: ['totalRidges', 'hack'] });
  assert.strictEqual(evil.towerCount, 20, 'عدد الأبراج يقص للحد في الرابط');
  assert.strictEqual(evil.ridgeWidth, '', 'قيمة خبيثة تسقط');
  assert.deepStrictEqual(evil.lengths.slice(0, 2), ['', '54']);
  assert.deepStrictEqual(evil.results, ['totalTop','circleChart','halfFeddan','totalRidges'], 'بلا إصدار فلتر لا تُعتمد اختيارات قديمة');
  assert.strictEqual(areaStateFromHash('#a=!!!'), null, 'رابط تالف لا يكسر الصفحة');
  assert.strictEqual(sanitizeAreaState('x'), null);
});


t('سرعة أعمدة ثابتة ومفتاح جدول كامل، ومساحة إجمالي ثابت ومفتاحا تفصيل واسمية', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const ajs = read('area.js'), sjs = read('speed.js'), css = read('styles.css'),
    area = read('area.html'), spd = read('speed.html');
  for (const col of ['<th>نسبة السرعة %</th>', '<th>زمن الدورة (ساعة)</th>',
      'كمية مياه الدورة (', '<th>ساعة الانتهاء</th>', 'اعرض الجدول كامل', 'speedFullTable'])
    assert.ok(sjs.includes(col), 'سرعة: ' + col);
  assert.ok(!sjs.includes('more-details'), 'لا تفاصيل أكتر تخفي أعمدة السرعة');
  assert.ok(spd.indexOf('id="speedOperatingCard"') < spd.indexOf('id="speedMoreToggle"') &&
    spd.indexOf('id="speedMoreToggle"') < spd.indexOf('id="speedDetails"') &&
    spd.indexOf('id="speedDetails"') < spd.indexOf('data-copy-results') &&
    spd.indexOf('data-copy-results') < spd.indexOf('id="speedTable"'),
    'الفتح الافتراضي مدخلات وكارت، وزر المزيد قبل تفاصيل المشاركة والجدول');
  assert.ok(spd.includes('id="speedMoreToggle" class="ghost speed-more-toggle" aria-expanded="false" aria-controls="speedDetails">المزيد: جدول السرعات</button>') &&
    spd.includes('<div id="speedDetails" class="speed-details" hidden>'),
    'تفاصيل السرعة مخفية افتراضيًا وزرها موسوم لحالة الإظهار');
  assert.ok(sjs.includes('function setSpeedDetailsOpen(open)') &&
    sjs.includes("details.hidden = !open") &&
    sjs.includes("toggle.setAttribute('aria-expanded', String(open))") &&
    sjs.includes("open ? 'إخفاء المزيد' : 'المزيد: جدول السرعات'") &&
    sjs.includes("$('speedMoreToggle').addEventListener('click'"),
    'زر إظهار المزيد يكشف ويخفي تفاصيل السرعة');
  assert.ok(css.includes('.speed-details[hidden]{display:none!important}') &&
    css.includes('@media print{.speed-more-toggle{display:none!important}.speed-details{display:block!important}}'),
    'تفاصيل السرعة مخفية على الشاشة افتراضيًا وتظهر كاملة في الطباعة');
  for (const x of ['data-speed-result', 'speedTime', 'speedWater', 'speedEnd', 'sayl-speed-results-v1'])
    assert.ok(sjs.includes(x), 'نتيجة سرعة بعلامة: ' + x);
  assert.ok(area.includes('id="towerCount"') && area.indexOf('عدد الأبراج كام؟') < area.indexOf('id="len1"'),
    'سؤال عدد الأبراج قبل خانات الأطوال');
  assert.ok(area.includes('id="areaTotalTop"') && css.includes('.area-total-top{position:sticky'),
    'إجمالي المساحة ثابت فوق');
  for (const x of ['data-area-result="totalRidges"', 'data-area-result="fullFeddan"',
      'data-area-result="plantedRidges"', 'data-area-result="plantedArea"',
      'data-area-result="remainingRidges"', 'data-area-result="towerTable"',
      'عدد الجرر', 'مساحة العجلة (حسب وحدة العرض)', 'وحدة عرض المساحات', 'كثافة الجرر', 'عدد الجرر المزروعة', 'مساحة المزروعة'])
    assert.ok(area.includes(x), 'نتيجة مساحة بعلامة: ' + x);
  assert.ok(!area.includes('showTowerDetail') && !area.includes('showNominal'),
    'لا مفتاحين عامين في المساحة');
  assert.ok(ajs.includes('sayl-area-results-v1') && ajs.includes('applyTowerCount'),
    'حفظ اختيارات نتائج المساحة وعدد الأبراج');
  assert.ok(css.includes('.field[hidden]{display:none!important}'),
    'حقل البرج المخفي لا يغلبه display:flex فيظهر دائمًا');
  assert.strictEqual((area.match(/<div class="field" hidden><label for="(?:len|planted)/g)||[]).length, 28,
    'افتراضيًا 6 أبراج: حقول أطوال ومزروعة 7-20 مخفية ابتداءً');
  assert.ok(ajs.includes("el.closest('.field').hidden = i > n"),
    'عدد الأبراج المدخل يظهر حقولًا بنفس العدد فقط');
  for (const [name, js] of [['مساحة', ajs], ['سرعة', sjs]]) {
    assert.ok(js.includes("window.addEventListener('beforeprint'") &&
      js.includes("querySelectorAll('details:not([open])')"), name + ': المطوي يفتح قبل الطباعة');
  }
  assert.ok(css.includes('details::details-content{content-visibility:visible}'), 'احتياط CSS طباعة');
});


t('صفحة الدخول: قائمة أدوات قابلة للتمدد من بيانات', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const land = read('index.html');
  assert.ok(land.includes('const TOOLS = [') && land.includes("getElementById('toolList')"), 'الأدوات من قائمة بيانات');
  for (const h of ['speed.html','sheet.html','area.html']) assert.ok(land.includes("href: '"+h+"'"), 'أداة '+h);
  for (const s of ['حساب السرعة','توزيع الفواني','حساب المساحة','من المركز للطرف، مية محسوبة']) assert.ok(land.includes(s), s);
  assert.ok(!land.includes('class="tool-card"'), 'لا بطاقات ثابتة في HTML');
  for (const x of ['هتحتاج:', 'هتطلع بـ:', 'tool-need', 'tool-out', 'topnav', 'bottomnav'])
    assert.ok(land.includes(x), 'هبوط: ' + x);
  const css = read('styles.css');
  assert.ok(css.includes('.topnav{display:block;overflow-x:visible}') &&
    css.includes('.topnav nav{flex-wrap:wrap;min-width:0;width:100%') &&
    !css.includes('.topnav nav{flex-wrap:nowrap;min-width:max-content}'),
    'نافبار موبايل 375 يلف ولا يقص الروابط');
  assert.ok(!fs.existsSync(path.join(__dirname, '..', 'preview-landing.html')) &&
    !land.includes('preview-landing.html'), 'لا ملف معاينة هبوط قديم في المنشور');
});


t('طباعة نيو ماستر: ست صفحات بهيدر سَيل ونوع رشاش ومعلومات جهاز، والمطوي يفتح للطباعة', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const r = design(base);
  const html = neoPrintHTML(r, { units: 'metric', systemId: 'senninger_up3',
    IDmm: 150, C: 150, meta: { location: 'موقع تجريبي', project: 'مشروع تجريبي', farm: 'مزرعة تجريبية', device: 'بيفوت 7', crop: 'بطاطس' } });
  assert.strictEqual((html.match(/class="neo-page/g) || []).length, 6, 'ست صفحات');
  for (const h of ['نظرة عامة', 'مواصفات النظام', 'الهيدروليكا لكل برج',
      'معدل التطبيق لكل برج', 'تجميعة الدروب', 'تكوين الفواني لكل مخرج',
      'عدد الأبراج', 'زاوية الدوران', 'الضغط عند أول الخط محسوب (غير مدخل)', 'انحراف عن المطلوب',
      'أقسام البحر 1–5', 'خرطوم الدروب', 'إعداد: م. محمد أحمد نوح', 'الموقع', 'موقع تجريبي', 'اسم المشروع', 'مشروع تجريبي', 'المزرعة', 'مزرعة تجريبية', 'اسم/رقم الجهاز', 'بيفوت 7', 'المحصول', 'بطاطس', 'نوع البخاخ/الرشاش المستخدم', 'Senninger Super Spray UP3'])
    assert.ok(html.includes(h), 'في الطباعة: ' + h);
  assert.ok(!/كوميت|Sprinkler Chart|نيو ماستر|newmaster/i.test(html),
    'لا شعار/اسم نموذج في الترويسة والمحتوى المطبوع، ونوع الرشاش المختار وحده مذكور');
  const emptyMeta = neoPrintHTML(r, { units: 'metric', systemId: 'senninger_up3', IDmm: 150, C: 150,
    meta: { location: ' ', project: '', farm: null, client: undefined, device: ' ', crop: '', notes: ' ' } });
  assert.ok(!emptyMeta.includes('اسم/رقم الجهاز') && !emptyMeta.includes('المحصول') &&
    !emptyMeta.includes('ملاحظات'), 'حقول معلومات الجهاز الفارغة تختفي من الطباعة');
  assert.ok(html.includes('بحر 6 (برج 6)') && html.includes('#'), 'جداول أبراج وفواني');
  const app = read('app.js'), css = read('styles.css');
  assert.ok(app.includes("querySelectorAll('details:not([open])')") &&
    app.includes('d.open = true') && app.includes("window.addEventListener('afterprint'") &&
    app.includes('d.open = false'), 'app.js يفتح المطوي قبل الطباعة ويرجعه بعدها');
  assert.ok(css.includes('details:not([open])>*:not(summary){display:block!important}'),
    'احتياط CSS قاطع لظهور المطوي في الطباعة');
  assert.ok(css.includes('.neo-print{display:none}') &&
    css.includes('body.sheet-page main>*:not(#neoPrint)'), 'نيو ماستر طباعة فقط');
  for (const f of ['sheet.html', 'report.html']) {
    const page = read(f);
    assert.ok(page.includes('id="neoPrint"') && /class="sheet-page[ "]/.test(page), f + ' قسم طباعة');
  }
});


t('عيوب طباعة Instinct: تعريف وحدات واحد وتسميات رسم وصفوف لا تنكسر وعناوين تتكرر', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  // تعريف واحد فقط في units.js، ويتحمّل قبل app/speed في كل صفحة تستخدمهما
  for (const f of ['app.js', 'speed.js', 'families.js'])
    assert.ok(!/const (GPM_TO_M3H|PSI_TO_BAR|GALLON_LITERS|M3_TO_GALLONS)\b/.test(read(f)),
      f + ' لا يعيد تعريف ثوابت الوحدات');
  assert.ok(/const GPM_TO_M3H\b/.test(read('units.js')), 'التعريف الوحيد في units.js');
  for (const f of ['sheet.html', 'report.html', 'speed.html']) {
    const h = read(f);
    const u = h.indexOf('src="units.js');
    assert.ok(u > -1 && ['app.js', 'speed.js'].every(x =>
      h.indexOf('src="' + x) === -1 || u < h.indexOf('src="' + x)),
      f + ': units.js قبل app/speed');
  }
  // محاكاة تحميل المتصفح بنفس ترتيب sheet.html: لا SyntaxError
  const vm = require('vm'), ctx = { console };
  ctx.window = ctx; vm.createContext(ctx);
  for (const f of ['units.js', 'families.js', 'app.js', 'speed.js'])
    vm.runInContext(read(f), ctx, { filename: f });
  // رسم نيو ماستر المرجعي: 8 بحور آخرها ضيق — التسميات داخل الإطار وبلا تراكب في الصف
  const spans = [[63.4, 42, { plugs: '1-8+alt' }], [62, 41, { plugs: 'alt' }],
    [56.1, 38, { plugs: 'alt' }], [56.1, 38, { plugs: 'alt' }], [56.1, 38, { plugs: 'alt' }],
    [56.1, 38, { plugs: 'alt:1-22' }], [56.1, 38], [13.9, 10]];
  const r = design({ Q: 975.2, spans, IDmm: 153.21, C: 150, dropM: 2.3,
    endP: 10.15, endBasis: 'pipe', systemId: 'komet_rapid_fit', regulatorSetPsi: 10, cap14: '' }); /* مرجع شيت: عزل ترجيح الحلقة عن حد العدد */
  const prof = profileSVG(r);
  /* كتل بيانات البحور: شبكة ثابتة 3 أعمدة بعرض ثابت وخط أصغر، بلا تراكب/قص */
  const boxes = [...prof.matchAll(/<rect data-info-box="(\d+)" data-info-col="(\d)" data-info-row="(\d)" x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)]
    .map(m => ({ i: +m[1], col: +m[2], row: +m[3], x: +m[4], y: +m[5], w: +m[6], h: +m[7] }));
  assert.strictEqual(boxes.length, 8, 'كتلة لكل بحر');
  assert.ok(boxes.every(b => b.col < 3 && b.row < 3), 'شبكة 3 أعمدة × 3 صفوف لثمانية بحور');
  assert.ok(boxes.every(b => Math.abs(b.w - boxes[0].w) < 0.2), 'عرض ثابت لكل الكتل');
  for (const b of boxes)
    assert.ok(b.x >= 0 && b.x + b.w <= 1000, 'كتلة داخل الإطار: بحر ' + b.i);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y,
      'لا تراكب كتلتين: بحر ' + a.i + ' / بحر ' + b.i);
  }
  const labels = [...prof.matchAll(/<text data-span-info="(\d+)"[^>]*font-size="([\d.]+)"[^>]*>([^<]+)<\/text>/g)]
    .map(m => ({ i: +m[1], font: +m[2], text: m[3] }));
  assert.strictEqual(labels.length, 8);
  assert.ok(labels.every(l => l.font <= 12), 'خط كتل البحور أصغر');
  assert.ok(labels[7].text === 'بحر 8: 13.9 م · 10 رشاش', 'نص قصير لآخر بحر: ' + labels[7].text);
  assert.ok(!prof.includes('data-label-row'), 'لا توزيع أفقي قديم ولا خطوط إشارة عابرة');
  const viewBoxH = +prof.match(/viewBox="0 0 1000 ([\d.]+)"/)[1];
  assert.ok(boxes.every(b => b.y + b.h <= viewBoxH), 'الكتل داخل ارتفاع الرسم');
  const tops = [...prof.matchAll(/<text data-span-label="(\d+)" x="([\d.]+)"/g)];
  assert.strictEqual(tops.length, 8);
  assert.ok(tops.every(m => +m[2] > 20 && +m[2] < 980), 'شريط البحور داخل الإطار');
  assert.ok(!prof.includes('يحمله برج'), 'لا تسمية طويلة فوق الرسم تُقص');
  // طباعة: صفوف لا تنكسر، عنوان قسم داخل thead يتكرر، تذييل لا يقص
  const css = read('styles.css');
  assert.ok(css.includes('.neo-print tr,.neo-print td,.neo-print th{break-inside:avoid;page-break-inside:avoid}'),
    'صفوف الطباعة لا تنكسر');
  assert.ok(css.includes('.neo-print thead{display:table-header-group}'), 'رأس الجدول يتكرر');
  assert.ok(css.includes('body.sheet-page .print-foot{display:none!important}'), 'تذييل الشيت لا يقص المحتوى');
  assert.ok(!/\.print-foot\{display:block;position:fixed/.test(css), 'لا تذييل ثابت يغطي المحتوى');
  const rPrint = design({ Q: 975.2, spans, IDmm: 153.21, C: 150, dropM: 2.3,
    endP: 10.15, endBasis: 'pipe', systemId: 'komet_rapid_fit', regulatorSetPsi: 6, cap14: '' });
  assert.strictEqual(outputBlockers(rPrint).length, 0, 'حالة تخطيط الطباعة بلا مانع');
  const html = neoPrintHTML(rPrint, { units: 'imperial', systemId: 'komet_rapid_fit', IDmm: 153.21, C: 150 });
  for (const title of ['عدد الفواني بالمقاس', 'جدول الماء والتوقيت (نظري)', 'الفواني بالمقاس',
      'بحر 3 (برج 3) — طول 56.1 م'])
    assert.ok(html.includes('<tr class="neo-table-title"><th colspan=') &&
      html.includes('>' + title + '</th>'), 'عنوان قسم داخل thead: ' + title);
  assert.ok(!html.includes('<h3>عدد الفواني بالمقاس</h3>'), 'لا عنوان قسم خارج الجدول يضيع عند الامتداد');
  /* جداول المخارج دفعات قصيرة: كل دفعة ≤20 صفًا وبرأسها تعريف البحر،
     و«تابع» للدفعات التالية، فكل صفحة مستمرة تقرأ لوحدها */
  const chunks = [...html.matchAll(/<table class="neo-table neo-outlet-chunk"><thead><tr class="neo-table-title"><th colspan="13">([^<]+)<\/th><\/tr>[\s\S]*?<tbody>([\s\S]*?)<\/tbody><\/table>/g)]
    .map(m => ({ title: m[1], rows: (m[2].match(/<tr(?:\s|>)/g) || []).length }));
  assert.ok(chunks.length >= 8, 'دفعات مخارج لكل بحر: ' + chunks.length);
  assert.ok(chunks.every(c => c.rows >= 1 && c.rows <= 20), 'كل دفعة 20 صفًا كحد أقصى');
  assert.strictEqual(chunks.reduce((a, c) => a + c.rows, 0), 283, 'كل المخارج في الدفعات');
  assert.ok(chunks.some(c => c.title === 'بحر 3 (برج 3) — طول 56.1 م — تابع'),
    'دفعة تالية تحمل تعريف البحر و«تابع»');
  assert.ok(chunks.every(c => /^بحر \d+ \(برج \d+\) — طول [\d.]+ م( — تابع)?$/.test(c.title)),
    'سطر تعريف البحر أعلى كل دفعة');
  assert.ok(css.includes('table.neo-outlet-chunk{break-inside:avoid;page-break-inside:avoid'),
    'دفعة المخارج لا تنكسر داخل الصفحة');
  assert.ok(css.includes('.neo-print thead th{position:static}'),
    'رأس جدول الطباعة غير لاصق حتى يتكرر سليمًا');
});

t('إعادة تنظيم الشيت: اختيارات وبريسيت وموانع وروابط وسجل وطباعة', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = read('sheet.html'), app = read('app.js'), css = read('styles.css');
  assert.deepStrictEqual(DEFAULT_VIEWS, ['spanNozzles', 'materials', 'install', 'summary']);
  assert.deepStrictEqual(VIEW_PRESETS.engineer, ['spanNozzles', 'materials', 'install', 'summary', 'hydraulics', 'timing']);
  assert.deepStrictEqual(VIEW_PRESETS.installer, ['spanNozzles', 'materials', 'install']);
  assert.deepStrictEqual(VIEW_PRESETS.farmer, ['summary', 'timing']);
  for (const x of ['فواني كل بحر', 'قائمة الشراء', 'شيت التركيب', 'التفاصيل الفنية — ملخص القرار', 'الهيدروليكا والتوزيع', 'الماء والتوقيت'])
    assert.ok(app.includes(x), 'مربع اختيار: ' + x);
  for (const id of ['calcGate', 'basisLine', 'mandatoryWarnings', 'viewPanel', 'viewBoxes',
      'applyViews', 'viewLine', 'inputsLine', 'printChoice', 'printShown', 'printFull',
      'includeProjectData', 'techLink', 'deviceRecord', 'exportRecord', 'importRecordFile',
      'mobileBar', 'mobileStatus', 'calcMobile', 'unitMetric2'])
    assert.ok(html.includes('id="' + id + '"'), 'شيت فيه ' + id);
  assert.ok(app.includes('RESULT_DEFS') && app.includes('data-result-box') &&
    app.includes('sayl-sheet-results-v1'), 'كل نتيجة شيت بعلامة اختيار لوحدها');
  assert.ok(app.includes('بتعرض: ') && app.includes('تغيير') && app.includes('sayl-sheet-views-v1'),
    'بعد اعرض سطر بتعرض وتغيير وحفظ بالمتصفح');
  assert.ok(app.includes('غير محدثة') && app.includes("btn.textContent = 'تعديل'"),
    'مدخلات سطر واحد وزر تعديل يعلم غير محدثة');
  const stripped = stripProjectData({ metaProject: 'x', metaFarm: 'y', metaDevice: 'جهاز 7', Q: 1 }, false);
  assert.ok(!('metaProject' in stripped) && !('metaFarm' in stripped) && stripped.metaDevice === 'جهاز 7',
    'نسخ رابط بلا بيانات مشروع واسم/رقم الجهاز بس');
  assert.ok(html.includes('ضمن بيانات المشروع') && !/id="includeProjectData"[^>]*checked/.test(html),
    'مربع ضمن بيانات المشروع مقفول افتراضيًا');
  assert.ok(app.includes('technicianMode') && app.includes("st.tech") && app.includes('للقراءة فقط'),
    'رابط فني تركيب قراءة بس بلا مدخلات');
  const blocked = design({ ...base, Q: 500, spans: [[37, 1], [54, 30], [54, 30]] });
  assert.ok(blockingWarnings(blocked.warnings).some(w => w.code === 'STRUCTURE_UNVERIFIED_PURCHASE_BLOCKED'),
    'مانع بنية معروف');
  const tgt = warningTarget(blocked.warnings.find(w => w.code.startsWith('STRUCTURE')), blocked);
  assert.strictEqual(tgt.view, 'materials'); assert.strictEqual(tgt.span, 1);
  assert.ok(app.includes('forcedViews') && app.includes('warn-link'), 'قسم مخفي فيه مانع يظهر وكل تحذير لينك');
  assert.ok(app.includes('sayl-device-record-v1') && app.includes('منقول من جهاز') &&
    app.includes('لا يكتب فوق سجلك') && app.includes('mergeFullImport(payload)') &&
    app.includes('اتدمج JSON الشامل بلا حذف وبلا استبدال'),
    'سجل جهاز واحد وإصدار ومنقول ورابط زميل واستيراد يدمج');
  const neo = neoPrintHTML(blocked, { units: 'metric', version: 3, date: '2026-12-29' });
  assert.ok(neo.includes('إصدار 3') && neo.includes('2026-12-29') && neo.includes('ورق التركيب محجوب'),
    'كامل نيو ماستر بإصدار وتاريخ ومانع يحجب ورق التركيب');
  const neoOk = neoPrintHTML(design(base), { units: 'metric', version: 2, date: '2026-12-29' });
  assert.ok(neoOk.includes('تأشير فني') && neoOk.includes('☐'), 'خانة تأشير فني جنب كل مخرج');
  assert.ok(app.includes('طباعة جزئية (المعروض فقط)') && app.includes('print-blocked'),
    'جزئية مكتوب جزئية ومانع يوقف كل المخرجات');
  /* إصدار وتاريخ شريط هامش @page neo يتكرر على كل صفحة فيزيائية (منها
     صفحات جداول المخارج 7-20)، مرة واحدة في المحتوى بلا تكرار بترويسات الأقسام */
  assert.ok(neoOk.includes('@page neo{') &&
    neoOk.includes('@top-left{content:"سَيل — إصدار 2 — 2026-12-29"'),
    'شريط إصدار وتاريخ في هامش كل صفحة تقرير كامل');
  assert.strictEqual((neoOk.match(/إصدار 2/g) || []).length, 1, 'الإصدار مرة واحدة لا بكل ترويسة قسم');
  assert.strictEqual((neoOk.match(/2026-12-29/g) || []).length, 1, 'التاريخ مرة واحدة لا بكل ترويسة قسم');
  assert.ok(!neoOk.includes('neo-version') && !neoOk.includes('neo-date'),
    'لا إصدار/تاريخ مكرر داخل ترويسات الأقسام أو النظرة العامة');
  assert.ok(css.includes('.neo-print{display:block;page:neo}'),
    'قسم النيو على الصفحة المسمّاة neo وحدها فلا شريط على الجزئية');
  /* رأس الجزئية: سطر الأساس ينتهي بالإصدار فلا يُلحق إصدار ثانٍ */
  assert.ok(!/basisLine'\) \? \$\('basisLine'\)\.textContent : ''\) \+ ' — إصدار '/.test(app),
    'رأس الطباعة الجزئية لا يكرر الإصدار');
  assert.ok(app.includes("classList.toggle('not-calculated', !hasCalculated)"),
    'صنف not-calculated يُزال بعد الحساب');
  assert.ok(css.includes('.mobile-bar') && html.includes('id="mobileStatus"') && css.includes('position:sticky'),
    'موبايل شريط ثابت اسم وحالة واحدة وأيقونة طباعة');
});

t('الخمسة الكبار كلود: مزدوج وعمق وXSS وقديم وحجب شراء وقطاع', () => {
  const dual = design({ ...base, marks: { 100: 'dual' } });
  assert.ok(dual.rows[99].nFull < dual.rows[98].nFull,
    'مزدوج بعد عادي مقاسه على نصف التصرف لا يرث السابق: ' + dual.rows[98].nFull + '->' + dual.rows[99].nFull);
  const tm = timingTable({ Q: 1000, L: 300, revHours100: 12 });
  const t5 = tm.targets.find(x => x.depthMm === 5);
  assert.strictEqual(t5.possible, false); assert.strictEqual(t5.timerPct, null);
  assert.ok(tm.targets.every(x => x.timerPct == null || x.timerPct <= 100), 'لا مؤقت فوق 100');
  const clean = sanitizeState({ Q: '"><img src=x onerror=alert(1)>', sectorAngle: '180',
    spanBoxes: [{ len: '50"><svg onload=alert(1)>', cnt: 25, plugs: ['1', 'x', 9999],
      distances: ['2', 'bad'], offset: '"><script>' }],
    views: ['summary', 'evil'], results: ['sumLength', 'evil'], family: 'x"><svg', units: 'evil' });
  assert.ok(!('Q' in clean) && clean.sectorAngle === '180' && !('family' in clean) && !('units' in clean));
  assert.deepStrictEqual(clean.views, ['summary']); assert.deepStrictEqual(clean.results, ['sumLength']);
  assert.strictEqual(clean.spanBoxes, undefined, 'مربع بحر خبيث يُسقط كله لا يُمرر');
  assert.ok(!JSON.stringify(clean).includes('<svg') && !JSON.stringify(clean).includes('onerror'));
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(app.includes('const st = sanitizeState(rawState)'), 'applyState يتحقق قبل العرض');
  assert.ok(app.includes('stampPrintStale') && app.includes('قديم — غير محدث'), 'ختم قديم للمطبوع بعد خطأ');
  const blocked = design({ ...base, Q: 500, spans: [[37, 1], [54, 30], [54, 30]] });
  assert.ok(blocked.purchase.blocked);
  const csv = toCSV(blocked, 'x');
  assert.ok(csv.includes('PURCHASE BLOCKED') && !csv.includes('size,count') && !csv.includes('outlet,span'),
    'حجب الشراء يغطي CSV بلا مقاسات ولا أعداد');
  const neoBlocked = neoPrintHTML(blocked, { units: 'metric' });
  assert.ok(!neoBlocked.includes('عدد الفواني بالمقاس') && neoBlocked.includes('لا مقاسات ولا أعداد'),
    'المانع يغطي جدول مقاسات المطبوع');
  assert.ok(neoPrintHTML(design(base), { stale: true }).includes('قديم — غير محدث'));
  const full = design(base), half = design({ ...base, sectorAngleDeg: 180 });
  assert.ok(Math.abs(half.areaM2 * 2 - full.areaM2) < 1e-6, 'مساحة القطاع نصف الدائرة');
  assert.ok(Math.abs(half.grossDepthMmDay - full.grossDepthMmDay * 2) < 1e-6, 'عمق القطاع ضعف');
  const tmHalf = timingTable({ Q: 1000, L: 300, revHours100: 12, sectorAngleDeg: 180 });
  assert.ok(Math.abs(tmHalf.depth100Mm - tm.depth100Mm * 2) < 1e-9, 'عمق التوقيت على القطاع');
  const pc = design({ ...base, marks: { 142: 'pc' }, pcAngleDeg: 180 });
  assert.ok(Math.abs(pc.rows[141].qReq - full.rows[141].qReq) < 1e-9,
    'pc يعمل طوال اللفة فتصرفه المطلوب كامل الحلقة لا بنسبة القوس');
  assert.strictEqual(pc.rows[141].nFull, full.rows[141].nFull, 'مقاس pc كامل لا مصغّر بالقوس');
  assert.ok(Math.abs(pc.irrigatedAreaM2 - full.irrigatedAreaM2) < 1e-6, 'مساحة حلقة pc كاملة');
  assert.ok(pc.warnings.some(w => w.code === 'PART_CIRCLE_COVERAGE' && /×2\.00/.test(w.text) &&
    /الأداة لا تحسب قطاع فالف مغلق/.test(w.text) && /q\/\(1−f\)/.test(w.text) &&
    /\(1−f\) فقط من المطلوب/.test(w.text) && /المخرج المسدود يُعلَّم plug لا جزئي pc/.test(w.text) &&
    !/المقاس عند الفتح كامل/.test(w.text)),
    'ملاحظة pc: حلقة كاملة ثابتة بلا سؤال، وقطاع الفالف المغلق خارج الحساب والمسدود plug');
  assert.ok(neoPrintHTML(half, {}).includes('180') && neoPrintHTML(half, {}).includes('قطاع جزئي'));
});
t('ملاحظات استخدام: مثال جاهز وبوابة أخطاء وترقيم متسلسل ورياح مطوية', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = read('sheet.html'), app = read('app.js'), css = read('styles.css');
  /* قيم افتراضية كاملة + زر مثال يعيد ملأها ويصفر بوابة الأخطاء */
  for (const v of ['value="227.1247"', 'value="150"', 'value="1.8"', 'value="1.0342"'])
    assert.ok(!html.includes(v), 'لا مثال جاهز ' + v);
  for (const v of ['value="360"', 'value="180"'])
    assert.ok(html.includes(v), 'افتراضي تصميم ' + v);
  assert.ok(html.includes('id="fillExample"') && html.includes('املأ مثالاً جاهزاً'));
  assert.ok(app.includes("$('fillExample').addEventListener('click'") &&
    app.includes('calcAttempted = false; touchedFields.clear()') &&
    app.includes("family: 'senninger.super_spray'"), 'زر المثال يملأ مثالًا كاملًا');
  /* حالة محفوظة فارغة تبقى فارغة بلا أرقام مثال، وبحر صفر يسقط كله لا يضغط */
  assert.ok(!app.includes('REQUIRED_DEFAULTS') && app.includes("if (st[id] != null && $(id)) $(id).value = st[id];"));
  assert.strictEqual(sanitizeState({ spanBoxes: [{ len: 0, cnt: 25 }, { len: 50, cnt: 25 }] }).spanBoxes,
    undefined, 'بحر بطول صفر لا يضغط البحور');
  /* الأخطاء بعد أول حساب أو مغادرة الحقل فقط */
  assert.ok(app.includes('calcAttempted = false') && app.includes('const touchedFields = new Set()'));
  assert.ok(app.includes('if (errorsVisibleFor(id)) visible[id] = msg'));
  assert.ok(app.includes('if (msgs.length && calcAttempted)'), 'البانر بعد محاولة حساب فقط');
  assert.ok(app.includes("el.addEventListener('blur', () => markTouched("), 'مغادرة الحقل تظهر خطأه');
  assert.ok(app.includes('calcAttempted = true;\n      editingInputs = false'),
    'زر احسب يفتح بوابة الأخطاء');
  /* ترقيم متسلسل 3 رشاش / 4 رياح / 5 توقيت بلا تكرار */
  const steps = [...html.matchAll(/<span class="step">(\d+)<\/span>/g)].map(m => m[1]);
  assert.deepStrictEqual(steps, ['1', '2', '3'], 'ثلاث مراحل: ماكينة ثم مية وضغط ثم رشاش');
  assert.ok(html.includes('افتراضات التوقيت') && read('report.html').includes('افتراضات التوقيت'));
  /* الرياح مطوية افتراضيًا بعنوانها، والخريطة داخل الطية */
  assert.ok(html.includes('<details class="wind-fold" id="windFold">') &&
    !html.includes('wind-fold" id="windFold" open'), 'طية رياح مقفولة افتراضيًا');
  assert.ok(html.includes('اقتراح نوع الرشاش من الرياح — اختياري'));
  assert.ok(html.indexOf('id="windFold"') < html.indexOf('id="windMap"') &&
    html.indexOf('id="windMap"') < html.indexOf('</details>', html.indexOf('id="windFold"')),
    'الخريطة داخل الطية');
  assert.ok(css.includes('details.wind-fold') && css.includes('details.wind-fold summary'));
  assert.ok(app.includes("$('windFold').open = true"), 'تفتح عند بيانات رياح محفوظة فقط');
});
t('مساحات متوسطة ومنخفضة: رسم وتصدير وربط ووصفة وشرح وداكن', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = read('area.html'), ajs = read('area.js'), css = read('styles.css');
  const r = areaCalc({ lengths: [56, 54, 54, 54, 54, 54], nominalFeddan: 71.4 });
  assert.ok(r.rows[0].areaFeddan > r.rows[5].areaFeddan, 'شريحة السنتر أكبر من الطرف');
  assert.ok(Math.abs(r.rows.reduce((a, x) => a + x.sharePct, 0) - 100) < 1e-9, 'نسب الأبراج مجموعها 100');
  assert.ok(Math.abs(r.rows[5].cumFeddan - r.halfFeddan) < 1e-9, 'تراكمية آخر برج = نصف الدائرة');
  for (const id of ['areaCsv','areaExcel','areaPrint',
      'areaToSheet','areaLengthsText','areaApplyLengths','areaCircleMode','areaTheme','areaPrintHead'])
    assert.ok(html.includes('id="' + id + '"'), 'area.html فيه ' + id);
  assert.ok(html.includes('data-area-result="sliceChart"') && ajs.includes('slice-chart') &&
    ajs.includes('شرائح المساحة — القريب من السنتر أكبر من الطرف'), 'رسم شرائح بعلامة اختيار');
  assert.ok(ajs.includes('نسبة البرج من الإجمالي %') && ajs.includes('المساحة التراكمية ('),
    'نسبة في التفصيل وتراكمية المرجع في جدول الأبراج');
  const csv = areaCsvText(r);
  assert.ok(csv.startsWith('\ufeff') && csv.includes('المساحة التراكمية (فدان)') &&
    csv.includes('الإجمالي'), 'CSV بتراكمية وإجمالي');
  const xls = areaExcelText(r);
  assert.ok(xls.includes('Excel.Sheet') && xls.includes('ss:Type="Number"'), 'Excel جدول رقمي');
  assert.ok(css.includes('body.area-page .area-print-head{display:block') &&
    css.includes('body.area-page #areaCalc>.grid{display:none!important}'), 'طباعة مساحات نظيفة بلا مدخلات');
  assert.ok(!html.includes('areaExample') && !ajs.includes('AREA_EXAMPLES'), 'لا أمثلة جهاز جاهزة في المساحة');
  const moved = areaToSheetState({ towerCount: 3, lengths: ['56','54','54'] },
    { name: 'جهاز 7', version: 4 });
  assert.deepStrictEqual(moved.spanBoxes.map(x => x.len), [56, 54, 54]);
  assert.deepStrictEqual(moved.spanBoxes.map(x => x.cnt), [28, 27, 27], 'مواضع تقدير تباعد نحو 2 م');
  assert.strictEqual(moved.metaDevice, 'جهاز 7'); assert.strictEqual(moved.version, 4);
  assert.ok(ajs.includes('sayl-device-record-v1') && ajs.includes('تقدير بداية على تباعد نحو 2 م'),
    'ربط الشيت بسجل الجهاز مع إعلان تقدير المواضع');
  assert.deepStrictEqual(parseAreaLengthsText('٥٦, 54x5'), [56, 54, 54, 54, 54, 54]);
  assert.deepStrictEqual(parseAreaLengthsText('50 52\n54'), [50, 52, 54]);
  assert.throws(() => parseAreaLengthsText('54x0'), /التكرار/);
  assert.throws(() => parseAreaLengthsText('غلط'), /غير مفهوم/);
  assert.ok(html.includes('شرح مبسط لمعادلة شريحة الدائرة') && html.includes('F(b) − F(a)') &&
    html.includes('½πR²'), 'شرح معادلة الشريحة');
  assert.ok(html.includes('نصف الدائرة فقط — مساحة الجهاز الفعلية') &&
    html.includes('العجلة الكاملة فقط — ضعف نصف الدائرة'), 'خيار نصف/كاملة واضح');
  assert.strictEqual(sanitizeAreaState({ circleMode: 'full' }).circleMode, 'full');
  assert.strictEqual(sanitizeAreaState({ circleMode: 'evil' }).circleMode, 'custom');
  assert.ok(css.includes('body.dark{') && ajs.includes("localStorage.getItem('sayl-theme')") &&
    ajs.includes('prefers-color-scheme: dark'), 'وضع داكن محفوظ ومن تفضيل النظام');
  assert.ok(css.includes('.area-length-grid{grid-template-columns:repeat(2,minmax(0,1fr))'),
    'خانات أطوال عمودان على الموبايل');
  assert.ok((html.match(/class="read-more/g) || []).length >= 3 &&
    html.includes('<summary>اقرأ المزيد'), 'نصوص طويلة في اقرأ المزيد');
});
/* P0 الدبوس: جلب فوري بمحاكاة طلبات، وفشل واضح لا صامت */

t('أرقام عربية: normalizer صارم وحدود ورسائل خانة', () => {
  const cases = [['٣١٩', '319'], ['٣١٩٫٢', '319.2'], [' ٣١٩٫٢ ', '319.2'],
    ['۳۱۹', '319'], ['٥٤،٦', '54.6'], ['319,2', '319.2'], ['٧٠٪', '70'],
    ['319.2', '319.2'], ['\u200f٣١٩\u00a0٫٢', '319.2']];
  for (const [raw, expected] of cases) {
    const parsed = parseNumberInput(raw, { required: true, label: 'طول البحر' });
    assert.strictEqual(parsed.normalized, expected, raw);
    assert.strictEqual(parsed.error, null, raw);
  }
  assert.strictEqual(normalizeNumberText(' ٣١٩٫٢ '), '319.2');
  assert.strictEqual(parseNumberInput('', { required: true, label: 'طول البحر' }).message,
    'طول البحر مطلوب');
  assert.strictEqual(parseNumberInput('', { required: true, label: 'عدد البخاخات', integer: true }).message,
    'عدد البخاخات مطلوب');
  for (const raw of ['abc', '1,2,3', '12a', '-5', '1..2'])
    assert.strictEqual(parseNumberInput(raw, { required: true, label: 'طول البحر' }).message,
      NUMBER_UNREADABLE, raw);
  assert.strictEqual(NUMBER_UNREADABLE, 'الرقم مش مقروء — اكتبه أرقام إنجليزية زي 319.2');
  assert.ok(/عدد صحيح/.test(parseNumberInput('١٠٫٥', { integer: true, label: 'عدد البخاخات' }).message));
  assert.ok(/بين 80 و160/.test(parseNumberInput('٧٩', { label: 'معامل الاحتكاك C', min: 80, max: 160 }).message));
  assert.ok(/أكبر من صفر/.test(parseNumberInput('٠', { label: 'طول البحر', min: 0, exclusiveMin: true }).message));
});

t('أرقام عربية: كل خانات الشيت والمساحة والسرعة والتقرير text وblur ظاهر', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const counts = { 'sheet.html': 31, 'area.html': 44, 'speed.html': 4, 'report.html': 29 };
  for (const [file, count] of Object.entries(counts)) {
    const html = read(file);
    assert.ok(!html.includes('type="number"'), file + ' بلا type=number');
    const inputs = [...html.matchAll(/<input\b[^>]*data-number="(decimal|integer)"[^>]*>/g)].map(m => m[0]);
    assert.strictEqual(inputs.length, count, file + ' عدد خانات الأرقام');
    for (const input of inputs) {
      assert.ok(input.includes('type="text"'), input);
      assert.ok(/inputmode="(decimal|numeric)"/.test(input), input);
      assert.ok(input.includes('dir="ltr"') && input.includes('autocomplete="off"'), input);
      if (input.includes('data-number="integer"')) assert.ok(input.includes('inputmode="numeric"'), input);
      else assert.ok(input.includes('inputmode="decimal"'), input);
    }
  }
  const app = read('app.js'), units = read('units.js'), css = read('styles.css');
  assert.ok(!app.includes('type="number"'), 'خانات البحور المولدة text');
  assert.ok((app.match(/data-number="(decimal|integer)"/g) || []).length >= 4);
  assert.ok(units.includes("document.addEventListener('focusout'") &&
    units.includes('el.value = parsed.normalized'), 'تطبيع مرئي عند blur');
  assert.ok(css.includes('input[data-number]{direction:ltr;text-align:left}'));
  assert.ok(app.includes("span.innerHTML = inputsSummaryLine(input, r)"),
    'ملخص المدخلات المطوي لا يطبع HTML خامًا');
  assert.ok(!app.includes('span.textContent = inputsSummaryLine(input, r)'));
});

t('أرقام عربية: وصفة واستيراد وحفظ الشيت والمساحة والسرعة', () => {
  assert.deepStrictEqual(parseSpansText('٣١٩×١٥٨')[0].slice(0, 2), [319, 158]);
  assert.deepStrictEqual(parseSpansText('319,2×158')[0].slice(0, 2), [319.2, 158]);
  assert.deepStrictEqual(parseSpansText('٣١٩٫٢×١٥٨')[0].slice(0, 2), [319.2, 158]);
  const r = design({ ...base, Q: '٢٠٠', spans: [['٥٤،٦', '٢٥']], IDmm: '١٥٠',
    C: '١٥٠', dropM: '١٫٨', endP: '١٥', minSize: '٥', shapePct: '٠' });
  assert.ok(r.rows.length === 25 && r.Q === 200);
  assert.throws(() => normalizeSpan(['', 25]), /طول البحر مطلوب/);
  assert.throws(() => normalizeSpan([50, '']), /عدد البخاخات مطلوب/);
  assert.throws(() => normalizeSpan(['abc', 25]), new RegExp(NUMBER_UNREADABLE));
  const saved = sanitizeState({ Q: '٢٢٧٫١', IDmm: '١٥٠', C: '١٥٠', dropM: '٠٫٦٥',
    endP: '١٫٠٣٤٢', minSize: '٥', shape: '٠', revH100: '١٢',
    sectorAngle: '٣٦٠', pcAngle: '١٨٠', windLat: '-٢٤٫٥', windLon: '٤٤٫٢',
    spanBoxes: [{ len: '٥٤،٦', cnt: '٢٥', offset: '١٫١', unequal: true,
      distances: ['٢٫٢', '٢٫٢'], plugs: ['١', '٣'] }] });
  assert.strictEqual(saved.Q, '227.1');
  assert.strictEqual(saved.spanBoxes[0].len, 54.6);
  assert.strictEqual(saved.spanBoxes[0].cnt, 25);
  assert.deepStrictEqual(saved.spanBoxes[0].distances, [2.2, 2.2]);
  assert.strictEqual(saved.windLat, '-24.5');
  const area = areaCalc({ lengths: ['٥٦', '٥٤', '٥٤', '٥٤', '٥٤', '٥٤'],
    planted: ['٣٠', '٣٠', '١٥'], ridgeWidthM: '١٫٨', feddanM2: '٤٢٠٠' });
  assert.strictEqual(area.radiusM, 326);
  assert.strictEqual(area.totalRidges, 181);
  const areaSaved = sanitizeAreaState({ towerCount: '٦', ridgeWidth: '١٫٨',
    feddanM2: '٤٢٠٠', lengths: ['٥٦'], planted: ['٣٠'] });
  assert.strictEqual(areaSaved.towerCount, 6);
  assert.strictEqual(areaSaved.lengths[0], '56');
  assert.strictEqual(areaSaved.planted[0], '30');
  assert.throws(() => areaCalc({ lengths: ['abc'] }), new RegExp(NUMBER_UNREADABLE));
  const speed = speedTable({ revHours100: '٨٫٤', customPct: '٦٥',
    flow: '١١٦٠', flowUnit: 'gpm', areaHa: '٣٠', startTime: '٠٦:٠٠' });
  assert.ok(Math.abs(speed.operating.revHours - 12.92) < 0.01);
  assert.strictEqual(speed.startClock, '6:00 ص');
  assert.strictEqual(speed.operating.endClock, '6:55 م');
  const devices = sanitizeSpeedDevices([{ name: 'جهاز ٧', knownPct: '٧٠',
    knownHours: '١٢', customPct: '٦٥', flow: '١١٦٠', flowUnit: 'gpm',
    areaHa: '٣٠', startTime: '٠٦:٠٠' }]);
  assert.ok(Math.abs(devices[0].revHours100 - 8.4) < 1e-9, 'جهاز قديم يرحل لزمن100%');
  assert.strictEqual(devices[0].flow, 1160);
  assert.strictEqual(devices[0].startTime, '06:00');
  assert.throws(() => speedTable({ revHours100: '' }), /زمن اللفة الكاملة عند 100% مطلوب/);
  assert.throws(() => speedTable({ revHours100: 8.4, flow: 'abc' }),
    new RegExp(NUMBER_UNREADABLE));
});

t('أرقام عربية: رسالة المساحة غير المقروءة لا تختلط بالبرج الفارغ', () => {
  const ajs = fs.readFileSync(path.join(__dirname, '..', 'area.js'), 'utf8');
  assert.ok(ajs.includes("if (parsedLen[i] && parsedLen[i].error) lenErr = parsedLen[i].message"));
  assert.ok(ajs.includes("if (lv === '' && i < lastFilled)"));
  assert.ok(ajs.includes('hasBlockingInputError') && ajs.includes('lastAreaResult = null'));
});


t('إصلاح3: مانع تجويع واحد يوقف الشيت والمواد وCSV والطباعة', () => {
  const r = design({ ...base, regulatorSetPsi: 15 });
  assert.strictEqual(r.sprinklerCount, 150);
  assert.strictEqual(r.regulator.starvedCount, 68, 'حالة المراجعة: 68 من 150 جائعًا');
  assert.deepStrictEqual(outputBlockers(r).map(w => w.code), ['REGULATOR_STARVED']);
  assert.strictEqual(r.blocked, true);
  const mat = materialsList(r, { systemId: 'senninger_up3' });
  assert.strictEqual(mat.blocked, true); assert.strictEqual(mat.purchaseBlocked, true);
  assert.strictEqual(mat.nozzles.length, 0, 'لا قائمة مواد/شراء مع مانع تجويع');
  assert.strictEqual(mat.sprinklers, 0); assert.strictEqual(mat.regulators.count, 0);
  assert.strictEqual(mat.drops.groups.length, 0);
  const csv = toCSV(r, 'starved');
  assert.ok(csv.includes('BLOCKED') && csv.includes('REGULATOR_STARVED') &&
    !csv.includes('outlet,span') && !csv.includes('size,count'),
    'CSV إشعار مانع فقط بلا صفوف مقاسات أو أعداد');
  const neo = neoPrintHTML(r, { units: 'imperial', version: 3, date: '2026-12-31' });
  assert.ok(neo.includes('المخرجات محجوبة بمانع') && neo.includes('68 رشاشًا بمنظم جائع'),
    'الطباعة الكاملة إشعار مانع فقط');
  for (const forbidden of ['عدد الفواني بالمقاس', 'تجميعة الدروب', 'تكوين الفواني لكل مخرج',
      'الهيدروليكا لكل برج', 'معدل التطبيق لكل برج', 'تأشير فني'])
    assert.ok(!neo.includes(forbidden), 'لا قسم تنفيذي في طباعة المانع: ' + forbidden);
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const app = read('app.js'), css = read('styles.css'), sheet = read('sheet.html'), report = read('report.html');
  assert.ok(app.includes('شيت التركيب محجوب بمانع') && app.includes('قائمة المواد محجوبة بمانع'),
    'الشيت والمواد على الشاشة محجوبان بنفس المانع');
  assert.ok(app.includes("alert('CSV محجوب بمانع") && app.includes('print-blocked'),
    'CSV لا يُنزَّل والطباعة الجزئية محجوبة');
  assert.ok(css.includes('print-partial.print-blocked main>*:not(.partial-print-head)'),
    'الجزئية تخرج إشعار المانع فقط');
  assert.ok(sheet.includes('app.js?v=20270101-shaqran-compose-v2') &&
    report.includes('app.js?v=20270101-shaqran-compose-v2') &&
    sheet.includes('styles.css?v=20270101-devices-page-v2'),
    'كسر كاش أحدث دفعات منشورة في الشيت والتقرير');
  const ok = design(base);
  assert.strictEqual(outputBlockers(ok).length, 0);
  assert.ok(materialsList(ok).nozzles.length > 0 && toCSV(ok).includes('size,count') &&
    neoPrintHTML(ok, {}).includes('تكوين الفواني لكل مخرج'),
    'بلا مانع كل المخرجات تعمل كما كانت');
});

t('إصلاح4: الرقم انتظام توزيع شعاعي نظري لا CUh ميداني', () => {
  const r = design(base);
  assert.ok(Math.abs(r.radialUniformityPct - 96.30) < 0.01,
    'جهاز الاختبار العام 96.30% بالمقاسات الحالية من المحرك');
  assert.strictEqual(r.cuhPct, r.radialUniformityPct, 'الاسم الداخلي القديم توافق فقط');
  assert.strictEqual(metricSummary(r).radialUniformityPct, r.radialUniformityPct);
  const print = neoPrintHTML(r, {});
  assert.ok(print.includes('انتظام التوزيع الشعاعي النظري') &&
    print.includes('بلا نمط رشاش أو تراكب أو عرض مبلل أو رياح') &&
    !print.includes('CUh') && !print.includes('Heermann'),
    'الطباعة تسمي الرقم شعاعيًا نظريًا بلا CUh أو Heermann');
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const app = read('app.js'), report = read('report.html'),
    assumptions = read('assumptions.html'), readme = read('README.md');
  for (const text of [app, report, assumptions, readme]) {
    assert.ok(text.includes('انتظام التوزيع الشعاعي النظري'));
    assert.ok(!text.includes('CUh Heermann') && !text.includes('CUh — انتظام'));
  }
  for (const text of [report, assumptions, readme])
    assert.ok(text.includes('CUh الميداني') && text.includes('معايرة بالعلب'),
      'CUh باقٍ للميداني بالعلب فقط');
  assert.ok(app.includes("label: 'انتظام التوزيع الشعاعي النظري'") &&
    app.includes('انتظام التوزيع الشعاعي النظري: '),
    'اختيار النتيجة والمشاركة بالتسمية الجديدة');
  assert.ok(verifyInstallation(r.rows, r.rows.map(x => x.nFull)).note
    .includes('انتظام التوزيع الشعاعي النظري وحده'));
});

(async () => {
  const range = windFetchRange('annual', 6, 8, '2026-06-01');
  assert.ok(windArchiveUrl(20.46667, 44.78333, range).includes('latitude=20.46667') &&
    windArchiveUrl(20.46667, 44.78333, range).includes('daily=wind_speed_10m_mean'), 'رابط ERA5 بالإحداثيات');
  let seenUrl = null;
  const okFetch = async url => { seenUrl = url; return { ok: true, status: 200,
    json: async () => ({ daily: { wind_speed_10m_mean: [10, 20, null, 30] } }) }; };
  const got = await fetchWindMean(20.46667, 44.78333, range, okFetch);
  assert.strictEqual(got.mean, 20); assert.strictEqual(got.days, 3);
  assert.ok(seenUrl.includes('archive-api.open-meteo.com'), 'الطلب راح Open-Meteo');
  await assert.rejects(fetchWindMean(20, 44, range, async () => { throw new Error('offline'); }),
    /فشل الاتصال/, 'فشل شبكة واضح');
  await assert.rejects(fetchWindMean(20, 44, range, async () => ({ ok: false, status: 400,
    json: async () => ({ error: true, reason: 'bad variable' }) })), /HTTP 400/, 'خطأ HTTP واضح');
  await assert.rejects(fetchWindMean(20, 44, range, async () => ({ ok: true, status: 200,
    json: async () => ({ daily: { wind_speed_10m_mean: [] } }) })), /لا بيانات/, 'لا بيانات واضح');
  assert.throws(() => parseWindArchive({ error: true, reason: 'x' }), /Open-Meteo/);
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = read('sheet.html'), app = read('app.js'), css = read('styles.css');
  assert.ok(html.includes('style="pointer-events:none"') && css.includes('pointer-events:none'),
    'iframe لا يبتلع ضغطة الدبوس');
  assert.ok(app.includes("on('windMapBox', 'click'") && app.includes('وُضع الدبوس — جارٍ جلب'),
    'ضغطة الخريطة تطلق الجلب فورًا بتغذية فورية');
  assert.ok(app.includes("on('placeName', 'keydown'") && app.includes('windFetchError'),
    'كتابة المكان بـEnter والخطأ واضح');
  assert.ok(app.includes('مدخل من المستخدم') && app.includes('تعذر جلب متوسط الرياح'),
    'الخطأ يعرض البديل اليدوي الموسوم');
  assert.ok(html.indexOf('id="windResult"') < html.indexOf('id="windManual"'),
    'النتيجة بجانب الخريطة لا أسفل الحقول');
  pass++; console.log('PASS', 'P0 دبوس الرياح: جلب فوري وفشل واضح بمحاكاة');
  if (failures.length) {
    console.log('\nFAILURES (' + failures.length + '):');
    failures.forEach(f => console.log('-', f.name, '-', f.error && f.error.message));
    process.exitCode = 1;
  } else console.log('\nALL PASS (' + pass + ' tests)');
})().catch(e => { console.error(e); process.exit(1); });

t('ملاحظات 4-7: شريط ووحدات فوق النتائج وتحذير مصنف ومسار تقرير واحد', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = read('sheet.html'), app = read('app.js'), css = read('styles.css');
  const bar = html.split('class="action-bar"')[1].split('</nav>')[0];
  const visible = bar.split('id="actionMenu"')[0];
  assert.strictEqual((visible.match(/<button/g) || []).length, 1, 'المزيد وحده في التدفق والطباعة في قائمته');
  for (const id of ['printBtn','copyLink','techLink','csv','refresh'])
    assert.ok(bar.split('id="actionMenu"')[1].includes('id="' + id + '"'), id + ' في قائمة المزيد');
  assert.ok(css.includes('.action-menu{position:absolute') && app.includes("on('moreBtn', 'click'"), 'قائمة المزيد تفتح وتقفل');
  assert.ok(html.includes('id="unitMetric3"') && html.includes('results-units') &&
    html.indexOf('unitMetric3') < html.indexOf('id="basisLine"'), 'مفتاح وحدات فوق النتائج قبل سطر الأساس');
  assert.ok(app.includes("unitBtn('unitMetric3', 'metric')"), 'مفتاح النتائج يحول فورًا ويزامن');
  assert.strictEqual(warningKind({ code: 'COUNT_OVER_14' }), 'info');
  assert.strictEqual(warningKind({ code: 'FAMILY_SIZE' }), 'blocking');
  assert.strictEqual(warningKind({ code: 'SPACING_OVER_3M' }), 'warn');
  const vis = visibleWarnings([{ code: 'DIAMETER_NULL', text: 'x' }, { code: 'COUNT_OVER_14', text: 'y' }]);
  assert.deepStrictEqual(vis.map(w => w.code), ['COUNT_OVER_14'], 'افتراض القطر خارج قائمة التحذيرات');
  assert.ok(app.includes('افتراض معلن: قطر الابتلال غير منشور'), 'الافتراض المعلن في سطر الأساس');
  assert.ok(app.includes("info: 'معلومة'") && css.includes('ul.warn li.info'), 'معلومة مميزة عن مانع');
  for (const f of ['index.html','sheet.html','speed.html','area.html','guide.html','assumptions.html','families.html','report.html','about.html'])
    assert.ok(!read(f).includes('href="report.html"'), f + ' بلا مسار تقرير ثانٍ');
});

t('إضافات: فوتر تواصل وإخلاء وSEO وفافيكون ونسخ/واتساب', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const DISC = 'النتائج تقديرية نظرية، ويُنصح بمراجعة مهندس الري وقياسات ميدانية قبل التنفيذ.';
  const pages = ['index.html','sheet.html','speed.html','area.html','guide.html',
    'assumptions.html','families.html','report.html','about.html'];
  for (const f of pages) {
    const h = read(f);
    assert.ok(h.includes('https://github.com/mohammed079/pivot-nozzle-designer/issues'), f + ' رابط Issues في الفوتر');
    assert.ok(h.includes('href="tel:+201019780604"') && h.includes('01019780604') &&
      h.includes('href="https://wa.me/201019780604"') && h.includes('class="footer-contact"') &&
      (h.match(/<svg viewBox="0 0 24 24"/g) || []).length >= 2, f + ' أيقونتا تليفون وواتساب ورقم في الفوتر');
    assert.ok(h.includes(DISC), f + ' إخلاء مسؤولية في الفوتر');
    assert.ok(h.includes('rel="canonical"') && h.includes('property="og:url"'), f + ' canonical وog:url');
    assert.ok(h.includes('property="og:image" content="https://mohammed079.github.io/pivot-nozzle-designer/preview.png"'),
      f + ' og:image مطلق PNG لمعاينة واتساب');
    assert.ok(h.includes('name="twitter:image"') && h.includes('summary_large_image'), f + ' twitter card كاملة');
    assert.ok(h.includes('rel="icon" href="logo.svg"') && h.includes('favicon-32.png') &&
      h.includes('apple-touch-icon.png'), f + ' فافيكون سَيل');
    const desc = (h.match(/<meta name="description" content="([^"]+)">/) || [])[1];
    assert.ok(desc && desc.length > 30, f + ' meta description خاص');
  }
  for (const f of ['preview.png','favicon-32.png','apple-touch-icon.png'])
    assert.ok(fs.statSync(path.join(__dirname, '..', f)).size > 300, f + ' موجود');
  const png = fs.readFileSync(path.join(__dirname, '..', 'preview.png'));
  assert.strictEqual(png.readUInt32BE(16), 1200); assert.strictEqual(png.readUInt32BE(20), 630);
  assert.ok(read('app.js').includes(DISC), 'إخلاء في مطبوع النيو والجزئي');
  assert.ok(read('area.js').includes(DISC), 'إخلاء في مطبوع المساحات');
  for (const f of ['sheet.html','speed.html','area.html']) {
    const h = read(f);
    assert.ok(h.includes('data-copy-results') && h.includes('data-whatsapp-results') &&
      h.includes('نسخ النتائج') && h.includes('مشاركة واتساب') && h.includes('share.js'),
      f + ' زرا نسخ ومشاركة');
  }
  for (const f of ['app.js','speed.js','area.js'])
    assert.ok(read(f).includes('SaylShare.setResults'), f + ' يسجل إجمالياته');
  const share = require('../share.js');
  assert.ok(share.whatsappUrl('أ ب').startsWith('https://wa.me/?text='));
  assert.strictEqual(share.DISCLAIMER, DISC);
  const readme = read('README.md');
  assert.ok(readme.includes('## الأدوات') && readme.includes('github.com/mohammed079/pivot-nozzle-designer/issues') &&
    readme.includes(DISC) && readme.includes('نسخ النتائج'), 'README يشرح الأدوات والتواصل والإخلاء');
});

t('إصلاحات: احسب في شريط الموبايل وتصفير إجمالي المساحات وحد طول البرج', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = read('sheet.html'), app = read('app.js'), area = read('area.html'), areaJs = read('area.js');
  const mobile = html.split('id="mobileBar"')[1];
  assert.ok(mobile.includes('id="calcMobile"') && mobile.includes('>احسب</button>'), 'احسب في شريط الموبايل');
  assert.ok(!html.includes('printBtnMobile'), 'لا زر طباعة في شريط الموبايل');
  assert.ok(app.includes("$('calcMobile').addEventListener('click', doCalc)"), 'احسب الموبايل مربوط بالحساب');
  assert.ok(html.split('id="actionMenu"')[1].includes('id="printBtn"'), 'الطباعة في قائمة المزيد');
  assert.ok(areaJs.includes('الإجمالي: لسه ما اتكتبش — اكتب أطوال الأبراج.'),
    'مسح الكل يرجع الإجمالي العلوي لسه ما اتكتبش لا صفر');
  assert.ok(areaJs.includes('الإجمالي: راجع المدخلات الموسومة.'), 'لا إجمالي قديم فوق خطأ');
  assert.strictEqual((area.match(/max="2000"/g) || []).length, 20, 'حد 2000 على خانات الأطوال العشرين');
  assert.ok(area.includes('الحد الأقصى لطول البرج 2000 م'), 'الحد معلن في الصفحة');
  assert.throws(() => areaCalc({ lengths: [99999] }), /طول برج 1 لا يزيد عن 2000|فوق الحد الأقصى لطول البرج الواحد 2000 م/);
  assert.throws(() => areaCalc({ lengths: [54, 2000.1] }), /طول برج 2/);
  assert.strictEqual(areaCalc({ lengths: [2000] }).radiusM, 2000, '2000 بالضبط مقبول');
  assert.throws(() => parseAreaLengthsText('99999'), /فوق الحد الأقصى/);
  assert.throws(() => areaToSheetState({ towerCount: 1, lengths: ['99999'] }), /فوق الحد الأقصى/);
});

t('حفظ أجهزة السرعة: قائمة عند الفتح واختيار يعبّي والجدول يبقى', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = read('speed.html'), js = read('speed.js'), css = read('styles.css');
  for (const id of ['speedOperatingCard','speedTable'])
    assert.ok(html.includes('id="' + id + '"'), 'speed.html فيه ' + id);
  assert.ok(html.includes('devices.js?v=20270101-devices-page-v1') &&
    !html.includes('id="speedDevices"'), 'أجهزة السرعة القديمة رحلت لملف الجهاز المشترك');
  assert.strictEqual(SPEED_DEVICES_KEY, 'sayl-speed-devices-v1');
  assert.ok(js.includes('localStorage.getItem(SPEED_DEVICES_KEY)') &&
    js.includes('localStorage.setItem(SPEED_DEVICES_KEY') &&
    js.includes('loadSpeedDevices();') && js.includes('renderSpeedDevices();'),
    'حفظ واسترجاع localStorage عند الفتح');
  assert.ok(js.includes('function applySpeedDevice') && js.includes('renderSpeed();') &&
    js.includes('data-speed-device-delete'), 'اختيار يعبّي ويحسب ولكل جهاز حذف');
  assert.ok(css.includes('.speed-devices{') && css.includes('@media print{.speed-devices{display:none!important}}'),
    'تنسيق الأجهزة وخفاؤها في الطباعة');
  const dev = { id: 'a', name: 'جهاز ٧', revHours100: 8.4, customPct: 65,
    flow: 1160, flowUnit: 'gpm', areaHa: 30, startTime: '06:00' };
  const saved = upsertSpeedDevice([], dev);
  assert.strictEqual(saved.updated, false);
  assert.deepStrictEqual(sanitizeSpeedDevices(saved.devices)[0],
    { ...dev, updatedAt: 0 }, 'ذهاب وعودة الحفظ بلا فقد');
  const again = upsertSpeedDevice(saved.devices, { ...dev, id: 'b', revHours100: 11 });
  assert.strictEqual(again.updated, true, 'نفس الاسم يحدّث لا يكرر');
  assert.strictEqual(again.devices.length, 1);
  assert.strictEqual(again.devices[0].revHours100, 11);
  assert.deepStrictEqual(sanitizeSpeedDevices([
    { name: '<script>', revHours100: 0 },
    { name: 'خبيث', revHours100: 8.4, flow: -5, flowUnit: 'gpm' },
    { name: 'وحدة غلط', revHours100: 8.4, flow: 10, flowUnit: 'lps' },
    'نص', null]), [], 'قيم فاسدة تسقط ولا تعبّي الخانات');
  assert.throws(() => upsertSpeedDevice([], { name: 'x', revHours100: 0 }));
  const op = speedTable({ revHours100: dev.revHours100,
    customPct: dev.customPct, flow: dev.flow, flowUnit: dev.flowUnit, areaHa: dev.areaHa }).operating;
  assert.ok(Math.abs(op.revHours - 12 * 70 / 65) < 1e-9 && op.waterGal > 0 && op.depthMm > 0,
    'كارت الجهاز المختار: زمن وكمية وعمق');
  // جهاز محفوظ بلا نسبة تشغيل: الكارت على نقطته المعروفة لا نص الإرشاد
  const noCustom = speedTable({ revHours100: 8.4, customPct: null,
    flow: 1160, flowUnit: 'gpm', areaHa: 30, startTime: '06:00' });
  assert.strictEqual(noCustom.operating, null, 'بلا نسبة تشغيل لا صف تشغيل');
  assert.ok(noCustom.fullRow && noCustom.fullRow.pct === 100 &&
    Math.abs(noCustom.fullRow.revHours - 8.4) < 1e-9 &&
    Math.abs(noCustom.fullRow.waterGal - 1160 * 60 * 8.4) < 1e-6 &&
    noCustom.fullRow.depthMm > 0 && noCustom.fullRow.endClock === '2:24 م',
    'اللفة الكاملة عند100% بكمية وعمق وانتهاء');
  assert.ok(js.includes('cardFullFallback = d.customPct == null') &&
    js.includes('cardFullFallback ? st.fullRow : null') &&
    js.includes('اللفة الكاملة ') && js.includes('كارت لفته الكاملة تحت'),
    'اختيار جهاز بلا نسبة يعرض كارت لفته الكاملة ورسالته تطابقه');
});

t('مساحات: جرّة موحدة وخطوات مرقمة وتحذير جانب واحد وأرقام مثال الشيت حرفيًا', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const area = read('area.html'), ajs = read('area.js'), css = read('styles.css');
  assert.ok(!area.includes('الجور') && !ajs.includes('الجور') &&
    !area.includes('عرض الجرة') && area.includes('عرض الجرّة (م)'),
    'المصطلح المعتمد جرّة/جرر موحد في الصفحة كلها');
  const i1 = area.indexOf('١ — أطوال الأبراج'), i2 = area.indexOf('٢ — الجرر المزروعة'),
    i3 = area.indexOf('٣ — طريقة الحساب: نصف دائرة / عجلة'),
    iRes = area.indexOf('id="areaResult"'), iCust = area.indexOf('area-customize'),
    iWarn = area.indexOf('id="areaSideWarning"'), iTotal = area.indexOf('id="areaTotalTop"'),
    iChart = area.indexOf('id="areaCircleChart"'), iEq = area.indexOf('id="areaEquation"'),
    iTips = area.indexOf('id="areaTips"');
  assert.ok(i1 > 0 && i1 < i2 && i2 < i3 && iTotal < i1 && i3 < iCust && iCust < iWarn &&
    iWarn < iChart && iChart < iRes && iRes < iEq && iEq < iTips,
    'الإجمالي فوق قبل الأطوال، وفلتر النتيجة قبل التنبيه والرسم والبطاقات');
  assert.ok(area.includes('class="read-more area-advanced"') &&
    area.includes('إعدادات متقدمة') && !area.includes('area-advanced" open'),
    'الإعدادات المتقدمة مطوية افتراضيًا');
  assert.ok(area.includes('id="areaMoreToggle" type="button" class="ghost area-more-toggle" aria-expanded="false" aria-controls="areaMoreTop areaDetailFilter">أدوات وإدخال سريع وفلتر النتيجة</button>') &&
    area.includes('<div id="areaMoreTop" hidden>') &&
    area.indexOf('id="areaMoreTop"') < area.indexOf('مرجعها الرسمي') &&
    area.indexOf('مرجعها الرسمي') < area.indexOf('class="area-tools"') &&
    area.indexOf('إدخال أطوال بسرعة من نص') < area.indexOf('id="areaSaveStatus"') &&
    ['areaCopyLink','areaClear','areaReset','areaCsv','areaExcel','areaPrint','areaToSheet','areaTheme']
      .every(id => area.indexOf('id="' + id + '"') > area.indexOf('id="areaMoreTop"') &&
        area.indexOf('id="' + id + '"') < area.indexOf('id="areaSaveStatus"')) &&
    ajs.includes("['areaMoreTop', 'areaDetailFilter']") &&
    ajs.includes("open ? 'إخفاء الأدوات والإدخال السريع وفلتر النتيجة' : 'أدوات وإدخال سريع وفلتر النتيجة'") &&
    css.includes('#areaMoreTop[hidden],#areaDetailFilter[hidden]{display:none!important}') &&
    css.includes('body.area-page .area-more-toggle,body.area-page #areaMoreTop,'),
    'الشرح والأدوات والإدخال السريع وفلتر النتيجة خلف زر مسمى بما يفتحه');
  assert.ok(area.includes('class="area-detail-filter area-customize" id="areaDetailFilter"') &&
    area.includes('aria-labelledby="areaDetailFilterTitle" hidden') &&
    area.includes('فلتر النتيجة — من أول النتيجة لتحت') &&
    area.includes('data-area-result="totalTop"') &&
    area.includes('data-area-result="sideWarning"') &&
    area.includes('id="areaSideWarning" hidden') &&
    area.includes('id="areaTotalTop" aria-live="polite">الإجمالي: لسه ما اتكتبش'),
    'فلتر مخفي أول النتيجة والإجمالي فوق ظاهر والتنبيه مخفي والرسم ظاهر');
  assert.strictEqual((area.match(/class="area-tools/g) || []).length, 1,
    'الأدوات في شريط واحد');
  assert.ok(area.includes('المساحة لجانب واحد من السنتر — الجانبين بنفس العدد = × 2') &&
    area.includes('نصائح من شيت المرجع') &&
    area.includes('مكان الجرر بيفرق في المساحة'),
    'تحذير الجانب الواحد ونصائح آخر الشيت');
  assert.ok(!area.includes('إنتاجية') && !ajs.includes('إنتاجية') &&
    !area.includes('كجم/فدان') && !ajs.includes('كجم/فدان'),
    'بلوك الإنتاجية مش في الموقع');
  assert.ok(css.includes('.area-side-warning'), 'تنسيق تحذير الجانب الواحد');
  const ex = areaCalc({ lengths: [56, 54, 54, 54, 54, 54], planted: [30, 30, 15],
    nominalFeddan: 71.4, ridgeWidthM: 1.8, feddanM2: 4200, plantedSide: 'center' });
  assert.strictEqual(ex.radiusM, 326);
  assert.strictEqual(ex.totalRidges, 181);
  assert.deepStrictEqual(ex.rows.map(x => x.ridges), [31, 30, 30, 30, 30, 30]);
  assert.strictEqual(ex.halfFeddan.toFixed(3), '39.747');
  assert.strictEqual(ex.plantedRidges, 75);
  assert.strictEqual(ex.plantedFeddan.toFixed(3), '20.318');
  assert.strictEqual(ex.remainingFeddan.toFixed(3), '19.429');
  assert.strictEqual(ex.remainingRidges, 106);
});

t('رسم شرايط مستقيمة للمساحات: قبول الشيت وحالات حدية وألوان وتفاعل وطباعة', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = read('area.html'), ajs = read('area.js'), css = read('styles.css');
  const r = areaCalc({ lengths: [56, 54, 54, 54, 54, 54], planted: [30, 30, 15],
    nominalFeddan: 71.4, plantedSide: 'center' });
  const g = areaStripGeometry(r, 'half', 640);
  assert.strictEqual(g.scale, 480 / 326, 'نسبة حقيقية scale=480/R');
  assert.deepStrictEqual(g.center, [500, 20], 'نصف دائرة: السنتر فوق والقطر أفقي');
  assert.deepStrictEqual(g.strips.map(x => x.row.ridges), [31, 30, 30, 30, 30, 30]);
  assert.deepStrictEqual(g.strips.map(x => x.plantedRangeM),
    [[0, 54], [56, 110], [110, 137], null, null, null],
    'قبول: برج1 مزروع 0-54، برج2 كامل، برج3 110-137، الباقي بلا تظليل');
  assert.deepStrictEqual(g.strips.map(x => x.plantedStartM), [0, 56, 110, null, null, null],
    'حافة بداية الزراعة من السنتر عند plantedFromM');
  assert.ok(g.strips.every((x, i) => i === 0 || x.chordStartM < g.strips[i - 1].chordStartM),
    'أطوال الخطوط المستقيمة تقصر ناحية الطرف حسب الوتر');
  assert.strictEqual(g.strips[0].chordStartM, 652, 'وتر عند السنتر = قطر العجلة');
  assert.strictEqual(g.strips[5].chordEndM, 0, 'وتر الطرف صفر');
  assert.deepStrictEqual(g.strips.map(x => x.labelText),
    ['1 · 8.65 فدان', '2 · 8.10 فدان', '3 · 7.59 فدان',
     '4 · 6.78 فدان', '5 · 5.50 فدان', '6 · 3.14 فدان'],
    'ليبل الشريط رقم البرج ومساحة البرج بالفدان، والبعد بالمتر في البطاقة والجدول');
  assert.ok(g.strips.every(x => x.labelX === 900 && 1000 - x.labelX >= 100),
    'تسميات الأبراج بعيدة عن الحافة اليمنى بهامش 100 وحدة بلا قص');
  assert.ok(!html.includes('>1 · 8.65 فدان</text>') && !html.includes('>1 · 56 m</text>') &&
    ajs.includes("label.setAttribute('x', strip.labelX)"),
    'لا رسم مثال ثابت في HTML والليبل الديناميكي بالمساحة وبنفس هامش الحافة');
  assert.ok(html.includes('id="areaCircleCenterLabel"') && html.includes('font-size="36">السنتر') &&
    ajs.includes('Math.max(34, 16 * 1000 / displayW)'),
    'كلمة السنتر بحجم مقروء ~16px على الموبايل لا 26 وحدة ثابتة');
  assert.ok(g.strips.every(x => x.labelVisible), 'حتى 10 أبراج كل الأرقام ظاهرة');
  assert.deepStrictEqual(AREA_CIRCLE_COLORS, { planted: '#009E73', selected: '#006B4F',
    start: '#E69F00', unplanted: '#E6E8EB', border: '#475569', center: '#263238',
    nominal: '#8A8F98' });
  /* جهة الطرف: التظليل والبداية من plantedToM */
  const tip = areaStripGeometry(areaCalc({ lengths: [56, 54], planted: [10, 10],
    plantedSide: 'tip' }), 'half', 640);
  assert.deepStrictEqual(tip.strips.map(x => x.plantedRangeM), [[38, 56], [92, 110]]);
  assert.deepStrictEqual(tip.strips.map(x => x.plantedStartM), [56, 110],
    'حافة بداية الزراعة من الطرف عند plantedToM');
  /* حالات حدية */
  const zero = areaStripGeometry(areaCalc({ lengths: [56, 54], planted: [0, null] }), 'half', 640);
  assert.deepStrictEqual(zero.strips.map(x => x.plantedRangeM), [null, null], 'صفر/فارغ بلا تظليل');
  assert.deepStrictEqual(zero.strips.map(x => x.plantedStartM), [null, null], 'صفر/فارغ بلا خط بداية');
  const fullPlant = areaStripGeometry(areaCalc({ lengths: [54], planted: [30] }), 'full', 640);
  assert.deepStrictEqual(fullPlant.strips[0].plantedRangeM, [0, 54], 'مزروع كامل');
  assert.strictEqual(areaStripGeometry(areaCalc({ lengths: [56] }), 'half', 640).strips.length, 1, 'برج واحد');
  const twenty = areaStripGeometry(areaCalc({ lengths: Array(20).fill(54),
    planted: Array(20).fill(30) }), 'full', 640);
  assert.strictEqual(twenty.strips.length, 20, '20 برجًا');
  assert.deepStrictEqual(twenty.strips.filter(x => x.labelVisible).map(x => x.tower),
    [1, 5, 10, 15, 20], 'فوق 10 أبراج: 1 وكل خامس والأخير');
  const eleven = areaStripGeometry(areaCalc({ lengths: Array(11).fill(54) }), 'half', 640);
  assert.deepStrictEqual(eleven.strips.filter(x => x.labelVisible).map(x => x.tower),
    [1, 5, 10, 11], '11 برجًا: الأخير يظهر ولو مش خامس');
  assert.strictEqual(g.viewBox, '0 0 1000 520', 'نصف دائرة 1000×520');
  assert.strictEqual(twenty.viewBox, '0 0 1000 1000', 'عجلة كاملة مربعة');
  assert.deepStrictEqual(twenty.center, [500, 500], 'عجلة: السنتر في المنتصف');
  assert.strictEqual(areaStripGeometry(null), null, 'بلا أطوال لا رسم ناقص');
  assert.throws(() => areaCalc({ lengths: [] }), /طول برج واحد/);
  assert.throws(() => areaCalc({ lengths: [55], planted: [31] }), /55\.8.*أكبر من طول البرج/,
    'حارس سعة P×عرض الجرّة > طول البرج خطأ مانع');
  /* مسارات الشرايط: مستقيمة موازية للقطر، والعجلة نفسها على النصفين */
  assert.ok(areaStripPath(0, 56, 326, 'half').startsWith('M 20 20 L 980 20 A 480 480'),
    'شريط برج1 يبدأ على القطر الأفقي عند السنتر فوق');
  assert.strictEqual((areaStripPath(110, 137, 326, 'full').match(/M /g) || []).length, 2,
    'عجلة: شريط على كل نصف');
  assert.strictEqual((areaStripPath(110, 137, 326, 'half').match(/M /g) || []).length, 1,
    'نصف دائرة: شريط واحد');
  assert.strictEqual(areaChordLinePath(0, 326, 'half'), 'M 20 20 L 980 20',
    'خط بداية عند السنتر هو القطر بطول الوتر الكامل');
  assert.ok(areaChordLinePath(326, 326, 'half').startsWith('M 500 500'),
    'خط عند الطرف ينكمش لنقطة الوتر صفر');
  /* الشريط المكبّر وخطوط الجرر عند تباعد ≥3px */
  const zoom = areaZoomStripGeometry(r, 3, 180);
  assert.deepStrictEqual(zoom.plantedRangeM, [110, 137]);
  assert.strictEqual(zoom.startM, 110);
  assert.ok(zoom.spacingPx >= 3 && zoom.furrowsVisible, 'جرر المكبّر ظاهرة عند ≥3px');
  assert.ok(zoom.furrows.every((f, i) => i === 0 || (f.x2 - f.x1) < (zoom.furrows[i - 1].x2 - zoom.furrows[i - 1].x1)),
    'خطوط جرر المكبّر تقصر ناحية الطرف');
  const zoomTight = areaZoomStripGeometry(
    areaCalc({ lengths: [2000], ridgeWidthM: 0.5, planted: [10] }), 1, 180);
  assert.ok(zoomTight.spacingPx < 3 && !zoomTight.furrowsVisible, 'جرر المكبّر مخفية تحت 3px');
  /* بنية وتفاعل وإتاحة وطباعة */
  for (const id of ['areaCircleChart','areaCircleSvg','areaCircleStrips','areaCircleStarts',
      'areaPlantingDirection','areaZoomStrip','areaZoomSvg','areaCircleCard',
      'areaCircleAltTable','areaNominalCompare'])
    assert.ok(html.includes('id="' + id + '"'), 'area.html فيه ' + id);
  assert.ok(!html.includes('areaCircleRings') && !ajs.includes('areaCircleRings') &&
    !html.includes('حلقات بنسبة') && html.includes('شرايط مستقيمة'),
    'الحلقات اتشالت واتبدلت بشرايط مستقيمة');
  assert.ok(html.includes('id="areaCircleSvg" viewBox="0 0 1000 520"') &&
    ajs.includes("'0 0 1000 1000'") && ajs.includes("'0 0 1000 520'") &&
    html.includes('data-area-result="circleChart" checked'),
    'viewBox نصف دائرة 520 افتراضيًا والعجلة 1000 عند اختيارها');
  assert.ok(html.indexOf('id="areaPlantingDirection"') < html.indexOf('id="areaCircleSvg"'),
    'جملة جهة الزراعة فوق الرسم');
  assert.ok(html.includes('stroke="#E69F00"') && ajs.includes('AREA_CIRCLE_COLORS.start'),
    'خط بداية الزراعة برتقالي #E69F00 في الرسم والمفتاح والمكبّر');
  assert.ok(html.includes('<rect x="1" y="1" width="20" height="20" fill="#009E73"') &&
    html.includes('fill="#E6E8EB" stroke="#006B4F"') &&
    html.includes('<circle cx="11" cy="11" r="8" fill="#263238">'),
    'مربعات مفتاح الرسم SVG بخصائص fill/stroke لا خلفيات CSS');
  assert.ok(ajs.includes("sel || !circleSelected || !circleInteracted ? 1 : 0.35") &&
    ajs.includes("sel || !circleSelected || !circleInteracted ? 1 : 0.3") &&
    /src="area\.js\?v=[^"]+"/.test(html) &&
    html.includes('href="styles.css?v=20270101-devices-page-v2"') &&
    !html.includes('class="area-strip"'),
    'لا تفتيح قبل أول تفاعل، وكسر كاش، ولا رسم مثال ثابت بلا JS');
  assert.ok(ajs.includes('Math.abs(y - centerY)') && ajs.includes('getBoundingClientRect'),
    'اللمس يختار البرج بالموضع الرأسي');
  assert.ok(ajs.includes('buildAreaCircle') && ajs.includes("setAttribute('d'") &&
    ajs.includes('ArrowUp') && ajs.includes('ArrowDown') && ajs.includes("'Home'") &&
    ajs.includes("'End'") && ajs.includes("'Escape'") && ajs.includes('aria-label') &&
    ajs.includes("'text-anchor': 'start'") && ajs.includes("direction: 'rtl'"),
    'بناء مرة واحدة وتحديث خصائص وكيبورد وaria لكل شريط وanchor=start في RTL');
  assert.ok(css.includes('#areaCircleSvg{width:100%;max-width:640px;height:auto;aspect-ratio:1000/520;display:block}') &&
    css.includes('@media (max-width:640px)') &&
    css.includes('.area-circle-chart{padding-inline:8px}') &&
    css.includes('#areaCircleSvg{width:100%;max-width:none}') &&
    css.includes('#009E73') && css.includes('#006B4F') && css.includes('#E69F00') &&
    css.includes('prefers-reduced-motion') && css.includes('prefers-contrast') &&
    css.includes('forced-colors:active'),
    'رسم 640px ديسكتوب وعرض متاح كامل موبايل، وإتاحة حركة وتباين وألوان قسرية');
  assert.ok(css.includes('width:150mm;max-width:100%;height:auto;max-height:150mm') &&
    css.includes('body.area-page .area-nominal-compare,') &&
    css.includes('body.area-page .area-zoom-strip{display:none!important}') &&
    css.includes('.area-strip-label,') && css.includes('opacity:1!important') &&
    css.includes('body.area-page #areaCircleAltTable{position:static!important'),
    'طباعة A4: رسم 150مم + جدول تفصيلي، بلا تحكم ولا مكبّر ولا تفتيح');
  assert.ok(html.includes('<div class="sr-only area-circle-alt-wrap"><table id="areaCircleAltTable">') &&
    !html.includes('<table class="sr-only"') &&
    css.includes('.area-circle-alt-wrap{max-width:1px}') &&
    css.includes('body.area-page .area-circle-alt-wrap{position:static!important;width:auto;max-width:none'),
    'sr-only على غلاف div لا الجدول نفسه (الجدول يمدّ عرض الموبايل)، والغلاف يُفك في الطباعة');
  assert.ok(!css.includes('.area-circle-chart.is-full-wheel'),
    'لا تخطيط طولي خاص بالعجلة؛ التكبير 640 بس والتخطيط الحالي كما هو');
  assert.ok(html.indexOf('class="area-circle-wrap"') < html.indexOf('class="area-circle-details"') &&
    html.indexOf('class="area-circle-legend"') < html.indexOf('id="areaCircleMessage"') &&
    html.indexOf('id="areaCircleMessage"') < html.indexOf('id="areaZoomStrip"') &&
    html.indexOf('id="areaZoomStrip"') < html.indexOf('id="areaCircleCard"') &&
    html.indexOf('id="areaCircleCard"') < html.indexOf('id="areaCircleAltTable"'),
    'مفتاح ورسالة وشريط مكبّر وبطاقة تحت الرسم بترتيب الصفحة');
  assert.ok(css.includes('@media (max-width:899px){.area-nominal-compare{display:none}}'),
    'مقارنة اسمية ديسكتوب فقط');
  assert.ok(!html.includes('id="areaNominalCompare" checked'), 'مقارنة اسمية مقفولة افتراضيًا');
  assert.ok(html.indexOf('id="areaTotalTop"') < html.indexOf('١ — أطوال الأبراج') &&
    html.indexOf('فلتر النتيجة — من أول النتيجة لتحت') < html.indexOf('id="areaSideWarning"') &&
    html.indexOf('id="areaSideWarning"') < html.indexOf('id="areaCircleChart"') &&
    html.indexOf('id="areaCircleChart"') < html.indexOf('id="areaResult"'),
    'الإجمالي فوق قبل الأطوال وفلتر النتيجة قبل التنبيه والرسم');
  for (const id of ['areaShowAllDetails','areaHideAllDetails','areaFilterStatus','areaEquation','areaTips'])
    assert.ok(html.includes('id="' + id + '"'), 'فلتر التفاصيل فيه ' + id);
  assert.ok(html.includes('id="areaEquation" hidden') && html.includes('id="areaTips" hidden') &&
    html.includes('data-area-result="equation"') && html.includes('data-area-result="tips"'),
    'شرح المعادلة والنصائح قسمان في الفلتر مخفيان افتراضيًا');
  assert.ok(ajs.includes('updateAreaDetailFilter') && ajs.includes('setAllAreaDetails') &&
    ajs.includes("resultsVersion: 5") && ajs.includes("sayl-area-results-version") &&
    ajs.includes('top.hidden = false') &&
    ajs.includes("sideWarning.hidden = !list.includes('sideWarning')"),
    'فلتر من أول النتيجة يعرض المختار بس ويحفظ اختياره بإصدار 5');
  assert.ok(css.includes('.area-detail-filter{') &&
    css.includes('@media print{body.area-page .area-detail-filter{display:none!important}}'),
    'تنسيق الفلتر وإخفاؤه من الطباعة');
});

t('تصاميم فواني محفوظة بأسماء عربية: حفظ وتحميل وتسمية وحذف وتصدير ورابط', () => {
  const state = { units: 'imperial', Q: '١١٦٠', IDmm: '١٤٤٫٦٥', C: '١٥٠',
    dropM: '٠٫٦٥', endP: '١٢', endBasis: 'pipe', system: 'senninger_up3',
    family: 'senninger.super_spray', minSize: '٥', shape: '٠', autosys: true,
    metaDevice: 'رشاش ٧', metaProject: 'مشروع خاص', marks: '١٠٠:dual',
    spanBoxes: [
      { len: '٥٤٫٦', cnt: '٠', plugs: [], marks: '', unequal: false, distances: null, offset: '' },
      { len: '٥٤', cnt: '٢٧', plugs: [1, 2], marks: '1-3:plug, 5:pc', unequal: false, distances: null, offset: '١٫١' },
      { len: '٥٤', cnt: '٣٠', plugs: [], marks: '', unequal: true, distances: ['١٫٨', '١٫٨'], offset: '' }],
    views: ['summary', 'install'], results: ['sumLength', 'installSheet'] };
  let designs = upsertSavedDesign([], ' رشاش ٧ ', state,
    { id: 'rashash-7', updatedAt: '2026-12-30T00:00:00.000Z' });
  assert.strictEqual(designs.length, 1);
  assert.strictEqual(designs[0].name, 'رشاش ٧', 'الاسم العربي بالأرقام العربية محفوظ');
  assert.strictEqual(designs[0].state.Q, '1160', 'normalizer الاستيراد على التصميم');
  assert.strictEqual(designs[0].state.spanBoxes[0].cnt, 0, 'بحر صفر محفوظ');
  assert.strictEqual(designs[0].state.spanBoxes[1].marks, '1-3:plug, 5:pc', 'سدادات وعلامات محفوظة');
  assert.deepStrictEqual(designs[0].state.spanBoxes[1].plugs, [1, 2]);
  assert.strictEqual(designs[0].state.units, 'imperial', 'الوحدات محفوظة');
  /* محاكاة localStorage أوفلاين: JSON ذهاب وعودة بلا فقد */
  designs = sanitizeSavedDesigns(JSON.parse(JSON.stringify(designs)));
  assert.deepStrictEqual(designs[0].state.spanBoxes.map(b => [b.len, b.cnt]),
    [[54.6, 0], [54, 27], [54, 30]], 'كل البحور ترجع بعد التخزين المحلي');
  /* نفس الاسم تحديث لا تكرار، وإعادة تسمية وحذف */
  designs = upsertSavedDesign(designs, 'رشاش ٧', { ...state, Q: '١٠٠٠' });
  assert.strictEqual(designs.length, 1); assert.strictEqual(designs[0].state.Q, '1000');
  designs = upsertSavedDesign(designs, 'رشاش ٨', state, { id: 'rashash-8' });
  assert.strictEqual(renameSavedDesign(designs, 'rashash-8', 'رشاش ٧'), null, 'لا اسم مكرر');
  designs = renameSavedDesign(designs, 'rashash-8', 'جهاز الطرف');
  assert.ok(designs.some(d => d.name === 'جهاز الطرف'));
  designs = deleteSavedDesign(designs, 'rashash-8');
  assert.deepStrictEqual(designs.map(d => d.name), ['رشاش ٧']);
  /* رابط/تصدير: بلا مشروع افتراضيًا، وبالمشروع عند اختياره */
  const shared = savedDesignsForShare(designs, false);
  assert.ok(!('metaProject' in shared[0].state) && shared[0].state.metaDevice === 'رشاش ٧');
  assert.strictEqual(savedDesignsForShare(designs, true)[0].state.metaProject, 'مشروع خاص');
  const inState = sanitizeState({ Q: '١٠٠٠', savedDesigns: shared });
  assert.strictEqual(inState.savedDesigns[0].name, 'رشاش ٧', 'التصاميم داخل حالة الرابط');
  assert.ok(!('savedDesigns' in inState.savedDesigns[0].state), 'لا تداخل تصاميم داخل تصميم');
  /* استيراد يرجعها، ورابط زميل لا يكتب فوق نفس الاسم المحلي */
  const imported = mergeSavedDesigns([], JSON.parse(JSON.stringify(shared)));
  assert.strictEqual(imported[0].state.spanBoxes[0].cnt, 0);
  const preserved = mergeSavedDesigns(designs,
    [{ ...shared[0], state: { ...shared[0].state, Q: '900' } }], { preserveExisting: true });
  assert.strictEqual(preserved.length, 2);
  assert.ok(preserved.some(d => d.name === 'رشاش ٧ (من رابط)'));
  const html = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  for (const id of ['savedDesignsPanel', 'savedDesignName', 'saveDesign', 'savedDesignList', 'savedDesignMsg'])
    assert.ok(html.includes('id="' + id + '"'), 'واجهة تصاميم فيها ' + id);
  assert.ok(html.includes('رشاش ٧') && html.includes('تصدير JSON شامل يرجّع كل حاجة'));
  assert.ok(app.includes("DESIGNS_KEY = 'sayl-saved-designs-v1'") &&
    app.includes('localStorage.setItem(DESIGNS_KEY') &&
    app.includes("data-design-action") && app.includes("'تحميل'") &&
    app.includes("'إعادة تسمية'") && app.includes("'حذف'"), 'قائمة محلية بتحميل وتسمية وحذف');
  assert.ok(app.includes('buildFullExport()') && app.includes('mergeFullImport(payload)') &&
    app.includes('st.savedDesigns = savedDesignsForShare(savedDesigns, includeProject)'),
    'التصاميم في التصدير والاستيراد ونسخ الرابط');
  assert.ok(app.includes("else if (savedDesigns.length) st.savedDesigns"),
    'رابط الفني لا يحمل التصاميم المحفوظة');
});


t('ضغط قاعدة مدخل عند أول الخط يحكم الحساب: شقران 980 GPM وقاعدة ٣٥ psi', () => {
  const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ': ' + a + ' مقابل ' + b);
  const spans = [
    { len: 54.6, cnt: 31, plugs: Array.from({ length: 31 }, (_, i) => i + 1) },
    { len: 54.8, cnt: 31 }, { len: 54.8, cnt: 31 },
    { len: 48, cnt: 27 }, { len: 48, cnt: 27 }, { len: 47.6, cnt: 28 }];
  const input = { Q: 980, spans, IDmm: 150, C: 150, dropM: 1.2,
    baseP: '٣٥', endP: '', endBasis: 'nozzle', minSize: 6, shapePct: 20,
    systemId: 'senninger_up3', familyId: 'senninger.super_spray' };
  const r = design(input);
  assert.strictEqual(r.Pp, 35, 'القاعدة المدخلة هي ضغط أول الخط');
  assert.strictEqual(r.basePInput, 35, 'الأرقام العربية في ضغط القاعدة مقبولة');
  assert.strictEqual(r.pressureBasis, 'base');
  near(r.fric, 15.42, 0.01, 'احتكاك شقران بالميل الخطي بعد استبعاد البحر المسدد');
  near(r.endPipeDesign, 19.58, 0.01, 'نهاية أنبوب محسوبة = 35 − الاحتكاك');
  near(r.endNozzleDesign, 21.29, 0.01, 'فوهة أخيرة محسوبة بعد رأس الدروب');
  near(r.forward.pipeEnd, 19.58, 0.01, 'نهاية أنبوب أمامية بأقرب مقاس وبلا حد عدد');
  near(r.forward.pNozEnd, 21.29, 0.01, 'فوهة أخيرة أمامية بأقرب مقاس');
  near(r.forward.Q, 980.26, 0.01, 'مجموع الباقة الأمامي بأقرب مقاس وبلا حد عدد');
  const live = r.rows.filter(x => x.nFull != null);
  assert.strictEqual(live.length, 144);
  assert.strictEqual(live[0].nFull, 7, 'أول رشاش شغال بعد بحر مسدد كليًا كفارغ');
  assert.strictEqual(live[live.length - 1].nFull, 19, 'آخر مقاس بأقرب مقاس');
  near(r.avgFull, 13.59, 0.01, 'متوسط مقاس كامل بأقرب مقاس');
  assert.ok(r.rows.every(x => Math.abs(x.pPipe - (35 - x.cumFric)) < 1e-9),
    'ضغط كل مخرج = القاعدة − احتكاكه التراكمي');

  /* إصلاح 2 على شقران 35: أقرب افتراضيًا وحد العدد مقفول */
  assert.strictEqual(r.roundingMode, 'nearest', 'الافتراضي أقرب مقاس موجود');
  assert.strictEqual(r.cap14, null, 'حد العدد مقفول افتراضيًا');
  const old = design({ ...input, baseP: 35, roundingMode: 'up97', cap14: 14 });
  assert.strictEqual(roundNozzleSize(13.1, 'up97', 5), 13, 'الأصغر يعطي ≥97% فيبقى');
  assert.strictEqual(roundNozzleSize(13.4, 'up97', 5), 14, 'الأصغر دون 97% فيصعد');
  assert.strictEqual(roundNozzleSize(13.4, 'nearest', 5), 13, 'خيار أقرب');
  /* حد العدد عند تفعيله صراحة مع 97%: لفوق فقط وبالتسلسل */
  assert.deepStrictEqual(old.capAdjustedOutlets,
    [156, 157, 158, 159, 170, 171, 172],
    'شقران بالميل الخطي: أربعة #18 إلى #19 وثلاثة #19 إلى #20 بالتسلسل');
  assert.ok(old.rows.filter(x => [156, 157, 158, 159].includes(x.i))
    .every(x => x.capAdjusted && x.nFullBeforeCap === 18 && x.nFull === 19));
  assert.ok(old.rows.filter(x => [170, 171, 172].includes(x.i))
    .every(x => x.capAdjusted && x.nFullBeforeCap === 19 && x.nFull === 20));
  assert.strictEqual(old.counts[18], 14); assert.strictEqual(old.counts[19], 14);
  assert.strictEqual(old.counts[20], 6);
  assert.ok(Math.max(...Object.values(old.counts)) <= 14, 'لا مقاس فوق حد 14 عند تفعيله');
  assert.ok(!old.warnings.some(w => w.code === 'COUNT_OVER_14'));
  const noCap = design({ ...input, baseP: 35, roundingMode: 'up97', cap14: '' });
  assert.strictEqual(noCap.cap14, null, 'إفراغ خانة الحد يزيله');
  assert.strictEqual(noCap.counts[18], 18); assert.strictEqual(noCap.capAdjustedCount, 0);
  near(noCap.forward.Q, 1006.33, 0.01, 'شقران بلا حد: مجموع تقريب 97% وحده');
  near(noCap.radialUniformityPct, 94.00, 0.01, 'انتظام شعاعي شقران بلا حد');
  const cap12 = design({ ...input, baseP: 35, cap14: '١٢' });
  assert.strictEqual(cap12.cap14, 12, 'حد العدد يقبل أرقامًا عربية');
  assert.ok(Math.max(...Object.values(cap12.counts)) <= 12, 'تغيير الحد إلى 12 يوزع لفوق');
  assert.strictEqual(sanitizeState({ cap14: '١٢' }).cap14, '12');
  assert.strictEqual(sanitizeState({ cap14: '' }).cap14, '', 'إزالة الحد صريحة في الرابط/الحفظ');
  assert.strictEqual(sanitizeState({}).cap14, undefined, 'غياب الحد في حالة أقدم ليس إزالة');
  assert.strictEqual(sanitizeState({ cap14: '0' }).cap14, undefined, 'حد غير صالح يعود للافتراضي');
  assert.ok(validateInputs({ Q: 980, IDmm: 150, C: 150, dropM: 1.2, baseP: 35, cap14: '0' }).cap14,
    'حد صفر مرفوض في الواجهة');
  const capCsv = toCSV(old);
  assert.ok(capCsv.includes('size_before_cap,cap_adjusted') &&
    /^156,.*19,18,yes,/m.test(capCsv) && /^170,.*20,19,yes,/m.test(capCsv),
    'CSV يعلّم المنقول ومقاسه قبل الحد');
  assert.ok(Math.abs(live[0].b0 - 54.6) < 1e-9, 'حلقة أول شغال تبدأ بعد البحر المسدد');
  near(live[0].qReq, 1.70, 0.01, 'مطلوب أول شغال بلا مساحة البحر المسدد');
  near(r.irrigatedAreaM2 / 10000, 28.83, 0.01, 'مساحة مروية شقران');
  near(r.totalAreaM2 / 10000, 29.76, 0.01, 'مساحة كلية شقران');
  near(r.unirrigatedAreaM2 / 10000, 0.94, 0.01, 'مساحة البحر المسدد غير المروية');
  const srShaqran = spanReport(r);
  assert.strictEqual(srShaqran[0].dry, true);
  assert.strictEqual(srShaqran[0].irrigatedAreaHa, 0);
  assert.strictEqual(srShaqran[0].avgRateMmH, null);
  near(r.radialUniformityPct, 92.57, 0.01, 'انتظام شعاعي شقران بأقرب مقاس وبلا حد');
  near(r.requiredDeviation.meanAbsPct, 3.56, 0.01, 'متوسط انحراف عن المطلوب بأقرب مقاس');
  assert.ok(live.every(x => Math.abs(x.deviationPct -
    (x.qActual / x.qReq - 1) * 100) < 1e-9), 'انحراف كل مخرج عن المطلوب');
  assert.strictEqual(r.frictionSegments.length, r.rows.length, 'قطعة احتكاك لكل مخرج');
  near(r.frictionSegments.reduce((a, x) => a + x.lossPsi, 0), r.fric, 1e-9,
    'مجموع احتكاك القطع التصميمي');
  near(r.frictionSegments.reduce((a, x) => a + x.actualLossPsi, 0), r.forward.frictionPsi, 1e-9,
    'مجموع احتكاك القطع الفعلي');
  const nearest = design({ ...input, baseP: 35, roundingMode: 'nearest', cap14: 14 });
  near(nearest.forward.Q, 985.44, 0.01, 'شقران بخيار أقرب وحد 14 لفوق');
  assert.strictEqual(nearest.rows.filter(x => x.nFull).at(-1).nFull, 20);
  const nearestNoCap = design({ ...input, baseP: 35, roundingMode: 'nearest', cap14: '' });
  near(nearestNoCap.forward.Q, 980.26, 0.01, 'شقران بخيار أقرب وإزالة حد العدد');
  assert.strictEqual(nearestNoCap.rows.filter(x => x.nFull).at(-1).nFull, 19);
  assert.strictEqual(sanitizeState({ roundingMode: 'nearest' }).roundingMode, 'nearest',
    'خيار التقريب في الحفظ والرابط');
  /* قيمة نهاية قديمة لا تغيّر شيئًا ما دامت القاعدة مكتوبة */
  const withOldEnd = design({ ...input, baseP: 35, endP: 11.995 });
  assert.strictEqual(withOldEnd.Pp, 35);
  near(withOldEnd.forward.Q, r.forward.Q, 1e-9, 'ضغط نهاية قديم لا يحكم مع القاعدة');
  assert.deepStrictEqual(validateInputs({ Q: 980, IDmm: 150, C: 150, dropM: 1.2,
    baseP: '٣٥', endP: '', endBasis: 'nozzle' }), {}, 'لا اشتراط ضغط نهاية مع القاعدة');
  assert.throws(() => design({ ...input, baseP: 10 }), /لا يكفي بعد فاقد الاحتكاك/);
  /* حفظ ورابط وتصدير: الحالة تحمل baseP وتتطبع أرقامه العربية */
  const state = sanitizeState({ units: 'imperial', Q: '٩٨٠', baseP: '٣٥', endP: '', cap14: '١٤' });
  assert.strictEqual(state.baseP, '35', 'ضغط القاعدة في حالة الرابط/الحفظ');
  assert.strictEqual(state.cap14, '14', 'حد العدد في حالة الرابط/الحفظ');
  const saved = upsertSavedDesign([], 'شقران', { units: 'imperial', Q: '٩٨٠', baseP: '٣٥', cap14: '' });
  assert.strictEqual(saved[0].state.baseP, '35', 'ضغط القاعدة في التصميم المحفوظ');
  assert.strictEqual(saved[0].state.cap14, '', 'إزالة حد العدد في التصميم المحفوظ');
  assert.strictEqual(savedDesignsForShare(saved, false)[0].state.baseP, '35',
    'ضغط القاعدة في نسخ الرابط');
  const html = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  const report = fs.readFileSync(path.join(__dirname, '..', 'report.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(html.includes('id="baseP"') && html.includes('الضغط عند أول الخط (بار، اختياري)') &&
    html.includes('data-number="decimal"'), 'خانة قاعدة نصية تقبل العربية');
  assert.ok(report.includes('id="baseP"') && report.includes('id="err-baseP"'),
    'صفحة التقرير تحمل ضغط القاعدة');
  assert.ok(html.includes('id="cap14"') && html.includes('placeholder="مقفول"') &&
    html.includes('حد عدد القطع لكل مقاس') && html.includes('مقفول افتراضيًا؛ اكتب رقمًا لتفعيله') &&
    report.includes('id="cap14"') && report.includes('id="err-cap14"'),
    'خانة حد عدد مقفولة افتراضيًا في الشيت والتقرير');
  assert.ok(app.includes('cap-adjusted') && app.includes('منقول لحد') &&
    app.includes("'roundingMode', 'cap14'"), 'تعليم المنقول وحفظ الحد في الحالة');
  assert.ok(app.includes("'baseP', 'endP', 'filterCleanLoss', 'filterDirtyLoss', 'endBasis'") &&
    app.includes('baseP: inputBasePsi()') && app.includes('inputBasePsi') &&
    app.includes('الضغط المدخل عند أول الخط'),
    'حفظ وتبديل وحدات وملخص لضغط القاعدة');
  const print = neoPrintHTML(old, { units: 'imperial', IDmm: 150, C: 150,
    systemId: 'senninger_up3', version: 1 });
  assert.ok(print.includes('الضغط المدخل عند أول الخط') &&
    print.includes('35.00') && print.includes('psi') && print.includes('ضغط فوهة آخر مخرج الفعلي') &&
    print.includes('الهيدروليكا لكل برج') && print.includes('احتكاك تراكمي حتى آخر مخرج البحر') &&
    !print.includes('احتكاك كل قطعة أنبوب بين مخرجين') && print.includes('انتظام التوزيع الشعاعي النظري') && !print.includes('CUh —') &&
    print.includes('المساحة المروية / الكلية / غير المروية') &&
    print.includes('ضغط أنبوب عند المخرج/ضغط رشاش') && print.includes('حد عدد القطع لكل مقاس') &&
    (print.match(/cap-adjusted/g) || []).length === 7 && print.includes('منقول لحد 14: كان #18') &&
    print.includes('منقول لحد 14: كان #19'),
    'التقرير الافتراضي جدول أبراج بلا جدول قطع، ويوضح القاعدة ونهاية الفوهة');
  const printSeg = neoPrintHTML(old, { units: 'imperial', IDmm: 150, C: 150,
    systemId: 'senninger_up3', version: 1, includeFrictionSegments: true });
  assert.ok(printSeg.includes('احتكاك كل قطعة أنبوب بين مخرجين') &&
    (printSeg.match(/neo-friction-chunk/g) || []).length >= 7,
    'جدول القطع اختياري ويظهر عند تفعيله (175 صفًا على دفعات)');
  /* تمرير علم جدول القطع لنداء التقرير نفسه، لا لقائمة المواد */
  const matCall = app.slice(app.indexOf('const mat = materialsList(r,'), app.indexOf("const neo = $('neoPrint')"));
  const neoCall = app.slice(app.indexOf('neo.innerHTML = neoPrintHTML(r,'), app.indexOf('saveState();', app.indexOf('neo.innerHTML = neoPrintHTML(r,')));
  assert.ok(neoCall.includes("includeFrictionSegments: !!($('printFrictionSegments')") &&
    !matCall.includes('includeFrictionSegments'),
    'includeFrictionSegments يصل neoPrintHTML لا materialsList');
  /* رابط/حفظ شقران القديم بلا خانة قاعدة: تحذير محسوب لا مدخل */
  const oldShaqran = design({ ...input, Q: 979.999, baseP: '', endP: 11.995 });
  assert.strictEqual(oldShaqran.basePInput, null);
  near(oldShaqran.Pp, 25.71, 0.01, 'قاعدة شقران القديم محسوبة من ضغط النهاية');
  const oldPrint = neoPrintHTML(oldShaqran, { units: 'imperial', IDmm: 150, C: 150,
    systemId: 'senninger_up3', version: 1, includeFrictionSegments: true });
  assert.ok(oldPrint.includes('تحذير الضغط عند أول الخط') &&
    oldPrint.includes('خانة الضغط عند أول الخط فارغة') &&
    oldPrint.includes('المقاسات مبنية على قيمة محسوبة للضغط عند أول الخط') &&
    oldPrint.includes('وليس على ضغط مدخل حقيقي عند أول الخط') &&
    oldPrint.includes('الضغط عند أول الخط محسوب (غير مدخل)') &&
    oldPrint.includes('احتكاك كل قطعة أنبوب بين مخرجين'),
    'تحذير القاعدة المحسوبة وجدول القطع في تقرير شقران القديم');
  assert.ok(!print.includes('calculated-base-warning'),
    'لا تحذير قاعدة محسوبة عند إدخال 35 psi');
  assert.ok((app.match(/calculated-base-warning/g) || []).length >= 3 &&
    app.includes('تحذير: خانة الضغط عند أول الخط فارغة'),
    'تحذير القاعدة المحسوبة على النتائج وسطر الأساس والتقرير');
  assert.ok(html.includes('id="printFrictionSegments"') &&
    !/id="printFrictionSegments"[^>]*checked/.test(html) &&
    report.includes('id="printFrictionSegments"'),
    'خانة جدول القطع غير مفعّلة افتراضيًا في الحاسبة والتقرير');
  /* كارت المساحة المروية ظاهر افتراضيًا حتى مع اختيارات رابط/حفظ أقدم */
  assert.ok(DEFAULT_RESULTS.includes('sumArea'), 'sumArea في النتائج الافتراضية');
  assert.ok(withDefaultResults(['sumDepth']).includes('sumArea'),
    'رابط شقران القديم (sumDepth بس) يظهر كارت المساحة');
  assert.ok(!withDefaultResults(['sumDepth'], true).includes('sumArea'),
    'إلغاء صريح مسجل يخفي الكارت');
  assert.strictEqual(sanitizeState({ results: ['sumDepth'], sumAreaOptOut: true }).sumAreaOptOut, true,
    'علامة الإلغاء الصريح في الحفظ والرابط');
});

t('ترتيب عدد الفواني بالمقاس تصاعديًا والسدادات آخرًا: شقران 35', () => {
  const spans = [
    { len: 54.6, cnt: 31, plugs: Array.from({ length: 31 }, (_, i) => i + 1) },
    { len: 54.8, cnt: 31 }, { len: 54.8, cnt: 31 },
    { len: 48, cnt: 27 }, { len: 48, cnt: 27 }, { len: 47.6, cnt: 28 }];
  const r = design({ Q: 980, spans, IDmm: 150, C: 150, dropM: 1.2, baseP: 35,
    endP: '', endBasis: 'nozzle', minSize: 6, shapePct: 20,
    systemId: 'senninger_up3', familyId: 'senninger.super_spray' });
  const mat = materialsList(r, { systemId: 'senninger_up3' });
  assert.deepStrictEqual(mat.nozzles.map(x => x.size),
    [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
    'قائمة المواد على الشاشة/الجزئية تصاعديًا رقميًا');
  assert.strictEqual(mat.plugs, 31);
  const print = neoPrintHTML(r, { units: 'imperial', IDmm: 150, C: 150,
    systemId: 'senninger_up3', version: 1 });
  for (const title of ['عدد الفواني بالمقاس', 'الفواني بالمقاس']) {
    const tblHtml = print.slice(print.indexOf('>' + title + '</th>'));
    const body = tblHtml.slice(tblHtml.indexOf('<tbody>'), tblHtml.indexOf('</tbody>'));
    const labels = [...body.matchAll(/<tr><td>(#[0-9]+|سدادات)<\/td>/g)].map(m => m[1]);
    assert.deepStrictEqual(labels,
      ['#7', '#8', '#9', '#10', '#11', '#12', '#13', '#14', '#15', '#16', '#17',
       '#18', '#19', 'سدادات'],
      'التقرير الكامل: ' + title + ' متسلسل تصاعدي والسدادات آخر صف');
    assert.ok(body.includes('<tr><td>سدادات</td><td>—</td><td><b>31</b></td></tr>'),
      'عدد السدادات 31 في آخر ' + title);
  }
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const matStart = app.indexOf("$('materials').innerHTML");
  const matHtml = app.slice(matStart, app.indexOf("const neo = $('neoPrint')", matStart));
  assert.ok(matHtml.indexOf('mat.nozzles.map') < matHtml.indexOf('إجمالي طول الدروبات') &&
    matHtml.indexOf('إجمالي طول الدروبات') < matHtml.indexOf('>سدادات</td>'),
    'مواد الشاشة والطباعة الجزئية: مقاسات مرتبة والسدادات آخر صف');
});


t('أنصاف مقاسات SENNPAQ مطفأة افتراضيًا وتدخل الحفظ والرابط والعدد والطباعة', () => {
  const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ': ' + a + ' مقابل ' + b);
  assert.strictEqual(roundNozzleSize(7.35, 'up97', 5), 8, 'بلا أنصاف يبقى كاملًا');
  assert.strictEqual(roundNozzleSize(7.35, 'up97', 5, true, 'senninger_up3'), 7.5, 'أنصاف Senninger بخطوة 0.5');
  assert.strictEqual(roundNozzleSize(13.4, 'up97', 5, true, 'senninger_up3'), 13.5, '97% على خطوة النصف');
  assert.strictEqual(roundNozzleSize(13.4, 'nearest', 5, true, 'senninger_up3'), 13.5, 'أقرب نصف Senninger');
  assert.strictEqual(roundNozzleSize(20.42, 'up97', 5, true, 'senninger_up3'), 20.5, 'حتى #20.5');
  assert.strictEqual(roundNozzleSize(9.5, 'nearest', 9, true, 'nelson_3tn_3nv'), 10,
    'لا أنصاف Nelson حتى لو فُعّلت الخانة');
  /* معاملات كل مقاس SENNPAQ II: q=K(n)·√P، أنصاف باستيفاء K/n² داخل 5–25 */
  assert.deepStrictEqual(UP3_SIZE_K, { 4: 0.1112, 5: 0.1752, 6: 0.2527, 7: 0.3452, 8: 0.452, 9: 0.5734,
    10: 0.7085, 11: 0.8596, 12: 1.0243, 13: 1.2033, 14: 1.398, 15: 1.6051,
    16: 1.8277, 17: 2.0641, 18: 2.3145, 19: 2.5774, 20: 2.8534, 21: 3.1412,
    22: 3.4409, 23: 3.7532, 24: 4.0729, 25: 4.4102 }, 'جدول معاملات #4–25: #4 و#5 من كتالوج Senninger المتري ديسمبر 2026 ص6 و#6–25 SENNPAQ II');
  for (const [n, K] of Object.entries(UP3_SIZE_K))
    assert.strictEqual(nozzleCoeff('senninger_up3', +n), K, 'معامل #' + n);
  assert.deepStrictEqual(UP3_HALF_K, { 4.5: 0.1416, 5.5: 0.2121, 6.5: 0.2975,
    7.5: 0.3970, 8.5: 0.5115, 9.5: 0.6401, 10.5: 0.7828, 11.5: 0.9401,
    12.5: 1.1124, 13.5: 1.2990, 14.5: 1.5003, 15.5: 1.7151, 16.5: 1.9451 },
    'أنصاف #4.5–16.5 بمعاملات كتالوج Senninger المتري ديسمبر 2026 ص6 بالظبط');
  for (const [n, K] of Object.entries(UP3_HALF_K))
    assert.strictEqual(nozzleCoeff('senninger_up3', +n), K, 'معامل نصف #' + n);
  near(nozzleCoeff('senninger_up3', 20.5),
    ((2.8534 / 400 + 3.1412 / 441) / 2) * 20.5 ** 2, 1e-12, 'نصف #20.5 باستيفاء K/n²');
  near(nozzleCoeff('senninger_up3', 5), 0.1752, 1e-12, '#5 بمعامل جدول UP3 المنشور');
  assert.strictEqual(nozzleCoeff('senninger_up3', 5.5), 0.2121, '#5.5 بمعامل الكتالوج الصريح');
  assert.strictEqual(nozzleCoeff('senninger_up3', 4), 0.1112, '#4 بمعامل الكتالوج الصريح');
  near(nozzleCoeff('senninger_up3', 3.5), 0.0071 * 3.5 ** 2, 1e-12, 'دون #4 غير مكمل: 0.0071·n²');
  near(nozzleCoeff('senninger_up3', 26), 0.0071 * 676, 1e-12, 'خارج المدى أعلى: 0.0071·n²');
  near(continuousNozzleSize('senninger_up3', 2.3145 * 4, 16), 18, 1e-9,
    'عكس التحجيم بمعامل #18 نفسه');
  near(nozzleCoeff('nelson_3tn_3nv', 18), NELSON_SIZE_K[18], 1e-12, 'Nelson بجدولها لا معامل عام');
  const spans = [54.5, 54.5, 54.5, 47.8, 47.8, 47.8]
    .map((len, i) => ({ len, cnt: [0, 31, 31, 27, 27, 28][i] }));
  const input = { Q: 980, spans, IDmm: 144.65, C: 150, dropM: 2.1,
    baseP: 32.3, endP: '', endBasis: 'pipe', minSize: 5, shapePct: 0,
    roundingMode: 'up97', cap14: 14,
    systemId: 'senninger_up3', familyId: 'senninger.super_spray' };
  const off = design(input);
  assert.strictEqual(off.allowHalfSizes, false, 'مطفأة افتراضيًا');
  assert.strictEqual(off.sizeStep, 1);
  assert.ok(off.rows.every(x => Number.isInteger(x.nFull)), 'الافتراضي كامل بلا أنصاف');
  near(off.forward.Q, 1010.61, 0.01, 'SENNPAQ بلا أنصاف: مجموع أمامي');
  const r = design({ ...input, allowHalfSizes: true });
  assert.strictEqual(r.allowHalfSizes, true); assert.strictEqual(r.sizeStep, 0.5);
  assert.strictEqual(r.L.toFixed(1), '306.9'); assert.strictEqual(r.sprinklerCount, 144);
  near(r.fric, 17.71, 0.01, 'احتكاك SENNPAQ');
  near(r.endPipeDesign, 14.59, 0.01, 'نهاية أنبوب من قاعدة 32.3');
  near(r.endNozzleDesign, 17.58, 0.01, 'فوهة أخيرة بعد دروب 2.1');
  near(r.forward.Q, 983.27, 0.01, 'SENNPAQ بأنصاف: مجموع أمامي');
  near(r.forwardDiffPct, 0.33, 0.01, 'فرق أمامي بأنصاف');
  near(r.avgFull, 14.30, 0.01, 'متوسط مقاس بأنصاف');
  near(r.radialUniformityPct, 98.27, 0.01, 'انتظام شعاعي بأنصاف');
  const live = r.rows.filter(x => x.nFull != null);
  assert.strictEqual(live[0].span, 2); assert.strictEqual(live[0].nFull, 7.5);
  assert.strictEqual(live[live.length - 1].nFull, 19.5);
  assert.ok(live.every(x => Number.isInteger(x.nFull * 2)), 'كل المقاسات على خطوة 0.5');
  assert.deepStrictEqual(Object.entries(r.counts).sort((a, b) => +a[0] - +b[0])
    .map(([n, c]) => [+n, c]),
    [[7.5,2],[8,5],[8.5,4],[9,4],[9.5,5],[10,5],[10.5,5],[11,5],[11.5,5],
     [12,5],[12.5,5],[13,6],[13.5,5],[14,5],[14.5,6],[15,6],[15.5,6],[16,7],
     [16.5,6],[17,7],[17.5,7],[18,13],[18.5,9],[19,9],[19.5,2]],
    'عدد SENNPAQ بأنصاف مرتب رقميًا');
  const mat = materialsList(r, { systemId: 'senninger_up3' });
  assert.deepStrictEqual(mat.nozzles.map(x => x.size),
    [7.5,8,8.5,9,9.5,10,10.5,11,11.5,12,12.5,13,13.5,14,14.5,15,15.5,16,16.5,17,17.5,18,18.5,19,19.5],
    'قائمة المواد تحمل الأنصاف مرتبة');
  const csv = toCSV(r);
  assert.ok(csv.includes('\n7.5,2\n') && csv.includes('\n19.5,2'),
    'CSV يحمل عدد الأنصاف');
  const print = neoPrintHTML(r, { units: 'imperial', IDmm: 144.65, C: 150,
    systemId: 'senninger_up3', version: 1 });
  assert.ok(print.includes('أنصاف مقاسات مفعّلة بخطوات 0.5') &&
    print.includes('<td>#7.5</td>') && print.includes('<td>#19.5</td>') &&
    print.includes('<b>#7.5</b>') && print.includes('<b>#19.5</b>') &&
    print.includes('معامل كل مقاس') && print.includes('SENNPAQ II'),
    'التقرير المطبوع يوضح الأنصاف ومعامل كل مقاس في العدد والمخارج');
  /* حد العدد مع الأنصاف: النقلة للمجاور +0.5 لا +1 */
  const capped = design({ ...input, allowHalfSizes: true, cap14: 5 });
  assert.ok(Math.max(...Object.values(capped.counts)) <= 5, 'حد 5 مع الأنصاف');
  assert.ok(capped.capMoves.length > 0 &&
    capped.capMoves.every(m => Math.abs(m.to - m.from - 0.5) < 1e-9),
    'نقلات حد العدد بخطوة نصف');
  /* حفظ ورابط وتصدير/استيراد عبر sanitizeState نفسه */
  assert.strictEqual(sanitizeState({ allowHalfSizes: true }).allowHalfSizes, true);
  assert.strictEqual(sanitizeState({ allowHalfSizes: false }).allowHalfSizes, false);
  assert.strictEqual(sanitizeState({}).allowHalfSizes, undefined,
    'غيابها في حالة أقدم يعني مطفأة عند التطبيق');
  const saved = upsertSavedDesign([], 'SENNPAQ',
    { units: 'imperial', Q: '980', baseP: '32.3', allowHalfSizes: true });
  assert.strictEqual(saved[0].state.allowHalfSizes, true, 'في التصميم المحفوظ');
  assert.strictEqual(savedDesignsForShare(saved, false)[0].state.allowHalfSizes, true,
    'في نسخ الرابط');
  const imported = mergeSavedDesigns([], JSON.parse(JSON.stringify(saved)));
  assert.strictEqual(imported[0].state.allowHalfSizes, true, 'في الاستيراد');
  const html = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  const report = fs.readFileSync(path.join(__dirname, '..', 'report.html'), 'utf8');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(html.includes('id="allowHalfSizes" type="checkbox"') &&
    !/id="allowHalfSizes"[^>]*checked/.test(html) &&
    html.includes('أنصاف المقاسات') && html.includes('#7.5'),
    'خانة أنصاف مطفأة افتراضيًا في الحاسبة');
  assert.ok(report.includes('id="allowHalfSizes" type="checkbox"'),
    'صفحة التقرير تحمل الخانة');
  assert.ok(app.includes("allowHalfSizes: !!($('allowHalfSizes')") &&
    app.includes("$('allowHalfSizes').checked = !!st.allowHalfSizes") &&
    app.includes('allowHalfSizes: !!($(\'allowHalfSizes\') && $(\'allowHalfSizes\').checked)'),
    'جمع وتطبيق وحساب الأنصاف في الحالة');
});

t('جدول تصرف كل شركة/عائلة بمصدره وطبعته، بلا خلط، والتقريبي موسوم', () => {
  const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ': ' + a + ' مقابل ' + b);
  assert.strictEqual(FLOW_TABLES.senninger_up3.brand, 'Senninger');
  assert.deepStrictEqual(FLOW_TABLES.senninger_up3.range, [4, 25]);
  assert.strictEqual(FLOW_TABLES.nelson_3tn_3nv.edition, 'طبعة 6/23');
  assert.deepStrictEqual(FLOW_TABLES.nelson_3tn_3nv.range, [9, 50]);
  assert.ok(FLOW_TABLES.komet_rapid_fit.edition.includes('بلا رقم طبعة'));
  assert.deepStrictEqual(FLOW_TABLES.komet_rapid_fit.range, [8, 52]);
  assert.strictEqual(nozzleCoeff('nelson_3tn_3nv', 24), 0.998);
  assert.strictEqual(nozzleCoeff('komet_rapid_fit', 24), 1.0356);
  assert.notStrictEqual(nozzleCoeff('nelson_3tn_3nv', 24),
    nozzleCoeff('komet_rapid_fit', 24), 'نفس الرقم بمعامل شركته لا معامل غيرها');
  near(nozzleCoeff('nelson_3tn_3nv', 24) * Math.sqrt(15), 3.86, 0.01,
    'Nelson #24 عند 15 psi من جدول 6/23');
  near(nozzleCoeff('komet_rapid_fit', 24) * Math.sqrt(15), 4.01, 0.01,
    'Komet #24 عند 15 psi من جدولها الحي');
  assert.strictEqual(nozzleCoeff('nelson_3tn_3nv', 24, 'raintek.rvn'), 0.9966,
    'RVN من عمود 15 psi في كتالوج RainTek لا من Nelson');
  assert.strictEqual(flowBasisFor('nelson_3tn_3nv', 'raintek.rvn').brand, 'RainTek');
  assert.ok(flowBasisFor('nelson_3tn_3nv', 'raintek.rvn').source.includes('raintekglobal'));
  near(continuousNozzleSize('komet_rapid_fit', KOMET_SIZE_K[24] * 4, 16), 24, 1e-9,
    'عكس تحجيم Komet بجدولها');
  assert.ok(flowCoeffApproximate('senninger_up3', 3.5) &&
    flowCoeffApproximate('nelson_3tn_3nv', 8) &&
    flowCoeffApproximate('komet_rapid_fit', 53), 'خارج مدى الجدول تقريبي');
  assert.ok(!flowCoeffApproximate('nelson_3tn_3nv', 24) &&
    !flowCoeffApproximate('komet_rapid_fit', 24), 'داخل الجدول غير تقريبي');
  const spans = Array.from({ length: 6 }, () => ({ len: 50, cnt: 25 }));
  const nelson = design({ Q: 1000, spans, IDmm: 150, C: 150, dropM: 1.8,
    endP: 15, endBasis: 'pipe', minSize: 10, systemId: 'nelson_3tn_3nv',
    familyId: 'nelson.d3000' });
  assert.strictEqual(nelson.flowBasis.brand, 'Nelson');
  assert.ok(nelson.system.kBasis.includes('طبعة 6/23'));
  assert.ok(!nelson.warnings.some(w => w.code === 'FLOW_COEFF_APPROXIMATE'));
  const komet = design({ Q: 1000, spans, IDmm: 150, C: 150, dropM: 1.8,
    endP: 15, endBasis: 'pipe', minSize: 10, systemId: 'komet_rapid_fit',
    familyId: 'komet.kpt' });
  assert.strictEqual(komet.flowBasis.brand, 'Komet');
  assert.ok(komet.warnings.some(w => w.code === 'FLOW_TABLE_SOURCE_CONFLICT'),
    'مقاسات Komet المتعارضة موسومة');
  const kpwBasis = flowBasisFor('komet_rapid_fit', 'komet.kpw');
  assert.strictEqual(kpwBasis.coefficients, null);
  assert.ok(kpwBasis.approximate && kpwBasis.text.includes('لا يأخذ معامل Rapid Fit'));
  assert.ok(Math.abs(nozzleCoeff('komet_rapid_fit', 24, 'komet.kpw') -
    29.84 * 0.95 / 128 ** 2 * 24 ** 2) < 1e-12,
    'KPW بمعادلة عامة تقريبية لا معامل Rapid Fit');
  const noTable = FAMILIES.filter(f => f.flowBasis && f.flowBasis.kind === 'none');
  assert.deepStrictEqual([...new Set(noTable.map(f => f.brand))].sort(),
    ['Alwasail', 'Komet', 'RainTek', 'Senninger'],
    'شركات/عائلات بلا جدول مستقل موسومة في البيانات');
  assert.ok(noTable.every(f => f.flowBasis.text.includes('تقريبية موسومة')));
  const famHtml = fs.readFileSync(path.join(__dirname, '..', 'families.html'), 'utf8');
  assert.ok(famHtml.includes('أساس التصرف') && famHtml.includes('flowBasis.edition'),
    'صفحة العائلات تعرض أساس التصرف والطبعة');
  const print = neoPrintHTML(nelson, { units: 'imperial', IDmm: 150, C: 150,
    systemId: 'nelson_3tn_3nv', version: 1 });
  assert.ok(print.includes('جدول Nelson 3TN/3NV الرسمي طبعة 6/23'),
    'التقرير يطبع جدول العائلة وطبعته');
});

t('PWA: manifest وأيقونات maskable وSW بلا fetch ووحدة المساحات في المتقدمة', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const man = JSON.parse(read('manifest.webmanifest'));
  assert.strictEqual(man.name, 'سَيل — أدوات البيفوت');
  assert.strictEqual(man.short_name, 'سَيل');
  assert.strictEqual(man.start_url, './'); assert.strictEqual(man.scope, './');
  assert.strictEqual(man.display, 'standalone');
  assert.strictEqual(man.background_color, '#F6F1E7');
  assert.strictEqual(man.theme_color, '#146C7E');
  const dims = f => { const b = fs.readFileSync(path.join(__dirname, '..', f));
    return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  for (const [f, s] of [['icon-192.png',192],['icon-512.png',512],
      ['icon-maskable-192.png',192],['icon-maskable-512.png',512],['apple-touch-icon.png',180]])
    assert.deepStrictEqual(dims(f), [s, s], f + ' أبعادها ' + s);
  assert.ok(man.icons.some(i => i.purpose === 'any' && i.sizes === '512x512'));
  assert.ok(man.icons.some(i => i.purpose === 'maskable' && i.sizes === '512x512'));
  const pages = ['index.html','sheet.html','speed.html','area.html','guide.html',
    'assumptions.html','families.html','report.html','about.html'];
  for (const f of pages) {
    const h = read(f);
    assert.ok(h.includes('rel="manifest" href="manifest.webmanifest"'), f + ' manifest');
    assert.ok(h.includes('name="theme-color" content="#146C7E"'), f + ' theme-color');
    assert.ok(h.includes('rel="apple-touch-icon" sizes="180x180"'), f + ' apple 180');
    assert.ok(h.includes('<script src="pwa.js"></script>'), f + ' تسجيل SW');
  }
  const sw = read('sw.js');
  assert.ok(sw.includes("const CACHE = 'sayl-pwa-v7'") && sw.includes("'./help.html'") && sw.includes('skipWaiting') &&
    sw.includes('clients.claim') && sw.includes('cache.addAll'), 'SW كاش إصدار وتفعيل فوري');
  assert.ok(!sw.includes("addEventListener('fetch'"), 'SW بلا معالج fetch');
  assert.ok(read('pwa.js').includes("serviceWorker.register('sw.js')"), 'pwa.js يسجل sw.js');
  const area = read('area.html');
  assert.strictEqual((area.match(/id="areaUnit"/g) || []).length, 1, 'وحدة العرض مرة واحدة');
  assert.ok(area.indexOf('area-advanced') < area.indexOf('id="areaUnit"') &&
    area.indexOf('id="areaUnit"') < area.indexOf('id="towerCount"'),
    'وحدة عرض المساحات داخل الإعدادات المتقدمة');
});

t('مدى عائلة منشور وحراس أمامي وعائلة افتراضية ومدى غير معروف', () => {
  const pc = design({ ...base, familyId: 'senninger.iwob2_pc', minSize: 5 });
  assert.strictEqual(pc.effectiveMinSize, 7, 'حد العائلة الأدنى يرفع minSize المدخل');
  assert.ok(pc.rows.every(x => x.nFull == null || (x.nFull >= 7 && x.nFull <= 25)),
    'لا مقاس خارج الموجود #7–#25');
  assert.throws(() => design({ ...base, familyId: 'senninger.ldn_mini', minSize: 4 }),
    /توقف الحساب: التصرف المطلوب.*لا يتحقق داخل مدى العائلة/,
    'مطلوب فوق أكبر مقاس منشور يوقف برسالة عربية');
  assert.throws(() => design({ ...base, minSize: 27 }),
    /أصغر مقاس بداية #27 أكبر من أكبر مقاس موجود/,
    'minSize فوق مدى العائلة يوقف');
  const d3000 = design({ ...base, systemId: 'nelson_3tn_3nv',
    familyId: 'nelson.d3000', minSize: 6, allowHalfSizes: true });
  assert.deepStrictEqual(d3000.selectableRange, [9, 50], 'D3000 يبدأ من أول جدوله #9 لا #6');
  assert.strictEqual(d3000.effectiveMinSize, 9);
  assert.strictEqual(d3000.allowHalfSizes, false, 'أنصاف Nelson ممنوعة في المحرك');
  assert.ok(d3000.rows.every(x => Number.isInteger(x.nFull) && x.nFull >= 9 && x.nFull <= 50),
    'D3000 كامل فقط داخل #9–50 بلا 9.5–41.5');
  assert.strictEqual(d3000.roundingMode, 'nearest');
  assert.strictEqual(d3000.cap14, null);
  const unknown = design({ ...base, systemId: 'nelson_3tn_3nv',
    familyId: 'nelson.d3000', minSize: 10 });
  assert.ok(unknown.warnings.some(w => w.code === 'FAMILY_SIZE_RANGE_UNKNOWN' &&
    /المدى غير معروف|مدى مقاسات عائلة/.test(w.text) && /غير متحققة/.test(w.text)),
    'nozzle null يحسب بتحذير عربي مدى غير معروف ومقاسات غير متحققة');
  assert.strictEqual(design({ ...base, familyId: null }).familyId,
    'senninger.super_spray', 'design بلا familyId يأخذ افتراضية النظام');
  assert.strictEqual(design({ ...base, systemId: 'nelson_3tn_3nv',
    familyId: null, minSize: 10 }).familyId, 'nelson.d3000');
  assert.strictEqual(design({ ...base, systemId: 'komet_rapid_fit',
    familyId: null, minSize: 10 }).familyId, 'komet.kpt');
  assert.throws(() => design({ ...base, familyId: 'senninger.ldn_double', minSize: 15 }),
    /أصغر مقاس منشور لعائلة Senninger LDN Double.*#15.*أكبر من المطلوب عند 81 مخرجًا.*المقاسات الموجودة #15–#25.*لا يتحقق داخل مدى العائلة.*تصرف الباقة الأمامي.*30\.25%/,
    'LDN Double: أصغر مقاس منشور أكبر من المطلوب يوقف برسالة مدى عائلة لا أمامي فقط');
  assert.throws(() => design({ ...base, familyId: 'senninger.ldn_triple', minSize: 20 }),
    /أصغر مقاس منشور لعائلة Senninger LDN Triple.*#20.*أكبر من المطلوب عند 135 مخرجًا.*المقاسات الموجودة #20–#25.*لا يتحقق داخل مدى العائلة.*تصرف الباقة الأمامي.*69\.35%/,
    'LDN Triple: أصغر مقاس منشور أكبر من المطلوب يوقف برسالة مدى عائلة لا أمامي فقط');
  assert.throws(() => design({ ...base, Q: 300, IDmm: 120,
    familyId: 'senninger.ldn_double', minSize: 15 }),
    /أصغر مقاس منشور لعائلة Senninger LDN Double.*لا يتحقق داخل مدى العائلة.*ضغط نهاية الأنبوب 4\.77 psi/,
    'تجاوز الباقة بسبب أصغر مقاس منشور يسمي مدى العائلة مع الرقم الأمامي');
  assert.throws(() => design({ ...base, minSize: 25 }),
    /الحساب الأمامي غير صالح.*أكثر من 15%/,
    'اختلاف تصرف أمامي أكثر من 15% لغير سبب أصغر مقاس عائلة يبقى برسالة أمامي');
  assert.throws(() => design({ ...base, Q: 1500, IDmm: 100 }),
    /أكبر مقاس منشور لعائلة Senninger Super Spray UP3 هو #25.*المقاسات الموجودة #4–#25/,
    'مطلوب فوق أكبر مقاس في الجدول يوقف ولا يستنتج #26');
  assert.ok(FAMILIES.filter(f => f.brand === 'RainTek' && f.id !== 'raintek.rvn')
    .every(f => f.system === null), 'لا خريطة RainTek raintek_3tn_up3');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const fams = fs.readFileSync(path.join(__dirname, '..', 'families.js'), 'utf8');
  assert.ok(!app.includes('raintek_3tn_up3') && !fams.includes('raintek_3tn_up3'));
  assert.ok(app.includes('كتالوج Senninger Pivot Irrigation Products (متري) ديسمبر 2026 ص6') &&
    fams.includes('senninger-pivot-irrigation-products-metric.pdf') &&
    !app.includes('جدول SENNPAQ II كما حدده محمد') &&
    !fams.includes('جدول SENNPAQ II كما حدده محمد'));
  const shaqSpans = [
    { len: 54.6, cnt: 31, plugs: Array.from({ length: 31 }, (_, i) => i + 1) },
    { len: 54.8, cnt: 31 }, { len: 54.8, cnt: 31 },
    { len: 48, cnt: 27 }, { len: 48, cnt: 27 }, { len: 47.6, cnt: 28 }];
  const shaq35 = design({ Q: 980, spans: shaqSpans, IDmm: 150, C: 150, dropM: 1.2,
    baseP: 35, endP: '', endBasis: 'nozzle', minSize: 6, shapePct: 20,
    systemId: 'senninger_up3', familyId: 'senninger.super_spray' });
  const live35 = shaq35.rows.filter(x => x.nFull != null);
  assert.strictEqual(live35.length, 144, 'شقران 144 مخرجًا شغالًا');
  assert.strictEqual(live35[0].nFull, 7, 'شقران أول مقاس #7');
  assert.strictEqual(roundNozzleSize(20.42, 'up97', 5, true, 'senninger_up3'), 20.5,
    'نصف المقاس #20.5 كما هو');
  const shaq20 = design({ Q: 980, spans: shaqSpans, IDmm: 150, C: 150, dropM: 1.2,
    endP: 11.995, endBasis: 'nozzle', minSize: 6, shapePct: 20,
    systemId: 'senninger_up3', familyId: 'senninger.super_spray' });
  assert.ok(Math.abs(shaq20.radialUniformityPct - 92.91) < 0.05, 'شقران انتظام شعاعي 92.91 بأقرب مقاس وبلا حد');
  assert.ok(Math.abs(shaq20.forward.Q - 978.33) < 0.05, 'شقران أمامي 978.33 بالافتراضيات الجديدة');
});

t('منسوب أرض بروفايل/انحدار ومنظم كل مخرج/بلا ومانع حالة span القديمة', () => {
  const flat = design({ ...base, baseP: 35, endP: '' });
  const flatExplicit = design({ ...base, baseP: 35, endP: '',
    elevationMode: 'profile', towerElevationsM: [0, 0, 0, 0, 0, 0],
    regulatorPosition: 'none' });
  assert.deepStrictEqual(flatExplicit.rows.map(x => x.nFull),
    flat.rows.map(x => x.nFull), 'بروفايل صفر = مستوٍ حرفيًا');
  assert.ok(Math.abs(flatExplicit.forward.Q - flat.forward.Q) < 1e-9);
  const slopeUp = design({ ...base, baseP: 35, endP: '',
    elevationMode: 'slope', slopePct: '٢' });
  assert.ok(Math.abs(slopeUp.towerElevationsM[5] - 6) < 1e-9, 'انحدار 2% سعة طرف 6 م على 300 م');
  assert.ok(Math.abs(slopeUp.rows[149].elevationAmplitudeM - 5.98) < 0.01);
  assert.ok(Math.abs(slopeUp.forward.pipeEnd - 20.176169830551657) < 1e-9,
    'ضغط طرف تمثيلي للفة لا اتجاه صعود واحد: ' + slopeUp.forward.pipeEnd);
  assert.ok(Math.abs(slopeUp.forward.Q - 1005.898435442796) < 1e-9,
    'تصرف تمثيلي للفة: ' + slopeUp.forward.Q);
  assert.ok(Math.abs(slopeUp.elevationRotation.worstFlow.Q - 926.7717669028078) < 1e-9 &&
    Math.abs(slopeUp.elevationRotation.bestFlow.Q - 1083.5667851732562) < 1e-9,
    'أسوأ/أفضل سمت بالأرقام');
  assert.ok(outputBlockers(slopeUp).some(w => w.code === 'ELEVATION_NO_REGULATOR_BLOCKED'),
    'غير المستوي بلا منظم مانع تنفيذي');
  assert.strictEqual(materialsList(slopeUp).nozzles.length, 0, 'لا شراء مع مانع المنسوب');
  assert.ok(toCSV(slopeUp, 'x').includes('ELEVATION_NO_REGULATOR_BLOCKED') &&
    !toCSV(slopeUp, 'x').includes('size_full'), 'CSV إشعار مانع فقط');
  assert.ok(neoPrintHTML(slopeUp, {}).includes('المخرجات محجوبة بمانع'), 'طباعة إشعار مانع فقط');
  const slopeDown = design({ ...base, baseP: 35, endP: '',
    elevationMode: 'slope', slopePct: -2 });
  assert.deepStrictEqual(slopeDown.rows.map(x => x.nFull), slopeUp.rows.map(x => x.nFull),
    'إشارة الانحدار اتجاه مرجعي فقط؛ المقاسات التمثيلية لا تتغير');
  assert.ok(Math.abs(slopeDown.forward.Q - slopeUp.forward.Q) < 1e-9);
  const profile = design({ ...base, baseP: 35, endP: '',
    elevationMode: 'profile', towerElevationsM: ['١', 2, 3, 4, '٤٫٥', 5] });
  assert.deepStrictEqual(profile.towerElevationsM, [1, 2, 3, 4, 4.5, 5],
    'سعات مناسيب عربية الأرقام تقبل');
  assert.ok(profile.warnings.some(w => w.code === 'ELEVATION_PROFILE' && /A\(r\)cosθ/.test(w.text)));
  assert.ok(outputBlockers(profile).some(w => w.code === 'ELEVATION_NO_REGULATOR_BLOCKED'));
  const slopeRegWorst = design({ ...base, baseP: 35, endP: '',
    elevationMode: 'slope', slopePct: 1,
    regulatorSetPsi: 15, regulatorPosition: 'outlet' });
  assert.ok(Math.abs(slopeRegWorst.regulator.minMarginPsi - (-1.0597095412542998)) < 1e-9 &&
    slopeRegWorst.regulator.starvedCount === 29,
    'هامش المنظم التصميمي عند أسوأ سمت: ' + slopeRegWorst.regulator.minMarginPsi);
  assert.ok(Math.abs(slopeRegWorst.elevationRotation.worstRegulator.minRegMarginPsi -
    (-0.9220870799142773)) < 1e-9 &&
    slopeRegWorst.elevationRotation.worstRegulator.starvedCount === 26,
    'فحص السمت الأمامي للجوع بالأرقام');
  const slopeRegOk = design({ ...base, baseP: 45, endP: '',
    elevationMode: 'slope', slopePct: 2,
    regulatorSetPsi: 15, regulatorPosition: 'outlet' });
  assert.ok(slopeRegOk.regulator.minMarginPsi > 0 &&
    !outputBlockers(slopeRegOk).some(w => w.code === 'ELEVATION_NO_REGULATOR_BLOCKED'),
    'منظم يجتاز أسوأ سمت فلا مانع منسوب');
  assert.throws(() => design({ ...base, elevationMode: 'profile',
    towerElevationsM: [1, 2] }), /منسوب كل برج لازم بعدد البحور/);
  const regOutlet = design({ ...base, baseP: 35, endP: '',
    regulatorSetPsi: 15, regulatorPosition: 'outlet' });
  assert.strictEqual(regOutlet.regulator.count, 150, 'منظم كل مخرج بعدد الرشاشات');
  assert.strictEqual(materialsList(regOutlet).regulators.count, 150);
  const regNone = design({ ...base, baseP: 35, endP: '',
    regulatorSetPsi: 15, regulatorPosition: 'none' });
  assert.strictEqual(regNone.regulator, null, 'بلا منظم يتجاهل الضبط');
  assert.deepStrictEqual(regNone.rows.map(x => x.nFull), flat.rows.map(x => x.nFull));
  /* حالة span القديمة: مانع صريح لا تحويل صامت، وتشخيص بلا منظم فقط */
  const legacy = design({ ...base, baseP: 35, endP: '',
    regulatorSetPsi: 15, regulatorPosition: 'span' });
  assert.strictEqual(legacy.legacySpanRegulator, true);
  assert.strictEqual(legacy.regulatorPosition, 'span', 'القيمة القديمة محفوظة للتعرف لا محولة');
  assert.strictEqual(legacy.regulator, null, 'لا نموذج منظم بحر ولا منظم مخرج صامت');
  assert.ok(outputBlockers(legacy).some(w => w.code === 'LEGACY_SPAN_REGULATOR_BLOCKED' &&
    /اختر صراحة/.test(w.text) && /أعد الحساب/.test(w.text)), 'مانع صريح يطلب الاختيار وإعادة الحساب');
  assert.deepStrictEqual(legacy.rows.map(x => x.nFull), flat.rows.map(x => x.nFull),
    'التشخيص بلا منظم موسوم ومحجوب، لا مقاسات تنفيذ');
  assert.strictEqual(materialsList(legacy).regulators.count, 0);
  assert.strictEqual(materialsList(legacy).nozzles.length, 0, 'لا شراء مع مانع الحالة القديمة');
  assert.ok(toCSV(legacy, 'x').includes('LEGACY_SPAN_REGULATOR_BLOCKED') &&
    !toCSV(legacy, 'x').includes('size_full'), 'CSV إشعار مانع فقط');
  assert.ok(neoPrintHTML(legacy, {}).includes('المخرجات محجوبة بمانع'), 'الطباعة إشعار مانع فقط');
  assert.ok(!('spanRegulators' in legacy) && legacy.spanHydraulics.length === 6);
  /* ج′: نفس ماكينة الأبراج الخمسة 5×54×30 i-Wob2 بمنظم كل مخرج 20 وخط45 */
  const five = { Q: 980, spans: Array.from({ length: 5 }, () => ({ len: 54, cnt: 30 })),
    IDmm: 144.65, C: 150, dropM: 2.1, endBasis: 'pipe', minSize: 6,
    roundingMode: 'nearest', systemId: 'senninger_up3', familyId: 'senninger.iwob2',
    regulatorSetPsi: 20, regulatorPosition: 'outlet' };
  const cPrime = design({ ...five, baseP: 45 });
  assert.ok(Math.abs(cPrime.forward.Q - 989.359457) < 1e-6,
    'ج′ خط45 أمامي ' + cPrime.forward.Q);
  assert.ok(Math.abs(cPrime.regulator.minMarginPsi - 8.12) < 0.01 &&
    cPrime.regulator.starvedCount === 0, 'ج′ أصغر هامش 8.12 ولا جائع');
  const cPrime2 = design({ ...five, baseP: 40,
    filterLossEnabled: true, filterCleanLossPsi: 2, filterDirtyLossPsi: 8 });
  assert.ok(Math.abs(cPrime2.forward.Q - 989.359457) < 1e-6, 'ج′′ خط40 نفس خط الأساس');
  assert.ok(Math.abs(cPrime2.regulator.minMarginPsi - 3.12) < 0.01 &&
    cPrime2.regulator.starvedCount === 0, 'ج′′ أصغر هامش أساس 3.12');
  assert.ok(cPrime2.filterLoss && cPrime2.filterLoss.worstMargin.marginPsi < 0 &&
    Math.abs(cPrime2.filterLoss.worstMargin.marginPsi - (-1.82)) < 0.05,
    'ج′′ فقد 2/8 يعبر حد الجوع: أسوأ هامش ' +
    (cPrime2.filterLoss && cPrime2.filterLoss.worstMargin.marginPsi));
  const state = sanitizeState({ elevationMode: 'slope', slopePct: '-٢٫٥',
    regulatorPosition: 'span', regSet: '15',
    spanBoxes: [{ len: 50, cnt: 25, plugs: [], marks: '', elev: '-١٫٥' }] });
  assert.strictEqual(state.slopePct, '-2.5');
  assert.strictEqual(state.regulatorPosition, 'span');
  assert.strictEqual(state.spanBoxes[0].elev, -1.5);
  const sheet = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  assert.ok(sheet.includes('id="elevationMode"') && sheet.includes('id="slopePct"') &&
    sheet.includes('id="regulatorPosition"') &&
    /app\.js\?v=[^"']*shaqran-compose/.test(sheet) && !sheet.includes('value="span"'));
});

t('UP3 يمتد إلى #4 والأنصاف الصريحة دون دخول عائلة حدها أعلى', () => {
  const spans = Array.from({ length: 6 }, () => ({ len: 50, cnt: 25 }));
  const base = { Q: 500, endP: 15, endBasis: 'pipe', spans, IDmm: 150, C: 150,
    dropM: 1.8, minSize: 4, shapePct: 0, roundingMode: 'nearest',
    systemId: 'senninger_up3', familyId: 'senninger.super_spray' };
  const whole = design(base);
  assert.deepStrictEqual(whole.selectableRange, [4, 25]);
  assert.strictEqual(whole.counts[4], 15, 'المخارج الداخلية تستخدم #4 بدل تكبيرها قسرًا');
  assert.strictEqual(whole.counts[5], 7);
  const half = design({ ...base, allowHalfSizes: true });
  assert.ok(half.counts[4] > 0 && half.counts['4.5'] > 0 && half.counts[5] > 0 && half.counts['5.5'] > 0, '#4 و#4.5 و#5 و#5.5 عند تفعيل الأنصاف');
  const iwob = design({ ...base, Q: 1000, familyId: 'senninger.iwob2' });
  assert.deepStrictEqual(iwob.selectableRange, [6, 25], 'i-Wob2 حدها المنشور #6 فلا يدخلها #5');
  const sheet = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  assert.ok(sheet.includes('id="minSize"') && sheet.includes('value="4"'));
});


t('خطأ إدخال الموبايل: حالة واحدة جنب احسب وفتح الخانة ولا عبارة بلا تحذير مع تحذير', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = read('sheet.html'), app = read('app.js'), css = read('styles.css');
  const mobile = html.split('id="mobileBar"')[1];
  assert.ok(mobile.indexOf('id="mobileStatus"') < mobile.indexOf('id="calcMobile"'),
    'الحالة قبل زر احسب الثابت في الشريط نفسه');
  assert.ok(!html.includes('mobileBlockers') && !app.includes('mobileBlockers'),
    'لا عدد موانع منفصل يناقض الخطأ أو التحذير');
  assert.ok(app.includes("return 'خطأ: بحر ' + (+spanField[2] + 1) + ' — ' + msg"),
    'خطأ البحر يسمي البحر والخانة في رسالته');
  assert.ok(app.includes('openSpan = spanIndex') && app.includes('renderSpanBoxes()') &&
    app.includes('parent.tagName === \'DETAILS\'') && app.includes('el.focus({ preventScroll: true })'),
    'الخانة الغلط تفتح بحرها وطياتها وتركز');
  assert.ok(css.includes('.mobile-status{flex:1 1 auto;min-width:0') &&
    !css.includes('body.sheet-page .action-bar{bottom:'),
    'الحالة تتمدد جنب احسب وشريط ثابت واحد بلا شريط إجراءات فوقه');
  assert.deepStrictEqual(resultStatus([], [], true), { kind: 'warn', text: 'تحذيرات: 1' },
    'تحذير الضغط المحسوب محسوب في الحالة');
  assert.deepStrictEqual(resultStatus([{ code: 'PIPE_VELOCITY_HIGH', text: 'x' }], [], false),
    { kind: 'warn', text: 'تحذيرات: 1' }, 'تحذير بلا مانع لا يظهر موانع صفر');
  assert.deepStrictEqual(resultStatus([], [{ code: 'X', text: 'x' }], true),
    { kind: 'blocking', text: 'موانع: 1' }, 'المانع له الأولوية في الحالة الواحدة');
  const calculatedOnly = design({ Q: 500, spans: Array.from({ length: 6 }, () => [50, 25]),
    IDmm: 150, C: 150, dropM: 1.8, endP: 15, endBasis: 'pipe', minSize: 4,
    systemId: 'senninger_up3', familyId: 'senninger.super_spray' });
  assert.deepStrictEqual(visibleWarnings(calculatedOnly.warnings).map(w => w.code),
    ['FORCED_MIN_SIZE'], 'المفروضة تحذير قائم لا يختفي');
  calculatedOnly.warnings = []; /* عزل تحذير الضغط المحسوب وحده لاختبار عبارة الطباعة */
  assert.ok(!neoPrintHTML(calculatedOnly, {}).includes('لا تحذيرات خطر فعلي'),
    'الطباعة لا تنفي التحذير مع تحذير الضغط المحسوب وحده');
});

t('هيكل الموبايل والتدفق: إدخال أولًا و3 أدوات ومساعدة ونتائج مرتبة', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const sheet = read('sheet.html'), speed = read('speed.html'), help = read('help.html'),
    app = read('app.js'), css = read('styles.css');
  for (const h of [sheet, speed, help]) {
    const top = h.split('class="topnav"')[1].split('</nav>')[0];
    assert.strictEqual((top.match(/<a href=/g) || []).length, 5, 'القائمة 3 أدوات + أجهزتي + مساعدة');
    for (const q of ['sheet.html', 'speed.html', 'area.html', 'devices.html', 'help.html'])
      assert.ok(top.includes('href="' + q + '"'), 'القائمة فيها ' + q);
  }
  for (const q of ['guide.html', 'families.html', 'assumptions.html', 'about.html'])
    assert.ok(help.includes('href="' + q + '"'), 'مساعدة داخلها ' + q);
  assert.ok(sheet.indexOf('id="inputsPanel"') < sheet.indexOf('id="savedDesignsPanel"') &&
    sheet.includes('id="savedDesignsPanel" hidden') &&
    sheet.split('id="actionMenu"')[1].includes('id="savedDesignsBtn"'),
    'تصاميم الفواني تحت المزيد لا قبل الإدخال');
  assert.ok(speed.includes('devices.js?v=20270101-devices-page-v1') &&
    !speed.includes('id="speedDevices"'), 'السرعة تقرأ ملف الجهاز المشترك لا حفظًا منفصلًا');
  const stages = ['الماكينة — البحور', 'المية والضغط', 'الرشاش والمنظم', 'id="calcMain"']
    .map(x => sheet.indexOf(x));
  assert.ok(stages.every((x, i) => x >= 0 && (!i || stages[i - 1] < x)),
    'تدفق ماكينة ثم مية وضغط ثم رشاش ثم احسب واحد في التدفق');
  const results = ['id="calcGate"', 'id="spanNozzlesSection"', 'id="materialsSection"',
    'id="installSection"', 'class="technical-head"', 'id="summary"']
    .map(x => sheet.indexOf(x));
  assert.ok(results.every((x, i) => x >= 0 && (!i || results[i - 1] < x)),
    'نتائج تحذيرات ثم فواني بحر ثم شراء ثم تركيب ثم تفاصيل');
  assert.ok(app.includes("id: 'spanNozzlesList'") && app.includes('فواني كل بحر محجوبة بمانع') &&
    app.includes('r.rows.filter(x => x.span === meta.span)'),
    'فواني كل بحر عرض من صفوف التركيب وتمنع مع المانع');
  assert.ok(app.includes("const landing = technicianMode ? $('installSection') : $('summary')"),
    'بعد احسب على الملخص');
  assert.ok(css.includes('.span-nozzle-seq{') && css.includes('.help-links{'));
});

t('مساحة موبايل وبلا أمثلة: إجمالي فوق ومزروع بعد الكتابة وزر مسمى', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const area = read('area.html'), ajs = read('area.js');
  assert.ok(!/id="len[1-6]"[^>]*value=/.test(area) && !area.includes('value="71.4"') &&
    !/id="towerCount"[^>]*value=/.test(area), 'خانات الجهاز فارغة بلا 56/54 أو اسمية جاهزة');
  assert.deepStrictEqual(AREA_DEFAULTS.lengths, []);
  assert.strictEqual(AREA_DEFAULTS.nominalFeddan, '');
  assert.strictEqual(AREA_DEFAULTS.towerCount, '');
  assert.ok(area.indexOf('id="areaTotalTop"') < area.indexOf('١ — أطوال الأبراج') &&
    area.includes('الإجمالي: لسه ما اتكتبش'), 'الإجمالي فوق وفاضي ليس صفرًا');
  assert.ok(ajs.includes('plantedWritten ? card') && ajs.includes('المزروع: لسه ما اتكتبش') &&
    ajs.includes('plantedWritten && has'), 'المزروع لا يظهر إلا بعد كتابته');
  assert.ok(area.includes('>أدوات وإدخال سريع وفلتر النتيجة</button>'), 'زر المزيد يسمي ما يفتحه');
  const ex = areaCalc({ lengths: [56, 54, 54, 54, 54, 54], planted: [30, 30, 15] });
  assert.strictEqual(ex.halfFeddan.toFixed(3), '39.747');
  assert.strictEqual(ex.plantedFeddan.toFixed(3), '20.318');
});

t('احسب واحد في التدفق وشريط حالة ثابت واحد على الموبايل', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = read('sheet.html'), app = read('app.js'), css = read('styles.css');
  assert.strictEqual((html.match(/>احسب<\/button>/g) || []).length, 2, 'احسب تدفق + احسب شريط حالة فقط');
  assert.ok(!html.includes('id="calc"') && html.includes('id="calcMain"') && html.includes('id="calcMobile"'));
  const mobile = html.split('id="mobileBar"')[1].split('</div>')[0];
  assert.strictEqual((mobile.match(/<button/g) || []).length, 1, 'زرار واحد في شريط الحالة');
  assert.ok(css.includes('.action-bar{position:relative') && !css.includes('.action-bar{position:fixed'));
  assert.ok(html.indexOf('id="calcMain"') < html.indexOf('class="action-bar"') &&
    html.indexOf('class="action-bar"') < html.indexOf('id="savedDesignsPanel"'), 'المزيد في التدفق بعد احسب');
  assert.ok(!app.includes("$('calc').addEventListener"));
});

t('فواني بلا أرقام مثال جاهزة: فتح فارغ وحفظ يستعيد ومثال صريح', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const html = read('sheet.html'), app = read('app.js');
  for (const id of ['Q','IDmm','C','dropM','baseP','endP','revH100'])
    assert.ok(!new RegExp('id="' + id + '"[^>]*\\svalue="[^"]+"').test(html), id + ' فارغ عند الفتح');
  assert.ok(html.includes('تصرف البير') && !html.includes('التصرف الثابت'));
  assert.ok(/<textarea id="spans"[^>]*><\/textarea>/.test(html), 'وصفة البحور فارغة');
  assert.ok(app.includes("let spanBoxes = Array.from({ length: 1 }, () => ({ len: '', cnt: ''") &&
    app.includes("spanBoxes.push({ len: '', cnt: ''"), 'بحر أول وإضافة بحر فارغان');
  assert.ok(!app.includes("$('Q').value = '1000'") && !app.includes("$('endP').value = '15'") &&
    !app.includes('fieldValue(\'revH100\') || 12'), 'لا ملء إمبراطوري أو زمن افتراضي');
  assert.ok(html.includes('id="fillExample"') && app.includes("$('fillExample').addEventListener('click'"),
    'المثال بفعل صريح فقط');
  assert.deepStrictEqual(sanitizeState({ Q:'', IDmm:'', C:'', dropM:'', baseP:'', endP:'', revH100:'',
    spanBoxes:[{len:'',cnt:''},{len:54,cnt:30}] }).spanBoxes.map(b => [b.len,b.cnt]),
    [['',''],[54,30]], 'حفظ فارغ وبحور فارغة تستعيد كما هي');
  assert.throws(() => design({ ...base, endP: '' }), /ضغط النهاية مطلوب/);
  assert.strictEqual(timingTable({ Q: 1000, L: 300 }).revHours100, null, 'لا زمن لفة افتراضي');
});

t('بند4: مخارج مفروضة على أصغر مقاس مبينة ومحذرة بلا تغيير افتراضي أو مقاس', () => {
  const r = design({ ...base, minSize: 5 });
  assert.strictEqual(r.effectiveMinSize, 5, 'الافتراضي/المختار #5 كما عبدالله، لا أدنى عائلة #4');
  assert.strictEqual(r.forcedMin.count, 11);
  assert.deepStrictEqual(r.forcedMin.outlets, [1,2,3,4,5,6,7,8,9,10,11]);
  assert.deepStrictEqual(r.forcedMin.spans, [1]);
  assert.strictEqual(r.forcedMin.reason, 'user');
  assert.strictEqual(r.forcedMin.familyMinSize, 4);
  assert.ok(Math.abs(r.forcedMin.requiredGpm - 5.3777777778) < 1e-9);
  assert.ok(Math.abs(r.forcedMin.deliveredGpm - 10.7235739875) < 1e-9);
  assert.ok(Math.abs(r.forward.Q - 1004.7502757910) < 1e-9, 'لا رقم أمامي اتحرك');
  assert.ok(Math.abs(r.avgFull - 13.7066666667) < 1e-9, 'لا متوسط مقاس اتحرك');
  assert.ok(r.rows.slice(0, 11).every(x => x.forcedMin && x.nFull === 5 &&
    x.forcedMinReason === 'user' && x.forcedMinSize === 5));
  const w = r.warnings.find(x => x.code === 'FORCED_MIN_SIZE');
  assert.ok(w && w.text.includes('11 مخرجًا مفروضًا على أصغر مقاس بداية المختار #5') &&
    w.text.includes('مخرج 11 (بحر 1') && w.text.includes('مطلوب') &&
    w.text.includes('مسلَّم') && w.text.includes('انحراف') &&
    w.text.includes('تحذير أول مخرج المنفصل'), 'تحذير كامل بالمواضع والأرقام');
  assert.ok(!r.warnings.some(x => x.code === 'FIRST_OUTLET_DEVIATION_HIGH'),
    'أول مخرج مفروض لا يطلق تحذيره المنفصل دون عتبة 0.2');
  assert.strictEqual(r.forcedMin.firstLiveForced, true);
  const both = design({ ...base, minSize: 4 });
  assert.strictEqual(both.forcedMin.count, 7);
  assert.strictEqual(both.forcedMin.reason, 'both');
  assert.ok(Math.abs(both.forward.Q - 1001.6113388674) < 1e-9);
  const family = design({ ...base, minSize: 3 });
  assert.strictEqual(family.effectiveMinSize, 4);
  assert.strictEqual(family.forcedMin.count, 7);
  assert.strictEqual(family.forcedMin.reason, 'family');
  assert.strictEqual(family.forward.Q, both.forward.Q, 'المختار دون العائلة لا يخفض الحد ولا يغير حسابًا');
  const csv = toCSV(r);
  assert.ok(csv.split('\n')[0].endsWith('forced_min_size,forced_min_reason,forced_min_effective_size'));
  assert.ok(csv.split('\n')[1].endsWith(',yes,user,5'), 'CSV يسمي أول مفروض وسببه');
  const print = neoPrintHTML(r, { units: 'imperial', systemId: 'senninger_up3' });
  assert.ok(print.includes('المخارج المفروضة على أصغر مقاس') &&
    print.includes('مفروض على #5') && print.includes('FORCED_MIN_SIZE') === false,
    'الطباعة تبين العدد والمواضع بلا كود داخلي');
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(app.includes("id: 'sumForcedMin'") &&
    app.includes('تفاصيل المخارج المفروضة على أصغر مقاس') &&
    app.includes("x.forcedMin ? ' مفروض على #'"), 'ملخص وتفاصيل وشيت تركيب');
  assert.strictEqual(warningTarget(w, r).outlet, 1);
});


t('بندا5 و7: توثيق أقرب مقاس ومساعد قطر صريح بلا افتراضي جهاز', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const assumptions = read('assumptions.html'), guide = read('guide.html'),
    readme = read('README.md'), sheet = read('sheet.html'), app = read('app.js');
  for (const doc of [assumptions, guide, readme]) {
    assert.ok(doc.includes('لأقرب مقاس موجود') &&
      doc.includes('لأعلى بحد تصرف 97%') && doc.includes('خيار صريح'),
      'التوثيق: أقرب افتراضي وup97 خيار صريح');
    assert.ok(!doc.includes('افتراضيًا كامل بلا أنصاف ولأعلى بحد تصرف 97%') &&
      !doc.includes('مع خيار أقرب'), 'لا توثيق يجعل 97% افتراضيًا');
    assert.ok(doc.includes('ID = OD − 2t'), 'صيغة مساعد القطر موثقة');
  }
  assert.deepStrictEqual(pipeInnerDiameterMm('١٦٠', '٦٫٥'),
    { outerMm: 160, wallMm: 6.5, innerMm: 147 }, 'ID=OD−2t بأرقام عربية');
  assert.strictEqual(pipeInnerDiameterMm(168.3, 10.3).innerMm, 147.7);
  assert.throws(() => pipeInnerDiameterMm('', 6.5), /القطر الخارجي.*مطلوب/);
  assert.throws(() => pipeInnerDiameterMm(160, ''), /سماكة جدار.*مطلوب/);
  assert.throws(() => pipeInnerDiameterMm(0, 6.5), /أكبر من صفر/);
  assert.throws(() => pipeInnerDiameterMm(160, 0), /أكبر من صفر/);
  assert.throws(() => pipeInnerDiameterMm(160, 80), /أكبر من صفر/);
  assert.throws(() => pipeInnerDiameterMm('160x', 6.5), /مش مقروء/);
  for (const id of ['IDmm', 'C', 'pipeOuterMm', 'pipeWallMm'])
    assert.ok(!new RegExp('id="' + id + '"[^>]*\\svalue="[^"]+"').test(sheet),
      id + ' فارغ بلا افتراضي 147/C150');
  assert.ok(sheet.includes('id="applyPipeIdHelper"') &&
    sheet.includes('احسب واملأ القطر الداخلي') &&
    sheet.includes('كتابة الخارجي والسماكة لا تغيّر القطر الداخلي ولا الحساب'),
    'المساعد اختياري والملء بزر صريح');
  assert.ok(app.includes("$('applyPipeIdHelper').addEventListener('click'") &&
    app.includes("['pipeOuterMm', 'pipeWallMm'].includes(el.id)"),
    'كتابة المساعد وحدها لا تحفظ ولا تعيد حسابًا ولا تعلّم النتائج قديمة');
  assert.ok(!app.includes("'pipeOuterMm', 'pipeWallMm',") &&
    !sheet.includes('value="147"'), 'المساعد ليس حقيقة جهاز محفوظة');
  const r = design(base);
  assert.strictEqual(r.roundingMode, 'nearest');
  assert.ok(Math.abs(r.forward.Q - 1004.7502757910) < 1e-9,
    'لا رقم حسابي اتحرك في بندي التوثيق والمساعد');
});

t('ملف جهاز مشترك: حقائق فقط وترحيل بلا فقد ولا رقم فواني يتحرك', () => {
  const dev = require('../devices.js');
  const profile = dev.sanitizeDeviceProfile({ id: 'pivot-7', name: 'جهاز ٧',
    spans: [{ lengthM: 54, outlets: 30, plugs: [1, 2], elevM: 0.5 },
      { lengthM: 54, outlets: 30, plugs: [] }],
    pipeIdMm: 147, pipeC: 150, lineStartPsi: 35, wellFlowM3h: 227.12470752,
    revKnownPct: 70, revKnownHours: 12, sprinklerFamily: 'senninger.super_spray',
    sprinklerSystem: 'senninger_up3', nominalAreaFeddan: 80, dropM: 0.65,
    ridgeWidthM: 1.8, regulator: { model: 'psr2', setPsi: 15, minGpm: 0.5, maxGpm: 15 },
    endP: 12, roundingMode: 'up97', allowHalfSizes: true, minSize: 5, cap14: 14,
    shape: 20, planted: [10, 10] });
  assert.strictEqual(profile.revH100, 8.4);
  assert.ok(profile.revSource.includes('70% = 12 ساعة'), 'مصدر زمن100% معروض');
  for (const k of ['endP','roundingMode','allowHalfSizes','minSize','cap14','shape','planted'])
    assert.ok(!(k in profile), k + ' إعداد تصميم/موسم لا يدخل الملف');
  assert.strictEqual(profile.dropM, 0.65);
  assert.strictEqual(profile.ridgeWidthM, 1.8);
  assert.strictEqual(profile.spans[0].elevM, 0.5);
  const area = dev.deviceComputedArea(profile);
  assert.ok(Math.abs(area.fullFeddan - Math.PI * 108 * 108 / 4200) < 1e-12);
  assert.strictEqual(profile.nominalAreaFeddan, 80, 'اسمية منفصلة عن محسوبة');
  assert.deepStrictEqual(dev.deviceMissing({ ...profile, pipeC: null, revH100: null }, 'sheet')
    .filter(x => x.includes('C')), ['معامل C'], 'الناقص مسمى');
  assert.ok(dev.deviceMissing({ ...profile, revKnownPct: null, revKnownHours: null, revH100: null }, 'speed')
    .some(x => x.includes('زمن لفة')), 'زمن السرعة الناقص مسمى وبلا افتراضي');
  const diff = dev.deviceDiff(profile, { pipeC: 140, wellFlowM3h: profile.wellFlowM3h });
  assert.deepStrictEqual(diff.map(x => x.label), ['معامل C'], 'اختلاف الأداة يبان ولا يغير الملف');
  assert.strictEqual(profile.pipeC, 150);
  const merged = dev.mergeDeviceRegistryImport(
    { devices: [{ id: 'a', name: 'قديم', pipeC: 150 }] },
    { registry: { devices: [{ id: 'a', name: 'قديم', pipeC: 140, dropM: 2 },
      { id: 'b', name: 'جديد' }] } });
  assert.strictEqual(merged.devices.length, 2, 'استيراد لا يحذف');
  assert.strictEqual(merged.devices[0].pipeC, 150, 'لا كتابة فوق قيمة المستخدم');
  assert.strictEqual(merged.devices[0].dropM, 2, 'خانة فارغة تتملى');
  const store = new Map(Object.entries({
    'sayl-saved-designs-v1': JSON.stringify([{ id: 'd1', name: 'سيناريو', state: {
      units: 'imperial', Q: 1000, IDmm: 150, C: 150, baseP: 35, endP: 15,
      dropM: 1.8, revH100: 8.4, family: 'senninger.super_spray',
      system: 'senninger_up3', roundingMode: 'nearest', minSize: 6,
      spanBoxes: [{ len: 50, cnt: 25, plugs: [1] }] } }]),
    'sayl-speed-devices-v1': JSON.stringify([{ id: 's1', name: 'سرعة قديم',
      knownPct: 70, knownHours: 12, flow: 1000, flowUnit: 'gpm', areaHa: 30 }]),
    'sayl-area-settings-v1': JSON.stringify({ lengths: ['54','54'],
      nominalFeddan: '80', ridgeWidth: '1.8', planted: ['10',''] })
  }));
  const storage = { getItem: k => store.get(k) || null,
    setItem: (k, v) => store.set(k, v) };
  const registry = dev.migrateLegacyDevices(storage);
  assert.ok(store.has('sayl-devices-backup-v1'), 'نسخة احتياطية قبل التحويل');
  assert.strictEqual(registry.schemaVersion, 1);
  assert.ok(registry.devices.length >= 3, 'ترحيل فواني وسرعة ومساحة');
  const migratedDesign = JSON.parse(store.get('sayl-saved-designs-v1'))[0];
  assert.ok(migratedDesign.deviceId, 'تصميم مرتبط بجهاز');
  assert.ok(!('spanBoxes' in migratedDesign.state) && !('Q' in migratedDesign.state),
    'حقائق الجهاز لا تنسخ في التصميم');
  assert.strictEqual(migratedDesign.state.endP, 15, 'ضغط الطرف يبقى إعداد تصميم');
  assert.strictEqual(migratedDesign.state.roundingMode, 'nearest');
  const speedProfile = registry.devices.find(d => d.name === 'سرعة قديم');
  assert.strictEqual(speedProfile.revH100, 8.4);
  assert.ok(speedProfile.revSource.includes('70%'));
  const areaProfile = registry.devices.find(d => d.name === 'جهاز المساحة المحفوظ');
  assert.strictEqual(areaProfile.ridgeWidthM, 1.8);
  assert.ok(!('planted' in areaProfile), 'مزروعة موسمية بره الملف');
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  for (const f of ['sheet.html','speed.html','area.html'])
    assert.ok(read(f).includes('devices.js?v=20270101-devices-page-v1'), f + ' ملف مشترك');
  assert.ok(read('devices.js').includes('أجهزتي') &&
    read('devices.js').includes('ملف الجهاز — إدخال وتعديل في مكان واحد') &&
    read('devices.js').includes('حدّث ملف الجهاز من الأداة') &&
    read('devices.js').includes('تصدير JSON شامل'));
  assert.ok(read('app.js').includes('SaylDeviceAdapters.sheet') &&
    read('speed.js').includes('SaylDeviceAdapters.speed') &&
    read('area.js').includes('SaylDeviceAdapters.area'));
  const r = design(base);
  assert.ok(Math.abs(r.forward.Q - 1004.7502757910) < 1e-9, 'رقم فواني ثابت حرفيًا');
  assert.ok(Math.abs(r.avgFull - 13.7066666667) < 1e-9, 'مقاسات ثابتة حرفيًا');
});

t('تصدير JSON واحد شامل واستيراد يدمج وترحيل إصدار قديم بكل الأنواع', () => {
  const dev = require('../devices.js');
  const makeStorage = entries => {
    const store = new Map(Object.entries(entries || {}));
    return { store, getItem: k => store.has(k) ? store.get(k) : null,
      setItem: (k, v) => store.set(k, String(v)) };
  };
  const source = makeStorage({
    'sayl-devices-v1': JSON.stringify({ schemaVersion: 1, selectedId: 'p1', devices: [
      { id: 'p1', name: 'جهاز شامل', spans: [{ lengthM: 54, outlets: 30, plugs: [1] }],
        pipeIdMm: 147, pipeC: 150, wellFlowM3h: 227.12470752,
        revKnownPct: 70, revKnownHours: 12 }] }),
    'sayl-saved-designs-v1': JSON.stringify([{ id: 'd1', name: 'تصميم شامل',
      deviceId: 'p1', state: { endP: '12', roundingMode: 'nearest' } }]),
    'sayl-speed-devices-v1': JSON.stringify([{ id: 's1', name: 'سرعة شامل',
      revHours100: 8.4, customPct: 65, flow: 1000, flowUnit: 'gpm', areaHa: 30,
      startTime: '06:00' }]),
    'sayl-area-settings-v1': JSON.stringify({ towerCount: '2', lengths: ['54','54'],
      planted: ['10','12'], plantedSide: 'tip', nominalFeddan: '80', ridgeWidth: '1.8',
      resultsVersion: 5, results: ['totalTop','plantedArea'] }),
    'pivot-nozzle-design-v2': JSON.stringify({ metaDevice: 'جهاز شامل', Q: '1000' }),
    'sayl-device-record-v1': JSON.stringify({ name: 'جهاز شامل', version: 3 }),
    'sayl-sheet-views-v1': JSON.stringify({ engineer: true }),
    'sayl-sheet-results-v1': JSON.stringify({ summary: true }),
    'sayl-sheet-sum-area-optout-v1': '1',
    'sayl-speed-results-v1': JSON.stringify({ speedTime: true }),
    'sayl-area-results-v1': JSON.stringify(['totalTop','plantedArea']),
    'sayl-area-results-version': '5',
    'sayl-theme': 'dark'
  });
  const payload = dev.buildSaylFullExport(source, '2027-01-01T00:00:00.000Z');
  assert.strictEqual(payload.kind, 'sayl-full-export');
  assert.strictEqual(payload.speedDevices[0].name, 'سرعة شامل', 'أجهزة السرعة في التصدير');
  assert.deepStrictEqual(payload.areaSettings.planted, ['10','12'],
    'إعدادات المساحة وطبقة الموسم في التصدير');
  assert.deepStrictEqual(payload.areaSeason.planted, ['10','12']);
  for (const field of ['registry','savedDesigns','speedDevices','areaSettings','sheetState',
      'deviceRecord','sheetViews','sheetResults','speedResults','areaResults','theme','storage'])
    assert.ok(field in payload, field + ' في الملف الشامل');

  const restored = makeStorage();
  dev.mergeSaylFullImport(restored, JSON.parse(JSON.stringify(payload)));
  assert.strictEqual(JSON.parse(restored.store.get('sayl-speed-devices-v1'))[0].customPct, 65);
  assert.deepStrictEqual(JSON.parse(restored.store.get('sayl-area-settings-v1')).planted,
    ['10','12'], 'ذهاب وعودة المساحة والموسم');
  assert.strictEqual(JSON.parse(restored.store.get('pivot-nozzle-design-v2')).Q, '1000');
  assert.strictEqual(restored.store.get('sayl-theme'), 'dark');
  assert.ok(restored.store.has('sayl-devices-backup-v1'), 'نسخة قبل الاستيراد');

  const conflict = makeStorage({
    'sayl-devices-v1': JSON.stringify({ schemaVersion: 1, selectedId: 'p1', devices: [
      { id: 'p1', name: 'جهاز شامل', pipeC: 140 }] }),
    'sayl-saved-designs-v1': JSON.stringify([{ id: 'd1', name: 'تصميم شامل',
      state: { endP: '15' } }]),
    'sayl-speed-devices-v1': JSON.stringify([{ id: 's1', name: 'سرعة شامل',
      revHours100: 9, customPct: 50 }]),
    'sayl-area-settings-v1': JSON.stringify({ lengths: ['50',''], planted: ['3',''],
      nominalFeddan: '70' }),
    'pivot-nozzle-design-v2': JSON.stringify({ Q: '900', metaDevice: '' })
  });
  dev.mergeSaylFullImport(conflict, payload);
  const conflictRegistry = JSON.parse(conflict.store.get('sayl-devices-v1'));
  assert.strictEqual(conflictRegistry.devices.find(d => d.id === 'p1').pipeC, 140,
    'دمج ملف الجهاز لا يستبدل قيمة موجودة');
  assert.strictEqual(conflictRegistry.devices.find(d => d.id === 'p1').wellFlowM3h,
    227.12470752, 'الناقص يتملى');
  const conflictDesigns = JSON.parse(conflict.store.get('sayl-saved-designs-v1'));
  assert.strictEqual(conflictDesigns.length, 2, 'تعارض تصميم يبقى نسخة إضافية');
  assert.strictEqual(conflictDesigns[0].state.endP, '15');
  const conflictSpeed = JSON.parse(conflict.store.get('sayl-speed-devices-v1'));
  assert.strictEqual(conflictSpeed.length, 2, 'تعارض جهاز سرعة يبقى نسخة إضافية');
  assert.strictEqual(conflictSpeed[0].revHours100, 9);
  const conflictArea = JSON.parse(conflict.store.get('sayl-area-settings-v1'));
  assert.deepStrictEqual(conflictArea.lengths, ['50','54'], 'مساحة تدمج خانة خانة');
  assert.deepStrictEqual(conflictArea.planted, ['3','12'], 'موسم يدمج خانة خانة');
  assert.strictEqual(conflictArea.nominalFeddan, '70');
  assert.strictEqual(JSON.parse(conflict.store.get('pivot-nozzle-design-v2')).Q, '900');

  const old = makeStorage({
    'sayl-devices-v1': JSON.stringify({ schemaVersion: 0, version: 0,
      selectedName: 'قديم شامل', profiles: [{ id: 'old1', deviceName: 'قديم شامل',
        towerLengths: [54, 54], outletsPerSpan: [30, 30], plugsPerSpan: [[1], []],
        IDmm: 147, C: 150, basePsi: 35, flowGpm: 1000, knownPct: 70, knownHours: 12,
        familyId: 'senninger.super_spray', nominalFeddan: 80, drop: 0.65,
        ridgeWidth: 1.8, regulatorModel: 'psr2', regulatorSetPsi: 15 }] }),
    'sayl-saved-designs-v1': JSON.stringify([{ id: 'od1', name: 'تصميم قديم',
      state: { units: 'imperial', Q: 900, IDmm: 144.65, C: 150, baseP: 32,
        endP: 12, dropM: 2.4, family: 'senninger.super_spray',
        spanBoxes: [{ len: 54, cnt: 30, plugs: [2] }] } }]),
    'sayl-speed-devices-v1': JSON.stringify([{ id: 'os1', name: 'سرعة قديمة شاملة',
      knownPct: 70, knownHours: 12, flow: 900, flowUnit: 'gpm', areaHa: 25 }]),
    'sayl-area-settings-v1': JSON.stringify({ towerLengths: ['54','54'],
      plantedRidges: ['7','8'], nominal: '75', ridgeWidth: '1.8' })
  });
  const migrated = dev.migrateLegacyDevices(old);
  assert.strictEqual(migrated.schemaVersion, 1);
  const oldProfile = migrated.devices.find(d => d.id === 'old1');
  assert.ok(oldProfile, 'سجل إصدار قديم اتحول ما اتخطاش');
  assert.strictEqual(oldProfile.spans[0].outlets, 30);
  assert.deepStrictEqual(oldProfile.spans[0].plugs, [1]);
  assert.strictEqual(oldProfile.pipeC, 150);
  assert.strictEqual(oldProfile.revH100, 8.4);
  assert.ok(migrated.devices.some(d => d.name === 'تصميم قديم'), 'تصميم قديم اترحل');
  assert.ok(migrated.devices.some(d => d.name === 'سرعة قديمة شاملة'), 'سرعة قديمة اترحلت');
  assert.ok(migrated.devices.some(d => d.name === 'جهاز المساحة المحفوظ'), 'مساحة قديمة اترحلت');
  assert.ok(old.store.has('sayl-speed-devices-v1') && old.store.has('sayl-area-settings-v1'),
    'مفاتيح الأنواع القديمة ما انحذفتش');
  const backup = JSON.parse(old.store.get('sayl-devices-backup-v1'));
  assert.ok(backup.data.speedDevices.length && backup.data.areaSettings.plantedRidges.length,
    'نسخة التحويل شاملة كل الأنواع');
  const r = design(base);
  assert.ok(Math.abs(r.forward.Q - 1004.7502757910) < 1e-9, 'لا رقم فواني اتحرك');
  assert.ok(Math.abs(r.avgFull - 13.7066666667) < 1e-9, 'لا مقاس اتحرك');
});


t('قفز موبايل وصف تركيب مضغوط: أقسام وبحر ومخرج بلا رقم يتحرك', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const sheet = read('sheet.html'), app = read('app.js'), css = read('styles.css');
  const order = ['id="calcGate"', 'class="result-jump"', 'id="spanNozzlesSection"',
    'id="materialsSection"', 'id="installSection"', 'class="technical-head"', 'id="summary"']
    .map(x => sheet.indexOf(x));
  assert.ok(order.every((x, i) => x >= 0 && (i === 0 || x > order[i - 1])),
    'ترتيب تحذيرات/قفز/فواني بحر/شراء/تركيب/تفاصيل محفوظ');
  for (const target of ['calcGate','spanNozzlesSection','materialsSection','installSection','summary'])
    assert.ok(sheet.includes('data-jump-target="' + target + '"'), 'قفز قسم ' + target);
  assert.ok(sheet.includes('id="installJump"') && sheet.includes('id="installJumpSpans"') &&
    sheet.includes('id="installJumpOutlet"') && sheet.includes('روح للمخرج'),
    'قفز بحر ومخرج داخل شيت التركيب');
  assert.ok(app.includes('function jumpToResult(view, targetId)') &&
    app.includes('function renderInstallJump(r, outputBlocked)') &&
    app.includes('data-install-span') && app.includes("'install-span-' + btn.dataset.installSpan") &&
    app.includes("jumpToResult('install', 'outlet-' + parsed.value)"),
    'القفز يظهر القسم المطلوب ويروح للبحر/المخرج');
  assert.ok(app.includes('id="install-span-${m.span}"') &&
    app.includes('id="install-span-${x.span}"') && app.includes('id="outlet-${x.i}"'),
    'مراسي بحور ومخارج ثابتة');
  assert.ok(css.includes('.result-jump{flex-wrap:nowrap;overflow-x:auto') &&
    css.includes('#sheet tbody tr{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr)') &&
    css.includes('#sheet tbody td.size{grid-column:1/-1') &&
    css.includes('@media print{.result-jump,.install-jump{display:none!important}}'),
    'شريط قفز أفقي وصف تركيب عمودين على الموبايل وبلا طباعة تحكم');
  const mobile = sheet.split('id="mobileBar"')[1].split('</div>')[0];
  assert.strictEqual((mobile.match(/<button/g) || []).length, 1, 'شريط حالة واحد بزرار واحد');
  const r = design(base);
  assert.ok(Math.abs(r.forward.Q - 1004.7502757910) < 1e-9, 'لا رقم فواني اتحرك');
  assert.ok(Math.abs(r.avgFull - 13.7066666667) < 1e-9, 'لا مقاس اتحرك');
});

t('بند32: متوسط شدة آخر رشاش على D×S لا دائرة الابتلال', () => {
  const r = design({ ...base, wettedDiameterM: 12, soilInfiltrationMmH: 10 });
  const si = r.speedIntensity;
  assert.strictEqual(si.lastSpacingM, 2);
  const expected = si.lastSprinklerQGpm * 0.22712470752 / (12 * 2) * 1000;
  assert.ok(Math.abs(si.lastIntensityMmH - expected) < 1e-6);
  const circle = si.lastSprinklerQGpm * 0.22712470752 / (Math.PI * 36) * 1000;
  assert.ok(Math.abs(si.lastIntensityMmH / circle - Math.PI * 12 / (4 * 2)) < 1e-6);
  assert.ok(Math.abs(13.74 * 0.22712470752 / (12 * 2) * 1000 - 130.03) < 0.01);
  assert.ok(Math.abs(13.74 * 0.22712470752 / (Math.PI * 36) * 1000 - 27.59) < 0.01);
  const w = r.warnings.find(x => x.code === 'APPLICATION_INTENSITY_HIGH');
  assert.ok(w && w.text.includes('متوسط شدة الإضافة أثناء مرور آخر رشاش') &&
    w.text.includes('تباعد فعلي 2.00 م') && !w.text.includes('دائرة ابتلال'));
  assert.ok(Math.abs(r.forward.Q - design(base).forward.Q) < 1e-12, 'لا تصرف اتحرك');
  assert.deepStrictEqual(r.rows.map(x => x.nFull), design(base).rows.map(x => x.nFull),
    'لا مقاس اتحرك');
});

t('تركيب تصميم+جهاز: الغائب لا يمسح والفراغ الصريح وحده يمسح', () => {
  const designState = sanitizeState({ units: 'imperial', endP: '11.995',
    sectorAngle: '360', pcAngle: '180', minSize: '6', shape: '20' });
  for (const id of ['Q','IDmm','C','dropM','baseP','revH100','regSet'])
    assert.strictEqual(designState[id], undefined, id + ' غائب في التصميم لا فراغ صريح');
  const deviceState = sanitizeState({ units: 'imperial', Q: '980', IDmm: '150',
    C: '150', dropM: '1.2' });
  for (const id of ['endP','sectorAngle','pcAngle','minSize','shape'])
    assert.strictEqual(deviceState[id], undefined, id + ' إعداد تصميم لا يمسحه الجهاز');
  assert.strictEqual(sanitizeState({ Q: '' }).Q, '', 'فراغ صريح يبقى مسحًا مقصودًا');
  const restored = { ...deviceState, ...designState };
  assert.deepStrictEqual(
    [restored.Q, restored.IDmm, restored.C, restored.dropM, restored.endP,
     restored.sectorAngle, restored.pcAngle, restored.minSize],
    ['980','150','150','1.2','11.995','360','180','6']);
  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  assert.ok(app.includes('حقائق موجودة فقط، فلا يمسح إعداد تصميم'));
  assert.ok(!app.includes("regulatorPosition: reg.model || reg.setPsi != null ? 'outlet' : 'none'"),
    'جهاز بلا منظم لا يفرض بلا منظم فوق إعداد التصميم');
  const shaq = design({ Q: 979.999, spans: [{len:54.6,cnt:31,plugs:Array.from({length:31},(_,i)=>i+1)},
      {len:54.8,cnt:31},{len:54.8,cnt:31},{len:48,cnt:27},{len:48,cnt:27},{len:47.6,cnt:28}],
    IDmm: 150, C: 150, dropM: 1.2, endP: 11.995, endBasis: 'nozzle',
    systemId: 'senninger_up3', familyId: 'senninger.super_spray', minSize: 6, shapePct: 20 });
  assert.ok(Math.abs(shaq.forward.Q - 978.332564) < 0.000001,
    'شقران مركب 978.332564 لا 981.5: ' + shaq.forward.Q);
});


t('شقران حي: deviceId يركب حقائق السجل مع إعدادات التصميم في الاتجاهين', () => {
  const dev = require('../devices.js');
  const profile = dev.sanitizeDeviceProfile({
    id: 'device-lbcxx4g1', name: 'شقران',
    spans: [
      { lengthM: 54.6, outlets: 31, plugs: Array.from({length:31},(_,i)=>i+1) },
      { lengthM: 54.8, outlets: 31 }, { lengthM: 54.8, outlets: 31 },
      { lengthM: 48, outlets: 27 }, { lengthM: 48, outlets: 27 },
      { lengthM: 47.6, outlets: 28 }],
    pipeIdMm: 150, pipeC: 150, dropM: 1.2,
    wellFlowM3h: 979.999 * 0.22712470752, revH100: 12,
    sprinklerFamily: 'senninger.super_spray', sprinklerSystem: 'senninger_up3'
  });
  assert.strictEqual(profile.id, 'device-lbcxx4g1');
  assert.strictEqual(profile.revH100, 12);
  const savedDesign = { id: 'design-shaqran', name: 'شقران', deviceId: 'device-lbcxx4g1',
    state: { units: 'imperial', Q: '', IDmm: '', C: '', dropM: '', revH100: '',
      endP: '11.995', endBasis: 'nozzle', sectorAngle: '360', pcAngle: '180',
      minSize: '6', shape: '20' } };
  const composed = composeSavedDesignState(savedDesign, profile);
  assert.deepStrictEqual(
    [composed.deviceId, composed.IDmm, composed.C, composed.dropM,
     composed.revH100, composed.endP, composed.sectorAngle, composed.pcAngle,
     composed.minSize],
    ['device-lbcxx4g1','150','150','1.2','12','11.995','360','180','6']);
  assert.ok(Math.abs(Number(composed.Q) - 979.999) < 1e-5, 'wellFlowM3h -> Q');
  assert.strictEqual(composed.spanBoxes.length, 6);
  assert.strictEqual(composed.spanBoxes[0].plugs.length, 31);
  const deviceOnly = deviceProfileSheetState(profile, 'imperial');
  assert.deepStrictEqual(
    [deviceOnly.IDmm, deviceOnly.C, deviceOnly.dropM, deviceOnly.revH100],
    ['150','150','1.2','12']);
  assert.strictEqual(deviceOnly.endP, undefined, 'اختيار الجهاز لا يمسح ضغط نهاية التصميم');
  const shaq = design({ Q: Number(composed.Q),
    spans: composed.spanBoxes.map(b => ({ len: b.len, cnt: b.cnt, plugs: b.plugs })),
    IDmm: Number(composed.IDmm), C: Number(composed.C), dropM: Number(composed.dropM),
    endP: Number(composed.endP), endBasis: composed.endBasis,
    systemId: composed.system, familyId: composed.family,
    minSize: Number(composed.minSize), shapePct: Number(composed.shape) });
  assert.ok(Math.abs(shaq.forward.Q - 978.332564) < 0.000002,
    'تركيب شقران 978.332564: ' + shaq.forward.Q);

  const store = new Map([
    ['sayl-devices-v1', JSON.stringify({ schemaVersion: 1,
      selectedId: 'device-lbcxx4g1', devices: [profile] })],
    ['sayl-saved-designs-v1', JSON.stringify([savedDesign])]
  ]);
  const storage = { getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => store.set(k, String(v)) };
  const migrated1 = dev.migrateLegacyDevices(storage);
  const migrated2 = dev.migrateLegacyDevices(storage);
  assert.strictEqual(migrated1.devices[0].id, 'device-lbcxx4g1');
  assert.strictEqual(migrated2.devices[0].id, 'device-lbcxx4g1');
  assert.strictEqual(JSON.parse(store.get('sayl-saved-designs-v1'))[0].deviceId,
    'device-lbcxx4g1');
  const imported = dev.mergeDeviceRegistryImport(migrated2,
    { devices: [{ ...profile, wellFlowM3h: 222.58 }] });
  assert.strictEqual(imported.devices[0].id, 'device-lbcxx4g1',
    'الاستيراد/الترحيل لا يغير المعرف');
  assert.strictEqual(dev.sanitizeDeviceProfile({ name: 'شقران' }).id,
    dev.sanitizeDeviceProfile({ name: 'شقران' }).id,
    'معرف غائب يشتق ثابتًا لا عشوائيًا كل قراءة');

  const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  const devices = fs.readFileSync(path.join(__dirname, '..', 'devices.js'), 'utf8');
  const sheet = fs.readFileSync(path.join(__dirname, '..', 'sheet.html'), 'utf8');
  const sw = fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8');
  assert.ok(app.includes('applyState(composeSavedDesignState(design, profile))'),
    'تحميل التصميم يركب الجهاز متزامنًا لا بحدث فقط');
  assert.ok(devices.includes('id="saylDeviceApply"') &&
    devices.includes('skipApply'), 'تطبيق صريح لنفس الجهاز وبلا إعادة مسح');
  assert.ok(sheet.includes('devices.js?v=20270101-devices-page-v1') &&
    sheet.includes('app.js?v=20270101-shaqran-compose-v2') &&
    sw.includes("sayl-pwa-v7"), 'نسخ كاش جديدة تتجاوز app.js القديم');
});

t('صفحة أجهزتي المستقلة: كروت ومحرر نفس الملف بلا أدوات حساب', () => {
  const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const page = read('devices.html');
  assert.ok(page.includes('<title>سَيل — أجهزتي</title>') &&
    page.includes('<h1>أجهزتي</h1>') &&
    page.includes('ملف الجهاز تحفظه هنا مرة واحدة، والفواني والسرعة والمساحة بيقروا منه نفس الحقائق؛ الحفظ بيضيف أو يعدّل الجهاز المفتوح بس، ومفيش جهاز بيتشال غير بطلبك.'));
  assert.ok(page.includes('id="deviceList"') && page.includes('مفيش أجهزة محفوظة لسه') &&
    page.includes('مستخدم في الأدوات دلوقتي') && page.includes('افتح للتعديل') &&
    page.includes('استخدمه في الأدوات') && page.includes('>احذف</button>'));
  for (const label of ['عدد البحور', 'إجمالي الطول (م)', 'المخارج',
      'المساحة المحسوبة (فدان)', 'القطر الداخلي (مم)', 'تصرف البير (م³/ساعة)', 'آخر تعديل'])
    assert.ok(page.includes(label), 'كارت الجهاز فيه ' + label);
  for (const id of ['saylDevName','saylDevSpans','saylDevPipeId','saylDevPipeC',
      'saylDevLineP','saylDevFlow','saylDevRevPct','saylDevRevHours','saylDevFamily',
      'saylFamilyList','saylDevNominalArea','saylDevDrop','saylDevRidge',
      'saylDevRegModel','saylDevRegSet','saylDevRegMin','saylDevRegMax'])
    assert.ok(page.includes('id="' + id + '"'), 'محرر أجهزتي فيه ' + id);
  assert.ok(page.indexOf('id="saylDevSpans"') < page.indexOf('id="devicePageComputedArea"') &&
    page.includes('محسوبة من الأطوال') && page.includes('الاسمية منفصلة'),
    'مساحة محسوبة من الأطوال تحت البحور والاسمية منفصلة');
  assert.ok(page.includes('devices.js?v=20270101-devices-page-v1') &&
    page.includes('families.js?v=20270101-devices-page-v1') &&
    page.includes('<script src="pwa.js"></script>'));
  for (const forbidden of ['id="inputsPanel"', 'id="speedCalc"', 'id="areaCalc"',
      'app.js', 'speed.js', 'area.js'])
    assert.ok(!page.includes(forbidden), 'صفحة أجهزتي بلا ' + forbidden);
  assert.ok(page.includes('SaylDevices.sanitizeDeviceProfile') &&
    page.includes('SaylDevices.parseDeviceSpansText') &&
    page.includes('SaylDevices.deviceSpansText') &&
    page.includes('SaylDevices.select(') &&
    page.includes('افتحه للتعديل من الكارت') &&
    page.includes('buildFullExport') && page.includes('mergeFullImport'),
    'حفظ واختيار وتصدير/استيراد بنفس دوال ملف الجهاز');
  assert.ok(!page.includes('registry.selectedId = profile.id'),
    'حفظ صفحة أجهزتي لا يغير الجهاز المستخدم');
  assert.ok(page.includes(
    "fillEditor(null);\n  render();\n  if (!window.SaylDevices.load().devices.length) $('devicePageEditor').open = true;"),
    'أول فتح بلا أجهزة يفتح فورم الجهاز، ووجود جهاز لا يفرض فتحه');
  const pages = ['index.html','sheet.html','speed.html','area.html','devices.html',
    'help.html','guide.html','assumptions.html','families.html','report.html','about.html'];
  for (const f of pages) {
    const h = read(f);
    assert.strictEqual((h.match(/href="devices\.html"/g) || []).length, 2,
      f + ' رابط أجهزتي في topnav وbottomnav');
    assert.ok(h.indexOf('href="devices.html"') < h.indexOf('href="help.html"'),
      f + ' أجهزتي قبل مساعدة');
    assert.ok(h.includes('href="styles.css?v=20270101-devices-page-v2"'),
      f + ' كسر كاش CSS الكروت v2');
  }
  assert.strictEqual((page.match(/href="devices\.html" aria-current="page">أجهزتي/g) || []).length, 2,
    'أجهزتي صفحة حالية في التنقلين');
  const devices = read('devices.js'), sw = read('sw.js'), css = read('styles.css');
  assert.ok(devices.includes('parseDeviceSpansText, deviceSpansText'),
    'devices.js يصدّر دالتي نص البحور للصفحة');
  assert.ok(sw.includes("const CACHE = 'sayl-pwa-v7'") && sw.includes("'./devices.html'"),
    'SW v7 وفيه devices.html');
  assert.ok(css.includes('.devices-list{') && css.includes('.device-card.is-selected{') &&
    css.includes('border-bottom:1px dotted var(--line)'), 'تنسيق كروت أجهزتي');
  assert.ok(page.includes(
    `'<span><b>' + esc(label) + '</b><span class="device-fact-value">' + esc(value) + '</span></span>'`) &&
    css.includes('.device-facts b{font-weight:700;min-width:0;white-space:normal;overflow-wrap:anywhere}') &&
    css.includes('.device-fact-value{flex:0 0 auto;white-space:nowrap}'),
    'قيمة حقيقة الكارت لا تنسحق ولا تتكسر حرفًا حرفًا');
  const r = design(base);
  assert.ok(Math.abs(r.forward.Q - 1004.7502757910) < 1e-9 &&
    Math.abs(r.avgFull - 13.7066666667) < 1e-9,
    'صفحة أجهزتي لا تحرك أي رقم فواني');
});
