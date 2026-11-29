import type { PlannedExercise } from '../engine/session';
import { formatKg } from '../engine/weights';

export function repsLabel(ex: PlannedExercise): string {
  if (ex.type === 'time') return `${ex.targetSec} s`;
  return ex.repMin === ex.repMax ? String(ex.repMax) : `${ex.repMin}–${ex.repMax}`;
}
export function weightText(ex: PlannedExercise, kg: number | null): string {
  if (!ex.usesWeight || kg === null) return 'bodyweight';
  return ex.loadMode === 'single' ? `${formatKg(kg)} kg (one dumbbell)` : `${formatKg(kg)} kg each`;
}
/** "3 × 8–15 each side · 10 kg each" */
export function prescription(ex: PlannedExercise, kg: number | null): string {
  const side = ex.perSide ? ' each side' : '';
  return `${ex.rounds} × ${repsLabel(ex)}${side} · ${weightText(ex, kg)}`;
}
export const kgText = (kg: number) => `${formatKg(kg)} kg`;

export function groupLabel(id: string): string {
  return id.charAt(0).toUpperCase() + id.slice(1);
}
