'use strict';
/* حاسبة سرعة البيفوت — أداة مستقلة تمامًا عن تصميم الشيت.
   نقطة معروفة واحدة: نسبة سرعة وزمن الدورة عندها، والزمن عكسي مع النسبة.
   اختياري: تصرف البير لكمية مياه الدورة، وساعة البدء لساعة الانتهاء. */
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
function speedTable({ knownPct, knownHours, customPct = null, flowM3h = null, startTime = null }) {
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
      endClock: end ? end.clock : null,
      endDayOffset: end ? end.dayOffset : null,
      custom: customPct != null && p === customPct,
      known: p === knownPct
    };
  });
  return { knownPct, knownHours, flowM3h, startTime: startMin == null ? null : startTime, rows,
    basis: 'زمن الدورة عند نسبة = الزمن المعروف × النسبة المعروفة ÷ النسبة (علاقة عكسية)' +
      (flowM3h == null ? '' : '؛ كمية مياه الدورة = تصرف البير × زمن الدورة') +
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
      const st = speedTable({ knownPct: kp, knownHours: kh, customPct: cp, flowM3h: flow, startTime: start });
      const dayLabel = d => d === 0 ? 'نفس اليوم' : d === 1 ? 'اليوم التالي' : 'بعد ' + d + ' أيام';
      box.innerHTML = '<table><thead><tr><th>نسبة السرعة %</th><th>زمن الدورة (ساعة)</th>' +
        (flow == null ? '' : '<th>كمية مياه الدورة (م³)</th>') +
        (start == null ? '' : '<th>ساعة الانتهاء</th>') +
        '</tr></thead><tbody>' +
        st.rows.map(r => `<tr${r.known || r.custom ? ' class="speed-mark"' : ''}><td data-label="نسبة السرعة %">${num(r.pct, Number.isInteger(r.pct) ? 0 : 1)}${r.known ? ' (معروفة)' : r.custom ? ' (يدوية)' : ''}</td><td data-label="زمن الدورة (ساعة)">${num(r.revHours, 2)}</td>` +
          (flow == null ? '' : `<td data-label="كمية مياه الدورة (م³)">${num(r.waterM3, 1)}</td>`) +
          (start == null ? '' : `<td data-label="ساعة الانتهاء"><bdi dir="ltr" class="num">${r.endClock}</bdi> (${dayLabel(r.endDayOffset)})</td>`) +
          '</tr>').join('') +
        '</tbody></table><p class="note">' + st.basis + '.</p>';
    } catch (e) {
      if (/ساعة البدء/.test(e.message)) fieldError('speedStart', e.message);
      box.innerHTML = '<p class="note">' + e.message + '</p>';
    }
  }
  document.addEventListener('DOMContentLoaded', () => {
    ['speedKnownPct', 'speedKnownHours', 'speedCustomPct', 'speedFlow', 'speedStart'].forEach(id => {
      const el = $(id); if (el) el.addEventListener('input', renderSpeed);
    });
    renderSpeed();
  });
}
if (typeof module !== 'undefined') module.exports = { speedTable };
