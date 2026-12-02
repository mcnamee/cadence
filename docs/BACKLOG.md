# Cadence - Backlog (PM-owned)

Priority: P1 = next, P2 = soon, P3 = later.

## Done (v1 - MVP, shipped)
- [x] Today screen with generated 5/10 min session
- [x] Guided workout player (timer, rest, cues, logging, feedback)
- [x] Program overview (weekly plan)
- [x] Progress (streak, history, weight progression vs recommended timeline)
- [x] Settings (session length, days/week, focus areas, dumbbell weights, export/import/reset)
- [x] PWA: installable on iOS Home Screen, offline app shell
- [x] Unit tests for session generator + progression engine; component smoke tests

## Next
- P1 **Onboarding flow** - first-run wizard (goal, focus areas, starting weight, session length, days). Reuses Settings model; Settings stays the source of truth for re-setup.
- P1 Daily reminder (Web Push on iOS 16.4+ for installed PWAs)
- P2 Exercise demo animations / illustrations
- P2 Per-exercise weight override & notes
- P2 Swap exercise in session (use easier/harder alternative)
- P2 Optional cloud backup (e.g. iCloud Drive file via share sheet, or account sync)
- P3 Apple Health / workout export
- P3 Body measurements & progress photos (local only)
- P3 Manual light/dark theme toggle
- P3 Optional mobility sessions on rest days
- P3 Start button fit on 320px-wide screens (iPhone SE 1st gen)
- ~~P3 Equipment profiles~~ (shipped 2 Dec as Equipment settings)
- P2 Illustrations for new bodyweight substitutes (towel row, towel curl, sphinx push-up, etc.) and hotel cardio moves

## From v1 design review (P2 polish - see DESIGN_REVIEW.md)
- P2 Progress chart: sensible Y ticks incl. current weight, "Today" label, thicker "You" line + area fill
- P2 Dumbbell icon on Today hero (replace bolt)
- P2 Copy fixes: Program footer, duplicate week label, "Get ready" when first step is bodyweight
- P2 Grouped lists inside sheets/completion need contrast (bg-surface-2)
- P2 Done-for-today icon double ring
- P2 `inert` player content behind sheets (accessibility)
- P2 Undo toast overlaps "Up next"
- P2 Last-8-weeks grid labels + today outline
- P2 Progress empty-state CTA should start the player directly
- P3 Prone Y-T-W illustration: add "Y / T / W" captions under the three panels (physio note)

## From v1 engineering (known gaps)
- P1 Reactive deload ("Take a lighter week now") and auto lighter week after 14+ day break
- P2 Reset timeline offset after weight increase
- P2 Sheet exit animations
- P1 Real-device QA on installed iOS PWA: Wake Lock, status bar, audio over music, offline install, Dynamic Type extremes

## From brand QA v1.1 (P2 - see DESIGN_REVIEW.md "Brand QA")
- P2 Welcome card defaults wrap mid-value ("10 / kg") - no-break space
- P2 Settings > About version row VoiceOver label
