/*
 * Airtracking · Better Auth instance (email + password, admin plugin with custom roles).
 * Database: Node's built-in SQLite (node:sqlite), no native addon needed.
 */
import { betterAuth } from 'better-auth';
import { admin } from 'better-auth/plugins';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ac, roles, DEFAULT_ROLE } from './permissions.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

export const dashboardDir = path.resolve(here, '..');
export const serverDir = here;

export const port = Number(process.env.PORT || 3000);
export const baseURL = (process.env.BETTER_AUTH_URL || `http://localhost:${port}`).replace(/\/+$/, '');
const explicitOrigins = (process.env.TRUSTED_ORIGINS || '')
  .split(',').map(function (s) { return s.trim(); }).filter(Boolean);

/* While BETTER_AUTH_URL points at localhost, also trust loopback and this
   machine's LAN IPv4 addresses on the same port so a phone on the same network
   can sign in through http://<lan-ip>:<port>. Public deployments only trust
   BETTER_AUTH_URL plus the explicit TRUSTED_ORIGINS list. */
function localOrigins() {
  let host = '';
  try { host = new URL(baseURL).hostname; } catch (e) { return []; }
  if (!/^(localhost|127(?:\.\d{1,3}){3}|\[?::1\]?)$/i.test(host)) return [];
  const out = new Set([`http://localhost:${port}`, `http://127.0.0.1:${port}`, `http://[::1]:${port}`]);
  const nets = os.networkInterfaces();
  Object.keys(nets).forEach(function (name) {
    (nets[name] || []).forEach(function (n) {
      if (n.family === 'IPv4' && !n.internal) out.add(`http://${n.address}:${port}`);
    });
  });
  return Array.from(out);
}

export const trustedOrigins = Array.from(new Set(explicitOrigins.concat(localOrigins())));

const dataDir = path.resolve(here, process.env.DATA_DIR || 'data');
export const dbPath = path.resolve(here, process.env.DB_PATH || path.join(dataDir, 'auth.db'));
mkdirSync(path.dirname(dbPath), { recursive: true });

/* Secret: BETTER_AUTH_SECRET if set, otherwise a generated secret persisted next to the DB. */
function loadSecret() {
  const fromEnv = process.env.BETTER_AUTH_SECRET;
  if (fromEnv && fromEnv.length >= 32) return fromEnv;
  const file = path.join(path.dirname(dbPath), '.auth-secret');
  if (existsSync(file)) {
    const saved = readFileSync(file, 'utf8').trim();
    if (saved.length >= 32) return saved;
  }
  const secret = randomBytes(32).toString('hex');
  writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

/* Dashboard configuration shared by all signed-in users (one JSON document). */
db.exec(`CREATE TABLE IF NOT EXISTS app_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  updated_by TEXT
)`);

export const auth = betterAuth({
  appName: 'Airtracking',
  baseURL,
  secret: loadSecret(),
  database: db,
  trustedOrigins: [baseURL, ...trustedOrigins],
  emailAndPassword: {
    enabled: true,
    disableSignUp: process.env.ALLOW_SIGNUP !== '1',
    minPasswordLength: 10,
    maxPasswordLength: 128,
    autoSignIn: false
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, /* 7 days */
    updateAge: 60 * 60 * 24
  },
  plugins: [
    admin({
      ac,
      roles,
      defaultRole: DEFAULT_ROLE
    })
  ]
});

/* Deterministic default device key derived from a seed, so screenshots/tests are stable. */
export function derivedToken(seed) {
  return 'atk_' + createHash('sha256').update('airtracking-key:' + seed).digest('hex').slice(0, 28);
}
