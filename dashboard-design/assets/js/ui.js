/*
 * Airtracking · UI components & SVG chart builders (no dependencies)
 */
(function () {
  'use strict';
  var D = window.AT_DATA, K = D.K, LIM = D.LIM, ST = D.ST;
  var K_ICON = { ph: 'droplet', ec: 'zap', tds: 'filter', do: 'wind', temp: 'thermometer', turb: 'waves' };
  var SHORT = { ok: 'Normal', warn: 'Watch', crit: 'Alert', off: 'Offline' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(name, cls) { return '<svg class="ic' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>'; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function mean(a) { if (!a.length) return 0; var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / a.length; }
  function fmt(k, v) { return D.fmt(k, v); }
  function unitTxt(k) { return LIM[k].unit ? ' ' + LIM[k].unit : ''; }

  function statusPill(sev, short) {
    if (!sev || !ST[sev]) return '';
    return '<span class="pill pill-' + sev + '"><span class="pill-sym" aria-hidden="true">' + ST[sev].sym + '</span>' + (short ? SHORT[sev] : ST[sev].label) + '</span>';
  }

  /* ---------- ring gauge ---------- */
  function gaugeHTML(score, opt) {
    opt = opt || {};
    var r = 82, c = 100, a0 = 130 * Math.PI / 180, a1 = 410 * Math.PI / 180;
    var x1 = (c + r * Math.cos(a0)).toFixed(2), y1 = (c + r * Math.sin(a0)).toFixed(2);
    var x2 = (c + r * Math.cos(a1)).toFixed(2), y2 = (c + r * Math.sin(a1)).toFixed(2);
    var arc = 'M' + x1 + ' ' + y1 + ' A' + r + ' ' + r + ' 0 1 1 ' + x2 + ' ' + y2;
    var off = score == null || score === '' || !isFinite(Number(score));
    var val = off ? 0 : clamp(Number(score), 0, 100);
    var tone = off ? ' is-off' : val < 60 ? ' is-crit' : val < 80 ? ' is-warn' : '';
    var label = opt.label || 'Water quality';
    return '<div class="gauge' + (opt.cls ? ' ' + opt.cls : '') + tone + '">' +
      '<svg viewBox="0 0 200 200" role="img" aria-label="' + esc(label) + (off ? ': no reading yet' : ': ' + val + ' percent') + '">' +
        '<path class="gauge-track" d="' + arc + '" pathLength="100"/>' +
        '<path class="gauge-val" d="' + arc + '" pathLength="100" style="stroke-dasharray:' + val + ' 100"/>' +
      '</svg>' +
      '<div class="gauge-center"><span class="gauge-label">' + esc(label) + '</span>' +
        '<span class="gauge-num">' + (off ? '–' : fmtNum(val) + '<small>%</small>') + '</span>' +
        (opt.note ? '<span class="gauge-note">' + esc(opt.note) + '</span>' : '') +
      '</div></div>';
  }
  function fmtNum(v) { return (Math.round(v * 10) / 10).toFixed(v % 1 === 0 ? 0 : 1).replace(/\.0$/, ''); }

  /* ---------- sparkline ---------- */
  function smoothPath(pts) {
    if (pts.length < 2) return '';
    var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      var c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      var c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += 'C' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ',' + c2x.toFixed(1) + ' ' + c2y.toFixed(1) + ',' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d;
  }
  function sparkline(vals, sev) {
    var W = 110, H = 34, P = 4;
    if (!vals || vals.length < 2) return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true"></svg>';
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals), sp = (mx - mn) || 1;
    var pts = vals.map(function (v, i) { return [P + i / (vals.length - 1) * (W - 2 * P), H - P - (v - mn) / sp * (H - 2 * P)]; });
    var line = smoothPath(pts);
    var area = line + 'L' + pts[pts.length - 1][0].toFixed(1) + ' ' + H + 'L' + pts[0][0].toFixed(1) + ' ' + H + 'Z';
    return '<svg class="spark sev-' + sev + '" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
      '<path class="sp-area" d="' + area + '"/><path class="sp-line" d="' + line + '" vector-effect="non-scaling-stroke"/></svg>';
  }

  /* ---------- 24-hour bar chart (hero card) ---------- */
  function bars24(k, rows, emptyCopy) {
    var lim = LIM[k], n = rows.length, W = 340, H = 116;
    if (!n) return '<div class="chart-empty">' + ic('radio') + '<b>No readings yet</b><span>' + esc(emptyCopy || 'Waiting for the first hourly upload from an ESP32 station.') + '</span></div>';
    var vals = rows.map(function (r) { return r[k]; });
    var base = k === 'ph' ? 6.0 : k === 'temp' ? 20 : 0;
    var top = Math.max.apply(null, vals) + (k === 'ph' ? 0.15 : Math.max(0.1, (Math.max.apply(null, vals) - base) * 0.05));
    var step = W / n, bw = Math.max(3.4, step * 0.44);
    var out = '';
    rows.forEach(function (r, i) {
      var v = r[k], sev = D.status(k, v);
      var h = Math.max(3, clamp((v - base) / (top - base), 0, 1) * (H - 6));
      var x = i * step + (step - bw) / 2, y = H - h;
      var op = sev === 'ok' ? (0.5 + 0.5 * (i / Math.max(1, n - 1))).toFixed(2) : 1;
      var tipTxt = D.fmtTime(r.measured_at) + ' · ' + fmt(k, v) + unitTxt(k) + ' · ' + ST[sev].label;
      out += '<rect class="bar bar-' + sev + '" x="' + x.toFixed(2) + '" y="' + y.toFixed(2) + '" width="' + bw.toFixed(2) + '" height="' + h.toFixed(2) + '" rx="' + Math.min(2.6, bw / 2).toFixed(2) + '" style="--op:' + op + '" data-tip="' + esc(tipTxt) + '"/>';
    });
    var axis = [0, Math.round((n - 1) / 4), Math.round((n - 1) / 2), Math.round((n - 1) * 0.75), n - 1].map(function (i, idx) {
      return '<span>' + (idx === 4 ? 'Now' : D.fmtTime(rows[i].measured_at)) + '</span>';
    }).join('');
    return '<div class="bars-wrap"><svg class="bars" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="Last 24 hours of ' + esc(lim.full) + '">' + out + '</svg>' +
      '<div class="bars-axis">' + axis + '</div></div>';
  }

  /* ---------- trend chart ---------- */
  function buildTrend(k, rows, emptyCopy) {
    var narrow = window.innerWidth <= 640;
    var lim = LIM[k], W = narrow ? 380 : 760, H = narrow ? 240 : 268, L = narrow ? 34 : 44, R = narrow ? 10 : 14, T = 14, B = narrow ? 28 : 32, n = rows.length;
    if (n < 2) return { svg: '<div class="empty tall">' + esc(emptyCopy || 'Not enough history yet — at least two readings are needed.') + '</div>', geom: null };
    var vals = rows.map(function (r) { return r[k]; });
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
    var sp = (mx - mn) || Math.max(1, Math.abs(mx) * 0.08);
    var pad = Math.max(sp * 0.32, lim.dec >= 2 ? 0.1 : lim.dec === 1 ? 0.5 : 8);
    var dLo = mn - pad, dHi = mx + pad;
    if (lim.lo === 0 && dLo < 0) dLo = 0;
    var X = function (i) { return L + i / (n - 1) * (W - L - R); };
    var Y = function (v) { return T + (1 - (v - dLo) / (dHi - dLo)) * (H - T - B); };

    var bTop = Y(clamp(lim.hi, dLo, dHi)), bBot = Y(clamp(lim.lo, dLo, dHi));
    if (lim.sides === 'l') bTop = T;
    if (lim.sides === 'h') bBot = H - B;
    var grid = '', i;
    for (i = 0; i <= 3; i++) {
      var gv = dLo + (dHi - dLo) * i / 3, gy = Y(gv).toFixed(1);
      grid += '<line class="tr-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + gy + '" y2="' + gy + '"/>' +
        '<text class="tr-ylab" x="' + (L - 9) + '" y="' + (+gy + 4) + '" text-anchor="end">' + Number(gv).toFixed(lim.dec) + '</text>';
    }
    var xlab = '';
    for (i = 0; i < 5; i++) {
      var idx = Math.round((n - 1) * i / 4);
      xlab += '<text class="tr-xlab" x="' + X(idx).toFixed(1) + '" y="' + (H - 9) + '" text-anchor="' + (i === 0 ? 'start' : i === 4 ? 'end' : 'middle') + '">' + D.fmtDay(rows[idx].measured_at) + '</text>';
    }
    var pts = '', dots = '';
    for (i = 0; i < n; i++) {
      var px = X(i).toFixed(1), py = Y(vals[i]).toFixed(1);
      pts += px + ',' + py + ' ';
      if (D.status(k, vals[i]) === 'crit') dots += '<circle class="tr-crit" cx="' + px + '" cy="' + py + '" r="2.6"/>';
    }
    var ptStr = pts.trim().replace(/ /g, ' L');
    var line = 'M' + ptStr;
    var first = ptStr.split(' ')[0].split(',');
    var last = X(n - 1).toFixed(1) + ',' + Y(vals[n - 1]).toFixed(1);
    var area = 'M' + first[0] + ' ' + first[1] + ' L' + ptStr + ' L' + X(n - 1).toFixed(1) + ' ' + (H - B) + ' L' + first[0] + ' ' + (H - B) + ' Z';
    var lastX = X(n - 1), lastY = Y(vals[n - 1]);

    var svg = '<svg class="trend-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(lim.full) + ' trend, last ' + n + ' hourly readings">' +
      '<defs><linearGradient id="trArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--brand)" stop-opacity=".22"/><stop offset="1" stop-color="var(--brand)" stop-opacity="0"/></linearGradient></defs>' +
      '<rect class="tr-band" x="' + L + '" y="' + Math.min(bTop, bBot).toFixed(1) + '" width="' + (W - L - R) + '" height="' + Math.abs(bBot - bTop).toFixed(1) + '"/>' +
      grid +
      '<path class="tr-area" d="' + area + '" fill="url(#trArea)"/>' +
      '<path class="tr-line" d="' + line + '"/>' + dots +
      '<line id="trCross" class="tr-cross" y1="' + T + '" y2="' + (H - B) + '" style="display:none"/>' +
      '<circle id="trDot" class="tr-dot" r="5.5" style="display:none"/>' +
      '<circle class="tr-latest" cx="' + lastX.toFixed(1) + '" cy="' + lastY.toFixed(1) + '" r="5"/>' +
      xlab +
      '<rect id="trOverlay" x="' + L + '" y="' + T + '" width="' + (W - L - R) + '" height="' + (H - T - B) + '" fill="transparent"/>' +
      '</svg>';
    return { svg: svg, geom: { rows: rows, k: k, X: X, Y: Y, W: W, H: H, L: L, R: R, T: T, B: B } };
  }

  /* ---------- parameter card ---------- */
  function pCardHTML(k, dev, active) {
    var lim = LIM[k], last = dev.last || {}, st = dev.status || {};
    var v = last[k] == null ? null : last[k], sev = st[k] || 'off';
    var vals = D.lastN(dev.id, 24).map(function (r) { return r[k]; });
    return '<button type="button" class="p-card sev-' + sev + (active ? ' is-active' : '') + '" data-param="' + k + '" aria-pressed="' + (!!active) + '" title="Show ' + esc(lim.full) + ' trend">' +
      '<span class="p-head"><span class="p-name">' + esc(lim.name) + '</span><span class="p-status st-' + sev + '">' + ST[sev].sym + ' ' + SHORT[sev] + '</span></span>' +
      '<span class="p-val">' + fmt(k, v) + '<small>' + esc(lim.unit) + '</small></span>' +
      sparkline(vals, sev) +
      '<span class="p-foot">Target ' + esc(D.rangeText(k)) + '</span>' +
    '</button>';
  }

  /* ---------- alerts ---------- */
  function alertItemHTML(a, compact) {
    return '<button type="button" class="alert-item sev-' + a.severity + (compact ? ' is-compact' : '') + '" data-alert="' + esc(a.id) + '">' +
      '<span class="alert-ic">' + ic(K_ICON[a.param]) + '</span>' +
      '<span class="alert-txt"><span class="alert-title">' + esc(a.title) + '</span><span class="alert-body">' + esc(a.body) + '</span></span>' +
      '<span class="alert-side"><span class="alert-time">' + esc(D.fmtShortWhen(a.at)) + '</span>' +
        (compact ? '' : '<span class="alert-go">View trend ' + ic('arrow-right') + '</span>') +
      '</span></button>';
  }

  /* ---------- insight card ---------- */
  function insightHTML(big) {
    var comp = D.complianceAll.pct, lower = D.turbLowerPct;
    var has = comp != null && D.complianceAll.total > 0;
    var text, stats;
    if (has) {
      text = 'Across the last 30 days, <b>' + comp.toFixed(1) + '%</b> of readings landed inside target range, and turbidity averaged <b>' + D.avgTurb.toFixed(1) + ' NTU</b> — ' + lower + '% below the ' + D.turbBase.toFixed(1) + ' NTU seasonal norm.';
      stats = '<div><b>' + comp.toFixed(1) + '%</b><span>readings in range</span></div><div><b>−' + lower + '%</b><span>turbidity vs norm</span></div><div><b>' + D.volumeTotal.toLocaleString('en-US') + '</b><span>samples in 30 days</span></div>';
    } else {
      text = 'No readings yet. Once ESP32 stations connect, this card shows how many readings stayed inside target range and how average turbidity compares with the ' + D.turbBase.toFixed(1) + ' NTU seasonal norm.';
      stats = '<div><b>–</b><span>readings in range</span></div><div><b>–</b><span>turbidity vs norm</span></div><div><b>' + D.volumeTotal.toLocaleString('en-US') + '</b><span>samples in 30 days</span></div>';
    }
    return '<div class="insight' + (big ? ' insight-lg' : '') + (has ? '' : ' is-offline') + '">' +
      '<div class="insight-top"><span class="insight-kicker">' + ic('sparkle') + '<span>Ahead of last season</span></span>' +
        '<button type="button" class="dots dots-light" data-action="info" data-info="insight" aria-label="About this insight">' + ic('dots') + '</button></div>' +
      '<p class="insight-body">' + text + '</p>' +
      (big ? '<div class="insight-stats">' + stats + '</div>'
           : '<button type="button" class="insight-link" data-go="insights">Explore insights ' + ic('arrow-right') + '</button>') +
    '</div>';
  }

  /* ---------- sampling consistency ---------- */
  function consistencyHTML(dev, cls) {
    var c = D.consistency[dev.id] || { days: [], onPlan: 0, total: 0 }, days = c.days, n = days.length;
    var uploaded = days.some(function (d) { return d.count > 0; });
    var ticks = days.map(function (d) {
      var tip = D.fmtDay(d.start) + ' · ' + d.count + ' readings · ' + (d.onPlan ? 'on plan' : d.count > 0 ? 'below plan' : 'no upload yet');
      return '<i class="' + (d.onPlan ? 'on' : 'off') + '" data-tip="' + esc(tip) + '"></i>';
    }).join('');
    return '<article class="card consistency ' + (cls || '') + (uploaded ? '' : ' is-offline') + '">' +
      '<div class="card-top"><span class="card-kicker">' + ic('calendar') + 'Sampling consistency</span>' +
        '<button type="button" class="dots" data-action="info" data-info="consistency" aria-label="About sampling consistency">' + ic('dots') + '</button></div>' +
      '<div class="cons-big"><b>' + c.onPlan + '</b><span>/' + c.total + '</span><em>days on plan</em></div>' +
      '<div class="ticks" role="img" aria-label="' + c.onPlan + ' of ' + c.total + ' days on plan">' + ticks + '</div>' +
      (n ? '<div class="ticks-axis"><span>' + D.fmtDay(days[0].start) + '</span><span>' + D.fmtDay(days[Math.floor(n / 2)].start) + '</span><span>' + D.fmtDay(days[n - 1].start) + '</span></div>' : '') +
    '</article>';
  }

  /* ---------- station chips ---------- */
  function stationChipsHTML(activeId) {
    return '<div class="station-chips" role="tablist" aria-label="Choose station">' +
      D.devices.map(function (d) {
        return '<button type="button" role="tab" class="chip' + (d.id === activeId ? ' is-active' : '') + '" data-station="' + d.id + '" aria-selected="' + (d.id === activeId) + '">' +
          '<span class="chip-dot sev-' + d.worst + '"></span>' + esc(d.name) + '</button>';
      }).join('') + '</div>';
  }

  /* ---------- empty / system states (six shared cards + the waiting-for-data state) ---------- */
  var ES = {
    first: { icon: 'plus', eyebrow: 'First use', title: 'Start with your first station', body: 'Add an ESP32 station or load the sample network to watch readings arrive hour by hour.', cta: 'Add a station' },
    search: { icon: 'search', eyebrow: 'No results', title: 'Nothing matches that search', body: 'Try a shorter station name, ID or parameter — or clear the search and start again.', cta: 'Clear search' },
    offline: { icon: 'wifi', eyebrow: 'Offline', title: 'You are offline', body: 'Stations keep readings on their SD card and upload them on the next sync. The dashboard will reconnect by itself.', cta: 'Retry connection' },
    error: { icon: 'alert', eyebrow: 'Error', title: 'Something went wrong', body: 'This panel could not be loaded. Your readings are safe — try once more.', cta: 'Try again' },
    done: { icon: 'check', eyebrow: 'All done', title: 'All caught up', body: 'No alerts right now — every parameter sits inside its target range.', cta: 'View insights' },
    locked: { icon: 'lock', eyebrow: 'No permission', title: 'Admin access needed', body: 'Your role can read dashboards and alerts, but this area is limited to admins.', cta: 'Back to overview' },
    waiting: { icon: 'radio', eyebrow: 'Waiting for data', title: 'No stations online yet', body: 'None of the stations has an ESP32 device connected. Link a device and its hourly readings will appear here.', cta: 'Open stations' }
  };
  function emptyState(kind, opt) {
    var m = ES[kind] || ES.done; opt = opt || {};
    var compact = !!opt.compact;
    var title = opt.title || m.title, body = opt.body == null ? m.body : opt.body;
    var cta = opt.cta == null ? m.cta : opt.cta;
    var act = opt.act || kind;
    return '<div class="es es-' + kind + (compact ? ' is-compact' : '') + (opt.cls ? ' ' + opt.cls : '') + '" role="status">' +
      '<span class="es-art" aria-hidden="true"><i class="es-halo"></i><i class="es-drop"></i><span class="es-glyph">' + ic(m.icon) + '</span></span>' +
      '<div class="es-txt"><span class="es-eyebrow">' + esc(opt.eyebrow || m.eyebrow) + '</span><b class="es-title">' + title + '</b>' + (body ? '<p class="es-body">' + body + '</p>' : '') + '</div>' +
      (cta && !compact ? '<button type="button" class="btn btn-primary btn-sm es-btn" data-es-act="' + esc(act) + '"><span class="btn-label">' + cta + '</span>' + ic('arrow-right') + '</button>' : '') +
    '</div>';
  }

  /* ---------- page heading ---------- */
  function pageHead(eyebrow, title, sub, side) {
    return '<div class="page-head"><div class="ph-main"><div class="eyebrow">' + eyebrow + '</div><h1>' + title + '</h1>' +
      (sub ? '<p class="ph-sub">' + sub + '</p>' : '') + '</div>' + (side ? '<div class="ph-side">' + side + '</div>' : '') + '</div>';
  }

  window.AT_UI = {
    K_ICON: K_ICON, SHORT: SHORT, esc: esc, ic: ic, clamp: clamp, mean: mean,
    statusPill: statusPill, gaugeHTML: gaugeHTML, sparkline: sparkline, bars24: bars24,
    buildTrend: buildTrend, pCardHTML: pCardHTML, alertItemHTML: alertItemHTML,
    insightHTML: insightHTML, consistencyHTML: consistencyHTML, stationChipsHTML: stationChipsHTML,
    pageHead: pageHead, emptyState: emptyState
  };
})();
