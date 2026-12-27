const CACHE_NAME = "tmm-shell-v42";
const APP_SHELL = ["/", "/index.html", "/styles.css", "/appearance.js", "/network-preferences.js", "/voice-message-utils.js", "/tactical-map-utils.js", "/tactical-map.js", "/image-optimizer.js", "/message-utils.js", "/chat-preferences.js", "/native-gallery-bridge.js", "/native-gallery.js", "/native-updater-bridge.js", "/updater.js", "/app-version.js", "/app.js", "/supabase-client.js", "/push.js", "/manifest.webmanifest", "/assets/wallpapers/neon-city.svg", "/assets/wallpapers/mystic-forest.svg", "/assets/wallpapers/deep-space.svg", "/assets/wallpapers/hidden-surprise.svg", "/assets/wallpapers/midnight-gold.svg"];
const APP_SHELL_PATHS = new Set(APP_SHELL);
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))));
  self.clients.claim();
});
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (APP_SHELL_PATHS.has(url.pathname)) {
    // Serve the cached application shell immediately; fetch is only needed on a cold cache.
    event.respondWith(caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
        }
        return response;
      }).catch(() => caches.match("/index.html"));
    }));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(event.request, copy));
    }
    return response;
  }).catch(() => caches.match("/index.html"))));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = event.notification.data?.url || "/";
  event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(async windows => {
    const existing = windows.find(client => client.url.startsWith(self.location.origin));
    if (existing) {
      await existing.focus();
      if ("navigate" in existing) await existing.navigate(target);
      return;
    }
    await clients.openWindow(target);
  }));
});