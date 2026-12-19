/*
 * LinkVault service worker — makes the app installable and opens instantly.
 *
 * Strategy:
 *  - App pages (navigation): network first, fall back to the cached app shell when offline.
 *  - /assets/* (hashed JS/CSS/fonts): cache first — file names change when content changes.
 *  - /api/*: never cached. Your links are private and must always be fresh.
 */
const VERSION = 'v2';
const SHELL_CACHE = `lv-shell-${VERSION}`;
const ASSET_CACHE = `lv-assets-${VERSION}`;
const SHELL_FILES = ['/', '/manifest.webmanifest', '/favicon.svg', '/icon-192.png', '/theme.js'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = [SHELL_CACHE, ASSET_CACHE];
    for (const key of await caches.keys()) {
      if (!keep.includes(key)) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // favicons/images from other sites: let the browser handle them
  if (url.pathname.startsWith('/api/')) return; // never cache private data

  // Hashed build files: cache first
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) (await caches.open(ASSET_CACHE)).put(request, response.clone());
      return response;
    })());
    return;
  }

  // Page loads: network first, offline fallback to the cached shell
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) (await caches.open(SHELL_CACHE)).put('/', response.clone());
        return response;
      } catch {
        return (await caches.match('/')) || Response.error();
      }
    })());
  }
});
