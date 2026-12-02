import { useMemo } from 'react';
import { addDays, formatShort, formatTotalTime, mondayOf, WEEKDAYS_LONG } from '../engine/dates';
import { countsAsSession, sortedLogs } from '../engine/log';
import { lastWeeksGrid, totals } from '../engine/stats';
import { expectedTimeline, nextPointAbove, timelineStatus, type TimelinePoint } from '../engine/timeline';
import { formatKg } from '../engine/weights';
import { Icon } from '../components/icons';
import { RecommendationCard } from '../components/RecommendationCard';
import { Screen, type Tab } from '../components/Screen';
import { WeekStrip } from '../components/Session';
import { Button, Card, cx, Ring, Section } from '../components/ui';
import { useDerived } from '../state/derive';
import { useStore } from '../state/store';

export function ProgressScreen({ goto }: { goto: (t: Tab) => void }) {
  const { settings, sessions, today } = useStore();
  const d = useDerived();
  const tot = totals(sessions);
  const empty = tot.sessions === 0;
  const monday = mondayOf(today);
  const doneThisWeek = sessions.filter((l) => countsAsSession(l) && l.date >= monday && l.date <= addDays(monday, 6)).length;
  const planned = settings.daysPerWeek;
  const grid = useMemo(() => lastWeeksGrid(sessions, settings.daysPerWeek, today), [sessions, settings.daysPerWeek, today]);

  return (
    <Screen title="Progress">
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <p className="tnum flex items-center gap-1.5 text-title-1"><Icon name="fire" solid size={22} className="text-accent" />{d.streak.current}</p>
          <p className="text-footnote text-label-2">day streak</p>
          <p className="text-footnote text-label-2">Best: {d.streak.best || '—'}</p>
        </Card>
        <Card>
          <p className="tnum text-title-1">{tot.sessions}</p>
          <p className="text-footnote text-label-2">sessions</p>
          <p className="text-footnote text-label-2">{empty ? '—' : `${formatTotalTime(tot.seconds)} total`}</p>
        </Card>
      </div>

      {empty && (
        <Card className="mt-3 text-center" data-testid="progress-empty">
          <Icon name="chart-bar" size={48} className="mx-auto text-label-3" />
          <h2 className="mt-2 text-title-3">Your progress lives here</h2>
          <p className="mt-1 text-body text-label-2">Finish your first session to start your streak.</p>
          <Button className="mt-4" onClick={() => goto('today')}>Start today{'’'}s session</Button>
        </Card>
      )}

      {d.recommendation && <RecommendationCard rec={d.recommendation} className="mt-3" />}

      <Section header="This week">
        <Card>
          <div className="flex items-center gap-4">
            <Ring progress={planned ? doneThisWeek / planned : 0} size={88} stroke={12} label={`${doneThisWeek} of ${planned} sessions this week`}>
              <span className="tnum text-headline">{doneThisWeek}/{planned}</span>
            </Ring>
            <div>
              <p className="text-body font-medium">{doneThisWeek} of {planned} sessions</p>
              <p className="text-subhead text-label-2">{doneThisWeek >= planned ? 'Week complete' : `${planned - doneThisWeek} to go this week`}</p>
            </div>
          </div>
          <div className="mt-4"><WeekStrip days={d.thisWeek} /></div>
        </Card>
      </Section>

      <Section header="Last 8 weeks">
        <Card>
          <div
            role="img" aria-label={`${grid.done} of ${grid.planned} planned sessions completed in the last 8 weeks.`}
            className="mx-auto grid w-fit grid-flow-col grid-rows-7 gap-1.5"
          >
            {grid.grid.map((w) => w.cells.map((c) => (
              <span
                key={c.key} title={`${WEEKDAYS_LONG[(new Date(c.key + 'T12:00:00').getDay() + 6) % 7]} ${formatShort(c.key)}`}
                className={cx('size-3 rounded-[3px]', c.status === 'done' && 'bg-accent', c.status === 'partial' && 'bg-accent/50', c.status === 'missed' && 'bg-fill-3', (c.status === 'rest' || c.status === 'none') && 'ring-1 ring-fill-3', c.status === 'future' && 'opacity-0')}
              />
            )))}
          </div>
        </Card>
      </Section>

      <Section header="Dumbbell weight">
        <WeightChart />
      </Section>
    </Screen>
  );
}

function WeightChart() {
  const { settings, sessions, today } = useStore();
  const d = useDerived();
  const tl = useMemo(
    () => expectedTimeline({ startWeightKg: settings.startWeightKg, incrementKg: settings.incrementKg, daysPerWeek: settings.daysPerWeek, sessionLengthMin: settings.sessionLengthMin, maxWeightKg: settings.maxWeightKg }),
    [settings.startWeightKg, settings.incrementKg, settings.daysPerWeek, settings.sessionLengthMin, settings.maxWeightKg],
  );
  const week = d.timelineWeek;
  const cur = settings.currentWeightKg;
  const N = Math.max(26, week + 4);
  const hasSessions = sessions.some(countsAsSession);

  // geometry (viewBox 320x180, plot inset L36 R12 T12 B24)
  const L = 36, R = 308, T = 12, B = 156;
  const visible = tl.filter((p) => p.week <= N);
  const recMax = visible[visible.length - 1].weightKg;
  const yMin = settings.startWeightKg - settings.incrementKg;
  const yMax = Math.max(recMax, cur) + settings.incrementKg;
  const x = (w: number) => L + ((Math.min(Math.max(w, 1), N) - 1) / (N - 1)) * (R - L);
  const y = (kg: number) => B - ((kg - yMin) / (yMax - yMin)) * (B - T);
  let steps: number[] = [];
  for (let k = yMin; k <= yMax + 1e-6; k += settings.incrementKg) steps.push(Math.round(k * 1000) / 1000);
  if (steps.length > 5) steps = steps.filter((_, i) => i % 2 === 0);

  const recPath = (pts: TimelinePoint[]) => {
    let p = `M ${x(1)} ${y(pts[0].weightKg)}`;
    for (const q of pts.slice(1)) p += ` H ${x(q.week)} V ${y(q.weightKg)}`;
    return p + ` H ${x(N)}`;
  };

  // "You": last logged weight per program week, carried forward, ending at today.
  // sessions done without dumbbells aren't part of the dumbbell weight story
  const logs = sortedLogs(sessions).filter((l) => countsAsSession(l) && l.equipment?.dumbbells !== false);
  const byWeek = new Map<number, number>();
  logs.forEach((l) => { if (l.weightKg !== null) byWeek.set(l.week, l.weightKg); });
  const pts: Array<{ week: number; kg: number }> = [];
  [...byWeek.entries()].sort((a, b) => a[0] - b[0]).forEach(([w, kg]) => { if (!pts.length || pts[pts.length - 1].kg !== kg) pts.push({ week: w, kg }); });
  if (hasSessions) {
    if (!pts.length || pts[pts.length - 1].kg !== cur) pts.push({ week: Math.max(week, pts.length ? pts[pts.length - 1].week : 1), kg: cur });
  }
  let youPath = '';
  if (hasSessions && pts.length) {
    youPath = `M ${x(pts[0].week)} ${y(pts[0].kg)}`;
    for (const q of pts.slice(1)) youPath += ` H ${x(q.week)} V ${y(q.kg)}`;
    youPath += ` H ${x(week)}`;
  }

  const status = timelineStatus(tl, cur, week);
  const next = nextPointAbove(tl, cur);
  const date = next ? formatShort(addDays(today, (next.week - week) * 7)) : '';
  const statusText =
    status === 'ahead' ? 'Ahead of schedule. Strong work.'
      : status === 'behind' ? 'A bit behind plan – that’s fine. Form first.'
        : next ? `On track · ${formatKg(next.weightKg)} kg around week ${next.week} (${date})` : 'On track. You’re at the top of the plan.';
  const recNow = tl.filter((p) => p.week <= week).pop()!.weightKg;
  const aria = `Dumbbell weight: you ${formatKg(cur)} kg, recommended ${formatKg(recNow)} kg this week${next ? `; ${formatKg(next.weightKg)} kg expected around week ${next.week}` : ''}.`;
  const labelEvery = N <= 10 ? 1 : N <= 30 ? 5 : 10;
  const xLabels = Array.from({ length: N }, (_, i) => i + 1).filter((w) => w === 1 || w % labelEvery === 0);

  return (
    <Card>
      <p className="tnum text-title-2">{formatKg(cur)} kg <span className="text-subhead font-normal text-label-2">current</span></p>
      <p className="mt-0.5 text-subhead text-label-2" data-testid="chart-status">{statusText}</p>
      <svg viewBox="0 0 320 180" width="100%" role="img" aria-labelledby="wchart-title" className="mt-3">
        <title id="wchart-title">{aria}</title>
        {steps.map((s) => (
          <g key={s}>
            <line x1={L} x2={R} y1={y(s)} y2={y(s)} className="stroke-separator" strokeWidth="0.5" />
            <text x={L - 6} y={y(s) + 4} textAnchor="end" className="fill-label-3" fontSize="11">{formatKg(s)}</text>
          </g>
        ))}
        {xLabels.map((w) => <text key={w} x={x(w)} y={174} textAnchor="middle" className="fill-label-3" fontSize="11">{w}</text>)}
        <line x1={x(week)} x2={x(week)} y1={T} y2={B} className="stroke-separator" strokeWidth="1" />
        <path d={recPath(visible)} fill="none" className="stroke-label-2" strokeWidth="1.5" strokeDasharray="4 4" />
        {youPath && <path d={youPath} fill="none" className="stroke-accent" strokeWidth="2.5" strokeLinejoin="round" />}
        {hasSessions && (
          <>
            <circle cx={x(week)} cy={y(cur)} r="7" className="fill-accent/20" />
            <circle cx={x(week)} cy={y(cur)} r="4" className="fill-accent" />
          </>
        )}
      </svg>
      <div className="mt-1 flex items-center gap-4 text-footnote text-label-2">
        <span className="flex items-center gap-1.5"><svg width="18" height="4" aria-hidden><line x1="0" x2="18" y1="2" y2="2" className="stroke-accent" strokeWidth="2.5" /></svg>You</span>
        <span className="flex items-center gap-1.5"><svg width="18" height="4" aria-hidden><line x1="0" x2="18" y1="2" y2="2" className="stroke-label-2" strokeWidth="1.5" strokeDasharray="4 3" /></svg>Recommended</span>
      </div>
      {!hasSessions && <p className="mt-2 text-footnote text-label-2">Your line starts after your first session.</p>}
      <table className="sr-only-text">
        <caption>Dumbbell weight by program week</caption>
        <thead><tr><th>Week</th><th>Recommended</th></tr></thead>
        <tbody>{visible.map((p) => <tr key={p.week}><td>{p.week}</td><td>{formatKg(p.weightKg)} kg</td></tr>)}</tbody>
      </table>
    </Card>
  );
}
