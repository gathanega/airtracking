/*
 * Seeds three initial accounts (admin, operator, viewer) and the initial dashboard
 * settings. Idempotent: existing users keep their password; initial passwords can be
 * overridden with SEED_*_PASSWORD. Set SEED_USERS=false to skip the accounts.
 *
 * The CLI (`npm run seed`) migrates first. server.mjs imports runSeed() for a
 * first-run database that has no users yet.
 */
import { pathToFileURL } from 'node:url';
import { hashPassword } from 'better-auth/crypto';
import { createHash, randomUUID } from 'node:crypto';

export const INITIAL_ACCOUNTS = [
  { name: 'Ayu Admin', email: (process.env.SEED_ADMIN_EMAIL || 'admin@airtracking.local').toLowerCase(), password: process.env.SEED_ADMIN_PASSWORD || 'Admin#2026!', role: 'admin' },
  { name: 'Bima Operator', email: (process.env.SEED_OPERATOR_EMAIL || 'operator@airtracking.local').toLowerCase(), password: process.env.SEED_OPERATOR_PASSWORD || 'Operator#2026!', role: 'operator' },
  { name: 'Citra Viewer', email: (process.env.SEED_VIEWER_EMAIL || 'viewer@airtracking.local').toLowerCase(), password: process.env.SEED_VIEWER_PASSWORD || 'Viewer#2026!', role: 'viewer' }
];

function nowIso() { return new Date().toISOString(); }

function seedStaffToken(seed) {
  /* Deterministic initial device key so screenshots and tests stay stable. */
  return 'atk_' + createHash('sha256').update('airtracking-key:' + seed).digest('hex').slice(0, 28);
}

export async function runSeed(options) {
  const opts = options || {};
  const log = opts.silent ? function () {} : console.log;
  const { db } = await import('./auth.mjs');

  const results = [];
  for (const acc of INITIAL_ACCOUNTS) {
    const row = db.prepare('SELECT id, role FROM user WHERE email = ?').get(acc.email);
    if (row) {
      if (row.role !== acc.role) db.prepare('UPDATE user SET role = ?, updatedAt = ? WHERE id = ?').run(acc.role, nowIso(), row.id);
      results.push({ email: acc.email, role: acc.role, created: false });
      continue;
    }
    const id = randomUUID();
    const now = nowIso();
    const hash = await hashPassword(acc.password);
    db.prepare('INSERT INTO user (id, name, email, emailVerified, image, createdAt, updatedAt, role, banned) VALUES (?, ?, ?, 0, NULL, ?, ?, ?, 0)')
      .run(id, acc.name, acc.email, now, now, acc.role);
    db.prepare('INSERT INTO account (id, accountId, providerId, userId, password, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), id, 'credential', id, hash, now, now);
    results.push({ email: acc.email, role: acc.role, created: true });
  }

  const existingSettings = db.prepare('SELECT id FROM app_settings WHERE id = 1').get();
  if (!existingSettings) {
    const seed = {
      version: 2,
      stations: [
        { id: 'AIR-01', name: 'Jembatan Pasar Dinoyo', loc: 'LOK-01', kind: 'River bridge', place: 'Tlogomas, Lowokwaru', lat: -7.935782, lng: 112.609212, pinW: 'left', pinT: 'top', active: true, token: seedStaffToken('AIR-01') },
        { id: 'AIR-02', name: 'Bantaran Vinolia', loc: 'LOK-02', kind: 'Riverbank', place: 'Dinoyo, Lowokwaru', lat: -7.939337, lng: 112.611580, pinW: 'left', pinT: 'left', active: true, token: seedStaffToken('AIR-02') },
        { id: 'AIR-03', name: 'Jembatan Vinolia', loc: 'LOK-03', kind: 'River bridge', place: 'Dinoyo, Lowokwaru', lat: -7.939572, lng: 112.611890, pinW: 'right', pinT: 'right', active: true, token: seedStaffToken('AIR-03') },
        { id: 'AIR-04', name: 'Bantaran Jatimulyo', loc: 'LOK-04', kind: 'Riverbank', place: 'Jatimulyo, Lowokwaru', lat: -7.941945, lng: 112.612740, pinW: 'left', pinT: 'left', active: true, token: seedStaffToken('AIR-04') },
        { id: 'AIR-05', name: 'Kali Brantas Gang 5', loc: 'LOK-05', kind: 'River stream', place: 'Dinoyo, Lowokwaru', lat: -7.942863, lng: 112.612661, pinW: 'left', pinT: 'left', active: true, token: seedStaffToken('AIR-05') },
        { id: 'AIR-06', name: 'Kali Brantas Dinoyo', loc: 'LOK-06', kind: 'River stream', place: 'Dinoyo, Lowokwaru', lat: -7.943456, lng: 112.612777, pinW: 'bottom-right', pinT: 'right', active: true, token: seedStaffToken('AIR-06') },
        { id: 'AIR-07', name: 'Bantaran Dinoyo Timur', loc: 'LOK-07', kind: 'Riverbank', place: 'Dinoyo, Lowokwaru', lat: -7.943979, lng: 112.612935, pinW: 'right', pinT: 'top', active: true, token: seedStaffToken('AIR-07') },
        { id: 'AIR-08', name: 'Sungai Brantas Suhat', loc: 'LOK-08', kind: 'River stream', place: 'Ketawanggede, Lowokwaru', lat: -7.949051, lng: 112.615677, pinW: 'top', pinT: 'top', active: true, token: seedStaffToken('AIR-08') },
        { id: 'AIR-09', name: 'Jembatan Soekarno-Hatta', loc: 'LOK-09', kind: 'River bridge', place: 'Ketawanggede, Lowokwaru', lat: -7.949585, lng: 112.616027, pinW: 'right', pinT: 'right', active: true, token: seedStaffToken('AIR-09') },
        { id: 'AIR-10', name: 'Bantaran Polinema', loc: 'LOK-10', kind: 'Riverbank', place: 'Dinoyo, Lowokwaru', lat: -7.944383, lng: 112.613993, pinW: 'right', pinT: 'bottom-right', active: true, token: seedStaffToken('AIR-10') },
        { id: 'AIR-11', name: 'Bantaran Soekarno-Hatta', loc: 'LOK-11', kind: 'Riverbank', place: 'Ketawanggede, Lowokwaru', lat: -7.949555, lng: 112.616010, pinW: 'bottom', pinT: 'left', active: true, token: seedStaffToken('AIR-11') },
        { id: 'AIR-12', name: 'Kali Brantas Penanggungan', loc: 'LOK-12', kind: 'River stream', place: 'Penanggungan, Klojen', lat: -7.951871, lng: 112.619215, pinW: 'bottom-right', pinT: 'bottom-right', active: true, token: seedStaffToken('AIR-12') }
      ],
      networks: [
        { id: 'net-1', ssid: 'Lab Airtracking', password: 'lab-air-2026', security: 'wpa2', band: '2.4 GHz', hidden: false, priority: 1, stations: ['AIR-01', 'AIR-02', 'AIR-03', 'AIR-04', 'AIR-05', 'AIR-06'], note: 'Lab riset — sinyal kuat di semua titik.' },
        { id: 'net-2', ssid: 'Fakultas Teknik', password: 'teknik-air-2026', security: 'wpa2', band: '2.4 GHz', hidden: false, priority: 2, stations: ['AIR-07', 'AIR-08', 'AIR-09', 'AIR-10'], note: 'Cadangan saat jadwal kuliah.' },
        { id: 'net-3', ssid: 'Hotspot Lapangan', password: '', security: 'open', band: '2.4 GHz', hidden: false, priority: 3, stations: ['AIR-11', 'AIR-12'], note: 'Hotspot petugas untuk lokasi sungai & embung.' }
      ],
      map: { layer: 'satellite', zoom: 1, labels: true },
      esp: { server: 'http://localhost:8000/api/ingest', protocol: 'http', interval: 300, mqttTopic: 'airtracking/%s/data' }
    };
    db.prepare('INSERT INTO app_settings (id, json, updated_at, updated_by) VALUES (1, ?, ?, ?)')
      .run(JSON.stringify(seed), nowIso(), 'seed');
    log('Seeded initial dashboard settings.');
  }

  for (const r of results) {
    const acc = INITIAL_ACCOUNTS.find(function (a) { return a.email === r.email; });
    log((r.created ? 'Created ' : 'Exists  ') + r.email + '  [' + r.role + ']' + (r.created ? '  password: ' + acc.password : ''));
  }
  return results;
}

/* CLI entry: `npm run seed` */
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  if (process.env.SEED_USERS === 'false') {
    console.log('SEED_USERS=false — initial accounts skipped.');
  } else {
    const { migrate } = await import('./migrate.mjs');
    await migrate();
    await runSeed();
  }
}
