# Cadence - Backlog (PM-owned)

Priority: P1 = next, P2 = soon, P3 = later.

## Now (v1 - MVP)
- [ ] Today screen with generated 5/10 min session
- [ ] Guided workout player (timer, rest, cues, logging, feedback)
- [ ] Program overview (weekly plan)
- [ ] Progress (streak, history, weight progression vs recommended timeline)
- [ ] Settings (session length, days/week, focus areas, dumbbell weights, export/import/reset)
- [ ] PWA: installable on iOS Home Screen, offline app shell
- [ ] Unit tests for session generator + progression engine; component smoke tests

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
- P3 Equipment profiles (e.g. travel mode: bodyweight only)
