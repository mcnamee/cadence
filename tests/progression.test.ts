import { describe, expect, it } from 'vitest';
import { applySessionToProgress, classifyExposure, evaluateWeight, returnAfterBreak } from '../src/engine/progression';
import { emptyProgress, type ProgressState } from '../src/engine/session';
import { expectedTimeline, nextPointAbove, recommendedAtWeek, timelineStatus } from '../src/engine/timeline';
import { program } from '../src/engine/program';
import { exLog, log, missAnchor, okAnchor, rated, settings, topAnchor } from './helpers';

describe('exposure classification', () => {
  it('top, ok and miss (reps)', () => {
    expect(classifyExposure(topAnchor(), 'just_right')).toBe('top');
    expect(classifyExposure(okAnchor(), 'just_right')).toBe('ok');
    expect(classifyExposure(missAnchor(), 'just_right')).toBe('miss');
  });
  it('too_hard turns a top exposure into a miss; per-exercise rating overrides the session', () => {
    expect(classifyExposure(topAnchor(), 'too_hard')).toBe('miss');
    expect(classifyExposure(exLog({ exerciseId: 'db_floor_press', rating: 'too_easy' }), 'too_hard')).toBe('top');
  });
  it('timed sets compare to the target seconds', () => {
    const e = exLog({ exerciseId: 'plank', type: 'time', usesWeight: false, targetMin: 20, targetMax: 40, targetSec: 30, sets: [{ seconds: 30 }, { seconds: 31 }] });
    expect(classifyExposure(e, null)).toBe('top');
    expect(classifyExposure({ ...e, sets: [{ seconds: 25 }] }, null)).toBe('ok');
    expect(classifyExposure({ ...e, sets: [{ seconds: 15 }] }, null)).toBe('miss');
  });
  it('ignores skipped sets and returns null when nothing was logged', () => {
    expect(classifyExposure(exLog({ exerciseId: 'db_floor_press', sets: [{ skipped: true }] }), null)).toBeNull();
  });
});

describe('global weight decision', () => {
  const s = settings({ currentWeightKg: 10 });
  it('holds with no history', () => expect(evaluateWeight([], s).action).toBe('hold'));

  it('INCREASE (calibration): first two weeks, anchors all top and rated too easy', () => {
    const d = evaluateWeight([rated('2026-11-02', 'too_easy', [topAnchor(), topAnchor('db_bent_over_row')])], s);
    expect(d).toMatchObject({ action: 'increase', fromKg: 10, toKg: 12.5, reason: 'calibration' });
  });
  it('calibration does not fire after day 14', () => {
    const logs = [rated('2026-11-02', 'just_right', [okAnchor()]), rated('2026-11-20', 'too_easy', [topAnchor()])];
    expect(evaluateWeight(logs, s).action).toBe('hold');
  });
  it('INCREASE (steady): 3+ sessions over 7+ days, mostly top, no recent miss', () => {
    const logs = [
      rated('2026-11-02', 'just_right', [okAnchor()]),
      rated('2026-11-05', 'just_right', [topAnchor()]),
      rated('2026-11-07', 'just_right', [topAnchor()]),
      rated('2026-11-10', 'just_right', [topAnchor()]),
    ];
    expect(evaluateWeight(logs, s)).toMatchObject({ action: 'increase', reason: 'steady', toKg: 12.5 });
  });
  it('steady needs 7 days at the weight', () => {
    const logs = [rated('2026-11-02', 'just_right', [topAnchor()]), rated('2026-11-03', 'just_right', [topAnchor()]), rated('2026-11-04', 'just_right', [topAnchor()])];
    expect(evaluateWeight(logs, s).action).toBe('hold');
  });
  it('a miss in the last 2 sessions blocks a steady increase', () => {
    const logs = [
      rated('2026-11-02', 'just_right', [topAnchor()]), rated('2026-11-05', 'just_right', [topAnchor()]),
      rated('2026-11-08', 'just_right', [topAnchor()]), rated('2026-11-10', 'just_right', [missAnchor()]),
    ];
    expect(evaluateWeight(logs, s).action).not.toBe('increase');
  });
  it('INCREASE (fast track): 3 sessions, last two rated too easy, no misses', () => {
    const logs = [
      rated('2026-11-20', 'just_right', [okAnchor()]), rated('2026-11-21', 'too_easy', [okAnchor()]), rated('2026-11-22', 'too_easy', [okAnchor()]),
    ].map((l, i) => ({ ...l, id: `ft${i}` }));
    // not in the first 14 days of programme use, so only the fast-track rule can fire
    const early = rated('2026-10-01', 'just_right', [okAnchor()], { weightKg: 7.5 });
    expect(evaluateWeight([early, ...logs], s)).toMatchObject({ action: 'increase', reason: 'fast_track' });
  });
  it('DECREASE: two of the last three too hard with anchor misses', () => {
    const early = rated('2026-10-01', 'just_right', [okAnchor()], { weightKg: 7.5 });
    const logs = [
      rated('2026-11-20', 'just_right', [okAnchor()]), rated('2026-11-21', 'too_hard', [missAnchor()]), rated('2026-11-22', 'too_hard', [missAnchor()]),
    ];
    expect(evaluateWeight([early, ...logs], s)).toMatchObject({ action: 'decrease', toKg: 7.5, reason: 'struggling' });
  });
  it('DECREASE: half or more of anchor exposures in a 3+ session window are misses', () => {
    const logs = ['2026-11-20', '2026-11-21', '2026-11-22'].map((d) => rated(d, 'just_right', [missAnchor()]));
    expect(evaluateWeight(logs, s).action).toBe('decrease');
  });
  it('misses in the first session after an increase do not count toward a decrease', () => {
    const before = rated('2026-11-01', 'just_right', [okAnchor()], { weightKg: 7.5 });
    const after = [
      rated('2026-11-20', 'too_hard', [missAnchor()]), rated('2026-11-21', 'too_hard', [okAnchor()]),
    ];
    expect(evaluateWeight([before, ...after], s).action).toBe('hold');
  });
  it('never decreases below one increment', () => {
    const logs = ['2026-11-20', '2026-11-21', '2026-11-22'].map((d) => rated(d, 'too_hard', [missAnchor()], { weightKg: 2.5 }));
    expect(evaluateWeight(logs, settings({ currentWeightKg: 2.5 })).action).toBe('hold');
  });
  it('stops increasing at the max dumbbell weight', () => {
    const d = evaluateWeight([rated('2026-11-02', 'too_easy', [topAnchor()], { weightKg: 24 })], settings({ currentWeightKg: 24, maxWeightKg: 24 }));
    expect(d.action).toBe('hold');
    expect(evaluateWeight([rated('2026-11-02', 'too_easy', [topAnchor()], { weightKg: 23 })], settings({ currentWeightKg: 23, maxWeightKg: 24 })).toKg).toBe(24);
  });
  it('a lighter "today only" weight is logged but excluded from readiness', () => {
    const light = rated('2026-11-02', 'too_easy', [topAnchor(), topAnchor('db_bent_over_row')], { weightOverridden: true });
    expect(evaluateWeight([light], s).action).toBe('hold');
    // ...and it does not count toward the sessions-at-weight tally either
    const logs = [
      rated('2026-11-02', 'just_right', [topAnchor()]), rated('2026-11-05', 'just_right', [topAnchor()], { weightOverridden: true }),
      rated('2026-11-08', 'just_right', [topAnchor()], { weightOverridden: true }), rated('2026-11-10', 'just_right', [topAnchor()], { weightOverridden: true }),
    ];
    expect(evaluateWeight(logs, s).action).toBe('hold');
  });
  it('partial sessions, lighter weeks and non-strength sessions are not evaluated', () => {
    const base = [topAnchor()];
    expect(evaluateWeight([rated('2026-11-02', 'too_easy', base, { completed: false })], s).action).toBe('hold');
    expect(evaluateWeight([rated('2026-11-02', 'too_easy', base, { isDeload: true })], s).action).toBe('hold');
    expect(evaluateWeight([rated('2026-11-02', 'too_easy', base, { kind: 'bike' })], s).action).toBe('hold');
  });
});

describe('per-exercise progression', () => {
  const sess = (ex: ReturnType<typeof exLog>) => log('2026-11-10', { exercises: [ex] });
  const curl = (reps: number, over = {}) => exLog({ exerciseId: 'db_curl', targetMin: 8, targetMax: 15, sets: [{ reps }, { reps }, { reps }], ...over });

  it('weighted accessory: 3 top exposures step the offset up; 2 misses step it down', () => {
    let p = emptyProgress();
    for (let i = 0; i < 2; i++) p = applySessionToProgress(p, sess(curl(15))).progress;
    expect(p.offsets.db_curl).toBeUndefined();
    p = applySessionToProgress(p, sess(curl(15))).progress;
    expect(p.offsets.db_curl).toBe(1);
    let q = emptyProgress();
    for (let i = 0; i < 2; i++) q = applySessionToProgress(q, sess(curl(5))).progress;
    expect(q.offsets.db_curl).toBe(-1);
  });
  it('offset already at +2 swaps to the harder variation; at -2 to the easier', () => {
    let p: ProgressState = { ...emptyProgress(), offsets: { db_curl: 2 } };
    for (let i = 0; i < 3; i++) p = applySessionToProgress(p, sess(curl(15))).progress;
    expect(p.swaps.db_curl).toBe('db_curl_slow');
    let q: ProgressState = { ...emptyProgress(), offsets: { db_overhead_triceps_ext: -2 } };
    for (let i = 0; i < 2; i++) q = applySessionToProgress(q, sess(curl(5, { exerciseId: 'db_overhead_triceps_ext' }))).progress;
    expect(q.swaps.db_overhead_triceps_ext).toBe('db_floor_skull_crusher');
  });
  it('anchors only move with the global weight', () => {
    let p = emptyProgress();
    for (let i = 0; i < 4; i++) p = applySessionToProgress(p, sess(topAnchor())).progress;
    expect(p.offsets.db_floor_press).toBeUndefined();
    expect(p.swaps.db_floor_press).toBeUndefined();
  });
  it('cap rule: 2 consecutive top exposures at the cap swap to the harder variation', () => {
    const goblet = exLog({ exerciseId: 'db_goblet_squat', anchor: true, capped: true, weightKg: 24 });
    let p = emptyProgress();
    p = applySessionToProgress(p, sess(goblet)).progress;
    expect(p.swaps.db_goblet_squat).toBeUndefined();
    p = applySessionToProgress(p, sess(goblet)).progress;
    expect(p.swaps.db_goblet_squat).toBe('db_split_squat');
  });
  it('bodyweight ladder: 2 top exposures move up a rung, 2 misses move back', () => {
    const pushup = (reps: number) => exLog({ exerciseId: 'pushup', usesWeight: false, weightKg: null, targetMin: 6, targetMax: 15, sets: [{ reps }, { reps }, { reps }] });
    let p = emptyProgress();
    p = applySessionToProgress(p, sess(pushup(15))).progress;
    expect(p.ladders.pushup).toBeUndefined();
    p = applySessionToProgress(p, sess(pushup(15))).progress;
    expect(p.ladders.pushup).toBe('pushup_tempo');
    let q = emptyProgress();
    q = applySessionToProgress(q, sess(pushup(3))).progress;
    q = applySessionToProgress(q, sess(pushup(3))).progress;
    expect(q.ladders.pushup).toBe('pushup_knee');
  });
  it('timed exercise: target grows by 5 s up to the max, then the ladder advances', () => {
    const plank = (target: number, sec: number) => exLog({ exerciseId: 'plank', type: 'time', usesWeight: false, weightKg: null, targetMin: 20, targetMax: 40, targetSec: target, sets: [{ seconds: sec }, { seconds: sec }] });
    let p = emptyProgress();
    p = applySessionToProgress(p, sess(plank(20, 20))).progress;
    expect(p.timeTargets.plank).toBe(25);
    p = { ...p, timeTargets: { plank: 40 } };
    p = applySessionToProgress(p, sess(plank(40, 40))).progress;
    p = applySessionToProgress(p, sess(plank(40, 40))).progress;
    expect(p.ladders.plank).toBe('plank_shoulder_tap');
    // miss reduces target, not below min
    const m = applySessionToProgress({ ...emptyProgress(), timeTargets: { plank: 25 } }, sess(plank(25, 10))).progress;
    expect(m.timeTargets.plank).toBe(20);
  });
  it('ignores sessions that are not eligible (lighter weight / partial)', () => {
    const p = applySessionToProgress(emptyProgress(), log('2026-11-10', { weightOverridden: true, exercises: [exLog({ exerciseId: 'pushup', usesWeight: false, sets: [{ reps: 15 }] })] })).progress;
    expect(p).toEqual(emptyProgress());
  });
});

describe('return after a break', () => {
  const s = settings({ currentWeightKg: 15, startWeightKg: 10 });
  it('short gaps change nothing; 14+ days drop one increment; 42+ days drop two (not below start)', () => {
    expect(returnAfterBreak(10, s)).toBeNull();
    expect(returnAfterBreak(20, s)).toEqual({ toKg: 12.5, restartFoundation: false });
    expect(returnAfterBreak(50, s)).toEqual({ toKg: 10, restartFoundation: true });
  });
});

describe('expected timeline (PROGRAM_SPEC 6.7)', () => {
  const tables = program.progression.expectedTimeline.sampleTables;
  const params: Record<string, Parameters<typeof expectedTimeline>[0]> = {
    'default (10kg, +2.5kg, 5 strength sessions/wk, 10 min)': { startWeightKg: 10, incrementKg: 2.5, daysPerWeek: 7, sessionLengthMin: 10 },
    '3 days/wk, 5 min (10kg, +2.5kg)': { startWeightKg: 10, incrementKg: 2.5, daysPerWeek: 3, sessionLengthMin: 5 },
    'start 15kg, +2.5kg, 10 min': { startWeightKg: 15, incrementKg: 2.5, daysPerWeek: 7, sessionLengthMin: 10 },
    'start 10kg, +2kg, 10 min': { startWeightKg: 10, incrementKg: 2, daysPerWeek: 7, sessionLengthMin: 10 },
  };
  for (const [name, rows] of Object.entries(tables)) {
    it(`reproduces sample table: ${name}`, () => {
      const out = expectedTimeline(params[name]);
      expect(out.map((p) => ({ weightKg: p.weightKg, expectedWeek: p.week }))).toEqual(rows);
    });
  }
  it('weeks strictly increase and the cap truncates the timeline', () => {
    const t = expectedTimeline({ startWeightKg: 10, incrementKg: 2.5, daysPerWeek: 7, sessionLengthMin: 10, maxWeightKg: 20 });
    expect(t[t.length - 1].weightKg).toBe(20);
    t.slice(1).forEach((p, i) => expect(p.week).toBeGreaterThan(t[i].week));
  });
  it('helpers: recommended weight, next target and status', () => {
    const t = expectedTimeline({ startWeightKg: 10, incrementKg: 2.5, daysPerWeek: 7, sessionLengthMin: 10 });
    expect(recommendedAtWeek(t, 5)).toBe(12.5);
    expect(nextPointAbove(t, 12.5)).toEqual({ weightKg: 15, week: 7 });
    expect(timelineStatus(t, 12.5, 5)).toBe('on_track');
    expect(timelineStatus(t, 15, 5)).toBe('ahead');
    expect(timelineStatus(t, 10, 5)).toBe('behind');
  });
});
