// Ascend Journal Service Worker for Progressive Web App (PWA)
const CACHE_NAME = 'ascend-journal-pwa-v31';
const STATIC_ASSETS = [
  '/',
  '/manifest.json',
  '/favicon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-192x192.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/favicon-32x32.png',
  '/favicon-16x16.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_ASSETS).catch(() => {});
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // Only intercept HTTP/HTTPS GET requests
  if (event.request.method !== 'GET') return;
  
  const url = new URL(event.request.url);

  // Never intercept dev server internals, HMR, modules, API routes, or vite
  if (
    url.pathname.startsWith('/@') || 
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/api/') ||
    url.pathname.endsWith('.tsx') ||
    url.pathname.endsWith('.ts') ||
    url.pathname.includes('node_modules') || 
    url.pathname.includes('vite') || 
    !url.protocol.startsWith('http')
  ) {
    return;
  }

  // Network-First for HTML document navigation to always deliver the latest live code, with offline cache fallback
  if (event.request.mode === 'navigate' || url.pathname === '/' || url.pathname.endsWith('.html')) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
          }
          return networkResponse;
        })
        .catch(async () => {
          const cached = await caches.match(event.request);
          return cached || (await caches.match('/'));
        })
    );
    return;
  }
  
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) {
        // Return cache and fetch update in background
        fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, networkResponse));
          }
        }).catch(() => {});
        return cachedResponse;
      }
      return fetch(event.request);
    }).catch(() => fetch(event.request))
  );
});

// ============================================================================
// Web Push API (VAPID) & Device Notifications Handling
// Menampilkan notifikasi banner sistem meskipun aplikasi / tab ditutup
// ============================================================================

function getSafeTargetPath(rawUrl) {
  if (typeof rawUrl !== 'string') return '/';
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed, self.location.origin);
    if (parsed.origin === self.location.origin) {
      return parsed.pathname + parsed.search + parsed.hash;
    }
  } catch {
    // fallback ke root
  }
  return '/';
}

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      const textBody = event.data.text();
      payload = {
        title: 'Ascend Journal',
        body: textBody || 'Anda memiliki pengingat baru.',
      };
    }
  }

  const title = payload.title || 'Ascend Journal';
  const body = payload.body || payload.message || 'Pengingat agenda, kebiasaan & jurnal harian Anda.';
  const targetPath = getSafeTargetPath(payload.url || payload.data?.url || '/');
  const dedupKey =
    typeof payload.dedupKey === 'string'
      ? payload.dedupKey
      : typeof payload.data?.dedupKey === 'string'
      ? payload.data.dedupKey
      : '';

  const options = {
    body,
    icon: payload.icon || '/pwa-192x192.png',
    badge: payload.badge || '/pwa-192x192.png',
    image: payload.image || undefined,
    tag: payload.tag || 'ascend-push-alert',
    renotify: payload.renotify !== undefined ? Boolean(payload.renotify) : true,
    requireInteraction: Boolean(payload.requireInteraction),
    vibrate: Array.isArray(payload.vibrate) ? payload.vibrate : [200, 100, 200],
    data: {
      url: targetPath,
      dedupKey,
      timestamp: Date.now(),
      ...(payload.data && typeof payload.data === 'object' ? payload.data : {}),
    },
  };

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, options);
      if (dedupKey) {
        try {
          const windowClients = await clients.matchAll({ type: 'window', includeUncontrolled: true });
          for (const client of windowClients) {
            client.postMessage({
              type: 'ASCEND_PUSH_RECEIVED',
              dedupKey,
            });
          }
        } catch {
          // ignore postMessage failure
        }
      }
    })()
  );
});

// Aksi ketika pengguna mengetuk/mengklik notifikasi pada tray HP / Desktop
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath = getSafeTargetPath(event.notification.data && event.notification.data.url);
  const targetFullUrl = new URL(targetPath, self.location.origin).href;
  const actionType = targetPath.includes('open=close-month')
    ? 'close-month'
    : targetPath.includes('open=calendar')
    ? 'calendar'
    : null;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clientList) => {
      for (const client of clientList) {
        try {
          const clientUrl = new URL(client.url);
          if (clientUrl.origin === self.location.origin && 'focus' in client) {
            if (actionType) {
              try {
                client.postMessage({
                  type: 'ASCEND_NOTIFICATION_ACTION',
                  action: actionType,
                  url: targetPath,
                });
              } catch {
                // ignore postMessage failure
              }
              if (
                'navigate' in client &&
                clientUrl.pathname !== '/' &&
                clientUrl.pathname !== '/index.html'
              ) {
                await client.navigate(targetFullUrl).catch(() => {});
              }
            } else if (
              targetPath !== '/' &&
              'navigate' in client &&
              clientUrl.pathname + clientUrl.search !== targetPath
            ) {
              await client.navigate(targetFullUrl).catch(() => {});
            }
            return client.focus();
          }
        } catch {
          // ignore malformed client url
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetFullUrl);
      }
      return undefined;
    })
  );
});

// Tangani rotasi subscription Web Push otomatis oleh browser jika terjadi di latar belakang
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    try {
      const appServerKey = event.oldSubscription && event.oldSubscription.options
        ? event.oldSubscription.options.applicationServerKey
        : null;
      if (!appServerKey) return;

      const newSub = await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey,
      });

      const subJson = newSub.toJSON();
      const windowClients = await clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windowClients) {
        client.postMessage({
          type: 'PUSH_SUBSCRIPTION_CHANGED',
          subscription: subJson,
        });
      }
    } catch {
      // ignore if user revoked permission
    }
  })());
});

// Menerima pesan internal dari client app untuk memicu notifikasi sistem
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SHOW_DEVICE_NOTIFICATION') {
    const { title, options } = event.data;
    const notificationOptions = {
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      vibrate: [200, 100, 200],
      tag: options?.tag || 'ascend-device-notification',
      renotify: true,
      data: {
        url: options?.url || '/',
        timestamp: Date.now()
      },
      ...options
    };

    event.waitUntil(
      self.registration.showNotification(title || 'ASCEND Journal', notificationOptions)
    );
  }
});
