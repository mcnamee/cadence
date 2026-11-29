import { describe, expect, it } from 'vitest';
import { countsAsSession } from '../src/engine/log';
import { buildWeek, planToday, programWeek, projectDays, trainingWeekdays } from '../src/engine/schedule';
import { lastWeeksGrid } from '../src/engine/stats';
import { computeStreak } from '../src/engine/streak';
import { log, settings } from './helpers';

// 2026-11-29 is a Sunday. Mon 23 Nov ... Sun 29 Nov.
const D = (n: number) => `2026-11-${String(n).padStart(2, '0')}`;

describe('streak rule', () => {
  it('counts consecutive completed days on a 7-day plan', () => {
    const logs = [23, 24, 25, 26].map((n) => log(D(n)));
    expect(computeStreak(logs, 7, D(27))).toEqual({ current: 4, best: 4 }); // today not done yet: doesn't break
    expect(computeStreak(logs, 7, D(26))).toEqual({ current: 4, best: 4 });
  });
  it('a missed scheduled day resets the streak but keeps best', () => {
    const logs = [16, 17, 18, 19, 22, 23].map((n) => log(D(n)));
    const r = computeStreak(logs, 7, D(23));
    expect(r.current).toBe(2);
    expect(r.best).toBe(4);
  });
  it('scheduled rest days never break it (3 days: Mon/Wed/Fri)', () => {
    const logs = [log(D(23)), log(D(25)), log(D(27))];
    expect(computeStreak(logs, 3, D(28))).toEqual({ current: 3, best: 3 });
    expect(computeStreak(logs, 3, D(29)).current).toBe(3);
  });
  it('a missed Wednesday on a 3-day plan breaks it', () => {
    const logs = [log(D(23)), log(D(27))];
    expect(computeStreak(logs, 3, D(28)).current).toBe(1);
  });
  it('partial sessions count when at least half the work is done, otherwise not', () => {
    const half = log(D(23), { completed: false, unitsDone: 5, unitsTotal: 9 });
    const few = log(D(24), { completed: false, unitsDone: 2, unitsTotal: 9 });
    expect(countsAsSession(half)).toBe(true);
    expect(countsAsSession(few)).toBe(false);
    expect(computeStreak([half], 7, D(23)).current).toBe(1);
    expect(computeStreak([half, few], 7, D(25)).current).toBe(0); // 24th scheduled, not counted
  });
  it('bonus sessions never count', () => {
    expect(computeStreak([log(D(23), { bonus: true })], 7, D(23))).toEqual({ current: 0, best: 0 });
  });
  it('no history is zero', () => expect(computeStreak([], 7, D(29))).toEqual({ current: 0, best: 0 }));
});

describe('schedule helpers', () => {
  it('training weekdays are spread out', () => {
    expect(trainingWeekdays(3)).toEqual([0, 2, 4]);
    expect(trainingWeekdays(7)).toHaveLength(7);
  });
  it('rotation is sequence-based: a missed day pushes the plan back', () => {
    const s = settings();
    expect(planToday([], s, D(23)).templateId).toBe('upper_a');
    const logs = [log(D(23), { templateId: 'upper_a' })];
    // Tuesday skipped, Wednesday shows lower_a, not bike_intervals
    expect(planToday(logs, s, D(25)).templateId).toBe('lower_a');
  });
  it('rest days on a 3-day plan offer optional recovery', () => {
    const p = planToday([], settings({ daysPerWeek: 3 }), D(24));
    expect(p).toMatchObject({ scheduledToday: false, bonus: true, templateId: 'recovery' });
  });
  it('offers recovery once daysPerWeek sessions are done this calendar week', () => {
    const logs = [23, 24, 25].map((n, i) => log(D(n), { templateId: ['full_a', 'full_b', 'full_c'][i] }));
    const p = planToday(logs, settings({ daysPerWeek: 3 }), D(27));
    expect(p.bonus).toBe(true);
  });
  it('projects upcoming scheduled days in rotation order', () => {
    const logs = [log(D(23), { templateId: 'upper_a' })];
    const proj = projectDays(logs, settings(), D(24), D(24), 3);
    expect(proj.map((p) => p.templateId)).toEqual(['lower_a', 'bike_intervals', 'upper_b']);
  });
  it('program week advances after calendar weeks with at least half the sessions done', () => {
    const wk1 = [23, 24, 25, 26].map((n) => log(D(n)));
    expect(programWeek(wk1, 7, D(27))).toBe(1);
    expect(programWeek(wk1, 7, '2026-11-30')).toBe(2);
    const thin = [log(D(23))];
    expect(programWeek(thin, 7, '2026-11-30')).toBe(1);
    expect(programWeek([], 7, D(29))).toBe(1);
  });
  it('week view marks done, today, missed and rest days', () => {
    const logs = [log(D(23)), log(D(25))];
    const week = buildWeek(logs, settings({ daysPerWeek: 5 }), D(26), D(23));
    expect(week.map((d) => d.status)).toEqual(['done', 'missed', 'done', 'today', 'upcoming', 'rest', 'rest']);
  });
  it('8-week grid summarises planned vs done', () => {
    const logs = [23, 24, 25].map((n) => log(D(n)));
    const g = lastWeeksGrid(logs, 7, D(26));
    expect(g.grid).toHaveLength(8);
    expect(g.done).toBe(3);
    expect(g.planned).toBe(3); // the 26th is today and still open
  });
});
