'use strict';
/* حاسبة سرعة البيفوت — أداة مستقلة تمامًا عن تصميم الشيت.
   زمن لفة كاملة عند 100% لكل جهاز وبلا افتراضي، والزمن عكسي مع النسبة.
   اختياري: تصرف البير لكمية مياه الدورة، وساعة البدء لساعة الانتهاء.
   الوحدتان: م³/ساعة وGPM للإدخال، وم³ وجالون (أمريكي) لكمية الدورة. */
/* ثوابت التحويل من units.js — تعريف واحد مشترك مع app.js، يتحمّل قبلهما.
   في Node تُجلب منه وتوضع على global بلا إعادة تعريف. */
if (typeof M3_TO_GALLONS === 'undefined' && typeof require !== 'undefined') {
  const u = require('./units.js');
  global.GALLON_LITERS = u.GALLON_LITERS; global.GPM_TO_M3H = u.GPM_TO_M3H;
  global.M3_TO_GALLONS = u.M3_TO_GALLONS;
  global.normalizeDigits = u.normalizeDigits;
  global.normalizeNumberText = u.normalizeNumberText;
  global.parseNumberInput = u.parseNumberInput;
  global.numericValue = u.numericValue;
  global.NUMBER_UNREADABLE = u.NUMBER_UNREADABLE;
}
function flowToM3h(rawValue, unit) {
  const parsed = parseNumberInput(rawValue, { required: true, label: 'تصرف البير', min: 0, exclusiveMin: true });
  if (parsed.error) throw new Error(parsed.message);
  const value = parsed.value;
  if (unit === 'm3h') return value;
  if (unit === 'gpm') return value * GPM_TO_M3H;
  throw new Error('وحدة التصرف م³/ساعة أو GPM');
}
function m3hToFlow(value, unit) {
  if (unit === 'm3h') return value;
  if (unit === 'gpm') return value / GPM_TO_M3H;
  throw new Error('وحدة التصرف م³/ساعة أو GPM');
}
function m3ToGallons(m3) { return m3 * M3_TO_GALLONS; }
function gallonsToM3(gal) { return gal / M3_TO_GALLONS; }
function parseStartTime(v) {
  if (v == null || v === '') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(normalizeDigits(v).trim());
  if (!m || +m[1] > 23 || +m[2] > 59) throw new Error('ساعة البدء بصيغة ساعة:دقيقة');
  return +m[1] * 60 + +m[2];
}
/* كل وقت يوم معروض بنظام 12 ساعة ص/م؛ القيمة الداخلية والحفظ
   يبقيان بصيغة خانة الوقت 24 ساعة حتى لا تتغير البيانات المحفوظة. */
function formatClock12(totalMinutes) {
  const mins = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hour24 = Math.floor(mins / 60);
  const hour12 = hour24 % 12 || 12;
  const mm = String(mins % 60).padStart(2, '0');
  return hour12 + ':' + mm + ' ' + (hour24 < 12 ? 'ص' : 'م');
}
function formatStartTime12(v) {
  const mins = parseStartTime(v);
  return mins == null ? null : formatClock12(mins);
}
function clockText(totalMinutes) {
  const day = Math.floor(totalMinutes / 1440);
  const mins = Math.round(totalMinutes - day * 1440);
  return { clock: formatClock12(mins), dayOffset: day + Math.floor(mins / 1440) };
}
function speedTable({ revHours100: rawRevHours100,
  customPct: rawCustomPct = null, flowM3h: rawFlowM3h = null, flow = null,
  flowUnit = 'm3h', startTime = null, areaHa: rawAreaHa = null }) {
  const parseSpeedArg = (v, label, opts = {}) => {
    if ((v == null || v === '') && !opts.required) return null;
    const parsed = parseNumberInput(v, { ...opts, label });
    if (parsed.error) throw new Error(parsed.message);
    return parsed.value;
  };
  const revHours100 = parseSpeedArg(rawRevHours100, 'زمن اللفة الكاملة عند 100%', { required: true });
  const customPct = parseSpeedArg(rawCustomPct, 'نسبة السرعة اللي شغال عليها');
  let flowM3h = parseSpeedArg(rawFlowM3h, 'تصرف البير');
  const areaHa = parseSpeedArg(rawAreaHa, 'مساحة الجهاز');
  if (flow != null) flowM3h = flowToM3h(flow, flowUnit);
  if (!(revHours100 > 0)) throw new Error('زمن اللفة الكاملة عند 100% أكبر من صفر');
  if (customPct != null && !(customPct > 0 && customPct <= 100))
    throw new Error('نسبة السرعة اللي شغال عليها بين 1 و100%');
  if (flowM3h != null && !(flowM3h > 0)) throw new Error('تصرف البير أكبر من صفر');
  if (areaHa != null && !(areaHa > 0)) throw new Error('مساحة الجهاز أكبر من صفر');
  const startMin = parseStartTime(startTime);
  const pcts = [];
  for (let p = 100; p >= 5; p -= 5) pcts.push(p);
  if (customPct != null && !pcts.includes(customPct)) pcts.push(customPct);
  pcts.sort((x, y) => y - x);
  const rows = pcts.map(p => {
    const revHours = revHours100 * 100 / p;
    const end = startMin == null ? null : clockText(startMin + revHours * 60);
    return {
      pct: p, revHours,
      waterM3: flowM3h == null ? null : flowM3h * revHours,
      waterGal: flowM3h == null ? null : m3ToGallons(flowM3h * revHours),
      depthMm: (flowM3h == null || areaHa == null) ? null : flowM3h * revHours / (areaHa * 10),
      endClock: end ? end.clock : null,
      endDayOffset: end ? end.dayOffset : null,
      custom: customPct != null && p === customPct,
      full: p === 100
    };
  });
  return { operating: customPct == null ? null : rows.find(r => r.pct === customPct),
    fullRow: rows.find(r => r.full), revHours100, flowM3h, flowUnit, areaHa,
    flowGpm: flowM3h == null ? null : m3hToFlow(flowM3h, 'gpm'),
    startTime: startMin == null ? null : startTime,
    startClock: startMin == null ? null : formatClock12(startMin), rows,
    basis: 'زمن اللفة عند نسبة = زمن اللفة الكاملة عند 100% × 100 ÷ النسبة (علاقة عكسية)' +
      (flowM3h == null ? '' : '؛ كمية مياه الدورة = تصرف البير × زمن الدورة' + (flowUnit === 'gpm' ? ' (1 GPM = 0.227125 م³/ساعة، والكمية بالجالون)' : ' (الكمية بالمتر المكعب)')) +
      (flowM3h == null || areaHa == null ? '' : '؛ عمق اللفة (مم) = كمية مياه الدورة (م³) ÷ (مساحة الجهاز بالهكتار × 10)') +
      (startMin == null ? '' : '؛ ساعة الانتهاء = ساعة البدء + زمن الدورة') };
}
/* أجهزة محفوظة على جهاز المستخدم (localStorage): الاسم وزمن اللفة
   الكاملة عند 100% ونسبة التشغيل والتصرف بوحدته والمساحة
   وساعة البدء. التنقية بقوائم بيضاء: أي قيمة فاسدة تسقط الجهاز كله
   بدل تعبئة خانات بقيم خبيثة أو مستحيلة. */
const SPEED_DEVICES_KEY = 'sayl-speed-devices-v1';
function sanitizeSpeedDevice(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
  const name = typeof d.name === 'string' ? d.name.trim().slice(0, 80) : '';
  const numOrNull = v => numericValue(v);
  const legacyKnownPct = numericValue(d.knownPct), legacyKnownHours = numericValue(d.knownHours);
  const revHours100 = numericValue(d.revHours100) ??
    (legacyKnownPct > 0 && legacyKnownPct <= 100 && legacyKnownHours > 0
      ? legacyKnownHours * legacyKnownPct / 100 : null);
  const customPct = numOrNull(d.customPct), flow = numOrNull(d.flow), areaHa = numOrNull(d.areaHa);
  const flowUnit = d.flowUnit === 'gpm' ? 'gpm' : d.flowUnit === 'm3h' ? 'm3h' : null;
  const startTime = d.startTime == null || d.startTime === '' ? null : normalizeDigits(d.startTime).trim();
  if (!name || !(revHours100 > 0)) return null;
  if (customPct != null && !(customPct > 0 && customPct <= 100)) return null;
  if (flow != null && !(flow > 0 && flowUnit)) return null;
  if (areaHa != null && !(areaHa > 0)) return null;
  try { parseStartTime(startTime); } catch (e) { return null; }
  return { id: typeof d.id === 'string' && d.id ? d.id.slice(0, 64) : name,
    name, revHours100, customPct, flow, flowUnit: flowUnit || 'm3h',
    areaHa, startTime, updatedAt: numericValue(d.updatedAt) || 0 };
}
function sanitizeSpeedDevices(list) {
  if (!Array.isArray(list)) return [];
  const byName = new Map();
  for (const raw of list) {
    const d = sanitizeSpeedDevice(raw);
    if (d) byName.set(d.name.toLocaleLowerCase('ar'), d); // الأحدث بنفس الاسم يكسب
  }
  return [...byName.values()];
}
function upsertSpeedDevice(list, device) {
  const clean = sanitizeSpeedDevice(device);
  if (!clean) throw new Error('بيانات الجهاز غير صالحة للحفظ');
  const rest = sanitizeSpeedDevices(list)
    .filter(d => d.name.toLocaleLowerCase('ar') !== clean.name.toLocaleLowerCase('ar'));
  return { devices: rest.concat(clean), device: clean,
    updated: rest.length !== sanitizeSpeedDevices(list).length };
}
if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  const num = (v, d) => '<bdi dir="ltr" class="num">' + v.toFixed(d) + '</bdi>';
  function fieldError(id, msg) {
    const e = $('err-' + id), el = $(id);
    if (e) { e.textContent = msg || ''; e.hidden = !msg; }
    if (el) el.classList.toggle('bad', !!msg);
  }
  const readSpeedField = (id, label, opts = {}) =>
    parseNumberInput($(id).value, { ...opts, label });
  let flowUnit = 'm3h';
  /* القيمة الأصلية كما أدخلها المستخدم ووحدتها. التبديل يعرض تحويلًا
     مقرّبًا لأربع خانات، فالتحويل منه عند العودة يراكم انحراف تدوير
     (1160 GPM ← 263.4647 ← 1160.0002). لذلك كل عرض وكل حساب يشتق
     من الأصلية، والعودة لوحدتها تعيد نصها كما كُتب تمامًا. ولا تتغير
     الأصلية إلا بكتابة المستخدم نفسه في الخانة. */
  let flowOriginal = null; // { value, unit, text }
  function captureFlowOriginal() {
    const el = $('speedFlow');
    if (!el || el.value.trim() === '') { flowOriginal = null; return; }
    const parsed = parseNumberInput(el.value, { label: 'تصرف البير', min: 0, exclusiveMin: true });
    flowOriginal = parsed.error ? null
      : { value: parsed.value, unit: flowUnit, text: parsed.normalized };
  }
  function flowDisplayValue(unit) {
    if (!flowOriginal) return null;
    if (unit === flowOriginal.unit) return flowOriginal.text;
    return String(Math.round(m3hToFlow(flowToM3h(flowOriginal.value, flowOriginal.unit), unit) * 10000) / 10000);
  }
  function setFlowUnit(unit) {
    if (unit === flowUnit) return;
    const el = $('speedFlow');
    if (!flowOriginal) captureFlowOriginal(); // قيمة مستعادة/معبأة قبل أي كتابة
    flowUnit = unit;
    const shown = flowDisplayValue(unit);
    if (el && shown != null) el.value = shown;
    const m = unit === 'm3h';
    if ($('speedFlowLabel')) $('speedFlowLabel').textContent = m ? 'تصرف البير (م³/ساعة، اختياري)' : 'تصرف البير (GPM، اختياري)';
    if ($('speedFlowUnitM3h')) { $('speedFlowUnitM3h').classList.toggle('on', m); $('speedFlowUnitM3h').setAttribute('aria-pressed', String(m)); }
    if ($('speedFlowUnitGpm')) { $('speedFlowUnitGpm').classList.toggle('on', !m); $('speedFlowUnitGpm').setAttribute('aria-pressed', String(!m)); }
    renderSpeed();
  }
  let speedDevices = [], selectedDeviceId = null;
  /* جهاز محفوظ بلا نسبة تشغيل: الكارت على لفته الكاملة بدل نص الإرشاد،
     حتى يدخل المستخدم نسبة تشغيل فتتقدم هي على الكارت. */
  let cardFullFallback = false;
  const escHtml = s => String(s).replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function deviceStatus(msg) { if ($('speedDeviceStatus')) $('speedDeviceStatus').textContent = msg || ''; }
  function loadSpeedDevices() {
    try { speedDevices = sanitizeSpeedDevices(JSON.parse(localStorage.getItem(SPEED_DEVICES_KEY) || '[]')); }
    catch (e) { speedDevices = []; }
    return speedDevices;
  }
  function persistSpeedDevices() {
    try { localStorage.setItem(SPEED_DEVICES_KEY, JSON.stringify(speedDevices)); return true; }
    catch (e) { deviceStatus('الحفظ على الجهاز مش متاح دلوقتي (التخزين محظور أو ممتلئ).'); return false; }
  }
  function renderSpeedDevices() {
    const box = $('speedDeviceList'); if (!box) return;
    if (!speedDevices.length) {
      box.innerHTML = '<p class="note">لسه مفيش أجهزة محفوظة — عبّي بيانات الجهاز واكتب اسمه واضغط «احفظ الجهاز الحالي».</p>';
      return;
    }
    box.innerHTML = speedDevices.map(d =>
      '<span class="speed-device-item' + (d.id === selectedDeviceId ? ' selected' : '') + '">' +
      '<button type="button" class="speed-device-pick" data-speed-device="' + escHtml(d.id) + '"' +
      ' aria-pressed="' + String(d.id === selectedDeviceId) + '"><strong>' + escHtml(d.name) + '</strong>' +
      '<small>لفة كاملة عند 100%: ' + d.revHours100 + ' ساعة' +
      (d.flow == null ? '' : ' · ' + d.flow + ' ' + (d.flowUnit === 'gpm' ? 'GPM' : 'م³/ساعة')) +
      (d.areaHa == null ? '' : ' · ' + d.areaHa + ' هكتار') +
      (d.startTime == null ? '' : ' · بدء ' + formatStartTime12(d.startTime)) + '</small></button>' +
      '<button type="button" class="speed-device-delete" data-speed-device-delete="' + escHtml(d.id) + '"' +
      ' aria-label="حذف جهاز ' + escHtml(d.name) + '" title="حذف">×</button></span>').join('');
    box.querySelectorAll('[data-speed-device]').forEach(b =>
      b.addEventListener('click', () => applySpeedDevice(b.dataset.speedDevice)));
    box.querySelectorAll('[data-speed-device-delete]').forEach(b =>
      b.addEventListener('click', () => deleteSpeedDevice(b.dataset.speedDeviceDelete)));
  }
  function applySpeedDevice(id) {
    const d = speedDevices.find(x => x.id === id); if (!d) return;
    selectedDeviceId = d.id;
    $('speedRevHours100').value = String(d.revHours100);
    $('speedCustomPct').value = d.customPct == null ? '' : String(d.customPct);
    if ($('speedDeviceName')) $('speedDeviceName').value = d.name;
    if ($('speedStart')) $('speedStart').value = d.startTime || '';
    if ($('speedAreaHa')) $('speedAreaHa').value = d.areaHa == null ? '' : String(d.areaHa);
    /* التصرف بوحدته المحفوظة، والأصلية منه حتى لا ينحرف التبديل بعدها */
    flowUnit = d.flowUnit;
    flowOriginal = d.flow == null ? null : { value: d.flow, unit: d.flowUnit, text: String(d.flow) };
    if ($('speedFlow')) $('speedFlow').value = d.flow == null ? '' : String(d.flow);
    const m = flowUnit === 'm3h';
    if ($('speedFlowLabel')) $('speedFlowLabel').textContent = m ? 'تصرف البير (م³/ساعة، اختياري)' : 'تصرف البير (GPM، اختياري)';
    if ($('speedFlowUnitM3h')) { $('speedFlowUnitM3h').classList.toggle('on', m); $('speedFlowUnitM3h').setAttribute('aria-pressed', String(m)); }
    if ($('speedFlowUnitGpm')) { $('speedFlowUnitGpm').classList.toggle('on', !m); $('speedFlowUnitGpm').setAttribute('aria-pressed', String(!m)); }
    cardFullFallback = d.customPct == null;
    fieldError('speedDeviceName', '');
    deviceStatus(cardFullFallback
      ? 'اتعبّى جهاز «' + d.name + '» — كارت لفته الكاملة تحت، و«المزيد» يكشف الأجهزة المحفوظة والجدول وباقي التفاصيل.'
      : 'اتعبّى جهاز «' + d.name + '» — كارت نتايجه تحت، و«المزيد» يكشف الأجهزة المحفوظة والجدول وباقي التفاصيل.');
    renderSpeedDevices();
    renderSpeed();
    const card = $('speedOperatingCard');
    if (card && card.scrollIntoView) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function deleteSpeedDevice(id) {
    const d = speedDevices.find(x => x.id === id); if (!d) return;
    speedDevices = speedDevices.filter(x => x.id !== id);
    if (selectedDeviceId === id) { selectedDeviceId = null; cardFullFallback = false; }
    if (persistSpeedDevices()) deviceStatus('اتحذف جهاز «' + d.name + '» من المحفوظة.');
    renderSpeedDevices();
    renderSpeed();
  }
  function saveSpeedDevice() {
    const nameEl = $('speedDeviceName');
    const name = nameEl ? nameEl.value.trim() : '';
    if (!name) { fieldError('speedDeviceName', 'اكتب اسم الجهاز الأول.'); if (nameEl) nameEl.focus(); return; }
    const parsedSave = [
      readSpeedField('speedRevHours100', 'زمن اللفة الكاملة عند 100%', { required: true, min: 0, exclusiveMin: true }),
      $('speedCustomPct').value.trim() === '' ? null : readSpeedField('speedCustomPct', 'نسبة السرعة اللي شغال عليها', { min: 1, max: 100 }),
      $('speedFlow').value.trim() === '' ? null : readSpeedField('speedFlow', 'تصرف البير', { min: 0, exclusiveMin: true }),
      !$('speedAreaHa') || $('speedAreaHa').value.trim() === '' ? null : readSpeedField('speedAreaHa', 'مساحة الجهاز', { min: 0, exclusiveMin: true })];
    const saveError = parsedSave.find(x => x && x.error);
    if (saveError) { deviceStatus('مش هيتحفظ: ' + saveError.message); renderSpeed(); return; }
    const candidate = { id: 'dev-' + Date.now().toString(36), name,
      revHours100: parsedSave[0].value,
      customPct: parsedSave[1] ? parsedSave[1].value : null,
      flow: flowOriginal ? flowOriginal.value : parsedSave[2] ? parsedSave[2].value : null,
      flowUnit: flowOriginal ? flowOriginal.unit : flowUnit,
      areaHa: parsedSave[3] ? parsedSave[3].value : null,
      startTime: $('speedStart') && $('speedStart').value ? $('speedStart').value : null,
      updatedAt: Date.now() };
    let result;
    try {
      speedTable({ revHours100: candidate.revHours100,
        customPct: candidate.customPct, flow: candidate.flow, flowUnit: candidate.flowUnit,
        startTime: candidate.startTime, areaHa: candidate.areaHa });
      result = upsertSpeedDevice(speedDevices, candidate);
    } catch (e) {
      deviceStatus('مش هيتحفظ: ' + e.message + ' — صلّح الخانات وحاول تاني.');
      renderSpeed(); return;
    }
    speedDevices = result.devices;
    selectedDeviceId = result.device.id;
    cardFullFallback = result.device.customPct == null;
    fieldError('speedDeviceName', '');
    if (persistSpeedDevices())
      deviceStatus(result.updated ? 'اتحدّث جهاز «' + name + '» في المحفوظة.'
        : 'اتحفظ جهاز «' + name + '» — هتلاقيه في القائمة لما ترجع للصفحة.');
    renderSpeedDevices();
    renderSpeed();
  }
  /* الفتح الافتراضي مدخلات وكارت بس؛ الجدول والمشاركة وباقي التفاصيل
     تحت الكارت مخفية حتى «إظهار المزيد». مربع «اعرض الجدول كامل» يبقى
     داخل التفاصيل لأنه يوسّع صفوف الجدول بعد كشفه، لا يكشف القسم نفسه. */
  function setSpeedDetailsOpen(open) {
    const details = $('speedDetails'), toggle = $('speedMoreToggle');
    if (!details || !toggle) return;
    details.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'إخفاء المزيد' : 'المزيد: جدول السرعات';
  }
  function renderSpeed() {
    const box = $('speedTable'); if (!box) return;
    const optionalField = (id, label, opts = {}) =>
      $(id).value.trim() === '' ? null : readSpeedField(id, label, opts);
    const revParsed = optionalField('speedRevHours100', 'زمن اللفة الكاملة عند 100%',
      { min: 0, exclusiveMin: true });
    const cpParsed = optionalField('speedCustomPct', 'نسبة السرعة اللي شغال عليها',
      { min: 1, max: 100 });
    const flowParsed = optionalField('speedFlow', 'تصرف البير',
      { min: 0, exclusiveMin: true });
    const areaParsed = optionalField('speedAreaHa', 'مساحة الجهاز',
      { min: 0, exclusiveMin: true });
    const revHours100 = revParsed && !revParsed.error ? revParsed.value : null;
    const cp = cpParsed && !cpParsed.error ? cpParsed.value : null;
    const entered = flowParsed && !flowParsed.error ? flowParsed.value : null;
    /* الحساب من القيمة الأصلية بدقتها الكاملة، لا من المعروض المقرّب بعد تبديل */
    const flowM3h = flowOriginal ? flowToM3h(flowOriginal.value, flowOriginal.unit)
      : entered == null ? null : flowToM3h(entered, flowUnit);
    const start = normalizeDigits($('speedStart').value).trim() || null;
    const areaHa = areaParsed && !areaParsed.error ? areaParsed.value : null;
    fieldError('speedRevHours100', revParsed && revParsed.error ? revParsed.message : '');
    fieldError('speedCustomPct', cpParsed && cpParsed.error ? cpParsed.message : '');
    fieldError('speedFlow', flowParsed && flowParsed.error ? flowParsed.message : '');
    fieldError('speedStart', '');
    fieldError('speedAreaHa', areaParsed && areaParsed.error ? areaParsed.message : '');
    const firstSpeedError = [revParsed, cpParsed, flowParsed, areaParsed]
      .find(x => x && x.error);
    const cardBox = $('speedOperatingCard');
    if (firstSpeedError || revHours100 == null) {
      if ($('speedStartDisplay')) $('speedStartDisplay').textContent = '';
      if (window.SaylShare) SaylShare.clearResults();
      const missing = [];
      if (revHours100 == null && !revParsed) missing.push('زمن اللفة الكاملة عند 100%');
      if (cp == null && !cpParsed) missing.push('نسبة السرعة اللي شغال عليها');
      if (cardBox) cardBox.innerHTML =
        '<div class="speed-operating-card speed-operating-empty"><h2>زمن اللفة</h2><p>' +
        (firstSpeedError ? firstSpeedError.message
          : 'أدخل ' + missing.join(' و') + ' فوق، ويظهر زمن اللفة فورًا.') +
        '</p></div>';
      box.innerHTML = '<p class="note">' +
        (firstSpeedError ? firstSpeedError.message
          : 'أدخل زمن اللفة الكاملة عند 100% عشان يظهر جدول السرعات.') + '</p>';
      return;
    }
    try {
      const st = speedTable({ revHours100, customPct: cp, flowM3h, flowUnit, startTime: start, areaHa });
      if ($('speedStartDisplay')) $('speedStartDisplay').textContent = st.startClock ? 'المعروض: ' + st.startClock : '';
      const dayLabel = d => d === 0 ? 'نفس اليوم' : d === 1 ? 'اليوم التالي' : 'بعد ' + d + ' أيام';
      const waterUnit = flowUnit === 'gpm' ? 'جالون' : 'م³';
      const fullBox = box.querySelector && box.querySelector('#speedFullTable');
      const showFull = !!(fullBox && fullBox.checked);
      let chosen = ['speedTime', 'speedWater', 'speedDepth', 'speedEnd'];
      try { const v = JSON.parse(localStorage.getItem('sayl-speed-results-v1') || '{}');
        if (Array.isArray(v)) chosen = v; } catch (e) {}
      const available = {
        speedTime: true,
        speedWater: flowM3h != null,
        speedDepth: flowM3h != null && areaHa != null,
        speedEnd: start != null
      };
      const has = id => available[id] && chosen.includes(id);
      const pctCell = r => `<td data-label="نسبة السرعة %">${num(r.pct, Number.isInteger(r.pct) ? 0 : 1)}${r.full ? ' (لفة كاملة)' : ''}${r.custom ? ' (شغال عليها)' : ''}</td>`;
      const shown = showFull ? st.rows
        : st.rows.filter(r => r.pct % 10 === 0 || r.full || r.custom);
      if (cardBox) {
        const cardRow = st.operating || (cardFullFallback ? st.fullRow : null);
        cardBox.innerHTML = cardRow
          ? '<div class="speed-operating-card"><h2>' +
            (st.operating ? 'شغال على ' : 'اللفة الكاملة ') +
            num(cardRow.pct, Number.isInteger(cardRow.pct) ? 0 : 1) + '%</h2>' +
            (st.operating ? '' : '<p class="note">الجهاز المحفوظ بلا نسبة تشغيل، فالكارت على لفته الكاملة — أدخل نسبة فوق لو شغال على غيرها.</p>') +
            '<div class="speed-operating-grid">' +
            '<div><span>زمن اللفة</span><strong>' + num(cardRow.revHours, 2) + ' ساعة</strong></div>' +
            (cardRow.endClock ? '<div><span>ساعة الانتهاء</span><strong><bdi dir="ltr" class="num">' + cardRow.endClock + '</bdi></strong>' +
              '<small>' + dayLabel(cardRow.endDayOffset) + '</small></div>' : '') +
            (cardRow.waterM3 == null ? '' :
              '<div><span>كمية مية اللفة</span><strong>' + num(flowUnit === 'gpm' ? cardRow.waterGal : cardRow.waterM3, flowUnit === 'gpm' ? 0 : 1) + ' ' + waterUnit + '</strong></div>') +
            (cardRow.depthMm == null ? '' :
              '<div><span>عمق اللفة</span><strong>' + num(cardRow.depthMm, 2) + ' مم</strong></div>') +
            '</div></div>'
          : '<div class="speed-operating-card speed-operating-empty"><h2>زمن اللفة</h2><p>أدخل نسبة السرعة اللي شغال عليها فوق، ويظهر زمن اللفة فورًا.</p></div>';
      }
      if (window.SaylShare) SaylShare.setResults(() => {
        const pick = st.rows.filter(r => r.full || r.custom);
        return ['سَيل — إجماليات حاسبة السرعة',
          'زمن اللفة الكاملة عند 100%: ' + st.revHours100.toFixed(2) + ' ساعة' +
          (st.startClock ? ' — ساعة البدء ' + st.startClock : '')]
          .concat(pick.map(r => r.pct + '%: زمن اللفة ' + r.revHours.toFixed(2) + ' ساعة' +
            (r.waterM3 == null ? '' : ' — كمية المياه ' +
              (flowUnit === 'gpm' ? r.waterGal.toFixed(0) + ' جالون' : r.waterM3.toFixed(1) + ' م³')) +
            (r.depthMm == null ? '' : ' — عمق اللفة ' + r.depthMm.toFixed(2) + ' مم') +
            (r.endClock ? ' — الانتهاء ' + r.endClock + ' (' + dayLabel(r.endDayOffset) + ')' : '')))
          .join('\n');
      });
      const resultChoices = [['speedTime', 'زمن الدورة'], ['speedWater', 'كمية مياه الدورة'],
        ['speedDepth', 'عمق اللفة (مم)'], ['speedEnd', 'ساعة الانتهاء']]
        .filter(([id]) => available[id]);
      box.innerHTML = '<div class="result-choices">' +
        resultChoices.map(([id, label]) => '<label class="result-box"><input type="checkbox" data-speed-result="' + id + '"' +
            (has(id) ? ' checked' : '') + '> ' + label + '</label>').join('') + '</div>' +
        '<label class="check speed-full-toggle"><input type="checkbox" id="speedFullTable"' +
        (showFull ? ' checked' : '') + '> اعرض الجدول كامل</label>' +
        '<table><thead><tr><th>نسبة السرعة %</th>' +
        (has('speedTime') ? '<th>زمن الدورة (ساعة)</th>' : '') +
        (has('speedWater') ? '<th>كمية مياه الدورة (' + waterUnit + ')</th>' : '') +
        (has('speedDepth') ? '<th>عمق اللفة (مم)</th>' : '') +
        (has('speedEnd') ? '<th>ساعة الانتهاء</th>' : '') +
        '</tr></thead><tbody>' +
        shown.map(r => `<tr${r.full || r.custom ? ' class="speed-mark"' : ''}>${pctCell(r)}` +
          (has('speedTime') ? `<td data-label="زمن الدورة (ساعة)">${num(r.revHours, 2)}</td>` : '') +
          (has('speedWater') ? `<td data-label="كمية مياه الدورة (${waterUnit})">${num(flowUnit === 'gpm' ? r.waterGal : r.waterM3, flowUnit === 'gpm' ? 0 : 1)}</td>` : '') +
          (has('speedDepth') ? `<td data-label="عمق اللفة (مم)">${num(r.depthMm, 2)}</td>` : '') +
          (has('speedEnd') ? `<td data-label="ساعة الانتهاء"><bdi dir="ltr" class="num">${r.endClock}</bdi> (${dayLabel(r.endDayOffset)})</td>` : '') +
          '</tr>').join('') +
        '</tbody></table><p class="note">' + st.basis + '.</p>';
      const tgl = box.querySelector('#speedFullTable');
      if (tgl) tgl.addEventListener('change', renderSpeed);
      box.querySelectorAll('[data-speed-result]').forEach(cb =>
        cb.addEventListener('change', () => {
          const v = [...box.querySelectorAll('[data-speed-result]:checked')]
            .map(x => x.dataset.speedResult);
          try { localStorage.setItem('sayl-speed-results-v1', JSON.stringify(v)); } catch (e) {}
          renderSpeed();
        }));
    } catch (e) {
      if (/ساعة البدء/.test(e.message)) fieldError('speedStart', e.message);
      if ($('speedStartDisplay')) $('speedStartDisplay').textContent = '';
      if (window.SaylShare) SaylShare.clearResults();
      if (cardBox) cardBox.innerHTML = '';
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

  window.SaylDeviceAdapters = window.SaylDeviceAdapters || {};
  window.SaylDeviceAdapters.speed = {
    collect() {
      const rev = numericValue($('speedRevHours100').value);
      const flow = flowOriginal ? flowToM3h(flowOriginal.value, flowOriginal.unit)
        : $('speedFlow').value.trim() === '' ? null
        : flowToM3h(numericValue($('speedFlow').value), flowUnit);
      return { revH100: rev, wellFlowM3h: flow,
        areaHa: numericValue($('speedAreaHa').value) };
    },
    apply(profile) {
      $('speedRevHours100').value = profile.revH100 ?? '';
      flowUnit = 'm3h';
      flowOriginal = profile.wellFlowM3h == null ? null
        : { value: profile.wellFlowM3h, unit: 'm3h', text: String(profile.wellFlowM3h) };
      $('speedFlow').value = profile.wellFlowM3h ?? '';
      const areaHa = window.SaylDevices ? window.SaylDevices.deviceAreaHa(profile) : null;
      $('speedAreaHa').value = areaHa == null ? '' : String(Math.round(areaHa * 10000) / 10000);
      if ($('speedFlowLabel')) $('speedFlowLabel').textContent = 'تصرف البير (م³/ساعة، اختياري)';
      if ($('speedFlowUnitM3h')) { $('speedFlowUnitM3h').classList.add('on'); $('speedFlowUnitM3h').setAttribute('aria-pressed','true'); }
      if ($('speedFlowUnitGpm')) { $('speedFlowUnitGpm').classList.remove('on'); $('speedFlowUnitGpm').setAttribute('aria-pressed','false'); }
      cardFullFallback = $('speedCustomPct').value.trim() === '';
      renderSpeed();
    }
  };
  document.addEventListener('DOMContentLoaded', () => {
    ['speedRevHours100', 'speedCustomPct', 'speedStart', 'speedAreaHa'].forEach(id => {
      const el = $(id); if (el) el.addEventListener('input', renderSpeed);
    });
    /* كتابة المستخدم وحدها تحدّث القيمة الأصلية؛ عرض التبديل البرمجي لا يمسها */
    if ($('speedFlow')) $('speedFlow').addEventListener('input', () => { captureFlowOriginal(); renderSpeed(); });
    captureFlowOriginal();
    loadSpeedDevices();
    renderSpeedDevices();
    if ($('speedDeviceSave')) $('speedDeviceSave').addEventListener('click', saveSpeedDevice);
    if ($('speedDeviceName')) $('speedDeviceName').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); saveSpeedDevice(); }
    });
    if ($('speedFlowUnitM3h')) $('speedFlowUnitM3h').addEventListener('click', () => setFlowUnit('m3h'));
    if ($('speedFlowUnitGpm')) $('speedFlowUnitGpm').addEventListener('click', () => setFlowUnit('gpm'));
    if ($('speedMoreToggle')) $('speedMoreToggle').addEventListener('click', () =>
      setSpeedDetailsOpen($('speedDetails') && $('speedDetails').hidden));
    renderSpeed();
  });
}
if (typeof module !== 'undefined') module.exports = { speedTable, formatClock12, formatStartTime12, flowToM3h, m3hToFlow, m3ToGallons, gallonsToM3, GPM_TO_M3H, M3_TO_GALLONS, SPEED_DEVICES_KEY, sanitizeSpeedDevice, sanitizeSpeedDevices, upsertSpeedDevice };
