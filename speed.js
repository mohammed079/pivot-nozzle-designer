'use strict';
/* حاسبة سرعة البيفوت — أداة مستقلة تمامًا عن تصميم الشيت.
   نقطة معروفة واحدة: نسبة سرعة وزمن الدورة عندها، والزمن عكسي مع النسبة.
   اختياري: تصرف البير لكمية مياه الدورة، وساعة البدء لساعة الانتهاء.
   الوحدتان: م³/ساعة وGPM للإدخال، وم³ وجالون (أمريكي) لكمية الدورة. */
/* ثوابت التحويل من units.js — تعريف واحد مشترك مع app.js، يتحمّل قبلهما.
   في Node تُجلب منه وتوضع على global بلا إعادة تعريف. */
if (typeof M3_TO_GALLONS === 'undefined' && typeof require !== 'undefined') {
  const u = require('./units.js');
  global.GALLON_LITERS = u.GALLON_LITERS; global.GPM_TO_M3H = u.GPM_TO_M3H;
  global.M3_TO_GALLONS = u.M3_TO_GALLONS;
}
function flowToM3h(value, unit) {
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
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(v).trim());
  if (!m || +m[1] > 23 || +m[2] > 59) throw new Error('ساعة البدء بصيغة ساعة:دقيقة (مثال 06:00)');
  return +m[1] * 60 + +m[2];
}
function clockText(totalMinutes) {
  const day = Math.floor(totalMinutes / 1440);
  const mins = Math.round(totalMinutes - day * 1440);
  const hh = String(Math.floor(mins / 60) % 24).padStart(2, '0');
  const mm = String(mins % 60).padStart(2, '0');
  return { clock: hh + ':' + mm, dayOffset: day + Math.floor(mins / 1440) };
}
function speedTable({ knownPct, knownHours, customPct = null, flowM3h = null, flow = null, flowUnit = 'm3h', startTime = null, areaHa = null }) {
  if (flow != null) flowM3h = flowToM3h(flow, flowUnit);
  if (!(knownPct > 0 && knownPct <= 100)) throw new Error('نسبة السرعة المعروفة بين 1 و100%');
  if (!(knownHours > 0)) throw new Error('زمن الدورة المعروف أكبر من صفر');
  if (customPct != null && !(customPct > 0 && customPct <= 100))
    throw new Error('النسبة اليدوية بين 1 و100%');
  if (flowM3h != null && !(flowM3h > 0)) throw new Error('تصرف البير أكبر من صفر');
  if (areaHa != null && !(areaHa > 0)) throw new Error('مساحة الجهاز أكبر من صفر');
  const startMin = parseStartTime(startTime);
  const pcts = [];
  for (let p = 100; p >= 5; p -= 5) pcts.push(p);
  if (!pcts.includes(knownPct)) pcts.push(knownPct);
  if (customPct != null && !pcts.includes(customPct)) pcts.push(customPct);
  pcts.sort((x, y) => y - x);
  const rows = pcts.map(p => {
    const revHours = knownHours * knownPct / p;
    const end = startMin == null ? null : clockText(startMin + revHours * 60);
    return {
      pct: p, revHours,
      waterM3: flowM3h == null ? null : flowM3h * revHours,
      waterGal: flowM3h == null ? null : m3ToGallons(flowM3h * revHours),
      depthMm: (flowM3h == null || areaHa == null) ? null : flowM3h * revHours / (areaHa * 10),
      endClock: end ? end.clock : null,
      endDayOffset: end ? end.dayOffset : null,
      custom: customPct != null && p === customPct,
      known: p === knownPct
    };
  });
  return { knownPct, knownHours, flowM3h, flowUnit, areaHa, flowGpm: flowM3h == null ? null : m3hToFlow(flowM3h, 'gpm'), startTime: startMin == null ? null : startTime, rows,
    basis: 'زمن الدورة عند نسبة = الزمن المعروف × النسبة المعروفة ÷ النسبة (علاقة عكسية)' +
      (flowM3h == null ? '' : '؛ كمية مياه الدورة = تصرف البير × زمن الدورة' + (flowUnit === 'gpm' ? ' (1 GPM = 0.227125 م³/ساعة، والكمية بالجالون)' : ' (الكمية بالمتر المكعب)')) +
      (areaHa == null ? '' : '؛ عمق اللفة (مم) = كمية مياه الدورة (م³) ÷ (مساحة الجهاز بالهكتار × 10)') +
      (startMin == null ? '' : '؛ ساعة الانتهاء = ساعة البدء + زمن الدورة') };
}
if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  const num = (v, d) => '<bdi dir="ltr" class="num">' + v.toFixed(d) + '</bdi>';
  function fieldError(id, msg) {
    const e = $('err-' + id), el = $(id);
    if (e) { e.textContent = msg || ''; e.hidden = !msg; }
    if (el) el.classList.toggle('bad', !!msg);
  }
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
    const v = +el.value;
    flowOriginal = isFinite(v) ? { value: v, unit: flowUnit, text: el.value.trim() } : null;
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
    if (el) el.placeholder = m ? 'مثال: 227' : 'مثال: 1000';
    if ($('speedFlowUnitM3h')) { $('speedFlowUnitM3h').classList.toggle('on', m); $('speedFlowUnitM3h').setAttribute('aria-pressed', String(m)); }
    if ($('speedFlowUnitGpm')) { $('speedFlowUnitGpm').classList.toggle('on', !m); $('speedFlowUnitGpm').setAttribute('aria-pressed', String(!m)); }
    renderSpeed();
  }
  function renderSpeed() {
    const box = $('speedTable'); if (!box) return;
    const kp = +$('speedKnownPct').value, kh = +$('speedKnownHours').value;
    const cv = $('speedCustomPct').value.trim(), cp = cv === '' ? null : +cv;
    const fv = $('speedFlow').value.trim(), entered = fv === '' ? null : +fv;
    /* الحساب من القيمة الأصلية بدقتها الكاملة، لا من المعروض المقرّب بعد تبديل */
    const flowM3h = flowOriginal ? flowToM3h(flowOriginal.value, flowOriginal.unit)
      : entered == null ? null : flowToM3h(entered, flowUnit);
    const flow = flowM3h == null ? null : m3hToFlow(flowM3h, flowUnit);
    const start = $('speedStart').value.trim() || null;
    const av = $('speedAreaHa') ? $('speedAreaHa').value.trim() : '', areaHa = av === '' ? null : +av;
    fieldError('speedKnownPct', kp > 0 && kp <= 100 ? '' : 'النسبة بين 1 و100%.');
    fieldError('speedKnownHours', kh > 0 ? '' : 'زمن الدورة أكبر من صفر.');
    fieldError('speedCustomPct', cp == null || (cp > 0 && cp <= 100) ? '' : 'النسبة بين 1 و100%.');
    fieldError('speedFlow', flow == null || flow > 0 ? '' : 'تصرف البير أكبر من صفر.');
    fieldError('speedStart', '');
    fieldError('speedAreaHa', areaHa == null || areaHa > 0 ? '' : 'مساحة الجهاز أكبر من صفر.');
    try {
      const st = speedTable({ knownPct: kp, knownHours: kh, customPct: cp, flowM3h, flowUnit, startTime: start, areaHa });
      const dayLabel = d => d === 0 ? 'نفس اليوم' : d === 1 ? 'اليوم التالي' : 'بعد ' + d + ' أيام';
      const waterUnit = flowUnit === 'gpm' ? 'جالون' : 'م³';
      const fullBox = box.querySelector && box.querySelector('#speedFullTable');
      const showFull = !!(fullBox && fullBox.checked);
      /* كل نتيجة بعلامة اختيار: زمن وكمية وساعة انتهاء، والافتراضي الكل */
      let chosen = ['speedTime', 'speedWater', 'speedDepth', 'speedEnd'];
      try { const v = JSON.parse(localStorage.getItem('sayl-speed-results-v1') || '{}');
        if (Array.isArray(v)) chosen = v; } catch (e) {}
      const has = id => chosen.includes(id);
      const pctCell = r => `<td data-label="نسبة السرعة %">${num(r.pct, Number.isInteger(r.pct) ? 0 : 1)}${r.known ? ' (معروفة)' : r.custom ? ' (يدوية)' : ''}</td>`;
      /* أعمدة ثابتة دائمًا: نسبة وزمن وكمية وساعة انتهاء (— عند غياب مدخلها)،
         ومفتاح «اعرض الجدول كامل» يوسع الصفوف من المختصرة لكل 5%. */
      const shown = showFull ? st.rows
        : st.rows.filter(r => r.pct % 10 === 0 || r.known || r.custom);
      if (window.SaylShare) SaylShare.setResults(() => {
        const pick = st.rows.filter(r => r.known || r.custom || r.pct === 100);
        return ['سَيل — إجماليات حاسبة السرعة',
          'النقطة المعروفة: ' + st.knownPct + '% ← ' + st.knownHours.toFixed(2) + ' ساعة للفة']
          .concat(pick.map(r => r.pct + '%: زمن اللفة ' + r.revHours.toFixed(2) + ' ساعة' +
            (r.waterM3 == null ? '' : ' — كمية المياه ' +
              (flowUnit === 'gpm' ? r.waterGal.toFixed(0) + ' جالون' : r.waterM3.toFixed(1) + ' م³')) +
            (r.depthMm == null ? '' : ' — عمق اللفة ' + r.depthMm.toFixed(2) + ' مم') +
            (r.endClock ? ' — الانتهاء ' + r.endClock + ' (' + dayLabel(r.endDayOffset) + ')' : '')))
          .join('\n');
      });
      box.innerHTML = '<div class="result-choices">' +
        [['speedTime', 'زمن الدورة'], ['speedWater', 'كمية مياه الدورة'], ['speedDepth', 'عمق اللفة (مم)'], ['speedEnd', 'ساعة الانتهاء']]
          .map(([id, label]) => '<label class="result-box"><input type="checkbox" data-speed-result="' + id + '"' +
            (has(id) ? ' checked' : '') + '> ' + label + '</label>').join('') + '</div>' +
        '<label class="check speed-full-toggle"><input type="checkbox" id="speedFullTable"' +
        (showFull ? ' checked' : '') + '> اعرض الجدول كامل</label>' +
        '<table><thead><tr><th>نسبة السرعة %</th>' +
        (has('speedTime') ? '<th>زمن الدورة (ساعة)</th>' : '') +
        (has('speedWater') ? '<th>كمية مياه الدورة (' + waterUnit + ')</th>' : '') +
        (has('speedDepth') ? '<th>عمق اللفة (مم)</th>' : '') +
        (has('speedEnd') ? '<th>ساعة الانتهاء</th>' : '') +
        '</tr></thead><tbody>' +
        shown.map(r => `<tr${r.known || r.custom ? ' class="speed-mark"' : ''}>${pctCell(r)}` +
          (has('speedTime') ? `<td data-label="زمن الدورة (ساعة)">${num(r.revHours, 2)}</td>` : '') +
          (has('speedWater') ? `<td data-label="كمية مياه الدورة (${waterUnit})">${flow == null ? '—' : num(flowUnit === 'gpm' ? r.waterGal : r.waterM3, flowUnit === 'gpm' ? 0 : 1)}</td>` : '') +
          (has('speedDepth') ? `<td data-label="عمق اللفة (مم)">${r.depthMm == null ? '—' : num(r.depthMm, 2)}</td>` : '') +
          (has('speedEnd') ? `<td data-label="ساعة الانتهاء">${start == null ? '—' : '<bdi dir="ltr" class="num">' + r.endClock + '</bdi> (' + dayLabel(r.endDayOffset) + ')'}</td>` : '') +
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
      if (window.SaylShare) SaylShare.clearResults();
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
    ['speedKnownPct', 'speedKnownHours', 'speedCustomPct', 'speedStart', 'speedAreaHa'].forEach(id => {
      const el = $(id); if (el) el.addEventListener('input', renderSpeed);
    });
    /* كتابة المستخدم وحدها تحدّث القيمة الأصلية؛ عرض التبديل البرمجي لا يمسها */
    if ($('speedFlow')) $('speedFlow').addEventListener('input', () => { captureFlowOriginal(); renderSpeed(); });
    captureFlowOriginal();
    if ($('speedFlowUnitM3h')) $('speedFlowUnitM3h').addEventListener('click', () => setFlowUnit('m3h'));
    if ($('speedFlowUnitGpm')) $('speedFlowUnitGpm').addEventListener('click', () => setFlowUnit('gpm'));
    renderSpeed();
  });
}
if (typeof module !== 'undefined') module.exports = { speedTable, flowToM3h, m3hToFlow, m3ToGallons, gallonsToM3, GPM_TO_M3H, M3_TO_GALLONS };
