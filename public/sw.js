/* USE PLAYER — Service Worker (Offline First). يعمل على الاستضافة بما فيها المسارات الفرعية. */
const VERSION = "2.0.0";
const CACHE = `use-player-${VERSION}`;
const BASE = new URL("./", self.location.href).pathname;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const core = ["./", "index.html", "manifest.webmanifest", "icon.svg", "pdf.worker.min.mjs"];
    await Promise.allSettled(core.map((u) => cache.add(new Request(u, { cache: "reload" }))));
    try {
      const res = await fetch("precache.json", { cache: "no-store" });
      if (res.ok) {
        const list = await res.json();
        await Promise.allSettled(list.map((u) => cache.add(new Request(u, { cache: "reload" }))));
      }
    } catch { /* اختياري */ }
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("use-player-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("message", (e) => { if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting(); });

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes("/api/")) return;
  if (req.headers.has("range")) return; // لا نعترض طلبات Range للوسائط
  if (req.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const c = await caches.open(CACHE);
        c.put(req, fresh.clone()).catch(() => {});
        return fresh;
      } catch {
        return (await caches.match(req)) || (await caches.match("./")) || (await caches.match("index.html")) || Response.error();
      }
    })());
    return;
  }
  event.respondWith((async () => {
    const cached = await caches.match(req);
    const network = fetch(req).then(async (res) => {
      if (res && res.ok) { const c = await caches.open(CACHE); c.put(req, res.clone()).catch(() => {}); }
      return res;
    }).catch(() => null);
    return cached || (await network) || Response.error();
  })());
});
