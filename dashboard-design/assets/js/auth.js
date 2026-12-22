/*
 * Airtracking · authentication & role gate (Better Auth client).
 *
 * - Talks to the Better Auth server at config.auth.baseURL (same origin by default).
 * - Exposes window.AT_AUTH: ready promise, session/user/role, can(resource, action),
 *   signIn/signOut, api() for /api/settings and admin.* wrappers for user management.
 * - 'auto' mode falls back to a local demo session when the server is unreachable;
 *   'required' mode never falls back (production).
 */
(function () {
  'use strict';
  var CFG = (window.AT_CONFIG && window.AT_CONFIG.auth) || {};
  var VENDOR = window.BetterAuthVendor || null;

  /* Mirrors server/permissions.mjs — UI gating only; the server enforces the same rules. */
  var ROLE_PERMS = {
    admin: {
      settings: ['read', 'update'], station: ['read', 'create', 'update', 'delete'], network: ['read', 'create', 'update', 'delete'],
      credential: ['read', 'rotate'], map: ['read', 'update'], access: ['read', 'manage'],
      user: ['create', 'list', 'set-role', 'ban', 'delete', 'set-password', 'get', 'update'], session: ['list', 'revoke', 'delete']
    },
    operator: {
      settings: ['read', 'update'], station: ['read', 'update'], network: ['read', 'create', 'update', 'delete'],
      credential: ['read', 'rotate'], map: ['read', 'update']
    },
    viewer: { settings: ['read'], station: ['read'], network: ['read'], map: ['read'] }
  };
  var ROLE_INFO = {
    admin: { label: 'Admin', desc: 'Full control — settings, ESP credentials and user roles.' },
    operator: { label: 'Operator', desc: 'Edits stations, networks, map and ESP credentials. No user management.' },
    viewer: { label: 'Viewer', desc: 'Read-only dashboards and settings. ESP credentials stay hidden.' }
  };
  var ROLE_NAMES = ['admin', 'operator', 'viewer'];

  function computeApiBase() {
    var raw = String(CFG.baseURL || '').trim().replace(/\/+$/, '');
    if (raw) return raw;
    if (location.protocol === 'http:' || location.protocol === 'https:') return location.origin;
    return '';
  }
  function normalizeRole(role) {
    var r = Array.isArray(role) ? role[0] : role;
    return ROLE_NAMES.indexOf(r) >= 0 ? r : 'viewer';
  }
  function initials(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'AT';
    return ((parts[0][0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ic(name) { return '<svg class="ic" aria-hidden="true"><use href="#i-' + name + '"></use></svg>'; }

  var resolveReady;
  var A = {
    ready: new Promise(function (res) { resolveReady = res; }),
    status: 'checking',   /* checking | signedin | signedout */
    mode: 'checking',     /* checking | server | demo | offline */
    online: false,
    apiBase: computeApiBase(),
    user: null,
    session: null,
    role: 'viewer',
    error: null,
    offline: false,
    client: null,
    ROLE_INFO: ROLE_INFO,
    ROLE_PERMS: ROLE_PERMS,
    ROLE_NAMES: ROLE_NAMES,
    initials: initials,
    can: can,
    api: api,
    refresh: refresh,
    signIn: signIn,
    signOut: signOut,
    showLogin: showLogin,
    hideLogin: hideLogin,
    admin: null,
    login: null,
    signInBusy: false
  };
  var readyDone = false;
  function resolveOnce(value) { if (readyDone) return; readyDone = true; resolveReady(value); }

  function can(resource, action, role) {
    var perms = ROLE_PERMS[role || A.role] || {};
    return (perms[resource] || []).indexOf(action) >= 0;
  }

  /* ---------- vendor client ---------- */
  function makeClient() {
    if (!VENDOR || !VENDOR.createAuthClient) return null;
    if (A.client) return A.client;
    try {
      A.client = VENDOR.createAuthClient({ baseURL: A.apiBase, plugins: [VENDOR.adminClient()] });
    } catch (e) { A.client = null; }
    return A.client;
  }

  /* ---------- session ---------- */
  function probeSession(timeoutMs) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, timeoutMs || 4500);
    return fetch(A.apiBase + '/api/auth/get-session', {
      method: 'GET', credentials: 'include', cache: 'no-store', headers: { 'Accept': 'application/json' }, signal: ctrl.signal
    }).then(function (r) {
      clearTimeout(timer);
      if (!r.ok) throw new Error('Auth server answered HTTP ' + r.status);
      return r.json();
    }, function (e) { clearTimeout(timer); throw e; });
  }

  function applySession(sess, mode) {
    A.session = sess ? sess.session || null : null;
    A.user = sess ? sess.user || null : null;
    A.role = A.user ? normalizeRole(A.user.role) : 'viewer';
    A.mode = mode;
    A.online = mode === 'server';
    A.status = sess ? 'signedin' : 'signedout';
    document.body.dataset.auth = A.status;
    document.body.dataset.authMode = mode;
    syncChrome();
    if (!sess) showLogin(); else hideLogin();
  }

  function syncChrome() {
    var side = document.getElementById('sideUser');
    if (side) {
      if (A.user) {
        side.innerHTML = '<span class="su-avatar" aria-hidden="true">' + esc(initials(A.user.name)) + '</span>' +
          '<span class="su-txt"><b>' + esc(A.user.name) + '</b><small>' + esc(ROLE_INFO[A.role].label) + ' · ' + (A.mode === 'server' ? 'Better Auth' : 'Offline demo') + '</small></span>' +
          (A.mode === 'server' ? '<button type="button" class="su-out" data-signout aria-label="Sign out" title="Sign out">' + ic('logout') + '</button>' : '');
      } else {
        side.innerHTML = '';
      }
    }
    var credit = document.getElementById('sideCredit');
    if (credit) {
      credit.textContent = A.mode === 'server'
        ? 'Signed in with Better Auth. Readings are simulated from the DemoSeeder.'
        : A.mode === 'demo'
          ? 'Offline demo session — auth server not reachable. Settings stay in this browser only.'
          : 'Demo build · readings simulated in-browser from the Airtracking DemoSeeder.';
    }
    var ini = document.getElementById('accountInitials');
    if (ini) ini.textContent = A.user ? initials(A.user.name) : 'AT';
    var ab = document.getElementById('accountBtn');
    if (ab) ab.setAttribute('aria-label', A.user ? ('Account: ' + A.user.name + ' (' + ROLE_INFO[A.role].label + ')') : 'Account');
  }

  function refresh() {
    if (A.mode !== 'server' || !A.apiBase) return Promise.resolve(A.user);
    return probeSession(5000).then(function (sess) {
      applySession(sess && sess.user ? sess : null, 'server');
      return A.user;
    }).catch(function () { return A.user; });
  }

  /* ---------- REST helper for /api/settings ---------- */
  function api(method, path, body) {
    if (A.mode !== 'server' || !A.apiBase) {
      return Promise.reject(Object.assign(new Error('Auth server offline'), { offline: true }));
    }
    var opt = { method: method, credentials: 'include', cache: 'no-store', headers: { 'Accept': 'application/json' } };
    if (body !== undefined) { opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    return fetch(A.apiBase + path, opt).then(function (r) {
      return r.text().then(function (text) {
        var data = null;
        try { data = text ? JSON.parse(text) : null; } catch (e) { data = null; }
        if (!r.ok) {
          var err = new Error((data && (data.error || data.message)) || ('Request failed (' + r.status + ')'));
          err.status = r.status;
          throw err;
        }
        return data;
      });
    });
  }

  /* ---------- admin plugin wrappers (user & role management) ---------- */
  function adminCall(method, payload) {
    if (A.mode !== 'server' || !makeClient()) return Promise.reject(Object.assign(new Error('User management needs the Better Auth server. Start it with `npm start` in server/.'), { offline: true }));
    if (!A.client.admin || typeof A.client.admin[method] !== 'function') return Promise.reject(new Error('Better Auth admin client is not available.'));
    return Promise.resolve(A.client.admin[method](payload)).then(function (res) {
      if (res && res.error) throw new Error(res.error.message || 'Admin request failed');
      return res ? res.data : null;
    });
  }
  A.admin = {
    listUsers: function (query) { return adminCall('listUsers', { query: query || { limit: 100, sortBy: 'createdAt', sortDirection: 'asc' } }); },
    createUser: function (payload) { return adminCall('createUser', payload); },
    setRole: function (payload) { return adminCall('setRole', payload); },
    banUser: function (payload) { return adminCall('banUser', payload); },
    unbanUser: function (payload) { return adminCall('unbanUser', payload); },
    removeUser: function (payload) { return adminCall('removeUser', payload); }
  };

  /* ---------- login screen ---------- */
  A.login = { form: null, email: null, password: null, error: null, submit: null, toggle: null };
  function loginError(msg) {
    var el = A.login.error;
    if (!el) return;
    if (!msg) { el.hidden = true; el.textContent = ''; return; }
    el.textContent = msg; el.hidden = false;
  }
  function loginBusy(on) {
    var b = A.login.submit;
    if (!b) return;
    b.disabled = !!on; b.classList.toggle('is-busy', !!on);
    var lbl = b.querySelector('.btn-label');
    if (lbl) lbl.textContent = on ? 'Signing in…' : 'Sign in';
  }
  function showLogin(message) {
    var el = document.getElementById('login');
    if (!el) return;
    el.hidden = false;
    var app = document.getElementById('app'); if (app) app.hidden = true;
    var mh = document.getElementById('mHead'); if (mh) mh.hidden = true;
    var mt = document.getElementById('mTabs'); if (mt) mt.hidden = true;
    document.body.dataset.auth = 'signedout';
    document.title = 'Sign in · Airtracking';
    if (message) loginError(message);
    setTimeout(function () { if (A.login.email && !el.hidden) { try { A.login.email.focus({ preventScroll: true }); } catch (e) { } } }, 80);
  }
  function hideLogin() {
    var el = document.getElementById('login');
    if (el) el.hidden = true;
    var app = document.getElementById('app'); if (app) app.hidden = false;
    var mt = document.getElementById('mTabs'); if (mt) mt.hidden = false;
    var mh = document.getElementById('mHead'); if (mh) mh.hidden = false;
    document.body.dataset.auth = 'signedin';
    document.title = 'Airtracking · Water Quality Control — Kota Malang';
  }

  function buildDemoAccounts() {
    var box = document.getElementById('loginDemo');
    var list = Array.isArray(CFG.demoAccounts) ? CFG.demoAccounts : [];
    if (!box) return;
    if (CFG.showDemoAccounts === false || !list.length) { box.hidden = true; return; }
    box.hidden = false;
    var rows = document.querySelector('#loginDemoList');
    if (!rows) return;
    rows.innerHTML = list.map(function (a) {
      return '<button type="button" class="demo-acc" data-login-email="' + esc(a.email) + '" data-login-pass="' + esc(a.password) + '">' +
        '<span class="demo-role">' + esc(a.role || 'Account') + '</span><span class="demo-mail">' + esc(a.email) + '</span><span class="demo-fill">Use ' + ic('arrow-right') + '</span></button>';
    }).join('');
  }

  function signIn(email, password) {
    if (A.signInBusy) return Promise.reject(new Error('Sign in already in progress.'));
    if (!A.apiBase) return Promise.reject(new Error('Auth server URL is not configured. Open the dashboard through the server (npm start in server/).'));
    if (!makeClient()) return Promise.reject(new Error('Better Auth client failed to load. Run `npm run build:client` in server/.'));
    A.signInBusy = true; loginBusy(true); loginError('');
    return Promise.resolve(A.client.signIn.email({ email: email, password: password })).then(function (res) {
      if (res && res.error) throw new Error(res.error.message || 'Sign in failed.');
      return probeSession(6000);
    }).then(function (sess) {
      A.signInBusy = false; loginBusy(false);
      if (!sess || !sess.user) throw new Error('Signed in, but no session was returned. Check that cookies are allowed for this origin.');
      A.error = null;
      applySession(sess, 'server');
      if (A.login.password) A.login.password.value = '';
      if (window.AT_APP && window.AT_APP.start) window.AT_APP.start();
      return A.user;
    }).catch(function (err) {
      A.signInBusy = false; loginBusy(false);
      var msg = err && err.message ? err.message : 'Sign in failed.';
      if (/Failed to fetch|NetworkError|Load failed|abort/i.test(msg)) msg = 'Cannot reach the auth server at ' + (A.apiBase || 'this origin') + '. Is `npm start` running in server/?';
      loginError(msg);
      throw err;
    });
  }

  function signOut() {
    if (A.mode === 'server') {
      /* Drop the cached settings copy so the next account starts from its own server view. */
      try { localStorage.removeItem('at.settings.v1'); } catch (e) { }
      var go = function () { location.reload(); };
      if (A.client) Promise.resolve(A.client.signOut()).catch(function () { }).then(go, go); else go();
    } else {
      if (window.AT_APP && window.AT_APP.toast) window.AT_APP.toast('Offline demo session — start the auth server (npm start in server/) to sign in.');
    }
  }

  function wireLogin() {
    A.login.form = document.getElementById('loginForm');
    A.login.email = document.getElementById('loginEmail');
    A.login.password = document.getElementById('loginPassword');
    A.login.error = document.getElementById('loginError');
    A.login.submit = document.getElementById('loginSubmit');
    A.login.toggle = document.getElementById('loginPwToggle');
    buildDemoAccounts();
    if (!A.login.form) return;
    A.login.form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = (A.login.email.value || '').trim(), pw = A.login.password.value || '';
      if (!email || !pw) { loginError('Enter your email and password.'); (email ? A.login.password : A.login.email).focus(); return; }
      signIn(email, pw).catch(function () { });
    });
    if (A.login.toggle) A.login.toggle.addEventListener('click', function () {
      var show = A.login.password.type === 'password';
      A.login.password.type = show ? 'text' : 'password';
      A.login.toggle.setAttribute('aria-pressed', String(show));
      A.login.toggle.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
      var use = A.login.toggle.querySelector('use'); if (use) use.setAttribute('href', show ? '#i-eye-off' : '#i-eye');
      A.login.password.focus();
    });
    [A.login.email, A.login.password].forEach(function (inp) {
      inp.addEventListener('input', function () { if (A.login.error && !A.login.error.hidden) loginError(''); });
    });
    var demo = document.getElementById('loginDemoList');
    if (demo) demo.addEventListener('click', function (e) {
      var b = e.target.closest('[data-login-email]'); if (!b) return;
      A.login.email.value = b.dataset.loginEmail; A.login.password.value = b.dataset.loginPass;
      loginError(''); A.login.submit.focus();
    });
  }

  /* ---------- boot ---------- */
  function offline(err) {
    A.error = err && err.message ? err.message : 'unreachable';
    var required = (CFG.mode || 'auto') === 'required';
    if (required) {
      A.offline = true;
      applySession(null, 'offline');
      var where = A.apiBase || 'this origin';
      showLogin('Can’t reach the Better Auth server at ' + where + '. Start it with `cd server && npm start`, then reload.');
      resolveOnce(null);
      return;
    }
    var role = normalizeRole(CFG.demoRole || 'admin');
    var demo = {
      user: { id: 'local-demo', name: CFG.demoName || 'Local Demo', email: 'demo@browser.local', role: role },
      session: { id: 'local-demo', expiresAt: new Date(Date.now() + 86400000).toISOString() }
    };
    applySession(demo, 'demo');
    resolveOnce(demo);
  }

  function init() {
    wireLogin();
    if (!A.apiBase) { offline(new Error('No auth server on this origin')); return; }
    if (!VENDOR || !VENDOR.createAuthClient) { offline(new Error('Better Auth client bundle missing')); return; }
    makeClient();
    probeSession(4500).then(function (data) {
      if (data && data.user) { A.error = null; applySession(data, 'server'); resolveOnce(data); }
      else { applySession(null, 'server'); resolveOnce(null); }
    }).catch(function (err) { offline(err); });
  }

  window.AT_AUTH = A;
  init();
})();
