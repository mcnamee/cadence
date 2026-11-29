# Cadence v1 – Design Review

Reviewer: UX/Product Design · Build reviewed: `cc23df2` (production build via `vite preview`) · Date: 29 Nov 2026
Against: `docs/UX_SPEC.md` §13 QA checklist, `docs/DECISIONS.md` (incl. items 6–9), accepted deviations (tri-set
"Exercise n of 3 / Set n of 3", "Areas to emphasise").

Method: Playwright (Chromium, `devices['iPhone 14']` 390×664, plus 390×844 / 430×932 "installed standalone" heights,
375×667, 320×568, and root font forced to 22 px for large text), light **and** dark `colorScheme`, every tab, sheet,
player step, completion, seeded 3-week history, resume, rest day. Source read where behaviour needed confirming.
Screenshots: `/tmp/claude-0/-home-user-cadence/9f9d660b-5677-5cd6-9fad-28caea3c61b4/scratchpad/ux-review/`
(`light-NN-*.png`, `dark-NN-*.png`; capture script `../capture.cjs`).

**Verdict: NO-SHIP.** 2 × P0, 10 × P1, 12 × P2. Both P0s are small, contained fixes, so a re-review should be quick.
The overall build is strong: iOS fidelity, dark mode, tokens, sheets, player structure and copy are close to spec.

---

## P0 – must fix before release

### P0-1 · Today (first run) · Start button hidden under the tab bar in the installed app
- **Evidence:** `light-52-standalone-390x844-firstrun.png`. Start button bottom edge vs tab bar top: 390×844 → **896 vs 774**;
  430×932 → **854 vs 862**, so it's hidden. It only passes at heights below 720 px (Safari with browser chrome).
- **Cause:** `Today.tsx` `useShortViewport()` makes the overlay cards compact only when `innerHeight < 720`. In standalone
  mode (the primary use case) the viewport is 844–932 px tall, so the full Welcome and Safety cards render (≈570 px) and push
  the hero down. This breaks principle 1 (one tap from opening to working out) on day one, when it matters most.
- **Fix (pick A; B is the minimum):**
  - A. Make the decision on overlay *count*, not height: `const compact = visible.length > 1;`. Then add a regression
    check to `scripts/smoke.mjs` at 390×844 and 430×932 (Start bottom ≤ tablist top).
  - B. Or measure instead of guessing: after layout, if `startBtn.getBoundingClientRect().bottom > tablist.top - 8`, set compact.
- Also make the compact cards fit without truncating (P1-1).

### P0-2 · Player rest + completion · rep logging defaults to the top of the range, and the logger is often off-screen
- **Evidence:** `machine.ts:113` `defaultReps = (ex) => ex.repMax`. With range 8–15 every untouched set logs **15**. The
  progression engine (PROGRAM_SPEC §6, double progression) offers a weight increase when anchor lifts hit the top of the range.
  Seeding three weeks of untouched sessions produces "Ready to move up to 15 kg" (`light-34`, `light-36`). In a 10 s
  tri-set rest, most users won't touch the stepper, so the app will push weight up early. That is a safety and credibility
  problem. On 375×667/320×568 and with large text, the "Reps you did" row is **below the fold** of the rest screen
  (`light-46-se-player-rest.png`, `light-50-bigtext-player-rest.png`), so the user can't even see the default. At 390×664 the
  "Next: …" line is clipped (`light-28`).
- This came from my spec (§7.6 said "prefill with target"). I've amended UX_SPEC §7.6 and the §13 checklist.
- **Fix:**
  1. `defaultReps`: use the reps logged for the same exercise and set index in the most recent session with that
     exercise, clamped to `[repMin, repMax]`; if there's no history, use `ex.repMin`. A conservative default can only slow
     progression, never speed it up. Ask the physio to sign off.
  2. `RestView` layout: keep the logger visible without scrolling. Move the rep-logger block **above** the ring, and size
     the ring with a height cap: `ringSize` → `min(56vw, 220px, 26dvh)`, digits `min(18vw, 4.5rem, 9dvh)`. Move the `Next:` line
     out of the scroll area, like `RepsView` does (`<p className="px-4 pt-2 text-center text-subhead text-label-2">` above `Controls`).
  3. Optional, recommended: mark entries the user changed (`edited: true`) so the engine can weight them, for the physio to decide.

---

## P1 – should fix before release

### P1-1 · Today · compact overlay card titles truncate ("Welcome to Caden…", "Before you …")
- `light-01`, `light-43` (SE), `light-47` (large text). The `truncate` on the title plus `whitespace-nowrap` on the link
  and the 44 px dismiss button leave about 150 px for the title.
- **Fix** (`Today.tsx` compact welcome/safety): replace `truncate` with `line-clamp-2`. Shorten the compact titles to
  **"You're all set"** and **"Safety first"**, and the compact links to **"Settings ›"** and **"Read ›"**. Use
  `items-start` on the row so a two-line title doesn't misalign the ✕. Never truncate a card title.

### P1-2 · Settings (and every `Row`) · labels overlap controls at narrow widths and large text
- `light-44-se-settings.png`: "Session length" runs under the segmented control. `light-48-bigtext-settings.png`:
  "Starting weight" overlaps "10 kg".
- **Cause:** `ui.tsx` `Row` label `min-w-0 flex-1 whitespace-nowrap` with no overflow handling; controls can shrink.
- **Fix:** label `min-w-0 flex-1` (drop `whitespace-nowrap`, allow wrap). Wrap trailing controls in `shrink-0`
  (`Segmented` gets `shrink-0`, the `Stepper` root gets `shrink-0`). For Session length, switch to the `stacked` layout when
  `document.documentElement` font size is above 19 px, or use `flex-wrap` on the row with `gap-y-2` so the control drops to its own line.

### P1-3 · Player · Paused overlay is hard to read
- `light-25`, `dark-25`: "Paused" and "0 of 9 sets · 9 min left" sit over the 8–15 / 10 tiles behind a 40% scrim.
  The text collides with the giant numerals and contrast is poor in light mode.
- **Fix** (`Player.tsx` paused overlay): container `bg-canvas/85 backdrop-blur-xl` (fallback `bg-canvas`). Title
  `text-title-1 text-label` (not `text-white`). Subtitle `text-subhead text-label-2`. Keep Resume, Restart and End in the bottom zone.

### P1-4 · Completion · per-exercise feel shows "Right" selected when nothing was chosen
- `Completion.tsx:111` `value={per[exIdx] ?? rating ?? 'just_right'}` draws "Right" but `buildLog` stores `null`. The UI says
  one thing and the data says another.
- **Fix:** let `Segmented` accept `value: T | null` and hide the thumb (`opacity-0`) when the value is null. Pass
  `per[exIdx] ?? rating ?? null`.

### P1-5 · Today (rest day) · "Optional: 10-min mobility" contradicts DECISIONS #4
- `light-42-today-restday.png`. Decision 4: no optional session on rest days in v1. (The PROGRAM_SPEC §3.2 "week already
  full" recovery offer on a *scheduled* day is fine.)
- **Fix:** in the `!d.plan.scheduledToday` hero, remove the grey button. Keep "Recovery is part of the program. Next up: …".

### P1-6 · Player / Today overview · "Today's weight" can be raised above the current weight
- `views.tsx` `WeightSheetBody` `incDisabled={max !== null && v + increment > Math.max(max, base)}` allows up to 24 kg.
  Decision 6 is a *lower* weight, today only.
- **Fix:** `incDisabled={v + increment > base}`.

### P1-7 · All sheets · Close ✕ and "Done" ignore mouse/trackpad clicks
- Verified: mouse click on the ✕ leaves the sheet open; touch tap works. `Sheet` calls `setPointerCapture` on the
  header drag area, so the `click` is retargeted away from the button. This affects iPad with a trackpad and desktop review.
- **Fix** (`ui.tsx` `Sheet` `down`): `if ((e.target as HTMLElement).closest('button')) return;` before capturing.

### P1-8 · Program · first-run week is six rows of "Before you started"
- `light-06`. The first screen of the plan is mostly greyed-out noise, and the one useful row is at the bottom, behind the tab bar.
- **Fix:** don't render `status === 'before'` rows. If any were hidden, add a section footer: "Your plan starts today."
  When this week has fewer than 3 visible rows, expand "Next week" by default (`useState(hiddenCount >= 4)`).
- Same row: the "Today" chip wraps under the name (`light-07`). Put the chip in the trailing area before the minutes
  (`<Chip accent>Today</Chip>` as a sibling with `shrink-0`). Give the name span `truncate`.

### P1-9 · Player · wake-lock tip crowds the content
- `light-20…28`: the pill sits flush against the "EXERCISE 1 OF 3" eyebrow and pushes the whole layout down by about 50 px on every
  screen until dismissed (this also feeds into P0-2).
- **Fix:** show it only on the **Get ready** screen (render inside `GetReadyView`, under the countdown) with `mt-3`. In
  `Player.tsx` change the condition to `step?.type === 'getready'`. Keep `wakeTipShown` so it appears once.

### P1-10 · Player · rest adjust is ±15 s on 10 s rests
- `light-28`: "− 15 s" on a 0:10 rest ends the rest immediately. It duplicates Skip rest.
- **Fix:** step = `st.sec <= 20 ? 5 : 15`. Labels follow (`− 5 s` / `+ 5 s`). Disable "−" when `rem <= step`.

---

## P2 – backlog / polish

1. **Progress chart ticks** (`light-38`): Y labels 7.5 / 12.5 / 17.5 / 22.5 skip the user's 10 kg and the round numbers. Pick
   ticks at multiples of `5` when `increment` < 5, else every increment, and always include `currentWeightKg`. Add a small
   "Today" label at the top of the today line (`text-[11px] fill-label-2`) and a caption under the axis ("Program week").
2. **Chart readability over 26 weeks** (Decision 9 accepted): the user's line is a 30 px stub. Give "You" `stroke-[3]`
   and add the area fill `fill-accent/10` from spec §6.3.
3. **Hero dumbbell icon** is `bolt` (reads as "energy"). Use a simple inline dumbbell SVG (24×24, stroke 1.5: two
   `rect`s 3×10 at x=3 and x=18, bar `line` x 6→18 at y=12).
4. **Program footer copy** (my wording, not good): "Recovery days keep you moving without digging into recovery." →
   "Easy days keep you moving while your muscles recover."
5. **Program card** repeats "Week 1 of 4" and "Program week 1." Drop the second line, or change it to "Week 1 of your program" only when
   it differs from the block week.
6. **Get ready:** "Grab your 10 kg dumbbells" while the first step is a bodyweight warm-up. Change to "Have your 10 kg
   dumbbells nearby" when the first step isn't weighted.
7. **Grouped lists inside sheets and on the player canvas are invisible** (`light-03`, `light-31`): `Group`/card
   `bg-surface` on `bg-surface`/`bg-canvas`. Inside `Sheet` and `Completion`, use `bg-surface-2` (add a `tone` prop to `Group`).
8. **Done-for-today icon** is a solid check-circle inside a tinted circle (double ring, `light-32`). Use the plain `check` icon
   (stroke 2.5, size 32) inside the `bg-success/15` circle, as on the completion screen.
9. **Player behind sheets stays in the accessibility tree** (the "Done set" button is reachable while the weight sheet is open).
   Set `inert` on the player content wrapper while `weightOpen || saved || confirmEnd`.
10. **Undo toast** covers the "Up next" line (`light-27`). Raise it to `bottom-[calc(max(env(safe-area-inset-bottom),16px)+112px)]` or
    put it inside the top bar area.
11. **Last-8-weeks grid** has no labels: add `M … S` row initials (`text-caption-2 text-label-3`) and outline today's cell with `ring-1 ring-accent`.
12. **Progress empty-state CTA** "Start today's session" only switches tabs. Call the same `begin(session)` as Today so it
    starts the player (spec §6.3).

---

## QA checklist status (UX_SPEC §13)

| Area | Status |
|---|---|
| 13.1 Install & shell | Manifest, 192/512 any+maskable, opaque 180 px apple-touch-icon, SW registration, theme-color, no console errors: **pass**. Status bar, offline install, Home Screen icon rendering: **needs on-device check** |
| 13.2 Principles | **Fail**: P0-1 (Start below the fold in standalone). Glanceable numerals and one-thumb controls: pass |
| 13.3 Visual fidelity | Mostly **pass**: tokens, dark mode, tab bar capsule, segmented controls, native switches, sheets, action sheet. Issues: P1-2, P1-3, P2-7 |
| 13.4 States | Today ready / first run / resume / done / rest / move-up, Program, Progress empty + history, Settings defaults (10 min, 7 days, all areas, 10/10/2.5 kg, max 24 kg, sounds on): **pass** except P1-5, P1-8 |
| 13.5 Player | Flow, pause/end/undo, resume after reload, completion, fine-tune: **pass**. **Fail**: P0-2. Wake Lock, tones mixing with music, silent switch: **needs on-device check** (headless Chromium reports Wake Lock unavailable) |
| 13.6 Data | Export/Import/Reset sheets and copy: pass (file share sheet needs a device) |
| 13.7 Accessibility | Labels, radiogroups, switches, live regions present. **Fail** at large text (P1-1, P1-2, P0-2 layout). Reduced-motion CSS present |
| 13.8 Copy | Australian spelling, sentence case, no guilt language, disclaimer present: **pass** (P2-4, P2-6 wording) |

**Re-review scope after fixes:** P0-1 and P0-2 at 390×844, 430×932, 375×667 and 22 px root text, in light and dark, plus the P1 items.
Before release, a 10-minute on-device pass on a real iPhone (installed to the Home Screen) for Wake Lock, status bar, audio and offline.

---

## Re-review (build `7ba80a9`, fix commit `f5b6b0f`)

Method: fresh `npm run build`, then `vite preview`. I re-ran the same Playwright capture in light and dark (all tabs,
sheets, player, completion, seeded history, resume, rest day, SE size, 22 px text). I also measured first-run Start
against the tab bar at 390×844, 430×932, 375×667, 390×664, 375×553 and 320×568, and ran targeted checks: per-exercise feel
with no overall rating, mouse-closing sheets, and resuming a session saved by the previous build.
Screenshots: `…/scratchpad/ux-review/` (`light-*`, `dark-*`, `*-sizes-*`, `light-recheck-*`). Round-1 shots are in `ux-review/round1/`.

### Original items

| Item | Result | Evidence / note |
|---|---|---|
| **P0-1** Start hidden in installed app | **Pass** | Start bottom edge 507 px vs tab bar top: 774 (390×844), 862 (430×932), 597 (375×667), 594 (390×664). 22 px text at 390×844: 630 vs 774. Light and dark. |
| **P0-2** Rep default / logger off-screen | **Pass** | Default is now `repMin` (8), or last time's reps at the same weight, clamped to the range. Seeded history no longer triggers "Ready to move up" (`light-34`). Logger sits above the ring and is visible at 320×568 and 22 px text (`light-46`, `light-50`). "Next:" line no longer clipped. |
| P1-1 Card titles truncate | **Pass** | "You're all set" / "Safety first" fit at every width tested. |
| P1-2 Row labels overlap controls | **Pass** | Labels wrap ("Session / length" at 320 px, "Starting / weight" at 22 px). No overlap. |
| P1-3 Paused overlay legibility | **Pass** | Blurred canvas with `text-label`. Readable in both modes. Minor: in light mode the Restart/End group (`bg-surface`) blends into the white overlay. See R-P2-2. |
| P1-4 Per-exercise feel default | **Pass** | 0 radios checked when no overall rating is chosen. |
| P1-5 Rest-day mobility button | **Pass** | Removed (`light-42`). |
| P1-6 Today's weight lower only | **Pass** | "+" disabled at the current weight (`light-24`). |
| P1-7 Sheet buttons and mouse | **Pass** | A mouse click on ✕ closes the sheet. |
| P1-8 Program "Before you started" rows | **Pass** | Hidden, with footer "Your plan starts today.", and next week auto-expands. Chip moved out of the name. See R-P2-1 for a new truncation. |
| P1-9 Wake-lock tip crowding | **Pass** | Only on Get ready, below "First up". |
| P1-10 Rest ± step | **Pass** | ±5 s on short rests; "−" disabled when it would end the rest. |

### Engineer's questions

**(a) 320×568 first run: Start doesn't clear the tab bar (507 vs 498). Ruling: P1, not a blocker.**
320 px wide phones (SE 1st gen) are no longer supported by current iOS, so the width itself doesn't matter. The **height**
does, though: an iPhone SE 2/3 viewing the page in a Safari tab, before install, is about 375×553. I measured that too: Start
bottom 507 vs tab bar top 483, so about 24 px of the button sits under the tab bar (`light-sizes-375x553-safari-se-firstrun.png`).
The button is still partly visible and the page scrolls, and once installed (375×667) it passes. But this is the very first
screen a new SE user sees.
- **R-P1-1 fix:** on short viewports, hide the hero's focus chips. Add
  `[@media(max-height:600px)]:hidden` to the chips row (`<div className="mt-3 flex flex-wrap gap-2">` in the
  session-ready hero). That saves 42 px (30 px row plus 12 px margin), which gives 465 vs 483 at 375×553. Add 375×553 to `scripts/smoke.mjs`.

**(b) The compact welcome card dropped the defaults text and "Restore backup". Ruling: P1.**
On a first run, Welcome and Safety always both show, so the card is always compact. In practice, the full Welcome card, the
defaults sentence and the Today "Restore backup" link are now never seen. A user whose storage was wiped now has to go
Today → Settings → scroll about three screens to Data → Import backup. That is too hidden for the brief's "quick re-setup
after a wipe" requirement.
- **R-P1-2 fix (no extra height on Today):**
  1. Settings: while `firstRun` is true (or `sessions.length === 0`), show a group at the top, above "Add to Home Screen":
     `Row icon="arrow-down-tray" iconColor="#007AFF" label="Restore from a backup" chevron onClick={data.chooseImport}`, with the
     footer "Used Cadence before? Bring your history back." Keep the normal Data section where it is.
  2. Compact Welcome card: put the defaults back as a footnote under the title, wrapping to two lines:
     `<p className="text-footnote text-label-2">{n} min · {every day | n days} · {kg} kg</p>`. This costs about 18 px. Budget checked:
     390×664 has 87 px of headroom and 375×667 has 90 px. With R-P1-1, 375×553 still fits (465 + 18 = 483, exactly at the limit). If
     that's too tight, drop the footnote below 600 px height with the same media query.

### New issues

- **R-P1-3 · Player · resuming a session saved by an earlier build gets stuck.** `lastReps` is new state.
  `validatePlayerState` accepts a saved state without it, and then `doneSet` throws
  `Cannot read properties of undefined (reading 'db_floor_press')`. "Done set" does nothing and the only way out is Pause → End.
  Reproduced by removing `lastReps` from `cadence.active` and resuming (`light-recheck-legacy-resume.png`). Real users can't hit
  this at launch, but any tester mid-session on today's build will, and so will every future update that adds player state.
  **Fix:** in `validatePlayerState`, return `{ ...r, lastReps: r.lastReps ?? {} } as PlayerState`. Add a unit test that resumes
  a state without `lastReps`.
- **R-P2-1 · Program · today's session name truncates** ("Press & …") because the Today chip takes about 120 px (`light-06`). The
  accent dot and bold weight already mark today. Drop the chip, or swap it for the minutes value (show "Today" instead of "10 min").
- **R-P2-2 · Player paused (light)** · the Restart/End group is `bg-surface` on a white blur, so the group edge disappears. Use
  `bg-surface-2` for that group.

### Re-review verdict: **SHIP**

Both P0s and all 10 original P1s pass in light and dark. There are no open P0s. Three new P1s are open (R-P1-1 SE Safari fit,
R-P1-2 restore discoverability, R-P1-3 legacy resume crash). Each is a few lines and none blocks release, but I recommend landing
all three in this release. R-P1-3 is a one-line fix. Still outstanding as before: a 10-minute on-device pass on a real iPhone
(installed to the Home Screen) for Wake Lock, status bar, audio and offline.

---

## Brand QA (v1.1)

Build: `fff72eb`, fresh `npm run build` + `vite preview`. I ran the full Playwright capture in light and dark (all tabs, sheets, player, rest, paused,
end alert, completion, seeded history, resume, rest day, SE, 22 px text) plus the first-run size matrix. Screenshots:
`/tmp/claude-0/-home-user-cadence/9f9d660b-5677-5cd6-9fad-28caea3c61b4/scratchpad/ux-review/` (round-2 shots moved to `ux-review/round2/`).
Icon and launch checks: `ux-review/brand-icons-check.png` and `ux-review/brand-splash-check.png`, plus pixel measurements of every PNG in `public/`.

**Verdict: SHIP after the two P1 fixes below** (both small). There is no P0. The palette, contrast rules, CTA treatment, Shadow
player, wordmark, icons and launch images all match §15.

### What passes

- **Colour roles:** lime CTAs with black text in both modes (light mode has the 10% edge). Blue tint in light, lime tint in dark (tabs, links, rings,
  week strip, 8-week grid, chart line, chips, focus). No lime text on light and no blue text on dark anywhere I captured. A grep finds no Ember or
  system-green/blue literals left in `src`, `public`, `index.html` or `tailwind.config.js`.
- **Switches:** blue with a white knob (light), lime with a black knob (dark).
- **Shadow player:** Get ready, exercise, rest, paused overlay and completion are black in light mode too. Lime ring and CTA.
- **Wordmark:** 16 px, centred in Today's nav bar, black on light and white on dark, and it stays when the title collapses. Completion signature 14 px at 60%.
  Settings › About row.
- **First-run Start budget is unchanged:** Start bottom 520 px vs tab bar top 774 (390×844), 862 (430×932), 597 (375×667), 594 (390×664) and 498 (320×568);
  465 vs 483 at 375×553; 723 vs 774 with 22 px text. All pass.
- **Icons:** all opaque RGB on `#0732D1`. Mark width 71–72% of the canvas; the furthest lime pixel is **0.364 × W** from the centre, inside the maskable 0.40
  circle (verified with a circular-mask preview). 180/192/512 and maskable are correct, and the manifest has `#000000` theme and background.
- **Launch images:** all 11 sizes present, black, white wordmark at 50.0% width, centred at x 50% and y 46%, 29–83 KB each, and the `media` queries match §15.4.
- **Speed stripes:** Today hero (4, top right, ready state only) and completion (7, staggered). Static with reduced motion.

### P1 – should fix before release

**BQ-P1-1 · Player · sheets and alerts render in the system theme (engineer's item a).** In light mode the "Today's weight" sheet,
the "End workout?" alert and the "Ready to move up" sheet appear white and grey with blue tint over the black player
(`light-24-player-weight-sheet.png`, `light-26-player-end-alert.png`). The cause: `Sheet`, `Alert`, `ActionSheet` and `Toast` portal to `document.body`,
which is outside `.theme-shadow`.
- **Fix** (`src/components/ui.tsx`): add a portal-target context.
  ```tsx
  export const OverlayRoot = createContext<HTMLElement | null>(null);
  // in Sheet / Alert / ActionSheet / Toast:
  const root = useContext(OverlayRoot);
  return createPortal(<div className={cx('fixed inset-0', z)}>…</div>, root ?? document.body);
  ```
  In `Player.tsx`, keep a ref to the `theme-shadow` root div and wrap its children in
  `<OverlayRoot.Provider value={rootEl}>`. Use `useState` plus a callback ref so the provider value is the element, not the ref.
  Overlays then inherit the Shadow tokens. `fixed` positioning still works because the player root is itself `fixed inset-0` with no transform once the
  `anim-sheet` animation ends. If a transform lingers, add `animation-fill-mode: none` to `.anim-sheet`.
- Accept when a light-mode capture shows the weight sheet as `#1C1C1E` with a lime "Done", and the alert with lime "Keep going" and red "End".

**BQ-P1-2 · Favicon · the "C" is missing its top stroke, so it really is an "L" (engineer's item b).** This isn't a legibility problem; it's a
wrong glyph, and it's **my trace script's bug**. The CDNC. "C" is two outlines: the lower hook and a separate top bar. `trace_brand.py` kept only
the outline with the smallest left edge, so `src/assets/brand/c-glyph.svg` contains just the hook (`favicon-32.png` zoomed in `brand-icons-check.png`).
- **Fix:**
  1. In `design/brand/trace/trace_brand.py` (`split_first_glyph` block), replace
     `first = min(curves, key=lambda c: min(xs(c)))` / `firsts = [first]` with
     `firsts = sorted(curves, key=lambda c: min(xs(c)))[:2]` (the hook starts at x≈1 and the top bar at x≈129; the D starts at x≈418), and
     `gap = int(max(max(xs(c)) for c in firsts)) + 2`.
  2. Re-run the trace, then `npm run icons`.
  3. In `scripts/generate-icons.mjs`, size the favicon glyph by **width** so the wider two-part C fits: glyph width 62% of the tile, centred, which
     keeps the same 14.08 rx tile.
- Accept when, at 16 px and 32 px, the favicon reads as the brand C (top bar plus hook) on blue. If it's still weak at 16 px, the fallback is
  "C." (glyph plus the full stop from the same trace) at 70% width.

### P2 – polish

- **BQ-P2-1 · Today · compact welcome defaults wrap mid-value** ("10 / kg", `light-01`). Join number and unit with a no-break space
  (`` `${kg} kg` ``, also `10 min`) so line breaks only fall at the `·` separators.
- **BQ-P2-2 · Settings › About · the version row lost its label for VoiceOver.** It now reads "Cadence, 1.0.0". Add
  `<span className="sr-only-text">Version</span>` after the wordmark in that row's label.
- **BQ-P2-3 · Today hero · the dumbbell line still uses the `bolt` icon** (carried over from P2-3). With a blue/lime system, the lightning bolt reads even more like "energy".
  Swap it for the inline dumbbell glyph.
- **BQ-P2-4 · Progress chart** carry-overs (P2-1/2) still apply. The recolour itself is correct.

### Engineer's questions: rulings

- **(a)** Valid. **P1**, fix above. The Shadow player must cover everything it opens.
- **(b)** Valid, and worse than reported: the glyph is incomplete because of my trace script. **P1**, fix above. Low reach (browser tab only), but it's
  the brand mark, and the fix takes about two minutes.
