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
| **≥ 1080 px** | Fixed 266 px sidebar (236 px between 1080 and 1180 px; brand, workspace nav, network card, sync footer) + 68 px topbar (title, fluid search capped at 330 px, theme, refresh, account avatar; Export CSV lives inside views) + scrolling content grid. The map view fills the remaining viewport height. |
| **< 1080 px** | Phone shell: sticky glass header (`m-head`), page content, fixed floating bottom tab bar (`m-tabs`) with a gliding thumb, bottom sheets (`sheet`) with scrim and swipe-down, dark-glass map chrome with a peek / half / full station sheet, vertical-only pull-to-refresh at scroll top (native overscroll off). |

### Responsive, zoom and locked login

- **Browser zoom** moves the viewport through the same two shells; no view
  overflows horizontally from 1920 px down to 640 px, and the desktop map
  (`height: calc(100dvh - topbar - 24px)`) always fits above the fold.
- **Fluid search**: `.tb-search` is a flex container (`flex: 1 1 150px`,
  `max-width: 330px`, `container-type: inline-size`). It absorbs free topbar
  space, keeps the whole placeholder + `<kbd>/</kbd>` at 1080 px and up
  (`@container (max-width: 252px)` hides the key badge when narrower), and the
  1180 px breakpoint changes only the sidebar width, so the field does not
  jump while zooming.
- **Login** is a locked single screen: `.login` is `height: 100dvh` with
  `overflow-y: auto` only as a fallback, and
  `html:has(#login:not([hidden]))` turns off page scroll and overscroll.
  Height media queries compact it: ≤ 700 px hides facts and tightens desktop /
  portrait spacing, ≤ 560 px uses a compact 46 px field and 42 px submit,
  620–900 px wide at ≤ 560 px tall splits intro and card into two columns, and
  narrow landscape keeps only the card. Verified from 320 × 568 to 844 × 390.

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
exception is the clipped sheen sweep. The boot loader is a separate
`requestAnimationFrame` timeline (see section 6).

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

### Feedback layer (actions, waiting, empty states)

A second feedback group uses the same tokens and the same reduced-motion exit:

| Pattern | Markup / class | Motion |
| --- | --- | --- |
| Ripple + press | `.rip` span injected on `pointerdown` into every button-like host (`.btn` incl. primary, `.icon-btn`, `.btn-icon`, chips, tabs, sidebar rows, glass map buttons, `.map-style` / `.map-ctrl` buttons, `.mi-close`, `.dots`, avatars, `.mh-circle`, sheet/list rows, alert rows) | wave `rip` 620 ms from the fingertip (`scale 0 → 1`, fading; `--rip-bg` white on blue/glass, brand on neutral rows), hosts sink `scale .95` (`.985` on rows) and spring back; pins pop |
| Busy → check | `.btn.is-busy` / `.is-done`, `.icon-btn.*`, `fxBtn()` | inline ring spinner `spin` on `::after`, label/icons hidden, then a drawn tick `checkPop` + `btnDonePop` |
| Promise toast | `.toast.t-{loading,success,error,info}` inside `#toaster` | loading ring becomes check / cross, `toastBar` progress restarts, max 3 stacked (bottom-centre, above the tab bar on phones) |
| Refresh skeleton | `.view-skeleton` + `.sk` blocks | light sweep `skShimmer` (1.2 s) on every block, then `.view.is-enter` fades the re-rendered view in |
| View entrance | `.view.is-rise` (`rise`, 340 ms) | plays only on real view navigation (sidebar, phone tabs, hash, history); in-view re-renders (pin select, card open/close, map style / zoom / reset, hero tabs, alert filters, Settings tabs) do not replay it |
| Map pan | `.map-wrap.can-pan` (`grab` → `.is-panning` `grabbing`), `touch-action: none`, `translate3d(px, py, 0) scale(z)` on `#mapBg` + `#mapPins` | drag moves basemap and pins 1:1 with the pointer / finger, clamped to `(z·layer − frame) / 2`; `.is-panning .map-layer, .is-panning .map-pins { transition: none }` overrides the fitted spring so pins never lag (label sides re-scored once on release); a drag suppresses the trailing click, pins keep their size and open their card on a plain click; controls, station card handles and its scroll area are excluded |
| Pull-to-refresh | `#ptr`, `#ptrArc`, `--ptr-pull` on `<html>` | vertical downward drag from `scrollY = 0` only (sideways / upward drags abort); arc grows with the pull, *Release to refresh* at 72 px, spins while the skeleton is up, springs back after; native overscroll off at ≤ 1079 px |
| Snap sheet (map) | `#mapInfo[data-snap="peek|half|full"]`, `.mi-grab`, `.mi-extra` | drag the grabber/header to snap to nearest of 172 px / 46 dvh / 82 dvh (velocity-aware, rubber-banded); tap the grabber to cycle peek → half → full |
| Generic sheet | `.sheet.is-dragging`, `.sheet-grip` | follows the finger down, rubber-bands when pushed up, dismisses past 112 px or on a fast flick |
| Login feedback | `.login-card.is-shaking`, `.login-hint-wrap.is-on`, `.ff` | card nudge, hint slides out (`grid-template-rows 0fr → 1fr`), floating labels, spinner → check on submit; locked `100dvh` screen with page scroll + overscroll off, height-compacted card that keeps submit and credit on screen |
| Empty states | `.es.es-{first,search,offline,error,done,locked}`, `U.emptyState()` | tinted tile with halo + droplet, eyebrow, title, body and optional action; compact inline variant |

Under reduced motion the ripple and shimmer are not rendered, spinners and
checks stay in their static end state, and sheets/cards jump instead of
travelling. All six empty states are visible at once via **More → Interface
states**.

---

## 5. Map and imagery

Real Esri imagery around Kota Malang is bundled as four static JPGs
(`assets/img/malang-{wide,tall}-{sat,street}.jpg`) so the map works offline and
without API keys. The wide crop is used for landscape-ish frames, the tall crop
for portrait/phone frames; pins are positioned by lat/lng and the layer is
fitted in `fitMap()`: the layer covers the frame plus a small pan margin
(12 % on wide frames, 6 % on tall phone frames, so edge pins stay in view and
there is always room to drag). `applyMapZoom()` applies one shared
`translate3d(panX, panY, 0) scale(zoom)` to the basemap and pin layers, clamps
the pan to the image edges (`mapLimits()`) and toggles `.can-pan`; dragging on
the map (mouse or one finger, `touch-action: none`) pans it with a grab /
grabbing cursor, while `.map-ctrl`, `.map-style`, glass buttons and the station
card are excluded. A drag past 6 px suppresses the following click, so a pin
still opens its card on a normal click and zoom / reset re-centre or clamp as
needed. `layoutMapLabels()` runs after every fit, zoom, pan and re-render,
scoring the five label sides against the frame edges, the title, controls,
attribution line, pin dots and already-placed tags so each tag stays readable
inside the map; wide desktop frames are lifted up to 28 px (when there is spare
image) so bottom pins clear the attribution. Both satellite and street layers
receive a cool navy tint in CSS so pins, tags and glass controls stay legible
in light and dark themes.

Required attribution, always visible on the map:

> Imagery © Esri, Maxar, Earthstar Geographics · Map © Esri, HERE, Garmin, OpenStreetMap contributors

---

## 6. Login gate and Settings workspace

**Boot loader (white / dark screens).** Before the app paints, a full-viewport
overlay shows the blue app-icon tile carrying the Airtracking droplet mark as a
liquid vessel, with the `airtracking` wordmark and “Water Quality Control”
tagline below: tile + wordmark enter over 0–0.42 s, liquid rises inside the
droplet (two clipped wave layers + rising bubbles) over 0.42–3.4 s, the full
logo holds to 3.92 s, then a rising wave clears the splash over 3.92–5.07 s. One
wave function drives the `#boot` clip polygon, the wash crest and the foam line:
the splash stays visible above the crest while the app is revealed below it
under a fading blue gradient, and the crest exits above the top edge before
`#boot` and `#bootWash` are removed from the DOM and `html.booting` is cleared.
Light theme = ice-white canvas with the brand-blue tile and white→aqua liquid;
dark theme = midnight-navy canvas, the same tile and a blue wash wave. The loader
deliberately carries no counter, station-count or sync copy, so it stays valid as
stations are added or removed; the login intro and station count below it follow
the live list. The timeline is driven by `requestAnimationFrame` with
`Date.now()` elapsed time. Under `prefers-reduced-motion: reduce` the loader
shows the full droplet, wordmark and tagline statically, then fades after 1 s
with no liquid motion or wave wash. A click/tap/key press after 0.45 s skips (not
once the wave starts); a `<head>` fallback timer finishes at 6.8 s.

**Login gate.** Anonymous visitors see a centered card on the ice-blue ground:
brand lockup, a short product line, floating-label email + password fields
(`.ff`, eye toggle on the password), and an inline error hint that stays
collapsed until needed. No accounts are listed or pre-filled on the card. An
invalid submit nudges the card (`loginNudge`) and slides the hint out; a valid
one turns the submit button into a spinner and then a check before the app
starts. Below 1080 px the card becomes a full-width sheet-like panel. While a
session is being restored the login stays hidden behind the boot curtain; once
signed in, `#login` is hidden and `#app` + `#mHead` + `#mTabs` are revealed.
While the gate is shown, `html:has(#login:not([hidden]))` and `body` lock page
overflow and overscroll (`height: 100dvh` on `.login`, `overflow-y: auto` only
as a fallback), so a phone cannot scroll or bounce the sign-in screen; height
media queries shrink the intro, fields and card for short portrait and
landscape viewports (see section 3).

**Settings view (`#/settings`).**

- **Tabs** (`.set-tabs`): Stations, Networks, Live map, ESP credentials, Access
  (admin only) — same press / pop / sheen / gliding-thumb grammar as other tab
  groups. Tabs a role cannot use are not rendered at all, not merely disabled.
- **Cards:** white cards on the ice-white ground, each with a kicker + icon,
  a Sora title, a one-line description, then a form or list.
- **Forms:** two- to four-column grid on desktop; labels above inputs; inline
  `.set-error` message under the grid plus `.is-invalid` on the offending
  input; disabled inputs for read-only roles.
- **Lists:** station cards (add form with auto `AIR-XX` preview, inline delete
  confirm; 1–50 stations, last one cannot be deleted), network rows (with
  priority controls and a confirm bar for delete), coordinate editor, ESP token
  cards (masked value by default, reveal / copy / rotate), and the Access user
  table + role matrix.
- **Map coordinates:** a four-column grid row per station on desktop
  (Station · Latitude · Longitude · Status) that collapses to a two-column
  block on phones; status chips flip between teal “Inside bounds” and coral
  “Outside bounds” as values change.
- **Sync pill** (`#setSync`): *Synced* / *Saving…* / *Read-only* / *Saved in
  this browser* / *Offline* — the only place network state is surfaced.
- **Roles visually:** viewer sees a read-only callout, no save buttons, no ESP
  or Access tab, masked passwords; operator sees four tabs; admin sees five.

---

## 7. Design check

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

**Feedback & waiting**

- [ ] Async buttons run busy → done (`fxBtn`), not just `disabled`.
- [ ] Refresh / data swaps show the `.view-skeleton` shimmer and answer with a
      promise toast; reduced motion still lands on the re-rendered view.
- [ ] Phone views keep pull-to-refresh at scroll top (except the map and
      sheets), the map info sheet snaps peek / half / full, and sheets swipe
      down to dismiss with a rubber-band when pushed up.
- [ ] Empty views use one of the six `U.emptyState()` kinds, and
      **More → Interface states** still shows all six side by side.
- [ ] Export CSV stays contextual (Recent measurements card, station cards,
      phone More sheet); the desktop topbar holds search, theme, refresh,
      account.

**Content & honesty**

- [ ] Offline stations show blank values, no alerts, no compliance and no score; the map pin reads “Offline · no reading”.
- [ ] Map attribution is present and readable on both shells.
- [ ] CSV export and the 30-day history table still work after template edits.
- [ ] Login and Settings follow the role rules: hidden tabs are not rendered,
      disabled inputs are `disabled`, and no key/password appears in the viewer DOM.
- [ ] Settings forms show inline errors, keep focus states visible, and sync
      status is readable from the pill; phone layouts have no horizontal page
      overflow at 390 px.

**Verification recipe (used for this build)**

The server suite (`npm test` in `server/`) covers auth, roles and settings.
The headless Chrome checks (`dynamic-test.mjs`, 82 assertions) cover the loader
timeline, reduced motion, station add/edit/delete, every view at 390 / 820 /
1024 / 1440 px with zero console errors and no horizontal overflow, the
`file://` login gate, then the feedback layer: login shake + hint, skeleton +
toast + check icon, six-state board, pull-to-refresh at the top of the phone
view, map snap-sheet cycle and swipe-dismiss on the More sheet. Static renders
for this build live in `screenshots/`; every state in the design check above is
readable in light and dark at both shells.

---

## 8. File map

```
index.html               shell, boot overlay, SVG sprite, login form, nav + mobile tab pill, overlays
screenshots/             final desktop web (1440×960) and phone app (390×844) renders incl. login + settings
assets/css/app.css       tokens, desktop shell, components, phone shell, motion, login, settings, reduced motion
assets/js/data.js        deterministic sample data + limits/status rules
assets/js/ui.js          HTML/SVG builders (gauge, charts, pills, emptyState, …)
assets/js/config.js      auth mode config
assets/js/auth.js        Better Auth client wrapper, session gate, role helpers
assets/js/settings.js    settings store + /api/settings sync + redaction
assets/js/settings-view.js  Settings workspace templates + actions (Stations, Networks, Map, ESP, Access)
assets/js/views.js       per-view templates
assets/js/app.js         state, routing, render, updateChrome, syncThumbs, fxBtn/toasts, pull + sheets, export
assets/js/vendor/        prebuilt Better Auth client bundle
assets/fonts/            Sora + DM Sans variable WOFF2 (OFL)
assets/img/              Esri imagery crops, favicon.svg
brand/                   final SVG lockups, marks, icon and brand sheet PNG
server/                  Node.js companion: Better Auth, roles, settings API, seed, tests
DESIGN.md                this document
README.md                how to open, views, settings, auth, data mapping, credits
```
