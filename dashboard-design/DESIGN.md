# Airtracking — design system & design check

Blue-and-white product system for the Airtracking Water Quality Control dashboard
(Kota Malang). It documents the palette, the desktop and phone shells, the tab
micro-interaction grammar, and the checklist used before calling a screen done.

---

## 1. Brand foundation

| Asset | Value | Where |
| --- | --- | --- |
| Mark | folded two-facet water drop | `#i-logo` sprite in `index.html`; final SVGs in `brand/` |
| Mark crest | Cobalt `#0B5CFF` | `--logo-main` |
| Mark fold | Aqua `#66C0FF` (light) / `#6EC6FF` (dark) | `--logo-fold` |
| Wordmark | lowercase **airtracking**, Sora 800, cobalt on light / `#7CC8FF` on dark | `.brand-txt`, `--logo-word` |
| Descriptor | WATER QUALITY CONTROL, tracked small caps | `.brand-txt small` |
| App icon / favicon | `#1590F5 → #0750B8` gradient tile, white mark, `#9DD8FF` fold | `assets/img/favicon.svg` |
| Browser chrome | `theme-color` `#0B5CFF` | `index.html` |

The mark and wordmark keep the deeper cobalt (`#0B5CFF`) while the working UI
uses the azure ramp below. The two are deliberately close in hue; cobalt is the
identity asset, azure is the interface. Do not introduce a third accent colour
for interactive states.

Final artwork lives in `brand/` (`airtracking-logo-light.svg`,
`airtracking-logo-dark.svg`, `airtracking-mark.svg`,
`airtracking-mark-reversed.svg`, `airtracking-icon.svg`,
`airtracking-brand-sheet.png`).

### Typography

- **Sora** (variable 100–800, OFL) — wordmark, page titles, card titles, big
  numerals and the boot-loader wordmark. `--display`.
- **DM Sans** (variable 100–1000, OFL) — interface copy, labels, buttons, table
  data, chips. `--sans`.
- Both are self-hosted in `assets/fonts/` (`sora-latin*.woff2`,
  `dmsans-latin*.woff2`) with `font-display: swap` and latin / latin-ext
  subsetting. No CDN, no network calls.

---

## 2. Colour tokens

All colour lives in custom properties on `:root` and `[data-theme="dark"]` in
`assets/css/app.css`. Component colours reference these tokens; the only
remaining literal values are one-off visual effects (shadows, map glass
overlays, pin chips and the brand gradient stops).

### Light — cool ice ground, white cards, azure actions

| Token | Value | Role |
| --- | --- | --- |
| `--bg` | `#EDF4FB` | ice-white page ground |
| `--card` | `#FFFFFF` | white cards, pill tab bar, sheets |
| `--card-2` | `#F2F8FE` | inset surfaces, segmented tracks |
| `--brand-wash` / `--brand-wash-2` | `#DEEDFC` / `#E9F4FF` | soft blue fills |
| `--ink` / `--ink-2` / `--muted` | `#10263F` / `#3E5672` / `#56708C` | text hierarchy |
| `--line` / `--line-2` | `#DFEAF6` / `#C6D9EC` | hairlines and control borders |
| `--brand` / `--brand-d` | `#0E8CF0` / `#0B6FD4` | azure base |
| `--brand-text` | `#0966C4` | blue text / icons on light |
| `--brand-line` | `#AFD5FA` | active chip ring |
| `--brand-grad` | `135deg #0E84E8 → #0B72D8 55% → #0860C2` | active pills, glider thumb, primary buttons |
| `--brand-card` | `148deg #1C92EC → #0E81E3 48% → #0861C5` | phone overview hero card |
| `--active-bg` / `--active-fg` | `#0B72D8` / `#FFFFFF` | solid fallback for active tabs |
| status ok / warn / crit | `#12A583` / `#E0911F` / `#DA5343` | semantic state, never reused for selection |
| `--ok-bg` / `--warn-bg` / `--crit-bg` | `#DCF4ED` / `#FCF0D8` / `#FBE4DF` | status pill fills |

### Dark — deep navy surfaces, electric blue brand

| Token | Light | Dark |
| --- | --- | --- |
| `--bg` | `#EDF4FB` | `#081522` |
| `--card` / `--card-2` | `#FFFFFF` / `#F2F8FE` | `#0F2236` / `#16314B` |
| `--ink` / `--ink-2` / `--muted` | `#10263F` / `#3E5672` / `#56708C` | `#EAF4FF` / `#B5CCE3` / `#8AA2BD` |
| `--line` / `--line-2` | `#DFEAF6` / `#C6D9EC` | `#1D3955` / `#2A4C6D` |
| `--brand` / `--brand-text` | `#0E8CF0` / `#0966C4` | `#38A8FF` / `#6EC6FF` |
| `--brand-grad` | azure ramp | `135deg #1A8CE8 → #1077D8 55% → #0B61BE` |
| `--brand-card` | azure ramp | `148deg #1788E2 → #0E70D0 50% → #0A55AA` |

### Rules

- **Blue means “selected / actionable”.** Status colours (teal-green, amber,
  coral) are reserved for water-quality state and must stay readable next to
  blue — e.g. the active station chip flips its status dot to `#5CE0BD`,
  `#FFD27A` or `#FF9C8C` on the blue pill.
- Gradients are reserved for the active pill, glider thumb, primary button,
  avatar tile, brand badge and the phone hero card. Cards are flat white.
- Contrast: body copy uses `--ink` or `--ink-2` (≥ 4.5:1 on card / bg); muted
  text is for secondary metadata only. White on `--brand-grad` is reserved for
  600-weight labels and icons.
- Do not hard-code new hex values; add or reuse a token. (Existing literal
  values are limited to shadows, glass overlays and pin chips.)

---

## 3. Layout shells

| Breakpoint | Shell |
| --- | --- |
| **≥ 1080 px** | Fixed 266 px sidebar (236 px between 1080 and 1180 px; brand, workspace nav, network card, sync footer) + 68 px topbar (title, search, theme, refresh, Export CSV, brand-mark menu button) + scrolling content grid. |
| **< 1080 px** | Phone shell: sticky glass header (`m-head`), page content, fixed floating bottom tab bar (`m-tabs`), bottom sheets (`sheet`) with scrim, dark-glass map chrome. |

### Phone patterns (from the smart-home reference)

- Ice-white ground with a soft blue glow at the top; white 26 px-radius cards.
- **Floating white tab pill** with one blue gradient/glass circle for the active
  destination and a separate circular **More** button on the left; on the map
  route the pill turns into dark navy glass so it blends with the imagery.
- **Overview hero card** becomes a full blue gradient card with white text,
  white active metric pill and white/amber/coral 24-hour bars instead of the
  desktop light card.
- Station chips scroll sideways, with the active chip auto-centred.
- Sheets slide up from the bottom with a grip, rounded top corners and safe-area
  padding.
- Hit targets: ≥ 44 px on the map controls, 54 px tab circles, 38–44 px chips.

---

## 4. Tab micro-interaction system

Every tab-like control shares one motion grammar. It was designed with the
four-part interaction model (trigger → rules → feedback → loops & modes).
Interaction states animate `transform`, `opacity` and `filter`; the only
exceptions are the clipped sheen sweep, the boot tag’s letter-spacing and the
boot curtain’s border-radius.

### Motion tokens

The scale below is defined on `:root`. Existing rules inline the equivalent
durations (for example `420ms var(--ease-spring)`) and consume `--ease-out` /
`--ease-spring`; the `--dur-*` and `--ease-pop` tokens are the reference scale
for new motion work.

| Token | Value | Use |
| --- | --- | --- |
| `--dur-1` | `120ms` | colour / border swaps |
| `--dur-2` | `220ms` | press and hover responses |
| `--dur-3` | `420ms` | glider travel and selection pop |
| `--ease-out` | `cubic-bezier(.2,.8,.2,1)` | sheen, width/height settle |
| `--ease-spring` | `cubic-bezier(.34,1.56,.64,1)` | glider travel, pop, icon nudge |
| `--ease-pop` | `cubic-bezier(.3,1.35,.55,1)` | reference curve for badges |

### The grammar

1. **Press feedback (all tabs):** `:active { transform: scale(.94–.95) }` gives
   an immediate tactile response on mouse and touch before the state changes.
2. **Selection pop:** the newly active tab runs `tabPop` (`scale .9 → 1.045 →
   1`, 420 ms spring). Re-rendered views replay it automatically; in-place
   toggles replay via `bump()` when the already-active tab is tapped again.
3. **Sheen sweep:** a narrow diagonal highlight (`tabSheen`, 620 ms) crosses the
   newly active surface via `::after`, giving the eye a “this one is live”
   confirmation without moving surrounding layout.
4. **Gliding thumb:** any container with a `.seg-thumb` / `.m-thumb` /
   `.nav-glider` child slides a single pill behind the active tab with the
   spring curve (`transform .42s var(--ease-spring)`). If JS is absent or the
   container is hidden, the button's own `.is-active` / `.is-on` style is the
   visual fallback (`:not(.has-thumb)` / `.has-thumb` overrides).
5. **Content character:** each destination tab animates its own icon when it
   becomes active — Home hops, Insights rocks like a chart, Map drops like a
   pin, Alerts rings once, More rotates its dots, station chips pop their
   status dot, filter chips pop their count badge.
6. **Hover (fine pointers only):** under
   `@media (hover: hover) and (pointer: fine)` inactive tabs lift 1 px, side-nav
   icons nudge 2 px and active surfaces brighten slightly. Touch devices never
   get sticky hover states.

### Inventory

| Control | Location | Active style | Feedback on select |
| --- | --- | --- | --- |
| Desktop sidebar `.side-item` | `index.html` | `.nav-glider` gradient pill behind the row | glider glides + sheen, `tabPop`, icon motion (`iconHome` / `iconChart` / `iconMap` / `iconBell`) |
| Mobile tab bar `.m-tab` | `index.html` | `.m-thumb` blue circle inside the white/glass pill | thumb springs between circles + sheen, icon motion, label/ icon flip to white |
| Mobile More `#moreBtn` | `index.html` | gradient circle + soft ring | `circlePop`, `iconDots`; `tabPress` bump on re-tap |
| Station chips `.chip` | overview, insights | gradient pill (thumb) | thumb glides from the old chip, `dotPop`, row scrolls the active chip to centre |
| Hero metric pills `.hero-tab` | overview hero | gradient pill (desktop) / white pill (phone hero) | thumb glides, `tabPop`, sheen |
| Trend range `.seg-btn` (7D/14D/30D) | overview trend | white pill (light) / gradient pill (dark) | thumb glides across the re-rendered control, sheen |
| Parameter tabs `.ptab` | overview trend | `--brand-wash` pill with `--brand-line` ring | thumb glides, sheen, `tabPop` |
| Alert filters `.fchip` | alerts | gradient pill (thumb) | thumb glides, count badge pops |
| Map style `.map-style button` | map (desktop) | white glass pill (thumb) on the dark map | thumb glides in place, sheen, `aria-pressed` updated |
| Appearance `.sheet-seg button` | More sheet | gradient pill (thumb) | thumb glides in place, sheen, theme flips live |
| Inline links / buttons `.btn`, `.glass-btn`, `.dots` | global | — | colour + press scale, focus ring |

### How the glider works

`syncThumbs()` in `assets/js/app.js` runs after every `render()`, after
`setTheme()`, `setMapStyle()`, `openSheet()`, on debounced resize and once
fonts are ready. `mountThumb(host, key, activeSelector, cls)`:

1. Finds (or creates) the thumb as the first child of the positioned container
   (`.side-nav`, `.m-tab-pill`, `.hero-tabs`, `.seg`, `.ptabs`,
   `.station-chips`, `.fchips`, `.map-style`, `.sheet-seg` are
   `position: relative`).
2. Measures the active button relative to the host and writes `width`,
   `height` and `translate3d(x, y, 0)` in px.
3. Remembers the last box per `key` in `thumbMemo`. When a view is rebuilt with
   `root.innerHTML`, the fresh thumb is first placed at the **old** slot with
   transitions off, then moved to the new one — so it visibly glides from the
   previous tab instead of flying in from the corner.
4. If the target slot changed, replays the sheen (`is-sheen`). Same slot means
   no sheen (e.g. re-rendering the overview on the same station).
5. If there is no active button (e.g. the More sheet is open on the Stations
   view), the thumb fades out and `has-thumb` is removed, so the button's own
   active style takes over.

The desktop sidebar glider uses the class `.nav-glider`; the mobile tab circle
is pre-rendered in `index.html` as `.m-thumb`; all other containers get a
`.seg-thumb` created on demand.

### ARIA and keyboard

- Sidebar items and mobile tabs carry `aria-current="page"` on the active
  destination (toggled in `updateChrome()`).
- Hero metric pills, filter chips, map style and appearance buttons are toggle
  buttons with `aria-pressed` kept in sync; their groups are `role="group"`.
- Station chips, trend range and parameter tabs are `role="tab"` inside
  `role="tablist"` with `aria-selected`; every control is a real `<button>`
  reachable by Tab and activated by Enter/Space.
- Focus is never removed — the global `:focus-visible` ring stays visible.

### Modes and reduced motion

- `@media (prefers-reduced-motion: reduce)` sets `animation: none`,
  `transition: none` and `scroll-behavior: auto` on everything, and `bump()` /
  `sheenThumb()` check `matchMedia` so they do not restart anything. Thumbs are
  still positioned correctly — they just jump instead of gliding — and every
  state change remains readable through colour, weight and icon fill.
- The glider is interruptible: a new selection only updates the target
  transform, so the spring retargets from wherever the thumb currently is.
- Only compositor properties are animated (`transform`, `opacity`); the sheen
  animates a pseudo-element's transform. Layout is never animated.

---

## 5. Map and imagery

Real Esri imagery around Kota Malang is bundled as four static JPGs
(`assets/img/malang-{wide,tall}-{sat,street}.jpg`) so the map works offline and
without API keys. The wide crop is used for landscape-ish frames, the tall crop
for portrait/phone frames; pins are positioned by lat/lng and the layer is
fitted in `fitMap()`. Both satellite and street layers receive a cool navy tint
in CSS so pins, tags and glass controls stay legible in light and dark themes.

Required attribution, always visible on the map:

> Imagery © Esri, Maxar, Earthstar Geographics · Map © Esri, HERE, Garmin, OpenStreetMap contributors

---

## 6. Design check

Run through this list before shipping a UI change.

**Colour & brand**

- [ ] New surfaces use tokens (`--bg`, `--card`, `--card-2`, `--brand-*`,
      `--ink*`, `--line*`) in both light and dark themes.
- [ ] Blue is selection/action only; status teal / amber / coral still reads as
      state on blue pills.
- [ ] Logo and `theme-color` stay cobalt (`#0B5CFF`); the favicon keeps its
      `#1590F5 → #0750B8` tile — no random blues.
- [ ] No purple gradients, no decorative colour blobs, no emoji as icons.

**Type & density**

- [ ] Display titles use Sora via `--display`; UI text uses DM Sans via `--sans`.
- [ ] Numbers that change use `font-variant-numeric: tabular-nums`.
- [ ] No text is clipped at 360 px, 820 px, 1080 px or 1280 px; long station
      names truncate with ellipsis where the layout requires it.
- [ ] Tap targets on phone are ≥ 44 px; icon-only buttons have `aria-label`.

**Tabs & motion**

- [ ] Every tab-like control has press feedback, an obvious active state, and
      correct `aria-current` / `aria-selected` / `aria-pressed`.
- [ ] New segmented controls get a thumb via `mountThumb()` in `syncThumbs()`
      and a container with `position: relative`; the active button keeps a
      fallback style when `has-thumb` is absent.
- [ ] Re-tapping the active destination gives feedback (`bump()`), not silence.
- [ ] Animations use only `transform` / `opacity` / `filter` and finish within
      ~650 ms; nothing loops indefinitely except the live pulse and pin ripple.
- [ ] With `prefers-reduced-motion: reduce` forced, every state is still clear
      and no thumb is left invisible or misplaced.
- [ ] Hover effects are wrapped in `@media (hover: hover) and (pointer: fine)`.

**Content & honesty**

- [ ] Demo data is labelled as simulated; predictions are labelled rule-based.
- [ ] Map attribution is present and readable on both shells.
- [ ] CSV export and the 30-day history count still work after template edits.

**Verification recipe (used for this build)**

Static screenshots were captured with headless Chrome at 390×844 (light + dark),
360×780, 820×1180, 1280×900 and 1280×1800, with
`--force-prefers-reduced-motion` so states are deterministic, plus click
sequences for station chips, alert filters, map style and the appearance
toggle. Console logs were captured with `--enable-logging=stderr` and checked
for zero errors on all five routes.

---

## 7. File map

```
index.html               shell, boot overlay, SVG sprite, nav + mobile tab pill, overlays
screenshots/             final desktop web (1440×960) and phone app (390×844) renders
assets/css/app.css       tokens, desktop shell, components, phone shell, motion, reduced motion
assets/js/data.js        deterministic demo data + limits/status rules
assets/js/ui.js          HTML/SVG builders (gauge, sparkline, trend, bars, chips)
assets/js/views.js       per-view templates
assets/js/app.js         state, routing, render, updateChrome, syncThumbs, sheets, export
assets/fonts/            Sora + DM Sans variable WOFF2 (OFL)
assets/img/              Esri imagery crops, favicon.svg
brand/                   final SVG lockups, marks, icon and brand sheet PNG
DESIGN.md                this document
README.md                how to open, views, data mapping, credits
```
