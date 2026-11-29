# Cadence - Product Brief (PM)

## Mission
An exercise program for busy professional men with only **5-10 minutes per day**. Goal: build muscle (aesthetics), strength and health. If a session runs longer than 10 minutes they won't do it, so every session must fit the time budget. Accessibility beats optimisation.

## Equipment (required, nothing else)
- Adjustable dumbbells (pair)
- Yoga mat
- Exercise bike

## Platform
- Static website, mobile first, looks and feels like a native iOS app
- Installable to the iOS Home Screen (PWA: manifest, apple-touch-icon, apple-mobile-web-app-capable, standalone display, safe-area insets)
- Works offline (service worker caches the app shell)
- React + Tailwind (Vite build), no backend
- Data persists only in localStorage. Because storage can be wiped (e.g. Home Screen app deleted), **settings must always be quick to re-enter on the Settings screen**, and the user can export/import their data as a JSON backup.

## MVP scope (v1)
1. **Today** - the day's session (5-10 min), generated from the program + user settings. Guided workout player: exercise, sets x reps (or time), suggested dumbbell weight, rest timer, cue/form tips. Log completion and reps achieved / "too easy / right / too hard".
2. **Program** - the weekly plan overview and where the user is in it.
3. **Progress** - streak, sessions completed, current dumbbell weight vs the recommended progression timeline ("you should be ready for 12.5kg around week X"), and a prompt when progression criteria are met.
4. **Settings** (simple, one screen)
   - Session length: 5 or 10 minutes (default 10)
   - Focus areas (opt-in, multi-select): chest, back, shoulders, arms, legs, core (default: all major groups balanced)
   - Starting dumbbell weight (default 10 kg) and current weight
   - Dumbbell increment available (default 2.5 kg)
   - Training days per week (default: daily, 7 - with built-in light/recovery days)
   - Export / import data, reset all data
5. Progression engine based on health science (double progression / RPE-based), owned by the physiotherapist spec.

## Out of scope for v1 (backlog)
- Onboarding flow (first-run wizard that sets the same settings)
- Reminders / notifications
- Cloud sync / accounts
- Apple Health integration
- Exercise demo videos / animations
- Body measurements & progress photos
- Per-dumbbell-left/right different weights, per-exercise weight overrides beyond simple adjustment
- Dark/light theme manual toggle (v1 follows system)

## Team
- PM (owner of scope & backlog)
- Senior Physiotherapist (consultant) - writes the program: `docs/PROGRAM_SPEC.md`
- UX Designer - accountable for product quality: `docs/UX_SPEC.md`, design review
- Senior Software Engineer - builds, writes & runs tests before release
