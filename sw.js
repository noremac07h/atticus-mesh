/* Study Mesh: open fast and offline from the home screen.
   Network first for the page and its files (so updates show at once),
   the saved copy when there's no connection. Your notes never pass
   through here: Supabase requests go straight to the network. */
const CACHE = "mesh-v65";
const SHELL = ["./", "live.js", "shim.js", "organizer.js", "mesh.css", "mesh.js", "pics.js", "corrections.js", "mini.js", "plan.js", "recall.js", "draw.js", "loquiz.js", "undo.js", "palace.js", "palace.css", "fsrs.js", "scope.js", "cases.js", "head.js", "appearance.js", "vendor/supabase.min.js", "manifest.json", "mesh-icon-180.png?v=5", "mesh-icon-192.png?v=5"];
const SAVE_FROM = [self.location.origin, "https://fonts.googleapis.com", "https://fonts.gstatic.com"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || !SAVE_FROM.some(o => req.url.startsWith(o))) return;
  const library = !req.url.startsWith(self.location.origin);   // versioned, never changes
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (library) {
      const hit = await cache.match(req);
      if (hit) return hit;
    }
    try {
      const res = await fetch(req);
      if (res.ok || res.type === "opaque") cache.put(req, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: req.mode === "navigate" });
      if (hit) return hit;
      throw err;
    }
  })());
});
