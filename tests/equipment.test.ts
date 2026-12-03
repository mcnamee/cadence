import { describe, expect, it } from 'vitest';
import { applySessionToProgress, evaluateWeight } from '../src/engine/progression';
import { dedupeInSession, neighborFor } from '../src/engine/equipment';
import { programWeek } from '../src/engine/schedule';
import { exerciseById, program } from '../src/engine/program';
import { GET_READY_SEC, emptyProgress, generateSession, substituteFor } from '../src/engine/session';
import type { DaysPerWeek, Equipment } from '../src/engine/types';
import { MIGRATIONS, SCHEMA_VERSION, defaultData, loadData, migrate, parseBackup, STORAGE_KEY } from '../src/state/storage';
import { exLog, log, rated, settings, topAnchor } from './helpers';

const COMBOS: Array<[string, Equipment]> = [
  ['no dumbbells', { dumbbells: false, bike: true }],
  ['no bike', { dumbbells: true, bike: false }],
  ['nothing', { dumbbells: false, bike: false }],
];

describe('substitution', () => {
  it('leaves everything alone when all kit is available', () => {
    expect(substituteFor('db_goblet_squat', { dumbbells: true, bike: true })).toBe('db_goblet_squat');
  });
  it('follows the physio map', () => {
    const noDb = { dumbbells: false, bike: true };
    expect(substituteFor('db_goblet_squat', noDb)).toBe('bw_squat_tempo');
    expect(substituteFor('db_bent_over_row', noDb)).toBe('towel_row_iso');
    expect(substituteFor('db_floor_press_paused', noDb)).toBe('pushup_tempo');
    expect(substituteFor('bike_sprint', { dumbbells: true, bike: false })).toBe('fast_high_knees');
    expect(substituteFor('bike_zone2', { dumbbells: true, bike: false })).toBe('low_impact_flow');
  });
  it('chains transitively', () => {
    const saved = program.equipmentSubstitutions;
    program.equipmentSubstitutions = { dumbbells: { db_curl_slow: 'db_curl', db_curl: 'pushup_close_grip' }, bike: {} };
    expect(substituteFor('db_curl_slow', { dumbbells: false, bike: true })).toBe('pushup_close_grip');
    program.equipmentSubstitutions = saved;
  });
  it('does not touch exercises that need no missing kit', () => {
    expect(substituteFor('plank', { dumbbells: false, bike: false })).toBe('plank');
    expect(substituteFor('bike_easy', { dumbbells: false, bike: true })).toBe('bike_easy');
  });
  it('every dumbbell and bike exercise the schedules can reach has a substitute', () => {
    const need = new Set<string>();
    const add = (id: string) => { if (!id.startsWith('ladder:')) need.add(id); };
    for (const t of program.templates) {
      for (const s of t.slots ?? []) (s.candidates ?? []).forEach(add);
      Object.values(t.protocols ?? {}).forEach((byLen) => Object.values(byLen).flat().forEach((seg) => add(seg.exerciseId)));
    }
    Object.values(program.focusEngine.flexPools).flat().forEach(add);
    for (const id of need) {
      const ex = exerciseById[id];
      if (ex.equipment.includes('dumbbells')) expect(substituteFor(id, { dumbbells: false, bike: true }), id).not.toEqual(id);
      if (ex.equipment.includes('bike')) expect(substituteFor(id, { dumbbells: true, bike: false }), id).not.toEqual(id);
    }
  });
});

describe('sessions with equipment off', () => {
  for (const [name, equipment] of COMBOS) {
    it(`${name}: no missing kit, no kg, fits the budget (3-7 days x 5/10 min, blocks 1-3)`, () => {
      for (const days of [3, 4, 5, 6, 7] as DaysPerWeek[]) {
        for (const len of [5, 10] as const) {
          for (const week of [1, 4, 5, 9]) {
            for (const id of program.schedules[String(days)]) {
              const s = generateSession(id, { settings: settings({ daysPerWeek: days, sessionLengthMin: len, equipment }), progress: emptyProgress(), week });
              const where = `${name} ${days}d ${len}m wk${week} ${id}`;
              expect(s.totalSec + GET_READY_SEC, where).toBeLessThanOrEqual(len * 60);
              expect(s.equipment).toEqual(equipment);
              const used = [...s.exercises.map((e) => e.exerciseId), ...s.steps.flatMap((x) => (x.type === 'timed' ? [x.exerciseId] : []))];
              for (const ex of used) {
                if (!equipment.dumbbells) expect(exerciseById[ex].equipment, `${where}: ${ex}`).not.toContain('dumbbells');
                if (!equipment.bike) expect(exerciseById[ex].equipment, `${where}: ${ex}`).not.toContain('bike');
              }
              if (!equipment.dumbbells) {
                expect(s.weightKg, where).toBeNull();
                s.exercises.forEach((e) => { expect(e.usesWeight).toBe(false); expect(e.weightKg).toBeNull(); });
              }
            }
          }
        }
      }
    });
  }
  it('dumbbells off keeps the same slots and 3 exercises per strength session', () => {
    const s = generateSession('upper_a', { settings: settings({ equipment: { dumbbells: false, bike: true } }), progress: emptyProgress(), week: 1 });
    expect(s.exercises).toHaveLength(3);
    expect(s.exercises.map((e) => e.slotId)).toEqual(['A', 'B', 'C']);
  });
});

describe('progression ignores bodyweight-mode sessions', () => {
  const s = settings({ currentWeightKg: 10 });
  const travel = { dumbbells: false, bike: true };
  it('never makes anyone "ready", whatever the ratings', () => {
    const logs = [
      rated('2026-11-02', 'too_easy', [topAnchor(), topAnchor('db_bent_over_row')], { equipment: travel }),
      rated('2026-11-05', 'too_easy', [topAnchor()], { equipment: travel }),
      rated('2026-11-08', 'too_easy', [topAnchor()], { equipment: travel }),
      rated('2026-11-12', 'too_easy', [topAnchor()], { equipment: travel }),
    ];
    expect(evaluateWeight(logs, s).action).toBe('hold');
  });
  it('never triggers a decrease either', () => {
    const logs = ['2026-11-20', '2026-11-21', '2026-11-22'].map((d) => rated(d, 'too_hard', [exLog({ exerciseId: 'db_floor_press', anchor: true, sets: [{ reps: 3 }] })], { equipment: travel }));
    expect(evaluateWeight(logs, s).action).toBe('hold');
  });
  it('home sessions around a trip still count, and the trip does not break the streak of dumbbell sessions', () => {
    const logs = [
      rated('2026-11-02', 'just_right', [topAnchor()]),
      rated('2026-11-03', 'just_right', [topAnchor()], { equipment: travel }),
      rated('2026-11-04', 'just_right', [topAnchor()], { equipment: travel }),
      rated('2026-11-09', 'just_right', [topAnchor()]),
      rated('2026-11-10', 'too_easy', [topAnchor()]),
    ];
    // only the 3 home sessions are in the tally: 3 sessions, 8 days apart, mostly top -> a steady increase is allowed
    expect(evaluateWeight(logs, s)).toMatchObject({ action: 'increase', sessionsAtWeight: 3 });
  });
  it('bodyweight ladders still progress, dumbbell offsets do not', () => {
    const pushup = (reps: number) => log('2026-11-10', { equipment: travel, exercises: [exLog({ exerciseId: 'pushup', usesWeight: false, weightKg: null, targetMin: 6, targetMax: 15, sets: [{ reps }, { reps }] })] });
    let p = emptyProgress();
    p = applySessionToProgress(p, pushup(15)).progress;
    p = applySessionToProgress(p, pushup(15)).progress;
    expect(p.ladders.pushup).toBe('pushup_tempo');
    const weighted = log('2026-11-10', { equipment: travel, exercises: [exLog({ exerciseId: 'db_curl', sets: [{ reps: 15 }] })] });
    let q = emptyProgress();
    for (let i = 0; i < 4; i++) q = applySessionToProgress(q, weighted).progress;
    expect(q.offsets.db_curl).toBeUndefined();
  });
});

describe('migration and backups', () => {
  it('v1 data loads with both items on', () => {
    const old = { ...defaultData(), schemaVersion: 1, settings: { sessionLengthMin: 5, daysPerWeek: 4, currentWeightKg: 12.5 } };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(old));
    const r = loadData();
    expect(r.firstRun).toBe(false);
    expect(r.data.settings.equipment).toEqual({ dumbbells: true, bike: true });
    expect(r.data.settings).toMatchObject({ sessionLengthMin: 5, daysPerWeek: 4, currentWeightKg: 12.5 });
  });
  it('the v1 -> v2 step adds equipment and bumps the version', () => {
    expect(SCHEMA_VERSION).toBe(2);
    const m = migrate({ schemaVersion: 1, settings: { sessionLengthMin: 5 }, history: [] });
    expect(m.ok && m.data.schemaVersion).toBe(2);
    expect(MIGRATIONS[1]({ schemaVersion: 1 }).settings).toEqual({ equipment: { dumbbells: true, bike: true } });
  });
  it('old backups without equipment import, new ones round-trip it (and per-session snapshots)', () => {
    const old = parseBackup(JSON.stringify({ app: 'cadence', schemaVersion: 1, settings: { sessionLengthMin: 5 }, history: [log('2026-11-02')] }));
    expect(old.ok && old.data.settings.equipment).toEqual({ dumbbells: true, bike: true });
    expect(old.ok && old.data.sessions[0].equipment).toBeUndefined();
    const d = defaultData();
    d.settings.equipment = { dumbbells: false, bike: true };
    d.sessions = [log('2026-11-02', { equipment: { dumbbells: false, bike: true } })];
    const json = JSON.stringify({ app: 'cadence', schemaVersion: SCHEMA_VERSION, settings: d.settings, progress: d.progress, history: d.sessions, ui: d.ui });
    const back = parseBackup(json);
    expect(back.ok && back.data.settings.equipment).toEqual({ dumbbells: false, bike: true });
    expect(back.ok && back.data.sessions[0].equipment).toEqual({ dumbbells: false, bike: true });
  });
  it('garbage equipment falls back to available', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...defaultData(), settings: { equipment: { dumbbells: 'no', bike: null } } }));
    expect(loadData().data.settings.equipment).toEqual({ dumbbells: true, bike: true });
  });
});

describe('ladders, neighbours and duplicates (PROGRAM_SPEC 12.1)', () => {
  const noDb = { dumbbells: false, bike: true };
  it('uses the higher of the substitute rung and the user\'s current rung', () => {
    expect(substituteFor('db_floor_press', noDb, { pushup: 'pushup_tempo' })).toBe('pushup_tempo');
    expect(substituteFor('db_floor_press', noDb, { pushup: 'pushup_archer' })).toBe('pushup_archer');
    expect(substituteFor('db_floor_press', noDb, { pushup: 'pushup_knee' })).toBe('pushup');
    expect(substituteFor('db_goblet_squat', noDb, { squat_bw: 'bw_squat_1_5' })).toBe('bw_squat_1_5');
  });
  it('a user on the weighted dead bug rung does the bodyweight dead bug', () => {
    expect(substituteFor('db_dead_bug', noDb, { anti_extension: 'db_dead_bug' })).toBe('dead_bug');
  });
  it('equipment-dependent neighbours are re-pointed', () => {
    expect(neighborFor('dead_bug', 'harder', noDb)).toBe('hollow_hold');
    expect(neighborFor('pike_pushup', 'easier', noDb)).toBeNull();
    expect(neighborFor('dead_bug', 'harder', { dumbbells: true, bike: true })).toBe('db_dead_bug');
  });
  it('duplicates in a session take the harder, else easier, bodyweight neighbour', () => {
    expect(dedupeInSession(['pushup', 'plank', 'pushup'], noDb)).toEqual(['pushup', 'plank', 'pushup_tempo']);
    expect(dedupeInSession(['plank', 'plank'], noDb)).toEqual(['plank', 'plank_shoulder_tap']);
  });
  it('cardio substitutes become bike-style auto steps and keep the totals', () => {
    const s = generateSession('bike_intervals', { settings: settings({ equipment: { dumbbells: true, bike: false } }), progress: emptyProgress(), week: 5 });
    const ids = s.steps.flatMap((x) => (x.type === 'timed' ? [x.exerciseId] : []));
    expect(ids).toContain('fast_high_knees');
    expect(ids).toContain('march_in_place');
    expect(s.steps.filter((x) => x.type === 'timed').every((x) => x.type === 'timed' && x.role === 'bike')).toBe(true);
    expect(s.totalSec).toBe(570);
    expect(s.hasSprint).toBe(true);
  });
  it('isometric substitutes keep their target and never swap', () => {
    const iso = (reps: number) => log('2026-11-10', { equipment: noDb, exercises: [exLog({ exerciseId: 'towel_row_iso', type: 'time', usesWeight: false, weightKg: null, targetMin: 30, targetMax: 36, targetSec: 30, sets: [{ seconds: reps }, { seconds: reps }] })] });
    let p = emptyProgress();
    for (let i = 0; i < 4; i++) p = applySessionToProgress(p, iso(36)).progress;
    expect(p.timeTargets.towel_row_iso).toBeUndefined();
    expect(Object.keys(p.swaps)).toHaveLength(0);
  });
  it('bodyweight ladder moves use bodyweight neighbours only', () => {
    const dead = (reps: number) => log('2026-11-10', { equipment: noDb, exercises: [exLog({ exerciseId: 'dead_bug', usesWeight: false, weightKg: null, targetMin: 6, targetMax: 9, sets: [{ reps }, { reps }] })] });
    let p = emptyProgress();
    p = applySessionToProgress(p, dead(9)).progress;
    p = applySessionToProgress(p, dead(9)).progress;
    expect(p.ladders.anti_extension).toBe('hollow_hold');
  });
});

describe('timeline weeks and the return to dumbbells', () => {
  it('weeks trained without dumbbells do not advance the timeline week', () => {
    const travel = { dumbbells: false, bike: true };
    const wk1 = [23, 24, 25, 26].map((n) => log(`2026-11-${n}`));
    const wk2 = [30].concat([]).map(() => log('2026-11-30', { equipment: travel }));
    const trip = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'].map((d) => log(d, { equipment: travel }));
    expect(programWeek([...wk1, ...wk2], 7, '2026-12-07')).toBe(2);
    expect(programWeek([...wk1, ...trip], 7, '2026-12-07')).toBe(3); // block weeks keep counting
    expect(programWeek([...wk1, ...trip], 7, '2026-12-07', { withDumbbellsOnly: true })).toBe(2); // timeline skips the trip
  });
});

describe('returning to dumbbells', () => {
  it('first session after 7-27 days away is easier (RIR 3)', () => {
    const base = { settings: settings(), progress: emptyProgress(), week: 6 }; // build block week 2: RIR 2
    expect(generateSession('upper_a', base).exercises[0].rir).toBe(2);
    expect(generateSession('upper_a', { ...base, returnRir3: true }).exercises.every((e) => e.rir >= 3)).toBe(true);
  });
});

describe('no bike: nothing the user sees mentions the bike (device bug, 3 Dec)', () => {
  const noBike = { dumbbells: false, bike: false };
  for (const id of ['bike_intervals', 'recovery']) {
    for (const week of [1, 5, 9]) {
      for (const len of [5, 10] as const) {
        it(`${id}, week ${week}, ${len} min`, () => {
          const s = generateSession(id, { settings: settings({ sessionLengthMin: len, equipment: noBike }), progress: emptyProgress(), week });
          expect(s.name).not.toMatch(/\b(bike|spin)\b/i);
          for (const st of s.steps) {
            if (st.type !== 'timed') continue;
            expect(exerciseById[st.exerciseId].equipment).not.toContain('bike');
            expect(st.label).not.toMatch(/\b(bike|spin)\b/i);
          }
        });
      }
    }
  }
  it('keeps the bike names when the bike is available', () => {
    const s = generateSession('bike_intervals', { settings: settings({ equipment: { dumbbells: true, bike: true } }), progress: emptyProgress(), week: 1 });
    expect(s.name).toBe('Bike Intervals');
  });
});
