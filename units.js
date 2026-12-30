'use strict';
/* ثوابت التحويل وقراءة الأرقام — تعريف واحد مشترك.
   يتحمّل قبل app.js وspeed.js وarea.js في المتصفح،
   فلا يعرّف أيٌّ منها GPM_TO_M3H أو normalizer الأرقام من جديد. */
const GALLON_LITERS = 3.785411784; // جالون أمريكي
const GPM_TO_M3H = GALLON_LITERS * 60 / 1000; // 0.22712470752 م³/ساعة لكل GPM
const M3_TO_GALLONS = 1000 / GALLON_LITERS; // 264.172052...
const PSI_TO_BAR = 0.0689476;
const NUMBER_UNREADABLE = 'الرقم مش مقروء — اكتبه أرقام إنجليزية زي 319.2';

/* تحويل الأرقام العربية والمشرقية وعلاماتها داخل نصوص مركبة كالوصفة.
   لا يحذف مسافات النص المركب ولا يحوّل فواصل قوائمه؛ التطبيع الصارم
   لخانة رقم واحدة في normalizeNumberText تحت. */
function normalizeDigits(txt) {
  return String(txt == null ? '' : txt)
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/٫/g, '.')
    .replace(/٬/g, '')
    .replace(/[‎‏؜]/g, '')
    .replace(/[  ]/g, ' ')
    .replace(/[٪%]/g, '');
}
/* تطبيع خانة رقم واحدة: علامات اتجاه وNBSP وكل المسافات و٪/% تتشال،
   والفاصلة العربية أو الإنجليزية بين رقمين تبقى علامة عشرية. */
function normalizeNumberText(txt) {
  let s = normalizeDigits(txt).replace(/\s+/g, '');
  let prev;
  do {
    prev = s;
    s = s.replace(/(\d)[,،](?=\d)/g, '$1.');
  } while (s !== prev);
  return s;
}
/* قراءة صارمة واحدة لكل خانة/قيمة رقمية. لا تقبل إشارة إلا لو allowNegative
   (إحداثيات محفوظة)، ولا تقبل نصًا مخلوطًا أو أكثر من علامة عشرية.
   الحدود والصحيح يفحصان هنا لأن type=text لا ينفذ min/max/step. */
function parseNumberInput(value, opts = {}) {
  const raw = value == null ? '' : String(value);
  if (typeof value === 'number') {
    if (!isFinite(value)) return { raw, normalized: raw, value: null, error: 'invalid',
      message: NUMBER_UNREADABLE };
    return validateParsedNumber(raw, String(value), value, opts);
  }
  let normalized = normalizeNumberText(raw);
  let sign = 1;
  if (opts.allowNegative && /^[−-]/.test(normalized)) {
    sign = -1; normalized = normalized.slice(1);
  }
  if (normalized === '') return { raw, normalized: '', value: null, error: 'empty',
    message: opts.required ? ((opts.label || 'الرقم') + ' مطلوب') : '' };
  if (!/^\d+(\.\d+)?$/.test(normalized)) return { raw, normalized, value: null,
    error: 'invalid', message: NUMBER_UNREADABLE };
  return validateParsedNumber(raw, (sign < 0 ? '-' : '') + normalized,
    sign * Number(normalized), opts);
}
function validateParsedNumber(raw, normalized, value, opts) {
  const label = opts.label || 'الرقم';
  if (opts.integer && !Number.isInteger(value))
    return { raw, normalized, value: null, error: 'integer',
      message: label + ' عدد صحيح.' };
  if ((opts.min != null && (opts.exclusiveMin ? !(value > opts.min) : value < opts.min)) ||
      (opts.max != null && value > opts.max)) {
    const message = opts.min != null && opts.max != null && !opts.exclusiveMin
      ? label + ' بين ' + opts.min + ' و' + opts.max + '.'
      : opts.min != null && (opts.exclusiveMin ? !(value > opts.min) : value < opts.min)
        ? label + (opts.exclusiveMin ? ' يجب أن يكون أكبر من ' : ' لا يقل عن ') + (opts.min === 0 ? 'صفر' : opts.min) + '.'
        : label + ' لا يزيد عن ' + opts.max + '.';
    return { raw, normalized, value: null, error: 'range', message };
  }
  return { raw, normalized, value, error: null, message: '' };
}
const numericValue = (value, opts) => parseNumberInput(value, opts).value;
/* عند مغادرة خانة رقم صالحة يظهر الرقم مطبعًا إنجليزيًا قدام المستخدم.
   الخانة غير المقروءة تبقى كما كتبها حتى يرى الخطأ ويصلحها بنفسه. */
if (typeof document !== 'undefined') {
  document.addEventListener('focusout', e => {
    const el = e.target;
    if (!el || !el.matches || !el.matches('input[data-number]')) return;
    const parsed = parseNumberInput(el.value, {
      integer: el.dataset.number === 'integer', allowNegative: el.dataset.allowNegative === '1' });
    if (!parsed.error) el.value = parsed.normalized;
  });
}
if (typeof module !== 'undefined')
  module.exports = { GALLON_LITERS, GPM_TO_M3H, M3_TO_GALLONS, PSI_TO_BAR,
    NUMBER_UNREADABLE, normalizeDigits, normalizeNumberText, parseNumberInput, numericValue };
