/*
 * Airtracking · app shell: state, routing, map fitting, chart hover, sheets & actions
 */
(function () {
  'use strict';
  var D = window.AT_DATA, U = window.AT_UI, V = window.AT_VIEWS, K = D.K, LIM = D.LIM, ST = D.ST;
  var A = window.AT_AUTH, S = window.AT_SETTINGS, SU = window.AT_SETTINGS_UI;
  var root = document.getElementById('view'), mHead = document.getElementById('mHead'), mTabs = document.getElementById('mTabs');
  var sheetEl = document.getElementById('sheet'), scrimEl = document.getElementById('scrim'), tipEl = document.getElementById('tip'), toastEl = document.getElementById('toast');
  var searchIn = document.getElementById('searchInput'), searchPop = document.getElementById('searchPop'), searchBox = document.getElementById('searchBox');
  var TITLES = { overview: 'Overview', insights: 'Quality insights', map: 'Live map', devices: 'Stations', alerts: 'Alerts', settings: 'Settings' };
  var PIN_CLASSES = ['top', 'left', 'right', 'bottom', 'bottom-right', 'bottom-left'];
  var sheetOpen = false, resizeT = null, predT = null;

  function loadPref(k, d) { try { var v = localStorage.getItem('at.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function savePref(k, v) { try { localStorage.setItem('at.' + k, JSON.stringify(v)); } catch (e) { } }
  function isMobile() { return window.matchMedia('(max-width: 1079px)').matches; }

  function settingsMap() { return S ? S.get().map : { layer: 'satellite', zoom: 1, labels: true }; }
  function defaultZoom() { var z = Number(settingsMap().zoom); return isFinite(z) ? Math.max(1, Math.min(1.6, z)) : 1; }
  function defaultLayer() { return settingsMap().layer === 'street' ? 'street' : 'satellite'; }

  var state = {
    view: 'overview',
    station: loadPref('station', D.devices[0].id),
    param: 'do', days: loadPref('days', 14), heroParam: 'do',
    alertFilter: 'all',
    mapStyle: defaultLayer(),
    mapZoom: defaultZoom(), mapLabels: settingsMap().labels !== false, mapOpen: false, mapSel: null,
    theme: loadPref('theme', 'light') === 'dark' ? 'dark' : 'light',
    updatedAt: Date.now()
  };
  if (!D.deviceById(state.station)) state.station = D.devices[0].id;
  if ([7, 14, 30].indexOf(state.days) < 0) state.days = 14;
  function ensureStation() {
    if (!D.deviceById(state.station)) { state.station = D.devices[0].id; savePref('station', state.station); }
    if (state.mapSel && !D.deviceById(state.mapSel)) state.mapSel = null;
  }

  /* ================= routing ================= */
  function parseHash() { var h = (location.hash || '').replace(/^#\/?/, '').split('?')[0]; return TITLES[h] ? h : 'overview'; }
  function go(view) {
    if (!TITLES[view]) view = 'overview';
    if (state.view === view && parseHash() === view) { window.scrollTo(0, 0); return; }
    state.view = view; closeSheet(true); state.mapZoom = defaultZoom(); state.mapOpen = false;
    if (location.hash !== '#/' + view) { try { history.pushState(null, '', '#/' + view); } catch (e) { location.hash = '#/' + view; } }
    render(); window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', function () {
    var v = parseHash();
    if (v === state.view) return;
    state.view = v; closeSheet(true); state.mapZoom = defaultZoom(); state.mapOpen = false; render(); window.scrollTo(0, 0);
  });
  window.addEventListener('popstate', function () { var v = parseHash(); if (v !== state.view) { state.view = v; closeSheet(true); state.mapZoom = defaultZoom(); render(); } });

  /* ================= render ================= */
  function render() {
    if (!TITLES[state.view]) state.view = 'overview';
    ensureStation();
    if (state.view === 'settings') { root.innerHTML = V.settings(state); }
    else {
      var html = state.view === 'overview' ? V.overview(state) : state.view === 'insights' ? V.insights(state) :
        state.view === 'devices' ? V.devices(state) : state.view === 'alerts' ? V.alerts(state) : V.map(state);
      root.innerHTML = html;
    }
    document.body.dataset.view = state.view;
    document.title = (TITLES[state.view] || 'Overview') + ' · Airtracking Water Quality Control';
    updateChrome();
    if (state.view === 'overview') bindTrend();
    if (state.view === 'map') fitMap();
    if (state.view === 'settings' && SU) SU.afterRender();
    syncThumbs();
    updateUpdatedAgo();
  }

  function updateChrome() {
    document.documentElement.setAttribute('data-theme', state.theme);
    document.querySelectorAll('.side-item').forEach(function (b) {
      var on = b.dataset.go === state.view; b.classList.toggle('is-active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    var tt = document.getElementById('tbTitle'); if (tt) tt.textContent = TITLES[state.view] || '';
    var badge = document.getElementById('alertBadge'); if (badge) { badge.textContent = D.alerts.length; badge.hidden = !D.alerts.length; }
    var badgeM = document.getElementById('alertBadgeM'); if (badgeM) { badgeM.textContent = D.alerts.length; badgeM.hidden = !D.alerts.length; }
    var sn = document.getElementById('sideNetwork'); if (sn) sn.innerHTML = V.sideNetwork();
    var sd = document.getElementById('sideSync'); if (sd) sd.textContent = D.fmtAgo(D.END_H);
    mHead.innerHTML = V.mHead(state);
    mTabs.querySelectorAll('.m-tab-pill [data-go]').forEach(function (b) {
      var on = b.dataset.go === state.view; b.classList.toggle('is-active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    var moreBtn = document.getElementById('moreBtn'); if (moreBtn) moreBtn.classList.toggle('is-active', state.view === 'devices' || state.view === 'settings');
    var ti = document.querySelector('#themeToggle use'); if (ti) ti.setAttribute('href', '#i-' + (state.theme === 'dark' ? 'sun' : 'moon'));
  }
  function updateUpdatedAgo() { var el = document.getElementById('updatedAgo'); if (el) el.textContent = D.fmtAgo(state.updatedAt); }

  /* ================= tab gliders (micro-interactions) ================= */
  var reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  var thumbMemo = {};
  function setThumbBox(thumb, b) {
    thumb.style.width = b.w + 'px'; thumb.style.height = b.h + 'px';
    thumb.style.transform = 'translate3d(' + b.x + 'px,' + b.y + 'px,0)';
  }
  function boxOf(host, el) {
    var hr = host.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (!r.width || !hr.width) return null;
    return {
      x: Math.round(r.left - hr.left - host.clientLeft), y: Math.round(r.top - hr.top - host.clientTop),
      w: Math.round(r.width), h: Math.round(r.height)
    };
  }
  function sheenThumb(thumb) {
    if (reduceMotion.matches) return;
    thumb.classList.remove('is-sheen'); void thumb.offsetWidth; thumb.classList.add('is-sheen');
  }
  /*
   * mountThumb() slides one pill behind the active tab of a container.
   * It remembers where the pill last sat, so when a view is rebuilt
   * (root.innerHTML) the new pill starts at the old slot and glides across
   * with a spring; switching selection in place glides the existing pill and
   * sweeps a sheen over it. Pure enhancement: without it the active state
   * still styles the button itself.
   */
  function mountThumb(host, key, activeSel, cls) {
    if (!host) return;
    var btn = host.querySelector(activeSel), prev = thumbMemo[key] || null;
    var thumb = host.querySelector(':scope > .seg-thumb, :scope > .m-thumb, :scope > .nav-glider');
    var next = (btn && host.getClientRects().length) ? boxOf(host, btn) : null;
    if (!next) { host.classList.remove('has-thumb'); thumbMemo[key] = null; return; }
    if (!thumb) {
      thumb = document.createElement('span'); thumb.className = cls || 'seg-thumb'; thumb.setAttribute('aria-hidden', 'true');
      host.insertBefore(thumb, host.firstChild);
    }
    if (!thumb.dataset.ready) {
      thumb.style.transition = 'none';
      setThumbBox(thumb, prev || next);
      void thumb.offsetWidth;
      thumb.style.transition = '';
      thumb.dataset.ready = '1';
    }
    setThumbBox(thumb, next);
    var moved = !!prev && (prev.x !== next.x || prev.y !== next.y || prev.w !== next.w || prev.h !== next.h);
    host.classList.add('has-thumb');
    if (moved) sheenThumb(thumb);
    thumbMemo[key] = next;
    /* keep the active chip visible in a sideways-scrolling row (phone station chips) */
    if (btn && host.scrollWidth > host.clientWidth + 4) {
      var want = btn.offsetLeft - (host.clientWidth - btn.offsetWidth) / 2;
      want = Math.max(0, Math.min(host.scrollWidth - host.clientWidth, want));
      if (moved || host.dataset.scrolled !== '1') { host.scrollLeft = want; host.dataset.scrolled = '1'; }
    }
  }
  function syncThumbs() {
    mountThumb(mTabs.querySelector('.m-tab-pill'), 'mtabs', '.m-tab.is-active', 'm-thumb');
    mountThumb(document.querySelector('.side-nav'), 'sidenav', '.side-item.is-active', 'nav-glider');
    [
      ['.hero-tabs', 'hero', '.hero-tab.is-on'],
      ['.seg', 'days', '.seg-btn.is-on'],
      ['.ptabs', 'ptabs', '.ptab.is-on'],
      ['.station-chips', 'stations', '.chip.is-active'],
      ['.fchips', 'fchips', '.fchip.is-on'],
      ['.map-style', 'mapstyle', 'button.is-on'],
      ['.set-tabs', 'settabs', '.set-tab.is-on'],
      ['.set-layer', 'setlayer', '.seg-btn.is-on']
    ].forEach(function (g) { var h = root.querySelector(g[0]); if (h) mountThumb(h, g[1], g[2]); });
    mountThumb(sheetEl.querySelector('.sheet-seg'), 'appearance', 'button.is-on');
  }
  /* bump(): replay the press spring when the tab you tapped is already active */
  function bump(el) {
    if (!el || reduceMotion.matches) return;
    el.classList.remove('is-bump'); void el.offsetWidth; el.classList.add('is-bump');
    el.addEventListener('animationend', function done() { el.classList.remove('is-bump'); el.removeEventListener('animationend', done); });
  }

  /* ================= state changes ================= */
  function setStation(id) {
    if (!D.deviceById(id)) return;
    state.station = id; state.mapSel = id; savePref('station', id); render();
  }
  function setParam(k) {
    if (!LIM[k]) return;
    state.param = k; render();
    if (isMobile()) { var el = document.getElementById('trendCard'); if (el) setTimeout(function () { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 60); }
  }
  function focusAlert(id) {
    var a = D.alerts.filter(function (x) { return x.id === id; })[0]; if (!a) return;
    state.station = a.device; state.mapSel = a.device; state.param = a.param;
    if (['do', 'ph', 'turb'].indexOf(a.param) >= 0) state.heroParam = a.param;
    savePref('station', state.station);
    if (state.view !== 'overview') { go('overview'); setTimeout(function () { var el = document.getElementById('trendCard'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 80); }
    else render();
  }
  function setTheme(t) {
    state.theme = t === 'dark' ? 'dark' : 'light'; savePref('theme', state.theme);
    document.documentElement.setAttribute('data-theme', state.theme);
    var ti = document.querySelector('#themeToggle use'); if (ti) ti.setAttribute('href', '#i-' + (state.theme === 'dark' ? 'sun' : 'moon'));
    document.querySelectorAll('[data-theme-set]').forEach(function (b) {
      var on = b.dataset.themeSet === state.theme;
      b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on);
    });
    mountThumb(sheetEl.querySelector('.sheet-seg'), 'appearance', 'button.is-on');
  }

  /* ================= toast & export ================= */
  var toastT = null;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('is-on');
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2600);
  }
  function exportCsv(id) {
    var dev = D.deviceById(id) || D.deviceById(state.station);
    var blob = new Blob(['\ufeff' + D.csv(dev.id)], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'airtracking-' + dev.id + '-30d.csv'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    toast('Exported ' + dev.id + ' · ' + D.history(dev.id).length + ' hourly readings');
  }

  /* ================= trend hover ================= */
  function bindTrend() {
    var g = V._trendGeom; if (!g) return;
    var box = document.getElementById('trendBox'); if (!box) return;
    var svg = box.querySelector('svg.trend-svg'); if (!svg) return;
    var tip = document.getElementById('chartTip'), cross = svg.querySelector('#trCross'), dot = svg.querySelector('#trDot');
    function move(e) {
      var r = svg.getBoundingClientRect(); if (!r.width) return;
      var px = (e.clientX - r.left) / r.width * g.W;
      var idx = Math.round((px - g.L) / (g.W - g.L - g.R) * (g.rows.length - 1));
      idx = Math.max(0, Math.min(g.rows.length - 1, idx));
      var row = g.rows[idx], v = row[g.k], cx = g.X(idx), cy = g.Y(v), sev = D.status(g.k, v);
      cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.style.display = '';
      dot.setAttribute('cx', cx); dot.setAttribute('cy', cy); dot.style.display = '';
      tip.hidden = false;
      tip.innerHTML = '<span class="ct-date">' + U.esc(D.fmtWhen(row.measured_at)) + '</span><span class="ct-val"><b>' + D.fmt(g.k, v) + '</b>' + U.esc(LIM[g.k].unit ? ' ' + LIM[g.k].unit : '') + '</span><span class="ct-st st-' + sev + '">' + ST[sev].label + '</span>';
      var br = box.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
      var leftPx = cx / g.W * br.width, topPx = cy / g.H * br.height;
      leftPx = Math.max(tw / 2 + 2, Math.min(br.width - tw / 2 - 2, leftPx));
      tip.style.left = leftPx + 'px'; tip.style.top = topPx + 'px'; tip.dataset.pos = (topPx - th - 14 < 0) ? 'below' : 'above';
    }
    function leave() { cross.style.display = 'none'; dot.style.display = 'none'; tip.hidden = true; }
    svg.addEventListener('pointermove', move); svg.addEventListener('pointerdown', move);
    svg.addEventListener('pointerleave', leave); svg.addEventListener('pointercancel', leave);
  }

  /* generic [data-tip] tooltips (bars, ticks, volume) */
  function showTip(target, x, y) {
    tipEl.textContent = target.getAttribute('data-tip'); tipEl.classList.add('is-on');
    var w = tipEl.offsetWidth, h = tipEl.offsetHeight, tx = x + 12, ty = y - h - 12;
    if (tx + w > window.innerWidth - 8) tx = x - w - 12;
    if (tx < 8) tx = 8; if (ty < 8) ty = y + 18;
    tipEl.style.transform = 'translate(' + tx + 'px,' + ty + 'px)';
  }
  document.addEventListener('pointerover', function (e) { var t = e.target.closest && e.target.closest('[data-tip]'); if (t) showTip(t, e.clientX, e.clientY); });
  document.addEventListener('pointermove', function (e) { if (!tipEl.classList.contains('is-on')) return; var t = e.target.closest && e.target.closest('[data-tip]'); if (t) showTip(t, e.clientX, e.clientY); else tipEl.classList.remove('is-on'); });
  document.addEventListener('pointerout', function (e) { var t = e.target.closest && e.target.closest('[data-tip]'); if (t && !(e.relatedTarget && t.contains(e.relatedTarget))) tipEl.classList.remove('is-on'); });
  document.addEventListener('pointerdown', function (e) { var t = e.target.closest && e.target.closest('[data-tip]'); if (t) showTip(t, e.clientX, e.clientY); });

  /* ================= map ================= */
  function fitMap() {
    var wrap = document.getElementById('mapWrap'); if (!wrap) return;
    var W = wrap.clientWidth, H = wrap.clientHeight; if (!W || !H) return;
    var wide = (W / H) >= 0.8, g = wide ? D.MAP.wide : D.MAP.tall, a = g.aspect;
    var sw = Math.max(W, H * a), sh = sw / a, fx = 0.5, fy = 0.5;
    var left = W / 2 - sw * fx, top = H / 2 - sh * fy;
    ['mapBg', 'mapPins'].forEach(function (id) {
      var el = document.getElementById(id); if (!el) return;
      el.style.width = sw + 'px'; el.style.height = sh + 'px'; el.style.left = left + 'px'; el.style.top = top + 'px';
      el.style.transformOrigin = (fx * 100) + '% ' + (fy * 100) + '%';
    });
    wrap.classList.toggle('use-wide', wide); wrap.classList.toggle('use-tall', !wide);
    wrap.querySelectorAll('.pin').forEach(function (pin) {
      var d = D.deviceById(pin.dataset.pin); if (!d) return;
      var x = (d.lng - g.west) / (g.east - g.west) * 100, y = (g.north - d.lat) / (g.north - g.south) * 100;
      pin.style.left = x.toFixed(3) + '%'; pin.style.top = y.toFixed(3) + '%';
      PIN_CLASSES.forEach(function (c) { pin.classList.remove('pin-' + c); });
      pin.classList.add('pin-' + (wide ? d.pinW : d.pinT));
    });
    wrap.classList.add('is-fitted');
    applyMapZoom();
  }
  function applyMapZoom() {
    var wrap = document.getElementById('mapWrap'); if (!wrap) return;
    wrap.style.setProperty('--mzoom', state.mapZoom);
    ['mapBg', 'mapPins'].forEach(function (id) { var el = document.getElementById(id); if (el) el.style.transform = 'scale(' + state.mapZoom + ')'; });
    wrap.querySelectorAll('[data-zoom]').forEach(function (b) {
      var d = b.dataset.zoom; if (d === 'in') b.disabled = state.mapZoom >= 1.6; if (d === 'out') b.disabled = state.mapZoom <= 1;
    });
  }
  function zoomBy(dir) {
    var z = dir === 'in' ? state.mapZoom + 0.15 : dir === 'out' ? state.mapZoom - 0.15 : defaultZoom();
    state.mapZoom = Math.round(Math.max(1, Math.min(1.6, z)) * 100) / 100; applyMapZoom();
  }
  function setMapStyle(v) {
    state.mapStyle = v === 'street' ? 'street' : 'satellite'; savePref('mapStyle', state.mapStyle);
    var wrap = document.getElementById('mapWrap'); if (!wrap) return;
    wrap.classList.toggle('style-street', state.mapStyle === 'street'); wrap.classList.toggle('style-satellite', state.mapStyle !== 'street');
    wrap.querySelectorAll('[data-mapstyle]').forEach(function (b) {
      var on = b.dataset.mapstyle === state.mapStyle;
      b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on);
    });
    mountThumb(root.querySelector('.map-style'), 'mapstyle', 'button.is-on');
  }
  function pinClick(id) { state.mapSel = id; state.mapOpen = true; render(); }
  function pickMapStation(id) {
    if (!D.deviceById(id)) return;
    state.mapSel = id; state.station = id; state.mapOpen = true; state.mapZoom = defaultZoom(); savePref('station', id);
    closeSheet(); if (state.view !== 'map') go('map'); else render();
  }
  function closeMapInfo() { state.mapOpen = false; render(); }

  /* ================= sheets ================= */
  function openSheet(html, cls) {
    sheetEl.innerHTML = '<span class="sheet-grip" aria-hidden="true"></span>' + html;
    sheetEl.className = 'sheet is-open' + (cls ? ' ' + cls : '');
    scrimEl.classList.add('is-on'); document.body.classList.add('sheet-open'); sheetOpen = true;
    mountThumb(sheetEl.querySelector('.sheet-seg'), 'appearance', 'button.is-on');
  }
  function closeSheet(instant) {
    if (!sheetOpen && !sheetEl.classList.contains('is-open')) return;
    sheetEl.className = 'sheet'; scrimEl.classList.remove('is-on'); document.body.classList.remove('sheet-open'); sheetOpen = false;
    if (instant) sheetEl.innerHTML = ''; else setTimeout(function () { if (!sheetOpen) sheetEl.innerHTML = ''; }, 300);
  }
  function roleLabel() { return (A && A.ROLE_INFO && A.ROLE_INFO[A.role] && A.ROLE_INFO[A.role].label) || 'Viewer'; }
  function accountStrip() {
    if (!A || !A.user) return '';
    return '<div class="sheet-account"><span class="u-avatar" aria-hidden="true">' + U.esc(A.initials(A.user.name)) + '</span>' +
      '<span class="u-info"><b>' + U.esc(A.user.name) + '</b><small>' + U.esc(A.user.email || '') + ' · ' + U.esc(roleLabel()) + (A.mode === 'demo' ? ' · offline demo' : '') + '</small></span>' +
      (A.mode === 'server' ? '<button type="button" class="btn btn-ghost btn-sm" data-signout>' + U.ic('logout') + 'Sign out</button>' : '') + '</div>';
  }
  function openAccountSheet() {
    if (!A || !A.user) return;
    var isServer = A.mode === 'server';
    openSheet('<h3 class="sheet-title">Account</h3>' + accountStrip() +
      '<div class="sheet-list">' +
        '<button type="button" class="sheet-row" data-sheet-go="settings"><span class="sr-ic">' + U.ic('settings') + '</span><span class="sr-t">Workspace settings</span><span class="sr-sub">Stations · networks · ESP</span>' + U.ic('chevron-right') + '</button>' +
        (isServer ? '<button type="button" class="sheet-row" data-sheet-go="settings" data-sheet-tab="access"><span class="sr-ic">' + U.ic('shield') + '</span><span class="sr-t">Users &amp; roles</span><span class="sr-sub">Better Auth admin</span>' + U.ic('chevron-right') + '</button>' : '') +
      '</div>' +
      '<p class="sheet-note">' + (isServer
        ? 'Signed in with Better Auth · session lasts 7 days and refreshes daily while you use the dashboard.'
        : 'Offline demo session. Start the auth server (<code>npm start</code> in <code>server/</code>) and open the dashboard from it to sign in with Better Auth.') + '</p>', 'sheet-account-sheet');
  }
  function openMoreSheet() {
    openSheet('<h3 class="sheet-title">More</h3>' + accountStrip() +
      '<div class="sheet-list">' +
        '<button type="button" class="sheet-row" data-sheet-go="devices"><span class="sr-ic">' + U.ic('radio') + '</span><span class="sr-t">All stations</span><span class="sr-sub">' + D.devices.length + ' active</span>' + U.ic('chevron-right') + '</button>' +
        '<button type="button" class="sheet-row" data-sheet-go="insights"><span class="sr-ic">' + U.ic('chart') + '</span><span class="sr-t">Quality insights</span><span class="sr-sub">30-day view</span>' + U.ic('chevron-right') + '</button>' +
        '<button type="button" class="sheet-row" data-sheet-go="settings"><span class="sr-ic">' + U.ic('settings') + '</span><span class="sr-t">Settings</span><span class="sr-sub">Networks · map · ESP</span>' + U.ic('chevron-right') + '</button>' +
        '<button type="button" class="sheet-row" data-sheet-act="export"><span class="sr-ic">' + U.ic('download') + '</span><span class="sr-t">Export CSV</span><span class="sr-sub">' + U.esc(D.deviceById(state.station).name) + '</span>' + U.ic('chevron-right') + '</button>' +
        '<div class="sheet-row is-static"><span class="sr-ic">' + U.ic('sun') + '</span><span class="sr-t">Appearance</span><span class="sheet-seg" role="group" aria-label="Appearance"><button type="button" data-theme-set="light" aria-pressed="' + (state.theme === 'light') + '" class="' + (state.theme === 'light' ? 'is-on' : '') + '">Light</button><button type="button" data-theme-set="dark" aria-pressed="' + (state.theme === 'dark') + '" class="' + (state.theme === 'dark' ? 'is-on' : '') + '">Dark</button></span></div>' +
        '<a class="sheet-row" href="https://github.com/gathanega/airtracking" target="_blank" rel="noopener"><span class="sr-ic">' + U.ic('sparkle') + '</span><span class="sr-t">About Airtracking</span><span class="sr-sub">v0.3.1 demo</span>' + U.ic('external') + '</a>' +
      '</div>' +
      '<p class="sheet-note">Airtracking · Water Quality Control dashboard for the water-quality platform (Laravel 13 + ESP32). Readings here are simulated in your browser from the repo’s DemoSeeder stations — connect the <code>/api/public</code> endpoints to go live.</p>', 'sheet-more');
  }
  function stationRows(q) {
    q = (q || '').trim().toLowerCase();
    var rows = D.devices.filter(function (d) { return !q || (d.name + ' ' + d.id + ' ' + d.loc + ' ' + d.kind).toLowerCase().indexOf(q) >= 0; });
    if (!rows.length) return '<div class="sheet-empty">No stations match that search.</div>';
    return rows.map(function (d) {
      return '<button type="button" class="sheet-row st-pick' + (d.id === (state.mapSel || state.station) ? ' is-sel' : '') + '" data-pick-station="' + d.id + '">' +
        '<span class="sn-dot sev-' + d.worst + '"></span><span class="sr-t"><b>' + U.esc(d.name) + '</b><small>' + U.esc(d.id) + ' · ' + U.esc(d.loc) + ' · ' + U.esc(d.kind) + '</small></span>' +
        '<span class="sp-val"><b>' + D.fmt('do', d.last.do) + '</b><small>mg/L DO</small></span>' + U.statusPill(d.worst, true) + '</button>';
    }).join('');
  }
  function openStationSheet(focusSearch) {
    openSheet('<h3 class="sheet-title">' + (focusSearch ? 'Find a station' : 'Stations in Kota Malang') + '</h3>' +
      '<label class="sheet-search">' + U.ic('search') + '<input id="sheetSearchInput" type="search" placeholder="Search station, ID or location code…" autocomplete="off" aria-label="Search stations"></label>' +
      '<div class="sheet-list" id="sheetStations">' + stationRows('') + '</div>' +
      '<p class="sheet-note">Pin positions use the approximate DemoSeeder coordinates around Kota Malang.</p>', 'sheet-stations');
    setTimeout(function () {
      var i = document.getElementById('sheetSearchInput'); if (!i) return;
      i.addEventListener('input', function () { document.getElementById('sheetStations').innerHTML = stationRows(i.value); });
      if (focusSearch) i.focus();
    }, 60);
  }
  function openInfoSheet(kind) {
    var map = {
      score: { t: 'Water quality score', b: '<p>The score starts at <b>100</b>. Every parameter outside its normal range lowers it by <b>8.6 points</b>; a parameter inside the warning zone (within 10% of a limit) lowers it by <b>4.3 points</b>.</p><p>Ranges are Airtracking’s defaults: pH 6.5–8.5, EC ≤ 1500 µS/cm, TDS ≤ 500 ppm, DO ≥ 5 mg/L, temperature 20–32 °C, turbidity ≤ 5 NTU. Admins can tune them at <code>/admin/limits</code>.</p>' },
      consistency: { t: 'Sampling consistency', b: '<p>A day counts as <b>on plan</b> when the station delivers at least 22 of its 24 scheduled hourly readings. The last 30 days are shown, with today pro-rated by the hours elapsed.</p><p>Gaps usually mean the station was switched off for maintenance or out of Wi-Fi range — firmware buffers readings on its microSD card and uploads them on the next cycle.</p>' },
      insight: { t: 'Ahead of last season', b: '<p>A 30-day roll-up across every station: the share of parameter readings inside target range and the average turbidity compared with the <b>' + D.turbBase.toFixed(1) + ' NTU</b> seasonal norm used in this demo.</p>' },
    }[kind];
    if (!map) return;
    openSheet('<h3 class="sheet-title">' + map.t + '</h3><div class="sheet-body">' + map.b + '</div><button type="button" class="btn btn-primary btn-block" data-sheet-close>Got it</button>', 'sheet-info');
  }

  /* ================= search (desktop) ================= */
  function renderSearch(q) {
    q = (q || '').trim().toLowerCase(); var items = [];
    D.devices.forEach(function (d) { if (!q || (d.name + ' ' + d.id + ' ' + d.loc + ' ' + d.kind).toLowerCase().indexOf(q) >= 0) items.push({ type: 'station', id: d.id, label: d.name, sub: d.id + ' · ' + d.loc + ' · ' + D.ST[d.worst].label, sev: d.worst }); });
    K.forEach(function (k) { var l = LIM[k]; if (!q || (l.name + ' ' + l.full + ' ' + l.unit).toLowerCase().indexOf(q) >= 0) items.push({ type: 'param', id: k, label: l.full, sub: 'Parameter · target ' + D.rangeText(k) }); });
    searchPop.innerHTML = items.length ? items.slice(0, 8).map(function (it) {
      return '<button type="button" class="sp-item" data-sp-type="' + it.type + '" data-sp-id="' + it.id + '"><span class="sp-dot' + (it.sev ? ' sev-' + it.sev : '') + '"></span><span class="sp-txt"><b>' + U.esc(it.label) + '</b><small>' + U.esc(it.sub) + '</small></span></button>';
    }).join('') : '<div class="sp-empty">No stations or parameters match “' + U.esc(q) + '”</div>';
    searchPop.hidden = false;
  }
  searchIn.addEventListener('focus', function () { renderSearch(searchIn.value); });
  searchIn.addEventListener('input', function () { renderSearch(searchIn.value); });
  searchIn.addEventListener('keydown', function (e) { if (e.key === 'Escape') { searchPop.hidden = true; searchIn.blur(); } });
  searchPop.addEventListener('click', function (e) {
    var it = e.target.closest('.sp-item'); if (!it) return;
    if (it.dataset.spType === 'station') { state.station = it.dataset.spId; state.mapSel = it.dataset.spId; savePref('station', state.station); }
    else { state.param = it.dataset.spId; if (['do', 'ph', 'turb'].indexOf(state.param) >= 0) state.heroParam = state.param; }
    searchPop.hidden = true; searchIn.value = ''; searchIn.blur();
    if (state.view !== 'overview') go('overview'); else render();
  });

  /* ================= global click handling ================= */
  document.addEventListener('click', function (e) {
    if (!searchBox.contains(e.target)) searchPop.hidden = true;
    var el;
    if (e.target === scrimEl) { closeSheet(); return; }
    if (SU && SU.click(e)) return;
    if ((el = e.target.closest('[data-signout]'))) { e.preventDefault(); closeSheet(true); A.signOut(); return; }
    if ((el = e.target.closest('[data-sheet-close]'))) { e.preventDefault(); closeSheet(); return; }
    if ((el = e.target.closest('[data-pick-station]'))) { e.preventDefault(); pickMapStation(el.dataset.pickStation); return; }
    if ((el = e.target.closest('[data-theme-set]'))) { e.preventDefault(); setTheme(el.dataset.themeSet); return; }
    if ((el = e.target.closest('[data-sheet-act="export"]'))) { e.preventDefault(); closeSheet(); exportCsv(state.station); return; }
    if ((el = e.target.closest('[data-sheet-go]'))) {
      e.preventDefault();
      if (el.dataset.sheetTab && SU) SU.state.tab = el.dataset.sheetTab;
      closeSheet(true); go(el.dataset.sheetGo); return;
    }
    if ((el = e.target.closest('[data-go]'))) { e.preventDefault(); if (el.dataset.go === state.view) bump(el); go(el.dataset.go); return; }
    if ((el = e.target.closest('[data-open-station]'))) { e.preventDefault(); setStation(el.dataset.openStation); go('overview'); return; }
    if ((el = e.target.closest('[data-station]'))) { e.preventDefault(); setStation(el.dataset.station); if (el.dataset.nav) go('overview'); return; }
    if ((el = e.target.closest('[data-param]'))) { e.preventDefault(); setParam(el.dataset.param); return; }
    if ((el = e.target.closest('[data-days]'))) { e.preventDefault(); state.days = +el.dataset.days; savePref('days', state.days); render(); return; }
    if ((el = e.target.closest('[data-hero]'))) { e.preventDefault(); state.heroParam = el.dataset.hero; render(); return; }
    if ((el = e.target.closest('[data-alert]'))) { e.preventDefault(); focusAlert(el.dataset.alert); return; }
    if ((el = e.target.closest('[data-alert-filter]'))) { e.preventDefault(); state.alertFilter = el.dataset.alertFilter; render(); return; }
    if ((el = e.target.closest('[data-export]'))) { e.preventDefault(); exportCsv(el.dataset.export || state.station); return; }
    if ((el = e.target.closest('[data-pin]'))) { e.preventDefault(); pinClick(el.dataset.pin); return; }
    if ((el = e.target.closest('[data-zoom]'))) { e.preventDefault(); zoomBy(el.dataset.zoom); return; }
    if ((el = e.target.closest('[data-mapstyle]'))) { e.preventDefault(); setMapStyle(el.dataset.mapstyle); return; }
    if ((el = e.target.closest('#runPred'))) { e.preventDefault(); runPrediction(el); return; }
    if ((el = e.target.closest('[data-action]'))) {
      var a = el.dataset.action; e.preventDefault();
      if (a === 'more') openMoreSheet();
      else if (a === 'account') openAccountSheet();
      else if (a === 'info') openInfoSheet(el.dataset.info);
      else if (a === 'export') exportCsv(state.station);
      else if (a === 'searchStations') openStationSheet(true);
      else if (a === 'stationSheet') openStationSheet(false);
      else if (a === 'closeMapInfo') closeMapInfo();
      return;
    }
  });

  function runPrediction(btn) {
    if (btn.disabled) return;
    btn.disabled = true; btn.classList.add('is-busy');
    var card = btn.closest('.in-outlook');
    if (card) { card.classList.remove('is-done'); void card.offsetWidth; }
    predT = setTimeout(function () {
      if (card) card.classList.add('is-done');
      btn.disabled = false; btn.classList.remove('is-busy');
      var now = new Date(); toast('Outlook refreshed for ' + D.deviceById(state.station).name + ' · ' + now.toTimeString().slice(0, 5));
    }, 650);
  }

  /* ================= static chrome bindings ================= */
  document.getElementById('refreshBtn').addEventListener('click', function () {
    var b = this; b.classList.add('is-spinning'); state.updatedAt = Date.now(); render(); toast('Dashboard refreshed');
    setTimeout(function () { b.classList.remove('is-spinning'); }, 700);
  });
  document.getElementById('themeToggle').addEventListener('click', function () { setTheme(state.theme === 'dark' ? 'light' : 'dark'); });
  document.getElementById('exportBtn').addEventListener('click', function () { exportCsv(state.station); });
  document.getElementById('moreBtn').addEventListener('click', function () { if (state.view === 'devices') bump(this); openMoreSheet(); });
  window.addEventListener('keydown', function (e) {
    if (e.key === '/' && !sheetOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
      var tg = e.target && e.target.tagName;
      if (tg !== 'INPUT' && tg !== 'TEXTAREA' && tg !== 'SELECT' && !isMobile()) { e.preventDefault(); searchIn.focus(); searchIn.select(); }
      return;
    }
    if (e.key !== 'Escape') return;
    if (sheetOpen) { closeSheet(); return; }
    if (state.view === 'map' && state.mapOpen && isMobile()) closeMapInfo();
  });
  var lastNarrow = window.innerWidth <= 640;
  window.addEventListener('resize', function () {
    clearTimeout(resizeT); resizeT = setTimeout(function () {
      var nw = window.innerWidth <= 640;
      if (nw !== lastNarrow) { lastNarrow = nw; if (state.view === 'overview') { render(); return; } }
      if (state.view === 'map') fitMap();
      syncThumbs();
    }, 120);
  });
  window.addEventListener('scroll', function () { tipEl.classList.remove('is-on'); }, { passive: true });

  /* ================= boot loader ================= */
  var bootEl = document.getElementById('boot'), bootCleanup = null;
  function finishBoot() {
    var html = document.documentElement;
    if (bootCleanup) { bootCleanup(); bootCleanup = null; }
    if (bootEl && bootEl.parentNode) bootEl.parentNode.removeChild(bootEl);
    bootEl = null;
    html.classList.remove('booting');
  }
  function initBoot() {
    var html = document.documentElement;
    bootEl = document.getElementById('boot');
    if (!html.classList.contains('booting') || !bootEl) { if (html.classList.contains('booting')) html.classList.remove('booting'); return; }
    var info = window.__boot || { t0: Date.now(), reduce: false };
    info.finish = finishBoot;
    var reduce = !!info.reduce;
    var logo = bootEl.querySelector('.boot-logo');
    var wave = document.getElementById('bootWave'), art = document.getElementById('bootArt'),
        meta = document.getElementById('bootMeta'), pct = document.getElementById('bootPercent'),
        bar = document.getElementById('bootBar');
    if (reduce) bootEl.classList.add('is-reduce');
    /* Timeline: 0–0.4s show word · 0.4–3.5s wave fill + counter · hold to 4.1s · zoom out to 5.25s */
    var T = { show: 400, fillEnd: 3500, holdEnd: 4100, end: 5250 };
    var t0 = info.t0, raf = 0, done = false, zoom = false, metaIn = false, metaOff = false, leaveTimer = null;
    function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
    function drawWave(p, time) {
      var level = 168 - p * 132;              // below descender → above cap height
      var amp = 12 * Math.sin(Math.PI * p);   // calm at start and end
      var d = 'M0 200 L0 ' + level.toFixed(2);
      for (var x = 0; x <= 560; x += 8) {
        var y = level + amp * Math.sin(x / 45 + time / 220) + amp * 0.4 * Math.sin(x / 23 - time / 160);
        d += ' L' + x + ' ' + y.toFixed(2);
      }
      d += ' L560 200 Z';
      if (wave) wave.setAttribute('d', d);
    }
    function cleanup() {
      done = true;
      if (raf) cancelAnimationFrame(raf);
      if (leaveTimer) clearTimeout(leaveTimer);
      window.removeEventListener('keydown', onKey);
    }
    bootCleanup = cleanup;
    function onKey(e) { if (e && !e.metaKey && !e.ctrlKey && !e.altKey) skip(); }
    function skip() {
      if (Date.now() - t0 < 450) return;
      finishBoot();
    }
    if (reduce) {
      /* Reduced motion: no wave sweep, no zoom — just a short static hold and fade. */
      drawWave(1, 0);
      if (logo) logo.style.opacity = '1';
      if (art) art.style.opacity = '1';
      if (pct) pct.textContent = '100%';
      if (bar) bar.style.transform = 'scaleX(1)';
      bootEl.addEventListener('pointerdown', finishBoot);
      leaveTimer = window.setTimeout(function () {
        if (done || !bootEl) return;
        bootEl.classList.add('is-leaving');
        leaveTimer = window.setTimeout(finishBoot, 340);
      }, 1000);
      return;
    }
    function tick() {
      if (done) return;
      var dt = Math.max(0, Date.now() - t0);
      var p = clamp01((dt - T.show) / (T.fillEnd - T.show));
      drawWave(p, dt);
      if (logo) logo.style.opacity = clamp01(dt / T.show).toFixed(3);
      if (art) art.style.opacity = clamp01(dt / T.show).toFixed(3);
      if (dt >= T.show && !metaIn) { metaIn = true; if (meta) meta.classList.add('is-in'); }
      if (pct) pct.textContent = Math.round(p * 100) + '%';
      if (bar) bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
      if (dt >= T.fillEnd && !metaOff) {
        metaOff = true;
        if (meta) { meta.classList.remove('is-in'); meta.classList.add('is-hidden'); }
      }
      if (dt >= T.holdEnd) {
        if (!zoom) { zoom = true; if (meta) meta.style.display = 'none'; if (logo) logo.style.display = 'none'; }
        var z = clamp01((dt - T.holdEnd) / (T.end - T.holdEnd));
        var ease = Math.pow(z, 3.4);                     // ease-in, matches cubic-bezier(.7, 0, .84, 0)
        if (art) {
          art.style.transform = 'scale(' + (1 + 4 * ease).toFixed(4) + ')';
          art.style.opacity = (1 - Math.pow(z, 1.5)).toFixed(3);
        }
        bootEl.style.opacity = (z < 0.55 ? 1 : 1 - (z - 0.55) / 0.45).toFixed(3);
      }
      if (dt >= T.end) { finishBoot(); return; }
      raf = requestAnimationFrame(tick);
    }
    /* Click, tap or press any key after the first beat to skip the intro. */
    window.addEventListener('keydown', onKey);
    bootEl.addEventListener('pointerdown', skip);
    raf = requestAnimationFrame(tick);
  }

  /* ================= settings sync ================= */
  function updateLoginCount() {
    var el = document.getElementById('loginStationCount'); if (el) el.textContent = D.devices.length;
    var c = document.getElementById('loginStationCopy');
    if (c) c.textContent = 'Hourly water-quality monitoring for ' + D.devices.length + ' ESP32 ' + (D.devices.length === 1 ? 'station' : 'stations') + ' across Kota Malang — pH, EC, TDS, dissolved oxygen, temperature and turbidity in one workspace.';
  }
  function stationRemoved(id) {
    if (state.station === id) { state.station = D.devices[0].id; savePref('station', state.station); }
    if (state.mapSel === id) state.mapSel = null;
    updateLoginCount();
  }
  function onSettingsChange(reason) {
    var m = S.get().map;
    state.mapLabels = m.labels !== false;
    ensureStation();
    updateLoginCount();
    if (reason === 'server' || reason === 'local') {
      state.mapStyle = m.layer === 'street' ? 'street' : 'satellite'; savePref('mapStyle', state.mapStyle);
    }
    if (reason === 'server') {
      state.mapZoom = defaultZoom();
      if (state.view === 'map' || state.view === 'settings') render();
    } else if (reason === 'local') {
      if (state.view === 'map') render();
    }
  }

  /* ================= boot ================= */
  var started = false;
  function start() {
    if (started) return;
    started = true;
    state.view = parseHash();
    state.theme = loadPref('theme', 'light') === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    state.mapStyle = defaultLayer(); savePref('mapStyle', state.mapStyle);
    state.mapZoom = defaultZoom(); state.mapLabels = settingsMap().labels !== false;
    render();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncThumbs, syncThumbs);
    setInterval(updateUpdatedAgo, 20000);
    S.hydrate();
  }
  window.AT_APP = { start: start, refresh: render, toast: toast, syncThumbs: syncThumbs, view: function () { return state.view; }, stationRemoved: stationRemoved };

  function init() {
    document.documentElement.setAttribute('data-theme', state.theme);
    state.view = parseHash();
    document.addEventListener('submit', function (e) { if (SU) SU.submit(e); });
    document.addEventListener('change', function (e) { if (SU) SU.change(e); });
    document.addEventListener('input', function (e) { if (SU) SU.input(e); });
    if (S) {
      S.onChange(onSettingsChange);
      S.onChange(function (reason) { if (reason === 'sync' && SU) SU.updateSync(); });
    }
    initBoot();
    updateLoginCount();
    A.ready.then(function (sess) { if (sess) start(); });
  }
  init();
})();
