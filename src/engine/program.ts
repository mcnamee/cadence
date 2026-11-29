import raw from '../../docs/program.json';
import type { Block, Exercise, Program, Template } from './types';

/** The physio's program, imported as-is from docs/program.json (source of truth). */
export const program = raw as unknown as Program;

export const exerciseById: Record<string, Exercise> = Object.fromEntries(program.exercises.map((e) => [e.id, e]));
export const templateById: Record<string, Template> = Object.fromEntries(program.templates.map((t) => [t.id, t]));

export function getExercise(id: string): Exercise {
  const e = exerciseById[id];
  if (!e) throw new Error(`Unknown exercise id: ${id}`);
  return e;
}
export function getTemplate(id: string): Template {
  const t = templateById[id];
  if (!t) throw new Error(`Unknown template id: ${id}`);
  return t;
}

export function scheduleFor(days: number): string[] {
  return program.schedules[String(days)] ?? program.schedules['7'];
}

/** Position within the repeating 4-week block structure for a 1-based program week. */
export interface BlockInfo {
  week: number;
  blockIndex: number;
  weekInBlock: number; // 0..3
  block: Block;
  isDeload: boolean;
  rir: number;
}
export function blockForWeek(week: number): BlockInfo {
  const w = Math.max(1, Math.floor(week));
  const len = program.phases.blockLengthWeeks;
  const blockIndex = Math.floor((w - 1) / len);
  const weekInBlock = (w - 1) % len;
  const phaseIdx = blockIndex <= 2 ? blockIndex : blockIndex % 2 === 1 ? 1 : 2;
  const block = program.phases.blocks[phaseIdx];
  return { week: w, blockIndex, weekInBlock, block, isDeload: weekInBlock === block.deloadWeek - 1, rir: block.rirByWeek[weekInBlock] };
}
