'use strict';
/* تسجيل Service Worker سَيل — على https فقط، وبلا أي اعتراض fetch. */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
