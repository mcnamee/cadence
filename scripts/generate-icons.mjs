// Builds public/icon.svg + favicon.svg from src/assets/brand/c-mark.svg and renders every PNG with Playwright's chromium:
// apple-touch-icon, icon-192/512 (+maskable), favicon-32, and the iOS launch images in public/splash/.
// Usage: npm run icons   (requires a resolvable `playwright`, e.g. NODE_PATH set)
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
const pathD = (svg) => svg.match(/ d="([^"]+)"/)[1];

const BLUE = '#0732D1';
const LIME = '#E1FF00';
const wordmark = read('src/assets/brand/cadence-wordmark.svg');
const cMark = read('src/assets/brand/c-mark.svg');
const vb = cMark.match(/viewBox="([\d.\s-]+)"/)[1].trim().split(/\s+/).map(Number); // x y w h
const place = (size, widthFrac, fill) => {
  const w = size * widthFrac;
  const h = (w * vb[3]) / vb[2];
  return `<svg x="${(size - w) / 2}" y="${(size - h) / 2}" width="${w}" height="${h}" viewBox="${vb.join(' ')}" fill="${fill}"><path fill-rule="evenodd" d="${pathD(cMark)}"/></svg>`;
};

// App icon: the slanted "C" mark in Lime, full bleed on Blue (lime stays legible when iOS darkens icons in dark mode). 58% width keeps the corners inside the maskable safe circle.
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" fill="${BLUE}"/>
  ${place(1024, 0.58, LIME)}
</svg>
`;
// Favicon: same mark on a rounded Blue tile.
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${64 * 0.22}" fill="${BLUE}"/>
  ${place(64, 0.62, LIME)}
</svg>
`;
writeFileSync(join(root, 'public/icon.svg'), icon);
writeFileSync(join(root, 'public/favicon.svg'), favicon);

const SPLASH = [
  [440, 956, 3], [420, 912, 3], [402, 874, 3], [430, 932, 3], [393, 852, 3], [390, 844, 3],
  [428, 926, 3], [375, 812, 3], [414, 896, 2], [414, 896, 3], [375, 667, 2],
];
mkdirSync(join(root, 'public/splash'), { recursive: true });

const browser = await chromium.launch();
const sized = (svg, size) => svg.replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `);
for (const [name, size, art] of [
  ['apple-touch-icon.png', 180, icon], ['icon-192.png', 192, icon], ['icon-512.png', 512, icon],
  ['icon-maskable-192.png', 192, icon], ['icon-maskable-512.png', 512, icon], ['favicon-32.png', 32, favicon],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<html><body style="margin:0;background:${LIME}">${sized(art, size)}</body></html>`);
  await page.screenshot({ path: join(root, 'public', name), clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
  console.log('wrote', name);
}
for (const [w, h, r] of SPLASH) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: r });
  const wm = wordmark.replace('<svg ', '<svg style="width:100%;height:auto;display:block" ');
  await page.setContent(`<html><body style="margin:0;background:#000;color:#fff;width:${w}px;height:${h}px;position:relative">
    <div style="position:absolute;left:25%;width:50%;top:46%;transform:translateY(-50%)">${wm}</div></body></html>`);
  const name = `splash/launch-${w * r}x${h * r}.png`;
  await page.screenshot({ path: join(root, 'public', name) });
  await page.close();
  console.log('wrote', name);
}
await browser.close();

// Print the <link> tags for index.html
for (const [w, h, r] of SPLASH) {
  console.log(`<link rel="apple-touch-startup-image" href="./splash/launch-${w * r}x${h * r}.png" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)" />`);
}
