/** Nearest multiple of the increment; exact halves round DOWN (safer). */
export function roundToIncrement(x: number, inc: number): number {
  const v = inc * Math.ceil(x / inc - 0.5 - 1e-9);
  return Math.round(v * 1000) / 1000;
}

export interface WeightRule {
  weightMultiplier: number;
  offsetSteps?: number;
}
export interface WeightResult { kg: number; capped: boolean }

/** raw = W * multiplier + offset * inc; rounded to increment; clamped to [inc, max]. */
export function suggestedWeight(
  baseKg: number,
  rule: WeightRule,
  incrementKg: number,
  maxKg: number | null,
): WeightResult {
  const raw = baseKg * rule.weightMultiplier + (rule.offsetSteps ?? 0) * incrementKg;
  const rounded = roundToIncrement(raw, incrementKg);
  let kg = Math.max(rounded, incrementKg);
  let capped = false;
  // "At the cap" includes landing exactly on it: that is when the cap rule's swap applies.
  if (maxKg !== null && kg >= maxKg) {
    kg = maxKg;
    capped = true;
  }
  return { kg, capped };
}

export function formatKg(kg: number): string {
  return Number.isInteger(kg) ? String(kg) : String(Math.round(kg * 100) / 100);
}
