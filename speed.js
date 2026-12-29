'use strict';
/* حاسبة سرعة البيفوت — أداة مستقلة تمامًا عن تصميم الشيت.
   نقطة معروفة واحدة: نسبة سرعة وزمن الدورة عندها، والزمن عكسي مع النسبة. */
function speedTable({ knownPct, knownHours, customPct = null }) {
  if (!(knownPct > 0 && knownPct <= 100)) throw new Error('نسبة السرعة المعروفة بين 1 و100%');
  if (!(knownHours > 0)) throw new Error('زمن الدورة المعروف أكبر من صفر');
  if (customPct != null && !(customPct > 0 && customPct <= 100))
    throw new Error('النسبة اليدوية بين 1 و100%');
  const pcts = [];
  for (let p = 100; p >= 30; p -= 5) pcts.push(p);
  if (customPct != null && !pcts.includes(customPct)) pcts.push(customPct);
  pcts.sort((x, y) => y - x);
  const rows = pcts.map(p => ({
    pct: p,
    revHours: knownHours * knownPct / p,
    custom: customPct != null && p === customPct,
    known: p === knownPct
  }));
  return { knownPct, knownHours, rows,
    basis: 'زمن الدورة عند نسبة = الزمن المعروف × النسبة المعروفة ÷ النسبة (علاقة عكسية)' };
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
    fieldError('speedKnownPct', kp > 0 && kp <= 100 ? '' : 'النسبة بين 1 و100%.');
    fieldError('speedKnownHours', kh > 0 ? '' : 'زمن الدورة أكبر من صفر.');
    fieldError('speedCustomPct', cp == null || (cp > 0 && cp <= 100) ? '' : 'النسبة بين 1 و100%.');
    try {
      const st = speedTable({ knownPct: kp, knownHours: kh, customPct: cp });
      box.innerHTML = '<table><thead><tr><th>نسبة السرعة %</th><th>زمن الدورة (ساعة)</th></tr></thead><tbody>' +
        st.rows.map(r => `<tr${r.known || r.custom ? ' class="speed-mark"' : ''}><td data-label="نسبة السرعة %">${num(r.pct, Number.isInteger(r.pct) ? 0 : 1)}${r.known ? ' (معروفة)' : r.custom ? ' (يدوية)' : ''}</td><td data-label="زمن الدورة (ساعة)">${num(r.revHours, 2)}</td></tr>`).join('') +
        '</tbody></table><p class="note">' + st.basis + '.</p>';
    } catch (e) { box.innerHTML = '<p class="note">' + e.message + '</p>'; }
  }
  document.addEventListener('DOMContentLoaded', () => {
    ['speedKnownPct', 'speedKnownHours', 'speedCustomPct'].forEach(id => {
      const el = $(id); if (el) el.addEventListener('input', renderSpeed);
    });
    renderSpeed();
  });
}
if (typeof module !== 'undefined') module.exports = { speedTable };
