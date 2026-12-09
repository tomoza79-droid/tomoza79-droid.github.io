// Service worker of Rezerwacje SSK. Built into sw.js with a new BUILD id on every build,
// so the browser notices a new version. Only the app's own files are kept; data stays in the app.
const BUILD = '20261209185609';
const SHELL = `ssk-shell-${BUILD}`;
const ASSETS = `ssk-assets-${BUILD}`;
const BASE = new URL(self.registration.scope).pathname; // '/' or '/demo/'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) =>
    c.addAll([`${BASE}index.html`, `${BASE}manifest.webmanifest`, `${BASE}icon-192.png`, `${BASE}icon.svg`]).catch(() => {})));
  // No skipWaiting here: the new version waits until the person taps "Odśwież".
});

self.addEventListener('message', (e) => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys
      .filter((k) => (k.startsWith('ssk-shell-') && k !== SHELL) || (k.startsWith('ssk-assets-') && k !== ASSETS))
      .map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  // The production site's worker must not answer for the demo in /demo/.
  if (BASE === '/' && url.pathname.startsWith('/demo/')) return;
  if (url.pathname === `${BASE}sw.js`) return;

  if (req.mode === 'navigate') {
    // Network first; without internet, the saved app.
    e.respondWith(fetch(req).catch(() => caches.match(`${BASE}index.html`, { ignoreSearch: true })
      .then((r) => r || new Response('Brak internetu.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }))));
    return;
  }
  if (url.pathname.startsWith(`${BASE}assets/`)) {
    // File names change with every version, so a saved copy is always right.
    e.respondWith(caches.open(ASSETS).then((c) => c.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) c.put(req, res.clone());
      return res;
    }))));
    return;
  }
  // Icons, manifest: saved copy at once, refreshed in the background.
  e.respondWith(caches.open(SHELL).then((c) => c.match(req).then((hit) => {
    const net = fetch(req).then((res) => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit);
    return hit || net;
  })));
});

// ---- push notifications ----
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: 'Rezerwacje', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Rezerwacje', {
    body: d.body || '',
    icon: `${BASE}icon-192.png`,
    badge: `${BASE}icon-192.png`,
    tag: d.tag || undefined,
    data: { url: d.url || `${BASE}konto#powiadomienia` },
  }));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = new URL(e.notification.data?.url || BASE, self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const open = list.find((w) => w.url.startsWith(self.location.origin + BASE));
    if (open) return open.focus().then((w) => w.navigate ? w.navigate(target) : w);
    return self.clients.openWindow(target);
  }));
});
