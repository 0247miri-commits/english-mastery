// English Mastery service worker
// Pages: network first (always the newest version when the local server runs), cache as offline fallback.
// Other files: cache first, refreshed in the background.
const CACHE = 'english-mastery-v31';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './adaptive-engine.js', './personalization.js', './progress-insights.js', './mastery-moments.js', './music-library.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
const save = (req, res) => { if (res.ok) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return res; };
self.addEventListener('fetch', e => {
  const req = e.request, u = new URL(req.url);
  if (u.origin !== location.origin || req.method !== 'GET') return; // AI requests go straight to the network
  if (u.pathname.includes('/songs/audio/')) return; // song audio streams with range requests: straight to the network
  if (req.mode === 'navigate' || u.pathname.endsWith('.html') || u.pathname.endsWith('.js') || u.pathname.endsWith('.json') || u.pathname.endsWith('/')) {
    e.respondWith(fetch(req, { cache: 'no-store' }).then(r => save(req, r))
      .catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match('./index.html'))));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => {
    const net = fetch(req).then(r => save(req, r)).catch(() => hit);
    return hit || net;
  }));
});
