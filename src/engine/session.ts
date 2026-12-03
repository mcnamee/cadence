import { dedupeInSession, substituteFor } from './equipment';
import { allocateWeek, type WeekAllocation } from './focus';
import { blockForWeek, exerciseById, getExercise, getTemplate, program, scheduleFor, type BlockInfo } from './program';
import type { Equipment, GroupId, Kind, Rating, Settings } from './types';
import { suggestedWeight } from './weights';

/** Per-user progression state the generator reads (kept in storage as `progress`). */
export interface ProgressState {
  ladders: Record<string, string>;
  /** Target seconds for timed exercises. */
  timeTargets: Record<string, number>;
  /** Per-exercise weight offsets in increments (-2..+2). */
  offsets: Record<string, number>;
  /** Exercise swaps after capping / ladder-free progression. */
  swaps: Record<string, string>;
  /** Consecutive top/miss exposure counters per exercise. */
  counters: Record<string, { top: number; miss: number }>;
}
export const emptyProgress = (): ProgressState => ({ ladders: {}, timeTargets: {}, offsets: {}, swaps: {}, counters: {} });

export interface PlannedExercise {
  exerciseId: string;
  name: string;
  slotId: string;
  role: 'fixed' | 'flex';
  group: GroupId;
  type: 'reps' | 'time';
  repMin: number;
  repMax: number;
  /** Timed exercises: target seconds (per side when perSide). */
  targetSec: number;
  perSide: boolean;
  usesWeight: boolean;
  loadMode: 'pair' | 'single' | 'none';
  weightMultiplier: number | null;
  offsetSteps: number;
  weightKg: number | null;
  capped: boolean;
  anchor: boolean;
  failureSafe: boolean;
  /** Reps in reserve to aim for. */
  rir: number;
  cues: string[];
  safety: string;
  rounds: number;
}

export type Step =
  | { type: 'getready'; sec: number }
  | { type: 'timed'; role: 'warmup' | 'cooldown' | 'bike' | 'mobility'; exerciseId: string; label: string; note?: string; sec: number; work: boolean }
  | { type: 'work'; ex: number; round: number }
  | { type: 'rest'; sec: number; kind: 'transition' | 'round'; next: number };

export interface GeneratedSession {
  templateId: string;
  name: string;
  kind: Kind;
  family: string;
  lengthMin: 5 | 10;
  isDeload: boolean;
  week: number;
  blockIndex: number;
  blockId: string;
  blockName: string;
  weekInBlock: number;
  rir: number;
  rounds: number;
  /** Planned seconds, excluding the 5 s Get ready. */
  totalSec: number;
  exercises: PlannedExercise[];
  steps: Step[];
  groups: GroupId[];
  /** Headline dumbbell weight (the user's current weight) or null when no dumbbell work. */
  weightKg: number | null;
  hasSprint: boolean;
  /** Equipment this session was generated for. */
  equipment: Equipment;
  weightCtx: { baseKg: number; incrementKg: number; maxKg: number | null };
}

export const GET_READY_SEC = 5;

export { substituteFor } from './equipment';

export interface GenerateContext {
  settings: Settings;
  progress: ProgressState;
  week: number;
  /** Override for today's weight (does not touch settings). */
  weightOverrideKg?: number | null;
  /** First dumbbell session after a stretch of bodyweight training: aim for 3 reps in reserve. */
  returnRir3?: boolean;
}

const WORK_IDS = new Set(['bike_hard_interval', 'bike_sprint']);

function plannedFrom(
  exerciseId: string, slotId: string, role: 'fixed' | 'flex', ctx: GenerateContext, bi: BlockInfo, rounds: number, baseKg: number,
): PlannedExercise {
  const ex = getExercise(exerciseId);
  const offsetSteps = ctx.progress.offsets[exerciseId] ?? 0;
  let weightKg: number | null = null;
  let capped = false;
  if (ex.usesWeight && ex.weightMultiplier !== null) {
    const w = suggestedWeight(baseKg, { weightMultiplier: ex.weightMultiplier, offsetSteps }, ctx.settings.incrementKg, ctx.settings.maxWeightKg);
    weightKg = w.kg;
    capped = w.capped;
  }
  const rirFloor = ex.failureSafe ? 0 : program.phases.rirFloorForNonFailureSafe;
  return {
    exerciseId, name: ex.name, slotId, role, group: ex.groups.primary[0], type: ex.type,
    repMin: ex.reps?.min ?? 0, repMax: ex.reps?.max ?? 0,
    targetSec: ex.type === 'time' ? Math.min(ex.durationSec!.max, Math.max(ex.durationSec!.min, ctx.progress.timeTargets[exerciseId] ?? ex.durationSec!.min)) : 0,
    perSide: ex.perSide, usesWeight: ex.usesWeight, loadMode: ex.loadMode, weightMultiplier: ex.weightMultiplier, offsetSteps,
    weightKg, capped, anchor: ex.anchor, failureSafe: ex.failureSafe, rir: Math.max(bi.rir, rirFloor), cues: ex.cues, safety: ex.safety, rounds,
  };
}

/** Weight for a planned exercise given a base (today's) weight. */
export function weightForExercise(ex: PlannedExercise, ctx: GeneratedSession['weightCtx'], baseKg: number): { kg: number | null; capped: boolean } {
  if (!ex.usesWeight || ex.weightMultiplier === null) return { kg: null, capped: false };
  const w = suggestedWeight(baseKg, { weightMultiplier: ex.weightMultiplier, offsetSteps: ex.offsetSteps }, ctx.incrementKg, ctx.maxKg);
  return { kg: w.kg, capped: w.capped };
}

function allocation(ctx: GenerateContext, bi: BlockInfo): WeekAllocation {
  return allocateWeek({
    daysPerWeek: ctx.settings.daysPerWeek,
    focusAreas: ctx.settings.focusAreas,
    sessionLengthMin: ctx.settings.sessionLengthMin,
    blockIndex: bi.blockIndex,
    ladders: ctx.progress.ladders,
    swaps: ctx.progress.swaps,
  });
}

export function generateSession(templateId: string, ctx: GenerateContext): GeneratedSession {
  const t = getTemplate(templateId);
  const len = ctx.settings.sessionLengthMin;
  const bi = blockForWeek(ctx.week);
  const baseKg = ctx.weightOverrideKg ?? ctx.settings.currentWeightKg;
  const weightCtx = { baseKg, incrementKg: ctx.settings.incrementKg, maxKg: ctx.settings.maxWeightKg };
  const equipment = ctx.settings.equipment ?? { dumbbells: true, bike: true };
  // Without the bike, bike/recovery sessions use no-equipment cardio, so their names must not mention the bike.
  const name = equipment.bike ? t.name : t.name.replace(/\bBike\b/g, 'Cardio').replace(/\bEasy Spin\b/g, 'Easy Cardio').replace(/\bspin\b/g, 'cardio');
  const base = {
    templateId, name, kind: t.kind, family: t.family, lengthMin: len, isDeload: bi.isDeload, week: bi.week,
    blockIndex: bi.blockIndex, blockId: bi.block.id, blockName: bi.block.name, weekInBlock: bi.weekInBlock, rir: bi.rir, weightCtx, equipment,
  };

  if (t.kind === 'strength') {
    const fmtId = bi.isDeload ? program.phases.deloadRules.strengthFormat[String(len)] : t.format![String(len)];
    const fmt = program.sessionFormats[fmtId];
    const alloc = allocation(ctx, bi).sessions.find((s) => s.templateId === templateId);
    if (!alloc) throw new Error(`Template ${templateId} is not part of the ${ctx.settings.daysPerWeek}-day schedule`);
    const rirBase = bi.isDeload ? program.phases.deloadRules.rir : bi.rir;
    // Apply order (PROGRAM_SPEC 12.1): allocate with the original ids, then substitute, then de-duplicate.
    const subIds = dedupeInSession(alloc.slots.map((p) => substituteFor(p.exerciseId, equipment, ctx.progress.ladders)), equipment);
    const exercises = alloc.slots.map((p, i) =>
      plannedFrom(subIds[i], p.slotId, p.role, ctx, { ...bi, rir: ctx.returnRir3 ? Math.max(rirBase, 3) : rirBase }, fmt.rounds, baseKg),
    );
    const steps: Step[] = [{ type: 'getready', sec: GET_READY_SEC }];
    const warm = t.warmup![String(len)] ?? [];
    for (const w of warm) steps.push({ type: 'timed', role: 'warmup', exerciseId: substituteFor(w.exerciseId, equipment), label: getExercise(substituteFor(w.exerciseId, equipment)).name, note: w.note, sec: w.sec, work: false });
    for (let r = 0; r < fmt.rounds; r++) {
      exercises.forEach((_, i) => {
        steps.push({ type: 'work', ex: i, round: r });
        if (i < exercises.length - 1) steps.push({ type: 'rest', sec: fmt.transitionSec, kind: 'transition', next: i + 1 });
        else if (r < fmt.rounds - 1) steps.push({ type: 'rest', sec: fmt.interRoundRestSec + fmt.transitionSec, kind: 'round', next: 0 });
      });
    }
    for (const c of t.cooldown![String(len)] ?? []) steps.push({ type: 'timed', role: 'cooldown', exerciseId: c.exerciseId, label: getExercise(c.exerciseId).name, note: c.note, sec: c.sec, work: false });
    const groups: GroupId[] = [];
    exercises.forEach((e) => { if (!groups.includes(e.group)) groups.push(e.group); });
    return { ...base, lengthMin: len, rounds: fmt.rounds, exercises, steps, groups, totalSec: plannedSeconds(steps, fmt.workSlotSec), weightKg: exercises.some((e) => e.usesWeight) ? baseKg : null, hasSprint: false };
  }

  // bike / recovery
  const protocolId = t.kind === 'recovery' ? 'standard' : bi.isDeload ? bi.block.bikeProtocolDeload : bi.block.bikeProtocol;
  const segs = t.protocols![protocolId][String(len)];
  const steps: Step[] = [{ type: 'getready', sec: GET_READY_SEC }];
  for (const s of segs) {
    const sid = substituteFor(s.exerciseId, equipment);
    const ex = exerciseById[sid];
    steps.push({
      type: 'timed', role: ex.roles.includes('bike') || ex.roles.includes('cardio') || exerciseById[s.exerciseId].roles.includes('bike') ? 'bike' : 'mobility', exerciseId: sid,
      label: sid !== s.exerciseId && s.label ? s.label.replace(/\bspin\b/gi, 'pace') : s.label ?? ex.name, sec: s.sec, work: WORK_IDS.has(s.exerciseId),
    });
  }
  return {
    ...base, rounds: 1, exercises: [], steps, groups: [], totalSec: plannedSeconds(steps, 0), weightKg: null,
    hasSprint: segs.some((s) => s.exerciseId === 'bike_sprint'),
  };
}

export function plannedSeconds(steps: Step[], workSlotSec: number): number {
  return steps.reduce((sum, s) => {
    if (s.type === 'getready') return sum;
    if (s.type === 'work') return sum + workSlotSec;
    return sum + s.sec;
  }, 0);
}

/** Planned seconds of a single step (work = the 40 s slot). */
export function stepPlannedSec(s: Step, session: GeneratedSession): number {
  if (s.type === 'work') {
    const fmt = program.sessionFormats[session.isDeload ? program.phases.deloadRules.strengthFormat[String(session.lengthMin)] : getTemplate(session.templateId).format![String(session.lengthMin)]];
    return fmt.workSlotSec;
  }
  return s.sec;
}

export function totalWorkUnits(s: GeneratedSession): number {
  return s.kind === 'strength' ? s.steps.filter((x) => x.type === 'work').length : s.steps.filter((x) => x.type === 'timed').length;
}

/** The session the weekly rotation puts next: the template after the last completed one. */
export function nextTemplateId(daysPerWeek: number, lastTemplateId: string | null): string {
  const sched = scheduleFor(daysPerWeek);
  const i = lastTemplateId ? sched.indexOf(lastTemplateId) : -1;
  return sched[(i + 1) % sched.length];
}

export type { Rating };
