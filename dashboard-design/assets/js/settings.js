/*
 * Airtracking · settings store (stations, WiFi profiles, ESP credentials, live-map defaults).
 *
 * - Persists to localStorage (`at.settings.v1`) so the static build works offline.
 * - Applies station fields onto AT_DATA.devices so every view reflects edits.
 * - In Better Auth server mode it also hydrates from and saves to GET/PUT /api/settings,
 *   which enforces the signed-in user's role on the server.
 */
(function () {
  'use strict';
  var D = window.AT_DATA, A = window.AT_AUTH;
  var KEY = 'at.settings.v1';
  var MAP_BOUNDS = { latMin: -8.0, latMax: -7.906, lngMin: 112.585, lngMax: 112.6535 };
  var SEED_COORDS = {};
  D.devices.forEach(function (d) { SEED_COORDS[d.id] = { lat: d.lat, lng: d.lng }; });

  function nowIso() { return new Date().toISOString(); }
  function pad2(n) { return (n < 16 ? '0' : '') + n.toString(16); }
  function randHex(bytes) {
    var a = new Uint8Array(bytes);
    try { (window.crypto || window.msCrypto).getRandomValues(a); } catch (e) { for (var i = 0; i < bytes; i++) a[i] = Math.floor(Math.random() * 256); }
    var out = ''; for (var j = 0; j < a.length; j++) out += pad2(a[j]); return out;
  }
  function newToken() { return 'atk_' + randHex(14); }
  /* Deterministic initial tokens (28 hex chars after the prefix). */
  function seedHex(s, len) {
    var out = '', h = 2166136261;
    for (var i = 0; out.length < len; i++) {
      for (var j = 0; j < s.length; j++) { h ^= s.charCodeAt(j) + i * 131; h = Math.imul(h, 16777619) >>> 0; }
      out += pad2((h >>> 8) & 0xff);
    }
    return out.slice(0, len);
  }
  function seedToken(id) { return 'atk_' + seedHex('airtracking-key:' + id, 28); }

  function defaultNetworks() {
    return [
      { id: 'net-1', ssid: 'Lab Airtracking', password: 'lab-air-2026', security: 'wpa2', band: '2.4 GHz', hidden: false, priority: 1, stations: ['AIR-01', 'AIR-02', 'AIR-03', 'AIR-04', 'AIR-05', 'AIR-06'], note: 'Lab riset — sinyal kuat di semua titik.' },
      { id: 'net-2', ssid: 'Fakultas Teknik', password: 'teknik-air-2026', security: 'wpa2', band: '2.4 GHz', hidden: false, priority: 2, stations: ['AIR-07', 'AIR-08', 'AIR-09', 'AIR-10'], note: 'Cadangan saat jadwal kuliah.' },
      { id: 'net-3', ssid: 'Hotspot Lapangan', password: '', security: 'open', band: '2.4 GHz', hidden: false, priority: 3, stations: ['AIR-11', 'AIR-12'], note: 'Hotspot petugas untuk lokasi sungai & embung.' }
    ];
  }

  function defaults() {
    return {
      version: 2,
      stations: D.devices.map(function (d) {
        return {
          id: d.id, name: d.name, loc: d.loc, kind: d.kind, place: d.place || 'Kota Malang',
          lat: d.lat, lng: d.lng, pinW: d.pinW, pinT: d.pinT, active: true,
          token: seedToken(d.id), tokenRotatedAt: null
        };
      }),
      networks: defaultNetworks(),
      map: { layer: 'satellite', zoom: 1, labels: true },
      esp: { server: 'http://localhost:8000/api/ingest', protocol: 'http', interval: 300, mqttTopic: 'airtracking/%s/data' }
    };
  }

  function str(v, fallback, max) { return typeof v === 'string' ? v.slice(0, max || 200) : fallback; }
  function num(v, fallback) { return typeof v === 'number' && isFinite(v) ? v : fallback; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function round6(v) { return Math.round(v * 1e6) / 1e6; }

  /* Normalise any persisted/remote document against the current defaults. */
  function normalize(raw) {
    var def = defaults(), out = def;
    if (!raw || typeof raw !== 'object') return out;

    /* v1 documents carried the old 4-station sample network; start fresh with the
       12 surveyed river points while keeping map and ESP preferences. */
    var legacy = raw.version !== 2;
    var PIN_SIDES = ['top', 'left', 'right', 'bottom', 'bottom-right', 'bottom-left'];
    var byId = Object.create(null), defById = Object.create(null);
    def.stations.forEach(function (d) { defById[d.id] = d; });
    (legacy || !Array.isArray(raw.stations) ? [] : raw.stations).forEach(function (s) {
      if (!s || typeof s !== 'object') return;
      var id = String(s.id == null ? '' : s.id).trim().slice(0, 32);
      if (id.length < 2 || byId[id]) return;
      var d = defById[id] || {
        id: id, name: id, loc: '', kind: 'Monitoring station', place: 'Kota Malang',
        lat: -7.9528, lng: 112.6140, pinW: 'top', pinT: 'top'
      };
      byId[id] = {
        id: id,
        name: str(s.name, d.name, 100) || d.name,
        loc: str(s.loc, d.loc, 32),
        kind: str(s.kind, d.kind, 60),
        place: str(s.place, d.place, 60),
        lat: round6(clamp(num(s.lat, d.lat), MAP_BOUNDS.latMin, MAP_BOUNDS.latMax)),
        lng: round6(clamp(num(s.lng, d.lng), MAP_BOUNDS.lngMin, MAP_BOUNDS.lngMax)),
        pinW: PIN_SIDES.indexOf(s.pinW) >= 0 ? s.pinW : d.pinW,
        pinT: PIN_SIDES.indexOf(s.pinT) >= 0 ? s.pinT : d.pinT,
        active: s.active !== false,
        token: typeof s.token === 'string' && s.token.length >= 12 ? s.token.slice(0, 96) : seedToken(id),
        tokenRotatedAt: typeof s.tokenRotatedAt === 'string' ? s.tokenRotatedAt : null
      };
    });
    var source = legacy || !Array.isArray(raw.stations) ? [] : raw.stations;
    out.stations = source.map(function (s) {
      var x = s && typeof s.id === 'string' ? byId[s.id.trim().slice(0, 32)] : null;
      return x && typeof x === 'object' ? x : null;
    }).filter(Boolean).slice(0, 50);
    if (!out.stations.length) out.stations = defaults().stations;

    if (!legacy && Array.isArray(raw.networks)) {
      out.networks = raw.networks.filter(function (n) { return n && typeof n === 'object' && typeof n.ssid === 'string'; }).slice(0, 200).map(function (n, i) {
        return {
          id: str(n.id, 'net-' + (i + 1), 40) || ('net-' + (i + 1)),
          ssid: str(n.ssid, '', 64),
          password: str(n.password, '', 128),
          security: ['wpa2', 'wpa3', 'open'].indexOf(n.security) >= 0 ? n.security : 'wpa2',
          band: str(n.band, '2.4 GHz', 16),
          hidden: n.hidden === true,
          priority: i + 1,
          stations: Array.isArray(n.stations) ? n.stations.filter(function (id) { return typeof id === 'string'; }) : [],
          note: str(n.note, '', 200)
        };
      }).sort(function (a, b) { return a.priority - b.priority; }).map(function (n, i) { n.priority = i + 1; return n; });
    }

    if (raw.map && typeof raw.map === 'object') {
      out.map = {
        layer: raw.map.layer === 'street' ? 'street' : 'satellite',
        zoom: Math.round(clamp(num(raw.map.zoom, 1), 1, 1.6) * 100) / 100,
        labels: raw.map.labels !== false
      };
    }
    if (raw.esp && typeof raw.esp === 'object') {
      out.esp = {
        server: str(raw.esp.server, out.esp.server, 300) || out.esp.server,
        protocol: raw.esp.protocol === 'mqtt' ? 'mqtt' : 'http',
        interval: Math.round(clamp(num(raw.esp.interval, 300), 60, 86400)),
        mqttTopic: str(raw.esp.mqttTopic, out.esp.mqttTopic, 120) || out.esp.mqttTopic
      };
    }
    return out;
  }

  function readLocal() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function writeLocal() { try { localStorage.setItem(KEY, JSON.stringify(store.settings)); } catch (e) { } }

  var store = {
    settings: normalize(readLocal()),
    sync: { status: 'local', at: null, error: null, by: null },
    listeners: [],
    timer: null
  };

  function emit(reason) { store.listeners.forEach(function (fn) { try { fn(reason, api); } catch (e) { } }); }

  /* Apply station fields onto the data layer so several renders already refresh live. */
  function apply() {
    var list = store.settings.stations;
    var changed = list.length !== D.devices.length;
    if (!changed) for (var i = 0; i < list.length; i++) if (D.devices[i].id !== list[i].id) { changed = true; break; }
    if (changed) { D.syncStations(list); D.refresh(); }
    list.forEach(function (s) {
      var d = D.deviceById(s.id); if (!d) return;
      d.name = s.name; d.loc = s.loc; d.kind = s.kind; d.place = s.place;
      d.lat = s.lat; d.lng = s.lng; d.pinW = s.pinW; d.pinT = s.pinT; d.active = s.active;
    });
  }

  function syncInfo() {
    var s = store.sync, mode = A ? A.mode : 'offline';
    if (mode !== 'server') {
      return { status: 'local', label: 'Saved in this browser', sub: 'Not connected to the auth server', tone: 'warn' };
    }
    if (!A.can('settings', 'update')) return { status: 'readonly', label: 'Read-only', sub: 'Your role cannot change settings', tone: 'muted' };
    if (s.status === 'saving') return { status: 'saving', label: 'Saving…', sub: 'Syncing to the auth server', tone: 'muted' };
    if (s.status === 'synced') return { status: 'synced', label: 'Synced', sub: 'Shared via Better Auth' + (s.by ? ' · ' + s.by : ''), tone: 'ok' };
    if (s.status === 'error') return { status: 'error', label: 'Not synced', sub: s.error || 'Server rejected the save', tone: 'crit' };
    return { status: 'local', label: 'Saved locally', sub: 'Waiting to sync', tone: 'muted' };
  }

  function flushNow() {
    if (!A || A.mode !== 'server' || !A.can('settings', 'update')) { store.sync.status = 'local'; emit('sync'); return Promise.resolve(); }
    store.sync = { status: 'saving', at: store.sync.at, error: null, by: store.sync.by };
    emit('sync');
    return A.api('PUT', '/api/settings', { settings: store.settings }).then(function (res) {
      store.sync = { status: 'synced', at: Date.now(), error: null, by: res && res.updatedBy ? res.updatedBy : null };
      emit('sync');
    }).catch(function (err) {
      store.sync = { status: err && err.offline ? 'local' : 'error', at: store.sync.at, error: err && err.message ? err.message : 'Save failed', by: store.sync.by };
      emit('sync');
      throw err;
    });
  }

  function persist() {
    writeLocal(); apply(); emit('local');
    if (!A || A.mode !== 'server' || !A.can('settings', 'update')) { store.sync.status = 'local'; emit('sync'); return; }
    clearTimeout(store.timer);
    store.timer = setTimeout(function () { store.timer = null; flushNow().catch(function () { }); }, 320);
  }

  function hydrateFromServer() {
    if (!A || A.mode !== 'server') { store.sync.status = 'local'; emit('sync'); return Promise.resolve(); }
    if (!A.can('settings', 'read')) { store.sync.status = 'readonly'; emit('sync'); return Promise.resolve(); }
    return A.api('GET', '/api/settings').then(function (res) {
      if (res && res.settings) {
        /* For roles without credential:read (viewer) the server redacts tokens and
           WiFi passwords, so replace the local copy instead of merging secrets back in. */
        store.settings = normalize(res.settings);
        writeLocal(); apply();
        store.sync = { status: 'synced', at: Date.now(), error: null, by: res.updatedBy || null };
        emit('server');
        emit('sync');
        return;
      }
      if (A.can('settings', 'update')) return flushNow();
      store.sync.status = 'readonly'; emit('sync');
    }).catch(function (err) {
      store.sync = { status: A.can('settings', 'update') ? 'local' : 'readonly', at: null, error: err && err.message ? err.message : 'Could not load shared settings', by: null };
      emit('sync');
    });
  }

  /* ---------- mutations ---------- */
  function station(id) { return store.settings.stations.filter(function (s) { return s.id === id; })[0] || null; }
  function nextStationId() {
    var max = 0;
    store.settings.stations.forEach(function (s) { var m = /^AIR-(\d+)$/i.exec(s.id); if (m) max = Math.max(max, parseInt(m[1], 10)); });
    var n = max + 1, id;
    do { id = 'AIR-' + (n < 10 ? '0' + n : '' + n); n++; } while (station(id));
    return id;
  }
  function network(id) { return store.settings.networks.filter(function (n) { return n.id === id; })[0] || null; }
  var seq = 0;
  function renumber() { store.settings.networks.forEach(function (n, i) { n.priority = i + 1; }); }

  var api = {
    bounds: MAP_BOUNDS,
    seedCoords: SEED_COORDS,
    newToken: newToken,
    get: function () { return store.settings; },
    syncInfo: syncInfo,
    hydrate: hydrateFromServer,
    flush: function () { clearTimeout(store.timer); store.timer = null; return flushNow().catch(function () { }); },
    onChange: function (fn) { if (typeof fn === 'function') store.listeners.push(fn); },
    canEdit: function () { return !A || A.can('settings', 'update'); },
    canSecrets: function () { return !A || A.can('credential', 'read'); },
    canRotate: function () { return !A || A.can('credential', 'rotate'); },
    canAccess: function () { return !!A && A.mode === 'server' && A.can('access', 'manage'); },
    station: station,
    network: network,

    updateStation: function (id, patch) {
      var s = station(id); if (!s) return;
      var PIN_SIDES = ['top', 'left', 'right', 'bottom', 'bottom-right', 'bottom-left'];
      ['name', 'loc', 'kind', 'place'].forEach(function (k) { if (typeof patch[k] === 'string' && patch[k].trim()) s[k] = patch[k].trim().slice(0, k === 'name' ? 100 : 60); });
      if (typeof patch.lat === 'number' && isFinite(patch.lat)) s.lat = round6(clamp(patch.lat, MAP_BOUNDS.latMin, MAP_BOUNDS.latMax));
      if (typeof patch.lng === 'number' && isFinite(patch.lng)) s.lng = round6(clamp(patch.lng, MAP_BOUNDS.lngMin, MAP_BOUNDS.lngMax));
      if (PIN_SIDES.indexOf(patch.pinW) >= 0) s.pinW = patch.pinW;
      if (PIN_SIDES.indexOf(patch.pinT) >= 0) s.pinT = patch.pinT;
      persist();
    },
    nextStationId: nextStationId,
    addStation: function (data) {
      var list = store.settings.stations;
      if (list.length >= 50) return null;
      var id = nextStationId(), n = parseInt(id.replace(/\D/g, ''), 10) || list.length + 1;
      var pt = D.suggestPoint(n);
      var lat = typeof data.lat === 'number' && isFinite(data.lat) ? data.lat : pt.lat;
      var lng = typeof data.lng === 'number' && isFinite(data.lng) ? data.lng : pt.lng;
      var s = {
        id: id,
        name: String(data.name || '').trim().slice(0, 100) || id,
        loc: String(data.loc || '').trim().slice(0, 32) || ('LOK-' + (n < 10 ? '0' + n : n)),
        kind: String(data.kind || '').trim().slice(0, 60) || 'Monitoring station',
        place: String(data.place || '').trim().slice(0, 60) || 'Kota Malang',
        lat: round6(clamp(lat, MAP_BOUNDS.latMin, MAP_BOUNDS.latMax)),
        lng: round6(clamp(lng, MAP_BOUNDS.lngMin, MAP_BOUNDS.lngMax)),
        pinW: ['top', 'left', 'right', 'bottom', 'bottom-right', 'bottom-left'].indexOf(data.pinW) >= 0 ? data.pinW : 'top',
        pinT: ['top', 'left', 'right', 'bottom', 'bottom-right', 'bottom-left'].indexOf(data.pinT) >= 0 ? data.pinT : 'top',
        active: true,
        token: newToken(),
        tokenRotatedAt: null
      };
      list.push(s);
      persist();
      return s;
    },
    deleteStation: function (id) {
      var list = store.settings.stations;
      if (list.length <= 1) return false;
      var next = list.filter(function (s) { return s.id !== id; });
      if (next.length === list.length) return false;
      store.settings.stations = next;
      store.settings.networks.forEach(function (n) { n.stations = n.stations.filter(function (x) { return x !== id; }); });
      persist();
      return true;
    },
    rotateToken: function (id) {
      var s = station(id); if (!s) return null;
      s.token = newToken(); s.tokenRotatedAt = nowIso(); persist(); return s.token;
    },
    updateEsp: function (patch) {
      var e = store.settings.esp;
      if (typeof patch.server === 'string' && patch.server.trim()) e.server = patch.server.trim().slice(0, 300);
      if (patch.protocol === 'http' || patch.protocol === 'mqtt') e.protocol = patch.protocol;
      if (typeof patch.interval === 'number' && isFinite(patch.interval)) e.interval = Math.round(clamp(patch.interval, 60, 86400));
      if (typeof patch.mqttTopic === 'string' && patch.mqttTopic.trim()) e.mqttTopic = patch.mqttTopic.trim().slice(0, 120);
      persist();
    },
    saveMap: function (mapPatch, coords) {
      var m = store.settings.map;
      if (mapPatch) {
        if (mapPatch.layer === 'satellite' || mapPatch.layer === 'street') m.layer = mapPatch.layer;
        if (typeof mapPatch.zoom === 'number' && isFinite(mapPatch.zoom)) m.zoom = Math.round(clamp(mapPatch.zoom, 1, 1.6) * 100) / 100;
        if (typeof mapPatch.labels === 'boolean') m.labels = mapPatch.labels;
      }
      if (coords) Object.keys(coords).forEach(function (id) {
        var s = station(id), c = coords[id]; if (!s || !c) return;
        if (typeof c.lat === 'number' && isFinite(c.lat)) s.lat = round6(clamp(c.lat, MAP_BOUNDS.latMin, MAP_BOUNDS.latMax));
        if (typeof c.lng === 'number' && isFinite(c.lng)) s.lng = round6(clamp(c.lng, MAP_BOUNDS.lngMin, MAP_BOUNDS.lngMax));
      });
      persist();
    },
    resetCoords: function () {
      store.settings.stations.forEach(function (s) { if (SEED_COORDS[s.id]) { s.lat = SEED_COORDS[s.id].lat; s.lng = SEED_COORDS[s.id].lng; } });
      persist();
    },

    addNetwork: function (data) {
      seq += 1;
      var n = {
        id: 'net-' + Date.now().toString(36) + seq.toString(36) + randHex(2),
        ssid: String(data.ssid || '').trim().slice(0, 64),
        password: String(data.password || '').slice(0, 128),
        security: ['wpa2', 'wpa3', 'open'].indexOf(data.security) >= 0 ? data.security : 'wpa2',
        band: String(data.band || '2.4 GHz').slice(0, 16),
        hidden: !!data.hidden,
        priority: store.settings.networks.length + 1,
        stations: Array.isArray(data.stations) ? data.stations.slice() : [],
        note: String(data.note || '').trim().slice(0, 200)
      };
      store.settings.networks.push(n); renumber(); persist(); return n;
    },
    updateNetwork: function (id, data) {
      var n = network(id); if (!n) return;
      if (typeof data.ssid === 'string' && data.ssid.trim()) n.ssid = data.ssid.trim().slice(0, 64);
      if (typeof data.password === 'string') n.password = data.password.slice(0, 128);
      if (['wpa2', 'wpa3', 'open'].indexOf(data.security) >= 0) n.security = data.security;
      if (typeof data.band === 'string' && data.band) n.band = data.band.slice(0, 16);
      if (typeof data.hidden === 'boolean') n.hidden = data.hidden;
      if (typeof data.note === 'string') n.note = data.note.trim().slice(0, 200);
      if (Array.isArray(data.stations)) n.stations = data.stations.slice();
      if (n.security === 'open') n.password = '';
      persist();
    },
    deleteNetwork: function (id) {
      store.settings.networks = store.settings.networks.filter(function (n) { return n.id !== id; });
      renumber(); persist();
    },
    moveNetwork: function (id, dir) {
      var list = store.settings.networks, i = -1;
      for (var k = 0; k < list.length; k++) if (list[k].id === id) { i = k; break; }
      var j = i + dir; if (i < 0 || j < 0 || j >= list.length) return;
      var tmp = list[i]; list[i] = list[j]; list[j] = tmp; renumber(); persist();
    },
    toggleNetStation: function (netId, stationId) {
      var n = network(netId); if (!n) return;
      var i = n.stations.indexOf(stationId);
      if (i >= 0) n.stations.splice(i, 1); else n.stations.push(stationId);
      persist();
    },
    /* Ordered failover list for one station: only assigned profiles, sorted by priority. */
    stationNetworks: function (stationId) {
      return store.settings.networks.slice().sort(function (a, b) { return a.priority - b.priority; })
        .filter(function (n) { return n.stations.indexOf(stationId) >= 0; });
    }
  };

  apply();
  window.AT_SETTINGS = api;
})();
