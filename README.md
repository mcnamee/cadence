# Cadence

A 5 to 10 minute daily strength and fitness program for busy people. Equipment: an adjustable dumbbell pair, a yoga mat and an exercise bike. It is a static web app (React + Tailwind, built with Vite) that looks and feels like a native iOS app and installs to the Home Screen. There is no backend: everything lives in `localStorage`, with JSON backup, import and reset in Settings.

- **Today**: the next session, generated from the program and your settings. One tap to start the guided player (timers, rest, form cues, rep logging, how-did-it-feel feedback).
- **Program**: where you are in the 4-week blocks (Foundation, Build, Intensify, with a lighter fourth week) and what is coming.
- **Progress**: streak, sessions, a weekly ring, an 8-week grid, and your dumbbell weight against the recommended timeline, with "ready to move up" prompts.
- **Settings**: session length (5 or 10 min), training days (3 to 7), areas to emphasise, dumbbell weights and increment, max dumbbell weight, timer sounds, export / import / reset, About and safety.

The program itself (exercises, rotation, focus-area rules, progression and timeline) comes straight from [`docs/program.json`](docs/program.json); [`docs/PROGRAM_SPEC.md`](docs/PROGRAM_SPEC.md) explains it. Product and design decisions are in `docs/`.

## Develop

```sh
npm install
npm run dev        # Vite dev server
npm test           # Vitest + React Testing Library (unit and component tests)
npm run lint       # ESLint
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ locally
npm run smoke      # Playwright smoke test of the production build (needs a prior build; Playwright must be resolvable)
npm run icons      # regenerate PNG icons from public/favicon.svg (Playwright chromium)
```

Layout: `src/engine` (pure program logic: focus allocator, session generator, progression, timeline, streak), `src/player` (timestamp-based player state machine and screens), `src/state` (storage, store), `src/screens`, `src/components`.

Storage is one versioned key (`cadence.data`, `schemaVersion` in the payload). Loading is defensive (corrupt or unknown data falls back to defaults, never throws). To change the stored shape, bump `SCHEMA_VERSION` and add a step to `MIGRATIONS` in `src/state/storage.ts`.

## Deploy

**GitHub Pages (automated):** `.github/workflows/deploy.yml` lints, tests, builds and deploys on every push to `main`. One-time setup: repo Settings > Pages > Source: **GitHub Actions**. Site URL: `https://<owner>.github.io/<repo>/`.

**Any other static host:** 
`npm run build` produces a fully static site in `dist/` using relative URLs (`base: './'`), so it works from any path: GitHub Pages project sites, an S3 bucket, Netlify, or a plain web server. Upload the contents of `dist/`. HTTPS is required for the service worker and Home Screen install (GitHub Pages and most hosts provide it).

The build writes `dist/sw.js`, a small service worker that caches the app shell, so the app works offline after the first load. Each build gets a new cache name, so updates are picked up on the next launch.

## Install on iPhone

1. Open the site in **Safari**.
2. Tap **Share** (on newer iPhones it is in the ••• menu).
3. Choose **Add to Home Screen**, keep **Open as Web App** on, and tap **Add**.

The Home Screen app has its own storage, separate from Safari. If you already trained in Safari, use Settings > Export backup first, then Settings > Import backup inside the installed app.
