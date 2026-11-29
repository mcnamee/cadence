import { describe, expect, it } from 'vitest';
import { emptyProgress, generateSession } from '../src/engine/session';
import {
  adjustRest, back, buildLog, doneEarly, doneSet, elapsedMs, endEarly, pause, previousWorkIdx, resume, setOverride, setReps, settle,
  skipExercise, skipStep, startPlayer, startTimed, stepAt, timeLeftSec, timerRemainingMs, unitsOf, validatePlayerState, type PlayerState,
} from '../src/player/machine';
import { countsAsSession } from '../src/engine/log';
import { settings, exLog, log } from './helpers';
import { defaultReps, lastRepsFor } from '../src/player/machine';
import { getExercise } from '../src/engine/program';

const T0 = new Date('2026-11-23T08:00:00').getTime();
const mk = (templateId = 'upper_a', over = {}, week = 1) =>
  startPlayer(generateSession(templateId, { settings: settings(over), progress: emptyProgress(), week }), T0);

/** Drive the whole session by tapping through, returning the final state. */
function runAll(s: PlayerState, t = T0): PlayerState {
  let now = t;
  for (let i = 0; i < 500 && !s.finished; i++) {
    const st = stepAt(s)!;
    if (st.type === 'work') {
      if (s.session.exercises[st.ex].type === 'time') { s = startTimed(s, now); now += 3000 + 5000; s = doneEarly(s, now); } else s = doneSet(s, now);
    } else { now += st.sec * 1000; s = settle(s, now); }
  }
  return s;
}

describe('player state machine', () => {
  it('starts on a 5 s get-ready countdown that auto-advances into the warm-up', () => {
    let s = mk();
    expect(stepAt(s)!.type).toBe('getready');
    expect(timerRemainingMs(s, T0)).toBe(5000);
    s = settle(s, T0 + 4999);
    expect(s.idx).toBe(0);
    s = settle(s, T0 + 5000);
    expect(stepAt(s)).toMatchObject({ type: 'timed', role: 'warmup' });
    expect(s.timer!.startAt).toBe(T0 + 5000); // chained to the end of the previous step, not "now"
  });
  it('settle is idempotent and returns the same object when nothing elapsed', () => {
    const s = mk();
    expect(settle(s, T0 + 100)).toBe(s);
    const a = settle(s, T0 + 20_000);
    expect(settle(a, T0 + 20_000)).toBe(a);
  });
  it('fast-forwards after being backgrounded; rest that ended while away shows "Rest\'s up"', () => {
    let s = mk();
    s = skipStep(s, T0); // get ready
    while (stepAt(s)!.type === 'timed') s = skipStep(s, T0);
    expect(stepAt(s)!.type).toBe('work');
    s = doneSet(s, T0 + 1000);
    expect(stepAt(s)!.type).toBe('rest');
    const away = settle(s, T0 + 1000 + 60_000);
    expect(stepAt(away)!.type).toBe('work');
    expect(away.restsUp).toBe(true);
    expect(away.timer).toBeNull(); // never auto-starts a set while away
    const onTime = settle(s, T0 + 1000 + 10_000 + 100);
    expect(onTime.restsUp).toBe(false);
  });
  it('timestamps keep timers right across pause and resume', () => {
    let s = mk();
    s = pause(s, T0 + 2000);
    expect(timerRemainingMs(s, T0 + 50_000)).toBe(3000);
    expect(settle(s, T0 + 50_000)).toBe(s); // frozen while paused
    s = resume(s, T0 + 12_000);
    expect(timerRemainingMs(s, T0 + 12_000)).toBe(3000);
    expect(s.pausedMs).toBe(10_000);
    expect(elapsedMs(s, T0 + 12_000)).toBe(2000);
  });
  it('rest can be shortened and lengthened by 15 s', () => {
    let s = mk();
    s = skipStep(s, T0);
    while (stepAt(s)!.type === 'timed') s = skipStep(s, T0);
    s = doneSet(s, T0);
    s = adjustRest(s, 15, T0);
    expect(timerRemainingMs(s, T0)).toBe(25_000);
    s = adjustRest(s, -15, T0);
    expect(timerRemainingMs(s, T0)).toBe(10_000);
    s = adjustRest(s, -15, T0 + 1000);
    expect(stepAt(s)!.type).toBe('work'); // shortened to nothing: moves on
  });
  it('logs the bottom of the range by default and lets them be edited during rest', () => {
    let s = mk();
    s = skipStep(s, T0);
    while (stepAt(s)!.type === 'timed') s = skipStep(s, T0);
    const workIdx = s.idx;
    s = doneSet(s, T0);
    expect(s.entries[workIdx].reps).toBe(8); // bottom of 8-15, never the top
    s = setReps(s, workIdx, 11);
    expect(s.entries[workIdx].reps).toBe(11);
  });
  it('a full 10-min strength session completes, logs 9 sets and stays within the time budget', () => {
    const s = runAll(mk());
    expect(s.finished).toBe(true);
    expect(s.endedEarly).toBe(false);
    const u = unitsOf(s);
    expect(u).toEqual({ done: 9, total: 9, label: 'sets' });
    const log = buildLog(s, 'just_right');
    expect(log.completed).toBe(true);
    expect(log.exercises).toHaveLength(3);
    expect(log.exercises.every((e) => e.sets.length === 3)).toBe(true);
    expect(log.exercises[0]).toMatchObject({ exerciseId: 'db_floor_press', anchor: true, weightKg: 10, targetMin: 8, targetMax: 15 });
    expect(log.weightKg).toBe(10);
    expect(log.weightOverridden).toBe(false);
    expect(countsAsSession(log)).toBe(true);
    expect(log.rating).toBe('just_right');
  });
  it('time left counts down the plan', () => {
    const s = mk();
    expect(Math.round(timeLeftSec(s, T0))).toBe(s.session.totalSec + 5);
  });
  it('skip exercise marks its remaining sets skipped and hops them', () => {
    let s = mk();
    s = skipStep(s, T0);
    while (stepAt(s)!.type === 'timed') s = skipStep(s, T0);
    s = skipExercise(s, T0); // skip exercise A entirely
    expect(s.skippedEx).toEqual([0]);
    const st = stepAt(s)!;
    expect(st.type === 'work' && st.ex === 1).toBe(true); // straight on to B
    const done = runAll(s);
    const log = buildLog(done, null);
    expect(log.exercises.find((e) => e.exerciseId === 'db_floor_press')!.sets.every((x) => x.skipped)).toBe(true);
    expect(unitsOf(done).done).toBe(6);
  });
  it('back returns to the previous set and clears its log', () => {
    let s = mk();
    s = skipStep(s, T0);
    while (stepAt(s)!.type === 'timed') s = skipStep(s, T0);
    expect(previousWorkIdx(s)).toBeNull();
    s = doneSet(s, T0);
    s = skipStep(s, T0); // skip the rest
    expect(previousWorkIdx(s)).not.toBeNull();
    const before = s.idx;
    s = back(s, T0);
    expect(s.idx).toBeLessThan(before);
    expect(s.entries[s.idx]).toBeUndefined();
  });
  it('ending early keeps what was logged; units reflect it and half counts as a session', () => {
    let s = mk();
    s = skipStep(s, T0);
    while (stepAt(s)!.type === 'timed') s = skipStep(s, T0);
    for (let i = 0; i < 5; i++) { s = doneSet(s, T0); if (stepAt(s)?.type === 'rest') s = skipStep(s, T0); }
    s = endEarly(s, T0 + 60_000);
    expect(s.finished && s.endedEarly).toBe(true);
    const log = buildLog(s, null);
    expect(log).toMatchObject({ completed: false, unitsDone: 5, unitsTotal: 9 });
    expect(countsAsSession(log)).toBe(true); // 5 of 9 >= half
    let t = mk();
    t = skipStep(t, T0);
    while (stepAt(t)!.type === 'timed') t = skipStep(t, T0);
    t = doneSet(t, T0);
    expect(countsAsSession(buildLog(endEarly(t, T0), null))).toBe(false);
  });
  it('today-only weight changes prescribed weights and flags the log as overridden', () => {
    let s = mk('upper_a', { currentWeightKg: 12.5 });
    s = setOverride(s, 10);
    const done = runAll(s);
    const log = buildLog(done, null);
    expect(log.weightKg).toBe(12.5);
    expect(log.weightOverridden).toBe(true);
    expect(log.exercises[0].weightKg).toBe(10);
  });
  const plankSession = () => generateSession('lower_b', { settings: settings(), progress: emptyProgress(), week: 5 }); // block 1: slot B is the plank ladder
  it('timed holds run a 3 s lead-in, then count and auto-finish logging the target', () => {
    const sess = plankSession();
    const idx = sess.exercises.findIndex((e) => e.type === 'time');
    expect(sess.exercises[idx].exerciseId).toBe('plank');
    let s = startPlayer(sess, T0);
    s = skipStep(s, T0);
    while (stepAt(s)!.type !== 'work' || (stepAt(s) as { ex: number }).ex !== idx) s = stepAt(s)!.type === 'work' ? doneSet(s, T0) : skipStep(s, T0);
    expect(s.timer).toBeNull(); // waits at "ready"
    const started = startTimed(s, T0);
    expect(started.timer!.startAt).toBe(T0 + 3000);
    expect(settle(started, T0 + 2000)).toBe(started);
    const finished = settle(started, T0 + 3000 + started.timer!.durMs);
    expect(finished.entries[s.idx].seconds).toBe(sess.exercises[idx].targetSec);
    expect(stepAt(finished)!.type).toBe('rest');
  });
  it('plank-style timed sets can end early with the time held', () => {
    const sess = plankSession();
    const idx = sess.exercises.findIndex((e) => e.type === 'time');
    let s = startPlayer(sess, T0);
    s = skipStep(s, T0);
    while (stepAt(s)!.type !== 'work' || (stepAt(s) as { ex: number }).ex !== idx) {
      s = stepAt(s)!.type === 'work' ? doneSet(s, T0) : skipStep(s, T0);
    }
    s = startTimed(s, T0);
    s = doneEarly(s, T0 + 3000 + 20_000);
    const e = Object.values(s.entries).find((x) => x.seconds !== undefined)!;
    expect(e.seconds).toBeGreaterThanOrEqual(19);
  });
  it('bike sessions auto-chain their segments and finish on time', () => {
    const s = startPlayer(generateSession('bike_intervals', { settings: settings(), progress: emptyProgress(), week: 5 }), T0);
    const end = settle(s, T0 + 5000 + 570_000);
    expect(end.finished).toBe(true);
    expect(end.finishedAt).toBe(T0 + 5000 + 570_000); // chained from timestamps, no drift
    expect(unitsOf(end).done).toBe(unitsOf(end).total);
  });
  it('validates persisted player state', () => {
    const s = mk();
    expect(validatePlayerState(JSON.parse(JSON.stringify(s)))).not.toBeNull();
    expect(validatePlayerState({ v: 1 })).toBeNull();
    expect(validatePlayerState(null)).toBeNull();
    expect(validatePlayerState({ ...s, session: { ...s.session, steps: [{ type: 'work', ex: 99, round: 0 }] } })).toBeNull();
  });
  it('rep default: last session at the same weight (clamped), else the bottom of the range, never the top', () => {
    const sess = generateSession('upper_a', { settings: settings(), progress: emptyProgress(), week: 1 });
    const press = sess.exercises[0];
    expect(defaultReps(press)).toBe(8);
    expect(defaultReps(press, 0, [11, 10, 9])).toBe(11);
    expect(defaultReps(press, 2, [11, 10, 9])).toBe(9);
    expect(defaultReps(press, 0, [30])).toBe(15);
    expect(defaultReps(press, 0, [2])).toBe(8);
    const prev = log('2026-11-20', { exercises: [exLog({ exerciseId: 'db_floor_press', anchor: true, weightKg: 10, sets: [{ reps: 12 }, { reps: 11 }, { skipped: true }] })] });
    const heavier = log('2026-11-21', { exercises: [exLog({ exerciseId: 'db_floor_press', anchor: true, weightKg: 12.5, sets: [{ reps: 9 }] })] });
    expect(lastRepsFor(sess, [prev, heavier], (e) => e.weightKg).db_floor_press).toEqual([12, 11]);
    expect(lastRepsFor(sess, [heavier], (e) => e.weightKg).db_floor_press).toBeUndefined();
    let s = startPlayer(sess, T0, false, { db_floor_press: [12, 11] });
    s = skipStep(s, T0);
    while (stepAt(s)!.type === 'timed') s = skipStep(s, T0);
    const i = s.idx;
    s = doneSet(s, T0);
    expect(s.entries[i].reps).toBe(12);
    expect(getExercise('db_floor_press').reps!.max).toBe(15);
  });
  it('a saved state from before lastReps existed loads and can complete Done set', () => {
    const raw = JSON.parse(JSON.stringify(mk())) as Record<string, unknown>;
    delete raw.lastReps;
    let s = validatePlayerState(raw)!;
    expect(s).not.toBeNull();
    s = skipStep(s, T0);
    while (stepAt(s)!.type === 'timed') s = skipStep(s, T0);
    const i = s.idx;
    expect(() => { s = doneSet(s, T0); }).not.toThrow();
    expect(s.entries[i].reps).toBe(8);
  });
});
