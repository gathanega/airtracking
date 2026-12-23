# Airtracking · Water Quality Control — Kota Malang

A self-contained, static rebuild of the **Airtracking** water-quality dashboard
([github.com/gathanega/airtracking](https://github.com/gathanega/airtracking)),
rebranded in **blue and white** with dedicated **desktop** and **phone** layouts.
No build step and no runtime network calls for the dashboard itself — open
`index.html` and it runs. An optional small Node.js companion in [`server/`](server/)
adds **Better Auth** sign-in, roles and shared settings.

## Open it

- Double-click `index.html`, or serve the folder with any static server
  (for example `php -S localhost:8000` or `python -m http.server`).
  Opened from `file://` (or when the auth server is unreachable) the app starts
  in **local demo mode** as an admin with settings kept in `localStorage`.
- For real sign-in, roles and server-synced settings run the companion server
  (Node.js ≥ 22.13, tested on Node 24):

  ```bash
  cd server
  npm install
  npm start          # → http://localhost:3000
  ```

  On first start it creates `server/data/auth.db`, runs Better Auth migrations
  and seeds demo users plus the initial settings. See [`server/README.md`](server/README.md)
  for environment variables, API and production notes.
- Views are hash routes: `#/overview` (default), `#/insights`, `#/map`,
  `#/devices`, `#/alerts`, `#/settings`.
- Desktop layout is used from 1080 px up. Below 1080 px the app switches to the
  phone layout (sticky brand header, floating bottom tab bar, bottom sheets,
  full-bleed map with glass controls).

## Design previews

Final renders of both shells live in [`screenshots/`](screenshots/): desktop web
at 1440 × 960 and phone app at 390 × 844, light and dark.

| Desktop web | Phone app |
| --- | --- |
| ![Desktop overview](screenshots/desktop-overview.png) | ![Phone overview](screenshots/phone-overview.png) |
| `desktop-overview.png`, `desktop-insights.png`, `desktop-map.png`, `desktop-stations.png`, `desktop-alerts.png`, `desktop-overview-dark.png` | `phone-overview.png`, `phone-insights.png`, `phone-map.png`, `phone-alerts.png`, `phone-more-sheet.png`, `phone-overview-dark.png` |
| `desktop-login.png`, `tablet-login.png`, `desktop-loader.png`, `desktop-loader-dark.png`, `desktop-settings-stations.png`, `desktop-settings-networks.png`, `desktop-settings-map.png`, `desktop-settings-esp.png`, `desktop-settings-access.png` | `phone-login.png`, `phone-loader.png`, `phone-settings-stations.png`, `phone-settings-networks.png`, `phone-settings-map.png`, `phone-settings-esp.png`, `phone-settings-access.png` |

## Brand

Identity system v1.0 — a folded two-facet water drop in **cobalt** and **aqua**,
paired with the lowercase **airtracking** wordmark and the
**WATER QUALITY CONTROL** descriptor.

| Token | Value | Use |
| --- | --- | --- |
| Cobalt | `#0B5CFF` | Mark crest, wordmark “tracking”, primary brand blue |
| Aqua fold | `#66C0FF` | Mark fold, accents |
| Deep navy | `#0A1F44` | Wordmark “air”, dark surfaces |
| Ink | `#10263F` | Headings and body text |
| Ice | `#EDF4FB` | Page background |
| White | `#FFFFFF` | Cards and panels |

The app itself uses an azure working palette derived from the brand
(`--brand: #0E8CF0`, `--active-bg: #0B72D8`, `--brand-grad` for active pills)
while status colours stay distinct: teal for normal, amber for watch, red for
alerts. Light and dark themes, the full token list and the design-check list
live in [`DESIGN.md`](DESIGN.md).

**Typography.** **Sora** (variable, ExtraBold 800) carries the wordmark, display
headings and numerals; **DM Sans** (variable, 400–700) carries interface copy,
labels and data. Both are self-hosted in `assets/fonts/` and licensed under the
SIL Open Font License 1.1.

**Assets.** Final artwork lives in `brand/`:

```
brand/airtracking-logo-light.svg    primary lockup (light backgrounds)
brand/airtracking-logo-dark.svg     reversed lockup (blue / navy backgrounds)
brand/airtracking-mark.svg          standalone mark
brand/airtracking-mark-reversed.svg mark for cobalt tiles
brand/airtracking-icon.svg          favicon / app icon
brand/airtracking-brand-sheet.png   one-page identity sheet
brand/airtracking-brand-illustration.png  device triptych illustration (2400×1515, light)
brand/airtracking-brand-illustration.svg  source SVG of the brand illustration
assets/img/favicon.svg              favicon / app icon copy
```

The in-app logo colour is driven by two custom properties, `--logo-main` and
`--logo-fold`, so the same `#i-logo` symbol can render cobalt-on-white or
white-on-cobalt. Brand badges flip those variables and add a small hover tilt;
on phones the brand tile presses in on tap.

## Views

| View | What it shows |
| --- | --- |
| **Overview** | Station chips, water-quality score gauge, hero chart (up to 24 hourly bars; DO / pH / Turbidity tabs), active alerts, six parameter cards with 24-hour sparklines, 30-day trend chart (7 / 14 / 30 days, all six parameters, hover + touch tooltip), “ahead of last season” insight card, sampling-consistency ticks, recent measurements table and station quick list. |
| **Insights** | Water-quality index gauge, insight card, sampling consistency, sampling volume per day, rule-based quality outlook (“Run prediction”), station compliance bars and the 7 / 30-day averages table. |
| **Live map** | Real Esri satellite / street basemaps of Kota Malang, one pin per station placed from its coordinates, zoom in / out / reset, selected-station card, searchable station sheet. Pins are not hard-coded to pixels: the map is fitted to the frame and pins are positioned by lat/lng, so adding or removing a station adds or removes its pin. |
| **Stations** | Stat strip (stations, attention, battery, SD queue) and one device card per station with the latest six readings, battery, firmware, coordinates, calibration note, CSV export and “Open station”. Counts, chips and cards follow the station list in Settings. |
| **Alerts** | Filter chips (All / Out of range / Watch), alert cards that jump to that station + parameter trend, and a normal-ranges reference panel. |
| **Settings** | `#/settings` — tabbed workspace (see below): Stations, Networks, Live map, ESP credentials, and Access (admins only). |

## Settings

Settings is a single view with a gliding tab group; on phones it is reached from
the **More** sheet. Who sees what depends on the signed-in role.

| Tab | What it controls |
| --- | --- |
| **Stations** | Add stations (auto `AIR-XX` id, name, location, token, coordinates, 1–50 supported) and delete them with an inline confirm (the last remaining station cannot be deleted). Every card can rename or re-coordinate its station, set battery/pin notes, and toggle which WiFi profiles it may use. Names, counts, rollups and map pins update the dashboard immediately. |
| **Networks** | WiFi profile library for sites with **many networks**: SSID, password, security (WPA2 / WPA3 / open), band, hidden flag, note, priority order, and assigned stations. Add, edit, delete (with confirm), reorder priority, search/filter, and reveal passwords. The explainer describes the intended failover order; the bundled ESP32 firmware still stores a single SSID (`cfg.ssid`), so multi-SSID failover needs a `WiFiMulti` firmware update. Long lists show 12 rows at a time with a **Show all** button. |
| **Live map** | Default live-map style (satellite / street), default zoom, station-label toggle, and the latitude/longitude of each station inside the Kota Malang bounds (lat −8.0 … −7.906, lng 112.585 … 112.6535). Out-of-bounds values are rejected inline; a reset button restores the DemoSeeder coordinates. |
| **ESP credentials** | Ingest endpoint (URL, HTTP/MQTT, interval 60–86400 s, MQTT topic pattern) and a per-station ingest key (`atk_…`) that can be revealed, copied or rotated (with confirm). Each card includes a firmware JSON snippet that never contains the key or WiFi password. Rotating a key here is separate from the Laravel device hash. |
| **Access** | Admin only. Lists users, creates accounts (name, email, password ≥ 10, role), changes roles, bans/unbans and deletes users (with confirm); shows the role → permission matrix. In offline demo mode it shows a card asking to connect the auth server instead. |

Changes are saved to `localStorage` (`at.settings.v1`) instantly and synced to
the auth server with a debounced `PUT /api/settings` when one is present (the
sync pill shows *Synced*, *Saving…*, *Read-only* or *Saved in this browser*).

## Sign-in, roles and Better Auth

- **Better Auth** (email + password, HTTP-only session cookie, 7-day sessions,
  24-hour refresh) is mounted at `/api/auth/*` by `server/server.mjs` on the same
  origin as the dashboard; the client bundle is `assets/js/vendor/better-auth-client.js`
  (built from `better-auth/client` + `adminClient`).
- **Roles** use the Better Auth admin plugin with a custom access-control
  definition (`server/permissions.mjs`):

  | Role | Email / password (seeded) | Can do |
  | --- | --- | --- |
  | **Admin** | `admin@airtracking.local` / `Admin#2026!` | Everything, including Settings → Access (create users, change roles, ban, delete) |
  | **Operator** | `operator@airtracking.local` / `Operator#2026!` | Edit stations, networks, map and ESP credentials; reveal/copy/rotate keys; no user management |
  | **Viewer** | `viewer@airtracking.local` / `Viewer#2026!` | Read-only; ESP tab hidden and keys / WiFi passwords redacted by the server |

  Seeding only runs while the `user` table is empty; override `SEED_*_EMAIL` /
  `SEED_*_PASSWORD` or set `SEED_DEMO=false` in `server/.env`. Roles are enforced
  on the server (`/api/settings`, admin endpoints via `userHasPermission`); the
  browser only mirrors them to hide or disable controls.
- **Auth modes** in `assets/js/config.js` (`window.AT_CONFIG.auth`):
  - `mode: 'auto'` (default) — same-origin server when reachable; otherwise a
    local **offline demo** admin session (no sign-out, settings stay in the
    browser).
  - `mode: 'required'` — for production: no offline fallback. Change the seeded
    passwords and serve over HTTPS.
- The login card only shows the email and password fields — demo accounts are no
  longer listed or pre-filled on the sign-in page; use the seeded credentials
  above to sign in.
- Signing out clears `at.settings.v1` so one user's cached secrets never leak to
  the next; a viewer's browser cache is replaced by the redacted server copy.

Global behaviour: light / dark theme, CSV export of the 30-day hourly history
per station, desktop search over stations and parameters (`/` focuses it),
toasts, bottom sheets on phone, `localStorage` persistence for theme, station,
trend range and map style, and `prefers-reduced-motion` support.

## Loading micro-interaction

On a full page load the app plays a brand boot sequence (≈5.2 s): the blue
logo tile fades in above the `airtracking` wordmark, then a liquid wave rises
inside the clipped letters from bottom to top while the percentage counter and
meter fill from 0 to 100%. At 3.5 s the word is fully white, the counter holds
briefly, then the word zooms ~5× and fades as the loader fades out to reveal the
dashboard or login screen.

- **White and dark screens.** The canvas follows the theme: light mode uses a
  white/ice background with brand-blue liquid (`#55A6FF` → `#2D8CFF`); dark mode
  uses a midnight-navy background with white liquid. Both keep the same logo
  tile, tagline and meter.
- **Timeline** — driven by `requestAnimationFrame` (elapsed time via
  `Date.now()`): 0–0.4 s logo + wordmark fade in; 0.4–3.5 s wave fill + counter;
  3.5–4.1 s hold; 4.1–5.25 s zoom and fade. When finished, `#boot` is removed
  from the DOM and `html.booting` is cleared.
- **No stale copy.** The loader carries no station-count or sync text, so it
  stays valid as stations are added or removed. The login intro and station
  count update from the live station list.
- **Reduced motion.** With `prefers-reduced-motion: reduce` the loader shows the
  fully filled word, logo and 100% statically for 1 s, then fades out briefly —
  no wave sweep and no zoom.
- **Skip and safety net.** A click, tap or key press after the first 0.45 s
  skips straight to the app. A tiny inline `<head>` script adds `booting` before
  first paint and arms a 6.8 s fallback timer that calls the same finish routine
  if the main bundle fails to load.

The markup is at the top of `index.html`, the styles sit under “BRAND BOOT
LOADER” in `assets/css/app.css`, and the timeline lives in `initBoot` /
`finishBoot` in `assets/js/app.js`.

## Tab micro-interactions

Every tab-like control shares one motion grammar, tuned for
`transform` / `opacity` only and fully disabled under
`prefers-reduced-motion: reduce`:

- **Press** — `:active` scales the tab down for immediate touch feedback.
- **Select** — the active tab springs in (`tabPop`) while a diagonal sheen
  sweeps across it; the destination icons animate in character (Home hops,
  Insights rocks, Map pin drops, Alerts rings, More spins its dots).
- **Glide** — segmented controls move a single pill to the new slot with a
  spring instead of toggling two backgrounds:
  - desktop sidebar gradient glider (`.nav-glider`),
  - floating phone tab circle (`.m-thumb`),
  - hero metric pills DO / pH / Turbidity,
  - trend range 7D / 14D / 30D and parameter tabs,
  - station chips (the row also scrolls the active chip into view),
  - alert filter chips,
  - map Satellite / Map toggle,
  - Light / Dark appearance toggle in the More sheet.
- **Re-tap** — tapping the already-active destination replays a quick press
  spring instead of doing nothing.

The glider engine is `syncThumbs()` / `mountThumb()` in `assets/js/app.js`: it
remembers where the pill was, so after a view re-render the new pill starts at
the old slot and glides from there. Without JavaScript or when a container is
hidden, the button's own active style is the fallback. ARIA state
(`aria-current`, `aria-selected`, `aria-pressed`) is kept in sync. The full
spec, motion tokens and design check are in [`DESIGN.md`](DESIGN.md).

## Files

```
index.html                 shell, boot overlay, inline SVG sprite, login + overlays
screenshots/               final desktop web + phone app renders (light / dark / settings)
assets/css/app.css         all styles (tokens, desktop, phone, sheets, login, settings, motion)
assets/js/data.js          deterministic demo data layer + formatting helpers
assets/js/ui.js            reusable HTML/SVG builders (gauge, charts, pills, …)
assets/js/config.js        auth mode config (auto / required)
assets/js/auth.js          Better Auth client wrapper, session gate, role helpers
assets/js/settings.js      settings store: localStorage + debounced /api/settings sync, redaction
assets/js/settings-view.js Settings workspace (Stations, Networks, Map, ESP, Access)
assets/js/views.js         per-view templates
assets/js/app.js           state, routing, map fitting, sheets, search, export
assets/js/vendor/better-auth-client.js  prebuilt Better Auth client bundle (IIFE)
assets/fonts/*.woff2       Sora + DM Sans, self-hosted
assets/img/malang-*.jpg    Esri satellite + street crops for the map
brand/                     final SVG lockups, marks and the brand sheet PNG
server/                    optional Node.js companion: Better Auth, roles, settings API, tests
DESIGN.md                  palette, layout, tab micro-interaction spec and design check
```

## Security notes

- Ingest keys and WiFi passwords are returned by `GET /api/settings` only to
  admin and operator sessions; viewers receive an empty string.
- The browser is a static SPA, so client-side hiding (tabs, disabled inputs) is
  cosmetic — the server is the enforcement point. The bundled tests in
  `server/test.mjs` (`npm test`) cover anonymous, viewer, operator and admin
  access, including tampered requests.
- The auth server serves the static folder itself and blocks `/server`,
  dotfiles and path traversal.
- The seeded accounts and `Admin#2026!`-style passwords are for local evaluation
  only; do not expose them on the public internet.

## Data and Airtracking mapping

Everything is computed **in the browser** from a deterministic seeded generator
(`assets/js/data.js`), anchored to the current hour, so the numbers stay
plausible whenever the page is opened. It is a front-end simulation of the
Laravel app, not live telemetry.

- **Stations** follow the repo’s `DemoSeeder`: `AIR-01` Kolam Utama (retention
  pond), `AIR-02` Embung Sampel (sample reservoir), `AIR-03` Sungai Brantas
  Jodipan (river stream), `AIR-04` Selokan Kampus (campus canal), with
  approximate coordinates around Kota Malang.
- **Parameters and default limits:** pH 6.5 – 8.5, EC ≤ 1500 µS/cm,
  TDS ≤ 500 ppm, dissolved oxygen ≥ 5 mg/L, temperature 20 – 32 °C, turbidity
  ≤ 5 NTU. These mirror `GET /api/public/limits` defaults and the admin limits
  page (`/admin/limits`).
- **Status rules:** outside a limit → `crit` (“Out of range” / “Alert”); within
  10 % of a limit → `warn` (“Watch”); otherwise `ok` (“Normal”).
- **Water-quality score:** starts at 100, −8.6 per out-of-range parameter,
  −4.3 per watch parameter (so a single out-of-range reading gives 91.4).
- **History:** 721 scheduled hourly slots per station over 30 days (720
  completed hours + the current hour), with diurnal and seasonal variation,
  station-specific events and realistic upload gaps; gaps are skipped, so each
  station stores roughly 675–705 readings. Days with fewer than 22 of 24
  scheduled readings count as “off plan” for sampling consistency.
- **Insights:** sampling volume (expected 96 readings/day = 24 h × 4 stations),
  rule-based outlook percentages, compliance (watch readings count half) and
  averages are all derived from the generated history.
- **CSV export** mirrors the 30-day history table (`measured_at`, then `ph`,
  `ec`, `tds`, `do`, `temp`, `turb`) as a client-side download.
- **Prediction** is the firmware demo’s simple logistic baseline, labelled as
  rule-based — not a trained ML model (COD/TSS models come later, as in the
  repo).

## Map imagery and credits

The map uses real Esri imagery around Kota Malang, exported as four static
JPGs so the dashboard works offline:

| File | Source | Bounding box (W, S, E, N) |
| --- | --- | --- |
| `malang-wide-sat.jpg` / `malang-wide-street.jpg` | Esri World Imagery / World Street Map | 112.54425, −8.000, 112.69425, −7.906 |
| `malang-tall-sat.jpg` / `malang-tall-street.jpg` | Esri World Imagery / World Street Map | 112.585, −8.004, 112.6535, −7.902 |

The wide crop is used whenever the map frame is landscape-ish; the tall crop is
used for phone / portrait frames. Both styles receive a blue tint in CSS.

Required attribution, shown on the map itself:

> Imagery © Esri, Maxar, Earthstar Geographics · Map © Esri, HERE, Garmin, OpenStreetMap contributors

Esri, Maxar, Earthstar Geographics and the other named providers retain all
rights to the imagery; keep the attribution if you reuse or re-export the
tiles.

## Notes and limitations

- No Laravel backend connection: alerts, history, compliance and predictions are
  simulated from the same parameters and rules as the Laravel demo. To go live,
  replace the data layer in `assets/js/data.js` with calls to the Airtracking
  API. The companion auth server covers dashboard login, roles and shared
  settings only; it does not replace Laravel's `/admin` pages or store
  measurements.
- Preferences are stored in `localStorage` under `at.theme`, `at.station`,
  `at.days`, `at.mapStyle` and `at.settings.v1`.
- Station ingest keys live in the companion server's settings document and are
  unrelated to the hashed device credentials in Laravel's `devices` table.
- The satellite/street imagery is a point-in-time export (not a live tile
  layer), so labels on the street basemap are small on wide desktop frames;
  the satellite style is the default.
