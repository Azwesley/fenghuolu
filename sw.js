const VERSION = "fenghuolu-v3";
const CORE = ["./", "./index.html", "./style.css", "./game.js", "./manifest.webmanifest", "./assets/icon.svg", "./assets/heroes.svg", "./assets/hero-yun.svg", "./assets/hero-heng.svg", "./assets/hero-xun.svg", "./assets/hero-fei.svg"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== VERSION).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).then(response => {
      const copy = response.clone();
      caches.open(VERSION).then(cache => cache.put("./index.html", copy));
      return response;
    }).catch(() => caches.match(request).then(cached => cached || caches.match("./index.html"))));
  } else {
    event.respondWith(caches.match(request).then(cached => {
      const fresh = fetch(request).then(response => {
        if (response.ok) caches.open(VERSION).then(cache => cache.put(request, response.clone()));
        return response;
      });
      return cached || fresh;
    }));
  }
});
