# Airtracking auth + settings server

Small Node.js server that hosts the static dashboard and adds:

- **Login & sessions** with [Better Auth](https://www.better-auth.com) (email + password, HTTP-only session cookies, 7-day sessions).
- **Roles** (`admin`, `operator`, `viewer`) using the Better Auth admin plugin with custom access control (`permissions.mjs`).
- **Shared settings** in SQLite: stations, WiFi profile library, live-map defaults & coordinates, ESP32 ingest endpoint and per-station keys (`GET` / `PUT /api/settings`).
- **User management** for admins through the admin plugin (`/api/auth/admin/*`).

The dashboard itself is the static `dashboard-design/` folder one level up; this server serves it on the same origin so cookies work without CORS.

## Requirements

- Node.js **22.13.1+** (uses built-in `node:sqlite` and `--env-file-if-exists`). Tested with Node 24.
- No build step for the dashboard. `assets/js/vendor/better-auth-client.js` is committed; rebuild only after upgrading Better Auth:

```bash
npm install
npm run build:client   # optional, needs devDependencies (esbuild)
```

## Quick start

```bash
cd server
npm install
cp .env.example .env   # optional — defaults work for local development
npm start
# → http://localhost:3000
```

On first start the server creates `data/auth.db`, runs Better Auth migrations, seeds three initial accounts and the initial settings document.

| Role | Email | Password | Can do |
| --- | --- | --- | --- |
| Admin | `admin@airtracking.local` | `Admin#2026!` | Everything, incl. Add users / change roles / ban / delete |
| Operator | `operator@airtracking.local` | `Operator#2026!` | Edit stations, networks, map & ESP credentials; rotate keys |
| Viewer | `viewer@airtracking.local` | `Viewer#2026!` | Read-only; ESP keys and WiFi passwords are redacted |

Change the `SEED_*_PASSWORD` values in `.env` **before** seeding for anything other than local development. Seeding only happens when the `user` table is empty; after that, manage accounts from **Settings → Access** as an admin.

## Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Migrate, seed if empty, serve dashboard + API on `PORT` (default 3000) |
| `npm run migrate` | Create / update Better Auth tables |
| `npm run seed` | Seed initial accounts + settings (idempotent; safe to re-run) |
| `npm run build:client` | Bundle `better-auth/client` into `../assets/js/vendor/better-auth-client.js` |
| `npm test` | End-to-end API test against a running or auto-started server (see `test.mjs`) |

## API

| Route | Method | Notes |
| --- | --- | --- |
| `/api/health` | GET | `{ ok, service, auth, time }` |
| `/api/auth/*` | — | Handled by Better Auth (`sign-in/email`, `sign-out`, `get-session`, `admin/list-users`, `admin/create-user`, `admin/set-role`, `admin/ban-user`, `admin/unban-user`, `admin/remove-user`, …) |
| `/api/settings` | GET | Requires session + `settings:read`. Redacts station keys & WiFi passwords unless the role has `credential:read`. |
| `/api/settings` | PUT | Requires session + `settings:update`. Body `{ settings }` or the settings object. Validated (coordinates inside Kota Malang bounds, interval 60–86400 s, ≤ 200 networks…). |

Role checks in `server.mjs` call `auth.api.userHasPermission` with the role stored on the user, so the same rules from `permissions.mjs` protect every request.

## Roles

| Capability | Admin | Operator | Viewer |
| --- | :-: | :-: | :-: |
| View dashboards, alerts, live map | ✓ | ✓ | ✓ |
| Read workspace settings | ✓ | ✓ | ✓ |
| Edit stations, networks, map | ✓ | ✓ | ✓ |
| Read ESP credentials (keys, WiFi passwords) | ✓ | ✓ | — |
| Rotate ESP credentials | ✓ | ✓ | — |
| Manage users & roles | ✓ | — | — |

Roles are enforced on the server in `handleSettings` and by the Better Auth admin plugin; `assets/js/auth.js` mirrors them only to hide/disable controls.

## Production notes

1. Sign-in always goes through this server; put it behind HTTPS (reverse proxy) and set `BETTER_AUTH_URL` to the public URL. Cookies are secure when `BETTER_AUTH_URL` is `https://`.
   - While `BETTER_AUTH_URL` is `localhost`, loopback names and the machine's LAN IPv4 addresses on `PORT` are trusted automatically, so a phone can open `http://<lan-ip>:3000`. Other origins must be listed in `TRUSTED_ORIGINS`; once `BETTER_AUTH_URL` is a public URL only it and `TRUSTED_ORIGINS` are trusted.
2. Set a long random `BETTER_AUTH_SECRET`, change/remove the initial accounts, keep `SEED_USERS=false` on empty databases you create for production, and leave `ALLOW_SIGNUP=0`.
3. Back up `data/auth.db` (users, sessions, settings). The database, `.env` and `data/` are git-ignored.
4. Static serving never exposes `/server`, dotfiles or `node_modules`.

## How this relates to the Laravel app

The Laravel admin (`/admin/login`, `EnsureAdmin`, `/admin/lokasi`, `/admin/wifi`) and the ESP32 firmware are unchanged. This server is a standalone companion for the static dashboard: its station keys are stored in the shared settings document and are separate from the hashed device credentials in the Laravel `devices` table. The ESP credentials tab includes firmware JSON snippets; rotating a key there does not rotate the Laravel device hash. The bundled firmware also still stores a single WiFi SSID — the Networks tab with ordered failover lists is ready for a `WiFiMulti` firmware update.
