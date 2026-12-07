// Page logic. Each page sets <body data-page="..."> (and data-items for countdown pages).
(function () {
  "use strict";
  var C = window.HesbaCalc, H = window.Hesba;
  var $ = function (id) { return document.getElementById(id); };
  var num = function (id) { var v = parseFloat($(id).value); return isFinite(v) && v > 0 ? v : 0; };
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
  var bind = function (ids, fn) {
    ids.forEach(function (id) { var e = $(id); if (e) { e.addEventListener("input", fn); e.addEventListener("change", fn); } });
    fn();
  };
  var today = function () { return C.riyadhToday(Date.now()); };
  var W = { y: ["سنة", "سنتان", "سنوات", "سنة"], m: ["شهر", "شهران", "أشهر", "شهرًا"], d: ["يوم", "يومان", "أيام", "يومًا"] };
  var cnt = function (n, k) { var w = W[k], s = H.fmt(n, 0); return n === 2 ? w[1] : (n >= 3 && n <= 10 ? s + " " + w[2] : s + " " + (n === 1 || n === 0 || n % 100 > 10 ? (n % 100 > 10 ? w[3] : w[0]) : w[0])); };
  var ymd = function (a) { return cnt(a.y, "y") + "، " + cnt(a.m, "m") + "، " + cnt(a.d, "d"); };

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
        years = C.ymdToYears(y, m, d); label = ymd({ y: y, m: m, d: d });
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
    bind(["cash", "gold", "trade", "invest", "owed", "debts", "price", "greg"], function () {
      var z = C.zakat({ cash: num("cash"), gold: num("gold"), trade: num("trade"), invest: num("invest"), owed: num("owed"), debts: num("debts"), goldPrice: num("price"), gregorian: $("greg").checked });
      if (!z.assets) return out('<p class="note">أدخل أموالك</p>');
      var h = '<div class="card res"><div class="tag">الزكاة الواجبة</div><div class="big">' + H.money(z.zakat) + '</div>' +
        row("إجمالي الأموال", H.money(z.assets)) + row("صافي الأموال بعد الديون", H.money(z.net)) +
        row("نسبة الزكاة", H.fmt(z.rate, 4) + "%");
      if (z.checked) h += row("النصاب (85 جرام ذهب)", H.money(z.nisab)) + row("بلغ النصاب؟", z.due ? "نعم" : "لا", z.due ? "" : "bad");
      else h += '<p class="note">أدخل سعر جرام الذهب للتحقق من النصاب</p>';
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
      $("feeLabel").textContent = pct ? "رسوم إدارية (%) حتى 1%" : "رسوم إدارية (ريال)";
      if (!amount || !months) return out('<p class="note">أدخل المبلغ والمدة</p>');
      var r = C.finance({ amount: amount, rate: num("rate"), months: months, feeType: $("feeType").value, fee: num("fee") });
      out('<div class="card res"><div class="tag">القسط الشهري</div><div class="big">' + H.money(r.monthly) + '</div>' +
        row("إجمالي الربح", H.money(r.profit)) + row("إجمالي السداد", H.money(r.total)) +
        (r.fee ? row("الرسوم الإدارية", H.money(r.fee)) + row("المبلغ الصافي", H.money(r.net)) : "") +
        row("معدل النسبة السنوي", H.fmt(r.apr, 2) + "%") +
        '<p class="note">المعدل السنوي يحسب الرصيد المتناقص بعد الرسوم</p></div>');
    });
  };

  // ---- countdown cards (paydays, events) ----
  var PAY = {
    gov: { name: "رواتب الموظفين الحكوميين", day: 27, shift: true, note: "27 من كل شهر ميلادي" },
    citizen: { name: "حساب المواطن", day: 10, shift: true, note: "10 من كل شهر ميلادي" },
    ssd: { name: "الضمان الاجتماعي المطور", day: 1, shift: true, note: "1 من كل شهر ميلادي" },
    pension: { name: "معاشات التقاعد", day: 1, shift: false, note: "1 من كل شهر ميلادي" }
  };
  var cdHTML = function (id) {
    return '<div class="bigc" id="cd-' + id + '"><div><b data-k="days">0</b><small>يوم</small></div><div><b data-k="hours">0</b><small>ساعة</small></div><div><b data-k="minutes">0</b><small>دقيقة</small></div></div>';
  };
  var ticks = [];
  var tick = function () {
    var now = Date.now();
    ticks.forEach(function (t) {
      var box = $("cd-" + t.id); if (!box) return;
      var c = C.countdown(t.target, now);
      box.querySelector('[data-k="days"]').textContent = c.days;
      box.querySelector('[data-k="hours"]').textContent = c.hours;
      box.querySelector('[data-k="minutes"]').textContent = c.minutes;
      var isToday = t.target <= now;
      box.classList.toggle("hide", isToday);
      var tl = $("td-" + t.id); if (tl) tl.classList.toggle("hide", !isToday);
    });
  };
  var startTicks = function () { tick(); setInterval(tick, 1000); };

  pages.paydays = function () {
    var items = document.body.dataset.items.split(","), big = items.length === 1, now = Date.now(), html = "";
    items.forEach(function (key) {
      var it = PAY[key], list = C.nextPaydays(it.day, it.shift, now, 12), first = list[0];
      ticks.push({ id: key, target: C.midnightRiyadh(first) });
      html += '<section class="card event"><h' + (big ? 2 : 3) + '>' + it.name + '</h' + (big ? 2 : 3) + '>' +
        '<div class="when">' + gdate(first) + ' · ' + hdate(first) + '</div>' + cdHTML(key) +
        '<div class="big hide" id="td-' + key + '" style="text-align:center">اليوم</div>' +
        '<details' + (big ? " open" : "") + '><summary>المواعيد القادمة</summary><table><tr><th>التاريخ</th><th>اليوم</th><th>الهجري</th></tr>' +
        list.map(function (p, i) { return '<tr' + (i === 0 ? ' class="now"' : '') + '><td>' + gshort(p) + '</td><td>' + gdate(p).split(" ")[0].replace("،", "") + '</td><td>' + hdate(p) + '</td></tr>'; }).join("") +
        '</table></details></section>';
    });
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
    });
    bind(["hd", "hm", "hy"], function () {
      var g = C.findHijri(Math.round(num("hy")), Math.round(num("hm")), Math.round(num("hd")));
      $("o2").innerHTML = g ? '<div class="card res"><div class="tag">التاريخ الميلادي</div><div class="big">' + gdate(g) + '</div>' + row("بصيغة رقمية", gshort(g)) + '</div>'
        : '<p class="note">تاريخ غير صحيح (السنة من 1300 إلى 1600)</p>';
    });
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
    ramadan: { name: "رمضان", find: function (t) { return C.nextHijriEvent(t, 9, 1); }, hint: "أول يوم رمضان" },
    fitr: { name: "عيد الفطر", find: function (t) { return C.nextHijriEvent(t, 10, 1); }, hint: "1 شوال" },
    adha: { name: "عيد الأضحى", find: function (t) { return C.nextHijriEvent(t, 12, 10); }, hint: "10 ذو الحجة" },
    national: { name: "اليوم الوطني", find: function (t) { return C.nextFixedEvent(t, 9, 23); }, hint: "23 سبتمبر" },
    founding: { name: "يوم التأسيس", find: function (t) { return C.nextFixedEvent(t, 2, 22); }, hint: "22 فبراير" }
  };
  pages.events = function () {
    var items = document.body.dataset.items.split(","), t = today(), html = "";
    items.forEach(function (k) {
      var e = EV[k], g = e.find(t);
      ticks.push({ id: k, target: C.midnightRiyadh(g) });
      html += '<section class="card event"><h2 style="margin-top:0">كم باقي على ' + e.name + '؟</h2><div class="when">' + gdate(g) + ' · ' + hdate(g) + '</div>' + cdHTML(k) +
        '<div class="big hide" id="td-' + k + '" style="text-align:center">اليوم</div></section>';
    });
    $("out").innerHTML = html + '<p class="note">حسب تقويم أم القرى، والإعلان الرسمي برؤية الهلال</p>';
    startTicks();
  };

  var page = document.body.dataset.page;
  if (pages[page]) pages[page]();
})();
