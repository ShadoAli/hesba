// Offline support: network first, cache as fallback.
const CACHE = "hesba-1.2.0";
const FILES = ["./", "index.html", "404.html", "style.css", "calc.js", "common.js", "app.js", "manifest.json", "icon.svg", "icon-192.png", "icon-512.png", "end-of-service.html", "salary.html", "annual-leave.html", "overtime.html", "zakat.html", "vat.html", "finance.html", "savings.html", "percentage.html", "discount.html", "paydays.html", "salary-date.html", "citizen-account.html", "social-security.html", "pension.html", "hijri.html", "age.html", "today.html", "days-between.html", "ramadan.html", "eid.html"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("hesba-") && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
      .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match("index.html")))
  );
});
