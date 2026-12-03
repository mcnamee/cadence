import { useState } from 'react';
import type { SessionLog } from '../engine/log';
import { formatDuration, formatClock } from '../engine/dates';
import { weightForExercise, type GeneratedSession } from '../engine/session';
import { formatKg } from '../engine/weights';
import type { WeekDay } from '../engine/schedule';
import { WEEKDAYS_LONG } from '../engine/dates';
import { prescription } from '../lib/format';
import { Icon } from './icons';
import { exerciseById } from '../engine/program';
import { ExerciseDetailSheet, subjectForPlanned, type DetailSubject } from './ExerciseDetail';
import { IllustrationThumb } from './Illustration';
import { cx, Group } from './ui';

export function WeekStrip({ days }: { days: WeekDay[] }) {
  return (
    <div className="grid grid-cols-7 gap-1" role="list" aria-label="This week">
      {days.map((d) => {
        const label = `${WEEKDAYS_LONG[d.weekday]}, ${
          d.status === 'done' ? 'completed' : d.status === 'partial' ? 'ended early' : d.status === 'today' ? 'today, not done yet' : d.status === 'missed' ? 'not done' : d.status === 'rest' ? 'rest day' : d.status === 'before' ? 'before you started' : 'coming up'
        }`;
        let circle: React.ReactNode;
        const base = 'grid size-8 place-items-center rounded-full';
        if (d.status === 'done') circle = <span className={cx(base, 'bg-accent text-on-accent')}><Icon name="check" size={16} strokeWidth={2.5} /></span>;
        else if (d.status === 'partial') circle = <span className={cx(base, 'overflow-hidden ring-2 ring-accent')}><span className="size-full bg-gradient-to-r from-accent from-50% to-transparent to-50%" /></span>;
        else if (d.status === 'today') circle = <span className={cx(base, 'ring-2 ring-accent')}><span className="size-2 rounded-full bg-accent" /></span>;
        else if (d.status === 'missed') circle = <span className={cx(base, 'ring-1 ring-label-3')} />;
        else if (d.status === 'rest') circle = <span className={base}><span className="h-0.5 w-2 bg-label-3" /></span>;
        else if (d.status === 'before') circle = <span className={cx(base, 'ring-1 ring-fill-3')} />;
        else circle = <span className={cx(base, 'bg-fill-3')} />;
        return (
          <div key={d.key} role="listitem" aria-label={label} className="flex flex-col items-center gap-1">
            <span aria-hidden className="text-caption text-label-2">{['M', 'T', 'W', 'T', 'F', 'S', 'S'][d.weekday]}</span>
            {circle}
          </div>
        );
      })}
    </div>
  );
}

const ROW = 'row-sep flex min-h-[56px] w-full items-center gap-3 px-4 py-[8px] text-left active:bg-fill-2';

interface TimedRow { exerciseId: string; label: string; count: number; totalSec: number; secEach: number; same: boolean }
/** Cardio / recovery segments grouped by exercise (a bike interval repeated 4 times is one row). */
function timedRows(session: GeneratedSession): TimedRow[] {
  const rows: TimedRow[] = [];
  for (const st of session.steps) {
    if (st.type !== 'timed') continue;
    const r = rows.find((x) => x.exerciseId === st.exerciseId);
    // Grouped rows keep a label only when every segment shares it (ignoring "1/4"-style counters);
    // otherwise e.g. "Warm-up" + "Easy recovery" + "Cool-down" would show just the first one.
    const label = st.label.replace(/\s*\d+\/\d+/, '').trim();
    if (r) { r.count++; r.totalSec += st.sec; r.same = r.same && r.secEach === st.sec; if (r.label !== label) r.label = ''; } else rows.push({ exerciseId: st.exerciseId, label, count: 1, totalSec: st.sec, secEach: st.sec, same: true });
  }
  return rows;
}

/** Exercise list for the overview sheet and day sheets. Every row opens the exercise detail sheet. */
export function ExerciseList({ session, overrideKg }: { session: GeneratedSession; overrideKg?: number | null }) {
  const [detail, setDetail] = useState<DetailSubject | null>(null);
  const base = overrideKg ?? session.weightCtx.baseKg;

  return (
    <>
      <Group>
        {session.kind !== 'strength'
          ? timedRows(session).map((r) => {
              const ex = exerciseById[r.exerciseId];
              const dur = r.count > 1 ? (r.same ? `${r.count} \u00d7 ${formatClock(r.secEach)}` : `${formatClock(r.totalSec)} total`) : formatClock(r.totalSec);
              const sub = r.label && r.label !== ex.name ? `${r.label} \u00b7 ${dur}` : dur;
              return (
                <button key={r.exerciseId} type="button" className={ROW} style={{ ['--sep-left' as string]: '16px' }} onClick={() => setDetail({ exerciseId: r.exerciseId, label: r.label, durationText: dur })}>
                  <IllustrationThumb exerciseId={r.exerciseId} name={ex.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-medium">{ex.name}</span>
                    <span className="tnum block text-subhead text-label-2">{sub}</span>
                  </span>
                  <Icon name="chevron-right" size={16} className="shrink-0 text-label-3" />
                </button>
              );
            })
          : session.exercises.map((ex, i) => {
              const kg = weightForExercise(ex, session.weightCtx, base).kg;
              return (
                <button key={ex.exerciseId} type="button" className={ROW} style={{ ['--sep-left' as string]: '16px' }} onClick={() => setDetail(subjectForPlanned(session, ex, overrideKg))}>
                  <span className="tnum grid size-6 shrink-0 place-items-center rounded-full bg-fill-3 text-footnote font-semibold text-label-2">{i + 1}</span>
                  <IllustrationThumb exerciseId={ex.exerciseId} name={ex.name} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-medium">{ex.name}</span>
                    <span className="block text-subhead text-label-2">{prescription(ex, kg)}</span>
                  </span>
                  <Icon name="chevron-right" size={16} className="shrink-0 text-label-3" />
                </button>
              );
            })}
      </Group>
      <ExerciseDetailSheet subject={detail} equipment={session.equipment} onClose={() => setDetail(null)} />
    </>
  );
}

export function SessionSummary({ log }: { log: SessionLog }) {
  const [detail, setDetail] = useState<DetailSubject | null>(null);
  return (
    <div>
      <p className="text-subhead text-label-2">{formatDuration(log.durationSec)} {'\u00b7'} {log.completed ? 'finished' : `${log.unitsDone} of ${log.unitsTotal} ${log.unitLabel}`}</p>
      {log.rating && <p className="mt-1 text-subhead text-label-2">Felt: {log.rating === 'too_easy' ? 'too easy' : log.rating === 'too_hard' ? 'too hard' : 'just right'}</p>}
      {log.exercises.length > 0 && (
        <Group className="mt-4">
          {log.exercises.map((e) => {
            const done = e.sets.map((s) => (s.skipped ? 'skipped' : s.seconds !== undefined ? `${s.seconds} s` : `${s.reps} reps`)).join('  \u00b7  ');
            return (
              <button key={e.exerciseId} type="button" className={ROW} style={{ ['--sep-left' as string]: '16px' }} onClick={() => setDetail({ exerciseId: e.exerciseId, kg: e.weightKg, note: `You did: ${done}${e.weightKg !== null && e.usesWeight ? ` at ${formatKg(e.weightKg)} kg` : ''}` })}>
                <IllustrationThumb exerciseId={e.exerciseId} name={e.name} />
                <span className="min-w-0 flex-1">
                  <span className="block text-body font-medium">{e.name}{e.weightKg !== null && e.usesWeight ? ` \u00b7 ${formatKg(e.weightKg)} kg` : ''}</span>
                  <span className="tnum block text-subhead text-label-2">{done}</span>
                </span>
                <Icon name="chevron-right" size={16} className="shrink-0 text-label-3" />
              </button>
            );
          })}
        </Group>
      )}
      {log.weightOverridden && <p className="mt-3 text-footnote text-label-2">Done at a different weight for today only, so it isn{'\u2019'}t used for weight progression.</p>}
      <ExerciseDetailSheet subject={detail} equipment={log.equipment} onClose={() => setDetail(null)} />
    </div>
  );
}
