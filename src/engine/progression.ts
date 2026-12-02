import { diffDays } from './dates';
import { countsAsSession, sortedLogs, type LoggedExercise, type SessionLog } from './log';
import { ISOMETRIC_IDS, neighborFor } from './equipment';
import { exerciseById } from './program';
import type { ProgressState } from './session';
import type { Rating, Settings } from './types';

export type Exposure = 'top' | 'miss' | 'ok';

/** Sessions that can feed progression: finished, strength, not a lighter week, at the prescribed weight. */
/** Per-exercise rules (ladders, hold times) also run for bodyweight sessions done while travelling. */
function isEligibleForExerciseRules(s: SessionLog): boolean {
  return s.kind === 'strength' && s.completed && !s.isDeload && !s.weightOverridden && !s.bonus;
}

export function isEligibleForProgression(s: SessionLog): boolean {
  // Sessions done without dumbbells (bodyweight substitutes) never count toward dumbbell progression.
  return s.kind === 'strength' && s.completed && !s.isDeload && !s.weightOverridden && !s.bonus && s.equipment?.dumbbells !== false;
}

export function classifyExposure(ex: LoggedExercise, sessionRating: Rating | null): Exposure | null {
  const done = ex.sets.filter((s) => !s.skipped && (s.reps !== undefined || s.seconds !== undefined));
  if (!done.length) return null;
  const rating = ex.rating ?? sessionRating;
  if (rating === 'too_hard') return 'miss';
  if (ex.type === 'reps') {
    if (done.some((s) => (s.reps ?? 0) < ex.targetMin)) return 'miss';
    return done.every((s) => (s.reps ?? 0) >= ex.targetMax) ? 'top' : 'ok';
  }
  if (done.some((s) => (s.seconds ?? 0) < ex.targetMin)) return 'miss';
  return done.every((s) => (s.seconds ?? 0) >= ex.targetSec) ? 'top' : 'ok';
}

export interface WeightDecision {
  action: 'increase' | 'decrease' | 'hold';
  fromKg: number;
  toKg: number;
  reason: 'calibration' | 'steady' | 'fast_track' | 'struggling' | 'none';
  sessionsAtWeight: number;
}

interface SessionView { log: SessionLog; anchor: Exposure[]; all: Exposure[] }
const view = (log: SessionLog): SessionView => {
  const anchor: Exposure[] = [];
  const all: Exposure[] = [];
  for (const ex of log.exercises) {
    const e = classifyExposure(ex, log.rating);
    if (!e) continue;
    all.push(e);
    if (ex.anchor) anchor.push(e);
  }
  return { log, anchor, all };
};
const share = (xs: Exposure[], kind: Exposure) => (xs.length ? xs.filter((x) => x === kind).length / xs.length : 0);

/**
 * Global weight decision (PROGRAM_SPEC 6.3). Evaluated over the last 4 eligible sessions at the
 * current weight. A lower "today only" weight is never eligible, so it can't make anyone "ready".
 */
export function evaluateWeight(logs: SessionLog[], settings: Settings): WeightDecision {
  const W = settings.currentWeightKg;
  const hold = (n = 0): WeightDecision => ({ action: 'hold', fromKg: W, toKg: W, reason: 'none', sessionsAtWeight: n });
  const eligible = sortedLogs(logs).filter(isEligibleForProgression);
  if (!eligible.length) return hold();

  // tail of consecutive eligible sessions done at the current weight
  let start = eligible.length;
  while (start > 0 && eligible[start - 1].weightKg === W) start--;
  const tail = eligible.slice(start);
  if (!tail.length) return hold();
  const n = tail.length;
  const views = tail.map(view);
  const window = views.slice(-4);
  const last = views[views.length - 1];
  const last2 = views.slice(-2);
  const firstEver = sortedLogs(logs).filter(isEligibleForProgression)[0];
  const programDay = diffDays(last.log.date, firstEver.date) + 1;
  const daysAtW = diffDays(last.log.date, views[0].log.date);
  const windowAnchor = window.flatMap((v) => v.anchor);

  const inc = (reason: WeightDecision['reason']): WeightDecision => {
    const max = settings.maxWeightKg;
    if (max !== null && W >= max) return hold(n); // "atMaxWeight": anchors progress by swapping instead
    const to = max !== null ? Math.min(W + settings.incrementKg, max) : W + settings.incrementKg;
    return { action: 'increase', fromKg: W, toKg: Math.round(to * 1000) / 1000, reason, sessionsAtWeight: n };
  };

  if (programDay <= 14 && last.anchor.length > 0 && last.anchor.every((e) => e === 'top') && last.log.rating === 'too_easy') {
    return inc('calibration');
  }
  if (
    n >= 3 && daysAtW >= 7 && windowAnchor.length > 0 && share(windowAnchor, 'top') >= 2 / 3 &&
    !last2.some((v) => v.anchor.includes('miss')) && last.log.rating !== 'too_hard'
  ) return inc('steady');
  if (n >= 3 && last2.every((v) => v.log.rating === 'too_easy') && !window.some((v) => v.all.includes('miss'))) return inc('fast_track');

  // First session after an increase doesn't count toward a decrease.
  const idx = eligible.indexOf(tail[0]);
  const afterIncrease = idx > 0 && (eligible[idx - 1].weightKg ?? 0) < W;
  const dviews = afterIncrease ? views.slice(1) : views;
  const last3 = dviews.slice(-3);
  const l3Anchor = last3.flatMap((v) => v.anchor);
  const dwin = dviews.slice(-4);
  const dwinAnchor = dwin.flatMap((v) => v.anchor);
  const struggling =
    (last3.filter((v) => v.log.rating === 'too_hard').length >= 2 && l3Anchor.length > 0 && share(l3Anchor, 'miss') >= 0.5) ||
    (dwin.length >= 3 && dwinAnchor.length > 0 && share(dwinAnchor, 'miss') >= 0.5);
  if (struggling) {
    const to = Math.max(settings.incrementKg, Math.round((W - settings.incrementKg) * 1000) / 1000);
    if (to < W) return { action: 'decrease', fromKg: W, toKg: to, reason: 'struggling', sessionsAtWeight: n };
  }
  return hold(n);
}

// ---------------- per-exercise rules (applied when a session is saved) ----------------

export interface ProgressChange { exerciseId: string; text: string }

function swapTo(next: ProgressState, ex: LoggedExercise, targetId: string | null, direction: 'up' | 'down', changes: ProgressChange[]): boolean {
  if (!targetId) return false;
  const def = exerciseById[ex.exerciseId];
  if (def.ladder) next.ladders[def.ladder] = targetId;
  else next.swaps[ex.exerciseId] = targetId;
  next.counters[ex.exerciseId] = { top: 0, miss: 0 };
  next.counters[targetId] = { top: 0, miss: 0 };
  changes.push({ exerciseId: ex.exerciseId, text: `${direction === 'up' ? 'Harder' : 'Easier'}: ${def.name} -> ${exerciseById[targetId].name}` });
  return true;
}

/** Update ladders, offsets, time targets and swaps from one saved session. Pure: returns a new state. */
export function applySessionToProgress(progress: ProgressState, log: SessionLog): { progress: ProgressState; changes: ProgressChange[] } {
  const next: ProgressState = JSON.parse(JSON.stringify(progress));
  const changes: ProgressChange[] = [];
  const eq = log.equipment ?? { dumbbells: true, bike: true };
  const allKit = eq.dumbbells && eq.bike;
  const nb = (id: string, dir: 'harder' | 'easier') => (allKit ? exerciseById[id][dir === 'harder' ? 'harderId' : 'easierId'] : neighborFor(id, dir, eq));
  if (!isEligibleForExerciseRules(log)) return { progress: next, changes };

  for (const ex of log.exercises) {
    const exposure = classifyExposure(ex, log.rating);
    if (!exposure) continue;
    if (log.equipment?.dumbbells === false && ex.usesWeight) continue;
    if (ISOMETRIC_IDS.has(ex.exerciseId)) continue; // isometrics hold their target; effort follows the session RIR
    const def = exerciseById[ex.exerciseId];
    const c = (next.counters[ex.exerciseId] ??= { top: 0, miss: 0 });
    if (exposure === 'top') { c.top++; c.miss = 0; } else if (exposure === 'miss') { c.miss++; c.top = 0; } else { c.top = 0; c.miss = 0; }

    // Cap rule / at-max: 2 consecutive top exposures at the cap swap to the harder variation.
    if (ex.usesWeight && ex.capped) {
      if (c.top >= 2 && swapTo(next, ex, nb(ex.exerciseId, 'harder'), 'up', changes)) continue;
      continue;
    }
    if (ex.usesWeight) {
      if (def.anchor) continue; // anchors move only with the global weight
      if (c.top >= 3) {
        const off = next.offsets[ex.exerciseId] ?? 0;
        if (off < 2) { next.offsets[ex.exerciseId] = off + 1; c.top = 0; changes.push({ exerciseId: ex.exerciseId, text: `${def.name}: a bit heavier next time` }); }
        else swapTo(next, ex, nb(ex.exerciseId, 'harder'), 'up', changes);
      } else if (c.miss >= 2) {
        const off = next.offsets[ex.exerciseId] ?? 0;
        if (off > -2) { next.offsets[ex.exerciseId] = off - 1; c.miss = 0; changes.push({ exerciseId: ex.exerciseId, text: `${def.name}: a bit lighter next time` }); }
        else swapTo(next, ex, nb(ex.exerciseId, 'easier'), 'down', changes);
      }
      continue;
    }
    // bodyweight / timed
    if (ex.type === 'time') {
      const min = def.durationSec!.min;
      const max = def.durationSec!.max;
      const cur = next.timeTargets[ex.exerciseId] ?? min;
      if (exposure === 'top') {
        if (cur < max) { next.timeTargets[ex.exerciseId] = Math.min(max, cur + 5); c.top = 0; }
        else if (c.top >= 2) swapTo(next, ex, nb(ex.exerciseId, 'harder'), 'up', changes);
      } else if (exposure === 'miss') {
        next.timeTargets[ex.exerciseId] = Math.max(min, cur - 5);
        if (c.miss >= 2) swapTo(next, ex, nb(ex.exerciseId, 'easier'), 'down', changes);
      }
    } else if (exposure === 'top' && c.top >= 2) {
      swapTo(next, ex, nb(ex.exerciseId, 'harder'), 'up', changes);
    } else if (exposure === 'miss' && c.miss >= 2) {
      swapTo(next, ex, nb(ex.exerciseId, 'easier'), 'down', changes);
    }
  }
  return { progress: next, changes };
}

/** Recommendation after a long break (PROGRAM_SPEC 6.6). Returns the weight to suggest, or null. */
export function returnAfterBreak(gapDays: number, settings: Settings): { toKg: number; restartFoundation: boolean } | null {
  const inc = settings.incrementKg;
  if (gapDays >= 42) {
    const to = Math.max(settings.startWeightKg, settings.currentWeightKg - 2 * inc, inc);
    return to < settings.currentWeightKg ? { toKg: to, restartFoundation: true } : null;
  }
  if (gapDays >= 14) {
    const to = Math.max(settings.currentWeightKg - inc, inc);
    return to < settings.currentWeightKg ? { toKg: to, restartFoundation: false } : null;
  }
  return null;
}

export function lastCountedDate(logs: SessionLog[]): string | null {
  const c = sortedLogs(logs).filter(countsAsSession);
  return c.length ? c[c.length - 1].date : null;
}
