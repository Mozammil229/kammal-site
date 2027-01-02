/* Kamaal PWA service worker — shell 3.1.0-adaptive (2026-12-31).
   Usool:
   - Automatic update barqarar: skipWaiting + clients.claim, Reload card nahi.
   - Navigation network-first: naya index (naye bundle/session naam ke
     saath) hamesha pehle mile; offline par cached shell / offline page.
   - Naam-badalna usool: bundle/session/CSS ka naam har deploy badlo,
     warna static stale-while-revalidate aik load purani file de sakta
     hai (doosra load naya). Index network-first is khatre ko kam karta hai.
   - Static same-origin: stale-while-revalidate (foran cache, peeche update).
   - ffmpeg/mediabunny CDN: runtime cache-first, doosra patch bara
     engine dobara na khinche. Google login/API kabhi cache nahi. */
const VERSION = '3.2.4-perm01';
const SHELL_CACHE = `kamaal-v2-shell-${VERSION}`;
const RUNTIME_CACHE = 'kamaal-v2-runtime';
const SHELL_PREFIX = 'kamaal-v2-shell-';
const API_ORIGIN = 'https://kamaal-fullstack-ten.vercel.app';

/* Precache sirf asal shell: 4 ghair-istemal font (audiowide,
   comfortaa-600, exo2, orbitron) aur baray 512 icon bahar —
   512 icon runtime par cache honge jab mange jayen. */
const PRECACHE = [
  '/',
  '/index.html',
  '/offline.html',
  '/offline.css',
  '/offline.js',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-maskable-192.png',
  '/icons/apple-touch-icon-180.png',
  '/icon.svg',
  '/assets/liquid-glass-badge26.js',
  '/assets/main-nova01.js',
  '/assets/kamaal-session36.js',
  '/assets/kamaal-permission02.js',
  '/assets/main-lightpro26.css',
  '/assets/react-vendor-CjtBaOAA.js',
  '/assets/ui-sdk-B7KGh8Xs.js',
  '/fonts/comfortaa-latin-400-normal.woff2',
  '/fonts/comfortaa-latin-700-normal.woff2',
  '/fonts/jetbrains-mono-400.woff2',
  '/fonts/manrope.woff2',
  '/fonts/space-grotesk.woff2',
];

const STATIC_EXT = new Set([
  '.js', '.mjs', '.css', '.png', '.jpg', '.jpeg', '.webp', '.avif',
  '.svg', '.ico', '.woff', '.woff2', '.ttf', '.otf', '.json',
  '.webmanifest', '.map', '.wasm',
]);
const ENGINE_HOSTS = new Set(['unpkg.com', 'cdn.jsdelivr.net']);
const RUNTIME_MAX = 48;
const SHELL_MAX = 160;

function isApi(url) {
  return url.origin === API_ORIGIN
    || url.pathname === '/api'
    || url.pathname.startsWith('/api/');
}

function isEngineCdn(url) {
  if (!ENGINE_HOSTS.has(url.hostname)) return false;
  return /ffmpeg|mediabunny/i.test(url.pathname);
}

function route(request) {
  const url = new URL(request.url);
  if (isApi(url)) return 'bypass';
  if (request.method !== 'GET' || request.headers.has('authorization')) return 'bypass';
  if (request.mode === 'navigate') return 'navigation';
  if (url.origin !== self.location.origin) {
    return isEngineCdn(url) ? 'engine' : 'bypass';
  }
  const path = url.pathname;
  if (path === '/' || path === '/index.html' || path === '/offline.html') return 'navigation';
  /* Self-hosted ffmpeg/mediabunny (assets/vendor): runtime cache-first,
     shell cache se alag taake bara wasm shell entries na uraye. */
  if (path.startsWith('/assets/vendor/')) return 'engine';
  const dot = path.lastIndexOf('.');
  const ext = dot >= 0 ? path.slice(dot).toLowerCase() : '';
  if (STATIC_EXT.has(ext) || path.startsWith('/assets/')
    || path.startsWith('/icons/') || path.startsWith('/fonts/')
    || path.startsWith('/koi/')) return 'static';
  return 'bypass';
}

async function trim(cache, max) {
  try {
    const keys = await cache.keys();
    if (keys.length <= max) return;
    await Promise.all(keys.slice(0, keys.length - max).map((k) => cache.delete(k)));
  } catch (e) { /* khamoshi: trim nakami app na roke */ }
}

async function putSafe(cache, request, response, max) {
  try {
    await cache.put(request, response);
    await trim(cache, max);
  } catch (e) { /* quota waghera: cache nakami, app chalti rahe */ }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    // cache:'reload' — HTTP cache ki purani shell precache mein na aye.
    await cache.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((n) => n.startsWith(SHELL_PREFIX) && n !== SHELL_CACHE)
      .map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

async function navigationHandler(request) {
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.status === 200) {
      const cache = await caches.open(SHELL_CACHE);
      putSafe(cache, '/index.html', fresh.clone(), SHELL_MAX);
    }
    return fresh;
  } catch (e) {
    const cache = await caches.open(SHELL_CACHE);
    for (const key of ['/index.html', '/']) {
      const hit = await cache.match(key);
      if (hit) return hit;
    }
    const offline = await cache.match('/offline.html');
    return offline || new Response('Kamaal is offline.', {
      status: 503, headers: { 'Content-Type': 'text/plain' },
    });
  }
}

/* Stale-while-revalidate: cache foran, network peeche update kare. */
async function staticHandler(request, event) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request).then((res) => {
    if (res && res.status === 200 && res.type === 'basic') {
      return putSafe(cache, request, res.clone(), SHELL_MAX).then(() => res);
    }
    return res;
  });
  if (cached) {
    event.waitUntil(network.catch(() => {}));
    return cached;
  }
  try {
    return await network;
  } catch (e) {
    const offline = await cache.match('/offline.html');
    return offline || new Response('Kamaal is offline.', {
      status: 503, headers: { 'Content-Type': 'text/plain' },
    });
  }
}

/* Engine CDN cache-first: ffmpeg wasm/core doosri bar cache se. */
async function engineHandler(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const res = await fetch(request);
  if (res && (res.status === 200 || res.type === 'opaque')) {
    putSafe(cache, request, res.clone(), RUNTIME_MAX);
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const kind = route(event.request);
  if (kind === 'navigation') event.respondWith(navigationHandler(event.request));
  else if (kind === 'static') event.respondWith(staticHandler(event.request, event));
  else if (kind === 'engine') event.respondWith(engineHandler(event.request));
  /* bypass: browser apna aam rasta le (API, Google login, POST). */
});
