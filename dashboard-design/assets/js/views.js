/*
 * Airtracking · view templates (return HTML strings)
 */
(function () {
  'use strict';
  var D = window.AT_DATA, U = window.AT_UI, K = D.K, LIM = D.LIM, ST = D.ST;
  var esc = U.esc, ic = U.ic;
  var V = {};

  function mean(arr) { return arr.length ? arr.reduce(function (a, b) { return a + b; }, 0) / arr.length : 0; }
  function unit(k) { return LIM[k].unit ? ' ' + LIM[k].unit : ''; }
  function nStations() { return D.devices.length; }
  function stWord(n) { return n + (n === 1 ? ' station' : ' stations'); }
  function onlineN() { return D.devices.filter(function (d) { return D.online(d); }).length; }
  function livePill() {
    var n = onlineN();
    if (!n) return '<div class="live-pill is-off"><span class="live-dot"></span>No live feed · waiting for ESP32</div>';
    return '<div class="live-pill"><span class="live-dot"></span>Live feed · updated <b id="updatedAgo">just now</b> · ' + n + ' online</div>';
  }

  /* ============ mobile header (non-map views) ============ */
  V.mHead = function (state) {
    if (state.view === 'map') return '';
    if (state.view === 'overview') {
      return '<a class="mh-brand" href="#/overview" data-go="overview" aria-label="Airtracking — Water Quality Control home">' +
        '<span class="mh-mark"><svg class="brand-mark" aria-hidden="true"><use href="#i-logo"></use></svg></span>' +
        '<span class="mh-word"><b>air<span>tracking</span></b><small>Water Quality Control</small></span></a>' +
        '<div class="mh-actions">' +
          '<button type="button" class="mh-circle" data-go="alerts" aria-label="Alerts">' + ic('bell') + '<i class="mh-dot"' + (D.alerts.length ? '' : ' hidden') + '></i></button>' +
          '<button type="button" class="mh-avatar" data-action="more" aria-label="Open menu"><svg class="brand-mark" aria-hidden="true"><use href="#i-logo"></use></svg></button>' +
        '</div>';
    }
    var title = { insights: 'Insights', alerts: 'Alerts', devices: 'Stations', settings: 'Settings' }[state.view] || 'Airtracking';
    return '<button type="button" class="mh-circle" data-go="overview" aria-label="Back to overview">' + ic('arrow-left') + '</button>' +
      '<div class="mh-title">' + esc(title) + '</div>' +
      '<button type="button" class="mh-circle" data-action="more" aria-label="More options">' + ic('dots') + '</button>';
  };

  /* ============ sidebar network widget ============ */
  V.sideNetwork = function () {
    return D.devices.map(function (d) {
      return '<button type="button" class="sn-row" data-station="' + d.id + '"><span class="sn-dot sev-' + d.worst + '"></span><span class="sn-name">' + esc(d.name) + '</span><span class="sn-state st-' + d.worst + '">' + U.SHORT[d.worst] + '</span></button>';
    }).join('');
  };

  /* ============ OVERVIEW ============ */
  function heroHTML(dev, state) {
    var k = state.heroParam, lim = LIM[k], rows = D.windowHours(dev.id, 24);
    var vals = rows.map(function (r) { return r[k]; });
    var avg = mean(vals), sev = (dev.status && dev.status[k]) || 'off', v = dev.last ? dev.last[k] : null;
    var tabs = [['do', 'DO'], ['ph', 'pH'], ['turb', 'Turbidity']].map(function (t) {
      return '<button type="button" class="hero-tab' + (t[0] === k ? ' is-on' : '') + '" data-hero="' + t[0] + '" aria-pressed="' + (t[0] === k) + '">' + t[1] + '</button>';
    }).join('');
    return '<div class="hero-head"><span class="card-kicker">' + ic(U.K_ICON[k]) + esc(lim.full) + '</span><div class="hero-tabs" role="group" aria-label="Choose metric">' + tabs + '</div></div>' +
      '<div class="hero-big"><div class="hero-num' + (v == null ? ' is-off' : '') + '">' + D.fmt(k, v) + '<small>' + esc(lim.unit) + '</small></div>' +
        '<div class="hero-side"><span>24h avg <b>' + (vals.length ? D.fmt(k, avg) + unit(k) : '–') + '</b></span><span class="muted">Target ' + esc(D.rangeText(k)) + '</span></div></div>' +
      U.bars24(k, rows, 'Connect an ESP32 station to see the last 24 hours of ' + lim.name + '.') +
      '<div class="hero-foot"><span class="hero-state st-' + sev + '">' + ST[sev].sym + ' ' + ST[sev].label + '</span><span class="muted">' + rows.length + ' hourly readings</span></div>';
  }

  function tableHTML(dev) {
    var h = D.history(dev.id), rows = [];
    for (var i = h.length - 1; i >= 0 && rows.length < 6; i -= 3) rows.push(h[i]);
    var body = rows.length ? rows.map(function (r) {
      return '<tr><td class="mono muted">' + esc(D.fmtWhen(r.measured_at)) + '</td>' + K.map(function (k) {
        var s = D.status(k, r[k]);
        return '<td class="mono' + (s === 'crit' ? ' is-crit' : s === 'warn' ? ' is-warn' : '') + '">' + D.fmt(k, r[k]) + '</td>';
      }).join('') + '</tr>';
    }).join('') : '<tr class="tr-empty"><td colspan="' + (K.length + 1) + '">' + ic('radio') + '<span>No readings yet — connect an ESP32 station to start the hourly log.</span></td></tr>';
    return '<article class="card table-card">' +
      '<div class="card-top"><div><span class="card-kicker">' + ic('history') + 'Latest samples</span><h2 class="card-title">Recent measurements</h2></div>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-action="export">' + ic('download') + 'Export CSV</button></div>' +
      '<div class="table-scroll"><table class="rtable"><thead><tr><th>Time</th>' + K.map(function (k) { return '<th>' + esc(LIM[k].name) + '</th>'; }).join('') + '</tr></thead><tbody>' + body + '</tbody></table></div>' +
      '<p class="note">Hourly cadence. When the server is unreachable the station keeps readings on its microSD card and uploads them on the next cycle.</p>' +
    '</article>';
  }

  function stationsCardHTML(dev) {
    return '<article class="card stations-card">' +
      '<div class="card-top"><div><span class="card-kicker">' + ic('radio') + 'Network</span><h2 class="card-title">Stations</h2></div>' +
        '<button type="button" class="link" data-go="devices">All stations ' + ic('arrow-right') + '</button></div>' +
      '<div class="st-list">' + D.devices.map(function (d) {
        return '<button type="button" class="st-row' + (d.id === dev.id ? ' is-active' : '') + '" data-station="' + d.id + '">' +
          '<span class="sn-dot sev-' + d.worst + '"></span>' +
          '<span class="st-txt"><b>' + esc(d.name) + '</b><small>' + esc(d.id) + ' · ' + esc(d.loc) + ' · ' + esc(d.kind) + '</small></span>' +
          '<span class="st-meta"><small>' + (d.lastSeen ? esc(D.fmtAgo(d.lastSeen)) : 'No upload yet') + '</small><span class="st-pill pill-' + d.worst + '">' + U.SHORT[d.worst] + '</span></span></button>';
      }).join('') + '</div>' +
      '<p class="note">Select a station to update the score, readings and trend on this page.</p>' +
    '</article>';
  }

  V.overview = function (state) {
    var dev = D.deviceById(state.station), isOn = D.online(dev);
    var st = dev.status || {}, inRange = K.filter(function (k) { return st[k] && st[k] !== 'crit'; }).length;
    var alerts = D.alerts.slice(0, 3);
    return '<section class="view view-overview">' +
      U.pageHead('Overview <i>·</i> ' + esc(D.fmtLongDate(D.NOW)), 'Water quality control', 'Hourly water quality monitoring for ' + stWord(nStations()) + ' along the Brantas river corridor in Kota Malang. ' + (isOn ? 'Last reading ' + esc(D.fmtAgo(dev.lastSeen)) + '.' : 'No readings yet — waiting for the first ESP32 station to connect.'), livePill()) +
      U.stationChipsHTML(dev.id) +
      '<div class="ov-grid">' +
        '<article class="card ov-gauge">' +
          '<div class="card-top"><span class="card-kicker">' + ic('gauge') + 'Water quality score</span><button type="button" class="dots" data-action="info" data-info="score" aria-label="How the score is calculated">' + ic('dots') + '</button></div>' +
          U.gaugeHTML(dev.score, { label: 'Water quality', cls: 'gauge-lg' }) +
          '<div class="gauge-foot">' + U.statusPill(dev.worst) + '<span>' + (isOn ? inRange + ' of 6 parameters in range' : 'No readings yet') + '</span></div>' +
        '</article>' +
        '<article class="card ov-hero">' + heroHTML(dev, state) + '</article>' +
        '<div class="ov-alerts">' +
          '<div class="col-head"><h2 class="col-title">Active alerts</h2><button type="button" class="link" data-go="alerts">View all ' + ic('arrow-right') + '</button></div>' +
          '<div class="alert-list">' + (alerts.length ? alerts.map(function (a) { return U.alertItemHTML(a, true); }).join('') : U.emptyState('waiting', { compact: true, body: 'Active alerts appear here once an ESP32 station starts uploading.' })) + '</div>' +
        '</div>' +
        '<div class="p-row" role="group" aria-label="Live readings">' + K.map(function (k) { return U.pCardHTML(k, dev, state.param === k); }).join('') + '</div>' +
        '<article class="card trend-card" id="trendCard">' + trendHTML(dev, state) + '</article>' +
        '<div class="ov-side">' + U.insightHTML(false) + U.consistencyHTML(dev, 'ov-cons') + '</div>' +
        tableHTML(dev) +
        stationsCardHTML(dev) +
      '</div>' +
    '</section>';
  };

  function trendHTML(dev, state) {
    var k = state.param, lim = LIM[k], rows = D.windowDays(dev.id, state.days), last = dev.last || {};
    var vals = rows.map(function (r) { return r[k]; });
    var built = U.buildTrend(k, rows, 'No readings yet — the ' + lim.name + ' trend appears after the station connects and uploads two hourly samples.');
    V._trendGeom = built.geom;
    var has = vals.length > 0;
    var inTarget = vals.filter(function (v) { return D.status(k, v) === 'ok'; }).length;
    var pct = has ? Math.round(inTarget / vals.length * 100) : 0;
    return '<div class="trend-head"><div><span class="card-kicker">' + ic('chart') + 'Trend' + (lim.unit ? ' · ' + esc(lim.unit) : '') + '</span>' +
        '<h2 class="card-title">' + esc(lim.full) + ' <span class="muted">· last ' + state.days + ' days</span></h2></div>' +
      '<div class="seg" role="tablist" aria-label="Time range">' + [7, 14, 30].map(function (n) {
        return '<button type="button" class="seg-btn' + (n === state.days ? ' is-on' : '') + '" role="tab" aria-selected="' + (n === state.days) + '" data-days="' + n + '">' + n + 'D</button>';
      }).join('') + '</div></div>' +
      '<div class="ptabs" role="tablist" aria-label="Parameter">' + K.map(function (p) {
        return '<button type="button" class="ptab' + (p === k ? ' is-on' : '') + '" role="tab" aria-selected="' + (p === k) + '" data-param="' + p + '">' + esc(LIM[p].name) + '</button>';
      }).join('') + '</div>' +
      '<div class="chart-box' + (has ? '' : ' is-empty') + '" id="trendBox">' + built.svg + '<div class="chart-tip" id="chartTip" hidden></div></div>' +
      '<div class="trend-stats">' +
        '<div><span>Latest</span><b>' + D.fmt(k, last[k]) + '<small>' + unit(k) + '</small></b></div>' +
        '<div><span>Average</span><b>' + (has ? D.fmt(k, mean(vals)) : '–') + '<small>' + unit(k) + '</small></b></div>' +
        '<div><span>In target range</span><b>' + (has ? pct + '<small>%</small>' : '–') + '</b></div>' +
        '<div><span>Target</span><b class="b-sm">' + esc(D.rangeText(k)) + '</b></div>' +
      '</div>' +
      '<div class="trend-legend"><span><i class="lg-line"></i>Hourly reading</span><span><i class="lg-band"></i>Target range</span><span><i class="lg-dot"></i>Outside range</span></div>';
  }

  /* ============ INSIGHTS ============ */
  function volumeHTML() {
    var days = D.volume, n = days.length, W = 580, H = 148, top = 8, bottom = 6;
    var cap = D.volumeCap, bars = '';
    days.forEach(function (d, i) {
      var step = W / n, bw = step * 0.44, x = i * step + (step - bw) / 2;
      var h = Math.max(2, d.count / cap * (H - top - bottom));
      var pct = Math.round(d.count / cap * 100);
      var cls = pct >= 92 ? 'is-full' : pct >= 60 ? 'is-part' : 'is-low';
      bars += '<rect class="vol-bar ' + cls + '" x="' + x.toFixed(2) + '" y="' + (H - bottom - h).toFixed(2) + '" width="' + bw.toFixed(2) + '" height="' + h.toFixed(2) + '" rx="2.6" data-tip="' + esc(D.fmtDay(d.start) + ' · ' + d.count + ' readings · ' + pct + '% of schedule') + '"/>';
    });
    var axis = [0, Math.floor(n / 2), n - 1].map(function (i) { return '<span>' + D.fmtDay(days[i].start) + '</span>'; }).join('');
    return '<div class="vol-wrap"><svg class="vol-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Readings collected per day over the last 30 days">' + bars + '</svg><div class="vol-axis">' + axis + '</div></div>';
  }

  V.insights = function (state) {
    var dev = D.deviceById(state.station), isOn = D.online(dev), st = dev.status || {}, last = dev.last || {};
    var inRange = K.filter(function (k) { return st[k] && st[k] !== 'crit'; }).length;
    var p = D.predict(dev.id);
    var pCls = !p.label ? 'off' : p.label === 'Good' ? 'ok' : p.label === 'Watch' ? 'warn' : 'crit';
    var l7 = D.windowDays(dev.id, 7), l30 = D.windowDays(dev.id, 30);
    var schedPct = D.volumeMax ? Math.round(D.volumeTotal / D.volumeMax * 100) : 0;
    var probs = p.probs.length ? p.probs.map(function (x) {
      var cls = x.label === 'Good' ? 'ok' : x.label === 'Watch' ? 'warn' : 'crit';
      return '<div class="pbar"><span class="pbar-l">' + x.label + '</span><div class="pbar-tr"><i class="pbar-fl fl-' + cls + '" style="width:' + (x.p * 100).toFixed(1) + '%"></i></div><b>' + Math.round(x.p * 100) + '%</b></div>';
    }).join('') : [['Good', 'ok'], ['Watch', 'warn'], ['Polluted', 'crit']].map(function (x) {
      return '<div class="pbar is-off"><span class="pbar-l">' + x[0] + '</span><div class="pbar-tr"><i class="pbar-fl fl-' + x[1] + '" style="width:0%"></i></div><b>–</b></div>';
    }).join('');

    return '<section class="view view-insights">' +
      U.pageHead('Insights <i>·</i> ' + esc(D.fmtLongDate(D.NOW)), 'Quality insights', (isOn ? 'How ' + esc(dev.name) + ' is tracking against its target range over the last 30 days.' : 'Waiting for ' + esc(dev.name) + ' to come online — insights build from its first hourly upload.'), livePill()) +
      U.stationChipsHTML(dev.id) +
      '<div class="in-grid">' +
        '<article class="card in-gauge">' +
          '<div class="card-top"><span class="card-kicker">' + ic('gauge') + 'Water quality index</span><button type="button" class="dots" data-action="info" data-info="score" aria-label="How the index is calculated">' + ic('dots') + '</button></div>' +
          U.gaugeHTML(dev.score, { label: 'Water quality index', cls: 'gauge-xl' }) +
          '<div class="gauge-foot">' + U.statusPill(dev.worst) + '<span>' + (isOn ? inRange + ' of 6 parameters in range' : 'No readings yet') + '</span></div>' +
          '<p class="note center">Each out-of-range parameter lowers the index by 8.6 points; a watch flag by 4.3.</p>' +
        '</article>' +
        U.insightHTML(true) +
        U.consistencyHTML(dev, 'in-cons') +
        '<article class="card in-volume">' +
          '<div class="card-top"><div><span class="card-kicker">' + ic('bars') + 'Readings collected</span><h2 class="card-title">Sampling volume</h2></div>' +
            '<div class="vol-stat"><b>' + D.volumeTotal.toLocaleString('en-US') + '</b><span>samples · last 30 days</span></div></div>' +
          (D.volumeTotal > 0 ? volumeHTML() : U.emptyState('waiting', { compact: true, cls: 'vol-es', title: 'No samples collected yet', body: 'Hourly volume appears here after stations start uploading.' })) +
          '<p class="note">Scheduled hourly across all ' + stWord(nStations()) + ' — ' + schedPct + '% of the expected ' + D.volumeMax.toLocaleString('en-US') + ' readings have arrived.' + (D.volumeTotal ? '' : ' Nothing has been uploaded yet.') + '</p>' +
        '</article>' +
        '<article class="card in-outlook' + (p.label ? '' : ' is-offline') + '">' +
          '<div class="card-top"><span class="card-kicker">' + ic('sparkle') + 'Quality outlook</span><span class="mini-tag">Rule-based baseline</span></div>' +
          '<div class="outlook-head"><div class="outlook-label c-' + pCls + '">' + esc(p.label || 'Pending') + '</div><p class="outlook-sub">' + esc(dev.name) + (p.label ? ' · from the latest snapshot' : ' · waiting for the first snapshot') + '</p></div>' +
          '<div class="pbars">' + probs + '</div>' +
          '<button type="button" class="btn btn-primary btn-block" id="runPred">Run prediction ' + ic('refresh') + '</button>' +
          '<p class="note center">Simple logistic baseline — not a trained ML model (COD/TSS models come later).</p>' +
        '</article>' +
        '<article class="card in-avg">' +
          '<div class="card-top"><div><span class="card-kicker">' + ic('table') + 'Averages</span><h2 class="card-title">Parameter summary <span class="muted">· ' + esc(dev.name) + '</span></h2></div></div>' +
          '<p class="mobile-hint">Swipe the table sideways for 7-day, 30-day and status →</p>' +
          '<div class="avg-wrap"><div class="table-scroll"><table class="rtable avg-table"><thead><tr><th>Parameter</th><th>Target</th><th>Latest</th><th>7-day avg</th><th>30-day avg</th><th>Status</th></tr></thead><tbody>' +
          K.map(function (k) {
            var s = st[k] || 'off';
            var a7 = l7.length ? mean(l7.map(function (r) { return r[k]; })) : null, a30 = l30.length ? mean(l30.map(function (r) { return r[k]; })) : null;
            return '<tr><td><span class="tparam">' + ic(U.K_ICON[k]) + '<span><b>' + esc(LIM[k].full) + '</b><small>' + (LIM[k].unit || 'pH units') + '</small></span></span></td>' +
              '<td class="mono muted">' + esc(D.rangeText(k)) + '</td>' +
              '<td class="mono' + (s === 'crit' ? ' is-crit' : s === 'warn' ? ' is-warn' : s === 'off' ? ' is-off' : '') + '">' + D.fmt(k, last[k]) + '</td>' +
              '<td class="mono' + (a7 == null ? ' is-off' : '') + '">' + (a7 == null ? '–' : D.fmt(k, a7)) + '</td>' +
              '<td class="mono' + (a30 == null ? ' is-off' : ' is-off') + '">' + (a30 == null ? '–' : D.fmt(k, a30)) + '</td>' +
              '<td>' + U.statusPill(s, true) + '</td></tr>';
          }).join('') +
          '</tbody></table></div></div>' +
        '</article>' +
        '<article class="card in-compliance">' +
          '<div class="card-top"><div><span class="card-kicker">' + ic('shield') + 'Station compliance</span><h2 class="card-title">Readings inside target range</h2></div></div>' +
          '<div class="comp-list">' + D.devices.map(function (d) {
            var c = D.compliance[d.id] || { pct: null, total: 0 }, hasPct = c.pct != null;
            return '<button type="button" class="comp-row' + (d.id === dev.id ? ' is-active' : '') + (hasPct ? '' : ' is-off') + '" data-station="' + d.id + '">' +
              '<span class="comp-head"><b>' + esc(d.name) + '</b><span>' + (hasPct ? c.pct.toFixed(1) + '%' : 'No data') + '</span></span>' +
              '<span class="comp-tr"><i style="width:' + (hasPct ? Math.max(2, Math.min(100, c.pct)).toFixed(1) : 0) + '%"></i></span></button>';
          }).join('') + '</div>' +
          '<p class="note">' + (D.complianceAll.total ? 'Share of the ' + D.complianceAll.total.toLocaleString('en-US') + ' hourly parameter checks that stayed inside target range (watch readings count half).' : 'No parameter checks yet — compliance fills in as readings arrive.') + '</p>' +
        '</article>' +
      '</div>' +
    '</section>';
  };

  /* ============ DEVICES ============ */
  V.devices = function (state) {
    var onN = onlineN();
    var crit = D.devices.filter(function (d) { return d.worst === 'crit'; }).length;
    var warn = D.devices.filter(function (d) { return d.worst === 'warn'; }).length;
    var bats = D.devices.map(function (d) { return d.battery; }).filter(function (b) { return typeof b === 'number' && isFinite(b); });
    var avgBat = bats.length ? Math.round(mean(bats)) : null;
    var sd = D.devices.reduce(function (a, d) { return a + (d.sd_pending || 0); }, 0);
    return '<section class="view view-devices">' +
      U.pageHead('Devices <i>·</i> ' + esc(D.fmtLongDate(D.NOW)), 'Monitoring stations', nStations() + ' monitoring ' + (nStations() === 1 ? 'station' : 'stations') + ' along the Brantas river corridor in Kota Malang — ' + onN + ' online. Link an ESP32 device to a station to start its hourly pH, EC, TDS, dissolved oxygen, temperature and turbidity readings.', livePill()) +
      '<div class="card stat-strip">' +
        '<div><span>Registered stations</span><b>' + D.devices.length + '</b><small>' + (onN ? onN + ' online now' : 'None connected yet') + '</small></div>' +
        '<div><span>Need attention</span><b class="' + (crit ? 'c-crit' : '') + '">' + crit + '</b><small>' + (crit || warn ? warn + ' on watch' : 'No readings yet') + '</small></div>' +
        '<div><span>Average battery</span><b>' + (avgBat == null ? '–' : avgBat + '<i>%</i>') + '</b><small>' + (avgBat == null ? 'No batteries reporting' : 'Li-ion 18650 pack') + '</small></div>' +
        '<div><span>SD upload queue</span><b>' + sd + '</b><small>' + (sd ? 'Readings waiting to sync' : 'No readings queued') + '</small></div>' +
      '</div>' +
      '<div class="dev-grid">' + D.devices.map(function (d) {
        var isOn = D.online(d), lst = d.last || {}, st = d.status || {};
        var meta = isOn
          ? '<span>' + ic('battery') + 'Battery ' + d.battery + '%</span><span>' + ic('clock') + esc(D.fmtAgo(d.lastSeen)) + '</span><span>' + ic('chip') + 'fw ' + esc(d.fw) + '</span>'
          : '<span>' + ic('clock') + 'Not connected yet</span><span>' + ic('chip') + 'ESP32 not linked</span><span>' + ic('battery') + 'Battery –</span>';
        return '<article class="card dev-card sev-' + d.worst + (isOn ? '' : ' is-offline') + '">' +
          '<div class="dev-head"><div><h2>' + esc(d.name) + '</h2><div class="dev-sub">' + esc(d.id) + ' · ' + esc(d.loc) + ' · ' + esc(d.kind) + '</div></div>' + U.statusPill(d.worst, true) + '</div>' +
          '<div class="dev-vals">' + K.map(function (k) {
            var s = st[k] || 'off';
            return '<div class="dv' + (s === 'off' || !isOn ? ' is-off' : s !== 'ok' ? ' is-' + s : '') + '"><span>' + esc(LIM[k].name) + '</span><b>' + D.fmt(k, lst[k]) + '<small>' + esc(LIM[k].unit) + '</small></b></div>';
          }).join('') + '</div>' +
          '<div class="dev-meta">' + meta + '<span>' + ic('map') + esc(d.lat.toFixed(6)) + ', ' + esc(d.lng.toFixed(6)) + '</span></div>' +
          '<div class="dev-foot">' + (isOn
            ? '<span class="muted small">Calibrated ' + esc(D.fmtDay(d.cal_ph)) + ' · pH &amp; EC probes</span>'
            : '<span class="muted small">No device paired yet · waiting for an ESP32 upload</span>') +
            '<div class="dev-actions"><button type="button" class="btn btn-ghost btn-sm" data-export="' + d.id + '">' + ic('download') + 'CSV</button>' +
            '<button type="button" class="btn btn-primary btn-sm" data-open-station="' + d.id + '">Open station ' + ic('arrow-right') + '</button></div></div>' +
        '</article>';
      }).join('') + '</div>' +
      '<p class="note center">Coordinates are six-decimal survey points along the Brantas river corridor — fine-tune them under <a class="link" href="#/settings" data-go="settings" data-set-tab="map">Settings → Live map</a>.</p>' +
    '</section>';
  };

  /* ============ ALERTS ============ */
  V.alerts = function (state) {
    var f = state.alertFilter, all = D.alerts;
    var counts = { all: all.length, crit: all.filter(function (a) { return a.severity === 'crit'; }).length, warn: all.filter(function (a) { return a.severity === 'warn'; }).length };
    var list = all.filter(function (a) { return f === 'all' || a.severity === f; });
    var dev = D.deviceById(state.station), st = dev.status || {}, last = dev.last || {}, isOn = D.online(dev);
    var filters = [['all', 'All'], ['crit', 'Out of range'], ['warn', 'Watch']].map(function (t) {
      return '<button type="button" class="fchip' + (f === t[0] ? ' is-on' : '') + '" data-alert-filter="' + t[0] + '" aria-pressed="' + (f === t[0]) + '">' + t[1] + ' <span>' + counts[t[0]] + '</span></button>';
    }).join('');
    return '<section class="view view-alerts">' +
      U.pageHead('Alerts <i>·</i> ' + esc(D.fmtLongDate(D.NOW)), 'Active alerts', 'Threshold checks across all ' + stWord(nStations()) + '. Alerts appear here when a connected station reports a reading outside its target range.', '<div class="fchips" role="group" aria-label="Filter alerts">' + filters + '</div>') +
      '<div class="alerts-grid">' +
        '<div class="alerts-main">' +
          (list.length ? list.map(function (a) {
            var d = D.deviceById(a.device);
            return '<article class="card alert-card sev-' + a.severity + '">' +
              '<button type="button" class="ac-main" data-alert="' + esc(a.id) + '">' +
                '<span class="alert-ic lg">' + ic(U.K_ICON[a.param]) + '</span>' +
                '<span class="alert-txt"><span class="alert-title">' + esc(a.title) + '</span><span class="alert-body">' + esc(a.body) + '</span>' +
                  '<span class="ac-meta">' + U.statusPill(a.severity) + '<span class="ac-station"><i class="sn-dot sev-' + d.worst + '"></i>' + esc(d.name) + ' · ' + esc(d.id) + '</span><span class="muted">' + esc(D.fmtWhen(a.at)) + '</span></span>' +
                '</span>' +
                '<span class="alert-go">View trend ' + ic('arrow-right') + '</span>' +
              '</button></article>';
          }).join('') : '<div class="card es-wrap">' + U.emptyState('waiting', { cls: 'is-card' }) + '</div>') +
        '</div>' +
        '<aside class="card ranges-card">' +
          '<div class="card-top"><div><span class="card-kicker">' + ic('sliders') + 'Reference</span><h2 class="card-title">Normal ranges</h2></div></div>' +
          '<p class="note">Thresholds applied to every station (same defaults as <code>GET /api/public/limits</code>).</p>' +
          '<div class="range-list">' + K.map(function (k) {
            var s = st[k] || 'off';
            return '<div class="range-row"><span class="range-ic sev-' + s + '">' + ic(U.K_ICON[k]) + '</span>' +
              '<span class="range-txt"><b>' + esc(LIM[k].full) + '</b><small>' + (LIM[k].unit || 'pH units') + '</small></span>' +
              '<span class="range-val"><b>' + esc(D.rangeText(k)) + '</b><small class="st-' + s + '">' + esc(dev.name.split(' ')[0]) + ': ' + (isOn ? D.fmt(k, last[k]) : 'offline') + '</small></span></div>';
          }).join('') + '</div>' +
          '<p class="note">Watch triggers inside 10% of a limit; outside the limit it becomes out of range.</p>' +
        '</aside>' +
      '</div>' +
    '</section>';
  };

  /* ============ MAP ============ */
  function mapInfoHTML(dev) {
    var isOn = D.online(dev), st = dev.status || {}, last = dev.last || {};
    var extra = isOn
      ? '<div><span>Last sync</span><b>' + esc(D.fmtAgo(dev.lastSeen)) + '</b></div>' +
        '<div><span>Firmware</span><b>fw ' + esc(dev.fw) + '</b></div>' +
        '<div><span>Battery</span><b>' + Math.round(dev.battery) + '%</b></div>'
      : '<div><span>Last sync</span><b>Not yet</b></div>' +
        '<div><span>Firmware</span><b>Not linked</b></div>' +
        '<div><span>Battery</span><b>–</b></div>';
    return '<div class="mi-grab" aria-hidden="true"><i></i></div>' +
      '<div class="mi-scroll"><div class="mi-head"><div><span class="eyebrow">Selected station</span><h3>' + esc(dev.name) + '</h3><div class="mi-sub">' + esc(dev.id) + ' · ' + esc(dev.loc) + ' · ' + esc(dev.kind) + '</div></div>' +
        '<button type="button" class="mi-close" data-action="closeMapInfo" aria-label="Close station card">' + ic('close') + '</button></div>' +
      '<div class="mi-vals">' + K.map(function (k) {
        var s = st[k] || 'off';
        return '<div><span>' + esc(LIM[k].name) + '</span><b class="st-' + s + '">' + D.fmt(k, last[k]) + '</b><small>' + esc(LIM[k].unit) + '</small></div>';
      }).join('') + '</div>' +
      '<div class="mi-foot">' + (isOn
        ? '<span class="mi-sync">' + ic('clock') + esc(D.fmtAgo(dev.lastSeen)) + ' · ' + Math.round(dev.battery) + '% battery</span>'
        : '<span class="mi-sync">' + ic('clock') + 'Not connected yet · no battery</span>') +
        '<button type="button" class="btn btn-primary btn-sm" data-open-station="' + dev.id + '">Open station ' + ic('arrow-right') + '</button></div>' +
      '<div class="mi-extra">' + extra +
        '<div><span>Station ID</span><b>' + esc(dev.id) + '</b></div>' +
        '<div class="span-all"><span>Coordinates</span><b class="mono">' + dev.lat.toFixed(6) + ', ' + dev.lng.toFixed(6) + '</b></div>' +
        '<p class="mi-note">' + ic('info') + '<span>Drag between peek, half and full. The pin sits at the station’s six-decimal survey point on the Brantas river corridor.</span></p>' +
      '</div></div>';
  }

  V.map = function (state) {
    var selId = state.mapSel || state.station, sel = D.deviceById(selId);
    var pins = D.devices.map(function (d) {
      var tag = D.online(d) ? D.fmt('do', d.last.do) + ' mg/L DO · ' + U.SHORT[d.worst] : 'Offline · no reading';
      return '<button type="button" class="pin' + (d.id === selId ? ' is-sel' : '') + '" data-pin="' + d.id + '" data-lat="' + d.lat + '" data-lng="' + d.lng + '" aria-label="' + esc(d.name) + ' — ' + ST[d.worst].label + '" aria-pressed="' + (d.id === selId) + '">' +
        '<span class="pin-in"><span class="pin-tag"><b>' + esc(d.name) + '</b><small>' + tag + '</small></span>' +
        '<span class="pin-dot sev-' + d.worst + '"><i></i></span></span></button>';
    }).join('');
    return '<section class="view view-map">' +
      '<div class="map-wrap style-' + state.mapStyle + (state.mapLabels === false ? ' no-labels' : '') + '" id="mapWrap" role="application" aria-label="Map of Kota Malang with ' + nStations() + ' monitoring ' + (nStations() === 1 ? 'station' : 'stations') + '. Drag to pan, or zoom with the map controls.">' +
        '<div class="map-layer map-bg" id="mapBg">' +
          '<img class="map-img img-wide-sat" src="assets/img/malang-wide-sat.jpg" alt="" draggable="false">' +
          '<img class="map-img img-wide-street" src="assets/img/malang-wide-street.jpg" alt="" draggable="false">' +
          '<img class="map-img img-tall-sat" src="assets/img/malang-tall-sat.jpg" alt="" draggable="false">' +
          '<img class="map-img img-tall-street" src="assets/img/malang-tall-street.jpg" alt="" draggable="false">' +
        '</div>' +
        '<div class="map-tint"></div>' +
        '<div class="map-layer map-pins" id="mapPins">' + pins + '</div>' +
        '<div class="map-dtop">' +
          '<div class="map-title"><div class="eyebrow">Live map · Kota Malang</div><h1>Station map</h1><p>' + stWord(nStations()) + ' pinned at their surveyed coordinates · labels ' + (state.mapLabels === false ? 'hidden' : 'shown') + '</p></div>' +
          '<div class="map-dactions"><div class="map-style" role="group" aria-label="Map style">' +
            '<button type="button" data-mapstyle="satellite" aria-pressed="' + (state.mapStyle !== 'street') + '" class="' + (state.mapStyle !== 'street' ? 'is-on' : '') + '">Satellite</button>' +
            '<button type="button" data-mapstyle="street" aria-pressed="' + (state.mapStyle === 'street') + '" class="' + (state.mapStyle === 'street' ? 'is-on' : '') + '">Map</button></div>' +
            '<button type="button" class="glass-btn" data-action="searchStations" aria-label="Search stations">' + ic('search') + '</button></div>' +
        '</div>' +
        '<div class="map-mtop">' +
          '<button type="button" class="glass-btn" data-go="overview" aria-label="Back to overview"><svg class="brand-mark sm" aria-hidden="true"><use href="#i-logo"></use></svg></button>' +
          '<div class="map-mtitle">Station map</div>' +
          '<div class="map-mactions"><button type="button" class="glass-btn" data-action="searchStations" aria-label="Search stations">' + ic('search') + '</button>' +
            '<button type="button" class="glass-btn is-light" data-action="stationSheet" aria-label="All stations">' + ic('plus') + '</button></div>' +
        '</div>' +
        '<div class="map-ctrl">' +
          '<button type="button" data-zoom="in" aria-label="Zoom in"' + (state.mapZoom >= 1.6 ? ' disabled' : '') + '>' + ic('plus') + '</button>' +
          '<button type="button" data-zoom="out" aria-label="Zoom out"' + (state.mapZoom <= 1 ? ' disabled' : '') + '>' + ic('minus') + '</button>' +
          '<button type="button" data-zoom="reset" class="ctrl-sep" aria-label="Reset view">' + ic('crosshair') + '</button>' +
        '</div>' +
        '<div class="map-legend"><span><i class="sn-dot sev-ok"></i>Normal</span><span><i class="sn-dot sev-warn"></i>Watch</span><span><i class="sn-dot sev-crit"></i>Out of range</span><span><i class="sn-dot sev-off"></i>Offline</span><em>' + esc(D.MAP.credit) + '</em></div>' +
        '<div class="map-info card snap-half' + (state.mapOpen ? ' is-open' : '') + '" id="mapInfo" data-snap="half">' + mapInfoHTML(sel) + '</div>' +
      '</div>' +
    '</section>';
  };

  window.AT_VIEWS = V;
})();
