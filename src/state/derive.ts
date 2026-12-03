import { useMemo } from 'react';
import { diffDays } from '../engine/dates';
import { countsAsSession, sortedLogs } from '../engine/log';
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
  /** Active weeks for the expected-timeline maths: weeks trained without dumbbells are skipped. */
  timelineWeek: number;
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
    const timelineWeek = programWeek(sessions, settings.daysPerWeek, today, { withDumbbellsOnly: true });
    // Back on dumbbells after bodyweight training (PROGRAM_SPEC 12.4): 7-27 days away = same weight, easier first session; 28+ = one increment down.
    const countedLogs = sortedLogs(sessions).filter(countsAsSession);
    const lastAny = countedLogs[countedLogs.length - 1];
    const lastDb = [...countedLogs].reverse().find((l) => l.kind === 'strength' && l.equipment?.dumbbells !== false);
    let returnGap = 0;
    if (settings.equipment.dumbbells && lastDb && lastAny && lastAny.startedAt > lastDb.startedAt) returnGap = diffDays(today, lastDb.date);
    const session = generateSession(plan.templateId, { settings, progress, week, returnRir3: returnGap >= 7 && returnGap < 28 });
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
    if (!recommendation && returnGap >= 28 && lastDb && (lastDb.weightKg ?? 0) <= settings.currentWeightKg) {
      const to = Math.max(settings.incrementKg, Math.round((settings.currentWeightKg - settings.incrementKg) * 1000) / 1000);
      if (to < settings.currentWeightKg) recommendation = { kind: 'down', toKg: to, source: 'break' };
    }
    if (recommendation && ui.progressionDismissedAt === sessions.length) recommendation = null;
    const upcoming = projectDays(sessions, settings, today, today, 3);
    const upNext = upcoming.find((d) => d.key > today) ?? null;
    return {
      week, timelineWeek, block: blockForWeek(week), plan, session, streak, decision, recommendation, upNext, counted,
      thisWeek: buildWeek(sessions, settings, today, mondayOf(today)),
    };
  }, [settings, progress, sessions, today, ui.progressionDismissedAt]);
}

/** Display titles for a session. Pass the current equipment so bike sessions are renamed when the bike is off. */
export function templateTitle(templateId: string, equipment?: { bike: boolean }): { eyebrow: string; title: string } {
  const t = getTemplate(templateId);
  const noBike = equipment ? !equipment.bike : false;
  const name = noBike ? t.name.replace(/\bBike\b/g, 'Cardio').replace(/\bEasy Spin\b/g, 'Easy Cardio') : t.name;
  const [head, tail] = name.split(' - ');
  if (t.kind === 'recovery') return { eyebrow: 'Recovery', title: tail ?? name };
  if (t.kind === 'bike') return { eyebrow: noBike ? 'Cardio · No equipment' : 'Cardio · Bike', title: name };
  return { eyebrow: `Strength · ${head}`, title: tail ?? head };
}
