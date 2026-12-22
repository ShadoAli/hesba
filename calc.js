// Pure calculation functions for Hesba. Works in the browser (window.HesbaCalc) and in node.
(function (root) {
  "use strict";
  var DAY = 86400000, HOUR = 3600000, RIYADH = 3 * HOUR;

  // ---- end of service (Saudi Labor Law, arts 84 and 85) ----
  function daysInGregMonth(y, m0) { return new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate(); }
  // a, b: {y, m (1-12), d}. Returns elapsed years, months, days (b after a).
  function diffYMD(a, b, monthLen) {
    var y = b.y - a.y, m = b.m - a.m, d = b.d - a.d;
    if (d < 0) { m--; var pm = b.m - 1, py = b.y; if (pm < 1) { pm = 12; py--; } d = b.d + Math.max(0, monthLen(py, pm) - a.d); }          // 31 Jan to 1 Mar: one month and one day, not one month less two
    if (m < 0) { y--; m += 12; }
    return { y: y, m: m, d: d };
  }
  function gregMonthLen(y, m) { return daysInGregMonth(y, m - 1); }
  // b is the last day worked, so it counts: 1 Jan 2016 to 31 Dec 2025 is ten years
  function serviceFromDates(a, b) {
    b = gregOf(noon(b) + DAY);
    var t = diffYMD(a, b, gregMonthLen);
    return { years: t.y, months: t.m, days: t.d, total: ymdToYears(t.y, t.m, t.d) };
  }
  function ymdToYears(y, m, d) { return y + m / 12 + d / 365; }
  // the same length in words when decimals were typed: 7.5 years is 7 years and 6 months
  function wholeYMD(y, m, d) {
    var t = y * 12 + m, w = Math.floor(t + 1e-9), x = Math.round(d + (t - w) * 30);
    return { y: Math.floor(w / 12), m: w % 12, d: x };
  }
  function eosAward(years, wage) {
    var first = Math.min(years, 5) * wage / 2;
    var rest = Math.max(years - 5, 0) * wage;
    return { first: first, rest: rest, full: first + rest };
  }
  function resignFraction(years) {
    if (years < 2) return 0;
    if (years <= 5) return 1 / 3;               // art. 85: "not more than five years"
    if (years < 10) return 2 / 3;
    return 1;
  }
  function eos(years, wage, reason) {
    var a = eosAward(years, wage);
    var f = reason === "resign" ? resignFraction(years) : 1;
    return { years: years, first: a.first, rest: a.rest, full: a.full, fraction: f, total: a.full * f };
  }

  // ---- GOSI ----
  function halalas(v) { return Math.round(v * 100 + 1e-6) / 100; }
  var GOSI_CAP = 45000;
  function dateKey(p) { return p.y * 10000 + p.m * 100 + p.d; }
  // annuity rate (percent) for employees registered on/after 3 Jul 2024; it steps up every 1 July
  function newEntrantRate(p) {
    var k = dateKey(p);
    if (k >= 20280701) return 11;
    if (k >= 20270701) return 10.5;
    if (k >= 20260701) return 10;
    if (k >= 20250701) return 9.5;
    return 9;
  }
  function gosi(o) {
    var basic = o.basic || 0, housing = o.housing || 0, other = o.other || 0;
    var wage = Math.min(basic + housing, GOSI_CAP);
    var annEmp = 0, saned = 0, annEr = 0, hazards = 2, sanedEr = 0;
    if (o.saudi) {
      var rate = o.preJuly2024 ? 9 : newEntrantRate(o.today);
      annEmp = rate; saned = 0.75; annEr = rate; sanedEr = 0.75;
    } else { hazards = 2; }
    var empRate = annEmp + saned;
    var erRate = annEr + hazards + sanedEr;
    var deduction = halalas(wage * empRate / 100), er = halalas(wage * erRate / 100);          // rounded first, so the parts add up to the salary
    var gross = basic + housing + other;
    return {
      wage: wage, empRate: empRate, annuityRate: annEmp, sanedRate: saned,
      deduction: deduction, net: gross - deduction, gross: gross,
      employerRate: erRate, employerContribution: er,
      employerCost: gross + er
    };
  }

  // ---- zakat ----
  function zakat(o) {
    var assets = (o.cash || 0) + (o.gold || 0) + (o.trade || 0) + (o.invest || 0) + (o.owed || 0);
    var net = assets - (o.debts || 0);
    var price = o.goldPrice || 0;
    // cash and trade goods: the lower of 85 g gold and 595 g silver (ZATCA's guide); gold alone: 85 g gold
    var goldOnly = (o.gold || 0) > 0 && assets === o.gold, silver = goldOnly ? 0 : o.silverPrice || 0;
    var metal = silver > 0 && (!price || 595 * silver < 85 * price) ? "silver" : "gold";
    var nisab = metal === "silver" ? 595 * silver : 85 * price;
    // with the gold price only, a sum below the gold nisab may still be above the silver one: not decided yet
    var checked = nisab > 0 && (metal === "silver" || goldOnly || silver > 0 || net >= nisab);
    var rate = o.gregorian ? 2.5775 : 2.5;
    var due = net > 0 && (!checked || net >= nisab);
    return { assets: assets, net: net, nisab: nisab, metal: metal, goldOnly: goldOnly, checked: checked, rate: rate, due: due, zakat: due ? net * rate / 100 : 0 };
  }

  // ---- VAT 15% ----
  function vatAdd(amount) { var v = amount * 0.15; return { before: amount, vat: v, total: amount + v }; }
  function vatExtract(total) { var b = total / 1.15; return { before: b, vat: total - b, total: total }; }

  // ---- personal finance ----
  function financeFlat(amount, ratePct, months) {
    var profit = amount * (ratePct / 100) * (months / 12);
    var total = amount + profit;
    return { profit: profit, total: total, monthly: months > 0 ? total / months : 0 };
  }
  // yearly rate (percent) as SAMA defines it: the effective yearly rate that brings n payments of pay back to the net received now
  function apr(net, pay, n) {
    if (!(net > 0) || !(pay > 0) || !(n > 0) || net >= pay * n) return 0;
    function pv(r) { return r === 0 ? pay * n : pay * (1 - Math.pow(1 + r, -n)) / r; }
    var lo = 1e-9, hi = 1; // pv decreases as r grows
    for (var i = 0; i < 200; i++) {
      var mid = (lo + hi) / 2;
      if (pv(mid) > net) lo = mid; else hi = mid;
    }
    return (Math.pow(1 + (lo + hi) / 2, 12) - 1) * 100;
  }
  function finance(o) {
    var f = financeFlat(o.amount, o.rate, o.months);
    var fee = o.feeType === "amount" ? (o.fee || 0) : o.amount * (o.fee || 0) / 100;
    var cap = Math.min(o.amount * 0.005, 2500);          // SAMA since 20 Feb 2026, not for real estate
    var net = o.amount - fee;
    return { profit: f.profit, total: f.total, monthly: f.monthly, fee: fee, feeCap: cap, feeOver: fee > cap + 0.005, net: net, apr: apr(net, f.monthly, o.months) };
  }

  // ---- paydays ----
  function weekdayOf(y, m1, d) { return new Date(Date.UTC(y, m1 - 1, d)).getUTCDay(); } // 0 Sun .. 6 Sat
  // shift: true => Friday -> Thursday before, Saturday -> Sunday after; "before" => both -> Thursday before (pensions)
  function payday(y, m1, d, shift) {
    var t = Date.UTC(y, m1 - 1, d);
    if (shift) {
      var w = new Date(t).getUTCDay();
      if (w === 5) t -= DAY; else if (w === 6) t += shift === "before" ? -2 * DAY : DAY;
    }
    var x = new Date(t);
    return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() };
  }
  function riyadhToday(nowMs) {
    var x = new Date(nowMs + RIYADH);
    return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() };
  }
  function midnightRiyadh(p) { return Date.UTC(p.y, p.m - 1, p.d) - RIYADH; }
  function nextPaydays(day, shift, nowMs, count) {
    var t = riyadhToday(nowMs), out = [], k = dateKey(t);
    for (var i = -1; out.length < count && i < count + 3; i++) {
      var mm = t.m + i, yy = t.y;
      while (mm < 1) { mm += 12; yy--; }
      while (mm > 12) { mm -= 12; yy++; }
      var p = payday(yy, mm, day, shift);
      if (dateKey(p) >= k) out.push(p);
    }
    return out;
  }
  function countdown(targetMs, nowMs) {
    var diff = Math.max(0, targetMs - nowMs);
    return { days: Math.floor(diff / DAY), hours: Math.floor(diff % DAY / HOUR), minutes: Math.floor(diff % HOUR / 60000), seconds: Math.floor(diff % 60000 / 1000) };
  }

  // ---- hijri (Umm al-Qura via Intl) ----
  var HF = null;
  function hf() {
    if (!HF) HF = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC" });
    return HF;
  }
  function noon(p) { return Date.UTC(p.y, p.m - 1, p.d, 12); }
  function hijriOf(ms) {
    var p = {};
    hf().formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return { y: +p.year, m: +p.month, d: +p.day };
  }
  function gregOf(ms) { var x = new Date(ms); return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() }; }
  // Hijri {y,m,d} -> Gregorian {y,m,d}, or null if the date does not exist
  function findHijri(y, m, d) {
    if (y < 1300 || y > 1600 || m < 1 || m > 12 || d < 1 || d > 30) return null;
    var est = Date.UTC(2025, 5, 26) + ((y - 1447) * 354.367 + (m - 1) * 29.53 + (d - 1)) * DAY;
    var base = Math.floor(est / DAY) * DAY + 12 * HOUR;
    for (var i = -25; i <= 25; i++) {
      var t = base + i * DAY, h = hijriOf(t);
      if (h.y === y && h.m === m && h.d === d) return gregOf(t);
    }
    return null;
  }
  function hijriMonthLen(y, m) { return findHijri(y, m, 30) ? 30 : 29; }
  function hijriMonthLenSafe(y, m) { return hijriMonthLen(y, m); }
  // next occurrence (today included) of a Hijri month/day; returns Gregorian {y,m,d}
  function nextHijriEvent(todayG, hm, hd) {
    var hy = hijriOf(noon(todayG)).y, k = dateKey(todayG);
    for (var i = 0; i < 3; i++) {
      var g = findHijri(hy + i, hm, hd);
      if (g && dateKey(g) >= k) return g;
    }
    return null;
  }
  function nextFixedEvent(todayG, m, d) {
    var g = { y: todayG.y, m: m, d: d };
    if (dateKey(g) < dateKey(todayG)) g.y++;
    return g;
  }

  // ---- age ----
  function age(birthG, todayG) {
    // born 29 February: in a year without one the birthday is 1 March, and the age counts from there
    var leapling = birthG.m === 2 && birthG.d === 29 && todayG.m > 2 && daysInGregMonth(todayG.y, 1) < 29;
    var g = diffYMD(leapling ? { y: birthG.y, m: 3, d: 1 } : birthG, todayG, gregMonthLen);
    var hb = hijriOf(noon(birthG)), ht = hijriOf(noon(todayG));
    var h = diffYMD(hb, ht, hijriMonthLen);
    var totalDays = Math.round((noon(todayG) - noon(birthG)) / DAY);
    var ny = todayG.y, nb = birthG.m === 2 && birthG.d === 29 && daysInGregMonth(ny, 1) < 29 ? { m: 3, d: 1 } : { m: birthG.m, d: birthG.d };
    var next = { y: ny, m: nb.m, d: nb.d };
    if (dateKey(next) <= dateKey(todayG)) {
      ny++; nb = birthG.m === 2 && birthG.d === 29 && daysInGregMonth(ny, 1) < 29 ? { m: 3, d: 1 } : { m: birthG.m, d: birthG.d };
      next = { y: ny, m: nb.m, d: nb.d };
    }
    var daysToNext = Math.round((noon(next) - noon(todayG)) / DAY);
    return { greg: g, hijri: h, hijriBirth: hb, totalDays: totalDays, next: next, daysToNext: daysToNext };
  }

  // ---- percentages and discounts ----
  function pctOf(p, x) { return x * p / 100; }
  function whatPct(part, whole) { return whole ? part / whole * 100 : 0; }
  function pctChange(from, to) { return from ? (to - from) / from * 100 : 0; }
  // price after one or two stacked discounts (the second applies to the already reduced price)
  function discount(price, p1, p2) {
    var after1 = price * (1 - Math.min(p1 || 0, 100) / 100);
    var final = after1 * (1 - Math.min(p2 || 0, 100) / 100);
    return { final: final, saved: price - final, effective: price ? (price - final) / price * 100 : 0 };
  }
  function originalPrice(sale, p) { return p >= 100 ? 0 : sale / (1 - p / 100); }

  // ---- annual leave (Labor Law art. 109: at least 21 days, 30 after 5 continuous years with the employer) ----
  function daysBetween(a, b) { return Math.round((noon(b) - noon(a)) / DAY); }
  function leave(o) {
    var s = diffYMD(o.start, o.asOf, gregMonthLen), years = ymdToYears(s.y, s.m, s.d);
    var rate = s.y >= 5 ? 30 : 21;
    var anniv = { y: o.start.y + s.y, m: o.start.m, d: o.start.d };
    if (anniv.m === 2 && anniv.d === 29 && daysInGregMonth(anniv.y, 1) < 29) anniv = { y: anniv.y, m: 3, d: 1 };
    var sinceAnniv = Math.max(0, daysBetween(anniv, o.asOf));
    var accrued = Math.round(rate * sinceAnniv / 3.65) / 100;          // two decimals, as shown: days x daily wage gives the value shown
    var daily = (o.wage || 0) / 30;
    var days = o.balance != null ? o.balance : accrued;
    return { years: years, service: s, rate: rate, sinceAnniv: sinceAnniv, accrued: accrued, daily: daily, days: days, value: days * daily };
  }

  // ---- overtime (Labor Law art. 107: hourly wage + 50% of the basic hourly wage); hours/day is an assumption ----
  function overtime(o) {
    var perDay = o.hoursPerDay || 8, div = 30 * perDay;
    var hourly = (o.total || 0) / div, basicHourly = (o.basic || 0) / div;
    var rate = hourly + basicHourly * 0.5;
    return { hourly: hourly, basicHourly: basicHourly, rate: rate, pay: rate * (o.hours || 0) };
  }

  // ---- days between two dates ----
  function dateSpan(a, b, inclusive) {
    var days = daysBetween(a, b) + (inclusive ? 1 : 0);
    var work = 0, n = days, w = weekdayOf(a.y, a.m, a.d);
    for (var i = 0; i < n; i++) { var wd = (w + i) % 7; if (wd !== 5 && wd !== 6) work++; }
    return { days: days, weeks: Math.floor(days / 7), rem: days % 7, ymd: diffYMD(a, inclusive ? gregOf(noon(b) + DAY) : b, gregMonthLen), work: work };
  }

  // ---- savings (monthly deposits at month end, monthly compounding of an annual return) ----
  function savings(o) {
    var n = o.months || 0, i = (o.rate || 0) / 1200, g = Math.pow(1 + i, n), init = o.initial || 0;
    var fvInit = init * g, factor = i ? (g - 1) / i : n;
    if (o.goal != null) {
      var need = Math.max(0, o.goal - fvInit), monthly = factor ? need / factor : 0;
      var end = Math.max(o.goal, fvInit), put = init + monthly * n;          // already past the goal: what it grows to, not the goal
      return { monthly: monthly, total: end, deposits: put, growth: Math.max(0, end - put) };
    }
    var total = fvInit + (o.monthly || 0) * factor, dep = init + (o.monthly || 0) * n;
    return { monthly: o.monthly || 0, total: total, deposits: dep, growth: total - dep };
  }

  // ---- calendar file (.ics) with all-day events: [{uid, date:{y,m,d}, title, note}] ----
  function ics(events, nowMs) {
    var p2 = function (n) { return n < 10 ? "0" + n : "" + n; };
    var ds = function (g) { return g.y + p2(g.m) + p2(g.d); };
    var n = new Date(nowMs);
    var stamp = n.getUTCFullYear() + p2(n.getUTCMonth() + 1) + p2(n.getUTCDate()) + "T" + p2(n.getUTCHours()) + p2(n.getUTCMinutes()) + p2(n.getUTCSeconds()) + "Z";
    var esc = function (t) { return String(t || "").replace(/[\\;,]/g, function (c) { return "\\" + c; }).replace(/\n/g, "\\n"); };
    var L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Hesba//AR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
    events.forEach(function (e) {
      var end = gregOf(noon(e.date) + DAY);
      L.push("BEGIN:VEVENT", "UID:" + e.uid + "-" + ds(e.date) + "@hesba", "DTSTAMP:" + stamp,
        "DTSTART;VALUE=DATE:" + ds(e.date), "DTEND;VALUE=DATE:" + ds(end), "SUMMARY:" + esc(e.title),
        "TRANSP:TRANSPARENT");
      if (e.note) L.push("DESCRIPTION:" + esc(e.note));
      L.push("END:VEVENT");
    });
    L.push("END:VCALENDAR");
    return L.join("\r\n") + "\r\n";
  }

  // ---- input parsing: accepts 1,250.5 / ١٬٢٥٠٫٥ / ۱۲۵۰ ; returns null for empty, NaN for invalid ----
  function parseNum(str) {
    var t = String(str == null ? "" : str).trim();
    t = t.replace(/[\u061C\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "").replace(/ريال|ر\.س\.?|SAR|\u20C1/gi, "").trim();          // a pasted amount: hidden direction marks, the currency
    if (!t) return null;
    if (/\..*[,\u060C]/.test(t)) return NaN;          // 1.250,50: said to be wrong, not read as 1.25
    t = t.replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x660); })
      .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x6F0); })
      .replace(/[\u066B]/g, ".").replace(/[,\u066C\s\u060C]/g, "").replace(/[%\u066A]$/, "");
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
    return parseFloat(t);
  }

  var api = {
    DAY: DAY, HOUR: HOUR, RIYADH: RIYADH,
    diffYMD: diffYMD, serviceFromDates: serviceFromDates, ymdToYears: ymdToYears, eosAward: eosAward, resignFraction: resignFraction, eos: eos,
    newEntrantRate: newEntrantRate, gosi: gosi, GOSI_CAP: GOSI_CAP,
    zakat: zakat, vatAdd: vatAdd, vatExtract: vatExtract,
    financeFlat: financeFlat, apr: apr, finance: finance,
    weekdayOf: weekdayOf, payday: payday, riyadhToday: riyadhToday, midnightRiyadh: midnightRiyadh, nextPaydays: nextPaydays, countdown: countdown,
    noon: noon, hijriOf: hijriOf, gregOf: gregOf, findHijri: findHijri, hijriMonthLen: hijriMonthLenSafe,
    nextHijriEvent: nextHijriEvent, nextFixedEvent: nextFixedEvent, age: age, dateKey: dateKey, parseNum: parseNum, wholeYMD: wholeYMD,
    pctOf: pctOf, whatPct: whatPct, pctChange: pctChange, discount: discount, originalPrice: originalPrice,
    daysBetween: daysBetween, leave: leave, overtime: overtime, dateSpan: dateSpan, savings: savings, ics: ics
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.HesbaCalc = api;
})(typeof window !== "undefined" ? window : globalThis);
