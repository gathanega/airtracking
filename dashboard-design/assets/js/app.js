/*
 * Airtracking · app shell: state, routing, map fitting, chart hover, sheets & actions
 */
(function () {
  'use strict';
  var D = window.AT_DATA, U = window.AT_UI, V = window.AT_VIEWS, K = D.K, LIM = D.LIM, ST = D.ST;
  var A = window.AT_AUTH, S = window.AT_SETTINGS, SU = window.AT_SETTINGS_UI;
  var root = document.getElementById('view'), mHead = document.getElementById('mHead'), mTabs = document.getElementById('mTabs');
  var sheetEl = document.getElementById('sheet'), scrimEl = document.getElementById('scrim'), tipEl = document.getElementById('tip');
  var toasterEl = document.getElementById('toaster'), statesEl = document.getElementById('states');
  var searchIn = document.getElementById('searchInput'), searchPop = document.getElementById('searchPop'), searchBox = document.getElementById('searchBox');
  var TITLES = { overview: 'Overview', insights: 'Quality insights', map: 'Live map', devices: 'Stations', alerts: 'Alerts', settings: 'Settings' };
  var PIN_CLASSES = ['top', 'left', 'right', 'bottom', 'bottom-right', 'bottom-left'];
  var sheetOpen = false, resizeT = null, predT = null;
  var enterNext = false;   /* play the page-rise entrance only on real view changes, not on in-view re-renders */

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
    mapZoom: defaultZoom(), mapPanX: 0, mapPanY: 0, mapLabels: settingsMap().labels !== false, mapOpen: false, mapSel: null,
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
    state.view = view; closeSheet(true); state.mapZoom = defaultZoom(); state.mapPanX = 0; state.mapPanY = 0; state.mapOpen = false;
    if (location.hash !== '#/' + view) { try { history.pushState(null, '', '#/' + view); } catch (e) { location.hash = '#/' + view; } }
    enterNext = true; render(); window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', function () {
    var v = parseHash();
    if (v === state.view) return;
    state.view = v; closeSheet(true); state.mapZoom = defaultZoom(); state.mapPanX = 0; state.mapPanY = 0; state.mapOpen = false; enterNext = true; render(); window.scrollTo(0, 0);
  });
  window.addEventListener('popstate', function () { var v = parseHash(); if (v !== state.view) { state.view = v; closeSheet(true); state.mapZoom = defaultZoom(); state.mapPanX = 0; state.mapPanY = 0; enterNext = true; render(); } });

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
    var nv = root.querySelector('.view'); if (nv && enterNext) nv.classList.add('is-rise');
    enterNext = false;
    document.body.dataset.view = state.view;
    document.title = (TITLES[state.view] || 'Overview') + ' · Airtracking Water Quality Control';
    updateChrome();
    if (state.view === 'overview') bindTrend();
    if (state.view === 'map') { fitMap(); var mi = document.getElementById('mapInfo'); if (mi) mi.dataset.snap = mapSnap; }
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
    var sd = document.getElementById('sideSync'); if (sd) { var on = 0; D.devices.forEach(function (d) { if (D.online(d)) on++; }); sd.textContent = on ? on + ' of ' + D.devices.length + ' online' : D.devices.length + ' stations · none online'; }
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

  /* ================= toasts — stacked promise toasts ================= */
  var toastSeq = 0, toastIcons = { success: 'check', error: 'alert', info: 'info', blank: 'sparkle' };
  function toast(msg, opts) {
    opts = opts || {};
    var type = opts.type || 'blank';
    var el = document.createElement('div');
    el.className = 'toast t-' + type;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.dataset.toastId = ++toastSeq;
    el.innerHTML = '<span class="toast-ic" aria-hidden="true"></span><span class="toast-msg"></span><i class="toast-bar" aria-hidden="true"></i>';
    var icEl = el.querySelector('.toast-ic'), msgEl = el.querySelector('.toast-msg'), barEl = el.querySelector('.toast-bar');
    if (type === 'loading') { el.classList.add('is-loading'); icEl.innerHTML = '<i class="toast-spin"></i>'; }
    else icEl.innerHTML = U.ic(toastIcons[type] || 'sparkle');
    msgEl.textContent = msg;
    toasterEl.appendChild(el);
    void el.offsetWidth; el.classList.add('is-on');
    while (toasterEl.children.length > 3) toasterEl.removeChild(toasterEl.firstChild);
    var handle = { el: el, timer: null };
    function dismiss() {
      if (!el.parentNode) return;
      clearTimeout(handle.timer); el.classList.remove('is-on'); el.classList.add('is-leaving');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
    }
    function arm(duration) {
      clearTimeout(handle.timer);
      if (duration === 0) { barEl.style.display = 'none'; return; }
      barEl.style.display = ''; barEl.style.animation = 'none'; void barEl.offsetWidth;
      barEl.style.animation = 'toastBar ' + duration + 'ms linear forwards';
      handle.timer = setTimeout(dismiss, duration);
    }
    handle.dismiss = dismiss;
    handle.update = function (nextType, nextMsg, duration) {
      type = nextType;
      el.className = 'toast t-' + nextType + ' is-on is-pop';
      el.setAttribute('role', nextType === 'error' ? 'alert' : 'status');
      el.classList.toggle('is-loading', nextType === 'loading');
      icEl.innerHTML = nextType === 'loading' ? '<i class="toast-spin"></i>' : U.ic(toastIcons[nextType] || 'sparkle');
      msgEl.textContent = nextMsg;
      arm(duration == null ? (nextType === 'error' ? 3600 : nextType === 'loading' ? 0 : 2400) : duration);
    };
    arm(opts.duration == null ? 2600 : opts.duration);
    return handle;
  }
  toast.loading = function (msg, opts) { return toast(msg, Object.assign({ type: 'loading', duration: 0 }, opts || {})); };
  toast.success = function (msg, opts) { return toast(msg, Object.assign({ type: 'success' }, opts || {})); };
  toast.error = function (msg, opts) { return toast(msg, Object.assign({ type: 'error', duration: 3600 }, opts || {})); };
  toast.promise = function (promise, msgs) {
    msgs = msgs || {};
    var h = toast.loading(msgs.loading || 'Working…');
    return Promise.resolve(promise).then(function (val) {
      var txt = typeof msgs.success === 'function' ? msgs.success(val) : (msgs.success || 'Done');
      h.update('success', txt, 2400);
      return val;
    }, function (err) {
      var txt = typeof msgs.error === 'function' ? msgs.error(err) : (msgs.error || 'Something went wrong');
      h.update('error', txt, 3600);
      throw err;
    });
  };

  /* ================= buttons: press, ripple, busy → check ================= */
  function fxBtn(btn, state, opts) {
    if (!btn) return;
    opts = opts || {};
    var doneMs = opts.doneMs || 900;
    if (state === 'busy') { btn.classList.remove('is-done'); btn.classList.add('is-busy'); btn.disabled = true; return; }
    if (state === 'done') {
      btn.classList.remove('is-busy'); btn.classList.add('is-done', 'is-pop'); btn.disabled = true;
      setTimeout(function () {
        btn.classList.remove('is-done', 'is-pop'); btn.disabled = !!opts.keepDisabled;
        if (opts.restoreLabel && btn.querySelector('.btn-label')) btn.querySelector('.btn-label').textContent = opts.restoreLabel;
      }, doneMs);
      return;
    }
    btn.classList.remove('is-busy', 'is-done', 'is-pop'); btn.disabled = false;
  }
  document.addEventListener('pointerdown', function (e) {
    if (reduceMotion.matches) return;
    var b = e.target.closest && e.target.closest('.btn, .icon-btn, .btn-icon, .chip, .m-tab, .m-more, .fchip, .seg-btn, .ptab, .hero-tab, .side-item, .set-tab, .glass-btn, .map-ctrl button, .map-style button, .sheet-seg button, .mi-close, .dots, .mh-circle, .mh-avatar, .avatar, .field-eye, .sheet-row, .sp-item, .sn-row, .st-row, .comp-row, .pick-chip, .ac-main, .alert-item');
    if (!b || b.disabled || b.matches('.is-static')) return;
    var r = b.getBoundingClientRect(), size = Math.max(r.width, r.height) * 2.2;
    var s = document.createElement('span'); s.className = 'rip'; s.setAttribute('aria-hidden', 'true');
    s.style.width = s.style.height = size + 'px';
    s.style.left = (e.clientX - r.left - size / 2).toFixed(1) + 'px'; s.style.top = (e.clientY - r.top - size / 2).toFixed(1) + 'px';
    b.appendChild(s);
    s.addEventListener('animationend', function () { if (s.parentNode) s.parentNode.removeChild(s); });
  });

  /* ================= skeleton loading + refresh ================= */
  function skeletonHTML() {
    var cards = '';
    for (var i = 0; i < 3; i++) {
      cards += '<div class="sk-card"><div class="sk-row"><span class="sk sk-kicker"></span><span class="sk sk-pill"></span></div>' +
        '<span class="sk sk-title" style="width:' + (46 + i * 9) + '%"></span>' +
        '<div class="sk-blocks"><span class="sk sk-block"></span><span class="sk sk-block"></span><span class="sk sk-block"></span></div>' +
        '<span class="sk sk-line"></span><span class="sk sk-line" style="width:' + (64 + i * 6) + '%"></span></div>';
    }
    return '<section class="view view-skeleton" aria-busy="true" aria-label="Loading dashboard content">' +
      '<div class="sk-head"><span class="sk sk-kicker"></span><span class="sk sk-h1"></span><span class="sk sk-line" style="width:min(520px,82%)"></span></div>' +
      '<div class="sk-grid">' + cards + '</div></section>';
  }
  function refreshDashboard(fromPull) {
    var view = state.view, b = document.getElementById('refreshBtn');
    state.updatedAt = Date.now();
    root.innerHTML = skeletonHTML();
    document.body.classList.add('is-refreshing');
    if (b) fxBtn(b, 'busy');
    return new Promise(function (resolve) {
      setTimeout(function () {
        render(); document.body.classList.remove('is-refreshing');
        var v = root.querySelector('.view'); if (v) v.classList.add('is-enter');
        if (b) fxBtn(b, 'done');
        resolve(view);
      }, fromPull ? 720 : 640);
    });
  }
  function exportCsv(id) {
    var dev = D.deviceById(id) || D.deviceById(state.station);
    var job = new Promise(function (resolve, reject) {
      setTimeout(function () {
        try {
          var blob = new Blob(['\ufeff' + D.csv(dev.id)], { type: 'text/csv;charset=utf-8' });
          var url = URL.createObjectURL(blob), a = document.createElement('a');
          a.href = url; a.download = 'airtracking-' + dev.id + '-30d.csv'; document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
          resolve(dev);
        } catch (e) { reject(e); }
      }, 380);
    });
    toast.promise(job, {
      loading: 'Preparing CSV for ' + dev.name + '…',
      success: function (d) { var n = D.history(d.id).length; return 'Exported ' + d.id + ' · ' + (n ? n + ' hourly readings' : 'no readings yet'); },
      error: 'Export failed — try again'
    }).catch(function () { });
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
    /* cover the frame plus a pan margin (wide 12 %, tall phone 6 % so edge pins stay in view) so the map can always be dragged */
    var sw = Math.max(W, H * a) * (wide ? 1.12 : 1.06), sh = sw / a, fx = 0.5, fy = 0.5;
    /* wide maps leave a little breathing room above the legend/attribution line at the bottom */
    var lift = wide && !isMobile() ? Math.max(0, Math.min(28, (sh - H) / 2 - 4)) : 0;
    var left = W / 2 - sw * fx, top = H / 2 - sh * fy - lift;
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
      pin.dataset.side = (wide ? d.pinW : d.pinT) || 'top';
      pin.classList.add('pin-' + pin.dataset.side);
    });
    wrap.classList.add('is-fitted');
    mapLabelFixed = null;
    applyMapZoom();
  }
  /* choose the label side (preferred from Settings, else the closest alternative) so the floating tag stays inside the frame and clear of other labels, pins and the title / controls / attribution */
  var MAP_SIDES = ['bottom-right', 'left', 'right', 'top', 'bottom'], mapLabelFixed = null;
  function layoutMapLabels() {
    var wrap = document.getElementById('mapWrap'), bg = document.getElementById('mapBg');
    if (!wrap || !bg || state.view !== 'map') return;
    var mob = isMobile(), W = wrap.clientWidth, H = wrap.clientHeight, sw = bg.offsetWidth, sh = bg.offsetHeight, z = state.mapZoom;
    var padX = 14, padT = mob ? 72 : 14, padB = mob ? 124 : 50, g = 22 / z, g2 = 20 / z, dr = 19 / z;
    var wr = wrap.getBoundingClientRect();
    if (!mapLabelFixed) {
      mapLabelFixed = [];
      wrap.querySelectorAll('.map-mtop, .map-title h1, .map-title p, .map-dtop .map-style, .map-ctrl, .map-legend em').forEach(function (el) {
        var r = el.getBoundingClientRect(); if (r.width && r.height) mapLabelFixed.push([r.left - wr.left, r.top - wr.top, r.width, r.height]);
      });
      wrap.querySelectorAll('.map-legend span').forEach(function (el) {
        if (getComputedStyle(el).opacity === '0') return;
        var r = el.getBoundingClientRect(); if (r.width && r.height) mapLabelFixed.push([r.left - wr.left, r.top - wr.top, r.width, r.height]);
      });
    }
    var fixed = mapLabelFixed;
    var items = [];
    wrap.querySelectorAll('.pin').forEach(function (pin) {
      var tag = pin.querySelector('.pin-tag'); if (!tag) return;
      var px = state.mapPanX + bg.offsetLeft + sw / 2 + ((parseFloat(pin.style.left) / 100) * sw - sw / 2) * z;
      var py = state.mapPanY + bg.offsetTop + sh / 2 + ((parseFloat(pin.style.top) / 100) * sh - sh / 2) * z;
      items.push({ pin: pin, px: px, py: py, w: tag.offsetWidth / z, h: tag.offsetHeight / z, pref: pin.dataset.side || 'top', sel: pin.classList.contains('is-sel') });
    });
    var rectOf = function (it, side) {
      if (side === 'left') return [it.px - g - it.w, it.py - it.h / 2];
      if (side === 'right') return [it.px + g, it.py - it.h / 2];
      if (side === 'top') return [it.px - it.w / 2, it.py - g - it.h];
      if (side === 'bottom-right') return [it.px + g2, it.py + g2];
      return [it.px - it.w / 2, it.py + g];   /* bottom */
    };
    var overlap = function (a, b) {
      var x = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), y = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
      return x > 0 && y > 0 ? x * y : 0;
    };
    var order = items.slice().sort(function (a, b) { return (b.sel ? 1 : 0) - (a.sel ? 1 : 0); });
    var placed = [];
    order.forEach(function (it) {
      var best = it.pref, bestS = Infinity;
      MAP_SIDES.forEach(function (side) {
        var r = rectOf(it, side), box = [r[0], r[1], it.w, it.h], s = 0;
        s += Math.max(0, padX - r[0]) + Math.max(0, r[0] + it.w - (W - padX)) + Math.max(0, padT - r[1]) + Math.max(0, r[1] + it.h - (H - padB));
        s *= 1000;
        items.forEach(function (o) { if (o !== it) s += overlap(box, [o.px - dr, o.py - dr, dr * 2, dr * 2]) * 6; });
        placed.forEach(function (p) { s += overlap(box, p) * 3; });
        fixed.forEach(function (p) { s += overlap(box, p) * 8; });
        if (side !== it.pref && side !== it.best) s += 1;
        if (s < bestS) { bestS = s; best = side; }
      });
      var br = rectOf(it, best); placed.push([br[0], br[1], it.w, it.h]);
      it.best = best;
    });
    /* Push any remaining label/tag/dot collisions outward from the cluster centre:
       survey points can sit a few pixels apart, so side choice alone is not enough. */
    var clusters = [];
    items.forEach(function (it) {
      var r = rectOf(it, it.best), box = [r[0], r[1], it.w, it.h], prev = null;
      for (var i = 0; i < clusters.length; i++) {
        var c = clusters[i];
        if (overlap(box, [c[0] - 26, c[1] - 26, c[2] + 52, c[3] + 52]) > 0) { prev = c; break; }
      }
      if (!prev) { clusters.push(box); it.shift = [0, 0]; }
      else {
        var dx = it.px - (prev[0] + prev[2] / 2), dy = it.py - (prev[1] + prev[3] / 2);
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) { dx = 1; dy = 1; }
        var len = Math.sqrt(dx * dx + dy * dy) || 1;
        it.shift = [dx / len, dy / len];
      }
    });
    var col = function (a, b) {
      var x = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]);
      var y = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]);
      return x > 0 && y > 0 ? x * y : 0;
    };
    for (var pass = 0; pass < 60; pass++) {
      var boxes = items.map(function (it) {
        var r = rectOf(it, it.best);
        return [r[0] + it.shift[0] * it.dist, r[1] + it.shift[1] * it.dist, it.w, it.h];
      });
      var moved = false;
      items.forEach(function (a, i) {
        var A = boxes[i], push = [0, 0];
        fixed.forEach(function (f) {
          if (!col(A, f)) return;
          var ox = Math.min(A[0] + A[2], f[0] + f[2]) - Math.max(A[0], f[0]);
          var oy = Math.min(A[1] + A[3], f[1] + f[3]) - Math.max(A[1], f[1]);
          if (ox < oy) push[0] += (A[0] + A[2] / 2 < f[0] + f[2] / 2 ? -1 : 1) * (ox + 2);
          else push[1] += (A[1] + A[3] / 2 < f[1] + f[3] / 2 ? -1 : 1) * (oy + 2);
        });
        items.forEach(function (b, j) {
          if (i === j) return;
          var B = boxes[j], dot = [b.px - dr, b.py - dr, dr * 2, dr * 2], c1 = col(A, B), c2 = col(A, dot);
          if (c1 > c2 && c1 > 0) {
            var ox = Math.min(A[0] + A[2], B[0] + B[2]) - Math.max(A[0], B[0]);
            var oy = Math.min(A[1] + A[3], B[1] + B[3]) - Math.max(A[1], B[1]);
            if (ox < oy) push[0] += (A[0] + A[2] / 2 < B[0] + B[2] / 2 ? -1 : 1) * (ox + 2);
            else push[1] += (A[1] + A[3] / 2 < B[1] + B[3] / 2 ? -1 : 1) * (oy + 2);
          } else if (c2 > 0) {
            var ox2 = Math.min(A[0] + A[2], dot[0] + dot[2]) - Math.max(A[0], dot[0]);
            var oy2 = Math.min(A[1] + A[3], dot[1] + dot[3]) - Math.max(A[1], dot[1]);
            if (ox2 < oy2) push[0] += (A[0] + A[2] / 2 < b.px ? -1 : 1) * (ox2 + 2);
            else push[1] += (A[1] + A[3] / 2 < b.py ? -1 : 1) * (oy2 + 2);
          }
        });
        if (push[0] || push[1]) {
          a.shift[0] += push[0] * .35; a.shift[1] += push[1] * .35;
          a.dist = Math.sqrt(a.shift[0] * a.shift[0] + a.shift[1] * a.shift[1]);
          if (a.dist > 16) { a.shift[0] = a.shift[0] / a.dist * 16; a.shift[1] = a.shift[1] / a.dist * 16; }
          moved = true;
        }
      });
      if (!moved) break;
    }
    /* Keep every label inside the frame (including wide labels near the edges). */
    items.forEach(function (it) {
      var r = rectOf(it, it.best), x = r[0] + it.shift[0], y = r[1] + it.shift[1];
      var dx = Math.max(0, padX - x) + Math.min(0, W - padX - (x + it.w));
      var dy = Math.max(0, padT - y) + Math.min(0, H - padB - (y + it.h));
      it.shift[0] += dx; it.shift[1] += dy;
      it.pin.style.setProperty('--lx', (it.shift[0] * z).toFixed(1) + 'px');
      it.pin.style.setProperty('--ly', (it.shift[1] * z).toFixed(1) + 'px');
    });
  }  function mapLimits() {
    var wrap = document.getElementById('mapWrap'); if (!wrap) return { x: 0, y: 0 };
    var bg = document.getElementById('mapBg');
    var sw = bg ? bg.offsetWidth : wrap.clientWidth, sh = bg ? bg.offsetHeight : wrap.clientHeight;
    var z = state.mapZoom;
    return { x: Math.max(0, (z * sw - wrap.clientWidth) / 2), y: Math.max(0, (z * sh - wrap.clientHeight) / 2) };
  }
  function applyMapZoom(keepLabels) {
    var wrap = document.getElementById('mapWrap'); if (!wrap) return;
    var lim = mapLimits(), W = wrap.clientWidth, H = wrap.clientHeight;
    state.mapPanX = Math.round(Math.max(-lim.x, Math.min(lim.x, state.mapPanX)) * 100) / 100;
    state.mapPanY = Math.round(Math.max(-lim.y, Math.min(lim.y, state.mapPanY)) * 100) / 100;
    wrap.style.setProperty('--mzoom', state.mapZoom);
    wrap.classList.toggle('is-zoomed', state.mapZoom > 1.05);
    wrap.classList.toggle('pad-title', !isMobile() && W / H < 2.2);
    wrap.classList.toggle('compact-title', W / H < 2.2);
    wrap.classList.toggle('can-pan', lim.x > 0.5 || lim.y > 0.5);
    var tf = 'translate3d(' + state.mapPanX + 'px,' + state.mapPanY + 'px,0) scale(' + state.mapZoom + ')';
    ['mapBg', 'mapPins'].forEach(function (id) { var el = document.getElementById(id); if (el) el.style.transform = tf; });
    wrap.querySelectorAll('[data-zoom]').forEach(function (b) {
      var d = b.dataset.zoom; if (d === 'in') b.disabled = state.mapZoom >= 1.6; if (d === 'out') b.disabled = state.mapZoom <= 1;
    });
    if (!keepLabels) layoutMapLabels();
  }
  function zoomBy(dir) {
    var z = dir === 'in' ? state.mapZoom + 0.15 : dir === 'out' ? state.mapZoom - 0.15 : defaultZoom();
    state.mapZoom = Math.round(Math.max(1, Math.min(1.6, z)) * 100) / 100;
    if (dir !== 'in' && dir !== 'out') { state.mapPanX = 0; state.mapPanY = 0; }
    applyMapZoom();
  }
  /* drag anywhere on the basemap to pan it with the cursor / finger (clamped to the image edges) */
  (function wireMapPan() {
    var drag = null, suppressUntil = 0;
    root.addEventListener('pointerdown', function (e) {
      if (e.button > 0 || e.isPrimary === false) return;
      var wrap = state.view === 'map' ? document.getElementById('mapWrap') : null; if (!wrap) return;
      if (e.target.closest('.map-info, .map-ctrl, .map-dtop, .map-mtop, button:not(.pin), a, input, select, textarea')) return;
      if (!wrap.classList.contains('can-pan')) return;
      drag = { wrap: wrap, id: e.pointerId, x0: e.clientX, y0: e.clientY, px: state.mapPanX, py: state.mapPanY, moved: false };
    });
    root.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      if (!drag.moved) {
        if (Math.abs(dx) + Math.abs(dy) < 6) return;
        drag.moved = true; drag.wrap.classList.add('is-panning'); document.body.classList.add('is-panning-map');
        try { drag.wrap.setPointerCapture(drag.id); } catch (err) { }
      }
      if (e.cancelable) e.preventDefault();
      state.mapPanX = drag.px + dx; state.mapPanY = drag.py + dy;
      applyMapZoom(true);   /* keep label sides steady while the map is in motion; re-place once on release */
    }, { passive: false });
    function endPan(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var d = drag; drag = null;
      d.wrap.classList.remove('is-panning'); document.body.classList.remove('is-panning-map');
      if (d.moved) { suppressUntil = Date.now() + 280; try { d.wrap.releasePointerCapture(d.id); } catch (err) { } applyMapZoom(); }
    }
    root.addEventListener('pointerup', endPan); root.addEventListener('pointercancel', endPan);
    root.addEventListener('click', function (e) {
      if (Date.now() < suppressUntil) { suppressUntil = 0; e.preventDefault(); e.stopPropagation(); }
    }, true);
  })();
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
  function pinClick(id) { state.mapSel = id; state.mapOpen = true; mapSnap = 'half'; render(); }
  function pickMapStation(id) {
    if (!D.deviceById(id)) return;
    state.mapSel = id; state.station = id; state.mapOpen = true; mapSnap = 'half'; state.mapZoom = defaultZoom(); state.mapPanX = 0; state.mapPanY = 0; savePref('station', id);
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
      '<span class="u-info"><b>' + U.esc(A.user.name) + '</b><small>' + U.esc(A.user.email || '') + ' · ' + U.esc(roleLabel()) + '</small></span>' +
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
        : 'Not connected to the auth server. Start it with <code>npm start</code> in <code>server/</code> and open the dashboard from it to sign in with Better Auth.') + '</p>', 'sheet-account-sheet');
  }
  function openMoreSheet() {
    openSheet('<h3 class="sheet-title">More</h3>' + accountStrip() +
      '<div class="sheet-list">' +
        '<button type="button" class="sheet-row" data-sheet-go="devices"><span class="sr-ic">' + U.ic('radio') + '</span><span class="sr-t">All stations</span><span class="sr-sub">' + D.devices.length + ' mapped · 0 online</span>' + U.ic('chevron-right') + '</button>' +
        '<button type="button" class="sheet-row" data-sheet-go="insights"><span class="sr-ic">' + U.ic('chart') + '</span><span class="sr-t">Quality insights</span><span class="sr-sub">30-day view</span>' + U.ic('chevron-right') + '</button>' +
        '<button type="button" class="sheet-row" data-sheet-go="settings"><span class="sr-ic">' + U.ic('settings') + '</span><span class="sr-t">Settings</span><span class="sr-sub">Networks · map · ESP</span>' + U.ic('chevron-right') + '</button>' +
        '<button type="button" class="sheet-row" data-sheet-act="export"><span class="sr-ic">' + U.ic('download') + '</span><span class="sr-t">Export CSV</span><span class="sr-sub">' + U.esc(D.deviceById(state.station).name) + '</span>' + U.ic('chevron-right') + '</button>' +
        '<div class="sheet-row is-static"><span class="sr-ic">' + U.ic('sun') + '</span><span class="sr-t">Appearance</span><span class="sheet-seg" role="group" aria-label="Appearance"><button type="button" data-theme-set="light" aria-pressed="' + (state.theme === 'light') + '" class="' + (state.theme === 'light' ? 'is-on' : '') + '">Light</button><button type="button" data-theme-set="dark" aria-pressed="' + (state.theme === 'dark') + '" class="' + (state.theme === 'dark' ? 'is-on' : '') + '">Dark</button></span></div>' +
        '<a class="sheet-row" href="https://github.com/gathanega/airtracking" target="_blank" rel="noopener"><span class="sr-ic">' + U.ic('sparkle') + '</span><span class="sr-t">About Airtracking</span><span class="sr-sub">v0.3.1</span>' + U.ic('external') + '</a>' +
        '<button type="button" class="sheet-row" data-action="states"><span class="sr-ic">' + U.ic('table') + '</span><span class="sr-t">Interface states</span><span class="sr-sub">6 at a glance</span>' + U.ic('chevron-right') + '</button>' +
      '</div>' +
      '<p class="sheet-note">Airtracking · Water Quality Control dashboard for the water-quality platform (Laravel 13 + ESP32). The 12 surveyed stations on the Brantas river corridor show offline until an ESP32 device connects and uploads readings through the <code>/api/public</code> endpoints.</p>', 'sheet-more');
  }
  function stationRows(q) {
    q = (q || '').trim().toLowerCase();
    var rows = D.devices.filter(function (d) { return !q || (d.name + ' ' + d.id + ' ' + d.loc + ' ' + d.kind).toLowerCase().indexOf(q) >= 0; });
    if (!rows.length) return U.emptyState('search', { compact: true, cls: 'sp-es', eyebrow: 'No results', title: 'No stations match that search.', body: '' });
    return rows.map(function (d) {
      return '<button type="button" class="sheet-row st-pick' + (d.id === (state.mapSel || state.station) ? ' is-sel' : '') + '" data-pick-station="' + d.id + '">' +
        '<span class="sn-dot sev-' + d.worst + '"></span><span class="sr-t"><b>' + U.esc(d.name) + '</b><small>' + U.esc(d.id) + ' · ' + U.esc(d.loc) + ' · ' + U.esc(d.kind) + '</small></span>' +
        '<span class="sp-val"><b>' + (d.last && d.last.do != null ? D.fmt('do', d.last.do) : '–') + '</b><small>' + (d.last ? 'mg/L DO' : 'offline') + '</small></span>' + U.statusPill(d.worst, true) + '</button>';
    }).join('');
  }
  function openStationSheet(focusSearch) {
    openSheet('<h3 class="sheet-title">' + (focusSearch ? 'Find a station' : 'Stations in Kota Malang') + '</h3>' +
      '<label class="sheet-search">' + U.ic('search') + '<input id="sheetSearchInput" type="search" placeholder="Search station, ID or location code…" autocomplete="off" aria-label="Search stations"></label>' +
      '<div class="sheet-list" id="sheetStations">' + stationRows('') + '</div>' +
      '<p class="sheet-note">Pins sit on six-decimal survey points along the Brantas river corridor in Kota Malang.</p>', 'sheet-stations');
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
      insight: { t: 'Ahead of last season', b: '<p>A 30-day roll-up across every station: the share of parameter readings inside target range and the average turbidity compared with the <b>' + D.turbBase.toFixed(1) + ' NTU</b> seasonal norm for the Brantas river corridor.</p>' },
    }[kind];
    if (!map) return;
    openSheet('<h3 class="sheet-title">' + map.t + '</h3><div class="sheet-body">' + map.b + '</div><button type="button" class="btn btn-primary btn-block" data-sheet-close>Got it</button>', 'sheet-info');
  }

  /* ================= six interface states, all at a glance ================= */
  var STATE_SCENES = [
    ['first', 'No stations yet'], ['search', 'Search returns nothing'], ['offline', 'Server unreachable'],
    ['error', 'Panel failed to load'], ['done', 'Nothing needs attention'], ['locked', 'Viewer opens an admin area']
  ];
  var statesTimer = null;
  function openStates() {
    if (!statesEl) return;
    clearTimeout(statesTimer);
    document.getElementById('statesGrid').innerHTML = STATE_SCENES.map(function (s, i) {
      return '<div class="es-case"><span class="es-scene"><i>' + ('0' + (i + 1)).slice(-2) + '</i>' + s[1] + '</span>' + U.emptyState(s[0], { cls: 'is-card' }) + '</div>';
    }).join('');
    statesEl.hidden = false; document.body.classList.add('sheet-open');
    void statesEl.offsetWidth; statesEl.classList.add('is-open');
    setTimeout(function () { var c = statesEl.querySelector('[data-action="states-close"]'); if (c) try { c.focus({ preventScroll: true }); } catch (e) { } }, 80);
  }
  function closeStates() {
    if (!statesEl || statesEl.hidden) return;
    statesEl.classList.remove('is-open'); document.body.classList.remove('sheet-open');
    clearTimeout(statesTimer); statesTimer = setTimeout(function () { statesEl.hidden = true; }, 240);
  }

  /* ================= phone sheets: swipe down to dismiss, rubber band up ================= */
  (function wireSheetDrag() {
    var dragging = false, pid = null, y0 = 0, dy = 0, t0 = 0;
    sheetEl.addEventListener('pointerdown', function (e) {
      if (!isMobile() || !sheetOpen || e.button > 0) return;
      if (e.target.closest('button, a, input, select, textarea, label')) return;
      dragging = true; pid = e.pointerId; y0 = e.clientY; dy = 0; t0 = Date.now();
      sheetEl.classList.add('is-dragging');
      try { sheetEl.setPointerCapture(pid); } catch (err) { }
    });
    sheetEl.addEventListener('pointermove', function (e) {
      if (!dragging || e.pointerId !== pid) return;
      dy = e.clientY - y0;
      var y = dy >= 0 ? dy : -Math.pow(-dy, 0.74) * 2.4;      /* follows the finger down, rubber-bands up */
      sheetEl.style.transform = 'translate3d(0,' + y.toFixed(1) + 'px,0)';
    });
    function end(e) {
      if (!dragging || (e && e.pointerId !== pid)) return;
      dragging = false; sheetEl.classList.remove('is-dragging'); sheetEl.style.transform = '';
      var limit = Math.min(112, (sheetEl.offsetHeight || 400) * 0.24);
      var fast = dy > 42 && Date.now() - t0 < 280;
      if (dy > limit || fast) closeSheet();
    }
    sheetEl.addEventListener('pointerup', end); sheetEl.addEventListener('pointercancel', end);
  })();

  /* ================= map info sheet: peek / half / full snap points ================= */
  var mapSnap = 'half';
  (function wireMapSnap() {
    var drag = null, suppressClick = 0;
    function snaps() {
      var h = window.innerHeight || 800;
      return { peek: 172, half: Math.round(h * 0.46), full: Math.round(h * 0.82) };
    }
    root.addEventListener('pointerdown', function (e) {
      if (!isMobile() || !state.mapOpen || e.button > 0) return;
      var el = document.getElementById('mapInfo'); if (!el) return;
      var handle = e.target.closest && e.target.closest('.mi-grab, .mi-head');
      if (!handle || e.target.closest('button, a')) return;
      var r = el.getBoundingClientRect(); if (!r.height) return;
      drag = { el: el, id: e.pointerId, y0: e.clientY, h0: r.height, lastY: e.clientY, lastT: Date.now(), v: 0, moved: false };
      el.style.height = r.height.toFixed(1) + 'px';
      el.classList.add('is-dragging'); el.dataset.snap = 'drag';
      try { handle.setPointerCapture(e.pointerId); } catch (err) { }
    });
    root.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var lim = snaps(), now = Date.now(), dt = Math.max(1, now - drag.lastT);
      drag.v = (e.clientY - drag.lastY) / dt; drag.lastY = e.clientY; drag.lastT = now;
      if (Math.abs(e.clientY - drag.y0) > 4) drag.moved = true;
      var nh = drag.h0 - (e.clientY - drag.y0);
      nh = Math.max(lim.peek * 0.82, Math.min(lim.full * 1.02, nh));
      drag.el.style.height = nh.toFixed(1) + 'px'; drag.el.style.transition = 'none';
    });
    function end(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var d = drag; drag = null; d.el.classList.remove('is-dragging'); d.el.style.transition = '';
      if (d.moved) {
        suppressClick = Date.now();
        var lim = snaps(), cur = d.h0 - (d.lastY - d.y0) - Math.max(-140, Math.min(140, d.v * 140));
        var names = ['peek', 'half', 'full'], best = 'half', bd = 1e9;
        names.forEach(function (n) { var diff = Math.abs(lim[n] - cur); if (diff < bd) { bd = diff; best = n; } });
        mapSnap = best; d.el.dataset.snap = best;
      }
      d.el.style.height = '';
      if (!d.moved) d.el.dataset.snap = mapSnap;
    }
    root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
    root.addEventListener('click', function (e) {
      var grab = e.target.closest && e.target.closest('.mi-grab'); if (!grab) return;
      if (Date.now() - suppressClick < 260) return;
      var el = document.getElementById('mapInfo'); if (!el) return;
      var names = ['peek', 'half', 'full'], i = names.indexOf(mapSnap);
      mapSnap = names[(i + 1) % names.length]; el.dataset.snap = mapSnap;
    });
  })();

  /* ================= phone pull-to-refresh: the arc grows with your pull ================= */
  (function wirePullRefresh() {
    var ptrEl = document.getElementById('ptr'), ptrArc = document.getElementById('ptrArc'), ptrTxt = document.getElementById('ptrTxt');
    if (!ptrEl || !ptrArc) return;
    var ring = ptrEl.querySelector('.ptr-ring');
    var ARC = 2 * Math.PI * 18, startY = null, startX = null, dist = 0, active = false, busy = false, TRIG = 72, MAX = 112;
    function clampN(v, a, b) { return v < a ? a : v > b ? b : v; }
    ptrArc.style.strokeDasharray = ARC.toFixed(2); ptrArc.style.strokeDashoffset = ARC.toFixed(2);
    function paint(d, refreshing) {
      var p = clampN(d / TRIG, 0, 1), pull = Math.min(MAX, d);
      document.documentElement.style.setProperty('--ptr-pull', pull.toFixed(1) + 'px');
      ptrEl.style.transform = 'translate3d(-50%,' + (refreshing ? 0 : -54 + p * 54).toFixed(1) + 'px,0)';
      ptrEl.style.opacity = refreshing ? '1' : String(Math.min(1, 0.25 + p * 0.75));
      ptrArc.style.strokeDashoffset = (ARC * (1 - (refreshing ? 0.78 : p * 0.78))).toFixed(2);
      if (refreshing) ring.style.transform = ''; else ring.style.transform = 'rotate(' + (d * 2.6).toFixed(0) + 'deg)';
      ptrEl.classList.toggle('is-ready', p >= 1 && !refreshing);
      ptrTxt.textContent = refreshing ? 'Refreshing…' : p >= 1 ? 'Release to refresh' : 'Pull to refresh';
    }
    function reset() {
      document.body.classList.remove('is-pulling', 'is-refreshing');
      document.documentElement.style.setProperty('--ptr-pull', '0px');
      ptrEl.classList.remove('is-on', 'is-ready', 'is-spinning');
      ptrEl.style.opacity = '0'; ptrEl.style.transform = 'translate3d(-50%,-54px,0)';
      ring.style.transform = ''; ptrArc.style.strokeDashoffset = ARC.toFixed(2);
      startY = null; startX = null; dist = 0; active = false;
    }
    function start() {
      busy = true; document.body.classList.remove('is-pulling'); document.body.classList.add('is-refreshing');
      ptrEl.classList.add('is-on', 'is-spinning');
      document.documentElement.style.setProperty('--ptr-pull', '58px');
      paint(TRIG, true);
      toast.promise(refreshDashboard(true), { loading: 'Refreshing dashboard…', success: 'Dashboard refreshed', error: 'Refresh failed — pull to try again' })
        .catch(function () { }).then(function () { busy = false; reset(); });
    }
    document.addEventListener('touchstart', function (e) {
      if (!isMobile() || busy || e.touches.length !== 1 || window.scrollY > 0 || document.body.dataset.auth !== 'signedin') { startY = null; return; }
      if (sheetOpen || (statesEl && !statesEl.hidden) || state.view === 'map') { startY = null; return; }
      if (e.target.closest && e.target.closest('input, textarea, select, [data-no-ptr]')) { startY = null; return; }
      startY = e.touches[0].clientY; startX = e.touches[0].clientX; dist = 0; active = false;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (startY == null || busy) return;
      var dy = e.touches[0].clientY - startY, dx = e.touches[0].clientX - startX;
      if (dy <= 0) { if (!active) { startY = null; startX = null; } return; }
      /* vertical swipe only: a sideways drag (station chips, tabs, charts) never starts a refresh */
      if (!active && Math.abs(dx) > Math.max(14, dy * 0.7)) { startY = null; startX = null; return; }
      if (window.scrollY > 0 || e.touches.length !== 1) { if (!active) { startY = null; startX = null; } return; }
      if (!active) { active = true; document.body.classList.add('is-pulling'); ptrEl.classList.add('is-on'); }
      if (e.cancelable) e.preventDefault();
      dist = Math.min(MAX * 1.4, dy * 0.56 + dy * dy * 0.0009);
      paint(dist, false);
    }, { passive: false });
    function endTouch() {
      if (startY == null || busy) return;
      startY = null; startX = null;
      if (active && dist >= TRIG) start(); else reset();
    }
    document.addEventListener('touchend', endTouch, { passive: true });
    document.addEventListener('touchcancel', endTouch, { passive: true });
  })();

  /* ================= search (desktop) ================= */
  function renderSearch(q) {
    q = (q || '').trim().toLowerCase(); var items = [];
    D.devices.forEach(function (d) { if (!q || (d.name + ' ' + d.id + ' ' + d.loc + ' ' + d.kind).toLowerCase().indexOf(q) >= 0) items.push({ type: 'station', id: d.id, label: d.name, sub: d.id + ' · ' + d.loc + ' · ' + D.ST[d.worst].label, sev: d.worst }); });
    K.forEach(function (k) { var l = LIM[k]; if (!q || (l.name + ' ' + l.full + ' ' + l.unit).toLowerCase().indexOf(q) >= 0) items.push({ type: 'param', id: k, label: l.full, sub: 'Parameter · target ' + D.rangeText(k) }); });
    searchPop.innerHTML = items.length ? items.slice(0, 8).map(function (it) {
      return '<button type="button" class="sp-item" data-sp-type="' + it.type + '" data-sp-id="' + it.id + '"><span class="sp-dot' + (it.sev ? ' sev-' + it.sev : '') + '"></span><span class="sp-txt"><b>' + U.esc(it.label) + '</b><small>' + U.esc(it.sub) + '</small></span></button>';
    }).join('') : U.emptyState('search', { compact: true, cls: 'sp-es', title: 'No stations or parameters match "' + U.esc(q) + '"', body: '' });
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
    if (statesEl && e.target === statesEl) { closeStates(); return; }
    if ((el = e.target.closest('[data-action="states-close"]'))) { e.preventDefault(); closeStates(); return; }
    if ((el = e.target.closest('[data-es-act]'))) {
      e.preventDefault(); var act = el.dataset.esAct;
      if (statesEl && !statesEl.hidden) closeStates();
      if (act === 'first') go('settings');
      else if (act === 'done') go('insights');
      else if (act === 'locked') go('overview');
      else if (act === 'users-retry') { if (SU && SU.loadUsers) SU.loadUsers(true); }
      else if (act === 'offline' || act === 'error') toast.promise(refreshDashboard(false), { loading: 'Trying again…', success: 'Back in sync', error: 'Still unreachable — try again' }).catch(function () { });
      else if (act === 'search' && !isMobile() && searchIn) { searchIn.focus(); searchIn.select(); }
      return;
    }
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
      else if (a === 'states') { closeSheet(true); openStates(); }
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
    var dev = D.deviceById(state.station);
    if (!dev || !D.online(dev)) { toast('No live readings yet — connect an ESP32 station to run the outlook.', { type: 'info' }); return; }
    fxBtn(btn, 'busy');
    var card = btn.closest('.in-outlook');
    if (card) { card.classList.remove('is-done'); void card.offsetWidth; }
    predT = setTimeout(function () {
      if (card) card.classList.add('is-done');
      fxBtn(btn, 'done', { doneMs: 1100 });
      var now = new Date(); toast.success('Outlook refreshed for ' + D.deviceById(state.station).name + ' · ' + now.toTimeString().slice(0, 5));
    }, 650);
  }

  /* ================= static chrome bindings ================= */
  document.getElementById('refreshBtn').addEventListener('click', function () {
    toast.promise(refreshDashboard(false), { loading: 'Refreshing dashboard…', success: 'Dashboard refreshed', error: 'Refresh failed — try again' }).catch(function () { });
  });
  document.getElementById('themeToggle').addEventListener('click', function () { setTheme(state.theme === 'dark' ? 'light' : 'dark'); });
  document.getElementById('moreBtn').addEventListener('click', function () { if (state.view === 'devices') bump(this); openMoreSheet(); });
  window.addEventListener('keydown', function (e) {
    if (e.key === '/' && !sheetOpen && !e.ctrlKey && !e.metaKey && !e.altKey) {
      var tg = e.target && e.target.tagName;
      if (tg !== 'INPUT' && tg !== 'TEXTAREA' && tg !== 'SELECT' && !isMobile()) { e.preventDefault(); searchIn.focus(); searchIn.select(); }
      return;
    }
    if (e.key !== 'Escape') return;
    if (statesEl && !statesEl.hidden) { closeStates(); return; }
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
    var wash = document.getElementById('bootWash');
    if (wash && wash.parentNode) wash.parentNode.removeChild(wash);
    html.classList.remove('booting');
  }
  function initBoot() {
    var html = document.documentElement;
    bootEl = document.getElementById('boot');
    if (!html.classList.contains('booting') || !bootEl) { if (html.classList.contains('booting')) html.classList.remove('booting'); return; }
    var info = window.__boot || { t0: Date.now(), reduce: false };
    info.finish = finishBoot;
    var reduce = !!info.reduce;
    var fill = document.getElementById('bootFill'), back = document.getElementById('bootBack'),
        bubbles = bootEl.querySelector('.boot-bubbles');
    var wash = document.getElementById('bootWash'),
        washFront = document.getElementById('bootWashFront'),
        washBack = document.getElementById('bootWashBack'),
        washFoam = document.getElementById('bootWashFoam');
    if (reduce) bootEl.classList.add('is-reduce');
    /* Timeline: 0–0.42 s reveal · 0.42–3.4 s liquid fills the logo · hold to 3.92 s · 3.92–5.07 s wave clears the splash */
    var T = { show: 420, fillEnd: 3400, holdEnd: 3920, end: 5070 };
    var BAND = 170;                                  // wash body height below its crest
    var t0 = info.t0, raf = 0, done = false, wipe = false, shown = false, leaveTimer = null;
    function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
    function smooth(v) { v = clamp01(v); return v * v * (3 - 2 * v); }
    /* Liquid inside the droplet (SVG viewBox 0 0 72 72, drop spans y 3–71). */
    function wavePath(level, amp, time, phase, sp, bottom) {
      var d = 'M7 ' + bottom + ' L7 ' + level.toFixed(2);
      for (var x = 9; x <= 65; x += 2) {
        var y = level + amp * Math.sin(x * 0.27 + time * 0.0024 * sp + phase) + amp * 0.36 * Math.sin(x * 0.56 - time * 0.0017 * sp + phase * 1.6 + 1.2);
        d += ' L' + x + ' ' + y.toFixed(2);
      }
      return d + ' L65 ' + bottom + ' Z';
    }
    function drawLiquid(p, time) {
      if (!fill) return;
      var level = 73 - p * 70.5;                     // bottom of the drop → above its tip
      var amp = 2.5 * Math.sin(Math.PI * clamp01(p * 0.94 + 0.02));
      fill.setAttribute('d', wavePath(level, amp, time, 0, 1, 76));
      if (back) back.setAttribute('d', wavePath(level, amp * 0.85, time, 2.1, -0.75, 76));
      if (bubbles) bubbles.classList.toggle('is-on', p > 0.4);
    }
    /* Rising wash wave in screen pixels: the same function drives the #boot clip edge, crest and foam. */
    function washY(x, lineY, time, amp, k1, k2, ph, sp) {
      var t = time * 0.001;
      return lineY + amp * Math.sin(x * k1 + t * 2.05 * sp + ph) + amp * 0.42 * Math.sin(x * k2 - t * 1.55 * sp + ph * 1.6 + 0.9);
    }
    function washBody(lineY, time, w, amp, k1, k2, ph, sp) {
      var bottom = lineY + BAND, d = 'M-24 ' + bottom.toFixed(1) + ' L-24 ' + washY(-24, lineY, time, amp, k1, k2, ph, sp).toFixed(2);
      for (var x = -6; x <= w + 24; x += 18) d += ' L' + x.toFixed(1) + ' ' + washY(x, lineY, time, amp, k1, k2, ph, sp).toFixed(2);
      return d + ' L' + (w + 24).toFixed(1) + ' ' + bottom.toFixed(1) + ' Z';
    }
    function washEdge(lineY, time, w) {
      var d = '';
      for (var i = 0; i <= 40; i++) {
        var x = w * i / 40;
        d += (i ? ' L' : 'M') + x.toFixed(1) + ' ' + washY(x, lineY, time, 12, 0.028, 0.071, 0, 1).toFixed(2);
      }
      return d;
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
      if (wipe || Date.now() - t0 < 450) return;
      finishBoot();
    }
    if (reduce) {
      /* Reduced motion: static full logo + wordmark, no liquid motion, no wave wash. */
      drawLiquid(1, 0);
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
      if (!shown) { shown = true; bootEl.classList.add('is-in'); }
      var pf = clamp01((dt - T.show) / (T.fillEnd - T.show));
      drawLiquid(smooth(pf), dt);
      if (dt >= T.holdEnd) {
        var w = window.innerWidth || html.clientWidth || 1440, h = window.innerHeight || html.clientHeight || 900;
        if (!wipe) {
          wipe = true;
          if (wash) { wash.setAttribute('viewBox', '0 0 ' + w + ' ' + h); wash.setAttribute('width', w); wash.setAttribute('height', h); }
        }
        var z = clamp01((dt - T.holdEnd) / (T.end - T.holdEnd));
        var lineY = (h + 24) - (h + 24 + BAND + 22) * smooth(z);     // enters at the bottom, exits above the top
        /* The splash stays visible above the wave line; below it the crest reveals the app under water. */
        var poly = 'polygon(0px 0px, ' + w + 'px 0px';
        for (var i = 40; i >= 0; i--) {
          var x = w * i / 40;
          poly += ', ' + x.toFixed(1) + 'px ' + washY(x, lineY, dt, 12, 0.028, 0.071, 0, 1).toFixed(2) + 'px';
        }
        bootEl.style.clipPath = poly + ')';
        bootEl.style.webkitClipPath = poly + ')';
        if (washFront) washFront.setAttribute('d', washBody(lineY, dt, w, 12, 0.028, 0.071, 0, 1));
        if (washBack) washBack.setAttribute('d', washBody(lineY, dt, w, 9, 0.036, 0.085, 2.4, -0.82));
        if (washFoam) washFoam.setAttribute('d', washEdge(lineY, dt, w));
        if (z >= 1) { finishBoot(); return; }
      }
      raf = requestAnimationFrame(tick);
    }
    /* Click, tap or press any key after the first beat to skip the intro (not once the wave is clearing). */
    window.addEventListener('keydown', onKey);
    bootEl.addEventListener('pointerdown', skip);
    raf = requestAnimationFrame(tick);
  }

  /* ================= settings sync ================= */
  function updateLoginCount() {
    var el = document.getElementById('loginStationCount'); if (el) el.textContent = D.devices.length;
    var c = document.getElementById('loginStationCopy');
    if (c) c.textContent = 'Hourly water-quality monitoring mapped across ' + D.devices.length + ' ' + (D.devices.length === 1 ? 'station' : 'stations') + ' along the Brantas river corridor in Kota Malang — pH, EC, TDS, dissolved oxygen, temperature and turbidity in one workspace.';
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
    enterNext = true; render();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { syncThumbs(); if (state.view === 'map') applyMapZoom(); }, syncThumbs);
    setInterval(updateUpdatedAgo, 20000);
    S.hydrate();
  }
  window.AT_APP = { start: start, refresh: render, toast: toast, syncThumbs: syncThumbs, view: function () { return state.view; }, stationRemoved: stationRemoved, states: openStates };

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

