/*
 * End-to-end API test for the Airtracking auth + settings server.
 *
 *   npm test
 *
 * Spawns server.mjs on a throwaway port with a temporary SQLite database, checks
 * login, roles, settings redaction/validation, admin user management and static
 * file exposure, then shuts it down. Nothing in server/data is touched.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.TEST_PORT || 3999);
const BASE = 'http://localhost:' + PORT;
const dir = mkdtempSync(path.join(tmpdir(), 'airtracking-test-'));
const dbPath = path.join(dir, 'auth.db');

let passed = 0, failed = 0;
function check(name, cond, detail) {
  if (cond) { passed += 1; console.log('  ok   ' + name); }
  else { failed += 1; console.log('  FAIL ' + name + (detail ? ' — ' + detail : '')); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const child = spawn(process.execPath, ['server.mjs'], {
  cwd: here,
  env: { ...process.env, PORT: String(PORT), BETTER_AUTH_URL: BASE, DB_PATH: dbPath, TRUSTED_ORIGINS: '', SEED_USERS: 'true' },
  stdio: ['ignore', 'pipe', 'pipe']
});
let log = '';
child.stdout.on('data', (d) => { log += d; });
child.stderr.on('data', (d) => { log += d; });

async function waitForHealth() {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(BASE + '/api/health');
      if (r.ok) return true;
    } catch (e) { /* not up yet */ }
    if (child.exitCode !== null) return false;
    await sleep(150);
  }
  return false;
}

function cookieFrom(res) {
  const list = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [res.headers.get('set-cookie')].filter(Boolean);
  return list.map((c) => c.split(';')[0]).filter(Boolean).join('; ');
}

async function signIn(email, password) {
  const r = await fetch(BASE + '/api/auth/sign-in/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: BASE },
    body: JSON.stringify({ email, password })
  });
  return { status: r.status, body: await r.json().catch(() => null), cookie: cookieFrom(r) };
}

async function req(method, url, cookie, body) {
  const headers = { Origin: BASE, Accept: 'application/json' };
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const r = await fetch(BASE + url, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch (e) { json = null; }
  return { status: r.status, json, text, headers: r.headers };
}

async function main() {
  const up = await waitForHealth();
  if (!up) { console.error(log); throw new Error('Server did not start'); }

  console.log('\nstatic files');
  check('GET / serves the dashboard', (await fetch(BASE + '/')).status === 200);
  check('GET /server/server.mjs is blocked', (await fetch(BASE + '/server/server.mjs')).status === 404);
  check('GET /.env is blocked', (await fetch(BASE + '/.env')).status === 404);
  check('path traversal is blocked', (await fetch(BASE + '/..%2fserver%2fserver.mjs')).status === 404);

  console.log('\nsession & sign-in');
  check('anonymous get-session has no user', ((await req('GET', '/api/auth/get-session', '')).json || {}).user == null);
  const bad = await signIn('admin@airtracking.local', 'wrong-password');
  check('wrong password is rejected with 401', bad.status === 401, 'status ' + bad.status + ' ' + JSON.stringify(bad.body));
  const admin = await signIn('admin@airtracking.local', 'Admin#2026!');
  const operator = await signIn('operator@airtracking.local', 'Operator#2026!');
  const viewer = await signIn('viewer@airtracking.local', 'Viewer#2026!');
  check('admin signs in', admin.status === 200 && !!admin.cookie, JSON.stringify(admin.body));
  check('operator signs in', operator.status === 200 && !!operator.cookie);
  check('viewer signs in', viewer.status === 200 && !!viewer.cookie);
  const sess = await req('GET', '/api/auth/get-session', admin.cookie);
  check('session reports admin role', sess.json && sess.json.user && sess.json.user.role === 'admin', JSON.stringify(sess.json));

  console.log('\nsettings: admin');
  const aGet = await req('GET', '/api/settings', admin.cookie);
  check('admin GET /api/settings 200', aGet.status === 200);
  check('admin can read credentials', aGet.json && aGet.json.canReadCredentials === true);
  const adoc = aGet.json && aGet.json.settings;
  check('settings include 12 stations, 3 networks (v2)', adoc && adoc.version === 2 && adoc.stations.length === 12 && adoc.networks.length === 3);
  check('stations carry distinct six-decimal survey points', adoc && adoc.stations.every((s) => s.lat === Math.round(s.lat * 1e6) / 1e6 && s.lng === Math.round(s.lng * 1e6) / 1e6) && new Set(adoc.stations.map((s) => s.lat + ',' + s.lng)).size === 12);
  check('station tokens are present for admin', adoc && adoc.stations.every((s) => typeof s.token === 'string' && s.token.length >= 12));
  check('network passwords are present for admin', adoc && adoc.networks.some((n) => n.password === 'lab-air-2026'));

  const edited = JSON.parse(JSON.stringify(adoc));
  edited.map.zoom = 1.25;
  edited.networks.push({ id: 'net-test', ssid: 'Test Net', password: 'rahasia-123', security: 'wpa2', band: '2.4 GHz', hidden: false, priority: 4, stations: ['AIR-01'], note: 'test' });
  const aPut = await req('PUT', '/api/settings', admin.cookie, { settings: edited });
  check('admin PUT /api/settings 200', aPut.status === 200, JSON.stringify(aPut.json));
  const aGet2 = await req('GET', '/api/settings', admin.cookie);
  check('PUT persisted (zoom 1.25, 12 stations, v2, 4 networks)', aGet2.json.settings.map.zoom === 1.25 && aGet2.json.settings.version === 2 && aGet2.json.settings.stations.length === 12 && aGet2.json.settings.networks.length === 4);
  check('updatedBy records admin email', aGet2.json.updatedBy === 'admin@airtracking.local', String(aGet2.json.updatedBy));

  const badDoc = JSON.parse(JSON.stringify(edited));
  badDoc.stations[0].lat = 10;
  const aBad = await req('PUT', '/api/settings', admin.cookie, { settings: badDoc });
  check('out-of-bounds latitude rejected with 400', aBad.status === 400, JSON.stringify(aBad.json));
  const badDoc2 = JSON.parse(JSON.stringify(edited));
  badDoc2.esp.interval = 5;
  check('interval below 60 s rejected with 400', (await req('PUT', '/api/settings', admin.cookie, { settings: badDoc2 })).status === 400);
  const badDoc3 = JSON.parse(JSON.stringify(edited));
  badDoc3.networks[0].ssid = '';
  check('empty SSID rejected with 400', (await req('PUT', '/api/settings', admin.cookie, { settings: badDoc3 })).status === 400);

  console.log('\nsettings: operator');
  const oGet = await req('GET', '/api/settings', operator.cookie);
  check('operator GET /api/settings 200 with credentials', oGet.status === 200 && oGet.json.canReadCredentials === true);
  const odoc = JSON.parse(JSON.stringify(oGet.json.settings));
  odoc.map.labels = false;
  const oPut = await req('PUT', '/api/settings', operator.cookie, { settings: odoc });
  check('operator PUT /api/settings 200', oPut.status === 200, JSON.stringify(oPut.json));
  check('operator change persisted', (await req('GET', '/api/settings', admin.cookie)).json.settings.map.labels === false);

  console.log('\nsettings: viewer');
  const vGet = await req('GET', '/api/settings', viewer.cookie);
  check('viewer GET /api/settings 200', vGet.status === 200);
  check('viewer cannot read credentials', vGet.json && vGet.json.canReadCredentials === false);
  check('viewer sees redacted tokens', vGet.json.settings.stations.every((s) => s.token === ''));
  check('viewer sees redacted WiFi passwords', vGet.json.settings.networks.every((n) => n.password === ''));
  check('viewer still sees non-secret fields', vGet.json.settings.stations[0].name === 'Jembatan Pasar Dinoyo' && vGet.json.settings.map.zoom === 1.25);
  const vPut = await req('PUT', '/api/settings', viewer.cookie, { settings: odoc });
  check('viewer PUT is 403', vPut.status === 403, 'status ' + vPut.status);
  const noAuthPut = await req('PUT', '/api/settings', '', { settings: odoc });
  check('anonymous PUT is 401', noAuthPut.status === 401, 'status ' + noAuthPut.status);

  console.log('\nadmin plugin: users & roles');
  const list = await req('GET', '/api/auth/admin/list-users?limit=100&sortBy=createdAt&sortDirection=asc', admin.cookie);
  check('admin list-users 200 with 3 users', list.status === 200 && Array.isArray(list.json.users) && list.json.users.length === 3, 'status ' + list.status + ' ' + list.text.slice(0, 160));
  check('operator list-users is denied', (await req('GET', '/api/auth/admin/list-users?limit=100', operator.cookie)).status === 403);
  check('viewer list-users is denied', (await req('GET', '/api/auth/admin/list-users?limit=100', viewer.cookie)).status === 403);

  const email = 'dewi.test@airtracking.local';
  const created = await req('POST', '/api/auth/admin/create-user', admin.cookie, { name: 'Dewi Test', email, password: 'DewiTest#2026!', role: 'operator' });
  check('admin creates operator user', created.status === 200 && created.json && created.json.user && created.json.user.email === email, 'status ' + created.status + ' ' + created.text.slice(0, 200));
  const newId = created.json && created.json.user && created.json.user.id;
  const dewi = await signIn(email, 'DewiTest#2026!');
  check('new user can sign in as operator', dewi.status === 200 && dewi.cookie, 'status ' + dewi.status);
  check('new user can edit settings', (await req('PUT', '/api/settings', dewi.cookie, { settings: odoc })).status === 200);
  check('new user cannot list users', (await req('GET', '/api/auth/admin/list-users?limit=10', dewi.cookie)).status === 403);

  const setRole = await req('POST', '/api/auth/admin/set-role', admin.cookie, { userId: newId, role: 'viewer' });
  check('admin changes role to viewer', setRole.status === 200, 'status ' + setRole.status + ' ' + setRole.text.slice(0, 160));
  const dewi2 = await signIn(email, 'DewiTest#2026!');
  check('role change applies on next sign-in (PUT now 403)', (await req('PUT', '/api/settings', dewi2.cookie, { settings: odoc })).status === 403);

  const ban = await req('POST', '/api/auth/admin/ban-user', admin.cookie, { userId: newId, banReason: 'test' });
  check('admin bans user', ban.status === 200, 'status ' + ban.status + ' ' + ban.text.slice(0, 160));
  const banned = await signIn(email, 'DewiTest#2026!');
  check('banned user cannot sign in', banned.status === 403, 'status ' + banned.status + ' ' + JSON.stringify(banned.body));
  check('admin unbans user', (await req('POST', '/api/auth/admin/unban-user', admin.cookie, { userId: newId })).status === 200);
  check('unbanned user can sign in again', (await signIn(email, 'DewiTest#2026!')).status === 200);

  const removed = await req('POST', '/api/auth/admin/remove-user', admin.cookie, { userId: newId });
  check('admin removes user', removed.status === 200, 'status ' + removed.status + ' ' + removed.text.slice(0, 160));
  check('removed user cannot sign in', (await signIn(email, 'DewiTest#2026!')).status !== 200);

  console.log('\nsign-out');
  const out = await req('POST', '/api/auth/sign-out', admin.cookie, {});
  check('sign-out succeeds', out.status === 200, 'status ' + out.status);
  const after = await req('GET', '/api/auth/get-session', admin.cookie);
  check('old session cookie is no longer valid', !after.json || after.json.user == null);
  check('old cookie cannot read settings', (await req('GET', '/api/settings', admin.cookie)).status === 401);
}

let exitCode = 1;
try {
  await main();
  exitCode = failed ? 1 : 0;
} catch (err) {
  console.error('\nTest run failed:', err && err.message ? err.message : err);
  console.error(log.split('\n').slice(-15).join('\n'));
  exitCode = 1;
} finally {
  child.kill();
  await sleep(250);
  try { if (existsSync(dir)) rmSync(dir, { recursive: true, force: true }); } catch (e) { /* ignore */ }
}
console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(exitCode);
