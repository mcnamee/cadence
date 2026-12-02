import type { Kind, Rating } from './types';

export interface LoggedSet { reps?: number; seconds?: number; skipped?: boolean }

export interface LoggedExercise {
  exerciseId: string;
  name: string;
  anchor: boolean;
  type: 'reps' | 'time';
  /** Reps: rep range. Time: min/max duration range. */
  targetMin: number;
  targetMax: number;
  /** Time type: the current target seconds. */
  targetSec: number;
  usesWeight: boolean;
  weightKg: number | null;
  capped: boolean;
  plannedSets: number;
  sets: LoggedSet[];
  rating: Rating | null;
}

export interface SessionLog {
  id: string;
  date: string; // local day key
  startedAt: number;
  endedAt: number;
  durationSec: number;
  templateId: string;
  name: string;
  kind: Kind;
  lengthMin: 5 | 10;
  week: number;
  blockIndex: number;
  isDeload: boolean;
  /** The user's current weight when the session was done. */
  weightKg: number | null;
  /** Done at a different "today only" weight: excluded from progression readiness. */
  weightOverridden: boolean;
  /** Finished all the way (as opposed to ended early). */
  completed: boolean;
  unitsDone: number;
  unitsTotal: number;
  unitLabel: string;
  /** Optional extra session (recovery on a rest day): never affects streak or rotation. */
  bonus: boolean;
  rating: Rating | null;
  /** Equipment available when the session was generated. Absent on older logs = everything. */
  equipment?: { dumbbells: boolean; bike: boolean };
  exercises: LoggedExercise[];
}

/** Partial sessions count when at least half the work was done (PM decision 2). */
export function countsAsSession(s: SessionLog): boolean {
  if (s.bonus) return false;
  if (s.completed) return true;
  return s.unitsTotal > 0 && s.unitsDone * 2 >= s.unitsTotal;
}

export function sortedLogs(logs: SessionLog[]): SessionLog[] {
  return [...logs].sort((a, b) => a.startedAt - b.startedAt);
}
