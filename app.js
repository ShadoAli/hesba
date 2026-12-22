// Page logic. Each page sets <body data-page="..."> (and data-items for countdown pages).
(function () {
  "use strict";
  var C = window.HesbaCalc, H = window.Hesba;
  var $ = function (id) { return document.getElementById(id); };
  // The number in a field. One comma with one or two digits after it is a decimal point (2,5 is 2.5, not 25; 1234,50 is 1234.5).
  var readNum = function (e) {
    if (e._grouped) return C.parseNum(e.value);          // 1,234 as we wrote it, less one digit, is 123
    return C.parseNum(e.value.trim().replace(/^([\d٠-٩۰-۹]+)[,،]([\d٠-٩۰-۹]{1,2})(\s*[%٪]?)$/, "$1.$2$3"));
  };
  var num = function (id) { var v = readNum($(id)); return isFinite(v) && v > 0 ? v : 0; };
  var row = function (l, v, cls) { return '<div class="row"><span>' + l + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + v + '</b></div>'; };
  var pad = function (n) { return n < 10 ? "0" + n : "" + n; };
  var iso = function (p) { return p.y + "-" + pad(p.m) + "-" + pad(p.d); };
  var parseISO = function (s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; };
  var GF = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  var HFm = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  var gdate = function (p) { return GF.format(new Date(C.noon(p))); };
  var hdate = function (p) { return HFm.format(new Date(C.noon(p))); };
  var gshort = function (p) { return p.d + "/" + p.m + "/" + p.y; };
  var out = function (html) { $("out").innerHTML = html; };
  // ---- inputs: validation, formatting, shareable links (?id=value) and remembered values ----
  var KEY = "hesba:" + (location.pathname.split("/").pop() || "index.html").replace(".html", "");
  var QS = new URLSearchParams(location.search), bound = [], runs = [];
  var NOW = { end: 1, asof: 1 };                             // dates that start as today: remembered for that day only
  var stored = (function () { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } })();
  var check = function (e) {
    if (!e.hasAttribute("data-num")) return;
    var v = readNum(e), bad = v !== null && !(v >= 0);
    e.setAttribute("aria-invalid", bad ? "true" : "false");
    e.parentNode.classList.toggle("inv", bad);
  };
  var pretty = function (e) {
    if (!e.hasAttribute("data-money")) return;
    var v = readNum(e);
    if (v !== null && v >= 0) { e.value = H.fmt(v, 2); e._grouped = e.value.indexOf(",") > 0; }
  };
  var setVal = function (e, v) {
    if (e.type === "checkbox") e.checked = v === "1" || v === true;
    else if (e.tagName === "SELECT") { for (var i = 0; i < e.options.length; i++) if (e.options[i].value === String(v)) { e.value = v; break; } }
    else { e.value = v; pretty(e); }
  };
  var valOf = function (e) {
    if (e.type === "checkbox") return e.checked ? "1" : "";
    if (e.hasAttribute("data-num")) { var v = readNum(e); return v === null || isNaN(v) ? "" : String(v); }
    return e.value;
  };
  var save = function () {
    var o = { _day: iso(today()) };
    bound.forEach(function (b) { if (b.store) { var e = $(b.id), v = valOf(e); if (v !== "") o[b.id] = v; } });
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
  };
  H.shareURL = function () {
    var q = new URLSearchParams(), any = false;
    bound.forEach(function (b) {
      var e = $(b.id), v = valOf(e);
      if (v === "" || e.closest(".hide")) return;
      if (e.tagName !== "SELECT") any = true;
      q.set(b.id, v);
    });
    return location.href.split("#")[0].split("?")[0] + (any ? "?" + q.toString() : "");
  };
  // A link with numbers in it shows the sender's result only: nothing the reader typed before is mixed in.
  var shared = Array.from(QS.keys()).some(function (id) { return $(id) && /^(INPUT|SELECT)$/.test($(id).tagName); });
  var bind = function (ids, fn, opts) {
    var store = !(opts && opts.store === false);
    // a field marked wrong is not read as 0: no answer until it is right
    var run = function () {
      fn();
      if (!ids.some(function (id) { var e = $(id); return e && e.getAttribute("aria-invalid") === "true" && !e.closest(".hide"); })) return;
      if (opts && opts.bad) opts.bad(); else out('<p class="note">صحّح الرقم المعلَّم</p>');
    };
    runs.push(function () { ids.forEach(function (id) { if ($(id)) check($(id)); }); run(); });
    ids.forEach(function (id) {
      var e = $(id); if (!e) return;
      bound.push({ id: id, store: store });
      if (QS.has(id)) setVal(e, QS.get(id));
      else if (!shared && store && (!NOW[id] || (stored && stored._day === iso(today()))) && stored && stored[id] != null) setVal(e, stored[id]);
      check(e);
      var on = function () { check(e); run(); save(); };
      e.addEventListener("input", on); e.addEventListener("change", on);
      if (e.hasAttribute("data-money")) {
        e.addEventListener("blur", function () { pretty(e); });
        e.addEventListener("input", function (ev) { if (!/[,،]/.test(e.value) || /Paste|Drop/.test(ev.inputType) || (ev.data || "").length > 1) e._grouped = false; });
      }
      if (e.tagName === "INPUT" && e.type !== "checkbox") e.addEventListener("keydown", function (ev) {
        if (ev.key !== "Enter") return;
        ev.preventDefault(); e.blur();
        var r = $("out") || e.closest(".card"); if (r && r.scrollIntoView) r.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      });
    });
    run();
  };
  // Back to a page the browser drew again: it puts the typed values back without telling anyone.
  addEventListener("pageshow", function () { setTimeout(function () { runs.forEach(function (r) { r(); }); }, 0); });
  var today = function () { return C.riyadhToday(Date.now()); };
  var W = { y: ["سنة", "سنتان", "سنوات", "سنة"], m: ["شهر", "شهران", "أشهر", "شهرًا"], d: ["يوم", "يومان", "أيام", "يومًا"], w: ["أسبوع", "أسبوعان", "أسابيع", "أسبوعًا"] };
  // Arabic counted nouns: 1 يوم، يومان، 3-10 أيام، 11-99 يومًا، 100 يوم، 103 أيام، 111 يومًا
  var cnt = function (n, k) {
    var w = W[k], s = H.fmt(n, 0), m = n % 100;
    if (n === 2) return w[1];
    if (m >= 3 && m <= 10) return s + " " + w[2];
    if (m >= 11) return s + " " + w[3];
    return s + " " + w[0];
  };
  var ymd = function (a) {
    var p = [];
    if (a.y) p.push(cnt(a.y, "y")); if (a.m) p.push(cnt(a.m, "m")); if (a.d || !p.length) p.push(cnt(a.d, "d"));
    return p.join(" و");
  };
  var daysTxt = function (n) { return n === 2 ? "يومين" : n === Math.round(n) ? cnt(n, "d") : H.fmt(n, 2) + " يوم"; };          // after "بدل"

  var pages = {};

  // ---- end of service ----
  pages["end-of-service"] = function () {
    $("end").value = iso(today());
    var sync = function () {
      var byDates = $("mode").value === "dates";
      $("gDates").classList.toggle("hide", !byDates);
      $("gSpan").classList.toggle("hide", byDates);
    };
    bind(["mode", "start", "end", "yy", "mm", "dd", "wage", "reason"], function () {
      sync();
      var wage = num("wage"), years, label;
      if ($("mode").value === "dates") {
        var a = parseISO($("start").value), b = parseISO($("end").value);
        if (!a || !b) return out('<p class="note">أدخل التواريخ</p>');
        if (C.dateKey(b) < C.dateKey(a)) return out('<p class="bad">تاريخ النهاية قبل البداية</p>');
        var s = C.serviceFromDates(a, b); years = s.total; label = ymd({ y: s.years, m: s.months, d: s.days });
      } else {
        var y = num("yy"), m = num("mm"), d = num("dd");
        years = C.ymdToYears(y, m, d); label = ymd(C.wholeYMD(y, m, d));
      }
      if (!wage || !years) return out('<p class="note">أدخل الأجر والمدة</p>');
      var r = C.eos(years, wage, $("reason").value);
      var h = '<div class="card res"><div class="tag">مكافأة نهاية الخدمة</div><div class="big">' + H.money(r.total) + '</div>' +
        row("مدة الخدمة", label) + row("بالسنوات", H.fmt(years, 2)) +
        row("أول 5 سنوات (نصف شهر لكل سنة)", H.money(r.first)) +
        (r.rest ? row("بعد 5 سنوات (شهر لكل سنة)", H.money(r.rest)) : "") +
        row("المكافأة الكاملة", H.money(r.full));
      if ($("reason").value === "resign") {
        var fr = r.fraction === 0 ? "لا شيء" : r.fraction === 1 ? "كاملة" : r.fraction > 0.5 ? "ثلثان" : "ثلث";
        h += row("نسبة الاستقالة", fr, r.fraction === 0 ? "bad" : "");
      }
      out(h + '<p class="note">وفق المادتين 84 و85 من نظام العمل</p></div>');
    });
  };

  // ---- salary / GOSI ----
  pages.salary = function () {
    bind(["basic", "housing", "other", "nat", "pre"], function () {
      var saudi = $("nat").value === "s";
      $("gPre").classList.toggle("hide", !saudi);
      var basic = num("basic"), housing = num("housing"), other = num("other");
      if (!basic && !housing && !other) return out('<p class="note">أدخل الراتب</p>');
      var t = today();
      var g = C.gosi({ basic: basic, housing: housing, other: other, saudi: saudi, preJuly2024: $("pre").value === "y", today: t });
      var h = '<div class="card res"><div class="tag">صافي الراتب</div><div class="big">' + H.money(g.net) + '</div>' +
        row("إجمالي الراتب", H.money(g.gross)) +
        row("خصم التأمينات (" + H.fmt(g.empRate, 2) + "%)", H.money(g.deduction)) +
        row("الأجر الخاضع للتأمينات", H.money(g.wage)) +
        (g.wage >= C.GOSI_CAP ? '<p class="note">الحد الأعلى 45,000 ريال</p>' : "") + '</div>' +
        '<div class="card"><div class="tag">على صاحب العمل</div>' +
        row("نسبة صاحب العمل (" + H.fmt(g.employerRate, 2) + "%)", H.money(g.employerContribution)) +
        row("التكلفة الإجمالية", H.money(g.employerCost)) + '</div>' +
        '<p class="note">النسب حسب نظام التأمينات الاجتماعية، تحقق من تطبيق تأميناتي</p>';
      out(h);
    });
  };

  // ---- zakat ----
  pages.zakat = function () {
    bind(["cash", "gold", "trade", "invest", "owed", "debts", "price", "silver", "greg"], function () {
      var z = C.zakat({ cash: num("cash"), gold: num("gold"), trade: num("trade"), invest: num("invest"), owed: num("owed"), debts: num("debts"), goldPrice: num("price"), silverPrice: num("silver"), gregorian: $("greg").checked });
      if (!z.assets) return out('<p class="note">أدخل أموالك</p>');
      var h = '<div class="card res"><div class="tag">' + (z.checked ? "الزكاة الواجبة" : "الزكاة إن بلغ مالك النصاب") + '</div><div class="big">' + H.money(z.zakat) + '</div>' +
        row("إجمالي الأموال", H.money(z.assets)) + row("صافي الأموال بعد الديون", H.money(z.net)) +
        row("نسبة الزكاة", H.fmt(z.rate, 4) + "%");
      if (z.checked) h += row(z.metal === "silver" ? "النصاب (595 جرام فضة)" : "النصاب (85 جرام ذهب)", H.money(z.nisab)) + row("بلغ النصاب؟", z.due ? "نعم" : "لا", z.due ? "" : "bad");
      else h += '<p class="note">أدخل سعر جرام ' + (z.goldOnly ? "الذهب" : "الفضة") + ' للتحقق من النصاب</p>';
      out(h + "</div>");
    });
  };

  // ---- VAT ----
  pages.vat = function () {
    bind(["mode", "amount"], function () {
      var a = num("amount");
      if (!a) return out('<p class="note">أدخل المبلغ</p>');
      var r = $("mode").value === "add" ? C.vatAdd(a) : C.vatExtract(a);
      out('<div class="card res"><div class="tag">' + ($("mode").value === "add" ? "الإجمالي شامل الضريبة" : "المبلغ قبل الضريبة") + '</div><div class="big">' +
        H.money($("mode").value === "add" ? r.total : r.before) + '</div>' +
        row("المبلغ قبل الضريبة", H.money(r.before)) + row("ضريبة القيمة المضافة 15%", H.money(r.vat)) + row("الإجمالي", H.money(r.total)) + '</div>');
    });
  };

  // ---- finance ----
  pages.finance = function () {
    bind(["amount", "rate", "months", "feeType", "fee"], function () {
      var amount = num("amount"), months = Math.round(num("months"));
      var pct = $("feeType").value === "pct";
      $("feeLabel").textContent = pct ? "رسوم إدارية (%) حتى 0.5%" : "رسوم إدارية (ريال)";
      if (!amount || !months) return out('<p class="note">أدخل المبلغ والمدة</p>');
      if ((pct ? amount * num("fee") / 100 : num("fee")) >= amount) return out('<p class="bad">يجب أن تقل الرسوم عن المبلغ</p>');
      var r = C.finance({ amount: amount, rate: num("rate"), months: months, feeType: $("feeType").value, fee: num("fee") });
      out('<div class="card res"><div class="tag">القسط الشهري</div><div class="big">' + H.money(r.monthly) + '</div>' +
        row("إجمالي الربح", H.money(r.profit)) + row("إجمالي السداد", H.money(r.total)) +
        (r.fee ? row("الرسوم الإدارية", H.money(r.fee)) + row("المبلغ الصافي", H.money(r.net)) : "") +
        (r.feeOver ? '<p class="bad">الحد الأعلى للرسوم ' + H.money(r.feeCap) + "</p>" : "") +
        row("معدل النسبة السنوي", H.fmt(r.apr, 2) + "%") +
        '<p class="note">المعدل السنوي يحسب الرصيد المتناقص بعد الرسوم</p></div>');
    });
  };

  // ---- annual leave ----
  pages["annual-leave"] = function () {
    $("asof").value = iso(today());
    bind(["start", "asof", "wage", "balance"], function () {
      var a = parseISO($("start").value), b = parseISO($("asof").value);
      if (!a || !b) return out('<p class="note">أدخل تاريخ بداية العمل</p>');
      if (C.dateKey(b) < C.dateKey(a)) return out('<p class="bad">تاريخ الحساب قبل البداية</p>');
      var bal = readNum($("balance")), r = C.leave({ start: a, asOf: b, wage: num("wage"), balance: bal >= 0 ? bal : null });
      out('<div class="card res"><div class="tag">إجازتك السنوية</div><div class="big">' + cnt(r.rate, "d") + '</div>' +
        row("مدة الخدمة", ymd({ y: r.service.y, m: r.service.m, d: r.service.d })) +
        row("المستحق منذ آخر سنة خدمة", H.fmt(r.accrued, 2) + " يوم") +
        (r.daily ? row("أجر اليوم (الشهري ÷ 30)", H.money(r.daily)) + row("بدل " + daysTxt(r.days), H.money(r.value)) : "") +
        '<p class="note">' + (r.rate === 30 ? "30 يومًا بعد خمس سنوات متصلة" : "21 يومًا، وتصبح 30 بعد خمس سنوات متصلة") + ' (المادة 109). تقديري</p></div>');
    });
  };

  // ---- overtime ----
  pages.overtime = function () {
    bind(["basic", "total", "hours", "perday"], function () {
      var basic = num("basic"), total = num("total") || basic;
      if (!basic || !num("hours")) return out('<p class="note">أدخل الراتب وعدد الساعات</p>');
      if (total < basic) return out('<p class="bad">الشامل أقل من الأساسي</p>');
      var r = C.overtime({ basic: basic, total: total, hours: num("hours"), hoursPerDay: num("perday") || 8 });
      out('<div class="card res"><div class="tag">أجر العمل الإضافي</div><div class="big">' + H.money(r.pay) + '</div>' +
        row("أجر الساعة الإضافية", H.money(r.rate)) + row("أجر الساعة العادية", H.money(r.hourly)) +
        row("50% من أجر الساعة الأساسي", H.money(r.basicHourly / 2)) +
        '<p class="note">أجر الساعة تقديرًا = الراتب ÷ 30 ÷ ساعات الدوام (المادة 107)</p></div>');
    });
  };

  // ---- savings ----
  pages.savings = function () {
    bind(["mode", "monthly", "goal", "months", "rate", "initial"], function () {
      var goal = $("mode").value === "goal";
      $("gFv").classList.toggle("hide", goal); $("gGoal").classList.toggle("hide", !goal);
      var n = Math.round(num("months"));
      if (n > 1200) return out('<p class="bad">المدة طويلة جدًا</p>');
      if (!n || (goal ? !num("goal") : !num("monthly") && !num("initial"))) return out('<p class="note">أدخل المبلغ والمدة</p>');
      var r = C.savings({ months: n, rate: num("rate"), initial: num("initial"), monthly: num("monthly"), goal: goal ? num("goal") : null });
      out('<div class="card res"><div class="tag">' + (goal ? "ادخر شهريًا" : "سيصبح ادخارك") + '</div><div class="big">' + H.money(goal ? r.monthly : r.total) + '</div>' +
        row("المدة", cnt(n, "m")) + row("مجموع ما تودعه", H.money(r.deposits)) + (r.growth > 0.005 ? row("العائد المتوقع", H.money(r.growth)) : "") +
        (goal ? row("الهدف", H.money(num("goal"))) + (r.monthly ? "" : row("سيصبح ادخارك", H.money(r.total)) + '<p class="note">ما لديك يكفي</p>') : "") + (num("rate") ? '<p class="note">العائد افتراضي وغير مضمون</p>' : "") + '</div>');
    });
  };

  // ---- percentage ----
  pages.percentage = function () {
    var res = function (id, tag, html) { $(id).innerHTML = html ? '<div class="card res"><div class="tag">' + tag + '</div><div class="big">' + html + '</div></div>' : ""; };
    bind(["p1", "x1"], function () {
      res("r1", H.fmt(num("p1"), 4) + "% من " + H.fmt(num("x1"), 4), $("p1").value && $("x1").value ? H.fmt(C.pctOf(num("p1"), num("x1")), 4) : "");
    }, { bad: function () { res("r1", "", ""); } });
    bind(["a2", "b2"], function () {
      res("r2", H.fmt(num("a2"), 4) + " من " + H.fmt(num("b2"), 4), num("b2") && $("a2").value ? H.fmt(C.whatPct(num("a2"), num("b2")), 2) + "%" : "");
    }, { bad: function () { res("r2", "", ""); } });
    bind(["a3", "b3"], function () {
      if (!num("a3") || !$("b3").value) return res("r3", "", "");
      var c = C.pctChange(num("a3"), num("b3"));
      res("r3", "من " + H.fmt(num("a3"), 4) + " إلى " + H.fmt(num("b3"), 4), (c > 0 ? "زيادة " : c < 0 ? "نقص " : "") + H.fmt(Math.abs(c), 2) + "%");
    }, { bad: function () { res("r3", "", ""); } });
  };

  // ---- discount ----
  pages.discount = function () {
    bind(["mode", "price", "p1", "p2"], function () {
      var orig = $("mode").value === "orig", price = num("price"), p1 = Math.min(num("p1"), 100);
      $("p2").parentNode.classList.toggle("hide", orig);
      if (!price || !p1) return out('<p class="note">أدخل السعر ونسبة الخصم</p>');
      if (orig) {
        if (p1 >= 100) return out('<p class="bad">النسبة أقل من 100%</p>');
        var o = C.originalPrice(price, p1);
        return out('<div class="card res"><div class="tag">السعر الأصلي</div><div class="big">' + H.money(o) + '</div>' + row("قيمة الخصم", H.money(o - price)) + '</div>');
      }
      var r = C.discount(price, p1, num("p2"));
      out('<div class="card res"><div class="tag">السعر بعد الخصم</div><div class="big">' + H.money(r.final) + '</div>' +
        row("وفّرت", H.money(r.saved)) + (num("p2") ? row("الخصم الكلي", H.fmt(r.effective, 2) + "%") : "") + '</div>');
    });
  };

  // ---- days between dates ----
  pages["days-between"] = function () {
    $("from").value = iso(today());
    bind(["from", "to", "incl"], function () {
      var a = parseISO($("from").value), b = parseISO($("to").value);
      if (!a || !b) return out('<p class="note">أدخل التاريخين</p>');
      var neg = C.dateKey(b) < C.dateKey(a); if (neg) { var t = a; a = b; b = t; }
      var r = C.dateSpan(a, b, $("incl").checked);
      out('<div class="card res"><div class="tag">عدد الأيام</div><div class="big">' + cnt(r.days, "d") + '</div>' +
        row("بالأسابيع", cnt(r.weeks, "w") + (r.rem ? " و" + cnt(r.rem, "d") : "")) +
        row("بالسنوات والشهور", ymd(r.ymd)) + row("أيام العمل (الأحد–الخميس)", cnt(r.work, "d")) +
        row("من", hdate(a)) + row("إلى", hdate(b)) + '</div>');
    }, { store: false });
  };

  // ---- countdown cards (paydays, events) ----
  var PAY = {
    gov: { name: "رواتب الموظفين الحكوميين", day: 27, shift: true, note: "27 من كل شهر ميلادي" },
    citizen: { name: "حساب المواطن", day: 10, shift: true, note: "10 من كل شهر ميلادي" },
    ssd: { name: "الضمان الاجتماعي المطور", day: 1, shift: true, note: "1 من كل شهر ميلادي" },
    pension: { name: "معاشات التقاعد", day: 1, shift: "before", note: "1 من كل شهر ميلادي" }
  };
  var cdHTML = function (id, secs) {
    return '<div class="bigc" role="timer" aria-live="off" id="cd-' + id + '"><div><b data-k="days">0</b><small>يوم</small></div><div><b data-k="hours">0</b><small>ساعة</small></div><div><b data-k="minutes">0</b><small>دقيقة</small></div>' +
      (secs ? '<div><b data-k="seconds">0</b><small>ثانية</small></div>' : '') + '</div>';
  };
  var ticks = [];
  var tick = function () {
    var now = Date.now();
    ticks.forEach(function (t) {
      var box = $("cd-" + t.id); if (!box) return;
      var c = C.countdown(t.target, now);
      ["days", "hours", "minutes", "seconds"].forEach(function (k) { var b = box.querySelector('[data-k="' + k + '"]'); if (b) b.textContent = c[k]; });
      var isToday = t.target <= now;
      box.classList.toggle("hide", isToday);
      var tl = $("td-" + t.id); if (tl) tl.classList.toggle("hide", !isToday);
    });
  };
  var startTicks = function () { tick(); setInterval(tick, 1000); };
  // .ics download, generated on the device
  var cals = {};
  var calBtn = function (id, events, file) {
    cals[id] = { events: events, file: file };
    return '<div class="actions"><button class="btn" type="button" data-cal="' + id + '">أضف إلى التقويم</button></div>';
  };
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-cal]");
    if (!b) return;
    var c = cals[b.getAttribute("data-cal")];
    var url = URL.createObjectURL(new Blob([C.ics(c.events, Date.now())], { type: "text/calendar;charset=utf-8" }));
    var a = document.createElement("a"); a.href = url; a.download = c.file; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  });
  var left = function (p, t) { var n = C.daysBetween(t, p); return n === 0 ? "اليوم" : n === 1 ? "غدًا" : cnt(n, "d"); };

  pages.paydays = function () {
    var items = document.body.dataset.items.split(","), big = items.length === 1, now = Date.now(), t = today(), html = "";
    items.forEach(function (key) {
      var it = PAY[key], list = C.nextPaydays(it.day, it.shift, now, 12), first = list[0], hx = big ? 2 : 3;
      ticks.push({ id: key, target: C.midnightRiyadh(first) });
      html += '<section class="card event"><h' + hx + '>' + it.name + '</h' + hx + '>' +
        '<div class="when">' + gdate(first) + ' · ' + hdate(first) + '</div>' + cdHTML(key, big) +
        '<div class="big hide today-msg" id="td-' + key + '">اليوم موعد الصرف</div>' +
        calBtn(key, list.map(function (p) { return { uid: "hesba-" + key, date: p, title: it.name, note: "حسبة: موعد تقديري، قد يتغير بإعلان رسمي" }; }), "hesba-" + key + ".ics") +
        '<details' + (big ? " open" : "") + '><summary>المواعيد القادمة</summary><table><tr><th>التاريخ</th><th>اليوم</th><th>الهجري</th><th>بعد</th></tr>' +
        list.map(function (p, i) { return '<tr' + (i === 0 ? ' class="now"' : '') + '><td>' + gshort(p) + '</td><td>' + gdate(p).split(" ")[0].replace("،", "") + '</td><td>' + hdate(p) + '</td><td>' + left(p, t) + '</td></tr>'; }).join("") +
        '</table></details></section>';
    });
    $("out").setAttribute("aria-live", "off"); // the countdown ticks every second; don't make screen readers repeat it
    $("out").innerHTML = html + '<p class="note">قد تُقدَّم المواعيد بأمر رسمي قبل الأعياد</p>';
    startTicks();
  };

  // ---- hijri converter ----
  pages.hijri = function () {
    var t = today(), h = C.hijriOf(C.noon(t));
    $("todayLine").textContent = "اليوم: " + gdate(t) + " الموافق " + hdate(t);
    $("gdate").value = iso(t);
    $("hd").value = h.d; $("hy").value = h.y; $("hm").value = h.m;
    bind(["gdate"], function () {
      var p = parseISO($("gdate").value);
      $("o1").innerHTML = p ? '<div class="card res"><div class="tag">التاريخ الهجري</div><div class="big">' + hdate(p) + '</div>' + row("اليوم", gdate(p).split(" ")[0].replace("،", "")) + '</div>' : "";
    }, { store: false });
    bind(["hd", "hm", "hy"], function () {
      var g = C.findHijri(Math.round(num("hy")), Math.round(num("hm")), Math.round(num("hd")));
      $("o2").innerHTML = g ? '<div class="card res"><div class="tag">التاريخ الميلادي</div><div class="big">' + gdate(g) + '</div>' + row("بصيغة رقمية", gshort(g)) + '</div>'
        : '<p class="note">تاريخ غير صحيح (السنة من 1300 إلى 1600)</p>';
    }, { store: false, bad: function () {} });
  };

  // ---- today's date + the current Hijri month ----
  pages.today = function () {
    var t = today(), h = C.hijriOf(C.noon(t)), len = C.hijriMonthLen(h.y, h.m), rows = "";
    for (var d = 1; d <= len; d++) {
      var g = C.findHijri(h.y, h.m, d); if (!g) continue;
      rows += '<tr' + (d === h.d ? ' class="now"' : '') + '><td>' + d + '</td><td>' + gdate(g).split(" ")[0].replace("،", "") + '</td><td>' + gshort(g) + '</td></tr>';
    }
    var mname = hdate(t).replace(/^\d+\s*/, "");
    out('<div class="card res"><div class="tag">' + gdate(t).split(" ")[0].replace("،", "") + '</div><div class="big">' + hdate(t) + '</div>' +
      row("الميلادي", gdate(t).replace(/^[^،]+،\s*/, "")) + row("بصيغة رقمية", h.d + "/" + h.m + "/" + h.y + " هـ · " + gshort(t)) +
      row("باقي على نهاية الشهر", len === h.d ? "اليوم آخر الشهر" : cnt(len - h.d, "d")) + '</div>' +
      '<h2>أيام ' + mname + '</h2><div class="card"><table><tr><th>هجري</th><th>اليوم</th><th>ميلادي</th></tr>' + rows + '</table></div>');
  };

  // ---- age ----
  pages.age = function () {
    var t = today();
    bind(["cal", "birth", "hd", "hm", "hy"], function () {
      var hij = $("cal").value === "h";
      $("gG").classList.toggle("hide", hij); $("gH").classList.toggle("hide", !hij);
      var b = hij ? C.findHijri(Math.round(num("hy")), Math.round(num("hm")), Math.round(num("hd"))) : parseISO($("birth").value);
      if (!b) return out('<p class="note">أدخل تاريخ الميلاد</p>');
      if (C.dateKey(b) > C.dateKey(t)) return out('<p class="bad">تاريخ الميلاد في المستقبل</p>');
      var a = C.age(b, t);
      out('<div class="card res"><div class="tag">العمر بالميلادي</div><div class="big">' + ymd(a.greg) + '</div>' +
        row("العمر بالهجري", ymd(a.hijri)) + row("مولدك بالهجري", hdate(b)) + row("عدد الأيام", cnt(a.totalDays, "d")) +
        row("عيد ميلادك القادم", gdate(a.next)) + row("باقي", cnt(a.daysToNext, "d")) + '</div>');
    });
  };

  // ---- events (ramadan, eid) ----
  var EV = {
    ramadan: { name: "رمضان", find: function (t) { return C.nextHijriEvent(t, 9, 1); }, hint: "أول يوم رمضان", hi: "رمضان مبارك" },
    fitr: { name: "عيد الفطر", find: function (t) { return C.nextHijriEvent(t, 10, 1); }, hint: "1 شوال", hi: "عيد مبارك" },
    adha: { name: "عيد الأضحى", find: function (t) { return C.nextHijriEvent(t, 12, 10); }, hint: "10 ذو الحجة", hi: "عيد مبارك" },
    national: { name: "اليوم الوطني", find: function (t) { return C.nextFixedEvent(t, 9, 23); }, hint: "23 سبتمبر", hi: "اليوم الوطني اليوم" },
    founding: { name: "يوم التأسيس", find: function (t) { return C.nextFixedEvent(t, 2, 22); }, hint: "22 فبراير", hi: "يوم التأسيس اليوم" }
  };
  pages.events = function () {
    var items = document.body.dataset.items.split(","), t = today(), html = "";
    items.forEach(function (k, i) {
      var e = EV[k], g = e.find(t);
      ticks.push({ id: k, target: C.midnightRiyadh(g) });
      html += '<section class="card event"><h2 style="margin-top:0">كم باقي على ' + e.name + '؟</h2><div class="when">' + gdate(g) + ' · ' + hdate(g) + '</div>' + cdHTML(k, i === 0) +
        '<div class="big hide today-msg" id="td-' + k + '">' + e.hi + '</div>' +
        calBtn(k, [{ uid: "hesba-" + k, date: g, title: e.name, note: "حسبة: حسب تقويم أم القرى، والإعلان الرسمي برؤية الهلال" }], "hesba-" + k + ".ics") + '</section>';
    });
    $("out").setAttribute("aria-live", "off");
    $("out").innerHTML = html + '<p class="note">حسب تقويم أم القرى، والإعلان الرسمي برؤية الهلال</p>';
    startTicks();
  };

  // ---- copy result as text, clear form ----
  var resultText = function () {
    var lines = [];
    ["out", "o1", "o2", "r1", "r2", "r3"].forEach(function (id) {
      var c = $(id); if (!c) return;
      c.querySelectorAll(".card").forEach(function (card) {
        var t = card.querySelector(".tag"), b = card.querySelector(".big");
        if (t) lines.push(t.textContent + (b ? ": " + b.textContent : ""));
        else if (b) lines.push(b.textContent);
        card.querySelectorAll(".row").forEach(function (r) { lines.push(r.children[0].textContent + ": " + r.children[1].textContent); });
      });
    });
    return lines.length ? document.querySelector("h1").textContent + "\n" + lines.join("\n") + "\n" + H.shareURL() : "";
  };
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-copy],[data-reset]");
    if (!t) return;
    if (t.hasAttribute("data-copy")) { var txt = resultText(); if (txt) H.copy(txt, "تم نسخ النتيجة"); else H.toast("لا توجد نتيجة"); }
    else { try { localStorage.removeItem(KEY); } catch (x) {} location.href = location.pathname; }
  });

  // ---- home: date line, next paydays, tool search, recently used ----
  var norm = function (x) { return (x || "").toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي"); };
  pages.index = function () {
    var t = today(), now = Date.now();
    $("todayLine").textContent = gdate(t) + " · " + hdate(t);
    $("homePay").innerHTML = [["gov", "salary-date"], ["citizen", "citizen-account"], ["ssd", "social-security"]].map(function (x) {
      var it = PAY[x[0]], p = C.nextPaydays(it.day, it.shift, now, 1)[0];
      return '<a class="row" href="' + x[1] + '.html"><span>' + it.name + '</span><b>' + left(p, t) + ' <small>' + gshort(p) + '</small></b></a>';
    }).join("");
    var recent = []; try { recent = JSON.parse(localStorage.getItem("hesba:recent") || "[]"); } catch (e) {}
    var box = $("recent");
    recent.forEach(function (slug) {
      var a = document.querySelector('.grp a.tool[href="' + slug + '.html"]');
      if (a) box.appendChild(a.cloneNode(true));
    });
    $("recentBox").classList.toggle("hide", !box.children.length);
    var q = $("q");
    q.addEventListener("input", function () {
      var v = norm(q.value.trim()), any = false;
      document.querySelectorAll(".pick").forEach(function (p) { p.classList.toggle("hide", !!v || (p.id === "recentBox" && !box.children.length)); });
      document.querySelectorAll(".grp").forEach(function (g) {
        var shown = 0;
        g.querySelectorAll("a.tool").forEach(function (a) { var ok = !v || norm(a.textContent).indexOf(v) >= 0; a.classList.toggle("hide", !ok); if (ok) shown++; });
        g.classList.toggle("hide", !shown); if (shown) any = true;
      });
      $("noHit").classList.toggle("hide", any);
    });
  };

  var page = document.body.dataset.page;
  // A date page left open past midnight loads the new day; calculators keep what was typed.
  var opened = C.dateKey(today());
  var newDay = function () { if (!document.hidden && C.dateKey(today()) !== opened && ["paydays", "events", "today", "index"].indexOf(page) >= 0 && !($("q") && $("q").value)) location.reload(); };
  document.addEventListener("visibilitychange", newDay); addEventListener("pageshow", newDay); setInterval(newDay, 30000);
  if (page !== "index") {
    var slug = KEY.replace("hesba:", "");
    try {
      var r = JSON.parse(localStorage.getItem("hesba:recent") || "[]").filter(function (x) { return x !== slug; });
      r.unshift(slug); localStorage.setItem("hesba:recent", JSON.stringify(r.slice(0, 4)));
    } catch (e) {}
  }
  if (pages[page]) pages[page]();
})();
