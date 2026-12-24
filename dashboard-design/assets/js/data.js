/*
 * Airtracking · station data layer
 * Mirrors the shape of the Laravel API (/api/public/devices, /history, /limits)
 * and holds the built-in station set along the Brantas river corridor in Lowokwaru,
 * Kota Malang (twelve named points, one per surveyed coordinate).
 *
 * Every station starts offline: no ESP32 device is linked yet, so it has no
 * history, latest reading, alert or score. Adding, renaming or removing a station
 * updates the station list and the derived rollups (consistency, volume,
 * compliance) in place, ready for readings to arrive.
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
    crit: { sym: '▲', label: 'Out of range', short: 'Out of range' },
    off:  { sym: '–', label: 'Offline',      short: 'Offline' }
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
  function fmtVal(k, v) { return v == null ? '–' : fmt(k, v) + (LIM[k].unit ? ' ' + LIM[k].unit : ''); }
  function rangeText(k) {
    var p = LIM[k];
    if (p.sides === 'lh') return p.lo + ' – ' + p.hi + (p.unit ? ' ' + p.unit : '');
    if (p.sides === 'h') return '≤ ' + p.hi + (p.unit ? ' ' + p.unit : '');
    return '≥ ' + p.lo + (p.unit ? ' ' + p.unit : '');
  }
  /* ---------- deterministic helpers (suggested points for newly added stations) ---------- */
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

  /* ---------- stations (built-in set) ----------
   * Twelve surveyed points along the Brantas in Lowokwaru, north to south.
   * pinW = preferred label side on the wide (landscape) basemap, pinT on the tall crop.
   */
  var DEVICES = [
    { id: 'AIR-01', name: 'Jembatan Pasar Dinoyo',      loc: 'LOK-01', kind: 'River bridge', place: 'Tlogomas, Lowokwaru',    lat: -7.935782, lng: 112.609212, pinW: 'left',         pinT: 'top' },
    { id: 'AIR-02', name: 'Bantaran Vinolia',           loc: 'LOK-02', kind: 'Riverbank',    place: 'Dinoyo, Lowokwaru',       lat: -7.939337, lng: 112.611580, pinW: 'left',         pinT: 'left' },
    { id: 'AIR-03', name: 'Jembatan Vinolia',           loc: 'LOK-03', kind: 'River bridge', place: 'Dinoyo, Lowokwaru',       lat: -7.939572, lng: 112.611890, pinW: 'right',        pinT: 'right' },
    { id: 'AIR-04', name: 'Bantaran Jatimulyo',         loc: 'LOK-04', kind: 'Riverbank',    place: 'Jatimulyo, Lowokwaru',    lat: -7.941945, lng: 112.612740, pinW: 'left',         pinT: 'left' },
    { id: 'AIR-05', name: 'Kali Brantas Gang 5',        loc: 'LOK-05', kind: 'River stream', place: 'Dinoyo, Lowokwaru',       lat: -7.942863, lng: 112.612661, pinW: 'left',         pinT: 'left' },
    { id: 'AIR-06', name: 'Kali Brantas Dinoyo',        loc: 'LOK-06', kind: 'River stream', place: 'Dinoyo, Lowokwaru',       lat: -7.943456, lng: 112.612777, pinW: 'bottom-right', pinT: 'right' },
    { id: 'AIR-07', name: 'Bantaran Dinoyo Timur',      loc: 'LOK-07', kind: 'Riverbank',    place: 'Dinoyo, Lowokwaru',       lat: -7.943979, lng: 112.612935, pinW: 'right',        pinT: 'top' },
    { id: 'AIR-08', name: 'Sungai Brantas Suhat',       loc: 'LOK-08', kind: 'River stream', place: 'Ketawanggede, Lowokwaru', lat: -7.949051, lng: 112.615677, pinW: 'top',          pinT: 'top' },
    { id: 'AIR-09', name: 'Jembatan Soekarno-Hatta',    loc: 'LOK-09', kind: 'River bridge', place: 'Ketawanggede, Lowokwaru', lat: -7.949585, lng: 112.616027, pinW: 'right',        pinT: 'right' },
    { id: 'AIR-10', name: 'Bantaran Polinema',          loc: 'LOK-10', kind: 'Riverbank',    place: 'Dinoyo, Lowokwaru',       lat: -7.944383, lng: 112.613993, pinW: 'right',        pinT: 'bottom-right' },
    { id: 'AIR-11', name: 'Bantaran Soekarno-Hatta',    loc: 'LOK-11', kind: 'Riverbank',    place: 'Ketawanggede, Lowokwaru', lat: -7.949555, lng: 112.616010, pinW: 'bottom',       pinT: 'left' },
    { id: 'AIR-12', name: 'Kali Brantas Penanggungan',  loc: 'LOK-12', kind: 'River stream', place: 'Penanggungan, Klojen',    lat: -7.951871, lng: 112.619215, pinW: 'bottom-right', pinT: 'bottom-right' }
  ];

  var NOW = Date.now();
  var END_H = Math.floor(NOW / HOUR) * HOUR;     // readings are aligned to the hour
  var DAYS = 30;
  var SLOTS_PER_DAY = 24;                        // hourly upload schedule

  /* ---------- derived state (rebuilt whenever the station list changes) ---------- */
  var HISTORY = {}, LAST = {}, STATUS = {}, CONSISTENCY = {}, COMPLIANCE = {}, ALERTS = [];
  var VOLUME = [], VOLUME_TOTAL = 0, VOLUME_MAX = 0, VOLUME_CAP = 0;
  var COMPLIANCE_ALL = { good: 0, total: 0, pct: null }, AVG_TURB = 0, TURB_LOWER_PCT = 0, AVG_COMPLIANCE = null;
  var turbBase = 3.4;

  function history(id) { return HISTORY[id] || []; }
  function lastN(id, n) { var h = HISTORY[id] || []; return h.slice(Math.max(0, h.length - n)); }
  function windowHours(id, hours) { var h = HISTORY[id] || []; return h.filter(function (r) { return r.t > END_H - hours * HOUR; }); }
  function windowDays(id, days) { var h = HISTORY[id] || []; return h.filter(function (r) { return r.t > END_H - days * DAY; }); }

  function worst(st) {
    if (!st) return 'off';
    var r = 'off';
    K.forEach(function (k) {
      var s = st[k];
      if (s === 'crit') r = 'crit';
      else if (s === 'warn' && r !== 'crit') r = 'warn';
      else if (s === 'ok' && r === 'off') r = 'ok';
    });
    return r;
  }
  function scoreOf(st) {
    if (!st) return null;
    var any = false, s = 100;
    K.forEach(function (k) {
      if (st[k] == null) return;
      any = true;
      if (st[k] === 'crit') s -= 8.6; else if (st[k] === 'warn') s -= 4.3;
    });
    return any ? Math.max(0, +s.toFixed(1)) : null;
  }
  function online(d) { return !!(d && d.last && d.status); }
  function deviceById(id) { for (var i = 0; i < DEVICES.length; i++) if (DEVICES[i].id === id) return DEVICES[i]; return null; }

  /* ---------- 30-day rollups ---------- */
  function freshness(endTs) {
    var days = [], todayStart = startOfDay(endTs == null ? END_H : endTs);
    for (var d = DAYS - 1; d >= 0; d--) {
      var s = todayStart - d * DAY;
      days.push({ start: s, end: s + DAY, label: new Date(s).toISOString(), count: 0 });
    }
    return days;
  }
  function complianceOf(rows) {
    var total = 0, good = 0;
    rows.forEach(function (r) { K.forEach(function (k) { total++; var s = status(k, r[k]); if (s === 'ok') good++; else if (s === 'warn') good += 0.5; }); });
    return { good: good, total: total, pct: total ? good / total * 100 : null };
  }

  /* ---------- prediction (rule-based, same idea as the Laravel baseline predictor) ---------- */
  function predict(id) {
    var dev = deviceById(id);
    if (!dev || !dev.last || !dev.status) return { id: id, label: null, probs: [], model: 'Rule-based baseline', basis_ts: null };
    var pen = 0;
    K.forEach(function (k) { var s = dev.status[k]; pen += s === 'crit' ? 2 : s === 'warn' ? 0.8 : 0; });
    var sc = [2.2 - pen * 1.1, 0.8 + Math.min(pen, 2.2) * 0.5 - Math.abs(pen - 1.4) * 0.2, -0.6 + pen * 0.9];
    var ex = sc.map(Math.exp), sm = ex.reduce(function (a, b) { return a + b; }, 0), labels = ['Good', 'Watch', 'Polluted'];
    var probs = ex.map(function (x, i) { return { label: labels[i], p: x / sm }; });
    var best = probs.reduce(function (a, b) { return b.p > a.p ? b : a; }, probs[0]);
    return { id: id, label: best.label, probs: probs, model: 'Rule-based baseline', basis_ts: dev.last.ts };
  }

  function recompute() {
    HISTORY = {}; LAST = {}; STATUS = {}; ALERTS.length = 0;
    DEVICES.forEach(function (dev) {
      HISTORY[dev.id] = [];
      LAST[dev.id] = null; STATUS[dev.id] = null;
      dev.last = null; dev.lastSeen = null; dev.status = null;
      dev.worst = 'off'; dev.score = null;
    });

    CONSISTENCY = {};
    DEVICES.forEach(function (dev) {
      var days = freshness();
      days.forEach(function (x) {
        x.expected = x.start === startOfDay(END_H) ? (new Date(END_H).getHours() + 1) : SLOTS_PER_DAY;
        x.onPlan = false;
      });
      CONSISTENCY[dev.id] = { days: days, onPlan: 0, total: days.length };
    });

    /* daily volume across all stations: 30 complete days, nothing collected yet */
    VOLUME = freshness(END_H - DAY);
    VOLUME.forEach(function (x) { x.count = 0; });
    VOLUME_TOTAL = 0;
    VOLUME_MAX = DEVICES.length * SLOTS_PER_DAY * DAYS;
    VOLUME_CAP = DEVICES.length * SLOTS_PER_DAY;

    COMPLIANCE_ALL = complianceOf([]);
    COMPLIANCE = {};
    DEVICES.forEach(function (d) { COMPLIANCE[d.id] = complianceOf([]); });
    AVG_TURB = 0; TURB_LOWER_PCT = 0; AVG_COMPLIANCE = null;
    publish();
  }

  /* ---------- station add / remove ---------- */
  function addDevice(st) {
    var existing = st && deviceById(st.id);
    if (existing) return existing;
    var dev = {
      id: st.id, name: st.name || st.id, loc: st.loc || '', kind: st.kind || 'Monitoring station', place: st.place || 'Kota Malang',
      lat: st.lat, lng: st.lng, pinW: st.pinW || 'top', pinT: st.pinT || 'top', active: st.active !== false,
      last: null, lastSeen: null, status: null, worst: 'off', score: null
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
    if (ts == null) return 'Not yet';
    var s = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (s < 45) return 'just now';
    var m = Math.round(s / 60);
    if (m < 60) return m + ' min ago';
    var h = Math.round(m / 60);
    if (h < 24) return h + ' h ago';
    return Math.round(h / 24) + ' d ago';
  }
  function longDate(ts) { var d = new Date(ts); return WEEKDAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS_LONG[d.getMonth()]; }

  /* CSV export for a station (header only until readings arrive) */
  function csv(id) {
    var rows = history(id), lines = ['measured_at,' + K.join(',')];
    rows.forEach(function (r) { lines.push([r.measured_at].concat(K.map(function (k) { return r[k]; })).join(',')); });
    return lines.join('\r\n');
  }

  /* Place the next station on a free point inside the map bounds (deterministic per index). */
  function suggestPoint(index) {
    var r = mulberry32(hash32('pin:' + index)), latMin = -7.996, latMax = -7.912, lngMin = 112.592, lngMax = 112.648;
    return { lat: +(latMin + r() * (latMax - latMin)).toFixed(6), lng: +(lngMin + r() * (lngMax - lngMin)).toFixed(6) };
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
    worst: worst, scoreOf: scoreOf, online: online, deviceById: deviceById, history: history, lastN: lastN,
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
