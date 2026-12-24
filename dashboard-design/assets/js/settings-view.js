/*
 * Airtracking · Settings view (stations, WiFi profiles, live map, ESP credentials, access).
 *
 * Renders the Settings tab panel and handles its interactions. All writes go through
 * AT_SETTINGS (localStorage + role-checked PUT /api/settings) or AT_AUTH.admin
 * (Better Auth admin plugin) — this module only edits DOM and collects form values.
 */
(function () {
  'use strict';
  var D = window.AT_DATA, U = window.AT_UI, S = window.AT_SETTINGS, A = window.AT_AUTH;
  var V = window.AT_VIEWS;
  var esc = U.esc, ic = U.ic;
  var NET_LIMIT = 12;
  var PIN_OPTIONS = [['top', 'Top'], ['left', 'Left'], ['right', 'Right'], ['bottom', 'Bottom'], ['bottom-right', 'Bottom right'], ['bottom-left', 'Bottom left']];

  var ui = {
    tab: 'stations',
    addingStation: false, confirmStationDel: null,
    netEdit: null, netQuery: '', netShowAll: false, netReveal: {}, confirmNetDel: null,
    secretReveal: {}, tokReveal: {}, confirmTok: null,
    users: null, usersLoading: false, usersError: null, confirmUserDel: null
  };

  function toast(msg) { if (window.AT_APP && window.AT_APP.toast) window.AT_APP.toast(msg); }
  function rerender() { if (window.AT_APP && window.AT_APP.refresh) window.AT_APP.refresh(); }
  function canEdit() { return !S || S.canEdit(); }
  function canSecrets() { return !S || S.canSecrets(); }
  function role() { return A ? A.role : 'viewer'; }
  function dis() { return canEdit() ? '' : ' disabled'; }
  function roleLabel() { return (A && A.ROLE_INFO && A.ROLE_INFO[role()] && A.ROLE_INFO[role()].label) || role(); }

  /* ---------- small builders ---------- */
  function callout(icon, title, body, tone) {
    return '<div class="callout callout-' + (tone || 'info') + '">' + ic(icon) + '<div>' + (title ? '<strong>' + title + '</strong> ' : '') + body + '</div></div>';
  }
  function field(label, name, value, opts) {
    opts = opts || {};
    return '<label class="field' + (opts.span ? ' span-' + opts.span : '') + '"><span>' + esc(label) + '</span>' +
      '<input class="inp' + (opts.cls ? ' ' + opts.cls : '') + '" name="' + esc(name) + '"' + (opts.id ? ' id="' + esc(opts.id) + '"' : '') +
      (opts.type ? ' type="' + opts.type + '"' : '') + (opts.type === 'number' ? ' step="' + (opts.step || 'any') + '"' : '') +
      ' value="' + esc(value) + '" autocomplete="off" spellcheck="false"' + (opts.attrs ? ' ' + opts.attrs : '') + dis() + '></label>';
  }
  function selectField(label, name, value, options, opts) {
    opts = opts || {};
    return '<label class="field' + (opts.span ? ' span-' + opts.span : '') + '"><span>' + esc(label) + '</span>' +
      '<select class="inp" name="' + esc(name) + '"' + dis() + '>' + options.map(function (o) {
        return '<option value="' + esc(o[0]) + '"' + (o[0] === value ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
      }).join('') + '</select></label>';
  }
  function setErr(form, msg) {
    if (!form) return;
    var el = form.querySelector('.set-error');
    if (!el) return;
    if (msg) { el.textContent = msg; el.hidden = false; } else { el.textContent = ''; el.hidden = true; }
  }
  function errHTML() { return '<p class="set-error" role="alert" hidden></p>'; }
  function fmtZoom(z) { return (Math.round(z * 100) / 100).toFixed(2) + '×'; }
  function coordProblem(lat, lng) {
    var b = S.bounds;
    if (isNaN(lat) || lat < b.latMin || lat > b.latMax) return 'Latitude must be between ' + b.latMin.toFixed(3) + ' and ' + b.latMax.toFixed(3) + ' (Kota Malang imagery).';
    if (isNaN(lng) || lng < b.lngMin || lng > b.lngMax) return 'Longitude must be between ' + b.lngMin.toFixed(4) + ' and ' + b.lngMax.toFixed(4) + ' (Kota Malang imagery).';
    return '';
  }
  function inBounds(lat, lng) { return !coordProblem(lat, lng); }
  function secLabel(s) { return { wpa2: 'WPA2', wpa3: 'WPA3', open: 'Open' }[s] || 'WPA2'; }
  function stationName(id) { var d = D.deviceById(id); return d ? d.name : id; }

  /* =====================================================================
     Tabs
     ===================================================================== */
  function tabs() {
    var t = [['stations', 'Stations', 'radio'], ['networks', 'Networks', 'wifi'], ['map', 'Live map', 'map']];
    if (canSecrets()) t.push(['esp', 'ESP credentials', 'key']);
    if (role() === 'admin') t.push(['access', 'Access', 'shield']);
    return t;
  }
  function ensureTab() {
    var ids = tabs().map(function (t) { return t[0]; });
    if (ids.indexOf(ui.tab) < 0) ui.tab = 'stations';
  }
  function countFor(tab) {
    if (tab === 'stations') return D.devices.length;
    if (tab === 'networks') return S.get().networks.length;
    if (tab === 'esp') return D.devices.length;
    if (tab === 'access') return (ui.users && ui.users.length) || null;
    return null;
  }
  function tabsHTML() {
    return '<div class="set-tabs" role="tablist" aria-label="Settings sections">' + tabs().map(function (t) {
      var on = t[0] === ui.tab, n = countFor(t[0]);
      return '<button type="button" class="set-tab' + (on ? ' is-on' : '') + '" role="tab" id="setTab-' + t[0] + '" aria-selected="' + on + '" aria-controls="setPanel" tabindex="' + (on ? '0' : '-1') + '" data-set-tab="' + t[0] + '">' +
        ic(t[2]) + '<span>' + esc(t[1]) + '</span>' + (n != null ? '<i class="set-count">' + n + '</i>' : '') + '</button>';
    }).join('') + '</div>';
  }
  function syncPill() {
    var s = S.syncInfo();
    return '<div class="sync-pill tone-' + s.tone + '" id="setSync"><i></i><b>' + esc(s.label) + '</b><span>' + esc(s.sub) + '</span></div>';
  }
  function updateSync() {
    var host = document.getElementById('setSync'); if (!host) return;
    var s = S.syncInfo();
    host.className = 'sync-pill tone-' + s.tone;
    host.innerHTML = '<i></i><b>' + esc(s.label) + '</b><span>' + esc(s.sub) + '</span>';
  }
  function readonlyBanner() {
    if (canEdit()) return '';
    return callout('lock', 'Read-only role.', 'You are signed in as <strong>' + esc(roleLabel()) + '</strong>. You can browse every settings page, but only admins and operators can save changes or see ESP credentials.');
  }

  /* =====================================================================
     Stations
     ===================================================================== */
  function pinSelect(label, name, value) {
    return selectField(label, name, value, PIN_OPTIONS);
  }
  function stationCard(s) {
    var nets = S.stationNetworks(s.id);
    var tags = nets.length
      ? nets.map(function (n) { return '<span class="net-tag"><i class="nt-rank">#' + n.priority + '</i>' + esc(n.ssid) + '</span>'; }).join('')
      : '<span class="net-empty">' + ic('alert') + 'No WiFi profile assigned yet</span>';
    var netChips = S.get().networks.slice().sort(function (a, b) { return a.priority - b.priority; }).map(function (n) {
      var on = n.stations.indexOf(s.id) >= 0;
      return '<button type="button" class="pick-chip' + (on ? ' is-on' : '') + '" data-set-act="toggle-net" data-net="' + esc(n.id) + '" data-station="' + esc(s.id) + '" aria-pressed="' + on + '"' + dis() + '>' +
        (on ? ic('check') : '') + '<span class="nt-rank">#' + n.priority + '</span>' + esc(n.ssid) + '</button>';
    }).join('') || '<span class="muted small">No networks yet — add WiFi profiles in the Networks tab.</span>';
    var canDelete = canEdit() && S.get().stations.length > 1;
    var confirm = ui.confirmStationDel === s.id
      ? '<div class="confirm-bar">' + ic('alert') + '<span>Delete <strong>' + esc(s.name) + '</strong> (' + esc(s.id) + ')? Its readings, alerts and network assignments are removed from every view.</span><button type="button" class="btn btn-danger btn-sm" data-set-act="station-del-confirm" data-id="' + esc(s.id) + '">' + ic('trash') + 'Delete station</button><button type="button" class="btn btn-ghost btn-sm" data-set-act="station-del-cancel">Cancel</button></div>'
      : '';
    return '<article class="card st-card" data-station-card="' + esc(s.id) + '">' +
      '<div class="stc-head">' +
        '<div class="stc-idwrap"><span class="stc-id">' + esc(s.id) + '</span><div><h3>' + esc(s.name) + '</h3><p>' + esc(s.loc || '—') + ' · ' + esc(s.kind || 'Station') + ' · ' + esc(s.place || 'Kota Malang') + '</p></div></div>' +
        '<div class="stc-tools"><span class="pill pill-ok"><span class="pill-sym" aria-hidden="true">●</span>Reporting</span>' +
          (canEdit() ? '<button type="button" class="btn-icon is-danger" data-set-act="station-del" data-id="' + esc(s.id) + '" aria-label="Delete station ' + esc(s.name) + '" title="Delete station"' + (canDelete ? '' : ' disabled') + '>' + ic('trash') + '</button>' : '') +
        '</div>' +
      '</div>' +
      confirm +
      '<div class="stc-nets"><span class="stc-nets-label">' + ic('wifi') + 'WiFi failover order</span><div class="stc-net-tags">' + tags + '</div></div>' +
      '<div class="stc-assign"><span class="stc-nets-label">' + ic('sliders') + 'Assign to network</span><div class="pick-chips">' + netChips + '</div></div>' +
      '<form class="set-form" data-set-form="station" data-id="' + esc(s.id) + '" novalidate>' +
        '<div class="form-grid cols-4">' +
          field('Station name', 'name', s.name, { span: 2, attrs: 'maxlength="100" required' }) +
          field('Location code', 'loc', s.loc, { attrs: 'maxlength="32" required' }) +
          field('Station type', 'kind', s.kind, { attrs: 'maxlength="60" required' }) +
          field('Area / city', 'place', s.place, { span: 2, attrs: 'maxlength="60"' }) +
          field('Latitude', 'lat', Number(s.lat).toFixed(6), { type: 'number', step: '0.000001', cls: 'mono', attrs: 'inputmode="decimal" required' }) +
          field('Longitude', 'lng', Number(s.lng).toFixed(6), { type: 'number', step: '0.000001', cls: 'mono', attrs: 'inputmode="decimal" required' }) +
          pinSelect('Label side · landscape', 'pinW', s.pinW) +
          pinSelect('Label side · portrait', 'pinT', s.pinT) +
          errHTML() +
          (canEdit() ? '<div class="form-actions span-all"><button type="submit" class="btn btn-primary btn-sm">' + ic('check') + '<span>Save station</span></button><span class="form-note">Changes update every dashboard view instantly.</span></div>' : '') +
        '</div>' +
      '</form>' +
    '</article>';
  }
  function stationAddForm() {
    var id = S.nextStationId(), pt = D.suggestPoint(S.get().stations.length + 1);
    return '<form class="card st-add-form set-form" data-set-form="station-new" novalidate>' +
      '<div class="set-card-head"><div><span class="card-kicker">' + ic('plus') + 'New station</span><h2 class="card-title">Add monitoring station</h2>' +
        '<p class="set-desc">Station ID <code>' + esc(id) + '</code> is assigned automatically. The station starts offline with its own map pin, ingest key and ESP32 config — readings appear once a device uploads.</p></div>' +
        '<button type="button" class="btn btn-ghost btn-sm" data-set-act="station-add-cancel">' + ic('close') + 'Cancel</button></div>' +
      '<div class="form-grid cols-4">' +
        field('Station name', 'name', '', { span: 2, attrs: 'maxlength="100" required placeholder="e.g. Kolam Retensi"' }) +
        field('Location code', 'loc', 'LOK-' + (String(S.get().stations.length + 1).length < 2 ? '0' : '') + (S.get().stations.length + 1), { attrs: 'maxlength="32" required' }) +
        field('Station type', 'kind', 'Monitoring station', { attrs: 'maxlength="60" required' }) +
        field('Area / city', 'place', 'Kota Malang', { span: 2, attrs: 'maxlength="60"' }) +
        field('Latitude', 'lat', pt.lat.toFixed(6), { type: 'number', step: '0.000001', cls: 'mono', attrs: 'inputmode="decimal" required' }) +
        field('Longitude', 'lng', pt.lng.toFixed(6), { type: 'number', step: '0.000001', cls: 'mono', attrs: 'inputmode="decimal" required' }) +
        pinSelect('Label side · landscape', 'pinW', 'top') +
        pinSelect('Label side · portrait', 'pinT', 'top') +
        errHTML() +
        '<div class="form-actions span-all"><button type="submit" class="btn btn-primary btn-sm" id="stationAddSubmit">' + ic('plus') + '<span>Add station</span></button><span class="form-note">The new station gets its own map pin, ingest key and ESP32 JSON config.</span></div>' +
      '</div>' +
    '</form>';
  }
  function stationsTab() {
    var list = S.get().stations;
    return callout('info', 'Station identity & placement.', 'Add stations, rename them and tune label placement or coordinates here. Each station keeps a fixed ID so history, alerts and ingest keep matching; new stations get the next free <code>AIR-XX</code> ID, live map pin, ingest key and ESP32 config.') +
      '<div class="set-card-head st-list-head"><div><span class="card-kicker">' + ic('radio') + 'Stations</span><h2 class="card-title">' + list.length + (list.length === 1 ? ' station' : ' stations') + ' <span class="muted">· 1–50 supported</span></h2></div>' +
        (canEdit() && !ui.addingStation ? '<button type="button" class="btn btn-primary btn-sm" data-set-act="station-add">' + ic('plus') + 'Add station</button>' : '') +
      '</div>' +
      (ui.addingStation && canEdit() ? stationAddForm() : '') +
      '<div class="station-cards">' + list.map(function (s) { var d = D.deviceById(s.id); return stationCard(d ? S.station(s.id) : s); }).join('') + '</div>';
  }

  /* =====================================================================
     Networks
     ===================================================================== */
  function netForm(n) {
    var isNew = !n;
    var v = n || { ssid: '', password: '', security: 'wpa2', band: '2.4 GHz', hidden: false, stations: [], note: '' };
    var stationPicks = S.get().stations.map(function (st) {
      var on = v.stations.indexOf(st.id) >= 0;
      return '<label class="pick-chip' + (on ? ' is-on' : '') + '"><input type="checkbox" name="stations" value="' + esc(st.id) + '"' + (on ? ' checked' : '') + '><span class="sn-dot sev-off"></span>' + esc(st.name) + ' <i class="nt-rank">' + esc(st.id) + '</i></label>';
    }).join('');
    return '<form class="net-form" data-set-form="network" data-id="' + esc(isNew ? '' : v.id) + '" novalidate>' +
      '<div class="net-form-head"><h3>' + (isNew ? 'Add WiFi profile' : 'Edit WiFi profile') + '</h3><button type="button" class="btn btn-ghost btn-sm" data-set-act="net-cancel">' + ic('close') + 'Cancel</button></div>' +
      '<div class="form-grid cols-4">' +
        field('SSID (network name)', 'ssid', v.ssid, { span: 2, id: 'netSsidInput', attrs: 'maxlength="64" required', cls: 'mono' }) +
        selectField('Security', 'security', v.security, [['wpa2', 'WPA2-PSK'], ['wpa3', 'WPA3-SAE'], ['open', 'Open (no password)']]) +
        selectField('Band', 'band', v.band, [['2.4 GHz', '2.4 GHz (ESP32)'], ['5 GHz', '5 GHz (not ESP32)'], ['auto', 'Auto']]) +
        field('Password', 'password', v.password, { span: 2, type: 'text', cls: 'mono', attrs: 'maxlength="128" placeholder="At least 8 characters" autocomplete="new-password"' }) +
        field('Note', 'note', v.note, { span: 2, attrs: 'maxlength="200" placeholder="e.g. lab backbone, backup during class hours"' }) +
        '<div class="field span-all"><span>Stations that may use this network</span><div class="pick-chips">' + stationPicks + '</div></div>' +
        '<label class="switch span-all"><input type="checkbox" name="hidden"' + (v.hidden ? ' checked' : '') + '><span class="switch-tr"></span><span class="switch-txt">Hidden SSID (network does not broadcast its name)</span></label>' +
        errHTML() +
        '<div class="form-actions span-all"><button type="submit" class="btn btn-primary btn-sm">' + ic('check') + '<span>' + (isNew ? 'Add network' : 'Save network') + '</span></button><span class="form-note">ESP32 radios are 2.4 GHz only — 5 GHz profiles are kept for documentation but cannot be joined by the station.</span></div>' +
      '</div>' +
    '</form>';
  }
  function netRow(n, idx) {
    var over = idx >= NET_LIMIT;
    var search = [n.ssid, n.security, n.band, n.note].concat(n.stations.map(function (id) { return id + ' ' + stationName(id); })).join(' ').toLowerCase();
    var tags = '<span class="net-tag-sm ' + (n.security === 'open' ? 'is-open' : 'is-wpa') + '">' + secLabel(n.security) + '</span>' +
      '<span class="net-tag-sm">' + esc(n.band) + '</span>' +
      (n.hidden ? '<span class="net-tag-sm is-hidden">Hidden SSID</span>' : '');
    var pw;
    if (n.security === 'open') pw = '<span class="net-pass muted">Open network — no password needed</span>';
    else if (!canSecrets()) pw = '<span class="net-pass muted">•••••••• <small>hidden for your role</small></span>';
    else if (ui.netReveal[n.id]) pw = '<span class="net-pass"><span class="mono">' + esc(n.password || '—') + '</span><button type="button" class="link" data-set-act="net-pw" data-id="' + esc(n.id) + '">' + ic('eye-off') + 'Hide</button></span>';
    else pw = '<span class="net-pass"><span class="mono">' + (n.password ? '••••••••' : '—') + '</span><button type="button" class="link" data-set-act="net-pw" data-id="' + esc(n.id) + '">' + ic('eye') + 'Reveal</button></span>';
    var assigned = n.stations.length
      ? n.stations.map(function (id) { return '<span class="asg"><span class="sn-dot sev-ok"></span>' + esc(stationName(id)) + '</span>'; }).join('')
      : '<span class="net-none">No stations assigned</span>';
    var confirm = ui.confirmNetDel === n.id
      ? '<div class="confirm-bar">' + ic('alert') + '<span>Delete <strong>' + esc(n.ssid) + '</strong>? Stations fall back to their next assigned network.</span><button type="button" class="btn btn-danger btn-sm" data-set-act="net-del-confirm" data-id="' + esc(n.id) + '">' + ic('trash') + 'Delete</button><button type="button" class="btn btn-ghost btn-sm" data-set-act="net-cancel-del">Cancel</button></div>'
      : '';
    return '<div class="net-row" data-net-row data-search="' + esc(search) + '"' + (over && !ui.netShowAll && !(ui.netQuery || '').trim() ? ' hidden' : '') + '>' +
      '<div class="net-rank">' +
        (canEdit() ? '<button type="button" class="btn-icon" data-set-act="net-up" data-id="' + esc(n.id) + '" aria-label="Raise priority of ' + esc(n.ssid) + '" title="Raise priority"' + (idx === 0 ? ' disabled' : '') + '>' + ic('chevron-up') + '</button>' : '') +
        '<span class="net-prio" title="Failover priority">#' + n.priority + '</span>' +
        (canEdit() ? '<button type="button" class="btn-icon" data-set-act="net-down" data-id="' + esc(n.id) + '" aria-label="Lower priority of ' + esc(n.ssid) + '" title="Lower priority"' + (idx === S.get().networks.length - 1 ? ' disabled' : '') + '>' + ic('chevron-down') + '</button>' : '') +
      '</div>' +
      '<div class="net-main">' +
        '<div class="net-head"><span class="net-ssid">' + esc(n.ssid) + '</span><span class="net-tags">' + tags + '</span></div>' +
        pw +
        '<div class="net-meta"><span class="net-meta-label">' + ic('radio') + 'Assigned to</span>' + assigned + '</div>' +
        (n.note ? '<p class="net-note">' + esc(n.note) + '</p>' : '') +
        confirm +
      '</div>' +
      (canEdit() ? '<div class="net-actions">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-set-act="net-edit" data-id="' + esc(n.id) + '">Edit</button>' +
        '<button type="button" class="btn-icon is-danger" data-set-act="net-del" data-id="' + esc(n.id) + '" aria-label="Delete ' + esc(n.ssid) + '" title="Delete network">' + ic('trash') + '</button>' +
      '</div>' : '') +
    '</div>';
  }
  function networksTab() {
    var s = S.get(), list = s.networks;
    var covered = s.stations.filter(function (st) { return S.stationNetworks(st.id).length > 0; }).length;
    var stepCards = [
      ['Add every WiFi profile once', 'Record SSID, security (WPA2 / WPA3 / Open), band, hidden-SSID flag and password. Profiles live in shared settings, readable only by admins and operators.'],
      ['Assign profiles per station and order them', 'Tick the stations that can see a network, then raise or lower its priority. Each station gets its own ordered failover list.'],
      ['The ESP32 walks its list in order', 'The station joins its highest-priority reachable network, remembers the last working one, and buffers readings on the microSD card while offline.']
    ].map(function (x, i) {
      return '<div class="how-step"><span class="how-num">' + (i + 1) + '</span><div><h4>' + x[0] + '</h4><p>' + x[1] + '</p></div></div>';
    }).join('');
    var editing = ui.netEdit === 'new' ? netForm(null) : (ui.netEdit ? (function () { var n = S.network(ui.netEdit); return n ? netForm(n) : ''; })() : '');
    return '<div class="card how-card">' +
        '<div class="set-card-head"><div><span class="card-kicker">' + ic('wifi') + 'Many networks, one station</span><h2 class="card-title">How multi-network failover works</h2>' +
          '<p class="set-desc">When one station can reach several WiFi networks, you do not need to re-flash it every time a hotspot drops. Keep every profile here, assign it to the stations that can see it, and let priority decide the order.</p></div></div>' +
        '<div class="how-steps">' + stepCards + '</div>' +
        callout('alert', 'Firmware honesty:', 'the bundled ESP32 firmware stores a single SSID in NVS (<code>cfg.ssid</code> / <code>cfg.pass</code>) and retries it before opening its own access point. This profile library is ready for a <code>WiFiMulti</code> build that reads the ordered list — until that firmware is flashed, assign one network per station or update the firmware first.', 'warn') +
      '</div>' +
      '<div class="card net-card">' +
        '<div class="set-card-head"><div><span class="card-kicker">' + ic('wifi') + 'WiFi profile library</span><h2 class="card-title">Networks <span class="muted">· ' + list.length + (list.length === 1 ? ' profile' : ' profiles') + '</span></h2>' +
          '<p class="set-desc">' + covered + ' of ' + s.stations.length + ' stations have at least one network. Search, assign and reorder as the list grows.</p></div>' +
          (canEdit() ? '<button type="button" class="btn btn-primary btn-sm" data-set-act="net-add">' + ic('plus') + 'Add network</button>' : '') +
        '</div>' +
        editing +
        '<div class="net-tools">' +
          '<label class="set-search">' + ic('search') + '<input type="search" data-set-filter="net" value="' + esc(ui.netQuery) + '" placeholder="Search SSID, note, band or station…" aria-label="Search networks" autocomplete="off"></label>' +
          '<span class="net-count" id="netCount">' + list.length + (list.length === 1 ? ' network' : ' networks') + '</span>' +
        '</div>' +
        '<div class="net-list" id="netList">' + (list.length ? list.map(netRow).join('') : '') + '</div>' +
        '<div class="sheet-empty" id="netEmpty"' + (list.length ? ' hidden' : '') + '>' + U.emptyState('search', { compact: true, eyebrow: 'No results', title: 'No networks match that search.' + (canEdit() ? ' Try another term or add a new profile.' : ''), body: '' }) + '</div>' +
        '<div class="net-more-wrap"><button type="button" class="btn btn-ghost btn-sm" id="netMore" data-set-act="net-more"' + (list.length <= NET_LIMIT || (ui.netQuery || '').trim() ? ' hidden' : '') + '>' + (ui.netShowAll ? 'Show fewer' : 'Show all ' + list.length + ' networks') + '</button></div>' +
        '<p class="note">Saved per workspace. Passwords are only returned to admins and operators by the auth server; viewers always see them masked. For firmware that keeps a single SSID, use the top-priority network assigned to each station.</p>' +
      '</div>';
  }
  function applyNetFilter() {
    var listEl = document.getElementById('netList'); if (!listEl) return;
    var q = (ui.netQuery || '').trim().toLowerCase();
    var rows = listEl.querySelectorAll('[data-net-row]');
    var matches = 0, shown = 0;
    Array.prototype.forEach.call(rows, function (r) {
      var ok = !q || (r.dataset.search || '').indexOf(q) >= 0;
      if (!ok) { r.hidden = true; return; }
      matches += 1;
      var overLimit = matches > NET_LIMIT;
      if (!q && !ui.netShowAll && overLimit) { r.hidden = true; return; }
      r.hidden = false; shown += 1;
    });
    var count = document.getElementById('netCount');
    if (count) count.textContent = q ? (matches + (matches === 1 ? ' match' : ' matches')) : (matches + (matches === 1 ? ' network' : ' networks')) + (shown < matches ? ' · showing ' + shown : '');
    var empty = document.getElementById('netEmpty');
    if (empty) empty.hidden = matches > 0;
    var more = document.getElementById('netMore');
    if (more) {
      more.hidden = !!q || matches <= NET_LIMIT;
      more.textContent = ui.netShowAll ? 'Show fewer' : 'Show all ' + matches + ' networks';
    }
  }

  /* =====================================================================
     Live map
     ===================================================================== */
  function mapTab() {
    var m = S.get().map, b = S.bounds, stations = S.get().stations;
    var coordRows = stations.map(function (s) {
      var ok = inBounds(s.lat, s.lng);
      return '<div class="coord-row" data-coord-row="' + esc(s.id) + '">' +
        '<div class="coord-st"><b>' + esc(s.name) + '</b><small class="coord-id">' + esc(s.id) + '</small></div>' +
        '<label class="coord-f"><span>Latitude</span><input class="inp inp-sm mono" type="number" step="0.000001" inputmode="decimal" name="lat-' + esc(s.id) + '" data-coord="lat" data-station="' + esc(s.id) + '" value="' + Number(s.lat).toFixed(6) + '" aria-label="Latitude for ' + esc(s.name) + '"' + dis() + '></label>' +
        '<label class="coord-f"><span>Longitude</span><input class="inp inp-sm mono" type="number" step="0.000001" inputmode="decimal" name="lng-' + esc(s.id) + '" data-coord="lng" data-station="' + esc(s.id) + '" value="' + Number(s.lng).toFixed(6) + '" aria-label="Longitude for ' + esc(s.name) + '"' + dis() + '></label>' +
        '<div class="coord-s"><span class="coord-state ' + (ok ? 'is-ok' : 'is-crit') + '" data-coord-state>' + (ok ? ic('check') + 'Inside bounds' : ic('alert') + 'Outside bounds') + '</span></div>' +
      '</div>';
    }).join('');
    return '<div class="map-grid">' +
      '<div class="card map-defaults-card">' +
        '<div class="set-card-head"><div><span class="card-kicker">' + ic('map') + 'Live map</span><h2 class="card-title">Map defaults</h2>' +
          '<p class="set-desc">What every signed-in user sees when they open the Live map. Each person can still switch layer and zoom while viewing.</p></div></div>' +
        '<form class="set-form" data-set-form="map" novalidate>' +
          '<div class="field"><span>Default layer</span>' +
            '<div class="set-seg set-layer" role="group" aria-label="Default map layer">' +
              '<span class="seg-thumb" aria-hidden="true"></span>' +
              '<button type="button" class="seg-btn' + (m.layer === 'satellite' ? ' is-on' : '') + '" data-set-act="pick-layer" data-layer="satellite" aria-pressed="' + (m.layer === 'satellite') + '"' + dis() + '>Satellite</button>' +
              '<button type="button" class="seg-btn' + (m.layer === 'street' ? ' is-on' : '') + '" data-set-act="pick-layer" data-layer="street" aria-pressed="' + (m.layer === 'street') + '"' + dis() + '>Street map</button>' +
            '</div><input type="hidden" name="layer" value="' + m.layer + '">' +
          '</div>' +
          '<label class="field"><span>Default zoom</span>' +
            '<div class="slider-row"><input type="range" class="range" name="zoom" min="1" max="1.6" step="0.05" value="' + m.zoom + '" data-set-range="mapZoom" aria-label="Default zoom"' + dis() + '><output class="slider-val" id="mapZoomOut" for="mapZoom">' + fmtZoom(m.zoom) + '</output></div>' +
            '<small class="field-hint">1.00× fits the whole Kota Malang imagery; up to 1.60× for a closer look at the stations.</small>' +
          '</label>' +
          '<label class="switch"><input type="checkbox" name="labels"' + (m.labels ? ' checked' : '') + dis() + '><span class="switch-tr"></span><span class="switch-txt">Show station name labels on map pins</span></label>' +
          errHTML() +
          (canEdit() ? '<div class="form-actions"><button type="submit" class="btn btn-primary btn-sm">' + ic('check') + '<span>Save map defaults</span></button><span class="form-note">Applied the next time the Live map opens.</span></div>' : '') +
        '</form>' +
        '<p class="note">Changing the default layer here updates the layer used by the Live map for everyone using these shared settings.</p>' +
      '</div>' +
      '<div class="card map-coords-card">' +
        '<div class="set-card-head"><div><span class="card-kicker">' + ic('crosshair') + 'Coordinate points</span><h2 class="card-title">Station positions</h2>' +
          '<p class="set-desc">The exact six-decimal latitude and longitude used to place each pin on the Live map. Edits here are the same values shown on the Stations tab.</p></div>' +
          '<a class="btn btn-ghost btn-sm" href="#/map" data-go="map">' + ic('external') + 'Open map</a>' +
        '</div>' +
        '<div class="coord-legend"><span><b>Latitude</b> ' + b.latMin.toFixed(3) + ' … ' + b.latMax.toFixed(3) + '</span><span><b>Longitude</b> ' + b.lngMin.toFixed(4) + ' … ' + b.lngMax.toFixed(4) + '</span></div>' +
        '<p class="note">Survey points use six decimals (about 0.1 m) so each pin sits exactly on its recorded river location.</p>' +
        '<form class="set-form" data-set-form="map-coords" novalidate>' +
          '<div class="coord-grid">' +
            '<div class="coord-head" aria-hidden="true"><span>Station</span><span>Latitude</span><span>Longitude</span><span>Status</span></div>' +
            coordRows +
          '</div>' +
          errHTML() +
          '<div class="form-actions">' +
            (canEdit() ? '<button type="submit" class="btn btn-primary btn-sm">' + ic('check') + '<span>Save coordinates</span></button>' +
              '<button type="button" class="btn btn-ghost btn-sm" data-set-act="map-reset-coords">' + ic('refresh') + 'Reset to default points</button>' : '') +
            '<span class="form-note">Points outside the Kota Malang imagery bounds are rejected so pins never land off the map.</span>' +
          '</div>' +
        '</form>' +
      '</div>' +
    '</div>';
  }

  /* =====================================================================
     ESP credentials
     ===================================================================== */
  function cfgFor(s) {
    var e = S.get().esp;
    return JSON.stringify({
      device_id: s.id, loc: s.loc, proto: e.protocol, server: e.server, interval_s: e.interval, topic: e.mqttTopic.replace(/%s/g, s.id)
    }, null, 2);
  }
  function tokCard(s) {
    var tok = s.token || '';
    var revealed = !!ui.tokReveal[s.id];
    var masked = tok ? tok.slice(0, 4) + '••••••••••••••••' + tok.slice(-4) : '—';
    var shown = revealed ? (tok || '—') : masked;
    var confirm = ui.confirmTok === s.id
      ? '<div class="confirm-bar">' + ic('alert') + '<span>Rotate key for <strong>' + esc(s.id) + '</strong>? The previous key stops working in this workspace immediately.</span><button type="button" class="btn btn-danger btn-sm" data-set-act="tok-rotate-confirm" data-id="' + esc(s.id) + '">' + ic('refresh') + 'Rotate key</button><button type="button" class="btn btn-ghost btn-sm" data-set-act="tok-cancel">Cancel</button></div>'
      : '';
    return '<article class="tok-card" data-tok-card="' + esc(s.id) + '">' +
      '<div class="tok-head"><div class="tok-title"><span class="stc-id">' + esc(s.id) + '</span><b>' + esc(s.name) + '</b></div><span class="tok-stamp">' + (s.tokenRotatedAt ? 'Rotated ' + esc(D.fmtShortWhen(s.tokenRotatedAt)) : 'Initial key') + '</span></div>' +
      '<div class="tok-label">Ingest key <span>sent as <code>key</code> with <code>id</code></span></div>' +
      '<div class="tok-val mono' + (revealed ? '' : ' is-masked') + '" data-tok-val="' + esc(s.id) + '">' + esc(shown) + '</div>' +
      '<div class="tok-actions">' +
        (canSecrets() ? '<button type="button" class="btn btn-ghost btn-sm" data-set-act="tok-reveal" data-id="' + esc(s.id) + '">' + ic(revealed ? 'eye-off' : 'eye') + (revealed ? 'Hide' : 'Reveal') + '</button>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-set-act="tok-copy" data-id="' + esc(s.id) + '"' + (tok ? '' : ' disabled') + '>' + ic('copy') + 'Copy key</button>' : '') +
        (S.canRotate() ? '<button type="button" class="btn btn-ghost btn-sm" data-set-act="tok-rotate" data-id="' + esc(s.id) + '">' + ic('refresh') + 'Rotate</button>' : '') +
      '</div>' +
      confirm +
      '<div class="tok-cfg"><div class="tok-cfg-head"><span>Firmware JSON <small>· no key inside</small></span><button type="button" class="btn btn-ghost btn-sm" data-set-act="cfg-copy" data-id="' + esc(s.id) + '">' + ic('copy') + 'Copy JSON</button></div>' +
        '<pre class="snippet" data-cfg="' + esc(s.id) + '">' + esc(cfgFor(s)) + '</pre></div>' +
    '</article>';
  }
  function espTab() {
    if (!canSecrets()) return '<div class="card es-wrap">' + U.emptyState('locked', { cls: 'is-card', eyebrow: 'No permission', title: 'Credentials are admin-only', body: 'Your role can read dashboards and settings, but ESP keys and firmware JSON stay hidden.', cta: '' }) + '</div>';
    var e = S.get().esp, stations = S.get().stations;
    return '<div class="esp-grid">' +
        '<div class="card">' +
          '<div class="set-card-head"><div><span class="card-kicker">' + ic('chip') + 'ESP32 ingest</span><h2 class="card-title">Endpoint &amp; cadence</h2>' +
            '<p class="set-desc">The server address, protocol and upload interval written into each station’s firmware configuration.</p></div></div>' +
          '<form class="set-form" data-set-form="esp" novalidate>' +
            '<div class="form-grid cols-4">' +
              field('Server URL / host', 'server', e.server, { span: 2, attrs: 'maxlength="300" placeholder="https://your-server.example/api/ingest"', cls: 'mono' }) +
              selectField('Protocol', 'protocol', e.protocol, [['http', 'HTTP POST'], ['mqtt', 'MQTT publish']]) +
              field('Interval (s)', 'interval', e.interval, { type: 'number', step: '1', cls: 'mono', attrs: 'min="60" max="86400" inputmode="numeric"' }) +
              field('MQTT topic pattern', 'mqttTopic', e.mqttTopic, { span: 2, cls: 'mono', attrs: 'maxlength="120" placeholder="airtracking/%s/data"' }) +
              '<p class="field-hint span-2">Firmware accepts 60–86400 seconds and defaults to 900. <code>%s</code> is replaced with the station ID, e.g. <code>' + esc(e.mqttTopic.replace(/%s/g, 'AIR-01')) + '</code>.</p>' +
              errHTML() +
              '<div class="form-actions span-all"><button type="submit" class="btn btn-primary btn-sm">' + ic('check') + '<span>Save endpoint</span></button><span class="form-note">Saving refreshes every firmware JSON snippet below.</span></div>' +
            '</div>' +
          '</form>' +
        '</div>' +
        '<div class="card esp-notes">' +
          callout('key', 'One key per station.', 'The station posts JSON <code>{ id, key, loc, ts, ph, ec, tds, do, temp, turb }</code> to <code>/api/ingest</code>. In the Laravel app only the SHA-256 hash of the key is stored, and the plain key is shown once at creation or rotation. Here the key is kept in the shared settings document, readable only by admins and operators.', 'info') +
          callout('alert', 'Keep both sides in sync.', 'Rotating a key here updates this workspace’s settings copy only. If the Laravel ingest API validates the same station, rotate or update the device hash there too (or re-flash the station with the new key) so uploads keep working.', 'warn') +
          '<p class="note">The generated firmware JSON deliberately leaves out the WiFi password and the ingest key — the same shape as the Laravel admin WiFi export. Paste the key from above into the station config separately.</p>' +
        '</div>' +
      '</div>' +
      '<div class="card tok-card-wrap">' +
        '<div class="set-card-head"><div><span class="card-kicker">' + ic('key') + 'Station credentials</span><h2 class="card-title">Keys &amp; firmware config <span class="muted">· ' + stations.length + ' stations</span></h2>' +
          '<p class="set-desc">Reveal or copy a key into the station firmware, or rotate it when a device is redeployed. Keys are masked until revealed.</p></div></div>' +
        '<div class="tok-grid">' + stations.map(tokCard).join('') + '</div>' +
      '</div>';
  }

  /* =====================================================================
     Access (Better Auth admin)
     ===================================================================== */
  function isAccessActive() {
    if (ui.tab !== 'access') return false;
    var view = document.querySelector('.view-settings');
    return !!view && /^#\/?settings/.test(location.hash || '');
  }
  function loadUsers(force) {
    if (!S.canAccess() || ui.usersLoading) return;
    if (ui.users && !force) return;
    ui.usersLoading = true; ui.usersError = null;
    if (isAccessActive()) rerender();
    A.admin.listUsers({ limit: 100, sortBy: 'createdAt', sortDirection: 'asc' }).then(function (res) {
      ui.users = (res && res.users) || [];
    }).catch(function (err) {
      ui.usersError = (err && err.message) || 'Could not load users.';
    }).then(function () {
      ui.usersLoading = false;
      if (isAccessActive()) rerender();
    });
  }
  function ensureAccessLoaded() {
    if (ui.tab !== 'access' || !S.canAccess()) return;
    if (ui.users === null && !ui.usersLoading && !ui.usersError) loadUsers(false);
  }
  function userRow(u) {
    var me = A.user || {};
    var self = u.id === me.id;
    var r = Array.isArray(u.role) ? u.role[0] : (u.role || 'viewer');
    var banned = !!u.banned;
    var busy = ui.userBusy === u.id;
    return '<div class="user-row' + (self ? ' is-self' : '') + '" data-user-row="' + esc(u.id) + '">' +
      '<span class="u-avatar">' + esc(A.initials(u.name)) + '</span>' +
      '<span class="u-info"><b>' + esc(u.name) + (self ? ' <i class="u-you">you</i>' : '') + '</b><small>' + esc(u.email) + '</small></span>' +
      (banned ? '<span class="u-flag is-banned">Banned</span>' : '') +
      '<select class="inp u-role" data-set-act="user-role" data-id="' + esc(u.id) + '" aria-label="Role for ' + esc(u.email) + '"' + (self || busy ? ' disabled' : '') + '>' +
        A.ROLE_NAMES.map(function (rn) { return '<option value="' + rn + '"' + (rn === r ? ' selected' : '') + '>' + esc(A.ROLE_INFO[rn].label) + '</option>'; }).join('') +
      '</select>' +
      (self ? '' : '<span class="u-actions">' +
        (banned
          ? '<button type="button" class="btn btn-ghost btn-sm" data-set-act="user-unban" data-id="' + esc(u.id) + '"' + (busy ? ' disabled' : '') + '>' + ic('check') + 'Unban</button>'
          : '<button type="button" class="btn btn-ghost btn-sm" data-set-act="user-ban" data-id="' + esc(u.id) + '"' + (busy ? ' disabled' : '') + '>' + ic('lock') + 'Ban</button>') +
        (ui.confirmUserDel === u.id
          ? '<button type="button" class="btn btn-danger btn-sm" data-set-act="user-del-confirm" data-id="' + esc(u.id) + '"' + (busy ? ' disabled' : '') + '>' + ic('trash') + 'Confirm delete</button><button type="button" class="btn btn-ghost btn-sm" data-set-act="user-cancel">Cancel</button>'
          : '<button type="button" class="btn-icon is-danger" data-set-act="user-del" data-id="' + esc(u.id) + '" aria-label="Delete ' + esc(u.email) + '" title="Delete user"' + (busy ? ' disabled' : '') + '>' + ic('trash') + '</button>') +
      '</span>') +
    '</div>';
  }
  function matrixHTML() {
    var rows = [
      ['View dashboards, alerts & live map', function () { return true; }],
      ['Read workspace settings', function (r) { return A.can('settings', 'read', r); }],
      ['Edit stations, networks & map', function (r) { return A.can('settings', 'update', r); }],
      ['Read ESP credentials', function (r) { return A.can('credential', 'read', r); }],
      ['Rotate ESP credentials', function (r) { return A.can('credential', 'rotate', r); }],
      ['Manage users & roles', function (r) { return r === 'admin'; }]
    ];
    return '<div class="table-scroll"><table class="matrix"><thead><tr><th>Capability</th>' + A.ROLE_NAMES.map(function (r) {
      return '<th><span class="role-chip role-' + r + '">' + esc(A.ROLE_INFO[r].label) + '</span></th>';
    }).join('') + '</tr></thead><tbody>' + rows.map(function (row) {
      return '<tr><td>' + row[0] + '</td>' + A.ROLE_NAMES.map(function (r) {
        var ok = row[1](r);
        return '<td>' + (ok ? '<span class="yes" aria-label="Allowed">' + ic('check') + '</span>' : '<span class="no" aria-label="Not allowed">—</span>') + '</td>';
      }).join('') + '</tr>';
    }).join('') + '</tbody></table></div>';
  }
  function accessOffline() {
    return '<div class="card access-offline">' +
      '<div class="set-card-head"><div><span class="card-kicker">' + ic('shield') + 'Access · Better Auth</span><h2 class="card-title">Users &amp; roles</h2>' +
        '<p class="set-desc">User management is handled by the Better Auth admin plugin on the auth server. This browser is not connected to the auth server, so accounts cannot be managed here yet.</p></div></div>' +
      callout('info', 'Connect the auth server.', 'Start it with <code>cd server &amp;&amp; npm start</code> and open <code>http://localhost:3000</code>. Sign in as an admin, then come back here to create users, change roles, ban or remove accounts.', 'info') +
      '<div class="access-offline-actions"><button type="button" class="btn btn-primary btn-sm" data-set-act="access-retry">' + ic('refresh') + 'Retry connection</button><span class="form-note">Reloads the page and re-checks the auth server.</span></div>' +
      '<div class="access-offline-preview"><h3>Planned roles</h3>' + matrixHTML() + '</div>' +
    '</div>';
  }
  function accessTab() {
    if (A.mode === 'server' && !A.can('access', 'manage')) {
      return '<div class="card es-wrap">' + U.emptyState('locked', { cls: 'is-card', eyebrow: 'No permission', title: 'Admin access needed', body: 'Signed in as <b>' + esc(roleLabel()) + '</b>. Ask an admin if you need to manage users, roles or sessions.', cta: '' }) + '</div>';
    }
    if (!S.canAccess()) return accessOffline();
    var me = A.user || {};
    var usersHTML;
    if (ui.usersLoading && !ui.users) {
      usersHTML = '<div class="user-skel"></div><div class="user-skel"></div><div class="user-skel"></div>';
    } else if (ui.usersError && !ui.users) {
      usersHTML = U.emptyState('error', { cls: 'is-card', eyebrow: 'Error', title: 'Could not load users', body: esc(ui.usersError), cta: 'Try again', act: 'users-retry' });
    } else {
      var list = ui.users || [];
      usersHTML = list.length ? list.map(userRow).join('') : U.emptyState('first', { cls: 'is-card', eyebrow: 'First use', title: 'No accounts yet', body: 'Create the first account with the form on the right. It will be able to sign in immediately.', cta: '' });
    }
    var roleHint = { admin: 'full control', operator: 'edit settings', viewer: 'read-only' };
    var roleOpts = A.ROLE_NAMES.map(function (r) { return '<option value="' + r + '"' + (r === 'viewer' ? ' selected' : '') + '>' + esc(A.ROLE_INFO[r].label) + ' — ' + roleHint[r] + '</option>'; }).join('');
    return '<div class="access-grid">' +
      '<div class="card users-card">' +
        '<div class="set-card-head"><div><span class="card-kicker">' + ic('users') + 'Better Auth admin</span><h2 class="card-title">Users <span class="muted">· ' + (ui.users ? ui.users.length : '…') + '</span></h2>' +
          '<p class="set-desc">Accounts are stored in the auth server’s SQLite database. Passwords are hashed by Better Auth and never returned to this page.</p></div>' +
          '<button type="button" class="btn btn-ghost btn-sm" data-set-act="user-refresh"' + (ui.usersLoading ? ' disabled' : '') + '>' + ic('refresh') + 'Refresh</button>' +
        '</div>' +
        '<div class="user-list" id="userList">' + usersHTML + '</div>' +
        '<p class="note">You cannot change your own role, ban or delete the account you are signed in with. Banned users cannot sign in until unbanned.</p>' +
      '</div>' +
      '<div class="access-side">' +
        '<div class="card">' +
          '<div class="set-card-head"><div><span class="card-kicker">' + ic('user') + 'New account</span><h2 class="card-title">Add user</h2></div></div>' +
          '<form class="set-form" data-set-form="user" novalidate>' +
            '<div class="form-grid cols-2">' +
              field('Full name', 'name', '', { attrs: 'maxlength="80" required placeholder="e.g. Ayu Lestari"' }) +
              field('Email', 'email', '', { type: 'email', attrs: 'maxlength="160" required placeholder="name@organisation.id"', cls: 'mono' }) +
              field('Temporary password', 'password', '', { type: 'text', cls: 'mono', attrs: 'minlength="10" maxlength="128" required placeholder="At least 10 characters" autocomplete="new-password"' }) +
              '<label class="field"><span>Role</span><select class="inp" name="role">' + roleOpts + '</select></label>' +
              errHTML() +
              '<div class="form-actions span-all"><button type="submit" class="btn btn-primary btn-sm">' + ic('plus') + '<span>Create user</span></button><span class="form-note">Share the password over a private channel; the user can ask an admin to reset it.</span></div>' +
            '</div>' +
          '</form>' +
        '</div>' +
        '<div class="card">' +
          '<div class="set-card-head"><div><span class="card-kicker">' + ic('shield') + 'Role matrix</span><h2 class="card-title">Who can do what</h2>' +
            '<p class="set-desc">The same rules are enforced by the auth server on every request and mirrored in this interface.</p></div></div>' +
          matrixHTML() +
          '<div class="role-notes">' + A.ROLE_NAMES.map(function (r) { return '<div><span class="role-chip role-' + r + '">' + esc(A.ROLE_INFO[r].label) + '</span><p>' + esc(A.ROLE_INFO[r].desc) + '</p></div>'; }).join('') + '</div>' +
        '</div>' +
        '<div class="card session-card">' +
          '<div class="set-card-head"><div><span class="card-kicker">' + ic('lock') + 'Current session</span><h2 class="card-title">Signed in</h2></div></div>' +
          '<div class="session-row"><span class="u-avatar">' + esc(A.initials(me.name)) + '</span><div class="u-info"><b>' + esc(me.name || '—') + '</b><small>' + esc(me.email || '—') + '</small></div><span class="role-chip role-' + esc(role()) + '">' + esc(roleLabel()) + '</span></div>' +
          '<div class="form-actions"><button type="button" class="btn btn-ghost btn-sm" data-signout>' + ic('logout') + 'Sign out</button><span class="form-note">Sessions last 7 days and refresh daily while in use.</span></div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  /* =====================================================================
     Settings view entry
     ===================================================================== */
  V.settings = function () {
    ensureTab();
    var body = ui.tab === 'stations' ? stationsTab() : ui.tab === 'networks' ? networksTab() : ui.tab === 'map' ? mapTab() :
      ui.tab === 'esp' ? espTab() : accessTab();
    var html = '<section class="view view-settings">' +
      U.pageHead('Settings <i>·</i> ' + esc(D.fmtLongDate(D.NOW)), 'Workspace settings',
        'Stations, WiFi profiles, live-map coordinates and ESP32 credentials — saved to shared settings and protected by Better Auth roles.',
        syncPill()) +
      readonlyBanner() +
      tabsHTML() +
      '<div class="set-panel" id="setPanel" role="tabpanel" aria-labelledby="setTab-' + ui.tab + '">' + body + '</div>' +
    '</section>';
    setTimeout(ensureAccessLoaded, 0);
    return html;
  };

  /* =====================================================================
     Events
     ===================================================================== */
  function copyText(text, okMsg) {
    function done() { toast(okMsg || 'Copied to clipboard'); }
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.top = '-1000px'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand('copy'); ta.remove();
        toast(ok ? (okMsg || 'Copied to clipboard') : 'Copy failed — select the text and copy it manually');
      } catch (e) { toast('Copy failed — select the text and copy it manually'); }
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  }
  function setTab(t) {
    var ids = tabs().map(function (x) { return x[0]; });
    if (ids.indexOf(t) < 0) return;
    ui.tab = t; ui.netEdit = null; ui.confirmNetDel = null; ui.confirmTok = null; ui.confirmUserDel = null;
    ui.confirmStationDel = null; if (t !== 'stations') ui.addingStation = false;
    rerender();
    if (t === 'access') loadUsers(false);
  }
  function setBusy(btn, on, label) {
    if (!btn) return;
    btn.disabled = !!on; btn.classList.toggle('is-busy', !!on);
    var lbl = btn.querySelector('span'); if (label && lbl) lbl.textContent = on ? 'Working…' : label;
  }

  function submitStation(form) {
    var fd = new FormData(form), id = form.dataset.id;
    var name = String(fd.get('name') || '').trim(), loc = String(fd.get('loc') || '').trim(), kind = String(fd.get('kind') || '').trim(), place = String(fd.get('place') || '').trim();
    var lat = parseFloat(fd.get('lat')), lng = parseFloat(fd.get('lng'));
    if (!name) { setErr(form, 'Station name is required.'); return; }
    if (!loc) { setErr(form, 'Location code is required (for example LOK-01).'); return; }
    if (!kind) { setErr(form, 'Station type is required.'); return; }
    var cp = coordProblem(lat, lng);
    if (cp) { setErr(form, cp); return; }
    S.updateStation(id, { name: name, loc: loc, kind: kind, place: place, lat: lat, lng: lng, pinW: fd.get('pinW'), pinT: fd.get('pinT') });
    rerender();
    toast('Station ' + id + ' updated · all views refreshed');
  }

  function submitStationNew(form) {
    var fd = new FormData(form);
    var name = String(fd.get('name') || '').trim(), loc = String(fd.get('loc') || '').trim(), kind = String(fd.get('kind') || '').trim(), place = String(fd.get('place') || '').trim();
    var lat = parseFloat(fd.get('lat')), lng = parseFloat(fd.get('lng'));
    if (!name) { setErr(form, 'Station name is required.'); return; }
    if (!loc) { setErr(form, 'Location code is required (for example LOK-05).'); return; }
    if (!kind) { setErr(form, 'Station type is required.'); return; }
    var cp = coordProblem(lat, lng);
    if (cp) { setErr(form, cp); return; }
    var s = S.addStation({ name: name, loc: loc, kind: kind, place: place, lat: lat, lng: lng, pinW: fd.get('pinW'), pinT: fd.get('pinT') });
    if (!s) { setErr(form, 'Station limit reached (50 stations).'); return; }
    ui.addingStation = false;
    rerender();
    toast('Station ' + s.id + ' added · map pin and ingest key ready (offline)');
  }

  function submitNetwork(form) {
    var fd = new FormData(form), id = form.dataset.id;
    var ssid = String(fd.get('ssid') || '').trim();
    var security = String(fd.get('security') || 'wpa2');
    var password = String(fd.get('password') || '');
    if (!ssid) { setErr(form, 'SSID is required.'); return; }
    if (security !== 'open' && password.length < 8) { setErr(form, 'WPA2/WPA3 passwords need at least 8 characters (or choose Open security).'); return; }
    if (security === 'open') password = '';
    var data = {
      ssid: ssid, password: password, security: security, band: String(fd.get('band') || '2.4 GHz'),
      hidden: fd.get('hidden') === 'on', stations: fd.getAll('stations').map(String), note: String(fd.get('note') || '')
    };
    if (id && S.network(id)) { S.updateNetwork(id, data); toast('Network “' + ssid + '” updated'); }
    else { S.addNetwork(data); toast('Network “' + ssid + '” added at priority #' + S.get().networks.length); }
    ui.netEdit = null; ui.netQuery = ''; rerender();
  }

  function submitMap(form) {
    var fd = new FormData(form);
    var layer = fd.get('layer') === 'street' ? 'street' : 'satellite';
    var zoom = parseFloat(fd.get('zoom'));
    if (isNaN(zoom) || zoom < 1 || zoom > 1.6) { setErr(form, 'Default zoom must be between 1.00 and 1.60.'); return; }
    S.saveMap({ layer: layer, zoom: zoom, labels: fd.get('labels') === 'on' });
    rerender();
    toast('Live map defaults saved · layer ' + (layer === 'street' ? 'street map' : 'satellite'));
  }

  function submitCoords(form) {
    var coords = {}, bad = null, stations = S.get().stations;
    stations.forEach(function (s) {
      var latEl = form.querySelector('[data-coord="lat"][data-station="' + s.id + '"]');
      var lngEl = form.querySelector('[data-coord="lng"][data-station="' + s.id + '"]');
      if (!latEl || !lngEl) return;
      var lat = parseFloat(latEl.value), lng = parseFloat(lngEl.value);
      var cp = coordProblem(lat, lng);
      latEl.classList.toggle('is-invalid', cp && (isNaN(lat) || lat < S.bounds.latMin || lat > S.bounds.latMax));
      lngEl.classList.toggle('is-invalid', cp && (isNaN(lng) || lng < S.bounds.lngMin || lng > S.bounds.lngMax));
      if (cp && !bad) bad = { el: latEl.classList.contains('is-invalid') ? latEl : lngEl, msg: s.id + ': ' + cp };
      coords[s.id] = { lat: lat, lng: lng };
    });
    if (bad) { setErr(form, bad.msg); bad.el.focus(); return; }
    S.saveMap(null, coords);
    rerender();
    toast('Station coordinates saved · Live map pins moved');
  }

  function submitEsp(form) {
    var fd = new FormData(form);
    var server = String(fd.get('server') || '').trim();
    var protocol = fd.get('protocol') === 'mqtt' ? 'mqtt' : 'http';
    var interval = Math.round(Number(fd.get('interval')));
    var topic = String(fd.get('mqttTopic') || '').trim();
    if (!server) { setErr(form, 'Server URL or host is required.'); return; }
    if (!isFinite(interval) || interval < 60 || interval > 86400) { setErr(form, 'Interval must be a whole number of seconds between 60 and 86400.'); return; }
    if (!topic) { setErr(form, 'MQTT topic pattern is required (for example airtracking/%s/data).'); return; }
    if (!/%s/.test(topic)) { setErr(form, 'MQTT topic pattern should include %s so each station gets its own topic.'); return; }
    S.updateEsp({ server: server, protocol: protocol, interval: interval, mqttTopic: topic });
    rerender();
    toast('ESP endpoint saved · firmware JSON refreshed');
  }

  function submitUser(form, btn) {
    var fd = new FormData(form);
    var name = String(fd.get('name') || '').trim(), email = String(fd.get('email') || '').trim().toLowerCase(), password = String(fd.get('password') || ''), rl = String(fd.get('role') || 'viewer');
    if (!name) { setErr(form, 'Full name is required.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setErr(form, 'Enter a valid email address.'); return; }
    if (password.length < 10) { setErr(form, 'Temporary password must be at least 10 characters.'); return; }
    if (A.ROLE_NAMES.indexOf(rl) < 0) { setErr(form, 'Choose a valid role.'); return; }
    setErr(form, ''); setBusy(btn, true, 'Create user');
    A.admin.createUser({ name: name, email: email, password: password, role: rl }).then(function () {
      ui.users = null; ui.confirmUserDel = null;
      ui.usersError = null; ui.usersLoading = false;
      toast('User ' + email + ' created as ' + A.ROLE_INFO[rl].label);
      loadUsers(true);
    }).catch(function (err) {
      setBusy(btn, false, 'Create user');
      var f2 = document.querySelector('[data-set-form="user"]');
      setErr(f2, (err && err.message) || 'Could not create user.');
    });
  }

  function updateCoordRow(row) {
    if (!row) return;
    var latEl = row.querySelector('[data-coord="lat"]'), lngEl = row.querySelector('[data-coord="lng"]'), state = row.querySelector('[data-coord-state]');
    if (!latEl || !lngEl || !state) return;
    var ok = inBounds(parseFloat(latEl.value), parseFloat(lngEl.value));
    state.className = 'coord-state ' + (ok ? 'is-ok' : 'is-crit');
    state.innerHTML = ok ? ic('check') + 'Inside bounds' : ic('alert') + 'Outside bounds';
    row.classList.toggle('is-out', !ok);
  }

  /* ---------- click ---------- */
  function click(e) {
    var el;
    /* Settings tabs inside the settings view (or a deep-link from another view). */
    if ((el = e.target.closest('[data-set-tab]'))) {
      var view = window.AT_APP && window.AT_APP.view ? window.AT_APP.view() : '';
      if (view === 'settings') { e.preventDefault(); setTab(el.dataset.setTab); return true; }
      ui.tab = el.dataset.setTab; return false;
    }
    var actEl = e.target.closest('[data-set-act]');
    if (!actEl) return false;
    var act = actEl.dataset.setAct, id = actEl.dataset.id;

    if (act === 'station-add') {
      e.preventDefault(); if (!canEdit()) return true;
      ui.addingStation = true; ui.confirmStationDel = null; rerender();
      setTimeout(function () { var i = document.querySelector('[data-set-form="station-new"] input[name="name"]'); if (i) i.focus(); }, 40);
      return true;
    }
    if (act === 'station-add-cancel') { e.preventDefault(); ui.addingStation = false; rerender(); return true; }
    if (act === 'station-del') { e.preventDefault(); if (!canEdit()) return true; ui.confirmStationDel = id; ui.addingStation = false; rerender(); return true; }
    if (act === 'station-del-cancel') { e.preventDefault(); ui.confirmStationDel = null; rerender(); return true; }
    if (act === 'station-del-confirm') {
      e.preventDefault(); if (!canEdit()) return true;
      var stDel = S.station(id);
      if (!S.deleteStation(id)) { toast('At least one station must remain'); return true; }
      ui.confirmStationDel = null; ui.tokReveal[id] = false;
      if (window.AT_APP && window.AT_APP.stationRemoved) window.AT_APP.stationRemoved(id);
      rerender();
      toast('Station ' + (stDel ? stDel.name : id) + ' deleted');
      return true;
    }
    if (act === 'toggle-net') {
      e.preventDefault();
      if (!canEdit()) return true;
      S.toggleNetStation(actEl.dataset.net, actEl.dataset.station);
      rerender();
      toast('Network assignment updated');
      return true;
    }
    if (act === 'pick-layer') {
      e.preventDefault();
      if (!canEdit()) return true;
      var form = actEl.closest('form'); if (!form) return true;
      var layer = actEl.dataset.layer === 'street' ? 'street' : 'satellite';
      var hidden = form.querySelector('input[name="layer"]'); if (hidden) hidden.value = layer;
      form.querySelectorAll('.set-layer .seg-btn').forEach(function (b) {
        var on = b.dataset.layer === layer; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on));
      });
      if (window.AT_APP && window.AT_APP.syncThumbs) window.AT_APP.syncThumbs();
      return true;
    }
    if (act === 'map-reset-coords') {
      e.preventDefault(); if (!canEdit()) return true;
      S.resetCoords(); rerender(); toast('Default coordinates restored');
      return true;
    }
    if (act === 'net-add') {
      e.preventDefault(); if (!canEdit()) return true;
      ui.netEdit = 'new'; ui.confirmNetDel = null; rerender();
      setTimeout(function () { var i = document.getElementById('netSsidInput'); if (i) i.focus(); }, 40);
      return true;
    }
    if (act === 'net-edit') { e.preventDefault(); ui.netEdit = id; ui.confirmNetDel = null; rerender(); return true; }
    if (act === 'net-cancel') { e.preventDefault(); ui.netEdit = null; rerender(); return true; }
    if (act === 'net-up' || act === 'net-down') {
      e.preventDefault(); if (!canEdit()) return true;
      S.moveNetwork(id, act === 'net-up' ? -1 : 1); rerender();
      return true;
    }
    if (act === 'net-pw') { e.preventDefault(); ui.netReveal[id] = !ui.netReveal[id]; rerender(); return true; }
    if (act === 'net-del') { e.preventDefault(); ui.confirmNetDel = id; rerender(); return true; }
    if (act === 'net-cancel-del') { e.preventDefault(); ui.confirmNetDel = null; rerender(); return true; }
    if (act === 'net-del-confirm') {
      e.preventDefault(); if (!canEdit()) return true;
      var n = S.network(id); S.deleteNetwork(id);
      if (ui.netEdit === id) ui.netEdit = null;
      ui.confirmNetDel = null; ui.netReveal[id] = false; rerender();
      toast('Network “' + (n ? n.ssid : '') + '” deleted');
      return true;
    }
    if (act === 'net-more') { e.preventDefault(); ui.netShowAll = !ui.netShowAll; applyNetFilter(); return true; }

    if (act === 'tok-reveal') { e.preventDefault(); ui.tokReveal[id] = !ui.tokReveal[id]; rerender(); return true; }
    if (act === 'tok-copy') {
      e.preventDefault(); var st = S.station(id);
      if (st && st.token) copyText(st.token, 'Copied ingest key for ' + id); else toast('No key available for your role');
      return true;
    }
    if (act === 'tok-rotate') { e.preventDefault(); ui.confirmTok = id; rerender(); return true; }
    if (act === 'tok-cancel') { e.preventDefault(); ui.confirmTok = null; rerender(); return true; }
    if (act === 'tok-rotate-confirm') {
      e.preventDefault(); if (!S.canRotate()) return true;
      S.rotateToken(id); ui.confirmTok = null; ui.tokReveal[id] = true; rerender();
      toast('Key rotated for ' + id + ' · update the station config');
      return true;
    }
    if (act === 'cfg-copy') {
      e.preventDefault(); var s2 = S.station(id);
      if (s2) copyText(cfgFor(s2), 'Copied firmware JSON for ' + id);
      return true;
    }

    if (act === 'access-retry') { e.preventDefault(); location.reload(); return true; }
    if (act === 'user-refresh') { e.preventDefault(); ui.users = null; ui.usersError = null; ui.usersLoading = false; loadUsers(true); return true; }
    if (act === 'user-ban' || act === 'user-unban') {
      e.preventDefault(); if (!S.canAccess()) return true;
      var ban = act === 'user-ban';
      ui.userBusy = id;
      (ban ? A.admin.banUser({ userId: id, banReason: 'Banned from dashboard by admin' }) : A.admin.unbanUser({ userId: id })).then(function () {
        ui.userBusy = null; ui.confirmUserDel = null; ui.users = null; toast(ban ? 'User banned' : 'User unbanned'); loadUsers(true);
      }).catch(function (err) { ui.userBusy = null; toast((err && err.message) || 'Action failed'); rerender(); });
      return true;
    }
    if (act === 'user-del') { e.preventDefault(); ui.confirmUserDel = id; rerender(); return true; }
    if (act === 'user-cancel') { e.preventDefault(); ui.confirmUserDel = null; rerender(); return true; }
    if (act === 'user-del-confirm') {
      e.preventDefault(); if (!S.canAccess()) return true;
      ui.userBusy = id;
      A.admin.removeUser({ userId: id }).then(function () {
        ui.userBusy = null; ui.confirmUserDel = null; ui.users = null; toast('User removed'); loadUsers(true);
      }).catch(function (err) { ui.userBusy = null; toast((err && err.message) || 'Could not remove user'); rerender(); });
      return true;
    }
    return false;
  }

  /* ---------- submit ---------- */
  function submit(e) {
    var form = e.target.closest ? e.target.closest('[data-set-form]') : null;
    if (!form) return;
    e.preventDefault();
    var kind = form.dataset.setForm;
    if (kind === 'station') return submitStation(form);
    if (kind === 'station-new') return submitStationNew(form);
    if (kind === 'network') return submitNetwork(form);
    if (kind === 'map') return submitMap(form);
    if (kind === 'map-coords') return submitCoords(form);
    if (kind === 'esp') return submitEsp(form);
    if (kind === 'user') return submitUser(form, e.submitter || form.querySelector('button[type="submit"]'));
  }

  /* ---------- change / input ---------- */
  function change(e) {
    var el = e.target.closest ? e.target.closest('[data-set-act="user-role"]') : null;
    if (!el) return;
    var id = el.dataset.id, rl = el.value;
    if (A.ROLE_NAMES.indexOf(rl) < 0) { rerender(); return; }
    if (!S.canAccess()) { rerender(); return; }
    var prev = (ui.users || []).filter(function (u) { return u.id === id; })[0];
    var prevRole = prev ? (Array.isArray(prev.role) ? prev.role[0] : prev.role) : null;
    el.disabled = true;
    A.admin.setRole({ userId: id, role: rl }).then(function () {
      ui.users = null; toast('Role updated to ' + A.ROLE_INFO[rl].label); loadUsers(true);
    }).catch(function (err) {
      if (prev) prev.role = prevRole || 'viewer';
      toast((err && err.message) || 'Could not change role'); rerender();
    });
  }
  function input(e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.matches && t.matches('[data-set-filter="net"]')) { ui.netQuery = t.value || ''; applyNetFilter(); return; }
    if (t.matches && t.matches('[data-set-range="mapZoom"]')) {
      var out = document.getElementById('mapZoomOut'); if (out) out.textContent = fmtZoom(parseFloat(t.value) || 1);
      return;
    }
    if (t.matches && t.matches('[data-coord]')) {
      t.classList.remove('is-invalid');
      var f = t.closest('form'); if (f) setErr(f, '');
      updateCoordRow(t.closest('[data-coord-row]'));
    }
  }

  function afterRender() {
    applyNetFilter();
    updateSync();
  }

  window.AT_SETTINGS_UI = {
    click: click, submit: submit, change: change, input: input,
    afterRender: afterRender, updateSync: updateSync, applyNetFilter: applyNetFilter,
    state: ui, loadUsers: loadUsers
  };
})();
