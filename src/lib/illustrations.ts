import data from '../data/illustrations.json';

export interface IllustrationData { ids: string[]; aliases: Record<string, string> }

/** The published image id for an exercise (itself or its alias target), or null when none is approved. */
export function resolveIllustration(exerciseId: string, d: IllustrationData = data): string | null {
  if (d.ids.includes(exerciseId)) return exerciseId;
  const target = d.aliases[exerciseId];
  return target && d.ids.includes(target) ? target : null;
}

export const illustrationUrl = (imageId: string): string => `${import.meta.env.BASE_URL}exercises/${imageId}.webp`;
