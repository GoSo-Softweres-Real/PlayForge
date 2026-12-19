/* PlayForge service worker
 * Provides installability and resilient offline loading for the arcade shell.
 * API and Socket.IO requests always go to the network.
 */
const VERSION = 'playforge-v2.6.0';
const SHELL_CACHE = VERSION + '-shell';
const RUNTIME_CACHE = VERSION + '-runtime';

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css',
  './assets/fonts/fonts.css',
  './assets/fonts/Outfit-Variable.ttf',
  './assets/fonts/SpaceMono-Regular.ttf',
  './assets/fonts/SpaceMono-Bold.ttf',
  './assets/icons/icon.svg',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/favicon.svg',
  './js/app.js',
  './js/api.js',
  './js/state.js',
  './js/router.js',
  './js/ui.js',
  './js/util.js',
  './js/data.js',
  './js/actions.js',
  './js/sound.js',
  './js/qr.js',
  './js/views/auth.js',
  './js/views/home.js',
  './js/views/games.js',
  './js/views/game-detail.js',
  './js/views/solo.js',
  './js/views/room.js',
  './js/views/friends.js',
  './js/views/leaderboard.js',
  './js/views/profile.js',
  './js/views/achievements.js',
  './js/views/settings.js',
  './js/games/index.js',
  './js/games/ttt.js',
  './js/games/c4.js',
  './js/games/pong.js',
  './js/games/reaction.js',
  './js/games/rps.js',
  './js/games/memory.js',
  './js/games/snake.js',
  './js/games/g2048.js',
  './js/games/trivia.js',
  './vendor/qrcode.js',
  './vendor/jsQR.js',
  './vendor/socket.io.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith('playforge-') && key !== SHELL_CACHE && key !== RUNTIME_CACHE)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

function isBypass(url) {
  if (url.origin !== self.location.origin) return true;
  if (url.pathname.startsWith('/api/')) return true;
  if (url.pathname.startsWith('/socket.io')) return true;
  return false;
}

async function networkFirst(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok) cache.put(request, response.clone());
    return response;
  } catch (err) {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const shell = await caches.match('./index.html');
    if (shell) return shell;
    throw err;
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(RUNTIME_CACHE);
  const cached = await cache.match(request, { ignoreSearch: true });
  const network = fetch(request).then((response) => {
    if (response && response.ok && (response.type === 'basic' || response.type === 'cors')) {
      cache.put(request, response.clone());
    }
    return response;
  }).catch(() => null);
  return cached || network || fetch(request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (isBypass(url)) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }

  const isShellAsset = url.origin === self.location.origin && (
    url.pathname.startsWith('/js/') ||
    url.pathname.startsWith('/css/') ||
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/vendor/') ||
    url.pathname.endsWith('.webmanifest')
  );

  if (isShellAsset) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  event.respondWith(networkFirst(request));
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});


self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data?.text?.() || '' }; }
  const title = data.title || 'PlayForge';
  const options = {
    body: data.body || 'Something happened in your arena.',
    icon: data.icon || './assets/icons/icon-192.png',
    badge: data.badge || './assets/icons/icon-192.png',
    data: { url: data.url || './#/' }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification?.data?.url || './#/';
  event.waitUntil((async () => {
    const all = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of all) {
      if ('focus' in client) { await client.focus(); return; }
    }
    if (clients.openWindow) return clients.openWindow(url);
  })());
});

