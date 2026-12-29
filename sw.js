// Offline support: network first, cache as fallback.
const CACHE = "hesba-1.4.1";
const FILES = ["./", "index.html", "404.html", "style.css", "calc.js", "common.js", "app.js", "manifest.json", "icon.svg", "icon-192.png", "icon-512.png", "end-of-service.html", "salary.html", "saned.html", "retirement.html", "annual-leave.html", "notice.html", "domestic-worker.html", "sick-leave.html", "overtime.html", "support.html", "citizen-amount.html", "zakat.html", "zakat-fitr.html", "fuel.html", "vat.html", "electricity.html", "water.html", "finance.html", "mortgage.html", "property-tax.html", "savings.html", "percentage.html", "discount.html", "weighted-score.html", "gpa.html", "school-calendar.html", "paydays.html", "salary-date.html", "citizen-account.html", "social-security.html", "pension.html", "hijri.html", "age.html", "today.html", "days-between.html", "ramadan.html", "eid.html", "holidays.html"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith("hesba-") && k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
// A signal that is there but answers nothing: after three seconds the saved copy opens, if there is one.
let slow = 0;                             // the last time that happened: the page's other files then wait less
const soon = (req, net) => Promise.race([net, new Promise(ok => setTimeout(ok, Date.now() - slow < 3e4 ? 400 : 3000)).then(() => caches.match(req, {ignoreSearch: true})).then(c => { if (c) slow = Date.now(); return c || net; })]);
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    soon(e.request, fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; }))
      .catch(() => caches.match(e.request, {ignoreSearch: true}).then(r => r || caches.match("index.html")))
  );
});
