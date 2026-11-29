import { exerciseById, getTemplate, program, scheduleFor } from './program';
import { GROUP_IDS, type GroupId } from './types';

export interface AllocationInput {
  daysPerWeek: number;
  focusAreas: GroupId[];
  sessionLengthMin: number;
  blockIndex: number;
  /** Current rung of each bodyweight ladder (ladderId -> exerciseId). */
  ladders?: Record<string, string>;
  /** Exercise swaps from progression (exerciseId -> harder/easier exerciseId). */
  swaps?: Record<string, string>;
}

export interface SlotPick { slotId: string; role: 'fixed' | 'flex'; exerciseId: string }
export interface SessionAllocation { templateId: string; slots: SlotPick[] }
export interface WeekAllocation {
  sessions: SessionAllocation[];
  directSets: Record<GroupId, number>;
  effectiveSets: Record<GroupId, number>;
}

const zeroMap = (): Record<GroupId, number> => ({ chest: 0, back: 0, shoulders: 0, arms: 0, legs: 0, core: 0 });

export function isBalanced(focus: GroupId[]): boolean {
  const set = new Set(focus);
  return set.size === 0 || set.size >= GROUP_IDS.length;
}

export function resolveCandidate(id: string, ladders: Record<string, string> = {}, swaps: Record<string, string> = {}): string {
  let out = id;
  if (id.startsWith('ladder:')) {
    const lid = id.slice('ladder:'.length);
    out = ladders[lid] ?? program.ladderDefaults[lid];
  }
  // follow swap chains (bounded) so a swapped anchor stays swapped
  for (let i = 0; i < 4 && swaps[out]; i++) out = swaps[out];
  return out;
}

/**
 * Focus engine (PROGRAM_SPEC section 4). Deterministic: allocates the flex slot of every
 * strength template in the weekly schedule. Focus areas only add emphasis; fixed slots always run.
 */
export function allocateWeek(input: AllocationInput): WeekAllocation {
  const fe = program.focusEngine;
  const ladders = input.ladders ?? {};
  const swaps = input.swaps ?? {};
  const fmt = program.sessionFormats[`strength_${input.sessionLengthMin}`];
  const rounds = fmt.rounds;
  const focus: GroupId[] = isBalanced(input.focusAreas) ? [...GROUP_IDS] : input.focusAreas;
  const target = (g: GroupId) => (focus.includes(g) ? fe.targetsEffectiveSetsPerWeek.focus : fe.targetsEffectiveSetsPerWeek.maintenance[g]);
  const maintenance = fe.targetsEffectiveSetsPerWeek.maintenance;

  const credit = zeroMap();
  const slots = zeroMap();
  const usedIds = new Set<string>();

  const addCredit = (exId: string) => {
    const ex = exerciseById[exId];
    ex.groups.primary.forEach((g) => (credit[g] += rounds * fe.creditPrimary));
    ex.groups.secondary.forEach((g) => (credit[g] += rounds * fe.creditSecondary));
    slots[ex.groups.primary[0]] += 1;
    usedIds.add(exId);
  };

  const templates = scheduleFor(input.daysPerWeek)
    .map(getTemplate)
    .filter((t) => t.kind === 'strength');

  // Step 4: resolve every fixed slot of the week first.
  const sessions: SessionAllocation[] = templates.map((t) => ({
    templateId: t.id,
    slots: t.slots!.map((s) => {
      if (s.role !== 'fixed') return { slotId: s.slotId, role: 'flex' as const, exerciseId: '' };
      const cands = s.candidates!;
      const id = resolveCandidate(cands[input.blockIndex % cands.length], ladders, swaps);
      addCredit(id);
      return { slotId: s.slotId, role: 'fixed' as const, exerciseId: id };
    }),
  }));

  const rank = (cands: GroupId[], score: (g: GroupId) => number): GroupId =>
    [...cands].sort((a, b) => score(a) - score(b) || fe.tieBreakPriority.indexOf(a) - fe.tieBreakPriority.indexOf(b))[0];
  const relDeficit = (g: GroupId) => (target(g) - credit[g]) / target(g);

  // Step 5: flex slots in schedule order, then slot order.
  for (const sess of sessions) {
    for (const pick of sess.slots) {
      if (pick.role !== 'flex') continue;
      const inSession = sess.slots.filter((p) => p.exerciseId);
      const countIn = (g: GroupId) => inSession.filter((p) => exerciseById[p.exerciseId].groups.primary[0] === g).length;
      const avail = GROUP_IDS.filter((g) => countIn(g) < fe.maxSlotsPerGroupPerSession[g]);
      const inter = (arr: GroupId[]) => arr.filter((g) => avail.includes(g));

      let group: GroupId | undefined;
      const stageA = inter(fe.neverBelowMaintenance.filter((g) => credit[g] < maintenance[g]));
      if (stageA.length) group = rank(stageA, (g) => -relDeficit(g));
      if (!group) {
        const stageB = inter(focus.filter((g) => slots[g] < fe.focusMinDirectSlotsPerWeek));
        if (stageB.length) group = rank(stageB, (g) => slots[g]);
      }
      if (!group) {
        const stageC = inter(focus.filter((g) => credit[g] < target(g)));
        if (stageC.length) group = rank(stageC, (g) => -relDeficit(g));
      }
      if (!group) {
        const stageD = inter(GROUP_IDS.filter((g) => credit[g] < target(g)));
        if (stageD.length) group = rank(stageD, (g) => -relDeficit(g));
      }
      if (!group) {
        const stageE = inter(focus);
        if (stageE.length) group = rank(stageE, () => 0);
      }
      if (!group) group = rank(avail.length ? avail : [...GROUP_IDS], () => 0);

      // Step 6: choose the exercise from the group's flex pool.
      const pool = fe.flexPools[group].map((id) => resolveCandidate(id, ladders, swaps));
      const patterns = new Set(inSession.map((p) => exerciseById[p.exerciseId].pattern));
      const start = input.blockIndex % pool.length;
      const order = pool.map((_, i) => pool[(start + i) % pool.length]);
      const chosen =
        order.find((id) => !usedIds.has(id) && !patterns.has(exerciseById[id].pattern)) ??
        order.find((id) => !patterns.has(exerciseById[id].pattern)) ??
        pool[start];
      pick.exerciseId = chosen;
      addCredit(chosen);
    }
  }

  const directSets = zeroMap();
  GROUP_IDS.forEach((g) => (directSets[g] = slots[g] * rounds));
  return { sessions, directSets, effectiveSets: credit };
}
