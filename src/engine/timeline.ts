import { program } from './program';
import type { DaysPerWeek, SessionLengthMin } from './types';

export interface TimelineInput {
  startWeightKg: number;
  incrementKg: number;
  daysPerWeek: DaysPerWeek | number;
  sessionLengthMin: SessionLengthMin | number;
  maxWeightKg?: number | null;
}
export interface TimelinePoint { weightKg: number; week: number }

/**
 * Expected progression timeline (PROGRAM_SPEC 6.7).
 * week_k = max( ceil( S*T*(exp(k*inc/(W0*C)) - 1) ), week_(k-1) + 1 ), weight_k = W0 + k*inc.
 */
export function expectedTimeline(input: TimelineInput): TimelinePoint[] {
  const { T, C, minGapWeeks, horizonWeeks } = program.progression.expectedTimeline.params;
  const sps = program.strengthSessionsPerWeek[String(input.daysPerWeek)] ?? 5;
  const S = Math.sqrt(5 / sps) * (input.sessionLengthMin === 5 ? 1.15 : 1);
  const W0 = input.startWeightKg;
  const out: TimelinePoint[] = [{ weightKg: W0, week: 0 }];
  for (let k = 1; k < 1000; k++) {
    const weightKg = Math.round((W0 + k * input.incrementKg) * 1000) / 1000;
    if (input.maxWeightKg != null && weightKg > input.maxWeightKg) break;
    // tiny epsilon guards float noise right on an integer boundary
    const raw = Math.ceil(S * T * (Math.exp((k * input.incrementKg) / (W0 * C)) - 1) - 1e-9);
    const week = Math.max(raw, out[k - 1].week + minGapWeeks);
    if (week > horizonWeeks) break;
    out.push({ weightKg, week });
  }
  return out;
}

/** Highest weight on the timeline reached by the given program week. */
export function recommendedAtWeek(tl: TimelinePoint[], week: number): number {
  let w = tl[0].weightKg;
  for (const p of tl) if (p.week <= week) w = p.weightKg;
  return w;
}

/** The next timeline point above a weight (what "ready for X around week Y" refers to). */
export function nextPointAbove(tl: TimelinePoint[], weightKg: number): TimelinePoint | null {
  return tl.find((p) => p.weightKg > weightKg + 1e-9) ?? null;
}

export type TimelineStatus = 'on_track' | 'ahead' | 'behind';
export function timelineStatus(tl: TimelinePoint[], currentKg: number, week: number): TimelineStatus {
  const rec = recommendedAtWeek(tl, week);
  if (currentKg > rec + 1e-9) return 'ahead';
  if (currentKg < rec - 1e-9) return 'behind';
  return 'on_track';
}
