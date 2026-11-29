# Cadence – UX Specification (v1)

Owner: UX/Product Design · Audience: Senior Software Engineer · Status: Ready to build
Companion docs: `PRODUCT_BRIEF.md` (scope), `PROGRAM_SPEC.md` (physio: exercises, sets/reps, progression rules)

This spec defines the **experience**, not the program. Wherever this doc says "from the program", the value
(exercise names, sets, reps, durations, rest, cues, session types, progression criteria, recommended
weight timeline) comes from `PROGRAM_SPEC.md` / the progression engine. If the two docs disagree on
*content*, the program spec wins; on *presentation and behaviour*, this spec wins.

Implement with React + Tailwind (v3 config syntax shown; for Tailwind v4 put the same values in `@theme`).
Do not add UI libraries. Icons are inlined SVG (Heroicons v2, MIT, copied into a local `icons.tsx`).

---

## 0. Contents

1. Design principles
2. Brand
3. Visual language and design tokens (Tailwind)
4. Core components
5. Navigation model and app chrome
6. Screen specs: Today, Program, Progress, Settings
7. Workout player
8. Install-to-Home-Screen hint
9. Data safety UX (export, import, reset, storage wipe)
10. Accessibility
11. Motion and micro-interactions
12. Copy guide and string list
13. Design QA checklist

---

## 1. Design principles

1. **One tap to sweat.** Opening the app lands on Today with a full-width **Start** button above the fold. One tap
   starts the workout. No onboarding, no confirmation, no "are you ready?" dialog. Anything optional (reviewing
   exercises, adjusting weight) is reachable but never in the way.
2. **Glanceable from 2 metres.** Mid-workout, the phone is on the mat or the bike's handlebars. The single most
   important number (reps, seconds left, rest remaining) is the biggest thing on screen, high contrast, tabular
   digits. Exercise name is the second-biggest thing. Everything else is quieter.
3. **One thumb, sweaty hands.** All in-workout controls sit in the bottom 40% of the screen and are ≥ 56 px
   tall. Nothing important depends on precision, swipes or long-press. The only top-of-screen control is Pause.
4. **Defaults that just work; re-setup in 30 seconds.** Sensible defaults are applied on first launch so the user
   can train immediately. Every setting lives on one Settings screen that can be re-entered in under 30 seconds
   if storage is wiped. Backup/restore is two taps.
5. **Feels native, not "webby".** iOS system font, iOS colours, grouped inset lists, segmented controls, switches,
   sheets, large titles that collapse, no text selection or tap highlight on controls, no rubber-band reveals of
   white page background, respects safe areas, dark mode and Dynamic Type.
6. **Encourage, never guilt.** Missed days are not punished in copy or visuals. Streaks celebrate; they do not
   scold. The tone is a calm, competent mate who happens to be a coach.
7. **Time is the contract.** The user's time budget (5 or 10 min) is shown on every session surface and the
   player shows time remaining. We never present a session that cannot finish in its stated time.

---

## 2. Brand

### 2.1 Personality
- **Name:** Cadence – steady rhythm, the beat you keep. Small, regular reps beat heroic, irregular efforts.
- **Personality:** Calm, confident, efficient, quietly encouraging. Think a good physio: direct, warm, no hype.
- **Not:** Bro-y, shouty, gamified, neon, "beast mode", exclamation-mark heavy.
- **Voice in three words:** Brief. Warm. Certain.

### 2.2 Brand colour
One accent: **Ember orange** – energetic but grown-up, distinct from iOS blue and Fitness green/pink.
- Light mode `#C2410C` (white text 5.2:1, AA)
- Dark mode `#FF8A4C` (used with near-black text `#1A0B02`, 8.2:1; as tint text on black 9.0:1)

Everything interactive (primary buttons, links, active tab, progress fills, rings) uses the accent. System
green is reserved for switches and "completed" states; red only for destructive actions.

### 2.3 App icon concept – "The beat"
A bold open ring (reads as a **C**, a **timer ring**, and a **cycle**) with a single dot sitting in the ring's
gap (the **beat**). Flat, white on an ember gradient. No text.

Master SVG (1024×1024, full-bleed, square – iOS applies its own corner mask; do **not** round corners):

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#F26A1B"/>
      <stop offset="1" stop-color="#B83A0A"/>
    </linearGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#g)"/>
  <!-- open ring: r=270, stroke 120, 75% of circumference, gap centred at 3 o'clock -->
  <circle cx="512" cy="512" r="270" fill="none" stroke="#FFFFFF" stroke-width="120"
          stroke-linecap="round" stroke-dasharray="1272 425" transform="rotate(45 512 512)"/>
  <!-- the beat -->
  <circle cx="782" cy="512" r="60" fill="#FFFFFF"/>
</svg>
```

Geometry notes: all artwork stays within radius 330 of centre, inside the maskable safe zone (radius 40% =
410 px at 1024), so **one artwork serves both `any` and `maskable`** purposes.

Required exports (PNG, sRGB, no transparency, no rounded corners):

| File | Size | Use | Notes |
|---|---|---|---|
| `apple-touch-icon.png` | 180×180 | iOS Home Screen | Opaque. `<link rel="apple-touch-icon" href="/apple-touch-icon.png">` |
| `icon-192.png` | 192×192 | manifest | `"purpose": "any"` |
| `icon-512.png` | 512×512 | manifest | `"purpose": "any"` |
| `icon-maskable-192.png` | 192×192 | manifest | `"purpose": "maskable"` (same art) |
| `icon-maskable-512.png` | 512×512 | manifest | `"purpose": "maskable"` (same art) |
| `favicon.svg` | vector | browser tab | Same SVG |

Manifest: `name: "Cadence"`, `short_name: "Cadence"`, `display: "standalone"`, `orientation: "portrait"`,
`start_url: "/"`, `scope: "/"`, `background_color: "#F2F2F7"`, `theme_color: "#C2410C"`.

Small-size check: at 29 px (Settings icon size) the dot must still be visible separately from the ring – verify.

### 2.4 Wordmark
"Cadence" set in the system font, semibold, tracking default. No custom logotype in v1. The icon mark (ring + dot)
may be used inline at 28 px on the About row and completion screen.

---

## 3. Visual language and design tokens

### 3.1 Units rule: "chrome in px, content in rem"
- **Content** (text, cards, lists, player numbers) uses `rem`, so it scales with iOS Dynamic Type (see 10.2).
- **System chrome** (nav bar, tab bar, switches, segmented controls, steppers, sheet grabber) uses fixed `px`,
  like iOS, which doesn't scale its controls.
- Root font size is **17 px at default text size** (iOS body). So Tailwind `p-4` = 17 px, `h-11` ≈ 47 px. That's
  intentional and close to iOS 16 pt metrics. Pixel values in this doc are design intent at default size.

### 3.2 Colour tokens (iOS system colours, AA-adjusted where noted)

Define as CSS variables (RGB channels so Tailwind alpha modifiers work), switch on `prefers-color-scheme`.

| Token | Light | Dark | iOS equivalent / use |
|---|---|---|---|
| `bg` | `#F2F2F7` | `#000000` | systemGroupedBackground – page background on tab screens |
| `surface` | `#FFFFFF` | `#1C1C1E` | secondarySystemGroupedBackground – cards, list groups, sheets |
| `surface-2` | `#F2F2F7` | `#2C2C2E` | tertiary – nested fills inside cards, stepper bg |
| `canvas` | `#FFFFFF` | `#000000` | systemBackground – workout player background |
| `label` | `#000000` | `#FFFFFF` | primary text |
| `label-2` | `#6C6C70` | `#98989D` | secondary text. **AA-adjusted** (iOS default fails 4.5:1) |
| `label-3` | `#8E8E93` | `#636366` | placeholder, disabled, chart gridline labels only – never essential text |
| `separator` | `rgb(60 60 67 / 0.29)` | `rgb(84 84 88 / 0.6)` | hairlines |
| `fill` | `rgb(120 120 128 / 0.20)` | `rgb(120 120 128 / 0.36)` | systemFill – switch off track |
| `fill-2` | `rgb(120 120 128 / 0.16)` | `rgb(120 120 128 / 0.32)` | pressed states |
| `fill-3` | `rgb(118 118 128 / 0.12)` | `rgb(118 118 128 / 0.24)` | segmented track, icon button bg, ring track |
| `accent` | `#C2410C` | `#FF8A4C` | brand tint, primary fills |
| `on-accent` | `#FFFFFF` | `#1A0B02` | text/icons on accent fill |
| `accent-soft` | accent @ 12% | accent @ 20% | tinted secondary buttons, banners |
| `success` | `#248A3D` | `#30D158` | completed text/icons |
| `switch-on` | `#34C759` | `#30D158` | iOS switch on-track (decorative, not text) |
| `danger` | `#D70015` | `#FF453A` | destructive text |
| `scrim` | `rgb(0 0 0 / 0.40)` | `rgb(0 0 0 / 0.60)` | sheet backdrop |

```css
/* src/index.css */
:root {
  --bg: 242 242 247; --surface: 255 255 255; --surface-2: 242 242 247; --canvas: 255 255 255;
  --label: 0 0 0; --label-2: 108 108 112; --label-3: 142 142 147;
  --accent: 194 65 12; --on-accent: 255 255 255;
  --success: 36 138 61; --switch-on: 52 199 89; --danger: 215 0 21;
  --separator: rgb(60 60 67 / 0.29);
  --fill: rgb(120 120 128 / 0.20); --fill-2: rgb(120 120 128 / 0.16); --fill-3: rgb(118 118 128 / 0.12);
  --scrim: rgb(0 0 0 / 0.40);
  --accent-soft-alpha: 0.12;
  color-scheme: light dark;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: 0 0 0; --surface: 28 28 30; --surface-2: 44 44 46; --canvas: 0 0 0;
    --label: 255 255 255; --label-2: 152 152 157; --label-3: 99 99 102;
    --accent: 255 138 76; --on-accent: 26 11 2;
    --success: 48 209 88; --switch-on: 48 209 88; --danger: 255 69 58;
    --separator: rgb(84 84 88 / 0.6);
    --fill: rgb(120 120 128 / 0.36); --fill-2: rgb(120 120 128 / 0.32); --fill-3: rgb(118 118 128 / 0.24);
    --scrim: rgb(0 0 0 / 0.60);
    --accent-soft-alpha: 0.20;
  }
}
```

### 3.3 Tailwind config

```js
// tailwind.config.js
const rgb = (v) => `rgb(var(--${v}) / <alpha-value>)`;
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: rgb('bg'), surface: rgb('surface'), 'surface-2': rgb('surface-2'), canvas: rgb('canvas'),
        label: rgb('label'), 'label-2': rgb('label-2'), 'label-3': rgb('label-3'),
        accent: rgb('accent'), 'on-accent': rgb('on-accent'),
        success: rgb('success'), 'switch-on': rgb('switch-on'), danger: rgb('danger'),
        separator: 'var(--separator)', fill: 'var(--fill)', 'fill-2': 'var(--fill-2)', 'fill-3': 'var(--fill-3)',
        scrim: 'var(--scrim)',
        'accent-soft': 'rgb(var(--accent) / var(--accent-soft-alpha))',
      },
      fontFamily: {
        sans: ['-apple-system', 'BlinkMacSystemFont', '"SF Pro Text"', 'system-ui', '"Segoe UI"', 'Roboto',
               '"Helvetica Neue"', 'Arial', 'sans-serif'],
        rounded: ['ui-rounded', '"SF Pro Rounded"', '-apple-system', 'system-ui', 'sans-serif'], // numerals
      },
      // iOS type ramp (Large/default Dynamic Type). rem relative to 17px root.
      fontSize: {
        'large-title': ['2rem',      { lineHeight: '2.4118rem', fontWeight: '700' }], // 34/41
        'title-1':     ['1.6471rem', { lineHeight: '2rem',      fontWeight: '700' }], // 28/34
        'title-2':     ['1.2941rem', { lineHeight: '1.6471rem', fontWeight: '700' }], // 22/28
        'title-3':     ['1.1765rem', { lineHeight: '1.4706rem', fontWeight: '600' }], // 20/25
        headline:      ['1rem',      { lineHeight: '1.2941rem', fontWeight: '600' }], // 17/22
        body:          ['1rem',      { lineHeight: '1.2941rem' }],                    // 17/22
        callout:       ['0.9412rem', { lineHeight: '1.2353rem' }],                    // 16/21
        subhead:       ['0.8824rem', { lineHeight: '1.1765rem' }],                    // 15/20
        footnote:      ['0.7647rem', { lineHeight: '1.0588rem' }],                    // 13/18
        caption:       ['0.7059rem', { lineHeight: '0.9412rem' }],                    // 12/16
        'caption-2':   ['0.6471rem', { lineHeight: '0.7647rem' }],                    // 11/13
        // player display sizes (see 7.x – combine with min(...vw) caps where noted)
        'display-l':   ['4rem',      { lineHeight: '1', fontWeight: '700' }],         // 68 – reps/weight
        'display-xl':  ['5.5rem',    { lineHeight: '1', fontWeight: '600' }],         // 94 – timer digits
      },
      borderRadius: {
        sm: '8px',      // chips, small tags
        control: '9px', // segmented track (thumb = 7px)
        group: '10px',  // grouped inset list sections (iOS inset grouped)
        btn: '14px',    // large buttons, alerts, sheet top
        card: '18px',   // hero cards
        player: '22px', // player primary button
      },
      boxShadow: {
        thumb: '0 3px 8px rgb(0 0 0 / 0.12), 0 3px 1px rgb(0 0 0 / 0.04)',     // segmented thumb, switch knob
        sheet: '0 -1px 0 var(--separator), 0 -8px 30px rgb(0 0 0 / 0.12)',
        float: '0 8px 24px rgb(0 0 0 / 0.12), 0 1px 0 rgb(255 255 255 / 0.06) inset', // floating tab bar
        card: 'none',  // iOS separates cards by surface vs bg colour, not shadow
      },
      spacing: {
        'safe-t': 'env(safe-area-inset-top)', 'safe-b': 'env(safe-area-inset-bottom)',
        'safe-l': 'env(safe-area-inset-left)', 'safe-r': 'env(safe-area-inset-right)',
      },
      transitionTimingFunction: {
        ios: 'cubic-bezier(0.32, 0.72, 0, 1)',     // sheets, pushes
        'ios-out': 'cubic-bezier(0.25, 1, 0.5, 1)', // small UI changes
      },
      minHeight: { tap: '44px' }, minWidth: { tap: '44px' },
    },
  },
};
```

### 3.4 Spacing and layout
- **Screen side margin:** `px-4` (≈17 px), plus `pl-safe-l pr-safe-r` on the outer shell for landscape notches.
- **Vertical rhythm:** section gap `mt-6` (≈25 px) between groups; `gap-3` inside cards; `gap-2` for chip rows.
- **Max content width:** `max-w-[480px] mx-auto` – the app is portrait-phone first; on iPad/desktop it renders as a
  centred phone-width column on `bg`.
- **Tap targets:** every interactive element ≥ 44×44 px (`min-h-tap min-w-tap`). In the player ≥ 56 px.
  If a visual control is smaller (stepper is 32 px tall, close X is 30 px), extend the hit area with padding or a
  transparent `::before` inset (`before:absolute before:-inset-2`).

### 3.5 Safe areas and viewport
`index.html` head (UX-critical):
```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Cadence">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#F2F2F7">
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#000000">
<meta name="format-detection" content="telephone=no">
```
- Nav bar: `pt-safe-t`. Tab bar: `bottom-[max(env(safe-area-inset-bottom),8px)]`. Player bottom controls:
  `pb-[max(env(safe-area-inset-bottom),16px)]`. Sheets: inner bottom padding `pb-safe-b` + 16 px.
- Scroll content gets bottom padding = tab bar height + bottom inset + 16 px so the last row clears the tab bar.
- Global CSS: `html,body{background:rgb(var(--bg));overscroll-behavior-y:none}` (no white flash on bounce);
  `button,a,[role=switch]{-webkit-tap-highlight-color:transparent;touch-action:manipulation;user-select:none;-webkit-user-select:none}`;
  `body{-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}`.
- Status bar: use `default` so status-bar text stays readable in both modes. **QA must verify on device** in light
  and dark. Do not switch to `black-translucent` without UX review: it forces white status-bar text, which is
  unreadable over the light-mode background.

### 3.6 Typography usage
| Role | Class |
|---|---|
| Screen title (large) | `text-large-title text-label` |
| Collapsed nav title | `text-[17px] font-semibold` (px – chrome) |
| Date eyebrow above title | `text-footnote font-semibold uppercase text-label-2` |
| Card title | `text-title-3` |
| Row label | `text-body text-label` |
| Row value | `text-body text-label-2` |
| Section header | `text-footnote uppercase text-label-2 px-4 pb-1.5` |
| Section footer | `text-footnote text-label-2 px-4 pt-1.5` |
| Numbers that update (timers, reps, weights, stats) | add `font-rounded tabular-nums` |

Never use font weights below 400. Never use all-caps for more than 3 words. No italic.

### 3.7 Materials
Translucent chrome (collapsed nav bar, tab bar, player top bar on scroll):
`bg-surface/75 backdrop-blur-xl backdrop-saturate-150` with fallback `supports-[not(backdrop-filter:blur(1px))]:bg-surface`.
Note: the nav bar uses `bg-bg/80` (matches page) not `surface`.

### 3.8 Iconography
Heroicons v2 (MIT) inline SVG, 24×24 viewBox. Outline (stroke 1.5) for inactive / general use; Solid for active tab
and filled states. Size 24 px in tabs, 22 px in rows, 20 px inline with text. Icons take `currentColor`.

| Use | Outline | Solid (active) |
|---|---|---|
| Tab: Today | `play-circle` | `play-circle` (solid) |
| Tab: Program | `calendar-days` | `calendar-days` |
| Tab: Progress | `chart-bar` | `chart-bar` |
| Tab: Settings | `cog-6-tooth` | `cog-6-tooth` |
| Pause / resume | `pause` / `play` | solid |
| Back / skip exercise | `backward` / `forward` | solid |
| Close player / sheet | `x-mark` | – |
| Disclosure | `chevron-right` (16 px, `text-label-3`) | – |
| Form cues | `chevron-down` rotating | – |
| Streak | `fire` | solid |
| Move up / progression | `arrow-trending-up` | – |
| Export / share | `arrow-up-on-square` (resembles iOS Share glyph) | – |
| Import | `arrow-down-tray` | – |
| Reset | `trash` | – |
| Done / completed | `check` / `check-circle` | solid |
| Info / safety | `information-circle` | – |
| Add to Home Screen row | `plus-square` (custom: rounded square 18×18 + plus) | – |

Settings rows use iOS-style coloured icon tiles: 29×29 px, `rounded-[7px]`, white 18 px solid glyph. Tile colours:
Workout = accent, Focus = `#5856D6` (indigo), Dumbbells = `#8E8E93` (grey), Data = `#007AFF` (blue),
Install = `#34C759` (green), Reset = `#FF3B30` (red). Same in dark mode (iOS does this).

---

## 4. Core components

All components: pressed state is visual "haptic feel" (see 11.2). Disabled = `opacity-40 pointer-events-none`.

### 4.1 Buttons
| Variant | Classes |
|---|---|
| **Primary (large)** | `h-[56px] w-full rounded-btn bg-accent text-on-accent text-headline active:scale-[0.97] active:brightness-90 transition duration-100 ease-ios-out` |
| **Player primary** | `h-[72px] w-full rounded-player bg-accent text-on-accent text-title-3 font-semibold` + same press |
| **Tinted secondary** | `h-[50px] rounded-btn bg-accent-soft text-accent text-headline` |
| **Grey secondary** | `h-[50px] rounded-btn bg-fill-3 text-label text-headline` |
| **Plain / link** | `min-h-tap px-2 text-accent text-body active:opacity-40` |
| **Destructive plain** | as plain with `text-danger` |
| **Icon button (round)** | `size-11 rounded-full bg-fill-3 text-label grid place-items-center active:bg-fill` |
| **Player icon button** | `size-[56px] rounded-full bg-fill-3` |

Buttons never show a focus ring on touch; show `focus-visible:ring-2 ring-accent ring-offset-2 ring-offset-bg` for keyboards.

### 4.2 Grouped inset list (Settings, sheets)
```
SECTION HEADER                        ← text-footnote uppercase text-label-2 px-4 pb-1.5 (mx-4)
┌───────────────────────────────────┐ ← mx-4 rounded-group bg-surface overflow-hidden
│ [■] Label                  Value ›│ ← row: min-h-tap px-4 py-[11px] flex items-center gap-3
├──── hairline (inset 16 or 57) ────┤
│ [■] Label                  ( ●)   │
└───────────────────────────────────┘
Footer text explaining the section.   ← text-footnote text-label-2 px-4 pt-1.5 (mx-4)
```
- Hairline separators: `0.5px` – render with a pseudo-element `after:absolute after:bottom-0 after:right-0
  after:left-4 after:h-px after:scale-y-50 after:origin-bottom after:bg-separator`. Left inset = 16 px (no icon) or
  57 px (icon tile 29 + gap 12 + 16). Last row has no separator.
- Tappable rows: `active:bg-fill-2` instantly (no transition in, 200 ms out). Chevron on rows that navigate/open a sheet.
- Value-only rows (no chevron) are not tappable.

### 4.3 Switch (toggle)
- Use a real `<input type="checkbox" switch role="switch">`. On iOS Safari 17.4+ this renders a **native iOS
  switch and produces a real haptic** on toggle. Provide a custom-styled fallback for other browsers:
  track `w-[51px] h-[31px] rounded-full bg-fill`, on `bg-switch-on`; knob `size-[27px] rounded-full bg-white
  shadow-thumb translate-x-[2px]` → `translate-x-[22px]`, 200 ms `ease-ios-out`.
- The whole row is the label (tapping the label toggles).

### 4.4 Segmented control
```
┌─────────────────────────────┐   track: h-[32px] p-[2px] rounded-control bg-fill-3 grid grid-cols-N
│ ┌───────────┐               │   thumb: rounded-[7px] bg-white dark:bg-[#636366] shadow-thumb (absolute, slides)
│ │  10 min   │    5 min      │   label: text-[13px] font-medium; selected font-semibold
│ └───────────┘               │   hit area: whole row ≥ 44px tall
└─────────────────────────────┘
```
- Thumb slides 250 ms `ease-ios` between segments (instant with reduced motion). Dividers (`w-px h-4 bg-separator`)
  between unselected adjacent segments only.
- Semantics: `role="radiogroup"`, segments `role="radio" aria-checked`. Arrow keys move selection.
- In Settings, segmented controls sit on their own row under the label (full width) when > 3 segments; inline
  right-aligned (`w-[160px]`) when 2 segments.

### 4.5 Stepper
```
  12.5 kg   ┌──────┬──────┐       value: text-body font-rounded tabular-nums, min-w-[4.5rem] text-right
            │  −   │  +   │       control: h-[32px] w-[94px] rounded-[8px] bg-fill-3, divider w-px h-[18px] bg-separator
            └──────┴──────┘       glyph: 20px stroke 2 text-label; disabled at min/max → text-label-3
```
- Hit area per half ≥ 44×44 (extend vertically). Press = `bg-fill-2` on the pressed half.
- Press-and-hold repeats after 400 ms at 8/s (optional nicety). Value change animates with a 120 ms vertical
  number roll (reduced motion: instant). Announce new value via `aria-live="polite"`.
- Weight steppers step by the current **increment** setting and display one decimal only when needed
  (`10 kg`, `12.5 kg`, never `10.0 kg`).

### 4.6 Cards
`rounded-card bg-surface p-4` (hero `p-5`). No shadow in light or dark – contrast comes from `bg` vs `surface`.
Tinted banner card: `rounded-card bg-accent-soft p-4` with `text-label` body and accent icon.

### 4.7 Sheets (modal)
- Bottom sheet: `fixed inset-x-0 bottom-0 max-h-[calc(100dvh-env(safe-area-inset-top)-10px)] rounded-t-btn bg-surface
  shadow-sheet`, grabber `mx-auto mt-[5px] h-[5px] w-9 rounded-full bg-label-3/50`.
- Sheet header: 56 px tall, title `text-[17px] font-semibold` centred, right action "Done" (`text-accent font-semibold`)
  or left "Cancel". Close icon button (30 px circle `bg-fill-3`, x-mark 14 px, hit area 44) when no text action.
- Backdrop `bg-scrim` fades 250 ms. Sheet slides `translate-y-full → 0` 350 ms `ease-ios`.
- Dismiss: tap backdrop, Done/close, swipe down on grabber/header (drag > 30% or flick velocity > 0.5 px/ms).
- Focus trapped inside; focus returns to the trigger on close; `aria-modal="true" role="dialog" aria-labelledby`.
- Page behind does not scroll while open (lock `body` overflow).

### 4.8 Alerts and action sheets (iOS style, custom-built – never `window.confirm`)
- **Alert:** centred, `w-[270px] rounded-btn bg-surface/90 backdrop-blur-xl`, title `text-[17px] font-semibold`,
  message `text-[13px]`, padding 16/20; buttons 44 px tall stacked/side-by-side, separated by hairlines; default
  action `font-semibold`; destructive `text-danger`. Appears with scale 1.1→1 + fade 200 ms.
- **Action sheet:** bottom, `mx-2 mb-[max(env(safe-area-inset-bottom),8px)]`, grouped `rounded-btn` block of 57 px
  rows (`text-[20px] text-accent`), plus a separate Cancel block (`font-semibold`). Used for Reset and End workout.

### 4.9 Chips
`inline-flex h-7 items-center rounded-full bg-fill-3 px-2.5 text-footnote font-medium text-label-2`. Accent variant
`bg-accent-soft text-accent`. Used for focus areas and session meta. Not interactive in v1.

### 4.10 Progress ring
SVG, `viewBox="0 0 100 100"`, track circle `stroke-fill-3`, progress circle `stroke-accent`, `stroke-linecap="round"`,
rotated −90°, progress via `stroke-dasharray`/`stroke-dashoffset`. Stroke width: 8 (player rest ring), 12 (weekly ring).

---

## 5. Navigation model and app chrome

```
App shell
├── Tab bar (persistent): Today · Program · Progress · Settings
│     ├── Today ──▶ [Session overview sheet] ──▶ Workout player (full-screen cover)
│     ├── Program ─▶ [Day detail sheet]
│     ├── Progress
│     └── Settings ─▶ [Add to Home Screen sheet] · [Import preview sheet] · [Reset action sheet]
└── Workout player: full-screen cover, hides tab bar, own flow (7.x)
```
- No routing library needed; tabs are state. Persist the last tab only within a session (cold launch always
  opens **Today** – principle 1). Use hash routes (`#/today` etc.) only if it simplifies; don't deep-link the player.
- Tab switches are instant (iOS doesn't animate them). Each tab keeps its own scroll position.
- Tapping the active tab scrolls that screen to the top (iOS convention).

### 5.1 Navigation bar with collapsing large title
```
┌──────────────────────────────────┐  ← status bar (safe-area-inset-top)
│              Today               │  ← inline bar 44px: appears when large title scrolls away
├──────────────────────────────────┤     (opacity 0→1, 150ms; bg transparent → material + hairline)
│ SUNDAY 29 NOVEMBER               │  ← eyebrow (Today only)
│ Today                            │  ← large title, text-large-title, px-4 pb-2
```
- Structure: sticky header (`sticky top-0 z-20 pt-safe-t h-[calc(44px+env(safe-area-inset-top))]`) containing the
  inline title (`opacity-0`), then scroll content starting with the large title.
- Implement with an `IntersectionObserver` on the large title (rootMargin `-44px` top). When not intersecting:
  header gets `data-collapsed` → `bg-bg/80 backdrop-blur-xl` + bottom hairline + inline title `opacity-100`.
- Optional polish: as the user pulls down past top, large title scales up to 1.05 from left origin (skip with reduced motion).
- Right-side nav action: none in v1 on any tab screen (keep chrome empty and calm).

### 5.2 Tab bar (floating capsule, current-iOS style)
```
          ┌────────────────────────────────────────────┐
          │  (▶︎)       ▦          ▮▮▮         ⚙︎       │   icons 24px
          │ Today    Program    Progress   Settings    │   labels 10px font-medium
          └────────────────────────────────────────────┘
                     ↑ bottom: max(safe-area, 8px)
```
- `fixed inset-x-4 bottom-[max(env(safe-area-inset-bottom),8px)] z-30 h-[62px] rounded-full
  bg-surface/75 backdrop-blur-xl backdrop-saturate-150 shadow-float ring-1 ring-black/5 dark:ring-white/10
  grid grid-cols-4 p-1` (centre and cap at `max-w-[448px] mx-auto`).
- Item: `flex flex-col items-center justify-center gap-[2px] rounded-full text-[10px] font-medium`.
  Active: `text-accent` + solid icon + `bg-fill-3` pill behind the item. Inactive: `text-label-2` + outline icon.
- Press: item scales to 0.92 for 100 ms.
- `role="tablist"`, items `role="tab" aria-selected aria-controls`. Labels always visible (no icon-only).
- Hidden while the workout player is open and while the on-screen keyboard is up (not expected in v1).

---

## 6. Screen specs

### 6.0 Global states and precedence

The app has no account and no onboarding. On launch:
1. Read storage. If `localStorage` is unavailable (Private Browsing / quota): show **Storage unavailable** banner
   on every tab: "Private Browsing is on, so Cadence can't save your progress." App still works for the session.
2. If no saved settings: **apply defaults immediately** and mark `firstRun = true` (shows Welcome card on Today).
   Defaults: session 10 min · 7 training days · all focus areas on · starting weight 10 kg · current weight 10 kg ·
   increment 2.5 kg · timer sounds on.
3. Call `navigator.storage.persist()` once (reduces eviction risk; ignore result).

**Today hero state precedence** (first match wins):
`in-progress (resumable)` → `completed today` → `rest day` → `session ready`.
Overlays that stack above the hero (in this order): Install hint (8) → Welcome / first run → Progression ready.
Max two overlay cards visible at once; if three apply, hide Install hint for this launch.

### 6.1 Today

Purpose: start today's session in one tap. Everything else is secondary.

#### 6.1.1 Session ready (default)
```
┌──────────────────────────────────────┐
│ SUNDAY 29 NOVEMBER                   │
│ Today                                │
│                                      │
│ ┌──────────────────────────────────┐ │
│ │ STRENGTH · UPPER          Week 3 │ │ ← eyebrow: session type (from program) · program week
│ │ Push & Pull                      │ │ ← title-1, session name from program
│ │                                  │ │
│ │  10 min   ·   5 exercises        │ │ ← callout text-label-2, icons clock / list
│ │  12.5 kg dumbbells               │ │ ← callout; omitted if no dumbbell work today
│ │                                  │ │
│ │ (Chest) (Back) (Shoulders)       │ │ ← chips
│ │                                  │ │
│ │ ┌──────────────────────────────┐ │ │
│ │ │          ▶  Start            │ │ │ ← PRIMARY 56px. One tap → player
│ │ └──────────────────────────────┘ │ │
│ │       See exercises  ›           │ │ ← plain button → Session overview sheet
│ └──────────────────────────────────┘ │
│                                      │
│ THIS WEEK                            │
│ ┌──────────────────────────────────┐ │
│ │  M   T   W   T   F   S   S       │ │ ← week strip (6.1.6)
│ │  ✓   ✓   ✓   ·   ✓   ✓  (●)      │ │
│ │  🔥 6-day streak                  │ │
│ └──────────────────────────────────┘ │
│                                      │
│ UP NEXT                              │
│ ┌──────────────────────────────────┐ │
│ │ Mon  Legs & Core · 10 min      › │ │ ← tap → Program tab, that day's sheet
│ └──────────────────────────────────┘ │
│                                      │
│  ╭────────────────────────────────╮  │
│  │ Today  Program Progress Settings│ │
│  ╰────────────────────────────────╯  │
└──────────────────────────────────────┘
```
- Hero card is the "pre-start overview" summary (total time, exercise count, weight). Tapping the **Start** button
  launches the player directly (into **Get ready**, 7.2). Tapping **See exercises** opens the full overview sheet (7.1).
- The Start button must be fully visible above the fold on a 375×667 (iPhone SE) viewport with one overlay card present.
  If two overlay cards are present, the hero must still show at least the Start button on SE – reduce overlay
  cards to a compact 1-line form if needed.
- Recovery-type sessions (from program; light bike/mobility) use the same hero with eyebrow "RECOVERY" and copy
  line "Light day. Keep it easy." – never treated as lesser.

#### 6.1.2 First run / storage wiped (Welcome card above hero)
```
┌──────────────────────────────────┐
│ 👋  Welcome to Cadence        ✕  │  ← headline; ✕ dismiss (44px hit)
│ You're set up with sensible      │
│ defaults: 10-minute sessions,    │
│ every day, 10 kg dumbbells.      │  ← body, values pulled from actual defaults
│ Start now, or tweak them first.  │
│                                  │
│ [ Check settings ]  Restore backup│ ← tinted secondary (→ Settings tab) · plain (→ Import flow)
└──────────────────────────────────┘
```
- Card style: `rounded-card bg-accent-soft p-4`.
- Shows until: dismissed, or first session completed, or any setting changed. Never shows again after that
  (store `welcomeDismissed`). Wiped storage = fresh first run; this is by design (the Restore link is the recovery path).
- The 👋 in the wireframe is a placeholder: use the `hand-raised` Heroicon in accent. No emoji anywhere in the UI (they render inconsistently); the same applies to 🔥/📅/🔊 placeholders in other wireframes – use the Heroicons listed in 3.8.

#### 6.1.3 In progress (resumable)
If the player was interrupted (app killed, phone died) on the **same calendar day**, the hero becomes:
```
│ IN PROGRESS                               │
│ Push & Pull                               │
│ 3 of 5 exercises done · about 4 min left  │
│ [        ▶  Resume        ]               │  ← primary
│            Start over                     │  ← plain
```
Player state is persisted on every step change (exercise, set, phase, logged reps, remaining time). Interrupted
sessions from a previous day are discarded silently and saved as partial if ≥ 1 set was logged.

#### 6.1.4 Completed today
```
│ ┌──────────────────────────────────┐ │
│ │        ✓  (64px success circle)  │ │ ← check-circle solid, text-success, draws in once
│ │      Done for today              │ │ ← title-2, centred
│ │  Push & Pull · 9 min 40 s        │ │ ← subhead text-label-2
│ │  That's 7 in a row. Nice work.   │ │ ← body; streak line only if streak ≥ 2
│ │        View summary  ›           │ │ ← plain → read-only completion summary sheet
│ └──────────────────────────────────┘ │
│ TOMORROW                              │
│ │ Legs & Core · 10 min            › │ │
```
No "do another session" CTA – the time budget is the contract. If the session was ended early, title is
"Session logged" and subline "3 of 5 exercises · something beats nothing."

#### 6.1.5 Rest day (only when training days < 7 and today isn't scheduled)
```
│ ┌──────────────────────────────────┐ │
│ │  (moon icon, 48px, text-label-2) │ │
│ │  Rest day                        │ │ ← title-2
│ │  Recovery is part of the program.│ │
│ │  Next up: Legs & Core, tomorrow. │ │
│ │  [ Optional: 5-min mobility ]    │ │ ← grey secondary; only if program defines an optional session
│ └──────────────────────────────────┘ │
```
Doing the optional session does not affect the schedule or streak (it's a bonus; logged as such).

#### 6.1.6 Week strip (shared component, also used in Progress)
7 columns, **Monday first** (AU). Each: weekday initial `text-caption text-label-2` over a 32 px circle:
- done: `bg-accent text-on-accent` + check 16 px
- partial (ended early): `ring-2 ring-accent` + half fill (left half `bg-accent`)
- missed planned day: `ring-1 ring-label-3` empty (neutral, never red)
- rest day: small `w-2 h-0.5 bg-label-3` dash
- today (not done): `ring-2 ring-accent` with accent dot centre
- future planned: `bg-fill-3`
Streak line beneath: fire icon accent + "6-day streak" (`text-subhead font-semibold`). Hidden if streak < 2.

#### 6.1.7 Progression ready (overlay card above hero)
```
┌──────────────────────────────────┐
│ ↗  Ready to move up              │  ← headline, arrow-trending-up accent
│ You've hit your targets. Time to │
│ try 12.5 kg.                     │
│ [  Move up to 12.5 kg  ]  Not yet │  ← tinted secondary · plain
└──────────────────────────────────┘
```
- "Move up" sets current weight = current + increment, updates today's hero immediately (number roll animation),
  shows a toast "Now training with 12.5 kg." (2.5 s, top, below nav bar).
- "Not yet" hides the card until the engine re-evaluates after the next session.
- The criteria and the target weight come from the progression engine (physio). If the engine recommends a
  *decrease* (e.g. repeated "too hard"), same card with title "Let's ease off" and button "Drop to 10 kg".

### 6.2 Program

Purpose: "Where am I in the plan and what's coming?" Read-only in v1.

```
┌──────────────────────────────────────┐
│ Program                              │
│                                      │
│ ┌──────────────────────────────────┐ │
│ │ Foundation · Week 3 of 8         │ │ ← headline (phase name/length from program)
│ │ ███████████░░░░░░░░░░░░░░  38%   │ │ ← 6px bar rounded-full bg-fill-3, fill accent
│ │ Builds base strength and form.   │ │ ← subhead text-label-2 (phase blurb from program)
│ └──────────────────────────────────┘ │
│                                      │
│ THIS WEEK                            │
│ ┌──────────────────────────────────┐ │
│ │ ✓  Mon  Push & Pull       10 min │ │ ← done: check text-success, text-label-2
│ │ ✓  Tue  Legs & Core       10 min │ │
│ │ ·  Wed  Recovery ride      5 min │ │
│ │ ●  Thu  Push & Pull       10 min │ │ ← today: accent dot, label font-semibold, "Today" chip
│ │    Fri  Legs & Core       10 min ›│ │
│ │    Sat  Full Body         10 min ›│ │
│ │    Sun  Recovery ride      5 min ›│ │
│ └──────────────────────────────────┘ │
│ Recovery days keep you moving without│ ← section footer
│ digging into recovery.               │
│                                      │
│ NEXT WEEK                            │
│ │ ... same row format, collapsed by  │
│ │ default behind "Show next week ›"  │
│                                      │
│ HOW IT WORKS                         │
│ │ Sessions always fit your time.   › │ ← sheet: plain-English explainer of the program
│ │ How weights go up                › │ ← sheet: summary of progression rules (physio text)
└──────────────────────────────────────┘
```
- Row: `min-h-[52px]`, status icon column 24 px, weekday `w-10 text-label-2`, session name `text-body flex-1`,
  duration `text-subhead text-label-2 font-rounded tabular-nums`.
- **Day detail sheet** (tap any row): session name, type, duration, list of exercises with sets × reps/time and
  weight (same list component as 7.1). Today's sheet has primary **Start**; past days show "Completed 9:40" or
  "Missed – no stress"; future days are preview-only ("Coming up Saturday").
- Rest days (when < 7 training days) show as `Rest` rows in `text-label-3`, not tappable.
- Changing training days or focus in Settings re-generates future days; completed history never changes.

### 6.3 Progress

Purpose: motivation at a glance + "when do I move up?"

```
┌──────────────────────────────────────┐
│ Progress                             │
│ ┌──────────────┐ ┌─────────────────┐ │
│ │ 🔥 7         │ │ 23              │ │ ← stat tiles: value title-1 font-rounded tabular-nums
│ │ day streak   │ │ sessions        │ │   label footnote text-label-2
│ │ Best: 12     │ │ 3 h 41 min total│ │
│ └──────────────┘ └─────────────────┘ │
│                                      │
│ THIS WEEK                            │
│ ┌──────────────────────────────────┐ │
│ │   ╭───╮                          │ │
│ │  │ 4/6 │  4 of 6 sessions        │ │ ← 88px ring (stroke 12) + text
│ │   ╰───╯  2 to go this week       │ │
│ │  M  T  W  T  F  S  S             │ │ ← week strip (6.1.6)
│ └──────────────────────────────────┘ │
│                                      │
│ LAST 8 WEEKS                         │
│ │ ▪▪▪▪▪▪▪  ▪▪▫▪▪▪▪  ...              │ │ ← 8 cols × 7 rows mini-calendar, 12px squares rounded-[3px]
│                                      │
│ DUMBBELL WEIGHT                      │
│ ┌──────────────────────────────────┐ │
│ │ 12.5 kg  current                 │ │ ← title-2 font-rounded
│ │ On track · 15 kg around week 9   │ │ ← subhead; status copy below
│ │ 17.5┤                     ┄┄┄┄   │ │
│ │ 15  ┤             ┄┄┄┄┄┄┄┘       │ │ ← recommended: dashed stepped line
│ │12.5 ┤      ┄┄┄┄┄┘ ━━━━━●         │ │ ← you: solid stepped accent line, dot = today
│ │ 10  ┼━━━━━━┘                     │ │
│ │     1   2   3   4   5   6   7  8 │ │ ← weeks
│ │ ━ You   ┄ Recommended            │ │ ← legend
│ └──────────────────────────────────┘ │
│                                      │
│ ┌──────────────────────────────────┐ │
│ │ ↗ Ready to move up  (6.1.7 card) │ │ ← only when engine flags; same actions
│ └──────────────────────────────────┘ │
└──────────────────────────────────────┘
```

**Stat tiles:** `grid grid-cols-2 gap-3`, each `rounded-card bg-surface p-4`. Streak tile shows fire icon in accent.
Streak rule (UX recommendation, confirm with PM/physio): consecutive **scheduled** days completed (full or partial);
non-training days neither add nor break it. A missed scheduled day resets to 0 but "Best" is kept.

**Last 8 weeks grid:** columns = weeks (oldest left), rows = Mon–Sun. Squares: done `bg-accent`, partial
`bg-accent/50`, missed `bg-fill-3`, rest/none `bg-transparent ring-1 ring-fill-3`, future hidden.
`aria-label` on the grid: "23 of 26 planned sessions completed in the last 8 weeks."

**Weight chart (inline SVG, no chart library):**
- `viewBox="0 0 320 180"`, `width="100%"`, plot area inset left 36, right 12, top 12, bottom 24.
- X: program weeks 1…N (N from program timeline, min 8), labels `text-[11px] fill-label-3`, every week if N ≤ 10,
  else every 2nd. Y: from `startWeight − increment` to `max(recommended max, current) + increment`, gridlines at each
  increment (max 5; if more, every 2nd increment), `stroke-separator`, labels `text-[11px] fill-label-3` right-aligned.
- **Recommended:** stepped path (horizontal then vertical at each weight change), `stroke-label-2 stroke-[1.5]
  stroke-dasharray="4 4" fill-none`.
- **You:** stepped path from history of current weight by week, `stroke-accent stroke-[2.5] stroke-linejoin-round`,
  ends at today with a dot `r=4 fill-accent` + `r=7 fill-accent/20` halo. Light vertical "today" line `stroke-separator`.
- Optional subtle area fill under "You": `fill-accent/10`.
- Status line rules (compare current weight vs recommended at current week):
  - equal → "On track · {next} kg around week {w} ({date})"
  - ahead → "Ahead of schedule. Strong work."
  - behind by ≥ 1 increment → "A bit behind plan – that's fine. Form first." (never alarming colour)
- Accessibility: `<svg role="img" aria-labelledby>` with `<title>` "Dumbbell weight: you 12.5 kg, recommended 12.5 kg
  this week; 15 kg expected around week 9." plus a visually hidden `<table>` of week/you/recommended.
- Empty state (0 sessions): chart shows only the recommended line, caption "Your line starts after your first session."

**Empty state (no sessions yet):**
```
│  (chart-bar icon 48px label-3)       │
│  Your progress lives here            │ ← title-3
│  Finish your first session to start  │
│  your streak.                        │
│  [ Start today's session ]           │ ← primary → opens player for today (if ready)
```
Stat tiles show "0" and "—"; week ring 0/6.

### 6.4 Settings

One screen, grouped inset list, saves instantly on change (no Save button). Re-entry target: < 30 s for everything.

```
┌──────────────────────────────────────┐
│ Settings                             │
│                                      │
│ ┌──────────────────────────────────┐ │
│ │ [+] Add to Home Screen         › │ │ ← only when not standalone (iOS); green tile
│ └──────────────────────────────────┘ │
│ Install Cadence for full screen and   │
│ offline use.                          │
│                                      │
│ WORKOUT                              │
│ ┌──────────────────────────────────┐ │
│ │ [⏱] Session length  [5 min|10 min]│ │ ← 2-seg inline, right-aligned
│ ├──────────────────────────────────┤ │
│ │ [📅] Training days per week        │ │
│ │  [ 3 | 4 | 5 | 6 | 7 ]           │ │ ← 5-seg full width on second line
│ ├──────────────────────────────────┤ │
│ │ [🔊] Timer sounds          ( ●)   │ │ ← switch (see note)
│ └──────────────────────────────────┘ │
│ Seven days includes light recovery    │
│ sessions, so you won't burn out.      │
│                                      │
│ FOCUS AREAS                          │
│ ┌──────────────────────────────────┐ │
│ │ Chest                     ( ●)    │ │
│ │ Back                      ( ●)    │ │
│ │ Shoulders                 ( ●)    │ │
│ │ Arms                      ( ●)    │ │
│ │ Legs                      ( ●)    │ │
│ │ Core                      ( ●)    │ │
│ └──────────────────────────────────┘ │
│ All on keeps you balanced. Turn an    │
│ area off to train it less.            │
│                                      │
│ DUMBBELLS                            │
│ ┌──────────────────────────────────┐ │
│ │ Starting weight   10 kg  [ − | + ]│ │
│ │ Current weight  12.5 kg  [ − | + ]│ │
│ │ Increment     [1 | 2 | 2.5 | 5 kg]│ │ ← 4-seg, second line
│ └──────────────────────────────────┘ │
│ Weight per dumbbell. Current weight   │
│ goes up when you accept "Move up".    │
│                                      │
│ DATA                                 │
│ ┌──────────────────────────────────┐ │
│ │ [↑] Export backup              › │ │
│ │ [↓] Import backup              › │ │
│ └──────────────────────────────────┘ │
│ Your data lives only on this device.  │
│ Last backup: never.                   │ ← "Last backup: 3 days ago" / "today"
│                                      │
│ ┌──────────────────────────────────┐ │
│ │        Reset all data            │ │ ← centred, text-danger, own group
│ └──────────────────────────────────┘ │
│                                      │
│ ABOUT                                │
│ ┌──────────────────────────────────┐ │
│ │ Program            by a physio   │ │
│ │ Version                  1.0.0   │ │
│ └──────────────────────────────────┘ │
│ Cadence isn't medical advice. Stop if │
│ something hurts and check with a      │
│ health professional.                  │
└──────────────────────────────────────┘
```
Rules:
- Session length: segments ordered `5 min | 10 min` (ascending, iOS convention); default selected = **10 min**.
- Training days: `3 4 5 6 7`, default 7. (Lower bound 3 – confirm with physio; if program supports 1–2, add segments.)
- Focus areas: all on by default. The **last remaining** switch can't be turned off – it's disabled with footer
  swap to "Keep at least one area on." Changes regenerate future sessions, not today's if already started/completed.
- Starting weight: range 1–50 kg, default 10, steps by increment. Current weight: range 1–50, default = starting
  weight; when user changes starting weight and has **no history**, current follows it. With history, they're independent.
- Increment: `1 | 2 | 2.5 | 5 kg`, default 2.5. Changing increment does not change weights; steppers then step by the new value.
- Timer sounds (**UX addition – needs PM sign-off**; low cost, high value for glanceability): short tones at
  3-2-1 and end of rest/timed sets. Default on. Uses Web Audio with `navigator.audioSession.type = 'ambient'`
  where supported so it **mixes with the user's music/podcast instead of pausing it**. Respect the iOS silent switch.
- Every change shows no toast (iOS doesn't). Changes are reflected on Today immediately.
- When arriving from the Welcome card, Settings scrolls to top; no special highlighting needed.

**Add to Home Screen sheet** (row tap): see 8.2.

---

## 7. Workout player

Full-screen cover over the app (`fixed inset-0 z-50 bg-canvas`), presented by sliding up 350 ms `ease-ios`.
Portrait only. One-handed: all controls in the bottom zone except Pause (top-left). Status bar remains visible.

### 7.0 Session runtime rules (engineering-relevant UX)
- **Wake Lock:** on player open, `navigator.wakeLock.request('screen')`. Re-request on `visibilitychange` → visible.
  Release on player close. If unsupported or rejected, show once per install a dismissible pill under the top bar:
  "Screen might lock mid-set. Tip: Settings › Display › Auto-Lock." (Optional fallback: silent looping video
  technique – only if QA shows Wake Lock failing in iOS standalone mode on target iOS versions.)
- **Timers are timestamp-based** (store `endsAt`, render `endsAt - now` with `requestAnimationFrame` / 250 ms
  interval) so they stay correct after backgrounding or screen lock. On return, if a rest ended while away, show
  the next exercise with a "Rest's up" chip (no auto-start of a timed set while away).
- **Audio** unlocked on the Start tap (user gesture). Tones: 3-2-1 short (880 Hz, 80 ms), end long (1320 Hz, 250 ms),
  volume modest. Off if Timer sounds is off.
- **Haptics:** iOS Safari has no Vibration API; don't call `navigator.vibrate` on iOS (use it on Android as an
  enhancement only: 30 ms tick at 3-2-1, 80 ms at end).
- **Persistence:** save player state on every step so the session is resumable (6.1.3).
- **Back gesture:** iOS standalone has no browser back; the player must never rely on history. Android back = Pause.

### 7.1 Session overview sheet (optional pre-start)
Reached from "See exercises" on Today or a Program day. Large sheet.
```
┌──────────────────────────────────────┐
│               ───                    │ grabber
│  ✕                                   │
│  Push & Pull                         │ title-1
│  10 min · 5 exercises · 12.5 kg      │ subhead label-2
│                                      │
│  ┌────────────────────────────────┐  │
│  │ Today's weight   12.5 kg [−|+] │  │ ← today only, see note
│  └────────────────────────────────┘  │
│                                      │
│  EXERCISES                           │
│  ┌────────────────────────────────┐  │
│  │ 1  Goblet squat                │  │ name body font-medium
│  │    3 × 10 · 12.5 kg            │  │ subhead label-2
│  │ 2  Push-up                     │  │
│  │    3 × 8–12 · bodyweight       │  │
│  │ 3  Bent-over row               │  │
│  │    3 × 10 · 12.5 kg            │  │
│  │ 4  Plank                       │  │
│  │    2 × 30 s                    │  │
│  │ 5  Bike – easy spin            │  │
│  │    2 min                       │  │
│  └────────────────────────────────┘  │
│  Tap an exercise to see form cues.   │ footer
│                                      │
│  [            ▶  Start            ]  │ ← primary, sticky at sheet bottom (+safe area)
└──────────────────────────────────────┘
```
- Tapping an exercise row expands its form cues inline (accordion, 200 ms height; instant with reduced motion).
- Weight stepper here changes **today's weight only** (e.g. "only have 10 kg handy"); it doesn't change the
  "Current weight" setting. Label: "Today's weight". Footer under it if changed: "Just for today. Your current weight
  stays 12.5 kg." (Engine may treat it as a deload for logging purposes – physio decides.)

### 7.2 Get ready (5 s, auto-advance)
```
┌──────────────────────────────────────┐
│ (Ⅱ)                         10:00    │ top bar: pause (44px) · total time left
│ ▬▭▭▭▭  (segmented progress)          │
│                                      │
│              Get ready               │ title-3 label-2
│                                      │
│                 5                    │ display-xl, font-rounded, ring around (stroke 8)
│                                      │
│         First up: Goblet squat       │ title-2
│        Grab your 12.5 kg dumbbells   │ body label-2 (omit "grab" line if bodyweight/bike)
│                                      │
│  [            Start now           ]  │ player primary – skips countdown
└──────────────────────────────────────┘
```
Countdown 5→1 with tones at 3, 2, 1. Then Exercise screen. This is the only "pre-start" in the one-tap path.

### 7.3 Top bar (all active screens)
```
 (Ⅱ)   ▬▬▬▬▬▬▭▭▭▭▭▭▭▭▭▭           6:42
```
- Left: Pause icon button `size-11 rounded-full bg-fill-3` (pause solid 20 px). `aria-label="Pause workout"`.
- Centre: segmented progress, one segment per exercise (`h-1 rounded-full gap-1`), done = `bg-accent`, current
  = `bg-accent/40` with inner fill proportional to sets done, upcoming = `bg-fill-3`.
- Right: estimated **time left** in session, `text-subhead font-rounded tabular-nums text-label-2`, `m:ss`.
- Height 52 px + safe-area top. Background `bg-canvas`.

### 7.4 Active exercise – reps based
```
┌──────────────────────────────────────┐
│ (Ⅱ)  ▬▬▬▬▬▬▭▭▭▭▭▭▭▭▭▭        6:42    │
│                                      │
│ EXERCISE 2 OF 5                      │ footnote semibold uppercase label-2
│ Goblet squat                         │ text-[2rem] font-bold leading-tight, max 2 lines, then shrink to title-1
│                                      │
│ Set 2 of 3                           │ title-3 accent; set dots ● ● ○ beside
│                                      │
│ ┌────────────────┐ ┌───────────────┐ │
│ │      10        │ │    12.5       │ │ display-l font-rounded tabular-nums
│ │     reps       │ │   kg each   ✎ │ │ footnote label-2 · tap tile → weight sheet
│ └────────────────┘ └───────────────┘ │ tiles: rounded-card bg-surface-2 py-4, equal width
│                                      │
│ ┌──────────────────────────────────┐ │
│ │ Form cues                      ⌄ │ │ collapsed by default (remember last state)
│ └──────────────────────────────────┘ │
│   • Chest up, weight close           │ expanded: up to 3 cues, body, 1.5 line-height
│   • Sit back, knees track toes       │
│   • Drive through heels              │
│                                      │
│                 (flex spacer)        │
│ Up next: Push-up · 3 × 8–12          │ subhead label-2, centred
│                                      │
│ (⏮)  [        Done set         ]  (⏭)│ 56px icon buttons + 72px primary; gap-3
└──────────────────────────────────────┘
```
- **Rep range** from program (e.g. 8–12) displays as `8–12` with label "reps" (en dash).
- **Weight tile** shows `12.5` / "kg each"; for bodyweight shows "Body-weight" icon tile; for the bike shows
  resistance/effort text from program (e.g. "Easy" / "RPE 6"). Tapping the weight tile opens a small sheet with a
  stepper ("Today's weight") – same semantics as 7.1. Not shown if not applicable.
- **Done set** → Rest screen (7.6) if rest > 0, else next set/exercise. On the last set of the last exercise →
  Completion (7.8).
- **Back (⏮)**: goes to the previous set (or previous exercise's last set). Disabled on first set of first exercise.
  **Skip (⏭)**: skips the remainder of this exercise; marks unlogged sets as skipped. No confirmation; a 4 s
  toast "Skipped Goblet squat · Undo" appears above the controls.
- Long names: if name exceeds 2 lines at 2rem, step down to `text-title-1`; never truncate exercise names.
- Layout uses `flex flex-col min-h-[100dvh]`; controls pinned at bottom with `pb-[max(env(safe-area-inset-bottom),16px)]`.
  On SE (667 px tall) with cues expanded, the middle area scrolls; controls never scroll away.

### 7.5 Active exercise – timed (holds, bike intervals)
```
│ EXERCISE 4 OF 5                      │
│ Plank                                │
│ Set 1 of 2                           │
│                                      │
│            ╭──────────╮              │
│          ╱              ╲            │ ring: size min(70vw, 300px), stroke 8, track fill-3, progress accent
│         │      0:24      │           │ display-xl font-rounded tabular-nums (text-[min(22vw,5.5rem)])
│         │      Hold      │           │ title-3 label-2 (phase label from program: Hold / Sprint / Easy)
│          ╲              ╱            │
│            ╰──────────╯              │
│ ▸ Form cues                          │
│ (⏮)  [          Pause          ]  (⏭)│ primary toggles Start / Pause / Resume
```
States:
1. **Ready**: ring full, digits show total (0:30), primary "Start 30 s". (Gives time to get into position.)
2. **Lead-in**: tap → 3-2-1 in the ring (tones), then counting.
3. **Counting**: ring depletes smoothly (clockwise drain), primary "Pause". Last 3 s: digits switch to accent + tones.
4. **Finished**: end tone, ring flashes check for 600 ms, auto-advance to rest / next set / next exercise. No tap needed.
5. Secondary text button under ring when counting: "Done early" (plain, logs actual time).
- **Intervals** (if program defines phases, e.g. bike 20 s hard / 40 s easy × 4): one ring per phase, phase label
  large ("Sprint" / "Easy"), ring colour accent for work phases and `label-2` for easy phases, plus a round counter
  "Round 2 of 4". Phases auto-chain with a tone between.
- Bike sessions longer than 60 s show `m:ss`; under 60 s show `0:ss`.

### 7.6 Rest
```
┌──────────────────────────────────────┐
│ (Ⅱ)  ▬▬▬▬▬▬▬▭▭▭▭▭▭▭▭▭        6:10    │
│                                      │
│                Rest                  │ title-3 label-2
│            ╭──────────╮              │
│          ╱              ╲            │ ring min(64vw, 260px), stroke 8
│         │      0:45      │           │ display-xl, counts down
│          ╲              ╱            │
│            ╰──────────╯              │
│        (− 15s)      (+ 15s)          │ grey secondary pills h-11
│                                      │
│ ┌──────────────────────────────────┐ │
│ │ Reps you did     [ − ]  10  [ + ]│ │ ← log while resting; prefilled conservatively (see below)
│ └──────────────────────────────────┘ │
│ Next: Goblet squat · Set 3 of 3      │ subhead label-2
│ (⏮)  [        Skip rest        ]  (⏭)│
└──────────────────────────────────────┘
```
- Rest length from program. Auto-advances to the next set screen when it hits 0 (end tone).
- **Rep logger** appears only after a reps-based set. Prefill (amended after design review): the reps logged for the
  same exercise and set last session, else the **bottom** of the range. Never the top: progression fires at the top of
  the range, so an untouched default must not count as hitting it. Big stepper
  (each button `size-[56px] rounded-full bg-fill-3`, value `text-title-1 font-rounded`). This makes logging
  zero-cost: the rest period is dead time anyway. Values are editable again on the completion screen.
- After a timed set, the logger shows "Held 0:30" (or actual time if "Done early") – read-only.
- Last 3 s: ring and digits go accent, tones play.

### 7.7 Pause / End early
Tapping Pause freezes all timers and shows an action-sheet-style overlay over a dimmed player:
```
│              Paused                  │  title-2, centred, over scrim
│        3 of 5 exercises · 6:10 left  │
│                                      │
│ ┌──────────────────────────────────┐ │
│ │            Resume                │ │ ← player primary (bottom zone)
│ └──────────────────────────────────┘ │
│ ┌──────────────────────────────────┐ │
│ │        Restart exercise          │ │ ← grey secondary
│ │        End workout               │ │ ← grey secondary, text-danger
│ └──────────────────────────────────┘ │
```
- **End workout** → alert: title "End workout?", message "We'll save what you've done so far.", buttons
  "Keep going" (default, bold) / "End" (destructive). End → Completion screen in "ended early" mode.
- If 0 sets were logged, End skips the completion screen: discards and returns to Today (no log, no guilt).
- Auto-pause: none. (Backgrounding doesn't pause; timers are real-time. Rationale: user may check a message mid-rest.)

### 7.8 Completion and feedback
```
┌──────────────────────────────────────┐
│                                      │
│            (✓ 72px, success)          │ check draws in 400ms, ring pulse once
│            Session done              │ title-1  ("Session logged" if ended early)
│     9 min 40 s · 5 exercises         │ subhead label-2
│     🔥 7-day streak                   │ callout accent (if ≥2)
│                                      │
│ How did that feel?                   │ headline
│ ┌──────────┐┌──────────┐┌──────────┐ │
│ │ Too easy ││Just right││ Too hard │ │ 3 big option buttons h-[64px] rounded-btn bg-fill-3
│ └──────────┘└──────────┘└──────────┘ │ selected: bg-accent text-on-accent; radiogroup
│                                      │
│ Fine-tune by exercise              ⌄ │ disclosure, collapsed
│ ┌──────────────────────────────────┐ │ expanded list:
│ │ Goblet squat · 12.5 kg           │ │
│ │ Reps  [10] [10] [ 9]             │ │ ← each set value tappable → stepper popover
│ │ [Easy | Right | Hard]            │ │ ← 3-seg, inherits overall choice until changed
│ │ ──────────────────────────────── │ │
│ │ Plank · 2 × 30 s                 │ │
│ │ [Easy | Right | Hard]            │ │
│ └──────────────────────────────────┘ │
│                                      │
│ [              Save              ]   │ primary, sticky bottom; enabled always
│              Skip feedback           │ plain (saves with feedback = none)
└──────────────────────────────────────┘
```
- Overall answer is copied to every exercise unless overridden – one tap gives the engine per-exercise data.
- Save → if engine now flags progression, show the **Ready to move up** card as a bottom sheet on top of the
  completion screen ("Nice. You're ready for 15 kg next session." [Move up] [Not yet]). Then dismiss player → Today
  (Completed state). Otherwise straight to Today.
- Every 14 days since last backup (and ≥ 5 sessions), after Save show a one-line banner on Today:
  "Back up your progress? It takes two taps." [Export] [✕].
- Close (✕) is not shown on this screen; Save or Skip are the only exits (data is already persisted, so a force-quit
  loses only the feedback).

### 7.9 Player VoiceOver order and announcements
Order: Pause → exercise counter → exercise name → set → reps → weight → cues → up next → Back → Done set → Skip.
`aria-live="polite"` announcements: new exercise ("Exercise 3 of 5, Bent-over row, 3 sets of 10, 12.5 kilos"),
rest start ("Rest, 45 seconds"), at 10 s left, and "Go" at end. Timed sets announce at half-way and last 5 s only –
never every second. Timer elements have `role="timer"` with `aria-live="off"` (the explicit announcements carry it).

---

## 8. Install-to-Home-Screen hint

### 8.1 Banner (Today, top overlay)
Show when **all** true: iOS/iPadOS device; not standalone (`!navigator.standalone && !matchMedia('(display-mode: standalone)').matches`);
not dismissed in the last 30 days; storage available.
```
┌──────────────────────────────────┐
│ [icon 40px] Install Cadence    ✕ │ ← app icon rounded-[9px], headline
│ Add it to your Home Screen for   │
│ full screen, offline workouts.   │ ← subhead label-2
│ How to install ›                 │ ← plain accent → Install sheet (8.2)
└──────────────────────────────────┘
```
`rounded-card bg-surface p-4` with icon. Dismiss ✕ (44 px hit) stores `installHintDismissedAt`.
Never shown inside the player. Never shown in standalone mode.

### 8.2 Install sheet (from banner or Settings row)
```
│ Add Cadence to your Home Screen      │ title-2
│                                      │
│ ① Tap Share  [⬆︎ glyph]               │ ← steps: numbered accent circles 28px
│    (on newer iPhones it's in the ••• │
│    menu at the bottom)               │
│ ② Choose Add to Home Screen          │
│ ③ Keep "Open as Web App" on, tap Add │
│                                      │
│ ┌──────────────────────────────────┐ │
│ │ ⓘ Started in Safari already?     │ │ ← tinted info card, ONLY if any session history exists
│ │ The Home Screen app has its own  │ │
│ │ storage. Export a backup now,    │ │
│ │ then import it in the app.       │ │
│ │ [ Export backup ]                │ │
│ └──────────────────────────────────┘ │
│              Done                    │
```
Rationale: iOS Home Screen web apps don't share storage with Safari – without this warning users lose their history
on install. Do not draw an arrow pointing at the Share button: its position differs across iOS versions and layouts.
On non-Safari iOS browsers, step ① reads "Open this page in Safari, then tap Share" if Add to Home Screen isn't
offered there (detect `CriOS`/`FxiOS` and show the generic copy).

---

## 9. Data safety UX

### 9.1 Export backup
- Row tap → build JSON (`{ app: "cadence", schemaVersion, exportedAt, settings, history, ... }`).
- If `navigator.canShare({ files })`: open the iOS share sheet with `cadence-backup-2026-11-29.json` (user can save to
  Files, AirDrop, email). Else trigger a download via an `<a download>` blob link.
- On success (share resolved or download triggered): update "Last backup: today" footer; toast "Backup ready."
- Cancelling the share sheet is not an error – no message.

### 9.2 Import backup
- Row tap → hidden `<input type="file" accept="application/json,.json">`.
- Valid file → **Import preview sheet**:
  ```
  │ Restore this backup?                  │ title-2
  │ From 12 Nov 2026 · 34 sessions        │
  │ 12.5 kg · 10 min · 7 days             │ subhead label-2
  │ This replaces everything on this      │
  │ device.                               │ footnote label-2
  │ [        Restore backup         ]     │ primary
  │            Cancel                     │ plain
  ```
- Restore → replace data, close sheet, toast "Backup restored.", app re-renders (Today reflects it).
- Invalid/corrupt/wrong app → alert "Can't read that file" / "This doesn't look like a Cadence backup." [OK]. Data untouched.
- Newer `schemaVersion` than the app understands → alert "This backup is from a newer version of Cadence. Update the
  app and try again."

### 9.3 Reset all data
- Row tap → action sheet:
  - Title (footnote, label-2): "This deletes your settings and workout history from this device. It can't be undone."
  - "Export backup first" (accent) → runs 9.1, then re-opens this action sheet.
  - "Reset all data" (danger).
  - "Cancel" (separate block, semibold).
- Reset → clear storage, apply defaults, switch to Today (shows Welcome card). Toast "All clear. Fresh start."

### 9.4 Storage wiped (detected as first run)
Identical to first run (6.1.2). The Welcome card's "Restore backup" link is the recovery path; Settings shows defaults
already selected so re-entry is just adjusting 3–4 controls.

---

## 10. Accessibility

### 10.1 Contrast
- Body text ≥ 4.5:1, large text (≥ 24 px or 19 px bold) and UI glyphs ≥ 3:1, in **both** modes. Tokens in 3.2 are
  pre-checked: `label-2` is AA on `bg`, `surface` and `surface-2`; accent buttons pass 5.2:1 (light) / 8.2:1 (dark).
- `label-3` is never used for information the user needs.
- Colour is never the only signal: completed days have a check glyph; partial has a half fill + label; selected
  segments have bold text; the chart distinguishes lines by dash pattern and a legend.

### 10.2 Text scaling ("Dynamic Type-ish")
```css
html { font-size: 106.25%; }                         /* 17px fallback */
@supports (font: -apple-system-body) {
  html { font: -apple-system-body; }                 /* follows iOS Text Size setting */
}
```
- At boot and on `visibilitychange` → visible, clamp: read `getComputedStyle(documentElement).fontSize`; if > 26 px
  set inline `font-size: 26px`; if < 14 px set 14 px. (Supports up to ~150% text without breaking the player.)
- Re-apply `font-family` on `body` via Tailwind `font-sans` (the shorthand above sets it too, which is fine).
- Layout must not break at 26 px root: rows wrap (label above value), segmented controls stay single line (chrome
  is px), player display numbers are capped by `min(..vw, ..rem)`.
- Don't disable pinch-zoom in Safari (no `maximum-scale`/`user-scalable=no`).

### 10.3 VoiceOver
- Semantic elements: `<button>`, `<nav>`, `<main>`, `<h1>` for each large title (inline title is `aria-hidden`).
- Icon-only buttons have `aria-label`: "Pause workout", "Previous set", "Skip exercise", "Close", "Dismiss",
  "Decrease current weight", "Increase current weight".
- Switches: `role="switch" aria-checked` with the row label as accessible name.
- Segmented: radiogroup with group label ("Session length").
- Steppers: group labelled ("Starting weight, 10 kilograms"), value announced on change.
- Week strip days: "Monday, completed", "Thursday, today, not done yet", "Wednesday, rest day".
- Rings: `role="img"` with label ("4 of 6 sessions this week"). Charts: see 6.3.
- Read "kg" as "kilograms" via `<abbr title="kilograms">` or visually hidden text in labels.
- Sheets/alerts: focus moves to the title on open, trapped, returns to trigger on close. `Escape` closes.
- Toasts: `role="status"`.

### 10.4 Reduced motion and other prefs
- `prefers-reduced-motion: reduce`: replace slides/scales with 150 ms opacity fades; no number rolls; ring updates in
  1 s steps without easing; no check "draw", just appear; no large-title stretch; segmented thumb jumps.
- `prefers-contrast: more`: separators to `label-3`, chips/fills get `ring-1 ring-label-3`, `label-2` → `label`.
- Respect `prefers-color-scheme` only (no manual toggle in v1).

### 10.5 Motor
- Tap targets per 3.4. No gestures required (swipe-to-dismiss sheets always has a button alternative).
- Destructive actions are never adjacent to the primary button without separation (End workout lives in the Pause overlay).

---

## 11. Motion and micro-interactions

### 11.1 Timing table
| Interaction | Duration | Easing | Reduced motion |
|---|---|---|---|
| Button press down | 100 ms (scale 0.97, brightness 0.9) | ios-out | keep (it's feedback), no scale – opacity 0.7 |
| Button release | 200 ms back to 1 | ios-out | same |
| Row press highlight | in 0 ms, out 200 ms | linear | same |
| Switch knob | 200 ms | ios-out | instant |
| Segmented thumb | 250 ms | ios | instant |
| Sheet in / out | 350 / 250 ms | ios | 150 ms fade |
| Player present / dismiss | 400 / 300 ms slide up/down | ios | 150 ms fade |
| Large title collapse (inline title fade) | 150 ms | linear | same |
| Exercise → exercise | 250 ms: content slides 24 px left + fade | ios-out | crossfade 150 ms |
| Rest ring | continuous (rAF) | linear | 1 s steps |
| Number change (stepper, weight move-up) | 120 ms vertical roll | ios-out | instant |
| Completion check | 400 ms stroke draw + 1 pulse (scale 1→1.08→1, 300 ms) | ios-out | appear |
| Toast | in 250 ms from −8 px + fade, hold 2.5 s, out 200 ms | ios-out | fade |
| Week-strip day completes (on return to Today) | 300 ms fill + check pop | ios-out | instant |

### 11.2 "Haptic feel" without haptics
- Every tappable thing responds within one frame on `pointerdown` (use `:active` + `touch-action: manipulation`;
  add `ontouchstart=""` on `<body>` so iOS applies `:active`).
- Primary actions: scale + darken. Icon buttons: background deepens. Rows: highlight. Never a delay or ripple.
- Real haptics where free: native `<input type="checkbox" switch>` toggles (iOS 17.4+). Don't hack haptics elsewhere.
- Audio tones (if enabled) are the "haptic" for timer boundaries.

### 11.3 Moments of delight (subtle, max one per session)
- Completion: check draw + streak number ticks up by one (e.g. 6 → 7) with the number roll.
- Move up accepted: weight number rolls 12.5 → 15 on the hero card, accent glow behind for 600 ms.
- Milestones (7, 30, 100 sessions): the completion title changes to "That's 30 sessions. Proper habit." No confetti.

---

## 12. Copy guide and string list

### 12.1 Voice rules
- Australian English spelling: colour, personalise, organise, program (not programme), metre. Dates `Sun 29 Nov`,
  `29 November`; weeks start Monday; 24-h not needed (no times shown).
- Short sentences. Verbs first on buttons ("Start", "Move up", "Export backup"). Sentence case everywhere, except
  section headers (uppercase via CSS, written in sentence case in code).
- Warm, confident, never cutesy. At most one exclamation mark in the whole app (ideally zero).
- Numbers: `10 min`, `9 min 40 s` (summaries), `0:45` (timers), `12.5 kg`, `3 × 10` (multiplication sign, spaces),
  ranges with en dash `8–12`.
- Never shame: no "You missed", "Don't break your streak", "Failed".

### 12.2 Strings
| Key | Copy |
|---|---|
| today.eyebrow | `{WEEKDAY} {D} {MONTH}` e.g. SUNDAY 29 NOVEMBER |
| today.start | Start |
| today.seeExercises | See exercises |
| today.meta | {n} min · {count} exercises |
| today.weight | {kg} kg dumbbells |
| today.recovery.line | Light day. Keep it easy. |
| today.resume.title | In progress |
| today.resume.meta | {done} of {total} exercises done · about {m} min left |
| today.resume.cta / alt | Resume / Start over |
| today.done.title | Done for today |
| today.done.streak | That's {n} in a row. Nice work. |
| today.done.partial.title | Session logged |
| today.done.partial.meta | {done} of {total} exercises · something beats nothing. |
| today.rest.title | Rest day |
| today.rest.body | Recovery is part of the program. Next up: {session}, {when}. |
| today.rest.optional | Optional: {n}-min mobility |
| welcome.title | Welcome to Cadence |
| welcome.body | You're set up with sensible defaults: {n}-minute sessions, {days}, {kg} kg dumbbells. Start now, or tweak them first. |
| welcome.days.7 / n | every day / {n} days a week |
| welcome.settings / restore | Check settings / Restore backup |
| progress.ready.title | Ready to move up |
| progress.ready.body | You've hit your targets. Time to try {kg} kg. |
| progress.ready.cta / alt | Move up to {kg} kg / Not yet |
| progress.ease.title / body / cta | Let's ease off / A lighter weight will help you nail the form. / Drop to {kg} kg |
| toast.movedUp | Now training with {kg} kg. |
| program.footer | Recovery days keep you moving without digging into recovery. |
| program.missed | Missed – no stress |
| progress.empty.title / body | Your progress lives here / Finish your first session to start your streak. |
| progress.chart.onTrack | On track · {kg} kg around week {w} ({date}) |
| progress.chart.ahead | Ahead of schedule. Strong work. |
| progress.chart.behind | A bit behind plan – that's fine. Form first. |
| progress.chart.empty | Your line starts after your first session. |
| player.getReady | Get ready |
| player.firstUp | First up: {exercise} |
| player.grab | Grab your {kg} kg dumbbells |
| player.startNow | Start now |
| player.exerciseOf | Exercise {i} of {n} |
| player.setOf | Set {i} of {n} |
| player.doneSet | Done set |
| player.upNext | Up next: {exercise} · {prescription} |
| player.formCues | Form cues |
| player.timed.start | Start {s} s |
| player.timed.doneEarly | Done early |
| player.rest | Rest |
| player.skipRest | Skip rest |
| player.repsYouDid | Reps you did |
| player.restsUp | Rest's up |
| player.skipped | Skipped {exercise} · Undo |
| player.paused | Paused |
| player.resume / restart / end | Resume / Restart exercise / End workout |
| player.endAlert.title / body | End workout? / We'll save what you've done so far. |
| player.endAlert.keep / end | Keep going / End |
| player.wakeTip | Screen might lock mid-set. Tip: Settings › Display › Auto-Lock. |
| done.title / partial | Session done / Session logged |
| done.feel | How did that feel? |
| done.options | Too easy / Just right / Too hard |
| done.fineTune | Fine-tune by exercise |
| done.save / skip | Save / Skip feedback |
| done.milestone | That's {n} sessions. Proper habit. |
| backupNudge | Back up your progress? It takes two taps. |
| settings.install.row / footer | Add to Home Screen / Install Cadence for full screen and offline use. |
| settings.workout.footer | Seven days includes light recovery sessions, so you won't burn out. |
| settings.focus.footer | All on keeps you balanced. Turn an area off to train it less. |
| settings.focus.min | Keep at least one area on. |
| settings.dumbbells.footer | Weight per dumbbell. Current weight goes up when you accept "Move up". |
| settings.data.footer | Your data lives only on this device. Last backup: {never / today / {n} days ago}. |
| settings.reset.sheet | This deletes your settings and workout history from this device. It can't be undone. |
| settings.reset.export / confirm | Export backup first / Reset all data |
| toast.reset | All clear. Fresh start. |
| toast.backup / restored | Backup ready. / Backup restored. |
| import.title / replace | Restore this backup? / This replaces everything on this device. |
| import.error.title / body | Can't read that file / This doesn't look like a Cadence backup. |
| import.newer | This backup is from a newer version of Cadence. Update the app and try again. |
| install.banner.title / body / link | Install Cadence / Add it to your Home Screen for full screen, offline workouts. / How to install |
| install.sheet.title | Add Cadence to your Home Screen |
| install.step1 / 2 / 3 | Tap Share (on newer iPhones it's in the ••• menu) / Choose Add to Home Screen / Keep "Open as Web App" on, then tap Add |
| install.storageWarn | Started in Safari already? The Home Screen app has its own storage. Export a backup now, then import it in the app. |
| storage.private | Private Browsing is on, so Cadence can't save your progress. |
| about.disclaimer | Cadence isn't medical advice. Stop if something hurts and check with a health professional. |

---

## 13. Design QA checklist

I'll run this on the built app before release. Test devices: iPhone SE (375×667) and iPhone 15/16 Pro (393×852),
iOS current and current−1, Safari tab **and** installed Home Screen app, light and dark. Each item is pass/fail.

### 13.1 Install and shell
- [ ] Add to Home Screen shows the Cadence icon (ring + dot visible, no white edges, not double-rounded) and name "Cadence".
- [ ] Launches standalone: no Safari UI; status bar legible in light and dark mode.
- [ ] Manifest validates; 192/512 `any` + `maskable` icons present; maskable preview keeps the mark inside safe zone.
- [ ] Works offline after first load (airplane mode → open app → complete a session).
- [ ] No white flash on launch or rubber-band overscroll in dark mode.
- [ ] Content respects notch/Dynamic Island and home indicator in portrait (and landscape doesn't break).
- [ ] Install banner appears in iOS Safari only, not in standalone; dismiss persists 30 days; storage warning shows when history exists.

### 13.2 Principles
- [ ] Cold launch → Today with Start visible above the fold on SE, even with one overlay card.
- [ ] Opening the app to doing the first rep = **one tap** (Start → Get ready auto-advances).
- [ ] From 2 m away, the main number on exercise/rest screens is readable (test on a mat).
- [ ] Complete a full session using only the thumb of the hand holding the phone (and with the phone on the floor).
- [ ] Fresh install / after Reset: can start training immediately with defaults; re-entering all settings takes < 30 s.

### 13.3 Visual fidelity
- [ ] System font everywhere (SF on iOS); numerals in timers/stats are rounded + tabular (no jitter while counting).
- [ ] Type sizes match the ramp (3.6); large titles collapse to inline title with blur + hairline on scroll.
- [ ] Grouped inset lists: 10 px radius, 0.5 px hairlines inset correctly, no separator after last row.
- [ ] Switches look/behave native (and give haptic on iOS 17.4+); segmented thumb slides; steppers disable at limits.
- [ ] Only one accent colour used; green only for switches/completion; red only destructive.
- [ ] Dark mode uses true black backgrounds, `#1C1C1E` surfaces, light accent `#FF8A4C` with dark text on fills.
- [ ] Tab bar: floating capsule, correct active state (solid icon + accent + pill), clears the home indicator.
- [ ] Sheets have grabber, correct radius, scrim, swipe-to-dismiss and a button to close.
- [ ] No browser-default controls visible (no blue focus rings on tap, no tap highlight, no selectable button text).
- [ ] Spacing consistent: 16–17 px side margins, section gaps ~25 px; nothing touches the screen edge.

### 13.4 States
- [ ] Today: session ready, first run (Welcome), in-progress resume, completed (full and partial), rest day,
      progression ready, ease-off, storage unavailable, backup nudge – each matches wireframe and copy.
- [ ] Program: done / today / upcoming / missed / rest rows; day sheet Start only on today.
- [ ] Progress: empty state; streak/best; weekly ring; 8-week grid; chart with recommended vs actual and correct status line.
- [ ] Settings: defaults correct (10 min, 7 days, all focus on, 10 kg / 10 kg / 2.5 kg, sounds on); last focus
      switch can't be turned off; steppers step by increment; changes reflect on Today instantly.

### 13.5 Workout player
- [ ] Screen stays awake for a full 10-min session (installed app and Safari); tip shown if Wake Lock unavailable.
- [ ] Timers stay accurate after locking the phone / switching apps for 30 s.
- [ ] Rest auto-advances; timed sets auto-count after Start, auto-advance at 0; intervals chain with labels.
- [ ] Tones at 3-2-1 and end; music/podcast keeps playing (ambient); silent switch respected; sounds off setting works.
- [ ] Done set / Back / Skip / Undo / Pause / Resume / Restart / End early all behave per spec; End with 0 sets discards.
- [ ] Rep logging during rest prefilled with last time's reps (else bottom of range), visible without scrolling; editable on completion.
- [ ] Completion: overall feel applies to all exercises; per-exercise override works; Save → Today completed;
      progression sheet appears when flagged.
- [ ] Kill the app mid-session → reopen → Resume restores exact position.
- [ ] Session actually completes within its stated time (5 or 10 min) at prescribed pace (time a real run).
- [ ] Long exercise names wrap to 2 lines then shrink; never truncated; controls never scroll off on SE.

### 13.6 Data
- [ ] Export opens iOS share sheet with a dated `.json`; "Last backup" updates.
- [ ] Import valid backup → preview with correct summary → restore works; invalid file → friendly alert, no data change.
- [ ] Reset → action sheet with "Export backup first"; after reset, Today shows Welcome with defaults.
- [ ] Data survives app relaunch and device restart.

### 13.7 Accessibility
- [ ] Contrast spot-checks pass in both modes (label-2 on surfaces, accent button text, chart labels non-essential).
- [ ] iOS Text Size at largest non-accessibility size and at AX1: no clipped text, no overlapping, player usable.
- [ ] Reduce Motion on: no slides/scales/rolls; fades only; ring steps.
- [ ] VoiceOver: every control labelled; logical order in player; announcements at exercise/rest boundaries, not every
      second; sheets trap focus; switches/segments/steppers announce state.
- [ ] Increase Contrast on: separators and fills more visible.
- [ ] All tap targets ≥ 44 px (≥ 56 px in player) – verify with an overlay or devtools.

### 13.8 Copy
- [ ] Australian spelling; sentence case; no exclamation marks; numbers/units formatted per 12.1.
- [ ] No guilt language anywhere (search the codebase for "missed", "failed", "don't break").
- [ ] Medical disclaimer present in Settings › About.

---

## Appendix A – Open questions for PM / physio
1. **Timer sounds** setting (UX addition) – PM sign-off requested.
2. **Streak rule** (6.3) and whether partial sessions count – PM/physio.
3. **Today's weight** override (7.1) – how the engine treats a session done at a lower weight – physio.
4. Training days lower bound (3?) and whether optional mobility on rest days exists – physio.
5. Program timeline length for the chart (N weeks) and phase names – physio.

---

## 15. Brand refresh (v1.1)

Source: user-supplied identity in `design/brand/` (`logo-short-cdnc.jpg`, `logo-long-bw.jpg`, `brand-reference.jpg`) and
PM decisions 14–16. This section **supersedes** §2.2 (Ember orange), §2.3 (ring-and-dot icon) and the accent rows of
§3.2/§3.3. Everything else in this spec (layout, components, motion, copy voice) stands.

Palette: **Shadow `#000000`**, **Lime `#E1FF00`**, **Blue `#0732D1`**. Ember orange (`#C2410C` / `#FF8A4C`) is retired everywhere,
including the Settings icon tiles and the old icon art.

Tone note: the reference sheet is a running-club campaign ("Own the streets, break your limits"). The app keeps the calm voice from
§2.1 and §12. Here the brand shows up as **colour, the wordmark and one graphic motif**, not as louder copy.

### 15.1 Colour system (contrast-safe)

**The rule:** Lime is a **fill**, never text or thin lines on light backgrounds (lime on white is 1.13:1). Blue is the **light-mode
tint** and is never used for text or lines on dark backgrounds (blue on `#1C1C1E` is 1.93:1). So the app uses two roles:

| Role | Token | Light | Dark | Used for |
|---|---|---|---|---|
| **Call to action** | `cta` / `on-cta` | Lime `#E1FF00` / Shadow `#000` | Lime / Shadow | Primary and player buttons only (Start, Done set, Skip rest, Resume, Save, Restore backup) |
| **Tint** | `accent` / `on-accent` | Blue `#0732D1` / `#FFFFFF` | Lime `#E1FF00` / `#000000` | Links, plain buttons, active tab, rings, progress bars, chart "You" line, selected states, week-strip done, chips, focus rings, switch-on |
| Tint soft | `accent-soft` | Blue at 10% | Lime at 16% | Tinted cards and buttons, accent chips |
| Success | `success` | = `accent` | = `accent` | Completed checks. System green is retired, so there are only three brand hues plus red. |
| Switch on | `switch-on` / `switch-knob-on` | Blue / `#FFFFFF` | Lime / `#000000` | iOS switch track and knob when on (a white knob on lime fails at 1.13:1) |
| Destructive | `danger` | `#D70015` | `#FF453A` | Unchanged |
| Neutrals | `bg`, `surface`, `surface-2`, `canvas`, `label*`, `separator`, `fill*` | unchanged (§3.2) | unchanged: `bg`/`canvas` are **true black `#000`**, which already matches Shadow | — |

**Dark canvas decision:** yes, true black (`#000`) for `bg` and `canvas`. Surfaces stay iOS `#1C1C1E` / `#2C2C2E` so cards still read as cards.

**Workout player is always Shadow (dark).** Render the player, the completion screen and the launch screen with the dark token set
whatever the system appearance. That gives lime rings and lime CTAs on black: the most glanceable combination available (18.5:1), and the
brand's signature look, at the moment the user is mid-set. Implement as a `.theme-shadow` class that redefines the dark variables
(below) and goes on the player root. Replace the last two hard-coded `dark:` utilities with tokens: the segmented thumb uses
`bg-[rgb(var(--thumb))]` (the variable already exists), and the tab bar ring uses `ring-[var(--hairline)]`. That way the forced theme
needs no media query.

```css
/* src/index.css – replace the accent block of §3.2 */
:root {
  --accent: 7 50 209;      --on-accent: 255 255 255;   /* Blue tint */
  --cta: 225 255 0;        --on-cta: 0 0 0;            /* Lime fill, Shadow text */
  --success: 7 50 209;
  --switch-on: 7 50 209;   --switch-knob-on: 255 255 255;
  --accent-soft-alpha: 0.10;
  --cta-edge: inset 0 0 0 1px rgb(0 0 0 / 0.10);       /* gives lime a defined edge on white */
  --hairline: rgb(0 0 0 / 0.05);
}
@media (prefers-color-scheme: dark) { :root:not(.theme-light) { /* same values as .theme-shadow */ } }
.theme-shadow, :root.theme-dark {
  --bg: 0 0 0; --surface: 28 28 30; --surface-2: 44 44 46; --canvas: 0 0 0;
  --label: 255 255 255; --label-2: 152 152 157; --label-3: 99 99 102;
  --separator: rgb(84 84 88 / 0.6);
  --fill: rgb(120 120 128 / 0.36); --fill-2: rgb(120 120 128 / 0.32); --fill-3: rgb(118 118 128 / 0.24);
  --scrim: rgb(0 0 0 / 0.60); --thumb: 99 99 102; --danger: 255 69 58;
  --accent: 225 255 0;     --on-accent: 0 0 0;
  --cta: 225 255 0;        --on-cta: 0 0 0;
  --success: 225 255 0;
  --switch-on: 225 255 0;  --switch-knob-on: 0 0 0;
  --accent-soft-alpha: 0.16;
  --cta-edge: none;
  --hairline: rgb(255 255 255 / 0.10);
  color-scheme: dark;
}
```
(Put the dark block's declarations in one place, e.g. a `@layer` mixin or a duplicated block. What matters is that the media query
and `.theme-shadow` produce identical values.)

Tailwind additions: `cta: rgb('cta')`, `'on-cta': rgb('on-cta')`. Component changes:
- `Button` `primary` and `player` variants: `bg-cta text-on-cta shadow-[var(--cta-edge)]` (was `bg-accent text-on-accent`).
  Pressed state: `active:brightness-95` (lime blows out at 90%).
- `.ios-switch:checked::after { background: rgb(var(--switch-knob-on)); }`.
- Focus ring: `outline: 2px solid rgb(var(--accent))`. That's Blue on light (8.8:1 vs white) and Lime on dark (15:1 vs `#1C1C1E`).
- Completion check: `bg-accent-soft text-accent` (was success green).
- Week strip / 8-week grid: done = `bg-accent text-on-accent`; partial = `bg-accent/50`.
- Settings icon tiles: Workout = Blue `#0732D1` (white glyph); Install = Lime `#E1FF00` with a **black** glyph; Data and Restore = `#8E8E93`
  (avoids two competing blues); Reset stays red.

**Contrast check (WCAG 2.2 AA: 4.5:1 text, 3:1 large text and UI parts). All pass:**

| Pair | Ratio | Where |
|---|---|---|
| Shadow on Lime | 18.51 | CTA text (both modes); on-accent in dark |
| White on Blue | 8.80 | on-accent in light; icon tile glyph; switch knob |
| Blue on White / on `#F2F2F7` | 8.80 / 7.89 | Links, tab active, rings, chart line (light) |
| Blue on Blue-soft (`#E6EAFA`) | 7.34 | Tinted buttons and chips (light) |
| Lime on Black / `#1C1C1E` / `#2C2C2E` | 18.51 / 14.99 / 12.28 | Tint, rings, chart line (dark) |
| Lime on Lime-soft over `#1C1C1E` (`#3C4019`) | 9.54 | Tinted buttons and chips (dark) |
| White on Lime-soft (`#3C4019`) | 10.83 | Text in tinted cards (dark) |
| Lime track vs off track (`#39393D`) | 10.13 | Switch state (dark) |
| Blue track vs off track (≈`#E3E3E8`) | 6.88 | Switch state (light) |
| Black knob on Lime | 18.51 | Switch knob (dark) |
| Lime fill vs White | 1.13 **(edge)** | CTA on white cards: the black label identifies the control, and `--cta-edge` adds a 10% black hairline for shape. It never carries meaning by colour alone. |
| **Never used** | — | Lime text/lines on white or `#F2F2F7` (1.13 / 1.02); Blue text/lines on black, `#1C1C1E` or `#2C2C2E` (2.39 / 1.93 / 1.58) |

**Chart (§6.3):** "You" = `stroke-accent` (Blue / Lime), recommended = `stroke-label-2` dashed (unchanged), today dot `fill-accent` with
`fill-accent/20` halo, gridlines `stroke-separator`.

**theme-color:**
```html
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#F2F2F7">
<meta name="theme-color" media="(prefers-color-scheme: dark)"  content="#000000">
```
Manifest: `"theme_color": "#000000"`, `"background_color": "#000000"`. Status bar style stays `default` (§3.5).

### 15.2 Wordmark ("CADENCE." long form)

Asset: `src/assets/brand/cadence-wordmark.svg`. Traced viewBox `0 0 1008 138`, aspect **7.3:1**, `fill="currentColor"`. It's
monochrome only: **black on light, white on dark** (`text-label`). Never lime on white, never blue on black, never outlined, stretched
or recoloured per letter. Clear space on all sides is at least the height of the full stop (≈0.3 × wordmark height).

| Placement | Size (CSS px) | Treatment |
|---|---|---|
| **Today: navigation bar, always** | height **16 px** (≈117 px wide), centred in the 44 px nav bar | Today's nav bar is empty until collapse, so this adds **zero height** and doesn't affect the first-run Start budget (DESIGN_REVIEW R-P1-1). When the large title collapses, the wordmark **stays** and the inline "Today" text is not shown on this tab. Inline SVG with `role="img" aria-label="Cadence"`. |
| Today: large title | unchanged | "Today" stays as the `<h1>`, with the date eyebrow above it. It's the screen name and VoiceOver landmark. The wordmark doesn't replace it. |
| Other tabs | none | Program, Progress and Settings keep their plain titles. Restraint: one brand moment per screen, maximum. |
| Settings › About | height 14 px | Replaces the "Version" row label area: a row with the wordmark on the left and `1.0.0` as the value. |
| Launch screen | width 50% of device width | §15.4 |
| Completion screen (player, Shadow theme) | height 14 px, white, `opacity-60`, `mt-6` under the stats | A quiet signature on the one screen people might screenshot. |

Don't use the wordmark inside buttons, cards, the tab bar or the install banner (the banner uses the app icon).

### 15.3 App icon ("CDNC." on Blue)

Asset: `src/assets/brand/cdnc-mark.svg` (traced viewBox `0 0 2198 510`, aspect **4.31:1**). Master icon SVG,
`public/icon.svg` (1024 × 1024, square, full bleed; iOS applies its own corner mask):

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" fill="#0732D1"/>
  <!-- CDNC. mark: width 72% (737 px), height 737/4.31 = 171 px, centred -->
  <svg x="143.5" y="426.5" width="737" height="171" viewBox="0 0 2198 510" fill="#E1FF00">
    <path d="…paths from cdnc-mark.svg…"/>
  </svg>
</svg>
```

- **Safe zone:** the mark's bounding-box corners sit at 0.370 × the icon width from the centre, inside the maskable 80% circle (0.40).
  One artwork therefore serves `any` and `maskable`, and the apple-touch-icon. At 76% width the dot touches the circle, so don't go above 72%.
- No gradient, no shadow, no outline. Flat Lime on flat Blue (Lime on Blue = 7.76:1, so it reads at small sizes).
- Exports (PNG, sRGB, **opaque**, square corners), from the same SVG:

| File | Size | Manifest purpose |
|---|---|---|
| `apple-touch-icon.png` | 180 × 180 | iOS Home Screen |
| `icon-192.png`, `icon-512.png` | 192, 512 | `any` |
| `icon-maskable-192.png`, `icon-maskable-512.png` | 192, 512 | `maskable` |

- **Favicon:** CDNC. is about 7 px tall at 32 px, which is illegible. `public/favicon.svg` uses the **first "C" glyph** of the same
  trace (`src/assets/brand/c-glyph.svg`, viewBox `0 0 443 510`) in Lime, height 56% of the tile, centred on a Blue square with
  `rx` = 22% of the tile. Also export `favicon-32.png` for non-SVG browsers. Note: the reference sheet's palette tiles show a different stylised "C"
  monogram. PM decision 16 chose CDNC. for the app icon, so the favicon uses the C from CDNC. to stay consistent.
- Preview (with the safe-zone guide drawn): `design/brand/trace/icon-preview-512.png`.

### 15.4 iOS launch (splash) screen

iOS ignores the manifest for standalone launch images and shows a blank screen in `background_color` unless
`apple-touch-startup-image` links match the device exactly. Ship them for current iPhones:

- **Design:** Shadow `#000` background, **white** wordmark, width **50% of the device's CSS width**, centred horizontally, vertical centre
  at **46%** of the height (optical centre). Nothing else: no tagline, no spinner. It's the same art in both appearances, because the app
  shell paints `bg` immediately after launch, and the black-to-light transition is brief and on-brand. Optional enhancement: a white/black
  variant per size with `and (prefers-color-scheme: light)` added to the media query. Only keep it if on-device QA shows iOS honours
  it; otherwise ship black only.
- **Sizes** (portrait; `public/splash/launch-{W}x{H}.png`). Media query template:
  `(device-width: {w}px) and (device-height: {h}px) and (-webkit-device-pixel-ratio: {r}) and (orientation: portrait)`

| Devices | CSS w × h @ ratio | PNG |
|---|---|---|
| iPhone 16 Pro Max, 17 Pro Max | 440 × 956 @3 | 1320 × 2868 |
| iPhone Air *(verify on device)* | 420 × 912 @3 | 1260 × 2736 |
| iPhone 16 Pro, 17, 17 Pro | 402 × 874 @3 | 1206 × 2622 |
| iPhone 14 Pro Max, 15 Plus/Pro Max, 16 Plus | 430 × 932 @3 | 1290 × 2796 |
| iPhone 14 Pro, 15, 15 Pro, 16 | 393 × 852 @3 | 1179 × 2556 |
| iPhone 12/13/14, 12/13 Pro, 16e | 390 × 844 @3 | 1170 × 2532 |
| iPhone 12/13 Pro Max, 14 Plus | 428 × 926 @3 | 1284 × 2778 |
| iPhone X/XS/11 Pro, 12/13 mini | 375 × 812 @3 | 1125 × 2436 |
| iPhone XR/11 | 414 × 896 @2 | 828 × 1792 |
| iPhone XS Max/11 Pro Max | 414 × 896 @3 | 1242 × 2688 |
| iPhone SE 2/3, 8 | 375 × 667 @2 | 750 × 1334 |

Example: `<link rel="apple-touch-startup-image" href="./splash/launch-1170x2532.png" media="(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)">`.
Unmatched devices fall back to a black screen, which is acceptable. Keep each PNG under about 150 KB (8-bit palette PNG; it's two colours).

### 15.5 Graphic motif: speed stripes (restrained)

From the reference, use **one** motif: the slanted hatch ("///" speed stripes). Skip the photography, the track-lane curves, the grunge
textures and the giant type. They'd clutter a 10-minute utility.

Component `SpeedStripes` (`aria-hidden`, purely decorative): `n` parallelograms, each `w-[5px] h-[18px]`, gap 4 px, `skew-x-[-24deg]`,
colour `bg-accent` (Blue on light, Lime on dark). Two uses only:

1. **Today hero, top-right corner:** 4 stripes at `absolute right-5 top-5`. Move "Week 1" into the eyebrow
   (`STRENGTH · UPPER A · WEEK 1`) to make room. Hidden in the done and rest-day states (calm states stay calm).
2. **Completion screen** (Shadow theme): 7 lime stripes in a row centred above the "Session done" title, `mt-4`. On appear, they slide 16 px
   left to right with a staggered fade (30 ms per stripe, 300 ms total, `ease-ios-out`). With reduced motion they're static.

Nowhere else: no stripes in lists, Settings, Progress, sheets or the tab bar. The wordmark's italic slant is the second echo of the
motif, so no other italics are introduced.

### 15.6 Asset production

1. **Trace** (one-off, committed outputs): `python3 -m pip install potracer pillow`, then
   `python3 -I design/brand/trace/trace_brand.py design/brand src/assets/brand`. The prototype script is already in the repo. It upscales
   2×, blurs 1.2 px and thresholds at 50% before potrace (`turdsize=20, alphamax=1.0, opticurve`), crops to the ink bounds and writes
   single-path, `fill="currentColor"`, `fill-rule="evenodd"` SVGs:
   - `src/assets/brand/cadence-wordmark.svg` (left/black half of `logo-long-bw.jpg`)
   - `src/assets/brand/cdnc-mark.svg`
   - `src/assets/brand/c-glyph.svg` (first outline of the CDNC. trace)
   Then run each through SVGO (`npx svgo --multipass -p 1`) and check against `design/brand/trace/trace-preview.png`. Expected: wordmark
   11 outlines, CDNC. 7 outlines, with no stray specks or boxed backgrounds. If a counter fills in, lower the threshold to 110.
2. **Use in React:** `import wordmark from '../assets/brand/cadence-wordmark.svg?raw'` and inject it into a `<span>` sized by height, so
   `currentColor` follows `text-label`. Don't use `<img>`, which can't inherit colour.
3. **Raster outputs:** extend `scripts/generate-icons.mjs` (it already renders with Playwright's Chromium) to (a) build
   `public/icon.svg` from the template in §15.3 and render the 5 icon PNGs plus `favicon-32.png`, and (b) render the 11 launch PNGs from §15.4
   (HTML page: black body, wordmark `<svg>` at 50% width, positioned at 46% height, `deviceScaleFactor` = ratio). ImageMagick here has
   no SVG delegate, so don't use it for SVG rendering.
4. Update `index.html` (startup-image links, theme-color) and `manifest.webmanifest` (`theme_color`, `background_color` = `#000000`).
5. Delete the retired assets: the old ring-and-dot `favicon.svg` art and any `#C2410C`, `#FF8A4C`, `#B83A0A` or `#F26A1B` literals
   (`grep -rn "C2410C\|FF8A4C\|B83A0A\|F26A1B" src public index.html` should come back empty).

### 15.7 Brand QA additions (extend §13)

- [ ] No lime text or lines on light surfaces; no blue text or lines on dark surfaces (spot-check every screen in both modes).
- [ ] All CTAs are lime with black labels in both modes; the light-mode CTA has a visible edge on white cards.
- [ ] The player, completion and launch screens are Shadow (black) even when the phone is in light mode.
- [ ] Switch on-state: blue with white knob (light), lime with black knob (dark); native haptic still fires on iOS.
- [ ] Wordmark: crisp at 16 px in the Today nav bar, black/white only, stays when the title collapses, and the first-run Start budget is unchanged
      (re-run the DESIGN_REVIEW size matrix including 375×553).
- [ ] Home Screen icon: lime CDNC. centred on blue, no white edges, survives the maskable preview (maskable.app) with the dot inside the circle.
- [ ] Launch image shows on at least an iPhone 15/16 and an SE when opened from the Home Screen (delete and re-add the app to refresh the cache).
- [ ] No Ember orange left anywhere (grep from §15.6 step 5).
