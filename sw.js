const SHELL_CACHE = 'rssi-shell-v16';
const HEAVY_CACHE = 'rssi-heavy-v7';

const APP_SHELL = [
  './',
  './index.html',
  './styles.css?v=16',
  './manifest.json?v=16',
  './favicon.svg?v=3',
  './favicon.png?v=3',
  './src/app.js?v=16',
  './src/detector.js',
  './src/assessment.js',
  './assets/models/labels.txt',
  './assets/fonts/big-shoulders-stencil-display-800-latin.woff2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .catch(() => {})
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k !== SHELL_CACHE && k !== HEAVY_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function isSameOriginModelAsset(url) {
  return url.origin === self.location.origin && /\.(onnx|wasm)$/i.test(url.pathname);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Never intercept cross-origin CDN requests (onnxruntime-web scripts/WASM);
  // let browser HTTP cache & CORS headers work natively without opaque response poisoning.
  if (url.origin !== self.location.origin) return;

  if (isSameOriginModelAsset(url)) {
    event.respondWith(
      caches.open(HEAVY_CACHE).then(async (cache) => {
        if (request.cache !== 'reload' && request.cache !== 'no-store') {
          const hit = await cache.match(request);
          if (hit) return hit;
        }
        const response = await fetch(request);
        if (response.ok && response.type !== 'opaque') {
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      }),
    );
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && response.type !== 'opaque') {
          const copy = response.clone();
          caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request);
        if (cached) return cached;
        if (request.mode === 'navigate') return caches.match('./index.html');
        throw new Error('Offline and uncached');
      }),
  );
});
