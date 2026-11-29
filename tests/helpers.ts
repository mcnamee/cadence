import type { LoggedExercise, SessionLog } from '../src/engine/log';
import type { Rating, Settings } from '../src/engine/types';
import { defaultSettings } from '../src/state/storage';

export const settings = (over: Partial<Settings> = {}): Settings => ({ ...defaultSettings(), ...over });

export function exLog(over: Partial<LoggedExercise> & { exerciseId: string }): LoggedExercise {
  return {
    name: over.exerciseId, anchor: false, type: 'reps', targetMin: 8, targetMax: 15, targetSec: 0, usesWeight: true,
    weightKg: 10, capped: false, plannedSets: 3, sets: [{ reps: 15 }, { reps: 15 }, { reps: 15 }], rating: null, ...over,
  };
}
/** Anchor exercise logged at top of range in every set. */
export const topAnchor = (id = 'db_floor_press') => exLog({ exerciseId: id, anchor: true });
export const missAnchor = (id = 'db_floor_press') => exLog({ exerciseId: id, anchor: true, sets: [{ reps: 6 }, { reps: 6 }, { reps: 6 }] });
export const okAnchor = (id = 'db_floor_press') => exLog({ exerciseId: id, anchor: true, sets: [{ reps: 10 }, { reps: 10 }, { reps: 10 }] });

let n = 0;
export function log(date: string, over: Partial<SessionLog> = {}): SessionLog {
  n++;
  const t = new Date(`${date}T08:00:00`).getTime() + n;
  return {
    id: `s${n}`, date, startedAt: t, endedAt: t + 585_000, durationSec: 585, templateId: 'upper_a', name: 'Upper A', kind: 'strength',
    lengthMin: 10, week: 1, blockIndex: 0, isDeload: false, weightKg: 10, weightOverridden: false, completed: true,
    unitsDone: 9, unitsTotal: 9, unitLabel: 'sets', bonus: false, rating: 'just_right', exercises: [topAnchor()], ...over,
  };
}
export const rated = (date: string, rating: Rating | null, exercises: LoggedExercise[], over: Partial<SessionLog> = {}) => log(date, { rating, exercises, ...over });
