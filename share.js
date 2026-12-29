'use strict';
/* نسخ الإجماليات كنص ومشاركتها واتساب — كل حاسبة تسجّل نص إجمالياتها
   الحالي فقط (بلا بيانات مشروع)، والمشاركة لا تتم إلا بضغطة المستخدم. */
(function () {
  var DISCLAIMER = 'النتائج تقديرية نظرية، ويُنصح بمراجعة مهندس الري وقياسات ميدانية قبل التنفيذ.';
  var provider = null;
  function resultsText() {
    var text = '';
    try { text = provider ? String(provider() || '') : ''; } catch (e) { text = ''; }
    text = text.trim();
    if (!text) return '';
    if (document.querySelector('.stale-badge'))
      text = 'تنبيه: نتائج غير محدثة — المدخلات اتعدلت بعد آخر حساب.\n' + text;
    var url = '';
    try { url = location.origin + location.pathname; } catch (e) {}
    return text + '\n' + DISCLAIMER + (url && url.indexOf('http') === 0 ? '\n' + url : '');
  }
  function whatsappUrl(text) { return 'https://wa.me/?text=' + encodeURIComponent(text); }
  async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text); return;
    }
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { if (!document.execCommand('copy')) throw new Error('copy'); }
    finally { ta.remove(); }
  }
  function flash(btn, msg) {
    var old = btn.textContent; btn.textContent = msg;
    setTimeout(function () { btn.textContent = old; }, 2200);
  }
  function bind() {
    document.querySelectorAll('[data-copy-results]').forEach(function (btn) {
      btn.addEventListener('click', async function () {
        var text = resultsText();
        if (!text) { flash(btn, 'احسب الأول'); return; }
        try { await copyText(text); flash(btn, 'نُسخت النتائج ✓'); }
        catch (e) { prompt('انسخ النتائج:', text); }
      });
    });
    document.querySelectorAll('[data-whatsapp-results]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var text = resultsText();
        if (!text) { flash(btn, 'احسب الأول'); return; }
        window.open(whatsappUrl(text), '_blank', 'noopener');
      });
    });
  }
  var api = {
    setResults: function (fn) { provider = typeof fn === 'function' ? fn : function () { return fn; }; },
    clearResults: function () { provider = null; },
    resultsText: resultsText, whatsappUrl: whatsappUrl, DISCLAIMER: DISCLAIMER
  };
  if (typeof window !== 'undefined') window.SaylShare = api;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
    else bind();
  }
  if (typeof module !== 'undefined') module.exports = api;
})();
