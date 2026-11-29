import { useMemo } from 'react';
import { diffDays } from '../engine/dates';
import { countsAsSession } from '../engine/log';
import { evaluateWeight, lastCountedDate, returnAfterBreak, type WeightDecision } from '../engine/progression';
import { blockForWeek, getTemplate, type BlockInfo } from '../engine/program';
import { buildWeek, planToday, programWeek, projectDays, type PlannedDay, type TodayPlan, type WeekDay } from '../engine/schedule';
import { generateSession, type GeneratedSession } from '../engine/session';
import { computeStreak, type StreakResult } from '../engine/streak';
import { mondayOf } from '../engine/dates';
import { useStore } from './store';

export interface Recommendation { kind: 'up' | 'down'; toKg: number; source: 'engine' | 'break' }

export interface Derived {
  week: number;
  block: BlockInfo;
  plan: TodayPlan;
  session: GeneratedSession;
  streak: StreakResult;
  decision: WeightDecision;
  recommendation: Recommendation | null;
  upNext: PlannedDay | null;
  thisWeek: WeekDay[];
  counted: number;
}

export function useDerived(): Derived {
  const { settings, progress, sessions, today, ui } = useStore();
  return useMemo(() => {
    const week = programWeek(sessions, settings.daysPerWeek, today);
    const plan = planToday(sessions, settings, today);
    const session = generateSession(plan.templateId, { settings, progress, week });
    const streak = computeStreak(sessions, settings.daysPerWeek, today);
    const decision = evaluateWeight(sessions, settings);
    const counted = sessions.filter(countsAsSession).length;
    let recommendation: Recommendation | null = null;
    if (decision.action !== 'hold') recommendation = { kind: decision.action === 'increase' ? 'up' : 'down', toKg: decision.toKg, source: 'engine' };
    else if (counted > 0) {
      const last = lastCountedDate(sessions);
      const br = last ? returnAfterBreak(diffDays(today, last), settings) : null;
      if (br) recommendation = { kind: 'down', toKg: br.toKg, source: 'break' };
    }
    if (recommendation && ui.progressionDismissedAt === sessions.length) recommendation = null;
    const upcoming = projectDays(sessions, settings, today, today, 3);
    const upNext = upcoming.find((d) => d.key > today) ?? null;
    return {
      week, block: blockForWeek(week), plan, session, streak, decision, recommendation, upNext, counted,
      thisWeek: buildWeek(sessions, settings, today, mondayOf(today)),
    };
  }, [settings, progress, sessions, today, ui.progressionDismissedAt]);
}

export function templateTitle(templateId: string): { eyebrow: string; title: string } {
  const t = getTemplate(templateId);
  const [head, tail] = t.name.split(' - ');
  if (t.kind === 'recovery') return { eyebrow: 'Recovery', title: tail ?? t.name };
  if (t.kind === 'bike') return { eyebrow: 'Cardio · Bike', title: t.name };
  return { eyebrow: `Strength · ${head}`, title: tail ?? head };
}
