// Shared helpers: number formatting, toast, share button, service worker. Header/footer are static HTML.
(function () {
  "use strict";
  var H = window.Hesba = {};
  H.fmt = function (n, max) {
    if (!isFinite(n)) return "0";
    return n.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: max == null ? 2 : max });
  };
  H.money = function (n) {
    if (!isFinite(n)) n = 0;
    return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " ريال";
  };
  H.toast = function (msg) {
    var t = document.getElementById("toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add("show");
    clearTimeout(H._tt); H._tt = setTimeout(function () { t.classList.remove("show"); }, 1800);
  };
  H.copy = function (text, msg) {
    var done = function () { H.toast(msg || "تم النسخ"); };
    var old = function () {
      var i = document.createElement("textarea"); i.value = text; i.setAttribute("readonly", ""); i.style.position = "fixed"; i.style.opacity = "0";
      document.body.appendChild(i); i.select();
      try { if (document.execCommand("copy")) done(); else H.toast("تعذّر النسخ"); } catch (e) { H.toast("تعذّر النسخ"); }
      i.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, old); else old();
  };
  H.share = function () {
    // H.shareURL is set by app.js on calculator pages and carries the inputs as ?id=value
    var url = H.shareURL ? H.shareURL() : location.href.split("#")[0].split("?")[0], title = document.title;
    if (navigator.share) { navigator.share({ title: title, url: url }).catch(function (e) { if (!e || e.name !== "AbortError") H.copy(url, "تم نسخ الرابط"); }); return; }
    H.copy(url, "تم نسخ الرابط");
  };
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-share]");
    if (b) { e.preventDefault(); H.share(); }
  });
  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
})();
