import { addDays, diffDays } from './dates';
import { countsAsSession, sortedLogs, type SessionLog } from './log';
import { isScheduledDay } from './schedule';

export interface StreakResult { current: number; best: number }

/**
 * Streak rule (PM decision 2): consecutive *scheduled* training days completed.
 * Scheduled rest days never break it. A session counts if finished, or ended early after at
 * least half its work was done. An unfinished scheduled day breaks it, except today (still open).
 * Optional/bonus sessions never count.
 */
export function computeStreak(logs: SessionLog[], daysPerWeek: number, todayKey: string): StreakResult {
  const counted = sortedLogs(logs).filter(countsAsSession);
  if (!counted.length) return { current: 0, best: 0 };
  const doneDays = new Set(counted.map((l) => l.date));
  const first = counted[0].date;
  if (first > todayKey) return { current: 0, best: 0 };

  let run = 0;
  let best = 0;
  const span = diffDays(todayKey, first);
  for (let i = 0; i <= span; i++) {
    const key = addDays(first, i);
    if (doneDays.has(key)) {
      run++;
      best = Math.max(best, run);
    } else if (isScheduledDay(key, daysPerWeek) && key !== todayKey) {
      run = 0;
    }
  }
  return { current: run, best };
}
