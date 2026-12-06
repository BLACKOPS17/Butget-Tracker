// Lightweight Service Worker for Budget Tracker PWA installability.
// Never caches or intercepts Google OAuth or Google Drive API requests.

const CACHE_NAME = "budget-tracker-shell-v2";
const SHELL_ASSETS = [
  "/icon-192.png",
  "/icon-512.png",
  "/apple-touch-icon.png",
  "/manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);
  // Never intercept cross-origin requests (Google OAuth, Google Drive APIs, fonts, etc.)
  if (url.origin !== self.location.origin) {
    return;
  }

  // Network-first for HTML page navigations so Vercel updates appear immediately
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Cache-first for static icons, and Next.js immutable static bundles (skip in localhost dev)
  const isLocalhost =
    url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (
    (!isLocalhost && url.pathname.startsWith("/_next/static/")) ||
    SHELL_ASSETS.includes(url.pathname)
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
          return response;
        });
      })
    );
  }
});
