import { addDays, diffDays, mondayOf, weekdayIndex } from './dates';
import { countsAsSession, sortedLogs, type SessionLog } from './log';
import { scheduleFor } from './program';
import { nextTemplateId } from './session';
import type { Settings } from './types';

/** Weekday indices (Mon = 0) on which sessions are scheduled, spread out where possible. */
export function trainingWeekdays(days: number): number[] {
  switch (days) {
    case 3: return [0, 2, 4];
    case 4: return [0, 1, 3, 4];
    case 5: return [0, 1, 2, 3, 4];
    case 6: return [0, 1, 2, 3, 4, 5];
    default: return [0, 1, 2, 3, 4, 5, 6];
  }
}
export const isScheduledDay = (key: string, days: number) => trainingWeekdays(days).includes(weekdayIndex(key));

export function logsOnDay(logs: SessionLog[], key: string): SessionLog[] {
  return logs.filter((l) => l.date === key);
}
export function countedOnDay(logs: SessionLog[], key: string): SessionLog | null {
  return logsOnDay(sortedLogs(logs), key).find(countsAsSession) ?? null;
}

/** Program week (1-based): 1 + the number of earlier calendar weeks with at least 50% of sessions done. */
export function programWeek(logs: SessionLog[], daysPerWeek: number, todayKey: string, opts: { withDumbbellsOnly?: boolean } = {}): number {
  const counted = logs.filter((l) => countsAsSession(l) && (!opts.withDumbbellsOnly || l.equipment?.dumbbells !== false));
  if (!counted.length) return 1;
  const firstWeek = mondayOf(counted.reduce((m, l) => (l.date < m ? l.date : m), counted[0].date));
  const thisWeek = mondayOf(todayKey);
  const perWeek = new Map<string, number>();
  counted.forEach((l) => perWeek.set(mondayOf(l.date), (perWeek.get(mondayOf(l.date)) ?? 0) + 1));
  let active = 0;
  for (let w = firstWeek; w < thisWeek; w = addDays(w, 7)) {
    if ((perWeek.get(w) ?? 0) >= Math.ceil(daysPerWeek * 0.5)) active++;
  }
  return 1 + active;
}

export interface TodayPlan {
  scheduledToday: boolean;
  doneToday: SessionLog | null;
  /** Template Today should show (the next in rotation). */
  templateId: string;
  /** Plan shown is the optional recovery session (rest day or week already complete). */
  bonus: boolean;
}

export function planToday(logs: SessionLog[], settings: Settings, todayKey: string): TodayPlan {
  const counted = sortedLogs(logs).filter(countsAsSession);
  const last = counted.length ? counted[counted.length - 1] : null;
  const scheduledToday = isScheduledDay(todayKey, settings.daysPerWeek);
  const doneToday = countedOnDay(logs, todayKey) ?? logsOnDay(sortedLogs(logs), todayKey).find((l) => !l.bonus) ?? null;
  const templateId = nextTemplateId(settings.daysPerWeek, last?.templateId ?? null);
  const weekStart = mondayOf(todayKey);
  const doneThisWeek = counted.filter((l) => diffDays(l.date, weekStart) >= 0).length;
  const weekFull = scheduledToday && !doneToday && doneThisWeek >= settings.daysPerWeek;
  if (!scheduledToday || weekFull) return { scheduledToday, doneToday, templateId: 'recovery', bonus: true };
  return { scheduledToday, doneToday, templateId, bonus: false };
}

export interface PlannedDay { key: string; templateId: string }

/** Sessions the rotation assigns to the scheduled days from `fromKey` on (inclusive). */
export function projectDays(logs: SessionLog[], settings: Settings, todayKey: string, fromKey: string, count: number): PlannedDay[] {
  const plan = planToday(logs, settings, todayKey);
  const sched = scheduleFor(settings.daysPerWeek);
  // The rotation pointer: today's pending template, or the one after today's completed session.
  let idx = sched.indexOf(plan.bonus ? nextTemplateId(settings.daysPerWeek, lastCounted(logs)) : plan.templateId);
  if (idx < 0) idx = 0;
  const start = plan.doneToday ? addDays(todayKey, 1) : todayKey;
  const out: PlannedDay[] = [];
  let key = fromKey < start ? start : fromKey;
  // advance pointer for scheduled days between `start` and `key`
  for (let d = start; d < key; d = addDays(d, 1)) if (isScheduledDay(d, settings.daysPerWeek)) idx++;
  for (let i = 0; i < 400 && out.length < count; i++, key = addDays(key, 1)) {
    if (!isScheduledDay(key, settings.daysPerWeek)) continue;
    out.push({ key, templateId: sched[idx % sched.length] });
    idx++;
  }
  return out;
}

function lastCounted(logs: SessionLog[]): string | null {
  const c = sortedLogs(logs).filter(countsAsSession);
  return c.length ? c[c.length - 1].templateId : null;
}

export type DayStatus = 'done' | 'partial' | 'today' | 'missed' | 'rest' | 'upcoming' | 'before';
export interface WeekDay {
  key: string;
  weekday: number;
  status: DayStatus;
  log: SessionLog | null;
  templateId: string | null;
  scheduled: boolean;
}

/** Mon-Sun view of a calendar week for the strip / Program list. */
export function buildWeek(logs: SessionLog[], settings: Settings, todayKey: string, weekMonday: string): WeekDay[] {
  const firstKey = logs.length ? sortedLogs(logs)[0].date : null;
  const future = projectDays(logs, settings, todayKey, todayKey, 40);
  const projected = new Map(future.map((p) => [p.key, p.templateId]));
  const days: WeekDay[] = [];
  for (let i = 0; i < 7; i++) {
    const key = addDays(weekMonday, i);
    const scheduled = isScheduledDay(key, settings.daysPerWeek);
    const log = countedOnDay(logs, key) ?? logsOnDay(sortedLogs(logs), key).find((l) => !l.bonus) ?? null;
    let status: DayStatus;
    if (log) status = countsAsSession(log) && log.completed ? 'done' : countsAsSession(log) ? 'partial' : key === todayKey ? 'today' : 'missed';
    else if (!scheduled) status = 'rest';
    else if (key === todayKey) status = 'today';
    else if (key > todayKey) status = 'upcoming';
    else status = firstKey && key >= firstKey ? 'missed' : 'before'; // before the user started: neutral
    days.push({ key, weekday: i, status, log, scheduled, templateId: log ? log.templateId : projected.get(key) ?? null });
  }
  return days;
}
