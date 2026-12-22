# Airtracking · Water Quality Control — Kota Malang

A self-contained, static rebuild of the **Airtracking** water-quality dashboard
([github.com/gathanega/airtracking](https://github.com/gathanega/airtracking)),
rebranded in **blue and white** with dedicated **desktop** and **phone** layouts.
No build step, no Node, no runtime network calls — open `index.html` and it runs.

## Open it

- Double-click `index.html`, or serve the folder with any static server
  (for example `php -S localhost:8000` or `python -m http.server`).
- Views are hash routes: `#/overview` (default), `#/insights`, `#/map`,
  `#/devices`, `#/alerts`.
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
| **Live map** | Real Esri satellite / street basemaps of Kota Malang, four station pins placed from their coordinates, zoom in / out / reset, selected-station card, searchable station sheet. Pins are not hard-coded to pixels: the map is fitted to the frame and pins are positioned by lat/lng. |
| **Stations** | Stat strip (stations, attention, battery, SD queue) and four device cards with the latest six readings, battery, firmware, coordinates, calibration note, CSV export and “Open station”. |
| **Alerts** | Filter chips (All / Out of range / Watch), alert cards that jump to that station + parameter trend, and a normal-ranges reference panel. |

Global behaviour: light / dark theme, CSV export of the 30-day hourly history
per station, desktop search over stations and parameters (`/` focuses it),
toasts, bottom sheets on phone, `localStorage` persistence for theme, station,
trend range and map style, and `prefers-reduced-motion` support.

## Loading micro-interaction

On a full page load the app plays a short brand boot sequence: the two facets
of the mark settle in separately, the wordmark and descriptor reveal, a water
ripple and progress line complete, then the blue-white curtain lifts to the
dashboard. The overlay is only shown on first paint — hash navigation between
views never replays it.

- **No-JS safe.** A tiny inline script in `<head>` adds `booting` to `<html>`
  before first paint and arms a ~3.6 s fallback timer that reveals the app even
  if the main bundle fails to load.
- **Skippable.** A click, tap or key press after the first beat lifts the
  curtain immediately; normal completion happens as soon as the document and
  fonts are ready (minimum 1.8 s of choreography).
- **Reduced motion.** When `prefers-reduced-motion: reduce` is set, the splash
  is not armed at all and the dashboard paints straight away.
- **Cheap.** Everything animates on the compositor (`transform`, `opacity`,
  `filter`); the overlay is removed from the DOM flow after it lifts.

The markup is at the top of `index.html`, the styles sit under “BRAND BOOT
LOADER” in `assets/css/app.css`, and the completion/skip logic is in `initBoot`
in `assets/js/app.js`.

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
index.html                 shell, boot overlay, inline SVG sprite, overlays
screenshots/               final desktop web + phone app renders (light / dark)
assets/css/app.css         all styles (tokens, desktop, phone, sheets, motion)
assets/js/data.js          deterministic demo data layer + formatting helpers
assets/js/ui.js            reusable HTML/SVG builders (gauge, charts, pills, …)
assets/js/views.js         per-view templates
assets/js/app.js           state, routing, map fitting, sheets, search, export
assets/fonts/*.woff2       Sora + DM Sans, self-hosted
assets/img/malang-*.jpg    Esri satellite + street crops for the map
brand/                     final SVG lockups, marks and the brand sheet PNG
DESIGN.md                  palette, layout, tab micro-interaction spec and design check
```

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

- No backend: alerts, history, compliance and predictions are simulated from
  the same parameters and rules as the Laravel demo. To go live, replace the
  data layer in `assets/js/data.js` with calls to the Airtracking API.
- Preferences are stored in `localStorage` under `at.theme`, `at.station`,
  `at.days` and `at.mapStyle`.
- The satellite/street imagery is a point-in-time export (not a live tile
  layer), so labels on the street basemap are small on wide desktop frames;
  the satellite style is the default.
