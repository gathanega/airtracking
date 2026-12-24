# Airtracking · Water Quality Control — Kota Malang

A self-contained, static rebuild of the **Airtracking** water-quality dashboard
([github.com/gathanega/airtracking](https://github.com/gathanega/airtracking)),
rebranded in **blue and white** with dedicated **desktop** and **phone** layouts.
No build step and no runtime network calls for the dashboard itself — open
`index.html` and it runs. An optional small Node.js companion in [`server/`](server/)
adds **Better Auth** sign-in, roles and shared settings.

## Open it

- Serve the folder with the companion server below, or any static server
  (for example `php -S localhost:8000` or `python -m http.server`).
  Sign-in always goes through the companion auth server; opened from `file://`
  (or without the server) the login card explains how to start it.
- For sign-in, roles and server-synced settings run the companion server
  (Node.js ≥ 22.13, tested on Node 24):

  ```bash
  cd server
  npm install
  npm start          # → http://localhost:3000
  ```

  On first start it creates `server/data/auth.db`, runs Better Auth migrations
  and seeds the initial accounts plus the initial settings. See [`server/README.md`](server/README.md)
  for environment variables, API and production notes.
- Views are hash routes: `#/overview` (default), `#/insights`, `#/map`,
  `#/devices`, `#/alerts`, `#/settings`.
- Desktop layout is used from 1080 px up. Below 1080 px the app switches to the
  phone layout (sticky brand header, floating bottom tab bar, bottom sheets,
  full-bleed map with glass controls).
- Browser zoom in or out simply moves the viewport through those same
  breakpoints; see [Responsive layout, browser zoom and search](#responsive-layout-browser-zoom-and-search).

## Design previews

Final renders of both shells live in [`screenshots/`](screenshots/): desktop web
at 1440 × 960 and phone app at 390 × 844, light and dark.

| Desktop web | Phone app |
| --- | --- |
| ![Desktop overview](screenshots/desktop-overview.png) | ![Phone overview](screenshots/phone-overview.png) |
| `desktop-overview.png`, `desktop-insights.png`, `desktop-map.png`, `desktop-stations.png`, `desktop-alerts.png`, `desktop-overview-dark.png` | `phone-overview.png`, `phone-insights.png`, `phone-map.png`, `phone-alerts.png`, `phone-more-sheet.png`, `phone-overview-dark.png` |
| `desktop-login.png`, `tablet-login.png`, `desktop-loader.png`, `desktop-loader-dark.png`, `desktop-settings-stations.png`, `desktop-settings-networks.png`, `desktop-settings-map.png`, `desktop-settings-esp.png`, `desktop-settings-access.png` | `phone-login.png`, `phone-login-compact.png` (360 × 640), `phone-login-landscape.png` (844 × 390), `phone-loader.png`, `phone-settings-stations.png`, `phone-settings-networks.png`, `phone-settings-map.png`, `phone-settings-esp.png`, `phone-settings-access.png` |
| `desktop-refresh-skeleton.png`, `desktop-states.png` (feedback layer: skeleton + promise toast, six interface states) | `phone-pull-refresh.png`, `phone-map-sheet.png`, `phone-map-sheet-full.png`, `phone-states.png` (feedback layer: pull-to-refresh, map snap sheet, states board) |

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
| **Insights** | Water-quality index gauge, insight card, sampling consistency, sampling volume per day, quality outlook, station compliance bars and the 7 / 30-day averages table. While offline, values stay blank, the outlook shows *Pending* and prediction is disabled until readings arrive. |
| **Live map** | Real Esri satellite / street basemaps of Kota Malang, one pin per station placed from its coordinates, **drag to pan** (grab / grabbing cursor on desktop, finger drag on touch, clamped to the image edges), zoom in / out (1×–1.6×) / reset, selected-station card, searchable station sheet. Panning moves the basemap and pins together while pins keep their size and stay clickable; dragging from a pin pans instead of opening its card. Pins are not hard-coded to pixels: the map is fitted to the frame (covered plus a pan margin — 12 % on wide frames, 6 % on tall phone frames) and pins are positioned by lat/lng, so adding or removing a station adds or removes its pin. Each floating pin label picks the side that keeps it inside the frame and clear of the title, controls, attribution line and other pins (wide frames are lifted slightly so bottom pins never collide with the attribution). |
| **Stations** | Stat strip (stations, attention, battery, SD queue) and one device card per station with the latest six readings, battery, firmware, coordinates, calibration note, CSV export and “Open station”. Offline stations show blank readings and “Not connected yet · no battery”. Counts, chips and cards follow the station list in Settings. |
| **Alerts** | Filter chips (All / Out of range / Watch), alert cards that jump to that station + parameter trend, and a normal-ranges reference panel. No alerts are raised while stations are offline. |
| **Settings** | `#/settings` — tabbed workspace (see below): Stations, Networks, Live map, ESP credentials, and Access (admins only). |

## Settings

Settings is a single view with a gliding tab group; on phones it is reached from
the **More** sheet. Who sees what depends on the signed-in role.

| Tab | What it controls |
| --- | --- |
| **Stations** | Add stations (auto `AIR-XX` id, name, location, token, coordinates, 1–50 supported) and delete them with an inline confirm (the last remaining station cannot be deleted). Every card can rename or re-coordinate its station, set battery/pin notes, and toggle which WiFi profiles it may use. Names, counts, rollups and map pins update the dashboard immediately. |
| **Networks** | WiFi profile library for sites with **many networks**: SSID, password, security (WPA2 / WPA3 / open), band, hidden flag, note, priority order, and assigned stations. Add, edit, delete (with confirm), reorder priority, search/filter, and reveal passwords. The explainer describes the intended failover order; the bundled ESP32 firmware still stores a single SSID (`cfg.ssid`), so multi-SSID failover needs a `WiFiMulti` firmware update. Long lists show 12 rows at a time with a **Show all** button. |
| **Live map** | Default live-map style (satellite / street), default zoom, station-label toggle, and the latitude/longitude of each station inside the Kota Malang bounds (lat −8.0 … −7.906, lng 112.585 … 112.6535). Out-of-bounds values are rejected inline; a reset button restores the default coordinates. |
| **ESP credentials** | Ingest endpoint (URL, HTTP/MQTT, interval 60–86400 s, MQTT topic pattern) and a per-station ingest key (`atk_…`) that can be revealed, copied or rotated (with confirm). Each card includes a firmware JSON snippet that never contains the key or WiFi password. Rotating a key here is separate from the Laravel device hash. |
| **Access** | Admin only. Lists users, creates accounts (name, email, password ≥ 10, role), changes roles, bans/unbans and deletes users (with confirm); shows the role → permission matrix. |

Changes are saved to `localStorage` (`at.settings.v2`) instantly and synced to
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
  `SEED_*_PASSWORD` or set `SEED_USERS=false` in `server/.env`. Roles are enforced
  on the server (`/api/settings`, admin endpoints via `userHasPermission`); the
  browser only mirrors them to hide or disable controls.
- **Auth config** in `assets/js/config.js` (`window.AT_CONFIG.auth`):
  `baseURL` selects the same-origin server (default) or a separate auth server.
  There is no offline fallback session — sign-in always needs the Better Auth
  server. Change the seeded passwords and serve over HTTPS in production.
- The login card only shows the email and password fields — accounts are never
  listed or pre-filled on the sign-in page; use the seeded credentials above to
  sign in.
- Signing out clears `at.settings.v2` so one user's cached secrets never leak to
  the next; a viewer's browser cache is replaced by the redacted server copy.

Global behaviour: light / dark theme, CSV export of the 30-day hourly history (header only until a station uploads readings)
per station, desktop search over stations and parameters (`/` focuses it),
toasts, bottom sheets on phone, `localStorage` persistence for theme, station,
trend range and map style, and `prefers-reduced-motion` support.

## Loading micro-interaction

On a full page load the app plays a brand boot sequence (≈5.1 s): a blue app-icon
tile carrying the Airtracking droplet mark fades in above the `airtracking`
wordmark and “Water Quality Control” tagline. The droplet is an outlined vessel —
liquid rises inside it from the bottom with a sloshing surface, foam bubbles and
a white→aqua gradient until the logo is full. After a short hold, a blue wave
sweeps up from the bottom of the screen, clearing the splash above its crest
while the dashboard or login screen is revealed below it under the fading water.

- **Liquid-fill logo.** The droplet silhouette clips two wave layers (a white→aqua
  fill and a lighter back wave) plus five rising bubbles; the tile, wordmark and
  tagline use theme tokens. Light mode uses an ice-white canvas with the
  brand-blue tile and white/aqua liquid; dark mode uses a midnight-navy canvas
  with the same tile, an aqua wordmark and a bright blue wash wave.
- **Wave clears the splash.** A single wave function drives the `#boot` clip
  polygon, the wash crest body and the foam line, so the splash stays visible
  above the crest while the app shows below it; the water gradient fades out
  over 170 px. The crest exits above the viewport before the loader is removed.
- **Timeline** — driven by `requestAnimationFrame` (elapsed time via
  `Date.now()`): 0–0.42 s tile + wordmark enter; 0.42–3.4 s liquid fills the
  droplet; 3.4–3.92 s full hold; 3.92–5.07 s wave wash. When finished, `#boot`
  and `#bootWash` are removed from the DOM and `html.booting` is cleared.
- **No stale copy.** The loader carries no counter, station-count or sync text,
  so it stays valid as stations are added or removed. The login intro and
  station count update from the live station list.
- **Reduced motion.** With `prefers-reduced-motion: reduce` the loader shows the
  fully filled logo, wordmark and tagline statically for 1 s, then fades out —
  no liquid motion, bubbles, wave wash or scale.
- **Skip and safety net.** A click, tap or key press after the first 0.45 s
  skips straight to the app (ignored once the wave starts clearing). A tiny
  inline `<head>` script adds `booting` before first paint and arms a 6.8 s
  fallback timer that calls the same finish routine if the main bundle fails to
  load.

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

## Responsive layout, browser zoom and search

- **Browser zoom** in or out simply moves the viewport through the same
  breakpoints: desktop shell from 1080 px up, phone shell below 1080 px. Both
  shells were checked for horizontal overflow at 1920 × 1080, 1536 × 864,
  1366 × 768, 1280 × 720, 1093 × 614, 1080 × 600, 1024 × 576, 960 × 540,
  853 × 480, 800 × 450, 768 × 1024, 700 × 500 and 640 × 360 across every view.
  The desktop map fills the remaining viewport height
  (`calc(100dvh - topbar - 24px)`, minimum 320 px), so zooming never pushes it
  below the fold.
- **Topbar search** is fluid instead of a fixed box: it takes the free space
  between the page title and the action buttons, grows up to 330 px and can
  shrink to 150 px; its `/` key badge hides through a container query when the
  field gets narrow. At every desktop and zoom width the box stays 330 px, the
  full “Search stations, parameters…” placeholder and `/` badge remain visible,
  and it keeps a clear gap from the title and actions. The 1180 px sidebar step
  only narrows the sidebar, so the search does not jump while zooming.
- **Phone login** is locked to one screen: `.login` is exactly `100dvh` with
  internal overflow only as a last resort, and while the gate is visible the
  page root and body are `overflow: hidden` with `overscroll-behavior: none`
  (no page scroll, no pull-to-refresh / browser bounce on the sign-in screen).
  The card compacts by height: short portrait phones drop the intro paragraph,
  windows ≤ 560 px tall use a compact card and two-column intro + card layout
  from 620 px wide (card only below that), and desktop ≤ 700 px tall trims the
  intro facts. Submit button and credit stay on screen from 320 × 568 through
  landscape 844 × 390, 800 × 450 and 853 × 480, and on tablet 768 × 1024.
- **Pull-to-refresh** is the only refresh gesture on phones: native overscroll
  is off (`overscroll-behavior-y: none`) and the touch handler only starts on a
  mostly vertical downward drag from `scrollY = 0` outside inputs, controls and
  the map view. Sideways drags (station chips, tabs, charts) and upward swipes
  never start a refresh.

## Feedback micro-interactions

A second motion layer covers actions, waiting and empty states. Like the tab
grammar it uses only `transform` / `opacity`, and under
`prefers-reduced-motion: reduce` every end state still lands (ripple and sweep
are hidden, sheets and cards jump instead of travelling).

- **Buttons** — every button-like control: press sinks in (`scale .955`/`.985`
  on wide rows, 1 px down) and springs back on release, and a ripple wave grows
  from the pointer, clipped to the control. That covers `.btn` (primary CTAs
  included, white wave), `.icon-btn` / `.btn-icon`, chips, tabs, sidebar rows,
  map style and zoom controls, glass map buttons, the station-card close,
  kebab dots, avatars, phone header circles, sheet/list rows and alert rows.
  Async buttons go busy (inline spinner, `.is-busy`) and finish on a drawn
  check (`.is-done`) via `fxBtn(btn, 'busy' | 'done')`; map pins pop on press.
- **Promise toasts** — `toast.promise(job, { loading, success, error })` swaps
  the loading toast for a success or error toast and restarts the progress bar.
  At most three stack in `#toaster` (bottom-centre on desktop, above the tab
  bar on phones); errors carry `role="alert"`.
- **Skeletons** — Refresh (button or pull) replaces the view with
  `.view-skeleton` cards whose `.sk::after` blocks carry a light shimmer sweep,
  then re-renders the view with a `.view.is-enter` fade-in.
- **View entrance** — the `rise` entrance (`.view.is-rise`) plays only when
  navigating to a different view (sidebar, phone tabs, hash change, history
  back/forward). In-view re-renders — opening or closing the station card,
  selecting a pin, map style / zoom / reset, hero parameter tabs, alert filters
  and Settings tabs — update content in place and never fade the whole view.
- **Map pan** — drag any open part of the map with a mouse (`.map-wrap.can-pan`
  shows `cursor: grab`, switching to `grabbing` and `.is-panning` while
  dragging) or one finger (`touch-action: none`). Basemap and pins share one
  `translate3d(px, py, 0) scale(z)`; both layers drop their transform transition
  while `.is-panning` (listed after `.is-fitted .map-pins` so the pins never lag
  behind the basemap), and pin label sides stay steady during the drag and are
  re-scored once on release. Movement is clamped to the covered image
  edges and a drag suppresses the click so pins only open their card on a
  plain click. Controls, glass buttons, the station card / sheet handles and
  its scroll area are excluded from the pan. Reset re-centres the map. Pin
  labels (`layoutMapLabels()` in `applyMapZoom()`) test the five label sides
  and pick the one with the least overflow and fewest overlaps against the
  title, controls, attribution, pin dots and other tags; wide map frames are
  lifted a few pixels so bottom labels stay above the attribution line.
- **Pull-to-refresh (phone)** — a **vertical downward** drag at the top of
  non-map views pulls the page with the finger; the `#ptrArc` ring grows with
  the pull and turns *Release to refresh* at 72 px, spins while the skeleton
  loads, then springs back. Sideways or upward drags, drags starting on an
  input / control and scrolls below the top never start a refresh, and native
  browser overscroll is disabled on phone (`overscroll-behavior-y: none`) so
  the app's own pull is the only refresh gesture.
- **Bottom sheets (phone)** — a generic sheet follows the finger, rubber-bands
  when dragged up and dismisses past 112 px or on a fast flick. The map's
  station card is a snap sheet: **peek** (172 px) / **half** (46 dvh, default)
  / **full** (82 dvh) — drag the grabber or header, or tap the grabber to
  cycle through them; the card body scrolls inside the sheet.
- **Login** — floating labels (`.ff`), a friendly card shake plus an error hint
  that slides out on an invalid submit, and a spinner → check on the submit
  button while the session is created. The gate is locked to one screen
  (`height: 100dvh`, page overflow hidden, no native overscroll) and the card
  compacts by height so submit + credit stay visible on short phones and
  landscape windows (see the responsive section).
- **Interface states** — `U.emptyState(kind, opt)` renders six shared layouts:
  `first` (no stations), `search` (no results), `offline`, `error`, `done`
  (all caught up) and `locked` (no permission). **More → Interface states**
  opens the six-card board at a glance on every screen size.
- **Export CSV** — sits with the data it exports: the *Recent measurements*
  card, each *Stations* card (`CSV`) and the phone More sheet. The desktop
  topbar keeps search, theme, refresh and account only.

## Files

```
index.html                 shell, boot overlay, inline SVG sprite, login + overlays
screenshots/               final desktop web + phone app renders (light / dark / settings)
assets/css/app.css         all styles (tokens, desktop, phone, sheets, login, settings, motion)
assets/js/data.js          deterministic sample data layer + formatting helpers
assets/js/ui.js            reusable HTML/SVG builders (gauge, charts, pills, …)
assets/js/config.js        auth base URL config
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

The dashboard ships with **12 named monitoring stations** along the Brantas river
corridor in Kota Malang, each placed at its exact coordinates in `assets/js/data.js`
and `server/seed.mjs`. Settings documents are version 2 (`version: 2`); older
v1 settings are migrated to these 12 stations on load while keeping map and ESP
preferences.

- **Stations** (id — name — lat, lng):
  `AIR-01` Jembatan Pasar Dinoyo (-7.935782, 112.609212),
  `AIR-02` Bantaran Vinolia (-7.939337, 112.611580),
  `AIR-03` Jembatan Vinolia (-7.939572, 112.611890),
  `AIR-04` Bantaran Jatimulyo (-7.941945, 112.612740),
  `AIR-05` Kali Brantas Gang 5 (-7.942863, 112.612661),
  `AIR-06` Kali Brantas Dinoyo (-7.943456, 112.612777),
  `AIR-07` Bantaran Dinoyo Timur (-7.943979, 112.612935),
  `AIR-08` Sungai Brantas Suhat (-7.949051, 112.615677),
  `AIR-09` Jembatan Soekarno-Hatta (-7.949585, 112.616027),
  `AIR-10` Bantaran Polinema (-7.944383, 112.613993),
  `AIR-11` Bantaran Soekarno-Hatta (-7.949555, 112.616010),
  `AIR-12` Kali Brantas Penanggungan (-7.951871, 112.619215).
- **Offline by default:** no station has an ESP32 connected yet, so `history`,
  `last`, `status`, `alerts`, compliance, averages and score are empty/blank and
  the sidebar reads *12 stations — none online*. The map pins read
  *Offline · no reading*. Readings, status, alerts and compliance will be
  computed from real uploads once the data layer in `assets/js/data.js` is wired
  to the Airtracking API.
- **Parameters and default limits:** pH 6.5 — 8.5, EC ≤ 1500 µS/cm,
  TDS ≤ 500 ppm, dissolved oxygen ≥ 5 mg/L, temperature 20 — 32 °C, turbidity
  ≤ 5 NTU. These mirror `GET /api/public/limits` defaults and the admin limits
  page (`/admin/limits`).
- **Status rules (for uploaded readings):** outside a limit → `crit` (“Out of
  range” / “Alert”); within 10 % of a limit → `warn` (“Watch”); otherwise `ok`
  (“Normal”). Stations without a reading stay `off`.
- **CSV export** keeps the 30-day history table header (`measured_at`, then
  `ph`, `ec`, `tds`, `do`, `temp`, `turb`); rows appear as real uploads are wired
  in.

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

- No Laravel backend connection: stations start offline with no readings, alerts,
  compliance or predictions. To go live, replace the data layer in
  `assets/js/data.js` with calls to the Airtracking API. The companion auth
  server covers dashboard login, roles and shared settings only; it does not
  replace Laravel's `/admin` pages or store measurements.
- Preferences are stored in `localStorage` under `at.theme`, `at.station`,
  `at.days`, `at.mapStyle` and `at.settings.v2`.
- Station ingest keys live in the companion server's settings document and are
  unrelated to the hashed device credentials in Laravel's `devices` table.
- The satellite/street imagery is a point-in-time export (not a live tile
  layer), so labels on the street basemap are small on wide desktop frames;
  the satellite style is the default.
