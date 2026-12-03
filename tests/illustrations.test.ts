import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { exerciseById } from '../src/engine/program';
import { resolveIllustration } from '../src/lib/illustrations';
import shipped from '../src/data/illustrations.json';

const d = { ids: ['db_floor_press', 'pushup', 'db_bent_over_row', 'db_curl', 'bike'], aliases: shipped.aliases };

describe('illustration resolution', () => {
  it('resolves exact ids and shared-image aliases', () => {
    expect(resolveIllustration('db_floor_press', d)).toBe('db_floor_press');
    expect(resolveIllustration('db_floor_press_paused', d)).toBe('db_floor_press');
    expect(resolveIllustration('pushup_tempo', d)).toBe('pushup');
    expect(resolveIllustration('db_bent_over_row_paused', d)).toBe('db_bent_over_row');
    expect(resolveIllustration('db_curl_slow', d)).toBe('db_curl');
    for (const b of ['bike_easy', 'bike_zone2', 'bike_hard_interval', 'bike_sprint']) expect(resolveIllustration(b, d)).toBe('bike');
  });
  it('returns null when nothing is approved, including for aliases of unpublished images', () => {
    expect(resolveIllustration('db_lateral_raise', d)).toBeNull();
    expect(resolveIllustration('db_floor_press_paused', { ...d, ids: [] })).toBeNull();
    expect(resolveIllustration('nope', d)).toBeNull();
  });
  it('alias keys and targets are real exercises (or the shared bike image)', () => {
    for (const [k, v] of Object.entries(shipped.aliases)) {
      expect(exerciseById[k], k).toBeDefined();
      expect(exerciseById[v] ?? v === 'bike', v).toBeTruthy();
    }
  });
});

describe('published illustrations', () => {
  const approved: string[] = JSON.parse(readFileSync(join(process.cwd(), 'design/illustrations/approved.json'), 'utf8'));
  it('only approved ids are listed in the manifest', () => {
    for (const id of shipped.ids) expect(approved, id).toContain(id);
  });
  it('only approved images are in public/exercises', () => {
    const dir = join(process.cwd(), 'public/exercises');
    const files = existsSync(dir) ? readdirSync(dir) : [];
    for (const f of files) expect(approved, f).toContain(f.replace(/\.webp$/, ''));
    for (const id of shipped.ids) expect(files).toContain(`${id}.webp`);
  });
});

describe('shared images for tempo and cardio variants', () => {
  it('bw_squat_tempo and bw_squat_1_5 share the bodyweight squat; fast_high_knees waits for march_in_place', () => {
    expect(resolveIllustration('bw_squat_tempo', shipped)).toBe('bw_squat');
    expect(resolveIllustration('bw_squat_1_5', shipped)).toBe('bw_squat');
    expect(shipped.aliases.fast_high_knees).toBe('march_in_place');
    expect(resolveIllustration('fast_high_knees', shipped)).toBe(shipped.ids.includes('march_in_place') ? 'march_in_place' : null);
    expect(resolveIllustration('fast_high_knees', { ...shipped, ids: [...shipped.ids, 'march_in_place'] })).toBe('march_in_place');
  });
});
