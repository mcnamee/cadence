# PM Decisions Log

## UX Appendix A
1. **Timer sounds** - Approved. Setting "Timer sounds" (default on): short Web Audio beeps for the last 3s of rest/timed sets and at completion. No audio files.
2. **Streak rule** - Streak counts consecutive *scheduled* training days completed; scheduled rest days never break a streak. A session counts if it was finished or ended early after completing at least half its exercises (partial sessions count - showing up is the win).
3. **Today's weight override** - Defer to physio spec (see PROGRAM_SPEC.md). Default PM position: a session at a lower weight is logged but never counts toward progression readiness.
4. **Training days** - 3-7 per week (physio confirms). No optional mobility on rest days in v1 (backlog).
5. **Program timeline length** - Defer to physio spec.

## Physio spec follow-ups
6. **Today's weight override** - Supported as "today only" lower weight in the player. Logged, but excluded from progression readiness (PM position stands).
7. **Max dumbbell weight** - Add optional Settings field "Max dumbbell weight", default 24 kg (common adjustable set). Suggested weights are capped; cap rule per PROGRAM_SPEC.
8. **Health & safety note** - Shown once as a dismissible card on Today; permanently available in Settings > About & safety.
9. **Chart timeline length** - Progress chart shows the expected timeline out to 26 weeks or 4 weeks past the user's current week, whichever is larger. Phase names per physio (Foundation / Build / Intensify).

## Design review (DESIGN_REVIEW.md)
10. **Release gate** - All P0 and P1 must be fixed before release. P2 items go to BACKLOG.
11. **Rep logging default** - Pre-fill with last session's reps for that exercise at the same weight, else the bottom of the rep range. Never the top. (Conservative = safe; prevents unearned progression.)
12. **Rest-day optional mobility** - Remove for v1 per Decision 4 (backlog P3).
13. **Today's weight** - Lower only, per Decision 6.

## Brand refresh (user-supplied identity, design/brand/)
14. **Brand assets** - Short form "CDNC." = app icon mark. Long form "CADENCE." (black/white) = in-app header wordmark and iOS splash screen wherever possible. Source JPEGs in design/brand/; ship as traced SVGs.
15. **Palette** - Shadow #000000, Lime #E1FF00, Blue #0732D1 (reference sheet reads "#EIFF00" - interpreted as #E1FF00). Replaces Ember orange accent. UX designer owns contrast-safe application (lime is unreadable as text on white).
16. **App icon** - Must use the yellow/blue colours: lime "CDNC." on Blue background (matches the reference sheet's blue tile), full-bleed for maskable.

## User feedback round (real-device, 30 Nov)
17. **App icon** (superseded 10 Dec: lime C on white, user request) - Replace CDNC. icon with the styled "C" mark from the brand sheet (see design/brand/c-mark-reference.png), Blue #0732D1 on Lime #E1FF00 background. Favicon uses the same mark. Supersedes Decision 16. CDNC. retired from the icon.
18. **Bugs from device recording** - wordmark renders blurred in Today nav bar; no native iOS rubber-band scroll bounce; paused overlay lets "Start now" bleed through and dims Resume. All P0 for next release.

## Equipment availability (user request, 2 Dec - travelling)
19. **Equipment settings** - Pulled forward from backlog (was P3 "Equipment profiles"). Settings gets an "Equipment" section with two switches: Dumbbells, Exercise bike (default both on). Yoga mat is not a setting (assumed; a towel/carpet works). Program adapts immediately: dumbbell exercises swap to physio-approved bodyweight substitutes; bike sessions swap to no-equipment cardio. Sessions must still fit the 5/10 min budget.
20. **Progression while without dumbbells** - Bodyweight-substitute sessions never count toward dumbbell progression readiness, never trigger a weight change, and don't break the expected-timeline maths. Streak counts as normal.
21. **Visibility** - When any equipment is off, Today shows a small "Bodyweight only" / "No bike" chip with a one-tap "I'm back - turn on" action, so it's easy to revert after travel.
