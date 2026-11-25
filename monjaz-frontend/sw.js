/* مُنجَز — Service Worker: Shell caching + Offline fallback */
const VERSION = "monjaz-v36";
const SHELL = [
  "/",
  "/index.html",
  "/offline.html",
  "/assets/css/style.css?v=43",
  "/assets/js/config.js?v=43",
  "/assets/js/api.js?v=43",
  "/assets/js/auth.js?v=43",
  "/assets/img/logo.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // CDN/socket.io يتركون لهم التحكم

  // صفحة: Network-First → Offline fallback
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => caches.match(req).then((cached) => cached || caches.match("/offline.html")))
    );
    return;
  }

  // ملفات ثابتة: Stale-While-Revalidate
  if (/\.(css|js|svg|png|jpg|jpeg|webp|woff2?)(\?|$)/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const network = fetch(req).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(VERSION).then((cache) => cache.put(req, copy));
          }
          return res;
        }).catch(() => cached);
        return cached || network;
      })
    );
  }
});
