// Pure calculation functions for Hesba. Works in the browser (window.HesbaCalc) and in node.
(function (root) {
  "use strict";
  var DAY = 86400000, HOUR = 3600000, RIYADH = 3 * HOUR;

  // ---- end of service (Saudi Labor Law, arts 84 and 85) ----
  function daysInGregMonth(y, m0) { return new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate(); }
  // a, b: {y, m (1-12), d}. Returns elapsed years, months, days (b after a).
  function diffYMD(a, b, monthLen) {
    var y = b.y - a.y, m = b.m - a.m, d = b.d - a.d;
    if (d < 0) { m--; var pm = b.m - 1, py = b.y; if (pm < 1) { pm = 12; py--; } d += monthLen(py, pm); }
    if (m < 0) { y--; m += 12; }
    return { y: y, m: m, d: d };
  }
  function gregMonthLen(y, m) { return daysInGregMonth(y, m - 1); }
  function serviceFromDates(a, b) {
    var t = diffYMD(a, b, gregMonthLen);
    return { years: t.y, months: t.m, days: t.d, total: ymdToYears(t.y, t.m, t.d) };
  }
  function ymdToYears(y, m, d) { return y + m / 12 + d / 365; }
  function eosAward(years, wage) {
    var first = Math.min(years, 5) * wage / 2;
    var rest = Math.max(years - 5, 0) * wage;
    return { first: first, rest: rest, full: first + rest };
  }
  function resignFraction(years) {
    if (years < 2) return 0;
    if (years < 5) return 1 / 3;
    if (years < 10) return 2 / 3;
    return 1;
  }
  function eos(years, wage, reason) {
    var a = eosAward(years, wage);
    var f = reason === "resign" ? resignFraction(years) : 1;
    return { years: years, first: a.first, rest: a.rest, full: a.full, fraction: f, total: a.full * f };
  }

  // ---- GOSI ----
  var GOSI_CAP = 45000;
  function dateKey(p) { return p.y * 10000 + p.m * 100 + p.d; }
  // annuity rate (percent) for employees registered on/after 3 Jul 2024, by calculation date {y,m,d}
  function newEntrantRate(p) {
    var k = dateKey(p);
    if (k >= 20280703) return 11;
    if (k >= 20270703) return 10.5;
    if (k >= 20260703) return 10;
    if (k >= 20250703) return 9.5;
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
    var deduction = wage * empRate / 100;
    var gross = basic + housing + other;
    return {
      wage: wage, empRate: empRate, annuityRate: annEmp, sanedRate: saned,
      deduction: deduction, net: gross - deduction, gross: gross,
      employerRate: erRate, employerContribution: wage * erRate / 100,
      employerCost: gross + wage * erRate / 100
    };
  }

  // ---- zakat ----
  function zakat(o) {
    var assets = (o.cash || 0) + (o.gold || 0) + (o.trade || 0) + (o.invest || 0) + (o.owed || 0);
    var net = assets - (o.debts || 0);
    var price = o.goldPrice || 0;
    var nisab = 85 * price;
    var checked = price > 0;
    var rate = o.gregorian ? 2.5775 : 2.5;
    var due = net > 0 && (!checked || net >= nisab);
    return { assets: assets, net: net, nisab: nisab, checked: checked, rate: rate, due: due, zakat: due ? net * rate / 100 : 0 };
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
  // nominal APR (percent) of a reducing-balance loan: net received now, n payments of pay
  function apr(net, pay, n) {
    if (!(net > 0) || !(pay > 0) || !(n > 0) || net >= pay * n) return 0;
    function pv(r) { return r === 0 ? pay * n : pay * (1 - Math.pow(1 + r, -n)) / r; }
    var lo = 1e-9, hi = 1; // pv decreases as r grows
    for (var i = 0; i < 200; i++) {
      var mid = (lo + hi) / 2;
      if (pv(mid) > net) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2 * 12 * 100;
  }
  function finance(o) {
    var f = financeFlat(o.amount, o.rate, o.months);
    var fee = o.feeType === "amount" ? (o.fee || 0) : o.amount * Math.min(o.fee || 0, 1) / 100;
    var net = o.amount - fee;
    return { profit: f.profit, total: f.total, monthly: f.monthly, fee: fee, net: net, apr: apr(net, f.monthly, o.months) };
  }

  // ---- paydays ----
  function weekdayOf(y, m1, d) { return new Date(Date.UTC(y, m1 - 1, d)).getUTCDay(); } // 0 Sun .. 6 Sat
  // shift: true => Friday -> Thursday before, Saturday -> Sunday after
  function payday(y, m1, d, shift) {
    var t = Date.UTC(y, m1 - 1, d);
    if (shift) {
      var w = new Date(t).getUTCDay();
      if (w === 5) t -= DAY; else if (w === 6) t += DAY;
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
    var g = diffYMD(birthG, todayG, gregMonthLen);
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

  var api = {
    DAY: DAY, HOUR: HOUR, RIYADH: RIYADH,
    diffYMD: diffYMD, serviceFromDates: serviceFromDates, ymdToYears: ymdToYears, eosAward: eosAward, resignFraction: resignFraction, eos: eos,
    newEntrantRate: newEntrantRate, gosi: gosi, GOSI_CAP: GOSI_CAP,
    zakat: zakat, vatAdd: vatAdd, vatExtract: vatExtract,
    financeFlat: financeFlat, apr: apr, finance: finance,
    weekdayOf: weekdayOf, payday: payday, riyadhToday: riyadhToday, midnightRiyadh: midnightRiyadh, nextPaydays: nextPaydays, countdown: countdown,
    noon: noon, hijriOf: hijriOf, gregOf: gregOf, findHijri: findHijri, hijriMonthLen: hijriMonthLenSafe,
    nextHijriEvent: nextHijriEvent, nextFixedEvent: nextFixedEvent, age: age, dateKey: dateKey
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.HesbaCalc = api;
})(typeof window !== "undefined" ? window : globalThis);
