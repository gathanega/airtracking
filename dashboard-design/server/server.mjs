/*
 * Airtracking · auth + settings + static dashboard server.
 *
 *   npm start  →  http://localhost:3000
 *
 * Routes:
 *   /api/auth/*   Better Auth (sign-in, session, admin user management)
 *   /api/settings GET / PUT — shared dashboard settings (stations, networks, map, ESP)
 *   /api/health   GET — liveness probe
 *   /*            static files from the dashboard-design folder (never /server)
 */
import http from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { toNodeHandler, fromNodeHeaders } from 'better-auth/node';
import { auth, db, baseURL, port, trustedOrigins, dashboardDir } from './auth.mjs';
import { migrate } from './migrate.mjs';
import { runSeed } from './seed.mjs';

const authHandler = toNodeHandler(auth);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8'
};
const MAX_BODY = 256 * 1024;
const CORS_ORIGINS = new Set([baseURL].concat(trustedOrigins).map(function (o) { return o.replace(/\/+$/, ''); }));

function sendJson(res, status, payload, extra) {
  const body = JSON.stringify(payload);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  }, extra || {}));
  res.end(body);
}

function applyCors(req, res) {
  const origin = req.headers.origin;
  if (origin && CORS_ORIGINS.has(origin.replace(/\/+$/, ''))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET,PUT,OPTIONS');
    res.setHeader('Vary', 'Origin');
  }
}

function readJsonBody(req) {
  return new Promise(function (resolve, reject) {
    let size = 0;
    const chunks = [];
    req.on('data', function (chunk) {
      size += chunk.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('Payload too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', function () {
      if (!chunks.length) { resolve(null); return; }
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (e) { reject(Object.assign(new Error('Invalid JSON body'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

async function currentSession(req) {
  try {
    const s = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
    return s && s.user ? s : null;
  } catch (e) {
    return null;
  }
}

async function allowed(user, permissions) {
  try {
    const r = await auth.api.userHasPermission({ body: { role: user.role || 'viewer', permissions: permissions } });
    return !!(r && r.success);
  } catch (e) {
    return false;
  }
}

/* ---------- settings validation ---------- */
function isStr(v, min, max) { return typeof v === 'string' && v.length >= min && v.length <= max; }
function isNum(v) { return typeof v === 'number' && Number.isFinite(v); }

export function validateSettings(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return 'Settings must be a JSON object.';
  if (!Array.isArray(s.stations) || s.stations.length < 1 || s.stations.length > 50) return 'stations must contain 1–50 items.';
  if (!Array.isArray(s.networks) || s.networks.length > 200) return 'networks must be a list of at most 200 items.';
  const stationIds = new Set();
  for (const st of s.stations) {
    if (!st || typeof st !== 'object') return 'Each station must be an object.';
    if (!isStr(st.id, 2, 32) || stationIds.has(st.id)) return 'Station id must be unique (2–32 chars).';
    stationIds.add(st.id);
    if (!isStr(st.name, 1, 100)) return 'Station name is required.';
    if (!isStr(st.loc, 0, 32)) return 'Station location code is invalid.';
    if (!isStr(st.kind, 0, 60)) return 'Station type is invalid.';
    if (!isNum(st.lat) || st.lat < -8.0 || st.lat > -7.906) return 'Station latitude is outside the Kota Malang imagery bounds (-8.000 … -7.906).';
    if (!isNum(st.lng) || st.lng < 112.585 || st.lng > 112.6535) return 'Station longitude is outside the Kota Malang imagery bounds (112.585 … 112.6535).';
    if (typeof st.active !== 'boolean') return 'Station active flag must be a boolean.';
    if (typeof st.token !== 'string' || st.token.length < 12 || st.token.length > 96) return 'Station credential must be 12–96 characters.';
  }
  const netIds = new Set();
  for (const n of s.networks) {
    if (!n || typeof n !== 'object') return 'Each network must be an object.';
    if (!isStr(n.id, 1, 40) || netIds.has(n.id)) return 'Network id must be unique.';
    netIds.add(n.id);
    if (!isStr(n.ssid, 1, 64)) return 'Network SSID is required (max 64 chars).';
    if (typeof n.password !== 'string' || n.password.length > 128) return 'Network password is invalid.';
    if (['wpa2', 'wpa3', 'open'].indexOf(n.security) < 0) return 'Network security must be wpa2, wpa3 or open.';
    if (!isStr(n.band, 0, 16)) return 'Network band is invalid.';
    if (!isNum(n.priority)) return 'Network priority must be a number.';
    if (!Array.isArray(n.stations) || n.stations.some(function (id) { return !stationIds.has(id); })) return 'Network station assignments must reference existing stations.';
    if (typeof n.hidden !== 'boolean') return 'Network hidden flag must be a boolean.';
  }
  if (!s.map || typeof s.map !== 'object') return 'map settings are required.';
  if (['satellite', 'street'].indexOf(s.map.layer) < 0) return 'map.layer must be satellite or street.';
  if (!isNum(s.map.zoom) || s.map.zoom < 1 || s.map.zoom > 1.6) return 'map.zoom must be between 1 and 1.6.';
  if (typeof s.map.labels !== 'boolean') return 'map.labels must be a boolean.';
  if (!s.esp || typeof s.esp !== 'object') return 'esp settings are required.';
  if (!isStr(s.esp.server, 1, 300)) return 'ESP ingest server address is required.';
  if (['http', 'mqtt'].indexOf(s.esp.protocol) < 0) return 'ESP protocol must be http or mqtt.';
  if (!isNum(s.esp.interval) || s.esp.interval < 60 || s.esp.interval > 86400) return 'ESP interval must be 60–86400 seconds.';
  if (!isStr(s.esp.mqttTopic, 1, 120)) return 'ESP MQTT topic is invalid.';
  return null;
}

function redactCredentials(settings) {
  const copy = JSON.parse(JSON.stringify(settings));
  copy.stations.forEach(function (st) { st.token = ''; });
  copy.networks.forEach(function (n) { n.password = ''; });
  return copy;
}

/* ---------- /api/settings ---------- */
async function handleSettings(req, res) {
  applyCors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  const sess = await currentSession(req);
  if (!sess) { sendJson(res, 401, { error: 'Not signed in.' }); return; }
  const user = sess.user;

  if (req.method === 'GET') {
    if (!(await allowed(user, { settings: ['read'] }))) { sendJson(res, 403, { error: 'Your role cannot read settings.' }); return; }
    const canSecrets = await allowed(user, { credential: ['read'] });
    const row = db.prepare('SELECT json, updated_at, updated_by FROM app_settings WHERE id = 1').get();
    if (!row) { sendJson(res, 200, { settings: null, updatedAt: null, updatedBy: null, canReadCredentials: canSecrets }); return; }
    let settings = null;
    try { settings = JSON.parse(row.json); } catch (e) { settings = null; }
    if (settings && !canSecrets) settings = redactCredentials(settings);
    sendJson(res, 200, { settings: settings, updatedAt: row.updated_at, updatedBy: row.updated_by, canReadCredentials: canSecrets });
    return;
  }

  if (req.method === 'PUT') {
    if (!(await allowed(user, { settings: ['update'] }))) { sendJson(res, 403, { error: 'Your role is read-only.' }); return; }
    let body;
    try { body = await readJsonBody(req); }
    catch (e) { sendJson(res, e.status || 400, { error: e.message }); return; }
    const incoming = body && body.settings ? body.settings : body;
    const serialized = JSON.stringify(incoming);
    if (serialized.length > 180000) { sendJson(res, 413, { error: 'Settings document is too large.' }); return; }
    const invalid = validateSettings(incoming);
    if (invalid) { sendJson(res, 400, { error: invalid }); return; }
    const doc = Object.assign({}, incoming, { version: incoming.version === 1 ? 1 : 2 });
    const now = new Date().toISOString();
    db.prepare('INSERT INTO app_settings (id, json, updated_at, updated_by) VALUES (1, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at, updated_by = excluded.updated_by')
      .run(JSON.stringify(doc), now, user.email);
    sendJson(res, 200, { ok: true, updatedAt: now, updatedBy: user.email });
    return;
  }

  sendJson(res, 405, { error: 'Method not allowed.' }, { Allow: 'GET, PUT, OPTIONS' });
}

/* ---------- static files ---------- */
function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { Allow: 'GET, HEAD' }); res.end(); return; }
  let rel;
  try { rel = decodeURIComponent(pathname); } catch (e) { res.writeHead(400); res.end('Bad request'); return; }
  if (rel.endsWith('/')) rel += 'index.html';
  const normalized = rel.replace(/\\/g, '/');
  const segments = normalized.split('/').filter(Boolean);
  /* Never expose the auth server, its database, secrets, or dotfiles. */
  if (segments.some(function (s) { return s.startsWith('.') || s === 'node_modules'; }) || segments[0] === 'server') {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found'); return;
  }
  const file = path.resolve(dashboardDir, '.' + (normalized.startsWith('/') ? normalized : '/' + normalized));
  const rootWithSep = dashboardDir.endsWith(path.sep) ? dashboardDir : dashboardDir + path.sep;
  if (file !== dashboardDir && !file.startsWith(rootWithSep)) { res.writeHead(403); res.end('Forbidden'); return; }
  if (!existsSync(file) || !statSync(file).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found'); return; }
  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const longCache = ['.woff2', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico'].indexOf(ext) >= 0;
  const stat = statSync(file);
  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': stat.size,
    'Cache-Control': longCache ? 'public, max-age=86400' : 'no-cache',
    'X-Content-Type-Options': 'nosniff'
  });
  if (req.method === 'HEAD') { res.end(); return; }
  createReadStream(file).pipe(res);
}

/* ---------- request handler ---------- */
async function handler(req, res) {
  const url = new URL(req.url, baseURL);
  const pathname = url.pathname;

  if (pathname === '/api/health') {
    applyCors(req, res);
    sendJson(res, 200, { ok: true, service: 'airtracking-auth', auth: 'better-auth', time: new Date().toISOString() });
    return;
  }
  if (pathname === '/api/auth' || pathname.startsWith('/api/auth/')) {
    return authHandler(req, res);
  }
  if (pathname === '/api/settings') {
    await handleSettings(req, res);
    return;
  }
  if (pathname.startsWith('/api/')) { sendJson(res, 404, { error: 'Unknown API route.' }); return; }
  serveStatic(req, res, pathname);
}

/* ---------- boot ---------- */
await migrate();
const userCount = db.prepare('SELECT COUNT(*) AS n FROM user').get().n;
if (userCount === 0 && process.env.SEED_USERS !== 'false') {
  console.log('No users yet — seeding initial accounts…');
  await runSeed();
}

http.createServer(function (req, res) {
  handler(req, res).catch(function (err) {
    console.error('[error]', err);
    if (!res.headersSent) sendJson(res, 500, { error: 'Internal server error.' });
    else res.end();
  });
}).listen(port, function () {
  console.log('');
  console.log('  Airtracking dashboard + Better Auth');
  console.log('  → ' + baseURL + '  (dashboard and /api/auth on the same origin)');
  console.log('  → database: ' + path.join('server', 'data', 'auth.db'));
  console.log('  Initial accounts: admin@airtracking.local / Admin#2026!  ·  operator@airtracking.local / Operator#2026!  ·  viewer@airtracking.local / Viewer#2026!');
  console.log('');
});
