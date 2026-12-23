/*
 * Holdwise service worker.
 * Keeps the application shell available offline. Business data is not cached here: it lives in
 * IndexedDB, and requests to Supabase always go straight to the network.
 */
const VERSION = 'v1';
const PAGES = `holdwise-pages-${VERSION}`;
const ASSETS = `holdwise-assets-${VERSION}`;
const ROUTES = ['/', '/section', '/projects', '/project', '/tasks', '/companies', '/company', '/finance', '/team', '/reports', '/documents', '/activity', '/settings'];

async function cachePage(route) {
  const response = await fetch(route, { cache: 'reload' });
  if (!response.ok || response.redirected) throw new Error(`Could not cache ${route}`);
  const html = await response.clone().text();
  await (await caches.open(PAGES)).put(route, response);
  return [...html.matchAll(/\/_next\/static\/[^"'\\\s)]+/g)].map((m) => m[0]);
}

async function cacheAssets(urls) {
  const cache = await caches.open(ASSETS);
  await Promise.all([...new Set(urls)].map(async (url) => {
    if (await cache.match(url)) return;
    const response = await fetch(url);
    if (!response.ok) return;
    await cache.put(url, response.clone());
    // Fonts are referenced from the style sheets.
    if (url.split('?')[0].endsWith('.css')) {
      const css = await response.text();
      const fonts = [...css.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)].map((m) => new URL(m[1], new URL(url, self.location.origin)).pathname);
      await cacheAssets(fonts);
    }
  }));
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const assets = (await Promise.all(ROUTES.map(cachePage))).flat();
    await cacheAssets([...assets, '/icons/icon-192.png', '/icons/icon-512.png', '/manifest.webmanifest']);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = [PAGES, ASSETS];
    await Promise.all((await caches.keys()).filter((k) => k.startsWith('holdwise-') && !keep.includes(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok && ROUTES.includes(url.pathname)) {
          const copy = response.clone();
          event.waitUntil((async () => {
            const html = await copy.clone().text();
            await (await caches.open(PAGES)).put(url.pathname, copy);
            await cacheAssets([...html.matchAll(/\/_next\/static\/[^"'\\\s)]+/g)].map((m) => m[0]));
          })().catch(() => {}));
        }
        return response;
      } catch {
        const cache = await caches.open(PAGES);
        return (await cache.match(url.pathname)) || (await cache.match('/')) || Response.error();
      }
    })());
    return;
  }

  // Build files have a content hash in their name, so a cached copy is always correct.
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname === '/manifest.webmanifest') {
    event.respondWith((async () => {
      const cache = await caches.open(ASSETS);
      const hit = await cache.match(request, { ignoreVary: true });
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok) event.waitUntil(cache.put(request, response.clone()));
      return response;
    })());
  }
});
