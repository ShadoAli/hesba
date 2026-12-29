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
    // started 29 February: in a year without one the anniversary is 1 March
    if (a.m === 2 && a.d === 29 && b.m === 3 && b.d < 29 && daysInGregMonth(b.y, 1) < 29) a = { y: a.y, m: 3, d: 1 };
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
    var f = reason === "resign" ? resignFraction(years) : reason === "a80" ? 0 : 1;          // art. 80 and probation (art. 54): nothing; art. 81: all of it
    return { years: years, first: a.first, rest: a.rest, full: a.full, fraction: f, total: a.full * f };
  }

  // ---- domestic workers: their own regulation (gazette, 18 Dec 2026), art. 17, 30, 31, 33, 34, 36 ----
  function domestic(o) {          // why: end (term over, or the employer), worker, a37 (the employer's fault), a36 (the worker's fault)
    var s = serviceFromDates(o.start, o.end), fours = Math.floor(s.years / 4), award = o.why === "a36" ? 0 : fours * o.wage, leave = (o.leave || 0) * o.wage / 30, left = o.why === "worker" || o.why === "a37";
    return { service: s, fours: fours, award: award, leave: leave, total: award + leave, ticket: o.why === "worker" || o.why === "a36" ? "worker" : "employer", days: left ? 14 : 7, payBy: gregOf(noon(o.end) + (left ? 14 : 7) * DAY) };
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
    } else if (o.civil) { wage = basic; annEmp = annEr = 9; hazards = 0; }          // the civil and military retirement law: 9% of the basic pay alone, no SANED, no ceiling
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

  // ---- zakat al-fitr: a saa of food each, about 3 kg; from the 28th of Ramadan until the Eid prayer (binbaz.org.sa, fatwa 5912, article 169) ----
  function zakatFitr(o) {
    var n = Math.floor(o.people || 0), eid = nextHijriEvent(o.today, 10, 1);
    return { people: n, kg: n * 3, cost: n * 3 * (o.price || 0), from: findHijri(hijriOf(noon(eid)).y, 9, 28), eid: eid };
  }

  // ---- petrol for a trip: Aramco's price list, riyals a litre (aramco.com, December 2026) ----
  var FUEL = { "91": 2.18, "95": 2.33, diesel: 1.79 };
  function trip(o) {
    var km = (o.km || 0) * (o.back ? 2 : 1), litres = o.perLitre > 0 ? km / o.perLitre : 0, cost = litres * (o.price || 0), n = Math.max(1, Math.floor(o.people || 1));
    return { km: km, litres: litres, cost: cost, perKm: km ? cost / km : 0, people: n, each: cost / n };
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

  // ---- home finance: equal payments, the profit counted on what is left; rate is the yearly rate as in apr() ----
  function mortgage(o) {
    var amount = Math.max(0, o.price - (o.down || 0)), n = Math.round(o.years * 12), r = Math.pow(1 + (o.rate || 0) / 100, 1 / 12) - 1;
    var pay = !(n > 0) ? 0 : r === 0 ? amount / n : amount * r / (1 - Math.pow(1 + r, -n));
    function left(k) { return k >= n ? 0 : r === 0 ? amount - pay * k : pay * (1 - Math.pow(1 + r, k - n)) / r; }
    return { amount: amount, downPct: o.price > 0 ? (o.down || 0) / o.price * 100 : 0, months: n, monthly: pay, total: pay * n, profit: pay * n - amount,
      half: left(Math.floor(n / 2)), tax: o.price * 0.05, share: o.wage > 0 ? pay / o.wage * 100 : 0 };          // tax: ZATCA, 5% of the sale
  }

  // ---- selling a property: 5% tax (ZATCA guide, May 2026), the State bears it on the first million of a citizen's first home; broker 2.5% (brokerage law, article 14) ----
  function property(o) {
    var price = Math.max(0, o.price || 0), tax = price * 0.05, state = o.first ? Math.min(price, 1000000) * 0.05 : 0;
    var fee = price * Math.max(0, o.fee || 0) / 100, vat = o.vat ? fee * 0.15 : 0;
    return { tax: tax, state: state, due: tax - state, fee: fee, vat: vat, total: tax - state + fee + vat };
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

  // ---- official holidays: the next one of each kind, still running included ----
  // Private sector: Labour Law regulation, art. 24. Government ("gov"): civil service HR regulation, art. 127 and 128:
  // a national day on Friday moves to Thursday, on Saturday to Sunday, not when it falls in an Eid holiday; one workday between two holidays is off too.
  function holidays(todayG, sector) {
    var gov = sector === "gov", t0 = noon(todayG), hy = hijriOf(t0).y, all = [], i;
    var add = function (k, a, b, inEid) { all.push({ k: k, a: a, b: b, inEid: !!inEid }); }, at = function (y, m, d) { return noon(findHijri(y, m, d)); };
    for (i = -1; i <= 2; i++) {
      if (gov) { add("fitr", at(hy + i, 9, 25), at(hy + i, 10, 5)); add("adha", at(hy + i, 12, 5), at(hy + i, 12, 15)); }
      else { var f = at(hy + i, 9, 29) + DAY, r = at(hy + i, 12, 9); add("fitr", f, f + 3 * DAY); add("adha", r, r + 3 * DAY); }
    }
    var eids = all.slice();
    for (i = -1; i <= 2; i++) [["founding", 2, 22], ["national", 9, 23]].forEach(function (x) {
      var d = noon({ y: todayG.y + i, m: x[1], d: x[2] }), w = new Date(d).getUTCDay(), inEid = eids.some(function (e) { return d >= e.a && d <= e.b; });
      if (gov && !inEid) d += w === 5 ? -DAY : w === 6 ? DAY : 0;
      add(x[0], d, d, inEid);
    });
    var hol = function (t) { return all.some(function (e) { return t >= e.a && t <= e.b; }); }, off = function (t) { var w = new Date(t).getUTCDay(); return w === 5 || w === 6 || hol(t); };
    var bridge = function (t) { return !off(t) && off(t - DAY) && off(t + DAY) && (hol(t - DAY) || hol(t + DAY)); }, free = function (t) { return off(t) || bridge(t); };
    return ["fitr", "adha", "founding", "national"].map(function (k) {
      var e = all.filter(function (x) { return x.k === k && x.b >= t0; }).sort(function (x, y) { return x.a - y.a; })[0], from = e.a, to = e.b, extra = [];
      if (gov) { while (free(from - DAY)) from -= DAY; while (free(to + DAY)) to += DAY; for (var t = from; t <= to; t += DAY) if (bridge(t)) extra.push(gregOf(t)); }
      return { k: k, start: gregOf(e.a), end: gregOf(e.b), days: Math.round((e.b - e.a) / DAY) + 1, inEid: e.inEid, from: gregOf(from), to: gregOf(to), total: Math.round((to - from) / DAY) + 1, extra: extra };
    }).sort(function (x, y) { return noon(x.start) - noon(y.start); });
  }

  // ---- school calendar 1448 (2026-2027), general education: [name, first day off, first school day after] ----
  // First days: the Ministry of Education's page (moe.gov.sa, academicCalendar, read 23 Dec 2026). Return days: ajel.sa/guide/school-calendar.
  // Add the next year's when the Ministry gives it; tools/check_site.py asks for it 60 days before this list ends.
  var SCHOOL = [["منتصف العام", [2027, 1, 8], [2027, 1, 17]], ["يوم التأسيس", [2027, 2, 19], [2027, 2, 23]], ["عيد الفطر", [2027, 2, 26], [2027, 3, 14]],
    ["عيد الأضحى", [2027, 5, 7], [2027, 5, 23]], ["نهاية العام الدراسي", [2027, 6, 25], [2027, 8, 22]]];
  function school(todayG) {          // the breaks not over yet
    var p = function (x) { return { y: x[0], m: x[1], d: x[2] }; };
    return SCHOOL.map(function (s) { var a = p(s[1]), b = p(s[2]); return { name: s[0], start: a, end: gregOf(noon(b) - DAY), back: b, days: daysBetween(a, b) }; }).filter(function (s) { return dateKey(s.back) > dateKey(todayG); });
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

  // ---- electricity bill, homes (se.com.sa: 18/30 halalas until 31 Dec 2026, 21/33 from 1 Jan 2027; the meter service fee gives way to a fixed fee by breaker size) ----
  var POWER = { before: { low: 0.18, high: 0.30, fee: [10, 15, 21, 22] }, after: { low: 0.21, high: 0.33, fee: [70, 80, 90, 100] } }, POWER_STEP = 6000;
  function powerBill(kwh, size, when) {
    var t = POWER[when], r2 = function (v) { return Math.round(v * 100 + 1e-6) / 100; };
    var use = r2(Math.min(kwh, POWER_STEP) * t.low + Math.max(0, kwh - POWER_STEP) * t.high), fee = t.fee[size], vat = r2((use + fee) * 0.15);
    return { use: use, fee: fee, vat: vat, total: r2(use + fee + vat) };
  }
  // the kWh behind a bill of today, VAT included; null when it is less than the meter fee alone
  function powerKwh(total, size) {
    var t = POWER.before, use = total / 1.15 - t.fee[size], low = POWER_STEP * t.low;
    return use < -0.005 ? null : use <= low ? Math.max(0, use) / t.low : POWER_STEP + (use - low) / t.high;
  }
  // ---- water bill, one home on one meter (National Water Company, from 1 Jan 2027; the 2016 scale until then). Sewage is half of water in every band and fee. ----
  var WATER = { before: [[15, 0.1], [30, 1], [45, 3], [60, 4], [Infinity, 6]], after: [[15, 1], [30, 2], [45, 4], [Infinity, 6]] }, WATER_FEE = [20, 40, 60, 80, 100];
  function waterUse(m3, when) {
    var sum = 0, from = 0;
    WATER[when].forEach(function (b) { if (m3 > from) sum += (Math.min(m3, b[0]) - from) * b[1]; from = b[0]; });
    return sum;
  }
  function waterBill(m3, size, sewage) {
    var r2 = function (v) { return Math.round(v * 100 + 1e-6) / 100; }, k = sewage ? 0.5 : 0;
    var water = r2(waterUse(m3, "after")), sewer = r2(water * k), fee = WATER_FEE[size] * (1 + k), vat = r2((water + sewer + fee) * 0.15);
    return { water: water, sewer: sewer, fee: fee, vat: vat, total: r2(water + sewer + fee + vat), use: r2(water + sewer), useBefore: r2(waterUse(m3, "before") * (1 + k)) };
  }
  // ---- weighted admission score: secondary school, Qudurat, Tahsili and their weights in % ----
  function weighted(v, w) { var s = 0; for (var i = 0; i < 3; i++) s += (v[i] || 0) * w[i]; return s / 100; }
  // the Tahsili mark that brings the score to `goal`
  function tahsiliFor(goal, v, w) { return w[2] ? (goal * 100 - v[0] * w[0] - v[1] * w[1]) / w[2] : null; }
  // ---- grade point average (study and exams regulation of the Council of Universities' Affairs, 1444H, annex 1 and art. 37): points out of 5 and out of 4; a fail is 1 out of 5 ----
  var GRADES = { "A+": [5, 4], A: [4.75, 3.75], "B+": [4.5, 3.5], B: [4, 3], "C+": [3.5, 2.5], C: [3, 2], "D+": [2.5, 1.5], D: [2, 1], F: [1, 0] };
  var BANDS = { 5: [[4.5, "ممتاز"], [3.75, "جيد جدًا"], [2.75, "جيد"], [2, "مقبول"]], 4: [[3.5, "ممتاز"], [2.75, "جيد جدًا"], [1.75, "جيد"], [1, "مقبول"]] };
  function gpa(courses, scale, before) {
    var hours = 0, points = 0, r2 = function (v) { return Math.round(v * 100 + 1e-6) / 100; };
    courses.forEach(function (c) { hours += c.hours; points += c.hours * GRADES[c.grade][scale === 4 ? 1 : 0]; });
    var had = before && before.hours ? before : { hours: 0, gpa: 0 }, all = hours + had.hours, total = all ? r2((points + had.gpa * had.hours) / all) : 0;
    var band = BANDS[scale].filter(function (b) { return total >= b[0]; })[0];
    return { hours: hours, points: r2(points), term: hours ? r2(points / hours) : 0, all: all, total: total, band: band ? band[1] : "أقل من مقبول" };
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

  // ---- leaving a job: notice (art. 75) and resignation from a fixed-term contract (art. 79 bis) ----
  function notice(o) {
    var on = function (n) { return gregOf(noon(o.from) + n * DAY); };
    if (o.how === "resign") return { days: 30, end: on(30), undo: on(7), latest: on(90) };          // no answer in 30 days: accepted; put off within them, by 60 days at most
    var n = o.how === "employer" ? 60 : 30; return { days: n, end: on(n) };
  }

  // ---- sick leave (art. 117): in the year from the first sick day, 30 days in full, 60 at three quarters, 30 without pay ----
  function sick(o) {
    var used = Math.max(0, o.used || 0), days = Math.max(0, o.days || 0), daily = (o.wage || 0) / 30;
    var inside = function (a, b) { return Math.max(0, Math.min(used + days, b) - Math.max(used, a)); };          // days of this leave between two marks of the year
    var full = inside(0, 30), part = inside(30, 90), none = inside(90, 120), pay = (full + part * 0.75) * daily;
    return { full: full, part: part, none: none, over: days - full - part - none, daily: daily, pay: pay, cut: days * daily - pay, left: Math.max(0, 120 - used - days) };
  }

  // ---- unemployment pay SANED (GOSI's guide): 60% of the average insured wage of the last two years for 3 months, then 50%; 9,000 and 7,500 at most ----
  function saned(o) {
    var w = Math.max(0, o.wage || 0), n = Math.min(12, Math.max(0, o.months == null ? 12 : o.months));
    var first = Math.min(w * 0.6, 9000), then = Math.min(w * 0.5, 7500), a = Math.min(n, 3);
    return { first: first, then: then, months: n, total: a * first + (n - a) * then, capped: w > 15000, apply: o.left ? gregOf(noon(o.left) + 90 * DAY) : null };
  }

  // ---- retirement pension (GOSI) ----
  // Law of 1421H art. 38 (1/40 of the last two years' average a year, 100% at most, 120 months) and 41 (one payment);
  // the 2024 steps by age and by months on 3 July 2024: awareness.gosi.gov.sa; first joined since then, law of 1445H art. 16, 17 and 25 (uqn.gov.sa/details?p=25239): 2.25% a year, age 65;
  // 180 months for a pension and 18% to 22% paid in, a step a year (Cabinet decision 1022, uqn.gov.sa/details?p=25237). `at`: the months held on 3 July 2024, given when they stopped since
  function addMonths(p, n) { var t = p.y * 12 + p.m - 1 + n, y = Math.floor(t / 12), m = t % 12; return { y: y, m: m + 1, d: Math.min(p.d, daysInGregMonth(y, m)) }; }
  function monthsBetween(a, b) { return (b.y - a.y) * 12 + b.m - a.m - (b.d < a.d ? 1 : 0); }
  function retirement(o) {
    var LAW = { y: 2024, m: 7, d: 3 }, w = Math.min(Math.max(0, o.wage || 0), 45000), t = o.today, had = o.at == null ? Math.max(0, o.months - monthsBetween(LAW, t)) : Math.min(o.at, o.months);
    var early = Math.max(0, had - monthsBetween({ y: 2001, m: 3, d: 25 }, LAW));          // before 1/1/1422 a month is 1/600, not 1/480
    var pay = function (m) { return halalas(Math.min(w, o.old ? w * (early / 600 + (m - early) / 480) : w * 0.0225 * m / 12)); };
    var once = function (m) { return halalas(w * (0.1 * Math.min(m, 60) + 0.12 * Math.max(0, m - 60))); };
    var r = { capped: o.wage > 45000, before: o.old ? early : 0, now: pay(o.months), need: 360 };
    var then = o.birth ? monthsBetween(o.birth, LAW) : null, free = o.old && (had >= 240 || then !== null && then >= 582);          // 48 years and a half
    if (o.old) r.need = free || had >= 228 ? 300 : had < 180 ? 360 : 360 - 12 * (Math.floor(had / 12) - 14);
    if (!o.birth) return r;
    if (free) { var h = hijriOf(noon(o.birth)); r.date = findHijri(h.y + 60, h.m, h.d) || findHijri(h.y + 60, h.m, 29); r.hijri = true; }
    else { r.age = 780 - (o.old ? 4 * Math.max(0, Math.floor(then / 12) - 28) : 0); r.date = addMonths(o.birth, r.age); }
    r.past = dateKey(r.date) <= dateKey(t);
    r.months = o.months + (r.past ? 0 : monthsBetween(t, r.date)); r.pay = pay(r.months);
    if (o.old && r.months < 120) r.once = once(r.months);
    if (!o.old && r.months < 180) { r.once = 0; for (var end = monthsBetween(LAW, r.past ? t : r.date), i = end - r.months; i < end; i++) r.once += w * (18 + Math.min(4, Math.max(0, Math.floor(i / 12)))) / 100; r.once = halalas(r.once); }          // art. 25: what was paid in, at the least
    var e = addMonths(t, Math.max(0, r.need - o.months));
    if (!o.old && dateKey(e) < dateKey(addMonths(o.birth, 660))) e = addMonths(o.birth, 660);          // the new law: ten years before 65 at most
    if (dateKey(e) < dateKey(r.date)) { r.early = e; r.earlyMonths = o.months + monthsBetween(t, e); r.earlyPay = pay(r.earlyMonths);
      if (!o.old) { r.less = Math.max(0, Math.min(monthsBetween(e, r.date), 480 - r.earlyMonths)) / 4; r.earlyPay = halalas(r.earlyPay * (1 - r.less / 100)); } }          // art. 17: 3% for every 12 months before 65 or short of 480, the fewer
    return r;
  }

  // ---- social security ----
  // the regulation, art. 9, 11, 12, 13 (uqn.gov.sa/details?p=17861): the least income less what counts of yours, half the wages and all the rest;
  // 1,320 and 660 a dependant since November 2023, 5,000 for a family at most (the Ministry's spokesman, okaz.com.sa/news/local/2145159)
  function support(o) {
    var least = 1320 + 660 * (o.dependants || 0), counted = halalas((o.wages || 0) / 2 + (o.other || 0) + (o.assets || 0) / 12), pay = Math.max(0, halalas(least - counted));
    return { least: least, counted: counted, pay: Math.min(5000, pay), capped: pay > 5000 };
  }

  // ---- citizen account amount ----
  // the programme's own estimator (portal.ca.gov.sa, all 35 answers taken on 23 Dec 2026): 720 for the head, 360 an adult, 216 a minor; the full amount up to the
  // exemption income (12,499 at most), then a riyal less for every 3.537 above it; 400 at the least, 2,088 at the most, nothing above 20,000;
  // upto: a family worked out above the most allowed keeps the full amount for longer
  function citizen(o) {
    var a = o.adults || 0, k = o.minors || 0, full = 720 + 360 * a + 216 * k, free = Math.min(12499, 4310 + 2155 * a + 1293 * k), end = Math.min(20000, free + full * 3.537), inc = o.income || 0;
    var pay = inc > end ? 0 : Math.max(400, Math.min(2088, Math.round(full - Math.max(0, inc - free) / 3.537)));
    return { pay: pay, full: Math.min(2088, full), free: free, upto: Math.floor(Math.min(20000, free + Math.max(0, full - 2088) * 3.537)), end: Math.floor(end), people: 1 + a + k };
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

  // ---- finding a tool by its name: every word typed is in the name, in any order, with or without "ال" ----
  function norm(x) { return (x || "").toLowerCase().replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").trim(); }
  var FILL = /^(احسب|حساب|حاسبه|حاسبات|كم|كيف|متي|موعد|مواعيد|من|في|علي|هل|الي|عن|عند|وش|ايش|ابي|اريد|باقي|بقي|ينزل|تنزل|نزول|يصرف|صرف|ايداع|يودع|جديد|الجديد)$/;
  function found(name, typed) {
    var stem = function (w) { return w.replace(/^(وال|بال|لل|ال)(?=.{2})/, ""); }, n = norm(name), t = norm(typed);
    if ((" " + n).indexOf(" " + t) >= 0) return true;
    var all = t.split(/\s+/), main = all.filter(function (w) { return !FILL.test(w); }), words = n.split(/\s+/).map(stem);
    return (main.length ? main : all).every(function (w) {
      var k = stem(w), own = k.replace(/(تي|ي|ت|ه)$/, ""); if (own.length < 3) own = k;          // "راتبي" is راتب, "إجازتي" إجازة
      return words.some(function (x) { return x.indexOf(k) === 0 || x.indexOf(own) === 0 || k.length > 3 && x.indexOf(k) > 0; });
    });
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
    var many = /^([\d.]*)(ألف|الف|آلاف|الاف|مليون|ملايين)$/.exec(t), by = 1;          // 900 ألف, 1.2 مليون
    if (many) { by = /^م/.test(many[2]) ? 1e6 : 1e3; t = many[1] || "1"; }
    if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
    return by === 1 ? parseFloat(t) : Math.round(parseFloat(t) * by * 100) / 100;
  }

  var api = {
    DAY: DAY, HOUR: HOUR, RIYADH: RIYADH,
    diffYMD: diffYMD, serviceFromDates: serviceFromDates, ymdToYears: ymdToYears, eosAward: eosAward, resignFraction: resignFraction, eos: eos,
    newEntrantRate: newEntrantRate, gosi: gosi, GOSI_CAP: GOSI_CAP,
    norm: norm, found: found, powerBill: powerBill, powerKwh: powerKwh, waterBill: waterBill, weighted: weighted, tahsiliFor: tahsiliFor, gpa: gpa,
    zakat: zakat, vatAdd: vatAdd, vatExtract: vatExtract,
    financeFlat: financeFlat, apr: apr, finance: finance, mortgage: mortgage, property: property, zakatFitr: zakatFitr, FUEL: FUEL, trip: trip,
    weekdayOf: weekdayOf, payday: payday, riyadhToday: riyadhToday, midnightRiyadh: midnightRiyadh, nextPaydays: nextPaydays, countdown: countdown,
    noon: noon, hijriOf: hijriOf, gregOf: gregOf, findHijri: findHijri, hijriMonthLen: hijriMonthLenSafe,
    nextHijriEvent: nextHijriEvent, nextFixedEvent: nextFixedEvent, holidays: holidays, school: school, age: age, dateKey: dateKey, parseNum: parseNum, wholeYMD: wholeYMD,
    pctOf: pctOf, whatPct: whatPct, pctChange: pctChange, discount: discount, originalPrice: originalPrice,
    daysBetween: daysBetween, leave: leave, overtime: overtime, saned: saned, retirement: retirement, support: support, citizen: citizen, monthsBetween: monthsBetween, sick: sick, notice: notice, domestic: domestic, dateSpan: dateSpan, savings: savings, ics: ics
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.HesbaCalc = api;
})(typeof window !== "undefined" ? window : globalThis);
