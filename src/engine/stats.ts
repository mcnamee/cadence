import { addDays, diffDays, mondayOf } from './dates';
import { countsAsSession, sortedLogs, type SessionLog } from './log';
import { countedOnDay, isScheduledDay } from './schedule';

export interface Totals { sessions: number; seconds: number }
export function totals(logs: SessionLog[]): Totals {
  const counted = logs.filter(countsAsSession);
  return { sessions: counted.length, seconds: counted.reduce((s, l) => s + l.durationSec, 0) };
}

export type CellStatus = 'done' | 'partial' | 'missed' | 'rest' | 'future' | 'none';
export interface GridWeek { monday: string; cells: Array<{ key: string; status: CellStatus }> }

/** Last 8 weeks (oldest first). Days before the first session are neutral; future days are hidden. */
export function lastWeeksGrid(logs: SessionLog[], daysPerWeek: number, todayKey: string, weeks = 8): { grid: GridWeek[]; planned: number; done: number } {
  const first = sortedLogs(logs).filter(countsAsSession)[0]?.date ?? null;
  const thisMonday = mondayOf(todayKey);
  let planned = 0;
  let done = 0;
  const grid: GridWeek[] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const monday = addDays(thisMonday, -7 * w);
    const cells = [];
    for (let i = 0; i < 7; i++) {
      const key = addDays(monday, i);
      let status: CellStatus;
      const log = countedOnDay(logs, key);
      const scheduled = isScheduledDay(key, daysPerWeek);
      if (key > todayKey) status = 'future';
      else if (log) status = log.completed ? 'done' : 'partial';
      else if (!scheduled) status = 'rest';
      else if (key === todayKey) status = 'none';
      else if (first && diffDays(key, first) >= 0) status = 'missed';
      else status = 'none';
      if (status !== 'future' && (scheduled || log) && first && key >= first) {
        if (!(key === todayKey && !log)) planned++;
        if (log) done++;
      }
      cells.push({ key, status });
    }
    grid.push({ monday, cells });
  }
  return { grid, planned, done };
}
