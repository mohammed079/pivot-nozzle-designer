/* سَيل PWA — تخزين إصدار عند التثبيت، بلا معالج fetch: الشبكة دائمًا أولًا ولا نسخة قديمة تحجب التحديث. */
'use strict';
const CACHE = 'sayl-pwa-v7';
const ASSETS = [
  './', './index.html', './sheet.html', './speed.html', './area.html',
  './devices.html', './help.html', './guide.html', './assumptions.html', './families.html', './report.html', './about.html',
  './styles.css', './share.js', './units.js', './families.js', './app.js',
  './devices.js', './speed.js', './area.js', './pwa.js', './manifest.webmanifest', './logo.svg',
  './favicon-32.png', './apple-touch-icon.png', './icon-192.png', './icon-512.png',
  './icon-maskable-192.png', './icon-maskable-512.png'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
