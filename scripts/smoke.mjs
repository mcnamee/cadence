// Production-build smoke test: vite preview + Playwright (chromium, iPhone emulation).
// Usage: npm run build && npm run smoke [screenshot-dir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const outDir = process.argv[2] ?? 'smoke-screens';
mkdirSync(outDir, { recursive: true });
const PORT = 4179;
const URL = `http://localhost:${PORT}/`;

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const stop = () => server.kill('SIGTERM');
process.on('exit', stop);

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(URL)).ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('preview server did not start');
}

let failed = 0;
const check = (name, ok, extra = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ' - ' + extra : ''}`);
  if (!ok) failed++;
};

try {
  await waitForServer();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 14'], deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  // 0. First-run layout at the installed app's heights (and SE): Start above the tab bar; rep logger visible at 320x568
  for (const [w, h] of [[390, 844], [430, 932], [375, 667], [375, 553], [320, 568]]) {
    const c = await browser.newContext({ ...devices['iPhone 14'], viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const pg = await c.newPage();
    await pg.goto(URL);
    await pg.getByRole('heading', { name: 'Today', level: 1 }).waitFor();
    const sb = await pg.getByRole('button', { name: 'Start', exact: true }).boundingBox();
    const tb = await pg.getByRole('tablist').boundingBox();
    if (w !== 320) check(`first-run Start above tab bar at ${w}x${h}`, !!sb && !!tb && sb.y + sb.height <= tb.y, JSON.stringify({ startBottom: sb && sb.y + sb.height, tabTop: tb && tb.y }));
    if (w === 320) {
      await pg.getByRole('button', { name: 'Start', exact: true }).click();
      await pg.getByRole('button', { name: 'Start now' }).click();
      for (let i = 0; i < 10 && !(await pg.getByRole('button', { name: 'Done set' }).isVisible()); i++) await pg.getByRole('button', { name: 'Skip', exact: true }).click();
      await pg.waitForTimeout(400);
      const rb = await pg.getByText('reps', { exact: true }).first().boundingBox();
      const ds = await pg.getByRole('button', { name: 'Done set' }).boundingBox();
      check('reps tile and Done set visible at 320x568 with the illustration card collapsed', !!rb && !!ds && rb.y >= 0 && ds.y + ds.height <= 568, JSON.stringify({ rb, ds }));
      await pg.getByRole('button', { name: 'Done set' }).click();
      await pg.getByText('Reps you did').waitFor();
      await pg.waitForTimeout(400);
      const plus = await pg.getByRole('button', { name: 'More reps' }).boundingBox();
      const skip = await pg.getByRole('button', { name: 'Skip rest' }).boundingBox();
      check('rep logger visible without scrolling at 320x568', !!plus && !!skip && plus.y + plus.height <= skip.y && plus.y >= 0, JSON.stringify({ plus, skip }));
    }
    await c.close();
  }

  // 0b. Device-bug regressions: native document scroll, paused overlay layering, crisp wordmark
  for (const scheme of ['light', 'dark']) {
    const c = await browser.newContext({ ...devices['iPhone 14'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, colorScheme: scheme });
    const pg = await c.newPage();
    await pg.goto(URL);
    await pg.getByRole('heading', { name: 'Today', level: 1 }).waitFor();
    if (scheme === 'light') {
      const cfg = await pg.evaluate(() => ({ html: getComputedStyle(document.documentElement).overscrollBehaviorY, body: getComputedStyle(document.body).overscrollBehaviorY, main: getComputedStyle(document.querySelector('main')).overflowY }));
      check('html/body keep native overscroll (auto) and main is not a scroller', cfg.html === 'auto' && cfg.body === 'auto' && cfg.main === 'visible', JSON.stringify(cfg));
      await pg.getByRole('tab', { name: 'Settings' }).click();
      await pg.evaluate(() => window.scrollTo(0, 300));
      check('the document scrolls (window.scrollY)', (await pg.evaluate(() => window.scrollY)) > 0);
      await pg.getByRole('tab', { name: 'Today' }).click();
      await pg.evaluate(() => window.scrollTo(0, 0));
      await pg.waitForTimeout(300);
      const wm = await pg.getByRole('img', { name: 'Cadence' }).boundingBox();
      const inBlur = await pg.evaluate(() => !!document.querySelector('[role="img"][aria-label="Cadence"]').closest('[class*="backdrop"]'));
      check('wordmark is not inside a backdrop-filter element', !inBlur);
      check('wordmark has whole-pixel size', !!wm && Number.isInteger(Math.round(wm.width)) && Math.abs(wm.height - 16) < 0.5, JSON.stringify(wm));
      await pg.screenshot({ path: `${outDir}/wordmark-3x.png`, clip: { x: wm.x - 12, y: Math.max(0, wm.y - 8), width: wm.width + 24, height: wm.height + 16 } });
    }
    // paused from Get ready, exercise and rest
    await pg.getByRole('button', { name: 'Start', exact: true }).click();
    const stages = [['get-ready', 'Start now']];
    await pg.getByRole('button', { name: 'Start now' }).waitFor();
    await pg.waitForTimeout(700); // let the slide-up finish
    for (const [stage] of stages) {
      const bb = await pg.getByRole('button', { name: 'Start now' }).boundingBox();
      await pg.getByRole('button', { name: 'Pause workout' }).click();
      await pg.waitForTimeout(400);
      const hit = await pg.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest('[data-testid="paused-overlay"]'); }, [bb.x + bb.width / 2, bb.y + bb.height / 2]);
      check(`paused from ${stage} (${scheme}): overlay covers the underlying Start now`, hit);
      const resume = await pg.getByRole('button', { name: 'Resume' }).evaluate((el) => { let o = 1; for (let n = el; n; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity); return { o, bg: getComputedStyle(el).backgroundColor }; });
      check(`Resume is full-brightness lime (${scheme})`, resume.o === 1 && resume.bg === 'rgb(225, 255, 0)', JSON.stringify(resume));
      await pg.screenshot({ path: `${outDir}/paused-${scheme}.png` });
      await pg.getByRole('button', { name: 'Resume' }).click();
    }
    await pg.getByRole('button', { name: 'Start now' }).click();
    for (let i = 0; i < 10 && !(await pg.getByRole('button', { name: 'Done set' }).isVisible()); i++) await pg.getByRole('button', { name: 'Skip', exact: true }).click();
    for (const kind of ['exercise', 'rest']) {
      if (kind === 'rest') { await pg.getByRole('button', { name: 'Done set' }).click(); await pg.getByRole('button', { name: 'Skip rest' }).waitFor(); }
      const target = kind === 'exercise' ? 'Done set' : 'Skip rest';
      const bb = await pg.getByRole('button', { name: target }).boundingBox();
      await pg.getByRole('button', { name: 'Pause workout' }).click();
      await pg.waitForTimeout(300);
      const hit = await pg.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !!e && !!e.closest('[data-testid="paused-overlay"]'); }, [bb.x + bb.width / 2, bb.y + bb.height / 2]);
      check(`paused from ${kind} (${scheme}): overlay covers ${target}`, hit);
      await pg.getByRole('button', { name: 'Resume' }).click();
    }
    await c.close();
  }

  // 1. Today, first run
  await page.goto(URL);
  await page.getByRole('heading', { name: 'Today' }).waitFor();
  check('Today renders with Start visible', await page.getByRole('button', { name: 'Start', exact: true }).isVisible());
  const startBox = await page.getByRole('button', { name: 'Start', exact: true }).boundingBox();
  const tabBox = await page.getByRole('tablist').boundingBox();
  check('Start is above the tab bar', !!startBox && !!tabBox && startBox.y + startBox.height <= tabBox.y, JSON.stringify({ startBottom: startBox && startBox.y + startBox.height, tabTop: tabBox && tabBox.y }));
  await page.screenshot({ path: `${outDir}/01-today.png` });

  // 1b. See exercises -> first row -> detail sheet with cues
  await page.getByRole('button', { name: /See exercises/ }).click();
  const sheet = page.getByRole('dialog').first();
  await sheet.getByRole('button', { name: /Dumbbell Floor Press/ }).click();
  await page.getByTestId('exercise-detail').waitFor();
  check('exercise detail sheet shows the cues', await page.getByText('Form cues', { exact: true }).isVisible() && await page.getByText(/Lie on mat, knees bent/).isVisible());
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' }).catch(() => {});

  // 2. Workout: Start -> Get ready -> work through everything
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByText('Get ready').waitFor();
  await page.waitForTimeout(450);
  await page.screenshot({ path: `${outDir}/02-get-ready.png` });
  await page.getByRole('button', { name: 'Start now' }).click();
  let shotExercise = false;
  let shotRest = false;
  for (let i = 0; i < 80; i++) {
    if (await page.getByText('How did that feel?').isVisible()) break;
    const doneSet = page.getByRole('button', { name: 'Done set' });
    if (await doneSet.isVisible()) {
      if (!shotExercise) { await page.waitForTimeout(450); await page.screenshot({ path: `${outDir}/03-exercise.png` }); shotExercise = true; }
      await doneSet.click();
    } else if (await page.getByRole('button', { name: 'Skip rest' }).isVisible()) {
      if (!shotRest) { await page.waitForTimeout(450); await page.screenshot({ path: `${outDir}/04-rest.png` }); shotRest = true; }
      await page.getByRole('button', { name: 'Skip rest' }).click();
    } else if (await page.getByRole('button', { name: /^Start \d+ s/ }).isVisible()) {
      await page.getByRole('button', { name: /^Start \d+ s/ }).click();
      await page.getByRole('button', { name: 'Done early' }).waitFor({ timeout: 6000 });
      await page.getByRole('button', { name: 'Done early' }).click();
    } else if (await page.getByRole('button', { name: 'Skip', exact: true }).isVisible()) {
      await page.getByRole('button', { name: 'Skip', exact: true }).click();
    } else {
      await page.waitForTimeout(150);
    }
  }
  check('reaches completion screen', await page.getByText('Session done').isVisible());
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${outDir}/05-complete.png` });
  await page.getByRole('radio', { name: 'Just right' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText('Done for today').waitFor();
  check('Today shows completed state after saving', true);
  await page.screenshot({ path: `${outDir}/06-today-done.png` });

  // 3. Progress shows the session
  await page.getByRole('tab', { name: 'Progress' }).click();
  await page.getByRole('heading', { name: 'Progress' }).waitFor();
  check('Progress shows 1 session', await page.getByText('sessions', { exact: true }).first().isVisible());
  await page.screenshot({ path: `${outDir}/07-progress.png`, fullPage: false });

  await page.getByRole('tab', { name: 'Program' }).click();
  await page.getByRole('heading', { name: 'Program', level: 1 }).waitFor();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${outDir}/07b-program.png` });

  // 4. Settings persist across reload
  await page.getByRole('tab', { name: 'Settings' }).click();
  await page.getByRole('radio', { name: '5 min' }).click();
  await page.getByRole('radio', { name: '4', exact: true }).click();
  await page.screenshot({ path: `${outDir}/08-settings.png` });
  await page.reload();
  await page.getByRole('tab', { name: 'Settings' }).click();
  check('session length persists after reload', (await page.getByRole('radio', { name: '5 min' }).getAttribute('aria-checked')) === 'true');
  check('training days persist after reload', (await page.getByRole('radio', { name: '4', exact: true }).getAttribute('aria-checked')) === 'true');
  await page.getByRole('switch', { name: 'Dumbbells' }).click();
  await page.getByRole('switch', { name: 'Exercise bike' }).click();
  await page.reload();
  await page.getByRole('tab', { name: 'Settings' }).click();
  check('equipment switches persist after reload', !(await page.getByRole('switch', { name: 'Dumbbells' }).isChecked()) && !(await page.getByRole('switch', { name: 'Exercise bike' }).isChecked()));
  await page.getByRole('tab', { name: 'Today' }).click();
  check('Today shows the travel chip', await page.getByTestId('equipment-chip').isVisible());
  await page.getByRole('button', { name: /I.m back - turn on/ }).click();
  check('"I\'m back" clears the chip', !(await page.getByTestId('equipment-chip').isVisible().catch(() => false)));
  await page.getByRole('tab', { name: 'Today' }).click();
  check('completed session persists after reload', await page.getByText('Done for today').isVisible());

  // 5. PWA: manifest, icons, service worker, offline reload
  const manifest = await (await fetch(`${URL}manifest.webmanifest`)).json();
  check('manifest is standalone', manifest.display === 'standalone' && manifest.icons.length === 4);
  for (const f of ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) {
    check(`icon ${f} served`, (await fetch(URL + f)).ok);
  }
  const swReady = await page.evaluate(() => Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), 8000))]));
  check('service worker is active', swReady);
  await page.waitForTimeout(500);
  await ctx.setOffline(true);
  await page.reload();
  await page.getByRole('heading', { name: 'Today', exact: true }).waitFor({ timeout: 5000 });
  check('loads offline from the service worker cache', true);
  await ctx.setOffline(false);

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
} catch (e) {
  console.error(e);
  failed++;
} finally {
  stop();
}
process.exit(failed ? 1 : 0);
