import { describe, expect, it } from 'vitest';
import { allocateWeek } from '../src/engine/focus';
import { exerciseById, program, blockForWeek } from '../src/engine/program';
import { GET_READY_SEC, generateSession } from '../src/engine/session';
import { emptyProgress } from '../src/engine/session';
import { GROUP_IDS, type DaysPerWeek, type GroupId } from '../src/engine/types';
import { roundToIncrement, suggestedWeight } from '../src/engine/weights';
import { settings } from './helpers';

const DAYS: DaysPerWeek[] = [3, 4, 5, 6, 7];
const LENGTHS = [5, 10] as const;

describe('program.json acceptance checks', () => {
  it('every referenced exercise id exists', () => {
    const ids = new Set(program.exercises.map((e) => e.id));
    for (const e of program.exercises) {
      if (e.easierId) expect(ids.has(e.easierId), `${e.id}.easierId`).toBe(true);
      if (e.harderId) expect(ids.has(e.harderId), `${e.id}.harderId`).toBe(true);
    }
    for (const rungs of Object.values(program.ladders)) rungs.forEach((r) => expect(ids.has(r)).toBe(true));
    for (const t of program.templates) {
      for (const s of t.slots ?? []) (s.candidates ?? []).filter((c) => !c.startsWith('ladder:')).forEach((c) => expect(ids.has(c), c).toBe(true));
      for (const seg of [...Object.values(t.warmup ?? {}), ...Object.values(t.cooldown ?? {})].flat()) expect(ids.has(seg.exerciseId)).toBe(true);
    }
  });
  it('format totals recompute from the formula and fit the budget', () => {
    for (const [id, f] of Object.entries(program.sessionFormats)) {
      const total =
        f.warmupSec + f.rounds * f.slotsPerRound * f.workSlotSec + f.rounds * (f.slotsPerRound - 1) * f.transitionSec +
        (f.rounds - 1) * (f.interRoundRestSec + f.transitionSec) + f.cooldownSec;
      expect(total, id).toBe(f.totalSec);
      expect(total, id).toBeLessThanOrEqual(f.sessionLengthMin * 60);
    }
  });
  it('main exercises fit the 40 s work slot', () => {
    program.exercises.filter((e) => e.roles.includes('main')).forEach((e) => expect(e.estSetSec, e.id).toBeLessThanOrEqual(40));
  });
  it('rounding to the increment (exact halves round down)', () => {
    expect(roundToIncrement(3.5, 2.5)).toBe(2.5);
    expect(roundToIncrement(3.75, 2.5)).toBe(2.5);
    expect(roundToIncrement(4.375, 2.5)).toBe(5);
  });
});

describe('session time budget', () => {
  for (const days of DAYS) {
    for (const len of LENGTHS) {
      it(`${days} days/week, ${len}-min sessions always fit (all templates, weeks 1-16)`, () => {
        const sched = program.schedules[String(days)];
        for (let week = 1; week <= 16; week++) {
          for (const id of sched) {
            const s = generateSession(id, { settings: settings({ daysPerWeek: days, sessionLengthMin: len }), progress: emptyProgress(), week });
            expect(s.totalSec + GET_READY_SEC, `${id} wk${week}`).toBeLessThanOrEqual(len * 60);
            expect(s.totalSec).toBeGreaterThan(len * 60 * 0.4);
            if (s.kind === 'strength') {
              expect(s.exercises).toHaveLength(3);
              const work = s.steps.filter((x) => x.type === 'work');
              expect(work).toHaveLength(s.rounds * 3);
              const fmt = program.sessionFormats[s.isDeload ? `deload_${len}` : `strength_${len}`];
              expect(s.totalSec, `${id} wk${week}`).toBe(fmt.totalSec);
            }
          }
        }
      });
    }
  }
  it('bike and recovery totals match the program', () => {
    for (const len of LENGTHS) {
      const bike = generateSession('bike_intervals', { settings: settings({ sessionLengthMin: len }), progress: emptyProgress(), week: 1 });
      expect(bike.totalSec).toBe(program.templates.find((t) => t.id === 'bike_intervals')!.totals!.foundation[String(len)]);
      expect(bike.hasSprint).toBe(false); // sprints are locked until week 5
      const wk5 = generateSession('bike_intervals', { settings: settings({ sessionLengthMin: len }), progress: emptyProgress(), week: 5 });
      expect(wk5.hasSprint).toBe(true);
      const deload = generateSession('bike_intervals', { settings: settings({ sessionLengthMin: len }), progress: emptyProgress(), week: 8 });
      expect(deload.hasSprint).toBe(false); // zone 2 in the lighter week
      const rec = generateSession('recovery', { settings: settings({ sessionLengthMin: len }), progress: emptyProgress(), week: 1 });
      expect(rec.totalSec).toBe(program.templates.find((t) => t.id === 'recovery')!.totals!.standard[String(len)]);
    }
  });
  it('lighter week uses the deload format with fewer rounds in 10-min mode', () => {
    const s = generateSession('upper_a', { settings: settings(), progress: emptyProgress(), week: 4 });
    expect(s.isDeload).toBe(true);
    expect(s.rounds).toBe(2);
    expect(s.exercises.every((e) => e.rir === 4)).toBe(true);
  });
});

describe('block and phase mapping', () => {
  it('foundation, build, intensify then alternates build/intensify', () => {
    expect(blockForWeek(1).block.id).toBe('foundation');
    expect(blockForWeek(5).block.id).toBe('build');
    expect(blockForWeek(9).block.id).toBe('intensify');
    expect(blockForWeek(13).block.id).toBe('build');
    expect(blockForWeek(17).block.id).toBe('intensify');
    expect(blockForWeek(13).blockIndex).toBe(3);
    expect(blockForWeek(8).isDeload).toBe(true);
    expect(blockForWeek(9).rir).toBe(2);
  });
  it('non failure-safe exercises never go below RIR 1', () => {
    const s = generateSession('upper_b', { settings: settings(), progress: emptyProgress(), week: 11 }); // intensify wk3: RIR 1
    const ohp = s.exercises.find((e) => e.exerciseId === 'db_overhead_press')!;
    expect(ohp.rir).toBeGreaterThanOrEqual(1);
  });
});

describe('focus-area rules', () => {
  const alloc = (focusAreas: GroupId[], days: DaysPerWeek = 7, len: 5 | 10 = 10) =>
    allocateWeek({ daysPerWeek: days, focusAreas, sessionLengthMin: len, blockIndex: 0 });
  const prim = (a: ReturnType<typeof alloc>) => a.sessions.flatMap((s) => s.slots.map((p) => exerciseById[p.exerciseId].groups.primary[0]));

  it('empty or all six areas means balanced (identical plans)', () => {
    expect(alloc([])).toEqual(alloc([...GROUP_IDS]));
  });
  it('fixed slots always run, whatever the focus', () => {
    for (const f of [['chest'], ['legs'], ['arms'], ['core', 'shoulders']] as GroupId[][]) {
      const a = alloc(f);
      const ids = a.sessions.find((s) => s.templateId === 'upper_a')!.slots.map((p) => p.exerciseId);
      expect(ids.slice(0, 2)).toEqual(['db_floor_press', 'db_bent_over_row']);
    }
  });
  it('focus areas get at least two direct slots a week', () => {
    for (const g of GROUP_IDS) {
      const a = alloc([g]);
      expect(prim(a).filter((x) => x === g).length, g).toBeGreaterThanOrEqual(2);
    }
  });
  it('health floor: back, legs and core never fall below maintenance, in any focus / days / length', () => {
    const maint = program.focusEngine.targetsEffectiveSetsPerWeek.maintenance;
    for (const days of DAYS) for (const len of LENGTHS) for (const g of GROUP_IDS) {
      const a = alloc([g], days, len);
      for (const protectedGroup of ['back', 'legs', 'core'] as GroupId[]) {
        expect(a.effectiveSets[protectedGroup], `${days}d ${len}m focus ${g} ${protectedGroup}`).toBeGreaterThanOrEqual(maint[protectedGroup]);
      }
    }
  });
  it('arms may receive zero direct sets when not a focus, but still get indirect work', () => {
    const a = alloc(['legs']);
    expect(a.directSets.arms).toBe(0);
    expect(a.effectiveSets.arms).toBeGreaterThanOrEqual(program.focusEngine.targetsEffectiveSetsPerWeek.maintenance.arms);
  });
  it('3-day 5-min plan puts posture (back) work first via the health floor', () => {
    const a = alloc([], 3, 5);
    expect(a.sessions[1].slots[2].exerciseId).toBe('db_reverse_fly');
  });
  it('respects the per-session group cap and never repeats a pattern in a session', () => {
    for (const f of [[], ['legs'], ['arms'], ['chest', 'arms']] as GroupId[][]) {
      for (const s of alloc(f).sessions) {
        const groups = s.slots.map((p) => exerciseById[p.exerciseId].groups.primary[0]);
        for (const g of GROUP_IDS) {
          expect(groups.filter((x) => x === g).length).toBeLessThanOrEqual(program.focusEngine.maxSlotsPerGroupPerSession[g]);
        }
      }
    }
  });
  it('accessories rotate by block', () => {
    const b0 = allocateWeek({ daysPerWeek: 7, focusAreas: [], sessionLengthMin: 10, blockIndex: 0 });
    const b1 = allocateWeek({ daysPerWeek: 7, focusAreas: [], sessionLengthMin: 10, blockIndex: 1 });
    expect(b1.sessions[0].slots[2].exerciseId).not.toBe(b0.sessions[0].slots[2].exerciseId);
  });
});

describe('suggested weights', () => {
  const w = (id: string, base: number, o: { inc?: number; max?: number | null; off?: number } = {}) => {
    const e = exerciseById[id];
    return suggestedWeight(base, { weightMultiplier: e.weightMultiplier!, offsetSteps: o.off }, o.inc ?? 2.5, o.max ?? null).kg;
  };
  it('matches the physio examples (W = 10 and W = 15)', () => {
    expect([w('db_floor_press', 10), w('db_bent_over_row', 10), w('db_overhead_press', 10), w('db_curl', 10), w('db_lateral_raise', 10),
      w('db_reverse_fly', 10), w('db_floor_fly', 10), w('db_goblet_squat', 10), w('db_rdl', 10)]).toEqual([10, 10, 7.5, 7.5, 2.5, 2.5, 5, 15, 15]);
    expect([w('db_overhead_press', 15), w('db_curl', 15), w('db_lateral_raise', 15), w('db_goblet_squat', 15), w('db_rdl', 15)]).toEqual([12.5, 10, 5, 25, 22.5]);
  });
  it('never below one increment, applies per-exercise offsets, honours other increments', () => {
    expect(w('db_lateral_raise', 1, { inc: 1 })).toBe(1);
    expect(w('db_lateral_raise', 2.5, { inc: 2.5 })).toBe(2.5);
    expect(w('db_curl', 10, { off: 1 })).toBe(10);
    expect(w('db_curl', 10, { off: -2 })).toBe(2.5);
    expect(w('db_goblet_squat', 10, { inc: 2 })).toBe(16);
  });
  it('caps at the max dumbbell weight and flags it', () => {
    const e = exerciseById.db_goblet_squat;
    const r = suggestedWeight(20, { weightMultiplier: e.weightMultiplier! }, 2.5, 24);
    expect(r).toEqual({ kg: 24, capped: true });
    expect(suggestedWeight(10, { weightMultiplier: 1 }, 2.5, 24).capped).toBe(false);
    expect(w('db_rdl', 25, { max: 24 })).toBe(24);
  });
  it('generated sessions apply the cap and today-only override', () => {
    const s = generateSession('lower_a', { settings: settings({ currentWeightKg: 20, maxWeightKg: 24 }), progress: emptyProgress(), week: 1 });
    expect(s.exercises.find((e) => e.exerciseId === 'db_goblet_squat')!.weightKg).toBe(24);
    expect(s.exercises.find((e) => e.exerciseId === 'db_goblet_squat')!.capped).toBe(true);
    const lower = generateSession('upper_a', { settings: settings({ currentWeightKg: 12.5 }), progress: emptyProgress(), week: 1, weightOverrideKg: 10 });
    expect(lower.exercises[0].weightKg).toBe(10);
  });
});
