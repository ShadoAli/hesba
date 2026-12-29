// Page logic. Each page sets <body data-page="..."> (and data-items for countdown pages).
(function () {
  "use strict";
  var C = window.HesbaCalc, H = window.Hesba;
  var $ = function (id) { return document.getElementById(id); };
  // The number in a field. One comma with one or two digits after it is a decimal point (2,5 is 2.5, not 25; 1234,50 is 1234.5).
  var readNum = function (e) {
    if (e._grouped) return C.parseNum(e.value);          // 1,234 as we wrote it, less one digit, is 123
    return C.parseNum(e.value.trim().replace(/^([\d٠-٩۰-۹]+)[,،]([\d٠-٩۰-۹]{1,2})(\s*(?:[%٪]|ألف|الف|آلاف|الاف|مليون|ملايين)?)$/, "$1.$2$3"));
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
  var NOW = { end: 1, asof: 1, from: 1 };                           // dates that start as today: remembered for that day only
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
    bound.forEach(function (b) { if (b.store) { var e = $(b.id), v = valOf(e); if (v !== "" || e.defaultValue && e.type !== "checkbox") o[b.id] = v; } });          // a field that starts filled and was emptied stays empty
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
  };
  H.shareURL = function () {
    var q = new URLSearchParams(), any = false;
    bound.forEach(function (b) {
      var e = $(b.id), v = valOf(e);
      if (e.closest(".hide")) return;
      if (v === "") { if (e.defaultValue && e.type !== "checkbox") q.set(b.id, ""); return; }
      if (e.tagName !== "SELECT" || KEY === "hesba:holidays" || !e.options[e.selectedIndex].defaultSelected && e.selectedIndex > 0) any = true;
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
    if (n === 1) return w[0] + (k === "y" ? " واحدة" : " واحد");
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
  // after "بعد", "خلال" or "بدل": يومين, not يومان
  var gen = function (n, k) { return n === 2 ? W[k][1].replace(/ان$/, "ين") : cnt(n, k); };
  var daysTxt = function (n) { return n === Math.round(n) ? gen(n, "d") : H.fmt(n, 2) + " يوم"; };

  var pages = {};

  // ---- end of service ----
  pages["end-of-service"] = function () {
    $("end").value = iso(today());
    var sync = function () {
      var byDates = $("mode").value === "dates";
      $("gDates").classList.toggle("hide", !byDates);
      $("gSpan").classList.toggle("hide", byDates);
    };
    bind(["mode", "start", "end", "yy", "mm", "dd", "off", "wage", "reason"], function () {
      sync();
      var wage = num("wage"), off = num("off"), years, label;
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
      if (off && off / 365 >= years) return out('<p class="bad">أيام الإجازة أطول من الخدمة</p>');
      years -= off / 365;          // art. 116: the contract stands still beyond 20 days of unpaid leave
      var r = C.eos(years, wage, $("reason").value);
      var h = '<div class="card res"><div class="tag">مكافأة نهاية الخدمة</div><div class="big">' + H.money(r.total) + '</div>' +
        row("مدة الخدمة", label) + (off ? row("تُخصم منها إجازة", cnt(Math.round(off), "d")) : "") + row("بالسنوات", H.fmt(years, 2)) + ($("reason").value === "a80" ? row("في هذه الحالة", "لا مكافأة", "bad") :
        row("أول 5 سنوات (نصف شهر لكل سنة)", H.money(r.first)) +
        (r.rest ? row("بعد 5 سنوات (شهر لكل سنة)", H.money(r.rest)) : "") +
        row("المكافأة الكاملة", H.money(r.full)));
      if ($("reason").value === "resign") {
        var fr = r.fraction === 0 ? "لا شيء" : r.fraction === 1 ? "كاملة" : r.fraction > 0.5 ? "ثلثان" : "ثلث";
        h += row("نسبة الاستقالة", fr, r.fraction === 0 ? "bad" : "");
      }
      out(h + '<p class="note">وفق المواد 84 و85 و80 و81 من نظام العمل</p></div>');
    });
  };

  // ---- salary / GOSI ----
  pages.salary = function () {
    bind(["basic", "housing", "other", "nat", "pre"], function () {
      var saudi = $("nat").value === "s", civil = $("nat").value === "c";
      $("gPre").classList.toggle("hide", !saudi);
      var basic = num("basic"), housing = num("housing"), other = num("other");
      if (!basic && !housing && !other) return out('<p class="note">أدخل الراتب</p>');
      var t = today();
      var g = C.gosi({ basic: basic, housing: housing, other: other, saudi: saudi, civil: civil, preJuly2024: $("pre").value === "y", today: t });
      var h = '<div class="card res"><div class="tag">صافي الراتب</div><div class="big">' + H.money(g.net) + '</div>' +
        row("إجمالي الراتب", H.money(g.gross)) +
        row((civil ? "خصم التقاعد (" : "خصم التأمينات (") + H.fmt(g.empRate, 2) + "%)", H.money(g.deduction)) +
        row(civil ? "الراتب الأساسي" : "الأجر الخاضع للتأمينات", H.money(g.wage)) +
        (!civil && g.wage >= C.GOSI_CAP ? '<p class="note">الحد الأعلى 45,000 ريال</p>' : "") + '</div>' +
        '<div class="card"><div class="tag">على صاحب العمل</div>' +
        row("نسبة صاحب العمل (" + H.fmt(g.employerRate, 2) + "%)", H.money(g.employerContribution)) +
        row("التكلفة الإجمالية", H.money(g.employerCost)) + '</div>' +
        (civil ? '<p class="note">حسب نظام التقاعد المدني والعسكري</p>' : '<p class="note">النسب حسب نظام التأمينات الاجتماعية، تحقق من تطبيق تأميناتي</p>');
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

  // ---- electricity ----
  pages.electricity = function () {
    // From February 2027 the bill in hand is already on the new prices: start from the units used instead.
    if (C.dateKey(today()) >= C.dateKey({ y: 2027, m: 2, d: 1 })) { $("mode").value = "kwh"; if (stored) delete stored.mode; }
    bind(["mode", "kwh", "bill", "amp"], function () {
      var byBill = $("mode").value === "bill", size = +$("amp").value, kwh = num("kwh");
      $("gKwh").classList.toggle("hide", byBill); $("gBill").classList.toggle("hide", !byBill);
      if (byBill) {
        if (!num("bill")) return out('<p class="note">أدخل مبلغ الفاتورة</p>');
        kwh = C.powerKwh(num("bill"), size); if (kwh === null) return out('<p class="bad">المبلغ أقل من خدمة العداد</p>');
      } else if (!(readNum($("kwh")) >= 0) || !$("kwh").value.trim()) return out('<p class="note">أدخل الاستهلاك</p>');
      var a = C.powerBill(kwh, size, "after"), b = C.powerBill(kwh, size, "before"), more = Math.round((a.total - b.total) * 100) / 100;
      out('<div class="card res"><div class="tag">فاتورتك من 1 يناير 2027</div><div class="big">' + H.money(a.total) + '</div>' +
        row("الزيادة", H.money(more)) + row("نسبة الزيادة", H.fmt(more / b.total * 100, 0) + "%") + (byBill ? row("الاستهلاك التقريبي", H.fmt(Math.round(kwh), 0) + " ك.و.س") : "") +
        row("قيمة الاستهلاك", H.money(a.use)) + row("التعريفة الثابتة", H.money(a.fee)) + row("ضريبة القيمة المضافة 15%", H.money(a.vat)) + '</div>' +
        '<div class="card"><div class="tag">حتى 31 ديسمبر 2026</div>' + row("قيمة الاستهلاك", H.money(b.use)) + row("خدمة العداد", H.money(b.fee)) + row("ضريبة القيمة المضافة 15%", H.money(b.vat)) + row("الإجمالي", H.money(b.total)) + '</div>');
    });
  };

  // ---- water ----
  pages.water = function () {
    bind(["m3", "pipe", "sewer"], function () {
      if (!(readNum($("m3")) >= 0) || !$("m3").value.trim()) return out('<p class="note">أدخل الاستهلاك</p>');
      var sewer = $("sewer").value === "y", b = C.waterBill(num("m3"), +$("pipe").value, sewer);
      out('<div class="card res"><div class="tag">فاتورتك من 1 يناير 2027</div><div class="big">' + H.money(b.total) + '</div>' +
        row("المياه", H.money(b.water)) + (sewer ? row("الصرف الصحي", H.money(b.sewer)) : "") + row("الرسم الثابت", H.money(b.fee)) + row("ضريبة القيمة المضافة 15%", H.money(b.vat)) + '</div>' +
        '<div class="card"><div class="tag">الاستهلاك وحده، بلا رسوم ولا ضريبة</div>' + row("حتى 31 ديسمبر 2026", H.money(b.useBefore)) + row("من 1 يناير 2027", H.money(b.use)) + '</div>');
    });
  };

  // ---- weighted admission score ----
  pages["weighted-score"] = function () {
    bind(["school", "qudurat", "tahsili", "goal", "track", "w1", "w2", "w3"], function () {
      var own = $("track").value === "own", w = own ? [num("w1"), num("w2"), num("w3")] : $("track").value.split("-").map(Number);
      $("gOwn").classList.toggle("hide", !own); $("gTahsili").classList.toggle("hide", !w[2]);
      if (Math.abs(w[0] + w[1] + w[2] - 100) > 0.001) return out('<p class="bad">مجموع الأوزان يجب أن يكون 100</p>');
      var v = [num("school"), num("qudurat"), w[2] ? num("tahsili") : 0], goal = w[2] ? num("goal") : 0;
      if (v.concat(goal).some(function (x) { return x > 100; })) return out('<p class="bad">أعلى درجة 100</p>');
      if ((w[0] && !v[0]) || (w[1] && !v[1])) return out('<p class="note">أدخل نسبة الثانوية ودرجة القدرات</p>');
      var need = goal ? C.tahsiliFor(goal, v, w) : null, h = "";
      if (v[2] || !w[2]) h = '<div class="card res"><div class="tag">النسبة الموزونة</div><div class="big">' + H.fmt(C.weighted(v, w), 2) + '%</div>' +
        ["من الثانوية", "من القدرات", "من التحصيلي"].map(function (l, i) { return w[i] ? row(l + " (" + H.fmt(w[i], 2) + "%)", H.fmt(v[i] * w[i] / 100, 2)) : ""; }).join("") + '</div>';
      if (need !== null) h += '<div class="card' + (h ? "" : " res") + '"><div class="tag">لتصل إلى ' + H.fmt(goal, 2) + '%</div>' + (need > 100 ? '<p class="bad">لا تكفي درجة تحصيلي كاملة، أقصى ما تصل إليه ' + H.fmt(C.weighted([v[0], v[1], 100], w), 2) + '%</p>'
        : row("درجة التحصيلي المطلوبة", H.fmt(Math.max(0, Math.ceil(need * 100 - 1e-6) / 100), 2))) + '</div>';
      out(h || '<p class="note">أدخل درجة التحصيلي، أو النسبة المستهدفة</p>');
    });
  };

  // ---- grade point average ----
  pages.gpa = function () {
    var N = 12, ids = ["scale", "had", "hadHours"]; for (var i = 1; i <= N; i++) ids.push("h" + i, "g" + i);
    bind(ids, function () {
      var scale = +$("scale").value, list = [], last = 0, half = false;
      for (var i = 1; i <= N; i++) { var hrs = num("h" + i), g = $("g" + i).value; if (hrs || g) last = i; if (hrs && g) list.push({ hours: hrs, grade: g }); else if (hrs || g) half = true; }
      for (i = 1; i <= N; i++) $("c" + i).classList.toggle("hide", i > Math.max(5, last + 1));          // one empty row is always ready
      var had = num("had"), hadHours = num("hadHours"), given = readNum($("had")) !== null;          // 0 is an average too
      if (had > scale) return out('<p class="bad">المعدل السابق أعلى من ' + scale + '</p>');
      if (!list.length) return out('<p class="note">أدخل ساعات كل مادة وتقديرها</p>');
      var both = given && hadHours, r = C.gpa(list, scale, both ? { gpa: had, hours: hadHours } : null);
      out('<div class="card res"><div class="tag">' + (both ? "المعدل التراكمي" : "المعدل الفصلي") + '</div><div class="big">' + H.fmt(r.total, 2) + '</div>' +
        row("التقدير", r.band) + (both ? row("المعدل الفصلي", H.fmt(r.term, 2)) : "") + row("النقاط", H.fmt(r.points, 2)) + row("ساعات الفصل", H.fmt(r.hours, 2)) + (both ? row("مجموع الساعات", H.fmt(r.all, 2)) : "") +
        (half ? '<p class="note">مادة ناقصة لم تُحسب</p>' : !both && (given || hadHours) ? '<p class="note">للتراكمي أدخل المعدل السابق وساعاته</p>' : "") + '</div>');
    });
  };

  // ---- finance ----
  pages.finance = function () {
    bind(["amount", "rate", "months", "feeType", "fee"], function () {
      var amount = num("amount"), months = Math.round(num("months"));
      var pct = $("feeType").value === "pct";
      $("feeLabel").textContent = pct ? "رسوم إدارية (%) حتى 0.5%" : "رسوم إدارية (ريال)";
      if (!amount || !months || !$("rate").value.trim()) return out('<p class="note">أدخل المبلغ والنسبة والمدة</p>');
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

  // ---- home finance ----
  pages.mortgage = function () {
    bind(["price", "down", "rate", "years", "wage"], function () {
      var price = num("price"), years = num("years");
      if (!price || !years || !$("rate").value.trim()) return out('<p class="note">أدخل سعر العقار والنسبة والمدة</p>');
      if (num("down") >= price) return out('<p class="bad">يجب أن تقل الدفعة الأولى عن السعر</p>');
      if (years > 40) return out('<p class="bad">المدة حتى 40 سنة</p>'); if (Math.round(years * 12) < 1) return out('<p class="bad">أدخل المدة بالسنوات</p>');
      var r = C.mortgage({ price: price, down: num("down"), rate: num("rate"), years: years, wage: num("wage") });
      out('<div class="card res"><div class="tag">القسط الشهري</div><div class="big">' + H.money(r.monthly) + '</div>' +
        row("مبلغ التمويل", H.money(r.amount)) + (r.downPct ? row("الدفعة الأولى من السعر", H.fmt(r.downPct, 1) + "%") : "") +
        row("إجمالي الربح", H.money(r.profit)) + row("إجمالي السداد", H.money(r.total)) +
        row("المتبقي بعد نصف المدة", H.money(r.half)) +
        (r.share ? row("القسط من راتبك", H.fmt(r.share, 1) + "%") : "") +
        row("ضريبة التصرفات العقارية 5%، على البائع (والمسكن الأول للمواطن معفى حتى مليون)", H.money(r.tax)) +
        '<p class="note">تقديري، بقسط ثابت طوال المدة</p></div>');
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
        row("رصيد سنة الخدمة الحالية", (r.accrued === Math.round(r.accrued) ? cnt(r.accrued, "d") : H.fmt(r.accrued, 2) + " يوم")) +
        (r.daily ? row("أجر اليوم (الشهري ÷ 30)", H.money(r.daily)) + row("بدل " + daysTxt(r.days), H.money(r.value)) : "") +
        (bal === null ? '<p class="note">الرصيد لهذه السنة وحدها، دون السنوات السابقة وما أخذته منها. إن عرفت رصيدك فأدخله</p>' : "") +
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
        '<p class="note">أجر الساعة تقديرًا = الراتب ÷ 30 ÷ ساعات الدوام (المادة 107). لا يشمل موظفي الدولة ولا العمالة المنزلية</p></div>');
    });
  };

  // ---- notice and resignation ----
  pages.notice = function () {
    $("from").value = iso(today());
    bind(["how", "from"], function () {
      var a = parseISO($("from").value), how = $("how").value;
      if (!a) return out('<p class="note">أدخل تاريخ التقديم</p>');
      var r = C.notice({ how: how, from: a }), res = how === "resign";
      out('<div class="card res"><div class="tag">' + (res ? "تُقبل تلقائيًا إن لم يُرد عليك" : "أقرب تاريخ لانتهاء العقد") + '</div><div class="big">' + gdate(r.end) + '</div>' +
        row("المدة", cnt(r.days, "d")) + (res ? row("آخر يوم للتراجع", gdate(r.undo)) + row("أقصى تاريخ إذا أُجّل القبول", gdate(r.latest)) : "") +
        '<p class="note">' + (res ? "المادة 79 مكرر" : "المادة 75، ما لم يحدد عقدك مدة أطول") + '</p></div>');
    });
  };

  // ---- domestic worker ----
  pages["domestic-worker"] = function () {
    $("end").value = iso(today());
    bind(["start", "end", "wage", "leave", "why"], function () {
      var a = parseISO($("start").value), b = parseISO($("end").value);
      if (!a || !b || !num("wage")) return out('<p class="note">أدخل التواريخ والأجر</p>');
      if (C.dateKey(b) < C.dateKey(a)) return out('<p class="bad">تاريخ النهاية قبل البداية</p>');
      var r = C.domestic({ start: a, end: b, wage: num("wage"), leave: num("leave"), why: $("why").value }), s = r.service;
      out('<div class="card res"><div class="tag">المستحق عند انتهاء العقد</div><div class="big">' + H.money(r.total) + '</div>' +
        row("مدة الخدمة", ymd({ y: s.years, m: s.months, d: s.days })) + row("مكافأة نهاية الخدمة", H.money(r.award)) + (num("leave") ? row("بدل الإجازة", H.money(r.leave)) : "") +
        row("تذكرة العودة", r.ticket === "worker" ? "على العامل" : "على صاحب العمل") + row("آخر موعد للدفع", gdate(r.payBy)) +
        ($("why").value !== "a36" && r.fours < 1 ? '<p class="note">المكافأة بعد 4 سنوات متتالية</p>' : "") + '<p class="note">يُضاف إليه ما لم يُدفع من الأجور. تقديري</p></div>');
    });
  };

  // ---- zakat al-fitr ----
  pages["zakat-fitr"] = function () {
    bind(["people", "price"], function () {
      var n = num("people"); if (n !== Math.round(n)) return out('<p class="bad">أدخل عددًا صحيحًا</p>'); var r = C.zakatFitr({ people: n, price: num("price"), today: today() });
      if (!n) return out('<p class="note">أدخل عدد أفراد الأسرة</p>');
      out('<div class="card res"><div class="tag">زكاة الفطر</div><div class="big">' + H.fmt(r.kg, 0) + ' كجم</div>' +
        row("لكل شخص", "صاع، نحو 3 كجم") + (r.cost ? row("ثمن الطعام", H.money(r.cost)) : "") +
        row("تُخرج من", gdate(r.from)) + row("آخر وقت", "قبل صلاة العيد") + row("عيد الفطر المتوقع", gdate(r.eid)) +
        '<p class="note">من قوت البلد كالأرز والتمر. الوزن تقريبي</p></div>');
    });
  };

  // ---- property tax and the broker ----
  pages["property-tax"] = function () {
    bind(["price", "first", "fee", "vat"], function () {
      if (!num("price")) return out('<p class="note">أدخل سعر العقار</p>');
      if (num("fee") > 100) return out('<p class="bad">أدخل العمولة كنسبة</p>');
      var r = C.property({ price: num("price"), first: $("first").checked, fee: num("fee"), vat: $("vat").checked });
      out('<div class="card res"><div class="tag">الضريبة المستحقة</div><div class="big">' + H.money(r.due) + '</div>' +
        (r.state ? row("الضريبة 5%", H.money(r.tax)) + row("تتحمل الدولة بشهادة المسكن الأول", H.money(r.state)) : "") +
        (r.fee ? row("عمولة الوسيط", H.money(r.fee)) : "") + (r.vat ? row("ضريبة القيمة المضافة على العمولة", H.money(r.vat)) : "") +
        (r.fee ? row("الضريبة مع العمولة", H.money(r.total)) : "") + '<p class="note">يسدد البائع الضريبة قبل الإفراغ</p></div>');
    });
  };

  // ---- petrol for a trip ----
  pages.fuel = function () {
    bind(["km", "perLitre", "fuel", "price", "people", "back"], function () {
      var own = $("fuel").value === "own"; $("gPrice").classList.toggle("hide", !own); if (num("people") % 1) return out('<p class="bad">أدخل عددًا صحيحًا من الأشخاص</p>');
      var r = C.trip({ km: num("km"), perLitre: num("perLitre"), price: own ? num("price") : C.FUEL[$("fuel").value], people: num("people"), back: $("back").checked });
      if (!r.km || !r.litres) return out('<p class="note">أدخل المسافة واستهلاك سيارتك</p>');
      if (!r.cost) return out('<p class="note">أدخل سعر اللتر</p>');
      out('<div class="card res"><div class="tag">تكلفة الوقود</div><div class="big">' + H.money(r.cost) + '</div>' +
        row("المسافة", H.fmt(r.km, 1) + " كم") + row("الوقود", H.fmt(r.litres, 1) + " لتر") + row("تكلفة الكيلومتر", H.money(r.perKm)) +
        (r.people > 1 ? row("على كل شخص", H.money(r.each)) : "") + '<p class="note">تقديري، والاستهلاك يتغير مع السرعة والزحام</p></div>');
    });
  };

  // ---- sick leave ----
  pages["sick-leave"] = function () {
    bind(["wage", "days", "used"], function () {
      var d = num("days"), u = num("used");
      if (d % 1 || u % 1) return out('<p class="bad">أدخل أيامًا كاملة</p>');
      if (!num("wage") || !d) return out('<p class="note">أدخل الأجر وأيام الإجازة</p>');
      if (d + u > 366) return out('<p class="bad">الأيام أكثر من سنة</p>');
      var r = C.sick({ wage: num("wage"), days: d, used: u });
      out('<div class="card res"><div class="tag">أجر الإجازة المرضية</div><div class="big">' + H.money(r.pay) + '</div>' +
        (r.full ? row("بأجر كامل", cnt(r.full, "d")) : "") + (r.part ? row("بثلاثة أرباع الأجر", cnt(r.part, "d")) : "") + (r.none ? row("دون أجر", cnt(r.none, "d")) : "") + (r.over ? row("فوق 120 يومًا", cnt(r.over, "d")) : "") +
        (r.cut > 0.005 ? row("ينقص من راتبك", H.money(r.cut)) : "") + (r.left ? row("يبقى لك هذه السنة", cnt(r.left, "d")) : "") +
        '<p class="note">أجر اليوم = الشهري ÷ 30. تقديري</p></div>');
    });
  };

  // ---- SANED ----
  pages.saned = function () {
    bind(["wage", "months", "left"], function () {
      var n = Math.round(num("months"));
      if (!num("wage")) return out('<p class="note">أدخل متوسط أجرك</p>');
      if (n > 12) return out('<p class="bad">المدة القصوى 12 شهرًا</p>');
      if (!n && readNum($("months")) !== null) return out('<p class="bad">أدخل من 1 إلى 12 شهرًا</p>');
      var r = C.saned({ wage: num("wage"), months: n || 12, left: parseISO($("left").value) });
      out('<div class="card res"><div class="tag">أول 3 أشهر، كل شهر</div><div class="big">' + H.money(r.first) + '</div>' +
        (r.months > 3 ? row("من الشهر الرابع، كل شهر", H.money(r.then)) : "") + row("المجموع خلال " + gen(r.months, "m"), H.money(r.total)) +
        (r.apply ? row(C.dateKey(r.apply) < C.dateKey(today()) ? "انتهت مهلة التقديم" : "آخر يوم للتقديم", gdate(r.apply)) : "") +
        (r.capped ? '<p class="note">بلغت الحد الأعلى: 9,000 ثم 7,500 ريال</p>' : "") + ((r.months > 3 ? r.then : r.first) < 2000 ? '<p class="note">قد يُطبَّق حد أدنى 2,000 ريال</p>' : "") + '<p class="note">تقديري، والقرار للتأمينات</p></div>');
    });
  };

  // ---- retirement pension ----
  pages.retirement = function () {
    bind(["old", "wage", "yy", "mm", "at", "birth"], function () {
      var old = $("old").value === "y", n = Math.round(num("yy") * 12 + num("mm")), t = today(), b = parseISO($("birth").value), since = C.monthsBetween({ y: 2024, m: 7, d: 3 }, t), at = old ? readNum($("at")) : null;
      $("gAt").classList.toggle("hide", !old);
      $("wage").parentNode.querySelector("span").textContent = old ? "متوسط أجرك المسجّل في آخر سنتين" : "متوسط أعلى أجورك المسجّلة (180 شهرًا)";
      if (!num("wage") || !n) return out('<p class="note">أدخل الأجر ومدة الاشتراك</p>');
      if (n > 720) return out('<p class="bad">المدة طويلة جدًا</p>');
      if (!old && n > since + 1) return out('<p class="bad">أقصى مدة منذ 3 يوليو 2024 هي ' + ymd({ y: Math.floor((since + 1) / 12), m: (since + 1) % 12, d: 0 }) + '</p>');
      if (at !== null && at > n) return out('<p class="bad">أشهرك حتى 3 يوليو 2024 أكثر من مدتك كلها</p>');
      if (at !== null && n - at > since + 1) return out('<p class="bad">أشهرك حتى 3 يوليو 2024 أقل من الممكن</p>');
      if (b && C.monthsBetween(b, t) - n < 180) return out('<p class="bad">المدة أطول من عمرك في العمل</p>');
      var r = C.retirement({ old: old, wage: num("wage"), months: n, at: at === null ? null : Math.round(at), birth: b, today: t }), notes = "", span = function (m) { return ymd({ y: Math.floor(m / 12), m: m % 12, d: 0 }); };
      var note = function (x) { notes += '<p class="note">' + x + '</p>'; }, low = r.pay === undefined ? r.now : r.pay;
      if (r.capped) note("الأجر الخاضع حتى 45,000 ريال");
      if (r.before) note("ما قبل 25 مارس 2001 محسوب بنسبة أقل، وقد تُضاف له زيادة عن المعالين");
      if (old && !r.once && low < 1983.75) note("قد يُرفع إلى الحد الأدنى 1,983.75 ريال");
      if (!old && !r.once && low < 4000) note("قد يُرفع إلى الحد الأدنى: من 2,000 إلى 4,000 ريال حسب مدة اشتراكك");
      if (!b && !old) return out('<p class="note">أدخل تاريخ ميلادك</p>');
      if (!b) return out('<div class="card res"><div class="tag">معاش ' + span(n) + '</div><div class="big">' + H.money(r.now) + ' شهريًا</div>' + row("المدة اللازمة للتقاعد المبكر", span(r.need)) + '<p class="note">أدخل تاريخ ميلادك لمعرفة موعد تقاعدك</p>' + notes + '</div>');
      var html = '<div class="card res"><div class="tag">' + (r.once ? (old ? "تعويض دفعة واحدة" : "تعويض بدل المعاش، على الأقل") : r.past ? "معاشك الآن" : "معاشك عند سن التقاعد") + '</div><div class="big">' + H.money(r.once || r.pay) + (r.once ? "" : " شهريًا") + '</div>' +
        row(r.past ? "بلغت سن التقاعد" : "موعد التقاعد", gdate(r.date)) + row("السن", r.hijri ? "60 سنة هجرية" : span(r.age)) + row("مدة اشتراكك حينها", span(r.months)) +
        (r.once ? '<p class="note">المعاش يحتاج ' + (old ? "10 سنوات" : "15 سنة") + ' اشتراك' + (r.months < 60 ? "" : old ? "، ويمكنك شراء المدة الناقصة" : "، ويُصرف التعويض أقساطًا أو دفعة واحدة") + '</p>' : "") + notes + '</div>';
      if (r.early) html += '<div class="card res"><div class="tag">التقاعد المبكر</div><div class="big">' + H.money(r.earlyPay) + ' شهريًا</div>' + row("أقرب موعد", C.dateKey(r.early) <= C.dateKey(t) ? "الآن" : gdate(r.early)) + row("المدة اللازمة", span(r.need)) +
        (r.less ? row("بعد خصم التقاعد المبكر", H.fmt(r.less, 2) + "%") : "") + '</div>';
      out(html + '<p class="note">تقديري، بافتراض استمرار اشتراكك وثبات أجرك</p>');
    });
  };

  // ---- social security amount ----
  pages.support = function () {
    bind(["dependants", "wages", "other", "assets"], function () {
      if (readNum($("dependants")) === null && !num("wages") && !num("other") && !num("assets")) return out('<p class="note">أدخل عدد التابعين (0 إن كنت وحدك)</p>');
      var n = num("dependants"); if (n !== Math.round(n)) return out('<p class="bad">أدخل عددًا صحيحًا</p>'); if (n > 40) return out('<p class="bad">عدد التابعين كبير جدًا</p>');
      var r = C.support({ dependants: n, wages: num("wages"), other: num("other"), assets: num("assets") });
      out('<div class="card res"><div class="tag">' + (r.pay ? "الضمان المتوقع" : "الدخل أعلى من الحد") + '</div><div class="big">' + H.money(r.pay) + (r.pay ? " شهريًا" : "") + '</div>' +
        row("الحد الأدنى لأسرتك", H.money(r.least)) + row("الدخل المحتسب", H.money(r.counted)) + (r.capped ? '<p class="note">أعلى مبلغ للأسرة 5,000 ريال</p>' : "") + '<p class="note">تقديري، والقرار للوزارة بعد دراسة الطلب</p></div>');
    });
  };

  // ---- citizen account amount ----
  pages.citizen = function () {
    bind(["adults", "minors", "income"], function () {
      if (readNum($("income")) === null) return out('<p class="note">أدخل دخل الأسرة (0 إن لم يوجد)</p>');
      var a = num("adults"), k = num("minors"); if (a !== Math.round(a) || k !== Math.round(k)) return out('<p class="bad">أدخل عددًا صحيحًا</p>'); if (a + k > 40) return out('<p class="bad">عدد التابعين كبير جدًا</p>');
      var r = C.citizen({ adults: a, minors: k, income: num("income") });
      out('<div class="card res"><div class="tag">' + (r.pay ? "الدعم المتوقع" : "الدخل أعلى من الحد") + '</div><div class="big">' + H.money(r.pay) + (r.pay ? " شهريًا" : "") + '</div>' +
        row("الدعم الكامل لأسرتك", H.money(r.full)) + row("يُصرف كاملًا حتى دخل", H.money(r.upto)) + row("ويتوقف فوق دخل", H.money(r.end)) + '<p class="note">تقديري، والقرار للبرنامج</p></div>');
    });
  };

  // ---- savings ----
  pages.savings = function () {
    bind(["mode", "monthly", "goal", "months", "rate", "initial"], function () {
      var goal = $("mode").value === "goal";
      $("gFv").classList.toggle("hide", goal); $("gGoal").classList.toggle("hide", !goal);
      var n = Math.round(num("months"));
      if (n > 1200) return out('<p class="bad">المدة طويلة جدًا</p>');
      if (num("rate") > 100) return out('<p class="bad">العائد السنوي حتى 100%</p>');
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
      var orig = $("mode").value === "orig", price = num("price"), p1 = num("p1");
      $("p2").parentNode.classList.toggle("hide", orig);
      if (!price || !p1) return out('<p class="note">أدخل السعر ونسبة الخصم</p>');
      if (orig) {
        if (p1 >= 100) return out('<p class="bad">النسبة أقل من 100%</p>');
        var o = C.originalPrice(price, p1);
        return out('<div class="card res"><div class="tag">السعر الأصلي</div><div class="big">' + H.money(o) + '</div>' + row("قيمة الخصم", H.money(o - price)) + '</div>');
      }
      if (p1 > 100 || num("p2") > 100) return out('<p class="bad">نسبة الخصم حتى 100%</p>');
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
    $("todayLine").textContent = "اليوم: " + gdate(t) + " الموافق " + hdate(t).replace(/ هـ$/, "\u00a0هـ");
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
        calBtn(k, [{ uid: "hesba-" + k, date: g, title: e.name, note: k === "national" || k === "founding" ? "حسبة: " + e.hint + " من كل عام" : "حسبة: حسب تقويم أم القرى، والإعلان الرسمي برؤية الهلال" }], "hesba-" + k + ".ics") + '</section>';
    });
    $("out").setAttribute("aria-live", "off");
    $("out").innerHTML = html + (items.some(function (k) { return k !== "national" && k !== "founding"; }) ? '<p class="note">حسب تقويم أم القرى، والإعلان الرسمي برؤية الهلال</p>' : "");
    startTicks();
  };

  // ---- official holidays ----
  var HOL = { fitr: "إجازة عيد الفطر", adha: "إجازة عيد الأضحى", national: "إجازة اليوم الوطني", founding: "إجازة يوم التأسيس" };
  pages.holidays = function () {
    var names = HOL;
    bind(["sector"], function () {
      var t = today(), gov = $("sector").value === "gov", span = function (a, b) { return C.dateKey(a) === C.dateKey(b) ? gdate(a) : gdate(a) + " إلى " + gdate(b); };
      var list = C.holidays(t, $("sector").value), html = list.map(function (h, i) {
        var n = C.daysBetween(t, h.start), on = n <= 0, k = h.k;
        return '<section class="card' + (i ? "" : " res") + '"><h2 style="margin-top:0">' + names[k] + '</h2><div class="big">' + (on ? "الآن" : n === 1 ? "غدًا" : "بعد " + gen(n, "d")) + '</div>' +
          row(h.days > 1 ? "من" : "التاريخ", gdate(h.start)) + (h.days > 1 ? row("إلى", gdate(h.end)) : "") + row("هجري", hdate(h.start)) + row("المدة", cnt(h.days, "d")) +
          (h.extra.length ? row("عطلة أيضًا", h.extra.map(gdate).join("<br>")) : "") + (gov && h.total > h.days ? row("مع نهاية الأسبوع", cnt(h.total, "d") + "<br>" + span(h.from, h.to)) : "") +
          (h.inEid ? '<p class="note">ضمن إجازة العيد، ولا يُعوَّض عنه</p>' : "") + '</section>';
      }).join("");
      out(html + calBtn("hol", list.map(function (h) {
        var l = []; for (var i = 0; i < h.days; i++) l.push({ uid: "hesba-hol-" + h.k + "-" + i, date: C.gregOf(C.noon(h.start) + i * 864e5), title: names[h.k], note: h.k === "fitr" || h.k === "adha" ? "حسبة: حسب تقويم أم القرى" : "حسبة" }); return l;
      }).reduce(function (a, b) { return a.concat(b); }, []), "hesba-holidays.ics") + '<p class="note">حسب تقويم أم القرى، وقد يصدر إعلان رسمي بغيرها</p>');
    });
  };

  // ---- school calendar ----
  pages.school = function () {
    var t = today(), list = C.school(t), last = list[list.length - 1];
    if (!last) return out('<p class="note">يُنشر التقويم القادم عند إعلانه</p>');
    var n = C.daysBetween(t, last.start);
    out(list.map(function (s, i) {
      var d = C.daysBetween(t, s.start), on = d <= 0;
      return '<section class="card' + (i ? "" : " res") + '"><h2 style="margin-top:0">' + (i === list.length - 1 ? "إجازة نهاية العام" : "إجازة " + s.name) + '</h2><div class="big">' + (on ? "الآن" : d === 1 ? "غدًا" : "بعد " + gen(d, "d")) + '</div>' +
        row("من", gdate(s.start)) + row("إلى", gdate(s.end)) + row("العودة", gdate(s.back)) + row("المدة", cnt(s.days, "d")) + '</section>';
    }).join("") + (n > 0 && list.length > 1 ? '<div class="card">' + row("باقي على نهاية العام الدراسي", cnt(n, "d")) + '</div>' : "") +
      calBtn("school", list.map(function (s, i) { return { uid: "hesba-school-" + C.dateKey(s.start), date: s.start, title: "بداية إجازة " + (i === list.length - 1 ? "نهاية العام" : s.name), note: "حسبة: التقويم الدراسي" }; })
        .concat(list.map(function (s) { return { uid: "hesba-school-back-" + C.dateKey(s.back), date: s.back, title: "العودة إلى المدارس", note: "حسبة: التقويم الدراسي" }; })), "hesba-school.ics") +
      '<p class="note">قد تضيف إدارة التعليم في منطقتك إجازات أخرى</p>');
  };

  // ---- copy result as text, clear form ----
  var resultText = function () {
    var lines = [], said = function (e) { var c = e.cloneNode(true); c.querySelectorAll("br").forEach(function (b) { b.replaceWith("، "); }); return c.textContent; };
    if (document.body.dataset.page === "holidays") lines.push($("sector").options[$("sector").selectedIndex].text);
    ["out", "o1", "o2", "r1", "r2", "r3"].forEach(function (id) {
      var c = $(id); if (!c) return;
      c.querySelectorAll(".card").forEach(function (card) {
        var t = card.querySelector(".tag") || card.querySelector("h2"), b = card.querySelector(".big");
        if (t) lines.push(t.textContent + (b ? ": " + b.textContent : ""));
        else if (b) lines.push(b.textContent);
        card.querySelectorAll(".row").forEach(function (r) { lines.push(r.children[0].textContent + ": " + said(r.children[1])); });
        card.querySelectorAll("p.bad").forEach(function (x) { lines.push(x.textContent); });
      });
    });
    return lines.length ? document.querySelector("h1").textContent + "\n" + lines.join("\n") + "\n" + H.shareURL() : "";
  };
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-copy],[data-reset]");
    if (!t) return;
    if (t.hasAttribute("data-copy")) { var txt = resultText(); if (txt) H.copy(txt, "تم نسخ النتيجة"); else H.toast("لا توجد نتيجة"); }
    else {
      try { localStorage.removeItem(KEY); if (!e.detail) sessionStorage.setItem("hesba:first", "1"); } catch (x) {}     // cleared with the keyboard: start again at the first field
      location.href = location.pathname;
    }
  });

  // ---- home: date line, next paydays, tool search, recently used ----
  pages.index = function () {
    var t = today(), now = Date.now();
    $("todayLine").textContent = gdate(t) + " · " + hdate(t);
    $("homePay").innerHTML = [["gov", "salary-date"], ["citizen", "citizen-account"], ["ssd", "social-security"]].map(function (x) {
      var it = PAY[x[0]], p = C.nextPaydays(it.day, it.shift, now, 1)[0];
      return '<a class="row" href="' + x[1] + '.html"><span>' + it.name + '</span><b>' + left(p, t) + ' <small>' + gshort(p) + '</small></b></a>';
    }).join("");
    var sector = "private"; try { sector = JSON.parse(localStorage.getItem("hesba:holidays") || "{}").sector || sector; } catch (e) {}          // the sector picked on the holidays page
    var hol = C.holidays(t, sector)[0]; if (hol) $("homePay").innerHTML += '<a class="row" href="holidays.html"><span>' + HOL[hol.k] + '</span><b>' + (C.daysBetween(t, hol.start) < 1 ? "الآن" : left(hol.start, t)) + ' <small>' + gshort(hol.start) + '</small></b></a>';
    var recent = []; try { recent = JSON.parse(localStorage.getItem("hesba:recent") || "[]"); } catch (e) {}
    var box = $("recent");
    recent.forEach(function (slug) {
      var a = document.querySelector('.grp a.tool[href="' + slug + '.html"]');
      if (a) box.appendChild(a.cloneNode(true));
    });
    $("recentBox").classList.toggle("hide", !box.children.length);
    var q = $("q");
    q.addEventListener("input", function () {
      var v = C.norm(q.value), any = false;
      document.querySelectorAll(".pick").forEach(function (p) { p.classList.toggle("hide", !!v || (p.id === "recentBox" && !box.children.length)); });
      document.querySelectorAll(".grp").forEach(function (g) {
        var shown = 0;
        g.querySelectorAll("a.tool").forEach(function (a) { var ok = !v || C.found([].map.call(a.children, function (x) { return x.textContent; }).join(" ") + " " + (a.dataset.w || ""), v); a.classList.toggle("hide", !ok); if (ok) shown++; });
        g.classList.toggle("hide", !shown); if (shown) any = true;
      });
      $("noHit").classList.toggle("hide", any);
    });
    q.addEventListener("keydown", function (e) {          // Enter opens the only tool left, or goes to the first of several
      if (e.key !== "Enter" || e.isComposing) return;
      var hits = [].filter.call(document.querySelectorAll(".grp a.tool"), function (x) { return !x.classList.contains("hide"); });
      if (!C.norm(q.value) || !hits.length) return;
      if (hits.length === 1) location.href = hits[0].href; else { e.preventDefault(); hits[0].focus(); }
    });
  };

  var page = document.body.dataset.page;
  try { if (sessionStorage.getItem("hesba:first")) { sessionStorage.removeItem("hesba:first"); var f1 = document.querySelector("main .field select, main .field input"); if (f1) f1.focus(); } } catch (e) {}
  // A date page left open past midnight loads the new day; calculators keep what was typed.
  var opened = C.dateKey(today());
  var newDay = function () { if (!document.hidden && C.dateKey(today()) !== opened && ["paydays", "events", "holidays", "school", "today", "index"].indexOf(page) >= 0 && !($("q") && $("q").value)) location.reload(); };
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
