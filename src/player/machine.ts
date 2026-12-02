import { dayKey } from '../engine/dates';
import type { LoggedExercise, LoggedSet, SessionLog } from '../engine/log';
import { exerciseById } from '../engine/program';
import { stepPlannedSec, totalWorkUnits, weightForExercise, type GeneratedSession, type PlannedExercise, type Step } from '../engine/session';
import type { Rating } from '../engine/types';

/**
 * Pure workout-player state machine. Every timer is timestamp based (startAt + durMs), so the
 * state stays correct after the phone locks or the app is backgrounded: `settle(state, now)`
 * fast-forwards through anything that elapsed while away.
 */
export interface SetEntry { reps?: number; seconds?: number; skipped?: boolean }
export interface Timer { startAt: number; durMs: number }

export interface PlayerState {
  v: 1;
  id: string;
  date: string;
  startedAt: number;
  session: GeneratedSession;
  bonus: boolean;
  idx: number;
  timer: Timer | null;
  paused: boolean;
  pausedAt: number | null;
  pausedMs: number;
  overrideKg: number | null;
  /** Reps logged per set last time for each exercise at the same weight (default for this session). */
  lastReps: Record<string, number[]>;
  entries: Record<number, SetEntry>;
  skippedEx: number[];
  restsUp: boolean;
  finished: boolean;
  endedEarly: boolean;
  finishedAt: number | null;
}

export const LEAD_IN_MS = 3000;
const AWAY_MS = 1500;

export function startPlayer(session: GeneratedSession, now: number, bonus = false, lastReps: Record<string, number[]> = {}): PlayerState {
  const s: PlayerState = {
    v: 1, id: `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, date: dayKey(now), startedAt: now, session, bonus,
    idx: 0, timer: null, paused: false, pausedAt: null, pausedMs: 0, overrideKg: null, lastReps, entries: {}, skippedEx: [], restsUp: false,
    finished: false, endedEarly: false, finishedAt: null,
  };
  return { ...s, timer: timerFor(session.steps[0], now) };
}

export const stepAt = (s: PlayerState, i = s.idx): Step | undefined => s.session.steps[i];
export const isTimedWork = (s: PlayerState, i = s.idx): boolean => {
  const st = stepAt(s, i);
  return !!st && st.type === 'work' && s.session.exercises[st.ex].type === 'time';
};
export const exerciseFor = (s: PlayerState, i = s.idx): PlannedExercise | null => {
  const st = stepAt(s, i);
  return st && st.type === 'work' ? s.session.exercises[st.ex] : null;
};

export interface Phase { label: string; sec: number }
/** Phases of a timed main exercise (two sides when per-side). */
export function phasesOf(ex: PlannedExercise): Phase[] {
  return ex.perSide ? [{ label: 'Side 1', sec: ex.targetSec }, { label: 'Side 2', sec: ex.targetSec }] : [{ label: 'Hold', sec: ex.targetSec }];
}

function timerFor(step: Step | undefined, at: number): Timer | null {
  if (!step) return null;
  if (step.type === 'getready' || step.type === 'rest' || step.type === 'timed') return { startAt: at, durMs: step.sec * 1000 };
  return null; // work steps wait for the user
}

function advance(s: PlayerState, at: number, now: number): PlayerState {
  const prev = stepAt(s);
  let i = s.idx + 1;
  const entries = { ...s.entries };
  const steps = s.session.steps;
  // Skipped exercises: record skipped sets and hop over their work steps (and the rest leading out of them).
  const cur = steps[s.idx];
  let hopped = !!cur && cur.type === 'work' && s.skippedEx.includes(cur.ex);
  for (;;) {
    const st = steps[i];
    if (st && st.type === 'rest' && hopped) { i++; hopped = false; continue; }
    if (st && st.type === 'work' && s.skippedEx.includes(st.ex)) { entries[i] = { skipped: true }; i++; hopped = true; continue; }
    break;
  }
  if (i >= steps.length) {
    return { ...s, entries, idx: steps.length, timer: null, finished: true, finishedAt: at, restsUp: false };
  }
  const step = steps[i];
  return {
    ...s, entries, idx: i, timer: timerFor(step, at),
    restsUp: step.type === 'work' && prev?.type === 'rest' && now - at > AWAY_MS,
  };
}

/** Fast-forward through every timer that has run out by `now` (idempotent; returns the same object when nothing changed). */
export function settle(s: PlayerState, now: number): PlayerState {
  let cur = s;
  for (let guard = 0; guard < 200; guard++) {
    if (cur.finished || cur.paused || !cur.timer) return cur;
    const end = cur.timer.startAt + cur.timer.durMs;
    if (now < end) return cur;
    const st = stepAt(cur)!;
    if (st.type === 'work') {
      // timed main set ran to the end
      const ex = cur.session.exercises[st.ex];
      cur = advance({ ...cur, entries: { ...cur.entries, [cur.idx]: { seconds: phasesOf(ex).reduce((a, p) => a + p.sec, 0) / (ex.perSide ? 2 : 1) } } }, end, now);
    } else {
      cur = advance(cur, end, now);
    }
  }
  return cur;
}

/**
 * Default reps for a set: what you did last time at this weight (clamped to the range), else the bottom of
 * the range. Never the top, so an untouched logger can't earn an unearned weight increase.
 */
export function defaultReps(ex: PlannedExercise, round = 0, last: number[] | undefined = undefined): number {
  const prev = last && last.length ? (last[round] ?? last[last.length - 1]) : undefined;
  return prev === undefined ? ex.repMin : Math.min(ex.repMax, Math.max(ex.repMin, prev));
}

/** Most recent logged reps per exercise (at the same weight as prescribed) from saved sessions. */
export function lastRepsFor(session: GeneratedSession, logs: SessionLog[], weightKgFor: (ex: PlannedExercise) => number | null): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  const sorted = [...logs].sort((a, b) => b.startedAt - a.startedAt);
  for (const ex of session.exercises) {
    if (ex.type !== 'reps') continue;
    const w = weightKgFor(ex);
    for (const l of sorted) {
      const le = l.exercises.find((e) => e.exerciseId === ex.exerciseId && e.type === 'reps' && (e.weightKg ?? null) === (w ?? null));
      const reps = le?.sets.filter((x) => !x.skipped && x.reps !== undefined).map((x) => x.reps as number);
      if (reps && reps.length) { out[ex.exerciseId] = reps; break; }
    }
  }
  return out;
}

/** "Done set" on a reps exercise: logs the target reps (editable during rest) and starts the next step. */
export function doneSet(s: PlayerState, now: number, reps?: number): PlayerState {
  const st = stepAt(s);
  if (!st || st.type !== 'work' || s.finished) return s;
  const ex = s.session.exercises[st.ex];
  return advance({ ...s, entries: { ...s.entries, [s.idx]: { reps: reps ?? defaultReps(ex, st.round, s.lastReps[ex.exerciseId]) } } }, now, now);
}

/** Start a timed main set: 3-2-1 lead-in, then the hold. */
export function startTimed(s: PlayerState, now: number): PlayerState {
  const st = stepAt(s);
  if (!st || st.type !== 'work' || s.timer) return s;
  const ex = s.session.exercises[st.ex];
  const total = phasesOf(ex).reduce((a, p) => a + p.sec, 0) * 1000;
  return { ...s, timer: { startAt: now + LEAD_IN_MS, durMs: total } };
}

/** Finish a running timed set early, logging the time actually held. */
export function doneEarly(s: PlayerState, now: number): PlayerState {
  const st = stepAt(s);
  if (!st || st.type !== 'work' || !s.timer) return s;
  const ex = s.session.exercises[st.ex];
  const elapsed = Math.max(0, Math.min(s.timer.durMs, now - s.timer.startAt)) / 1000;
  const perSideDiv = ex.perSide ? 2 : 1;
  return advance({ ...s, entries: { ...s.entries, [s.idx]: { seconds: Math.round(elapsed / perSideDiv) } } }, now, now);
}

/** Skip the current timed/rest/get-ready step ("Start now", "Skip rest"). */
export function skipStep(s: PlayerState, now: number): PlayerState {
  const st = stepAt(s);
  if (!st || s.finished || st.type === 'work') return s;
  return advance(s, now, now);
}

export function adjustRest(s: PlayerState, deltaSec: number, now: number): PlayerState {
  const st = stepAt(s);
  if (!st || st.type !== 'rest' || !s.timer) return s;
  const durMs = Math.max(0, s.timer.durMs + deltaSec * 1000);
  const next = { ...s, timer: { ...s.timer, durMs } };
  return settle(next, now);
}

/** Edit the reps logged for a work step (rest-screen logger / completion screen). */
export function setReps(s: PlayerState, stepIdx: number, reps: number): PlayerState {
  const cur = s.entries[stepIdx];
  if (!cur || cur.skipped) return s;
  return { ...s, entries: { ...s.entries, [stepIdx]: { ...cur, reps: Math.max(0, reps) } } };
}

export function pause(s: PlayerState, now: number): PlayerState {
  if (s.paused || s.finished) return s;
  return { ...s, paused: true, pausedAt: now };
}
export function resume(s: PlayerState, now: number): PlayerState {
  if (!s.paused || s.pausedAt === null) return s;
  const gap = now - s.pausedAt;
  return { ...s, paused: false, pausedAt: null, pausedMs: s.pausedMs + gap, timer: s.timer ? { ...s.timer, startAt: s.timer.startAt + gap } : null };
}

export function previousWorkIdx(s: PlayerState): number | null {
  for (let i = s.idx - 1; i >= 0; i--) {
    const st = stepAt(s, i);
    if (st?.type === 'work' && !s.skippedEx.includes(st.ex)) return i;
  }
  return null;
}
/** Back: redo the previous set (or the previous exercise's last set). */
export function back(s: PlayerState, now: number): PlayerState {
  const j = previousWorkIdx(s);
  if (j === null) return s;
  const entries = { ...s.entries };
  delete entries[j];
  return { ...s, idx: j, entries, timer: null, restsUp: false, finished: false, finishedAt: null, paused: s.paused, pausedAt: s.paused ? now : null };
}

/** Skip the remainder of the current exercise; unlogged sets are marked skipped. */
export function skipExercise(s: PlayerState, now: number): PlayerState {
  const st = stepAt(s);
  if (!st || s.finished) return s;
  if (st.type !== 'work') return skipStep(s, now);
  const skippedEx = s.skippedEx.includes(st.ex) ? s.skippedEx : [...s.skippedEx, st.ex];
  return advance({ ...s, skippedEx, entries: { ...s.entries, [s.idx]: { skipped: true } } }, now, now);
}

/** Restart the current exercise (timed: back to ready; rest/other: redo the last set). */
export function restartExercise(s: PlayerState, now: number): PlayerState {
  const st = stepAt(s);
  if (!st || s.finished) return s;
  if (st.type === 'work') {
    const entries = { ...s.entries };
    delete entries[s.idx];
    return { ...s, entries, timer: null, restsUp: false };
  }
  if (st.type === 'rest') return back(s, now);
  return { ...s, timer: timerFor(st, now), pausedAt: s.paused ? now : null };
}

export function endEarly(s: PlayerState, now: number): PlayerState {
  if (s.finished) return s;
  const pausedMs = s.paused && s.pausedAt !== null ? s.pausedMs + (now - s.pausedAt) : s.pausedMs;
  return { ...s, paused: false, pausedAt: null, pausedMs, timer: null, finished: true, endedEarly: true, finishedAt: now };
}

export function setOverride(s: PlayerState, kg: number | null): PlayerState {
  return { ...s, overrideKg: kg };
}

// ---------- derived values ----------
export function elapsedMs(s: PlayerState, now: number): number {
  const end = s.finishedAt ?? (s.paused && s.pausedAt !== null ? s.pausedAt : now);
  return Math.max(0, end - s.startedAt - s.pausedMs);
}

/** Seconds remaining on the current timer (0 when none). Frozen while paused. */
export function timerRemainingMs(s: PlayerState, now: number): number {
  if (!s.timer) return 0;
  const at = s.paused && s.pausedAt !== null ? s.pausedAt : now;
  return Math.max(0, s.timer.startAt + s.timer.durMs - at);
}
/** Lead-in (3-2-1) milliseconds left for a timed main set, 0 when counting or not started. */
export function leadInRemainingMs(s: PlayerState, now: number): number {
  if (!s.timer) return 0;
  const at = s.paused && s.pausedAt !== null ? s.pausedAt : now;
  return Math.max(0, s.timer.startAt - at);
}

/** Estimated planned time left in the whole session, in seconds. */
export function timeLeftSec(s: PlayerState, now: number): number {
  if (s.finished) return 0;
  const st = stepAt(s);
  let sum = 0;
  if (st) sum += s.timer ? timerRemainingMs(s, now) / 1000 : stepPlannedSec(st, s.session);
  for (let i = s.idx + 1; i < s.session.steps.length; i++) {
    const x = s.session.steps[i];
    if (x.type === 'work' && s.skippedEx.includes(x.ex)) continue;
    sum += stepPlannedSec(x, s.session);
  }
  return sum;
}

export function unitsOf(s: PlayerState): { done: number; total: number; label: string } {
  const sess = s.session;
  const total = totalWorkUnits(sess);
  if (sess.kind === 'strength') {
    const done = Object.values(s.entries).filter((e) => !e.skipped).length;
    return { done, total, label: 'sets' };
  }
  const timedBefore = sess.steps.slice(0, s.finished && !s.endedEarly ? sess.steps.length : s.idx).filter((x) => x.type === 'timed').length;
  return { done: timedBefore, total, label: 'parts' };
}

export function weightFor(s: PlayerState, ex: PlannedExercise): number | null {
  const base = s.overrideKg ?? s.session.weightCtx.baseKg;
  return weightForExercise(ex, s.session.weightCtx, base).kg;
}

/** Build the persisted log entry from a (finished) player state. */
export function buildLog(s: PlayerState, rating: Rating | null, exerciseRatings: Record<number, Rating | null> = {}): SessionLog {
  const sess = s.session;
  const u = unitsOf(s);
  const end = s.finishedAt ?? s.startedAt;
  const exercises: LoggedExercise[] = sess.exercises.map((ex, exIdx) => {
    const sets: LoggedSet[] = [];
    sess.steps.forEach((st, i) => {
      if (st.type !== 'work' || st.ex !== exIdx) return;
      const e = s.entries[i];
      if (e) sets.push(e.skipped ? { skipped: true } : e.seconds !== undefined ? { seconds: e.seconds } : { reps: e.reps ?? 0 });
    });
    const w = weightFor(s, ex);
    const def = exerciseById[ex.exerciseId];
    return {
      exerciseId: ex.exerciseId, name: ex.name, anchor: ex.anchor, type: ex.type,
      targetMin: ex.type === 'time' ? def.durationSec!.min : ex.repMin, targetMax: ex.type === 'time' ? def.durationSec!.max : ex.repMax,
      targetSec: ex.targetSec, usesWeight: ex.usesWeight, weightKg: w, capped: ex.capped && s.overrideKg === null,
      plannedSets: ex.rounds, sets, rating: exerciseRatings[exIdx] ?? null,
    };
  }).filter((e) => e.sets.length > 0);
  return {
    id: s.id, date: s.date, startedAt: s.startedAt, endedAt: end, durationSec: Math.round(elapsedMs(s, end) / 1000),
    templateId: sess.templateId, name: sess.name, kind: sess.kind, lengthMin: sess.lengthMin, week: sess.week, blockIndex: sess.blockIndex,
    isDeload: sess.isDeload, weightKg: sess.weightCtx.baseKg, weightOverridden: s.overrideKg !== null && s.overrideKg !== sess.weightCtx.baseKg,
    completed: s.finished && !s.endedEarly, unitsDone: u.done, unitsTotal: u.total, unitLabel: u.label, bonus: s.bonus, rating, ...(sess.equipment ? { equipment: sess.equipment } : {}), exercises,
  };
}

export function validatePlayerState(raw: unknown): PlayerState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Partial<PlayerState>;
  if (r.v !== 1 || typeof r.id !== 'string' || typeof r.startedAt !== 'number' || typeof r.idx !== 'number') return null;
  if (!r.session || !Array.isArray(r.session.steps) || !Array.isArray(r.session.exercises) || typeof r.date !== 'string') return null;
  if (!r.entries || typeof r.entries !== 'object' || !Array.isArray(r.skippedEx)) return null;
  const steps = r.session.steps;
  for (const st of steps) {
    if (!st || typeof st !== 'object') return null;
    if (st.type === 'work' && !r.session.exercises[st.ex]) return null;
  }
  return { ...r, lastReps: r.lastReps ?? {} } as PlayerState;
}
