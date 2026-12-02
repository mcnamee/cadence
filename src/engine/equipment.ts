import { exerciseById, program } from './program';
import type { Equipment } from './types';

/** Isometric / manual-resistance substitutes: no ladder; the target is held and effort follows the session RIR. */
export const ISOMETRIC_IDS = new Set(['towel_row_iso', 'doorway_lateral_iso', 'towel_curl']);

const needs = (id: string, eq: Equipment): boolean => {
  const ex = exerciseById[id];
  return !!ex && ((!eq.dumbbells && ex.equipment.includes('dumbbells')) || (!eq.bike && ex.equipment.includes('bike')));
};

function mapOnce(id: string, eq: Equipment): string | null {
  const subs = program.equipmentSubstitutions ?? {};
  const ex = exerciseById[id];
  if (!ex) return null;
  if (!eq.dumbbells && ex.equipment.includes('dumbbells')) return subs.dumbbells?.[id] ?? null;
  if (!eq.bike && ex.equipment.includes('bike')) return subs.bike?.[id] ?? null;
  return null;
}

/** Next rung up (+1) or down (-1) in a ladder, skipping rungs that need missing equipment. */
function ladderStep(ladderId: string, from: string, dir: 1 | -1, eq: Equipment): string | null {
  const rungs = program.ladders[ladderId] ?? [];
  let i = rungs.indexOf(from);
  if (i < 0) return null;
  for (i += dir; i >= 0 && i < rungs.length; i += dir) if (!needs(rungs[i], eq)) return rungs[i];
  return null;
}

/**
 * The easier/harder neighbour of an exercise given the kit available (PROGRAM_SPEC 12.1 step 5):
 * equipment-dependent neighbours are re-pointed to the next bodyweight rung, or the mapped substitute, else null.
 */
export function neighborFor(id: string, dir: 'easier' | 'harder', eq: Equipment): string | null {
  const ex = exerciseById[id];
  if (!ex) return null;
  const target = dir === 'harder' ? ex.harderId : ex.easierId;
  if (!target) return null;
  if (!needs(target, eq)) return target;
  if (ex.ladder) {
    const via = ladderStep(ex.ladder, id, dir === 'harder' ? 1 : -1, eq);
    if (via) return via;
  }
  const mapped = substituteFor(target, eq);
  return mapped === id || needs(mapped, eq) ? null : mapped;
}

/**
 * The exercise to do given the kit available: follows the physio's substitution map (transitively). If the
 * substitute is on a ladder, the user's current rung is used when it is higher (PROGRAM_SPEC 12.1 step 3).
 */
export function substituteFor(exerciseId: string, equipment: Equipment, ladders: Record<string, string> = {}): string {
  if (equipment.dumbbells && equipment.bike) return exerciseId;
  let cur = exerciseId;
  for (let i = 0; i < 6; i++) {
    const next = mapOnce(cur, equipment);
    if (!next || next === cur) break;
    cur = next;
  }
  const ex = exerciseById[cur];
  if (cur !== exerciseId && ex?.ladder) {
    const rungs = program.ladders[ex.ladder] ?? [];
    const mine = ladders[ex.ladder];
    if (mine && rungs.indexOf(mine) > rungs.indexOf(cur)) cur = needs(mine, equipment) ? ladderStep(ex.ladder, mine, -1, equipment) ?? cur : mine;
  }
  return cur;
}

/** Within one session: a duplicate substitute becomes its harder bodyweight neighbour, else the easier, else stays. */
export function dedupeInSession(ids: string[], eq: Equipment): string[] {
  const seen = new Set<string>();
  return ids.map((id) => {
    let out = id;
    if (seen.has(out)) {
      const harder = neighborFor(out, 'harder', eq);
      const easier = neighborFor(out, 'easier', eq);
      out = harder && !seen.has(harder) ? harder : easier && !seen.has(easier) ? easier : out;
    }
    seen.add(out);
    return out;
  });
}
