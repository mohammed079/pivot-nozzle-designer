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
function speedTable({ knownPct, knownHours, customPct = null, flowM3h = null, flow = null, flowUnit = 'm3h', startTime = null }) {
  if (flow != null) flowM3h = flowToM3h(flow, flowUnit);
  if (!(knownPct > 0 && knownPct <= 100)) throw new Error('نسبة السرعة المعروفة بين 1 و100%');
  if (!(knownHours > 0)) throw new Error('زمن الدورة المعروف أكبر من صفر');
  if (customPct != null && !(customPct > 0 && customPct <= 100))
    throw new Error('النسبة اليدوية بين 1 و100%');
  if (flowM3h != null && !(flowM3h > 0)) throw new Error('تصرف البير أكبر من صفر');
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
      endClock: end ? end.clock : null,
      endDayOffset: end ? end.dayOffset : null,
      custom: customPct != null && p === customPct,
      known: p === knownPct
    };
  });
  return { knownPct, knownHours, flowM3h, flowUnit, flowGpm: flowM3h == null ? null : m3hToFlow(flowM3h, 'gpm'), startTime: startMin == null ? null : startTime, rows,
    basis: 'زمن الدورة عند نسبة = الزمن المعروف × النسبة المعروفة ÷ النسبة (علاقة عكسية)' +
      (flowM3h == null ? '' : '؛ كمية مياه الدورة = تصرف البير × زمن الدورة' + (flowUnit === 'gpm' ? ' (1 GPM = 0.227125 م³/ساعة، والكمية بالجالون)' : ' (الكمية بالمتر المكعب)')) +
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
  function setFlowUnit(unit) {
    if (unit === flowUnit) return;
    const el = $('speedFlow'), v = el && el.value.trim() !== '' ? +el.value : null;
    if (v != null && isFinite(v)) el.value = String(Math.round(m3hToFlow(flowToM3h(v, flowUnit), unit) * 10000) / 10000);
    flowUnit = unit;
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
    const fv = $('speedFlow').value.trim(), flow = fv === '' ? null : +fv;
    const start = $('speedStart').value.trim() || null;
    fieldError('speedKnownPct', kp > 0 && kp <= 100 ? '' : 'النسبة بين 1 و100%.');
    fieldError('speedKnownHours', kh > 0 ? '' : 'زمن الدورة أكبر من صفر.');
    fieldError('speedCustomPct', cp == null || (cp > 0 && cp <= 100) ? '' : 'النسبة بين 1 و100%.');
    fieldError('speedFlow', flow == null || flow > 0 ? '' : 'تصرف البير أكبر من صفر.');
    fieldError('speedStart', '');
    try {
      const st = speedTable({ knownPct: kp, knownHours: kh, customPct: cp, flow, flowUnit, startTime: start });
      const dayLabel = d => d === 0 ? 'نفس اليوم' : d === 1 ? 'اليوم التالي' : 'بعد ' + d + ' أيام';
      const waterUnit = flowUnit === 'gpm' ? 'جالون' : 'م³';
      const wasOpen = !!(box.querySelector && box.querySelector('details.more-details') &&
        box.querySelector('details.more-details').open);
      const pctCell = r => `<td data-label="نسبة السرعة %">${num(r.pct, Number.isInteger(r.pct) ? 0 : 1)}${r.known ? ' (معروفة)' : r.custom ? ' (يدوية)' : ''}</td>`;
      /* الأساسي ظاهر: جدول السرعات وأزمنتها فقط.
         الثانوي (كمية مياه الدورة وساعة الانتهاء وأساس الحساب) تحت «تفاصيل أكتر». */
      box.innerHTML = '<table><thead><tr><th>نسبة السرعة %</th><th>زمن الدورة (ساعة)</th>' +
        '</tr></thead><tbody>' +
        st.rows.map(r => `<tr${r.known || r.custom ? ' class="speed-mark"' : ''}>${pctCell(r)}<td data-label="زمن الدورة (ساعة)">${num(r.revHours, 2)}</td></tr>`).join('') +
        '</tbody></table>' +
        '<details class="more-details"' + (wasOpen ? ' open' : '') + '><summary>تفاصيل أكتر</summary>' +
        (flow == null && start == null ? '' :
          '<div class="tablewrap"><table><thead><tr><th>نسبة السرعة %</th>' +
          (flow == null ? '' : '<th>كمية مياه الدورة (' + waterUnit + ')</th>') +
          (start == null ? '' : '<th>ساعة الانتهاء</th>') +
          '</tr></thead><tbody>' +
          st.rows.map(r => `<tr${r.known || r.custom ? ' class="speed-mark"' : ''}>${pctCell(r)}` +
            (flow == null ? '' : `<td data-label="كمية مياه الدورة (${waterUnit})">${num(flowUnit === 'gpm' ? r.waterGal : r.waterM3, flowUnit === 'gpm' ? 0 : 1)}</td>`) +
            (start == null ? '' : `<td data-label="ساعة الانتهاء"><bdi dir="ltr" class="num">${r.endClock}</bdi> (${dayLabel(r.endDayOffset)})</td>`) +
            '</tr>').join('') +
          '</tbody></table></div>') +
        '<p class="note">' + st.basis + '.</p></details>';
    } catch (e) {
      if (/ساعة البدء/.test(e.message)) fieldError('speedStart', e.message);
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
    ['speedKnownPct', 'speedKnownHours', 'speedCustomPct', 'speedFlow', 'speedStart'].forEach(id => {
      const el = $(id); if (el) el.addEventListener('input', renderSpeed);
    });
    if ($('speedFlowUnitM3h')) $('speedFlowUnitM3h').addEventListener('click', () => setFlowUnit('m3h'));
    if ($('speedFlowUnitGpm')) $('speedFlowUnitGpm').addEventListener('click', () => setFlowUnit('gpm'));
    renderSpeed();
  });
}
if (typeof module !== 'undefined') module.exports = { speedTable, flowToM3h, m3hToFlow, m3ToGallons, gallonsToM3, GPM_TO_M3H, M3_TO_GALLONS };
