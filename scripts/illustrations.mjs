// Publishes physio-approved exercise illustrations.
// design/illustrations/<id>.jpg (1024x1024) -> public/exercises/<id>.webp (640x640, quality ~80)
// Only ids listed in design/illustrations/approved.json are published. Also writes src/data/illustrations.json.
// Usage: npm run illustrations   (needs ImageMagick `convert`)
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'design/illustrations');
const outDir = join(root, 'public/exercises');

/** Exercises that share another exercise's image. */
export const ALIASES = {
  db_floor_press_paused: 'db_floor_press',
  pushup_tempo: 'pushup',
  db_bent_over_row_paused: 'db_bent_over_row',
  db_curl_slow: 'db_curl',
  bike_easy: 'bike',
  bike_zone2: 'bike',
  bike_hard_interval: 'bike',
  bike_sprint: 'bike',
  bw_squat_tempo: 'bw_squat',
  bw_squat_1_5: 'bw_squat',
  fast_high_knees: 'march_in_place',
};

const approved = existsSync(join(srcDir, 'approved.json')) ? JSON.parse(readFileSync(join(srcDir, 'approved.json'), 'utf8')) : [];
if (!Array.isArray(approved) || approved.some((x) => typeof x !== 'string')) throw new Error('approved.json must be an array of exercise ids');

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
const ids = [];
for (const id of [...new Set(approved)].sort()) {
  const src = join(srcDir, `${id}.jpg`);
  if (!existsSync(src)) { console.warn(`skip ${id}: no ${id}.jpg in design/illustrations`); continue; }
  const dest = join(outDir, `${id}.webp`);
  execFileSync('convert', [src, '-resize', '640x640', '-strip', '-quality', '80', '-define', 'webp:method=6', dest]);
  const kb = statSync(dest).size / 1024;
  console.log(`${id}: ${kb.toFixed(1)} KB${kb > 40 ? '  (over the 40 KB target)' : ''}`);
  ids.push(id);
}
mkdirSync(join(root, 'src/data'), { recursive: true });
writeFileSync(join(root, 'src/data/illustrations.json'), JSON.stringify({ ids, aliases: ALIASES }, null, 2) + '\n');
console.log(`${ids.length} illustration(s) published of ${readdirSync(srcDir).filter((f) => f.endsWith('.jpg')).length} source file(s)`);
