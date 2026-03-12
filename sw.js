/* ════════════════════════════════════════════
   MiniPhone · Service Worker
   缓存策略：Cache First for assets，
             Network First for HTML
   ════════════════════════════════════════════ */
'use strict';

var CACHE_NAME = 'miniphone-v1';
var STATIC_ASSETS = [
    './',
    './index.html',
    './css/homescreen.css',
    './js/homescreen.js',
    './pwa.js',
    './manifest.webmanifest'
];

self.addEventListener('install', function (e) {
    e.waitUntil(
        caches.open(CACHE_NAME).then(function (cache) {
            return cache.addAll(STATIC_ASSETS);
        })
    );
    self.skipWaiting();
});

self.addEventListener('activate', function (e) {
    e.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(
                keys.filter(function (k) { return k !== CACHE_NAME; })
                    .map(function (k) { return caches.delete(k); })
            );
        })
    );
    self.clients.claim();
});

self.addEventListener('fetch', function (e) {
    var url = new URL(e.request.url);
    // HTML：Network First
    if (e.request.mode === 'navigate') {
        e.respondWith(
            fetch(e.request).catch(function () {
                return caches.match('./index.html');
            })
        );
        return;
    }
    // 静态资源：Cache First
    e.respondWith(
        caches.match(e.request).then(function (cached) {
            return cached || fetch(e.request).then(function (response) {
                var clone = response.clone();
                caches.open(CACHE_NAME).then(function (c) { c.put(e.request, clone); });
                return response;
            });
        })
    );
});
