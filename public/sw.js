// Stain service worker — installable PWA + offline app shell.
// The forensic data path is ALWAYS live: /api/* is never cached. Only the static
// app shell + assets are cached so the app opens offline and is installable.

const CACHE = "stain-v1";
const SHELL = ["/", "/manifest.webmanifest", "/icon-512.png", "/favicon.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // never cache the live forensic API or cross-origin requests
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  // navigations: network-first, fall back to the cached shell
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put("/", copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match("/").then((r) => r || caches.match(req)))
    );
    return;
  }

  // static assets: cache-first, then network (and warm the cache)
  event.respondWith(
    caches.match(req).then(
      (cached) =>
        cached ||
        fetch(req)
          .then((res) => {
            if (res.ok && (url.pathname.startsWith("/_next/") || /\.(png|svg|webmanifest|woff2?|css|js)$/.test(url.pathname))) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached)
    )
  );
});
