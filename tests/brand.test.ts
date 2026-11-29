import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Checks dist/ when it has been built, otherwise public/ (which the build copies into dist/ unchanged).
const root = process.cwd();
const outDir = existsSync(join(root, 'dist/index.html')) ? 'dist' : 'public';
const html = readFileSync(join(root, outDir === 'dist' ? 'dist/index.html' : 'index.html'), 'utf8');
const manifest = JSON.parse(readFileSync(join(root, outDir, 'manifest.webmanifest'), 'utf8'));
const exists = (rel: string) => existsSync(join(root, outDir, rel.replace(/^\.\//, '')));

describe('brand assets', () => {
  it('every manifest icon exists', () => {
    expect(manifest.icons.length).toBe(4);
    for (const i of manifest.icons) expect(exists(i.src), i.src).toBe(true);
    expect(manifest.icons.filter((i: { purpose: string }) => i.purpose === 'maskable')).toHaveLength(2);
  });
  it('every icon and apple-touch-startup-image referenced in index.html exists', () => {
    const hrefs = [...html.matchAll(/<link[^>]+href="([^"]+)"/g)].map((m) => m[1]).filter((h) => !h.startsWith('http') && !h.startsWith('/src'));
    const startup = [...html.matchAll(/rel="apple-touch-startup-image" href="([^"]+)"/g)].map((m) => m[1]);
    expect(startup).toHaveLength(11);
    for (const h of hrefs) expect(exists(h), h).toBe(true);
    for (const s of startup) expect(s).toMatch(/launch-\d+x\d+\.png$/);
  });
  it('launch image sizes match their media queries', () => {
    for (const m of html.matchAll(/href="\.\/splash\/launch-(\d+)x(\d+)\.png" media="\(device-width: (\d+)px\) and \(device-height: (\d+)px\) and \(-webkit-device-pixel-ratio: (\d)\)/g)) {
      const [, pw, ph, w, h, r] = m.map(Number);
      expect([pw, ph]).toEqual([w * r, h * r]);
    }
  });
  it('uses the brand colours for manifest and per-mode theme-color', () => {
    expect(manifest.theme_color).toBe('#000000');
    expect(manifest.background_color).toBe('#000000');
    expect(html).toMatch(/media="\(prefers-color-scheme: light\)" content="#F2F2F7"/);
    expect(html).toMatch(/media="\(prefers-color-scheme: dark\)" content="#000000"/);
  });
  it('retired Ember orange is gone', () => {
    for (const f of ['src/index.css', 'src/screens/Settings.tsx', 'public/manifest.webmanifest', 'public/favicon.svg', 'public/icon.svg', 'index.html']) {
      expect(readFileSync(join(root, f), 'utf8'), f).not.toMatch(/C2410C|FF8A4C|B83A0A|F26A1B/i);
    }
  });
});
