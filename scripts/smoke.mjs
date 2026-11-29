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

  // 1. Today, first run
  await page.goto(URL);
  await page.getByRole('heading', { name: 'Today' }).waitFor();
  check('Today renders with Start visible', await page.getByRole('button', { name: 'Start', exact: true }).isVisible());
  const startBox = await page.getByRole('button', { name: 'Start', exact: true }).boundingBox();
  const tabBox = await page.getByRole('tablist').boundingBox();
  check('Start is above the tab bar', !!startBox && !!tabBox && startBox.y + startBox.height <= tabBox.y, JSON.stringify({ startBottom: startBox && startBox.y + startBox.height, tabTop: tabBox && tabBox.y }));
  await page.screenshot({ path: `${outDir}/01-today.png` });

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
