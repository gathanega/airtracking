/*
 * Airtracking · sample data layer
 * Mirrors the shape of the Laravel API (/api/public/devices, /history, /limits, /predict)
 * and the built-in station set (Kota Malang), generated deterministically in the browser
 * so the dashboard works with or without a server.
 *
 * Stations are dynamic: add / remove a station and every derived rollup (history,
 * status, alerts, consistency, volume, compliance, prediction) is recomputed in place.
 */
(function () {
  'use strict';

  var HOUR = 3600000, DAY = 86400000;
  var K = ['ph', 'ec', 'tds', 'do', 'temp', 'turb'];

  /* Normal ranges — same defaults as ParameterLimitSeeder / public/js/airtracking.js */
  var LIM = {
    ph:   { name: 'pH',          full: 'Potential of hydrogen',      short: 'pH',        unit: '',      lo: 6.5, hi: 8.5,  sides: 'lh', dec: 2 },
    ec:   { name: 'EC',          full: 'Electrical conductivity',   short: 'EC',        unit: 'µS/cm', lo: 0,   hi: 1500, sides: 'h',  dec: 0 },
    tds:  { name: 'TDS',         full: 'Total dissolved solids',    short: 'TDS',       unit: 'ppm',   lo: 0,   hi: 500,  sides: 'h',  dec: 0 },
    do:   { name: 'DO',          full: 'Dissolved oxygen',          short: 'DO',        unit: 'mg/L',  lo: 5,   hi: 14,   sides: 'l',  dec: 2 },
    temp: { name: 'Temp',        full: 'Water temperature',         short: 'Temp',      unit: '°C',    lo: 20,  hi: 32,   sides: 'lh', dec: 1 },
    turb: { name: 'Turbidity',   full: 'Turbidity',                 short: 'Turbidity', unit: 'NTU',   lo: 0,   hi: 5,    sides: 'h',  dec: 1 }
  };

  var ST = {
    ok:   { sym: '✓', label: 'Normal',       short: 'Normal' },
    warn: { sym: '!', label: 'Watch',        short: 'Watch' },
    crit: { sym: '▲', label: 'Out of range', short: 'Out of range' }
  };

  /* ---------- helpers ---------- */
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function dayKey(ts) { var d = new Date(ts); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function startOfDay(ts) { var d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); }

  function status(k, v) {
    if (v == null) return null;
    var p = LIM[k];
    if (v < p.lo || v > p.hi) return 'crit';
    var m = (p.hi - p.lo) * 0.1;
    if ((p.sides.indexOf('l') >= 0 && v < p.lo + m) || (p.sides.indexOf('h') >= 0 && v > p.hi - m)) return 'warn';
    return 'ok';
  }
  function fmt(k, v) { return v == null ? '–' : Number(v).toFixed(LIM[k].dec); }
  function fmtVal(k, v) { return fmt(k, v) + (LIM[k].unit ? ' ' + LIM[k].unit : ''); }
  function rangeText(k) {
    var p = LIM[k];
    if (p.sides === 'lh') return p.lo + ' – ' + p.hi + (p.unit ? ' ' + p.unit : '');
    if (p.sides === 'h') return '≤ ' + p.hi + (p.unit ? ' ' + p.unit : '');
    return '≥ ' + p.lo + (p.unit ? ' ' + p.unit : '');
  }
  /* ---------- deterministic noise ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function hash32(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }

  function ramp(h, span, hold) {
    if (h >= span) return 0;
    if (h <= hold) return 1;
    var x = (span - h) / (span - hold);
    return x * x * (3 - 2 * x);
  }
  function bump(h, center, width) {
    var d = Math.abs(h - center);
    if (d >= width) return 0;
    var x = 1 - d / width;
    return x * x * (3 - 2 * x);
  }

  /* ---------- stations (built-in set) ---------- */
  var DEVICES = [
    {
      id: 'AIR-01', name: 'Kolam Utama', loc: 'LOK-01', kind: 'Retention pond', place: 'Kota Malang',
      battery: 78, cal_ph: null, cal_ec: null, sd_pending: 0, fw: '0.3.1',
      lat: -7.9784, lng: 112.6341, pinW: 'left', pinT: 'top', seed: 2026, phase: 0.4,
      profile: { turbBase: 2.02, doOff: -0.06, phOff: 0.01, ecBase: 468, tempOff: -0.05,
        events: { doRamp: { amp: 3.02, span: 40, hold: 2 }, turbBump: { amp: 6.7, center: 15, width: 24 }, phDip: 0.24, ecBoost: 165, tempDip: 0.55 },
        gaps: [[98, 106], [212, 219], [402, 408], [636, 645]] }
    },
    {
      id: 'AIR-02', name: 'Embung Sampel', loc: 'LOK-02', kind: 'Sample reservoir', place: 'Kota Malang',
      battery: 67, cal_ph: null, cal_ec: null, sd_pending: 0, fw: '0.3.1',
      lat: -7.9220, lng: 112.5990, pinW: 'right', pinT: 'right', seed: 77, phase: 2.1,
      profile: { turbBase: 2.58, doOff: -0.04, phOff: 0.06, ecBase: 548, tempOff: 0.05,
        events: { doRamp: { amp: 2.50, span: 26, hold: 1 }, turbBump: { amp: 1.6, center: 18, width: 18 } },
        gaps: [[60, 67], [268, 275], [520, 527]] }
    },
    {
      id: 'AIR-03', name: 'Sungai Brantas Jodipan', loc: 'LOK-03', kind: 'River stream', place: 'Kota Malang',
      battery: 56, cal_ph: null, cal_ec: null, sd_pending: 0, fw: '0.3.1',
      lat: -7.9843, lng: 112.6395, pinW: 'bottom-right', pinT: 'left', seed: 314, phase: 3.6,
      profile: { turbBase: 2.40, doOff: 0.10, phOff: 0.11, ecBase: 628, tempOff: 0.10,
        events: {},
        gaps: [[30, 35], [330, 338]] }
    },
    {
      id: 'AIR-04', name: 'Selokan Kampus', loc: 'LOK-04', kind: 'Campus canal', place: 'Kota Malang',
      battery: 45, cal_ph: null, cal_ec: null, sd_pending: 0, fw: '0.3.1',
      lat: -7.9528, lng: 112.6140, pinW: 'top', pinT: 'top', seed: 909, phase: 5.0,
      profile: { turbBase: 2.52, doOff: -0.14, phOff: -0.05, ecBase: 462, tempOff: 0.18,
        events: { turbRamp: { amp: 2.28, span: 32, hold: 0 }, doRamp: { amp: 0.55, span: 20, hold: 0 } },
        gaps: [[20, 29], [100, 110], [250, 255], [470, 476], [590, 600]] }
    }
  ];

  var NOW = Date.now();
  var END_H = Math.floor(NOW / HOUR) * HOUR;     // readings are aligned to the hour
  var N = 30 * 24 + 1;                           // 721 hourly samples = 30 days
  var DAYS = 30;

  /* ---------- generate hourly readings ---------- */
  function genHistory(dev) {
    var r = mulberry32(dev.seed), p = dev.profile, ev = p.events || {}, out = [];
    function noise() { return (r() + r() + r() + r() - 2); } // ~[-2, 2]
    for (var i = 0; i < N; i++) {
      var t = END_H - (N - 1 - i) * HOUR;
      var hAgo = N - 1 - i;
      var skip = false;
      for (var g = 0; g < p.gaps.length; g++) { if (hAgo >= p.gaps[g][0] && hAgo <= p.gaps[g][1]) { skip = true; break; } }
      if (skip) continue;

      var d = new Date(t), h = d.getHours() + d.getMinutes() / 60;
      var diurnal = Math.sin((h - 8) / 24 * Math.PI * 2);       // peaks ~14:00
      var season = Math.sin((i / 24) / DAYS * Math.PI * 2 * 1.05 + dev.phase);
      var n1 = noise(), n2 = noise(), n3 = noise(), n4 = noise(), n5 = noise(), n6 = noise();

      var doEv = (ev.doRamp ? ev.doRamp.amp * ramp(hAgo, ev.doRamp.span, ev.doRamp.hold) : 0)
               + (ev.doRamp && dev.id === 'AIR-01' ? 0.10 * bump(hAgo, 9, 5) : 0);
      var turbEv = (ev.turbBump ? ev.turbBump.amp * bump(hAgo, ev.turbBump.center, ev.turbBump.width) : 0)
                 + (ev.turbRamp ? ev.turbRamp.amp * ramp(hAgo, ev.turbRamp.span, ev.turbRamp.hold) : 0);
      var phDip = (ev.phDip || 0) * (ev.doRamp ? ramp(hAgo, ev.doRamp.span, ev.doRamp.hold) : 0);
      var ecBoost = (ev.ecBoost || 0) * (ev.doRamp ? ramp(hAgo, ev.doRamp.span, ev.doRamp.hold) : 0);
      var tempDip = (ev.tempDip || 0) * (ev.doRamp ? ramp(hAgo, ev.doRamp.span, ev.doRamp.hold) : 0);

      var ph = 7.34 + p.phOff + 0.08 * diurnal + 0.11 * season - phDip + 0.045 * n1;
      var ec = p.ecBase + 26 * season + ecBoost + 11 * n2;
      var tds = ec * 0.5;
      var dop = 7.22 + p.doOff - 0.40 * diurnal + 0.22 * season - doEv + 0.09 * n3;
      var temp = 27.2 + p.tempOff + 1.25 * diurnal + 0.45 * season - tempDip + 0.11 * n4;
      var turb = p.turbBase + 0.30 * diurnal + 0.16 * season + turbEv + 0.26 * n5 + 0.08 * n6;

      out.push({
        t: t,
        measured_at: new Date(t).toISOString(),
        ph: +ph.toFixed(2),
        ec: Math.round(ec),
        tds: Math.round(tds),
        do: +dop.toFixed(2),
        temp: +temp.toFixed(1),
        turb: +turb.toFixed(1)
      });
    }
    return out;
  }

  function worst(st) {
    var r = 'ok';
    K.forEach(function (k) { if (st && st[k] === 'crit') r = 'crit'; else if (st && st[k] === 'warn' && r !== 'crit') r = 'warn'; });
    return r;
  }
  function scoreOf(st) {
    var s = 100;
    K.forEach(function (k) { if (st[k] === 'crit') s -= 8.6; else if (st[k] === 'warn') s -= 4.3; });
    return Math.max(0, +s.toFixed(1));
  }
  function deviceById(id) { for (var i = 0; i < DEVICES.length; i++) if (DEVICES[i].id === id) return DEVICES[i]; return null; }

  /* ---------- derived state (rebuilt whenever the station list changes) ---------- */
  var HISTORY = {}, LAST = {}, STATUS = {}, CONSISTENCY = {}, COMPLIANCE = {}, ALERTS = [];
  var VOLUME = [], VOLUME_TOTAL = 0, VOLUME_MAX = 0, VOLUME_CAP = 0;
  var COMPLIANCE_ALL = { good: 0, total: 0, pct: 100 }, AVG_TURB = 0, TURB_LOWER_PCT = 0, AVG_COMPLIANCE = 100;
  var turbBase = 3.4;

  function history(id) { return HISTORY[id] || []; }
  function lastN(id, n) { var h = HISTORY[id] || []; return h.slice(Math.max(0, h.length - n)); }
  function windowHours(id, hours) { var h = HISTORY[id] || []; return h.filter(function (r) { return r.t > END_H - hours * HOUR; }); }
  function windowDays(id, days) { var h = HISTORY[id] || []; return h.filter(function (r) { return r.t > END_H - days * DAY; }); }

  /* ---------- alerts derived from the latest snapshot ---------- */
  function alertCopy(dev, k, sev) {
    var lim = LIM[k], v = dev.last[k], s = sev;
    if (k === 'do') {
      return s === 'crit'
        ? { title: 'Low dissolved oxygen', body: 'Down to ' + fmt(k, v) + ' mg/L, below the ' + lim.lo.toFixed(2) + ' mg/L minimum.' }
        : { title: 'Dissolved oxygen dipping', body: 'At ' + fmt(k, v) + ' mg/L, close to the ' + lim.lo.toFixed(2) + ' mg/L minimum.' };
    }
    if (k === 'turb') {
      return s === 'crit'
        ? { title: 'High turbidity', body: 'Up to ' + fmt(k, v) + ' NTU, above the ' + lim.hi.toFixed(1) + ' NTU limit.' }
        : { title: 'Turbidity near limit', body: 'At ' + fmt(k, v) + ' NTU, approaching the ' + lim.hi.toFixed(1) + ' NTU limit.' };
    }
    if (k === 'ph') {
      var low = v < lim.lo;
      return s === 'crit'
        ? { title: low ? 'pH below range' : 'pH above range', body: 'Reading ' + fmt(k, v) + ', outside the ' + lim.lo + '–' + lim.hi + ' target band.' }
        : { title: low ? 'pH drifting low' : 'pH drifting high', body: 'Reading ' + fmt(k, v) + ', near the edge of the ' + lim.lo + '–' + lim.hi + ' target band.' };
    }
    if (k === 'ec') {
      return s === 'crit'
        ? { title: 'Conductivity spiking', body: 'Up to ' + fmt(k, v) + ' µS/cm, above the ' + lim.hi + ' µS/cm limit.' }
        : { title: 'Conductivity rising', body: 'At ' + fmt(k, v) + ' µS/cm, close to the ' + lim.hi + ' µS/cm limit.' };
    }
    if (k === 'tds') {
      return s === 'crit'
        ? { title: 'TDS above range', body: 'Up to ' + fmt(k, v) + ' ppm, above the ' + lim.hi + ' ppm limit.' }
        : { title: 'TDS climbing', body: 'At ' + fmt(k, v) + ' ppm, close to the ' + lim.hi + ' ppm limit.' };
    }
    return { title: lim.full + (s === 'crit' ? ' out of range' : ' nearing limit'), body: 'Reading ' + fmtVal(k, v) + ' · target ' + rangeText(k) + '.' };
  }

  /* ---------- 30-day rollups ---------- */
  function freshness(endTs) {
    // simulated plan adherence: a day is "on plan" when the station delivered at least 22 hourly readings
    // (today is pro-rated against the hours elapsed so far)
    var days = [], todayStart = startOfDay(endTs == null ? END_H : endTs);
    for (var d = DAYS - 1; d >= 0; d--) {
      var s = todayStart - d * DAY, e = s + DAY;
      days.push({ start: s, end: e, label: new Date(s).toISOString(), count: 0 });
    }
    return days;
  }
  function complianceOf(rows) {
    var total = 0, good = 0;
    rows.forEach(function (r) { K.forEach(function (k) { total++; var s = status(k, r[k]); if (s === 'ok') good++; else if (s === 'warn') good += 0.5; }); });
    return { good: good, total: total, pct: total ? good / total * 100 : 100 };
  }

  /* ---------- prediction (rule-based, same idea as the Laravel baseline predictor) ---------- */
  function predict(id) {
    var dev = deviceById(id), pen = 0;
    K.forEach(function (k) { var s = dev.status[k]; pen += s === 'crit' ? 2 : s === 'warn' ? 0.8 : 0; });
    var sc = [2.2 - pen * 1.1, 0.8 + Math.min(pen, 2.2) * 0.5 - Math.abs(pen - 1.4) * 0.2, -0.6 + pen * 0.9];
    var ex = sc.map(Math.exp), sm = ex.reduce(function (a, b) { return a + b; }, 0), labels = ['Good', 'Watch', 'Polluted'];
    var probs = ex.map(function (x, i) { return { label: labels[i], p: x / sm }; });
    var best = probs.reduce(function (a, b) { return b.p > a.p ? b : a; }, probs[0]);
    return { id: id, label: best.label, probs: probs, model: 'Rule-based baseline', basis_ts: dev.last.ts };
  }

  function recompute() {
    HISTORY = {}; LAST = {}; STATUS = {};
    DEVICES.forEach(function (dev) {
      var hist = genHistory(dev);
      HISTORY[dev.id] = hist;
      var l = hist[hist.length - 1];
      var last = { ts: new Date(l.measured_at).getTime() };
      var st = {};
      K.forEach(function (k) { last[k] = l[k]; st[k] = status(k, l[k]); });
      LAST[dev.id] = last; STATUS[dev.id] = st;
      dev.last = last; dev.lastSeen = last.ts; dev.status = st;
      dev.cal_ph = new Date(NOW - 8 * DAY).toISOString();
      dev.cal_ec = new Date(NOW - 8 * DAY).toISOString();
      dev.sd_pending = 0;
      dev.worst = worst(st);
      dev.score = scoreOf(st);
    });

    ALERTS.length = 0;
    DEVICES.forEach(function (dev) {
      K.forEach(function (k) {
        var s = dev.status[k];
        if (s === 'ok') return;
        var c = alertCopy(dev, k, s);
        ALERTS.push({
          id: dev.id + '-' + k, device: dev.id, deviceName: dev.name, param: k,
          severity: s, title: c.title, body: c.body, at: dev.last.ts, icon: k
        });
      });
    });
    ALERTS.sort(function (a, b) {
      var rank = { crit: 0, warn: 1 };
      if (rank[a.severity] !== rank[b.severity]) return rank[a.severity] - rank[b.severity];
      return Date.parse(b.at) - Date.parse(a.at);
    });

    CONSISTENCY = {};
    DEVICES.forEach(function (dev) {
      var days = freshness(), map = {};
      days.forEach(function (x) { map[x.start] = x; });
      history(dev.id).forEach(function (r) { var s = startOfDay(r.t); if (map[s]) map[s].count++; });
      days.forEach(function (x) {
        var expected = x.start === startOfDay(END_H) ? (new Date(END_H).getHours() + 1) : 24;
        x.expected = expected;
        x.onPlan = x.count >= Math.max(0, Math.min(22, expected - 2));
      });
      CONSISTENCY[dev.id] = { days: days, onPlan: days.filter(function (x) { return x.onPlan; }).length, total: days.length };
    });

    /* daily volume across all stations */
    VOLUME = freshness(END_H - DAY);
    var volMap = {};
    VOLUME.forEach(function (x) { volMap[x.start] = x; x.count = 0; });
    DEVICES.forEach(function (dev) { history(dev.id).forEach(function (r) { var s = startOfDay(r.t); if (volMap[s]) volMap[s].count++; }); });
    VOLUME_TOTAL = VOLUME.reduce(function (a, x) { return a + x.count; }, 0);
    VOLUME_MAX = DEVICES.length * 24 * DAYS;
    VOLUME_CAP = DEVICES.length * 24;

    /* 30-day compliance rollups (all stations + per station) */
    var allRows = [];
    DEVICES.forEach(function (d) { allRows = allRows.concat(history(d.id)); });
    COMPLIANCE_ALL = complianceOf(allRows);
    COMPLIANCE = {};
    DEVICES.forEach(function (d) { COMPLIANCE[d.id] = complianceOf(history(d.id)); });

    var turbSum = 0, turbN = 0;
    allRows.forEach(function (r) { turbSum += r.turb; turbN++; });
    AVG_TURB = turbN ? turbSum / turbN : 0;
    TURB_LOWER_PCT = Math.max(0, Math.round((1 - AVG_TURB / turbBase) * 100));

    var tot = 0, good = 0;
    DEVICES.forEach(function (d) { tot += COMPLIANCE[d.id].total; good += COMPLIANCE[d.id].good; });
    AVG_COMPLIANCE = tot ? good / tot * 100 : 100;
    publish();
  }

  /* ---------- station add / remove ---------- */
  function makeProfile(id) {
    var h = hash32('station:' + id), r = mulberry32(h);
    function between(a, b) { return a + (b - a) * r(); }
    var events = {};
    if (r() < 0.55) events.doRamp = { amp: +between(1.2, 3.2).toFixed(2), span: Math.round(between(18, 42)), hold: Math.round(between(0, 2)) };
    if (r() < 0.5) events.turbBump = { amp: +between(0.8, 3.4).toFixed(1), center: Math.round(between(10, 22)), width: Math.round(between(12, 22)) };
    if (r() < 0.35) events.phDip = +between(0.08, 0.22).toFixed(2);
    if (r() < 0.3) events.ecBoost = Math.round(between(60, 160));
    if (r() < 0.3) events.tempDip = +between(0.2, 0.55).toFixed(2);
    var gaps = [], n = 1 + Math.floor(r() * 4);
    for (var i = 0; i < n; i++) { var start = Math.round(between(12, 650)); gaps.push([start, start + Math.round(between(3, 9))]); }
    return {
      seed: h % 1000000,
      phase: +(r() * 6.283).toFixed(2),
      profile: {
        turbBase: +between(2.1, 2.9).toFixed(2), doOff: +between(-0.14, 0.12).toFixed(2),
        phOff: +between(-0.07, 0.12).toFixed(2), ecBase: Math.round(between(440, 640)),
        tempOff: +between(-0.1, 0.2).toFixed(2), events: events, gaps: gaps
      }
    };
  }
  function addDevice(st) {
    var existing = st && deviceById(st.id);
    if (existing) return existing;
    var g = makeProfile(st.id);
    var dev = {
      id: st.id, name: st.name || st.id, loc: st.loc || '', kind: st.kind || 'Monitoring station', place: st.place || 'Kota Malang',
      battery: typeof st.battery === 'number' ? st.battery : 55 + (hash32('bat:' + st.id) % 40),
      cal_ph: null, cal_ec: null, sd_pending: 0, fw: '0.3.1',
      lat: st.lat, lng: st.lng, pinW: st.pinW || 'top', pinT: st.pinT || 'top',
      seed: g.seed, phase: g.phase, profile: g.profile
    };
    DEVICES.push(dev);
    return dev;
  }
  function removeDevice(id) {
    var i = -1;
    for (var j = 0; j < DEVICES.length; j++) if (DEVICES[j].id === id) { i = j; break; }
    if (i >= 0) DEVICES.splice(i, 1);
  }
  /* Align the data layer with the settings station list (keeps order, adds missing, drops removed). */
  function syncStations(list) {
    var ids = Object.create(null), order = [];
    (list || []).forEach(function (s) {
      if (!s || !s.id || ids[s.id]) return;
      ids[s.id] = true; order.push(s.id); addDevice(s);
    });
    for (var i = DEVICES.length - 1; i >= 0; i--) if (!ids[DEVICES[i].id]) DEVICES.splice(i, 1);
    var byId = Object.create(null);
    DEVICES.forEach(function (d) { byId[d.id] = d; });
    var sorted = [];
    order.forEach(function (id) { if (byId[id]) sorted.push(byId[id]); });
    DEVICES.length = 0;
    Array.prototype.push.apply(DEVICES, sorted);
  }

  /* ---------- daylight formatting helpers ---------- */
  var pad2 = function (n) { return n < 10 ? '0' + n : '' + n; };
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  function sameDay(a, b) { return dayKey(a) === dayKey(b); }
  function hhmm(ts) { var d = new Date(ts); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function dayMonth(ts) { var d = new Date(ts); return d.getDate() + ' ' + MONTHS[d.getMonth()]; }
  function when(ts) {
    var d = new Date(ts), now = new Date();
    if (sameDay(ts, now)) return 'Today, ' + hhmm(ts);
    if (sameDay(ts, now.getTime() - DAY)) return 'Yesterday, ' + hhmm(ts);
    return d.getDate() + ' ' + MONTHS[d.getMonth()] + ', ' + hhmm(ts);
  }
  function shortWhen(ts) {
    var now = Date.now();
    if (sameDay(ts, now)) return hhmm(ts);
    if (sameDay(ts, now - DAY)) return 'Yest. ' + hhmm(ts);
    return dayMonth(ts);
  }
  function ago(ts) {
    var s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 45) return 'just now';
    var m = Math.round(s / 60);
    if (m < 60) return m + ' min ago';
    var h = Math.round(m / 60);
    if (h < 24) return h + ' h ago';
    return Math.round(h / 24) + ' d ago';
  }
  function longDate(ts) { var d = new Date(ts); return WEEKDAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS_LONG[d.getMonth()]; }

  /* CSV export for a station */
  function csv(id) {
    var rows = history(id), lines = ['measured_at,' + K.join(',')];
    rows.forEach(function (r) { lines.push([r.measured_at].concat(K.map(function (k) { return r[k]; })).join(',')); });
    return lines.join('\r\n');
  }

  /* Place the next station on a free point inside the map bounds (deterministic per index). */
  function suggestPoint(index) {
    var r = mulberry32(hash32('pin:' + index)), latMin = -7.996, latMax = -7.912, lngMin = 112.592, lngMax = 112.648;
    return { lat: +(latMin + r() * (latMax - latMin)).toFixed(4), lng: +(lngMin + r() * (lngMax - lngMin)).toFixed(4) };
  }

  /* Malang basemap exports (assets/img/malang-{wide,tall}-{sat,street}.jpg).
     wide = desktop / landscape crop, tall = phone / portrait crop. Pins are placed from lat/lng. */
  var MAP = {
    wide: { west: 112.54425, east: 112.69425, south: -8.000, north: -7.906, w: 2000, h: 1266 },
    tall: { west: 112.585,   east: 112.6535,  south: -8.004, north: -7.902, w: 1200, h: 1804 },
    credit: 'Imagery © Esri, Maxar, Earthstar Geographics · Map © Esri, HERE, Garmin, OpenStreetMap contributors'
  };
  MAP.wide.aspect = MAP.wide.w / MAP.wide.h;
  MAP.tall.aspect = MAP.tall.w / MAP.tall.h;

  var API = {
    K: K, LIM: LIM, ST: ST, DAYS: DAYS, HOUR: HOUR, DAY: DAY, MAP: MAP,
    NOW: NOW, END_H: END_H,
    devices: DEVICES, alerts: ALERTS,
    status: status, fmt: fmt, fmtVal: fmtVal, rangeText: rangeText,
    worst: worst, scoreOf: scoreOf, deviceById: deviceById, history: history, lastN: lastN,
    windowHours: windowHours, windowDays: windowDays,
    consistency: CONSISTENCY, volume: VOLUME, volumeTotal: VOLUME_TOTAL, volumeMax: VOLUME_MAX, volumeCap: VOLUME_CAP,
    compliance: COMPLIANCE, complianceAll: COMPLIANCE_ALL, avgCompliance: AVG_COMPLIANCE,
    avgTurb: AVG_TURB, turbLowerPct: TURB_LOWER_PCT, turbBase: turbBase,
    predict: predict, csv: csv,
    addDevice: addDevice, removeDevice: removeDevice, syncStations: syncStations, suggestPoint: suggestPoint,
    refresh: recompute,
    fmtTime: hhmm, fmtWhen: when, fmtShortWhen: shortWhen, fmtAgo: ago, fmtDay: dayMonth, fmtLongDate: longDate
  };
  function publish() {
    API.consistency = CONSISTENCY; API.volume = VOLUME; API.volumeTotal = VOLUME_TOTAL;
    API.volumeMax = VOLUME_MAX; API.volumeCap = VOLUME_CAP;
    API.compliance = COMPLIANCE; API.complianceAll = COMPLIANCE_ALL; API.avgCompliance = AVG_COMPLIANCE;
    API.avgTurb = AVG_TURB; API.turbLowerPct = TURB_LOWER_PCT;
  }
  window.AT_DATA = API;
  recompute();
})();
